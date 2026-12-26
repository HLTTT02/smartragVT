const { ForbiddenError, UnauthorizedError } = require('../core/response/error-response');

const authorize = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return next(new UnauthorizedError('Authentication required'));
  }
  if (!allowedRoles.includes(req.user.role)) {
    return next(new ForbiddenError('Insufficient permissions'));
  }
  return next();
};

module.exports = {
  authorize,
};
