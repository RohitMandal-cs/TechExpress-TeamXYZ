import { useEffect, useState } from 'react';
import { X, CheckCircle2, AlertTriangle, Clock, ShieldAlert, Play, PauseCircle, RotateCcw } from 'lucide-react';
import { api } from '../api';
import type { DischargeEpisode, StaffUser, TaskItem } from '../types';
import { DependencyLock, EpisodeStatusBadge, RiskBadge, SlaBadge } from './Badges';

interface Props {
  episodeId: number | null;
  currentUser: StaffUser;
  onClose: () => void;
  onChanged: (message: string) => void;
}

export function EpisodeDrawer({ episodeId, currentUser, onClose, onChanged }: Props) {
  const [episode, setEpisode] = useState<DischargeEpisode | null>(null);
  const [staff, setStaff] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const [promptModal, setPromptModal] = useState<{
    title: string;
    label: string;
    placeholder: string;
    required: boolean;
    onConfirm: (text: string) => Promise<void>;
  } | null>(null);
  const [promptInput, setPromptInput] = useState('');

  async function loadDetail(id: number) {
    setLoading(true);
    setError('');
    try {
      const res = await api.getEpisode(id);
      setEpisode(res.episode);
      if (['COORDINATOR', 'SUPERVISOR', 'ADMIN'].includes(currentUser.role)) {
        const sRes = await api.getStaff();
        setStaff(sRes.staff);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load episode');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (episodeId !== null) {
      loadDetail(episodeId);
    }
  }, [episodeId]);

  if (episodeId === null) return null;

  async function runTaskAction(
    task: TaskItem,
    action: 'assign' | 'reassign' | 'start' | 'block' | 'resume' | 'complete',
    note = '',
    targetUserId?: number
  ) {
    setActionBusy(true);
    setError('');
    try {
      const res = await api.taskAction(task.id, {
        action,
        note,
        target_user_id: targetUserId,
        expected_version: task.version,
      });
      setEpisode(res.episode);
      onChanged(`Updated "${task.title}" (${action})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setActionBusy(false);
    }
  }

  function openTextPrompt(
    title: string,
    label: string,
    placeholder: string,
    required: boolean,
    onConfirm: (text: string) => Promise<void>
  ) {
    setPromptInput('');
    setPromptModal({ title, label, placeholder, required, onConfirm });
  }

  const canCoord = currentUser.role === 'COORDINATOR' || currentUser.role === 'ADMIN';
  const canCancel = ['DOCTOR', 'COORDINATOR', 'ADMIN'].includes(currentUser.role);

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid var(--border-strong)', paddingBottom: 14, marginBottom: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h2 className="mono" style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>
                {episode?.episode_code || `Episode #${episodeId}`}
              </h2>
              {episode && <EpisodeStatusBadge status={episode.status} />}
              {episode?.operational_priority === 'EXPEDITED' && (
                <span className="badge badge-crit">EXPEDITED</span>
              )}
            </div>
            {episode && (
              <div style={{ fontSize: 13, color: 'var(--ink-secondary)', marginTop: 6 }}>
                Patient: <strong className="mono">{episode.patient_code}</strong> • {episode.ward} ({episode.bed}) • Approved by {episode.approved_by_name}
              </div>
            )}
          </div>
          <button className="btn btn-secondary" onClick={onClose} aria-label="Close drawer">
            <X size={16} /> Close
          </button>
        </div>

        {error && <div className="msg-banner msg-error">{error}</div>}
        {loading && !episode && <div style={{ padding: 20, color: 'var(--ink-secondary)' }}>Loading episode timeline...</div>}

        {episode && (
          <>
            {/* Estimate & Departure Controls */}
            <div className="panel" style={{ padding: 14, background: '#faf6ee' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <RiskBadge risk={episode.estimate.delay_risk} />
                    <span className="mono" style={{ fontSize: 13, fontWeight: 700 }}>
                      Est. Remaining: ~{episode.estimate.estimated_remaining_minutes}m
                    </span>
                    <span className="mono" style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                      (Elapsed: {Math.round(episode.elapsed_since_approval_minutes)}m)
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                    {episode.estimate.delay_risk_reason} — <em>{episode.estimate.estimate_label}</em>
                  </div>
                </div>

                {canCoord && episode.status !== 'DEPARTED' && episode.status !== 'CANCELLED' && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      className="btn btn-ok"
                      disabled={actionBusy || !episode.can_depart}
                      title={episode.can_depart ? 'Confirm physical departure' : 'Complete all mandatory clearances first'}
                      onClick={() =>
                        openTextPrompt(
                          `Confirm Physical Departure (${episode.episode_code})`,
                          'Departure verification note',
                          'e.g. Escort handed off at Ward discharge bay',
                          false,
                          async (note) => {
                            const res = await api.departEpisode(episode.id, note);
                            setEpisode(res.episode);
                            onChanged(`${episode.episode_code} marked DEPARTED`);
                          }
                        )
                      }
                    >
                      <CheckCircle2 size={15} /> Confirm Physical Departure
                    </button>
                    {canCancel && (
                      <button
                        className="btn btn-secondary"
                        disabled={actionBusy}
                        onClick={() =>
                          openTextPrompt(
                            `Cancel Discharge Episode (${episode.episode_code})`,
                            'Mandatory cancellation reason',
                            'e.g. Patient clinical condition changed; discharge deferred',
                            true,
                            async (reason) => {
                              const res = await api.cancelEpisode(episode.id, reason);
                              setEpisode(res.episode);
                              onChanged(`${episode.episode_code} cancelled`);
                            }
                          )
                        }
                      >
                        Cancel Episode
                      </button>
                    )}
                  </div>
                )}
              </div>
              {episode.status === 'DEPARTED' && (
                <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border-subtle)', fontSize: 12, color: 'var(--ok-ink)', fontWeight: 700 }}>
                  Departed at <span className="mono">{episode.departed_at}</span> • Verified by {episode.departed_by_name} — {episode.departure_note}
                </div>
              )}
            </div>

            {/* Department Tasks */}
            <div className="panel">
              <div className="panel-header">
                <h3 className="panel-title">Department Clearance Tasks & Dependencies</h3>
                <span style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>Backend-enforced transitions</span>
              </div>
              <div className="table-wrap">
                <table className="ops-table">
                  <thead>
                    <tr>
                      <th>Department & Task</th>
                      <th>Owner</th>
                      <th>SLA & Status</th>
                      <th>Priority</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {episode.tasks.map((t) => {
                      const canActOnTask =
                        episode.status !== 'DEPARTED' &&
                        episode.status !== 'CANCELLED' &&
                        (currentUser.department_id === t.department_id ||
                          (canCoord && t.task_type === 'FINAL_VERIFICATION'));
                      const deptStaff = staff.filter((s) => s.department_id === t.department_id);

                      return (
                        <tr key={t.id}>
                          <td>
                            <div style={{ fontWeight: 700 }}>{t.title}</div>
                            <div style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>{t.department_name}</div>
                            {!t.dependencies_met && <div style={{ marginTop: 4 }}><DependencyLock unmet={['Clearances']} /></div>}
                            {t.blocker_reason && (
                              <div style={{ marginTop: 5, fontSize: 12, color: 'var(--block-ink)', fontWeight: 700 }}>
                                <AlertTriangle size={12} style={{ verticalAlign: 'text-bottom' }} /> Blocker: {t.blocker_reason}
                              </div>
                            )}
                            {t.completion_note && (
                              <div style={{ marginTop: 4, fontSize: 11, color: 'var(--ok-ink)' }}>
                                Note: {t.completion_note}
                              </div>
                            )}
                          </td>
                          <td>
                            <div style={{ fontSize: 12, fontWeight: 600 }}>{t.assigned_to_name || 'Unassigned'}</div>
                            {['COORDINATOR', 'SUPERVISOR', 'ADMIN'].includes(currentUser.role) &&
                              t.status !== 'COMPLETED' &&
                              t.status !== 'CANCELLED' &&
                              deptStaff.length > 0 && (
                                <select
                                  className="select"
                                  style={{ marginTop: 4, padding: '3px 6px', fontSize: 11 }}
                                  value={t.assigned_to || ''}
                                  onChange={(e) => {
                                    const uid = Number(e.target.value);
                                    if (!uid) return;
                                    if (t.assigned_to) {
                                      openTextPrompt(
                                        `Reassign ${t.title}`,
                                        'Mandatory reassignment reason',
                                        'e.g. Shift handover / balancing workload',
                                        true,
                                        async (reason) => runTaskAction(t, 'reassign', reason, uid)
                                      );
                                    } else {
                                      runTaskAction(t, 'assign', 'Assigned by coordinator', uid);
                                    }
                                  }}
                                >
                                  <option value="">Assign staff...</option>
                                  {deptStaff.map((s) => (
                                    <option key={s.id} value={s.id}>
                                      {s.full_name}
                                    </option>
                                  ))}
                                </select>
                              )}
                          </td>
                          <td>
                            <SlaBadge state={t.sla_state} />
                            <div className="mono" style={{ fontSize: 11, color: 'var(--ink-secondary)', marginTop: 4 }}>
                              {Math.round(t.elapsed_minutes)}m / {t.sla_minutes}m SLA
                            </div>
                          </td>
                          <td>
                            <div className="mono" style={{ fontWeight: 800, fontSize: 13 }}>{t.priority_score}</div>
                            <div style={{ fontSize: 11, color: 'var(--ink-secondary)', maxWidth: 180 }}>
                              {t.priority_explanation}
                            </div>
                          </td>
                          <td>
                            {canActOnTask && t.status !== 'COMPLETED' && t.status !== 'CANCELLED' ? (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                                {t.status === 'PENDING' && (
                                  <button
                                    className="btn btn-primary"
                                    disabled={actionBusy || !t.dependencies_met}
                                    onClick={() => runTaskAction(t, 'start')}
                                  >
                                    <Play size={12} /> Start
                                  </button>
                                )}
                                {t.status === 'IN_PROGRESS' && (
                                  <>
                                    <button
                                      className="btn btn-ok"
                                      disabled={actionBusy || !t.dependencies_met}
                                      onClick={() =>
                                        openTextPrompt(
                                          `Complete ${t.title}`,
                                          'Completion note',
                                          'e.g. Clearance verified and documented',
                                          false,
                                          async (note) => runTaskAction(t, 'complete', note)
                                        )
                                      }
                                    >
                                      <CheckCircle2 size={12} /> Complete
                                    </button>
                                    <button
                                      className="btn btn-warn"
                                      disabled={actionBusy}
                                      onClick={() =>
                                        openTextPrompt(
                                          `Report Blocker: ${t.title}`,
                                          'Mandatory blocker reason',
                                          'e.g. Missing medication reconciliation signature',
                                          true,
                                          async (reason) => runTaskAction(t, 'block', reason)
                                        )
                                      }
                                    >
                                      <PauseCircle size={12} /> Block
                                    </button>
                                  </>
                                )}
                                {t.status === 'BLOCKED' && (
                                  <button
                                    className="btn btn-primary"
                                    disabled={actionBusy}
                                    onClick={() =>
                                      openTextPrompt(
                                        `Resume ${t.title}`,
                                        'Mandatory resolution note',
                                        'e.g. Issue resolved with ward team',
                                        true,
                                        async (note) => runTaskAction(t, 'resume', note)
                                      )
                                    }
                                  >
                                    <RotateCcw size={12} /> Resolve & Resume
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span style={{ fontSize: 11, color: 'var(--ink-muted)' }}>{t.status}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Chronological Audit & Event Timeline */}
            <div className="panel">
              <div className="panel-header">
                <h3 className="panel-title">Immutable Audit & Event Timeline</h3>
                <span className="mono" style={{ fontSize: 11 }}>UTC</span>
              </div>
              <div style={{ padding: 14, display: 'grid', gap: 10 }}>
                {(episode.events || []).map((ev) => (
                  <div
                    key={ev.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 12,
                      paddingBottom: 8,
                      borderBottom: '1px solid var(--border-subtle)',
                      fontSize: 12,
                    }}
                  >
                    <div>
                      <span className="mono" style={{ fontWeight: 800, color: 'var(--accent)' }}>{ev.event_type}</span>
                      {ev.task_title && <span> • <strong>{ev.task_title}</strong></span>}
                      {ev.reason && <div style={{ color: 'var(--ink-secondary)', marginTop: 2 }}>{ev.reason}</div>}
                      <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                        Actor: {ev.actor_name || 'System'} ({ev.actor_role || 'SYSTEM'})
                        {ev.previous_state || ev.new_state ? ` • ${ev.previous_state || '—'} → ${ev.new_state || '—'}` : ''}
                      </div>
                    </div>
                    <div className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>
                      <Clock size={11} style={{ verticalAlign: 'middle' }} /> {ev.created_at}
                    </div>
                  </div>
                ))}
                {(!episode.events || episode.events.length === 0) && (
                  <div style={{ fontSize: 12, color: 'var(--ink-muted)' }}>No events recorded yet.</div>
                )}
              </div>
            </div>
          </>
        )}

        {promptModal && (
          <div className="modal-backdrop" onClick={() => setPromptModal(null)}>
            <div className="modal-card" onClick={(e) => e.stopPropagation()}>
              <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShieldAlert size={18} color="#9a3412" /> {promptModal.title}
              </h3>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6 }}>
                {promptModal.label} {promptModal.required && <span style={{ color: 'var(--crit-border)' }}>*</span>}
              </label>
              <textarea
                className="textarea"
                rows={3}
                style={{ width: '100%', marginBottom: 14 }}
                placeholder={promptModal.placeholder}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button className="btn btn-secondary" onClick={() => setPromptModal(null)}>
                  Cancel
                </button>
                <button
                  className="btn btn-primary"
                  disabled={actionBusy || (promptModal.required && !promptInput.trim())}
                  onClick={async () => {
                    setActionBusy(true);
                    setError('');
                    try {
                      await promptModal.onConfirm(promptInput);
                      setPromptModal(null);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Action failed');
                    } finally {
                      setActionBusy(false);
                    }
                  }}
                >
                  Confirm Action
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
