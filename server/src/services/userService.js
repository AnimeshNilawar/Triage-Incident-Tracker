const User = require('../models/User');
const Membership = require('../models/Membership');
const mongoose = require('mongoose');
const activityService = require('./activityService');
const { isAdmin, canManageUsers } = require('../policies/teamPolicy');
const { ForbiddenError, NotFoundError, UnprocessableError } = require('../utils/AppError');
const escapeRegex = require('../utils/escapeRegex');

// Ids of everyone who shares at least one team with the user, themselves
// included, so a fresh sign-up cannot list the whole user directory.
async function teammateIds(user) {
  const teamIds = await Membership.distinct('team', { user: user._id });
  const ids = await Membership.distinct('user', { team: { $in: teamIds } });
  return [user._id, ...ids];
}

// Admins see every account with its details; everyone else sees the active
// people on their own teams, by name and email.
async function listUsers(user, { q, page, limit }) {
  const admin = isAdmin(user);
  const filter = admin ? {} : { isActive: true, _id: { $in: await teammateIds(user) } };
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: pattern }, { email: pattern }];
  }
  const fields = admin ? 'name email globalRole isActive createdAt' : 'name email';

  const [items, total] = await Promise.all([
    User.find(filter)
      .select(fields)
      .sort({ name: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(filter),
  ]);
  return { items, total, page, limit };
}

// Changes one account setting and logs it. Admins cannot change their own
// account, so there is always at least the acting admin left.
async function changeAccount(actor, userId, field, value, entryFor) {
  if (!canManageUsers(actor)) {
    throw new ForbiddenError('Only admins can manage users');
  }
  if (actor._id.equals(userId)) {
    throw new UnprocessableError('You cannot change your own account');
  }
  let user;
  await mongoose.connection.transaction(async (session) => {
    user = await User.findById(userId).session(session);
    if (!user) throw new NotFoundError('User not found');
    const from = user[field];
    if (from === value) return;
    user[field] = value;
    await user.save({ session });
    await activityService.log({ actor: actor._id, subject: user._id, ...entryFor(from) }, session);
  });
  return user;
}

const changeGlobalRole = (actor, userId, globalRole) =>
  changeAccount(actor, userId, 'globalRole', globalRole, (from) => ({
    type: 'global_role_changed',
    from,
    to: globalRole,
  }));

// A deactivated user is signed out at once: authenticate checks isActive on
// every request.
const changeStatus = (actor, userId, isActive) =>
  changeAccount(actor, userId, 'isActive', isActive, () => ({
    type: isActive ? 'user_activated' : 'user_deactivated',
  }));

module.exports = { listUsers, changeGlobalRole, changeStatus };
