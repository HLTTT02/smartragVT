const Joi = require('joi');

const ALLOWED_STATUSES = ['IN_PROGRESS', 'COMPLETED'];

const createSubjectSchema = Joi.object({
  name: Joi.string().trim().min(1).max(255).required(),
  icon: Joi.string().trim().max(20).allow('').optional(),
  color_theme: Joi.string().trim().max(30).allow('').optional(),
  colorTheme: Joi.string().trim().max(30).allow('').optional(),
  theme: Joi.string().trim().max(30).allow('').optional(),
  status: Joi.string()
    .valid(...ALLOWED_STATUSES)
    .optional(),
});

const updateSubjectSchema = Joi.object({
  name: Joi.string().trim().min(1).max(255).optional(),
  icon: Joi.string().trim().max(20).allow('').optional(),
  color_theme: Joi.string().trim().max(30).allow('').optional(),
  colorTheme: Joi.string().trim().max(30).allow('').optional(),
  theme: Joi.string().trim().max(30).allow('').optional(),
  status: Joi.string()
    .valid(...ALLOWED_STATUSES)
    .optional(),
  lastStudiedAt: Joi.date().iso().optional(),
});

module.exports = {
  createSubjectSchema,
  updateSubjectSchema,
};
