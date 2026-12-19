import { SEVERITY_LABELS, STATUS_LABELS } from '../utils/incidentLabels';

export function SeverityBadge({ severity }) {
  return <span className={`badge severity-${severity}`}>{SEVERITY_LABELS[severity] ?? severity}</span>;
}

export function StatusBadge({ status }) {
  return <span className={`badge status-${status}`}>{STATUS_LABELS[status] ?? status}</span>;
}
