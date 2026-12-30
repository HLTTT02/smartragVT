const express = require('express');
const AdminApiController = require('../../controllers/api/admin.controller');
const AdminAuthController = require('../../controllers/api/adminAuth.controller');
const { requireAdminAuth, verifyAdminCsrf } = require('../../middlewares/admin-auth.middleware');
const { authRateLimiter } = require('../../middlewares/rateLimit.middleware');
const validate = require('../../middlewares/validate.middleware');
const {
  updateConfigsSchema,
  listAiLogsQuerySchema,
  listDocumentsQuerySchema,
  listTicketsQuerySchema,
  updateTicketSchema,
  listAuditLogsQuerySchema,
  analyticsQuerySchema,
  listUsersQuerySchema,
  updateUserStatusSchema,
  resetUserPasswordSchema,
} = require('../../validates/admin.validate');
const {
  adminLoginSchema,
  listAdminsQuerySchema,
  createAdminSchema,
  updateAdminStatusSchema,
  resetAdminPasswordSchema,
  changeOwnPasswordSchema,
} = require('../../validates/adminAuth.validate');

const router = express.Router();

// Công khai: đăng nhập & đăng xuất Admin
router.post('/auth/login', authRateLimiter, validate(adminLoginSchema), AdminAuthController.login);
router.post('/auth/logout', AdminAuthController.logout);

// Bảo vệ toàn bộ API quản trị bằng JWT cookie HttpOnly + chốt CSRF (Origin + X-CSRF-Token)
router.use(requireAdminAuth);
router.use(verifyAdminCsrf);

router.get('/auth/me', AdminAuthController.me);
router.post('/auth/change-password', validate(changeOwnPasswordSchema), AdminAuthController.changeOwnPassword);

// Quản lý tài khoản Admin
router.get('/admins', validate(listAdminsQuerySchema, 'query'), AdminAuthController.listAdmins);
router.post('/admins', validate(createAdminSchema), AdminAuthController.createAdmin);
router.patch('/admins/:id/status', validate(updateAdminStatusSchema), AdminAuthController.updateStatus);
router.patch('/admins/:id/password', validate(resetAdminPasswordSchema), AdminAuthController.resetPassword);

router.get('/overview', AdminApiController.overview);

router.get('/configs', AdminApiController.getConfigs);
router.patch('/configs', validate(updateConfigsSchema), AdminApiController.updateConfigs);

router.get('/ai-logs', validate(listAiLogsQuerySchema, 'query'), AdminApiController.listAiLogs);

router.get('/documents', validate(listDocumentsQuerySchema, 'query'), AdminApiController.listDocuments);
router.get('/documents/:id', AdminApiController.getDocumentDetail);
router.post('/documents/:id/reindex', AdminApiController.reindexDocument);
router.delete('/documents/:id', AdminApiController.softDeleteDocument);
router.post('/documents/:id/restore', AdminApiController.restoreDocument);

router.get('/tickets', validate(listTicketsQuerySchema, 'query'), AdminApiController.listTickets);
router.patch('/tickets/:id', validate(updateTicketSchema), AdminApiController.updateTicket);

router.get('/audit-logs', validate(listAuditLogsQuerySchema, 'query'), AdminApiController.listAuditLogs);

router.get('/analytics', validate(analyticsQuerySchema, 'query'), AdminApiController.analytics);

// Quản lý tài khoản Học viên (users)
router.get('/users', validate(listUsersQuerySchema, 'query'), AdminApiController.listUsers);
router.patch('/users/:id/status', validate(updateUserStatusSchema), AdminApiController.updateUserStatus);
router.patch('/users/:id/password', validate(resetUserPasswordSchema), AdminApiController.resetUserPassword);
router.delete('/users/:id', AdminApiController.softDeleteUser);

module.exports = router;
