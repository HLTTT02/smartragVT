const express = require('express');
const AnalyticsController = require('../../controllers/api/analytics.controller');
const { authenticate } = require('../../middlewares/auth.middleware');
const { authorize } = require('../../middlewares/role.middleware');
const ROLES = require('../../core/constants/roles');

const router = express.Router();

router.use(authenticate);
router.get('/subject/:subjectId/weak-chapters', AnalyticsController.weakChapters);
router.get('/admin/overview', authorize(ROLES.ADMIN), AnalyticsController.adminOverview);

module.exports = router;
