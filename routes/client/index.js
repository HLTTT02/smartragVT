const express = require('express');
// const { authenticate, optionalAuth } = require('../../middlewares/auth.middleware');
const dashboardRoutes = require('./dashboard.route');
const subjectsRoutes = require('./subjects.route');
const documentsRoutes = require('./documents.route');
const statisticsRoutes = require('./statistics.route');
const settingsRoutes = require('./settings.route');
const supportRoutes = require('./support.route');

const router = express.Router();

// FE Preview Mode: gán user mặc định tiếng Việt cho header & sidebar (bỏ comment auth khi nối BE)
// router.use(optionalAuth);
router.use((req, res, next) => {
  if (!res.locals.user) {
    res.locals.user = {
      name: 'Minh Anh',
      plan: 'Tài khoản cá nhân',
    };
  }
  next();
});

router.use('/', dashboardRoutes);
router.use('/subjects', subjectsRoutes);
router.use('/documents', documentsRoutes);
router.use('/statistics', statisticsRoutes);
router.use('/settings', settingsRoutes);
router.use('/support', supportRoutes);

module.exports = router;
