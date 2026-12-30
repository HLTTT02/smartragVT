const { query } = require('../config/database');

const DashboardModel = {
  async getDocumentStats(userId = null) {
    const params = [];
    const userClause = userId ? `AND user_id = $${params.push(Number(userId))}` : '';
    const res = await query(
      `SELECT COUNT(*)::int AS total_documents,
              COUNT(*) FILTER (WHERE processing_status = 'INDEXED')::int AS indexed_documents,
              COUNT(*) FILTER (WHERE processing_status IN ('PENDING', 'PROCESSING'))::int AS processing_documents
       FROM documents
       WHERE deleted_at IS NULL ${userClause}`,
      params
    );
    return res.rows[0];
  },

  async getRecentDocuments(limit = 4, userId = null) {
    const params = [];
    const userClause = userId ? `AND d.user_id = $${params.push(Number(userId))}` : '';
    params.push(Math.max(1, Math.min(10, Number(limit) || 4)));
    const res = await query(
      `SELECT d.id,
              d.subject_id,
              d.title,
              d.doc_type,
              d.processing_status,
              d.total_pages,
              d.last_read_page,
              d.last_opened_at,
              s.name AS subject_name,
              c.title AS chapter_title
       FROM documents d
       JOIN subjects s ON s.id = d.subject_id
       LEFT JOIN chapters c ON c.id = d.chapter_id
       WHERE d.deleted_at IS NULL ${userClause}
       ORDER BY d.last_opened_at DESC, d.id DESC
       LIMIT $${params.length}`,
      params
    );
    return res.rows;
  },

  async getWeeklyStudyMinutes(userId = null) {
    const params = [];
    const userClause = userId ? `AND user_id = $${params.push(Number(userId))}` : '';
    const res = await query(
      `SELECT COALESCE(SUM(duration_seconds), 0)::int AS total_seconds
       FROM study_sessions
       WHERE (started_at AT TIME ZONE 'Asia/Ho_Chi_Minh') >= date_trunc('week', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')
         ${userClause}`,
      params
    );
    return Math.round((res.rows[0]?.total_seconds || 0) / 60);
  },

  async getLast7DaysStudy(userId = null) {
    const params = [];
    const userClause = userId ? `AND ss.user_id = $${params.push(Number(userId))}` : '';
    const res = await query(
      `WITH days AS (
         SELECT generate_series(
           (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - INTERVAL '6 days',
           (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,
           INTERVAL '1 day'
         )::date AS study_date
       )
       SELECT d.study_date::text AS study_date,
              EXTRACT(ISODOW FROM d.study_date)::int AS iso_dow,
              COALESCE(SUM(ss.duration_seconds), 0)::int AS total_seconds
       FROM days d
       LEFT JOIN study_sessions ss
         ON (ss.started_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = d.study_date
         ${userClause}
       GROUP BY d.study_date
       ORDER BY d.study_date ASC`,
      params
    );
    return res.rows;
  },

  async getWeakestChapters(limit = 3, userId = null) {
    const params = [];
    const userClause = userId ? `WHERE s.user_id = $${params.push(Number(userId))}` : '';
    params.push(Math.max(1, Math.min(10, Number(limit) || 3)));
    const res = await query(
      `SELECT c.id AS chapter_id,
              c.title AS chapter_title,
              s.id AS subject_id,
              s.name AS subject_name,
              COUNT(qaa.id)::int AS total_answers,
              COUNT(qaa.id) FILTER (WHERE qaa.is_correct = FALSE)::int AS wrong_answers,
              ROUND(
                (COUNT(qaa.id) FILTER (WHERE qaa.is_correct = FALSE)::numeric / NULLIF(COUNT(qaa.id), 0)) * 100,
                1
              )::float AS wrong_rate
       FROM quiz_attempt_answers qaa
       JOIN quiz_questions qq ON qq.id = qaa.question_id
       JOIN chapters c ON c.id = qq.chapter_id
       JOIN subjects s ON s.id = c.subject_id
       ${userClause}
       GROUP BY c.id, c.title, s.id, s.name
       HAVING COUNT(qaa.id) > 0
       ORDER BY wrong_rate DESC, wrong_answers DESC
       LIMIT $${params.length}`,
      params
    );
    return res.rows;
  },
};

module.exports = DashboardModel;
