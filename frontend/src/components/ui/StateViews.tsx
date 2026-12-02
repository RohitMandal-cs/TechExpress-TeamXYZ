import { Lock, RefreshCw, Compass, AlertOctagon } from 'lucide-react';
import { SpotlightCard } from '../fx/SpotlightCard';
import { Button } from './Button';

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <SpotlightCard style={{ padding: '44px 28px', textAlign: 'center' }}>
      <div style={{ width: 68, height: 68, margin: '0 auto 16px', position: 'relative' }}>
        <svg viewBox="0 0 80 80" width="68" height="68" aria-hidden="true">
          <circle cx="40" cy="40" r="32" fill="rgba(46,230,166,0.08)" />
          <circle
            cx="40"
            cy="40"
            r="24"
            fill="none"
            stroke="rgba(124,255,203,0.45)"
            strokeWidth="2"
            strokeDasharray="6 6"
          />
          <path
            d="M22 40 H31 L36 30 L43 50 L48 37 L53 40 H58"
            fill="none"
            stroke="#2EE6A6"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <h4 className="font-display" style={{ margin: '0 0 8px', fontSize: 17, color: 'var(--text-1)' }}>
        {title}
      </h4>
      <p style={{ margin: '0 auto 18px', maxWidth: 420, fontSize: 13.5, color: 'var(--text-2)' }}>
        {description}
      </p>
      {actionLabel && onAction && (
        <Button variant="secondary" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </SpotlightCard>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <SpotlightCard tone="critical" style={{ padding: '40px 28px', textAlign: 'center' }}>
      <div
        style={{
          width: 56,
          height: 56,
          borderRadius: 9999,
          background: 'rgba(255, 77, 94, 0.14)',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 14,
        }}
      >
        <AlertOctagon size={26} color="var(--status-critical)" />
      </div>
      <h4 className="font-display" style={{ margin: '0 0 8px', fontSize: 18 }}>
        Unable to load operational telemetry
      </h4>
      <p style={{ margin: '0 auto 20px', maxWidth: 460, fontSize: 13.5, color: 'var(--text-2)' }}>
        {message}
      </p>
      {onRetry && (
        <Button variant="primary" size="md" onClick={onRetry}>
          <RefreshCw size={15} /> Try again
        </Button>
      )}
    </SpotlightCard>
  );
}

export function ForbiddenState({
  role,
  required,
  onBack,
}: {
  role?: string;
  required?: string;
  onBack: () => void;
}) {
  return (
    <SpotlightCard tone="blocked" style={{ padding: '56px 28px', textAlign: 'center', maxWidth: 560, margin: '48px auto' }}>
      <div
        style={{
          width: 68,
          height: 68,
          borderRadius: 9999,
          background: 'rgba(179, 136, 255, 0.16)',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 16,
          animation: 'shakeCard 650ms var(--ease-expo)',
        }}
      >
        <Lock size={28} color="var(--violet-2)" />
      </div>
      <div className="op-chip op-chip-blocked" style={{ marginBottom: 12 }}>
        HTTP 403 • Backend RBAC Enforced
      </div>
      <h2 className="font-display" style={{ margin: '0 0 10px', fontSize: 22 }}>
        Permission restricted for this view
      </h2>
      <p style={{ margin: '0 auto 24px', fontSize: 14, color: 'var(--text-2)', maxWidth: 440 }}>
        {role
          ? `Signed in as ${role}. ${required || 'This screen requires a different operational role from the WardLine backend.'}`
          : 'Your current session role does not have backend authorization for this route.'}
      </p>
      <Button variant="primary" size="md" withArrow onClick={onBack}>
        Return to permitted workspace
      </Button>
    </SpotlightCard>
  );
}

export function NotFoundState({ onHome }: { onHome: () => void }) {
  return (
    <SpotlightCard style={{ padding: '60px 28px', textAlign: 'center', maxWidth: 560, margin: '64px auto' }}>
      <div
        style={{
          width: 68,
          height: 68,
          borderRadius: 9999,
          background: 'rgba(46, 230, 166, 0.12)',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 16,
        }}
      >
        <Compass size={28} color="var(--mint-2)" />
      </div>
      <div className="mono" style={{ fontSize: 12, color: 'var(--mint-2)', letterSpacing: '0.1em' }}>
        404 • ROUTE NOT FOUND
      </div>
      <h2 className="font-display" style={{ margin: '8px 0 10px', fontSize: 24 }}>
        Outside active discharge routing
      </h2>
      <p style={{ margin: '0 auto 24px', fontSize: 14, color: 'var(--text-2)' }}>
        That route does not match any active DischargeFlow screen.
      </p>
      <Button variant="primary" size="md" withArrow onClick={onHome}>
        Go to landing / workspace
      </Button>
    </SpotlightCard>
  );
}
