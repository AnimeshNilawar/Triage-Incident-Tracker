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

// Status workflow. Moves without input take an empty body.
const move = (path, action, body = v.emptyBody) =>
  router.post(
    `/:id/${path}`,
    incident,
    validate({ body }),
    asyncHandler(incidentController.transition(action))
  );
move('investigate', 'investigate');
move('propose-resolution', 'propose', v.proposeBody);
move('approve-resolution', 'approve');
move('reject-resolution', 'reject', v.rejectBody);
move('close', 'close');
move('reopen', 'reopen', v.reopenBody);

router.post(
  '/:id/escalate',
  incident,
  validate({ body: v.escalateBody }),
  asyncHandler(incidentController.escalate)
);

router.get(
  '/:id/comments',
  incident,
  validate({ query: v.feedQuery }),
  asyncHandler(incidentController.listComments)
);
router.post(
  '/:id/comments',
  incident,
  validate({ body: v.commentBody }),
  asyncHandler(incidentController.addComment)
);
router.get(
  '/:id/activity',
  incident,
  validate({ query: v.feedQuery }),
  asyncHandler(incidentController.listActivity)
);

// Revisions.
const incidentVersion = [validate({ params: v.versionParams }), loadIncident, loadMembership];
router.get(
  '/:id/history',
  incident,
  validate({ query: v.historyQuery }),
  asyncHandler(incidentController.listHistory)
);
router.get('/:id/history/:version', incidentVersion, asyncHandler(incidentController.showVersion));
router.get(
  '/:id/diff',
  incident,
  validate({ query: v.diffQuery }),
  asyncHandler(incidentController.diff)
);
router.post(
  '/:id/revert/:version',
  incidentVersion,
  validate({ body: v.revertBody }),
  asyncHandler(incidentController.revert)
);

router.delete('/:id', incident, asyncHandler(incidentController.remove));

module.exports = router;
