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

export const formatDate = (value) =>
  value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';
