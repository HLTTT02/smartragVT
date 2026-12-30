const AdminAuthService = require('../../services/adminAuth.service');
const asyncHandler = require('../../helpers/asyncHandler');
const { sendSuccess } = require('../../core/response/api-response');
const {
  ADMIN_COOKIE_NAME,
  ADMIN_CSRF_COOKIE,
  ensureAdminCsrfCookie,
} = require('../../middlewares/admin-auth.middleware');

const AdminAuthController = {
  login: asyncHandler(async (req, res) => {
    const result = await AdminAuthService.login(req.body);
    res.cookie(ADMIN_COOKIE_NAME, result.token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: result.maxAgeMs,
      path: '/',
    });
    ensureAdminCsrfCookie(req, res);
    return sendSuccess(res, {
      message: 'Đăng nhập quản trị thành công',
      data: { admin: result.admin },
    });
  }),

  logout: asyncHandler(async (req, res) => {
    res.clearCookie(ADMIN_COOKIE_NAME, { path: '/' });
    res.clearCookie(ADMIN_CSRF_COOKIE, { path: '/' });
    return sendSuccess(res, { message: 'Đã đăng xuất khỏi Cổng Quản Trị' });
  }),

  changeOwnPassword: asyncHandler(async (req, res) => {
    const data = await AdminAuthService.changeOwnPassword(req.admin?.id, req.body);
    return sendSuccess(res, {
      message: 'Đã cập nhật mật khẩu mới thành công',
      data,
    });
  }),

  me: asyncHandler(async (req, res) => {
    return sendSuccess(res, { message: 'Admin profile loaded', data: req.admin });
  }),

  listAdmins: asyncHandler(async (req, res) => {
    const data = await AdminAuthService.listAdmins({
      q: req.query.q || undefined,
      status: req.query.status || undefined,
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 20,
    });
    return sendSuccess(res, { message: 'Admins loaded', data });
  }),

  createAdmin: asyncHandler(async (req, res) => {
    const data = await AdminAuthService.createAdmin(req.body, req.admin);
    return sendSuccess(res, { statusCode: 201, message: 'Đã tạo tài khoản quản trị mới', data });
  }),

  updateStatus: asyncHandler(async (req, res) => {
    const data = await AdminAuthService.updateAdminStatus(
      Number(req.params.id),
      req.body.status,
      req.admin
    );
    return sendSuccess(res, {
      message: req.body.status === 'LOCKED' ? 'Đã khóa tài khoản quản trị' : 'Đã mở khóa tài khoản quản trị',
      data,
    });
  }),

  resetPassword: asyncHandler(async (req, res) => {
    const data = await AdminAuthService.resetAdminPassword(
      Number(req.params.id),
      req.body.newPassword,
      req.admin
    );
    return sendSuccess(res, { message: 'Đã đặt lại mật khẩu quản trị viên', data });
  }),
};

module.exports = AdminAuthController;
