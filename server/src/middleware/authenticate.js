const jwt = require('jsonwebtoken');
const User = require('../models/User');
const env = require('../config/env');
const asyncHandler = require('../utils/asyncHandler');
const { UnauthorizedError } = require('../utils/AppError');

// Verifies the Bearer token and loads req.user. A deactivated or deleted
// user is treated like an invalid token.
const authenticate = asyncHandler(async (req, res, next) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new UnauthorizedError('Authentication required');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw new UnauthorizedError('Invalid or expired token');
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) {
    throw new UnauthorizedError('Invalid or expired token');
  }

  req.user = user;
  next();
});

module.exports = authenticate;
