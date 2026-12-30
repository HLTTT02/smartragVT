const { query } = require('../config/database');

const VALID_ACTIVITIES = ['READ_DOC', 'FLASHCARD', 'QUIZ', 'AI_CHAT'];

const StudySessionModel = {
  async create({ userId = null, subjectId, activityType, durationSeconds, startedAt = null, endedAt = null }, client = null) {
    const exec = client ? client.query.bind(client) : query;
    const normalizedActivity = String(activityType || '').toUpperCase();
    const safeDuration = Math.max(1, Math.round(Number(durationSeconds) || 0));

    const res = await exec(
      `INSERT INTO study_sessions (
         user_id,
         subject_id,
         activity_type,
         duration_seconds,
         started_at,
         ended_at
       )
       VALUES ($1, $2, $3, $4, COALESCE($5, now()), $6)
       RETURNING id, user_id, subject_id, activity_type, duration_seconds, started_at, ended_at`,
      [userId || null, Number(subjectId), normalizedActivity, safeDuration, startedAt, endedAt]
    );
    return res.rows[0];
  },

  async listBySubject(subjectId, { limit = 50 } = {}) {
    const res = await query(
      `SELECT ss.id,
              ss.subject_id,
              ss.activity_type,
              ss.duration_seconds,
              ss.started_at,
              ss.ended_at,
              s.name AS subject_name
       FROM study_sessions ss
       JOIN subjects s ON s.id = ss.subject_id
       WHERE ss.subject_id = $1
       ORDER BY ss.started_at DESC, ss.id DESC
       LIMIT $2`,
      [Number(subjectId), Math.max(1, Number(limit) || 50)]
    );
    return res.rows;
  },

  async getDailySummary({ days = 7, subjectId = null } = {}) {
    const safeDays = Math.max(1, Math.min(90, Number(days) || 7));
    const params = [safeDays];
    const subjectClause = subjectId ? `AND subject_id = $${params.push(Number(subjectId))}` : '';

    const res = await query(
      `SELECT (started_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS study_date,
              SUM(duration_seconds)::int AS total_seconds,
              COUNT(*)::int AS session_count
       FROM study_sessions
       WHERE started_at >= NOW() - ($1::int * INTERVAL '1 day')
         ${subjectClause}
       GROUP BY study_date
       ORDER BY study_date ASC`,
      params
    );
    return res.rows;
  },

  async getTotalsByActivity({ days = 7, subjectId = null } = {}) {
    const safeDays = Math.max(1, Math.min(90, Number(days) || 7));
    const params = [safeDays];
    const subjectClause = subjectId ? `AND subject_id = $${params.push(Number(subjectId))}` : '';

    const res = await query(
      `SELECT activity_type,
              SUM(duration_seconds)::int AS total_seconds,
              COUNT(*)::int AS session_count
       FROM study_sessions
       WHERE started_at >= NOW() - ($1::int * INTERVAL '1 day')
         ${subjectClause}
       GROUP BY activity_type
       ORDER BY total_seconds DESC`,
      params
    );
    return res.rows;
  },

  async delete(id) {
    const res = await query('DELETE FROM study_sessions WHERE id = $1 RETURNING id', [Number(id)]);
    return res.rows[0] || null;
  },

  VALID_ACTIVITIES,
};

module.exports = StudySessionModel;
