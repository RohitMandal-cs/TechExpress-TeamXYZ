import React, { useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  ClipboardCheck,
  History,
  LogOut,
  RotateCcw,
  Search,
  Settings,
  Stethoscope,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import type { StaffUser } from '../../lib/types';
import { useLiveAgo } from '../../lib/api/hooks';
import { Button } from '../../components/ui/Button';

interface NavEntry {
  id: string;
  path: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

interface AppShellProps {
  user: StaffUser;
  currentPath: string;
  pageTitle: string;
  breadcrumb: string;
  syncedAtMs: number | null;
  syncError: string | null;
  unreadAlertCount: number;
  criticalAlertCount: number;
  activeEpisodeCount: number;
  activeTaskCount: number;
  admittedCount: number;
  onNavigate: (path: string) => void;
  onOpenPalette: () => void;
  onOpenAlerts: () => void;
  onResetDemo: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

export function AppShell({
  user,
  currentPath,
  pageTitle,
  breadcrumb,
  syncedAtMs,
  syncError,
  unreadAlertCount,
  criticalAlertCount,
  activeEpisodeCount,
  activeTaskCount,
  admittedCount,
  onNavigate,
  onOpenPalette,
  onOpenAlerts,
  onResetDemo,
  onSignOut,
  children,
}: AppShellProps) {
  const agoLabel = useLiveAgo(syncedAtMs);

  const navItems = useMemo<NavEntry[]>(() => {
    const r = user.role;
    const isOversight = ['COORDINATOR', 'SUPERVISOR', 'ADMIN'].includes(r);
    const isDept = ['BILLING', 'PHARMACY', 'NURSING', 'TRANSPORT'].includes(r);
    const isDoctor = r === 'DOCTOR';

    const list: NavEntry[] = [];
    if (isOversight || isDoctor) {
      list.push({
        id: 'operations',
        path: '/app/operations',
        label: 'Operations',
        icon: Activity,
        badge: activeEpisodeCount,
      });
    }
    if (isDoctor || isOversight) {
      list.push({
        id: 'admissions',
        path: '/app/admissions',
        label: 'Admissions',
        icon: Stethoscope,
        badge: admittedCount,
      });
    }
    if (isDept || isOversight) {
      list.push({
        id: 'tasks',
        path: '/app/tasks',
        label: 'My Tasks',
        icon: ClipboardCheck,
        badge: isDept ? activeTaskCount : undefined,
      });
    }
    if (isOversight) {
      list.push({ id: 'bottlenecks', path: '/app/bottlenecks', label: 'Bottlenecks', icon: AlertTriangle });
      list.push({ id: 'analytics', path: '/app/analytics', label: 'Analytics', icon: BarChart3 });
      list.push({ id: 'audit', path: '/app/audit', label: 'Audit', icon: History });
      list.push({ id: 'settings', path: '/app/settings', label: 'Settings', icon: Settings });
    }
    return list;
  }, [user.role, activeEpisodeCount, activeTaskCount, admittedCount]);

  const initials = user.full_name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  return (
    <div style={{ minHeight: '100vh', position: 'relative', zIndex: 1 }}>
      {/* Permanent synthetic ribbon */}
      <div className="demo-ribbon">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: 9999,
              background: 'var(--ember-1)',
              boxShadow: '0 0 10px var(--ember-1)',
            }}
          />
          SYNTHETIC DEMO DATA — NO REAL PATIENTS
        </span>
        <span style={{ opacity: 0.75 }}>DischargeFlow × WardLine Engine</span>
      </div>

      <div className="app-layout">
        {/* Desktop Collapsible Sidebar */}
        <aside className="app-sidebar" aria-label="Workspace navigation">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '6px 10px',
                border: 'none',
                background: 'transparent',
                color: 'var(--text-1)',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 12,
                  flexShrink: 0,
                  background: 'rgba(46,230,166,0.14)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 0 24px rgba(46,230,166,0.28)',
                }}
              >
                <Activity size={19} color="var(--mint-1)" />
              </div>
              <div className="sidebar-label">
                <div className="font-display" style={{ fontSize: 14, fontWeight: 700 }}>
                  Discharge<span style={{ color: 'var(--mint-2)' }}>Flow</span>
                </div>
                <div className="mono" style={{ fontSize: 10, color: 'var(--text-3)' }}>
                  WARDLINE CORE
                </div>
              </div>
            </button>

            <nav style={{ display: 'grid', gap: 6 }}>
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  currentPath === item.path ||
                  (item.id === 'operations' && currentPath.startsWith('/app/discharges/'));
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`sidebar-item ${active ? 'active' : ''}`}
                    onClick={() => onNavigate(item.path)}
                    title={item.label}
                  >
                    <span style={{ flexShrink: 0, display: 'inline-flex' }}>
                      <Icon size={18} />
                    </span>
                    <span
                      className="sidebar-label"
                      style={{
                        flex: 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <span>{item.label}</span>
                      {item.badge !== undefined && (
                        <span
                          className="mono"
                          style={{
                            fontSize: 10.5,
                            padding: '2px 8px',
                            borderRadius: 9999,
                            background: active ? 'rgba(7,8,12,0.2)' : 'rgba(255,255,255,0.08)',
                          }}
                        >
                          {item.badge}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div style={{ display: 'grid', gap: 10 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 11,
                padding: '10px 10px',
                borderRadius: 18,
                background: 'rgba(255,255,255,0.04)',
              }}
            >
              <div
                className="mono"
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 9999,
                  flexShrink: 0,
                  background: 'linear-gradient(135deg, var(--mint-1), var(--mint-2))',
                  color: 'var(--bg-0)',
                  fontSize: 12,
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {initials}
              </div>
              <div className="sidebar-label" style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {user.full_name}
                </div>
                <div className="mono" style={{ fontSize: 10, color: 'var(--mint-2)' }}>
                  {user.role}
                </div>
              </div>
            </div>

            <div className="sidebar-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 6px' }}>
              {(user.role === 'COORDINATOR' || user.role === 'ADMIN') && (
                <Button variant="text" size="sm" onClick={onResetDemo}>
                  <RotateCcw size={12} /> Reset demo
                </Button>
              )}
              <Button variant="text" size="sm" onClick={onSignOut}>
                <LogOut size={12} /> Sign out
              </Button>
            </div>
          </div>
        </aside>

        {/* Main Pane */}
        <div className="app-main">
          <header className="app-topbar">
            <div>
              <div className="mono" style={{ fontSize: 10.5, color: 'var(--mint-2)', letterSpacing: '0.08em' }}>
                {breadcrumb}
              </div>
              <h1 className="font-display" style={{ margin: '2px 0 0', fontSize: 'clamp(17px, 2vw, 22px)' }}>
                {pageTitle}
              </h1>
            </div>

            <button
              type="button"
              onClick={onOpenPalette}
              style={{
                flex: '0 1 360px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '10px 16px',
                borderRadius: 9999,
                border: 'none',
                background: 'rgba(255,255,255,0.05)',
                color: 'var(--text-2)',
                cursor: 'pointer',
                fontSize: 13,
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.07)',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                <Search size={14} color="var(--mint-2)" />
                <span>Search patient code or jump...</span>
              </span>
              <span className="mono" style={{ fontSize: 10.5, color: 'var(--text-3)' }}>
                ⌘K
              </span>
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                className="mono"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '7px 12px',
                  borderRadius: 9999,
                  background: 'rgba(255,255,255,0.04)',
                  fontSize: 11,
                  color: 'var(--text-2)',
                }}
              >
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 9999,
                    background: syncError ? 'var(--status-warning)' : 'var(--mint-2)',
                    animation: 'pulseDotSlow 2s ease-in-out infinite',
                  }}
                />
                {agoLabel}
              </div>

              <button
                type="button"
                onClick={onOpenAlerts}
                aria-label={`Open alerts (${unreadAlertCount} unacknowledged)`}
                style={{
                  position: 'relative',
                  width: 40,
                  height: 40,
                  borderRadius: 9999,
                  border: 'none',
                  background: 'rgba(255,255,255,0.06)',
                  color: 'var(--text-1)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.1)',
                }}
              >
                <Bell size={17} />
                {unreadAlertCount > 0 && (
                  <span
                    className="mono"
                    style={{
                      position: 'absolute',
                      top: -3,
                      right: -3,
                      minWidth: 18,
                      height: 18,
                      padding: '0 5px',
                      borderRadius: 9999,
                      background: criticalAlertCount > 0 ? 'var(--status-critical)' : 'var(--ember-1)',
                      color: 'var(--bg-0)',
                      fontSize: 10,
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 0 14px rgba(255,77,94,0.75)',
                    }}
                  >
                    {unreadAlertCount}
                  </span>
                )}
              </button>

              <span className="op-chip op-chip-normal">{user.role}</span>
            </div>
          </header>

          {syncError && (
            <div
              role="status"
              style={{
                margin: '14px 30px 0',
                padding: '10px 16px',
                borderRadius: 16,
                background: 'rgba(255, 194, 71, 0.14)',
                color: 'var(--status-warning)',
                fontSize: 12.5,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <WifiOff size={15} />
              <span>Polling paused or unreachable: {syncError}. Retaining last synced data.</span>
            </div>
          )}

          <main className="app-content">{children}</main>
        </div>
      </div>

      {/* Mobile bottom tab bar */}
      <nav className="mobile-tabbar" aria-label="Mobile navigation">
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = currentPath === item.path;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.path)}
              style={{
                border: 'none',
                borderRadius: 9999,
                padding: '9px 14px',
                background: active ? 'linear-gradient(135deg, var(--mint-1), var(--mint-2))' : 'transparent',
                color: active ? 'var(--bg-0)' : 'var(--text-2)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 11.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Icon size={16} />
              {active && <span>{item.label}</span>}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
