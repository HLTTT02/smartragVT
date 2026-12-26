const { query } = require('../config/database');

const ChatSessionModel = {
  async create({ subjectId, documentId = null, title }) {
    const res = await query(
      `INSERT INTO chat_sessions (subject_id, document_id, title)
       VALUES ($1, $2, $3)
       RETURNING id, subject_id, document_id, title, created_at`,
      [Number(subjectId), documentId ? Number(documentId) : null, title || 'Phiên hỏi đáp mới']
    );
    return res.rows[0];
  },

  async findById(sessionId) {
    const res = await query(
      `SELECT id, subject_id, document_id, title, created_at
       FROM chat_sessions
       WHERE id = $1`,
      [Number(sessionId)]
    );
    return res.rows[0] || null;
  },

  async findLatestByDocument(documentId) {
    const res = await query(
      `SELECT id, subject_id, document_id, title, created_at
       FROM chat_sessions
       WHERE document_id = $1
       ORDER BY created_at DESC, id DESC
       LIMIT 1`,
      [Number(documentId)]
    );
    return res.rows[0] || null;
  },

  async findOrCreateByDocument({ documentId, subjectId, title }) {
    const existing = await this.findLatestByDocument(documentId);
    if (existing) return existing;
    return this.create({
      subjectId,
      documentId,
      title: title || 'Phiên hỏi đáp mới',
    });
  },

  async listBySubject(subjectId) {
    const res = await query(
      `SELECT id, subject_id, document_id, title, created_at
       FROM chat_sessions
       WHERE subject_id = $1
       ORDER BY created_at DESC, id DESC`,
      [Number(subjectId)]
    );
    return res.rows;
  },

  async deleteByDocument(documentId) {
    await query('DELETE FROM chat_sessions WHERE document_id = $1', [Number(documentId)]);
  },
};

module.exports = ChatSessionModel;
