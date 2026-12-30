const { query } = require('../config/database');

const StatisticsModel = {
  /**
   * Chuỗi thời gian học theo từng ngày (Asia/Ho_Chi_Minh), chia sẵn theo 4 activity_type.
   */
  async getDailyStudySeries({ days = 7, subjectId = null, userId = null } = {}) {
    const safeDays = [7, 30, 90].includes(Number(days)) ? Number(days) : 7;
    const params = [safeDays - 1];
    const filters = [];
    if (subjectId) filters.push(`AND ss.subject_id = $${params.push(Number(subjectId))}`);
    if (userId) filters.push(`AND ss.user_id = $${params.push(Number(userId))}`);

    const res = await query(
      `WITH days AS (
         SELECT generate_series(
           (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - ($1::int * INTERVAL '1 day'),
           (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,
           INTERVAL '1 day'
         )::date AS study_date
       )
       SELECT d.study_date::text AS study_date,
              COALESCE(SUM(ss.duration_seconds), 0)::int AS total_seconds,
              COUNT(ss.id)::int AS session_count,
              COALESCE(SUM(ss.duration_seconds) FILTER (WHERE ss.activity_type = 'READ_DOC'), 0)::int AS read_doc_seconds,
              COALESCE(SUM(ss.duration_seconds) FILTER (WHERE ss.activity_type = 'FLASHCARD'), 0)::int AS flashcard_seconds,
              COALESCE(SUM(ss.duration_seconds) FILTER (WHERE ss.activity_type = 'QUIZ'), 0)::int AS quiz_seconds,
              COALESCE(SUM(ss.duration_seconds) FILTER (WHERE ss.activity_type = 'AI_CHAT'), 0)::int AS ai_chat_seconds
       FROM days d
       LEFT JOIN study_sessions ss
         ON (ss.started_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = d.study_date
         ${filters.join(' ')}
       GROUP BY d.study_date
       ORDER BY d.study_date ASC`,
      params
    );
    return res.rows;
  },

  /**
   * Tổng thời gian học trong tuần hiện tại (Thứ 2 -> Chủ nhật theo Asia/Ho_Chi_Minh).
   */
  async getCurrentWeekStudySeconds({ userId = null, subjectId = null } = {}) {
    const params = [];
    const conds = [
      "(started_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= date_trunc('week', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date",
    ];
    if (userId) conds.push(`user_id = $${params.push(Number(userId))}`);
    if (subjectId) conds.push(`subject_id = $${params.push(Number(subjectId))}`);

    const res = await query(
      `SELECT COALESCE(SUM(duration_seconds), 0)::int AS total_seconds
       FROM study_sessions
       WHERE ${conds.join(' AND ')}`,
      params
    );
    return res.rows[0]?.total_seconds || 0;
  },

  /**
   * Danh sách lượt làm Quiz trong khoảng ngày (Asia/Ho_Chi_Minh) để vẽ biểu đồ đường & tính TB.
   */
  async getQuizAttemptsInRange({ days = 7, subjectId = null, userId = null } = {}) {
    const safeDays = [7, 30, 90].includes(Number(days)) ? Number(days) : 7;
    const params = [safeDays - 1];
    const conds = [
      "(qa.completed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - ($1::int * INTERVAL '1 day')",
    ];
    if (userId) conds.push(`qa.user_id = $${params.push(Number(userId))}`);
    if (subjectId) conds.push(`q.subject_id = $${params.push(Number(subjectId))}`);

    const res = await query(
      `SELECT qa.id,
              qa.quiz_id,
              qa.total_questions,
              qa.correct_answers,
              qa.score_percent::float AS score_percent,
              qa.completed_at,
              (qa.completed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS completed_date,
              q.title AS quiz_title,
              q.subject_id,
              s.name AS subject_name
       FROM quiz_attempts qa
       JOIN quizzes q ON q.id = qa.quiz_id
       JOIN subjects s ON s.id = q.subject_id
       WHERE ${conds.join(' AND ')}
       ORDER BY qa.completed_at ASC, qa.id ASC`,
      params
    );
    return res.rows;
  },

  /**
   * Tổng hợp flashcard_reviews trong khoảng ngày (Asia/Ho_Chi_Minh):
   * tỷ lệ nhớ (rating >= 3) và thời gian phản xạ trung bình (duration_ms).
   */
  async getFlashcardReviewSummary({ days = 7, subjectId = null, userId = null } = {}) {
    const safeDays = [7, 30, 90].includes(Number(days)) ? Number(days) : 7;
    const params = [safeDays - 1];
    const conds = [
      "(fr.reviewed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - ($1::int * INTERVAL '1 day')",
    ];
    if (userId) conds.push(`fr.user_id = $${params.push(Number(userId))}`);

    let joinFlashcards = '';
    if (subjectId) {
      joinFlashcards = 'JOIN flashcards f ON f.id = fr.flashcard_id';
      conds.push(`f.subject_id = $${params.push(Number(subjectId))}`);
    }

    const res = await query(
      `SELECT COUNT(*)::int AS total_reviews,
              COUNT(*) FILTER (WHERE fr.rating >= 3)::int AS remembered_count,
              ROUND(AVG(fr.duration_ms) FILTER (WHERE fr.duration_ms IS NOT NULL AND fr.duration_ms > 0))::int AS avg_duration_ms
       FROM flashcard_reviews fr
       ${joinFlashcards}
       WHERE ${conds.join(' AND ')}`,
      params
    );
    return (
      res.rows[0] || {
        total_reviews: 0,
        remembered_count: 0,
        avg_duration_ms: null,
      }
    );
  },

  /**
   * Top 5 chương kiến thức có tỷ lệ sai Quiz cao nhất (is_correct = FALSE).
   * chapter_id IS NULL được gom thành "Chưa phân chương" theo từng môn học.
   */
  async getWeakChapters({ days = 7, subjectId = null, userId = null, limit = 5 } = {}) {
    const safeDays = [7, 30, 90].includes(Number(days)) ? Number(days) : 7;
    const params = [safeDays - 1];
    const conds = [
      "(qa.completed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - ($1::int * INTERVAL '1 day')",
    ];
    if (userId) conds.push(`qa.user_id = $${params.push(Number(userId))}`);
    if (subjectId) conds.push(`q.subject_id = $${params.push(Number(subjectId))}`);

    params.push(Math.max(1, Math.min(10, Number(limit) || 5)));

    const res = await query(
      `SELECT qq.chapter_id,
              COALESCE(c.title, 'Chưa phân chương') AS chapter_title,
              s.id AS subject_id,
              s.name AS subject_name,
              COUNT(qaa.id)::int AS quiz_total,
              COUNT(qaa.id) FILTER (WHERE qaa.is_correct = FALSE)::int AS quiz_wrong,
              ROUND(
                (COUNT(qaa.id) FILTER (WHERE qaa.is_correct = FALSE)::numeric / NULLIF(COUNT(qaa.id), 0)) * 100,
                1
              )::float AS wrong_rate
       FROM quiz_attempt_answers qaa
       JOIN quiz_attempts qa ON qa.id = qaa.attempt_id
       JOIN quiz_questions qq ON qq.id = qaa.question_id
       JOIN quizzes q ON q.id = qa.quiz_id
       JOIN subjects s ON s.id = q.subject_id
       LEFT JOIN chapters c ON c.id = qq.chapter_id
       WHERE ${conds.join(' AND ')}
       GROUP BY qq.chapter_id, COALESCE(c.title, 'Chưa phân chương'), s.id, s.name
       HAVING COUNT(qaa.id) FILTER (WHERE qaa.is_correct = FALSE) > 0
       ORDER BY (COUNT(qaa.id) FILTER (WHERE qaa.is_correct = FALSE)::numeric / NULLIF(COUNT(qaa.id), 0)) DESC,
                COUNT(qaa.id) FILTER (WHERE qaa.is_correct = FALSE) DESC,
                COUNT(qaa.id) DESC
       LIMIT $${params.length}`,
      params
    );
    return res.rows;
  },

  /**
   * Bảng tiến độ theo từng môn: chương hoàn thành/tổng, thời gian học trong kỳ, last_studied_at.
   */
  async getSubjectMasteryTable({ days = 7, subjectId = null, userId = null } = {}) {
    const safeDays = [7, 30, 90].includes(Number(days)) ? Number(days) : 7;
    const params = [safeDays - 1];
    const whereConds = [];
    if (subjectId) whereConds.push(`s.id = $${params.push(Number(subjectId))}`);
    if (userId) whereConds.push(`s.user_id = $${params.push(Number(userId))}`);
    const whereClause = whereConds.length ? `WHERE ${whereConds.join(' AND ')}` : '';

    const res = await query(
      `SELECT s.id,
              s.name,
              s.status,
              s.color_theme,
              s.last_studied_at,
              (SELECT COUNT(*)::int FROM chapters c WHERE c.subject_id = s.id) AS total_chapters,
              (SELECT COUNT(*)::int FROM chapters c WHERE c.subject_id = s.id AND c.is_completed = TRUE) AS completed_chapters,
              (SELECT COALESCE(SUM(ss.duration_seconds), 0)::int
               FROM study_sessions ss
               WHERE ss.subject_id = s.id
                 AND ss.user_id = s.user_id
                 AND (ss.started_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >=
                     (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - ($1::int * INTERVAL '1 day')
              ) AS study_seconds
       FROM subjects s
       ${whereClause}
       ORDER BY s.last_studied_at DESC NULLS LAST, s.created_at DESC, s.id ASC`,
      params
    );
    return res.rows;
  },

  /**
   * Kiểm tra người dùng đã có bất kỳ dữ liệu học tập nào chưa (phân biệt người mới vs lọc rỗng).
   */
  async hasAnyActivity(userId) {
    if (!userId) return false;
    const res = await query(
      `SELECT (
         EXISTS(SELECT 1 FROM study_sessions WHERE user_id = $1)
         OR EXISTS(SELECT 1 FROM flashcard_reviews WHERE user_id = $1)
         OR EXISTS(SELECT 1 FROM quiz_attempts WHERE user_id = $1)
       ) AS has_any`,
      [Number(userId)]
    );
    return Boolean(res.rows[0]?.has_any);
  },
};

module.exports = StatisticsModel;
