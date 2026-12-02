import { useMemo } from 'react';

export function Aurora() {
  const grainUri = useMemo(() => {
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/></filter><rect width='180' height='180' filter='url(%23n)' opacity='0.85'/></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }, []);

  return (
    <>
      <div className="fx-atmosphere" aria-hidden="true">
        <div className="fx-blob fx-blob-mint" />
        <div className="fx-blob fx-blob-ember" />
        <div className="fx-blob fx-blob-violet" />
        <div className="fx-dot-grid" />
      </div>
      <div
        className="fx-grain"
        aria-hidden="true"
        style={{ backgroundImage: grainUri }}
      />
    </>
  );
}
