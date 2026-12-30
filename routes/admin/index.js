const express = require('express');
const AdminController = require('../../controllers/admin/admin.controller');
const { requireAdminAuth } = require('../../middlewares/admin-auth.middleware');

const router = express.Router();

// Trang đăng nhập Admin (công khai)
router.get('/login', AdminController.login);

// Mọi trang quản trị bắt buộc xác thực JWT từ bảng admins
router.use(requireAdminAuth);

router.get('/change-password', AdminController.changePassword);
router.get('/', AdminController.dashboard);
router.get('/documents', AdminController.documents);
router.get('/ai-logs', AdminController.aiLogs);
router.get('/analytics', AdminController.analytics);
router.get('/tickets', AdminController.tickets);
router.get('/configs', AdminController.configs);
router.get('/audit-logs', AdminController.auditLogs);
router.get('/admins', AdminController.admins);
router.get('/users', AdminController.users);

module.exports = router;
