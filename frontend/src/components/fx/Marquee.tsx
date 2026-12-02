import { useEffect, useState } from 'react';

interface MarqueeProps {
  items: string[];
}

export function Marquee({ items }: MarqueeProps) {
  const [reverse, setReverse] = useState(false);

  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const curY = window.scrollY;
      if (Math.abs(curY - lastY) > 4) {
        setReverse(curY < lastY);
        lastY = curY;
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const repeated = [...items, ...items, ...items, ...items];

  return (
    <div className="marquee-band" aria-label="Operational capabilities">
      <div className={`marquee-track ${reverse ? 'reverse' : ''}`}>
        {repeated.map((label, idx) => (
          <span className="marquee-item" key={`${label}-${idx}`}>
            <span>{label}</span>
            <span className="marquee-star" aria-hidden="true">
              ✦
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
