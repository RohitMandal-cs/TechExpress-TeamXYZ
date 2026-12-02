import React, { useRef, useState } from 'react';
import { usePrefersReducedMotion } from '../../design/motion';

export interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  tilt?: boolean;
  hoverLift?: boolean;
  tone?: 'default' | 'critical' | 'blocked' | 'ready' | 'flash';
}

export function SpotlightCard({
  tilt = false,
  hoverLift = false,
  tone = 'default',
  className = '',
  style,
  children,
  onMouseMove,
  onMouseLeave,
  ...rest
}: SpotlightCardProps) {
  const reduced = usePrefersReducedMotion();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState({ mx: '50%', my: '50%', rx: 0, ry: 0 });

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    onMouseMove?.(e);
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;
    if (tilt && !reduced) {
      const ry = ((px - 50) / 50) * 5;
      const rx = -((py - 50) / 50) * 5;
      setCoords({ mx: `${px}%`, my: `${py}%`, rx, ry });
    } else {
      setCoords((prev) => ({ ...prev, mx: `${px}%`, my: `${py}%` }));
    }
  };

  const handleLeave = (e: React.MouseEvent<HTMLDivElement>) => {
    onMouseLeave?.(e);
    setCoords((prev) => ({ ...prev, rx: 0, ry: 0 }));
  };

  const toneClass =
    tone === 'critical'
      ? 'op-card-critical'
      : tone === 'blocked'
      ? 'op-card-blocked'
      : tone === 'ready'
      ? 'op-card-ready'
      : tone === 'flash'
      ? 'op-card-flash'
      : '';

  const classes = ['op-card', hoverLift ? 'op-card-hover' : '', toneClass, className]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      ref={cardRef}
      className={classes}
      style={
        {
          ...style,
          '--mx': coords.mx,
          '--my': coords.my,
          transform:
            tilt && !reduced && (coords.rx !== 0 || coords.ry !== 0)
              ? `perspective(900px) rotateX(${coords.rx}deg) rotateY(${coords.ry}deg)`
              : style?.transform,
        } as React.CSSProperties
      }
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      {...rest}
    >
      {children}
    </div>
  );
}
