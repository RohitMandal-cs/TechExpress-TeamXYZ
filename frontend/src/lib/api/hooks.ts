import { useEffect, useState } from 'react';

export function useLiveAgo(syncedAtMs: number | null): string {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (!syncedAtMs) return 'Syncing...';
  const diffSec = Math.max(0, Math.floor((now - syncedAtMs) / 1000));
  if (diffSec < 60) return `Updated ${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  return `Updated ${mins}m ago`;
}

export function useLiveTickMinutes(intervalMs = 15000): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return tick;
}
