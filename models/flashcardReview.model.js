const { query } = require('../config/database');

const FlashcardReviewModel = {
  async create(
    { userId = null, flashcardId, rating, durationMs = null, prevIntervalDays = null, prevEaseFactor = null },
    client = null
  ) {
    const exec = client ? client.query.bind(client) : query;
    const safeRating = Math.max(0, Math.min(5, Math.round(Number(rating))));
    const safeDuration =
      durationMs !== null && durationMs !== undefined && Number(durationMs) > 0
        ? Math.round(Number(durationMs))
        : null;
    const safePrevInterval =
      prevIntervalDays !== null && prevIntervalDays !== undefined
        ? Math.max(0, Math.round(Number(prevIntervalDays)))
        : null;
    const safePrevEase =
      prevEaseFactor !== null && prevEaseFactor !== undefined
        ? Math.max(1.3, Number(prevEaseFactor))
        : null;

    const res = await exec(
      `INSERT INTO flashcard_reviews (
         user_id,
         flashcard_id,
         rating,
         duration_ms,
         prev_interval_days,
         prev_ease_factor
       )
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, user_id, flashcard_id, rating, duration_ms, prev_interval_days, prev_ease_factor, reviewed_at`,
      [userId || null, Number(flashcardId), safeRating, safeDuration, safePrevInterval, safePrevEase]
    );
    return res.rows[0];
  },

  async listByFlashcard(flashcardId, { limit = 50 } = {}) {
    const res = await query(
      `SELECT id, flashcard_id, rating, duration_ms, prev_interval_days, prev_ease_factor, reviewed_at
       FROM flashcard_reviews
       WHERE flashcard_id = $1
       ORDER BY reviewed_at DESC, id DESC
       LIMIT $2`,
      [Number(flashcardId), Math.max(1, Number(limit) || 50)]
    );
    return res.rows;
  },

  async countTodayStats({ userId = null, subjectId = null, documentId = null } = {}) {
    const conditions = [
      "(fr.reviewed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date",
    ];
    const params = [];
    if (userId) {
      params.push(Number(userId));
      conditions.push(`fr.user_id = $${params.length}`);
    }
    let joinFlashcards = '';
    if (subjectId || documentId) {
      joinFlashcards = 'JOIN flashcards f ON f.id = fr.flashcard_id';
      if (subjectId) {
        params.push(Number(subjectId));
        conditions.push(`f.subject_id = $${params.length}`);
      }
      if (documentId) {
        params.push(Number(documentId));
        conditions.push(`f.document_id = $${params.length}`);
      }
    }

    const res = await query(
      `SELECT COUNT(*)::int AS reviewed_today,
              COUNT(DISTINCT fr.flashcard_id) FILTER (WHERE fr.prev_interval_days = 0)::int AS new_studied_today,
              COUNT(*) FILTER (WHERE fr.rating >= 3)::int AS remembered_today
       FROM flashcard_reviews fr
       ${joinFlashcards}
       WHERE ${conditions.join(' AND ')}`,
      params
    );
    return res.rows[0];
  },

  async getDistinctReviewDates({ userId = null, subjectId = null, documentId = null, days = 90 } = {}) {
    const params = [Math.max(1, Math.min(365, Number(days) || 90))];
    const conditions = ["fr.reviewed_at >= NOW() - ($1::int * INTERVAL '1 day')"];
    if (userId) {
      params.push(Number(userId));
      conditions.push(`fr.user_id = $${params.length}`);
    }
    let joinFlashcards = '';
    if (subjectId || documentId) {
      joinFlashcards = 'JOIN flashcards f ON f.id = fr.flashcard_id';
      if (subjectId) {
        params.push(Number(subjectId));
        conditions.push(`f.subject_id = $${params.length}`);
      }
      if (documentId) {
        params.push(Number(documentId));
        conditions.push(`f.document_id = $${params.length}`);
      }
    }

    const res = await query(
      `SELECT DISTINCT (fr.reviewed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS review_date
       FROM flashcard_reviews fr
       ${joinFlashcards}
       WHERE ${conditions.join(' AND ')}
       ORDER BY review_date DESC`,
      params
    );
    return res.rows.map((r) => r.review_date);
  },

  async getDailyStats({ userId = null, days = 7, subjectId = null, documentId = null } = {}) {
    const safeDays = Math.max(1, Math.min(90, Number(days) || 7));
    const params = [safeDays];
    const conditions = ["fr.reviewed_at >= NOW() - ($1::int * INTERVAL '1 day')"];
    if (userId) {
      params.push(Number(userId));
      conditions.push(`fr.user_id = $${params.length}`);
    }
    let joinFlashcards = '';
    if (subjectId || documentId) {
      joinFlashcards = 'JOIN flashcards f ON f.id = fr.flashcard_id';
      if (subjectId) {
        params.push(Number(subjectId));
        conditions.push(`f.subject_id = $${params.length}`);
      }
      if (documentId) {
        params.push(Number(documentId));
        conditions.push(`f.document_id = $${params.length}`);
      }
    }

    const res = await query(
      `SELECT (fr.reviewed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS review_date,
              COUNT(*)::int AS total_reviews,
              COUNT(*) FILTER (WHERE fr.rating >= 3)::int AS remembered_count,
              ROUND(AVG(fr.rating)::numeric, 2)::float AS avg_rating
       FROM flashcard_reviews fr
       ${joinFlashcards}
       WHERE ${conditions.join(' AND ')}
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
