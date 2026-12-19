const User = require('../models/User');
const { isAdmin } = require('../policies/teamPolicy');
const escapeRegex = require('../utils/escapeRegex');

// Everyone can look people up (member and assignee pickers); only admins see
// inactive accounts and account details.
async function listUsers(user, { q, page, limit }) {
  const admin = isAdmin(user);
  const filter = admin ? {} : { isActive: true };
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
