const FlashcardService = require('../../services/flashcard.service');
const asyncHandler = require('../../helpers/asyncHandler');
const { sendSuccess } = require('../../core/response/api-response');
const HTTP_STATUS = require('../../core/constants/httpStatus');

const FlashcardController = {
  createManual: asyncHandler(async (req, res) => {
    const card = await FlashcardService.createManual({
      documentId: req.body.documentId,
      subjectId: req.body.subjectId,
      chapterId: req.body.chapterId,
      front: req.body.front,
      back: req.body.back,
      sourcePage: req.body.sourcePage || null,
    });
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.CREATED,
      message: 'Đã tạo thẻ flashcard',
      data: card,
    });
  }),

  generateForDocument: asyncHandler(async (req, res) => {
    const cards = await FlashcardService.generate({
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
    const dueOnly = req.query.due === 'true';
    const cards = await FlashcardService.listByDocument(req.params.documentId, { dueOnly });
    return sendSuccess(res, { data: cards });
  }),

  listBySubject: asyncHandler(async (req, res) => {
    const dueOnly = req.query.due === 'true';
    const cards = await FlashcardService.listBySubject(req.params.subjectId, { dueOnly });
    return sendSuccess(res, { data: cards });
  }),

  review: asyncHandler(async (req, res) => {
    const result = await FlashcardService.reviewCard({
      cardId: req.params.cardId,
      quality: req.body.quality,
      durationSeconds: req.body.durationSeconds || null,
    });
    return sendSuccess(res, {
      message: 'Đã lưu đánh giá ôn tập',
      data: result,
    });
  }),

  remove: asyncHandler(async (req, res) => {
    await FlashcardService.deleteCard(req.params.cardId);
    return sendSuccess(res, {
      message: 'Đã xóa thẻ flashcard',
    });
  }),
};

module.exports = FlashcardController;
