const Joi = require('joi');

const createSessionSchema = Joi.object({
  title: Joi.string().trim().min(1).max(200).optional(),
});

const askSchema = Joi.object({
  sessionId: Joi.string().uuid().allow(null, '').optional(),
  question: Joi.string().trim().min(1).max(4000).required(),
});

module.exports = {
  createSessionSchema,
  askSchema,
};
