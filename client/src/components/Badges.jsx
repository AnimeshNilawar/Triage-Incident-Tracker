import { SEVERITY_LABELS, STATUS_LABELS } from '../utils/incidentLabels';

// Once an incident is dealt with, its severity no longer needs to stand out.
export function SeverityBadge({ severity, status }) {
  const settled = status === 'resolved' || status === 'closed';
  return <span className={settled ? 'badge muted' : `badge severity-${severity}`}>{SEVERITY_LABELS[severity] ?? severity}</span>;
}

export function StatusBadge({ status }) {
  return <span className={`badge status-${status}`}>{STATUS_LABELS[status] ?? status}</span>;
}
