const bcrypt = require('bcryptjs');
const User = require('../src/models/User');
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

const auth = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = { createUser, auth, DEFAULT_PASSWORD };
