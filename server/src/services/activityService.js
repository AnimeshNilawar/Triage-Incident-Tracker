const ActivityLog = require('../models/ActivityLog');
const Incident = require('../models/Incident');
const User = require('../models/User');
const paginateFeed = require('../utils/paginateFeed');
const { STATUS_LABELS } = require('./incidentWorkflow');

const FIELD_LABELS = {
  title: 'the title',
  description: 'the description',
  severity: 'severity',
  service: 'the service',
  rootCause: 'the root cause',
  resolutionNotes: 'the resolution notes',
};

const ROLE_LABELS = {
  admin: 'Admin',
  member: 'Member',
  manager: 'Manager',
  team_lead: 'Team Lead',
  sde: 'SDE',
  viewer: 'Viewer',
};

const ROLE_CHANGE_TYPES = [
  'member_added',
  'member_role_changed',
  'member_removed',
  'global_role_changed',
  'user_activated',
  'user_deactivated',
];

const PEOPLE_AND_PLACES = [
  { path: 'actor', select: 'name' },
  { path: 'subject', select: 'name' },
  { path: 'team', select: 'name' },
  { path: 'incident', select: 'title' },
];

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const asList = (value) => [].concat(value ?? []).map(String);

// Writes one activity entry, inside the caller's transaction when given one.
async function log(entry, session) {
  const [created] = await ActivityLog.create([entry], { session });
  return created;
}

// "Rahul and Meera", "Rahul, Meera and Arpit"
function joinNames(names) {
  if (names.length < 2) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

function describeAssignment({ from, to }, nameOf) {
  const [before, after] = [asList(from), asList(to)];
  const added = after.filter((id) => !before.includes(id)).map(nameOf);
  const removed = before.filter((id) => !after.includes(id)).map(nameOf);
  const parts = [];
  if (added.length > 0) parts.push(`assigned ${joinNames(added)}`);
  if (removed.length > 0) parts.push(`unassigned ${joinNames(removed)}`);
  return parts.join(' and ') || 'changed the assignees';
}

// What happened, worded to follow the actor's name.
function describe(entry, nameOf) {
  const { type, field, from, to } = entry;
  const subject = entry.subject?.name ?? 'a deleted user';
  const team = entry.team?.name ?? 'a deleted team';
  switch (type) {
    case 'created':
      return 'created the incident';
    case 'commented':
      return 'added a comment';
    case 'reverted':
      return `reverted the incident to version ${to}`;
    case 'assigned':
      return describeAssignment(entry, nameOf);
    case 'status_changed':
      return `moved status from ${STATUS_LABELS[from] ?? from} to ${STATUS_LABELS[to] ?? to}`;
    case 'escalated':
      return `escalated the incident to ${subject}`;
    case 'global_role_changed':
      return `changed ${subject}’s global role from ${ROLE_LABELS[from] ?? from} to ${ROLE_LABELS[to] ?? to}`;
    case 'user_activated':
      return `reactivated ${subject}’s account`;
    case 'user_deactivated':
      return `deactivated ${subject}’s account`;
    case 'member_added':
      return `added ${subject} to ${team} as ${ROLE_LABELS[to] ?? to}`;
    case 'member_role_changed':
      return `changed ${subject} on ${team} from ${ROLE_LABELS[from] ?? from} to ${ROLE_LABELS[to] ?? to}`;
    case 'member_removed':
      return `removed ${subject} from ${team}`;
    default: {
      const label = FIELD_LABELS[field] ?? 'the incident';
      if (from === undefined || to === undefined) return `updated ${label}`;
      if (field === 'severity') return `changed severity from ${capitalize(from)} to ${capitalize(to)}`;
      return `changed ${label} from “${from}” to “${to}”`;
    }
  }
}

// Turns populated entries into readable sentences.
async function toReadable(entries) {
  const assigneeIds = entries
    .filter((entry) => entry.type === 'assigned')
    .flatMap((entry) => [...asList(entry.from), ...asList(entry.to)]);
  const people = await User.find({ _id: { $in: assigneeIds } }).select('name').lean();
  const names = new Map(people.map((p) => [p._id.toString(), p.name]));
  const nameOf = (id) => names.get(id) ?? 'a deleted user';

  return entries.map((entry) => ({
    _id: entry._id,
    type: entry.type,
    actor: entry.actor ?? undefined,
    text: `${entry.actor?.name ?? 'A deleted user'} ${describe(entry, nameOf)}`,
    note: entry.note,
    incident: entry.incident ?? undefined,
    createdAt: entry.createdAt,
  }));
}

// The incident's timeline, a page at a time.
async function listForIncident(incident, { before, limit }) {
  const { items, nextCursor } = await paginateFeed(
    ActivityLog,
    { incident: incident._id },
    { before, limit, populate: PEOPLE_AND_PLACES }
  );
  return { items: await toReadable(items), nextCursor };
}

const recent = async (filter, limit) =>
  toReadable(
    await ActivityLog.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit).populate(PEOPLE_AND_PLACES)
  );

// The latest entries across the incidents of the given teams.
async function recentForTeams(teamIds, limit) {
  const incidentIds = await Incident.distinct('_id', { team: { $in: teamIds } });
  return recent({ incident: { $in: incidentIds } }, limit);
}

const recentRoleChanges = (limit) => recent({ type: { $in: ROLE_CHANGE_TYPES } }, limit);

module.exports = { log, listForIncident, recentForTeams, recentRoleChanges };
