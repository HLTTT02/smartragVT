const { query, getClient } = require('../config/database');

const SETTINGS_DEFAULTS = Object.freeze({
  profile_display_name: 'Minh Anh',
  current_semester: 'Học kỳ I, 2026 – 2027',
  weekly_goal_minutes: '480',
  flashcard_daily_new_limit: '20',
  flashcard_daily_review_limit: '100',
  flashcard_daily_goal: '30',
  flashcard_leech_threshold: '5',
  flashcard_mastered_interval_days: '21',
  ui_theme: 'light',
  ui_language: 'vi',
  daily_reminder_enabled: 'true',
  daily_reminder_time: '19:00',
  flashcard_reminder_enabled: 'true',
  rag_top_k: '5',
  rag_chunk_size: '800',
  max_file_size_mb: '20',
  default_llm_model: 'gemini-3.5-flash-lite',
});

const SettingsModel = {
  DEFAULTS: SETTINGS_DEFAULTS,

  async listAll() {
    const res = await query(
      `SELECT sc.key, sc.value, sc.description, sc.updated_by, sc.updated_at,
              a.full_name AS updated_by_name, a.username AS updated_by_username, a.deleted_at AS updated_by_deleted_at
       FROM system_configs sc
       LEFT JOIN admins a ON a.id = sc.updated_by
       ORDER BY sc.key ASC`
    );
    return res.rows;
  },

  async getAllMap() {
    // [NHÓM A]: khi bật users, kết hợp đọc từ user_settings theo user_id
    const keys = Object.keys(SETTINGS_DEFAULTS);
    const res = await query(
      'SELECT key, value, description, updated_at FROM system_configs WHERE key = ANY($1::text[])',
      [keys]
    );
    const map = { ...SETTINGS_DEFAULTS };
    for (const row of res.rows) {
      map[row.key] = row.value;
    }
    return map;
  },

  async upsertMany(entries = [], updatedBy = null) {
    if (!entries.length) return this.getAllMap();
    const client = await getClient();
    try {
      await client.query('BEGIN');
      for (const { key, value, description = null } of entries) {
        await client.query(
          `INSERT INTO system_configs (key, value, description, updated_by)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (key) DO UPDATE
           SET value = EXCLUDED.value,
               updated_by = COALESCE(EXCLUDED.updated_by, system_configs.updated_by),
               updated_at = NOW()`,
          [String(key), String(value), description, updatedBy || null]
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
    return this.getAllMap();
  },
};

module.exports = SettingsModel;
