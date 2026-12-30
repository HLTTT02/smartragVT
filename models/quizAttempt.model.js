const { query } = require('../config/database');

const QuizAttemptModel = {
  async create({ userId = null, quizId, totalQuestions, correctAnswers, scorePercent = null }, client = null) {
    const exec = client ? client.query.bind(client) : query;
    const total = Math.max(1, Number(totalQuestions));
    const correct = Math.max(0, Math.min(total, Number(correctAnswers) || 0));
    const pct =
      scorePercent !== null && scorePercent !== undefined
        ? Number(scorePercent)
        : Number(((correct / total) * 100).toFixed(2));

    const res = await exec(
      `INSERT INTO quiz_attempts (user_id, quiz_id, total_questions, correct_answers, score_percent)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, user_id, quiz_id, total_questions, correct_answers, score_percent::float AS score_percent, completed_at`,
      [userId || null, Number(quizId), total, correct, pct]
    );
    return res.rows[0];
  },

  async findById(id) {
    const res = await query(
      `SELECT qa.id,
              qa.quiz_id,
              qa.total_questions,
              qa.correct_answers,
              qa.score_percent::float AS score_percent,
              qa.completed_at,
              q.title AS quiz_title,
              q.subject_id,
              q.document_id
       FROM quiz_attempts qa
       JOIN quizzes q ON q.id = qa.quiz_id
       WHERE qa.id = $1`,
      [Number(id)]
    );
    return res.rows[0] || null;
  },

  async listByQuiz(quizId) {
    const res = await query(
      `SELECT id,
              quiz_id,
              total_questions,
              correct_answers,
              score_percent::float AS score_percent,
              completed_at
       FROM quiz_attempts
       WHERE quiz_id = $1
       ORDER BY completed_at DESC, id DESC`,
      [Number(quizId)]
    );
    return res.rows;
  },

  async listBySubject(subjectId) {
    const res = await query(
      `SELECT qa.id,
              qa.quiz_id,
              qa.total_questions,
              qa.correct_answers,
              qa.score_percent::float AS score_percent,
              qa.completed_at,
              q.title AS quiz_title,
              q.document_id
       FROM quiz_attempts qa
       JOIN quizzes q ON q.id = qa.quiz_id
       WHERE q.subject_id = $1
       ORDER BY qa.completed_at DESC, qa.id DESC`,
      [Number(subjectId)]
    );
    return res.rows;
  },

  async getOverviewMetrics({ userId = null, subjectId = null } = {}) {
    const params = [];
    const conds = [];
    if (userId) conds.push(`qa.user_id = $${params.push(Number(userId))}`);
    if (subjectId) conds.push(`q.subject_id = $${params.push(Number(subjectId))}`);
    const whereClause = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const res = await query(
      `SELECT COUNT(qa.id)::int AS total_attempts,
              ROUND(AVG(qa.score_percent)::numeric, 1)::float AS avg_score_percent,
              ROUND(MAX(qa.score_percent)::numeric, 1)::float AS best_score_percent
       FROM quiz_attempts qa
       JOIN quizzes q ON q.id = qa.quiz_id
       ${whereClause}`,
      params
    );
    return res.rows[0] || { total_attempts: 0, avg_score_percent: null, best_score_percent: null };
  },

  async listRecent({ userId = null, subjectId = null, limit = 12 } = {}) {
    const params = [];
    const conds = [];
    if (userId) conds.push(`qa.user_id = $${params.push(Number(userId))}`);
    if (subjectId) conds.push(`q.subject_id = $${params.push(Number(subjectId))}`);
    const whereClause = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    params.push(Math.max(1, Math.min(30, Number(limit) || 12)));
    const res = await query(
      `SELECT * FROM (
         SELECT qa.id,
                qa.quiz_id,
                qa.total_questions,
                qa.correct_answers,
                qa.score_percent::float AS score_percent,
                qa.completed_at,
                q.title AS quiz_title,
                q.subject_id,
                s.name AS subject_name
         FROM quiz_attempts qa
         JOIN quizzes q ON q.id = qa.quiz_id
         JOIN subjects s ON s.id = q.subject_id
         ${whereClause}
         ORDER BY qa.completed_at DESC, qa.id DESC
         LIMIT $${params.length}
       ) sub
       ORDER BY completed_at ASC, id ASC`,
      params
    );
    return res.rows;
  },

  async delete(id) {
    const res = await query('DELETE FROM quiz_attempts WHERE id = $1 RETURNING id', [Number(id)]);
    return res.rows[0] || null;
  },
};

module.exports = QuizAttemptModel;
