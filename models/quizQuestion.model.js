const { query } = require('../config/database');

const QuizQuestionModel = {
  async create(
    {
      quizId,
      chapterId = null,
      orderIndex,
      questionText,
      options,
      correctOption,
      explanation = null,
      sourcePage = null,
    },
    client = null
  ) {
    const exec = client ? client.query.bind(client) : query;
    const res = await exec(
      `INSERT INTO quiz_questions (
         quiz_id,
         chapter_id,
         order_index,
         question_text,
         options,
         correct_option,
         explanation,
         source_page
       )
       VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8)
       RETURNING id, quiz_id, chapter_id, order_index, question_text, options, correct_option, explanation, source_page`,
      [
        Number(quizId),
        chapterId ? Number(chapterId) : null,
        Math.max(1, Number(orderIndex) || 1),
        String(questionText || '').trim(),
        JSON.stringify(options || {}),
        String(correctOption || '').trim(),
        explanation ? String(explanation).trim() : null,
        sourcePage ? Math.max(1, Number(sourcePage)) : null,
      ]
    );
    return res.rows[0];
  },

  async createMany(quizId, questions = [], client = null) {
    const inserted = [];
    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i];
      const row = await this.create(
        {
          quizId,
          chapterId: q.chapterId ?? q.chapter_id ?? null,
          orderIndex: q.orderIndex ?? q.order_index ?? i + 1,
          questionText: q.questionText ?? q.question_text,
          options: q.options,
          correctOption: q.correctOption ?? q.correct_option,
          explanation: q.explanation ?? null,
          sourcePage: q.sourcePage ?? q.source_page ?? null,
        },
        client
      );
      inserted.push(row);
    }
    return inserted;
  },

  async findById(id) {
    const res = await query(
      `SELECT qq.id,
              qq.quiz_id,
              qq.chapter_id,
              qq.order_index,
              qq.question_text,
              qq.options,
              qq.correct_option,
              qq.explanation,
              qq.source_page,
              c.title AS chapter_title
       FROM quiz_questions qq
       LEFT JOIN chapters c ON c.id = qq.chapter_id
       WHERE qq.id = $1`,
      [Number(id)]
    );
    return res.rows[0] || null;
  },

  async listByQuiz(quizId) {
    const res = await query(
      `SELECT qq.id,
              qq.quiz_id,
              qq.chapter_id,
              qq.order_index,
              qq.question_text,
              qq.options,
              qq.correct_option,
              qq.explanation,
              qq.source_page,
              c.title AS chapter_title
       FROM quiz_questions qq
       LEFT JOIN chapters c ON c.id = qq.chapter_id
       WHERE qq.quiz_id = $1
       ORDER BY qq.order_index ASC, qq.id ASC`,
      [Number(quizId)]
    );
    return res.rows;
  },

  async deleteByQuiz(quizId) {
    const res = await query('DELETE FROM quiz_questions WHERE quiz_id = $1 RETURNING id', [
      Number(quizId),
    ]);
    return res.rows.length;
  },
};

module.exports = QuizQuestionModel;
