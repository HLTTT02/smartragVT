const asyncHandler = require('../../helpers/asyncHandler');

const AdminController = {
  login: asyncHandler(async (req, res) => {
    return res.render('admin/pages/auth/login', {
      pageTitle: 'Đăng nhập Quản trị',
    });
  }),

  changePassword: asyncHandler(async (req, res) => {
    return res.render('admin/pages/auth/change-password', {
      pageTitle: 'Đổi mật khẩu quản trị',
    });
  }),

  dashboard: asyncHandler(async (req, res) => {
    return res.render('admin/pages/overview/index', {
      pageTitle: 'Tổng quan hệ thống',
      activeNav: 'overview',
    });
  }),

  documents: asyncHandler(async (req, res) => {
    return res.render('admin/pages/documents/index', {
      pageTitle: 'Quản lý Tài liệu & RAG',
      activeNav: 'documents',
    });
  }),

  aiLogs: asyncHandler(async (req, res) => {
    return res.render('admin/pages/ai-logs/index', {
      pageTitle: 'Giám sát AI & Token',
      activeNav: 'ai-logs',
    });
  }),

  analytics: asyncHandler(async (req, res) => {
    return res.render('admin/pages/analytics/index', {
      pageTitle: 'Thống kê học tập toàn hệ thống',
      activeNav: 'analytics',
    });
  }),

  tickets: asyncHandler(async (req, res) => {
    return res.render('admin/pages/tickets/index', {
      pageTitle: 'Phiếu hỗ trợ (Support Tickets)',
      activeNav: 'tickets',
    });
  }),

  configs: asyncHandler(async (req, res) => {
    return res.render('admin/pages/configs/index', {
      pageTitle: 'Cấu hình hệ thống & RAG',
      activeNav: 'configs',
    });
  }),

  auditLogs: asyncHandler(async (req, res) => {
    return res.render('admin/pages/audit-logs/index', {
      pageTitle: 'Nhật ký quản trị (Audit Logs)',
      activeNav: 'audit-logs',
    });
  }),

  admins: asyncHandler(async (req, res) => {
    return res.render('admin/pages/admins/index', {
      pageTitle: 'Quản lý Tài khoản Admin',
      activeNav: 'admins',
    });
  }),

  users: asyncHandler(async (req, res) => {
    return res.render('admin/pages/users/index', {
      pageTitle: 'Quản lý Tài khoản Học viên',
      activeNav: 'users',
    });
  }),
};

module.exports = AdminController;
