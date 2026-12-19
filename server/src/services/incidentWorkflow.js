const policy = require('../policies/incidentPolicy');

// Every allowed status move, in one table. Anything not listed is refused.
// `allowed` is the policy rule, and `alsoSet` the unversioned fields the
// move changes.
const TRANSITIONS = {
  investigate: {
    from: ['open'],
    to: 'investigating',
    allowed: policy.canMoveToInvestigating,
    refusal: 'Only assigned SDEs, team leads, managers and admins can start investigating',
  },
  propose: {
    from: ['investigating'],
    to: 'resolution_proposed',
    allowed: policy.canProposeResolution,
    refusal: 'Only assigned SDEs, team leads, managers and admins can propose a resolution',
  },
  approve: {
    from: ['resolution_proposed'],
    to: 'resolved',
    allowed: policy.canApproveResolution,
    refusal: 'Only admins, managers and team leads can approve a resolution',
    alsoSet: (user) => ({ resolvedAt: new Date(), resolvedBy: user._id }),
  },
  reject: {
    from: ['resolution_proposed'],
    to: 'investigating',
    allowed: policy.canApproveResolution,
    refusal: 'Only admins, managers and team leads can reject a resolution',
  },
  close: {
    from: ['resolved'],
    to: 'closed',
    allowed: policy.canCloseOrReopen,
    refusal: 'Only admins, managers and team leads can close an incident',
  },
  reopen: {
    from: ['resolved', 'closed'],
    to: 'open',
    allowed: policy.canCloseOrReopen,
    refusal: 'Only admins, managers and team leads can reopen an incident',
    alsoSet: () => ({ resolvedAt: null, resolvedBy: null }),
  },
};

// Still needs work, for dashboards and escalation.
const UNRESOLVED_STATUSES = ['open', 'investigating', 'resolution_proposed'];

const STATUS_LABELS = {
  open: 'Open',
  investigating: 'Investigating',
  resolution_proposed: 'Resolution proposed',
  resolved: 'Resolved',
  closed: 'Closed',
};

module.exports = { TRANSITIONS, UNRESOLVED_STATUSES, STATUS_LABELS };
