import { AlertTriangle, CheckCircle2, Clock, Lock, PauseCircle } from 'lucide-react';

export function SlaBadge({ state }: { state: string }) {
  switch (state) {
    case 'CRITICAL':
      return (
        <span className="badge badge-crit">
          <AlertTriangle size={12} /> CRITICAL SLA
        </span>
      );
    case 'WARNING':
      return (
        <span className="badge badge-warn">
          <Clock size={12} /> SLA WARNING
        </span>
      );
    case 'BLOCKED':
      return (
        <span className="badge badge-block">
          <PauseCircle size={12} /> BLOCKED
        </span>
      );
    case 'COMPLETED':
      return (
        <span className="badge badge-ok">
          <CheckCircle2 size={12} /> CLEARED
        </span>
      );
    case 'CANCELLED':
      return <span className="badge badge-neutral">CANCELLED</span>;
    default:
      return <span className="badge badge-ok">NORMAL</span>;
  }
}

export function EpisodeStatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'READY_TO_LEAVE':
      return (
        <span className="badge badge-ready">
          <CheckCircle2 size={12} /> READY TO LEAVE
        </span>
      );
    case 'BLOCKED':
      return (
        <span className="badge badge-block">
          <PauseCircle size={12} /> BLOCKED
        </span>
      );
    case 'DEPARTED':
      return (
        <span className="badge badge-ok">
          <CheckCircle2 size={12} /> DEPARTED
        </span>
      );
    case 'CANCELLED':
      return <span className="badge badge-neutral">CANCELLED</span>;
    default:
      return <span className="badge badge-warn">CLEARANCE IN PROGRESS</span>;
  }
}

export function TaskStatusPill({
  deptCode,
  status,
  slaState,
}: {
  deptCode: string;
  status: string;
  slaState: string;
}) {
  let cls = 'badge-neutral';
  if (status === 'COMPLETED') cls = 'badge-ok';
  else if (status === 'BLOCKED') cls = 'badge-block';
  else if (slaState === 'CRITICAL') cls = 'badge-crit';
  else if (slaState === 'WARNING') cls = 'badge-warn';
  else if (status === 'IN_PROGRESS') cls = 'badge-ready';

  return (
    <span className={`badge ${cls}`} title={`${deptCode}: ${status} (${slaState})`}>
      {deptCode === 'COORDINATOR' ? 'VERIFY' : deptCode}: {status === 'IN_PROGRESS' ? 'ACTIVE' : status}
    </span>
  );
}

export function RiskBadge({ risk }: { risk: 'LOW' | 'MEDIUM' | 'HIGH' }) {
  if (risk === 'HIGH') {
    return (
      <span className="badge badge-crit">
        <AlertTriangle size={12} /> HIGH RISK
      </span>
    );
  }
  if (risk === 'MEDIUM') {
    return (
      <span className="badge badge-warn">
        <Clock size={12} /> MEDIUM RISK
      </span>
    );
  }
  return <span className="badge badge-ok">LOW RISK</span>;
}

export function DependencyLock({ unmet }: { unmet?: string[] }) {
  if (!unmet || unmet.length === 0) return null;
  return (
    <span className="badge badge-neutral" title={`Waiting on: ${unmet.join(', ')}`}>
      <Lock size={11} /> WAITING ON CLEARANCES
    </span>
  );
}
