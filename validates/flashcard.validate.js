const Joi = require('joi');

const createFlashcardSchema = Joi.object({
  documentId: Joi.number().integer().positive().allow(null).optional(),
  subjectId: Joi.number().integer().positive().allow(null).optional(),
  chapterId: Joi.number().integer().positive().allow(null).optional(),
  front: Joi.string().trim().min(1).max(2000).required(),
  back: Joi.string().trim().min(1).max(4000).required(),
  sourcePage: Joi.number().integer().min(1).allow(null, '').optional(),
});

const generateFlashcardsSchema = Joi.object({
  chapterId: Joi.number().integer().positive().allow(null).optional(),
  count: Joi.number().integer().min(1).max(30).default(8),
  style: Joi.string().valid('concise', 'detailed').default('concise'),
});

const reviewFlashcardSchema = Joi.object({
  quality: Joi.number().integer().min(0).max(5).required(),
  durationSeconds: Joi.number().integer().min(1).max(3600).allow(null).optional(),
});

module.exports = {
  createFlashcardSchema,
  generateFlashcardsSchema,
  reviewFlashcardSchema,
};
