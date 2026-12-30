const { getClient } = require('../config/database');
const ChunkModel = require('../models/chunk.model');
const ChapterModel = require('../models/chapter.model');
const DocumentModel = require('../models/document.model');
const SubjectModel = require('../models/subject.model');
const QuizModel = require('../models/quiz.model');
const QuizQuestionModel = require('../models/quizQuestion.model');
const QuizAttemptModel = require('../models/quizAttempt.model');
const QuizAttemptAnswerModel = require('../models/quizAttemptAnswer.model');
const StudySessionModel = require('../models/studySession.model');
const AIService = require('./ai.service');
const { BadRequestError, NotFoundError } = require('../core/response/error-response');

function normalizeQuestionOptions(rawOptions, rawCorrect) {
  let optionsObj = {};
  if (Array.isArray(rawOptions)) {
    const keys = ['A', 'B', 'C', 'D', 'E', 'F'];
    rawOptions.forEach((val, idx) => {
      if (keys[idx] && val !== undefined && val !== null) {
        optionsObj[keys[idx]] = String(val).trim();
      }
    });
  } else if (rawOptions && typeof rawOptions === 'object') {
    for (const [k, v] of Object.entries(rawOptions)) {
      if (v !== undefined && v !== null && String(v).trim()) {
        optionsObj[String(k).trim()] = String(v).trim();
      }
    }
  }

  const keys = Object.keys(optionsObj);
  if (!keys.length) {
    optionsObj = { A: 'Đáp án A', B: 'Đáp án B' };
  }

  let correctOption = String(rawCorrect ?? '').trim();
  if (/^\d+$/.test(correctOption) && Array.isArray(rawOptions)) {
    const idx = Number(correctOption);
    correctOption = Object.keys(optionsObj)[idx] || Object.keys(optionsObj)[0];
  }
  if (!Object.prototype.hasOwnProperty.call(optionsObj, correctOption)) {
    correctOption = Object.keys(optionsObj)[0];
  }

  return { options: optionsObj, correctOption };
}

const QuizService = {
  async createWithQuestions({ userId = null, subjectId, chapterId = null, documentId = null, title, questions = [] }) {
    if (!questions.length) {
      throw new BadRequestError('Bài kiểm tra cần ít nhất 1 câu hỏi');
    }

    // Kiểm tra chapter_id của câu hỏi thuộc cùng subject_id với quiz
    const subjectChapters = await ChapterModel.findBySubjectId(subjectId);
    const validChapterIds = new Set(subjectChapters.map((c) => Number(c.id)));
    const safeQuizChapterId =
      chapterId && validChapterIds.has(Number(chapterId)) ? Number(chapterId) : null;

    const normalizedQuestions = questions.map((q, idx) => {
      const { options, correctOption } = normalizeQuestionOptions(
        q.options,
        q.correctOption ?? q.correct_option ?? q.correctIndex
      );
      const qChapId = q.chapterId ?? q.chapter_id ?? safeQuizChapterId;
      return {
        chapterId: qChapId && validChapterIds.has(Number(qChapId)) ? Number(qChapId) : null,
        orderIndex: idx + 1,
        questionText: q.questionText ?? q.question_text,
        options,
        correctOption,
        explanation: q.explanation || null,
        sourcePage: q.sourcePage ?? q.source_page ?? null,
      };
    });

    const client = await getClient();
    try {
      await client.query('BEGIN');
      const quiz = await QuizModel.create(
        {
          userId,
          subjectId,
          chapterId: safeQuizChapterId,
          documentId,
          title,
        },
        client
      );
      const createdQuestions = await QuizQuestionModel.createMany(
        quiz.id,
        normalizedQuestions,
        client
      );
      await client.query('COMMIT');
      return { ...quiz, questions: createdQuestions };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },

  async generate({
    userId = null,
    subjectId = null,
    documentId = null,
    chapterId = null,
    title = null,
    count = 10,
    questionType = 'single',
    difficulty = 'medium',
  }) {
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
      throw new BadRequestError('Thiếu subjectId hoặc documentId để tạo bài kiểm tra');
    }

    const chunks = await ChunkModel.sampleBySubject(resolvedSubjectId, {
      documentId: documentId ? Number(documentId) : null,
      limit: 12,
    });

    let context = '';
    if (chunks.length) {
      context = chunks.map((c) => `[Trang ${c.page_number || 1}]\n${c.content}`).join('\n\n');
    } else if (fallbackText.trim()) {
      context = fallbackText.slice(0, 15000);
    }

    if (!context.trim()) {
      throw new BadRequestError('Tài liệu này chưa có nội dung văn bản để tạo câu hỏi');
    }

    const safeCount = Math.max(1, Math.min(30, Number(count) || 10));
    const diffGuide =
      difficulty === 'easy'
        ? 'Mức độ Cơ bản: tập trung định nghĩa, nhận biết khái niệm trực tiếp.'
        : difficulty === 'hard'
          ? 'Mức độ Nâng cao: yêu cầu phân tích, so sánh, vận dụng tình huống.'
          : 'Mức độ Vừa: kết hợp thông hiểu và vận dụng kiến thức cốt lõi.';

    const typeGuide =
      questionType === 'boolean'
        ? 'Dạng Đúng / Sai: mỗi câu chỉ có đúng 2 lựa chọn {"A": "Đúng", "B": "Sai"} và correctOption là "A" hoặc "B".'
        : 'Dạng trắc nghiệm 4 phương án A, B, C, D với đúng 1 đáp án đúng nhất (correctOption là "A", "B", "C" hoặc "D").';

    const prompt = `Tạo đúng ${safeCount} câu hỏi kiểm tra bằng tiếng Việt dựa hoàn toàn vào nội dung tài liệu "${docTitle || 'học tập'}" dưới đây.
${typeGuide}
${diffGuide}
Không dùng ký hiệu Markdown (*, **, #) trong câu hỏi hay đáp án.
Trả về đúng định dạng JSON:
{
  "title": "Tiêu đề bài kiểm tra",
  "questions": [
    {
      "questionText": "Nội dung câu hỏi",
      "options": {"A": "...", "B": "...", "C": "...", "D": "..."},
      "correctOption": "A",
      "explanation": "Giải thích ngắn gọn vì sao đáp án đúng",
      "sourcePage": 1
    }
  ]
}

NỘI DUNG TÀI LIỆU:
${context}`;

    const generated = await AIService.generateJSON(prompt);
    const questions = Array.isArray(generated.questions) ? generated.questions.slice(0, safeCount) : [];
    if (!questions.length) {
      throw new BadRequestError('AI chưa tạo được câu hỏi cho tài liệu này');
    }

    return this.createWithQuestions({
      userId,
      subjectId: resolvedSubjectId,
      chapterId: resolvedChapterId,
      documentId: documentId ? Number(documentId) : null,
      title: title || generated.title || `Ôn tập: ${docTitle || 'Bài kiểm tra'}`,
      questions,
    });
  },

  async listAll({ userId = null, subjectId = null, documentId = null } = {}) {
    return QuizModel.listAll({ userId, subjectId, documentId });
  },

  async getOverview({ userId = null, subjectId = null, documentId = null } = {}) {
    const activeSubjectId = subjectId ? Number(subjectId) : null;
    const [totalInDb, quizzes, metrics, scoreHistory, weakChapters, subjects, documents] =
      await Promise.all([
        QuizModel.countAll(userId),
        QuizModel.listAll({ userId, subjectId: activeSubjectId, documentId }),
        QuizAttemptModel.getOverviewMetrics({ userId, subjectId: activeSubjectId }),
        QuizAttemptModel.listRecent({ userId, subjectId: activeSubjectId, limit: 12 }),
        QuizAttemptAnswerModel.getWeakChapters({ subjectId: activeSubjectId, limit: 4 }),
        SubjectModel.findAll({ userId }),
        DocumentModel.findAll({ userId }),
      ]);

    return {
      hasAnyQuizzes: totalInDb > 0,
      activeSubjectId,
      stats: {
        totalQuizzes: quizzes.length,
        totalAttempts: metrics.total_attempts || 0,
        avgScore: metrics.avg_score_percent,
        bestScore: metrics.best_score_percent,
      },
      scoreHistory,
      weakChapters,
      quizzes,
      subjects,
      documents,
    };
  },

  async getByIdWithQuestions(quizId, userId = null) {
    const quiz = await QuizModel.findById(quizId);
    if (!quiz || (userId && quiz.user_id && Number(quiz.user_id) !== Number(userId))) {
      throw new NotFoundError('Không tìm thấy bài kiểm tra');
    }
    const questions = await QuizQuestionModel.listByQuiz(quiz.id);
    const attempts = await QuizAttemptModel.listByQuiz(quiz.id);
    return { ...quiz, questions, attempts };
  },

  async submitAttempt({ userId = null, quizId, answers = [], durationSeconds = null }) {
    const quiz = await QuizModel.findById(quizId);
    if (!quiz || (userId && quiz.user_id && Number(quiz.user_id) !== Number(userId))) {
      throw new NotFoundError('Không tìm thấy bài kiểm tra');
    }

    const questions = await QuizQuestionModel.listByQuiz(quiz.id);
    if (!questions.length) {
      throw new BadRequestError('Bài kiểm tra chưa có câu hỏi');
    }

    const answerMap = new Map(
      answers.map((a) => [
        Number(a.questionId ?? a.question_id),
        a.chosenOption ?? a.chosen_option ?? a.selectedOption ?? null,
      ])
    );

    let correctAnswers = 0;
    const answerRows = questions.map((q) => {
      const chosen = answerMap.has(q.id) ? answerMap.get(q.id) : null;
      const isCorrect = Boolean(chosen && String(chosen).trim() === String(q.correct_option).trim());
      if (isCorrect) correctAnswers += 1;
      return {
        questionId: q.id,
        chosenOption: chosen,
        isCorrect,
      };
    });

    const totalQuestions = questions.length;
    const scorePercent = Number(((correctAnswers / totalQuestions) * 100).toFixed(2));

    const client = await getClient();
    try {
      await client.query('BEGIN');
      const attempt = await QuizAttemptModel.create(
        {
          userId,
          quizId: quiz.id,
          totalQuestions,
          correctAnswers,
          scorePercent,
        },
        client
      );
      const savedAnswers = await QuizAttemptAnswerModel.createMany(attempt.id, answerRows, client);
      await client.query('COMMIT');

      if (durationSeconds && Number(durationSeconds) > 0) {
        await StudySessionModel.create({
          subjectId: quiz.subject_id,
          activityType: 'QUIZ',
          durationSeconds,
        }).catch(() => {});
      }

      return { attempt, answers: savedAnswers };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },

  async getAttemptDetail(attemptId) {
    const attempt = await QuizAttemptModel.findById(attemptId);
    if (!attempt) throw new NotFoundError('Không tìm thấy lượt làm bài');
    const answers = await QuizAttemptAnswerModel.listByAttempt(attempt.id);
    return { ...attempt, answers };
  },

  async deleteQuiz(quizId, userId = null) {
    const existing = await QuizModel.findById(quizId);
    if (!existing || (userId && existing.user_id && Number(existing.user_id) !== Number(userId))) {
      throw new NotFoundError('Không tìm thấy bài kiểm tra');
    }
    return QuizModel.delete(quizId);
  },
};

module.exports = QuizService;
