const incidentService = require('../services/incidentService');
const commentService = require('../services/commentService');
const activityService = require('../services/activityService');
const historyService = require('../services/historyService');

async function list(req, res) {
  const result = await incidentService.listIncidents(req.user, req.query);
  res.json({ success: true, data: result });
}

async function create(req, res) {
  const incident = await incidentService.createIncident(req.user, req.body);
  res.status(201).json({ success: true, data: incident });
}

async function show(req, res) {
  const incident = await incidentService.getIncident(req.incident);
  res.json({ success: true, data: incident });
}

async function update(req, res) {
  const incident = await incidentService.updateIncident({
    user: req.user,
    membership: req.membership,
    incident: req.incident,
    body: req.body,
  });
  res.json({ success: true, data: incident });
}

// One handler per workflow action: investigate, propose, approve and so on.
const transition = (action) => async (req, res) => {
  const incident = await incidentService.transitionIncident(action, {
    user: req.user,
    membership: req.membership,
    incident: req.incident,
    body: req.body,
  });
  res.json({ success: true, data: incident });
};

async function escalate(req, res) {
  const incident = await incidentService.escalateIncident({
    user: req.user,
    membership: req.membership,
    incident: req.incident,
    body: req.body,
  });
  res.json({ success: true, data: incident });
}

async function listComments(req, res) {
  const result = await commentService.listComments(req.incident, req.query);
  res.json({ success: true, data: result });
}

async function addComment(req, res) {
  const comment = await commentService.addComment({
    user: req.user,
    membership: req.membership,
    incident: req.incident,
    body: req.body,
  });
  res.status(201).json({ success: true, data: comment });
}

async function listActivity(req, res) {
  const result = await activityService.listForIncident(req.incident, req.query);
  res.json({ success: true, data: result });
}

async function listHistory(req, res) {
  const result = await historyService.listHistory(req.incident, req.query);
  res.json({ success: true, data: result });
}

async function showVersion(req, res) {
  const version = await historyService.getVersion(req.incident, req.params.version);
  res.json({ success: true, data: version });
}

async function diff(req, res) {
  const result = await historyService.diffVersions(req.incident, req.query);
  res.json({ success: true, data: result });
}

async function revert(req, res) {
  const incident = await incidentService.revertIncident({
    user: req.user,
    membership: req.membership,
    incident: req.incident,
    version: req.params.version,
    message: req.body.message,
  });
  res.json({ success: true, data: incident });
}

async function remove(req, res) {
  await incidentService.deleteIncident(req.user, req.incident);
  res.json({ success: true, data: null });
}

module.exports = {
  list,
  create,
  show,
  update,
  transition,
  escalate,
  listComments,
  addComment,
  listActivity,
  listHistory,
  showVersion,
  diff,
  revert,
  remove,
};
