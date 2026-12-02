import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '../../design/motion';

const NODES = [
  { label: 'Billing', code: 'BILL', color: '#2EE6A6' },
  { label: 'Pharmacy', code: 'PHAR', color: '#B388FF' },
  { label: 'Nursing', code: 'NURS', color: '#5BE3A8' },
  { label: 'Transport', code: 'TRAN', color: '#FFC247' },
  { label: 'Coordinator', code: 'VERF', color: '#7CFFCB' },
];

export function FlowCoreCanvas({ compact = false }: { compact?: boolean }) {
  const reduced = usePrefersReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [phaseLabel, setPhaseLabel] = useState<'ORBITING' | 'CONVERGING' | 'DEPARTED'>('ORBITING');

  useEffect(() => {
    if (reduced) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let visible = true;
    const start = performance.now();

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver((entries) => {
            visible = entries[0]?.isIntersecting ?? true;
          })
        : null;
    if (io) io.observe(canvas);

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(320, rect.width);
      const h = Math.max(320, rect.height);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = (now: number) => {
      raf = window.requestAnimationFrame(draw);
      if (!visible) return;

      const rect = canvas.getBoundingClientRect();
      const w = rect.width || 460;
      const h = rect.height || 460;
      const cx = w / 2 + pointerRef.current.x * 14;
      const cy = h / 2 + pointerRef.current.y * 14;
      const radius = Math.min(w, h) * 0.34;

      const cycleSec = ((now - start) / 1000) % 12;
      const nextPhase = cycleSec > 8.6 ? 'DEPARTED' : cycleSec > 6.2 ? 'CONVERGING' : 'ORBITING';
      setPhaseLabel((prev) => (prev === nextPhase ? prev : nextPhase));

      ctx.clearRect(0, 0, w, h);

      // Ambient central bloom
      const gateBloom = cycleSec > 8.2 && cycleSec < 10.8 ? 0.32 : 0.14;
      const bgGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, radius * 1.45);
      bgGrad.addColorStop(0, `rgba(46, 230, 166, ${gateBloom})`);
      bgGrad.addColorStop(0.5, 'rgba(179, 136, 255, 0.05)');
      bgGrad.addColorStop(1, 'rgba(7, 8, 12, 0)');
      ctx.fillStyle = bgGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Concentric orbital rings
      [1, 0.68].forEach((rMul, idx) => {
        ctx.save();
        ctx.strokeStyle = idx === 0 ? 'rgba(244, 241, 234, 0.08)' : 'rgba(46, 230, 166, 0.14)';
        ctx.lineWidth = 1;
        ctx.setLineDash(idx === 0 ? [4, 8] : [2, 6]);
        ctx.beginPath();
        ctx.ellipse(
          cx,
          cy,
          radius * rMul,
          radius * rMul * (0.86 + pointerRef.current.y * 0.05),
          pointerRef.current.x * 0.08,
          0,
          Math.PI * 2
        );
        ctx.stroke();
        ctx.restore();
      });

      const baseAngle = (now - start) * 0.00022;
      const convergeProgress =
        cycleSec > 6.2 && cycleSec <= 8.6 ? (cycleSec - 6.2) / 2.4 : cycleSec > 8.6 ? 1 : 0;

      // Compute node coordinates
      const nodePoints = NODES.map((node, i) => {
        const angle = baseAngle + (i / NODES.length) * Math.PI * 2 - Math.PI / 2;
        const rx = radius * (1 - convergeProgress * 0.14);
        const ry = radius * 0.86 * (1 - convergeProgress * 0.14);
        const x = cx + Math.cos(angle) * rx;
        const y = cy + Math.sin(angle) * ry;
        const lit = cycleSec >= i * 1.15;
        return { ...node, x, y, lit, angle };
      });

      // Curved beams from each node to central gate
      nodePoints.forEach((pt, idx) => {
        const ctrlX = (pt.x + cx) / 2 + Math.cos(pt.angle + Math.PI / 2) * 26;
        const ctrlY = (pt.y + cy) / 2 + Math.sin(pt.angle + Math.PI / 2) * 26;

        ctx.save();
        ctx.strokeStyle = pt.lit ? `${pt.color}66` : 'rgba(255,255,255,0.08)';
        ctx.lineWidth = pt.lit ? 1.8 : 1;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.quadraticCurveTo(ctrlX, ctrlY, cx, cy);
        ctx.stroke();

        // Traveling pulse packet
        if (pt.lit) {
          const t = ((cycleSec * 0.55 + idx * 0.18) % 1);
          const inv = 1 - t;
          const px = inv * inv * pt.x + 2 * inv * t * ctrlX + t * t * cx;
          const py = inv * inv * pt.y + 2 * inv * t * ctrlY + t * t * cy;
          ctx.fillStyle = pt.color;
          ctx.shadowColor = pt.color;
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.arc(px, py, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      });

      // Central gate ring + bloom
      const gateOpen = cycleSec >= 8.4 && cycleSec <= 11.2;
      const gateScale = gateOpen ? 1 + Math.sin(((cycleSec - 8.4) / 2.8) * Math.PI) * 0.16 : 1;
      const gateR = (compact ? 42 : 52) * gateScale;

      ctx.save();
      ctx.fillStyle = 'rgba(13, 15, 22, 0.92)';
      ctx.shadowColor = gateOpen ? '#7CFFCB' : '#2EE6A6';
      ctx.shadowBlur = gateOpen ? 36 : 18;
      ctx.beginPath();
      ctx.arc(cx, cy, gateR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = gateOpen ? '#7CFFCB' : 'rgba(46, 230, 166, 0.45)';
      ctx.lineWidth = gateOpen ? 2.6 : 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, gateR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = gateOpen ? '#7CFFCB' : '#A9A6B3';
      ctx.font = '600 9px "JetBrains Mono", monospace';
      ctx.fillText(gateOpen ? 'GATE OPEN' : 'FLOW GATE', cx, cy - 10);

      ctx.fillStyle = '#F4F1EA';
      ctx.font = `700 ${compact ? 11 : 13}px "Unbounded", sans-serif`;
      ctx.fillText(gateOpen ? 'DEPARTED' : '5 NODES', cx, cy + 8);
      ctx.restore();

      // Draw 5 department nodes
      nodePoints.forEach((pt) => {
        ctx.save();
        const nodeR = compact ? 16 : 20;
        if (pt.lit) {
          ctx.shadowColor = pt.color;
          ctx.shadowBlur = 22;
        }
        ctx.fillStyle = pt.lit ? '#151824' : 'rgba(21, 24, 36, 0.72)';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, nodeR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = pt.lit ? pt.color : 'rgba(255,255,255,0.14)';
        ctx.lineWidth = pt.lit ? 2 : 1;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, nodeR, 0, Math.PI * 2);
        ctx.stroke();

        // Dot inside node
        ctx.fillStyle = pt.lit ? pt.color : '#6B6978';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
        ctx.fill();

        // Label pill below node
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(13, 15, 22, 0.88)';
        const labelW = pt.label.length * 6.5 + 16;
        const lx = pt.x - labelW / 2;
        const ly = pt.y + nodeR + 6;
        ctx.beginPath();
        ctx.roundRect(lx, ly, labelW, 20, 10);
        ctx.fill();

        ctx.fillStyle = pt.lit ? '#F4F1EA' : '#A9A6B3';
        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pt.label, pt.x, ly + 10);
        ctx.restore();
      });
    };

    raf = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      if (io) io.disconnect();
    };
  }, [reduced, compact]);

  if (reduced) {
    return (
      <div
        className="op-card"
        style={{
          padding: 28,
          aspectRatio: '1 / 1',
          maxWidth: compact ? 360 : 480,
          margin: '0 auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <svg viewBox="0 0 360 360" width="100%" height="100%" aria-label="Flow Core diagram">
          <circle cx="180" cy="180" r="122" fill="none" stroke="rgba(46,230,166,0.22)" strokeDasharray="5 6" />
          <circle cx="180" cy="180" r="52" fill="#151824" stroke="#2EE6A6" strokeWidth="2" />
          <text x="180" y="176" textAnchor="middle" fill="#7CFFCB" fontSize="10" fontFamily="JetBrains Mono">FLOW GATE</text>
          <text x="180" y="194" textAnchor="middle" fill="#F4F1EA" fontSize="13" fontWeight="700" fontFamily="Unbounded">DEPARTED</text>
          {NODES.map((n, i) => {
            const a = (i / NODES.length) * Math.PI * 2 - Math.PI / 2;
            const x = 180 + Math.cos(a) * 122;
            const y = 180 + Math.sin(a) * 122;
            return (
              <g key={n.code}>
                <line x1={x} y1={y} x2="180" y2="180" stroke={n.color} strokeOpacity="0.4" strokeWidth="1.5" />
                <circle cx={x} cy={y} r="18" fill="#151824" stroke={n.color} strokeWidth="2" />
                <text x={x} y={y + 32} textAnchor="middle" fill="#F4F1EA" fontSize="10" fontFamily="JetBrains Mono">{n.label}</text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  return (
    <div
      className="op-card"
      style={{
        position: 'relative',
        width: '100%',
        maxWidth: compact ? 380 : 510,
        aspectRatio: '1 / 1',
        margin: '0 auto',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      onMouseMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        pointerRef.current = {
          x: ((e.clientX - rect.left) / rect.width - 0.5) * 2,
          y: ((e.clientY - rect.top) / rect.height - 0.5) * 2,
        };
      }}
      onMouseLeave={() => {
        pointerRef.current = { x: 0, y: 0 };
      }}
    >
      <canvas
        ref={canvasRef}
        style={{ width: '100%', height: '100%', display: 'block' }}
        aria-label="Interactive Orbiting Flow Core visualization showing Billing, Pharmacy, Nursing, Transport, and Coordinator converging into physical departure"
      />
      <div
        className="mono"
        style={{
          position: 'absolute',
          top: 16,
          right: 18,
          fontSize: 10,
          letterSpacing: '0.08em',
          padding: '4px 10px',
          borderRadius: 9999,
          background: 'rgba(255,255,255,0.05)',
          color: phaseLabel === 'DEPARTED' ? 'var(--mint-1)' : 'var(--text-2)',
        }}
      >
        FLOW CORE · {phaseLabel}
      </div>
    </div>
  );
}
