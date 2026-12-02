import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search, Activity, Layers } from 'lucide-react';
import type { DischargeEpisode, StaffUser } from '../../lib/types';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  user: StaffUser;
  episodes: DischargeEpisode[];
  onNavigate: (path: string) => void;
  onOpenEpisode: (id: number) => void;
}

export function CommandPalette({
  open,
  onClose,
  user,
  episodes,
  onNavigate,
  onOpenEpisode,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const navItems = useMemo(() => {
    const role = user.role;
    const isOversight = ['COORDINATOR', 'SUPERVISOR', 'ADMIN'].includes(role);
    const isDoctor = role === 'DOCTOR';
    const isDept = ['BILLING', 'PHARMACY', 'NURSING', 'TRANSPORT'].includes(role);

    const items: { label: string; hint: string; path: string }[] = [];
    if (isOversight || isDoctor) items.push({ label: 'Coordinator Operations Center', hint: '/app/operations', path: '/app/operations' });
    if (isDoctor || isOversight) items.push({ label: 'Admissions & Medical Approval', hint: '/app/admissions', path: '/app/admissions' });
    if (isDept || isOversight) items.push({ label: 'Department Clearance Tasks', hint: '/app/tasks', path: '/app/tasks' });
    if (isOversight) {
      items.push({ label: 'Bottleneck Radar', hint: '/app/bottlenecks', path: '/app/bottlenecks' });
      items.push({ label: 'Turnaround Analytics', hint: '/app/analytics', path: '/app/analytics' });
      items.push({ label: 'Immutable Audit Trail', hint: '/app/audit', path: '/app/audit' });
      items.push({ label: 'Demo SLA Settings', hint: '/app/settings', path: '/app/settings' });
    }
    items.push({ label: 'Public Landing Showcase', hint: '/', path: '/' });
    return items;
  }, [user.role]);

  const filteredNav = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return navItems;
    return navItems.filter((n) => `${n.label} ${n.hint}`.toLowerCase().includes(q));
  }, [navItems, query]);

  const filteredEpisodes = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? episodes.filter((ep) =>
          `${ep.episode_code} ${ep.patient_code} ${ep.ward} ${ep.bed} ${ep.status}`.toLowerCase().includes(q)
        )
      : episodes;
    return list.slice(0, 6);
  }, [episodes, query]);

  if (!open) return null;

  return (
    <div className="op-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Command palette">
      <div
        className="op-modal"
        style={{ width: 'min(640px, 100%)', padding: 18 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '4px 10px 14px' }}>
          <Search size={18} color="var(--mint-2)" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search synthetic patient code (SYN-PT-*), episode, ward, or jump to view..."
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              background: 'transparent',
              color: 'var(--text-1)',
              fontSize: 14.5,
              fontFamily: 'var(--font-body)',
            }}
          />
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-3)' }}>
            ESC
          </span>
        </div>

        <div style={{ display: 'grid', gap: 12, maxHeight: '60vh', overflowY: 'auto', padding: '4px 4px 6px' }}>
          {filteredEpisodes.length > 0 && (
            <div>
              <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-3)', letterSpacing: '0.08em', padding: '0 10px 6px' }}>
                SYNTHETIC DISCHARGE EPISODES
              </div>
              <div style={{ display: 'grid', gap: 4 }}>
                {filteredEpisodes.map((ep) => (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenEpisode(ep.id);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      width: '100%',
                      padding: '10px 12px',
                      border: 'none',
                      borderRadius: 14,
                      background: 'rgba(255,255,255,0.04)',
                      color: 'var(--text-1)',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <Activity size={15} color="var(--mint-2)" />
                      <span className="mono" style={{ fontWeight: 700, fontSize: 13 }}>{ep.episode_code}</span>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--mint-1)' }}>{ep.patient_code}</span>
                      <span style={{ fontSize: 12, color: 'var(--text-2)' }}>{ep.ward} · {ep.bed}</span>
                    </div>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--text-2)' }}>{ep.status}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-3)', letterSpacing: '0.08em', padding: '0 10px 6px' }}>
              WORKSPACE ROUTES
            </div>
            <div style={{ display: 'grid', gap: 4 }}>
              {filteredNav.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigate(item.path);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    width: '100%',
                    padding: '10px 12px',
                    border: 'none',
                    borderRadius: 14,
                    background: 'rgba(255,255,255,0.03)',
                    color: 'var(--text-1)',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5, fontWeight: 600 }}>
                    <Layers size={14} color="var(--text-2)" />
                    {item.label}
                  </span>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--text-3)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    {item.hint} <ArrowRight size={12} />
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
