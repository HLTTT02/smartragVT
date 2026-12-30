const Joi = require('joi');

const emailField = Joi.string().trim().email({ tlds: { allow: false } }).max(255).required();

const registerSchema = Joi.object({
  displayName: Joi.string().trim().min(2).max(150),
  fullName: Joi.string().trim().min(2).max(150),
  email: emailField,
  password: Joi.string().min(6).max(128).required(),
  currentSemester: Joi.string().trim().max(100).allow('', null).optional(),
  semester: Joi.string().trim().max(100).allow('', null).optional(),
}).or('displayName', 'fullName');

const loginSchema = Joi.object({
  email: emailField,
  password: Joi.string().required(),
  remember: Joi.boolean().default(true),
});

const forgotPasswordSchema = Joi.object({
  email: emailField,
});

const verifyOtpSchema = Joi.object({
  email: emailField,
  otp: Joi.string().trim().pattern(/^\d{6}$/).required(),
});

const resetPasswordSchema = Joi.object({
  email: emailField,
  otp: Joi.string().trim().pattern(/^\d{6}$/).required(),
  newPassword: Joi.string().min(6).max(128).required(),
});

const updateProfileSchema = Joi.object({
  displayName: Joi.string().trim().min(1).max(150).required(),
  phone: Joi.string().trim().max(20).allow('', null).optional(),
  currentSemester: Joi.string().trim().max(100).allow('', null).optional(),
  avatarUrl: Joi.string().trim().uri().max(500).allow('', null).optional(),
});

module.exports = {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  verifyOtpSchema,
  resetPasswordSchema,
  updateProfileSchema,
};
