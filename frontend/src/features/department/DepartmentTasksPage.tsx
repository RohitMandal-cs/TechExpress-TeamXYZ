import { useMemo, useState } from 'react';
import { CheckCircle2, HelpCircle, Lock, PauseCircle, Play, RotateCcw, UserCheck } from 'lucide-react';
import { api } from '../../lib/api/adapter';
import { ApiError } from '../../lib/api/client';
import type { StaffUser, TaskItem } from '../../lib/types';
import { SpotlightCard } from '../../components/fx/SpotlightCard';
import { Button } from '../../components/ui/Button';
import { DependencyLockChip, SlaChip } from '../../components/ui/Chip';
import { Modal } from '../../components/ui/Modal';
import { EmptyState, ForbiddenState } from '../../components/ui/StateViews';
import { QueueSkeleton } from '../../components/ui/Skeleton';

interface DepartmentTasksPageProps {
  currentUser: StaffUser;
  tasks: TaskItem[];
  scope: 'department' | 'mine' | 'unassigned';
  loading: boolean;
  forbiddenError: string | null;
  onScopeChange: (s: 'department' | 'mine' | 'unassigned') => Promise<void>;
  onUpdated: (msg: string) => Promise<void>;
  onBackPermitted: () => void;
}

function PriorityRing({ score }: { score: number }) {
  const pct = Math.max(0, Math.min(100, score));
  const r = 20;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - pct / 100);
  const stroke = pct >= 75 ? '#FF5E62' : pct >= 50 ? '#FFC247' : '#2EE6A6';

  return (
    <svg width="52" height="52" viewBox="0 0 52 52" aria-label={`Priority score ${score}`}>
      <circle cx="26" cy="26" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="4.5" />
      <circle
        cx="26"
        cy="26"
        r={r}
        fill="none"
        stroke={stroke}
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        transform="rotate(-90 26 26)"
        style={{ transition: 'stroke-dashoffset 700ms var(--ease-expo)' }}
      />
      <text x="26" y="30" textAnchor="middle" fill="#F4F1EA" fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono">
        {Math.round(score)}
      </text>
    </svg>
  );
}

export function DepartmentTasksPage({
  currentUser,
  tasks,
  scope,
  loading,
  forbiddenError,
  onScopeChange,
  onUpdated,
  onBackPermitted,
}: DepartmentTasksPageProps) {
  const [sortBy, setSortBy] = useState<'priority' | 'elapsed' | 'sla'>('priority');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [whyOpenId, setWhyOpenId] = useState<number | null>(null);
  const [flashedId, setFlashedId] = useState<number | null>(null);
  const [error, setError] = useState('');

  const [noteModal, setNoteModal] = useState<{
    task: TaskItem;
    action: 'block' | 'resume' | 'complete';
    title: string;
    required: boolean;
    placeholder: string;
    danger?: boolean;
  } | null>(null);
  const [noteText, setNoteText] = useState('');

  const sortedTasks = useMemo(() => {
    const list = [...tasks];
    if (sortBy === 'elapsed') {
      list.sort((a, b) => (a.status === 'COMPLETED' ? 1 : 0) - (b.status === 'COMPLETED' ? 1 : 0) || b.elapsed_minutes - a.elapsed_minutes);
    } else if (sortBy === 'sla') {
      const rank = (s: string) => (s === 'CRITICAL' ? 0 : s === 'BLOCKED' ? 1 : s === 'WARNING' ? 2 : s === 'NORMAL' ? 3 : 4);
      list.sort((a, b) => rank(a.sla_state) - rank(b.sla_state) || b.priority_score - a.priority_score);
    }
    return list;
  }, [tasks, sortBy]);

  if (forbiddenError) {
    return <ForbiddenState role={currentUser.role} required={forbiddenError} onBack={onBackPermitted} />;
  }

  async function execAction(
    task: TaskItem,
    action: 'assign' | 'start' | 'block' | 'resume' | 'complete',
    note = ''
  ) {
    if (busyId !== null) return;
    setBusyId(task.id);
    setError('');
    try {
      await api.taskAction(task.id, {
        action,
        note,
        target_user_id: action === 'assign' ? currentUser.id : undefined,
        expected_version: task.version,
      });
      setFlashedId(task.id);
      window.setTimeout(() => setFlashedId((cur) => (cur === task.id ? null : cur)), 1200);
      await onUpdated(`Task ${task.episode_code || `#${task.id}`} (${task.title}): ${action} completed`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setError(`403 Forbidden: ${err.message}`);
      } else {
        setError(err instanceof Error ? err.message : 'Task update failed');
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {error && (
        <div role="alert" style={{ padding: '12px 16px', borderRadius: 16, background: 'rgba(255,77,94,0.16)', color: 'var(--status-critical)', fontSize: 13, fontWeight: 600 }}>
          {error}
        </div>
      )}

      {/* Top Scope Pill + Sort */}
      <SpotlightCard style={{ padding: 16, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div style={{ display: 'flex', gap: 6, padding: 4, borderRadius: 9999, background: 'rgba(255,255,255,0.04)' }}>
          {(
            [
              ['department', 'Department queue'],
              ['mine', 'My tasks'],
              ['unassigned', 'Unassigned'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => onScopeChange(key)}
              style={{
                border: 'none',
                borderRadius: 9999,
                padding: '9px 16px',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
                background: scope === key ? 'linear-gradient(135deg, var(--mint-1), var(--mint-2))' : 'transparent',
                color: scope === key ? 'var(--bg-0)' : 'var(--text-2)',
                transition: 'all 240ms var(--ease-expo)',
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-3)' }}>SORT BY</span>
          <select
            className="op-select"
            style={{ width: 'auto', padding: '9px 14px' }}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'priority' | 'elapsed' | 'sla')}
          >
            <option value="priority">Priority Score</option>
            <option value="sla">SLA Severity</option>
            <option value="elapsed">Elapsed Time</option>
          </select>
        </div>
      </SpotlightCard>

      {loading && tasks.length === 0 ? (
        <QueueSkeleton />
      ) : sortedTasks.length === 0 ? (
        <EmptyState
          title="No clearance tasks in this scope"
          description="Switch to Department queue or wait for new medical discharge approvals."
          actionLabel="View full department queue"
          onAction={() => onScopeChange('department')}
        />
      ) : (
        <div style={{ display: 'grid', gap: 14 }}>
          {sortedTasks.map((t) => {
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
            const isWhyOpen = whyOpenId === t.id;
            const tone =
              flashedId === t.id
                ? 'flash'
                : t.status === 'BLOCKED'
                ? 'blocked'
                : t.sla_state === 'CRITICAL'
                ? 'critical'
                : 'default';

            return (
              <SpotlightCard key={t.id} tone={tone} hoverLift style={{ padding: '20px 22px', display: 'grid', gap: 14 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 14 }}>
                  <div style={{ display: 'grid', gap: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <span className="mono" style={{ fontSize: 12, color: 'var(--mint-2)', fontWeight: 700 }}>
                        T-{t.id} · {t.episode_code} · {t.patient_code}
                      </span>
                      <span style={{ fontSize: 12, color: 'var(--text-2)' }}>
                        {t.ward} · Bed {t.bed}
                      </span>
                    </div>
                    <div style={{ fontSize: 16.5, fontWeight: 700 }}>{t.title}</div>
                    {!t.dependencies_met && <DependencyLockChip unmet={t.unmet_dependencies} />}
                    {t.blocker_reason && (
                      <div style={{ fontSize: 12.5, color: 'var(--violet-1)', fontWeight: 600 }}>
                        <Lock size={12} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />
                        Blocker: {t.blocker_reason}
                      </div>
                    )}
                    {t.completion_note && (
                      <div style={{ fontSize: 12, color: 'var(--status-normal)' }}>
                        Completed note: {t.completion_note}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <SlaChip state={t.sla_state} />
                    <PriorityRing score={t.priority_score} />
                    <Button
                      variant="text"
                      size="sm"
                      onClick={() => setWhyOpenId(isWhyOpen ? null : t.id)}
                      aria-expanded={isWhyOpen}
                    >
                      <HelpCircle size={13} /> Why?
                    </Button>
                  </div>
                </div>

                {isWhyOpen && (
                  <div
                    style={{
                      padding: '12px 16px',
                      borderRadius: 16,
                      background: 'rgba(255,255,255,0.045)',
                      display: 'grid',
                      gap: 8,
                      animation: 'riseFade 260ms var(--ease-expo)',
                    }}
                  >
                    <div style={{ fontSize: 12.5, color: 'var(--text-1)', fontWeight: 600 }}>
                      {t.priority_explanation}
                    </div>
                    <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-2)', display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                      <span>Delay urgency (40%): {t.priority_breakdown.delay_urgency}</span>
                      <span>Discharge wait (35%): {t.priority_breakdown.discharge_urgency}</span>
                      <span>Workload fit (25%): {t.priority_breakdown.workload_suitability}</span>
                    </div>
                  </div>
                )}

                {/* Elapsed + SLA Progress */}
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(200px, 1fr) auto', gap: 16, alignItems: 'center' }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>
                      <span>Owner: {t.assigned_to_name || 'Unassigned'}</span>
                      <span className="mono">
                        {Math.round(t.elapsed_minutes)}m elapsed / {t.sla_minutes}m demo SLA
                      </span>
                    </div>
                    <div className="sla-track">
                      <div className="sla-fill" style={{ width: `${slaPct}%`, background: barClr }} />
                      <span className="sla-tick" style={{ left: '75%' }} title="75% warning threshold" />
                    </div>
                  </div>

                  {/* Action Buttons (right side) */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    {t.status !== 'COMPLETED' && t.status !== 'CANCELLED' ? (
                      <>
                        {!t.assigned_to && (
                          <Button
                            variant="text"
                            size="sm"
                            disabled={busyId === t.id}
                            onClick={() => execAction(t, 'assign')}
                          >
                            <UserCheck size={13} /> Assign to me
                          </Button>
                        )}
                        {(t.status === 'PENDING' || t.status === 'IN_PROGRESS') && (
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={busyId === t.id}
                            onClick={() => {
                              setNoteText('');
                              setNoteModal({
                                task: t,
                                action: 'block',
                                title: `Report blocker (${t.episode_code})`,
                                required: true,
                                danger: true,
                                placeholder: 'Mandatory blocker reason (e.g. Awaiting ward cart verification)',
                              });
                            }}
                          >
                            <PauseCircle size={13} /> Report blocker
                          </Button>
                        )}
                        {t.status === 'PENDING' && (
                          <Button
                            variant="primary"
                            size="sm"
                            withArrow
                            loading={busyId === t.id}
                            disabled={busyId === t.id || !t.dependencies_met}
                            onClick={() => execAction(t, 'start')}
                          >
                            <Play size={13} /> Start
                          </Button>
                        )}
                        {t.status === 'IN_PROGRESS' && (
                          <Button
                            variant="primary"
                            size="sm"
                            withArrow
                            loading={busyId === t.id}
                            disabled={busyId === t.id || !t.dependencies_met}
                            onClick={() => {
                              setNoteText('');
                              setNoteModal({
                                task: t,
                                action: 'complete',
                                title: `Complete ${t.title}`,
                                required: false,
                                placeholder: 'Optional completion note (e.g. Verified and cleared)',
                              });
                            }}
                          >
                            <CheckCircle2 size={13} /> Complete
                          </Button>
                        )}
                        {t.status === 'BLOCKED' && (
                          <Button
                            variant="violet"
                            size="sm"
                            withArrow
                            loading={busyId === t.id}
                            disabled={busyId === t.id}
                            onClick={() => {
                              setNoteText('');
                              setNoteModal({
                                task: t,
                                action: 'resume',
                                title: `Resolve & Resume (${t.episode_code})`,
                                required: true,
                                placeholder: 'Mandatory resolution note',
                              });
                            }}
                          >
                            <RotateCcw size={13} /> Resume
                          </Button>
                        )}
                      </>
                    ) : (
                      <span className="op-chip op-chip-normal">
                        <CheckCircle2 size={12} /> {t.status}
                      </span>
                    )}
                  </div>
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      )}

      <Modal
        open={noteModal !== null}
        onClose={() => {
          if (busyId === null) setNoteModal(null);
        }}
        title={noteModal?.title || ''}
      >
        {noteModal && (
          <div style={{ display: 'grid', gap: 14 }}>
            <textarea
              className="op-textarea"
              rows={3}
              placeholder={noteModal.placeholder}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Button variant="text" onClick={() => setNoteModal(null)} disabled={busyId !== null}>
                Cancel
              </Button>
              <Button
                variant={noteModal.danger ? 'danger' : 'primary'}
                size="md"
                loading={busyId !== null}
                disabled={noteModal.required && !noteText.trim()}
                onClick={async () => {
                  const cur = noteModal;
                  setNoteModal(null);
                  await execAction(cur.task, cur.action, noteText);
                }}
              >
                Confirm
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
