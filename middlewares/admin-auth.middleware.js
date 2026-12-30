const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config');
const AdminAccountModel = require('../models/adminAccount.model');
const { UnauthorizedError, ForbiddenError } = require('../core/response/error-response');

const ADMIN_COOKIE_NAME = 'admin_token';
const ADMIN_CSRF_COOKIE = 'admin_csrf';
const LOCALHOST_IPS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const MUTATING_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

function isLocalhostRequest(req) {
  const remoteAddr = req.socket?.remoteAddress || req.connection?.remoteAddress || req.ip || '';
  return LOCALHOST_IPS.has(String(remoteAddr).trim());
}

function isDevBypassAllowed(req) {
  const nodeEnv = String(process.env.NODE_ENV || 'development').toLowerCase();
  const devMode = String(process.env.ADMIN_DEV_MODE || '').toLowerCase() === 'true';
  return devMode && nodeEnv !== 'production' && isLocalhostRequest(req);
}

function extractAdminToken(req) {
  if (req.cookies && req.cookies[ADMIN_COOKIE_NAME]) {
    return req.cookies[ADMIN_COOKIE_NAME];
  }
  const authHeader = req.headers?.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

function ensureAdminCsrfCookie(req, res) {
  let token = req.cookies && req.cookies[ADMIN_CSRF_COOKIE];
  if (!token) {
    token = crypto.randomBytes(24).toString('hex');
    res.cookie(ADMIN_CSRF_COOKIE, token, {
      httpOnly: false,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
    });
  }
  res.locals.adminCsrfToken = token;
  return token;
}

/**
 * Bảo vệ CSRF cho các thao tác ghi (POST/PATCH/PUT/DELETE) dùng cookie admin_token:
 * 1. Kiểm tra Origin / Referer cùng host (khi trình duyệt gửi).
 * 2. Kiểm tra double-submit cookie admin_csrf khớp header X-CSRF-Token.
 */
function verifyAdminCsrf(req, res, next) {
  if (!MUTATING_METHODS.has(String(req.method || '').toUpperCase())) {
    return next();
  }

  // Nếu dùng Authorization: Bearer thay vì cookie -> bỏ qua kiểm tra cookie CSRF
  const hasCookieAuth = Boolean(req.cookies && req.cookies[ADMIN_COOKIE_NAME]);
  if (!hasCookieAuth) {
    return next();
  }

  const host = String(req.get('host') || '').toLowerCase();
  const origin = req.get('origin');
  const referer = req.get('referer');

  if (origin) {
    try {
      if (new URL(origin).host.toLowerCase() !== host) {
        return next(new ForbiddenError('Yêu cầu không hợp lệ (Origin mismatch)'));
      }
    } catch {
      return next(new ForbiddenError('Yêu cầu không hợp lệ (Origin invalid)'));
    }
  } else if (referer) {
    try {
      if (new URL(referer).host.toLowerCase() !== host) {
        return next(new ForbiddenError('Yêu cầu không hợp lệ (Referer mismatch)'));
      }
    } catch {
      return next(new ForbiddenError('Yêu cầu không hợp lệ (Referer invalid)'));
    }
  }

  const cookieCsrf = req.cookies && req.cookies[ADMIN_CSRF_COOKIE];
  const headerCsrf = req.get('x-csrf-token');
  if (!cookieCsrf || !headerCsrf || cookieCsrf !== headerCsrf) {
    return next(new ForbiddenError('Phiên bảo mật CSRF không hợp lệ. Vui lòng tải lại trang và thử lại.'));
  }

  return next();
}

/**
 * Chốt chặn khởi động an toàn: cấm tuyệt đối ADMIN_DEV_MODE=true trên production.
 */
function assertSafeAdminDevMode(options = { exitOnFailure: true }) {
  const nodeEnv = String(process.env.NODE_ENV || 'development').toLowerCase();
  const devMode = String(process.env.ADMIN_DEV_MODE || '').toLowerCase() === 'true';

  if (nodeEnv === 'production' && devMode) {
    const msg =
      '[FATAL] ADMIN_DEV_MODE=true bị cấm tuyệt đối khi NODE_ENV=production. Hãy tắt ADMIN_DEV_MODE trước khi khởi động.';
    console.error(msg);
    if (options.exitOnFailure !== false) {
      process.exit(1);
    }
    throw new Error(msg);
  }
}

function isAllowedWhenMustChangePassword(req) {
  const url = String(req.originalUrl || '').split('?')[0];
  return (
    url === '/admin/change-password' ||
    url === '/api/admin/auth/change-password' ||
    url === '/api/admin/auth/logout' ||
    url === '/api/admin/auth/me'
  );
}

/**
 * Xác thực Quản trị viên + ép luồng must_change_password = TRUE ở server.
 */
async function requireAdminAuth(req, res, next) {
  const isApi = String(req.originalUrl || '').startsWith('/api/');
  const token = extractAdminToken(req);

  if (token) {
    try {
      const decoded = jwt.verify(token, config.jwt.secret);
      if (decoded && decoded.type === 'admin' && decoded.adminId) {
        const admin = await AdminAccountModel.findById(decoded.adminId);
        if (admin && admin.status === 'ACTIVE') {
          req.admin = {
            id: admin.id,
            username: admin.username,
            name: admin.full_name,
            email: admin.email,
            department: admin.department || 'Quản trị hệ thống',
            avatarUrl: admin.avatar_url || null,
            mustChangePassword: Boolean(admin.must_change_password),
          };
          res.locals.admin = req.admin;
          ensureAdminCsrfCookie(req, res);

          // Bắt buộc đổi mật khẩu lần đầu — chặn mọi route admin khác ở server
          if (req.admin.mustChangePassword && !isAllowedWhenMustChangePassword(req)) {
            if (!isApi) return res.redirect('/admin/change-password');
            return next(
              new ForbiddenError('Bạn bắt buộc phải đổi mật khẩu lần đầu trước khi tiếp tục')
            );
          }

          return next();
        }
        if (admin && admin.status !== 'ACTIVE') {
          res.clearCookie(ADMIN_COOKIE_NAME, { path: '/' });
          if (!isApi) return res.redirect('/admin/login');
          return next(new ForbiddenError('Tài khoản quản trị đang bị khóa'));
        }
      }
    } catch {
      res.clearCookie(ADMIN_COOKIE_NAME, { path: '/' });
    }
  }

  // Chế độ test nội bộ trên localhost khi ADMIN_DEV_MODE=true (non-prod)
  if (isDevBypassAllowed(req)) {
    try {
      const devAdmin = await AdminAccountModel.findByUsername('admin0001');
      req.admin = devAdmin
        ? {
            id: devAdmin.id,
            username: devAdmin.username,
            name: devAdmin.full_name,
            email: devAdmin.email,
            department: devAdmin.department || 'Quản trị hệ thống',
            avatarUrl: devAdmin.avatar_url || null,
            mustChangePassword: false,
          }
        : {
            id: null,
            username: 'DEV_NO_AUTH',
            name: 'DEV_NO_AUTH',
            email: '',
            department: 'Chế độ Dev nội bộ',
            avatarUrl: null,
            mustChangePassword: false,
          };
    } catch {
      req.admin = {
        id: null,
        username: 'DEV_NO_AUTH',
        name: 'DEV_NO_AUTH',
        email: '',
        department: 'Chế độ Dev nội bộ',
        avatarUrl: null,
        mustChangePassword: false,
      };
    }
    res.locals.admin = req.admin;
    ensureAdminCsrfCookie(req, res);
    return next();
  }

  if (!isApi) return res.redirect('/admin/login');
  return next(new UnauthorizedError('Vui lòng đăng nhập tài khoản Quản trị viên'));
}

module.exports = {
  ADMIN_COOKIE_NAME,
  ADMIN_CSRF_COOKIE,
  ensureAdminCsrfCookie,
  verifyAdminCsrf,
  requireAdminAuth,
  adminAuthStub: requireAdminAuth,
  assertSafeAdminDevMode,
  isLocalhostRequest,
};
