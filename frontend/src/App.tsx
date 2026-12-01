import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  ClipboardList,
  LogOut,
  RefreshCw,
  RotateCcw,
  Stethoscope,
} from 'lucide-react';
import { api, getStoredToken, setStoredToken } from './api';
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
import { LoginView } from './components/LoginView';
import { CoordinatorView } from './components/CoordinatorView';
import { DepartmentQueueView } from './components/DepartmentQueueView';
import { DoctorView } from './components/DoctorView';
import { AnalyticsView } from './components/AnalyticsView';
import { AlertsView } from './components/AlertsView';
import { EpisodeDrawer } from './components/EpisodeDrawer';

type TabKey = 'queue' | 'dept' | 'admissions' | 'alerts' | 'analytics';

function defaultTabForRole(role: StaffUser['role']): TabKey {
  if (role === 'DOCTOR') return 'admissions';
  if (['BILLING', 'PHARMACY', 'NURSING', 'TRANSPORT'].includes(role)) return 'dept';
  return 'queue';
}

export function App() {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [booting, setBooting] = useState(true);
  const [tab, setTab] = useState<TabKey>('queue');

  const [episodes, setEpisodes] = useState<DischargeEpisode[]>([]);
  const [bottlenecks, setBottlenecks] = useState<BottleneckItem[]>([]);
  const [admissions, setAdmissions] = useState<Admission[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [taskScope, setTaskScope] = useState<'department' | 'mine' | 'unassigned'>('department');
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsReport | null>(null);
  const [departments, setDepartments] = useState<DepartmentConfig[]>([]);

  const [selectedEpisodeId, setSelectedEpisodeId] = useState<number | null>(null);
  const [lastSynced, setLastSynced] = useState<string>('');
  const [flash, setFlash] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadWorkspace = useCallback(async (activeUser: StaffUser, scopeOverride?: 'department' | 'mine' | 'unassigned') => {
    try {
      const alertRes = await api.getAlerts(false);
      setAlerts(alertRes.alerts);

      const deptRes = await api.getDepartments();
      setDepartments(deptRes.departments);

      if (['COORDINATOR', 'SUPERVISOR', 'ADMIN'].includes(activeUser.role)) {
        const [epRes, bnRes, anRes, admRes] = await Promise.all([
          api.getEpisodes(),
          api.getBottlenecks(),
          api.getAnalytics(),
          api.getAdmissions(),
        ]);
        setEpisodes(epRes.episodes);
        setBottlenecks(bnRes.bottlenecks);
        setAnalytics(anRes);
        setAdmissions(admRes.admissions);
      } else if (activeUser.role === 'DOCTOR') {
        const [epRes, admRes] = await Promise.all([api.getEpisodes(), api.getAdmissions()]);
        setEpisodes(epRes.episodes);
        setAdmissions(admRes.admissions);
      } else {
        const tRes = await api.getTasks(scopeOverride || taskScope);
        setTasks(tRes.tasks);
      }

      setLastSynced(new Date().toLocaleTimeString([], { hour12: false }));
    } catch (err) {
      setFlash({ kind: 'err', text: err instanceof Error ? err.message : 'Sync failed' });
    }
  }, [taskScope]);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setBooting(false);
      return;
    }
    api
      .me()
      .then((res) => {
        setUser(res.user);
        setTab(defaultTabForRole(res.user.role));
      })
      .catch(() => {
        setStoredToken(null);
      })
      .finally(() => setBooting(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    loadWorkspace(user);
    const timer = window.setInterval(() => {
      loadWorkspace(user);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [user, loadWorkspace]);

  if (booting) {
    return (
      <div style={{ padding: 48, textAlign: 'center', fontWeight: 700 }}>
        Restoring WardLine operations session...
      </div>
    );
  }

  if (!user) {
    return (
      <LoginView
        onLoggedIn={(loggedUser, token) => {
          setStoredToken(token);
          setUser(loggedUser);
          setTab(defaultTabForRole(loggedUser.role));
          setFlash(null);
        }}
      />
    );
  }

  const isOversight = ['COORDINATOR', 'SUPERVISOR', 'ADMIN'].includes(user.role);
  const isDeptStaff = ['BILLING', 'PHARMACY', 'NURSING', 'TRANSPORT'].includes(user.role);
  const isDoctor = user.role === 'DOCTOR';
  const critAlertCount = alerts.filter((a) => a.severity === 'CRITICAL').length;

  const pageMeta: Record<TabKey, { title: string; subtitle: string }> = {
    queue: {
      title: 'Coordinator Operations Center',
      subtitle: 'Live discharge queue, parallel department clearances, bottleneck escalation, and departure gating.',
    },
    dept: {
      title: `${user.department_name || 'Department'} Clearance Queue`,
      subtitle: 'Role-scoped operational clearances ordered by SLA urgency and explainable priority score.',
    },
    admissions: {
      title: 'Inpatient Admissions & Medical Discharge',
      subtitle: 'Authorized clinicians sign medical readiness to trigger parallel department clearance workflows.',
    },
    alerts: {
      title: 'Operational Alerts & Escalations',
      subtitle: 'Backend-generated notifications for new discharges, SLA warnings, overdue tasks, and blockers.',
    },
    analytics: {
      title: 'Turnaround Analytics & Demo SLA Settings',
      subtitle: 'Metrics computed strictly from stored synthetic discharge episodes and task timestamps.',
    },
  };

  return (
    <div className="app-shell">
      <div className="demo-banner">
        <span>SYNTHETIC DEMO ENVIRONMENT — Fictional patient codes (SYN-PT-*) & configurable demo SLAs only. Coordinates operational steps, not clinical decisions.</span>
        <span className="mono">WardLine v1.0</span>
      </div>

      <div className="workspace-grid">
        <aside className="left-rail">
          <div>
            <div className="brand-block">
              <div className="brand-title">
                <Activity size={20} color="#fbbf24" /> WardLine
              </div>
              <div className="brand-sub">Discharge Flow Control</div>
            </div>

            <nav className="nav-list">
              {(isOversight || isDoctor) && (
                <button className={`nav-btn ${tab === 'queue' ? 'active' : ''}`} onClick={() => setTab('queue')}>
                  <span className="nav-btn-left">
                    <ClipboardList size={16} /> Discharge Queue
                  </span>
                  <span className="nav-count">
                    {episodes.filter((e) => e.status !== 'DEPARTED' && e.status !== 'CANCELLED').length}
                  </span>
                </button>
              )}

              {isDeptStaff && (
                <button className={`nav-btn ${tab === 'dept' ? 'active' : ''}`} onClick={() => setTab('dept')}>
                  <span className="nav-btn-left">
                    <ClipboardList size={16} /> My Dept Queue
                  </span>
                  <span className="nav-count">
                    {tasks.filter((t) => t.status !== 'COMPLETED' && t.status !== 'CANCELLED').length}
                  </span>
                </button>
              )}

              {(isDoctor || isOversight) && (
                <button className={`nav-btn ${tab === 'admissions' ? 'active' : ''}`} onClick={() => setTab('admissions')}>
                  <span className="nav-btn-left">
                    <Stethoscope size={16} /> Admissions
                  </span>
                  <span className="nav-count">
                    {admissions.filter((a) => a.status === 'ADMITTED').length}
                  </span>
                </button>
              )}

              <button className={`nav-btn ${tab === 'alerts' ? 'active' : ''}`} onClick={() => setTab('alerts')}>
                <span className="nav-btn-left">
                  <Bell size={16} /> Alerts
                </span>
                <span className={`nav-count ${critAlertCount > 0 ? 'crit' : ''}`}>{alerts.length}</span>
              </button>

              {isOversight && (
                <button className={`nav-btn ${tab === 'analytics' ? 'active' : ''}`} onClick={() => setTab('analytics')}>
                  <span className="nav-btn-left">
                    <BarChart3 size={16} /> Analytics & SLA
                  </span>
                </button>
              )}
            </nav>
          </div>

          <div className="staff-card">
            <div className="staff-name">{user.full_name}</div>
            <div className="staff-role">
              {user.role} {user.department_code ? `• ${user.department_code}` : ''}
            </div>
            <div style={{ display: 'grid', gap: 6, marginTop: 12 }}>
              {(user.role === 'COORDINATOR' || user.role === 'ADMIN') && (
                <button
                  className="btn btn-ghost-dark"
                  onClick={async () => {
                    await api.resetDemo();
                    setSelectedEpisodeId(null);
                    await loadWorkspace(user);
                    setFlash({ kind: 'ok', text: 'Synthetic demo dataset reset to clean baseline.' });
                  }}
                >
                  <RotateCcw size={13} /> Reset Demo Data
                </button>
              )}
              <button
                className="btn btn-ghost-dark"
                onClick={() => {
                  setStoredToken(null);
                  setUser(null);
                  setSelectedEpisodeId(null);
                }}
              >
                <LogOut size={13} /> Sign Out
              </button>
            </div>
          </div>
        </aside>

        <main className="main-pane">
          <header className="topbar">
            <div>
              <h1 className="page-title">{pageMeta[tab].title}</h1>
              <p className="page-subtitle">{pageMeta[tab].subtitle}</p>
            </div>
            <div className="sync-bar">
              <span className="mono">Last synced: {lastSynced || '—'}</span>
              <button className="btn btn-secondary" onClick={() => loadWorkspace(user)}>
                <RefreshCw size={13} /> Sync Now
              </button>
            </div>
          </header>

          {flash && (
            <div className={`msg-banner ${flash.kind === 'ok' ? 'msg-success' : 'msg-error'}`}>
              <span>{flash.text}</span>
              <button className="btn btn-secondary" onClick={() => setFlash(null)}>Dismiss</button>
            </div>
          )}

          {tab === 'queue' && (
            <CoordinatorView
              episodes={episodes}
              bottlenecks={bottlenecks}
              currentUser={user}
              onSelectEpisode={(id) => setSelectedEpisodeId(id)}
              onQuickDepart={async (ep) => {
                try {
                  await api.departEpisode(ep.id, 'Physical departure verified from Operations Center');
                  await loadWorkspace(user);
                  setFlash({ kind: 'ok', text: `${ep.episode_code} (${ep.patient_code}) marked DEPARTED.` });
                } catch (err) {
                  setFlash({ kind: 'err', text: err instanceof Error ? err.message : 'Departure failed' });
                }
              }}
            />
          )}

          {tab === 'dept' && (
            <DepartmentQueueView
              tasks={tasks}
              currentUser={user}
              scope={taskScope}
              onScopeChange={async (s) => {
                setTaskScope(s);
                await loadWorkspace(user, s);
              }}
              onUpdated={async (msg) => {
                await loadWorkspace(user);
                setFlash({ kind: 'ok', text: msg });
              }}
            />
          )}

          {tab === 'admissions' && (
            <DoctorView
              admissions={admissions}
              episodes={episodes}
              onInitiated={async (ep) => {
                await loadWorkspace(user);
                setFlash({ kind: 'ok', text: `Discharge ${ep.episode_code} initiated for ${ep.patient_code}.` });
                setSelectedEpisodeId(ep.id);
              }}
              onSelectEpisode={(id) => setSelectedEpisodeId(id)}
            />
          )}

          {tab === 'alerts' && (
            <AlertsView
              alerts={alerts}
              onAcknowledged={async () => {
                await loadWorkspace(user);
                setFlash({ kind: 'ok', text: 'Alert acknowledged.' });
              }}
              onInspectEpisode={(id) => {
                if (isDeptStaff) {
                  setTab('dept');
                } else {
                  setSelectedEpisodeId(id);
                }
              }}
            />
          )}

          {tab === 'analytics' && (
            <AnalyticsView
              analytics={analytics}
              departments={departments}
              currentUser={user}
              onSlaUpdated={async (msg) => {
                await loadWorkspace(user);
                setFlash({ kind: 'ok', text: msg });
              }}
            />
          )}
        </main>
      </div>

      <EpisodeDrawer
        episodeId={selectedEpisodeId}
        currentUser={user}
        onClose={() => setSelectedEpisodeId(null)}
        onChanged={async (msg) => {
          await loadWorkspace(user);
          setFlash({ kind: 'ok', text: msg });
        }}
      />
    </div>
  );
}

export default App;
