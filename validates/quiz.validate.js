const Joi = require('joi');

const generateQuizSchema = Joi.object({
  subjectId: Joi.number().integer().positive().allow(null).optional(),
  documentId: Joi.number().integer().positive().allow(null).optional(),
  chapterId: Joi.number().integer().positive().allow(null).optional(),
  chapterTitle: Joi.string().trim().max(255).allow(null, '').optional(),
  title: Joi.string().trim().max(255).allow(null, '').optional(),
  count: Joi.number().integer().min(1).max(30).default(10),
  questionType: Joi.string().valid('single', 'boolean').default('single'),
  difficulty: Joi.string().valid('easy', 'medium', 'hard').default('medium'),
});

const submitQuizSchema = Joi.object({
  answers: Joi.array()
    .items(
      Joi.object({
        questionId: Joi.number().integer().positive(),
        question_id: Joi.number().integer().positive(),
        chosenOption: Joi.string().trim().max(20).allow(null, ''),
        chosen_option: Joi.string().trim().max(20).allow(null, ''),
        selectedOption: Joi.string().trim().max(20).allow(null, ''),
      }).or('questionId', 'question_id')
    )
    .default([]),
  durationSeconds: Joi.number().min(0).allow(null).optional(),
});

module.exports = {
  generateQuizSchema,
  submitQuizSchema,
};
