const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const authenticate = require('../middleware/authenticate');
const { listUsersQuery } = require('../validators/userValidators');
const userController = require('../controllers/userController');

const router = express.Router();

router.use(authenticate);

router.get('/', validate({ query: listUsersQuery }), asyncHandler(userController.list));

module.exports = router;
