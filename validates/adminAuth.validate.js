const Joi = require('joi');

const adminLoginSchema = Joi.object({
  username: Joi.string().trim().min(3).max(100).required(),
  password: Joi.string().min(4).max(128).required(),
  remember: Joi.boolean().default(true),
});

const listAdminsQuerySchema = Joi.object({
  q: Joi.string().trim().max(100).allow('').optional(),
  status: Joi.string().valid('ACTIVE', 'LOCKED', '').optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(5).max(100).default(20),
});

const createAdminSchema = Joi.object({
  username: Joi.string().trim().pattern(/^[a-zA-Z0-9._-]{3,50}$/).required(),
  email: Joi.string().trim().email().max(255).optional().allow(''),
  fullName: Joi.string().trim().min(2).max(150).required(),
  department: Joi.string().trim().max(100).default('Quản trị hệ thống'),
  password: Joi.string().min(6).max(128).required(),
});

const updateAdminStatusSchema = Joi.object({
  status: Joi.string().valid('ACTIVE', 'LOCKED').required(),
});

const resetAdminPasswordSchema = Joi.object({
  newPassword: Joi.string().min(6).max(128).required(),
});

const changeOwnPasswordSchema = Joi.object({
  currentPassword: Joi.string().min(4).max(128).required().messages({
    'string.empty': 'Vui lòng nhập mật khẩu hiện tại',
    'any.required': 'Vui lòng nhập mật khẩu hiện tại',
  }),
  newPassword: Joi.string().min(6).max(128).required().messages({
    'string.min': 'Mật khẩu mới cần tối thiểu 6 ký tự',
    'string.empty': 'Vui lòng nhập mật khẩu mới',
    'any.required': 'Vui lòng nhập mật khẩu mới',
  }),
});

module.exports = {
  adminLoginSchema,
  listAdminsQuerySchema,
  createAdminSchema,
  updateAdminStatusSchema,
  resetAdminPasswordSchema,
  changeOwnPasswordSchema,
};
