const express = require('express');
const DashboardController = require('../../controllers/api/dashboard.controller');
const { authenticate } = require('../../middlewares/auth.middleware');

const router = express.Router();

router.use(authenticate);
router.get('/overview', DashboardController.overview);

module.exports = router;
