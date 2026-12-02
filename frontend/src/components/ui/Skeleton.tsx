export function Skeleton({
  height = 18,
  width = '100%',
  radius = 14,
}: {
  height?: number;
  width?: string | number;
  radius?: number;
}) {
  return <div className="op-skeleton" style={{ height, width, borderRadius: radius }} aria-hidden="true" />;
}

export function QueueSkeleton() {
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {[0, 1, 2].map((idx) => (
        <div key={idx} className="op-card" style={{ padding: 22, display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <Skeleton height={22} width="32%" />
            <Skeleton height={24} width={130} radius={9999} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
            {[0, 1, 2, 3, 4].map((c) => (
              <Skeleton key={c} height={44} radius={16} />
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <Skeleton height={16} width="54%" />
            <Skeleton height={38} width={140} radius={9999} />
          </div>
        </div>
      ))}
    </div>
  );
}
