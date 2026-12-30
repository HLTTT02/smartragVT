const FlashcardService = require('../../services/flashcard.service');
const asyncHandler = require('../../helpers/asyncHandler');
const { sendSuccess } = require('../../core/response/api-response');
const HTTP_STATUS = require('../../core/constants/httpStatus');

const FlashcardController = {
  list: asyncHandler(async (req, res) => {
    const cards = await FlashcardService.list({
      userId: req.user?.id || null,
      subjectId: req.query.subjectId || null,
      documentId: req.query.documentId || null,
      chapterId: req.query.chapterId || null,
      tag: req.query.tag || null,
      state: req.query.state || null,
      source: req.query.source || null,
      isLeech: req.query.isLeech ?? null,
      dueOnly: req.query.due === 'true' || req.query.dueOnly === 'true',
      search: req.query.search || null,
      sort: req.query.sort || 'order',
    });
    return sendSuccess(res, { data: cards });
  }),

  getQueue: asyncHandler(async (req, res) => {
    const queue = await FlashcardService.getStudyQueue({
      userId: req.user?.id || null,
      subjectId: req.query.subjectId || null,
      documentId: req.query.documentId || null,
      chapterId: req.query.chapterId || null,
    });
    return sendSuccess(res, { data: queue });
  }),

  getProgress: asyncHandler(async (req, res) => {
    const progress = await FlashcardService.getProgress({
      userId: req.user?.id || null,
      subjectId: req.query.subjectId || null,
      documentId: req.query.documentId || null,
    });
    return sendSuccess(res, { data: progress });
  }),

  createManual: asyncHandler(async (req, res) => {
    const userId = req.user?.id || null;
    if (Array.isArray(req.body.cards) && req.body.cards.length > 0) {
      const cards = await FlashcardService.createManyManual({
        userId,
        documentId: req.body.documentId,
        subjectId: req.body.subjectId,
        chapterId: req.body.chapterId,
        cards: req.body.cards,
      });
      return sendSuccess(res, {
        statusCode: HTTP_STATUS.CREATED,
        message: `Đã tạo ${cards.length} thẻ flashcard`,
        data: cards,
      });
    }

    const card = await FlashcardService.createManual({
      userId,
      documentId: req.body.documentId,
      subjectId: req.body.subjectId,
      chapterId: req.body.chapterId,
      front: req.body.front,
      back: req.body.back,
      sourcePage: req.body.sourcePage || null,
      cardType: req.body.cardType || 'BASIC',
      tags: req.body.tags || [],
      source: req.body.source || 'MANUAL',
      imageUrl: req.body.imageUrl || null,
      orderIndex: req.body.orderIndex || null,
    });
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.CREATED,
      message: 'Đã tạo thẻ flashcard',
      data: card,
    });
  }),

  update: asyncHandler(async (req, res) => {
    const card = await FlashcardService.updateCard(req.params.cardId, req.body, req.user?.id || null);
    return sendSuccess(res, {
      message: 'Đã cập nhật thẻ flashcard',
      data: card,
    });
  }),

  generateForDocument: asyncHandler(async (req, res) => {
    const cards = await FlashcardService.generate({
      userId: req.user?.id || null,
      documentId: req.params.documentId,
      chapterId: req.body.chapterId || null,
      count: req.body.count,
      style: req.body.style,
    });
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.CREATED,
      message: `Đã tạo ${cards.length} flashcard bằng AI`,
      data: cards,
    });
  }),

  generateForSubject: asyncHandler(async (req, res) => {
    const cards = await FlashcardService.generate({
      userId: req.user?.id || null,
      subjectId: req.params.subjectId,
      chapterId: req.body.chapterId || null,
      count: req.body.count,
      style: req.body.style,
    });
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.CREATED,
      message: `Đã tạo ${cards.length} flashcard bằng AI`,
      data: cards,
    });
  }),

  listByDocument: asyncHandler(async (req, res) => {
    const cards = await FlashcardService.listByDocument(req.params.documentId, {
      userId: req.user?.id || null,
      dueOnly: req.query.due === 'true',
      state: req.query.state || null,
      tag: req.query.tag || null,
      search: req.query.search || null,
      sort: req.query.sort || 'order',
    });
    return sendSuccess(res, { data: cards });
  }),

  listBySubject: asyncHandler(async (req, res) => {
    const cards = await FlashcardService.listBySubject(req.params.subjectId, {
      userId: req.user?.id || null,
      documentId: req.query.documentId || null,
      chapterId: req.query.chapterId || null,
      dueOnly: req.query.due === 'true',
      state: req.query.state || null,
      tag: req.query.tag || null,
      search: req.query.search || null,
      sort: req.query.sort || 'order',
    });
    return sendSuccess(res, { data: cards });
  }),

  review: asyncHandler(async (req, res) => {
    const result = await FlashcardService.reviewCard({
      userId: req.user?.id || null,
      cardId: req.params.cardId,
      quality: req.body.quality,
      rating: req.body.rating,
      button: req.body.button,
      durationMs: req.body.durationMs || null,
      durationSeconds: req.body.durationSeconds || null,
    });
    return sendSuccess(res, {
      message: 'Đã lưu đánh giá ôn tập',
      data: result,
    });
  }),

  remove: asyncHandler(async (req, res) => {
    await FlashcardService.deleteCard(req.params.cardId, req.user?.id || null);
    return sendSuccess(res, {
      message: 'Đã xóa thẻ flashcard',
    });
  }),
};

module.exports = FlashcardController;
