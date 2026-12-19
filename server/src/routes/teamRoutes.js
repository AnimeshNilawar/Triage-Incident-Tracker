const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const authenticate = require('../middleware/authenticate');
const v = require('../validators/teamValidators');
const teamController = require('../controllers/teamController');

const router = express.Router();

router.use(authenticate);

router.get('/', asyncHandler(teamController.list));
router.post('/', validate({ body: v.createTeamBody }), asyncHandler(teamController.create));
router.get('/:id', validate({ params: v.teamParams }), asyncHandler(teamController.show));
router.post(
  '/:id/members',
  validate({ params: v.teamParams, body: v.addMemberBody }),
  asyncHandler(teamController.addMember)
);
router.patch(
  '/:id/members/:userId',
  validate({ params: v.memberParams, body: v.changeRoleBody }),
  asyncHandler(teamController.changeMemberRole)
);
router.delete(
  '/:id/members/:userId',
  validate({ params: v.memberParams }),
  asyncHandler(teamController.removeMember)
);

module.exports = router;
