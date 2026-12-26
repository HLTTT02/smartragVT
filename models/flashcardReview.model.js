const { query } = require('../config/database');

const FlashcardReviewModel = {
  async create({ flashcardId, rating }) {
    const safeRating = Math.max(0, Math.min(5, Math.round(Number(rating))));
    const res = await query(
      `INSERT INTO flashcard_reviews (flashcard_id, rating)
       VALUES ($1, $2)
       RETURNING id, flashcard_id, rating, reviewed_at`,
      [Number(flashcardId), safeRating]
    );
    return res.rows[0];
  },

  async listByFlashcard(flashcardId, { limit = 50 } = {}) {
    const res = await query(
      `SELECT id, flashcard_id, rating, reviewed_at
       FROM flashcard_reviews
       WHERE flashcard_id = $1
       ORDER BY reviewed_at DESC, id DESC
       LIMIT $2`,
      [Number(flashcardId), Math.max(1, Number(limit) || 50)]
    );
    return res.rows;
  },

  async getDailyStats({ days = 7, subjectId = null } = {}) {
    const safeDays = Math.max(1, Math.min(90, Number(days) || 7));
    const params = [safeDays];
    let subjectJoin = '';
    let subjectWhere = '';
    if (subjectId) {
      params.push(Number(subjectId));
      subjectJoin = 'JOIN flashcards f ON f.id = fr.flashcard_id';
      subjectWhere = `AND f.subject_id = $${params.length}`;
    }

    const res = await query(
      `SELECT (fr.reviewed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS review_date,
              COUNT(*)::int AS total_reviews,
              COUNT(*) FILTER (WHERE fr.rating >= 3)::int AS remembered_count,
              ROUND(AVG(fr.rating)::numeric, 2)::float AS avg_rating
       FROM flashcard_reviews fr
       ${subjectJoin}
       WHERE fr.reviewed_at >= NOW() - ($1::int * INTERVAL '1 day')
         ${subjectWhere}
       GROUP BY review_date
       ORDER BY review_date ASC`,
      params
    );
    return res.rows;
  },

  async deleteByFlashcard(flashcardId) {
    const res = await query(
      'DELETE FROM flashcard_reviews WHERE flashcard_id = $1 RETURNING id',
      [Number(flashcardId)]
    );
    return res.rows.length;
  },
};

module.exports = FlashcardReviewModel;
