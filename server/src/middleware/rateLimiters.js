const rateLimit = require('express-rate-limit');
const env = require('../config/env');
const { AppError } = require('../utils/AppError');

// Throttles login and register attempts per IP. Skipped in tests so suites
// can log in as often as they need.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => env.isTest,
  handler: (req, res, next) => {
    next(new AppError(429, 'Too many attempts, please try again later'));
  },
});

module.exports = { authLimiter };
