const authService = require('../services/authService');

async function register(req, res) {
  const { user, token } = await authService.register(req.body);
  res.status(201).json({ success: true, data: { user, token } });
}

async function login(req, res) {
  const { user, token } = await authService.login(req.body);
  res.json({ success: true, data: { user, token } });
}

async function me(req, res) {
  const profile = await authService.getProfile(req.user);
  res.json({ success: true, data: profile });
}

module.exports = { register, login, me };
