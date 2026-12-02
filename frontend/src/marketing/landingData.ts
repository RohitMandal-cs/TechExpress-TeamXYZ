export const MARQUEE_ITEMS = [
  'Billing',
  'Pharmacy',
  'Nursing',
  'Transport',
  'Coordination',
  'SLA',
  'Audit',
];

export interface WorkflowStepMeta {
  num: string;
  title: string;
  subtitle: string;
  detail: string;
  kind: 'approve' | 'generate' | 'parallel' | 'verify' | 'depart';
}

export const WORKFLOW_STEPS: WorkflowStepMeta[] = [
  {
    num: '01',
    title: 'Doctor approves',
    subtitle: 'Clinician records medical discharge readiness',
    detail: 'DischargeFlow never decides clinical fitness. An authorized clinician records medical approval once, locking the starting timestamp.',
    kind: 'approve',
  },
  {
    num: '02',
    title: 'Tasks auto-generate',
    subtitle: 'Four parallel department queues open simultaneously',
    detail: 'One backend transaction spawns Billing, Pharmacy, Nursing, and Transport clearances plus a dependency-gated Coordinator check.',
    kind: 'generate',
  },
  {
    num: '03',
    title: 'Parallel clearance',
    subtitle: 'Departments claim, execute, or flag blockers live',
    detail: 'Each team advances its own lane independently while SLA monitors count elapsed time against configurable demo thresholds.',
    kind: 'parallel',
  },
  {
    num: '04',
    title: 'Coordinator verifies',
    subtitle: 'Final readiness unlocks only after all prerequisites clear',
    detail: 'Backend dependency checks prevent premature sign-off until Billing, Pharmacy, Nursing, and Transport all report COMPLETED.',
    kind: 'verify',
  },
  {
    num: '05',
    title: 'Physical departure',
    subtitle: 'Confirmed exit closes the episode and stops the clock',
    detail: 'Completing tasks makes a patient READY TO LEAVE; the coordinator records actual departure to finalize turnaround telemetry.',
    kind: 'depart',
  },
];

export interface AutomationTabMeta {
  id: 'created' | 'overdue' | 'blocked' | 'departed';
  label: string;
  eventKey: string;
  target: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  payloadNote: string;
}

export const AUTOMATION_TABS: AutomationTabMeta[] = [
  {
    id: 'created',
    label: 'Discharge created',
    eventKey: 'discharge_created:EP-2026-007',
    target: 'Coordinator & 4 Dept Queues',
    severity: 'INFO',
    payloadNote: 'Emitted once when Doctor submits medical discharge approval; four parallel tasks spawned.',
  },
  {
    id: 'overdue',
    label: 'Task overdue',
    eventKey: 'task_overdue:T-104:v2',
    target: 'Department Lead + Coordinator',
    severity: 'CRITICAL',
    payloadNote: 'Deterministic SLA evaluator detects elapsed >= sla_minutes and emits an idempotent escalation.',
  },
  {
    id: 'blocked',
    label: 'Task blocked',
    eventKey: 'task_blocked:T-202:v3',
    target: 'Coordinator Bottleneck Radar',
    severity: 'CRITICAL',
    payloadNote: 'Mandatory blocker reason recorded in SQLite; episode transitions atomically to BLOCKED.',
  },
  {
    id: 'departed',
    label: 'Discharge departed',
    eventKey: 'discharge_departed:EP-2026-003',
    target: 'Operations Audit Stream',
    severity: 'INFO',
    payloadNote: 'All mandatory tasks verified complete; coordinator stamps departed_at and closes episode.',
  },
];

export interface RolePillarMeta {
  id: string;
  role: string;
  accent: string;
  tagline: string;
  previewTitle: string;
  previewLine: string;
  demoUser: string;
}

export const ROLE_PILLARS: RolePillarMeta[] = [
  {
    id: 'doctor',
    role: 'Doctor',
    accent: '#7CFFCB',
    tagline: 'Records medical readiness to start parallel clearance once.',
    previewTitle: 'Admissions & Approval',
    previewLine: 'SYN-PT-107 · Ward A · Initiate discharge',
    demoUser: 'doctor1',
  },
  {
    id: 'billing',
    role: 'Billing',
    accent: '#2EE6A6',
    tagline: 'Closes financial and insurance checks without blocking pharmacy.',
    previewTitle: 'Billing Clearance Queue',
    previewLine: 'Priority 78.4 · Within 30m demo SLA',
    demoUser: 'billing1',
  },
  {
    id: 'pharmacy',
    role: 'Pharmacy',
    accent: '#B388FF',
    tagline: 'Reconciles take-home meds or flags ward cart discrepancies fast.',
    previewTitle: 'Pharmacy Returns Queue',
    previewLine: 'BLOCKED · Awaiting Ward B vial check',
    demoUser: 'pharmacy1',
  },
  {
    id: 'nursing',
    role: 'Nursing',
    accent: '#5BE3A8',
    tagline: 'Signs discharge sheets, vitals, and bedside instructions.',
    previewTitle: 'Ward Nursing Queue',
    previewLine: 'CLEARED · 19m / 25m SLA',
    demoUser: 'nursing1',
  },
  {
    id: 'transport',
    role: 'Transport',
    accent: '#FFC247',
    tagline: 'Stages wheelchair and escort readiness ahead of gate exit.',
    previewTitle: 'Transport Prep Queue',
    previewLine: 'PENDING · Est. 14m',
    demoUser: 'transport1',
  },
  {
    id: 'coordinator',
    role: 'Coordinator',
    accent: '#FF5E62',
    tagline: 'Monitors bottlenecks, resolves blocks, and confirms physical exit.',
    previewTitle: 'Operations Center',
    previewLine: 'EP-2026-003 · READY TO LEAVE',
    demoUser: 'coord1',
  },
  {
    id: 'supervisor',
    role: 'Supervisor',
    accent: '#FFB347',
    tagline: 'Reviews turnaround analytics, audit logs, and demo SLA thresholds.',
    previewTitle: 'Analytics & SLA Config',
    previewLine: 'Configurable demo SLA rules',
    demoUser: 'supervisor1',
  },
];

export const TRUST_CARDS = [
  {
    title: 'Backend-controlled workflow',
    body: 'State transitions, dependency locks, SLA states, and role checks are enforced deterministically by FastAPI and SQLite — never trusted to browser state.',
  },
  {
    title: 'Synthetic data only',
    body: 'Every patient code (SYN-PT-*), ward assignment, and operational timestamp in this demo is strictly fictional and isolated from real hospital records.',
  },
  {
    title: 'Operational, not clinical',
    body: 'DischargeFlow coordinates non-clinical clearances only after an authorized clinician records medical readiness. No clinical diagnosis or predictions.',
  },
];
