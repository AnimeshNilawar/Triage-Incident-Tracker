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

// Each rule gets { user, role } where role is the user's role on the team in
// question (null when they are not a member).
const rules = {
  // teamPolicy.canCreateTeam
  createTeam: ({ user }) => isAdmin(user),
  // teamPolicy.canManageMembers
  manageMembers: ({ user, role }) => isAdmin(user) || isTeamLeader(role),
  // teamPolicy.canAssignRoles with 'manager'
  assignManagerRole: ({ user }) => isAdmin(user),
  manageUsers: ({ user }) => isAdmin(user),
};

export function can(action, context) {
  const rule = rules[action];
  if (!rule) {
    throw new Error(`Unknown permission: ${action}`);
  }
  return Boolean(rule(context));
}
