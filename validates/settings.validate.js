const Joi = require('joi');

const updateSettingsSchema = Joi.object({
  profile: Joi.object({
    displayName: Joi.string().trim().min(1).max(100).optional(),
    currentSemester: Joi.string().trim().min(1).max(100).optional(),
  }).optional(),

  studyGoals: Joi.object({
    weeklyGoalMinutes: Joi.number().integer().min(30).max(4200).optional(),
    flashcardDailyNewLimit: Joi.number().integer().min(1).max(200).optional(),
    flashcardDailyReviewLimit: Joi.number().integer().min(5).max(1000).optional(),
    flashcardDailyGoal: Joi.number().integer().min(5).max(500).optional(),
    flashcardLeechThreshold: Joi.number().integer().min(2).max(20).optional(),
    flashcardMasteredIntervalDays: Joi.number().integer().min(7).max(180).optional(),
  }).optional(),

  appearance: Joi.object({
    theme: Joi.string().valid('light', 'dark').optional(),
    language: Joi.string().valid('vi', 'en').optional(),
    dailyReminderEnabled: Joi.boolean().optional(),
    dailyReminderTime: Joi.string()
      .pattern(/^([01]\d|2[0-3]):[0-5]\d$/)
      .optional(),
    flashcardReminderEnabled: Joi.boolean().optional(),
    weeklyEmailReport: Joi.boolean().optional(),
  }).optional(),

  aiRag: Joi.object({
    ragTopK: Joi.number().integer().min(1).max(15).optional(),
    ragChunkSize: Joi.number().integer().min(300).max(2000).optional(),
    maxFileSizeMb: Joi.number().integer().min(5).max(50).optional(),
    defaultLlmModel: Joi.string().trim().min(2).max(100).optional(),
  }).optional(),
}).min(1);

module.exports = {
  updateSettingsSchema,
};
