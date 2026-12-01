import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, Search } from 'lucide-react';
import type { BottleneckItem, DischargeEpisode, StaffUser } from '../types';
import { EpisodeStatusBadge, RiskBadge, TaskStatusPill } from './Badges';

interface Props {
  episodes: DischargeEpisode[];
  bottlenecks: BottleneckItem[];
  currentUser: StaffUser;
  onSelectEpisode: (episodeId: number) => void;
  onQuickDepart: (episode: DischargeEpisode) => Promise<void>;
}

export function CoordinatorView({
  episodes,
  bottlenecks,
  currentUser,
  onSelectEpisode,
  onQuickDepart,
}: Props) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [deptFilter, setDeptFilter] = useState('ALL');

  const activeEpisodes = useMemo(
    () => episodes.filter((e) => e.status !== 'DEPARTED' && e.status !== 'CANCELLED'),
    [episodes]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return episodes.filter((ep) => {
      if (statusFilter === 'ACTIVE' && (ep.status === 'DEPARTED' || ep.status === 'CANCELLED')) return false;
      if (statusFilter !== 'ALL' && statusFilter !== 'ACTIVE' && ep.status !== statusFilter) return false;
      if (deptFilter !== 'ALL') {
        const hasPending = ep.tasks.some((t) => t.department_code === deptFilter && t.status !== 'COMPLETED');
        if (!hasPending) return false;
      }
      if (q) {
        const hay = `${ep.episode_code} ${ep.patient_code} ${ep.ward} ${ep.bed}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [episodes, search, statusFilter, deptFilter]);

  const overdueCount = bottlenecks.filter((b) => b.sla_state === 'CRITICAL').length;
  const blockedCount = bottlenecks.filter((b) => b.sla_state === 'BLOCKED').length;
  const readyCount = activeEpisodes.filter((e) => e.can_depart).length;
  const canCoord = currentUser.role === 'COORDINATOR' || currentUser.role === 'ADMIN';

  return (
    <div>
      {/* Compact Operational Strip */}
      <div className="ops-strip">
        <div className="ops-stat">
          <div className="ops-stat-label">Active Discharge Episodes</div>
          <div className="ops-stat-value tabular">{activeEpisodes.length}</div>
        </div>
        <div className="ops-stat alert-border">
          <div className="ops-stat-label">Overdue SLA Tasks</div>
          <div className="ops-stat-value tabular" style={{ color: overdueCount > 0 ? 'var(--crit-ink)' : undefined }}>
            {overdueCount}
          </div>
        </div>
        <div className="ops-stat warn-border">
          <div className="ops-stat-label">Blocked Clearances</div>
          <div className="ops-stat-value tabular" style={{ color: blockedCount > 0 ? 'var(--block-ink)' : undefined }}>
            {blockedCount}
          </div>
        </div>
        <div className="ops-stat ready-border">
          <div className="ops-stat-label">Ready for Physical Exit</div>
          <div className="ops-stat-value tabular" style={{ color: readyCount > 0 ? 'var(--ready-ink)' : undefined }}>
            {readyCount}
          </div>
        </div>
      </div>

      {/* Bottleneck Priority Strip if any */}
      {bottlenecks.length > 0 && (
        <div className="panel" style={{ borderColor: 'var(--block-border)' }}>
          <div className="panel-header" style={{ background: '#ffedd5' }}>
            <h3 className="panel-title" style={{ color: 'var(--block-ink)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={15} /> Immediate Bottlenecks Requiring Action ({bottlenecks.length})
            </h3>
            <span style={{ fontSize: 12, color: 'var(--block-ink)', fontWeight: 700 }}>Server-calculated SLA & blockers</span>
          </div>
          <div className="table-wrap">
            <table className="ops-table">
              <thead>
                <tr>
                  <th>Episode / Patient</th>
                  <th>Department & Task</th>
                  <th>SLA / State</th>
                  <th>Reason / Blocker</th>
                  <th>Inspect</th>
                </tr>
              </thead>
              <tbody>
                {bottlenecks.slice(0, 5).map((b) => (
                  <tr key={b.task_id}>
                    <td>
                      <strong className="mono">{b.episode_code}</strong>
                      <div className="mono" style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                        {b.patient_code} • {b.bed}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 700 }}>{b.task_title}</div>
                      <div style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>
                        {b.department} • Owner: {b.assigned_to}
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${b.sla_state === 'CRITICAL' ? 'badge-crit' : b.sla_state === 'BLOCKED' ? 'badge-block' : 'badge-warn'}`}>
                        {b.sla_state} ({Math.round(b.elapsed_minutes)}m / {b.sla_minutes}m)
                      </span>
                    </td>
                    <td style={{ maxWidth: 320, fontSize: 12 }}>
                      {b.blocker_reason ? (
                        <strong style={{ color: 'var(--block-ink)' }}>{b.blocker_reason}</strong>
                      ) : (
                        <span>Elapsed {Math.round(b.elapsed_minutes)}m against {b.sla_minutes}m demo SLA</span>
                      )}
                    </td>
                    <td>
                      <button className="btn btn-secondary" onClick={() => onSelectEpisode(b.episode_id)}>
                        <Eye size={13} /> Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Main Coordinator Discharge Queue */}
      <div className="panel">
        <div className="panel-header">
          <h3 className="panel-title">Discharge Coordination Work Queue</h3>
          <span style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
            Showing {filtered.length} of {episodes.length} synthetic episodes
          </span>
        </div>

        <div className="filter-bar">
          <div style={{ position: 'relative', flex: '1 1 220px' }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--ink-muted)' }} />
            <input
              className="input"
              style={{ width: '100%', paddingLeft: 30 }}
              placeholder="Search patient code (SYN-PT-*), episode, ward or bed..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ACTIVE">Active Episodes Only</option>
            <option value="ALL">All Episodes</option>
            <option value="BLOCKED">Blocked Only</option>
            <option value="READY_TO_LEAVE">Ready to Leave</option>
            <option value="CLEARANCE_IN_PROGRESS">Clearance In Progress</option>
            <option value="DEPARTED">Departed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
          <select className="select" value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
            <option value="ALL">All Pending Departments</option>
            <option value="BILLING">Pending: Billing</option>
            <option value="PHARMACY">Pending: Pharmacy</option>
            <option value="NURSING">Pending: Nursing</option>
            <option value="TRANSPORT">Pending: Transport</option>
            <option value="COORDINATOR">Pending: Final Verification</option>
          </select>
        </div>

        <div className="table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th>Episode & Patient</th>
                <th>Status & Wait</th>
                <th>Parallel Department Clearances</th>
                <th>Highest Urgency / Blocker</th>
                <th>Est. Completion (Demo Rule)</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((ep) => (
                <tr key={ep.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <strong className="mono">{ep.episode_code}</strong>
                      {ep.operational_priority === 'EXPEDITED' && <span className="badge badge-crit">EXPEDITED</span>}
                    </div>
                    <div className="mono" style={{ fontSize: 12, fontWeight: 700, marginTop: 2 }}>{ep.patient_code}</div>
                    <div style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>{ep.ward} • Bed {ep.bed}</div>
                  </td>
                  <td>
                    <EpisodeStatusBadge status={ep.status} />
                    <div className="mono" style={{ fontSize: 12, marginTop: 5, fontWeight: 700 }}>
                      {Math.round(ep.elapsed_since_approval_minutes)}m since approval
                    </div>
                  </td>
                  <td style={{ maxWidth: 320 }}>
                    <div className="dept-pill-row">
                      {ep.tasks.map((t) => (
                        <TaskStatusPill key={t.id} deptCode={t.department_code} status={t.status} slaState={t.sla_state} />
                      ))}
                    </div>
                  </td>
                  <td style={{ maxWidth: 250 }}>
                    {ep.active_blockers.length > 0 ? (
                      <div style={{ fontSize: 12, color: 'var(--block-ink)', fontWeight: 700 }}>
                        {ep.active_blockers[0].department}: {ep.active_blockers[0].reason}
                      </div>
                    ) : ep.highest_priority_task ? (
                      <div style={{ fontSize: 12 }}>
                        <strong>{ep.highest_priority_task.department_name}</strong> ({ep.highest_priority_task.priority_score})
                        <div style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>
                          {ep.highest_priority_task.priority_explanation}
                        </div>
                      </div>
                    ) : (
                      <span style={{ fontSize: 12, color: 'var(--ok-ink)', fontWeight: 700 }}>All mandatory tasks cleared</span>
                    )}
                  </td>
                  <td>
                    <RiskBadge risk={ep.estimate.delay_risk} />
                    <div className="mono" style={{ fontSize: 12, marginTop: 4 }}>
                      {ep.status === 'DEPARTED' ? 'Completed' : `~${ep.estimate.estimated_remaining_minutes}m est.`}
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <button className="btn btn-secondary" onClick={() => onSelectEpisode(ep.id)}>
                        <Eye size={13} /> Inspect / Timeline
                      </button>
                      {canCoord && ep.can_depart && (
                        <button className="btn btn-ok" onClick={() => onQuickDepart(ep)}>
                          <CheckCircle2 size={13} /> Record Departure
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--ink-secondary)' }}>
                    No discharge episodes match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
