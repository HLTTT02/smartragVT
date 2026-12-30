const StatisticsModel = require('../models/statistics.model');
const SubjectModel = require('../models/subject.model');
const UserSettingsModel = require('../models/userSettings.model');
const FlashcardService = require('./flashcard.service');

const ACTIVITY_ORDER = [
  { type: 'READ_DOC', col: 'read_doc_seconds' },
  { type: 'FLASHCARD', col: 'flashcard_seconds' },
  { type: 'QUIZ', col: 'quiz_seconds' },
  { type: 'AI_CHAT', col: 'ai_chat_seconds' },
];

const StatisticsService = {
  async getOverview({ days = 7, subjectId = null, userId = null } = {}) {
    const safeDays = [7, 30, 90].includes(Number(days)) ? Number(days) : 7;
    const resolvedSubjectId = subjectId ? Number(subjectId) : null;

    const [
      subjects,
      userSettings,
      dailyStudy,
      currentWeekSeconds,
      flashcardProgress,
      flashcardReviewSummary,
      quizAttempts,
      weakChapters,
      subjectTableRaw,
      hasAnyData,
    ] = await Promise.all([
      SubjectModel.findAll({ userId }),
      userId ? UserSettingsModel.findByUserId(userId) : Promise.resolve(null),
      StatisticsModel.getDailyStudySeries({ days: safeDays, subjectId: resolvedSubjectId, userId }),
      StatisticsModel.getCurrentWeekStudySeconds({ userId, subjectId: resolvedSubjectId }),
      FlashcardService.getProgress({ userId, subjectId: resolvedSubjectId }),
      StatisticsModel.getFlashcardReviewSummary({ days: safeDays, subjectId: resolvedSubjectId, userId }),
      StatisticsModel.getQuizAttemptsInRange({ days: safeDays, subjectId: resolvedSubjectId, userId }),
      StatisticsModel.getWeakChapters({ days: safeDays, subjectId: resolvedSubjectId, userId, limit: 5 }),
      StatisticsModel.getSubjectMasteryTable({ days: safeDays, subjectId: resolvedSubjectId, userId }),
      StatisticsModel.hasAnyActivity(userId),
    ]);

    // 1. Thời gian học & phân bổ hoạt động (đồng bộ 100% theo ngày Asia/Ho_Chi_Minh)
    const totalStudySeconds = dailyStudy.reduce((acc, d) => acc + (d.total_seconds || 0), 0);
    const totalStudyMinutes = Math.round(totalStudySeconds / 60);
    const avgMinutesPerDay = Math.round(totalStudyMinutes / safeDays);

    const activities = ACTIVITY_ORDER.map(({ type, col }) => {
      const seconds = dailyStudy.reduce((acc, d) => acc + (d[col] || 0), 0);
      const percent = totalStudySeconds > 0 ? Math.round((seconds / totalStudySeconds) * 100) : 0;
      return {
        type,
        seconds,
        minutes: Math.round(seconds / 60),
        percent,
      };
    });

    const dailySeries = dailyStudy.map((d) => ({
      date: d.study_date,
      minutes: Math.round((d.total_seconds || 0) / 60),
      sessions: d.session_count || 0,
      byActivity: {
        READ_DOC: Math.round((d.read_doc_seconds || 0) / 60),
        FLASHCARD: Math.round((d.flashcard_seconds || 0) / 60),
        QUIZ: Math.round((d.quiz_seconds || 0) / 60),
        AI_CHAT: Math.round((d.ai_chat_seconds || 0) / 60),
      },
    }));

    // 2. Mục tiêu tuần (từ user_settings.weekly_goal_minutes)
    const goalMinutes = Math.max(1, Number(userSettings?.weekly_goal_minutes) || 480);
    const studiedWeekMinutes = Math.round((currentWeekSeconds || 0) / 60);
    const weeklyPercent = Math.min(100, Math.round((studiedWeekMinutes / goalMinutes) * 100));

    // 3. Quiz metrics & chuỗi điểm theo thời gian
    const totalQuizAttempts = quizAttempts.length;
    const avgQuizScore =
      totalQuizAttempts > 0
        ? Number(
            (
              quizAttempts.reduce((acc, a) => acc + (Number(a.score_percent) || 0), 0) /
              totalQuizAttempts
            ).toFixed(1)
          )
        : null;
    const bestQuizScore =
      totalQuizAttempts > 0
        ? Math.max(...quizAttempts.map((a) => Number(a.score_percent) || 0))
        : null;

    // 4. Flashcard retention (rating >= 3 trong khoảng lọc) & avg response time (duration_ms)
    const totalReviewsInRange = Number(flashcardReviewSummary.total_reviews) || 0;
    const rememberedInRange = Number(flashcardReviewSummary.remembered_count) || 0;
    const retentionRate =
      totalReviewsInRange > 0 ? Math.round((rememberedInRange / totalReviewsInRange) * 100) : null;
    const avgDurationMs =
      flashcardReviewSummary.avg_duration_ms !== null && flashcardReviewSummary.avg_duration_ms !== undefined
        ? Number(flashcardReviewSummary.avg_duration_ms)
        : null;

    // 5. Bảng tiến độ theo môn
    const subjectTable = subjectTableRaw.map((s) => {
      const chapterPct =
        s.status === 'COMPLETED'
          ? 100
          : s.total_chapters > 0
            ? Math.round((s.completed_chapters / s.total_chapters) * 100)
            : 0;
      return {
        id: s.id,
        name: s.name,
        status: s.status,
        color_theme: s.color_theme,
        total_chapters: s.total_chapters,
        completed_chapters: s.completed_chapters,
        chapter_percent: chapterPct,
        study_minutes: Math.round((s.study_seconds || 0) / 60),
        last_studied_at: s.last_studied_at,
      };
    });

    const hasFilteredData =
      totalStudySeconds > 0 || totalQuizAttempts > 0 || totalReviewsInRange > 0 || (flashcardProgress.totalCards || 0) > 0;

    return {
      filter: {
        days: safeDays,
        subjectId: resolvedSubjectId,
      },
      hasAnyData,
      hasFilteredData,
      subjects: subjects.map((s) => ({ id: s.id, name: s.name })),
      weeklyGoal: {
        studiedMinutes: studiedWeekMinutes,
        goalMinutes,
        percent: weeklyPercent,
        remainingMinutes: Math.max(0, goalMinutes - studiedWeekMinutes),
      },
      studyTime: {
        totalSeconds: totalStudySeconds,
        totalMinutes: totalStudyMinutes,
        totalHours: Number((totalStudyMinutes / 60).toFixed(1)),
        avgMinutesPerDay,
        dailySeries,
        activities,
      },
      flashcards: {
        totalCards: flashcardProgress.totalCards || 0,
        dueToday: flashcardProgress.dueToday || 0,
        leechCount: flashcardProgress.leechCount || 0,
        byState: flashcardProgress.byState || { NEW: 0, LEARNING: 0, REVIEW: 0, MASTERED: 0 },
        retentionRate,
        retentionRule: 'rating >= 3 (Khó / Được / Dễ trên thang SM-2 0–5)',
        totalReviewsInRange,
        avgDurationMs,
        streakDays: flashcardProgress.streakDays || 0,
      },
      quizzes: {
        totalAttempts: totalQuizAttempts,
        avgScorePercent: avgQuizScore,
        bestScorePercent: bestQuizScore,
        attemptsSeries: quizAttempts,
      },
      weakChapters,
      subjectTable,
    };
  },
};

module.exports = StatisticsService;
