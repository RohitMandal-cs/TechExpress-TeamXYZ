import React, { useState } from 'react';
import { ClipboardCheck, Eye, Stethoscope } from 'lucide-react';
import { api } from '../api';
import type { Admission, DischargeEpisode } from '../types';
import { EpisodeStatusBadge } from './Badges';

interface Props {
  admissions: Admission[];
  episodes: DischargeEpisode[];
  onInitiated: (ep: DischargeEpisode) => void;
  onSelectEpisode: (id: number) => void;
}

export function DoctorView({ admissions, episodes, onInitiated, onSelectEpisode }: Props) {
  const [selectedAdm, setSelectedAdm] = useState<Admission | null>(null);
  const [priority, setPriority] = useState<'STANDARD' | 'EXPEDITED'>('STANDARD');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleInitiate(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAdm) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.initiateDischarge(selectedAdm.id, priority, note);
      setSelectedAdm(null);
      setNote('');
      setPriority('STANDARD');
      onInitiated(res.episode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initiate discharge');
    } finally {
      setBusy(false);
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
            <h3 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Stethoscope size={16} /> Inpatient Admissions — Medical Discharge Approval
            </h3>
            <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 2 }}>
              Clinician records medical readiness; WardLine automatically creates parallel operational clearance tasks once.
            </div>
          </div>
        </div>

        <div className="table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th>Synthetic Patient</th>
                <th>Admission</th>
                <th>Ward / Bed</th>
                <th>Admitted (UTC)</th>
                <th>Discharge Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {admissions.map((adm) => {
                const ep = episodes.find((e) => e.episode_code === adm.active_episode_code);
                return (
                  <tr key={adm.id}>
                    <td>
                      <strong className="mono">{adm.patient_code}</strong>
                      <div style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>{adm.display_label}</div>
                    </td>
                    <td className="mono">{adm.admission_code}</td>
                    <td>
                      <strong>{adm.ward}</strong>
                      <div className="mono" style={{ fontSize: 12 }}>Bed {adm.bed}</div>
                    </td>
                    <td className="mono" style={{ fontSize: 12 }}>{adm.admitted_at}</td>
                    <td>
                      {ep ? (
                        <div>
                          <EpisodeStatusBadge status={ep.status} />
                          <div className="mono" style={{ fontSize: 11, marginTop: 4 }}>{ep.episode_code}</div>
                        </div>
                      ) : (
                        <span className="badge badge-neutral">{adm.status}</span>
                      )}
                    </td>
                    <td>
                      {adm.status === 'ADMITTED' ? (
                        <button
                          className="btn btn-primary"
                          onClick={() => {
                            setError('');
                            setSelectedAdm(adm);
                          }}
                        >
                          <ClipboardCheck size={14} /> Initiate Medical Discharge
                        </button>
                      ) : ep ? (
                        <button className="btn btn-secondary" onClick={() => onSelectEpisode(ep.id)}>
                          <Eye size={13} /> View Episode
                        </button>
                      ) : (
                        <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>Discharged</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {selectedAdm && (
        <div className="modal-backdrop" onClick={() => setSelectedAdm(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 6px', fontSize: 17, fontWeight: 800 }}>
              Approve Medical Discharge — <span className="mono">{selectedAdm.patient_code}</span>
            </h3>
            <p style={{ margin: '0 0 14px', fontSize: 12, color: 'var(--ink-secondary)' }}>
              {selectedAdm.ward} • Bed {selectedAdm.bed}. This creates Billing, Pharmacy, Nursing, and Transport clearance tasks in parallel plus Coordinator final verification.
            </p>
            <form onSubmit={handleInitiate} style={{ display: 'grid', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                  Operational Priority (Non-clinical scheduling flag)
                </label>
                <select
                  className="select"
                  style={{ width: '100%' }}
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as 'STANDARD' | 'EXPEDITED')}
                >
                  <option value="STANDARD">STANDARD</option>
                  <option value="EXPEDITED">EXPEDITED</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                  Operational Handoff Note
                </label>
                <textarea
                  className="textarea"
                  rows={3}
                  style={{ width: '100%' }}
                  placeholder="e.g. Medically cleared; family pickup expected this afternoon"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setSelectedAdm(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? 'Creating Tasks...' : 'Sign Medical Approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
