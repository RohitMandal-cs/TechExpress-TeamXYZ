import React, { Suspense, lazy, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock } from 'lucide-react';
import { api } from '../../lib/api/adapter';
import type { StaffUser } from '../../lib/types';
import { Button } from '../../components/ui/Button';
import { FloatingInput } from '../../components/ui/Input';
import { SpotlightCard } from '../../components/fx/SpotlightCard';

const FlowCoreCanvas = lazy(() =>
  import('../landing/FlowCoreCanvas').then((m) => ({ default: m.FlowCoreCanvas }))
);

const DEMO_ACCOUNTS: { username: string; label: string; role: string }[] = [
  { username: 'coord1', label: 'Coordinator', role: 'COORDINATOR' },
  { username: 'doctor1', label: 'Doctor', role: 'DOCTOR' },
  { username: 'billing1', label: 'Billing', role: 'BILLING' },
  { username: 'pharmacy1', label: 'Pharmacy', role: 'PHARMACY' },
  { username: 'nursing1', label: 'Nursing', role: 'NURSING' },
  { username: 'transport1', label: 'Transport', role: 'TRANSPORT' },
  { username: 'supervisor1', label: 'Supervisor', role: 'SUPERVISOR' },
  { username: 'admin1', label: 'Admin', role: 'ADMIN' },
];

interface LoginPageProps {
  presetUsername?: string;
  onBackLanding: () => void;
  onLoggedIn: (user: StaffUser, token: string) => void;
}

export function LoginPage({ presetUsername, onBackLanding, onLoggedIn }: LoginPageProps) {
  const [username, setUsername] = useState(presetUsername || 'coord1');
  const [password, setPassword] = useState('wardline-demo');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [mintBurst, setMintBurst] = useState(false);

  const showDemoChips = import.meta.env.VITE_ENABLE_DEMO_CHIPS !== 'false';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      const res = await api.login(username, password);
      setMintBurst(true);
      window.setTimeout(() => {
        onLoggedIn(res.user, res.access_token);
      }, 360);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
      setShakeKey((k) => k + 1);
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
        alignItems: 'center',
        gap: 36,
        maxWidth: 1240,
        margin: '0 auto',
        padding: '32px 24px',
        position: 'relative',
        zIndex: 2,
      }}
    >
      {mintBurst && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9995,
            background: 'radial-gradient(circle at 70% 55%, var(--mint-1), var(--mint-2) 45%, var(--bg-0) 100%)',
            animation: 'riseFade 360ms var(--ease-expo)',
          }}
        />
      )}

      {/* Left pitch + Flow Core */}
      <div style={{ display: 'grid', gap: 22 }}>
        <div>
          <Button variant="text" onClick={onBackLanding}>
            <ArrowLeft size={14} /> Back to overview
          </Button>
        </div>

        <Suspense fallback={<div style={{ height: 340 }} />}>
          <FlowCoreCanvas compact />
        </Suspense>

        <div style={{ textAlign: 'center', maxWidth: 420, margin: '0 auto' }}>
          <div className="font-display" style={{ fontSize: 22, fontWeight: 700 }}>
            Discharge<span style={{ color: 'var(--mint-2)' }}>Flow</span>
          </div>
          <p style={{ margin: '8px 0 0', fontSize: 14, color: 'var(--text-2)' }}>
            Shared operational clearance control powered by the WardLine FastAPI engine.
          </p>
        </div>
      </div>

      {/* Right glass login card */}
      <SpotlightCard
        key={shakeKey}
        style={{
          padding: 34,
          animation: shakeKey > 0 ? 'shakeCard 480ms var(--ease-expo)' : 'riseFade 520ms var(--ease-expo)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <span className="op-chip op-chip-normal">
            <Lock size={11} /> Staff Authentication
          </span>
          <span className="mono" style={{ fontSize: 11, color: 'var(--text-3)' }}>
            SYNTHETIC DEMO
          </span>
        </div>

        <h1 className="font-display" style={{ margin: '0 0 8px', fontSize: 28 }}>
          Welcome back
        </h1>
        <p style={{ margin: '0 0 24px', fontSize: 13.5, color: 'var(--text-2)' }}>
          Sign in with your WardLine staff account. Permissions are returned authoritatively by the backend.
        </p>

        {error && (
          <div
            role="alert"
            style={{
              padding: '12px 16px',
              borderRadius: 14,
              background: 'rgba(255, 77, 94, 0.14)',
              color: 'var(--status-critical)',
              fontSize: 13,
              fontWeight: 600,
              marginBottom: 18,
              animation: 'riseFade 260ms var(--ease-expo)',
            }}
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 16 }}>
          <FloatingInput
            label="Staff username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            required
          />

          <FloatingInput
            label="Password"
            type={showPw ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
            trailing={
              <button
                type="button"
                onClick={() => setShowPw((s) => !s)}
                aria-label={showPw ? 'Hide password' : 'Show password'}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--text-2)',
                  cursor: 'pointer',
                  padding: 4,
                  display: 'inline-flex',
                }}
              >
                {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            }
          />

          <Button type="submit" variant="primary" size="lg" fullWidth withArrow loading={loading}>
            Sign in
          </Button>
        </form>

        {showDemoChips && (
          <div style={{ marginTop: 26, paddingTop: 20, boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06)' }}>
            <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-3)', letterSpacing: '0.08em', marginBottom: 10 }}>
              DEMO ACCOUNTS (DEV ONLY · PASSWORD: wardline-demo)
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {DEMO_ACCOUNTS.map((acc) => {
                const selected = username === acc.username;
                return (
                  <Button
                    key={acc.username}
                    variant={selected ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => {
                      setUsername(acc.username);
                      setPassword('wardline-demo');
                      setError('');
                    }}
                  >
                    {acc.label}
                  </Button>
                );
              })}
            </div>
          </div>
        )}
      </SpotlightCard>
    </div>
  );
}
