const userService = require('../services/userService');

async function list(req, res) {
  const result = await userService.listUsers(req.user, req.query);
  res.json({ success: true, data: result });
}

module.exports = { list };
