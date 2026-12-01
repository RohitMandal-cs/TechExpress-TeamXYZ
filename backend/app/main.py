"""FastAPI REST API for WardLine Discharge Coordination & Flow Intelligence."""

from __future__ import annotations

import os
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .auth import create_access_token, get_current_user, require_roles, verify_password
from .db import connect, init_db, transaction, utc_iso
from .seed import seed_demo_data
from .workflow import (
    cancel_episode,
    compute_analytics,
    evaluate_sla_alerts,
    get_episode_detail,
    initiate_discharge,
    list_department_tasks,
    list_episodes,
    record_audit,
    record_final_departure,
    transition_task,
)


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1)
    password: str = Field(..., min_length=1)


class InitiateDischargeRequest(BaseModel):
    admission_id: int
    operational_priority: Literal["STANDARD", "EXPEDITED"] = "STANDARD"
    clinical_note: str = ""


class TaskActionRequest(BaseModel):
    action: Literal["assign", "reassign", "start", "block", "resume", "complete"]
    note: str = ""
    target_user_id: int | None = None
    expected_version: int | None = None


class DepartRequest(BaseModel):
    departure_note: str = ""


class CancelEpisodeRequest(BaseModel):
    reason: str = Field(..., min_length=1)


class UpdateSlaRequest(BaseModel):
    sla_minutes: int = Field(..., ge=5, le=240)
    default_est_minutes: int | None = Field(default=None, ge=5, le=240)


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    with transaction() as conn:
        seed_demo_data(conn, force_reset=False)
    yield


app = FastAPI(
    title="WardLine Discharge Coordination API",
    version="1.0.0",
    description="Role-based hospital discharge coordination, SLA bottleneck monitoring, and clearance workflow engine (synthetic demo data).",
    lifespan=lifespan,
)

cors_origins = os.environ.get("WARDLINE_CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in cors_origins if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check() -> dict:
    return {"status": "ok", "service": "wardline-api", "data_mode": "synthetic-demo"}


@app.post("/api/auth/login")
def login(body: LoginRequest) -> dict:
    with transaction() as conn:
        row = conn.execute(
            """
            SELECT u.*, d.code AS department_code, d.name AS department_name
            FROM users u
            LEFT JOIN departments d ON d.id = u.department_id
            WHERE u.username = ?
            """,
            (body.username.strip(),),
        ).fetchone()
        if not row or not row["is_active"] or not verify_password(body.password, row["password_hash"]):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")

        user = {
            "id": row["id"],
            "username": row["username"],
            "full_name": row["full_name"],
            "role": row["role"],
            "department_id": row["department_id"],
            "department_code": row["department_code"],
            "department_name": row["department_name"],
        }
        record_audit(conn, user, "STAFF_LOGIN", "user", user["id"], None, None, "AUTHENTICATED", "Staff session started")
        token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": user}


@app.get("/api/auth/me")
def current_user_profile(user: dict = Depends(get_current_user)) -> dict:
    return {"user": user}


@app.get("/api/departments")
def get_departments(_: dict = Depends(get_current_user)) -> dict:
    conn = connect()
    try:
        rows = conn.execute("SELECT * FROM departments ORDER BY id").fetchall()
        return {"departments": [dict(r) for r in rows], "note": "Configurable demo SLA settings"}
    finally:
        conn.close()


@app.patch("/api/departments/{dept_code}/sla")
def update_department_sla(
    dept_code: str,
    body: UpdateSlaRequest,
    user: dict = Depends(require_roles("COORDINATOR", "ADMIN", "SUPERVISOR")),
) -> dict:
    with transaction() as conn:
        dept = conn.execute("SELECT * FROM departments WHERE code = ?", (dept_code.upper(),)).fetchone()
        if not dept:
            raise HTTPException(status_code=404, detail="Department not found")
        est = body.default_est_minutes if body.default_est_minutes is not None else dept["default_est_minutes"]
        conn.execute(
            "UPDATE departments SET sla_minutes = ?, default_est_minutes = ? WHERE id = ?",
            (body.sla_minutes, est, dept["id"]),
        )
        conn.execute(
            "UPDATE tasks SET sla_minutes = ? WHERE department_id = ? AND status IN ('PENDING', 'IN_PROGRESS', 'BLOCKED')",
            (body.sla_minutes, dept["id"]),
        )
        record_audit(
            conn,
            user,
            "SLA_CONFIG_UPDATED",
            "department",
            dept["id"],
            None,
            str(dept["sla_minutes"]),
            str(body.sla_minutes),
            f"Updated {dept['name']} demo SLA to {body.sla_minutes}m",
        )
        updated = dict(conn.execute("SELECT * FROM departments WHERE id = ?", (dept["id"],)).fetchone())
        return {"department": updated}


@app.get("/api/admissions")
def get_admissions(
    user: dict = Depends(require_roles("DOCTOR", "COORDINATOR", "SUPERVISOR", "ADMIN")),
) -> dict:
    conn = connect()
    try:
        rows = conn.execute(
            """
            SELECT a.*, p.patient_code, p.display_label, p.is_synthetic,
                   u.full_name AS attending_doctor_name,
                   (SELECT e.episode_code FROM discharge_episodes e
                    WHERE e.admission_id = a.id AND e.status != 'CANCELLED'
                    ORDER BY e.id DESC LIMIT 1) AS active_episode_code
            FROM admissions a
            JOIN patients p ON p.id = a.patient_id
            LEFT JOIN users u ON u.id = a.attending_doctor_id
            ORDER BY CASE a.status WHEN 'ADMITTED' THEN 0 WHEN 'DISCHARGE_INITIATED' THEN 1 ELSE 2 END, a.id
            """
        ).fetchall()
        return {"admissions": [dict(r) for r in rows]}
    finally:
        conn.close()


@app.post("/api/episodes", status_code=status.HTTP_201_CREATED)
def create_discharge_episode(
    body: InitiateDischargeRequest,
    user: dict = Depends(require_roles("DOCTOR")),
) -> dict:
    with transaction() as conn:
        episode = initiate_discharge(conn, user, body.admission_id, body.operational_priority, body.clinical_note)
        return {"episode": episode}


@app.get("/api/episodes")
def get_episodes(
    status_filter: str | None = Query(default=None, alias="status"),
    department: str | None = Query(default=None),
    search: str | None = Query(default=None),
    user: dict = Depends(require_roles("DOCTOR", "COORDINATOR", "SUPERVISOR", "ADMIN")),
) -> dict:
    with transaction() as conn:
        episodes = list_episodes(conn, status_filter=status_filter, department_filter=department, search=search)
        return {"episodes": episodes, "synced_at": utc_iso()}


@app.get("/api/episodes/{episode_id}")
def get_episode(
    episode_id: int,
    user: dict = Depends(get_current_user),
) -> dict:
    with transaction() as conn:
        ep = get_episode_detail(conn, episode_id)
        if user["role"] in ("BILLING", "PHARMACY", "NURSING", "TRANSPORT"):
            # Department staff only view their own department task details inside an episode
            ep["tasks"] = [t for t in ep["tasks"] if t["department_id"] == user["department_id"]]
        return {"episode": ep}


@app.post("/api/episodes/{episode_id}/depart")
def depart_episode(
    episode_id: int,
    body: DepartRequest,
    user: dict = Depends(require_roles("COORDINATOR", "ADMIN")),
) -> dict:
    with transaction() as conn:
        ep = record_final_departure(conn, user, episode_id, body.departure_note)
        return {"episode": ep}


@app.post("/api/episodes/{episode_id}/cancel")
def cancel_discharge_episode(
    episode_id: int,
    body: CancelEpisodeRequest,
    user: dict = Depends(require_roles("DOCTOR", "COORDINATOR", "ADMIN")),
) -> dict:
    with transaction() as conn:
        ep = cancel_episode(conn, user, episode_id, body.reason)
        return {"episode": ep}


@app.get("/api/tasks")
def get_tasks(
    scope: Literal["department", "mine", "unassigned"] = Query(default="department"),
    user: dict = Depends(require_roles("BILLING", "PHARMACY", "NURSING", "TRANSPORT", "COORDINATOR", "SUPERVISOR", "ADMIN")),
) -> dict:
    with transaction() as conn:
        tasks = list_department_tasks(conn, user, scope=scope)
        return {"tasks": tasks, "synced_at": utc_iso()}


@app.post("/api/tasks/{task_id}/action")
def perform_task_action(
    task_id: int,
    body: TaskActionRequest,
    user: dict = Depends(require_roles("BILLING", "PHARMACY", "NURSING", "TRANSPORT", "COORDINATOR", "SUPERVISOR", "ADMIN")),
) -> dict:
    with transaction() as conn:
        ep = transition_task(
            conn,
            user,
            task_id,
            action=body.action,
            note=body.note,
            target_user_id=body.target_user_id,
            expected_version=body.expected_version,
        )
        return {"episode": ep}


@app.get("/api/bottlenecks")
def get_bottlenecks(
    user: dict = Depends(require_roles("COORDINATOR", "SUPERVISOR", "ADMIN")),
) -> dict:
    with transaction() as conn:
        episodes = list_episodes(conn)
        bottlenecks = []
        for ep in episodes:
            if ep["status"] in ("DEPARTED", "CANCELLED"):
                continue
            for t in ep["tasks"]:
                if t["sla_state"] in ("WARNING", "CRITICAL", "BLOCKED"):
                    bottlenecks.append(
                        {
                            "episode_id": ep["id"],
                            "episode_code": ep["episode_code"],
                            "patient_code": ep["patient_code"],
                            "ward": ep["ward"],
                            "bed": ep["bed"],
                            "task_id": t["id"],
                            "task_title": t["title"],
                            "department": t["department_name"],
                            "department_code": t["department_code"],
                            "assigned_to": t["assigned_to_name"] or "Unassigned",
                            "sla_state": t["sla_state"],
                            "elapsed_minutes": t["elapsed_minutes"],
                            "sla_minutes": t["sla_minutes"],
                            "blocker_reason": t["blocker_reason"],
                            "priority_score": t["priority_score"],
                        }
                    )
        bottlenecks.sort(key=lambda b: (b["sla_state"] != "CRITICAL", b["sla_state"] != "BLOCKED", -b["priority_score"]))
        return {"bottlenecks": bottlenecks, "synced_at": utc_iso()}


@app.get("/api/alerts")
def get_alerts(
    include_acknowledged: bool = Query(default=False),
    user: dict = Depends(get_current_user),
) -> dict:
    with transaction() as conn:
        evaluate_sla_alerts(conn)
        where = ["1=1"]
        params: list = []
        if not include_acknowledged:
            where.append("a.acknowledged_at IS NULL")
        if user["role"] in ("BILLING", "PHARMACY", "NURSING", "TRANSPORT"):
            where.append("(a.department_code = ? OR a.department_code = 'ALL')")
            params.append(user["department_code"])

        rows = conn.execute(
            f"""
            SELECT a.*, u.full_name AS acknowledged_by_name
            FROM alerts a
            LEFT JOIN users u ON u.id = a.acknowledged_by
            WHERE {' AND '.join(where)}
            ORDER BY a.created_at DESC, a.id DESC
            LIMIT 60
            """,
            params,
        ).fetchall()
        return {"alerts": [dict(r) for r in rows]}


@app.post("/api/alerts/{alert_id}/ack")
def acknowledge_alert(alert_id: int, user: dict = Depends(get_current_user)) -> dict:
    with transaction() as conn:
        row = conn.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Alert not found")
        if user["role"] in ("BILLING", "PHARMACY", "NURSING", "TRANSPORT"):
            if row["department_code"] not in (user["department_code"], "ALL"):
                raise HTTPException(status_code=403, detail="Cannot acknowledge alert for another department")
        if not row["acknowledged_at"]:
            now_iso = utc_iso()
            conn.execute(
                "UPDATE alerts SET acknowledged_at = ?, acknowledged_by = ? WHERE id = ?",
                (now_iso, user["id"], alert_id),
            )
            record_audit(conn, user, "ALERT_ACKNOWLEDGED", "alert", alert_id, row["episode_id"], "UNACKED", "ACKED", row["message"], now_iso)
        return {"status": "acknowledged", "alert_id": alert_id}


@app.get("/api/analytics")
def get_analytics(
    user: dict = Depends(require_roles("COORDINATOR", "SUPERVISOR", "ADMIN")),
) -> dict:
    conn = connect()
    try:
        return compute_analytics(conn)
    finally:
        conn.close()


@app.get("/api/users/department-staff")
def get_department_staff(
    user: dict = Depends(require_roles("COORDINATOR", "SUPERVISOR", "ADMIN")),
) -> dict:
    conn = connect()
    try:
        rows = conn.execute(
            """
            SELECT u.id, u.username, u.full_name, u.role, u.department_id, d.code AS department_code
            FROM users u
            JOIN departments d ON d.id = u.department_id
            WHERE u.is_active = 1
            ORDER BY d.id, u.id
            """
        ).fetchall()
        return {"staff": [dict(r) for r in rows]}
    finally:
        conn.close()


@app.post("/api/demo/reset")
def reset_demo(user: dict = Depends(require_roles("COORDINATOR", "ADMIN"))) -> dict:
    with transaction() as conn:
        seed_demo_data(conn, force_reset=True)
        record_audit(conn, user, "DEMO_DATA_RESET", "system", 0, None, None, "RESET", "Synthetic demo dataset reset")
    return {"status": "reset_complete"}
