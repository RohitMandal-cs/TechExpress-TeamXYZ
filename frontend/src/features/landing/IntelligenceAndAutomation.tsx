import { useEffect, useState } from 'react';
import { Bell, Lock, ShieldCheck } from 'lucide-react';
import { SpotlightCard } from '../../components/fx/SpotlightCard';
import { Button } from '../../components/ui/Button';
import { Drawer } from '../../components/ui/Drawer';
import { AUTOMATION_TABS } from '../../marketing/landingData';

const RULES_DOCS: Record<string, { title: string; summary: string; formula: string }> = {
  sla: {
    title: 'SLA Threshold Monitor',
    summary:
      'Every active task compares (now - created_at) against the department configured demo SLA. At 75% (warning_ratio) it transitions to WARNING; at 100% it transitions to CRITICAL and emits a deduplicated alert.',
    formula: 'elapsed >= sla_minutes -> CRITICAL | elapsed >= 0.75 * sla_minutes -> WARNING',
  },
  priority: {
    title: 'Explainable Priority Score',
    summary:
      'No black-box ML. Each task computes a deterministic 0–100 score from SLA delay urgency (40%), episode wait urgency + EXPEDITED flag (35%), and assignee workload suitability (25%).',
    formula: 'score = 0.40 * delay_urgency + 0.35 * discharge_urgency + 0.25 * workload_suitability',
  },
  estimate: {
    title: 'Estimated Completion Engine',
    summary:
      'Calculates the critical path across incomplete parallel department tasks (taking max remaining duration) plus downstream Final Verification remaining minutes. Blocked tasks add a 15m resolution buffer.',
    formula: 'est = max(parallel_remaining) + final_verification_remaining',
  },
  blocker: {
    title: 'Blocker & Lock Enforcement',
    summary:
      'Reporting a blocker requires a non-empty reason and atomically places the episode into BLOCKED state while preserving elapsed SLA clocks. Resuming requires a mandatory resolution note.',
    formula: 'PENDING | IN_PROGRESS -> BLOCKED (requires reason) -> IN_PROGRESS (requires resolution)',
  },
  alerts: {
    title: 'Idempotent Smart Escalations',
    summary:
      'Alerts are keyed by event_key (e.g. task_overdue:id:version) using SQLite INSERT OR IGNORE so repeated polling never duplicates notifications.',
    formula: 'UNIQUE(event_key) guarantees at-most-once alert per state version',
  },
  audit: {
    title: 'Immutable Audit Trail',
    summary:
      'Every login, discharge creation, task transition, SLA change, and departure emits an append-only row with actor, role, previous_state, new_state, and timestamp.',
    formula: 'Append-only audit_logs & task_events inside ACID SQLite transactions',
  },
};

export function IntelligenceSection() {
  const [slaPhase, setSlaPhase] = useState<'NORMAL' | 'WARNING' | 'CRITICAL'>('NORMAL');
  const [blockerLocked, setBlockerLocked] = useState(false);
  const [shakeTick, setShakeTick] = useState(0);
  const [activeDocKey, setActiveDocKey] = useState<string | null>(null);

  useEffect(() => {
    const phases: ('NORMAL' | 'WARNING' | 'CRITICAL')[] = ['NORMAL', 'WARNING', 'CRITICAL'];
    let idx = 0;
    const id = window.setInterval(() => {
      idx = (idx + 1) % phases.length;
      setSlaPhase(phases[idx]);
    }, 2600);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setBlockerLocked((prev) => {
        if (!prev) setShakeTick((s) => s + 1);
        return !prev;
      });
    }, 3200);
    return () => window.clearInterval(id);
  }, []);

  const slaColor =
    slaPhase === 'CRITICAL' ? 'var(--status-critical)' : slaPhase === 'WARNING' ? 'var(--status-warning)' : 'var(--status-normal)';
  const slaPct = slaPhase === 'CRITICAL' ? 100 : slaPhase === 'WARNING' ? 78 : 42;

  return (
    <section id="intelligence" className="landing-section">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 14, marginBottom: 34 }}>
        <div>
          <div className="mono" style={{ fontSize: 11.5, color: 'var(--mint-2)', letterSpacing: '0.12em', marginBottom: 10 }}>
            03 / TRANSPARENT INTELLIGENCE
          </div>
          <h2 className="font-display" style={{ margin: 0, fontSize: 'clamp(28px, 4vw, 52px)' }}>
            Rule-based operational clarity. Never a black box.
          </h2>
        </div>
        <span className="op-chip op-chip-muted">Simulated preview</span>
      </div>

      <div className="bento-grid">
        {/* Tile 1: SLA Monitor (7 cols) */}
        <SpotlightCard hoverLift tilt style={{ gridColumn: 'span 7', padding: 26, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 18 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <span className="mono" style={{ fontSize: 11, color: 'var(--text-3)' }}>SIMULATED PREVIEW · SLA MONITOR</span>
              <span
                className={`op-chip ${
                  slaPhase === 'CRITICAL' ? 'op-chip-critical' : slaPhase === 'WARNING' ? 'op-chip-warning' : 'op-chip-normal'
                }`}
              >
                <span className="op-chip-dot" />
                {slaPhase}
              </span>
            </div>
            <h3 className="font-display" style={{ margin: '12px 0 6px', fontSize: 22 }}>
              Live SLA Escalation Meter
            </h3>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-2)' }}>
              Shifts automatically across configurable demo warning and critical thresholds as minutes elapse.
            </p>
          </div>

          <div style={{ padding: 18, borderRadius: 18, background: 'rgba(255,255,255,0.03)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, fontSize: 12.5 }}>
              <span>Billing & Accounts · SYN-PT-104</span>
              <span className="mono" style={{ color: slaColor, fontWeight: 700 }}>{slaPct}% of demo SLA</span>
            </div>
            <div className="sla-track" style={{ height: 10 }}>
              <div
                className="sla-fill"
                style={{
                  width: `${slaPct}%`,
                  background: slaColor,
                  boxShadow: `0 0 22px ${slaColor}`,
                }}
              />
              <span className="sla-tick" style={{ left: '75%' }} title="75% warning threshold" />
            </div>
          </div>

          <div>
            <Button variant="text" withArrow onClick={() => setActiveDocKey('sla')}>
              How it works
            </Button>
          </div>
        </SpotlightCard>

        {/* Tile 2: Explainable Priority Score (5 cols) */}
        <SpotlightCard hoverLift tilt style={{ gridColumn: 'span 5', padding: 26, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <span className="mono" style={{ fontSize: 11, color: 'var(--text-3)' }}>SIMULATED PREVIEW · PRIORITY</span>
            <h3 className="font-display" style={{ margin: '10px 0 6px', fontSize: 21 }}>
              Explainable Priority (86.4)
            </h3>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-2)' }}>
              Rule-based operational risk with explicit 40 / 35 / 25 weights.
            </p>
          </div>

          <div style={{ display: 'grid', gap: 10 }}>
            {[
              { label: 'Delay urgency', weight: '40%', val: 92, color: '#FF5E62' },
              { label: 'Discharge wait', weight: '35%', val: 84, color: '#FFC247' },
              { label: 'Workload fit', weight: '25%', val: 75, color: '#2EE6A6' },
            ].map((bar) => (
              <div key={bar.label}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                  <span>{bar.label}</span>
                  <span className="mono" style={{ color: bar.color }}>{bar.weight}</span>
                </div>
                <div className="sla-track">
                  <div className="sla-fill" style={{ width: `${bar.val}%`, background: bar.color }} />
                </div>
              </div>
            ))}
          </div>

          <div className="mono" style={{ fontSize: 11.5, color: 'var(--mint-1)', background: 'rgba(46,230,166,0.08)', padding: '9px 12px', borderRadius: 12 }}>
            &gt; SLA exceeded (28m / 20m); discharge waiting 38m
          </div>

          <div>
            <Button variant="text" withArrow onClick={() => setActiveDocKey('priority')}>
              How it works
            </Button>
          </div>
        </SpotlightCard>

        {/* Tile 3: Estimated Completion (4 cols) */}
        <SpotlightCard hoverLift style={{ gridColumn: 'span 4', padding: 26, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <span className="mono" style={{ fontSize: 11, color: 'var(--text-3)' }}>ESTIMATED · NON-CLINICAL</span>
            <h3 className="font-display" style={{ margin: '10px 0 6px', fontSize: 19 }}>
              Estimated Completion
            </h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <svg width="96" height="96" viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="38" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="9" />
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="none"
                stroke="#2EE6A6"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray="239"
                strokeDashoffset="62"
                transform="rotate(-90 50 50)"
              />
              <text x="50" y="54" textAnchor="middle" fill="#F4F1EA" fontSize="16" fontWeight="700" fontFamily="JetBrains Mono">
                ~18m
              </text>
            </svg>
            <div style={{ fontSize: 12.5, color: 'var(--text-2)' }}>
              Labelled <strong style={{ color: 'var(--text-1)' }}>Estimated</strong> using configured demo department durations.
            </div>
          </div>
          <Button variant="text" withArrow onClick={() => setActiveDocKey('estimate')}>
            How it works
          </Button>
        </SpotlightCard>

        {/* Tile 4: Blockers (4 cols) */}
        <SpotlightCard
          hoverLift
          key={`blk-${shakeTick}`}
          tone={blockerLocked ? 'blocked' : 'default'}
          style={{
            gridColumn: 'span 4',
            padding: 26,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 16,
            animation: blockerLocked ? 'shakeCard 520ms var(--ease-expo)' : undefined,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="mono" style={{ fontSize: 11, color: 'var(--violet-2)' }}>BLOCKER DETECTION</span>
            <Lock size={16} color={blockerLocked ? '#B388FF' : '#6B6978'} />
          </div>
          <div>
            <h3 className="font-display" style={{ margin: '0 0 6px', fontSize: 19 }}>
              {blockerLocked ? 'Locked in Violet Aura' : 'Reason-Mandatory Blocks'}
            </h3>
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-2)' }}>
              {blockerLocked
                ? 'Awaiting unused IV vial check from Ward B cart.'
                : 'Blocks halt task progress and escalate straight to Coordinator Radar.'}
            </p>
          </div>
          <Button variant="text" withArrow onClick={() => setActiveDocKey('blocker')}>
            How it works
          </Button>
        </SpotlightCard>

        {/* Tile 5: Smart Alerts (4 cols) */}
        <SpotlightCard hoverLift style={{ gridColumn: 'span 4', padding: 26, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="mono" style={{ fontSize: 11, color: 'var(--ember-1)' }}>SMART ALERTS</span>
            <Bell size={16} color="var(--ember-1)" />
          </div>
          <div style={{ display: 'grid', gap: 8 }}>
            <div className="mono" style={{ fontSize: 11.5, padding: '8px 10px', borderRadius: 12, background: 'rgba(255,77,94,0.12)', color: 'var(--status-critical)' }}>
              OVERDUE · EP-2026-004 Pharmacy
            </div>
            <div className="mono" style={{ fontSize: 11.5, padding: '8px 10px', borderRadius: 12, background: 'rgba(179,136,255,0.12)', color: 'var(--violet-2)' }}>
              BLOCKED · Ward B med cart sync
            </div>
          </div>
          <Button variant="text" withArrow onClick={() => setActiveDocKey('alerts')}>
            How it works
          </Button>
        </SpotlightCard>

        {/* Tile 6: Audit Trail (12 cols) */}
        <SpotlightCard hoverLift style={{ gridColumn: 'span 12', padding: 24, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 44, height: 44, borderRadius: 14, background: 'rgba(46,230,166,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <ShieldCheck size={20} color="var(--mint-2)" />
            </div>
            <div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--mint-2)' }}>IMMUTABLE AUDIT TRAIL</div>
              <div style={{ fontSize: 16, fontWeight: 700 }}>Append-only ledger of every state transition, actor, and reason</div>
            </div>
          </div>
          <div className="mono" style={{ fontSize: 12, color: 'var(--text-2)', background: 'rgba(255,255,255,0.04)', padding: '8px 14px', borderRadius: 9999 }}>
            TASK_COMPLETED · nursing1 (NURSING) · IN_PROGRESS → COMPLETED
          </div>
          <Button variant="text" withArrow onClick={() => setActiveDocKey('audit')}>
            How it works
          </Button>
        </SpotlightCard>
      </div>

      <Drawer open={activeDocKey !== null} onClose={() => setActiveDocKey(null)} width={520} ariaLabel="Rule explanation">
        {activeDocKey && RULES_DOCS[activeDocKey] && (
          <div style={{ display: 'grid', gap: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="op-chip op-chip-normal">Rule-based · Backend Authoritative</span>
              <Button variant="secondary" size="sm" onClick={() => setActiveDocKey(null)}>
                Close
              </Button>
            </div>
            <h3 className="font-display" style={{ margin: 0, fontSize: 24 }}>
              {RULES_DOCS[activeDocKey].title}
            </h3>
            <p style={{ margin: 0, fontSize: 14.5, color: 'var(--text-2)', lineHeight: 1.65 }}>
              {RULES_DOCS[activeDocKey].summary}
            </p>
            <div
              className="mono"
              style={{
                padding: 16,
                borderRadius: 16,
                background: 'rgba(46,230,166,0.08)',
                color: 'var(--mint-1)',
                fontSize: 12.5,
              }}
            >
              {RULES_DOCS[activeDocKey].formula}
            </div>
          </div>
        )}
      </Drawer>
    </section>
  );
}

export function AutomationSection() {
  const [tabIdx, setTabIdx] = useState(0);
  const current = AUTOMATION_TABS[tabIdx];

  const nodes = ['Backend event', 'Event record', 'n8n webhook', 'Notification'];

  return (
    <section id="automation" className="landing-section">
      <div className="mono" style={{ fontSize: 11.5, color: 'var(--mint-2)', letterSpacing: '0.12em', marginBottom: 10 }}>
        04 / EVENT PIPELINE
      </div>
      <h2 className="font-display" style={{ margin: '0 0 12px', fontSize: 'clamp(28px, 3.8vw, 48px)' }}>
        Deterministic events, reactive notifications.
      </h2>
      <p style={{ margin: '0 0 28px', color: 'var(--text-2)', fontSize: 15 }}>
        The backend stays the source of truth. n8n only handles notifications.
      </p>

      {/* 4 Glass Tabs */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 22 }}>
        {AUTOMATION_TABS.map((t, i) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTabIdx(i)}
            style={{
              border: 'none',
              borderRadius: 9999,
              padding: '10px 18px',
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 700,
              fontFamily: 'var(--font-body)',
              background: i === tabIdx ? 'linear-gradient(135deg, var(--mint-1), var(--mint-2))' : 'rgba(255,255,255,0.06)',
              color: i === tabIdx ? 'var(--bg-0)' : 'var(--text-2)',
              boxShadow: i === tabIdx ? '0 10px 26px -8px rgba(46,230,166,0.55)' : 'inset 0 1px 0 rgba(255,255,255,0.08)',
              transition: 'all 260ms var(--ease-expo)',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <SpotlightCard style={{ padding: 28 }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: 14,
            alignItems: 'center',
            marginBottom: 24,
          }}
        >
          {nodes.map((n, idx) => (
            <div key={n} style={{ position: 'relative' }}>
              <div
                style={{
                  padding: '18px 16px',
                  borderRadius: 18,
                  background: idx === 0 || idx === 3 ? 'rgba(46,230,166,0.09)' : 'rgba(255,255,255,0.04)',
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)',
                }}
              >
                <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-3)' }}>
                  STAGE 0{idx + 1}
                </div>
                <div style={{ fontSize: 15, fontWeight: 700, marginTop: 4 }}>{n}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Glowing traveling stream SVG */}
        <svg viewBox="0 0 1000 32" width="100%" height="32" aria-hidden="true" style={{ display: 'block', marginBottom: 16 }}>
          <path d="M 30 16 Q 260 2 500 16 T 970 16" fill="none" stroke="rgba(46,230,166,0.22)" strokeWidth="2.5" />
          <circle r="5" fill={current.severity === 'CRITICAL' ? '#FF5E62' : '#7CFFCB'}>
            <animateMotion dur="2.6s" repeatCount="indefinite" path="M 30 16 Q 260 2 500 16 T 970 16" />
          </circle>
        </svg>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '14px 18px',
            borderRadius: 16,
            background: 'rgba(255,255,255,0.03)',
          }}
        >
          <div>
            <div className="mono" style={{ fontSize: 12, color: current.severity === 'CRITICAL' ? 'var(--status-critical)' : 'var(--mint-1)', fontWeight: 700 }}>
              {current.eventKey} → {current.target}
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-2)', marginTop: 4 }}>{current.payloadNote}</div>
          </div>
          <span className="op-chip op-chip-muted">Simulated preview</span>
        </div>
      </SpotlightCard>
    </section>
  );
}
