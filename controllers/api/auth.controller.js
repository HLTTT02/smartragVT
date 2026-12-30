const AuthService = require('../../services/auth.service');
const asyncHandler = require('../../helpers/asyncHandler');
const { sendSuccess } = require('../../core/response/api-response');
const HTTP_STATUS = require('../../core/constants/httpStatus');
const config = require('../../config');

const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax',
  secure: config.env === 'production',
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/',
};

const AuthController = {
  register: asyncHandler(async (req, res) => {
    const result = await AuthService.register(req.body);
    // Không tự động đăng nhập sau khi đăng ký để học viên đăng nhập ở trang /login
    res.clearCookie('token', { path: '/' });
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.CREATED,
      message: 'Đăng ký tài khoản thành công',
      data: result,
    });
  }),

  login: asyncHandler(async (req, res) => {
    const result = await AuthService.login(req.body);
    res.cookie('token', result.token, COOKIE_OPTIONS);
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.OK,
      message: 'Đăng nhập thành công',
      data: result,
    });
  }),

  logout: asyncHandler(async (req, res) => {
    res.clearCookie('token', { path: '/' });
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.OK,
      message: 'Đăng xuất thành công',
    });
  }),

  me: asyncHandler(async (req, res) => {
    const user = await AuthService.getProfile(req.user.id);
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.OK,
      data: user,
    });
  }),

  updateProfile: asyncHandler(async (req, res) => {
    const user = await AuthService.updateProfile(req.user.id, req.body);
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.OK,
      message: 'Đã cập nhật thông tin cá nhân',
      data: user,
    });
  }),

  forgotPassword: asyncHandler(async (req, res) => {
    const data = await AuthService.requestPasswordReset(req.body.email);
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.OK,
      message: 'Đã tạo mã OTP khôi phục mật khẩu',
      data,
    });
  }),

  verifyOtp: asyncHandler(async (req, res) => {
    const data = await AuthService.verifyPasswordResetOtp(req.body);
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.OK,
      message: 'Mã OTP hợp lệ',
      data,
    });
  }),

  resetPassword: asyncHandler(async (req, res) => {
    const data = await AuthService.resetPassword(req.body);
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.OK,
      message: 'Đặt lại mật khẩu thành công',
      data,
    });
  }),
};

module.exports = AuthController;
