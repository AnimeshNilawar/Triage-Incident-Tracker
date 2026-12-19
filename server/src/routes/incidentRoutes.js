const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const authenticate = require('../middleware/authenticate');
const loadIncident = require('../middleware/loadIncident');
const loadMembership = require('../middleware/loadMembership');
const v = require('../validators/incidentValidators');
const incidentController = require('../controllers/incidentController');

const router = express.Router();

router.use(authenticate);

// Validates :id, then loads the incident and the caller's membership on its
// team (404 when the caller may not see it).
const incident = [validate({ params: v.incidentParams }), loadIncident, loadMembership];

router.get('/', validate({ query: v.listIncidentsQuery }), asyncHandler(incidentController.list));
router.post('/', validate({ body: v.createIncidentBody }), asyncHandler(incidentController.create));
router.get('/:id', incident, asyncHandler(incidentController.show));
router.patch(
  '/:id',
  incident,
  validate({ body: v.updateIncidentBody }),
  asyncHandler(incidentController.update)
);
router.delete('/:id', incident, asyncHandler(incidentController.remove));

module.exports = router;
