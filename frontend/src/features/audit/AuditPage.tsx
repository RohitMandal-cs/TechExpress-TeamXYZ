import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, History, Search } from 'lucide-react';
import { api } from '../../lib/api/adapter';
import { ApiError } from '../../lib/api/client';
import type { GlobalAuditRow, StaffUser } from '../../lib/types';
import { SpotlightCard } from '../../components/fx/SpotlightCard';
import { EmptyState, ErrorState, ForbiddenState } from '../../components/ui/StateViews';
import { QueueSkeleton } from '../../components/ui/Skeleton';

interface AuditPageProps {
  currentUser: StaffUser;
  onBackPermitted: () => void;
}

export function AuditPage({ currentUser, onBackPermitted }: AuditPageProps) {
  const [entries, setEntries] = useState<GlobalAuditRow[]>([]);
  const [sourceNote, setSourceNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [forbidden, setForbidden] = useState<string | null>(null);

  const [actorFilter, setActorFilter] = useState('ALL');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [episodeFilter, setEpisodeFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const loadAudit = async () => {
    setLoading(true);
    setError('');
    setForbidden(null);
    try {
      const res = await api.getAggregatedAuditLogs();
      setEntries(res.entries);
      setSourceNote(res.sourceNote);
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setForbidden(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load audit records');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!['COORDINATOR', 'SUPERVISOR', 'ADMIN'].includes(currentUser.role)) {
      setForbidden('Audit logs are restricted to Coordinator, Supervisor, and Admin roles.');
      setLoading(false);
      return;
    }
    loadAudit();
  }, [currentUser.role]);

  const actors = useMemo(() => ['ALL', ...Array.from(new Set(entries.map((e) => e.actor_username)))], [entries]);
  const actions = useMemo(() => ['ALL', ...Array.from(new Set(entries.map((e) => e.action)))], [entries]);

  const filtered = useMemo(() => {
    const q = episodeFilter.trim().toLowerCase();
    return entries.filter((row) => {
      if (actorFilter !== 'ALL' && row.actor_username !== actorFilter) return false;
      if (actionFilter !== 'ALL' && row.action !== actionFilter) return false;
      if (q && !`${row.episode_code} ${row.patient_code} ${row.detail}`.toLowerCase().includes(q)) return false;
      if (dateFrom && row.created_at.slice(0, 10) < dateFrom) return false;
      return true;
    });
  }, [entries, actorFilter, actionFilter, episodeFilter, dateFrom]);

  if (forbidden) {
    return <ForbiddenState role={currentUser.role} required={forbidden} onBack={onBackPermitted} />;
  }

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <SpotlightCard style={{ padding: 16, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, flex: '1 1 560px' }}>
          <div style={{ position: 'relative', flex: '1 1 200px' }}>
            <Search size={14} color="var(--text-3)" style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)' }} />
            <input
              className="op-input"
              style={{ paddingLeft: 38, paddingTop: 10, paddingBottom: 10 }}
              placeholder="Filter episode, patient code, or detail..."
              value={episodeFilter}
              onChange={(e) => setEpisodeFilter(e.target.value)}
            />
          </div>
          <select className="op-select" style={{ width: 'auto', padding: '10px 14px' }} value={actorFilter} onChange={(e) => setActorFilter(e.target.value)}>
            {actors.map((a) => (
              <option key={a} value={a}>{a === 'ALL' ? 'All Actors' : a}</option>
            ))}
          </select>
          <select className="op-select" style={{ width: 'auto', padding: '10px 14px' }} value={actionFilter} onChange={(e) => setActionFilter(e.target.value)}>
            {actions.map((a) => (
              <option key={a} value={a}>{a === 'ALL' ? 'All Actions' : a}</option>
            ))}
          </select>
          <input
            type="date"
            className="op-input"
            style={{ width: 'auto', padding: '10px 14px' }}
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Filter from date"
          />
        </div>
        <span className="op-chip op-chip-normal">
          <History size={11} /> Read-only · {filtered.length} rows
        </span>
      </SpotlightCard>

      {sourceNote && (
        <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-3)', paddingLeft: 4 }}>
          {sourceNote}
        </div>
      )}

      {error && <ErrorState message={error} onRetry={loadAudit} />}

      {loading && entries.length === 0 ? (
        <QueueSkeleton />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No audit records match these filters"
          description="Try resetting actor, action, or date filters."
          actionLabel="Clear filters"
          onAction={() => {
            setActorFilter('ALL');
            setActionFilter('ALL');
            setEpisodeFilter('');
            setDateFrom('');
          }}
        />
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {filtered.slice(0, 120).map((row) => {
            const open = expandedId === row.id;
            return (
              <SpotlightCard key={row.id} style={{ padding: '14px 18px', cursor: 'pointer' }} onClick={() => setExpandedId(open ? null : row.id)}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: 'var(--mint-1)' }}>
                      {row.action}
                    </span>
                    <span className="mono" style={{ fontSize: 12, color: 'var(--text-2)' }}>
                      {row.episode_code} ({row.patient_code})
                    </span>
                    <span style={{ fontSize: 13 }}>{row.detail}</span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-2)' }}>
                      {row.actor_username} ({row.actor_role})
                    </span>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--text-3)' }}>
                      {row.created_at}
                    </span>
                    {open ? <ChevronUp size={15} color="var(--text-2)" /> : <ChevronDown size={15} color="var(--text-2)" />}
                  </div>
                </div>

                {open && (
                  <div
                    className="mono"
                    style={{
                      marginTop: 12,
                      padding: 12,
                      borderRadius: 14,
                      background: 'rgba(255,255,255,0.04)',
                      fontSize: 12,
                      color: 'var(--text-2)',
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 18,
                    }}
                  >
                    <span>Entity: {row.entity_type} #{row.entity_id}</span>
                    <span>Previous state: {row.previous_state || '—'}</span>
                    <span>New state: {row.new_state || '—'}</span>
                    <span>Reason / Detail: {row.detail || '—'}</span>
                  </div>
                )}
              </SpotlightCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
