import { useEffect, useState } from 'react';
import { usePrefersReducedMotion } from '../../design/motion';

export function Cursor() {
  const reduced = usePrefersReducedMotion();
  const [enabled, setEnabled] = useState(false);
  const [pos, setPos] = useState({ x: -100, y: -100 });
  const [mode, setMode] = useState<'default' | 'hover' | 'row'>('default');

  useEffect(() => {
    if (reduced || typeof window === 'undefined' || !window.matchMedia) return;
    const finePointer = window.matchMedia('(pointer: fine)').matches;
    if (!finePointer) return;
    setEnabled(true);

    let targetX = -100;
    let targetY = -100;
    let curX = -100;
    let curY = -100;
    let raf = 0;

    const tick = () => {
      curX += (targetX - curX) * 0.22;
      curY += (targetY - curY) * 0.22;
      setPos({ x: curX, y: curY });
      raf = window.requestAnimationFrame(tick);
    };

    const onMove = (e: MouseEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      const target = e.target as HTMLElement | null;
      if (!target) {
        setMode('default');
        return;
      }
      if (target.closest('[data-cursor="row"]')) {
        setMode('row');
      } else if (target.closest('button, a, [role="button"], input, select')) {
        setMode('hover');
      } else {
        setMode('default');
      }
    };

    const onLeave = () => {
      targetX = -120;
      targetY = -120;
    };

    raf = window.requestAnimationFrame(tick);
    window.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [reduced]);

  if (!enabled) return null;

  const cls =
    mode === 'row'
      ? 'fx-cursor-glow row-open'
      : mode === 'hover'
      ? 'fx-cursor-glow hovering'
      : 'fx-cursor-glow';

  return (
    <div
      className={cls}
      aria-hidden="true"
      style={{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
      }}
    >
      {mode === 'row' && <span className="fx-cursor-label">Open</span>}
    </div>
  );
}
