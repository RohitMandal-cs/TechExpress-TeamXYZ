import React from 'react';
import { useInView, usePrefersReducedMotion } from '../../design/motion';

interface RevealTextProps {
  text: string;
  as?: 'h1' | 'h2' | 'h3' | 'p' | 'span';
  className?: string;
  style?: React.CSSProperties;
  highlightTailWords?: number;
  highlightClassName?: string;
  immediate?: boolean;
  staggerMs?: number;
}

export function RevealText({
  text,
  as: Tag = 'h2',
  className = '',
  style,
  highlightTailWords = 0,
  highlightClassName = 'mint-gradient-text',
  immediate = false,
  staggerMs = 55,
}: RevealTextProps) {
  const reduced = usePrefersReducedMotion();
  const { ref, visible } = useInView(0.12, true);
  const shown = immediate || visible || reduced;
  const words = text.split(' ');
  const tailStart = highlightTailWords > 0 ? Math.max(0, words.length - highlightTailWords) : words.length;

  return (
    <Tag ref={ref as React.RefObject<HTMLHeadingElement>} className={className} style={style}>
      {words.map((word, idx) => {
        const isHighlight = idx >= tailStart;
        return (
          <span
            key={`${word}-${idx}`}
            style={{
              display: 'inline-block',
              overflow: 'hidden',
              verticalAlign: 'bottom',
              marginRight: idx < words.length - 1 ? '0.26em' : 0,
              paddingBottom: '0.06em',
            }}
          >
            <span
              className={isHighlight ? highlightClassName : undefined}
              style={{
                display: 'inline-block',
                transform: shown ? 'translate3d(0, 0, 0)' : 'translate3d(0, 105%, 0)',
                opacity: shown ? 1 : 0,
                filter: shown ? 'blur(0px)' : 'blur(10px)',
                transition: reduced
                  ? 'opacity 180ms ease'
                  : `transform 780ms cubic-bezier(0.16, 1, 0.3, 1) ${idx * staggerMs}ms, opacity 620ms ease ${idx * staggerMs}ms, filter 680ms ease ${idx * staggerMs}ms`,
              }}
            >
              {word}
            </span>
          </span>
        );
      })}
    </Tag>
  );
}
