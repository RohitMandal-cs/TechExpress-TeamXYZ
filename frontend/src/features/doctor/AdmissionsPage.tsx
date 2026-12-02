import React, { useMemo, useState } from 'react';
import { ClipboardCheck, Eye, Search, Sparkles } from 'lucide-react';
import { api } from '../../lib/api/adapter';
import { ApiError } from '../../lib/api/client';
import type { Admission, DischargeEpisode, StaffUser } from '../../lib/types';
import { SpotlightCard } from '../../components/fx/SpotlightCard';
import { Button } from '../../components/ui/Button';
import { EpisodeStatusChip } from '../../components/ui/Chip';
import { Modal } from '../../components/ui/Modal';
import { EmptyState, ForbiddenState } from '../../components/ui/StateViews';
import { QueueSkeleton } from '../../components/ui/Skeleton';

interface AdmissionsPageProps {
  currentUser: StaffUser;
  admissions: Admission[];
  episodes: DischargeEpisode[];
  loading: boolean;
  forbiddenError: string | null;
  onBackPermitted: () => void;
  onInitiated: (ep: DischargeEpisode) => Promise<void>;
  onSelectEpisode: (id: number) => void;
}

const DEPT_COLORS: Record<string, string> = {
  BILLING: '#2EE6A6',
  PHARMACY: '#B388FF',
  NURSING: '#5BE3A8',
  TRANSPORT: '#FFC247',
  COORDINATOR: '#7CFFCB',
};

export function AdmissionsPage({
  currentUser,
  admissions,
  episodes,
  loading,
  forbiddenError,
  onBackPermitted,
  onInitiated,
  onSelectEpisode,
}: AdmissionsPageProps) {
  const [search, setSearch] = useState('');
  const [wardFilter, setWardFilter] = useState('ALL');
  const [selectedAdm, setSelectedAdm] = useState<Admission | null>(null);
  const [priority, setPriority] = useState<'STANDARD' | 'EXPEDITED'>('STANDARD');
  const [note, setNote] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [createdEpisode, setCreatedEpisode] = useState<DischargeEpisode | null>(null);

  const wards = useMemo(() => {
    const uniq = Array.from(new Set(admissions.map((a) => a.ward)));
    return ['ALL', ...uniq];
  }, [admissions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return admissions.filter((a) => {
      if (wardFilter !== 'ALL' && a.ward !== wardFilter) return false;
      if (q && !`${a.patient_code} ${a.admission_code} ${a.ward} ${a.bed}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [admissions, search, wardFilter]);

  if (forbiddenError) {
    return <ForbiddenState role={currentUser.role} required={forbiddenError} onBack={onBackPermitted} />;
  }

  const isDoctor = currentUser.role === 'DOCTOR';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAdm || !confirmed || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.initiateDischarge(selectedAdm.id, priority, note);
      setSelectedAdm(null);
      setConfirmed(false);
      setNote('');
      setPriority('STANDARD');
      setCreatedEpisode(res.episode);
      await onInitiated(res.episode);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setError('403 Forbidden: Only an authorized clinician (DOCTOR) can initiate medical discharge.');
      } else {
        setError(err instanceof Error ? err.message : 'Failed to initiate discharge');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {/* Filter bar */}
      <SpotlightCard style={{ padding: 18, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, flex: '1 1 420px' }}>
          <div style={{ position: 'relative', flex: '1 1 240px' }}>
            <Search size={15} color="var(--text-3)" style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)' }} />
            <input
              className="op-input"
              style={{ paddingLeft: 40 }}
              placeholder="Search synthetic patient code (SYN-PT-*), admission, or bed..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="op-select"
            style={{ width: 'auto', minWidth: 200 }}
            value={wardFilter}
            onChange={(e) => setWardFilter(e.target.value)}
            aria-label="Filter by ward"
          >
            {wards.map((w) => (
              <option key={w} value={w}>
                {w === 'ALL' ? 'All Wards' : w}
              </option>
            ))}
          </select>
        </div>
        <span className="mono" style={{ fontSize: 12, color: 'var(--text-2)' }}>
          {filtered.length} admissions
        </span>
      </SpotlightCard>

      {!isDoctor && (
        <div style={{ padding: '12px 18px', borderRadius: 16, background: 'rgba(179,136,255,0.12)', color: 'var(--violet-1)', fontSize: 13 }}>
          Viewing in oversight mode ({currentUser.role}). Medical discharge initiation is restricted by backend RBAC to <strong>DOCTOR</strong>.
        </div>
      )}

      {/* Celebratory Tasks Created Summary after API confirmation */}
      {createdEpisode && (
        <SpotlightCard tone="ready" style={{ padding: 24, animation: 'riseFade 520ms var(--ease-expo)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Sparkles size={19} color="var(--mint-1)" />
              <div>
                <div className="mono" style={{ fontSize: 11, color: 'var(--mint-1)' }}>TASKS CREATED BY BACKEND</div>
                <div className="font-display" style={{ fontSize: 18 }}>
                  {createdEpisode.episode_code} • {createdEpisode.patient_code}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button variant="secondary" size="sm" onClick={() => setCreatedEpisode(null)}>
                Dismiss
              </Button>
              <Button variant="primary" size="sm" withArrow onClick={() => onSelectEpisode(createdEpisode.id)}>
                Open episode
              </Button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
            {createdEpisode.tasks.map((t, idx) => {
              const clr = DEPT_COLORS[t.department_code] || 'var(--mint-2)';
              return (
                <div
                  key={t.id}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 16,
                    background: 'rgba(255,255,255,0.05)',
                    boxShadow: `0 0 24px -10px ${clr}, inset 0 1px 0 rgba(255,255,255,0.12)`,
                    animation: `riseFade 480ms cubic-bezier(0.16, 1, 0.3, 1) ${idx * 90}ms both`,
                  }}
                >
                  <div className="mono" style={{ fontSize: 10.5, color: clr, fontWeight: 700 }}>
                    {t.department_code}
                  </div>
                  <div style={{ fontSize: 13, fontWeight: 700, marginTop: 3 }}>{t.title}</div>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>
                    {t.status} • {t.sla_minutes}m SLA
                  </div>
                </div>
              );
            })}
          </div>
        </SpotlightCard>
      )}

      {loading && admissions.length === 0 ? (
        <QueueSkeleton />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No matching synthetic admissions"
          description="Try clearing the search query or selecting All Wards."
          actionLabel="Clear filters"
          onAction={() => {
            setSearch('');
            setWardFilter('ALL');
          }}
        />
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {filtered.map((adm) => {
            const ep = episodes.find((e) => e.episode_code === adm.active_episode_code);
            return (
              <SpotlightCard
                key={adm.id}
                hoverLift
                data-cursor={ep ? 'row' : undefined}
                style={{
                  padding: '18px 22px',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16,
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 18 }}>
                  <div>
                    <div className="mono" style={{ fontSize: 16, fontWeight: 700, color: 'var(--mint-1)' }}>
                      {adm.patient_code}
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-2)' }}>{adm.display_label}</div>
                  </div>
                  <div style={{ minWidth: 160 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700 }}>{adm.ward}</div>
                    <div className="mono" style={{ fontSize: 12, color: 'var(--text-2)' }}>
                      Bed {adm.bed} • {adm.admission_code}
                    </div>
                  </div>
                  <div>
                    <div className="mono" style={{ fontSize: 11, color: 'var(--text-3)' }}>ADMITTED (UTC)</div>
                    <div className="mono" style={{ fontSize: 12, color: 'var(--text-2)' }}>
                      {adm.admitted_at.replace('T', ' ').replace('Z', '')}
                    </div>
                  </div>
                  <div>
                    {ep ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <EpisodeStatusChip status={ep.status} />
                        <span className="mono" style={{ fontSize: 12, color: 'var(--text-2)' }}>{ep.episode_code}</span>
                      </div>
                    ) : (
                      <span className="op-chip op-chip-muted">{adm.status}</span>
                    )}
                  </div>
                </div>

                <div>
                  {adm.status === 'ADMITTED' && isDoctor ? (
                    <Button
                      variant="primary"
                      size="md"
                      withArrow
                      onClick={() => {
                        setError('');
                        setConfirmed(false);
                        setSelectedAdm(adm);
                      }}
                    >
                      <ClipboardCheck size={15} /> Initiate discharge
                    </Button>
                  ) : ep ? (
                    <Button variant="secondary" size="md" onClick={() => onSelectEpisode(ep.id)}>
                      <Eye size={14} /> Open episode
                    </Button>
                  ) : (
                    <span className="mono" style={{ fontSize: 12, color: 'var(--text-3)' }}>
                      {adm.status}
                    </span>
                  )}
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      )}

      {/* Discharge Approval Modal */}
      <Modal
        open={selectedAdm !== null}
        onClose={() => {
          if (!busy) setSelectedAdm(null);
        }}
        title={selectedAdm ? `Initiate discharge — ${selectedAdm.patient_code}` : 'Initiate discharge'}
        subtitle={
          selectedAdm
            ? `${selectedAdm.ward} · Bed ${selectedAdm.bed}. Backend will generate Billing, Pharmacy, Nursing, Transport, and Final Verification tasks.`
            : undefined
        }
      >
        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 16 }}>
          {error && (
            <div style={{ padding: 12, borderRadius: 14, background: 'rgba(255,77,94,0.16)', color: 'var(--status-critical)', fontSize: 13 }}>
              {error}
            </div>
          )}

          <div>
            <label className="mono" style={{ display: 'block', fontSize: 11, color: 'var(--text-2)', marginBottom: 6 }}>
              OPERATIONAL PRIORITY (NON-CLINICAL SCHEDULING FLAG)
            </label>
            <select
              className="op-select"
              value={priority}
              onChange={(e) => setPriority(e.target.value as 'STANDARD' | 'EXPEDITED')}
            >
              <option value="STANDARD">STANDARD</option>
              <option value="EXPEDITED">EXPEDITED</option>
            </select>
          </div>

          <div>
            <label className="mono" style={{ display: 'block', fontSize: 11, color: 'var(--text-2)', marginBottom: 6 }}>
              OPERATIONAL HANDOFF NOTE (OPTIONAL)
            </label>
            <textarea
              className="op-textarea"
              rows={3}
              placeholder="e.g. Medically cleared; family pickup expected this afternoon"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '12px 14px',
              borderRadius: 14,
              background: 'rgba(255,255,255,0.04)',
              fontSize: 13.5,
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              style={{ accentColor: 'var(--mint-2)', width: 16, height: 16 }}
            />
            <span>I confirm the medical discharge approval</span>
          </label>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
            <Button variant="text" onClick={() => setSelectedAdm(null)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="lg" withArrow loading={busy} disabled={!confirmed}>
              Approve and start clearance
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
