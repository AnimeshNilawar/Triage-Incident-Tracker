const userService = require('../services/userService');

async function list(req, res) {
  const result = await userService.listUsers(req.user, req.query);
  res.json({ success: true, data: result });
}

async function changeRole(req, res) {
  const user = await userService.changeGlobalRole(req.user, req.params.id, req.body.globalRole);
  res.json({ success: true, data: user });
}

async function changeStatus(req, res) {
  const user = await userService.changeStatus(req.user, req.params.id, req.body.isActive);
  res.json({ success: true, data: user });
}

module.exports = { list, changeRole, changeStatus };
