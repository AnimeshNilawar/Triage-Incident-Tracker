const User = require('../models/User');
const Membership = require('../models/Membership');
const { isAdmin } = require('../policies/teamPolicy');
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

module.exports = { listUsers };
