const { verifyToken } = require('../helpers/jwt.helper');
const UserModel = require('../models/user.model');
const { UnauthorizedError, ForbiddenError } = require('../core/response/error-response');
const asyncHandler = require('../helpers/asyncHandler');

function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies && req.cookies.token) {
    return req.cookies.token;
  }
  return null;
}

const authenticate = asyncHandler(async (req, res, next) => {
  const token = extractToken(req);
  if (!token) {
    throw new UnauthorizedError('Authentication required');
  }

  let decoded;
  try {
    decoded = verifyToken(token);
  } catch (err) {
    throw new UnauthorizedError('Invalid or expired token');
  }

  const user = await UserModel.findById(decoded.id);
  if (!user) {
    throw new UnauthorizedError('User no longer exists');
  }
  if (user.status && user.status !== 'ACTIVE') {
    throw new ForbiddenError('Tài khoản của bạn đang bị khóa');
  }

  req.user = user;
  res.locals.currentUser = user;
  next();
});

const optionalAuth = async (req, res, next) => {
  try {
    const token = extractToken(req);
    if (token) {
      const decoded = verifyToken(token);
      const user = await UserModel.findById(decoded.id);
      if (user && (!user.status || user.status === 'ACTIVE')) {
        req.user = user;
        res.locals.currentUser = user;
      }
    }
  } catch (err) {
    // Ignore invalid optional token for public SSR pages
  }
  next();
};

module.exports = {
  authenticate,
  optionalAuth,
};
