import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Eye,
  Lock,
  PanelRightClose,
  PanelRightOpen,
  Search,
} from 'lucide-react';
import type { BottleneckItem, DischargeEpisode, StaffUser } from '../../lib/types';
import { SpotlightCard } from '../../components/fx/SpotlightCard';
import { NumberRoll } from '../../components/fx/NumberRoll';
import { Button } from '../../components/ui/Button';
import { EpisodeStatusChip, RiskChip, TaskStateIcon } from '../../components/ui/Chip';
import { EmptyState, ForbiddenState } from '../../components/ui/StateViews';
import { QueueSkeleton } from '../../components/ui/Skeleton';

interface OperationsCenterPageProps {
  currentUser: StaffUser;
  episodes: DischargeEpisode[];
  bottlenecks: BottleneckItem[];
  loading: boolean;
  forbiddenError: string | null;
  onBackPermitted: () => void;
  onSelectEpisode: (episodeId: number) => void;
  onQuickDepart: (episode: DischargeEpisode) => Promise<void>;
}

function formatMinutesTimer(mins: number): string {
  const totalSec = Math.max(0, Math.round(mins * 60));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function riskWeight(ep: DischargeEpisode): number {
  if (ep.status === 'BLOCKED') return 0;
  if (ep.tasks.some((t) => t.sla_state === 'CRITICAL')) return 1;
  if (ep.estimate.delay_risk === 'HIGH') return 2;
  if (ep.estimate.delay_risk === 'MEDIUM') return 3;
  if (ep.status === 'READY_TO_LEAVE') return 4;
  if (ep.status === 'DEPARTED') return 6;
  if (ep.status === 'CANCELLED') return 7;
  return 5;
}

export function OperationsCenterPage({
  currentUser,
  episodes,
  bottlenecks,
  loading,
  forbiddenError,
  onBackPermitted,
  onSelectEpisode,
  onQuickDepart,
}: OperationsCenterPageProps) {
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [quickChip, setQuickChip] = useState<'ALL' | 'CRITICAL' | 'BLOCKED' | 'READY'>('ALL');
  const [radarOpen, setRadarOpen] = useState(true);
  const [pulsedId, setPulsedId] = useState<number | null>(null);
  const [departingId, setDepartingId] = useState<number | null>(null);
  const [flashedIds, setFlashedIds] = useState<Record<number, boolean>>({});
  const prevStatusRef = useRef<Record<number, string>>({});

  useEffect(() => {
    const nextFlashes: number[] = [];
    for (const ep of episodes) {
      const prev = prevStatusRef.current[ep.id];
      if (prev && prev !== ep.status) {
        nextFlashes.push(ep.id);
      }
      prevStatusRef.current[ep.id] = ep.status;
    }
    if (nextFlashes.length > 0) {
      setFlashedIds((cur) => {
        const copy = { ...cur };
        nextFlashes.forEach((id) => (copy[id] = true));
        return copy;
      });
      const t = window.setTimeout(() => {
        setFlashedIds((cur) => {
          const copy = { ...cur };
          nextFlashes.forEach((id) => delete copy[id]);
          return copy;
        });
      }, 1250);
      return () => window.clearTimeout(t);
    }
  }, [episodes]);

  const activeEpisodes = useMemo(
    () => episodes.filter((e) => e.status !== 'DEPARTED' && e.status !== 'CANCELLED'),
    [episodes]
  );

  const criticalCount = useMemo(
    () =>
      activeEpisodes.filter((e) => e.tasks.some((t) => t.sla_state === 'CRITICAL')).length,
    [activeEpisodes]
  );
  const blockedCount = useMemo(
    () => activeEpisodes.filter((e) => e.status === 'BLOCKED').length,
    [activeEpisodes]
  );
  const readyCount = useMemo(
    () => activeEpisodes.filter((e) => e.can_depart).length,
    [activeEpisodes]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...episodes]
      .filter((ep) => {
        if (statusFilter === 'ACTIVE' && (ep.status === 'DEPARTED' || ep.status === 'CANCELLED')) return false;
        if (statusFilter !== 'ALL' && statusFilter !== 'ACTIVE' && ep.status !== statusFilter) return false;

        if (quickChip === 'CRITICAL' && !ep.tasks.some((t) => t.sla_state === 'CRITICAL')) return false;
        if (quickChip === 'BLOCKED' && ep.status !== 'BLOCKED') return false;
        if (quickChip === 'READY' && !ep.can_depart) return false;

        if (deptFilter !== 'ALL') {
          const hasPending = ep.tasks.some((t) => t.department_code === deptFilter && t.status !== 'COMPLETED');
          if (!hasPending) return false;
        }
        if (q) {
          const hay = `${ep.episode_code} ${ep.patient_code} ${ep.ward} ${ep.bed}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const rw = riskWeight(a) - riskWeight(b);
        if (rw !== 0) return rw;
        return b.elapsed_since_approval_minutes - a.elapsed_since_approval_minutes;
      });
  }, [episodes, search, deptFilter, statusFilter, quickChip]);

  if (forbiddenError) {
    return <ForbiddenState role={currentUser.role} required={forbiddenError} onBack={onBackPermitted} />;
  }

  const canCoord = currentUser.role === 'COORDINATOR' || currentUser.role === 'ADMIN';

  const scrollToEpisode = (epId: number) => {
    setStatusFilter('ACTIVE');
    setQuickChip('ALL');
    setPulsedId(epId);
    window.setTimeout(() => {
      document.getElementById(`ep-row-${epId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
    window.setTimeout(() => setPulsedId((cur) => (cur === epId ? null : cur)), 1800);
  };

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {/* Operational KPI Strip */}
      <div className="kpi-strip">
        <SpotlightCard hoverLift style={{ padding: '18px 20px' }}>
          <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-3)', letterSpacing: '0.08em' }}>
            ACTIVE EPISODES
          </div>
          <div style={{ fontSize: 32, fontWeight: 700, marginTop: 6 }}>
            <NumberRoll value={activeEpisodes.length} />
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 4 }}>Live coordination queue</div>
        </SpotlightCard>

        <SpotlightCard hoverLift tone={criticalCount > 0 ? 'critical' : 'default'} style={{ padding: '18px 20px' }}>
          <div className="mono" style={{ fontSize: 10.5, color: 'var(--status-critical)', letterSpacing: '0.08em' }}>
            CRITICAL SLA
          </div>
          <div style={{ fontSize: 32, fontWeight: 700, marginTop: 6, color: criticalCount > 0 ? 'var(--status-critical)' : 'var(--text-1)' }}>
            <NumberRoll value={criticalCount} />
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 4 }}>Exceeded demo SLA threshold</div>
        </SpotlightCard>

        <SpotlightCard hoverLift tone={blockedCount > 0 ? 'blocked' : 'default'} style={{ padding: '18px 20px' }}>
          <div className="mono" style={{ fontSize: 10.5, color: 'var(--violet-2)', letterSpacing: '0.08em' }}>
            BLOCKED
          </div>
          <div style={{ fontSize: 32, fontWeight: 700, marginTop: 6, color: blockedCount > 0 ? 'var(--violet-1)' : 'var(--text-1)' }}>
            <NumberRoll value={blockedCount} />
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 4 }}>Requires coordinator unblock</div>
        </SpotlightCard>

        <SpotlightCard hoverLift tone={readyCount > 0 ? 'ready' : 'default'} style={{ padding: '18px 20px' }}>
          <div className="mono" style={{ fontSize: 10.5, color: 'var(--mint-1)', letterSpacing: '0.08em' }}>
            READY TO LEAVE
          </div>
          <div style={{ fontSize: 32, fontWeight: 700, marginTop: 6, color: readyCount > 0 ? 'var(--mint-1)' : 'var(--text-1)' }}>
            <NumberRoll value={readyCount} />
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 4 }}>All mandatory clearances passed</div>
        </SpotlightCard>
      </div>

      {/* Filters + Quick Chips */}
      <SpotlightCard style={{ padding: 16, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, flex: '1 1 460px', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 220px' }}>
            <Search size={14} color="var(--text-3)" style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)' }} />
            <input
              className="op-input"
              style={{ paddingLeft: 38, paddingTop: 11, paddingBottom: 11 }}
              placeholder="Search patient code (SYN-PT-*), episode, ward..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="op-select" style={{ width: 'auto', minWidth: 160, padding: '11px 14px' }} value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
            <option value="ALL">All Pending Depts</option>
            <option value="BILLING">Pending: Billing</option>
            <option value="PHARMACY">Pending: Pharmacy</option>
            <option value="NURSING">Pending: Nursing</option>
            <option value="TRANSPORT">Pending: Transport</option>
            <option value="COORDINATOR">Pending: Final Verify</option>
          </select>
          <select className="op-select" style={{ width: 'auto', minWidth: 155, padding: '11px 14px' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ACTIVE">Active Episodes</option>
            <option value="ALL">All Episodes</option>
            <option value="BLOCKED">Blocked</option>
            <option value="READY_TO_LEAVE">Ready to Leave</option>
            <option value="CLEARANCE_IN_PROGRESS">In Clearance</option>
            <option value="DEPARTED">Departed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {(
            [
              ['ALL', 'All'],
              ['CRITICAL', 'Critical'],
              ['BLOCKED', 'Blocked'],
              ['READY', 'Ready'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setQuickChip(key)}
              style={{
                border: 'none',
                borderRadius: 9999,
                padding: '7px 14px',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                background: quickChip === key ? 'linear-gradient(135deg, var(--mint-1), var(--mint-2))' : 'rgba(255,255,255,0.06)',
                color: quickChip === key ? 'var(--bg-0)' : 'var(--text-2)',
              }}
            >
              {label}
            </button>
          ))}

          <Button variant="secondary" size="sm" onClick={() => setRadarOpen((o) => !o)} title="Toggle Bottleneck Radar">
            {radarOpen ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
            Radar ({bottlenecks.length})
          </Button>
        </div>
      </SpotlightCard>

      {/* Main Split: Live Queue + Collapsible Bottleneck Radar */}
      <div className="ops-split" style={{ gridTemplateColumns: radarOpen ? undefined : '1fr' }}>
        <div style={{ display: 'grid', gap: 14 }}>
          {loading && episodes.length === 0 ? (
            <QueueSkeleton />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="No discharge episodes match these filters"
              description="Adjust status, department, or search criteria to inspect other synthetic episodes."
              actionLabel="Reset filters"
              onAction={() => {
                setSearch('');
                setDeptFilter('ALL');
                setStatusFilter('ACTIVE');
                setQuickChip('ALL');
              }}
            />
          ) : (
            filtered.map((ep) => {
              const hasCrit = ep.tasks.some((t) => t.sla_state === 'CRITICAL');
              const isBlocked = ep.status === 'BLOCKED';
              const isReady = ep.can_depart;
              const isFlashed = Boolean(flashedIds[ep.id]) || pulsedId === ep.id;

              const tone = isFlashed
                ? 'flash'
                : isBlocked
                ? 'blocked'
                : hasCrit
                ? 'critical'
                : isReady
                ? 'ready'
                : 'default';

              const timerColor =
                ep.status === 'DEPARTED'
                  ? 'var(--text-3)'
                  : hasCrit || isBlocked
                  ? 'var(--status-critical)'
                  : ep.tasks.some((t) => t.sla_state === 'WARNING')
                  ? 'var(--status-warning)'
                  : 'var(--mint-1)';

              const missingItems = ep.tasks
                .filter((t) => t.is_mandatory && t.status !== 'COMPLETED')
                .map((t) => `${t.department_code} (${t.status})`);

              return (
                <SpotlightCard
                  key={ep.id}
                  id={`ep-row-${ep.id}`}
                  tone={tone}
                  hoverLift
                  data-cursor="row"
                  onClick={() => onSelectEpisode(ep.id)}
                  style={{ padding: '20px 22px', cursor: 'pointer', display: 'grid', gap: 16 }}
                >
                  {/* Header line */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                      <span className="mono" style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-1)' }}>
                        {ep.patient_code}
                      </span>
                      <span className="mono" style={{ fontSize: 12.5, color: 'var(--mint-2)' }}>
                        {ep.episode_code}
                      </span>
                      <span style={{ fontSize: 12.5, color: 'var(--text-2)' }}>
                        {ep.ward} · Bed {ep.bed}
                      </span>
                      {ep.operational_priority === 'EXPEDITED' && (
                        <span className="op-chip op-chip-critical">EXPEDITED</span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <EpisodeStatusChip status={ep.status} />
                      <span
                        className="mono"
                        style={{
                          fontSize: 13,
                          fontWeight: 700,
                          color: timerColor,
                          padding: '5px 11px',
                          borderRadius: 9999,
                          background: 'rgba(255,255,255,0.04)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                        }}
                      >
                        <Clock size={12} /> {formatMinutesTimer(ep.elapsed_since_approval_minutes)}
                      </span>
                    </div>
                  </div>

                  {/* 5-node Department Clearance Rail */}
                  <div className="dept-rail">
                    {ep.tasks.map((t, idx) => {
                      const pillBg =
                        t.status === 'COMPLETED'
                          ? 'rgba(91, 227, 168, 0.14)'
                          : t.status === 'BLOCKED'
                          ? 'rgba(179, 136, 255, 0.16)'
                          : t.sla_state === 'CRITICAL'
                          ? 'rgba(255, 77, 94, 0.16)'
                          : t.sla_state === 'WARNING'
                          ? 'rgba(255, 194, 71, 0.14)'
                          : t.status === 'IN_PROGRESS'
                          ? 'rgba(124, 255, 203, 0.12)'
                          : 'rgba(255, 255, 255, 0.04)';

                      return (
                        <div
                          key={t.id}
                          style={{
                            position: 'relative',
                            padding: '10px 12px',
                            borderRadius: 16,
                            background: pillBg,
                            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 4,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                            <span className="mono" style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-1)' }}>
                              {idx + 1}. {t.department_code === 'COORDINATOR' ? 'VERIFY' : t.department_code}
                            </span>
                            <TaskStateIcon status={t.status} slaState={t.sla_state} />
                          </div>
                          <div className="mono" style={{ fontSize: 10, color: 'var(--text-2)' }}>
                            {t.status === 'IN_PROGRESS' ? 'ACTIVE' : t.status}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Explanation, Risk, Estimate, and Row Actions */}
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 14,
                    }}
                  >
                    <div style={{ display: 'grid', gap: 6, flex: '1 1 320px' }}>
                      {ep.active_blockers.length > 0 ? (
                        <div style={{ fontSize: 13, color: 'var(--violet-1)', fontWeight: 600 }}>
                          <Lock size={13} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
                          {ep.active_blockers[0].department}: {ep.active_blockers[0].reason}
                        </div>
                      ) : ep.highest_priority_task ? (
                        <div style={{ fontSize: 12.5, color: 'var(--text-2)' }}>
                          <strong style={{ color: 'var(--text-1)' }}>
                            {ep.highest_priority_task.department_name}
                          </strong>{' '}
                          (Score {ep.highest_priority_task.priority_score}) — {ep.highest_priority_task.priority_explanation}
                        </div>
                      ) : (
                        <div style={{ fontSize: 12.5, color: 'var(--mint-1)', fontWeight: 600 }}>
                          All mandatory clearances completed
                        </div>
                      )}

                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <RiskChip risk={ep.estimate.delay_risk} />
                        <span
                          className="mono"
                          style={{ fontSize: 11.5, color: 'var(--text-2)' }}
                          title={ep.estimate.estimate_label}
                        >
                          {ep.status === 'DEPARTED'
                            ? 'Departed'
                            : `Estimated ~${ep.estimate.estimated_remaining_minutes}m remaining`}
                        </span>
                      </div>
                    </div>

                    <div
                      style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button variant="secondary" size="sm" onClick={() => onSelectEpisode(ep.id)}>
                        <Eye size={13} /> Open
                      </Button>
                      {canCoord && ep.status !== 'DEPARTED' && ep.status !== 'CANCELLED' && (
                        <span
                          title={
                            ep.can_depart
                              ? 'Confirm physical departure'
                              : `Outstanding clearances: ${missingItems.join(', ')}`
                          }
                        >
                          <Button
                            variant="primary"
                            size="sm"
                            withArrow
                            loading={departingId === ep.id}
                            disabled={!ep.can_depart || departingId === ep.id}
                            onClick={async () => {
                              if (!ep.can_depart || departingId !== null) return;
                              setDepartingId(ep.id);
                              try {
                                await onQuickDepart(ep);
                              } finally {
                                setDepartingId(null);
                              }
                            }}
                          >
                            <CheckCircle2 size={13} /> Record departure
                          </Button>
                        </span>
                      )}
                    </div>
                  </div>
                </SpotlightCard>
              );
            })
          )}
        </div>

        {/* Collapsible Bottleneck Radar */}
        {radarOpen && (
          <SpotlightCard style={{ padding: 20, position: 'sticky', top: 112 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <AlertTriangle size={16} color="var(--status-critical)" />
                <h3 className="font-display" style={{ margin: 0, fontSize: 15 }}>
                  Bottleneck Radar
                </h3>
              </div>
              <span className="op-chip op-chip-critical">{bottlenecks.length} live</span>
            </div>

            {bottlenecks.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-2)', padding: '16px 0' }}>
                No SLA warnings, overdue tasks, or active blockers right now.
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {bottlenecks.map((b) => {
                  const pct = Math.min(100, Math.round((b.elapsed_minutes / Math.max(1, b.sla_minutes)) * 100));
                  const barColor =
                    b.sla_state === 'CRITICAL'
                      ? 'var(--status-critical)'
                      : b.sla_state === 'BLOCKED'
                      ? 'var(--violet-2)'
                      : 'var(--status-warning)';

                  return (
                    <button
                      key={b.task_id}
                      type="button"
                      onClick={() => scrollToEpisode(b.episode_id)}
                      style={{
                        border: 'none',
                        borderRadius: 16,
                        padding: 14,
                        background: 'rgba(255,255,255,0.04)',
                        color: 'var(--text-1)',
                        cursor: 'pointer',
                        textAlign: 'left',
                        display: 'grid',
                        gap: 8,
                        transition: 'background 200ms ease',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: barColor }}>
                          {b.patient_code} · {b.department_code}
                        </span>
                        <span className="mono" style={{ fontSize: 11, color: 'var(--text-2)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          {Math.round(b.elapsed_minutes)}m/{b.sla_minutes}m <ChevronRight size={12} />
                        </span>
                      </div>

                      <div style={{ fontSize: 12.5, fontWeight: 600 }}>{b.task_title}</div>
                      {b.blocker_reason && (
                        <div style={{ fontSize: 11.5, color: 'var(--violet-1)' }}>{b.blocker_reason}</div>
                      )}

                      <div className="sla-track">
                        <div className="sla-fill" style={{ width: `${pct}%`, background: barColor }} />
                      </div>
                      <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-3)' }}>
                        Owner: {b.assigned_to}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </SpotlightCard>
        )}
      </div>
    </div>
  );
}
