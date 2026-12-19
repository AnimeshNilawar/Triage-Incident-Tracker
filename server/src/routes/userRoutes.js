const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const authenticate = require('../middleware/authenticate');
const { idParams } = require('../validators/common');
const { listUsersQuery, roleBody, statusBody } = require('../validators/userValidators');
const userController = require('../controllers/userController');

const router = express.Router();

router.use(authenticate);

router.get('/', validate({ query: listUsersQuery }), asyncHandler(userController.list));

router.patch(
  '/:id/role',
  validate({ params: idParams, body: roleBody }),
  asyncHandler(userController.changeRole)
);
router.patch(
  '/:id/status',
  validate({ params: idParams, body: statusBody }),
  asyncHandler(userController.changeStatus)
);

module.exports = router;
