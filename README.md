1. WHAT IS WARDLINE?
--------------------
Wardline is a hospital operations coordination app for the work that
happens AFTER a doctor has made and recorded a medical discharge decision.

A discharge often needs several teams to finish separate operational
clearances. Wardline gives those teams a shared view of the work, shows
what is waiting or blocked, and helps a coordinator confirm when the
patient has physically left.

Wardline does NOT decide whether a patient is medically fit for discharge.
That decision belongs to an authorized clinician and the hospital's
clinical process.

The project is designed as a local hackathon MVP and uses fictional,
synthetic demo patient records only.

2. THE PROBLEM IT ADDRESSES
---------------------------
A discharge can be delayed when the required work is spread across
different departments and communication channels. For example:

  - Billing needs to complete its clearance.
  - Pharmacy needs to reconcile returns or medication-related items.
  - Nursing needs to finish its documentation and handover.
  - Transport needs to arrange the patient's movement.

If teams cannot see the status of the other steps, it can be difficult
to identify the current bottleneck or understand whether the patient is
actually ready to leave.

Wardline makes these operational steps visible in one workflow.

3. MAIN FEATURES
----------------
  [x] Staff sign-in using seeded demo accounts
  [x] Role-aware department task queues
  [x] Doctor creates a discharge episode after medical approval
  [x] Four department tasks are created automatically:
        1. Billing
        2. Pharmacy
        3. Nursing
        4. Transport
  [x] Staff can start, complete, block, and resume eligible tasks
  [x] Blockers can include a reason for the coordinator
  [x] SLA warning and overdue indicators
  [x] Discharge overview and department workload metrics
  [x] Activity/audit timeline
  [x] Coordinator can record physical departure after all mandatory
      tasks are completed
  [x] Periodic frontend refresh to reflect changes from other users
  [x] Warm, high-contrast interface styling

No n8n, webhook automation service, or third-party workflow platform is
required. The workflow logic is handled directly by the Wardline API.

4. HOW THE WORKFLOW RUNS
------------------------

                 DOCTOR
                    |
                    | Medical discharge decision is made
                    | and recorded in Wardline
                    v
             CREATE DISCHARGE
                    |
                    | Backend creates one discharge episode
                    | and four operational tasks
                    v
          +---------+---------+---------+
          |         |         |         |
          v         v         v         v
       BILLING   PHARMACY  NURSING  TRANSPORT
       clearance clearance documentation arrangement
          |         |         |         |
          +---------+---------+---------+
                    |
                    | Each team updates its own task
                    | (start / complete / block / resume)
                    v
           ALL REQUIRED TASKS COMPLETE?
                    |
             +------+------+
             |             |
            NO            YES
             |             |
             v             v
      Remain in queue   READY TO LEAVE
      Show blocker /        |
      SLA risk              | Coordinator checks status
                            v
                    RECORD DEPARTURE
                            |
                            v
                         DEPARTED

Important: completing all operational tasks does not itself mean the
patient has left. The coordinator records physical departure separately.

5. TASK STATE DIAGRAM
---------------------

       +---------+
       | PENDING |
       +---------+
            |
            | Start
            v
       +-------------+       Block       +---------+
       | IN_PROGRESS | ----------------> | BLOCKED |
       +-------------+                   +---------+
            |                                 |
            | Complete                        | Resume
            v                                 v
       +-----------+                     +-------------+
       | COMPLETED |                     | IN_PROGRESS |
       +-----------+                     +-------------+

A task can also be blocked while it is still PENDING. A blocked task
must be resumed before it can be completed.

6. SYSTEM ARCHITECTURE
----------------------
```text
  +------------------------------+
  |       User's Browser         |
  |                              |
  |  React + TypeScript + Vite   |
  |  Wardline user interface     |
  +---------------+--------------+
                  |
                  | HTTP requests
                  | Bearer JWT token
                  v
  +------------------------------+
  |        FastAPI Backend       |
  |                              |
  |  Login and token validation  |
  |  Role checks                 |
  |  Discharge workflow logic    |
  |  Task and SLA calculations   |
  |  Activity logging            |
  +---------------+--------------+
                  |
                  | SQLAlchemy
                  v
  +------------------------------+
  |          SQLite              |
  |                              |
  |  Users                       |
  |  Discharge episodes          |
  |  Department tasks             |
  |  Activity/audit records      |
  +------------------------------+

The browser does not connect directly to the database. It calls the
FastAPI backend, and the backend reads or writes the database.
```
7. Stack
---------------------------
- Backend: Python 3.12 + FastAPI + SQLite (`PRAGMA foreign_keys = ON`, transactional state machine, server-side SLA calculation, explainable priority scoring, immutable audit timeline)
- Frontend: React 18 + TypeScript + Vite (warm, high-contrast operational console with 10s polling sync)

8. PROJECT FOLDER STRUCTURE
---------------------------
## 8. Project Folder Structure

```text
wardline/
│
├── README.md
│
├── backend/
│   ├── app/
│   │   ├── main.py          # API routes and workflow rules
│   │   ├── models.py        # Database models
│   │   └── database.py      # SQLite connection and sessions
│   │
│   ├── requirements.txt     # Python dependencies
│   ├── .env.example         # Example environment configuration
│   └── README.md            # Backend-specific instructions
│
└── frontend/
    ├── src/
    │   ├── App.tsx          # Main React application
    │   ├── main.tsx         # Frontend entry point
    │   ├── styles.css       # Visual design and responsive styles
    │   └── lib/
    │       └── api.ts       # API request helper
    │
    ├── package.json         # Node dependencies and scripts
    ├── vite.config.ts       # Vite development configuration
    └── index.html           # Browser entry document
```

## Run Locally

### 1. Start Backend API (`http://127.0.0.1:8000`)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```
*(Optional: copy `.env.example` to `.env` to override `WARDLINE_SECRET_KEY` or `WARDLINE_CORS_ORIGINS`.)*

### 2. Start Frontend (`http://localhost:5173`)
```powershell
cd frontend
npm install
npm run dev
```

### 3. Run Backend Tests
```powershell
cd backend
python -m unittest discover -s tests -v
```

## Synthetic Demo Accounts (Password: `wardline-demo`)
- `coord1` — Discharge Coordinator (`COORDINATOR`)
- `doctor1` — Attending Clinician (`DOCTOR`)
- `billing1` — Billing & Accounts (`BILLING`)
- `pharmacy1` — Pharmacy Returns (`PHARMACY`)
- `nursing1` — Ward Nursing (`NURSING`)
- `transport1` — Patient Transport (`TRANSPORT`)
- `supervisor1` — Department Supervisor (`SUPERVISOR`)
- `admin1` — Operations Admin (`ADMIN`)
