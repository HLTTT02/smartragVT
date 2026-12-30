const Joi = require('joi');

const dateIsoRegex = /^\d{4}-\d{2}-\d{2}$/;

const updateConfigsSchema = Joi.object({
  max_file_size_mb: Joi.number().integer().min(1).max(100),
  max_docs_per_user: Joi.number().integer().min(1).max(1000),
  rag_chunk_size: Joi.number().integer().min(200).max(4000),
  rag_chunk_overlap: Joi.number().integer().min(0).max(1000),
  rag_top_k: Joi.number().integer().min(1).max(20),
  rag_embedding_model: Joi.string().trim().min(2).max(100),
  rag_embedding_dimensions: Joi.number().integer().min(64).max(3072),
  default_llm_model: Joi.string().trim().min(2).max(100),
  ai_usage_retention_days: Joi.number().integer().min(7).max(3650),
  rag_max_context_chars: Joi.number().integer().min(2000).max(100000),
  flashcard_daily_new_limit: Joi.number().integer().min(1).max(500),
  flashcard_daily_review_limit: Joi.number().integer().min(5).max(1000),
  flashcard_daily_goal: Joi.number().integer().min(1).max(500),
  flashcard_leech_threshold: Joi.number().integer().min(2).max(30),
  flashcard_mastered_interval_days: Joi.number().integer().min(7).max(365),
}).min(1);

const listAiLogsQuerySchema = Joi.object({
  actionType: Joi.string().valid('CHAT', 'EMBEDDING', 'SUMMARY', 'GENERATE_QUIZ', 'GENERATE_FLASHCARD', '').optional(),
  modelName: Joi.string().trim().max(100).allow('').optional(),
  status: Joi.string().valid('SUCCESS', 'ERROR', '').optional(),
  fromDate: Joi.string().pattern(dateIsoRegex).allow('').optional(),
  toDate: Joi.string().pattern(dateIsoRegex).allow('').optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(5).max(100).default(25),
});

const listDocumentsQuerySchema = Joi.object({
  status: Joi.string().valid('PENDING', 'PROCESSING', 'INDEXED', 'FAILED', '').optional(),
  docType: Joi.string().valid('PDF', 'NOTE', 'EXERCISE', '').optional(),
  fromDate: Joi.string().pattern(dateIsoRegex).allow('').optional(),
  toDate: Joi.string().pattern(dateIsoRegex).allow('').optional(),
  includeDeleted: Joi.boolean().default(false),
  q: Joi.string().trim().max(150).allow('').optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(5).max(100).default(20),
});

const listTicketsQuerySchema = Joi.object({
  status: Joi.string().valid('OPEN', 'IN_PROGRESS', 'RESOLVED', '').optional(),
  category: Joi.string().valid('BUG', 'AI_QUALITY', 'ACCOUNT', 'OTHER', '').optional(),
  fromDate: Joi.string().pattern(dateIsoRegex).allow('').optional(),
  toDate: Joi.string().pattern(dateIsoRegex).allow('').optional(),
  q: Joi.string().trim().max(150).allow('').optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(5).max(100).default(20),
});

const updateTicketSchema = Joi.object({
  status: Joi.string().valid('OPEN', 'IN_PROGRESS', 'RESOLVED').optional(),
  adminReply: Joi.string().trim().max(4000).allow('').optional(),
}).min(1);

const listAuditLogsQuerySchema = Joi.object({
  adminId: Joi.number().integer().positive().empty('').optional(),
  action: Joi.string().trim().max(100).allow('').optional(),
  targetType: Joi.string().trim().max(50).allow('').optional(),
  fromDate: Joi.string().pattern(dateIsoRegex).allow('').optional(),
  toDate: Joi.string().pattern(dateIsoRegex).allow('').optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(5).max(100).default(25),
});

const analyticsQuerySchema = Joi.object({
  days: Joi.number().integer().valid(7, 30, 90).default(30),
});

const createSupportTicketSchema = Joi.object({
  category: Joi.string().valid('BUG', 'AI_QUALITY', 'ACCOUNT', 'OTHER').default('OTHER'),
  subject: Joi.string().trim().min(3).max(255).required(),
  description: Joi.string().trim().min(5).max(4000).required(),
});

const listUsersQuerySchema = Joi.object({
  q: Joi.string().trim().max(150).allow('').optional(),
  status: Joi.string().valid('ACTIVE', 'LOCKED', '').optional(),
  deleted: Joi.string().valid('exclude', 'only').default('exclude'),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(5).max(100).default(20),
});

const updateUserStatusSchema = Joi.object({
  status: Joi.string().valid('ACTIVE', 'LOCKED').required(),
});

const resetUserPasswordSchema = Joi.object({
  newPassword: Joi.string().min(6).max(128).required(),
});

module.exports = {
  updateConfigsSchema,
  listAiLogsQuerySchema,
  listDocumentsQuerySchema,
  listTicketsQuerySchema,
  updateTicketSchema,
  listAuditLogsQuerySchema,
  analyticsQuerySchema,
  createSupportTicketSchema,
  listUsersQuerySchema,
  updateUserStatusSchema,
  resetUserPasswordSchema,
};
