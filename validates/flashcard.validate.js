const Joi = require('joi');

const CARD_TYPES = ['BASIC', 'CLOZE', 'REVERSED'];
const CARD_SOURCES = ['MANUAL', 'AI'];
const RATING_BUTTONS = ['again', 'hard', 'good', 'easy'];

const tagsSchema = Joi.array()
  .items(Joi.string().trim().min(1).max(40))
  .max(15)
  .optional();

const manualCardItemSchema = Joi.object({
  front: Joi.string().trim().min(1).max(2000).required(),
  back: Joi.string().trim().min(1).max(4000).required(),
  sourcePage: Joi.number().integer().min(1).allow(null, '').optional(),
  chapterId: Joi.number().integer().positive().allow(null).optional(),
  cardType: Joi.string().valid(...CARD_TYPES).default('BASIC'),
  tags: tagsSchema,
  imageUrl: Joi.string().uri().max(1000).allow(null, '').optional(),
  orderIndex: Joi.number().integer().positive().allow(null).optional(),
});

const createFlashcardSchema = Joi.object({
  documentId: Joi.number().integer().positive().allow(null).optional(),
  subjectId: Joi.number().integer().positive().allow(null).optional(),
  chapterId: Joi.number().integer().positive().allow(null).optional(),
  front: Joi.string().trim().min(1).max(2000).when('cards', {
    is: Joi.exist(),
    then: Joi.optional(),
    otherwise: Joi.required(),
  }),
  back: Joi.string().trim().min(1).max(4000).when('cards', {
    is: Joi.exist(),
    then: Joi.optional(),
    otherwise: Joi.required(),
  }),
  sourcePage: Joi.number().integer().min(1).allow(null, '').optional(),
  cardType: Joi.string().valid(...CARD_TYPES).default('BASIC'),
  tags: tagsSchema,
  source: Joi.string().valid(...CARD_SOURCES).default('MANUAL'),
  imageUrl: Joi.string().uri().max(1000).allow(null, '').optional(),
  orderIndex: Joi.number().integer().positive().allow(null).optional(),
  cards: Joi.array().items(manualCardItemSchema).min(1).max(50).optional(),
});

const updateFlashcardSchema = Joi.object({
  front: Joi.string().trim().min(1).max(2000).optional(),
  back: Joi.string().trim().min(1).max(4000).optional(),
  sourcePage: Joi.number().integer().min(1).allow(null, '').optional(),
  chapterId: Joi.number().integer().positive().allow(null).optional(),
  cardType: Joi.string().valid(...CARD_TYPES).optional(),
  tags: tagsSchema,
  imageUrl: Joi.string().uri().max(1000).allow(null, '').optional(),
  orderIndex: Joi.number().integer().positive().optional(),
  isLeech: Joi.boolean().optional(),
}).min(1);

const generateFlashcardsSchema = Joi.object({
  chapterId: Joi.number().integer().positive().allow(null).optional(),
  count: Joi.number().integer().min(1).max(30).default(8),
  style: Joi.string().valid('concise', 'detailed').default('concise'),
});

const reviewFlashcardSchema = Joi.object({
  quality: Joi.number().integer().min(0).max(5).optional(),
  rating: Joi.number().integer().min(0).max(5).optional(),
  button: Joi.string().valid(...RATING_BUTTONS).optional(),
  durationMs: Joi.number().integer().min(1).max(3600000).allow(null).optional(),
  durationSeconds: Joi.number().integer().min(1).max(3600).allow(null).optional(),
}).or('quality', 'rating', 'button');

module.exports = {
  createFlashcardSchema,
  updateFlashcardSchema,
  generateFlashcardsSchema,
  reviewFlashcardSchema,
};
