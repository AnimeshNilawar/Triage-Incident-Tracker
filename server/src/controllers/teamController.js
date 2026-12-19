const teamService = require('../services/teamService');

async function list(req, res) {
  const teams = await teamService.listTeams(req.user);
  res.json({ success: true, data: teams });
}

async function create(req, res) {
  const team = await teamService.createTeam(req.user, req.body);
  res.status(201).json({ success: true, data: team });
}

async function show(req, res) {
  const team = await teamService.getTeam(req.user, req.params.id);
  res.json({ success: true, data: team });
}

async function addMember(req, res) {
  const membership = await teamService.addMember(req.user, req.params.id, req.body);
  res.status(201).json({ success: true, data: membership });
}

async function changeMemberRole(req, res) {
  const membership = await teamService.changeMemberRole(
    req.user,
    req.params.id,
    req.params.userId,
    req.body
  );
  res.json({ success: true, data: membership });
}

async function removeMember(req, res) {
  await teamService.removeMember(req.user, req.params.id, req.params.userId);
  res.json({ success: true, data: null });
}

module.exports = { list, create, show, addMember, changeMemberRole, removeMember };
