const Joi = require('joi');

const createChapterSchema = Joi.object({
  subjectId: Joi.number().integer().positive().required(),
  orderIndex: Joi.number().integer().positive().optional(),
  title: Joi.string().trim().min(1).max(255).required(),
  summaryNote: Joi.string().trim().allow('', null).optional(),
  isCompleted: Joi.boolean().optional(),
});

const updateChapterSchema = Joi.object({
  orderIndex: Joi.number().integer().positive().optional(),
  title: Joi.string().trim().min(1).max(255).optional(),
  summaryNote: Joi.string().trim().allow('', null).optional(),
  isCompleted: Joi.boolean().optional(),
});

module.exports = {
  createChapterSchema,
  updateChapterSchema,
};
