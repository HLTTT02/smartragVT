const express = require('express');
const StatisticsController = require('../../controllers/api/statistics.controller');
const { authenticate } = require('../../middlewares/auth.middleware');
const validate = require('../../middlewares/validate.middleware');
const { statisticsOverviewQuerySchema } = require('../../validates/statistics.validate');

const router = express.Router();

router.use(authenticate);
router.get('/overview', validate(statisticsOverviewQuerySchema, 'query'), StatisticsController.overview);

module.exports = router;
