const Joi = require('joi');

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

const createTextBoxSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  content: Joi.string().trim().min(1).max(5000).required(),
  color: Joi.string().pattern(HEX_COLOR_RE).default('#1F1D36'),
  font_size: Joi.number().integer().min(10).max(48).default(16),
  bold: Joi.boolean().default(false),
  x: Joi.number().min(0).max(100).default(32),
  y: Joi.number().min(0).max(100).default(42),
  width: Joi.number().min(8).max(96).default(36),
  height: Joi.number().min(28).max(1200).allow(null).optional(),
});

const updateTextBoxSchema = Joi.object({
  page: Joi.number().integer().min(1).optional(),
  content: Joi.string().trim().min(1).max(5000).optional(),
  color: Joi.string().pattern(HEX_COLOR_RE).optional(),
  font_size: Joi.number().integer().min(10).max(48).optional(),
  bold: Joi.boolean().optional(),
  x: Joi.number().min(0).max(100).optional(),
  y: Joi.number().min(0).max(100).optional(),
  width: Joi.number().min(8).max(96).optional(),
  height: Joi.number().min(28).max(1200).allow(null).optional(),
});

module.exports = {
  createTextBoxSchema,
  updateTextBoxSchema,
};
