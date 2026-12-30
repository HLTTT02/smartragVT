const { query } = require('../config/database');

const FLASHCARD_DEFAULTS = Object.freeze({
  flashcard_daily_new_limit: 20,
  flashcard_daily_review_limit: 100,
  flashcard_daily_goal: 30,
  flashcard_leech_threshold: 5,
  flashcard_mastered_interval_days: 21,
});

const SystemConfigModel = {
  async getMany(keys = []) {
    if (!keys.length) return {};
    const res = await query(
      'SELECT key, value FROM system_configs WHERE key = ANY($1::text[])',
      [keys]
    );
    const map = {};
    for (const row of res.rows) {
      map[row.key] = row.value;
    }
    return map;
  },

  /**
   * Đọc cài đặt học Flashcard từ system_configs.
   * // [NHÓM A]: Khi bật bảng user_settings, ưu tiên đọc giới hạn cá nhân từ user_settings theo user_id
   *              và dùng system_configs làm giá trị mặc định toàn hệ thống.
   */
  async getFlashcardSettings() {
    const keys = Object.keys(FLASHCARD_DEFAULTS);
    const raw = await this.getMany(keys);
    const parsePosInt = (key) => {
      const n = parseInt(raw[key], 10);
      return Number.isInteger(n) && n > 0 ? n : FLASHCARD_DEFAULTS[key];
    };

    return {
      dailyNewLimit: parsePosInt('flashcard_daily_new_limit'),
      dailyReviewLimit: parsePosInt('flashcard_daily_review_limit'),
      dailyGoal: parsePosInt('flashcard_daily_goal'),
      leechThreshold: parsePosInt('flashcard_leech_threshold'),
      masteredIntervalDays: parsePosInt('flashcard_mastered_interval_days'),
    };
  },
};

module.exports = SystemConfigModel;
