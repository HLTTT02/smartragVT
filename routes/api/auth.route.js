const express = require('express');
const AuthController = require('../../controllers/api/auth.controller');
const { authenticate } = require('../../middlewares/auth.middleware');
const { authRateLimiter, otpRateLimiter } = require('../../middlewares/rateLimit.middleware');
const validate = require('../../middlewares/validate.middleware');
const {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  verifyOtpSchema,
  resetPasswordSchema,
  updateProfileSchema,
} = require('../../validates/auth.validate');

const router = express.Router();

router.post('/register', authRateLimiter, validate(registerSchema), AuthController.register);
router.post('/login', authRateLimiter, validate(loginSchema), AuthController.login);
router.post('/logout', AuthController.logout);
router.get('/me', authenticate, AuthController.me);
router.patch('/profile', authenticate, validate(updateProfileSchema), AuthController.updateProfile);

router.post('/forgot-password', otpRateLimiter, validate(forgotPasswordSchema), AuthController.forgotPassword);
router.post('/verify-otp', otpRateLimiter, validate(verifyOtpSchema), AuthController.verifyOtp);
router.post('/reset-password', otpRateLimiter, validate(resetPasswordSchema), AuthController.resetPassword);

module.exports = router;
