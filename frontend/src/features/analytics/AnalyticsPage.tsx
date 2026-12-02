import { useState } from 'react';
import { BarChart3, HelpCircle } from 'lucide-react';
import type { AnalyticsReport, StaffUser } from '../../lib/types';
import { SpotlightCard } from '../../components/fx/SpotlightCard';
import { NumberRoll } from '../../components/fx/NumberRoll';
import { Button } from '../../components/ui/Button';
import { Drawer } from '../../components/ui/Drawer';
import { ForbiddenState } from '../../components/ui/StateViews';
import { QueueSkeleton } from '../../components/ui/Skeleton';

interface AnalyticsPageProps {
  currentUser: StaffUser;
  analytics: AnalyticsReport | null;
  loading: boolean;
  forbiddenError: string | null;
  onBackPermitted: () => void;
}

export function AnalyticsPage({
  currentUser,
  analytics,
  loading,
  forbiddenError,
  onBackPermitted,
}: AnalyticsPageProps) {
  const [windowMode, setWindowMode] = useState<'all' | '7d' | '24h'>('all');
  const [drawerOpen, setDrawerOpen] = useState(false);

  if (forbiddenError) {
    return <ForbiddenState role={currentUser.role} required={forbiddenError} onBack={onBackPermitted} />;
  }

  if (loading && !analytics) {
    return <QueueSkeleton />;
  }

  if (!analytics) {
    return <QueueSkeleton />;
  }

  const { summary, department_metrics, process_comparison } = analytics;
  const maxComp = Math.max(1, process_comparison.sequential_minutes);
  const maxDeptDuration = Math.max(
    1,
    ...department_metrics.map((d) => d.avg_task_duration_minutes ?? d.configured_sla_minutes)
  );

  return (
    <div style={{ display: 'grid', gap: 22 }}>
      {/* Top Disclosure + Segmented Window Selector */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="op-chip op-chip-warning">Synthetic demo metrics — derived from stored events</span>
          <Button variant="text" size="sm" onClick={() => setDrawerOpen(true)}>
            <HelpCircle size={13} /> How this is calculated
          </Button>
        </div>

        <div
          style={{
            display: 'inline-flex',
            padding: 4,
            borderRadius: 9999,
            background: 'rgba(255,255,255,0.05)',
            gap: 4,
          }}
        >
          {(
            [
              ['all', 'All stored'],
              ['7d', '7d (all stored)'],
              ['24h', '24h (all stored)'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setWindowMode(key)}
              style={{
                border: 'none',
                borderRadius: 9999,
                padding: '7px 14px',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                background: windowMode === key ? 'linear-gradient(135deg, var(--mint-1), var(--mint-2))' : 'transparent',
                color: windowMode === key ? 'var(--bg-0)' : 'var(--text-2)',
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="kpi-strip">
        <SpotlightCard hoverLift style={{ padding: 20 }}>
          <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-3)' }}>EPISODES</div>
          <div style={{ fontSize: 30, fontWeight: 700, marginTop: 6, color: 'var(--mint-1)' }}>
            <NumberRoll value={summary.completed_episodes} />
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 4 }}>
            Completed · {summary.active_episodes} active · {summary.cancelled_episodes} cancelled
          </div>
        </SpotlightCard>

        <SpotlightCard hoverLift style={{ padding: 20 }}>
          <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-3)' }}>AVG / MEDIAN TURNAROUND</div>
          <div style={{ fontSize: 30, fontWeight: 700, marginTop: 6 }}>
            {summary.avg_turnaround_minutes !== null ? (
              <NumberRoll value={summary.avg_turnaround_minutes} decimals={1} suffix="m" />
            ) : (
              '—'
            )}
          </div>
          <div className="mono" style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 4 }}>
            Median: {summary.median_turnaround_minutes !== null ? `${summary.median_turnaround_minutes}m` : '—'}
          </div>
        </SpotlightCard>

        <SpotlightCard hoverLift style={{ padding: 20 }}>
          <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-3)' }}>POST-APPROVAL BED-HOURS</div>
          <div style={{ fontSize: 30, fontWeight: 700, marginTop: 6, color: 'var(--ember-1)' }}>
            <NumberRoll value={summary.post_approval_bed_hours} decimals={2} suffix="h" />
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 4 }}>Sum(departed_at − approved_at)</div>
        </SpotlightCard>

        <SpotlightCard hoverLift tone={summary.total_sla_breaches > 0 ? 'critical' : 'default'} style={{ padding: 20 }}>
          <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-3)' }}>BOTTLENECK & SLA BREACHES</div>
          <div style={{ fontSize: 19, fontWeight: 700, marginTop: 8, color: 'var(--status-critical)' }}>
            {summary.most_frequent_bottleneck}
          </div>
          <div className="mono" style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 6 }}>
            Total SLA breaches: {summary.total_sla_breaches}
          </div>
        </SpotlightCard>
      </div>

      {/* Charts */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 20 }}>
        <SpotlightCard style={{ padding: 24, display: 'grid', gap: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BarChart3 size={17} color="var(--mint-2)" />
            <h3 className="font-display" style={{ margin: 0, fontSize: 17 }}>
              Department Avg Duration vs. Demo SLA
            </h3>
          </div>

          <div style={{ display: 'grid', gap: 14 }}>
            {department_metrics.map((d) => {
              const dur = d.avg_task_duration_minutes ?? 0;
              const pct = Math.min(100, Math.round((dur / maxDeptDuration) * 100));
              const slaPct = Math.min(100, Math.round((d.configured_sla_minutes / maxDeptDuration) * 100));
              return (
                <div key={d.department_code}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 6 }}>
                    <span style={{ fontWeight: 600 }}>{d.department_name}</span>
                    <span className="mono" style={{ color: 'var(--mint-1)' }}>
                      {d.avg_task_duration_minutes !== null ? `${d.avg_task_duration_minutes}m avg` : 'No completed'} / {d.configured_sla_minutes}m SLA
                    </span>
                  </div>
                  <div className="sla-track" style={{ height: 10 }}>
                    <div
                      className="sla-fill"
                      style={{
                        width: `${pct}%`,
                        background: 'linear-gradient(90deg, var(--mint-2), var(--mint-1))',
                      }}
                    />
                    <span className="sla-tick" style={{ left: `${slaPct}%` }} title={`Configured SLA: ${d.configured_sla_minutes}m`} />
                  </div>
                </div>
              );
            })}
          </div>
        </SpotlightCard>

        <SpotlightCard style={{ padding: 24, display: 'grid', gap: 18 }}>
          <h3 className="font-display" style={{ margin: 0, fontSize: 17 }}>
            Sequential vs. Parallel Demo Model
          </h3>
          <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-2)' }}>
            {process_comparison.assumption_note}
          </p>
          <div style={{ display: 'grid', gap: 14 }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700, marginBottom: 6 }}>
                <span>Sequential Handoffs (Sum)</span>
                <span className="mono" style={{ color: 'var(--ember-1)' }}>{process_comparison.sequential_minutes}m</span>
              </div>
              <div className="sla-track" style={{ height: 12 }}>
                <div className="sla-fill" style={{ width: '100%', background: 'linear-gradient(90deg, var(--ember-1), var(--ember-2))' }} />
              </div>
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700, marginBottom: 6 }}>
                <span>Parallel Execution (Max SLA)</span>
                <span className="mono" style={{ color: 'var(--mint-1)' }}>{process_comparison.parallel_minutes}m</span>
              </div>
              <div className="sla-track" style={{ height: 12 }}>
                <div
                  className="sla-fill"
                  style={{
                    width: `${Math.round((process_comparison.parallel_minutes / maxComp) * 100)}%`,
                    background: 'linear-gradient(90deg, var(--mint-1), var(--mint-2))',
                  }}
                />
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
            {process_comparison.breakdown.map((b) => (
              <div key={b.department} style={{ padding: '10px 12px', borderRadius: 14, background: 'rgba(255,255,255,0.04)', fontSize: 12 }}>
                <div style={{ fontWeight: 600 }}>{b.department}</div>
                <div className="mono" style={{ color: 'var(--mint-2)', marginTop: 2 }}>{b.demo_sla_minutes}m SLA</div>
              </div>
            ))}
          </div>
        </SpotlightCard>
      </div>

      {/* Department Metrics Table */}
      <SpotlightCard style={{ padding: 24, overflowX: 'auto' }}>
        <h3 className="font-display" style={{ margin: '0 0 16px', fontSize: 17 }}>
          Department Breakdown (Persisted SQLite Records)
        </h3>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr className="mono" style={{ color: 'var(--text-3)', fontSize: 11, textAlign: 'left' }}>
              <th style={{ padding: '10px 12px' }}>DEPARTMENT</th>
              <th style={{ padding: '10px 12px' }}>DEMO SLA</th>
              <th style={{ padding: '10px 12px' }}>TOTAL</th>
              <th style={{ padding: '10px 12px' }}>COMPLETED</th>
              <th style={{ padding: '10px 12px' }}>ACTIVE</th>
              <th style={{ padding: '10px 12px' }}>BLOCKED</th>
              <th style={{ padding: '10px 12px' }}>SLA BREACHES</th>
              <th style={{ padding: '10px 12px' }}>AVG DURATION</th>
            </tr>
          </thead>
          <tbody>
            {department_metrics.map((m) => (
              <tr key={m.department_code} style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                <td style={{ padding: '12px', fontWeight: 700 }}>{m.department_name}</td>
                <td className="mono" style={{ padding: '12px' }}>{m.configured_sla_minutes}m</td>
                <td className="mono" style={{ padding: '12px' }}>{m.total_tasks}</td>
                <td className="mono" style={{ padding: '12px', color: 'var(--status-normal)' }}>{m.completed_tasks}</td>
                <td className="mono" style={{ padding: '12px' }}>{m.active_tasks}</td>
                <td className="mono" style={{ padding: '12px', color: m.blocked_tasks > 0 ? 'var(--violet-1)' : undefined }}>{m.blocked_tasks}</td>
                <td className="mono" style={{ padding: '12px', color: m.sla_breaches > 0 ? 'var(--status-critical)' : undefined }}>{m.sla_breaches}</td>
                <td className="mono" style={{ padding: '12px' }}>{m.avg_task_duration_minutes !== null ? `${m.avg_task_duration_minutes}m` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </SpotlightCard>

      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} width={480} ariaLabel="Calculation definitions">
        <div style={{ display: 'grid', gap: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 className="font-display" style={{ margin: 0, fontSize: 20 }}>How metrics are calculated</h3>
            <Button variant="secondary" size="sm" onClick={() => setDrawerOpen(false)}>Close</Button>
          </div>
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-2)', lineHeight: 1.65 }}>
            {analytics.reporting_note}
          </p>
          <div style={{ display: 'grid', gap: 12, fontSize: 13, color: 'var(--text-2)' }}>
            <div><strong style={{ color: 'var(--text-1)' }}>Turnaround:</strong> (departed_at − approved_at) in minutes across episodes in DEPARTED state.</div>
            <div><strong style={{ color: 'var(--text-1)' }}>Post-approval bed-hours:</strong> Sum of turnaround minutes divided by 60 across completed episodes.</div>
            <div><strong style={{ color: 'var(--text-1)' }}>Task duration:</strong> (completed_at − started_at) for tasks with both timestamps recorded.</div>
            <div><strong style={{ color: 'var(--text-1)' }}>Sequential vs Parallel:</strong> Theoretical baseline summing clearance department SLAs vs taking max independent SLA.</div>
          </div>
        </div>
      </Drawer>
    </div>
  );
}
