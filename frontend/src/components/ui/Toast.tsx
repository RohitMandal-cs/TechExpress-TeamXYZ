import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export interface ToastItem {
  id: number;
  kind: 'success' | 'error' | 'warning' | 'info';
  title: string;
  detail?: string;
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div className="op-toast-stack" aria-live="polite">
      {toasts.map((t) => {
        const accent =
          t.kind === 'success'
            ? 'var(--mint-2)'
            : t.kind === 'error'
            ? 'var(--status-critical)'
            : t.kind === 'warning'
            ? 'var(--status-warning)'
            : 'var(--violet-2)';
        const Icon =
          t.kind === 'success'
            ? CheckCircle2
            : t.kind === 'error' || t.kind === 'warning'
            ? AlertTriangle
            : Info;

        return (
          <div className="op-toast" key={t.id}>
            <div style={{ display: 'flex', gap: 11, alignItems: 'flex-start' }}>
              <Icon size={18} color={accent} style={{ marginTop: 2, flexShrink: 0 }} />
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-1)' }}>{t.title}</div>
                {t.detail && (
                  <div style={{ fontSize: 12, color: 'var(--text-2)', marginTop: 3 }}>{t.detail}</div>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              style={{
                border: 'none',
                background: 'rgba(255,255,255,0.06)',
                color: 'var(--text-2)',
                borderRadius: 9999,
                width: 26,
                height: 26,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <X size={13} />
            </button>
            <div className="op-toast-bar" style={{ background: accent }} />
          </div>
        );
      })}
    </div>
  );
}
