const { pool } = require('../config/database');

const AdminModel = {
  async getOverviewStats() {
    const [
      usersRes,
      docsRes,
      chunksRes,
      ticketsRes,
      ai24hRes,
      recentFailedRes,
      oldestOpenTicketsRes,
      recentAiErrorsRes,
    ] = await Promise.all([
      pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE deleted_at IS NULL AND status = 'ACTIVE')::int AS active_users,
           COUNT(*) FILTER (WHERE deleted_at IS NULL AND status = 'LOCKED')::int AS locked_users,
           COUNT(*) FILTER (WHERE deleted_at IS NULL)::int AS total_users
         FROM users`
      ),
      pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE deleted_at IS NULL)::int AS active_docs,
           COUNT(*) FILTER (WHERE deleted_at IS NOT NULL)::int AS deleted_docs,
           COUNT(*) FILTER (WHERE deleted_at IS NULL AND processing_status = 'INDEXED')::int AS indexed_docs,
           COUNT(*) FILTER (WHERE deleted_at IS NULL AND processing_status = 'PENDING')::int AS pending_docs,
           COUNT(*) FILTER (WHERE deleted_at IS NULL AND processing_status = 'PROCESSING')::int AS processing_docs,
           COUNT(*) FILTER (WHERE deleted_at IS NULL AND processing_status = 'FAILED')::int AS failed_docs,
           COALESCE(SUM(file_size_bytes) FILTER (WHERE deleted_at IS NULL), 0)::bigint AS total_bytes
         FROM documents`
      ),
      pool.query(`SELECT COUNT(*)::int AS total_chunks FROM document_chunks`),
      pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'OPEN')::int AS open_tickets,
           COUNT(*) FILTER (WHERE status = 'IN_PROGRESS')::int AS in_progress_tickets,
           COUNT(*) FILTER (WHERE status = 'RESOLVED')::int AS resolved_tickets,
           COUNT(*)::int AS total_tickets
         FROM support_tickets`
      ),
      pool.query(
        `SELECT
           COUNT(*)::int AS calls_24h,
           COUNT(*) FILTER (WHERE status = 'ERROR')::int AS errors_24h,
           COALESCE(SUM(input_tokens + output_tokens), 0)::bigint AS tokens_24h,
           COALESCE(ROUND(AVG(latency_ms))::int, 0) AS avg_latency_24h
         FROM ai_usage_logs
         WHERE created_at >= now() - INTERVAL '24 hours'`
      ),
      pool.query(
        `SELECT d.id, d.title, d.doc_type, d.processing_status, d.error_message, d.created_at,
                s.name AS subject_name, u.email AS user_email
         FROM documents d
         JOIN subjects s ON s.id = d.subject_id
         LEFT JOIN users u ON u.id = d.user_id
         WHERE d.deleted_at IS NULL AND d.processing_status = 'FAILED'
         ORDER BY d.created_at DESC
         LIMIT 5`
      ),
      pool.query(
        `SELECT t.id, t.category, t.subject, t.status, t.created_at, u.email AS user_email
         FROM support_tickets t
         LEFT JOIN users u ON u.id = t.user_id
         WHERE t.status = 'OPEN'
         ORDER BY t.created_at ASC
         LIMIT 5`
      ),
      pool.query(
        `SELECT id, action_type, model_name, latency_ms, error_message, created_at
         FROM ai_usage_logs
         WHERE status = 'ERROR'
         ORDER BY created_at DESC
         LIMIT 5`
      ),
    ]);

    const u = usersRes.rows[0] || {};
    const d = docsRes.rows[0] || {};
    const a = ai24hRes.rows[0] || {};
    const t = ticketsRes.rows[0] || {};

    return {
      users: {
        active: u.active_users || 0,
        locked: u.locked_users || 0,
        total: u.total_users || 0,
      },
      documents: {
        active: d.active_docs || 0,
        deleted: d.deleted_docs || 0,
        indexed: d.indexed_docs || 0,
        pending: d.pending_docs || 0,
        processing: d.processing_docs || 0,
        failed: d.failed_docs || 0,
        totalBytes: Number(d.total_bytes || 0),
      },
      totalChunks: chunksRes.rows[0]?.total_chunks || 0,
      tickets: {
        open: t.open_tickets || 0,
        inProgress: t.in_progress_tickets || 0,
        resolved: t.resolved_tickets || 0,
        total: t.total_tickets || 0,
      },
      ai24h: {
        calls: a.calls_24h || 0,
        errors: a.errors_24h || 0,
        errorRate: a.calls_24h > 0 ? Number(((a.errors_24h / a.calls_24h) * 100).toFixed(1)) : 0,
        tokens: Number(a.tokens_24h || 0),
        avgLatencyMs: a.avg_latency_24h || 0,
      },
      recentIssueDocs: recentFailedRes.rows,
      oldestOpenTickets: oldestOpenTicketsRes.rows,
      recentAiErrors: recentAiErrorsRes.rows,
    };
  },

  async listDocuments({ status, docType, fromDate, toDate, includeDeleted = false, q, page = 1, limit = 20 } = {}) {
    const conditions = [];
    const params = [];

    if (!includeDeleted) {
      conditions.push(`d.deleted_at IS NULL`);
    }
    if (status) {
      params.push(status);
      conditions.push(`d.processing_status = $${params.length}`);
    }
    if (docType) {
      params.push(docType);
      conditions.push(`d.doc_type = $${params.length}`);
    }
    if (fromDate) {
      params.push(fromDate);
      conditions.push(`(d.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= $${params.length}::date`);
    }
    if (toDate) {
      params.push(toDate);
      conditions.push(`(d.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <= $${params.length}::date`);
    }
    if (q) {
      params.push(`%${q}%`);
      conditions.push(
        `(d.title ILIKE $${params.length} OR s.name ILIKE $${params.length} OR COALESCE(u.email, '') ILIKE $${params.length} OR COALESCE(u.display_name, '') ILIKE $${params.length})`
      );
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = (page - 1) * limit;

    const [countRes, dataRes] = await Promise.all([
      pool.query(
        `SELECT COUNT(*)::int AS total
         FROM documents d
         JOIN subjects s ON s.id = d.subject_id
         LEFT JOIN users u ON u.id = d.user_id
         ${whereClause}`,
        params
      ),
      pool.query(
        `SELECT
           d.id, d.title, d.doc_type, d.file_size_bytes, d.total_pages,
           d.processing_status, d.error_message, d.deleted_at, d.created_at,
           s.id AS subject_id, s.name AS subject_name,
           c.title AS chapter_title,
           u.display_name AS user_name,
           u.email AS user_email,
           (SELECT COUNT(*)::int FROM document_chunks dc WHERE dc.document_id = d.id) AS chunk_count
         FROM documents d
         JOIN subjects s ON s.id = d.subject_id
         LEFT JOIN chapters c ON c.id = d.chapter_id
         LEFT JOIN users u ON u.id = d.user_id
         ${whereClause}
         ORDER BY d.created_at DESC, d.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
    ]);

    return {
      items: dataRes.rows,
      total: countRes.rows[0]?.total || 0,
      page,
      limit,
    };
  },

  /**
   * Chi tiết kỹ thuật của tài liệu (KHÔNG trả về content_text hay summary_text của học viên).
   */
  async getDocumentDetail(id) {
    const { rows } = await pool.query(
      `SELECT
         d.id, d.title, d.doc_type, d.file_size_bytes, d.total_pages,
         d.processing_status, d.error_message, d.deleted_at, d.created_at,
         s.name AS subject_name, c.title AS chapter_title,
         u.display_name AS user_name, u.email AS user_email,
         (SELECT COUNT(*)::int FROM document_chunks dc WHERE dc.document_id = d.id) AS chunk_count
       FROM documents d
       JOIN subjects s ON s.id = d.subject_id
       LEFT JOIN chapters c ON c.id = d.chapter_id
       LEFT JOIN users u ON u.id = d.user_id
       WHERE d.id = $1`,
      [id]
    );
    return rows[0] || null;
  },

  async softDeleteDocument(id) {
    const { rows } = await pool.query(
      `UPDATE documents
       SET deleted_at = now()
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, title, deleted_at`,
      [id]
    );
    return rows[0] || null;
  },

  async restoreDocument(id) {
    const { rows } = await pool.query(
      `UPDATE documents
       SET deleted_at = NULL
       WHERE id = $1 AND deleted_at IS NOT NULL
       RETURNING id, title, deleted_at`,
      [id]
    );
    return rows[0] || null;
  },

  async getSystemAnalytics(days = 30) {
    const safeDays = [7, 30, 90].includes(Number(days)) ? Number(days) : 30;
    const [userGrowthRes, activitiesRes, fcStateRes, reviewRateRes, quizRes, weakChaptersRes] =
      await Promise.all([
        pool.query(
          `WITH days AS (
             SELECT generate_series(
               (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - ($1::int - 1),
               (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,
               INTERVAL '1 day'
             )::date AS day
           )
           SELECT d.day::text AS date,
                  COUNT(u.id)::int AS new_users
           FROM days d
           LEFT JOIN users u
             ON (u.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = d.day
             AND u.deleted_at IS NULL
           GROUP BY d.day
           ORDER BY d.day ASC`,
          [safeDays]
        ),
        pool.query(
          `SELECT
             activity_type,
             COALESCE(SUM(duration_seconds), 0)::int AS total_seconds,
             COUNT(*)::int AS sessions
           FROM study_sessions
           WHERE (started_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >=
                 ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - ($1::int - 1))
           GROUP BY activity_type`,
          [safeDays]
        ),
        pool.query(`SELECT state, COUNT(*)::int AS cnt FROM flashcards GROUP BY state`),
        pool.query(
          `SELECT
             COUNT(*)::int AS total_reviews,
             COUNT(*) FILTER (WHERE rating >= 3)::int AS remembered
           FROM flashcard_reviews
           WHERE (reviewed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >=
                 ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - ($1::int - 1))`,
          [safeDays]
        ),
        pool.query(
          `SELECT
             COUNT(*)::int AS total_attempts,
             ROUND(AVG(score_percent)::numeric, 1) AS avg_score,
             ROUND(MAX(score_percent)::numeric, 1) AS best_score
           FROM quiz_attempts
           WHERE (completed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >=
                 ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - ($1::int - 1))`,
          [safeDays]
        ),
        pool.query(
          `SELECT
             qq.chapter_id,
             COALESCE(c.title, 'Chưa phân chương') AS chapter_title,
             s.name AS subject_name,
             COUNT(qaa.id)::int AS quiz_total,
             COUNT(qaa.id) FILTER (WHERE qaa.is_correct = FALSE)::int AS quiz_wrong
           FROM quiz_attempt_answers qaa
           JOIN quiz_questions qq ON qq.id = qaa.question_id
           JOIN quizzes q ON q.id = qq.quiz_id
           JOIN subjects s ON s.id = q.subject_id
           LEFT JOIN chapters c ON c.id = qq.chapter_id
           GROUP BY qq.chapter_id, COALESCE(c.title, 'Chưa phân chương'), s.name
           HAVING COUNT(qaa.id) > 0
           ORDER BY (COUNT(qaa.id) FILTER (WHERE qaa.is_correct = FALSE)::float / GREATEST(COUNT(qaa.id), 1)) DESC
           LIMIT 8`
        ),
      ]);

    const fcByState = { NEW: 0, LEARNING: 0, REVIEW: 0, MASTERED: 0 };
    for (const r of fcStateRes.rows) fcByState[r.state] = r.cnt;

    const rev = reviewRateRes.rows[0] || {};
    const retentionRate =
      rev.total_reviews > 0 ? Math.round((rev.remembered / rev.total_reviews) * 100) : null;
    const q = quizRes.rows[0] || {};

    return {
      days: safeDays,
      userGrowth: userGrowthRes.rows,
      totalNewUsers: userGrowthRes.rows.reduce((acc, r) => acc + (r.new_users || 0), 0),
      activities: activitiesRes.rows.map((r) => ({
        type: r.activity_type,
        minutes: Math.round((r.total_seconds || 0) / 60),
        sessions: r.sessions,
      })),
      flashcards: {
        byState: fcByState,
        totalReviews: rev.total_reviews || 0,
        retentionRate,
      },
      quizzes: {
        totalAttempts: q.total_attempts || 0,
        avgScore: q.avg_score !== null && q.avg_score !== undefined ? Number(q.avg_score) : null,
        bestScore: q.best_score !== null && q.best_score !== undefined ? Number(q.best_score) : null,
      },
      weakChapters: weakChaptersRes.rows.map((w) => ({
        ...w,
        wrong_rate: Math.round((w.quiz_wrong / Math.max(1, w.quiz_total)) * 100),
      })),
    };
  },
};

module.exports = AdminModel;
