const { query } = require('../config/database');

function normalizeRole(role) {
  return String(role || '').toUpperCase() === 'ASSISTANT' ? 'ASSISTANT' : 'USER';
}

const ChatMessageModel = {
  async create({ sessionId, role, content, citations = [] }) {
    const res = await query(
      `INSERT INTO chat_messages (session_id, role, content, citations)
       VALUES ($1, $2, $3, $4::jsonb)
       RETURNING id, session_id, role, content, citations, created_at`,
      [Number(sessionId), normalizeRole(role), String(content || ''), JSON.stringify(citations)]
    );
    return res.rows[0];
  },

  async listBySession(sessionId, limit = 50) {
    const res = await query(
      `SELECT id, session_id, role, content, citations, created_at
       FROM chat_messages
       WHERE session_id = $1
       ORDER BY created_at ASC, id ASC
       LIMIT $2`,
      [Number(sessionId), Number(limit)]
    );
    return res.rows;
  },
};

module.exports = ChatMessageModel;
