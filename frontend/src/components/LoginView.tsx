import React, { useState } from 'react';
import { ShieldCheck, ArrowRight } from 'lucide-react';
import { api } from '../api';
import type { StaffUser } from '../types';

const DEMO_ACCOUNTS: { username: string; label: string; role: string }[] = [
  { username: 'coord1', label: 'Priya Sharma', role: 'COORDINATOR' },
  { username: 'doctor1', label: 'Dr. Ananya Sen', role: 'DOCTOR' },
  { username: 'billing1', label: 'Rohan Verma', role: 'BILLING' },
  { username: 'pharmacy1', label: 'Meera Nair', role: 'PHARMACY' },
  { username: 'nursing1', label: 'Sister Kavita Rao', role: 'NURSING' },
  { username: 'transport1', label: 'Arjun Das', role: 'TRANSPORT' },
  { username: 'supervisor1', label: 'Vikram Joshi', role: 'SUPERVISOR' },
  { username: 'admin1', label: 'WardLine Admin', role: 'ADMIN' },
];

export function LoginView({ onLoggedIn }: { onLoggedIn: (user: StaffUser, token: string) => void }) {
  const [username, setUsername] = useState('coord1');
  const [password, setPassword] = useState('wardline-demo');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.login(username, password);
      onLoggedIn(res.user, res.access_token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-shell">
      <div className="login-hero">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#fbbf24', fontWeight: 800, fontSize: 13, letterSpacing: '0.08em' }}>
            <ShieldCheck size={18} /> HOSPITAL DISCHARGE OPERATIONS
          </div>
          <h1 style={{ fontSize: 42, fontWeight: 800, margin: '18px 0 12px', letterSpacing: '-0.02em', color: '#fffdf8' }}>
            WardLine
          </h1>
          <p style={{ fontSize: 17, color: '#e7e0d3', maxWidth: 460, lineHeight: 1.55 }}>
            Multi-department discharge clearance coordination, deterministic SLA bottleneck tracking, and accountable physical departure verification.
          </p>

          <div style={{ marginTop: 32, borderTop: '1px solid #35302c', paddingTop: 24, display: 'grid', gap: 14 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#fbbf24', textTransform: 'uppercase' }}>Parallel Department Queues</div>
              <div style={{ fontSize: 14, color: '#d6cfc2' }}>Billing, Pharmacy, Nursing, and Transport execute concurrently once medical discharge is signed.</div>
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#fbbf24', textTransform: 'uppercase' }}>Backend Authority & Audit Trail</div>
              <div style={{ fontSize: 14, color: '#d6cfc2' }}>Every transition, blocker, SLA escalation, and departure check is enforced and logged server-side.</div>
            </div>
          </div>
        </div>

        <div style={{ fontSize: 12, color: '#a8a29e', borderTop: '1px solid #35302c', paddingTop: 14 }}>
          DEMO ENVIRONMENT — Uses strictly synthetic patient codes (SYN-PT-*) and configurable demo SLAs. Not for clinical diagnosis.
        </div>
      </div>

      <div className="login-form-side">
        <div className="panel" style={{ padding: 26 }}>
          <h2 style={{ margin: '0 0 4px', fontSize: 22, fontWeight: 800 }}>Staff Sign In</h2>
          <p style={{ margin: '0 0 18px', fontSize: 13, color: 'var(--ink-secondary)' }}>
            Enter staff credentials or pick a synthetic demo role below (password: <span className="mono">wardline-demo</span>).
          </p>

          {error && <div className="msg-banner msg-error">{error}</div>}

          <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5 }}>Staff Username</label>
              <input
                className="input"
                style={{ width: '100%' }}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5 }}>Password</label>
              <input
                type="password"
                className="input"
                style={{ width: '100%' }}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" style={{ padding: '10px 14px', fontSize: 14 }} disabled={loading}>
              {loading ? 'Signing in...' : 'Open Operations Workspace'} <ArrowRight size={15} />
            </button>
          </form>

          <div style={{ marginTop: 22, borderTop: '1.5px solid var(--border-subtle)', paddingTop: 16 }}>
            <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ink-secondary)' }}>
              Quick-Select Synthetic Demo Accounts
            </div>
            <div className="demo-account-grid">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.username}
                  type="button"
                  className="demo-chip"
                  onClick={() => {
                    setUsername(acc.username);
                    setPassword('wardline-demo');
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--ink-primary)' }}>{acc.label}</div>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 700 }}>
                    {acc.role} • {acc.username}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
