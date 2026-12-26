const Joi = require('joi');

const createDocumentSchema = Joi.object({
  subjectId: Joi.number().integer().positive().optional(),
  chapterId: Joi.number().integer().positive().allow('', null).optional(),
  chapterTitle: Joi.string().trim().max(255).allow('', null).optional(),
  title: Joi.string().trim().min(1).max(255).required(),
  docType: Joi.string().valid('PDF', 'NOTE', 'EXERCISE').default('PDF'),
  previewPage: Joi.number().integer().min(1).default(1),
  contentText: Joi.string().allow('', null).optional(),
});

const updateDocumentSchema = Joi.object({
  subjectId: Joi.number().integer().positive().optional(),
  chapterId: Joi.number().integer().positive().allow('', null).optional(),
  chapterTitle: Joi.string().trim().max(255).allow('', null).optional(),
  title: Joi.string().trim().min(1).max(255).optional(),
  docType: Joi.string().valid('PDF', 'NOTE', 'EXERCISE').optional(),
  previewPage: Joi.number().integer().min(1).optional(),
});

module.exports = {
  createDocumentSchema,
  updateDocumentSchema,
};
