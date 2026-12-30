const DashboardModel = require('../models/dashboard.model');
const SubjectModel = require('../models/subject.model');
const QuizAttemptModel = require('../models/quizAttempt.model');
const FlashcardService = require('./flashcard.service');
const SettingsService = require('./settings.service');

const DOW_LABELS = ['', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const DashboardService = {
  async getOverview({ userId = null } = {}) {
    const [
      subjects,
      docStats,
      recentDocuments,
      flashcardProgress,
      quizMetrics,
      weeklyStudyMinutes,
      last7DaysRaw,
      weakChapters,
      settings,
    ] = await Promise.all([
      SubjectModel.findAll({ userId }),
      DashboardModel.getDocumentStats(userId),
      DashboardModel.getRecentDocuments(4, userId),
      FlashcardService.getProgress({ userId }),
      QuizAttemptModel.getOverviewMetrics({ userId }),
      DashboardModel.getWeeklyStudyMinutes(userId),
      DashboardModel.getLast7DaysStudy(userId),
      DashboardModel.getWeakestChapters(3, userId),
      SettingsService.getSettings(userId),
    ]);

    const subjectRows = subjects.map((s) => {
      const totalCh = Number(s.chapter_count || 0);
      const doneCh = Number(s.completed_chapters || 0);
      const progress =
        s.status === 'COMPLETED' ? 100 : totalCh > 0 ? Math.round((doneCh / totalCh) * 100) : 0;
      const state =
        s.status === 'COMPLETED' || progress >= 100
          ? 'completed'
          : s.last_studied_at || progress > 0
            ? 'active'
            : 'not_started';
      return {
        ...s,
        progress,
        learningState: state,
      };
    });

    const weeklyGoalMinutes = settings.studyGoals.weeklyGoalMinutes || 480;
    const weeklyGoalPercent = Math.min(
      100,
      Math.round((weeklyStudyMinutes / Math.max(1, weeklyGoalMinutes)) * 100)
    );

    const last7Days = last7DaysRaw.map((d) => ({
      date: d.study_date,
      label: DOW_LABELS[d.iso_dow] || d.study_date.slice(5),
      minutes: Math.round((d.total_seconds || 0) / 60),
      seconds: d.total_seconds || 0,
    }));

    return {
      kpis: {
        totalSubjects: subjectRows.length,
        activeSubjects: subjectRows.filter((s) => s.learningState === 'active').length,
        completedSubjects: subjectRows.filter((s) => s.learningState === 'completed').length,
        totalDocuments: docStats?.total_documents || 0,
        indexedDocuments: docStats?.indexed_documents || 0,
        dueFlashcardsToday: flashcardProgress.dueToday,
        reviewedFlashcardsToday: flashcardProgress.reviewedToday,
        flashcardDailyGoal: flashcardProgress.dailyGoal,
        streakDays: flashcardProgress.streakDays,
        avgQuizScore: quizMetrics?.avg_score_percent ?? null,
        totalQuizAttempts: quizMetrics?.total_attempts || 0,
      },
      weeklyGoal: {
        studiedMinutes: weeklyStudyMinutes,
        goalMinutes: weeklyGoalMinutes,
        percent: weeklyGoalPercent,
        days: last7Days,
      },
      recentDocuments,
      alerts: {
        dueFlashcards: flashcardProgress.dueToday,
        leechFlashcards: flashcardProgress.leechCount,
        weakestChapter: weakChapters[0] || null,
        weakChapters,
      },
      subjects: subjectRows.slice(0, 6),
    };
  },
};

module.exports = DashboardService;
