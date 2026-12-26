const Joi = require('joi');

const generateQuizSchema = Joi.object({
  chapterTitle: Joi.string().trim().max(255).allow(null, '').optional(),
  count: Joi.number().integer().min(1).max(20).default(5),
});

const submitQuizSchema = Joi.object({
  answers: Joi.array()
    .items(
      Joi.object({
        questionId: Joi.string().uuid().required(),
        selectedIndex: Joi.number().integer().min(0).max(10).required(),
      })
    )
    .min(1)
    .required(),
});

module.exports = {
  generateQuizSchema,
  submitQuizSchema,
};
