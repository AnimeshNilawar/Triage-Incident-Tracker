const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const env = require('../config/env');
const { ConflictError, UnauthorizedError, ForbiddenError } = require('../utils/AppError');

const SALT_ROUNDS = 10;

function signToken(user) {
  return jwt.sign({ sub: user._id.toString() }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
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
  const valid = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!valid) {
    throw new UnauthorizedError('Invalid email or password');
  }
  if (!user.isActive) {
    throw new ForbiddenError('This account has been deactivated');
  }
  return { user, token: signToken(user) };
}

// Teams and memberships arrive in Phase 2; until then a user has none.
async function getProfile(user) {
  return { user, memberships: [] };
}

module.exports = { register, login, getProfile, signToken };
