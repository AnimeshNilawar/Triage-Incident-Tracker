const mongoose = require('mongoose');
const Team = require('../models/Team');
const Membership = require('../models/Membership');
const User = require('../models/User');
const activityService = require('./activityService');
const incidentService = require('./incidentService');
const policy = require('../policies/teamPolicy');
const { canBeAssigned } = require('../policies/incidentPolicy');
const {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnprocessableError,
} = require('../utils/AppError');

const LAST_LEAD_MESSAGE = 'A team must always have at least one Team Lead';
const MANAGER_ROLE_MESSAGE = 'Only admins can assign, change or remove the Manager role';

const MEMBER_USER_FIELDS = 'name email isActive';

// Loads a team the user may see, plus the user's membership on it. Teams the
// user cannot see answer 404, so their existence is not revealed.
async function loadTeamFor(user, teamId, session = null) {
  const team = await Team.findById(teamId).session(session);
  if (!team) throw new NotFoundError('Team not found');
  const membership = await Membership.findOne({ team: teamId, user: user._id }).session(session);
  if (!policy.canViewTeam(user, membership)) throw new NotFoundError('Team not found');
  return { team, membership };
}

// People are picked by their exact (already lower-cased) email address.
async function findActiveUserByEmail(email, field, session = null) {
  const user = await User.findOne({ email }).session(session);
  if (!user || !user.isActive) {
    throw new UnprocessableError('No active account uses this email', [
      { field, message: 'No active account uses this email' },
    ]);
  }
  return user;
}

async function assertAnotherLead(teamId, membershipId, session) {
  const otherLeads = await Membership.countDocuments({
    team: teamId,
    role: 'team_lead',
    _id: { $ne: membershipId },
  }).session(session);
  if (otherLeads === 0) {
    throw new UnprocessableError(LAST_LEAD_MESSAGE);
  }
}

// Runs a membership change in a transaction, after checking the actor may
// manage this team's members. Bumping memberVersion makes concurrent changes
// to the same team conflict; MongoDB then retries one of them, which sees
// the other's result.
async function changeMembers(user, teamId, change) {
  let result;
  await mongoose.connection.transaction(async (session) => {
    const { team, membership } = await loadTeamFor(user, teamId, session);
    if (!policy.canManageMembers(user, membership)) {
      throw new ForbiddenError('Only admins and this team’s managers and leads can manage its members');
    }
    await Team.updateOne({ _id: team._id }, { $inc: { memberVersion: 1 } }, { session });
    result = await change({ team, session });
  });
  return result;
}

function populateMember(membership) {
  return membership.populate('user', MEMBER_USER_FIELDS);
}

async function listTeams(user) {
  const myMemberships = await Membership.find({ user: user._id }).lean();
  const myRoleByTeam = new Map(myMemberships.map((m) => [m.team.toString(), m.role]));

  const filter = policy.isAdmin(user) ? {} : { _id: { $in: myMemberships.map((m) => m.team) } };
  const teams = await Team.find(filter).sort({ name: 1 }).lean();

  const counts = await Membership.aggregate([
    { $match: { team: { $in: teams.map((t) => t._id) } } },
    { $group: { _id: '$team', count: { $sum: 1 } } },
  ]);
  const countByTeam = new Map(counts.map((c) => [c._id.toString(), c.count]));

  return teams.map(({ __v, ...team }) => ({
    ...team,
    memberCount: countByTeam.get(team._id.toString()) || 0,
    myRole: myRoleByTeam.get(team._id.toString()) || null,
  }));
}

async function getTeam(user, teamId) {
  const { team, membership } = await loadTeamFor(user, teamId);
  const members = await Membership.find({ team: teamId })
    .populate('user', MEMBER_USER_FIELDS)
    .sort({ joinedAt: 1 });
  return { team, members, myRole: membership?.role || null };
}

// A new team starts with one Team Lead, so it never exists without one.
async function createTeam(user, { name, description, teamLeadEmail }) {
  if (!policy.canCreateTeam(user)) {
    throw new ForbiddenError('Only admins can create teams');
  }
  const lead = await findActiveUserByEmail(teamLeadEmail, 'teamLeadEmail');
  if (await Team.exists({ name }).collation(Team.CASE_INSENSITIVE)) {
    throw new ConflictError('A team with this name already exists', [
      { field: 'name', message: 'A team with this name already exists' },
    ]);
  }

  let team;
  await mongoose.connection.transaction(async (session) => {
    [team] = await Team.create([{ name, description, createdBy: user._id }], { session });
    await Membership.create(
      [{ team: team._id, user: lead._id, role: 'team_lead', addedBy: user._id }],
      { session }
    );
    await activityService.log(
      { actor: user._id, team: team._id, type: 'member_added', subject: lead._id, to: 'team_lead' },
      session
    );
  });
  return team;
}

async function addMember(user, teamId, { email, role }) {
  const membership = await changeMembers(user, teamId, async ({ team, session }) => {
    if (!policy.canAssignRoles(user, role)) {
      throw new ForbiddenError(MANAGER_ROLE_MESSAGE);
    }
    const member = await findActiveUserByEmail(email, 'email', session);
    const userId = member._id;
    if (await Membership.exists({ team: team._id, user: userId }).session(session)) {
      throw new ConflictError('This user is already a member of the team', [
        { field: 'email', message: 'Already a member of this team' },
      ]);
    }
    const [created] = await Membership.create(
      [{ team: team._id, user: userId, role, addedBy: user._id }],
      { session }
    );
    await activityService.log(
      { actor: user._id, team: team._id, type: 'member_added', subject: userId, to: role },
      session
    );
    return created;
  });
  return populateMember(membership);
}

async function changeMemberRole(user, teamId, userId, { role }) {
  const membership = await changeMembers(user, teamId, async ({ team, session }) => {
    const target = await Membership.findOne({ team: team._id, user: userId }).session(session);
    if (!target) throw new NotFoundError('Member not found');
    if (!policy.canAssignRoles(user, target.role, role)) {
      throw new ForbiddenError(MANAGER_ROLE_MESSAGE);
    }
    if (target.role === role) return target;
    if (target.role === 'team_lead') {
      await assertAnotherLead(team._id, target._id, session);
    }

    const from = target.role;
    target.role = role;
    await target.save({ session });
    await activityService.log(
      { actor: user._id, team: team._id, type: 'member_role_changed', subject: userId, from, to: role },
      session
    );
    if (from === 'manager') {
      await incidentService.clearEscalations({ teamId: team._id, userId: target.user }, session);
    }
    if (!canBeAssigned(target)) {
      await incidentService.unassignFromTeam(
        { actor: user, teamId: team._id, userId: target.user, message: 'Unassigned: can no longer work incidents' },
        session
      );
    }
    return target;
  });
  return populateMember(membership);
}

async function removeMember(user, teamId, userId) {
  await changeMembers(user, teamId, async ({ team, session }) => {
    const target = await Membership.findOne({ team: team._id, user: userId }).session(session);
    if (!target) throw new NotFoundError('Member not found');
    if (!policy.canAssignRoles(user, target.role)) {
      throw new ForbiddenError(MANAGER_ROLE_MESSAGE);
    }
    if (target.role === 'team_lead') {
      await assertAnotherLead(team._id, target._id, session);
    }

    await Membership.deleteOne({ _id: target._id }, { session });
    await activityService.log(
      { actor: user._id, team: team._id, type: 'member_removed', subject: userId, from: target.role },
      session
    );
    await incidentService.unassignFromTeam(
      { actor: user, teamId: team._id, userId: target.user, message: 'Unassigned: left the team' },
      session
    );
    await incidentService.clearEscalations({ teamId: team._id, userId: target.user }, session);
  });
}

module.exports = {
  listTeams,
  getTeam,
  createTeam,
  addMember,
  changeMemberRole,
  removeMember,
  LAST_LEAD_MESSAGE,
  MANAGER_ROLE_MESSAGE,
};
