const Membership = require('../models/Membership');
const asyncHandler = require('../utils/asyncHandler');
const { canView } = require('../policies/incidentPolicy');
const { NotFoundError } = require('../utils/AppError');

// Sets req.membership to the user's membership on the incident's team.
// Admins need none. Anyone else without one gets the same 404 as for a
// missing incident, so they cannot tell that it exists.
const loadMembership = asyncHandler(async (req, res, next) => {
  req.membership =
    req.user.globalRole === 'admin'
      ? null
      : await Membership.findOne({ team: req.incident.team, user: req.user._id });

  if (!canView(req.user, req.membership)) {
    throw new NotFoundError('Incident not found');
  }
  next();
});

module.exports = loadMembership;
