import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';

interface LandingNavProps {
  onLogin: () => void;
  onLaunchDemo: () => void;
}

const LINKS = [
  { id: 'problem', label: 'Problem' },
  { id: 'workflow', label: 'Workflow' },
  { id: 'intelligence', label: 'Intelligence' },
  { id: 'automation', label: 'Automation' },
  { id: 'simulation', label: 'Simulation' },
];

export function LandingNav({ onLogin, onLaunchDemo }: LandingNavProps) {
  const [hidden, setHidden] = useState(false);
  const [activeId, setActiveId] = useState('problem');

  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y > 160 && y > lastY + 8) {
        setHidden(true);
      } else if (y < lastY - 6 || y < 100) {
        setHidden(false);
      }
      lastY = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const scrollTo = (id: string) => {
    setActiveId(id);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className={`landing-nav-wrap ${hidden ? 'hidden-nav' : ''}`}>
      <nav className="landing-nav-pill" aria-label="Primary landing navigation">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            textDecoration: 'none',
            color: 'var(--text-1)',
          }}
        >
          <svg width="30" height="22" viewBox="0 0 36 24" aria-hidden="true">
            <path
              d="M2 13 H9 L13 4 L18 20 L23 9 L27 13 H34"
              fill="none"
              stroke="url(#pulseNavGrad)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="72"
              strokeDashoffset="72"
              style={{ animation: 'drawStroke 1.4s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}
            />
            <defs>
              <linearGradient id="pulseNavGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#7CFFCB" />
                <stop offset="100%" stopColor="#2EE6A6" />
              </linearGradient>
            </defs>
          </svg>
          <span className="font-display" style={{ fontSize: 15, fontWeight: 700 }}>
            Discharge<span style={{ color: 'var(--mint-2)' }}>Flow</span>
          </span>
        </a>

        <div className="landing-nav-links">
          {LINKS.map((link) => (
            <button
              key={link.id}
              type="button"
              className={`landing-nav-link ${activeId === link.id ? 'active' : ''}`}
              onClick={() => scrollTo(link.id)}
            >
              {link.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Button variant="secondary" size="sm" onClick={onLogin}>
            Staff Login
          </Button>
          <Button variant="primary" size="sm" withArrow onClick={onLaunchDemo}>
            Launch Demo
          </Button>
        </div>
      </nav>
    </div>
  );
}
