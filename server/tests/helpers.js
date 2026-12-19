const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../src/models/User');
const Team = require('../src/models/Team');
const Membership = require('../src/models/Membership');
const { signToken } = require('../src/services/authService');

const DEFAULT_PASSWORD = 'password123';

let counter = 0;

// Creates a user directly in the database and returns it with a valid token.
async function createUser(overrides = {}) {
  counter += 1;
  const { password = DEFAULT_PASSWORD, ...fields } = overrides;
  const user = await User.create({
    name: `User ${counter}`,
    email: `user${counter}@example.com`,
    passwordHash: await bcrypt.hash(password, 4),
    ...fields,
  });
  return { user, token: signToken(user), password };
}

// Creates a team directly in the database with the given [user, role] pairs.
async function createTeam(name, members = []) {
  const createdBy = members[0]?.[0]?._id || new mongoose.Types.ObjectId();
  const team = await Team.create({ name, createdBy });
  await Membership.insertMany(
    members.map(([user, role]) => ({ team: team._id, user: user._id, role }))
  );
  return team;
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = { createUser, createTeam, auth, DEFAULT_PASSWORD };
