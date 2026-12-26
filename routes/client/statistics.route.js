const express = require('express');
const StatisticsController = require('../../controllers/client/statistics.controller');

const router = express.Router();

router.get('/', StatisticsController.index);

module.exports = router;
