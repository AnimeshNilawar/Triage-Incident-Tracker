const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Membership = require('../models/Membership');
const env = require('../config/env');
const { ConflictError, UnauthorizedError, ForbiddenError } = require('../utils/AppError');

const SALT_ROUNDS = 10;
const JWT_ALGORITHM = 'HS256';

// Compared against when the email is unknown, so a login for a missing
// account takes as long as one with a wrong password and the response time
// does not reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', SALT_ROUNDS);

function signToken(user) {
  return jwt.sign({ sub: user._id.toString() }, env.jwtSecret, {
    algorithm: JWT_ALGORITHM,
    expiresIn: env.jwtExpiresIn,
  });
}

function verifyToken(token) {
  return jwt.verify(token, env.jwtSecret, { algorithms: [JWT_ALGORITHM] });
}

async function register({ name, email, password }) {
  if (await User.exists({ email })) {
    throw new ConflictError('Email is already registered', [
      { field: 'email', message: 'Email is already registered' },
    ]);
  }
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await User.create({ name, email, passwordHash });
  return { user, token: signToken(user) };
}

async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const valid = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !valid) {
    throw new UnauthorizedError('Invalid email or password');
  }
  if (!user.isActive) {
    throw new ForbiddenError('This account has been deactivated');
  }
  return { user, token: signToken(user) };
}

// The user plus every team they belong to and their role on it.
async function getProfile(user) {
  const memberships = await Membership.find({ user: user._id })
    .populate('team', 'name')
    .sort({ joinedAt: 1 })
    .lean();
  return {
    user,
    memberships: memberships
      .filter((m) => m.team)
      .map((m) => ({ team: { _id: m.team._id, name: m.team.name }, role: m.role })),
  };
}

module.exports = { register, login, getProfile, signToken, verifyToken };
