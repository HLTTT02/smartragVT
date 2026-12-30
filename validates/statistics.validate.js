const Joi = require('joi');

const statisticsOverviewQuerySchema = Joi.object({
  days: Joi.number().integer().valid(7, 30, 90).default(7),
  subjectId: Joi.number().integer().positive().allow('', null).optional(),
});

module.exports = {
  statisticsOverviewQuerySchema,
};
