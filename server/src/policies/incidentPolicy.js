// Every row of the permissions matrix for incidents, in one place. Each rule
// takes the user, their membership on the incident's team (null when they
// have none) and, where it matters, the incident. Controllers and services
// never check roles themselves.
const Team = require('../models/Team');
const Membership = require('../models/Membership');

const isAdmin = (user) => user.globalRole === 'admin';
const isTeamLeader = (membership) => ['manager', 'team_lead'].includes(membership?.role);
const isSde = (membership) => membership?.role === 'sde';
const isWorker = (membership) => ['manager', 'team_lead', 'sde'].includes(membership?.role);

const sameUser = (ref, userId) => Boolean(ref) && String(ref._id ?? ref) === String(userId);
const isAssignee = (user, incident) =>
  (incident.assignees ?? []).some((ref) => sameUser(ref, user._id));
const isCreatorOrAssignee = (user, incident) =>
  sameUser(incident.createdBy, user._id) || isAssignee(user, incident);

const leaderOnly = (user, membership) => isAdmin(user) || isTeamLeader(membership);

const canView = (user, membership) => isAdmin(user) || Boolean(membership);
const canCreate = (user, membership) => isAdmin(user) || isWorker(membership);
const canEdit = (user, membership, incident) =>
  leaderOnly(user, membership) || (isSde(membership) && isCreatorOrAssignee(user, incident));
const canAssign = leaderOnly;
const canChangeSeverity = leaderOnly;
const canMoveToInvestigating = (user, membership, incident) =>
  leaderOnly(user, membership) || (isSde(membership) && isAssignee(user, incident));
const canProposeResolution = canMoveToInvestigating;
const canApproveResolution = leaderOnly;
const canCloseOrReopen = leaderOnly;
const canRevert = leaderOnly;
const canDelete = (user) => isAdmin(user);
const canComment = (user, membership) => isAdmin(user) || isWorker(membership);

// Escalating asks a Manager for help, so it is for the people below them.
const canEscalate = (user, membership) =>
  isAdmin(user) || ['team_lead', 'sde'].includes(membership?.role);

// Who may be assigned an incident: an active member of its team who works
// incidents (Viewers are read-only).
const canBeAssigned = (membership) => isWorker(membership);

// Ids of the teams whose incidents the user may see. Every list and
// dashboard query starts from this, so scoping happens on the server.
async function getAccessibleTeamIds(user) {
  if (isAdmin(user)) {
    return Team.distinct('_id');
  }
  return Membership.distinct('team', { user: user._id });
}

module.exports = {
  canView,
  canCreate,
  canEdit,
  canAssign,
  canChangeSeverity,
  canMoveToInvestigating,
  canProposeResolution,
  canApproveResolution,
  canCloseOrReopen,
  canRevert,
  canDelete,
  canComment,
  canEscalate,
  canBeAssigned,
  getAccessibleTeamIds,
};
