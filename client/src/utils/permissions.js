// Mirror of the server policies, used only to hide actions a user cannot
// take. The API checks every request itself, so this is convenience, not
// security. Keep it in step with server/src/policies.

export const TEAM_ROLES = ['manager', 'team_lead', 'sde', 'viewer'];

export const ROLE_LABELS = {
  admin: 'Admin',
  manager: 'Manager',
  team_lead: 'Team Lead',
  sde: 'SDE',
  viewer: 'Viewer',
};

const isAdmin = (user) => user?.globalRole === 'admin';
const isTeamLeader = (role) => role === 'manager' || role === 'team_lead';
const isWorker = (role) => isTeamLeader(role) || role === 'sde';

const sameUser = (ref, userId) => Boolean(ref) && String(ref._id ?? ref) === String(userId);
const isAssignee = (user, incident) =>
  (incident?.assignees ?? []).some((ref) => sameUser(ref, user?._id));
const isCreatorOrAssignee = (user, incident) =>
  sameUser(incident?.createdBy, user?._id) || isAssignee(user, incident);

const leaderOnly = ({ user, role }) => isAdmin(user) || isTeamLeader(role);

// Each rule gets { user, role, incident? } where role is the user's role on
// the team in question (null when they are not a member).
const rules = {
  // teamPolicy
  createTeam: ({ user }) => isAdmin(user),
  manageMembers: leaderOnly,
  assignManagerRole: ({ user }) => isAdmin(user),
  manageUsers: ({ user }) => isAdmin(user),

  // incidentPolicy
  createIncident: ({ user, role }) => isAdmin(user) || isWorker(role),
  editIncident: ({ user, role, incident }) =>
    leaderOnly({ user, role }) || (role === 'sde' && isCreatorOrAssignee(user, incident)),
  assignIncident: leaderOnly,
  changeSeverity: leaderOnly,
  moveToInvestigating: ({ user, role, incident }) =>
    leaderOnly({ user, role }) || (role === 'sde' && isAssignee(user, incident)),
  proposeResolution: ({ user, role, incident }) =>
    leaderOnly({ user, role }) || (role === 'sde' && isAssignee(user, incident)),
  approveResolution: leaderOnly,
  closeOrReopen: leaderOnly,
  revertIncident: leaderOnly,
  deleteIncident: ({ user }) => isAdmin(user),
  comment: ({ user, role }) => isAdmin(user) || isWorker(role),
  escalateIncident: ({ user, role }) => isAdmin(user) || role === 'team_lead' || role === 'sde',
};

export function can(action, context) {
  const rule = rules[action];
  if (!rule) {
    throw new Error(`Unknown permission: ${action}`);
  }
  return Boolean(rule(context));
}
