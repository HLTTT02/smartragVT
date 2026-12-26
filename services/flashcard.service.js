const ChunkModel = require('../models/chunk.model');
const DocumentModel = require('../models/document.model');
const FlashcardModel = require('../models/flashcard.model');
const FlashcardReviewModel = require('../models/flashcardReview.model');
const StudySessionModel = require('../models/studySession.model');
const AIService = require('./ai.service');
const { calculateSM2 } = require('../helpers/sm2.helper');
const { BadRequestError, NotFoundError } = require('../core/response/error-response');

const FlashcardService = {
  async createManual({ documentId = null, subjectId = null, chapterId = null, front, back, sourcePage = null }) {
    let resolvedSubjectId = subjectId ? Number(subjectId) : null;
    let resolvedChapterId = chapterId ? Number(chapterId) : null;

    if (documentId) {
      const doc = await DocumentModel.findById(documentId);
      if (!doc) throw new NotFoundError('Không tìm thấy tài liệu');
      resolvedSubjectId = doc.subject_id;
      if (!resolvedChapterId && doc.chapter_id) resolvedChapterId = doc.chapter_id;
    }

    if (!resolvedSubjectId) {
      throw new BadRequestError('Vui lòng chọn tài liệu hoặc môn học cho thẻ flashcard');
    }

    return FlashcardModel.create({
      subjectId: resolvedSubjectId,
      documentId: documentId ? Number(documentId) : null,
      chapterId: resolvedChapterId,
      front,
      back,
      sourcePage: sourcePage ? Number(sourcePage) : null,
    });
  },

  async generate({ subjectId = null, documentId = null, chapterId = null, count = 8, style = 'concise' }) {
    let resolvedSubjectId = subjectId ? Number(subjectId) : null;
    let resolvedChapterId = chapterId ? Number(chapterId) : null;
    let docTitle = '';
    let fallbackText = '';

    if (documentId) {
      const doc = await DocumentModel.findById(documentId);
      if (!doc) throw new NotFoundError('Không tìm thấy tài liệu');
      resolvedSubjectId = doc.subject_id;
      if (!resolvedChapterId && doc.chapter_id) resolvedChapterId = doc.chapter_id;
      docTitle = doc.title;
      fallbackText = doc.content_text || '';
    }

    if (!resolvedSubjectId) {
      throw new BadRequestError('Thiếu tài liệu hoặc môn học để tạo flashcard');
    }

    const chunks = await ChunkModel.sampleBySubject(resolvedSubjectId, {
      documentId: documentId ? Number(documentId) : null,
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
      subjectId: resolvedSubjectId,
      documentId: documentId ? Number(documentId) : null,
      chapterId: resolvedChapterId,
      cards: cards.slice(0, Number(count) || 8),
    });
  },

  async listByDocument(documentId, { dueOnly = false } = {}) {
    return FlashcardModel.listByDocument(documentId, { dueOnly });
  },

  async listBySubject(subjectId, { documentId = null, chapterId = null, dueOnly = false } = {}) {
    return FlashcardModel.listBySubject(subjectId, { documentId, chapterId, dueOnly });
  },

  async reviewCard({ cardId, quality, durationSeconds = null }) {
    const card = await FlashcardModel.findById(cardId);
    if (!card) {
      throw new NotFoundError('Không tìm thấy thẻ flashcard');
    }

    const nextState = calculateSM2({
      quality,
      repetitions: card.repetitions,
      intervalDays: card.interval_days,
      easeFactor: card.ease_factor,
    });

    const updated = await FlashcardModel.updateSM2(card.id, {
      repetitions: nextState.repetitions,
      intervalDays: nextState.intervalDays,
      easeFactor: nextState.easeFactor,
      nextReviewAt: nextState.nextReviewAt,
    });

    const review = await FlashcardReviewModel.create({
      flashcardId: card.id,
      rating: quality,
    });

    if (durationSeconds && Number(durationSeconds) > 0) {
      await StudySessionModel.create({
        subjectId: card.subject_id,
        activityType: 'FLASHCARD',
        durationSeconds,
      }).catch(() => {});
    }

    return { card: updated, review };
  },

  async deleteCard(cardId) {
    const deleted = await FlashcardModel.delete(cardId);
    if (!deleted) {
      throw new NotFoundError('Không tìm thấy thẻ flashcard');
    }
    return deleted;
  },
};

module.exports = FlashcardService;
