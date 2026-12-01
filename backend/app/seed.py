"""Idempotent synthetic demo seed data for WardLine."""

from __future__ import annotations

import sqlite3
from datetime import timedelta

from .auth import hash_password
from .db import utc_iso, utc_now
from .workflow import (
    CLEARANCE_TASK_BLUEPRINTS,
    FINAL_TASK_BLUEPRINT,
    evaluate_sla_alerts,
    recompute_episode_status,
    record_audit,
    record_task_event,
)

DEMO_PASSWORD = "wardline-demo"

DEMO_DEPARTMENTS = [
    ("BILLING", "Billing & Accounts", 30, 0.75, 22, 1),
    ("PHARMACY", "Pharmacy Returns", 20, 0.75, 15, 1),
    ("NURSING", "Ward Nursing", 25, 0.75, 18, 1),
    ("TRANSPORT", "Patient Transport", 20, 0.75, 14, 1),
    ("COORDINATOR", "Discharge Coordination", 15, 0.75, 10, 0),
]

DEMO_USERS = [
    ("doctor1", "Dr. Ananya Sen (Demo)", "DOCTOR", None),
    ("billing1", "Rohan Verma (Billing)", "BILLING", "BILLING"),
    ("pharmacy1", "Meera Nair (Pharmacy)", "PHARMACY", "PHARMACY"),
    ("nursing1", "Sister Kavita Rao (Nursing)", "NURSING", "NURSING"),
    ("transport1", "Arjun Das (Transport)", "TRANSPORT", "TRANSPORT"),
    ("coord1", "Priya Sharma (Coordinator)", "COORDINATOR", "COORDINATOR"),
    ("supervisor1", "Vikram Joshi (Supervisor)", "SUPERVISOR", None),
    ("admin1", "WardLine Ops Admin", "ADMIN", None),
]

DEMO_PATIENTS = [
    ("SYN-PT-101", "Synthetic Patient 101", "Ward A - General Med", "A-101"),
    ("SYN-PT-102", "Synthetic Patient 102", "Ward B - Surgical", "B-204"),
    ("SYN-PT-103", "Synthetic Patient 103", "Ward C - Cardiology", "C-302"),
    ("SYN-PT-104", "Synthetic Patient 104", "Ward B - Surgical", "B-208"),
    ("SYN-PT-105", "Synthetic Patient 105", "Ward A - General Med", "A-109"),
    ("SYN-PT-106", "Synthetic Patient 106", "Ward C - Cardiology", "C-305"),
    ("SYN-PT-107", "Synthetic Patient 107", "Ward A - General Med", "A-112"),
    ("SYN-PT-108", "Synthetic Patient 108", "Ward B - Surgical", "B-211"),
    ("SYN-PT-109", "Synthetic Patient 109", "Ward C - Cardiology", "C-309"),
    ("SYN-PT-110", "Synthetic Patient 110", "Ward A - General Med", "A-115"),
    ("SYN-PT-111", "Synthetic Patient 111", "Ward B - Surgical", "B-214"),
    ("SYN-PT-112", "Synthetic Patient 112", "Ward C - Cardiology", "C-312"),
    ("SYN-PT-113", "Synthetic Patient 113", "Ward A - General Med", "A-118"),
    ("SYN-PT-114", "Synthetic Patient 114", "Ward B - Surgical", "B-219"),
    ("SYN-PT-115", "Synthetic Patient 115", "Ward C - Cardiology", "C-316"),
    ("SYN-PT-116", "Synthetic Patient 116", "Ward A - General Med", "A-121"),
]


def seed_demo_data(conn: sqlite3.Connection, force_reset: bool = False) -> bool:
    """Populate synthetic hospital demo data if empty (or wipe and reseed when force_reset=True)."""
    if force_reset:
        for tbl in (
            "audit_logs",
            "alerts",
            "task_events",
            "task_dependencies",
            "tasks",
            "discharge_episodes",
            "admissions",
            "patients",
            "users",
            "departments",
        ):
            conn.execute(f"DELETE FROM {tbl}")
            conn.execute("DELETE FROM sqlite_sequence WHERE name = ?", (tbl,))

    existing_users = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    if existing_users > 0:
        return False

    now = utc_now()
    now_iso = utc_iso(now)

    dept_ids: dict[str, int] = {}
    for code, name, sla, warn, est, is_clear in DEMO_DEPARTMENTS:
        cur = conn.execute(
            """
            INSERT INTO departments (code, name, sla_minutes, warning_ratio, default_est_minutes, is_clearance_dept, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (code, name, sla, warn, est, is_clear, now_iso),
        )
        dept_ids[code] = cur.lastrowid

    pw_hash = hash_password(DEMO_PASSWORD)
    user_ids: dict[str, int] = {}
    for uname, full_name, role, dept_code in DEMO_USERS:
        cur = conn.execute(
            """
            INSERT INTO users (username, full_name, password_hash, role, department_id, is_active, created_at)
            VALUES (?, ?, ?, ?, ?, 1, ?)
            """,
            (uname, full_name, pw_hash, role, dept_ids[dept_code] if dept_code else None, now_iso),
        )
        user_ids[uname] = cur.lastrowid

    doc_id = user_ids["doctor1"]
    coord_id = user_ids["coord1"]
    doc_actor = {"id": doc_id, "username": "doctor1", "role": "DOCTOR"}
    coord_actor = {"id": coord_id, "username": "coord1", "role": "COORDINATOR"}

    adm_ids: dict[str, int] = {}
    patient_ids: dict[str, int] = {}
    for idx, (pcode, plabel, ward, bed) in enumerate(DEMO_PATIENTS, start=1):
        p_cur = conn.execute(
            "INSERT INTO patients (patient_code, display_label, is_synthetic, created_at) VALUES (?, ?, 1, ?)",
            (pcode, plabel, now_iso),
        )
        pid = p_cur.lastrowid
        patient_ids[pcode] = pid
        adm_ts = utc_iso(now - timedelta(days=2, hours=idx))
        a_cur = conn.execute(
            """
            INSERT INTO admissions (admission_code, patient_id, ward, bed, attending_doctor_id, admitted_at, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, 'ADMITTED', ?, ?)
            """,
            (f"ADM-2026-{idx:03d}", pid, ward, bed, doc_id, adm_ts, adm_ts, now_iso),
        )
        adm_ids[pcode] = a_cur.lastrowid

    def _create_seeded_episode(
        ep_code: str,
        pcode: str,
        approved_ago_min: int,
        priority: str,
        note: str,
        task_overrides: dict[str, dict],
        departed_ago_min: int | None = None,
    ) -> int:
        app_dt = now - timedelta(minutes=approved_ago_min)
        app_iso = utc_iso(app_dt)
        dep_iso = utc_iso(now - timedelta(minutes=departed_ago_min)) if departed_ago_min is not None else None
        ep_status = "DEPARTED" if dep_iso else "CLEARANCE_IN_PROGRESS"

        ep_cur = conn.execute(
            """
            INSERT INTO discharge_episodes (
                episode_code, admission_id, patient_id, status, operational_priority,
                approved_by, approved_at, clinical_note, departed_at, departed_by, departure_note,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                ep_code,
                adm_ids[pcode],
                patient_ids[pcode],
                ep_status,
                priority,
                doc_id,
                app_iso,
                note,
                dep_iso,
                coord_id if dep_iso else None,
                "Synthetic completed discharge episode" if dep_iso else None,
                app_iso,
                dep_iso or now_iso,
            ),
        )
        ep_id = ep_cur.lastrowid
        adm_state = "DISCHARGED" if dep_iso else "DISCHARGE_INITIATED"
        conn.execute("UPDATE admissions SET status = ?, updated_at = ? WHERE id = ?", (adm_state, now_iso, adm_ids[pcode]))

        dept_sla = {d[0]: (d[2], d[3]) for d in DEMO_DEPARTMENTS}
        parallel_ids: list[int] = []
        for dept_code, ttype, title in CLEARANCE_TASK_BLUEPRINTS + [FINAL_TASK_BLUEPRINT]:
            ov = task_overrides.get(dept_code, {})
            sla_m, warn_r = dept_sla[dept_code]
            t_status = ov.get("status", "PENDING")
            assigned_uname = ov.get("assigned")
            assigned_uid = user_ids[assigned_uname] if assigned_uname else None
            started_iso = utc_iso(app_dt + timedelta(minutes=ov["start_offset"])) if "start_offset" in ov else None
            completed_iso = utc_iso(app_dt + timedelta(minutes=ov["end_offset"])) if "end_offset" in ov else None
            blocked_iso = utc_iso(app_dt + timedelta(minutes=ov["block_offset"])) if "block_offset" in ov else None

            t_cur = conn.execute(
                """
                INSERT INTO tasks (
                    episode_id, department_id, task_type, title, is_mandatory, status,
                    assigned_to, sla_minutes, warning_ratio, started_at, completed_at, completed_by,
                    completion_note, blocker_reason, blocked_at, blocked_by, created_at, updated_at
                ) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    ep_id,
                    dept_ids[dept_code],
                    ttype,
                    title,
                    t_status,
                    assigned_uid,
                    sla_m,
                    warn_r,
                    started_iso,
                    completed_iso,
                    assigned_uid if t_status == "COMPLETED" else None,
                    ov.get("comp_note"),
                    ov.get("blocker_reason"),
                    blocked_iso,
                    assigned_uid if t_status == "BLOCKED" else None,
                    app_iso,
                    completed_iso or blocked_iso or started_iso or app_iso,
                ),
            )
            tid = t_cur.lastrowid
            if dept_code != "COORDINATOR":
                parallel_ids.append(tid)
            else:
                for pid_dep in parallel_ids:
                    conn.execute(
                        "INSERT INTO task_dependencies (task_id, depends_on_task_id, created_at) VALUES (?, ?, ?)",
                        (tid, pid_dep, app_iso),
                    )
            record_task_event(conn, ep_id, tid, doc_id, "TASK_CREATED", None, "PENDING", "Generated on medical approval", app_iso)
            if t_status == "BLOCKED":
                record_task_event(conn, ep_id, tid, assigned_uid, "TASK_BLOCKED", "IN_PROGRESS", "BLOCKED", ov.get("blocker_reason", ""), blocked_iso or app_iso)
            elif t_status == "COMPLETED":
                record_task_event(conn, ep_id, tid, assigned_uid, "TASK_COMPLETED", "IN_PROGRESS", "COMPLETED", ov.get("comp_note", "Cleared"), completed_iso or app_iso)

        record_audit(conn, doc_actor, "DISCHARGE_INITIATED", "discharge_episode", ep_id, ep_id, None, "CLEARANCE_IN_PROGRESS", f"Approved for {pcode}", app_iso)
        if dep_iso:
            record_audit(conn, coord_actor, "DISCHARGE_DEPARTED", "discharge_episode", ep_id, ep_id, "READY_TO_LEAVE", "DEPARTED", "Seeded completed episode", dep_iso)
        else:
            recompute_episode_status(conn, ep_id)
        return ep_id

    # 1 & 2: Completed (DEPARTED) episodes for real analytics
    _create_seeded_episode(
        "EP-2026-001", "SYN-PT-101", approved_ago_min=185, departed_ago_min=140, priority="STANDARD",
        note="Synthetic medical clearance signed",
        task_overrides={
            "BILLING": {"status": "COMPLETED", "assigned": "billing1", "start_offset": 4, "end_offset": 26, "comp_note": "Zero balance verified"},
            "PHARMACY": {"status": "COMPLETED", "assigned": "pharmacy1", "start_offset": 3, "end_offset": 18, "comp_note": "Unused vials returned"},
            "NURSING": {"status": "COMPLETED", "assigned": "nursing1", "start_offset": 5, "end_offset": 24, "comp_note": "Vitals & instructions logged"},
            "TRANSPORT": {"status": "COMPLETED", "assigned": "transport1", "start_offset": 10, "end_offset": 32, "comp_note": "Wheelchair ready at bay"},
            "COORDINATOR": {"status": "COMPLETED", "assigned": "coord1", "start_offset": 34, "end_offset": 42, "comp_note": "All clearances verified"},
        },
    )
    _create_seeded_episode(
        "EP-2026-002", "SYN-PT-102", approved_ago_min=130, departed_ago_min=72, priority="EXPEDITED",
        note="Synthetic surgical recovery clearance",
        task_overrides={
            "BILLING": {"status": "COMPLETED", "assigned": "billing1", "start_offset": 5, "end_offset": 36, "comp_note": "TPA pre-auth settled"},
            "PHARMACY": {"status": "COMPLETED", "assigned": "pharmacy1", "start_offset": 4, "end_offset": 19, "comp_note": "Take-home meds dispensed"},
            "NURSING": {"status": "COMPLETED", "assigned": "nursing1", "start_offset": 6, "end_offset": 29, "comp_note": "Dressing checked"},
            "TRANSPORT": {"status": "COMPLETED", "assigned": "transport1", "start_offset": 15, "end_offset": 40, "comp_note": "Escort assigned"},
            "COORDINATOR": {"status": "COMPLETED", "assigned": "coord1", "start_offset": 42, "end_offset": 54, "comp_note": "Verified departure"},
        },
    )

    # 3: READY_TO_LEAVE episode (ready for coordinator to click Confirm Physical Departure!)
    _create_seeded_episode(
        "EP-2026-003", "SYN-PT-103", approved_ago_min=34, priority="STANDARD",
        note="Clinically cleared for home discharge",
        task_overrides={
            "BILLING": {"status": "COMPLETED", "assigned": "billing1", "start_offset": 3, "end_offset": 22, "comp_note": "Invoice finalized"},
            "PHARMACY": {"status": "COMPLETED", "assigned": "pharmacy1", "start_offset": 2, "end_offset": 16, "comp_note": "Medication reconciliation done"},
            "NURSING": {"status": "COMPLETED", "assigned": "nursing1", "start_offset": 4, "end_offset": 21, "comp_note": "Summary handed to family"},
            "TRANSPORT": {"status": "COMPLETED", "assigned": "transport1", "start_offset": 8, "end_offset": 24, "comp_note": "Porter waiting outside Ward C"},
            "COORDINATOR": {"status": "COMPLETED", "assigned": "coord1", "start_offset": 25, "end_offset": 30, "comp_note": "Final packet verified"},
        },
    )

    # 4: BLOCKED & CRITICAL OVERDUE episode
    _create_seeded_episode(
        "EP-2026-004", "SYN-PT-104", approved_ago_min=38, priority="EXPEDITED",
        note="Post-op orthopedic ward clearance",
        task_overrides={
            "BILLING": {"status": "IN_PROGRESS", "assigned": "billing1", "start_offset": 6},
            "PHARMACY": {
                "status": "BLOCKED", "assigned": "pharmacy1", "start_offset": 4, "block_offset": 14,
                "blocker_reason": "Awaiting unused IV antibiotic vial reconciliation from Ward B cart",
            },
            "NURSING": {"status": "COMPLETED", "assigned": "nursing1", "start_offset": 5, "end_offset": 24, "comp_note": "Discharge sheet signed"},
            "TRANSPORT": {"status": "PENDING"},
            "COORDINATOR": {"status": "PENDING"},
        },
    )

    # 5: WARNING SLA episode
    _create_seeded_episode(
        "EP-2026-005", "SYN-PT-105", approved_ago_min=24, priority="STANDARD",
        note="General medicine routine discharge",
        task_overrides={
            "BILLING": {"status": "IN_PROGRESS", "assigned": "billing1", "start_offset": 8},
            "PHARMACY": {"status": "COMPLETED", "assigned": "pharmacy1", "start_offset": 3, "end_offset": 15, "comp_note": "No pending returns"},
            "NURSING": {"status": "IN_PROGRESS", "assigned": "nursing1", "start_offset": 7},
            "TRANSPORT": {"status": "PENDING"},
            "COORDINATOR": {"status": "PENDING"},
        },
    )

    # 6: Fresh NORMAL episode
    _create_seeded_episode(
        "EP-2026-006", "SYN-PT-106", approved_ago_min=6, priority="STANDARD",
        note="Cardiology step-down clearance initiated",
        task_overrides={
            "BILLING": {"status": "PENDING"},
            "PHARMACY": {"status": "PENDING"},
            "NURSING": {"status": "IN_PROGRESS", "assigned": "nursing1", "start_offset": 2},
            "TRANSPORT": {"status": "PENDING"},
            "COORDINATOR": {"status": "PENDING"},
        },
    )

    evaluate_sla_alerts(conn, now)
    return True
