const express = require('express');
const DashboardController = require('../../controllers/client/dashboard.controller');

const router = express.Router();

router.get('/', DashboardController.index);
router.get('/dashboard', DashboardController.index);

module.exports = router;
