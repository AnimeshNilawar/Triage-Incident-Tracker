const Incident = require('../models/Incident');
const asyncHandler = require('../utils/asyncHandler');
const { NotFoundError } = require('../utils/AppError');

// Loads req.incident from the :id param (validated as an ObjectId first).
const loadIncident = asyncHandler(async (req, res, next) => {
  const incident = await Incident.findById(req.params.id);
  if (!incident) throw new NotFoundError('Incident not found');
  req.incident = incident;
  next();
});

module.exports = loadIncident;
