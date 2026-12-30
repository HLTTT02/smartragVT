const { query } = require('../config/database');

const StudyToolModel = {
  async getDocumentStudyArtifacts(documentId) {
    // [NHÓM A]: lọc theo user_id
    const res = await query(
      `SELECT d.id,
              d.subject_id,
              d.chapter_id,
              d.title,
              d.doc_type,
              d.total_pages,
              d.summary_text,
              d.summary_generated_at,
              d.mindmap_data,
              d.mindmap_generated_at,
              s.name AS subject_name,
              c.title AS chapter_title
       FROM documents d
       JOIN subjects s ON s.id = d.subject_id
       LEFT JOIN chapters c ON c.id = d.chapter_id
       WHERE d.id = $1`,
      [Number(documentId)]
    );
    return res.rows[0] || null;
  },

  async saveSummary(documentId, summaryPayload) {
    const serialized =
      typeof summaryPayload === 'string' ? summaryPayload : JSON.stringify(summaryPayload);
    const res = await query(
      `UPDATE documents
       SET summary_text = $2,
           summary_generated_at = NOW()
       WHERE id = $1
       RETURNING id, summary_text, summary_generated_at`,
      [Number(documentId), serialized]
    );
    return res.rows[0] || null;
  },

  async saveMindmap(documentId, mindmapJson) {
    const res = await query(
      `UPDATE documents
       SET mindmap_data = $2::jsonb,
           mindmap_generated_at = NOW()
       WHERE id = $1
       RETURNING id, mindmap_data, mindmap_generated_at`,
      [Number(documentId), JSON.stringify(mindmapJson)]
    );
    return res.rows[0] || null;
  },

  async logAiUsage({
    actionType,
    modelName,
    latencyMs = 0,
    status = 'SUCCESS',
    errorMessage = null,
  }) {
    // [NHÓM A]: lưu thêm user_id
    try {
      await query(
        `INSERT INTO ai_usage_logs (action_type, model_name, latency_ms, status, error_message)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          actionType,
          String(modelName || 'gemini'),
          Math.max(0, Math.round(Number(latencyMs) || 0)),
          status === 'ERROR' ? 'ERROR' : 'SUCCESS',
          errorMessage ? String(errorMessage).slice(0, 500) : null,
        ]
      );
    } catch {
      // Không chặn luồng chính nếu log lỗi
    }
  },
};

module.exports = StudyToolModel;
