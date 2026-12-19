const mongoose = require('mongoose');
const Incident = require('../models/Incident');
const IncidentRevision = require('../models/IncidentRevision');
const ActivityLog = require('../models/ActivityLog');
const Comment = require('../models/Comment');
const Membership = require('../models/Membership');
const Team = require('../models/Team');
const User = require('../models/User');
const policy = require('../policies/incidentPolicy');
const historyService = require('./historyService');
const { TRANSITIONS, UNRESOLVED_STATUSES, STATUS_LABELS } = require('./incidentWorkflow');
const { diffFields, pickVersioned } = require('../utils/diffFields');
const escapeRegex = require('../utils/escapeRegex');
const {
  ConflictError,
  ForbiddenError,
  UnprocessableError,
} = require('../utils/AppError');

const PERSON_FIELDS = 'name email';
const LONG_TEXT_FIELDS = ['description', 'rootCause', 'resolutionNotes'];
// What a revert restores. Status and team stay as they are, so a revert can
// never skip the approval workflow or move an incident out of its team.
const REVERTIBLE_FIELDS = [
  'title',
  'description',
  'severity',
  'service',
  'assignees',
  'rootCause',
  'resolutionNotes',
];

function populateIncident(query) {
  return query.populate([
    { path: 'team', select: 'name' },
    { path: 'assignees', select: PERSON_FIELDS },
    { path: 'createdBy', select: PERSON_FIELDS },
    { path: 'resolvedBy', select: PERSON_FIELDS },
    { path: 'escalatedTo', select: PERSON_FIELDS },
  ]);
}

// One timeline entry per change. Long text is noted by field only; the full
// before and after live in the revision. The message goes on the first entry.
function activitiesFor(changes, message) {
  const entries = changes.map(({ field, from, to }) => {
    if (field === 'assignees') return { type: 'assigned', field, from, to };
    if (field === 'status') return { type: 'status_changed', field, from, to };
    if (LONG_TEXT_FIELDS.includes(field)) return { type: 'updated', field };
    return { type: 'updated', field, from, to };
  });
  if (message) entries[0].note = message;
  return entries;
}

// Turns assignee emails into user ids. Each person must be an active Manager,
// Team Lead or SDE on the incident's team. People already assigned are not
// checked again, so one deactivated assignee doesn't block other edits.
async function resolveAssignees(teamId, emails, currentIds = []) {
  if (emails.length === 0) return [];

  const users = await User.find({ email: { $in: emails } });
  const memberships = await Membership.find({ team: teamId, user: { $in: users.map((u) => u._id) } });
  const userByEmail = new Map(users.map((u) => [u.email, u]));
  const membershipByUser = new Map(memberships.map((m) => [m.user.toString(), m]));
  const alreadyAssigned = new Set(currentIds.map(String));

  const isAllowed = (email) => {
    const user = userByEmail.get(email);
    if (!user) return false;
    const userId = user._id.toString();
    return (
      alreadyAssigned.has(userId) ||
      (user.isActive && policy.canBeAssigned(membershipByUser.get(userId)))
    );
  };
  const refused = emails.filter((email) => !isAllowed(email));
  if (refused.length > 0) {
    throw new UnprocessableError(
      'Some people can’t be assigned to the incident',
      refused.map((email) => ({
        field: 'assigneeEmails',
        message: `${email} must be an active Manager, Team Lead or SDE on this team`,
      }))
    );
  }
  return emails.map((email) => userByEmail.get(email)._id);
}

// The single path by which an existing incident changes. Inside the caller's
// transaction it bumps currentVersion (only if nobody else did first), writes
// the revision with its snapshot and changes, and writes the timeline entries.
async function writeChanges(
  { incident, set, changes, user, message = '', revertedFrom = null },
  session
) {
  const updated = await Incident.findOneAndUpdate(
    { _id: incident._id, currentVersion: incident.currentVersion },
    { $set: set, $inc: { currentVersion: 1 } },
    { new: true, runValidators: true, session }
  );
  if (!updated) {
    throw new ConflictError('This incident was changed by someone else. Reload it and try again.');
  }
  await IncidentRevision.create(
    [
      {
        incident: updated._id,
        version: updated.currentVersion,
        snapshot: pickVersioned(updated),
        changes,
        message,
        author: user._id,
        revertedFrom,
      },
    ],
    { session }
  );
  const entries = revertedFrom
    ? [{ type: 'reverted', to: revertedFrom, note: message || undefined }]
    : activitiesFor(changes, message);
  await ActivityLog.insertMany(
    entries.map((entry) => ({ ...entry, incident: updated._id, actor: user._id })),
    { session }
  );
}

async function commitChanges(change) {
  await mongoose.connection.transaction((session) => writeChanges(change, session));
  return populateIncident(Incident.findById(change.incident._id));
}

// Asks a Manager of the team to step in on a critical incident. Recorded in
// the timeline; it is not a content change, so it writes no revision.
async function escalateIncident({ user, membership, incident, body }) {
  if (!policy.canEscalate(user, membership)) {
    throw new ForbiddenError('Only SDEs, team leads and admins can escalate an incident');
  }
  if (incident.severity !== 'critical' || !UNRESOLVED_STATUSES.includes(incident.status)) {
    throw new UnprocessableError('Only an unresolved critical incident can be escalated');
  }

  const manager = await User.findOne({ email: body.managerEmail, isActive: true });
  const isManager =
    manager && (await Membership.exists({ team: incident.team, user: manager._id, role: 'manager' }));
  if (!isManager) {
    throw new UnprocessableError('Choose an active Manager of this team', [
      { field: 'managerEmail', message: 'Must be an active Manager of this team' },
    ]);
  }
  if (incident.escalatedTo?.equals(manager._id)) {
    throw new UnprocessableError(`Already escalated to ${manager.name}`);
  }

  await mongoose.connection.transaction(async (session) => {
    const updated = await Incident.findOneAndUpdate(
      { _id: incident._id, severity: 'critical', status: { $in: UNRESOLVED_STATUSES } },
      { $set: { escalatedTo: manager._id, escalatedAt: new Date() } },
      { new: true, session }
    );
    if (!updated) {
      throw new ConflictError('This incident was changed by someone else. Reload it and try again.');
    }
    await ActivityLog.create(
      [
        {
          incident: incident._id,
          actor: user._id,
          type: 'escalated',
          subject: manager._id,
          note: body.reason || undefined,
        },
      ],
      { session }
    );
  });
  return populateIncident(Incident.findById(incident._id));
}

// Withdraws open escalations to someone who is no longer a Manager of the
// team, so they can be escalated to someone else.
async function clearEscalations({ teamId, userId }, session) {
  await Incident.updateMany(
    { team: teamId, escalatedTo: userId, status: { $in: UNRESOLVED_STATUSES } },
    { $set: { escalatedTo: null, escalatedAt: null } },
    { session }
  );
}

// Writes a new version with the content of an earlier one. Nothing is
// deleted: history only moves forward.
async function revertIncident({ user, membership, incident, version, message }) {
  if (!policy.canRevert(user, membership)) {
    throw new ForbiddenError('Only admins, managers and team leads can revert an incident');
  }
  const { snapshot } = await historyService.findRevision(incident, version);
  const patch = Object.fromEntries(REVERTIBLE_FIELDS.map((field) => [field, snapshot[field]]));
  patch.assignees = await keepAssignable(incident, snapshot.assignees ?? []);

  // A proposed or approved resolution must keep its root cause.
  if (!patch.rootCause && !['open', 'investigating'].includes(incident.status)) {
    delete patch.rootCause;
    delete patch.resolutionNotes;
  }

  const changes = diffFields(incident, patch);
  if (changes.length === 0) {
    throw new UnprocessableError(`The incident already matches version ${version}`);
  }
  const set = Object.fromEntries(changes.map(({ field }) => [field, patch[field]]));
  return commitChanges({ incident, set, changes, user, message, revertedFrom: version });
}

// Of some earlier assignees, those still on the incident or assignable today.
async function keepAssignable(incident, userIds) {
  const current = new Set(incident.assignees.map(String));
  const [users, memberships] = await Promise.all([
    User.find({ _id: { $in: userIds }, isActive: true }).select('_id'),
    Membership.find({ team: incident.team, user: { $in: userIds } }),
  ]);
  const active = new Set(users.map((u) => u._id.toString()));
  const assignable = new Set(
    memberships
      .filter((m) => policy.canBeAssigned(m) && active.has(m.user.toString()))
      .map((m) => m.user.toString())
  );
  return userIds.filter((id) => current.has(id) || assignable.has(id));
}

// Takes someone off every incident of a team, for when they leave it or can
// no longer be assigned. Runs inside the membership change's transaction, and
// each incident gets a revision like any other edit.
async function unassignFromTeam({ actor, teamId, userId, message }, session) {
  const incidents = await Incident.find({ team: teamId, assignees: userId }).session(session);
  for (const incident of incidents) {
    const assignees = incident.assignees.filter((id) => !id.equals(userId));
    const changes = diffFields(incident, { assignees });
    await writeChanges({ incident, set: { assignees }, changes, user: actor, message }, session);
  }
}

async function createIncident(user, { assigneeEmails = [], ...fields }) {
  const isAdmin = user.globalRole === 'admin';
  const membership = isAdmin ? null : await Membership.findOne({ team: fields.team, user: user._id });

  if (!(await Team.exists({ _id: fields.team })) || !policy.canView(user, membership)) {
    throw new UnprocessableError('Choose one of your teams', [
      { field: 'team', message: 'Choose one of your teams' },
    ]);
  }
  if (!policy.canCreate(user, membership)) {
    throw new ForbiddenError('Viewers cannot create incidents');
  }
  if (assigneeEmails.length > 0 && !policy.canAssign(user, membership)) {
    throw new ForbiddenError('Only admins, managers and team leads can assign incidents');
  }
  const assignees = await resolveAssignees(fields.team, assigneeEmails);

  let incident;
  await mongoose.connection.transaction(async (session) => {
    [incident] = await Incident.create(
      [{ ...fields, assignees, createdBy: user._id, currentVersion: 1 }],
      { session }
    );
    const snapshot = pickVersioned(incident);
    await IncidentRevision.create(
      [
        {
          incident: incident._id,
          version: 1,
          snapshot,
          changes: Object.entries(snapshot)
            .filter(([, value]) => value !== null && value !== '' && value.length !== 0)
            .map(([field, to]) => ({ field, from: null, to })),
          message: 'Created',
          author: user._id,
        },
      ],
      { session }
    );
    await ActivityLog.create([{ incident: incident._id, actor: user._id, type: 'created' }], {
      session,
    });
  });
  return populateIncident(Incident.findById(incident._id));
}

async function updateIncident({ user, membership, incident, body }) {
  const { message = '', assigneeEmails, ...fields } = body;
  if (!policy.canEdit(user, membership, incident)) {
    throw new ForbiddenError('You cannot edit this incident');
  }

  const patch = { ...fields };
  if (assigneeEmails !== undefined) {
    patch.assignees = await resolveAssignees(incident.team, assigneeEmails, incident.assignees);
  }

  const changes = diffFields(incident, patch);
  if (changes.length === 0) {
    return populateIncident(Incident.findById(incident._id));
  }

  const changed = new Set(changes.map((c) => c.field));
  if (changed.has('assignees') && !policy.canAssign(user, membership)) {
    throw new ForbiddenError('Only admins, managers and team leads can assign incidents');
  }
  if (changed.has('severity') && !policy.canChangeSeverity(user, membership)) {
    throw new ForbiddenError(
      'Only admins, managers and team leads can change severity. Ask for it in a comment.'
    );
  }

  const set = Object.fromEntries(changes.map(({ field }) => [field, patch[field]]));
  return commitChanges({ incident, set, changes, user, message });
}

// Moves an incident to another status, as the workflow table allows.
async function transitionIncident(action, { user, membership, incident, body }) {
  const { from, to, allowed, refusal, alsoSet } = TRANSITIONS[action];
  if (!allowed(user, membership, incident)) {
    throw new ForbiddenError(refusal);
  }
  if (!from.includes(incident.status)) {
    throw new UnprocessableError(
      `An incident that is ${STATUS_LABELS[incident.status]} can’t be moved to ${STATUS_LABELS[to]}`
    );
  }

  const { reason: message = '', ...fields } = body;
  const patch = { ...fields, status: to };
  // Status first, so the timeline shows it (with the reason) before the rest.
  const changes = diffFields(incident, patch).sort(
    (a, b) => Number(b.field === 'status') - Number(a.field === 'status')
  );
  const set = { ...patch, ...alsoSet?.(user) };
  return commitChanges({ incident, set, changes, user, message });
}

// Admin only. Removes the incident and everything recorded about it.
async function deleteIncident(user, incident) {
  if (!policy.canDelete(user)) {
    throw new ForbiddenError('Only admins can delete incidents');
  }
  await mongoose.connection.transaction(async (session) => {
    await Incident.deleteOne({ _id: incident._id }, { session });
    await IncidentRevision.deleteMany({ incident: incident._id }, { session });
    await ActivityLog.deleteMany({ incident: incident._id }, { session });
    await Comment.deleteMany({ incident: incident._id }, { session });
  });
}

function getIncident(incident) {
  return populateIncident(Incident.findById(incident._id));
}

async function listIncidents(user, { status, severity, service, team, assignee, q, page, limit }) {
  const teamIds = await policy.getAccessibleTeamIds(user);
  const filter = {
    team: { $in: team ? teamIds.filter((id) => id.equals(team)) : teamIds },
  };
  if (status) filter.status = status === 'unresolved' ? { $in: UNRESOLVED_STATUSES } : status;
  if (severity) filter.severity = severity;
  if (service) filter.service = new RegExp(escapeRegex(service), 'i');
  if (q) filter.title = new RegExp(escapeRegex(q), 'i');
  // An id matches incidents whose list includes that person.
  if (assignee === 'me') filter.assignees = user._id;
  else if (assignee === 'none') filter.assignees = { $size: 0 };
  else if (assignee) filter.assignees = assignee;

  const [items, total] = await Promise.all([
    populateIncident(
      Incident.find(filter)
        .select('-description -rootCause -resolutionNotes')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
    ),
    Incident.countDocuments(filter),
  ]);
  return { items, total, page, limit };
}

module.exports = {
  createIncident,
  updateIncident,
  transitionIncident,
  revertIncident,
  escalateIncident,
  clearEscalations,
  deleteIncident,
  getIncident,
  listIncidents,
  commitChanges,
  unassignFromTeam,
  populateIncident,
};
