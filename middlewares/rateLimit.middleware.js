// shortcut: in-memory fixed-window rate limiter for single-process deployment; upgrade to Redis store when scaling horizontally
function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 30,
  message = 'Quá nhiều yêu cầu, vui lòng thử lại sau.',
} = {}) {
  const hits = new Map();

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    const key = String(req.ip || req.socket?.remoteAddress || 'unknown');
    const entry = hits.get(key);

    if (!entry || now >= entry.resetAt) {
      if (hits.size > 10000) {
        for (const [k, v] of hits.entries()) {
          if (now >= v.resetAt) hits.delete(k);
        }
      }
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (entry.count >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        success: false,
        statusCode: 429,
        message,
      });
    }

    entry.count += 1;
    return next();
  };
}

const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Quá nhiều lần thử đăng nhập/đăng ký. Vui lòng thử lại sau 15 phút.',
});

const otpRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Quá nhiều yêu cầu OTP. Vui lòng thử lại sau 15 phút.',
});

const aiRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Bạn đã vượt quá giới hạn gọi AI tạm thời. Vui lòng thử lại sau ít phút.',
});

module.exports = {
  createRateLimiter,
  authRateLimiter,
  otpRateLimiter,
  aiRateLimiter,
};
