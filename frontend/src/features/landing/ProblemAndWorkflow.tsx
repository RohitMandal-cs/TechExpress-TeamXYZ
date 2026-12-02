import { useEffect, useState } from 'react';
import { Check, Lock, Sparkles } from 'lucide-react';
import { useElementScrollProgress } from '../../design/motion';
import { Button } from '../../components/ui/Button';
import { SpotlightCard } from '../../components/fx/SpotlightCard';
import { NumberRoll } from '../../components/fx/NumberRoll';
import { WORKFLOW_STEPS } from '../../marketing/landingData';

const PROBLEM_WORDS =
  'A patient is clinically ready to go home, yet four departments still work in blind silos without shared timing.'.split(' ');

const LANES = [
  { name: 'Billing', offset: 0.12, sec: 1842, color: '#2EE6A6' },
  { name: 'Pharmacy', offset: 0.48, sec: 2310, color: '#B388FF' },
  { name: 'Nursing', offset: 0.25, sec: 1495, color: '#5BE3A8' },
  { name: 'Transport', offset: 0.72, sec: 2680, color: '#FFC247' },
  { name: 'Verification', offset: 0.88, sec: 3120, color: '#FF5E62' },
];

function formatTimer(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function ProblemSection() {
  const { ref, progress } = useElementScrollProgress();
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Re-align phase happens above 0.65 scroll progress
  const aligned = progress > 0.62;

  return (
    <section
      id="problem"
      ref={ref as React.RefObject<HTMLElement>}
      style={{ minHeight: '165vh', position: 'relative', padding: '40px 28px' }}
    >
      <div
        style={{
          position: 'sticky',
          top: '9vh',
          maxWidth: 1200,
          margin: '0 auto',
          padding: '44px 0',
        }}
      >
        <div className="mono" style={{ fontSize: 11.5, color: 'var(--ember-1)', letterSpacing: '0.12em', marginBottom: 16 }}>
          01 / THE SILO PROBLEM
        </div>

        <h2
          className="font-display"
          style={{
            fontSize: 'clamp(28px, 4.3vw, 56px)',
            lineHeight: 1.08,
            margin: '0 0 42px',
            maxWidth: 1020,
          }}
        >
          {PROBLEM_WORDS.map((word, idx) => {
            const threshold = (idx / PROBLEM_WORDS.length) * 0.52;
            const lit = Math.max(0.2, Math.min(1, 0.2 + ((progress - threshold) / 0.18) * 0.8));
            return (
              <span
                key={`${word}-${idx}`}
                style={{
                  opacity: lit,
                  color: idx >= PROBLEM_WORDS.length - 3 && aligned ? 'var(--mint-1)' : 'var(--text-1)',
                  transition: 'opacity 140ms linear, color 320ms ease',
                  marginRight: '0.26em',
                  display: 'inline-block',
                }}
              >
                {word}
              </span>
            );
          })}
        </h2>

        <SpotlightCard style={{ padding: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
            <span className="mono" style={{ fontSize: 11, color: 'var(--text-2)', letterSpacing: '0.06em' }}>
              SIMULATED PREVIEW · {aligned ? 'PARALLEL COORDINATION ALIGNED' : 'FRAGMENTED DEPARTMENT QUEUES'}
            </span>
            <span className="op-chip" style={{ background: aligned ? 'rgba(46,230,166,0.16)' : 'rgba(255,77,94,0.16)', color: aligned ? 'var(--mint-1)' : 'var(--status-critical)' }}>
              {aligned ? 'SHARED CLOCK · ZERO BLIND HANDOFFS' : 'DISCONNECTED SILOS'}
            </span>
          </div>

          <div style={{ display: 'grid', gap: 12 }}>
            {LANES.map((lane, idx) => {
              const driftPct = aligned ? 78 : Math.max(8, Math.min(82, lane.offset * 70 - progress * 22 + idx * 4));
              return (
                <div
                  key={lane.name}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '120px 1fr 78px',
                    alignItems: 'center',
                    gap: 14,
                    padding: '10px 14px',
                    borderRadius: 16,
                    background: 'rgba(255,255,255,0.03)',
                  }}
                >
                  <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-1)' }}>{lane.name}</span>
                  <div style={{ position: 'relative', height: 10, borderRadius: 9999, background: 'rgba(255,255,255,0.06)' }}>
                    <div
                      style={{
                        position: 'absolute',
                        left: 0,
                        top: 0,
                        bottom: 0,
                        width: `${driftPct}%`,
                        borderRadius: 9999,
                        background: aligned
                          ? 'linear-gradient(90deg, rgba(46,230,166,0.35), var(--mint-2))'
                          : 'linear-gradient(90deg, rgba(255,77,94,0.22), rgba(255,94,98,0.65))',
                        transition: 'width 520ms var(--ease-expo)',
                      }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        left: `calc(${driftPct}% - 7px)`,
                        top: -2,
                        width: 14,
                        height: 14,
                        borderRadius: 9999,
                        background: aligned ? 'var(--mint-1)' : lane.color,
                        boxShadow: `0 0 14px ${aligned ? '#2EE6A6' : lane.color}`,
                        transition: 'left 520ms var(--ease-expo)',
                      }}
                    />
                  </div>
                  <span
                    className="mono"
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      textAlign: 'right',
                      color: aligned ? 'var(--mint-1)' : 'var(--status-critical)',
                    }}
                  >
                    {formatTimer(lane.sec + tick)}
                  </span>
                </div>
              );
            })}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 18 }}>
            <Button
              variant="text"
              withArrow
              onClick={() => document.getElementById('workflow')?.scrollIntoView({ behavior: 'smooth' })}
            >
              See the fix
            </Button>
          </div>
        </SpotlightCard>
      </div>
    </section>
  );
}

function PanelVisual({ kind, active }: { kind: string; active: boolean }) {
  if (kind === 'approve') {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: 18, borderRadius: 18, background: 'rgba(255,255,255,0.04)' }}>
        <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true">
          <circle cx="28" cy="28" r="24" fill="rgba(46,230,166,0.12)" />
          <path
            d="M17 29 L25 37 L40 20"
            fill="none"
            stroke="#7CFFCB"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="48"
            strokeDashoffset={active ? 0 : 48}
            style={{ transition: 'stroke-dashoffset 900ms var(--ease-expo)' }}
          />
        </svg>
        <div>
          <div className="mono" style={{ fontSize: 11, color: 'var(--mint-1)' }}>MEDICAL APPROVAL SEAL</div>
          <div style={{ fontSize: 14, fontWeight: 700 }}>EP-2026-007 • SYN-PT-107</div>
          <div style={{ fontSize: 12, color: 'var(--text-2)' }}>Signed by Attending Clinician</div>
        </div>
      </div>
    );
  }
  if (kind === 'generate') {
    const depts = ['Billing', 'Pharmacy', 'Nursing', 'Transport'];
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
        {depts.map((d, i) => (
          <div
            key={d}
            className="mono"
            style={{
              padding: '10px 12px',
              borderRadius: 14,
              background: 'rgba(46,230,166,0.12)',
              color: 'var(--mint-1)',
              fontSize: 11.5,
              fontWeight: 700,
              transform: active ? 'scale(1) translateY(0)' : 'scale(0.85) translateY(10px)',
              opacity: active ? 1 : 0.35,
              transition: `all 450ms var(--ease-expo) ${i * 90}ms`,
            }}
          >
            + {d.toUpperCase()}
          </div>
        ))}
      </div>
    );
  }
  if (kind === 'parallel') {
    const bars = [
      { label: 'Billing', pct: 84, color: '#2EE6A6' },
      { label: 'Pharmacy', pct: 100, color: '#5BE3A8' },
      { label: 'Nursing', pct: 68, color: '#FFC247' },
      { label: 'Transport', pct: 52, color: '#B388FF' },
    ];
    return (
      <div style={{ display: 'grid', gap: 9 }}>
        {bars.map((b, i) => (
          <div key={b.label}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4 }}>
              <span>{b.label}</span>
              <span className="mono">{active ? `${b.pct}%` : '0%'}</span>
            </div>
            <div className="sla-track">
              <div
                className="sla-fill"
                style={{
                  width: active ? `${b.pct}%` : '8%',
                  background: b.color,
                  transition: `width 750ms var(--ease-expo) ${i * 110}ms`,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (kind === 'verify') {
    const checks = ['Billing zero-balance', 'Pharmacy meds reconciled', 'Nursing packet signed', 'Porter escort staged'];
    return (
      <div style={{ display: 'grid', gap: 8 }}>
        {checks.map((c, i) => (
          <div
            key={c}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 12.5,
              opacity: active ? 1 : 0.4,
              transition: `opacity 360ms ease ${i * 120}ms`,
            }}
          >
            <span
              style={{
                width: 20,
                height: 20,
                borderRadius: 9999,
                background: active ? 'rgba(46,230,166,0.2)' : 'rgba(255,255,255,0.06)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {active ? <Check size={12} color="#7CFFCB" /> : <Lock size={11} color="#6B6978" />}
            </span>
            <span>{c}</span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div
      style={{
        padding: 18,
        borderRadius: 18,
        background: active ? 'rgba(46,230,166,0.14)' : 'rgba(255,255,255,0.04)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        transition: 'background 500ms ease',
      }}
    >
      <div>
        <div className="mono" style={{ fontSize: 11, color: 'var(--mint-1)' }}>GATE STATUS</div>
        <div className="font-display" style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>
          {active ? 'DEPARTED' : 'GATE LOCKED'}
        </div>
      </div>
      <Sparkles size={26} color={active ? '#7CFFCB' : '#6B6978'} />
    </div>
  );
}

export function WorkflowSection() {
  const { ref, progress } = useElementScrollProgress();
  const [manualIndex, setManualIndex] = useState<number | null>(null);

  const scrollIndex = Math.min(WORKFLOW_STEPS.length - 1, Math.floor(progress * WORKFLOW_STEPS.length));
  const activeIdx = manualIndex !== null ? manualIndex : scrollIndex;

  return (
    <section
      id="workflow"
      ref={ref as React.RefObject<HTMLElement>}
      style={{ minHeight: '210vh', position: 'relative', padding: '40px 28px' }}
    >
      <div
        style={{
          position: 'sticky',
          top: '8vh',
          maxWidth: 1280,
          margin: '0 auto',
          padding: '28px 0',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 16, marginBottom: 24 }}>
          <div>
            <div className="mono" style={{ fontSize: 11.5, color: 'var(--mint-2)', letterSpacing: '0.12em', marginBottom: 8 }}>
              02 / DETERMINISTIC WORKFLOW
            </div>
            <h2 className="font-display" style={{ margin: 0, fontSize: 'clamp(28px, 3.8vw, 48px)' }}>
              Five steps from clinical decision to bed turnover.
            </h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <span className="mono" style={{ fontSize: 12, color: 'var(--text-3)' }}>STEP</span>
            <NumberRoll value={activeIdx + 1} prefix="0" className="" duration={300} />
            <span className="mono" style={{ fontSize: 13, color: 'var(--text-3)' }}>/ 05</span>
          </div>
        </div>

        {/* Self-drawing horizontal glowing conduit */}
        <svg viewBox="0 0 1200 28" width="100%" height="28" style={{ display: 'block', marginBottom: 20 }} aria-hidden="true">
          <path d="M 16 14 L 1184 14" stroke="rgba(255,255,255,0.08)" strokeWidth="3" strokeLinecap="round" />
          <path
            d="M 16 14 L 1184 14"
            stroke="url(#wfGrad)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray="1168"
            strokeDashoffset={1168 * (1 - (activeIdx + 1) / WORKFLOW_STEPS.length)}
            style={{ transition: 'stroke-dashoffset 520ms var(--ease-expo)' }}
          />
          <defs>
            <linearGradient id="wfGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#7CFFCB" />
              <stop offset="100%" stopColor="#2EE6A6" />
            </linearGradient>
          </defs>
        </svg>

        {/* Step selector pills */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 22 }}>
          {WORKFLOW_STEPS.map((step, i) => (
            <button
              key={step.num}
              type="button"
              onClick={() => setManualIndex(i === manualIndex ? null : i)}
              style={{
                border: 'none',
                borderRadius: 9999,
                padding: '8px 16px',
                cursor: 'pointer',
                fontFamily: 'var(--font-mono)',
                fontSize: 11.5,
                fontWeight: 700,
                background: i === activeIdx ? 'linear-gradient(135deg, var(--mint-1), var(--mint-2))' : 'rgba(255,255,255,0.055)',
                color: i === activeIdx ? 'var(--bg-0)' : 'var(--text-2)',
                boxShadow: i === activeIdx ? '0 10px 28px -8px rgba(46,230,166,0.55)' : 'inset 0 1px 0 rgba(255,255,255,0.07)',
                transition: 'all 260ms var(--ease-expo)',
              }}
            >
              {step.num} · {step.title}
            </button>
          ))}
        </div>

        {/* Five horizontal cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 14,
          }}
        >
          {WORKFLOW_STEPS.map((step, i) => {
            const isActive = i === activeIdx;
            return (
              <div
                key={step.num}
                onClick={() => setManualIndex(i)}
                className="op-card"
                style={{
                  padding: 22,
                  cursor: 'pointer',
                  opacity: isActive ? 1 : 0.42,
                  transform: isActive ? 'scale(1)' : 'scale(0.94)',
                  boxShadow: isActive
                    ? '0 40px 120px -30px rgba(46,230,166,0.35), inset 0 1px 0 rgba(124,255,203,0.28)'
                    : 'var(--shadow-card)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 16,
                  minHeight: 280,
                }}
              >
                <div>
                  <div className="mono" style={{ fontSize: 12, color: isActive ? 'var(--mint-1)' : 'var(--text-3)', fontWeight: 700 }}>
                    {step.num}
                  </div>
                  <h3 className="font-display" style={{ margin: '8px 0 6px', fontSize: 18 }}>
                    {step.title}
                  </h3>
                  <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-2)', lineHeight: 1.5 }}>{step.detail}</p>
                </div>
                <PanelVisual kind={step.kind} active={isActive} />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
