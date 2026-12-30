const { query } = require('../config/database');

const UserSettingsModel = {
  async findByUserId(userId) {
    const res = await query(
      `SELECT user_id, weekly_goal_minutes, language, theme,
              daily_reminder_enabled, daily_reminder_time,
              flashcard_reminder_enabled, weekly_email_report
       FROM user_settings
       WHERE user_id = $1`,
      [userId]
    );
    return res.rows[0] || null;
  },

  async ensureForUser(userId) {
    await query(
      `INSERT INTO user_settings (user_id)
       VALUES ($1)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId]
    );
    return this.findByUserId(userId);
  },

  async upsert(
    userId,
    {
      weeklyGoalMinutes,
      language,
      theme,
      dailyReminderEnabled,
      dailyReminderTime,
      flashcardReminderEnabled,
      weeklyEmailReport,
    } = {}
  ) {
    const res = await query(
      `INSERT INTO user_settings (
         user_id, weekly_goal_minutes, language, theme,
         daily_reminder_enabled, daily_reminder_time,
         flashcard_reminder_enabled, weekly_email_report
       )
       VALUES (
         $1,
         COALESCE($2, 480),
         COALESCE($3, 'vi'),
         COALESCE($4, 'light'),
         COALESCE($5, TRUE),
         COALESCE($6::time, '19:00:00'::time),
         COALESCE($7, TRUE),
         COALESCE($8, FALSE)
       )
       ON CONFLICT (user_id) DO UPDATE SET
         weekly_goal_minutes = COALESCE($2, user_settings.weekly_goal_minutes),
         language = COALESCE($3, user_settings.language),
         theme = COALESCE($4, user_settings.theme),
         daily_reminder_enabled = COALESCE($5, user_settings.daily_reminder_enabled),
         daily_reminder_time = COALESCE($6::time, user_settings.daily_reminder_time),
         flashcard_reminder_enabled = COALESCE($7, user_settings.flashcard_reminder_enabled),
         weekly_email_report = COALESCE($8, user_settings.weekly_email_report)
       RETURNING user_id, weekly_goal_minutes, language, theme,
                 daily_reminder_enabled, daily_reminder_time,
                 flashcard_reminder_enabled, weekly_email_report`,
      [
        userId,
        weeklyGoalMinutes !== undefined ? weeklyGoalMinutes : null,
        language !== undefined ? language : null,
        theme !== undefined ? theme : null,
        dailyReminderEnabled !== undefined ? dailyReminderEnabled : null,
        dailyReminderTime !== undefined ? dailyReminderTime : null,
        flashcardReminderEnabled !== undefined ? flashcardReminderEnabled : null,
        weeklyEmailReport !== undefined ? weeklyEmailReport : null,
      ]
    );
    return res.rows[0];
  },

  async resetDefaults(userId) {
    const res = await query(
      `UPDATE user_settings
       SET weekly_goal_minutes = 480,
           language = 'vi',
           theme = 'light',
           daily_reminder_enabled = TRUE,
           daily_reminder_time = '19:00:00'::time,
           flashcard_reminder_enabled = TRUE,
           weekly_email_report = FALSE
       WHERE user_id = $1
       RETURNING user_id, weekly_goal_minutes, language, theme,
                 daily_reminder_enabled, daily_reminder_time,
                 flashcard_reminder_enabled, weekly_email_report`,
      [userId]
    );
    return res.rows[0] || null;
  },
};

module.exports = UserSettingsModel;
