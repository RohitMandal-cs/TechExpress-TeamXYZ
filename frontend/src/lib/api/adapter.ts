import { apiRequest } from './client';
import type {
  Admission,
  AlertItem,
  AnalyticsReport,
  BottleneckItem,
  DepartmentConfig,
  DischargeEpisode,
  GlobalAuditRow,
  StaffUser,
  TaskItem,
} from '../types';

export interface PriorityWeightsConfig {
  delay_urgency: number;
  discharge_urgency: number;
  workload_suitability: number;
  editable: boolean;
  note: string;
}

export const api = {
  health: () =>
    apiRequest<{ status: string; service: string; data_mode: string }>('/api/health'),

  login: (username: string, password: string) =>
    apiRequest<{ access_token: string; token_type: string; user: StaffUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  me: () => apiRequest<{ user: StaffUser }>('/api/auth/me'),

  getDepartments: () =>
    apiRequest<{ departments: DepartmentConfig[]; note: string }>('/api/departments'),

  updateSla: (deptCode: string, slaMinutes: number, defaultEstMinutes?: number) =>
    apiRequest<{ department: DepartmentConfig }>(`/api/departments/${deptCode}/sla`, {
      method: 'PATCH',
      body: JSON.stringify({
        sla_minutes: slaMinutes,
        ...(defaultEstMinutes !== undefined ? { default_est_minutes: defaultEstMinutes } : {}),
      }),
    }),

  getAdmissions: () => apiRequest<{ admissions: Admission[] }>('/api/admissions'),

  initiateDischarge: (
    admissionId: number,
    operationalPriority: 'STANDARD' | 'EXPEDITED',
    clinicalNote: string
  ) =>
    apiRequest<{ episode: DischargeEpisode }>('/api/episodes', {
      method: 'POST',
      body: JSON.stringify({
        admission_id: admissionId,
        operational_priority: operationalPriority,
        clinical_note: clinicalNote,
      }),
    }),

  getEpisodes: (params?: { status?: string; department?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params?.department && params.department !== 'ALL') qs.set('department', params.department);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{ episodes: DischargeEpisode[]; synced_at: string }>(`/api/episodes${suffix}`);
  },

  getEpisode: (id: number) =>
    apiRequest<{ episode: DischargeEpisode }>(`/api/episodes/${id}`),

  departEpisode: (id: number, departureNote: string) =>
    apiRequest<{ episode: DischargeEpisode }>(`/api/episodes/${id}/depart`, {
      method: 'POST',
      body: JSON.stringify({ departure_note: departureNote }),
    }),

  cancelEpisode: (id: number, reason: string) =>
    apiRequest<{ episode: DischargeEpisode }>(`/api/episodes/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  getTasks: (scope: 'department' | 'mine' | 'unassigned' = 'department') =>
    apiRequest<{ tasks: TaskItem[]; synced_at: string }>(`/api/tasks?scope=${scope}`),

  taskAction: (
    taskId: number,
    payload: {
      action: 'assign' | 'reassign' | 'start' | 'block' | 'resume' | 'complete';
      note?: string;
      target_user_id?: number;
      expected_version?: number;
    }
  ) =>
    apiRequest<{ episode: DischargeEpisode }>(`/api/tasks/${taskId}/action`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getBottlenecks: () =>
    apiRequest<{ bottlenecks: BottleneckItem[]; synced_at: string }>('/api/bottlenecks'),

  getAlerts: (includeAck = false) =>
    apiRequest<{ alerts: AlertItem[] }>(`/api/alerts?include_acknowledged=${includeAck}`),

  ackAlert: (alertId: number) =>
    apiRequest<{ status: string; alert_id: number }>(`/api/alerts/${alertId}/ack`, {
      method: 'POST',
    }),

  getAnalytics: (_window?: '24h' | '7d' | 'all') => {
    // TODO: Backend endpoint GET /api/analytics currently ignores time-window filters and aggregates all stored records.
    return apiRequest<AnalyticsReport>('/api/analytics');
  },

  getStaff: () => apiRequest<{ staff: StaffUser[] }>('/api/users/department-staff'),

  resetDemo: () => apiRequest<{ status: string }>('/api/demo/reset', { method: 'POST' }),

  /**
   * TODO: Backend does not yet expose a global GET /api/audit endpoint (only per-episode audit_logs inside GET /api/episodes/{id}).
   * Until GET /api/audit is added, this adapter truthfully aggregates real SQLite audit logs across all accessible episodes.
   */
  getAggregatedAuditLogs: async (): Promise<{ entries: GlobalAuditRow[]; sourceNote: string }> => {
    const epList = await apiRequest<{ episodes: DischargeEpisode[]; synced_at: string }>('/api/episodes');
    const details = await Promise.all(
      epList.episodes.map((ep) => apiRequest<{ episode: DischargeEpisode }>(`/api/episodes/${ep.id}`))
    );
    const merged: GlobalAuditRow[] = [];
    for (const { episode } of details) {
      for (const entry of episode.audit_logs || []) {
        merged.push({
          ...entry,
          episode_code: episode.episode_code,
          patient_code: episode.patient_code,
        });
      }
    }
    merged.sort((a, b) => (b.created_at > a.created_at ? 1 : b.created_at < a.created_at ? -1 : b.id - a.id));
    return {
      entries: merged,
      sourceNote:
        'Aggregated directly from persisted episode audit trails (GET /api/episodes/{id}); global GET /api/audit filter endpoint pending.',
    };
  },

  /**
   * TODO: Backend computes priority weights deterministically in workflow.py (0.40 delay + 0.35 discharge + 0.25 workload)
   * without a GET/PATCH /api/settings/priority-weights endpoint. Returned read-only so UI never fakes persistence.
   */
  getPriorityWeightsMeta: (): PriorityWeightsConfig => ({
    delay_urgency: 40,
    discharge_urgency: 35,
    workload_suitability: 25,
    editable: false,
    note: 'Backend-locked formula (40% delay urgency + 35% discharge wait + 25% workload). Editable weights require PATCH /api/settings/priority-weights.',
  }),
};
