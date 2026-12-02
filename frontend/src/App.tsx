import React, { Component, useCallback, useEffect, useState } from 'react';
import { api } from './lib/api/adapter';
import { ApiError, getStoredToken, setStoredToken } from './lib/api/client';
import { useAppRouter } from './lib/router';
import type {
  Admission,
  AlertItem,
  AnalyticsReport,
  BottleneckItem,
  DepartmentConfig,
  DischargeEpisode,
  StaffUser,
  TaskItem,
} from './lib/types';
import { Aurora } from './components/fx/Aurora';
import { Cursor } from './components/fx/Cursor';
import { PageWipe } from './components/fx/PageWipe';
import { CommandPalette } from './components/ui/CommandPalette';
import { ToastStack, type ToastItem } from './components/ui/Toast';
import { ErrorState, ForbiddenState, NotFoundState } from './components/ui/StateViews';
import { LandingPage } from './features/landing/LandingPage';
import { LoginPage } from './features/auth/LoginPage';
import { AppShell } from './features/shell/AppShell';
import { OperationsCenterPage } from './features/coordinator/OperationsCenterPage';
import { EpisodeDetailView } from './features/coordinator/EpisodeDetailView';
import { AdmissionsPage } from './features/doctor/AdmissionsPage';
import { DepartmentTasksPage } from './features/department/DepartmentTasksPage';
import { BottlenecksPage } from './features/bottlenecks/BottlenecksPage';
import { AnalyticsPage } from './features/analytics/AnalyticsPage';
import { AuditPage } from './features/audit/AuditPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { AlertsDrawer } from './features/alerts/AlertsDrawer';

function defaultRouteForRole(role: StaffUser['role']): string {
  if (role === 'DOCTOR') return '/app/admissions';
  if (['BILLING', 'PHARMACY', 'NURSING', 'TRANSPORT'].includes(role)) return '/app/tasks';
  return '/app/operations';
}

class AppErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'Unexpected rendering failure' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 48, maxWidth: 640, margin: '64px auto', position: 'relative', zIndex: 10 }}>
          <ErrorState
            message={this.state.message}
            onRetry={() => {
              this.setState({ hasError: false, message: '' });
              window.location.reload();
            }}
          />
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  const { path, route, navigate, wipeKey } = useAppRouter();

  const [user, setUser] = useState<StaffUser | null>(null);
  const [booting, setBooting] = useState(true);
  const [presetUser, setPresetUser] = useState<string | undefined>(undefined);

  const [episodes, setEpisodes] = useState<DischargeEpisode[]>([]);
  const [bottlenecks, setBottlenecks] = useState<BottleneckItem[]>([]);
  const [admissions, setAdmissions] = useState<Admission[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [taskScope, setTaskScope] = useState<'department' | 'mine' | 'unassigned'>('department');
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsReport | null>(null);
  const [departments, setDepartments] = useState<DepartmentConfig[]>([]);

  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [syncedAtMs, setSyncedAtMs] = useState<number | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [forbiddenMap, setForbiddenMap] = useState<Record<string, string>>({});

  const [drawerEpisodeId, setDrawerEpisodeId] = useState<number | null>(null);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((kind: ToastItem['kind'], title: string, detail?: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, kind, title, detail }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const loadWorkspace = useCallback(
    async (activeUser: StaffUser, scopeOverride?: 'department' | 'mine' | 'unassigned') => {
      setLoadingWorkspace(true);
      const nextForbidden: Record<string, string> = {};
      try {
        const [alertRes, deptRes] = await Promise.all([api.getAlerts(false), api.getDepartments()]);
        setAlerts(alertRes.alerts);
        setDepartments(deptRes.departments);

        const r = activeUser.role;
        if (['COORDINATOR', 'SUPERVISOR', 'ADMIN'].includes(r)) {
          const [epRes, bnRes, anRes, admRes, tRes] = await Promise.all([
            api.getEpisodes(),
            api.getBottlenecks(),
            api.getAnalytics(),
            api.getAdmissions(),
            api.getTasks(scopeOverride || taskScope),
          ]);
          setEpisodes(epRes.episodes);
          setBottlenecks(bnRes.bottlenecks);
          setAnalytics(anRes);
          setAdmissions(admRes.admissions);
          setTasks(tRes.tasks);
        } else if (r === 'DOCTOR') {
          const [epRes, admRes] = await Promise.all([api.getEpisodes(), api.getAdmissions()]);
          setEpisodes(epRes.episodes);
          setAdmissions(admRes.admissions);
          nextForbidden.tasks = 'Doctors initiate medical discharges rather than working department clearance queues.';
          nextForbidden.bottlenecks = 'Bottleneck radar requires Coordinator, Supervisor, or Admin privileges.';
          nextForbidden.analytics = 'Analytics require Coordinator, Supervisor, or Admin privileges.';
          nextForbidden.settings = 'Settings require Coordinator, Supervisor, or Admin privileges.';
        } else {
          const tRes = await api.getTasks(scopeOverride || taskScope);
          setTasks(tRes.tasks);
          nextForbidden.operations = 'Operations Center is restricted to Clinicians, Coordinators, Supervisors, and Admins.';
          nextForbidden.admissions = 'Inpatient Admissions are restricted to Doctors, Coordinators, Supervisors, and Admins.';
          nextForbidden.bottlenecks = 'Bottleneck Radar is restricted to Coordinators, Supervisors, and Admins.';
          nextForbidden.analytics = 'Analytics are restricted to Coordinators, Supervisors, and Admins.';
          nextForbidden.settings = 'Settings are restricted to Coordinators, Supervisors, and Admins.';
        }

        setForbiddenMap(nextForbidden);
        setSyncedAtMs(Date.now());
        setSyncError(null);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setStoredToken(null);
          setUser(null);
          navigate('/login', false);
          return;
        }
        setSyncError(err instanceof Error ? err.message : 'Unable to reach backend API');
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [taskScope, navigate]
  );

  // Restore session on boot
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
      })
      .catch(() => {
        setStoredToken(null);
      })
      .finally(() => setBooting(false));
  }, []);

  // Poll every 12 seconds when signed in
  useEffect(() => {
    if (!user) return;
    loadWorkspace(user);
    const timer = window.setInterval(() => {
      loadWorkspace(user);
    }, 12000);
    return () => window.clearInterval(timer);
  }, [user, loadWorkspace]);

  // Redirect unauthenticated /app/* visits to /login
  useEffect(() => {
    if (booting) return;
    if (!user && path.startsWith('/app')) {
      navigate('/login', false);
    }
  }, [booting, user, path, navigate]);

  // Global Ctrl/Cmd+K shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (!user) return;
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [user]);

  const handleOpenEpisode = useCallback(
    (epId: number) => {
      if (typeof window !== 'undefined' && window.innerWidth < 820) {
        navigate(`/app/discharges/${epId}`);
      } else {
        setDrawerEpisodeId(epId);
      }
    },
    [navigate]
  );

  const pageMeta: Record<string, { title: string; crumb: string }> = {
    operations: { title: 'Coordinator Operations Center', crumb: 'OPS / LIVE QUEUE' },
    admissions: { title: 'Admissions & Medical Discharge', crumb: 'CLINICAL / APPROVAL' },
    tasks: { title: `${user?.department_name || 'Department'} Clearance Queue`, crumb: 'TASKS / CLEARANCE' },
    bottlenecks: { title: 'Bottleneck Radar & Heat Strip', crumb: 'OPS / BOTTLENECKS' },
    analytics: { title: 'Turnaround Analytics', crumb: 'TELEMETRY / METRICS' },
    audit: { title: 'Immutable Audit Trail', crumb: 'COMPLIANCE / LOGS' },
    settings: { title: 'Demo SLA Configuration', crumb: 'ADMIN / SETTINGS' },
    episode: { title: 'Discharge Episode Detail', crumb: 'OPS / EPISODE DETAIL' },
    alerts: { title: 'Operational Alerts', crumb: 'OPS / ALERTS' },
  };

  if (booting) {
    return (
      <>
        <Aurora />
        <div
          className="mono"
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--mint-1)',
            fontSize: 13,
            position: 'relative',
            zIndex: 2,
          }}
        >
          Restoring DischargeFlow × WardLine session...
        </div>
      </>
    );
  }

  return (
    <AppErrorBoundary>
      <Aurora />
      <Cursor />
      <PageWipe activeKey={wipeKey} />
      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      {route.name === 'landing' ? (
        <LandingPage
          onGoLogin={(preset) => {
            if (user && preset === 'coord1' && user.role === 'COORDINATOR') {
              navigate('/app/operations');
              return;
            }
            setPresetUser(preset);
            navigate('/login');
          }}
        />
      ) : route.name === 'login' ? (
        <LoginPage
          presetUsername={presetUser}
          onBackLanding={() => navigate('/')}
          onLoggedIn={(loggedUser, token) => {
            setStoredToken(token);
            setUser(loggedUser);
            setPresetUser(undefined);
            navigate(defaultRouteForRole(loggedUser.role), false);
            pushToast('success', `Signed in as ${loggedUser.full_name}`, `Role: ${loggedUser.role}`);
          }}
        />
      ) : !user ? (
        <NotFoundState onHome={() => navigate('/')} />
      ) : route.name === 'notfound' ? (
        <div style={{ padding: 24, position: 'relative', zIndex: 2 }}>
          <NotFoundState onHome={() => navigate(defaultRouteForRole(user.role))} />
        </div>
      ) : (
        <AppShell
          user={user}
          currentPath={path}
          pageTitle={pageMeta[route.name]?.title || 'DischargeFlow'}
          breadcrumb={pageMeta[route.name]?.crumb || 'DISCHARGEFLOW'}
          syncedAtMs={syncedAtMs}
          syncError={syncError}
          unreadAlertCount={alerts.length}
          criticalAlertCount={alerts.filter((a) => a.severity === 'CRITICAL').length}
          activeEpisodeCount={episodes.filter((e) => e.status !== 'DEPARTED' && e.status !== 'CANCELLED').length}
          activeTaskCount={tasks.filter((t) => t.status !== 'COMPLETED' && t.status !== 'CANCELLED').length}
          admittedCount={admissions.filter((a) => a.status === 'ADMITTED').length}
          onNavigate={(next) => navigate(next)}
          onOpenPalette={() => setPaletteOpen(true)}
          onOpenAlerts={() => setAlertsOpen(true)}
          onResetDemo={async () => {
            try {
              await api.resetDemo();
              setDrawerEpisodeId(null);
              await loadWorkspace(user);
              pushToast('success', 'Synthetic demo data reset', 'Clean baseline restored in SQLite.');
            } catch (err) {
              pushToast('error', 'Reset failed', err instanceof Error ? err.message : 'Unable to reset');
            }
          }}
          onSignOut={() => {
            setStoredToken(null);
            setUser(null);
            setDrawerEpisodeId(null);
            navigate('/login');
          }}
        >
          {route.name === 'operations' && (
            <OperationsCenterPage
              currentUser={user}
              episodes={episodes}
              bottlenecks={bottlenecks}
              loading={loadingWorkspace}
              forbiddenError={forbiddenMap.operations || null}
              onBackPermitted={() => navigate(defaultRouteForRole(user.role))}
              onSelectEpisode={handleOpenEpisode}
              onQuickDepart={async (ep) => {
                try {
                  await api.departEpisode(ep.id, 'Physical departure verified from Operations Center');
                  await loadWorkspace(user);
                  pushToast('success', `${ep.episode_code} departed`, `${ep.patient_code} physical exit recorded.`);
                } catch (err) {
                  pushToast('error', 'Departure rejected', err instanceof Error ? err.message : 'Departure failed');
                }
              }}
            />
          )}

          {route.name === 'admissions' && (
            <AdmissionsPage
              currentUser={user}
              admissions={admissions}
              episodes={episodes}
              loading={loadingWorkspace}
              forbiddenError={forbiddenMap.admissions || null}
              onBackPermitted={() => navigate(defaultRouteForRole(user.role))}
              onInitiated={async (ep) => {
                await loadWorkspace(user);
                pushToast('success', `Discharge ${ep.episode_code} initiated`, `Parallel clearances created for ${ep.patient_code}.`);
              }}
              onSelectEpisode={handleOpenEpisode}
            />
          )}

          {route.name === 'tasks' && (
            <DepartmentTasksPage
              currentUser={user}
              tasks={tasks}
              scope={taskScope}
              loading={loadingWorkspace}
              forbiddenError={forbiddenMap.tasks || null}
              onScopeChange={async (s) => {
                setTaskScope(s);
                await loadWorkspace(user, s);
              }}
              onUpdated={async (msg) => {
                await loadWorkspace(user);
                pushToast('success', 'Clearance updated', msg);
              }}
              onBackPermitted={() => navigate(defaultRouteForRole(user.role))}
            />
          )}

          {route.name === 'bottlenecks' && (
            <BottlenecksPage
              currentUser={user}
              bottlenecks={bottlenecks}
              departments={departments}
              episodes={episodes}
              loading={loadingWorkspace}
              forbiddenError={forbiddenMap.bottlenecks || null}
              onBackPermitted={() => navigate(defaultRouteForRole(user.role))}
              onSelectEpisode={handleOpenEpisode}
            />
          )}

          {route.name === 'analytics' && (
            <AnalyticsPage
              currentUser={user}
              analytics={analytics}
              loading={loadingWorkspace}
              forbiddenError={forbiddenMap.analytics || null}
              onBackPermitted={() => navigate(defaultRouteForRole(user.role))}
            />
          )}

          {route.name === 'audit' && (
            <AuditPage
              currentUser={user}
              onBackPermitted={() => navigate(defaultRouteForRole(user.role))}
            />
          )}

          {route.name === 'settings' && (
            <SettingsPage
              currentUser={user}
              departments={departments}
              onSaved={async (msg) => {
                await loadWorkspace(user);
                pushToast('success', 'Configuration saved', msg);
              }}
              onBackPermitted={() => navigate(defaultRouteForRole(user.role))}
            />
          )}

          {route.name === 'episode' && (
            <EpisodeDetailView
              episodeId={route.episodeId}
              mode="page"
              currentUser={user}
              onChanged={async (msg) => {
                await loadWorkspace(user);
                pushToast('success', 'Episode updated', msg);
              }}
              onBackPermitted={() => navigate(defaultRouteForRole(user.role))}
            />
          )}

          {route.name === 'alerts' && (
            <ForbiddenState
              role={user.role}
              required="Use the Notification Bell in the top bar to inspect live alerts."
              onBack={() => navigate(defaultRouteForRole(user.role))}
            />
          )}
        </AppShell>
      )}

      {user && (
        <>
          <EpisodeDetailView
            episodeId={drawerEpisodeId}
            mode="drawer"
            currentUser={user}
            onClose={() => setDrawerEpisodeId(null)}
            onChanged={async (msg) => {
              await loadWorkspace(user);
              pushToast('success', 'Episode updated', msg);
            }}
            onBackPermitted={() => {
              setDrawerEpisodeId(null);
              navigate(defaultRouteForRole(user.role));
            }}
          />

          <AlertsDrawer
            open={alertsOpen}
            alerts={alerts}
            onClose={() => setAlertsOpen(false)}
            onAcknowledged={async () => {
              await loadWorkspace(user);
              pushToast('success', 'Alert acknowledged');
            }}
            onOpenEpisode={handleOpenEpisode}
          />

          <CommandPalette
            open={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            user={user}
            episodes={episodes}
            onNavigate={(next) => navigate(next)}
            onOpenEpisode={handleOpenEpisode}
          />
        </>
      )}
    </AppErrorBoundary>
  );
}

export default App;
