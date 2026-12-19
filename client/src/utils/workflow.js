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
