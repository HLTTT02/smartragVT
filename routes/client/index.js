const express = require('express');
const dashboardRoutes = require('./dashboard.route');
const subjectsRoutes = require('./subjects.route');
const documentsRoutes = require('./documents.route');
const statisticsRoutes = require('./statistics.route');
const settingsRoutes = require('./settings.route');
const supportRoutes = require('./support.route');
const authRoutes = require('./auth.route');
const profileRoutes = require('./profile.route');

const SettingsService = require('../../services/settings.service');
const UserModel = require('../../models/user.model');
const UserSettingsModel = require('../../models/userSettings.model');
const { verifyToken } = require('../../helpers/jwt.helper');

const router = express.Router();

// Đọc thông tin user đang đăng nhập (cookie token) để hiển thị đúng Tên & Học kỳ trên header/sidebar;
// nếu chưa đăng nhập thì fallback sang system_configs (Preview Mode).
router.use(async (req, res, next) => {
  try {
    let loggedUser = null;
    let loggedSettings = null;

    const token = req.cookies && req.cookies.token;
    if (token) {
      try {
        const decoded = verifyToken(token);
        if (decoded && decoded.id) {
          loggedUser = await UserModel.findById(decoded.id);
          if (loggedUser && loggedUser.status === 'ACTIVE') {
            req.user = loggedUser;
            loggedSettings = await UserSettingsModel.findByUserId(loggedUser.id);
          } else {
            loggedUser = null;
          }
        }
      } catch {
        loggedUser = null;
      }
    }

    const cfg = await SettingsService.getSettings(loggedUser ? loggedUser.id : null);

    res.locals.currentUser = loggedUser;
    res.locals.user = {
      name: (loggedUser && loggedUser.display_name) || cfg.profile.displayName || 'Minh Anh',
      plan: (loggedUser && loggedUser.account_type) || 'Tài khoản cá nhân',
      email: (loggedUser && loggedUser.email) || '',
    };
    res.locals.semester =
      (loggedUser && loggedUser.current_semester) ||
      cfg.profile.currentSemester ||
      'Học kỳ I, 2026 – 2027';
    res.locals.uiTheme =
      (loggedSettings && loggedSettings.theme) || cfg.appearance.theme || 'light';
  } catch {
    if (!res.locals.user) {
      res.locals.user = { name: 'Minh Anh', plan: 'Tài khoản cá nhân' };
    }
    res.locals.semester = res.locals.semester || 'Học kỳ I, 2026 – 2027';
    res.locals.uiTheme = 'light';
  }
  next();
});

router.use('/', authRoutes);
router.use('/', dashboardRoutes);
router.use('/subjects', subjectsRoutes);
router.use('/documents', documentsRoutes);
router.use('/statistics', statisticsRoutes);
router.use('/settings', settingsRoutes);
router.use('/profile', profileRoutes);
router.use('/support', supportRoutes);

module.exports = router;
