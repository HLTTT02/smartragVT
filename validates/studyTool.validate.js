const Joi = require('joi');

const generateSummarySchema = Joi.object({
  style: Joi.string().valid('concise', 'detailed', 'exam_prep').default('concise'),
});

const generateMindmapSchema = Joi.object({
  depth: Joi.number().integer().valid(2, 3).default(3),
  maxBranches: Joi.number().integer().min(3).max(7).default(5),
});

module.exports = {
  generateSummarySchema,
  generateMindmapSchema,
};
