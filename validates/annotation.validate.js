const Joi = require('joi');

const ALLOWED_COLORS = [
  'yellow',
  'orange',
  'red',
  'pink',
  'violet',
  'blue',
  'teal',
  'green',
  'brown',
  'gray',
];
const colorSchema = Joi.alternatives().try(
  Joi.string().valid(...ALLOWED_COLORS),
  Joi.string().pattern(/^#[0-9A-Fa-f]{6}$/)
);

const createAnnotationSchema = Joi.object({
  annotationType: Joi.string().valid('HIGHLIGHT', 'NOTE', 'TEXT').default('HIGHLIGHT'),
  pageNumber: Joi.number().integer().min(1).default(1),
  selectedText: Joi.string().max(5000).allow('', null).optional(),
  noteText: Joi.string().max(10000).allow('', null).optional(),
  noteContent: Joi.string().max(10000).allow('', null).optional(),
  color: colorSchema.default('yellow'),
  startOffset: Joi.number().integer().min(0).allow(null).optional(),
  endOffset: Joi.number().integer().min(0).allow(null).optional(),
  positionData: Joi.object().optional(),
});

const updateAnnotationSchema = Joi.object({
  noteText: Joi.string().max(10000).allow('', null).optional(),
  noteContent: Joi.string().max(10000).allow('', null).optional(),
  color: colorSchema.optional(),
  positionData: Joi.object().optional(),
});

module.exports = {
  createAnnotationSchema,
  updateAnnotationSchema,
};
