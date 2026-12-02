import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  PauseCircle,
  Play,
  RotateCcw,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { api } from '../../lib/api/adapter';
import { ApiError } from '../../lib/api/client';
import type { DischargeEpisode, StaffUser, TaskItem } from '../../lib/types';
import { SpotlightCard } from '../../components/fx/SpotlightCard';
import { NumberRoll } from '../../components/fx/NumberRoll';
import { Button } from '../../components/ui/Button';
import { DependencyLockChip, EpisodeStatusChip, RiskChip, SlaChip } from '../../components/ui/Chip';
import { Drawer } from '../../components/ui/Drawer';
import { Modal } from '../../components/ui/Modal';
import { ErrorState, ForbiddenState } from '../../components/ui/StateViews';
import { QueueSkeleton } from '../../components/ui/Skeleton';

interface EpisodeDetailViewProps {
  episodeId: number | null;
  mode: 'drawer' | 'page';
  currentUser: StaffUser;
  onClose?: () => void;
  onChanged: (message: string) => Promise<void>;
  onBackPermitted: () => void;
}

export function EpisodeDetailView({
  episodeId,
  mode,
  currentUser,
  onClose,
  onChanged,
  onBackPermitted,
}: EpisodeDetailViewProps) {
  const [episode, setEpisode] = useState<DischargeEpisode | null>(null);
  const [staff, setStaff] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [forbiddenMsg, setForbiddenMsg] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [departBloom, setDepartBloom] = useState(false);

  const [promptModal, setPromptModal] = useState<{
    title: string;
    label: string;
    placeholder: string;
    required: boolean;
    danger?: boolean;
    onConfirm: (text: string) => Promise<void>;
  } | null>(null);
  const [promptInput, setPromptInput] = useState('');

  const loadDetail = useCallback(
    async (id: number) => {
      setLoading(true);
      setError('');
      setForbiddenMsg(null);
      try {
        const res = await api.getEpisode(id);
        setEpisode(res.episode);
        if (['COORDINATOR', 'SUPERVISOR', 'ADMIN'].includes(currentUser.role)) {
          const sRes = await api.getStaff();
          setStaff(sRes.staff);
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 403) {
          setForbiddenMsg(err.message);
        } else {
          setError(err instanceof Error ? err.message : 'Failed to load episode');
        }
      } finally {
        setLoading(false);
      }
    },
    [currentUser.role]
  );

  useEffect(() => {
    if (episodeId !== null) {
      setDepartBloom(false);
      loadDetail(episodeId);
    }
  }, [episodeId, loadDetail]);

  if (episodeId === null) return null;

  const canCoord = currentUser.role === 'COORDINATOR' || currentUser.role === 'ADMIN';
  const canOversight = ['COORDINATOR', 'SUPERVISOR', 'ADMIN'].includes(currentUser.role);
  const canCancel = ['DOCTOR', 'COORDINATOR', 'ADMIN'].includes(currentUser.role);

  async function runTaskAction(
    task: TaskItem,
    action: 'assign' | 'reassign' | 'start' | 'block' | 'resume' | 'complete',
    note = '',
    targetUserId?: number
  ) {
    if (actionBusy) return;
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
      await onChanged(`Updated "${task.title}" (${action})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setActionBusy(false);
    }
  }

  function openPrompt(
    title: string,
    label: string,
    placeholder: string,
    required: boolean,
    onConfirm: (text: string) => Promise<void>,
    danger = false
  ) {
    setPromptInput('');
    setPromptModal({ title, label, placeholder, required, danger, onConfirm });
  }

  const parallelTasks = episode ? episode.tasks.filter((t) => t.task_type !== 'FINAL_VERIFICATION') : [];
  const finalTask = episode ? episode.tasks.find((t) => t.task_type === 'FINAL_VERIFICATION') : undefined;

  const content = (
    <div style={{ display: 'grid', gap: 20, paddingBottom: 88 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 14, flexWrap: 'wrap' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 className="font-display" style={{ margin: 0, fontSize: 'clamp(22px, 3vw, 30px)' }}>
              {episode ? episode.patient_code : `Episode #${episodeId}`}
            </h2>
            {episode && <span className="mono" style={{ fontSize: 13, color: 'var(--mint-2)' }}>{episode.episode_code}</span>}
            {episode && <EpisodeStatusChip status={episode.status} />}
            {episode?.operational_priority === 'EXPEDITED' && (
              <span className="op-chip op-chip-critical">EXPEDITED</span>
            )}
          </div>
          {episode && (
            <div style={{ fontSize: 13, color: 'var(--text-2)', marginTop: 6 }}>
              {episode.ward} · Bed {episode.bed} · Approved by {episode.approved_by_name}
              {episode.clinical_note ? ` · "${episode.clinical_note}"` : ''}
            </div>
          )}
        </div>

        {mode === 'drawer' && onClose && (
          <Button variant="secondary" size="sm" onClick={onClose}>
            <X size={15} /> Close
          </Button>
        )}
      </div>

      {error && (
        <div role="alert" style={{ padding: '12px 16px', borderRadius: 16, background: 'rgba(255,77,94,0.16)', color: 'var(--status-critical)', fontSize: 13, fontWeight: 600 }}>
          {error}
        </div>
      )}

      {forbiddenMsg ? (
        <ForbiddenState role={currentUser.role} required={forbiddenMsg} onBack={onBackPermitted} />
      ) : loading && !episode ? (
        <QueueSkeleton />
      ) : !episode ? (
        <ErrorState message={error || 'Episode not found'} onRetry={() => loadDetail(episodeId)} />
      ) : (
        <>
          {/* Departure Celebration Bloom */}
          {(departBloom || episode.status === 'DEPARTED') && (
            <SpotlightCard
              tone="ready"
              style={{
                padding: 22,
                background: 'linear-gradient(135deg, rgba(46,230,166,0.18), rgba(13,15,22,0.9))',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 14,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Sparkles size={22} color="var(--mint-1)" />
                <div>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--mint-1)' }}>PHYSICAL DEPARTURE RECORDED</div>
                  <div className="font-display" style={{ fontSize: 18 }}>
                    {episode.episode_code} • DEPARTED
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-2)', marginTop: 2 }}>
                    Verified by {episode.departed_by_name} — {episode.departure_note}
                  </div>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-3)' }}>TOTAL TURNAROUND</div>
                <div style={{ fontSize: 26, fontWeight: 700, color: 'var(--mint-1)' }}>
                  <NumberRoll value={episode.elapsed_since_approval_minutes} decimals={1} suffix="m" />
                </div>
              </div>
            </SpotlightCard>
          )}

          {/* Estimate & Risk Summary */}
          <SpotlightCard style={{ padding: 20, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
            <div style={{ display: 'grid', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <RiskChip risk={episode.estimate.delay_risk} />
                <span className="mono" style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--mint-1)' }}>
                  Estimated ~{episode.estimate.estimated_remaining_minutes}m remaining
                </span>
                <span className="mono" style={{ fontSize: 12, color: 'var(--text-2)' }}>
                  ({Math.round(episode.elapsed_since_approval_minutes)}m elapsed since approval)
                </span>
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-2)' }}>
                {episode.estimate.delay_risk_reason} — <em style={{ color: 'var(--text-3)' }}>{episode.estimate.estimate_label}</em>
              </div>
            </div>

            {canCancel && episode.status !== 'DEPARTED' && episode.status !== 'CANCELLED' && (
              <Button
                variant="danger"
                size="sm"
                disabled={actionBusy}
                onClick={() =>
                  openPrompt(
                    `Cancel ${episode.episode_code}`,
                    'Mandatory cancellation reason',
                    'e.g. Clinical condition changed; discharge deferred',
                    true,
                    async (reason) => {
                      const res = await api.cancelEpisode(episode.id, reason);
                      setEpisode(res.episode);
                      await onChanged(`${episode.episode_code} cancelled`);
                    },
                    true
                  )
                }
              >
                Cancel episode
              </Button>
            )}
          </SpotlightCard>

          {/* Main 2-column center + audit timeline */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20, alignItems: 'start' }}>
            {/* Parallel department lanes + SVG convergence + Gate */}
            <div style={{ display: 'grid', gap: 16 }}>
              <div className="mono" style={{ fontSize: 11, color: 'var(--text-3)', letterSpacing: '0.08em' }}>
                PARALLEL CLEARANCE LANES
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
                {parallelTasks.map((t) => {
                  const canAct =
                    episode.status !== 'DEPARTED' &&
                    episode.status !== 'CANCELLED' &&
                    (currentUser.department_id === t.department_id || canCoord);
                  const deptStaff = staff.filter((s) => s.department_id === t.department_id);
                  const slaPct = Math.min(100, Math.round((t.elapsed_minutes / Math.max(1, t.sla_minutes)) * 100));
                  const barClr =
                    t.status === 'COMPLETED'
                      ? 'var(--status-normal)'
                      : t.status === 'BLOCKED'
                      ? 'var(--violet-2)'
                      : t.sla_state === 'CRITICAL'
                      ? 'var(--status-critical)'
                      : t.sla_state === 'WARNING'
                      ? 'var(--status-warning)'
                      : 'var(--mint-2)';

                  return (
                    <SpotlightCard
                      key={t.id}
                      tone={t.status === 'BLOCKED' ? 'blocked' : t.sla_state === 'CRITICAL' ? 'critical' : 'default'}
                      style={{ padding: 18, display: 'grid', gap: 12 }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <div>
                          <div className="mono" style={{ fontSize: 10.5, color: 'var(--mint-2)' }}>{t.department_name}</div>
                          <div style={{ fontSize: 14, fontWeight: 700, marginTop: 2 }}>{t.title}</div>
                        </div>
                        <SlaChip state={t.sla_state} />
                      </div>

                      {t.blocker_reason && (
                        <div style={{ padding: '8px 10px', borderRadius: 12, background: 'rgba(179,136,255,0.14)', color: 'var(--violet-1)', fontSize: 12 }}>
                          <AlertTriangle size={12} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />
                          {t.blocker_reason}
                        </div>
                      )}

                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-2)', marginBottom: 5 }}>
                          <span>Owner: {t.assigned_to_name || 'Unassigned'}</span>
                          <span className="mono">{Math.round(t.elapsed_minutes)}m / {t.sla_minutes}m</span>
                        </div>
                        <div className="sla-track">
                          <div className="sla-fill" style={{ width: `${slaPct}%`, background: barClr }} />
                          <span className="sla-tick" style={{ left: '75%' }} />
                        </div>
                      </div>

                      {canOversight && t.status !== 'COMPLETED' && t.status !== 'CANCELLED' && deptStaff.length > 0 && (
                        <select
                          className="op-select"
                          style={{ padding: '7px 10px', fontSize: 12 }}
                          value={t.assigned_to || ''}
                          onChange={(e) => {
                            const uid = Number(e.target.value);
                            if (!uid) return;
                            if (t.assigned_to) {
                              openPrompt(
                                `Reassign ${t.title}`,
                                'Mandatory reassignment reason',
                                'e.g. Shift handover',
                                true,
                                (reason) => runTaskAction(t, 'reassign', reason, uid)
                              );
                            } else {
                              runTaskAction(t, 'assign', 'Assigned from Episode Detail', uid);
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

                      {canAct && t.status !== 'COMPLETED' && t.status !== 'CANCELLED' && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                          {!t.assigned_to && currentUser.department_id === t.department_id && (
                            <Button variant="text" size="sm" onClick={() => runTaskAction(t, 'assign')}>
                              <UserCheck size={12} /> Assign to me
                            </Button>
                          )}
                          {t.status === 'PENDING' && (
                            <Button variant="primary" size="sm" disabled={!t.dependencies_met || actionBusy} onClick={() => runTaskAction(t, 'start')}>
                              <Play size={12} /> Start
                            </Button>
                          )}
                          {t.status === 'IN_PROGRESS' && (
                            <>
                              <Button
                                variant="primary"
                                size="sm"
                                disabled={!t.dependencies_met || actionBusy}
                                onClick={() =>
                                  openPrompt(
                                    `Complete ${t.title}`,
                                    'Optional completion note',
                                    'e.g. Clearance verified',
                                    false,
                                    (note) => runTaskAction(t, 'complete', note)
                                  )
                                }
                              >
                                <CheckCircle2 size={12} /> Complete
                              </Button>
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled={actionBusy}
                                onClick={() =>
                                  openPrompt(
                                    `Report Blocker: ${t.title}`,
                                    'Mandatory blocker reason',
                                    'e.g. Missing medication reconciliation',
                                    true,
                                    (reason) => runTaskAction(t, 'block', reason),
                                    true
                                  )
                                }
                              >
                                <PauseCircle size={12} /> Block
                              </Button>
                            </>
                          )}
                          {t.status === 'BLOCKED' && (
                            <Button
                              variant="violet"
                              size="sm"
                              disabled={actionBusy}
                              onClick={() =>
                                openPrompt(
                                  `Resolve & Resume ${t.title}`,
                                  'Mandatory resolution note',
                                  'e.g. Issue resolved with ward',
                                  true,
                                  (note) => runTaskAction(t, 'resume', note)
                                )
                              }
                            >
                              <RotateCcw size={12} /> Resume
                            </Button>
                          )}
                        </div>
                      )}
                    </SpotlightCard>
                  );
                })}
              </div>

              {/* Dependency Convergence SVG + Final Verification + Departure Gate */}
              <SpotlightCard style={{ padding: 20 }}>
                <svg viewBox="0 0 600 54" width="100%" height="54" aria-hidden="true" style={{ display: 'block', marginBottom: 12 }}>
                  {[90, 230, 370, 510].map((x, idx) => {
                    const cleared = parallelTasks[idx]?.status === 'COMPLETED';
                    return (
                      <path
                        key={x}
                        d={`M ${x} 4 C ${x} 30, 300 22, 300 50`}
                        fill="none"
                        stroke={cleared ? '#2EE6A6' : 'rgba(255,255,255,0.12)'}
                        strokeWidth={cleared ? 2.4 : 1.5}
                      />
                    );
                  })}
                </svg>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                  <div style={{ padding: 14, borderRadius: 16, background: 'rgba(255,255,255,0.04)' }}>
                    <div className="mono" style={{ fontSize: 10.5, color: 'var(--mint-2)' }}>FINAL VERIFICATION</div>
                    <div style={{ fontSize: 14, fontWeight: 700, marginTop: 4 }}>
                      {finalTask ? finalTask.status : 'PENDING'}
                    </div>
                    {finalTask && !finalTask.dependencies_met && (
                      <div style={{ marginTop: 6 }}>
                        <DependencyLockChip unmet={['Parallel clearances']} />
                      </div>
                    )}
                  </div>

                  <div
                    style={{
                      padding: 14,
                      borderRadius: 16,
                      background: episode.can_depart || episode.status === 'DEPARTED' ? 'rgba(46,230,166,0.14)' : 'rgba(255,255,255,0.04)',
                    }}
                  >
                    <div className="mono" style={{ fontSize: 10.5, color: 'var(--mint-1)' }}>DEPARTURE GATE</div>
                    <div className="font-display" style={{ fontSize: 16, marginTop: 4 }}>
                      {episode.status === 'DEPARTED'
                        ? 'GATE CLEARED'
                        : episode.can_depart
                        ? 'UNLOCKED'
                        : 'LOCKED'}
                    </div>
                  </div>
                </div>
              </SpotlightCard>
            </div>

            {/* Right: Glowing vertical Audit & Event Timeline */}
            <SpotlightCard style={{ padding: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <h3 className="font-display" style={{ margin: 0, fontSize: 16 }}>
                  Immutable Audit Timeline
                </h3>
                <span className="mono" style={{ fontSize: 11, color: 'var(--text-3)' }}>UTC</span>
              </div>

              <div style={{ position: 'relative', paddingLeft: 20, display: 'grid', gap: 14 }}>
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    left: 6,
                    top: 6,
                    bottom: 6,
                    width: 2,
                    background: 'linear-gradient(180deg, var(--mint-2), rgba(179,136,255,0.35), transparent)',
                  }}
                />
                {(episode.events || []).map((ev) => (
                  <div key={ev.id} style={{ position: 'relative' }}>
                    <span
                      aria-hidden="true"
                      style={{
                        position: 'absolute',
                        left: -18,
                        top: 5,
                        width: 10,
                        height: 10,
                        borderRadius: 9999,
                        background: ev.event_type.includes('BLOCKED') ? 'var(--violet-2)' : 'var(--mint-2)',
                        boxShadow: '0 0 12px rgba(46,230,166,0.6)',
                      }}
                    />
                    <div className="mono" style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--mint-1)' }}>
                      {ev.event_type}
                    </div>
                    {ev.task_title && (
                      <div style={{ fontSize: 12.5, fontWeight: 600, marginTop: 2 }}>{ev.task_title}</div>
                    )}
                    {ev.reason && (
                      <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 2 }}>{ev.reason}</div>
                    )}
                    <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-3)', marginTop: 3 }}>
                      <Clock size={10} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                      {ev.actor_name || 'System'} ({ev.actor_role || 'SYSTEM'}) · {ev.created_at}
                    </div>
                  </div>
                ))}
              </div>
            </SpotlightCard>
          </div>
        </>
      )}

      {/* Sticky Bottom Command Bar */}
      {episode && canCoord && episode.status !== 'DEPARTED' && episode.status !== 'CANCELLED' && (
        <div
          style={{
            position: 'sticky',
            bottom: 12,
            zIndex: 40,
            padding: '12px 18px',
            borderRadius: 9999,
            background: 'rgba(13, 15, 22, 0.92)',
            backdropFilter: 'blur(24px)',
            boxShadow: 'var(--shadow-modal)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div className="mono" style={{ fontSize: 12, color: 'var(--text-2)' }}>
            {episode.tasks.filter((t) => t.status === 'COMPLETED').length} / {episode.tasks.length} tasks cleared
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {finalTask && finalTask.status !== 'COMPLETED' && (
              <Button
                variant="secondary"
                size="md"
                disabled={actionBusy || !finalTask.dependencies_met}
                onClick={() => {
                  if (finalTask.status === 'PENDING') {
                    runTaskAction(finalTask, 'start');
                  } else {
                    openPrompt(
                      'Record Final Verification',
                      'Verification note',
                      'e.g. All discharge packets & clearances verified',
                      false,
                      (note) => runTaskAction(finalTask, 'complete', note)
                    );
                  }
                }}
              >
                {finalTask.status === 'PENDING' ? 'Start final verification' : 'Record final verification'}
              </Button>
            )}

            <Button
              variant="primary"
              size="md"
              withArrow
              disabled={actionBusy || !episode.can_depart}
              onClick={() =>
                openPrompt(
                  `Record physical departure (${episode.episode_code})`,
                  'Departure verification note (optional)',
                  'e.g. Patient departed via Ward exit bay',
                  false,
                  async (note) => {
                    const res = await api.departEpisode(episode.id, note);
                    setEpisode(res.episode);
                    setDepartBloom(true);
                    await onChanged(`${episode.episode_code} marked DEPARTED`);
                  }
                )
              }
            >
              Record physical departure
            </Button>
          </div>
        </div>
      )}

      <Modal
        open={promptModal !== null}
        onClose={() => {
          if (!actionBusy) setPromptModal(null);
        }}
        title={promptModal?.title || ''}
      >
        {promptModal && (
          <div style={{ display: 'grid', gap: 14 }}>
            <label className="mono" style={{ fontSize: 11, color: 'var(--text-2)' }}>
              {promptModal.label} {promptModal.required ? '*' : ''}
            </label>
            <textarea
              className="op-textarea"
              rows={3}
              placeholder={promptModal.placeholder}
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Button variant="text" onClick={() => setPromptModal(null)} disabled={actionBusy}>
                Cancel
              </Button>
              <Button
                variant={promptModal.danger ? 'danger' : 'primary'}
                size="md"
                loading={actionBusy}
                disabled={promptModal.required && !promptInput.trim()}
                onClick={async () => {
                  if (actionBusy) return;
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
                Confirm action
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );

  if (mode === 'drawer') {
    return (
      <Drawer open={episodeId !== null} onClose={onClose || (() => {})} ariaLabel="Episode Detail">
        {content}
      </Drawer>
    );
  }

  return <div>{content}</div>;
}
