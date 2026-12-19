const dashboardService = require('../services/dashboardService');

async function show(req, res) {
  const dashboard = await dashboardService.getDashboard(req.user, req.query);
  res.json({ success: true, data: dashboard });
}

module.exports = { show };
