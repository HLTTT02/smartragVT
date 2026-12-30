const { getClient } = require('../config/database');
const ChapterModel = require('../models/chapter.model');
const ChunkModel = require('../models/chunk.model');
const DocumentModel = require('../models/document.model');
const SubjectModel = require('../models/subject.model');
const FlashcardModel = require('../models/flashcard.model');
const FlashcardReviewModel = require('../models/flashcardReview.model');
const StudySessionModel = require('../models/studySession.model');
const SystemConfigModel = require('../models/systemConfig.model');
const AIService = require('./ai.service');
const SrsService = require('./srs.service');
const { BadRequestError, NotFoundError } = require('../core/response/error-response');

async function resolveAndValidateOwnership({ documentId = null, subjectId = null, chapterId = null }) {
  let resolvedSubjectId = subjectId ? Number(subjectId) : null;
  let resolvedChapterId = chapterId ? Number(chapterId) : null;
  let doc = null;

  if (documentId) {
    doc = await DocumentModel.findById(documentId);
    if (!doc) throw new NotFoundError('Không tìm thấy tài liệu');
    if (resolvedSubjectId && Number(doc.subject_id) !== resolvedSubjectId) {
      throw new BadRequestError('Tài liệu không thuộc môn học đã chọn');
    }
    resolvedSubjectId = Number(doc.subject_id);
    if (!resolvedChapterId && doc.chapter_id) resolvedChapterId = Number(doc.chapter_id);
  }

  if (!resolvedSubjectId) {
    throw new BadRequestError('Vui lòng chọn tài liệu hoặc môn học cho thẻ flashcard');
  }

  if (resolvedChapterId) {
    const chapter = await ChapterModel.findById(resolvedChapterId);
    if (!chapter) throw new NotFoundError('Không tìm thấy chương học');
    if (Number(chapter.subject_id) !== resolvedSubjectId) {
      throw new BadRequestError('Chương học không thuộc cùng môn học với thẻ flashcard');
    }
  }

  return {
    subjectId: resolvedSubjectId,
    documentId: documentId ? Number(documentId) : null,
    chapterId: resolvedChapterId,
    doc,
  };
}

const FlashcardService = {
  async createManual({
    userId = null,
    documentId = null,
    subjectId = null,
    chapterId = null,
    front,
    back,
    sourcePage = null,
    cardType = 'BASIC',
    tags = [],
    source = 'MANUAL',
    imageUrl = null,
    orderIndex = null,
  }) {
    const scope = await resolveAndValidateOwnership({ documentId, subjectId, chapterId });

    return FlashcardModel.create({
      userId,
      subjectId: scope.subjectId,
      documentId: scope.documentId,
      chapterId: scope.chapterId,
      front,
      back,
      sourcePage: sourcePage ? Number(sourcePage) : null,
      cardType,
      tags,
      source,
      imageUrl,
      orderIndex,
    });
  },

  async createManyManual({ userId = null, documentId = null, subjectId = null, chapterId = null, cards = [] }) {
    const scope = await resolveAndValidateOwnership({ documentId, subjectId, chapterId });

    const validCards = [];
    for (const c of cards || []) {
      const front = String(c.front || '').trim();
      const back = String(c.back || '').trim();
      if (!front || !back) continue;

      let cardChapterId = c.chapterId ? Number(c.chapterId) : scope.chapterId;
      if (cardChapterId && cardChapterId !== scope.chapterId) {
        const ch = await ChapterModel.findById(cardChapterId);
        if (!ch || Number(ch.subject_id) !== scope.subjectId) {
          throw new BadRequestError('Chương học của thẻ không thuộc cùng môn học');
        }
      }

      validCards.push({
        front,
        back,
        sourcePage: c.sourcePage ? Number(c.sourcePage) : null,
        chapterId: cardChapterId,
        cardType: c.cardType || 'BASIC',
        tags: c.tags || [],
        imageUrl: c.imageUrl || null,
        orderIndex: c.orderIndex || null,
        source: 'MANUAL',
      });
    }

    if (!validCards.length) {
      throw new BadRequestError('Cần ít nhất 1 thẻ có đầy đủ Mặt trước và Mặt sau');
    }

    const client = await getClient();
    try {
      await client.query('BEGIN');
      const created = await FlashcardModel.createMany(
        {
          userId,
          subjectId: scope.subjectId,
          documentId: scope.documentId,
          chapterId: scope.chapterId,
          source: 'MANUAL',
          cards: validCards,
        },
        client
      );
      await client.query('COMMIT');
      return created;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },

  async updateCard(cardId, payload, userId = null) {
    const existing = await FlashcardModel.findById(cardId);
    if (!existing || (userId && existing.user_id && Number(existing.user_id) !== Number(userId))) {
      throw new NotFoundError('Không tìm thấy thẻ flashcard');
    }

    if (payload.chapterId !== undefined && payload.chapterId !== null) {
      const ch = await ChapterModel.findById(payload.chapterId);
      if (!ch) throw new NotFoundError('Không tìm thấy chương học');
      if (Number(ch.subject_id) !== Number(existing.subject_id)) {
        throw new BadRequestError('Chương học không thuộc cùng môn học với thẻ');
      }
    }

    return FlashcardModel.update(cardId, payload);
  },

  async list(filters = {}) {
    // [NHÓM A]: lọc theo user_id
    const settings = await SystemConfigModel.getFlashcardSettings();
    const rows = await FlashcardModel.list(filters);
    return rows.map((card) => ({
      ...card,
      interval_preview: SrsService.previewButtonIntervals(card, {
        leechThreshold: settings.leechThreshold,
        masteredIntervalDays: settings.masteredIntervalDays,
      }),
    }));
  },

  async listByDocument(documentId, opts = {}) {
    if (opts.userId) {
      const doc = await DocumentModel.findById(documentId);
      if (!doc || (doc.user_id && Number(doc.user_id) !== Number(opts.userId))) {
        throw new NotFoundError('Không tìm thấy tài liệu');
      }
    }
    return this.list({ ...opts, documentId });
  },

  async listBySubject(subjectId, opts = {}) {
    if (opts.userId) {
      const subject = await SubjectModel.findById(subjectId);
      if (!subject || (subject.user_id && Number(subject.user_id) !== Number(opts.userId))) {
        throw new NotFoundError('Không tìm thấy môn học');
      }
    }
    return this.list({ ...opts, subjectId });
  },

  async getStudyQueue({ userId = null, subjectId = null, documentId = null, chapterId = null } = {}) {
    const [settings, todayStats] = await Promise.all([
      SystemConfigModel.getFlashcardSettings(),
      FlashcardReviewModel.countTodayStats({ userId, subjectId, documentId }),
    ]);

    const remainingNew = Math.max(0, settings.dailyNewLimit - (todayStats?.new_studied_today || 0));
    const remainingReview = Math.max(
      0,
      settings.dailyReviewLimit - (todayStats?.reviewed_today || 0)
    );

    const { dueCards, newCards } = await FlashcardModel.getStudyQueue({
      userId,
      subjectId,
      documentId,
      chapterId,
      newLimit: remainingNew,
      reviewLimit: remainingReview,
    });

    const enrich = (card) => ({
      ...card,
      interval_preview: SrsService.previewButtonIntervals(card, {
        leechThreshold: settings.leechThreshold,
        masteredIntervalDays: settings.masteredIntervalDays,
      }),
    });

    const cards = [...dueCards.map(enrich), ...newCards.map(enrich)];
    return {
      cards,
      counts: {
        due: dueCards.length,
        new: newCards.length,
        total: cards.length,
      },
      limits: {
        dailyNewLimit: settings.dailyNewLimit,
        dailyReviewLimit: settings.dailyReviewLimit,
        remainingNew,
        remainingReview,
        reviewedToday: todayStats?.reviewed_today || 0,
        dailyGoal: settings.dailyGoal,
      },
    };
  },

  async getProgress({ userId = null, subjectId = null, documentId = null } = {}) {
    const [settings, summary, todayStats, reviewDates, daily7, forecast] = await Promise.all([
      SystemConfigModel.getFlashcardSettings(),
      FlashcardModel.getProgressSummary({ userId, subjectId, documentId }),
      FlashcardReviewModel.countTodayStats({ userId, subjectId, documentId }),
      FlashcardReviewModel.getDistinctReviewDates({ userId, subjectId, documentId, days: 90 }),
      FlashcardReviewModel.getDailyStats({ userId, days: 7, subjectId, documentId }),
      FlashcardModel.get7DayForecast({ userId, subjectId, documentId }),
    ]);

    const streakDays = SrsService.calculateStreak(reviewDates);
    const totalReviews7d = daily7.reduce((acc, r) => acc + (r.total_reviews || 0), 0);
    const remembered7d = daily7.reduce((acc, r) => acc + (r.remembered_count || 0), 0);
    const retentionRate = totalReviews7d > 0 ? Math.round((remembered7d / totalReviews7d) * 100) : null;

    const remainingNew = Math.max(0, settings.dailyNewLimit - (todayStats?.new_studied_today || 0));
    const dueToday =
      (summary?.due_review_cards || 0) + Math.min(summary?.new_cards || 0, remainingNew);

    return {
      timezone: SrsService.TIMEZONE,
      today: SrsService.getVnDateString(),
      totalCards: summary?.total_cards || 0,
      dueToday,
      dueReviewCards: summary?.due_review_cards || 0,
      leechCount: summary?.leech_cards || 0,
      byState: {
        NEW: summary?.new_cards || 0,
        LEARNING: summary?.learning_cards || 0,
        REVIEW: summary?.review_cards || 0,
        MASTERED: summary?.mastered_cards || 0,
      },
      reviewedToday: todayStats?.reviewed_today || 0,
      dailyGoal: settings.dailyGoal,
      goalPercent: Math.min(
        100,
        Math.round(((todayStats?.reviewed_today || 0) / Math.max(1, settings.dailyGoal)) * 100)
      ),
      streakDays,
      retentionRate,
      dailyStats7Days: daily7,
      forecast7Days: forecast,
      settings,
    };
  },

  async generate({ subjectId = null, documentId = null, chapterId = null, count = 8, style = 'concise' }) {
    // [NHÓM A]: lọc theo user_id & ghi ai_usage_logs (action_type = 'GENERATE_FLASHCARD')
    const scope = await resolveAndValidateOwnership({ documentId, subjectId, chapterId });
    const docTitle = scope.doc?.title || '';
    const fallbackText = scope.doc?.content_text || '';

    const chunks = await ChunkModel.sampleBySubject(scope.subjectId, {
      documentId: scope.documentId,
      limit: 12,
    });

    let context = '';
    if (chunks.length) {
      context = chunks.map((c) => `[Trang ${c.page_number || 1}]\n${c.content}`).join('\n\n');
    } else if (fallbackText.trim()) {
      context = fallbackText.slice(0, 14000);
    }

    if (!context.trim()) {
      throw new BadRequestError('Tài liệu này chưa có nội dung văn bản để AI tạo flashcard');
    }

    const styleGuide =
      style === 'detailed'
        ? 'Mặt sau giải thích đầy đủ ý chính kèm ví dụ hoặc điều kiện áp dụng ngắn.'
        : 'Mặt trước là câu hỏi/khái niệm thật gọn, mặt sau trả lời súc tích 1–2 câu dễ nhớ.';

    const prompt = `Tạo đúng ${count} thẻ flashcard ôn tập bằng tiếng Việt dựa hoàn toàn vào nội dung tài liệu "${docTitle || 'học tập'}" dưới đây.
Yêu cầu phong cách: ${styleGuide}
Không dùng ký hiệu Markdown (*, #, **).
Trả về đúng định dạng JSON:
{
  "cards": [
    {
      "front": "Câu hỏi hoặc khái niệm ngắn gọn",
      "back": "Câu trả lời rõ ràng, đúng trọng tâm",
      "sourcePage": 1
    }
  ]
}

NỘI DUNG TÀI LIỆU:
${context}`;

    const generated = await AIService.generateJSON(prompt);
    const cards = Array.isArray(generated.cards) ? generated.cards : [];
    if (!cards.length) {
      throw new BadRequestError('AI chưa tạo được flashcard từ tài liệu này');
    }

    return FlashcardModel.createMany({
      subjectId: scope.subjectId,
      documentId: scope.documentId,
      chapterId: scope.chapterId,
      source: 'AI',
      cards: cards.slice(0, Number(count) || 8),
    });
  },

  /**
   * Chấm điểm thẻ theo SM-2 (4 nút Quên=1 / Khó=3 / Được=4 / Dễ=5 hoặc rating 0..5).
   * Cập nhật flashcards + ghi flashcard_reviews (+ study_sessions nếu có duration) trong CÙNG MỘT TRANSACTION.
   */
  async reviewCard({ userId = null, cardId, quality, rating, button, durationMs = null, durationSeconds = null }) {
    // [NHÓM A]: lọc theo user_id
    const settings = await SystemConfigModel.getFlashcardSettings();
    const resolvedInput = button !== undefined ? button : quality !== undefined ? quality : rating;

    const resolvedDurationMs =
      durationMs && Number(durationMs) > 0
        ? Math.round(Number(durationMs))
        : durationSeconds && Number(durationSeconds) > 0
          ? Math.round(Number(durationSeconds) * 1000)
          : null;
    const resolvedDurationSec =
      durationSeconds && Number(durationSeconds) > 0
        ? Math.round(Number(durationSeconds))
        : resolvedDurationMs
          ? Math.max(1, Math.round(resolvedDurationMs / 1000))
          : null;

    const client = await getClient();
    try {
      await client.query('BEGIN');

      const card = await FlashcardModel.findById(cardId, client);
      if (!card || (userId && card.user_id && Number(card.user_id) !== Number(userId))) {
        throw new NotFoundError('Không tìm thấy thẻ flashcard');
      }

      const nextState = SrsService.computeNextSchedule({
        quality: resolvedInput,
        repetitions: card.repetitions,
        intervalDays: card.interval_days,
        easeFactor: card.ease_factor,
        lapses: card.lapses,
        leechThreshold: settings.leechThreshold,
        masteredIntervalDays: settings.masteredIntervalDays,
      });

      const updated = await FlashcardModel.updateSM2(
        card.id,
        {
          repetitions: nextState.repetitions,
          intervalDays: nextState.intervalDays,
          easeFactor: nextState.easeFactor,
          nextReviewAt: nextState.nextReviewAt,
          state: nextState.state,
          lapses: nextState.lapses,
          isLeech: nextState.isLeech,
        },
        client
      );

      const resolvedUserId = userId || card.user_id || null;
      const review = await FlashcardReviewModel.create(
        {
          userId: resolvedUserId,
          flashcardId: card.id,
          rating: nextState.rating,
          durationMs: resolvedDurationMs,
          prevIntervalDays: card.interval_days,
          prevEaseFactor: card.ease_factor,
        },
        client
      );

      let studySession = null;
      if (resolvedDurationSec && resolvedDurationSec > 0) {
        studySession = await StudySessionModel.create(
          {
            userId: resolvedUserId,
            subjectId: card.subject_id,
            activityType: 'FLASHCARD',
            durationSeconds: resolvedDurationSec,
          },
          client
        );
      }

      await client.query('COMMIT');
      return {
        card: {
          ...updated,
          interval_preview: SrsService.previewButtonIntervals(updated, {
            leechThreshold: settings.leechThreshold,
            masteredIntervalDays: settings.masteredIntervalDays,
          }),
        },
        review,
        studySession,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },

  async deleteCard(cardId, userId = null) {
    const existing = await FlashcardModel.findById(cardId);
    if (!existing || (userId && existing.user_id && Number(existing.user_id) !== Number(userId))) {
      throw new NotFoundError('Không tìm thấy thẻ flashcard');
    }
    return FlashcardModel.delete(cardId);
  },
};

module.exports = FlashcardService;
