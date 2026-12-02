import { useMemo, useState } from 'react';
import { Save, Sliders } from 'lucide-react';
import { api } from '../../lib/api/adapter';
import { ApiError } from '../../lib/api/client';
import type { DepartmentConfig, StaffUser } from '../../lib/types';
import { SpotlightCard } from '../../components/fx/SpotlightCard';
import { Button } from '../../components/ui/Button';
import { ForbiddenState } from '../../components/ui/StateViews';

interface SettingsPageProps {
  currentUser: StaffUser;
  departments: DepartmentConfig[];
  onSaved: (msg: string) => Promise<void>;
  onBackPermitted: () => void;
}

export function SettingsPage({
  currentUser,
  departments,
  onSaved,
  onBackPermitted,
}: SettingsPageProps) {
  const [edits, setEdits] = useState<Record<string, { sla: number; est: number }>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const canEdit = ['COORDINATOR', 'SUPERVISOR', 'ADMIN'].includes(currentUser.role);
  const weightsMeta = useMemo(() => api.getPriorityWeightsMeta(), []);

  if (!canEdit) {
    return (
      <ForbiddenState
        role={currentUser.role}
        required="SLA settings require Coordinator, Supervisor, or Admin privileges."
        onBack={onBackPermitted}
      />
    );
  }

  const changedDepts = departments.filter((d) => {
    const e = edits[d.code];
    return e && (e.sla !== d.sla_minutes || e.est !== d.default_est_minutes);
  });

  async function saveAll() {
    if (saving || changedDepts.length === 0) return;
    setSaving(true);
    setError('');
    try {
      await Promise.all(
        changedDepts.map((d) => {
          const e = edits[d.code];
          return api.updateSla(d.code, e.sla, e.est);
        })
      );
      setEdits({});
      await onSaved(`Saved configurable demo SLA settings for ${changedDepts.length} department(s).`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setError(`403 Forbidden: ${err.message}`);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to save SLA settings');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ display: 'grid', gap: 22, paddingBottom: 88 }}>
      {error && (
        <div role="alert" style={{ padding: '12px 16px', borderRadius: 16, background: 'rgba(255,77,94,0.16)', color: 'var(--status-critical)', fontSize: 13 }}>
          {error}
        </div>
      )}

      <SpotlightCard style={{ padding: 24, display: 'grid', gap: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Sliders size={18} color="var(--mint-2)" />
            <h3 className="font-display" style={{ margin: 0, fontSize: 18 }}>
              Department SLA Thresholds
            </h3>
          </div>
          <span className="op-chip op-chip-warning">Configurable demo setting</span>
        </div>

        <div style={{ display: 'grid', gap: 14 }}>
          {departments.map((d) => {
            const cur = edits[d.code] || { sla: d.sla_minutes, est: d.default_est_minutes };
            const update = (patch: Partial<{ sla: number; est: number }>) =>
              setEdits((prev) => ({ ...prev, [d.code]: { ...cur, ...patch } }));

            return (
              <div
                key={d.code}
                style={{
                  padding: 18,
                  borderRadius: 18,
                  background: 'rgba(255,255,255,0.035)',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 18,
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontSize: 15, fontWeight: 700 }}>{d.name}</div>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 4 }}>
                    {d.code} · Warning at {Math.round(d.warning_ratio * 100)}% · configurable demo setting
                  </div>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 8 }}>
                    <span>SLA threshold</span>
                    <span className="mono" style={{ color: 'var(--mint-1)', fontWeight: 700 }}>{cur.sla} min</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={120}
                    value={cur.sla}
                    className="op-slider"
                    aria-label={`${d.name} SLA minutes`}
                    onChange={(e) => update({ sla: Number(e.target.value) })}
                  />
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 8 }}>
                    <span>Default estimated duration</span>
                    <span className="mono" style={{ color: 'var(--ember-1)', fontWeight: 700 }}>{cur.est} min</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={120}
                    value={cur.est}
                    className="op-slider"
                    aria-label={`${d.name} default estimated minutes`}
                    onChange={(e) => update({ est: Number(e.target.value) })}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </SpotlightCard>

      {/* Priority Weights Card (read-only reflecting backend reality) */}
      <SpotlightCard style={{ padding: 24, display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <h3 className="font-display" style={{ margin: 0, fontSize: 18 }}>
            Priority Scoring Weights
          </h3>
          <span className="op-chip op-chip-muted">Configurable demo setting (backend-locked)</span>
        </div>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-2)' }}>
          {weightsMeta.note}
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
          {[
            { label: 'Delay urgency weight', val: weightsMeta.delay_urgency },
            { label: 'Discharge wait weight', val: weightsMeta.discharge_urgency },
            { label: 'Workload fit weight', val: weightsMeta.workload_suitability },
          ].map((w) => (
            <div key={w.label} style={{ padding: 16, borderRadius: 16, background: 'rgba(255,255,255,0.035)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 8 }}>
                <span>{w.label}</span>
                <span className="mono" style={{ color: 'var(--mint-1)', fontWeight: 700 }}>{w.val}%</span>
              </div>
              <input type="range" min={0} max={100} value={w.val} disabled className="op-slider" aria-label={w.label} />
            </div>
          ))}
        </div>
      </SpotlightCard>

      {/* Fixed bottom-right Save Configuration */}
      <div style={{ position: 'fixed', right: 28, bottom: 28, zIndex: 80 }}>
        <Button
          variant="primary"
          size="lg"
          withArrow
          loading={saving}
          disabled={changedDepts.length === 0 || saving}
          onClick={saveAll}
        >
          <Save size={15} /> Save configuration{changedDepts.length > 0 ? ` (${changedDepts.length})` : ''}
        </Button>
      </div>
    </div>
  );
}
