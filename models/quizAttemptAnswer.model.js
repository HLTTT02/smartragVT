const { query } = require('../config/database');

const QuizAttemptAnswerModel = {
  async create({ attemptId, questionId, chosenOption = null, isCorrect = false }, client = null) {
    const exec = client ? client.query.bind(client) : query;
    const res = await exec(
      `INSERT INTO quiz_attempt_answers (attempt_id, question_id, chosen_option, is_correct)
       VALUES ($1, $2, $3, $4)
       RETURNING id, attempt_id, question_id, chosen_option, is_correct`,
      [
        Number(attemptId),
        Number(questionId),
        chosenOption !== null && chosenOption !== undefined ? String(chosenOption).trim() : null,
        Boolean(isCorrect),
      ]
    );
    return res.rows[0];
  },

  async createMany(attemptId, answers = [], client = null) {
    const inserted = [];
    for (const ans of answers) {
      const row = await this.create(
        {
          attemptId,
          questionId: ans.questionId ?? ans.question_id,
          chosenOption: ans.chosenOption ?? ans.chosen_option ?? null,
          isCorrect: ans.isCorrect ?? ans.is_correct ?? false,
        },
        client
      );
      inserted.push(row);
    }
    return inserted;
  },

  async listByAttempt(attemptId) {
    const res = await query(
      `SELECT qaa.id,
              qaa.attempt_id,
              qaa.question_id,
              qaa.chosen_option,
              qaa.is_correct,
              qq.order_index,
              qq.question_text,
              qq.options,
              qq.correct_option,
              qq.explanation,
              qq.source_page,
              qq.chapter_id,
              c.title AS chapter_title
       FROM quiz_attempt_answers qaa
       JOIN quiz_questions qq ON qq.id = qaa.question_id
       LEFT JOIN chapters c ON c.id = qq.chapter_id
       WHERE qaa.attempt_id = $1
       ORDER BY qq.order_index ASC, qaa.id ASC`,
      [Number(attemptId)]
    );
    return res.rows;
  },

  async getWeakChapters({ subjectId = null, limit = 4 } = {}) {
    const params = [];
    const whereClause = subjectId ? `AND q.subject_id = $${params.push(Number(subjectId))}` : '';
    params.push(Math.max(1, Math.min(12, Number(limit) || 4)));

    const res = await query(
      `SELECT qq.chapter_id,
              c.title AS chapter_title,
              q.subject_id,
              s.name AS subject_name,
              COUNT(*)::int AS total_answered,
              COUNT(*) FILTER (WHERE NOT qaa.is_correct)::int AS wrong_count,
              ROUND(
                (COUNT(*) FILTER (WHERE NOT qaa.is_correct)::numeric / NULLIF(COUNT(*), 0)) * 100,
                1
              )::float AS wrong_rate,
              MAX(q.id)::int AS latest_quiz_id
       FROM quiz_attempt_answers qaa
       JOIN quiz_attempts qa ON qa.id = qaa.attempt_id
       JOIN quizzes q ON q.id = qa.quiz_id
       JOIN subjects s ON s.id = q.subject_id
       JOIN quiz_questions qq ON qq.id = qaa.question_id
       JOIN chapters c ON c.id = qq.chapter_id
       WHERE qq.chapter_id IS NOT NULL
         ${whereClause}
       GROUP BY qq.chapter_id, c.title, q.subject_id, s.name
       HAVING COUNT(*) FILTER (WHERE NOT qaa.is_correct) > 0
       ORDER BY wrong_rate DESC, wrong_count DESC
       LIMIT $${params.length}`,
      params
    );
    return res.rows;
  },

  async getChapterAccuracyBySubject(subjectId) {
    const res = await query(
      `SELECT qq.chapter_id,
              COALESCE(c.title, 'Chung') AS chapter_title,
              COUNT(*)::int AS total_answered,
              COUNT(*) FILTER (WHERE qaa.is_correct)::int AS correct_answered,
              ROUND(
                (COUNT(*) FILTER (WHERE qaa.is_correct)::numeric / NULLIF(COUNT(*), 0)) * 100,
                1
              )::float AS accuracy_percent
       FROM quiz_attempt_answers qaa
       JOIN quiz_attempts qa ON qa.id = qaa.attempt_id
       JOIN quizzes q ON q.id = qa.quiz_id
       JOIN quiz_questions qq ON qq.id = qaa.question_id
       LEFT JOIN chapters c ON c.id = qq.chapter_id
       WHERE q.subject_id = $1
       GROUP BY qq.chapter_id, c.title
       ORDER BY accuracy_percent ASC NULLS LAST`,
      [Number(subjectId)]
    );
    return res.rows;
  },
};

module.exports = QuizAttemptAnswerModel;
