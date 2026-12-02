import React, { useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { usePrefersReducedMotion } from '../../design/motion';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'violet' | 'text';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'hero';

export interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  withArrow?: boolean;
  pulseRing?: boolean;
  magnetic?: boolean;
}

export function MagneticButton({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  withArrow = false,
  pulseRing = false,
  magnetic = true,
  disabled,
  className = '',
  style,
  children,
  onMouseMove,
  onMouseLeave,
  onMouseDown,
  onMouseUp,
  ...rest
}: MagneticButtonProps) {
  const reduced = usePrefersReducedMotion();
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);

  const isDisabled = Boolean(disabled || loading);

  const handleMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    onMouseMove?.(e);
    if (reduced || !magnetic || isDisabled || variant === 'text') return;
    const rect = btnRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = ((e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)) * 8;
    const dy = ((e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)) * 8;
    setOffset({ x: Math.max(-8, Math.min(8, dx)), y: Math.max(-8, Math.min(8, dy)) });
  };

  const handleLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    onMouseLeave?.(e);
    setHovered(false);
    setPressed(false);
    setOffset({ x: 0, y: 0 });
  };

  const computeTransform = () => {
    if (reduced || isDisabled) return undefined;
    if (variant === 'secondary') {
      return pressed ? 'scale(0.98)' : hovered ? 'translate3d(0, -2px, 0)' : 'translate3d(0, 0, 0)';
    }
    if (variant === 'text') return undefined;
    const scale = pressed ? 0.97 : hovered ? 1.04 : 1;
    return `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`;
  };

  const sizeClass = variant === 'text' ? '' : `op-btn-${size}`;
  const classes = [
    'op-btn',
    `op-btn-${variant}`,
    sizeClass,
    fullWidth ? 'op-btn-full' : '',
    pulseRing ? 'op-btn-pulse-ring' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      ref={btnRef}
      type={rest.type || 'button'}
      disabled={isDisabled}
      className={classes}
      style={{
        ...style,
        transform: computeTransform(),
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      onMouseDown={(e) => {
        setPressed(true);
        onMouseDown?.(e);
      }}
      onMouseUp={(e) => {
        setPressed(false);
        onMouseUp?.(e);
      }}
      {...rest}
    >
      {(variant === 'primary' || variant === 'danger' || variant === 'violet') && (
        <span className="op-btn-shimmer" aria-hidden="true" />
      )}
      {loading ? (
        <span className="op-btn-dots" aria-label="Loading">
          <span />
          <span />
          <span />
        </span>
      ) : (
        <>
          {children}
          {withArrow && (
            <span className="op-btn-arrow" aria-hidden="true">
              <ArrowRight size={size === 'hero' ? 18 : 15} />
            </span>
          )}
        </>
      )}
    </button>
  );
}
