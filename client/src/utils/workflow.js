import { can } from './permissions';

// The status moves, mirroring server/src/services/incidentWorkflow.js. `path`
// is the API endpoint. Actions with `fields` open a dialog first.
const ACTIONS = [
  {
    path: 'investigate',
    label: 'Start investigating',
    from: ['open'],
    permission: 'moveToInvestigating',
    done: 'Investigation started',
  },
  {
    path: 'propose-resolution',
    label: 'Propose resolution',
    from: ['investigating'],
    permission: 'proposeResolution',
    done: 'Resolution proposed',
    fields: [
      { name: 'rootCause', label: 'Root cause', markdown: true, max: 5000, required: 'Root cause is required' },
      { name: 'resolutionNotes', label: 'Resolution notes (optional)', markdown: true, max: 5000 },
    ],
  },
  {
    path: 'approve-resolution',
    label: 'Approve resolution',
    from: ['resolution_proposed'],
    permission: 'approveResolution',
    done: 'Resolution approved',
  },
  {
    path: 'reject-resolution',
    label: 'Reject',
    title: 'Reject resolution',
    secondary: true,
    from: ['resolution_proposed'],
    permission: 'approveResolution',
    done: 'Resolution rejected',
    fields: [{ name: 'reason', label: 'Reason', max: 500, required: 'Give a reason' }],
  },
  {
    path: 'close',
    label: 'Close incident',
    from: ['resolved'],
    permission: 'closeOrReopen',
    done: 'Incident closed',
  },
  {
    path: 'reopen',
    label: 'Reopen',
    title: 'Reopen incident',
    secondary: true,
    from: ['resolved', 'closed'],
    permission: 'closeOrReopen',
    done: 'Incident reopened',
    fields: [{ name: 'reason', label: 'Reason (optional)', max: 500 }],
  },
];

// The moves this user can make on this incident now. `context` is the same
// { user, role, incident } that can() takes.
export const availableActions = (context) =>
  ACTIONS.filter(
    (action) => action.from.includes(context.incident.status) && can(action.permission, context)
  );

// "you", "Neha and Sana", "4 people"
function nameAssignees(assignees, user) {
  if (assignees.length > 2) return `${assignees.length} people`;
  return assignees.map((a) => (a._id === user?._id ? 'you' : a.name)).join(' and ');
}

// One sentence on where the incident stands and who has to act.
export function describeNextStep({ user, incident }) {
  const who = nameAssignees(incident.assignees, user);
  switch (incident.status) {
    case 'open':
      return who ? `Waiting for ${who} to start investigating.` : 'Nobody is assigned yet.';
    case 'investigating':
      return who ? `Being investigated by ${who}.` : 'Being investigated, but nobody is assigned.';
    case 'resolution_proposed':
      return 'A team lead or manager needs to approve the proposed resolution.';
    case 'resolved':
      return 'Fixed. A team lead or manager can close it.';
    default:
      return 'Closed. Nothing left to do.';
  }
}
