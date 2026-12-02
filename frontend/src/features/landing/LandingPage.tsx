import { Suspense, lazy } from 'react';
import { RevealText } from '../../components/fx/RevealText';
import { Marquee } from '../../components/fx/Marquee';
import { Button } from '../../components/ui/Button';
import { useInView } from '../../design/motion';
import { MARQUEE_ITEMS } from '../../marketing/landingData';
import { LandingNav } from './LandingNav';
import { ProblemSection, WorkflowSection } from './ProblemAndWorkflow';
import { AutomationSection, IntelligenceSection } from './IntelligenceAndAutomation';
import { RolesSection, SimulationSection, TrustSection } from './SimulationRolesAndTrust';

const FlowCoreCanvas = lazy(() =>
  import('./FlowCoreCanvas').then((m) => ({ default: m.FlowCoreCanvas }))
);

interface LandingPageProps {
  onGoLogin: (presetUsername?: string) => void;
}

export function LandingPage({ onGoLogin }: LandingPageProps) {
  const { ref: footerRef, visible: footerVisible } = useInView(0.2, true);

  return (
    <div id="top" className="landing-root">
      <LandingNav onLogin={() => onGoLogin()} onLaunchDemo={() => onGoLogin('coord1')} />

      {/* 6.2 HERO */}
      <section className="hero-section">
        <div>
          <span className="op-chip op-chip-normal" style={{ marginBottom: 14 }}>
            <span className="op-chip-dot" aria-hidden="true" />
            Synthetic demo • Discharge coordination
          </span>

          <RevealText
            as="h1"
            immediate
            text="Medically ready. Operationally stuck. Not anymore."
            highlightTailWords={2}
            className="hero-headline"
          />

          <p
            style={{
              margin: '0 0 30px',
              maxWidth: 540,
              fontSize: 17.5,
              lineHeight: 1.6,
              color: 'var(--text-2)',
            }}
          >
            One shared view of every pending clearance, owner, delay and next action.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
            <Button
              variant="primary"
              size="hero"
              withArrow
              onClick={() => onGoLogin('coord1')}
            >
              Launch live demo
            </Button>
            <Button
              variant="secondary"
              size="lg"
              onClick={() => document.getElementById('workflow')?.scrollIntoView({ behavior: 'smooth' })}
            >
              Watch the workflow
            </Button>
          </div>
        </div>

        <div style={{ animation: 'riseFade 950ms cubic-bezier(0.16, 1, 0.3, 1)' }}>
          <Suspense
            fallback={
              <div className="op-card" style={{ aspectRatio: '1 / 1', maxWidth: 480, margin: '0 auto' }} />
            }
          >
            <FlowCoreCanvas />
          </Suspense>
        </div>

        <div className="scroll-cue" aria-hidden="true">
          <div className="scroll-mouse">
            <div className="scroll-mouse-dot" />
          </div>
          <span>Scroll</span>
        </div>
      </section>

      {/* 6.3 MARQUEE */}
      <Marquee items={MARQUEE_ITEMS} />

      {/* 6.4 PROBLEM */}
      <ProblemSection />

      {/* 6.5 WORKFLOW */}
      <WorkflowSection />

      {/* 6.6 INTELLIGENCE BENTO */}
      <IntelligenceSection />

      {/* 6.7 AUTOMATION */}
      <AutomationSection />

      {/* 6.8 SIMULATION */}
      <SimulationSection />

      {/* 6.9 ROLES */}
      <RolesSection onSelectDemoRole={(u) => onGoLogin(u)} />

      {/* 6.10 TRUST */}
      <TrustSection />

      {/* 6.11 FINAL CTA */}
      <section
        style={{
          minHeight: '82vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          padding: '80px 28px',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            width: 'min(760px, 90vw)',
            height: 440,
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(46,230,166,0.22) 0%, rgba(124,255,203,0.06) 50%, transparent 74%)',
            filter: 'blur(70px)',
            pointerEvents: 'none',
          }}
        />
        <div style={{ position: 'relative', zIndex: 1, maxWidth: 820 }}>
          <RevealText
            as="h2"
            text="Enter the operations center."
            highlightTailWords={2}
            className="font-display"
            style={{ fontSize: 'clamp(40px, 6vw, 84px)', lineHeight: 1.02, margin: '0 0 32px' }}
          />
          <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 16 }}>
            <Button
              variant="primary"
              size="hero"
              withArrow
              pulseRing
              onClick={() => onGoLogin('coord1')}
            >
              Launch live demo
            </Button>
            <Button variant="secondary" size="hero" onClick={() => onGoLogin()}>
              Staff login
            </Button>
          </div>
        </div>
      </section>

      {/* 6.12 FOOTER */}
      <footer
        ref={footerRef}
        style={{
          maxWidth: 1280,
          margin: '0 auto',
          padding: '48px 28px 28px',
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: 24,
            marginBottom: 32,
          }}
        >
          {[
            { heading: 'Product', items: ['Problem', 'Workflow', 'Intelligence', 'Simulation'] },
            { heading: 'Roles', items: ['Doctor', 'Coordinator', 'Department Staff', 'Supervisor'] },
            { heading: 'Technology', items: ['FastAPI Engine', 'SQLite Transactions', 'Deterministic SLA', 'Audit Trail'] },
            { heading: 'Project', items: ['Synthetic Demo Data', 'WardLine Engine', 'Non-clinical Scope', 'Staff Login'] },
          ].map((col) => (
            <div key={col.heading}>
              <div className="mono" style={{ fontSize: 11, color: 'var(--mint-2)', marginBottom: 12, letterSpacing: '0.08em' }}>
                {col.heading.toUpperCase()}
              </div>
              <div style={{ display: 'grid', gap: 8, fontSize: 13.5, color: 'var(--text-2)' }}>
                {col.items.map((item) => (
                  <span key={item}>{item}</span>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div
          className="op-card"
          style={{
            padding: '14px 20px',
            borderRadius: 9999,
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            fontSize: 12,
            color: 'var(--text-2)',
          }}
        >
          <span className="mono">Hackathon MVP • Synthetic demo data • Not for clinical use</span>
          <span className="mono" style={{ color: 'var(--mint-1)' }}>DischargeFlow × WardLine</span>
        </div>

        <div
          aria-hidden="true"
          className="font-display"
          style={{
            marginTop: 28,
            textAlign: 'center',
            fontSize: 'clamp(42px, 11vw, 152px)',
            fontWeight: 800,
            lineHeight: 0.9,
            letterSpacing: '-0.05em',
            color: 'rgba(244, 241, 234, 0.04)',
            transform: footerVisible ? 'translateY(0)' : 'translateY(28px)',
            opacity: footerVisible ? 1 : 0,
            transition: 'all 900ms var(--ease-expo)',
            userSelect: 'none',
          }}
        >
          DischargeFlow
        </div>
      </footer>
    </div>
  );
}
