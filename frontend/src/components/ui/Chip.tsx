import { AlertTriangle, CheckCircle2, Clock, Lock, PauseCircle, Sparkles } from 'lucide-react';

export function SlaChip({ state }: { state: string }) {
  switch (state) {
    case 'CRITICAL':
      return (
        <span className="op-chip op-chip-critical">
          <span className="op-chip-dot" aria-hidden="true" />
          <AlertTriangle size={11} /> CRITICAL SLA
        </span>
      );
    case 'WARNING':
      return (
        <span className="op-chip op-chip-warning">
          <span className="op-chip-dot" aria-hidden="true" />
          <Clock size={11} /> SLA WARNING
        </span>
      );
    case 'BLOCKED':
      return (
        <span className="op-chip op-chip-blocked">
          <Lock size={11} /> BLOCKED
        </span>
      );
    case 'COMPLETED':
      return (
        <span className="op-chip op-chip-normal">
          <CheckCircle2 size={11} /> CLEARED
        </span>
      );
    case 'CANCELLED':
      return <span className="op-chip op-chip-departed">CANCELLED</span>;
    default:
      return (
        <span className="op-chip op-chip-normal">
          <span className="op-chip-dot" aria-hidden="true" />
          NORMAL
        </span>
      );
  }
}

export function EpisodeStatusChip({ status }: { status: string }) {
  switch (status) {
    case 'READY_TO_LEAVE':
      return (
        <span className="op-chip op-chip-ready">
          <span className="op-chip-dot" aria-hidden="true" />
          <Sparkles size={11} /> READY TO LEAVE
        </span>
      );
    case 'BLOCKED':
      return (
        <span className="op-chip op-chip-blocked">
          <Lock size={11} /> BLOCKED
        </span>
      );
    case 'DEPARTED':
      return (
        <span className="op-chip op-chip-departed">
          <CheckCircle2 size={11} /> DEPARTED
        </span>
      );
    case 'CANCELLED':
      return <span className="op-chip op-chip-muted">CANCELLED</span>;
    default:
      return (
        <span className="op-chip op-chip-warning">
          <span className="op-chip-dot" aria-hidden="true" />
          CLEARANCE ACTIVE
        </span>
      );
  }
}

export function RiskChip({ risk }: { risk: 'LOW' | 'MEDIUM' | 'HIGH' }) {
  if (risk === 'HIGH') {
    return (
      <span className="op-chip op-chip-critical" title="Rule-based operational risk">
        <span className="op-chip-dot" aria-hidden="true" />
        <AlertTriangle size={11} /> Rule-based: HIGH RISK
      </span>
    );
  }
  if (risk === 'MEDIUM') {
    return (
      <span className="op-chip op-chip-warning" title="Rule-based operational risk">
        <span className="op-chip-dot" aria-hidden="true" />
        <Clock size={11} /> Rule-based: MEDIUM RISK
      </span>
    );
  }
  return (
    <span className="op-chip op-chip-normal" title="Rule-based operational risk">
      <span className="op-chip-dot" aria-hidden="true" />
      Rule-based: LOW RISK
    </span>
  );
}

export function DependencyLockChip({ unmet }: { unmet?: string[] }) {
  if (!unmet || unmet.length === 0) return null;
  return (
    <span className="op-chip op-chip-blocked" title={`Waiting on: ${unmet.join(', ')}`}>
      <Lock size={11} /> AWAITING PREREQUISITES
    </span>
  );
}

export function TaskStateIcon({ status, slaState }: { status: string; slaState: string }) {
  if (status === 'COMPLETED') return <CheckCircle2 size={13} color="var(--status-normal)" />;
  if (status === 'BLOCKED') return <Lock size={13} color="var(--status-blocked)" />;
  if (slaState === 'CRITICAL') return <AlertTriangle size={13} color="var(--status-critical)" />;
  if (slaState === 'WARNING') return <Clock size={13} color="var(--status-warning)" />;
  if (status === 'IN_PROGRESS') return <PauseCircle size={13} color="var(--mint-1)" />;
  return <Clock size={13} color="var(--text-3)" />;
}
