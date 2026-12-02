import { useCallback, useEffect, useState } from 'react';

export type RouteMatch =
  | { name: 'landing' }
  | { name: 'login' }
  | { name: 'operations' }
  | { name: 'episode'; episodeId: number }
  | { name: 'admissions' }
  | { name: 'tasks' }
  | { name: 'bottlenecks' }
  | { name: 'analytics' }
  | { name: 'audit' }
  | { name: 'settings' }
  | { name: 'alerts' }
  | { name: 'notfound' };

export function parseRoute(pathname: string): RouteMatch {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/') return { name: 'landing' };
  if (clean === '/login') return { name: 'login' };
  if (clean === '/app' || clean === '/app/operations') return { name: 'operations' };
  if (clean === '/app/admissions') return { name: 'admissions' };
  if (clean === '/app/tasks') return { name: 'tasks' };
  if (clean === '/app/bottlenecks') return { name: 'bottlenecks' };
  if (clean === '/app/analytics') return { name: 'analytics' };
  if (clean === '/app/audit') return { name: 'audit' };
  if (clean === '/app/settings') return { name: 'settings' };
  if (clean === '/app/alerts') return { name: 'alerts' };

  const epMatch = clean.match(/^\/app\/discharges\/(\d+)$/);
  if (epMatch) {
    return { name: 'episode', episodeId: Number(epMatch[1]) };
  }
  return { name: 'notfound' };
}

export function useAppRouter() {
  const [path, setPath] = useState<string>(() => window.location.pathname || '/');
  const [wipeKey, setWipeKey] = useState(0);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname || '/');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((nextPath: string, withWipe = true) => {
    const target = nextPath || '/';
    if (target === window.location.pathname) return;
    if (withWipe) {
      setWipeKey((k) => k + 1);
      window.setTimeout(() => {
        window.history.pushState({}, '', target);
        setPath(target);
        window.scrollTo({ top: 0, behavior: 'auto' });
      }, 220);
    } else {
      window.history.pushState({}, '', target);
      setPath(target);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  return {
    path,
    route: parseRoute(path),
    navigate,
    wipeKey,
  };
}
