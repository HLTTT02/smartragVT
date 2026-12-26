const QuizAttemptAnswerModel = require('../models/quizAttemptAnswer.model');
const FlashcardModel = require('../models/flashcard.model');
const ChunkModel = require('../models/chunk.model');
const UserModel = require('../models/user.model');
const SubjectModel = require('../models/subject.model');
const DocumentModel = require('../models/document.model');
const SubjectService = require('./subject.service');

const AnalyticsService = {
  async getWeakChapters(subjectId, user) {
    if (user) {
      await SubjectService.getOwnedSubject(subjectId, user);
    }

    const [quizChapterStats, flashcardStats, chapters] = await Promise.all([
      QuizAttemptAnswerModel.getChapterAccuracyBySubject(subjectId),
      FlashcardModel.getChapterStats(subjectId),
      ChunkModel.listChapters(subjectId),
    ]);

    const chapterMap = new Map();

    const ensureChapter = (title) => {
      const key = title || 'Chung';
      if (!chapterMap.has(key)) {
        chapterMap.set(key, {
          chapterTitle: key,
          quizCorrect: 0,
          quizTotal: 0,
          quizAccuracy: null,
          totalCards: 0,
          dueCards: 0,
          avgEaseFactor: null,
          weaknessScore: 0,
          status: 'no_data',
        });
      }
      return chapterMap.get(key);
    };

    for (const ch of chapters) {
      ensureChapter(ch.chapter_title);
    }

    for (const stat of quizChapterStats) {
      const entry = ensureChapter(stat.chapter_title);
      entry.quizCorrect += stat.correct_answered || 0;
      entry.quizTotal += stat.total_answered || 0;
    }

    for (const fc of flashcardStats) {
      const entry = ensureChapter(fc.chapter_title);
      entry.totalCards = fc.total_cards;
      entry.dueCards = fc.due_cards || 0;
      entry.avgEaseFactor = fc.avg_ease_factor;
    }

    const result = Array.from(chapterMap.values()).map((entry) => {
      if (entry.quizTotal > 0) {
        entry.quizAccuracy = Math.round((entry.quizCorrect / entry.quizTotal) * 100);
      }

      const quizPenalty = entry.quizAccuracy !== null ? 100 - entry.quizAccuracy : 0;
      const easePenalty =
        entry.avgEaseFactor !== null && entry.avgEaseFactor < 2.2
          ? Math.round((2.5 - entry.avgEaseFactor) * 40)
          : 0;
      entry.weaknessScore = Math.min(100, quizPenalty + easePenalty);

      if (entry.quizTotal === 0 && entry.totalCards === 0) {
        entry.status = 'no_data';
      } else if (
        (entry.quizAccuracy !== null && entry.quizAccuracy < 60) ||
        (entry.avgEaseFactor !== null && entry.avgEaseFactor < 1.8)
      ) {
        entry.status = 'weak';
      } else if (entry.quizAccuracy !== null && entry.quizAccuracy < 80) {
        entry.status = 'moderate';
      } else {
        entry.status = 'strong';
      }

      return entry;
    });

    result.sort((a, b) => b.weaknessScore - a.weaknessScore);
    return result;
  },

  async getAdminOverview() {
    const [users, subjects, documents] = await Promise.all([
      UserModel.listAll(),
      SubjectModel.listAllWithStats(),
      DocumentModel.listAll(),
    ]);

    return {
      stats: {
        totalUsers: users.length,
        totalSubjects: subjects.length,
        totalDocuments: documents.length,
        indexedDocuments: documents.filter((d) => d.status === 'indexed').length,
      },
      users,
      subjects,
      documents,
    };
  },
};

module.exports = AnalyticsService;
