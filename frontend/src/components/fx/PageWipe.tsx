export function PageWipe({ activeKey }: { activeKey: number }) {
  if (activeKey === 0) return null;
  return <div key={activeKey} className="fx-page-wipe active" aria-hidden="true" />;
}
