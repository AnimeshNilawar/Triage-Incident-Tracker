const ActivityLog = require('../models/ActivityLog');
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
  if (type === 'created') return 'created the incident';
  if (type === 'commented') return 'added a comment';
  if (type === 'reverted') return `reverted the incident to version ${to}`;
  if (type === 'assigned') return describeAssignment(entry, nameOf);
  if (type === 'status_changed') {
    return `moved status from ${STATUS_LABELS[from] ?? from} to ${STATUS_LABELS[to] ?? to}`;
  }
  const label = FIELD_LABELS[field] ?? 'the incident';
  if (from === undefined || to === undefined) return `updated ${label}`;
  if (field === 'severity') return `changed severity from ${capitalize(from)} to ${capitalize(to)}`;
  return `changed ${label} from “${from}” to “${to}”`;
}

// The incident's timeline, as readable sentences.
async function listForIncident(incident, { before, limit }) {
  const { items, nextCursor } = await paginateFeed(
    ActivityLog,
    { incident: incident._id },
    { before, limit, populate: { path: 'actor', select: 'name' } }
  );

  const assigneeIds = items
    .filter((entry) => entry.type === 'assigned')
    .flatMap((entry) => [...asList(entry.from), ...asList(entry.to)]);
  const people = await User.find({ _id: { $in: assigneeIds } }).select('name').lean();
  const names = new Map(people.map((p) => [p._id.toString(), p.name]));
  const nameOf = (id) => names.get(id) ?? 'a deleted user';

  return {
    items: items.map((entry) => ({
      _id: entry._id,
      type: entry.type,
      text: `${entry.actor?.name ?? 'A deleted user'} ${describe(entry, nameOf)}`,
      note: entry.note,
      createdAt: entry.createdAt,
    })),
    nextCursor,
  };
}

module.exports = { log, listForIncident };
