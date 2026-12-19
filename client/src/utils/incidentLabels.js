export const SEVERITIES = ['low', 'medium', 'high', 'critical'];
export const STATUSES = ['open', 'investigating', 'resolution_proposed', 'resolved', 'closed'];

export const SEVERITY_LABELS = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
};

export const STATUS_LABELS = {
  open: 'Open',
  investigating: 'Investigating',
  resolution_proposed: 'Resolution proposed',
  resolved: 'Resolved',
  closed: 'Closed',
};

export const formatDate = (value) =>
  value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';
