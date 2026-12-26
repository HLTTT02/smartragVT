const { query } = require('../config/database');

const BookmarkModel = {
  async findByDocumentId(documentId) {
    const res = await query(
      `SELECT id, document_id, page_number, label, created_at
       FROM document_bookmarks
       WHERE document_id = $1
       ORDER BY page_number ASC, created_at ASC`,
      [documentId]
    );
    return res.rows;
  },

  async upsert({ documentId, pageNumber, label = null }) {
    const res = await query(
      `INSERT INTO document_bookmarks (document_id, page_number, label)
       VALUES ($1, $2, $3)
       ON CONFLICT (document_id, page_number)
       DO UPDATE SET label = COALESCE(EXCLUDED.label, document_bookmarks.label)
       RETURNING id, document_id, page_number, label, created_at`,
      [documentId, Math.max(1, Number(pageNumber) || 1), label]
    );
    return res.rows[0];
  },

  async remove({ documentId, pageNumber }) {
    const res = await query(
      `DELETE FROM document_bookmarks
       WHERE document_id = $1 AND page_number = $2
       RETURNING id`,
      [documentId, Number(pageNumber)]
    );
    return res.rows[0] || null;
  },
};

module.exports = BookmarkModel;
