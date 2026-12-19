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

export const FIELD_LABELS = {
  title: 'Title',
  description: 'Description',
  severity: 'Severity',
  status: 'Status',
  assignees: 'Assignees',
  service: 'Service',
  team: 'Team',
  rootCause: 'Root cause',
  resolutionNotes: 'Resolution notes',
};

// A versioned field's value as text. Assignees arrive as a list of names.
export function formatFieldValue(field, value) {
  if (field === 'severity') return SEVERITY_LABELS[value] ?? value;
  if (field === 'status') return STATUS_LABELS[value] ?? value;
  if (field === 'assignees') return value.length > 0 ? value.join(', ') : 'Unassigned';
  return value || '—';
}

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

// "just now", "5 min ago", "2h ago", "3 days ago", then the date after a month.
export function timeAgo(value, now = Date.now()) {
  const age = now - new Date(value).getTime();
  if (age < MINUTE_MS) return 'just now';
  if (age < HOUR_MS) return `${Math.floor(age / MINUTE_MS)} min ago`;
  if (age < DAY_MS) return `${Math.floor(age / HOUR_MS)}h ago`;
  const days = Math.floor(age / DAY_MS);
  if (days === 1) return '1 day ago';
  if (days < 30) return `${days} days ago`;
  return new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' });
}

// "Today", "Yesterday", then the date.
export function formatDay(value, now = new Date()) {
  const date = new Date(value);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === now.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString(undefined, { dateStyle: 'medium' });
}

export const formatTime = (value) => new Date(value).toLocaleTimeString(undefined, { timeStyle: 'short' });

export const formatDate = (value) =>
  value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';
