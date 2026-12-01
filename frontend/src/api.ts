import type {
  Admission,
  AlertItem,
  AnalyticsReport,
  BottleneckItem,
  DepartmentConfig,
  DischargeEpisode,
  StaffUser,
  TaskItem,
} from './types';

const TOKEN_KEY = 'wardline_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, { ...init, headers });
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }

  if (!res.ok) {
    const detail =
      data && typeof data === 'object' && 'detail' in data
        ? String((data as { detail: unknown }).detail)
        : `Request failed (${res.status})`;
    throw new Error(detail);
  }
  return data as T;
}

export const api = {
  login: (username: string, password: string) =>
    request<{ access_token: string; user: StaffUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  me: () => request<{ user: StaffUser }>('/api/auth/me'),

  getDepartments: () => request<{ departments: DepartmentConfig[]; note: string }>('/api/departments'),

  updateSla: (deptCode: string, slaMinutes: number) =>
    request<{ department: DepartmentConfig }>(`/api/departments/${deptCode}/sla`, {
      method: 'PATCH',
      body: JSON.stringify({ sla_minutes: slaMinutes }),
    }),

  getAdmissions: () => request<{ admissions: Admission[] }>('/api/admissions'),

  initiateDischarge: (admissionId: number, operationalPriority: 'STANDARD' | 'EXPEDITED', clinicalNote: string) =>
    request<{ episode: DischargeEpisode }>('/api/episodes', {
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
    return request<{ episodes: DischargeEpisode[]; synced_at: string }>(`/api/episodes${suffix}`);
  },

  getEpisode: (id: number) => request<{ episode: DischargeEpisode }>(`/api/episodes/${id}`),

  departEpisode: (id: number, departureNote: string) =>
    request<{ episode: DischargeEpisode }>(`/api/episodes/${id}/depart`, {
      method: 'POST',
      body: JSON.stringify({ departure_note: departureNote }),
    }),

  cancelEpisode: (id: number, reason: string) =>
    request<{ episode: DischargeEpisode }>(`/api/episodes/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  getTasks: (scope: 'department' | 'mine' | 'unassigned' = 'department') =>
    request<{ tasks: TaskItem[]; synced_at: string }>(`/api/tasks?scope=${scope}`),

  taskAction: (
    taskId: number,
    payload: {
      action: 'assign' | 'reassign' | 'start' | 'block' | 'resume' | 'complete';
      note?: string;
      target_user_id?: number;
      expected_version?: number;
    }
  ) =>
    request<{ episode: DischargeEpisode }>(`/api/tasks/${taskId}/action`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getBottlenecks: () => request<{ bottlenecks: BottleneckItem[]; synced_at: string }>('/api/bottlenecks'),

  getAlerts: (includeAck = false) =>
    request<{ alerts: AlertItem[] }>(`/api/alerts?include_acknowledged=${includeAck}`),

  ackAlert: (alertId: number) =>
    request<{ status: string }>(`/api/alerts/${alertId}/ack`, { method: 'POST' }),

  getAnalytics: () => request<AnalyticsReport>('/api/analytics'),

  getStaff: () => request<{ staff: StaffUser[] }>('/api/users/department-staff'),

  resetDemo: () => request<{ status: string }>('/api/demo/reset', { method: 'POST' }),
};
