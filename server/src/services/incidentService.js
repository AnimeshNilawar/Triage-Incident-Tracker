const mongoose = require('mongoose');
const Incident = require('../models/Incident');
const IncidentRevision = require('../models/IncidentRevision');
const ActivityLog = require('../models/ActivityLog');
const Membership = require('../models/Membership');
const Team = require('../models/Team');
const User = require('../models/User');
const policy = require('../policies/incidentPolicy');
const { diffFields, pickVersioned } = require('../utils/diffFields');
const escapeRegex = require('../utils/escapeRegex');
const {
  ConflictError,
  ForbiddenError,
  UnprocessableError,
} = require('../utils/AppError');

const PERSON_FIELDS = 'name email';
const LONG_TEXT_FIELDS = ['description', 'rootCause', 'resolutionNotes'];

function populateIncident(query) {
  return query.populate([
    { path: 'team', select: 'name' },
    { path: 'assignee', select: PERSON_FIELDS },
    { path: 'createdBy', select: PERSON_FIELDS },
    { path: 'resolvedBy', select: PERSON_FIELDS },
    { path: 'escalatedTo', select: PERSON_FIELDS },
  ]);
}

// One timeline entry per change. Long text is noted by field only; the full
// before and after live in the revision.
function activitiesFor(changes) {
  return changes.map(({ field, from, to }) => {
    if (field === 'assignee') return { type: 'assigned', field, from, to };
    if (field === 'status') return { type: 'status_changed', field, from, to };
    if (LONG_TEXT_FIELDS.includes(field)) return { type: 'updated', field };
    return { type: 'updated', field, from, to };
  });
}

// Turns an assignee email into a user id. The person must be an active
// Manager, Team Lead or SDE on the incident's team.
async function resolveAssignee(teamId, email) {
  if (email === undefined) return undefined;
  if (email === null || email === '') return null;

  const user = await User.findOne({ email });
  const membership =
    user && user.isActive ? await Membership.findOne({ team: teamId, user: user._id }) : null;
  if (!policy.canBeAssigned(membership)) {
    throw new UnprocessableError('This person can’t be assigned to the incident', [
      { field: 'assigneeEmail', message: 'Must be an active Manager, Team Lead or SDE on this team' },
    ]);
  }
  return user._id;
}

// The single path by which an existing incident changes. In one transaction
// it bumps currentVersion (only if nobody else did first), writes the
// revision with its snapshot and changes, and writes the timeline entries.
async function commitChanges({ incident, set, changes, user, message = '', revertedFrom = null }) {
  let updated;
  await mongoose.connection.transaction(async (session) => {
    updated = await Incident.findOneAndUpdate(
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
    await ActivityLog.insertMany(
      activitiesFor(changes).map((entry) => ({ ...entry, incident: updated._id, actor: user._id })),
      { session }
    );
  });
  return populateIncident(Incident.findById(updated._id));
}

async function createIncident(user, { assigneeEmail, ...fields }) {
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
  if (assigneeEmail && !policy.canAssign(user, membership)) {
    throw new ForbiddenError('Only admins, managers and team leads can assign incidents');
  }
  const assignee = (await resolveAssignee(fields.team, assigneeEmail)) ?? null;

  let incident;
  await mongoose.connection.transaction(async (session) => {
    [incident] = await Incident.create(
      [{ ...fields, assignee, createdBy: user._id, currentVersion: 1 }],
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
            .filter(([, value]) => value !== null && value !== '')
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
  const { message = '', assigneeEmail, ...fields } = body;
  if (!policy.canEdit(user, membership, incident)) {
    throw new ForbiddenError('You cannot edit this incident');
  }

  const patch = { ...fields };
  if (assigneeEmail !== undefined) {
    patch.assignee = await resolveAssignee(incident.team, assigneeEmail);
  }

  const changes = diffFields(incident, patch);
  if (changes.length === 0) {
    return populateIncident(Incident.findById(incident._id));
  }

  const changed = new Set(changes.map((c) => c.field));
  if (changed.has('assignee') && !policy.canAssign(user, membership)) {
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

// Admin only. Removes the incident and everything recorded about it.
async function deleteIncident(user, incident) {
  if (!policy.canDelete(user)) {
    throw new ForbiddenError('Only admins can delete incidents');
  }
  await mongoose.connection.transaction(async (session) => {
    await Incident.deleteOne({ _id: incident._id }, { session });
    await IncidentRevision.deleteMany({ incident: incident._id }, { session });
    await ActivityLog.deleteMany({ incident: incident._id }, { session });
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
  if (status) filter.status = status;
  if (severity) filter.severity = severity;
  if (service) filter.service = new RegExp(escapeRegex(service), 'i');
  if (q) filter.title = new RegExp(escapeRegex(q), 'i');
  if (assignee === 'me') filter.assignee = user._id;
  else if (assignee === 'none') filter.assignee = null;
  else if (assignee) filter.assignee = assignee;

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
  deleteIncident,
  getIncident,
  listIncidents,
  commitChanges,
  populateIncident,
};
