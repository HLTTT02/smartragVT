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
};

const AuthController = {
  register: asyncHandler(async (req, res) => {
    const result = await AuthService.register(req.body);
    res.cookie('token', result.token, COOKIE_OPTIONS);
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.CREATED,
      message: 'Registered successfully',
      data: result,
    });
  }),

  login: asyncHandler(async (req, res) => {
    const result = await AuthService.login(req.body);
    res.cookie('token', result.token, COOKIE_OPTIONS);
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.OK,
      message: 'Logged in successfully',
      data: result,
    });
  }),

  logout: asyncHandler(async (req, res) => {
    res.clearCookie('token');
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.OK,
      message: 'Logged out successfully',
    });
  }),

  me: asyncHandler(async (req, res) => {
    const user = await AuthService.getProfile(req.user.id);
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.OK,
      data: user,
    });
  }),
};

module.exports = AuthController;
