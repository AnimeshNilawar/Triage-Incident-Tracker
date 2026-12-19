const { diffLines } = require('diff');
const IncidentRevision = require('../models/IncidentRevision');
const Team = require('../models/Team');
const User = require('../models/User');
const { VERSIONED_FIELDS } = require('../models/Incident');
const { diffFields } = require('../utils/diffFields');
const { NotFoundError } = require('../utils/AppError');

const LONG_TEXT_FIELDS = ['description', 'rootCause', 'resolutionNotes'];
const FIELD_LABELS = {
  title: 'title',
  description: 'description',
  severity: 'severity',
  status: 'status',
  assignees: 'assignees',
  service: 'service',
  team: 'team',
  rootCause: 'root cause',
  resolutionNotes: 'resolution notes',
};

const AUTHOR = { path: 'author', select: 'name email' };

// Stored text is trimmed, so end it with a newline. Otherwise adding a line
// below would also mark the old last line as changed.
const asLines = (text) => (text ? `${text}\n` : '');

function summarize({ version, changes, revertedFrom }) {
  if (revertedFrom) return `Reverted to version ${revertedFrom}`;
  if (version === 1) return 'Created the incident';
  return `Changed ${changes.map(({ field }) => FIELD_LABELS[field] ?? field).join(', ')}`;
}

const describeRevision = (revision) => ({
  version: revision.version,
  author: revision.author,
  message: revision.message,
  summary: summarize(revision),
  revertedFrom: revision.revertedFrom,
  createdAt: revision.createdAt,
});

async function findRevision(incident, version) {
  const revision = await IncidentRevision.findOne({ incident: incident._id, version }).populate(AUTHOR);
  if (!revision) throw new NotFoundError(`Version ${version} not found`);
  return revision;
}

// Snapshots store ids. This returns a function that turns the team and
// assignee ids of the given snapshots into names.
async function loadNames(snapshots) {
  const userIds = snapshots.flatMap((s) => s.assignees ?? []);
  const teamIds = snapshots.map((s) => s.team).filter(Boolean);
  const [users, teams] = await Promise.all([
    User.find({ _id: { $in: userIds } }).select('name').lean(),
    Team.find({ _id: { $in: teamIds } }).select('name').lean(),
  ]);
  const names = new Map([...users, ...teams].map((doc) => [doc._id.toString(), doc.name]));

  return (field, value) => {
    if (field === 'assignees') return (value ?? []).map((id) => names.get(id) ?? 'A deleted user');
    if (field === 'team') return names.get(value) ?? 'A deleted team';
    return value;
  };
}

// Newest first; `before` is the version to continue below.
async function listHistory(incident, { before, limit }) {
  const filter = { incident: incident._id };
  if (before) filter.version = { $lt: before };
  const found = await IncidentRevision.find(filter)
    .select('-snapshot')
    .sort({ version: -1 })
    .limit(limit + 1)
    .populate(AUTHOR);
  const items = found.slice(0, limit);
  return {
    items: items.map(describeRevision),
    nextCursor: found.length > limit ? items.at(-1).version : null,
  };
}

async function getVersion(incident, version) {
  const revision = await findRevision(incident, version);
  const toName = await loadNames([revision.snapshot]);
  return {
    ...describeRevision(revision),
    snapshot: Object.fromEntries(
      VERSIONED_FIELDS.map((field) => [field, toName(field, revision.snapshot[field])])
    ),
  };
}

// The fields that differ between two versions. Long text also gets the
// added, removed and unchanged lines.
async function diffVersions(incident, { from, to }) {
  const [before, after] = await Promise.all([findRevision(incident, from), findRevision(incident, to)]);
  const toName = await loadNames([before.snapshot, after.snapshot]);

  const changes = diffFields(before.snapshot, after.snapshot).map((change) => {
    const shown = {
      field: change.field,
      from: toName(change.field, change.from),
      to: toName(change.field, change.to),
    };
    if (LONG_TEXT_FIELDS.includes(change.field)) {
      shown.lines = diffLines(asLines(change.from), asLines(change.to)).map(({ value, added, removed }) => ({
        type: added ? 'added' : removed ? 'removed' : 'same',
        text: value,
      }));
    }
    return shown;
  });
  return { from: describeRevision(before), to: describeRevision(after), changes };
}

module.exports = { findRevision, listHistory, getVersion, diffVersions };
