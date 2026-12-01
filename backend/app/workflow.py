"""Deterministic WardLine discharge workflow engine, SLA monitor, priority scoring, and analytics."""

from __future__ import annotations

import sqlite3
from datetime import datetime
from statistics import median
from typing import Any

from fastapi import HTTPException, status

from .db import parse_utc, utc_iso, utc_now

ALLOWED_TASK_TRANSITIONS: dict[str, set[str]] = {
    "PENDING": {"IN_PROGRESS", "BLOCKED"},
    "IN_PROGRESS": {"BLOCKED", "COMPLETED"},
    "BLOCKED": {"IN_PROGRESS"},
    "COMPLETED": set(),
    "CANCELLED": set(),
}

CLEARANCE_TASK_BLUEPRINTS = [
    ("BILLING", "BILLING_CLEARANCE", "Billing & Insurance Clearance"),
    ("PHARMACY", "PHARMACY_RETURN", "Pharmacy Medication Return & Check"),
    ("NURSING", "NURSING_DOC", "Nursing Discharge Documentation"),
    ("TRANSPORT", "TRANSPORT_PREP", "Patient Transport & Porter Readiness"),
]

FINAL_TASK_BLUEPRINT = ("COORDINATOR", "FINAL_VERIFICATION", "Coordinator Final Readiness Verification")


def record_audit(
    conn: sqlite3.Connection,
    actor: dict[str, Any],
    action: str,
    entity_type: str,
    entity_id: int,
    episode_id: int | None = None,
    previous_state: str | None = None,
    new_state: str | None = None,
    detail: str = "",
    created_at: str | None = None,
) -> None:
    """Append an immutable audit log entry."""
    ts = created_at or utc_iso()
    conn.execute(
        """
        INSERT INTO audit_logs (
            actor_id, actor_username, actor_role, action, entity_type, entity_id,
            episode_id, previous_state, new_state, detail, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            actor["id"],
            actor["username"],
            actor["role"],
            action,
            entity_type,
            entity_id,
            episode_id,
            previous_state,
            new_state,
            detail,
            ts,
        ),
    )


def record_task_event(
    conn: sqlite3.Connection,
    episode_id: int,
    task_id: int | None,
    actor_id: int | None,
    event_type: str,
    previous_state: str | None = None,
    new_state: str | None = None,
    reason: str = "",
    created_at: str | None = None,
) -> None:
    """Append an immutable task/episode timeline event."""
    ts = created_at or utc_iso()
    conn.execute(
        """
        INSERT INTO task_events (
            episode_id, task_id, actor_id, event_type, previous_state, new_state, reason, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (episode_id, task_id, actor_id, event_type, previous_state, new_state, reason, ts),
    )


def emit_alert(
    conn: sqlite3.Connection,
    event_key: str,
    event_type: str,
    severity: str,
    episode_id: int,
    task_id: int | None,
    department_code: str,
    target_role: str,
    message: str,
    created_at: str | None = None,
) -> None:
    """Insert an idempotent operational alert keyed by event_key."""
    ts = created_at or utc_iso()
    conn.execute(
        """
        INSERT OR IGNORE INTO alerts (
            event_key, event_type, severity, episode_id, task_id,
            department_code, target_role, message, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (event_key, event_type, severity, episode_id, task_id, department_code, target_role, message, ts),
    )


def _minutes_between(start_iso: str | None, end_dt: datetime) -> float:
    start_dt = parse_utc(start_iso)
    if start_dt is None:
        return 0.0
    return max(0.0, (end_dt - start_dt).total_seconds() / 60.0)


def compute_sla_metrics(task: dict[str, Any], now: datetime) -> dict[str, Any]:
    """Compute authoritative server-side SLA state and elapsed minutes for a task."""
    status_val = task["status"]
    sla_min = int(task["sla_minutes"])
    warn_min = sla_min * float(task["warning_ratio"])

    if status_val == "COMPLETED":
        end_dt = parse_utc(task["completed_at"]) or now
        elapsed = _minutes_between(task["created_at"], end_dt)
        breached = elapsed > sla_min
        return {
            "elapsed_minutes": round(elapsed, 1),
            "sla_state": "COMPLETED",
            "sla_breached": breached,
            "overdue_minutes": round(max(0.0, elapsed - sla_min), 1),
        }

    if status_val == "CANCELLED":
        return {
            "elapsed_minutes": 0.0,
            "sla_state": "CANCELLED",
            "sla_breached": False,
            "overdue_minutes": 0.0,
        }

    elapsed = _minutes_between(task["created_at"], now)
    if status_val == "BLOCKED":
        return {
            "elapsed_minutes": round(elapsed, 1),
            "sla_state": "BLOCKED",
            "sla_breached": elapsed > sla_min,
            "overdue_minutes": round(max(0.0, elapsed - sla_min), 1),
        }

    if elapsed >= sla_min:
        sla_state = "CRITICAL"
    elif elapsed >= warn_min:
        sla_state = "WARNING"
    else:
        sla_state = "NORMAL"

    return {
        "elapsed_minutes": round(elapsed, 1),
        "sla_state": sla_state,
        "sla_breached": elapsed >= sla_min,
        "overdue_minutes": round(max(0.0, elapsed - sla_min), 1),
    }


def _load_dept_staff_and_load(conn: sqlite3.Connection) -> tuple[dict[int, list[dict[str, Any]]], dict[int, int]]:
    staff_rows = conn.execute(
        """
        SELECT id, username, full_name, role, department_id
        FROM users
        WHERE is_active = 1 AND department_id IS NOT NULL
        ORDER BY id
        """
    ).fetchall()
    by_dept: dict[int, list[dict[str, Any]]] = {}
    for row in staff_rows:
        d = dict(row)
        by_dept.setdefault(d["department_id"], []).append(d)

    load_rows = conn.execute(
        """
        SELECT assigned_to, COUNT(*) AS active_count
        FROM tasks
        WHERE assigned_to IS NOT NULL AND status IN ('PENDING', 'IN_PROGRESS', 'BLOCKED')
        GROUP BY assigned_to
        """
    ).fetchall()
    load_map = {int(r["assigned_to"]): int(r["active_count"]) for r in load_rows}
    return by_dept, load_map


def compute_priority_details(
    task: dict[str, Any],
    sla_info: dict[str, Any],
    episode_elapsed_min: float,
    operational_priority: str,
    dept_staff: list[dict[str, Any]],
    staff_load: dict[int, int],
) -> dict[str, Any]:
    """Compute explainable operational priority score (0.40 delay + 0.35 discharge + 0.25 workload)."""
    if task["status"] in ("COMPLETED", "CANCELLED"):
        return {
            "priority_score": 0.0,
            "priority_breakdown": {"delay_urgency": 0.0, "discharge_urgency": 0.0, "workload_suitability": 0.0},
            "priority_explanation": f"Task is {task['status'].lower()}",
            "recommended_assignee": None,
        }

    sla_min = max(1, int(task["sla_minutes"]))
    elapsed = sla_info["elapsed_minutes"]
    delay_urgency = min(100.0, (elapsed / sla_min) * 100.0)
    if task["status"] == "BLOCKED":
        delay_urgency = max(delay_urgency, 75.0)

    discharge_urgency = min(
        100.0,
        (episode_elapsed_min / 60.0) * 100.0 + (20.0 if operational_priority == "EXPEDITED" else 0.0),
    )

    recommended = None
    workload_suitability = 50.0
    if dept_staff:
        best_staff = min(dept_staff, key=lambda u: (staff_load.get(u["id"], 0), u["id"]))
        best_load = staff_load.get(best_staff["id"], 0)
        recommended = {
            "user_id": best_staff["id"],
            "full_name": best_staff["full_name"],
            "username": best_staff["username"],
            "active_tasks": best_load,
        }
        if task["assigned_to"]:
            assigned_load = staff_load.get(int(task["assigned_to"]), 0)
            workload_suitability = max(25.0, 100.0 - assigned_load * 25.0)
        else:
            workload_suitability = max(25.0, 100.0 - best_load * 25.0)

    score = round(0.40 * delay_urgency + 0.35 * discharge_urgency + 0.25 * workload_suitability, 1)

    reasons: list[str] = []
    if task["status"] == "BLOCKED":
        reasons.append("blocked task requires coordinator intervention")
    elif sla_info["sla_state"] == "CRITICAL":
        reasons.append(f"SLA exceeded ({int(elapsed)}m / {sla_min}m)")
    elif sla_info["sla_state"] == "WARNING":
        reasons.append(f"approaching SLA ({int(elapsed)}m / {sla_min}m)")
    else:
        reasons.append(f"within SLA ({int(elapsed)}m / {sla_min}m)")

    reasons.append(f"discharge waiting {int(episode_elapsed_min)}m")
    if recommended and not task["assigned_to"]:
        reasons.append(f"suggested: {recommended['full_name']} ({recommended['active_tasks']} active)")

    return {
        "priority_score": score,
        "priority_breakdown": {
            "delay_urgency": round(delay_urgency, 1),
            "discharge_urgency": round(discharge_urgency, 1),
            "workload_suitability": round(workload_suitability, 1),
        },
        "priority_explanation": "; ".join(reasons),
        "recommended_assignee": recommended,
    }


def compute_episode_estimate(tasks: list[dict[str, Any]]) -> dict[str, Any]:
    """Rule-based remaining completion time and operational delay risk indicator."""
    parallel_remaining: list[float] = []
    downstream_remaining = 0.0
    has_critical = False
    has_blocked = False
    has_warning = False

    for t in tasks:
        if t["status"] in ("COMPLETED", "CANCELLED"):
            continue
        if t["sla_state"] == "CRITICAL":
            has_critical = True
        elif t["sla_state"] == "BLOCKED":
            has_blocked = True
        elif t["sla_state"] == "WARNING":
            has_warning = True

        base_est = float(t["default_est_minutes"])
        active_spent = float(t["elapsed_minutes"]) if t["status"] == "IN_PROGRESS" else 0.0
        rem = max(5.0, base_est - active_spent)
        if t["status"] == "BLOCKED":
            rem += 15.0

        if t["task_type"] == "FINAL_VERIFICATION":
            downstream_remaining += rem
        else:
            parallel_remaining.append(rem)

    est_minutes = round((max(parallel_remaining) if parallel_remaining else 0.0) + downstream_remaining)

    if has_blocked or has_critical:
        risk = "HIGH"
        risk_reason = "Blocked or SLA-overdue mandatory clearance threatens target departure"
    elif has_warning:
        risk = "MEDIUM"
        risk_reason = "One or more mandatory tasks are approaching their configured SLA"
    else:
        risk = "LOW"
        risk_reason = "All active clearances are within configured demo SLA thresholds"

    return {
        "estimated_remaining_minutes": est_minutes,
        "delay_risk": risk,
        "delay_risk_reason": risk_reason,
        "estimate_label": "Estimated (rule-based from configured demo department durations; non-clinical)",
    }


def evaluate_sla_alerts(conn: sqlite3.Connection, now: datetime | None = None) -> None:
    """Evaluate active tasks against configured SLA thresholds and emit deduplicated alerts."""
    ref_now = now or utc_now()
    rows = conn.execute(
        """
        SELECT t.*, d.code AS department_code, d.name AS department_name,
               e.episode_code, p.patient_code
        FROM tasks t
        JOIN departments d ON d.id = t.department_id
        JOIN discharge_episodes e ON e.id = t.episode_id
        JOIN patients p ON p.id = e.patient_id
        WHERE t.status IN ('PENDING', 'IN_PROGRESS')
          AND e.status NOT IN ('DEPARTED', 'CANCELLED')
        """
    ).fetchall()

    for row in rows:
        t = dict(row)
        sla = compute_sla_metrics(t, ref_now)
        if sla["sla_state"] == "WARNING":
            emit_alert(
                conn,
                event_key=f"task_warning:{t['id']}:{t['version']}",
                event_type="task_warning",
                severity="WARNING",
                episode_id=t["episode_id"],
                task_id=t["id"],
                department_code=t["department_code"],
                target_role=t["department_code"],
                message=f"{t['episode_code']} ({t['patient_code']}): {t['title']} approaching {t['sla_minutes']}m SLA ({int(sla['elapsed_minutes'])}m elapsed)",
            )
        elif sla["sla_state"] == "CRITICAL":
            emit_alert(
                conn,
                event_key=f"task_overdue:{t['id']}:{t['version']}",
                event_type="task_overdue",
                severity="CRITICAL",
                episode_id=t["episode_id"],
                task_id=t["id"],
                department_code=t["department_code"],
                target_role="COORDINATOR",
                message=f"OVERDUE: {t['episode_code']} ({t['patient_code']}) — {t['title']} exceeded {t['sla_minutes']}m SLA ({int(sla['elapsed_minutes'])}m elapsed)",
            )


def recompute_episode_status(conn: sqlite3.Connection, episode_id: int) -> str:
    """Derive episode status from current task states and dependencies."""
    ep = conn.execute("SELECT status FROM discharge_episodes WHERE id = ?", (episode_id,)).fetchone()
    if not ep:
        raise HTTPException(status_code=404, detail="Discharge episode not found")
    if ep["status"] in ("DEPARTED", "CANCELLED"):
        return ep["status"]

    tasks = conn.execute(
        "SELECT task_type, status, is_mandatory FROM tasks WHERE episode_id = ?",
        (episode_id,),
    ).fetchall()

    has_blocked = any(t["status"] == "BLOCKED" and t["is_mandatory"] for t in tasks)
    all_completed = all(t["status"] == "COMPLETED" for t in tasks if t["is_mandatory"])

    if has_blocked:
        new_status = "BLOCKED"
    elif all_completed and len(tasks) > 0:
        new_status = "READY_TO_LEAVE"
    else:
        new_status = "CLEARANCE_IN_PROGRESS"

    if new_status != ep["status"]:
        conn.execute(
            "UPDATE discharge_episodes SET status = ?, updated_at = ?, version = version + 1 WHERE id = ?",
            (new_status, utc_iso(), episode_id),
        )
    return new_status


def _check_dependencies_met(conn: sqlite3.Connection, task_id: int) -> list[str]:
    """Return list of prerequisite task titles that are not yet COMPLETED."""
    rows = conn.execute(
        """
        SELECT prereq.title, prereq.status
        FROM task_dependencies td
        JOIN tasks prereq ON prereq.id = td.depends_on_task_id
        WHERE td.task_id = ? AND prereq.status != 'COMPLETED'
        """,
        (task_id,),
    ).fetchall()
    return [f"{r['title']} ({r['status']})" for r in rows]


def initiate_discharge(
    conn: sqlite3.Connection,
    actor: dict[str, Any],
    admission_id: int,
    operational_priority: str = "STANDARD",
    clinical_note: str = "",
) -> dict[str, Any]:
    """Authorized doctor initiates medical discharge approval and generates parallel department tasks once."""
    if actor["role"] != "DOCTOR":
        raise HTTPException(status_code=403, detail="Only an authorized clinician (DOCTOR) can initiate medical discharge")

    adm = conn.execute(
        """
        SELECT a.*, p.patient_code, p.display_label
        FROM admissions a
        JOIN patients p ON p.id = a.patient_id
        WHERE a.id = ?
        """,
        (admission_id,),
    ).fetchone()
    if not adm:
        raise HTTPException(status_code=404, detail="Admission record not found")
    if adm["status"] == "DISCHARGED":
        raise HTTPException(status_code=409, detail="Admission has already been discharged")

    existing = conn.execute(
        """
        SELECT id, episode_code, status
        FROM discharge_episodes
        WHERE admission_id = ? AND status NOT IN ('CANCELLED', 'DEPARTED')
        """,
        (admission_id,),
    ).fetchone()
    if existing:
        raise HTTPException(
            status_code=409,
            detail=f"Active discharge episode {existing['episode_code']} already exists for this admission",
        )

    now_iso = utc_iso()
    seq_row = conn.execute("SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM discharge_episodes").fetchone()
    ep_code = f"EP-2026-{int(seq_row['next_id']):03d}"

    cur = conn.execute(
        """
        INSERT INTO discharge_episodes (
            episode_code, admission_id, patient_id, status, operational_priority,
            approved_by, approved_at, clinical_note, created_at, updated_at
        ) VALUES (?, ?, ?, 'CLEARANCE_IN_PROGRESS', ?, ?, ?, ?, ?, ?)
        """,
        (
            ep_code,
            admission_id,
            adm["patient_id"],
            operational_priority,
            actor["id"],
            now_iso,
            clinical_note.strip(),
            now_iso,
            now_iso,
        ),
    )
    episode_id = cur.lastrowid

    conn.execute(
        "UPDATE admissions SET status = 'DISCHARGE_INITIATED', updated_at = ? WHERE id = ?",
        (now_iso, admission_id),
    )

    depts = {
        r["code"]: dict(r)
        for r in conn.execute("SELECT * FROM departments").fetchall()
    }

    parallel_task_ids: list[int] = []
    for dept_code, task_type, title in CLEARANCE_TASK_BLUEPRINTS:
        dept = depts[dept_code]
        t_cur = conn.execute(
            """
            INSERT INTO tasks (
                episode_id, department_id, task_type, title, is_mandatory, status,
                sla_minutes, warning_ratio, created_at, updated_at
            ) VALUES (?, ?, ?, ?, 1, 'PENDING', ?, ?, ?, ?)
            """,
            (episode_id, dept["id"], task_type, title, dept["sla_minutes"], dept["warning_ratio"], now_iso, now_iso),
        )
        t_id = t_cur.lastrowid
        parallel_task_ids.append(t_id)
        record_task_event(conn, episode_id, t_id, actor["id"], "TASK_CREATED", None, "PENDING", "Generated on medical discharge approval", now_iso)

    fin_dept_code, fin_type, fin_title = FINAL_TASK_BLUEPRINT
    fin_dept = depts[fin_dept_code]
    fin_cur = conn.execute(
        """
        INSERT INTO tasks (
            episode_id, department_id, task_type, title, is_mandatory, status,
            sla_minutes, warning_ratio, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 1, 'PENDING', ?, ?, ?, ?)
        """,
        (episode_id, fin_dept["id"], fin_type, fin_title, fin_dept["sla_minutes"], fin_dept["warning_ratio"], now_iso, now_iso),
    )
    fin_task_id = fin_cur.lastrowid
    record_task_event(conn, episode_id, fin_task_id, actor["id"], "TASK_CREATED", None, "PENDING", "Depends on mandatory department clearances", now_iso)

    for prereq_id in parallel_task_ids:
        conn.execute(
            "INSERT INTO task_dependencies (task_id, depends_on_task_id, created_at) VALUES (?, ?, ?)",
            (fin_task_id, prereq_id, now_iso),
        )

    record_task_event(conn, episode_id, None, actor["id"], "DISCHARGE_INITIATED", None, "CLEARANCE_IN_PROGRESS", clinical_note.strip() or "Medical discharge approved", now_iso)
    record_audit(conn, actor, "DISCHARGE_INITIATED", "discharge_episode", episode_id, episode_id, None, "CLEARANCE_IN_PROGRESS", f"Approved for {adm['patient_code']}", now_iso)
    emit_alert(
        conn,
        event_key=f"discharge_created:{episode_id}",
        event_type="discharge_created",
        severity="INFO",
        episode_id=episode_id,
        task_id=None,
        department_code="ALL",
        target_role="COORDINATOR",
        message=f"New discharge {ep_code} ({adm['patient_code']}, {adm['ward']} {adm['bed']}) initiated by {actor['full_name']}. Parallel clearances created.",
        created_at=now_iso,
    )
    return get_episode_detail(conn, episode_id)


def transition_task(
    conn: sqlite3.Connection,
    actor: dict[str, Any],
    task_id: int,
    action: str,
    note: str = "",
    target_user_id: int | None = None,
    expected_version: int | None = None,
) -> dict[str, Any]:
    """Execute a validated task workflow action inside a database transaction."""
    row = conn.execute(
        """
        SELECT t.*, d.code AS department_code, d.name AS department_name,
               e.status AS episode_status, e.episode_code, p.patient_code
        FROM tasks t
        JOIN departments d ON d.id = t.department_id
        JOIN discharge_episodes e ON e.id = t.episode_id
        JOIN patients p ON p.id = e.patient_id
        WHERE t.id = ?
        """,
        (task_id,),
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Task not found")
    task = dict(row)

    if task["episode_status"] in ("DEPARTED", "CANCELLED"):
        raise HTTPException(status_code=409, detail=f"Cannot modify task: episode is {task['episode_status']}")

    if expected_version is not None and int(expected_version) != int(task["version"]):
        raise HTTPException(status_code=409, detail="Task was modified concurrently. Refresh and try again.")

    # Authorization: department user may only act on own department; coordinator/supervisor/admin may oversee/reassign
    is_oversight = actor["role"] in ("COORDINATOR", "SUPERVISOR", "ADMIN")
    is_own_dept = actor["department_id"] is not None and int(actor["department_id"]) == int(task["department_id"])
    if not (is_own_dept or is_oversight):
        raise HTTPException(
            status_code=403,
            detail=f"Role '{actor['role']}' cannot modify {task['department_name']} tasks",
        )
    if task["task_type"] == "FINAL_VERIFICATION" and actor["role"] not in ("COORDINATOR", "ADMIN"):
        raise HTTPException(status_code=403, detail="Only a Coordinator or Admin can perform final verification")

    now_iso = utc_iso()
    prev_status = task["status"]

    if action in ("assign", "reassign"):
        assignee_id = target_user_id or actor["id"]
        assignee = conn.execute(
            "SELECT id, full_name, department_id, is_active FROM users WHERE id = ?",
            (assignee_id,),
        ).fetchone()
        if not assignee or not assignee["is_active"]:
            raise HTTPException(status_code=404, detail="Target staff member not found")
        if assignee["department_id"] != task["department_id"]:
            raise HTTPException(status_code=400, detail="Staff member does not belong to the task's owning department")
        if action == "reassign" and not note.strip():
            raise HTTPException(status_code=400, detail="A reassignment reason is required")

        conn.execute(
            "UPDATE tasks SET assigned_to = ?, updated_at = ?, version = version + 1 WHERE id = ?",
            (assignee_id, now_iso, task_id),
        )
        ev_type = "TASK_REASSIGNED" if task["assigned_to"] else "TASK_ASSIGNED"
        detail = f"Assigned to {assignee['full_name']}" + (f" ({note.strip()})" if note.strip() else "")
        record_task_event(conn, task["episode_id"], task_id, actor["id"], ev_type, prev_status, prev_status, detail, now_iso)
        record_audit(conn, actor, ev_type, "task", task_id, task["episode_id"], prev_status, prev_status, detail, now_iso)
        return get_episode_detail(conn, task["episode_id"])

    target_map = {
        "start": "IN_PROGRESS",
        "block": "BLOCKED",
        "resume": "IN_PROGRESS",
        "complete": "COMPLETED",
    }
    if action not in target_map:
        raise HTTPException(status_code=400, detail=f"Unsupported task action: {action}")

    next_status = target_map[action]
    if action == "resume" and prev_status != "BLOCKED":
        raise HTTPException(status_code=409, detail=f"Only a BLOCKED task can be resumed (current: {prev_status})")
    if action == "start" and prev_status != "PENDING":
        raise HTTPException(status_code=409, detail=f"Only a PENDING task can be started (current: {prev_status})")
    if next_status not in ALLOWED_TASK_TRANSITIONS.get(prev_status, set()):
        raise HTTPException(status_code=409, detail=f"Invalid task transition: {prev_status} -> {next_status}")

    if action in ("start", "complete"):
        unmet = _check_dependencies_met(conn, task_id)
        if unmet:
            raise HTTPException(
                status_code=409,
                detail=f"Prerequisite clearances incomplete: {', '.join(unmet)}",
            )

    if action == "block" and not note.strip():
        raise HTTPException(status_code=400, detail="Blocker reason is mandatory when reporting a blocker")
    if action == "resume" and not note.strip():
        raise HTTPException(status_code=400, detail="Resolution note is mandatory when resuming a blocked task")

    assignee_id = task["assigned_to"] or (actor["id"] if is_own_dept else None)

    if action == "start":
        conn.execute(
            """
            UPDATE tasks
            SET status = 'IN_PROGRESS', assigned_to = COALESCE(assigned_to, ?),
                started_at = COALESCE(started_at, ?), updated_at = ?, version = version + 1
            WHERE id = ?
            """,
            (assignee_id, now_iso, now_iso, task_id),
        )
        record_task_event(conn, task["episode_id"], task_id, actor["id"], "TASK_STARTED", prev_status, "IN_PROGRESS", note.strip() or "Started clearance", now_iso)
        record_audit(conn, actor, "TASK_STARTED", "task", task_id, task["episode_id"], prev_status, "IN_PROGRESS", task["title"], now_iso)

    elif action == "block":
        reason = note.strip()
        conn.execute(
            """
            UPDATE tasks
            SET status = 'BLOCKED', blocker_reason = ?, blocked_at = ?, blocked_by = ?,
                updated_at = ?, version = version + 1
            WHERE id = ?
            """,
            (reason, now_iso, actor["id"], now_iso, task_id),
        )
        record_task_event(conn, task["episode_id"], task_id, actor["id"], "TASK_BLOCKED", prev_status, "BLOCKED", reason, now_iso)
        record_audit(conn, actor, "TASK_BLOCKED", "task", task_id, task["episode_id"], prev_status, "BLOCKED", f"{task['title']}: {reason}", now_iso)
        emit_alert(
            conn,
            event_key=f"task_blocked:{task_id}:{int(task['version']) + 1}",
            event_type="task_blocked",
            severity="CRITICAL",
            episode_id=task["episode_id"],
            task_id=task_id,
            department_code=task["department_code"],
            target_role="COORDINATOR",
            message=f"BLOCKED: {task['episode_code']} ({task['patient_code']}) — {task['title']} blocked by {actor['full_name']}: {reason}",
            created_at=now_iso,
        )

    elif action == "resume":
        res_note = note.strip()
        conn.execute(
            """
            UPDATE tasks
            SET status = 'IN_PROGRESS', started_at = COALESCE(started_at, ?),
                resolution_note = ?, resolved_at = ?, resolved_by = ?,
                updated_at = ?, version = version + 1
            WHERE id = ?
            """,
            (now_iso, res_note, now_iso, actor["id"], now_iso, task_id),
        )
        record_task_event(conn, task["episode_id"], task_id, actor["id"], "TASK_RESUMED", prev_status, "IN_PROGRESS", res_note, now_iso)
        record_audit(conn, actor, "TASK_RESUMED", "task", task_id, task["episode_id"], prev_status, "IN_PROGRESS", f"{task['title']}: {res_note}", now_iso)

    elif action == "complete":
        comp_note = note.strip() or "Clearance completed"
        conn.execute(
            """
            UPDATE tasks
            SET status = 'COMPLETED', assigned_to = COALESCE(assigned_to, ?),
                completed_at = ?, completed_by = ?, completion_note = ?,
                updated_at = ?, version = version + 1
            WHERE id = ?
            """,
            (assignee_id, now_iso, actor["id"], comp_note, now_iso, task_id),
        )
        record_task_event(conn, task["episode_id"], task_id, actor["id"], "TASK_COMPLETED", prev_status, "COMPLETED", comp_note, now_iso)
        record_audit(conn, actor, "TASK_COMPLETED", "task", task_id, task["episode_id"], prev_status, "COMPLETED", f"{task['title']}: {comp_note}", now_iso)

    recompute_episode_status(conn, task["episode_id"])
    evaluate_sla_alerts(conn)
    return get_episode_detail(conn, task["episode_id"])


def record_final_departure(
    conn: sqlite3.Connection,
    actor: dict[str, Any],
    episode_id: int,
    departure_note: str = "",
) -> dict[str, Any]:
    """Validate all mandatory clearances and atomically record patient physical departure."""
    if actor["role"] not in ("COORDINATOR", "ADMIN"):
        raise HTTPException(status_code=403, detail="Only a Discharge Coordinator or Admin can confirm physical departure")

    ep = conn.execute(
        """
        SELECT e.*, p.patient_code, a.ward, a.bed
        FROM discharge_episodes e
        JOIN patients p ON p.id = e.patient_id
        JOIN admissions a ON a.id = e.admission_id
        WHERE e.id = ?
        """,
        (episode_id,),
    ).fetchone()
    if not ep:
        raise HTTPException(status_code=404, detail="Discharge episode not found")
    if ep["status"] == "DEPARTED":
        raise HTTPException(status_code=409, detail="Discharge episode is already marked DEPARTED")
    if ep["status"] == "CANCELLED":
        raise HTTPException(status_code=409, detail="Cannot record departure for a CANCELLED episode")

    incomplete = conn.execute(
        """
        SELECT title, status
        FROM tasks
        WHERE episode_id = ? AND is_mandatory = 1 AND status != 'COMPLETED'
        ORDER BY id
        """,
        (episode_id,),
    ).fetchall()
    if incomplete:
        missing_str = ", ".join(f"{r['title']} [{r['status']}]" for r in incomplete)
        raise HTTPException(
            status_code=400,
            detail=f"Departure blocked — mandatory clearances incomplete: {missing_str}",
        )

    now_iso = utc_iso()
    note_val = departure_note.strip() or "Physical departure verified and recorded"
    conn.execute(
        """
        UPDATE discharge_episodes
        SET status = 'DEPARTED', departed_at = ?, departed_by = ?, departure_note = ?,
            updated_at = ?, version = version + 1
        WHERE id = ?
        """,
        (now_iso, actor["id"], note_val, now_iso, episode_id),
    )
    conn.execute(
        "UPDATE admissions SET status = 'DISCHARGED', updated_at = ? WHERE id = ?",
        (now_iso, ep["admission_id"]),
    )

    record_task_event(conn, episode_id, None, actor["id"], "DISCHARGE_DEPARTED", ep["status"], "DEPARTED", note_val, now_iso)
    record_audit(conn, actor, "DISCHARGE_DEPARTED", "discharge_episode", episode_id, episode_id, ep["status"], "DEPARTED", note_val, now_iso)
    emit_alert(
        conn,
        event_key=f"discharge_departed:{episode_id}",
        event_type="discharge_departed",
        severity="INFO",
        episode_id=episode_id,
        task_id=None,
        department_code="COORDINATOR",
        target_role="COORDINATOR",
        message=f"DEPARTED: {ep['episode_code']} ({ep['patient_code']}, {ep['ward']} {ep['bed']}) completed by {actor['full_name']}.",
        created_at=now_iso,
    )
    return get_episode_detail(conn, episode_id)


def cancel_episode(
    conn: sqlite3.Connection,
    actor: dict[str, Any],
    episode_id: int,
    reason: str,
) -> dict[str, Any]:
    """Cancel an active discharge episode and all non-completed tasks with a mandatory reason."""
    if actor["role"] not in ("DOCTOR", "COORDINATOR", "ADMIN"):
        raise HTTPException(status_code=403, detail="Only Doctor, Coordinator, or Admin can cancel a discharge episode")
    if not reason.strip():
        raise HTTPException(status_code=400, detail="Cancellation reason is mandatory")

    ep = conn.execute("SELECT * FROM discharge_episodes WHERE id = ?", (episode_id,)).fetchone()
    if not ep:
        raise HTTPException(status_code=404, detail="Discharge episode not found")
    if ep["status"] in ("DEPARTED", "CANCELLED"):
        raise HTTPException(status_code=409, detail=f"Cannot cancel episode in {ep['status']} state")

    now_iso = utc_iso()
    clean_reason = reason.strip()
    active_tasks = conn.execute(
        "SELECT id, status FROM tasks WHERE episode_id = ? AND status NOT IN ('COMPLETED', 'CANCELLED')",
        (episode_id,),
    ).fetchall()

    for t in active_tasks:
        conn.execute(
            "UPDATE tasks SET status = 'CANCELLED', updated_at = ?, version = version + 1 WHERE id = ?",
            (now_iso, t["id"]),
        )
        record_task_event(conn, episode_id, t["id"], actor["id"], "TASK_CANCELLED", t["status"], "CANCELLED", clean_reason, now_iso)

    conn.execute(
        """
        UPDATE discharge_episodes
        SET status = 'CANCELLED', cancelled_at = ?, cancelled_by = ?, cancellation_reason = ?,
            updated_at = ?, version = version + 1
        WHERE id = ?
        """,
        (now_iso, actor["id"], clean_reason, now_iso, episode_id),
    )
    conn.execute(
        "UPDATE admissions SET status = 'ADMITTED', updated_at = ? WHERE id = ?",
        (now_iso, ep["admission_id"]),
    )
    record_task_event(conn, episode_id, None, actor["id"], "DISCHARGE_CANCELLED", ep["status"], "CANCELLED", clean_reason, now_iso)
    record_audit(conn, actor, "DISCHARGE_CANCELLED", "discharge_episode", episode_id, episode_id, ep["status"], "CANCELLED", clean_reason, now_iso)
    return get_episode_detail(conn, episode_id)


def _enrich_tasks_for_episode(
    conn: sqlite3.Connection,
    episode: dict[str, Any],
    now: datetime,
    by_dept: dict[int, list[dict[str, Any]]],
    staff_load: dict[int, int],
) -> list[dict[str, Any]]:
    rows = conn.execute(
        """
        SELECT t.*, d.code AS department_code, d.name AS department_name, d.default_est_minutes,
               u.full_name AS assigned_to_name, u.username AS assigned_to_username
        FROM tasks t
        JOIN departments d ON d.id = t.department_id
        LEFT JOIN users u ON u.id = t.assigned_to
        WHERE t.episode_id = ?
        ORDER BY t.id
        """,
        (episode["id"],),
    ).fetchall()

    dep_rows = conn.execute(
        """
        SELECT td.task_id, prereq.id AS prereq_id, prereq.title AS prereq_title, prereq.status AS prereq_status
        FROM task_dependencies td
        JOIN tasks t ON t.id = td.task_id
        JOIN tasks prereq ON prereq.id = td.depends_on_task_id
        WHERE t.episode_id = ?
        """,
        (episode["id"],),
    ).fetchall()
    deps_by_task: dict[int, list[dict[str, Any]]] = {}
    for dr in dep_rows:
        deps_by_task.setdefault(int(dr["task_id"]), []).append(dict(dr))

    ep_end = parse_utc(episode["departed_at"]) or now
    ep_elapsed = _minutes_between(episode["approved_at"], ep_end)

    enriched: list[dict[str, Any]] = []
    for r in rows:
        t = dict(r)
        sla = compute_sla_metrics(t, now)
        t.update(sla)
        prio = compute_priority_details(
            t,
            sla,
            ep_elapsed,
            episode["operational_priority"],
            by_dept.get(t["department_id"], []),
            staff_load,
        )
        t.update(prio)
        t["dependencies"] = deps_by_task.get(t["id"], [])
        t["dependencies_met"] = all(d["prereq_status"] == "COMPLETED" for d in t["dependencies"])
        enriched.append(t)
    return enriched


def list_episodes(
    conn: sqlite3.Connection,
    status_filter: str | None = None,
    department_filter: str | None = None,
    search: str | None = None,
) -> list[dict[str, Any]]:
    """Return enriched discharge episodes ordered by operational urgency."""
    now = utc_now()
    evaluate_sla_alerts(conn, now)
    by_dept, staff_load = _load_dept_staff_and_load(conn)

    rows = conn.execute(
        """
        SELECT e.*, p.patient_code, p.display_label, p.is_synthetic,
               a.admission_code, a.ward, a.bed,
               doc.full_name AS approved_by_name,
               dep.full_name AS departed_by_name
        FROM discharge_episodes e
        JOIN patients p ON p.id = e.patient_id
        JOIN admissions a ON a.id = e.admission_id
        JOIN users doc ON doc.id = e.approved_by
        LEFT JOIN users dep ON dep.id = e.departed_by
        ORDER BY e.approved_at ASC
        """
    ).fetchall()

    results: list[dict[str, Any]] = []
    q = (search or "").strip().lower()
    for row in rows:
        ep = dict(row)
        if status_filter and status_filter != "ALL" and ep["status"] != status_filter:
            continue
        if q:
            hay = f"{ep['episode_code']} {ep['patient_code']} {ep['display_label']} {ep['ward']} {ep['bed']}".lower()
            if q not in hay:
                continue

        tasks = _enrich_tasks_for_episode(conn, ep, now, by_dept, staff_load)
        if department_filter and department_filter != "ALL":
            if not any(t["department_code"] == department_filter and t["status"] != "COMPLETED" for t in tasks):
                continue

        end_dt = parse_utc(ep["departed_at"]) or now
        ep["elapsed_since_approval_minutes"] = round(_minutes_between(ep["approved_at"], end_dt), 1)
        ep["tasks"] = tasks
        ep["pending_departments"] = [t["department_name"] for t in tasks if t["status"] not in ("COMPLETED", "CANCELLED")]
        ep["active_blockers"] = [
            {"task_id": t["id"], "department": t["department_name"], "reason": t["blocker_reason"]}
            for t in tasks
            if t["status"] == "BLOCKED"
        ]
        active_tasks = [t for t in tasks if t["status"] not in ("COMPLETED", "CANCELLED")]
        ep["highest_priority_task"] = max(active_tasks, key=lambda x: x["priority_score"]) if active_tasks else None
        ep["can_depart"] = (
            ep["status"] not in ("DEPARTED", "CANCELLED")
            and len(tasks) > 0
            and all(t["status"] == "COMPLETED" for t in tasks if t["is_mandatory"])
        )
        ep["estimate"] = compute_episode_estimate(tasks)
        results.append(ep)

    return results


def get_episode_detail(conn: sqlite3.Connection, episode_id: int) -> dict[str, Any]:
    """Return a single enriched episode including chronological events and audit trail."""
    episodes = list_episodes(conn)
    ep = next((e for e in episodes if e["id"] == episode_id), None)
    if not ep:
        raise HTTPException(status_code=404, detail="Discharge episode not found")

    events = conn.execute(
        """
        SELECT te.*, u.full_name AS actor_name, u.role AS actor_role, t.title AS task_title
        FROM task_events te
        LEFT JOIN users u ON u.id = te.actor_id
        LEFT JOIN tasks t ON t.id = te.task_id
        WHERE te.episode_id = ?
        ORDER BY te.created_at DESC, te.id DESC
        """,
        (episode_id,),
    ).fetchall()
    ep["events"] = [dict(r) for r in events]

    audits = conn.execute(
        """
        SELECT * FROM audit_logs
        WHERE episode_id = ?
        ORDER BY created_at DESC, id DESC
        """,
        (episode_id,),
    ).fetchall()
    ep["audit_logs"] = [dict(r) for r in audits]
    return ep


def list_department_tasks(conn: sqlite3.Connection, actor: dict[str, Any], scope: str = "department") -> list[dict[str, Any]]:
    """Return priority-sorted work queue tasks scoped to the logged-in user's permissions."""
    now = utc_now()
    evaluate_sla_alerts(conn, now)
    by_dept, staff_load = _load_dept_staff_and_load(conn)

    where_clauses = ["e.status NOT IN ('CANCELLED')"]
    params: list[Any] = []

    if actor["role"] in ("BILLING", "PHARMACY", "NURSING", "TRANSPORT"):
        where_clauses.append("t.department_id = ?")
        params.append(actor["department_id"])
    elif actor["role"] == "DOCTOR":
        raise HTTPException(status_code=403, detail="Doctors initiate discharges rather than working clearance queues")

    if scope == "mine":
        where_clauses.append("t.assigned_to = ?")
        params.append(actor["id"])
    elif scope == "unassigned":
        where_clauses.append("t.assigned_to IS NULL")

    sql = f"""
        SELECT t.*, d.code AS department_code, d.name AS department_name, d.default_est_minutes,
               u.full_name AS assigned_to_name,
               e.episode_code, e.status AS episode_status, e.approved_at, e.operational_priority,
               p.patient_code, p.display_label, a.ward, a.bed
        FROM tasks t
        JOIN departments d ON d.id = t.department_id
        JOIN discharge_episodes e ON e.id = t.episode_id
        JOIN patients p ON p.id = e.patient_id
        JOIN admissions a ON a.id = e.admission_id
        LEFT JOIN users u ON u.id = t.assigned_to
        WHERE {' AND '.join(where_clauses)}
    """
    rows = conn.execute(sql, params).fetchall()

    enriched: list[dict[str, Any]] = []
    for row in rows:
        t = dict(row)
        sla = compute_sla_metrics(t, now)
        t.update(sla)
        ep_elapsed = _minutes_between(t["approved_at"], now)
        prio = compute_priority_details(
            t,
            sla,
            ep_elapsed,
            t["operational_priority"],
            by_dept.get(t["department_id"], []),
            staff_load,
        )
        t.update(prio)
        unmet = _check_dependencies_met(conn, t["id"])
        t["dependencies_met"] = len(unmet) == 0
        t["unmet_dependencies"] = unmet
        enriched.append(t)

    enriched.sort(key=lambda x: (x["status"] == "COMPLETED", -x["priority_score"], x["id"]))
    return enriched


def compute_analytics(conn: sqlite3.Connection) -> dict[str, Any]:
    """Compute operational analytics strictly from stored database records."""
    now = utc_now()
    episodes = conn.execute("SELECT * FROM discharge_episodes").fetchall()
    depts = conn.execute("SELECT * FROM departments ORDER BY id").fetchall()
    tasks = conn.execute(
        """
        SELECT t.*, d.code AS department_code, d.name AS department_name
        FROM tasks t
        JOIN departments d ON d.id = t.department_id
        """
    ).fetchall()

    active_count = sum(1 for e in episodes if e["status"] not in ("DEPARTED", "CANCELLED"))
    completed_eps = [e for e in episodes if e["status"] == "DEPARTED" and e["departed_at"] and e["approved_at"]]
    cancelled_count = sum(1 for e in episodes if e["status"] == "CANCELLED")

    turnarounds: list[float] = []
    for e in completed_eps:
        app_dt = parse_utc(e["approved_at"])
        dep_dt = parse_utc(e["departed_at"])
        if app_dt and dep_dt:
            turnarounds.append(max(0.0, (dep_dt - app_dt).total_seconds() / 60.0))

    avg_turnaround = round(sum(turnarounds) / len(turnarounds), 1) if turnarounds else None
    med_turnaround = round(median(turnarounds), 1) if turnarounds else None
    post_approval_bed_hours = round(sum(turnarounds) / 60.0, 2)

    dept_stats: list[dict[str, Any]] = []
    bottleneck_counts: dict[str, int] = {}
    total_sla_breaches = 0

    for d in depts:
        d_tasks = [dict(t) for t in tasks if t["department_id"] == d["id"] and t["status"] != "CANCELLED"]
        durations: list[float] = []
        breaches = 0
        blocked_or_overdue = 0

        for t in d_tasks:
            sla = compute_sla_metrics(t, now)
            if sla["sla_breached"]:
                breaches += 1
            if t["status"] == "BLOCKED" or sla["sla_state"] == "CRITICAL":
                blocked_or_overdue += 1
            if t["status"] == "COMPLETED" and t["started_at"] and t["completed_at"]:
                s_dt = parse_utc(t["started_at"])
                c_dt = parse_utc(t["completed_at"])
                if s_dt and c_dt:
                    durations.append(max(0.0, (c_dt - s_dt).total_seconds() / 60.0))

        total_sla_breaches += breaches
        if blocked_or_overdue > 0:
            bottleneck_counts[d["name"]] = blocked_or_overdue

        dept_stats.append(
            {
                "department_code": d["code"],
                "department_name": d["name"],
                "configured_sla_minutes": d["sla_minutes"],
                "total_tasks": len(d_tasks),
                "completed_tasks": sum(1 for t in d_tasks if t["status"] == "COMPLETED"),
                "active_tasks": sum(1 for t in d_tasks if t["status"] in ("PENDING", "IN_PROGRESS", "BLOCKED")),
                "blocked_tasks": sum(1 for t in d_tasks if t["status"] == "BLOCKED"),
                "sla_breaches": breaches,
                "avg_task_duration_minutes": round(sum(durations) / len(durations), 1) if durations else None,
            }
        )

    most_frequent_bottleneck = max(bottleneck_counts.items(), key=lambda kv: kv[1])[0] if bottleneck_counts else "None observed"

    # Theoretical sequential vs parallel baseline using configured demo department SLAs (Problem M)
    clearance_slas = [d["sla_minutes"] for d in depts if d["is_clearance_dept"]]
    sequential_baseline = sum(clearance_slas)
    parallel_baseline = max(clearance_slas) if clearance_slas else 0

    return {
        "reporting_note": "Derived strictly from stored synthetic demo records. Incomplete episodes are excluded from completed turnaround averages.",
        "summary": {
            "active_episodes": active_count,
            "completed_episodes": len(completed_eps),
            "cancelled_episodes": cancelled_count,
            "avg_turnaround_minutes": avg_turnaround,
            "median_turnaround_minutes": med_turnaround,
            "post_approval_bed_hours": post_approval_bed_hours,
            "total_sla_breaches": total_sla_breaches,
            "most_frequent_bottleneck": most_frequent_bottleneck,
        },
        "department_metrics": dept_stats,
        "process_comparison": {
            "assumption_note": "Theoretical illustration comparing configured demo clearance SLAs sequentially vs in parallel (not a clinical or real-hospital measurement).",
            "sequential_minutes": sequential_baseline,
            "parallel_minutes": parallel_baseline,
            "breakdown": [
                {"department": d["name"], "demo_sla_minutes": d["sla_minutes"]}
                for d in depts
                if d["is_clearance_dept"]
            ],
        },
    }
