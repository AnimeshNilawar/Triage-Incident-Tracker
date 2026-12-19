const express = require('express');
const { z } = require('zod');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const authenticate = require('../middleware/authenticate');
const { objectId } = require('../validators/common');
const dashboardController = require('../controllers/dashboardController');

const router = express.Router();

const dashboardQuery = z.object({ team: z.union([objectId, z.literal('managed')]).optional() });

router.get(
  '/',
  authenticate,
  validate({ query: dashboardQuery }),
  asyncHandler(dashboardController.show)
);

module.exports = router;
