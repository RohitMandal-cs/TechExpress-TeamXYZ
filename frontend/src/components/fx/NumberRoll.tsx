import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '../../design/motion';

interface NumberRollProps {
  value: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  duration?: number;
  className?: string;
}

export function NumberRoll({
  value,
  decimals = 0,
  suffix = '',
  prefix = '',
  duration = 650,
  className = '',
}: NumberRollProps) {
  const reduced = usePrefersReducedMotion();
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);

  useEffect(() => {
    if (reduced) {
      setDisplay(value);
      fromRef.current = value;
      return;
    }

    const startVal = fromRef.current;
    const diff = value - startVal;
    if (Math.abs(diff) < 0.001) {
      setDisplay(value);
      return;
    }

    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const elapsed = now - t0;
      const t = Math.min(1, elapsed / duration);
      // expo-out curve
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      const next = startVal + diff * eased;
      setDisplay(next);
      if (t < 1) {
        raf = window.requestAnimationFrame(step);
      } else {
        fromRef.current = value;
      }
    };
    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, [value, duration, reduced]);

  const formatted = decimals > 0 ? display.toFixed(decimals) : Math.round(display).toString();
  return (
    <span className={`mono tabular ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
