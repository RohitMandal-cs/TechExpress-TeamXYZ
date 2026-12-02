import { useState } from 'react';
import { Bell, Check, Eye } from 'lucide-react';
import { api } from '../../lib/api/adapter';
import type { AlertItem } from '../../lib/types';
import { Button } from '../../components/ui/Button';
import { Drawer } from '../../components/ui/Drawer';
import { EmptyState } from '../../components/ui/StateViews';
import { SpotlightCard } from '../../components/fx/SpotlightCard';

interface AlertsDrawerProps {
  open: boolean;
  alerts: AlertItem[];
  onClose: () => void;
  onAcknowledged: (alertId: number) => Promise<void>;
  onOpenEpisode: (episodeId: number) => void;
}

export function AlertsDrawer({
  open,
  alerts,
  onClose,
  onAcknowledged,
  onOpenEpisode,
}: AlertsDrawerProps) {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');

  return (
    <Drawer open={open} onClose={onClose} width={560} ariaLabel="Operational Alerts">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Bell size={20} color="var(--ember-1)" />
          <div>
            <h2 className="font-display" style={{ margin: 0, fontSize: 20 }}>
              Operational Alerts
            </h2>
            <div style={{ fontSize: 12, color: 'var(--text-2)' }}>
              Deduplicated server-side SLA & blocker escalations
            </div>
          </div>
        </div>
        <Button variant="secondary" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>

      {error && (
        <div style={{ padding: 12, borderRadius: 14, background: 'rgba(255,77,94,0.14)', color: 'var(--status-critical)', marginBottom: 14, fontSize: 13 }}>
          {error}
        </div>
      )}

      {alerts.length === 0 ? (
        <EmptyState
          title="No unacknowledged alerts"
          description="Backend SLA and blocker monitors have no active unacknowledged notifications."
        />
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {alerts.map((a) => (
            <SpotlightCard
              key={a.id}
              tone={a.severity === 'CRITICAL' ? 'critical' : 'default'}
              style={{ padding: 18, display: 'grid', gap: 12 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span
                  className={`op-chip ${
                    a.severity === 'CRITICAL'
                      ? 'op-chip-critical'
                      : a.severity === 'WARNING'
                      ? 'op-chip-warning'
                      : 'op-chip-normal'
                  }`}
                >
                  <span className="op-chip-dot" />
                  {a.severity} · {a.event_type}
                </span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--text-3)' }}>
                  {a.created_at}
                </span>
              </div>

              <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-1)' }}>{a.message}</div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap' }}>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    onClose();
                    onOpenEpisode(a.episode_id);
                  }}
                >
                  <Eye size={13} /> Open episode
                </Button>
                {!a.acknowledged_at && (
                  <Button
                    variant="primary"
                    size="sm"
                    loading={busyId === a.id}
                    onClick={async () => {
                      if (busyId !== null) return;
                      setBusyId(a.id);
                      setError('');
                      try {
                        await api.ackAlert(a.id);
                        await onAcknowledged(a.id);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Acknowledge failed');
                      } finally {
                        setBusyId(null);
                      }
                    }}
                  >
                    <Check size={13} /> Acknowledge
                  </Button>
                )}
              </div>
            </SpotlightCard>
          ))}
        </div>
      )}
    </Drawer>
  );
}
