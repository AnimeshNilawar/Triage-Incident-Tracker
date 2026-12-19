const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const authenticate = require('../middleware/authenticate');
const { authLimiter } = require('../middleware/rateLimiters');
const { registerBody, loginBody } = require('../validators/authValidators');
const authController = require('../controllers/authController');

const router = express.Router();

router.post('/register', authLimiter, validate({ body: registerBody }), asyncHandler(authController.register));
router.post('/login', authLimiter, validate({ body: loginBody }), asyncHandler(authController.login));
router.get('/me', authenticate, asyncHandler(authController.me));

module.exports = router;
