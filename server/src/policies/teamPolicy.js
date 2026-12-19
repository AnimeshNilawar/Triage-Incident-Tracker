// Who may do what with teams and their members. Pure functions: they take
// the user and the user's membership on the team (or null) and return a
// boolean, so they are easy to test and to explain.

const isAdmin = (user) => user.globalRole === 'admin';

// Admins are the only global role; they create teams.
const canCreateTeam = (user) => isAdmin(user);

// Admins see every team; everyone else sees the teams they belong to.
const canViewTeam = (user, membership) => isAdmin(user) || Boolean(membership);

// Admins, and the team's own Managers and Team Leads, manage its members.
const canManageMembers = (user, membership) =>
  isAdmin(user) || ['manager', 'team_lead'].includes(membership?.role);

// Managers are assigned to teams by Admins, so only an Admin may grant,
// change or remove the Manager role.
const canAssignRoles = (user, ...roles) => isAdmin(user) || !roles.includes('manager');

// Global roles and account status are for admins, but never their own: that
// way nobody locks themselves out by mistake.
const canManageUsers = (user) => isAdmin(user);

module.exports = { isAdmin, canManageUsers, canCreateTeam, canViewTeam, canManageMembers, canAssignRoles };
