const QuizService = require('../../services/quiz.service');
const asyncHandler = require('../../helpers/asyncHandler');
const { sendSuccess } = require('../../core/response/api-response');
const HTTP_STATUS = require('../../core/constants/httpStatus');

const QuizController = {
  overview: asyncHandler(async (req, res) => {
    const data = await QuizService.getOverview({
      userId: req.user?.id || null,
      subjectId: req.query.subjectId || null,
      documentId: req.query.documentId || null,
    });
    return sendSuccess(res, { data });
  }),

  list: asyncHandler(async (req, res) => {
    const quizzes = await QuizService.listAll({
      userId: req.user?.id || null,
      subjectId: req.query.subjectId || null,
      documentId: req.query.documentId || null,
    });
    return sendSuccess(res, { data: quizzes });
  }),

  generate: asyncHandler(async (req, res) => {
    const quiz = await QuizService.generate({
      userId: req.user?.id || null,
      subjectId: req.body.subjectId || req.params.subjectId || null,
      documentId: req.body.documentId || null,
      chapterId: req.body.chapterId || null,
      title: req.body.title || null,
      count: req.body.count || 10,
      questionType: req.body.questionType || 'single',
      difficulty: req.body.difficulty || 'medium',
    });
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.CREATED,
      message: 'Đã tạo bài kiểm tra thành công',
      data: {
        id: quiz.id,
        title: quiz.title,
        subject_id: quiz.subject_id,
        chapter_id: quiz.chapter_id,
        document_id: quiz.document_id,
        question_count: quiz.questions.length,
        created_at: quiz.created_at,
      },
    });
  }),

  getForTake: asyncHandler(async (req, res) => {
    const quiz = await QuizService.getByIdWithQuestions(req.params.quizId, req.user?.id || null);
    // Quy tắc bảo mật: KHÔNG gửi correct_option và explanation xuống trình duyệt trước khi nộp
    const safeQuestions = (quiz.questions || []).map((q) => ({
      id: q.id,
      order_index: q.order_index,
      question_text: q.question_text,
      options: q.options,
      chapter_id: q.chapter_id,
      chapter_title: q.chapter_title,
      source_page: q.source_page,
    }));
    return sendSuccess(res, {
      data: {
        id: quiz.id,
        title: quiz.title,
        subject_id: quiz.subject_id,
        subject_name: quiz.subject_name,
        chapter_id: quiz.chapter_id,
        chapter_title: quiz.chapter_title,
        document_id: quiz.document_id,
        document_title: quiz.document_title,
        questions: safeQuestions,
      },
    });
  }),

  submit: asyncHandler(async (req, res) => {
    const result = await QuizService.submitAttempt({
      userId: req.user?.id || null,
      quizId: req.params.quizId,
      answers: req.body.answers || [],
      durationSeconds: req.body.durationSeconds || null,
    });
    return sendSuccess(res, {
      message: 'Đã nộp bài kiểm tra',
      data: result,
    });
  }),

  remove: asyncHandler(async (req, res) => {
    await QuizService.deleteQuiz(req.params.quizId, req.user?.id || null);
    return sendSuccess(res, {
      message: 'Đã xóa bài kiểm tra',
    });
  }),
};

module.exports = QuizController;
