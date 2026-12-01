import { useState } from 'react';
import { CheckCircle2, PauseCircle, Play, RotateCcw, UserCheck } from 'lucide-react';
import { api } from '../api';
import type { StaffUser, TaskItem } from '../types';
import { DependencyLock, SlaBadge } from './Badges';

interface Props {
  tasks: TaskItem[];
  currentUser: StaffUser;
  scope: 'department' | 'mine' | 'unassigned';
  onScopeChange: (s: 'department' | 'mine' | 'unassigned') => void;
  onUpdated: (msg: string) => void;
}

export function DepartmentQueueView({ tasks, currentUser, scope, onScopeChange, onUpdated }: Props) {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [noteModal, setNoteModal] = useState<{
    task: TaskItem;
    action: 'block' | 'resume' | 'complete';
    title: string;
    required: boolean;
    placeholder: string;
  } | null>(null);
  const [noteText, setNoteText] = useState('');

  async function execAction(
    task: TaskItem,
    action: 'assign' | 'start' | 'block' | 'resume' | 'complete',
    note = ''
  ) {
    setBusyId(task.id);
    setError('');
    try {
      await api.taskAction(task.id, {
        action,
        note,
        target_user_id: action === 'assign' ? currentUser.id : undefined,
        expected_version: task.version,
      });
      onUpdated(`Task ${task.episode_code || `#${task.id}`} (${task.title}): ${action} succeeded`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Task update failed');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      {error && (
        <div className="msg-banner msg-error">
          <span>{error}</span>
          <button className="btn btn-secondary" onClick={() => setError('')}>Dismiss</button>
        </div>
      )}

      <div className="panel">
        <div className="panel-header">
          <div>
            <h3 className="panel-title">
              {currentUser.department_name || 'Department'} Clearance Queue
            </h3>
            <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 2 }}>
              Sorted by explainable operational priority score (0.40 delay + 0.35 discharge wait + 0.25 workload)
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {(['department', 'mine', 'unassigned'] as const).map((s) => (
              <button
                key={s}
                className={`btn ${scope === s ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => onScopeChange(s)}
              >
                {s === 'department' ? 'All Dept Tasks' : s === 'mine' ? 'Assigned to Me' : 'Unassigned'}
              </button>
            ))}
          </div>
        </div>

        <div className="table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th>Episode & Patient</th>
                <th>Clearance Task</th>
                <th>Priority & Explanation</th>
                <th>SLA & Elapsed</th>
                <th>Owner & Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t.id}>
                  <td>
                    <strong className="mono">{t.episode_code}</strong>
                    <div className="mono" style={{ fontSize: 12, fontWeight: 700 }}>{t.patient_code}</div>
                    <div style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>{t.ward} • {t.bed}</div>
                  </td>
                  <td>
                    <div style={{ fontWeight: 700 }}>{t.title}</div>
                    {!t.dependencies_met && <div style={{ marginTop: 4 }}><DependencyLock unmet={t.unmet_dependencies} /></div>}
                    {t.blocker_reason && (
                      <div style={{ marginTop: 5, fontSize: 12, color: 'var(--block-ink)', fontWeight: 700 }}>
                        Blocker: {t.blocker_reason}
                      </div>
                    )}
                    {t.completion_note && (
                      <div style={{ marginTop: 4, fontSize: 11, color: 'var(--ok-ink)' }}>
                        Completed: {t.completion_note}
                      </div>
                    )}
                  </td>
                  <td style={{ maxWidth: 260 }}>
                    <div className="mono" style={{ fontSize: 15, fontWeight: 800 }}>Score: {t.priority_score}</div>
                    <div style={{ fontSize: 11, color: 'var(--ink-secondary)', marginTop: 2 }}>
                      {t.priority_explanation}
                    </div>
                  </td>
                  <td>
                    <SlaBadge state={t.sla_state} />
                    <div className="mono" style={{ fontSize: 12, marginTop: 4, fontWeight: 700 }}>
                      {Math.round(t.elapsed_minutes)}m / {t.sla_minutes}m SLA
                    </div>
                  </td>
                  <td>
                    <div style={{ fontSize: 12, fontWeight: 700 }}>{t.assigned_to_name || 'Unassigned'}</div>
                    <div style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>Status: {t.status}</div>
                  </td>
                  <td>
                    {t.status !== 'COMPLETED' && t.status !== 'CANCELLED' ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        {!t.assigned_to && (
                          <button
                            className="btn btn-secondary"
                            disabled={busyId === t.id}
                            onClick={() => execAction(t, 'assign')}
                          >
                            <UserCheck size={12} /> Claim Task
                          </button>
                        )}
                        {t.status === 'PENDING' && (
                          <button
                            className="btn btn-primary"
                            disabled={busyId === t.id || !t.dependencies_met}
                            onClick={() => execAction(t, 'start')}
                          >
                            <Play size={12} /> Start Task
                          </button>
                        )}
                        {t.status === 'IN_PROGRESS' && (
                          <>
                            <button
                              className="btn btn-ok"
                              disabled={busyId === t.id || !t.dependencies_met}
                              onClick={() => {
                                setNoteText('');
                                setNoteModal({
                                  task: t,
                                  action: 'complete',
                                  title: `Complete ${t.title} (${t.episode_code})`,
                                  required: false,
                                  placeholder: 'Optional completion note (e.g. Verified & cleared)',
                                });
                              }}
                            >
                              <CheckCircle2 size={12} /> Complete
                            </button>
                            <button
                              className="btn btn-warn"
                              disabled={busyId === t.id}
                              onClick={() => {
                                setNoteText('');
                                setNoteModal({
                                  task: t,
                                  action: 'block',
                                  title: `Report Blocker (${t.episode_code})`,
                                  required: true,
                                  placeholder: 'Mandatory blocker reason (e.g. Awaiting ward reconciliation)',
                                });
                              }}
                            >
                              <PauseCircle size={12} /> Report Blocker
                            </button>
                          </>
                        )}
                        {t.status === 'BLOCKED' && (
                          <button
                            className="btn btn-primary"
                            disabled={busyId === t.id}
                            onClick={() => {
                              setNoteText('');
                              setNoteModal({
                                task: t,
                                action: 'resume',
                                title: `Resolve Blocker (${t.episode_code})`,
                                required: true,
                                placeholder: 'Mandatory resolution note (e.g. Cart return confirmed)',
                              });
                            }}
                          >
                            <RotateCcw size={12} /> Resolve & Resume
                          </button>
                        )}
                      </div>
                    ) : (
                      <span style={{ fontSize: 12, color: 'var(--ok-ink)', fontWeight: 700 }}>{t.status}</span>
                    )}
                  </td>
                </tr>
              ))}
              {tasks.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--ink-secondary)' }}>
                    No tasks found in this view.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {noteModal && (
        <div className="modal-backdrop" onClick={() => setNoteModal(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 800 }}>{noteModal.title}</h3>
            <textarea
              className="textarea"
              rows={3}
              style={{ width: '100%', marginBottom: 14 }}
              placeholder={noteModal.placeholder}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button className="btn btn-secondary" onClick={() => setNoteModal(null)}>Cancel</button>
              <button
                className="btn btn-primary"
                disabled={noteModal.required && !noteText.trim()}
                onClick={async () => {
                  const current = noteModal;
                  setNoteModal(null);
                  await execAction(current.task, current.action, noteText);
                }}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
