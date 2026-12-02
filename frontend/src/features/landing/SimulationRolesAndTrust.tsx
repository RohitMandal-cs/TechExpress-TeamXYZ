import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useInView } from '../../design/motion';
import { SpotlightCard } from '../../components/fx/SpotlightCard';
import { NumberRoll } from '../../components/fx/NumberRoll';
import { Button } from '../../components/ui/Button';
import { ROLE_PILLARS, TRUST_CARDS } from '../../marketing/landingData';

export function SimulationSection() {
  const { ref, visible } = useInView(0.25, true);
  const [billing, setBilling] = useState(30);
  const [pharmacy, setPharmacy] = useState(20);
  const [nursing, setNursing] = useState(25);
  const [raceKey, setRaceKey] = useState(0);
  const [racing, setRacing] = useState(false);

  const sequentialTotal = billing + pharmacy + nursing;
  const parallelTotal = Math.max(billing, pharmacy, nursing);

  useEffect(() => {
    if (!visible) return;
    setRacing(false);
    const id = window.setTimeout(() => setRacing(true), 60);
    return () => window.clearTimeout(id);
  }, [visible, billing, pharmacy, nursing, raceKey]);

  const parallelWidthPct = Math.round((parallelTotal / Math.max(1, sequentialTotal)) * 100);

  return (
    <section id="simulation" className="landing-section" ref={ref}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12, marginBottom: 28 }}>
        <div>
          <div className="mono" style={{ fontSize: 11.5, color: 'var(--mint-2)', letterSpacing: '0.12em', marginBottom: 10 }}>
            05 / PARALLEL MODEL SIMULATION
          </div>
          <h2 className="font-display" style={{ margin: 0, fontSize: 'clamp(28px, 3.8vw, 48px)' }}>
            Sequential handoffs vs. parallel execution.
          </h2>
        </div>
        <Button variant="secondary" size="md" onClick={() => setRaceKey((k) => k + 1)}>
          <RotateCcw size={15} /> Replay race
        </Button>
      </div>

      <SpotlightCard style={{ padding: 28, display: 'grid', gap: 24 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 18 }}>
          {[
            { label: 'Billing Clearance', val: billing, set: setBilling },
            { label: 'Pharmacy Returns', val: pharmacy, set: setPharmacy },
            { label: 'Nursing Handover', val: nursing, set: setNursing },
          ].map((s) => (
            <div key={s.label} style={{ padding: 16, borderRadius: 18, background: 'rgba(255,255,255,0.035)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700, marginBottom: 10 }}>
                <span>{s.label}</span>
                <span className="mono" style={{ color: 'var(--mint-1)' }}>{s.val} min</span>
              </div>
              <input
                type="range"
                min={5}
                max={60}
                value={s.val}
                className="op-slider"
                aria-label={`${s.label} minutes`}
                onChange={(e) => s.set(Number(e.target.value))}
              />
            </div>
          ))}
        </div>

        <div style={{ display: 'grid', gap: 18 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 700, marginBottom: 8 }}>
              <span>Sequential Handoffs (Sum of tasks)</span>
              <NumberRoll value={sequentialTotal} suffix=" min" className="" />
            </div>
            <div className="sla-track" style={{ height: 14 }}>
              <div
                className="sla-fill"
                style={{
                  width: racing ? '100%' : '4%',
                  background: 'linear-gradient(90deg, var(--ember-1), var(--ember-2))',
                  boxShadow: '0 0 24px rgba(255,94,98,0.45)',
                  transition: 'width 1150ms var(--ease-expo)',
                }}
              />
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 700, marginBottom: 8 }}>
              <span>Parallel Execution (Max independent duration)</span>
              <span style={{ color: 'var(--mint-1)' }}>
                <NumberRoll value={parallelTotal} suffix=" min" />
              </span>
            </div>
            <div className="sla-track" style={{ height: 14 }}>
              <div
                className="sla-fill"
                style={{
                  width: racing ? `${parallelWidthPct}%` : '4%',
                  background: 'linear-gradient(90deg, var(--mint-1), var(--mint-2))',
                  boxShadow: '0 0 26px rgba(46,230,166,0.65)',
                  transition: 'width 760ms var(--ease-expo)',
                }}
              />
            </div>
          </div>
        </div>

        <div style={{ fontSize: 12.5, color: 'var(--text-3)' }}>
          Theoretical illustration under stated assumptions. Not a real hospital result.
        </div>
      </SpotlightCard>
    </section>
  );
}

export function RolesSection({ onSelectDemoRole }: { onSelectDemoRole: (username: string) => void }) {
  const [expandedId, setExpandedId] = useState<string>('coordinator');

  return (
    <section className="landing-section">
      <div className="mono" style={{ fontSize: 11.5, color: 'var(--mint-2)', letterSpacing: '0.12em', marginBottom: 10 }}>
        06 / ROLE-SCOPED SURFACES
      </div>
      <h2 className="font-display" style={{ margin: '0 0 28px', fontSize: 'clamp(28px, 3.8vw, 48px)' }}>
        Every team gets only what it needs.
      </h2>

      <div className="roles-row">
        {ROLE_PILLARS.map((r) => {
          const isOpen = expandedId === r.id;
          return (
            <div
              key={r.id}
              className={`role-pillar ${isOpen ? 'expanded' : ''}`}
              onMouseEnter={() => setExpandedId(r.id)}
              onClick={() => setExpandedId(r.id)}
            >
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: `radial-gradient(circle at 30% 18%, ${r.accent}24, transparent 62%)`,
                  pointerEvents: 'none',
                }}
              />
              <div style={{ position: 'relative', zIndex: 1 }}>
                <div className="mono" style={{ fontSize: 11, color: r.accent, fontWeight: 700, textTransform: 'uppercase' }}>
                  {r.role}
                </div>
                <h3 className="font-display" style={{ margin: '10px 0 8px', fontSize: isOpen ? 22 : 16 }}>
                  {r.role}
                </h3>
                {isOpen && (
                  <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-2)', lineHeight: 1.55 }}>
                    {r.tagline}
                  </p>
                )}
              </div>

              {isOpen && (
                <div style={{ position: 'relative', zIndex: 1, display: 'grid', gap: 12 }}>
                  <div style={{ padding: 14, borderRadius: 16, background: 'rgba(255,255,255,0.045)' }}>
                    <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-3)' }}>SIMULATED PREVIEW</div>
                    <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 4 }}>{r.previewTitle}</div>
                    <div className="mono" style={{ fontSize: 11.5, color: r.accent, marginTop: 3 }}>{r.previewLine}</div>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    withArrow
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectDemoRole(r.demoUser);
                    }}
                  >
                    Try {r.role} Demo
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function TrustSection() {
  const { ref, visible } = useInView(0.2, true);

  return (
    <section className="landing-section" ref={ref}>
      <div className="mono" style={{ fontSize: 11.5, color: 'var(--mint-2)', letterSpacing: '0.12em', marginBottom: 10 }}>
        07 / ARCHITECTURE GUARANTEES
      </div>
      <h2 className="font-display" style={{ margin: '0 0 28px', fontSize: 'clamp(28px, 3.8vw, 48px)' }}>
        Built for operational accountability.
      </h2>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 20 }}>
        {TRUST_CARDS.map((card, idx) => (
          <SpotlightCard key={card.title} hoverLift style={{ padding: 26 }}>
            <svg width="42" height="42" viewBox="0 0 42 42" style={{ marginBottom: 14 }} aria-hidden="true">
              <circle cx="21" cy="21" r="19" fill="rgba(46,230,166,0.12)" />
              <path
                d="M12 22 L18.5 28.5 L30.5 14.5"
                fill="none"
                stroke="#2EE6A6"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="40"
                strokeDashoffset={visible ? 0 : 40}
                style={{ transition: `stroke-dashoffset 800ms var(--ease-expo) ${idx * 150}ms` }}
              />
            </svg>
            <h3 className="font-display" style={{ margin: '0 0 10px', fontSize: 19 }}>
              {card.title}
            </h3>
            <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-2)', lineHeight: 1.65 }}>
              {card.body}
            </p>
          </SpotlightCard>
        ))}
      </div>
    </section>
  );
}
