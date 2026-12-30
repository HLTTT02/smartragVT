const Joi = require('joi');

const createMyTicketSchema = Joi.object({
  category: Joi.string()
    .valid('BUG', 'AI_QUALITY', 'ACCOUNT', 'OTHER')
    .default('OTHER')
    .messages({
      'any.only': 'Danh mục yêu cầu không hợp lệ',
    }),
  subject: Joi.string()
    .trim()
    .min(3)
    .max(255)
    .required()
    .messages({
      'string.empty': 'Vui lòng nhập tiêu đề yêu cầu',
      'string.min': 'Tiêu đề cần ít nhất 3 ký tự',
      'string.max': 'Tiêu đề không được vượt quá 255 ký tự',
      'any.required': 'Vui lòng nhập tiêu đề yêu cầu',
    }),
  description: Joi.string()
    .trim()
    .min(5)
    .max(4000)
    .required()
    .messages({
      'string.empty': 'Vui lòng nhập nội dung chi tiết',
      'string.min': 'Nội dung chi tiết cần ít nhất 5 ký tự',
      'string.max': 'Nội dung chi tiết không được vượt quá 4.000 ký tự',
      'any.required': 'Vui lòng nhập nội dung chi tiết',
    }),
});

const listMyTicketsQuerySchema = Joi.object({
  status: Joi.string().valid('OPEN', 'IN_PROGRESS', 'RESOLVED', '').optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(50).default(6),
});

const ticketIdParamSchema = Joi.object({
  id: Joi.number().integer().positive().required().messages({
    'number.base': 'Mã phiếu hỗ trợ không hợp lệ',
    'number.positive': 'Mã phiếu hỗ trợ không hợp lệ',
  }),
});

module.exports = {
  createMyTicketSchema,
  listMyTicketsQuerySchema,
  ticketIdParamSchema,
};
