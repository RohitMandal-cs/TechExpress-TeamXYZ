import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Eye, Flame } from 'lucide-react';
import type { BottleneckItem, DepartmentConfig, DischargeEpisode, StaffUser } from '../../lib/types';
import { SpotlightCard } from '../../components/fx/SpotlightCard';
import { Button } from '../../components/ui/Button';
import { SlaChip } from '../../components/ui/Chip';
import { EmptyState, ForbiddenState } from '../../components/ui/StateViews';
import { QueueSkeleton } from '../../components/ui/Skeleton';

interface BottlenecksPageProps {
  currentUser: StaffUser;
  bottlenecks: BottleneckItem[];
  departments: DepartmentConfig[];
  episodes: DischargeEpisode[];
  loading: boolean;
  forbiddenError: string | null;
  onBackPermitted: () => void;
  onSelectEpisode: (episodeId: number) => void;
}

export function BottlenecksPage({
  currentUser,
  bottlenecks,
  departments,
  episodes,
  loading,
  forbiddenError,
  onBackPermitted,
  onSelectEpisode,
}: BottlenecksPageProps) {
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const heatTiles = useMemo(() => {
    return departments.map((d) => {
      const items = bottlenecks.filter((b) => b.department_code === d.code);
      const hasCrit = items.some((b) => b.sla_state === 'CRITICAL');
      const hasBlk = items.some((b) => b.sla_state === 'BLOCKED');
      const hasWarn = items.some((b) => b.sla_state === 'WARNING');
      const level = hasCrit ? 'CRITICAL' : hasBlk ? 'BLOCKED' : hasWarn ? 'WARNING' : 'NORMAL';
      return { dept: d, count: items.length, level };
    });
  }, [departments, bottlenecks]);

  if (forbiddenError) {
    return <ForbiddenState role={currentUser.role} required={forbiddenError} onBack={onBackPermitted} />;
  }

  return (
    <div style={{ display: 'grid', gap: 22 }}>
      {/* 5-Department Heat Strip */}
      <div>
        <div className="mono" style={{ fontSize: 11, color: 'var(--text-3)', letterSpacing: '0.08em', marginBottom: 10 }}>
          DEPARTMENT HEAT STRIP
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
          {heatTiles.map((tile) => {
            const tone = tile.level === 'CRITICAL' ? 'critical' : tile.level === 'BLOCKED' ? 'blocked' : 'default';
            const color =
              tile.level === 'CRITICAL'
                ? 'var(--status-critical)'
                : tile.level === 'BLOCKED'
                ? 'var(--violet-1)'
                : tile.level === 'WARNING'
                ? 'var(--status-warning)'
                : 'var(--status-normal)';

            return (
              <SpotlightCard key={tile.dept.code} hoverLift tone={tone} style={{ padding: 18 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="mono" style={{ fontSize: 11, color }}>{tile.dept.code}</span>
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 9999,
                      background: color,
                      animation: tile.level === 'CRITICAL' ? 'pulseDotFast 0.9s infinite' : undefined,
                    }}
                  />
                </div>
                <div style={{ fontSize: 14.5, fontWeight: 700, marginTop: 8 }}>{tile.dept.name}</div>
                <div className="mono" style={{ fontSize: 22, fontWeight: 700, color, marginTop: 6 }}>
                  {tile.count} <span style={{ fontSize: 11, color: 'var(--text-2)' }}>delayed/blocked</span>
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      </div>

      {/* Ranked Delayed & Blocked List */}
      {loading && bottlenecks.length === 0 ? (
        <QueueSkeleton />
      ) : bottlenecks.length === 0 ? (
        <EmptyState
          title="No active bottlenecks observed"
          description="All non-departed clearance tasks are currently within their configured demo SLA thresholds."
        />
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Flame size={16} color="var(--ember-1)" />
            <h3 className="font-display" style={{ margin: 0, fontSize: 17 }}>
              Ranked Delayed & Blocked Clearances ({bottlenecks.length})
            </h3>
          </div>

          {bottlenecks.map((b) => {
            const isExpanded = expandedId === b.task_id;
            const ep = episodes.find((e) => e.id === b.episode_id);
            const pct = Math.min(100, Math.round((b.elapsed_minutes / Math.max(1, b.sla_minutes)) * 100));
            const clr =
              b.sla_state === 'CRITICAL'
                ? 'var(--status-critical)'
                : b.sla_state === 'BLOCKED'
                ? 'var(--violet-2)'
                : 'var(--status-warning)';

            return (
              <SpotlightCard
                key={b.task_id}
                tone={b.sla_state === 'CRITICAL' ? 'critical' : b.sla_state === 'BLOCKED' ? 'blocked' : 'default'}
                style={{ padding: 20, display: 'grid', gap: 12 }}
              >
                <div
                  style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, cursor: 'pointer' }}
                  onClick={() => setExpandedId(isExpanded ? null : b.task_id)}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <span className="mono" style={{ fontSize: 13, fontWeight: 700, color: clr }}>
                        {b.episode_code} · {b.patient_code}
                      </span>
                      <span style={{ fontSize: 12.5, color: 'var(--text-2)' }}>
                        {b.ward} · Bed {b.bed}
                      </span>
                    </div>
                    <div style={{ fontSize: 15.5, fontWeight: 700, marginTop: 4 }}>
                      {b.task_title} <span style={{ color: 'var(--text-2)', fontWeight: 500 }}>· {b.department}</span>
                    </div>
                    <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-2)', marginTop: 4 }}>
                      Owner: {b.assigned_to} · Priority {b.priority_score}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <SlaChip state={b.sla_state} />
                    <span className="mono" style={{ fontSize: 13, fontWeight: 700 }}>
                      {Math.round(b.elapsed_minutes)}m / {b.sla_minutes}m
                    </span>
                    {isExpanded ? <ChevronUp size={16} color="var(--text-2)" /> : <ChevronDown size={16} color="var(--text-2)" />}
                  </div>
                </div>

                <div className="sla-track">
                  <div className="sla-fill" style={{ width: `${pct}%`, background: clr }} />
                </div>

                {b.blocker_reason && (
                  <div style={{ fontSize: 13, color: 'var(--violet-1)', fontWeight: 600 }}>
                    Blocker reason: {b.blocker_reason}
                  </div>
                )}

                {isExpanded && (
                  <div
                    style={{
                      padding: 16,
                      borderRadius: 16,
                      background: 'rgba(255,255,255,0.04)',
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 14,
                      animation: 'riseFade 260ms var(--ease-expo)',
                    }}
                  >
                    {ep ? (
                      <div style={{ fontSize: 13, color: 'var(--text-2)' }}>
                        <strong style={{ color: 'var(--text-1)' }}>Episode status:</strong> {ep.status} ·{' '}
                        {ep.pending_departments.length} departments pending · Est. ~{ep.estimate.estimated_remaining_minutes}m ({ep.estimate.delay_risk} risk)
                      </div>
                    ) : (
                      <div style={{ fontSize: 13, color: 'var(--text-2)' }}>
                        Inspect episode detail for full department rail and immutable event timeline.
                      </div>
                    )}
                    <Button variant="secondary" size="sm" onClick={() => onSelectEpisode(b.episode_id)}>
                      <Eye size={13} /> Open episode
                    </Button>
                  </div>
                )}
              </SpotlightCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
