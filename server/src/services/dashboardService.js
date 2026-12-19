const Incident = require('../models/Incident');
const Membership = require('../models/Membership');
const Team = require('../models/Team');
const User = require('../models/User');
const ActivityLog = require('../models/ActivityLog');
const activityService = require('./activityService');
const { UNRESOLVED_STATUSES } = require('./incidentWorkflow');
const { isAdmin } = require('../policies/teamPolicy');
const { getAccessibleTeamIds } = require('../policies/incidentPolicy');
const { NotFoundError } = require('../utils/AppError');

const LIST_SIZE = 10;
const OLDEST_SIZE = 5;
const TREND_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

// Which role's widgets to show, and for which teams:
//   no team     the whole platform for an Admin, else the user's first team
//   'managed'   every team the user is a Manager of
//   a team id   that team, in the user's role on it (Admins need no
//               membership, and then see it as its Manager would)
async function resolveView(user, team) {
  if (isAdmin(user) && !team) {
    return { role: 'admin', teamIds: await getAccessibleTeamIds(user) };
  }
  const memberships = await Membership.find({ user: user._id }).sort({ joinedAt: 1 }).lean();

  if (team === 'managed') {
    const managed = memberships.filter((m) => m.role === 'manager');
    if (managed.length === 0) throw new NotFoundError('You do not manage any team');
    return { role: 'manager', teamIds: managed.map((m) => m.team) };
  }
  if (!team) {
    const [first] = memberships;
    return first ? { role: first.role, teamIds: [first.team] } : { role: null, teamIds: [] };
  }

  const membership = memberships.find((m) => m.team.equals(team));
  if (membership) return { role: membership.role, teamIds: [membership.team] };
  const found = isAdmin(user) ? await Team.findById(team) : null;
  if (!found) throw new NotFoundError('Team not found');
  return { role: 'manager', teamIds: [found._id] };
}

// Every query below starts from the teams the view covers.
const inTeams = (teamIds) => ({ team: { $in: teamIds } });
const unresolvedIn = (teamIds) => ({ ...inTeams(teamIds), status: { $in: UNRESOLVED_STATUSES } });

const LIST_FIELDS = 'title severity status team assignees createdAt resolvedAt escalatedTo escalatedAt';

function listIncidents(filter, sort, limit = LIST_SIZE) {
  return Incident.find(filter)
    .select(LIST_FIELDS)
    .sort(sort)
    .limit(limit)
    .populate([
      { path: 'team', select: 'name' },
      { path: 'assignees', select: 'name' },
      { path: 'escalatedTo', select: 'name' },
    ]);
}

// { high: 3, low: 1, ... } with a zero for every value that has no incidents.
async function countBy(field, values, filter) {
  const rows = await Incident.aggregate([
    { $match: filter },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
  ]);
  const counts = new Map(rows.map((r) => [r._id, r.count]));
  return values.map((value) => ({ value, count: counts.get(value) ?? 0 }));
}

async function countByTeam(teamIds) {
  const [teams, rows] = await Promise.all([
    Team.find({ _id: { $in: teamIds } }).select('name').sort({ name: 1 }).lean(),
    Incident.aggregate([
      { $match: inTeams(teamIds) },
      { $group: { _id: '$team', count: { $sum: 1 } } },
    ]),
  ]);
  const counts = new Map(rows.map((r) => [r._id.toString(), r.count]));
  return teams.map((t) => ({ team: t, count: counts.get(t._id.toString()) ?? 0 }));
}

// Mean hours from creation to approval, per team. Null when a team has
// resolved nothing yet.
async function meanTimeToResolve(teamIds) {
  const [teams, rows] = await Promise.all([
    Team.find({ _id: { $in: teamIds } }).select('name').sort({ name: 1 }).lean(),
    Incident.aggregate([
      { $match: { ...inTeams(teamIds), resolvedAt: { $ne: null } } },
      { $project: { team: 1, duration: { $subtract: ['$resolvedAt', '$createdAt'] } } },
      { $group: { _id: '$team', average: { $avg: '$duration' }, resolved: { $sum: 1 } } },
    ]),
  ]);
  const byTeam = new Map(rows.map((r) => [r._id.toString(), r]));
  return teams.map((team) => {
    const row = byTeam.get(team._id.toString());
    return { team, hours: row ? row.average / HOUR_MS : null, resolved: row?.resolved ?? 0 };
  });
}

// Incidents created on each of the last 30 days (UTC), zeros included.
async function creationTrend(teamIds, now = new Date()) {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const start = new Date(today - (TREND_DAYS - 1) * DAY_MS);
  const rows = await Incident.aggregate([
    { $match: { ...inTeams(teamIds), createdAt: { $gte: start } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
        count: { $sum: 1 },
      },
    },
  ]);
  const counts = new Map(rows.map((r) => [r._id, r.count]));
  return Array.from({ length: TREND_DAYS }, (_, i) => {
    const date = new Date(start.getTime() + i * DAY_MS).toISOString().slice(0, 10);
    return { date, count: counts.get(date) ?? 0 };
  });
}

// Unresolved incidents per person. An incident counts for each assignee.
async function workload(teamIds) {
  const [memberships, rows] = await Promise.all([
    Membership.find({ ...inTeams(teamIds), role: { $ne: 'viewer' } }).populate('user', 'name').lean(),
    Incident.aggregate([
      { $match: unresolvedIn(teamIds) },
      { $unwind: '$assignees' },
      { $group: { _id: '$assignees', count: { $sum: 1 } } },
    ]),
  ]);
  const counts = new Map(rows.map((r) => [r._id.toString(), r.count]));
  return memberships
    .filter((m) => m.user)
    .map((m) => ({ user: m.user, count: counts.get(m.user._id.toString()) ?? 0 }))
    .sort((a, b) => b.count - a.count || a.user.name.localeCompare(b.user.name));
}

// Incidents awaiting approval whose latest proposal was made by this user.
async function proposalsBy(user, teamIds) {
  const proposed = await Incident.distinct('_id', { ...inTeams(teamIds), status: 'resolution_proposed' });
  const latest = await ActivityLog.aggregate([
    { $match: { incident: { $in: proposed }, type: 'status_changed', to: 'resolution_proposed' } },
    { $sort: { _id: -1 } },
    { $group: { _id: '$incident', actor: { $first: '$actor' } } },
    { $match: { actor: user._id } },
  ]);
  return listIncidents({ _id: { $in: latest.map((r) => r._id) } }, { updatedAt: 1 });
}

const WIDGETS = {
  admin: async (user, teamIds) => ({
    totals: {
      incidents: await Incident.countDocuments(inTeams(teamIds)),
      unresolved: await Incident.countDocuments(unresolvedIn(teamIds)),
      teams: teamIds.length,
      users: await User.countDocuments({ isActive: true }),
    },
    incidentsByTeam: await countByTeam(teamIds),
    roleChanges: await activityService.recentRoleChanges(LIST_SIZE),
    recentActivity: await activityService.recentForTeams(teamIds, LIST_SIZE),
  }),
  manager: async (user, teamIds) => ({
    openBySeverity: await countBy('severity', Incident.SEVERITIES, unresolvedIn(teamIds)),
    meanTimeToResolve: await meanTimeToResolve(teamIds),
    trend: await creationTrend(teamIds),
    escalations: await listIncidents(
      { ...unresolvedIn(teamIds), escalatedTo: { $ne: null } },
      { escalatedAt: -1 }
    ),
  }),
  team_lead: async (user, teamIds) => ({
    workload: await workload(teamIds),
    openByStatus: await countBy('status', UNRESOLVED_STATUSES, unresolvedIn(teamIds)),
    // With the root cause, so a proposal can be judged from the dashboard.
    pendingApprovals: await listIncidents(
      { ...inTeams(teamIds), status: 'resolution_proposed' },
      { updatedAt: 1 }
    ).select(`${LIST_FIELDS} rootCause`),
    oldestUnresolved: await listIncidents(unresolvedIn(teamIds), { createdAt: 1 }, OLDEST_SIZE),
  }),
  sde: async (user, teamIds) => ({
    assigned: await listIncidents({ ...unresolvedIn(teamIds), assignees: user._id }, { createdAt: 1 }),
    proposals: await proposalsBy(user, teamIds),
    recentlyResolved: await listIncidents(
      { ...inTeams(teamIds), assignees: user._id, resolvedAt: { $ne: null } },
      { resolvedAt: -1 }
    ),
  }),
  viewer: async (user, teamIds) => ({
    byStatus: await countBy('status', Incident.STATUSES, inTeams(teamIds)),
    recentActivity: await activityService.recentForTeams(teamIds, LIST_SIZE),
  }),
};

async function getDashboard(user, { team }) {
  const { role, teamIds } = await resolveView(user, team);
  return { role, widgets: role ? await WIDGETS[role](user, teamIds) : {} };
}

module.exports = { getDashboard, creationTrend };
