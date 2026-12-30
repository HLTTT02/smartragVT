const SettingsModel = require('../models/settings.model');
const UserModel = require('../models/user.model');
const UserSettingsModel = require('../models/userSettings.model');
const { ForbiddenError, UnauthorizedError } = require('../core/response/error-response');

const SYSTEM_ONLY_GOAL_KEYS = [
  'flashcardDailyNewLimit',
  'flashcardDailyReviewLimit',
  'flashcardDailyGoal',
  'flashcardLeechThreshold',
  'flashcardMasteredIntervalDays',
];

function parseBool(v, fallback = true) {
  if (v === undefined || v === null) return fallback;
  if (typeof v === 'boolean') return v;
  return String(v).toLowerCase() === 'true';
}

function parseIntSafe(v, fallback) {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeTimeHHMM(val, fallback = '19:00') {
  if (!val) return fallback;
  const m = String(val).match(/^(\d{2}:\d{2})/);
  return m ? m[1] : fallback;
}

function formatGroupedSettings(sysMap, userRow = null, userSettingsRow = null) {
  return {
    profile: {
      displayName: (userRow && userRow.display_name) || sysMap.profile_display_name || 'Minh Anh',
      currentSemester:
        (userRow && userRow.current_semester) || sysMap.current_semester || 'Học kỳ I, 2026 – 2027',
    },
    studyGoals: {
      weeklyGoalMinutes: parseIntSafe(
        userSettingsRow ? userSettingsRow.weekly_goal_minutes : sysMap.weekly_goal_minutes,
        480
      ),
      flashcardDailyNewLimit: parseIntSafe(sysMap.flashcard_daily_new_limit, 20),
      flashcardDailyReviewLimit: parseIntSafe(sysMap.flashcard_daily_review_limit, 100),
      flashcardDailyGoal: parseIntSafe(sysMap.flashcard_daily_goal, 30),
      flashcardLeechThreshold: parseIntSafe(sysMap.flashcard_leech_threshold, 5),
      flashcardMasteredIntervalDays: parseIntSafe(sysMap.flashcard_mastered_interval_days, 21),
    },
    appearance: {
      theme:
        (userSettingsRow ? userSettingsRow.theme : sysMap.ui_theme) === 'dark' ? 'dark' : 'light',
      language:
        (userSettingsRow ? userSettingsRow.language : sysMap.ui_language) === 'en' ? 'en' : 'vi',
      dailyReminderEnabled: parseBool(
        userSettingsRow ? userSettingsRow.daily_reminder_enabled : sysMap.daily_reminder_enabled,
        true
      ),
      dailyReminderTime: normalizeTimeHHMM(
        userSettingsRow ? userSettingsRow.daily_reminder_time : sysMap.daily_reminder_time,
        '19:00'
      ),
      flashcardReminderEnabled: parseBool(
        userSettingsRow
          ? userSettingsRow.flashcard_reminder_enabled
          : sysMap.flashcard_reminder_enabled,
        true
      ),
      weeklyEmailReport: parseBool(
        userSettingsRow ? userSettingsRow.weekly_email_report : false,
        false
      ),
    },
    aiRag: {
      ragTopK: parseIntSafe(sysMap.rag_top_k, 5),
      ragChunkSize: parseIntSafe(sysMap.rag_chunk_size, 800),
      maxFileSizeMb: parseIntSafe(sysMap.max_file_size_mb, 20),
      defaultLlmModel: sysMap.default_llm_model || 'gemini-3.5-flash-lite',
    },
  };
}

const SettingsService = {
  async getSettings(userId = null) {
    const [sysMap, userRow, userSettingsRow] = await Promise.all([
      SettingsModel.getAllMap(),
      userId ? UserModel.findById(userId) : Promise.resolve(null),
      userId ? UserSettingsModel.ensureForUser(userId) : Promise.resolve(null),
    ]);
    return formatGroupedSettings(sysMap, userRow, userSettingsRow);
  },

  async updateSettings(userId, payload = {}) {
    if (!userId) {
      throw new UnauthorizedError('Vui lòng đăng nhập để thay đổi cài đặt cá nhân');
    }

    // Chặn tuyệt đối tài khoản học viên ghi vào bảng system_configs ở tầng server
    const hasSystemGoalKeys =
      payload.studyGoals &&
      SYSTEM_ONLY_GOAL_KEYS.some((k) => payload.studyGoals[k] !== undefined);
    if (payload.aiRag !== undefined || hasSystemGoalKeys) {
      throw new ForbiddenError(
        'Tài khoản học viên không có quyền thay đổi cấu hình hệ thống (system_configs). Vui lòng liên hệ Quản trị viên.'
      );
    }

    if (
      payload.profile &&
      (payload.profile.displayName !== undefined || payload.profile.currentSemester !== undefined)
    ) {
      await UserModel.updateProfile(userId, {
        displayName: payload.profile.displayName,
        currentSemester: payload.profile.currentSemester,
      });
    }

    const userSettingsPatch = {};
    if (payload.studyGoals && payload.studyGoals.weeklyGoalMinutes !== undefined) {
      userSettingsPatch.weeklyGoalMinutes = payload.studyGoals.weeklyGoalMinutes;
    }
    if (payload.appearance) {
      if (payload.appearance.theme !== undefined) {
        userSettingsPatch.theme = payload.appearance.theme;
      }
      if (payload.appearance.language !== undefined) {
        userSettingsPatch.language = payload.appearance.language;
      }
      if (payload.appearance.dailyReminderEnabled !== undefined) {
        userSettingsPatch.dailyReminderEnabled = payload.appearance.dailyReminderEnabled;
      }
      if (payload.appearance.dailyReminderTime !== undefined) {
        userSettingsPatch.dailyReminderTime = payload.appearance.dailyReminderTime;
      }
      if (payload.appearance.flashcardReminderEnabled !== undefined) {
        userSettingsPatch.flashcardReminderEnabled = payload.appearance.flashcardReminderEnabled;
      }
      if (payload.appearance.weeklyEmailReport !== undefined) {
        userSettingsPatch.weeklyEmailReport = payload.appearance.weeklyEmailReport;
      }
    }

    if (Object.keys(userSettingsPatch).length > 0) {
      await UserSettingsModel.upsert(userId, userSettingsPatch);
    }

    return this.getSettings(userId);
  },

  async resetSettings(userId) {
    if (!userId) {
      throw new UnauthorizedError('Vui lòng đăng nhập để khôi phục cài đặt cá nhân');
    }
    await UserSettingsModel.ensureForUser(userId);
    await UserSettingsModel.resetDefaults(userId);
    return this.getSettings(userId);
  },
};

module.exports = SettingsService;
