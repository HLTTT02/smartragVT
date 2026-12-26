const { query } = require('../config/database');

const ChapterModel = {
  async create({ subjectId, orderIndex, title, summaryNote = null, isCompleted = false }) {
    let resolvedOrder = Number(orderIndex);
    if (!Number.isInteger(resolvedOrder) || resolvedOrder <= 0) {
      const maxRes = await query(
        'SELECT COALESCE(MAX(order_index), 0)::int + 1 AS next_order FROM chapters WHERE subject_id = $1',
        [subjectId]
      );
      resolvedOrder = maxRes.rows[0].next_order;
    }

    const res = await query(
      `INSERT INTO chapters (subject_id, order_index, title, summary_note, is_completed)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, subject_id, order_index, title, summary_note, is_completed, updated_at`,
      [subjectId, resolvedOrder, title.trim(), summaryNote, Boolean(isCompleted)]
    );
    return res.rows[0];
  },

  async findBySubjectId(subjectId) {
    const res = await query(
      `SELECT id, subject_id, order_index, title, summary_note, is_completed, updated_at
       FROM chapters
       WHERE subject_id = $1
       ORDER BY order_index ASC, id ASC`,
      [subjectId]
    );
    return res.rows;
  },

  async findById(id) {
    const res = await query(
      `SELECT id, subject_id, order_index, title, summary_note, is_completed, updated_at
       FROM chapters
       WHERE id = $1`,
      [id]
    );
    return res.rows[0] || null;
  },

  async findOrCreateByTitle(subjectId, title) {
    const cleanTitle = (title || '').trim();
    if (!cleanTitle) return null;

    const existing = await query(
      `SELECT id, subject_id, order_index, title, summary_note, is_completed, updated_at
       FROM chapters
       WHERE subject_id = $1 AND LOWER(title) = LOWER($2)
       LIMIT 1`,
      [subjectId, cleanTitle]
    );
    if (existing.rows[0]) {
      return existing.rows[0];
    }

    return this.create({ subjectId, title: cleanTitle });
  },

  async update(id, { orderIndex, title, summaryNote, isCompleted }) {
    const res = await query(
      `UPDATE chapters
       SET order_index = COALESCE($2, order_index),
           title = COALESCE($3, title),
           summary_note = COALESCE($4, summary_note),
           is_completed = COALESCE($5, is_completed),
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, subject_id, order_index, title, summary_note, is_completed, updated_at`,
      [id, orderIndex ?? null, title ?? null, summaryNote ?? null, isCompleted ?? null]
    );
    return res.rows[0] || null;
  },

  async delete(id) {
    const res = await query('DELETE FROM chapters WHERE id = $1 RETURNING id', [id]);
    return res.rows[0] || null;
  },
};

module.exports = ChapterModel;
