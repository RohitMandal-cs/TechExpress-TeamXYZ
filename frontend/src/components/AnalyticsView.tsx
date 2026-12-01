import { useState } from 'react';
import { BarChart3, Sliders } from 'lucide-react';
import { api } from '../api';
import type { AnalyticsReport, DepartmentConfig, StaffUser } from '../types';

interface Props {
  analytics: AnalyticsReport | null;
  departments: DepartmentConfig[];
  currentUser: StaffUser;
  onSlaUpdated: (msg: string) => void;
}

export function AnalyticsView({ analytics, departments, currentUser, onSlaUpdated }: Props) {
  const [slaEdits, setSlaEdits] = useState<Record<string, number>>({});
  const [busyDept, setBusyDept] = useState<string | null>(null);
  const [error, setError] = useState('');

  if (!analytics) {
    return <div className="panel" style={{ padding: 24 }}>Loading operational metrics...</div>;
  }

  const { summary, department_metrics, process_comparison } = analytics;
  const maxComp = Math.max(1, process_comparison.sequential_minutes);
  const canEditSla = ['COORDINATOR', 'SUPERVISOR', 'ADMIN'].includes(currentUser.role);

  return (
    <div>
      {error && <div className="msg-banner msg-error">{error}</div>}

      <div className="msg-banner" style={{ background: '#fef3c7', color: '#78350f', borderColor: '#d97706' }}>
        <span>{analytics.reporting_note}</span>
      </div>

      {/* Summary Metrics */}
      <div className="ops-strip">
        <div className="ops-stat">
          <div className="ops-stat-label">Completed Discharges</div>
          <div className="ops-stat-value tabular">{summary.completed_episodes}</div>
          <div style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>Active: {summary.active_episodes}</div>
        </div>
        <div className="ops-stat">
          <div className="ops-stat-label">Avg / Median Turnaround</div>
          <div className="ops-stat-value tabular">
            {summary.avg_turnaround_minutes !== null ? `${summary.avg_turnaround_minutes}m` : '—'}
          </div>
          <div style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>
            Median: {summary.median_turnaround_minutes !== null ? `${summary.median_turnaround_minutes}m` : '—'}
          </div>
        </div>
        <div className="ops-stat warn-border">
          <div className="ops-stat-label">Post-Approval Bed-Hours</div>
          <div className="ops-stat-value tabular">{summary.post_approval_bed_hours}h</div>
          <div style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>Sum(departed_at − approved_at)</div>
        </div>
        <div className="ops-stat alert-border">
          <div className="ops-stat-label">Primary Bottleneck Dept</div>
          <div style={{ fontSize: 17, fontWeight: 800, marginTop: 6 }}>{summary.most_frequent_bottleneck}</div>
          <div style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>SLA Breaches: {summary.total_sla_breaches}</div>
        </div>
      </div>

      <div className="analytics-grid">
        {/* Sequential vs Parallel Comparison */}
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <BarChart3 size={15} /> Sequential vs. Parallel Baseline (Demo Model)
            </h3>
          </div>
          <div style={{ padding: 16 }}>
            <p style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 0 }}>
              {process_comparison.assumption_note}
            </p>
            <div style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                <span>Sequential Handoffs (Sum of Clearances)</span>
                <span className="mono">{process_comparison.sequential_minutes} min</span>
              </div>
              <div className="bar-track">
                <div className="bar-fill" style={{ width: '100%' }} />
              </div>
            </div>
            <div style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                <span>Parallel Execution (Max Independent SLA)</span>
                <span className="mono">{process_comparison.parallel_minutes} min</span>
              </div>
              <div className="bar-track">
                <div
                  className="bar-fill parallel"
                  style={{ width: `${Math.round((process_comparison.parallel_minutes / maxComp) * 100)}%` }}
                />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
              {process_comparison.breakdown.map((b) => (
                <div key={b.department} style={{ background: '#fbf8f1', border: '1px solid var(--border-subtle)', padding: '6px 10px', borderRadius: 4, fontSize: 12 }}>
                  <strong>{b.department}</strong>: <span className="mono">{b.demo_sla_minutes}m</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Configurable Demo SLA Settings */}
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Sliders size={15} /> Configurable Demo SLA Thresholds
            </h3>
          </div>
          <div style={{ padding: 14 }}>
            <p style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 0 }}>
              Demo thresholds are configurable per hospital workflow—not universal clinical standards.
            </p>
            <div style={{ display: 'grid', gap: 8 }}>
              {departments.map((d) => {
                const val = slaEdits[d.code] ?? d.sla_minutes;
                return (
                  <div
                    key={d.code}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '8px 10px',
                      background: '#fbf8f1',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 4,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{d.name}</div>
                      <div className="mono" style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>
                        Warning at {Math.round(d.warning_ratio * 100)}% • Est. duration {d.default_est_minutes}m
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input
                        type="number"
                        min={5}
                        max={240}
                        className="input mono"
                        style={{ width: 72, padding: '4px 6px' }}
                        disabled={!canEditSla}
                        value={val}
                        onChange={(e) => setSlaEdits({ ...slaEdits, [d.code]: Number(e.target.value) })}
                      />
                      <span style={{ fontSize: 12 }}>min</span>
                      {canEditSla && (
                        <button
                          className="btn btn-secondary"
                          disabled={busyDept === d.code || val === d.sla_minutes || val < 5}
                          onClick={async () => {
                            setBusyDept(d.code);
                            setError('');
                            try {
                              await api.updateSla(d.code, val);
                              onSlaUpdated(`Updated ${d.name} SLA to ${val}m`);
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Update failed');
                            } finally {
                              setBusyDept(null);
                            }
                          }}
                        >
                          Save
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Department Performance Table */}
      <div className="panel">
        <div className="panel-header">
          <h3 className="panel-title">Department-Wise Turnaround & SLA Breakdown</h3>
        </div>
        <div className="table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th>Department</th>
                <th>Demo SLA</th>
                <th>Total Tasks</th>
                <th>Completed</th>
                <th>Active</th>
                <th>Blocked</th>
                <th>SLA Breaches</th>
                <th>Avg Duration</th>
              </tr>
            </thead>
            <tbody>
              {department_metrics.map((m) => (
                <tr key={m.department_code}>
                  <td><strong>{m.department_name}</strong></td>
                  <td className="mono">{m.configured_sla_minutes}m</td>
                  <td className="mono">{m.total_tasks}</td>
                  <td className="mono">{m.completed_tasks}</td>
                  <td className="mono">{m.active_tasks}</td>
                  <td className="mono" style={{ color: m.blocked_tasks > 0 ? 'var(--block-ink)' : undefined, fontWeight: m.blocked_tasks > 0 ? 800 : 400 }}>
                    {m.blocked_tasks}
                  </td>
                  <td className="mono" style={{ color: m.sla_breaches > 0 ? 'var(--crit-ink)' : undefined, fontWeight: m.sla_breaches > 0 ? 800 : 400 }}>
                    {m.sla_breaches}
                  </td>
                  <td className="mono">
                    {m.avg_task_duration_minutes !== null ? `${m.avg_task_duration_minutes}m` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
