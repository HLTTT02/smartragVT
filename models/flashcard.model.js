const { query } = require('../config/database');

const BASE_SELECT = `
  SELECT f.id,
         f.subject_id,
         f.document_id,
         f.chapter_id,
         f.front,
         f.back,
         f.source_page,
         f.ease_factor,
         f.interval_days,
         f.repetitions,
         f.last_reviewed_at,
         f.next_review_at,
         s.name AS subject_name,
         d.title AS document_title,
         c.title AS chapter_title
  FROM flashcards f
  JOIN subjects s ON s.id = f.subject_id
  LEFT JOIN documents d ON d.id = f.document_id
  LEFT JOIN chapters c ON c.id = f.chapter_id
`;

const FlashcardModel = {
  async create({
    subjectId,
    documentId = null,
    chapterId = null,
    front,
    back,
    sourcePage = null,
  }) {
    const res = await query(
      `INSERT INTO flashcards (
         subject_id,
         document_id,
         chapter_id,
         front,
         back,
         source_page
       )
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [
        Number(subjectId),
        documentId ? Number(documentId) : null,
        chapterId ? Number(chapterId) : null,
        String(front || '').trim(),
        String(back || '').trim(),
        sourcePage ? Math.max(1, Number(sourcePage)) : null,
      ]
    );
    return this.findById(res.rows[0].id);
  },

  async createMany({ subjectId, documentId = null, chapterId = null, cards = [] }) {
    const created = [];
    for (const card of cards) {
      const row = await this.create({
        subjectId,
        documentId: card.documentId ?? documentId,
        chapterId: card.chapterId ?? chapterId,
        front: card.front,
        back: card.back,
        sourcePage: card.sourcePage ?? card.source_page ?? null,
      });
      created.push(row);
    }
    return created;
  },

  async findById(id) {
    const res = await query(`${BASE_SELECT} WHERE f.id = $1`, [Number(id)]);
    return res.rows[0] || null;
  },

  async listByDocument(documentId, { dueOnly = false } = {}) {
    const dueClause = dueOnly ? 'AND f.next_review_at <= NOW()' : '';
    const orderClause = dueOnly ? 'ORDER BY f.next_review_at ASC, f.id ASC' : 'ORDER BY f.id ASC';
    const res = await query(
      `${BASE_SELECT}
       WHERE f.document_id = $1 ${dueClause}
       ${orderClause}`,
      [Number(documentId)]
    );
    return res.rows;
  },

  async listBySubject(subjectId, { documentId = null, chapterId = null, dueOnly = false } = {}) {
    const conditions = ['f.subject_id = $1'];
    const params = [Number(subjectId)];

    if (documentId) {
      params.push(Number(documentId));
      conditions.push(`f.document_id = $${params.length}`);
    }
    if (chapterId) {
      params.push(Number(chapterId));
      conditions.push(`f.chapter_id = $${params.length}`);
    }
    if (dueOnly) {
      conditions.push('f.next_review_at <= NOW()');
    }

    const res = await query(
      `${BASE_SELECT}
       WHERE ${conditions.join(' AND ')}
       ORDER BY f.next_review_at ASC, f.id ASC`,
      params
    );
    return res.rows;
  },

  async update(id, { front, back, sourcePage, chapterId }) {
    const res = await query(
      `UPDATE flashcards
       SET front = COALESCE($2, front),
           back = COALESCE($3, back),
           source_page = COALESCE($4, source_page),
           chapter_id = COALESCE($5, chapter_id)
       WHERE id = $1
       RETURNING id`,
      [
        Number(id),
        front !== undefined ? String(front).trim() : null,
        back !== undefined ? String(back).trim() : null,
        sourcePage !== undefined ? (sourcePage ? Math.max(1, Number(sourcePage)) : null) : null,
        chapterId !== undefined ? (chapterId ? Number(chapterId) : null) : null,
      ]
    );
    return res.rows[0] ? this.findById(res.rows[0].id) : null;
  },

  async updateSM2(id, { repetitions, intervalDays, easeFactor, nextReviewAt }) {
    const safeEase = Math.max(1.3, Number(easeFactor) || 2.5);
    const safeInterval = Math.max(0, Math.round(Number(intervalDays) || 0));
    const safeReps = Math.max(0, Math.round(Number(repetitions) || 0));

    const res = await query(
      `UPDATE flashcards
       SET repetitions = $2,
           interval_days = $3,
           ease_factor = $4,
           last_reviewed_at = NOW(),
           next_review_at = $5
       WHERE id = $1
       RETURNING id`,
      [Number(id), safeReps, safeInterval, safeEase, nextReviewAt]
    );
    return res.rows[0] ? this.findById(res.rows[0].id) : null;
  },

  async delete(id) {
    const res = await query('DELETE FROM flashcards WHERE id = $1 RETURNING id', [Number(id)]);
    return res.rows[0] || null;
  },

  async deleteByDocument(documentId) {
    const res = await query('DELETE FROM flashcards WHERE document_id = $1 RETURNING id', [
      Number(documentId),
    ]);
    return res.rows.length;
  },

  async getChapterStats(subjectId) {
    const res = await query(
      `SELECT f.chapter_id,
              COALESCE(c.title, 'Chung') AS chapter_title,
              COUNT(*)::int AS total_cards,
              COUNT(*) FILTER (WHERE f.next_review_at <= NOW())::int AS due_cards,
              ROUND(AVG(f.ease_factor)::numeric, 2)::float AS avg_ease_factor
       FROM flashcards f
       LEFT JOIN chapters c ON c.id = f.chapter_id
       WHERE f.subject_id = $1
       GROUP BY f.chapter_id, c.title
       ORDER BY f.chapter_id ASC NULLS LAST`,
      [Number(subjectId)]
    );
    return res.rows;
  },
};

module.exports = FlashcardModel;
