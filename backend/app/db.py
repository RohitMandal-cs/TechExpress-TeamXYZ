"""Database connection, transaction management, and relational schema for WardLine."""

from __future__ import annotations

import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "wardline.db"


def get_db_path() -> str:
    """Return configured SQLite database file path."""
    return os.environ.get("WARDLINE_DB_PATH", str(DEFAULT_DB_PATH))


def utc_now() -> datetime:
    """Return current timezone-aware UTC datetime."""
    return datetime.now(timezone.utc)


def utc_iso(dt: datetime | None = None) -> str:
    """Serialize a UTC datetime to ISO-8601 string with Z suffix."""
    val = dt or utc_now()
    if val.tzinfo is None:
        val = val.replace(tzinfo=timezone.utc)
    return val.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_utc(ts: str | None) -> datetime | None:
    """Parse an ISO-8601 UTC timestamp string into an aware datetime."""
    if not ts:
        return None
    normalized = ts.replace("Z", "+00:00")
    dt = datetime.fromisoformat(normalized)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def connect(db_path: str | None = None) -> sqlite3.Connection:
    """Create a configured SQLite connection with foreign keys enabled."""
    path = db_path or get_db_path()
    conn = sqlite3.connect(path, check_same_thread=False, timeout=15.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


@contextmanager
def transaction(db_path: str | None = None) -> Iterator[sqlite3.Connection]:
    """Yield a connection inside an explicit database transaction."""
    conn = connect(db_path)
    try:
        conn.execute("BEGIN IMMEDIATE;")
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS departments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    sla_minutes INTEGER NOT NULL CHECK (sla_minutes > 0),
    warning_ratio REAL NOT NULL DEFAULT 0.75 CHECK (warning_ratio > 0 AND warning_ratio < 1),
    default_est_minutes INTEGER NOT NULL CHECK (default_est_minutes > 0),
    is_clearance_dept INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (
        role IN ('DOCTOR', 'BILLING', 'PHARMACY', 'NURSING', 'TRANSPORT', 'COORDINATOR', 'SUPERVISOR', 'ADMIN')
    ),
    department_id INTEGER REFERENCES departments(id),
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS patients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_code TEXT NOT NULL UNIQUE,
    display_label TEXT NOT NULL,
    is_synthetic INTEGER NOT NULL DEFAULT 1 CHECK (is_synthetic = 1),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admission_code TEXT NOT NULL UNIQUE,
    patient_id INTEGER NOT NULL REFERENCES patients(id),
    ward TEXT NOT NULL,
    bed TEXT NOT NULL,
    attending_doctor_id INTEGER REFERENCES users(id),
    admitted_at TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('ADMITTED', 'DISCHARGE_INITIATED', 'DISCHARGED')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS discharge_episodes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    episode_code TEXT NOT NULL UNIQUE,
    admission_id INTEGER NOT NULL REFERENCES admissions(id),
    patient_id INTEGER NOT NULL REFERENCES patients(id),
    status TEXT NOT NULL CHECK (
        status IN (
            'MEDICALLY_READY',
            'CLEARANCE_IN_PROGRESS',
            'BLOCKED',
            'READY_TO_LEAVE',
            'DEPARTED',
            'CANCELLED'
        )
    ),
    operational_priority TEXT NOT NULL DEFAULT 'STANDARD' CHECK (
        operational_priority IN ('STANDARD', 'EXPEDITED')
    ),
    approved_by INTEGER NOT NULL REFERENCES users(id),
    approved_at TEXT NOT NULL,
    clinical_note TEXT NOT NULL DEFAULT '',
    departed_at TEXT,
    departed_by INTEGER REFERENCES users(id),
    departure_note TEXT,
    cancelled_at TEXT,
    cancelled_by INTEGER REFERENCES users(id),
    cancellation_reason TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    episode_id INTEGER NOT NULL REFERENCES discharge_episodes(id) ON DELETE CASCADE,
    department_id INTEGER NOT NULL REFERENCES departments(id),
    task_type TEXT NOT NULL,
    title TEXT NOT NULL,
    is_mandatory INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL CHECK (
        status IN ('PENDING', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED')
    ),
    assigned_to INTEGER REFERENCES users(id),
    sla_minutes INTEGER NOT NULL CHECK (sla_minutes > 0),
    warning_ratio REAL NOT NULL DEFAULT 0.75,
    started_at TEXT,
    completed_at TEXT,
    completed_by INTEGER REFERENCES users(id),
    completion_note TEXT,
    blocker_reason TEXT,
    blocked_at TEXT,
    blocked_by INTEGER REFERENCES users(id),
    resolution_note TEXT,
    resolved_at TEXT,
    resolved_by INTEGER REFERENCES users(id),
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(episode_id, task_type)
);

CREATE TABLE IF NOT EXISTS task_dependencies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    depends_on_task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    CHECK (task_id != depends_on_task_id),
    UNIQUE(task_id, depends_on_task_id)
);

CREATE TABLE IF NOT EXISTS task_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    episode_id INTEGER NOT NULL REFERENCES discharge_episodes(id) ON DELETE CASCADE,
    task_id INTEGER REFERENCES tasks(id) ON DELETE CASCADE,
    actor_id INTEGER REFERENCES users(id),
    event_type TEXT NOT NULL,
    previous_state TEXT,
    new_state TEXT,
    reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_key TEXT NOT NULL UNIQUE,
    event_type TEXT NOT NULL CHECK (
        event_type IN ('discharge_created', 'task_warning', 'task_overdue', 'task_blocked', 'discharge_departed')
    ),
    severity TEXT NOT NULL CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL')),
    episode_id INTEGER NOT NULL REFERENCES discharge_episodes(id) ON DELETE CASCADE,
    task_id INTEGER REFERENCES tasks(id) ON DELETE CASCADE,
    department_code TEXT NOT NULL,
    target_role TEXT NOT NULL,
    message TEXT NOT NULL,
    acknowledged_at TEXT,
    acknowledged_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id INTEGER REFERENCES users(id),
    actor_username TEXT NOT NULL,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id INTEGER NOT NULL,
    episode_id INTEGER REFERENCES discharge_episodes(id) ON DELETE SET NULL,
    previous_state TEXT,
    new_state TEXT,
    detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_admissions_status ON admissions(status);
CREATE INDEX IF NOT EXISTS idx_episodes_status ON discharge_episodes(status);
CREATE INDEX IF NOT EXISTS idx_tasks_episode ON tasks(episode_id);
CREATE INDEX IF NOT EXISTS idx_tasks_dept_status ON tasks(department_id, status);
CREATE INDEX IF NOT EXISTS idx_alerts_ack ON alerts(acknowledged_at, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_episode ON audit_logs(episode_id, created_at);
"""


def init_db(db_path: str | None = None) -> None:
    """Create all tables and indexes if they do not already exist."""
    conn = connect(db_path)
    try:
        conn.executescript(SCHEMA_SQL)
        conn.commit()
    finally:
        conn.close()
