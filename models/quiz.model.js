const { query } = require('../config/database');

const BASE_SELECT = `
  SELECT q.id,
         q.user_id,
         q.subject_id,
         q.chapter_id,
         q.document_id,
         q.title,
         q.created_at,
         s.name AS subject_name,
         c.title AS chapter_title,
         d.title AS document_title,
         (SELECT COUNT(*)::int FROM quiz_questions qq WHERE qq.quiz_id = q.id) AS question_count,
         (SELECT COUNT(*)::int FROM quiz_attempts qa WHERE qa.quiz_id = q.id) AS attempt_count,
         (SELECT MAX(qa.score_percent)::float FROM quiz_attempts qa WHERE qa.quiz_id = q.id) AS best_score_percent,
         (SELECT qa.score_percent::float FROM quiz_attempts qa WHERE qa.quiz_id = q.id ORDER BY qa.completed_at DESC, qa.id DESC LIMIT 1) AS latest_score_percent,
         (SELECT qa.completed_at FROM quiz_attempts qa WHERE qa.quiz_id = q.id ORDER BY qa.completed_at DESC, qa.id DESC LIMIT 1) AS last_attempted_at
  FROM quizzes q
  JOIN subjects s ON s.id = q.subject_id
  LEFT JOIN chapters c ON c.id = q.chapter_id
  LEFT JOIN documents d ON d.id = q.document_id
`;

const QuizModel = {
  async create({ userId = null, subjectId, chapterId = null, documentId = null, title }, client = null) {
    const exec = client ? client.query.bind(client) : query;
    const res = await exec(
      `INSERT INTO quizzes (user_id, subject_id, chapter_id, document_id, title)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, user_id, subject_id, chapter_id, document_id, title, created_at`,
      [
        userId || null,
        Number(subjectId),
        chapterId ? Number(chapterId) : null,
        documentId ? Number(documentId) : null,
        String(title || 'Bài kiểm tra mới').trim(),
      ]
    );
    return res.rows[0];
  },

  async findById(id) {
    const res = await query(`${BASE_SELECT} WHERE q.id = $1`, [Number(id)]);
    return res.rows[0] || null;
  },

  async listAll({ userId = null, subjectId = null, documentId = null } = {}) {
    const conditions = [];
    const params = [];

    if (userId) {
      params.push(Number(userId));
      conditions.push(`q.user_id = $${params.length}`);
    }
    if (subjectId) {
      params.push(Number(subjectId));
      conditions.push(`q.subject_id = $${params.length}`);
    }
    if (documentId) {
      params.push(Number(documentId));
      conditions.push(`q.document_id = $${params.length}`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await query(
      `${BASE_SELECT}
       ${whereClause}
       ORDER BY q.created_at DESC, q.id DESC`,
      params
    );
    return res.rows;
  },

  async listBySubject(subjectId) {
    return this.listAll({ subjectId });
  },

  async listByDocument(documentId) {
    return this.listAll({ documentId });
  },

  async updateTitle(id, title) {
    const res = await query(
      `UPDATE quizzes
       SET title = $2
       WHERE id = $1
       RETURNING id`,
      [Number(id), String(title || '').trim()]
    );
    return res.rows[0] ? this.findById(res.rows[0].id) : null;
  },

  async countAll(userId = null) {
    const res = userId
      ? await query('SELECT COUNT(*)::int AS total FROM quizzes WHERE user_id = $1', [Number(userId)])
      : await query('SELECT COUNT(*)::int AS total FROM quizzes');
    return res.rows[0]?.total || 0;
  },

  async delete(id) {
    const res = await query('DELETE FROM quizzes WHERE id = $1 RETURNING id', [Number(id)]);
    return res.rows[0] || null;
  },
};

module.exports = QuizModel;
