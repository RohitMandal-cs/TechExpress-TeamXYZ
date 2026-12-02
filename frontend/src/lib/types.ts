export type UserRole =
  | 'DOCTOR'
  | 'BILLING'
  | 'PHARMACY'
  | 'NURSING'
  | 'TRANSPORT'
  | 'COORDINATOR'
  | 'SUPERVISOR'
  | 'ADMIN';

export interface StaffUser {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
  department_id: number | null;
  department_code: string | null;
  department_name: string | null;
}

export interface DepartmentConfig {
  id: number;
  code: string;
  name: string;
  sla_minutes: number;
  warning_ratio: number;
  default_est_minutes: number;
  is_clearance_dept: number;
}

export interface Admission {
  id: number;
  admission_code: string;
  patient_id: number;
  patient_code: string;
  display_label: string;
  is_synthetic: number;
  ward: string;
  bed: string;
  attending_doctor_name: string | null;
  admitted_at: string;
  status: 'ADMITTED' | 'DISCHARGE_INITIATED' | 'DISCHARGED';
  active_episode_code: string | null;
}

export interface RecommendedAssignee {
  user_id: number;
  full_name: string;
  username: string;
  active_tasks: number;
}

export interface TaskItem {
  id: number;
  episode_id: number;
  episode_code?: string;
  episode_status?: string;
  patient_code?: string;
  display_label?: string;
  ward?: string;
  bed?: string;
  department_id: number;
  department_code: string;
  department_name: string;
  task_type: string;
  title: string;
  is_mandatory: number;
  status: 'PENDING' | 'IN_PROGRESS' | 'BLOCKED' | 'COMPLETED' | 'CANCELLED';
  assigned_to: number | null;
  assigned_to_name: string | null;
  sla_minutes: number;
  elapsed_minutes: number;
  overdue_minutes: number;
  sla_state: 'NORMAL' | 'WARNING' | 'CRITICAL' | 'BLOCKED' | 'COMPLETED' | 'CANCELLED';
  sla_breached: boolean;
  priority_score: number;
  priority_breakdown: {
    delay_urgency: number;
    discharge_urgency: number;
    workload_suitability: number;
  };
  priority_explanation: string;
  recommended_assignee: RecommendedAssignee | null;
  dependencies_met: boolean;
  unmet_dependencies?: string[];
  blocker_reason: string | null;
  completion_note: string | null;
  resolution_note: string | null;
  started_at: string | null;
  completed_at: string | null;
  blocked_at: string | null;
  version: number;
  created_at: string;
}

export interface EpisodeEstimate {
  estimated_remaining_minutes: number;
  delay_risk: 'LOW' | 'MEDIUM' | 'HIGH';
  delay_risk_reason: string;
  estimate_label: string;
}

export interface TaskEvent {
  id: number;
  episode_id: number;
  task_id: number | null;
  actor_name: string | null;
  actor_role: string | null;
  task_title: string | null;
  event_type: string;
  previous_state: string | null;
  new_state: string | null;
  reason: string;
  created_at: string;
}

export interface AuditEntry {
  id: number;
  actor_username: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: number;
  episode_id?: number | null;
  previous_state: string | null;
  new_state: string | null;
  detail: string;
  created_at: string;
}

export interface GlobalAuditRow extends AuditEntry {
  episode_code: string;
  patient_code: string;
}

export interface DischargeEpisode {
  id: number;
  episode_code: string;
  admission_id: number;
  patient_code: string;
  display_label: string;
  is_synthetic: number;
  ward: string;
  bed: string;
  status:
    | 'MEDICALLY_READY'
    | 'CLEARANCE_IN_PROGRESS'
    | 'BLOCKED'
    | 'READY_TO_LEAVE'
    | 'DEPARTED'
    | 'CANCELLED';
  operational_priority: 'STANDARD' | 'EXPEDITED';
  approved_by_name: string;
  approved_at: string;
  clinical_note: string;
  departed_at: string | null;
  departed_by_name: string | null;
  departure_note: string | null;
  elapsed_since_approval_minutes: number;
  pending_departments: string[];
  active_blockers: { task_id: number; department: string; reason: string }[];
  highest_priority_task: TaskItem | null;
  can_depart: boolean;
  estimate: EpisodeEstimate;
  tasks: TaskItem[];
  events?: TaskEvent[];
  audit_logs?: AuditEntry[];
}

export interface AlertItem {
  id: number;
  event_type: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  episode_id: number;
  task_id: number | null;
  department_code: string;
  target_role: string;
  message: string;
  acknowledged_at: string | null;
  created_at: string;
}

export interface BottleneckItem {
  episode_id: number;
  episode_code: string;
  patient_code: string;
  ward: string;
  bed: string;
  task_id: number;
  task_title: string;
  department: string;
  department_code: string;
  assigned_to: string;
  sla_state: 'WARNING' | 'CRITICAL' | 'BLOCKED';
  elapsed_minutes: number;
  sla_minutes: number;
  blocker_reason: string | null;
  priority_score: number;
}

export interface AnalyticsReport {
  reporting_note: string;
  summary: {
    active_episodes: number;
    completed_episodes: number;
    cancelled_episodes: number;
    avg_turnaround_minutes: number | null;
    median_turnaround_minutes: number | null;
    post_approval_bed_hours: number;
    total_sla_breaches: number;
    most_frequent_bottleneck: string;
  };
  department_metrics: {
    department_code: string;
    department_name: string;
    configured_sla_minutes: number;
    total_tasks: number;
    completed_tasks: number;
    active_tasks: number;
    blocked_tasks: number;
    sla_breaches: number;
    avg_task_duration_minutes: number | null;
  }[];
  process_comparison: {
    assumption_note: string;
    sequential_minutes: number;
    parallel_minutes: number;
    breakdown: { department: string; demo_sla_minutes: number }[];
  };
}
