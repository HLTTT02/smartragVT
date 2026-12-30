const { pool } = require('../config/database');

const AiUsageLogModel = {
  async create({
    userId = null,
    actionType,
    modelName,
    inputTokens = 0,
    outputTokens = 0,
    latencyMs = 0,
    status = 'SUCCESS',
    errorMessage = null,
  }) {
    const { rows } = await pool.query(
      `INSERT INTO ai_usage_logs
         (user_id, action_type, model_name, input_tokens, output_tokens, latency_ms, status, error_message)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, created_at`,
      [
        userId || null,
        actionType,
        modelName || 'unknown',
        Math.max(0, Math.round(Number(inputTokens) || 0)),
        Math.max(0, Math.round(Number(outputTokens) || 0)),
        Math.max(0, Math.round(Number(latencyMs) || 0)),
        status === 'ERROR' ? 'ERROR' : 'SUCCESS',
        errorMessage ? String(errorMessage).slice(0, 1000) : null,
      ]
    );
    return rows[0];
  },

  async list({ actionType, modelName, status, fromDate, toDate, page = 1, limit = 25 } = {}) {
    const conditions = [];
    const params = [];

    if (actionType) {
      params.push(actionType);
      conditions.push(`l.action_type = $${params.length}`);
    }
    if (modelName) {
      params.push(modelName);
      conditions.push(`l.model_name = $${params.length}`);
    }
    if (status) {
      params.push(status);
      conditions.push(`l.status = $${params.length}`);
    }
    if (fromDate) {
      params.push(fromDate);
      conditions.push(`(l.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= $${params.length}::date`);
    }
    if (toDate) {
      params.push(toDate);
      conditions.push(`(l.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <= $${params.length}::date`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = (page - 1) * limit;

    const [countRes, summaryRes, byActionRes, dailyRes, modelsRes, dataRes] = await Promise.all([
      pool.query(`SELECT COUNT(*)::int AS total FROM ai_usage_logs l ${whereClause}`, params),
      pool.query(
        `SELECT
           COUNT(*)::int AS total_calls,
           COUNT(*) FILTER (WHERE l.status = 'ERROR')::int AS error_calls,
           COALESCE(SUM(l.input_tokens), 0)::bigint AS total_input_tokens,
           COALESCE(SUM(l.output_tokens), 0)::bigint AS total_output_tokens,
           COALESCE(ROUND(AVG(l.latency_ms))::int, 0) AS avg_latency_ms,
           COALESCE(ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY l.latency_ms))::int, 0) AS p95_latency_ms
         FROM ai_usage_logs l
         ${whereClause}`,
        params
      ),
      pool.query(
        `SELECT
           l.action_type,
           COUNT(*)::int AS calls,
           COUNT(*) FILTER (WHERE l.status = 'ERROR')::int AS errors,
           COALESCE(SUM(l.input_tokens + l.output_tokens), 0)::bigint AS tokens,
           COALESCE(ROUND(AVG(l.latency_ms))::int, 0) AS avg_latency_ms
         FROM ai_usage_logs l
         ${whereClause}
         GROUP BY l.action_type
         ORDER BY calls DESC`,
        params
      ),
      pool.query(
        `SELECT
           (l.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS date,
           COALESCE(SUM(l.input_tokens), 0)::bigint AS input_tokens,
           COALESCE(SUM(l.output_tokens), 0)::bigint AS output_tokens,
           COUNT(*)::int AS calls
         FROM ai_usage_logs l
         ${whereClause}
         GROUP BY (l.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
         ORDER BY date ASC
         LIMIT 30`,
        params
      ),
      pool.query(`SELECT DISTINCT model_name FROM ai_usage_logs ORDER BY model_name ASC`),
      pool.query(
        `SELECT l.id, l.user_id, l.action_type, l.model_name, l.input_tokens, l.output_tokens,
                l.latency_ms, l.status, l.error_message, l.created_at,
                u.display_name AS user_name, u.email AS user_email, u.deleted_at AS user_deleted_at
         FROM ai_usage_logs l
         LEFT JOIN users u ON u.id = l.user_id
         ${whereClause}
         ORDER BY l.created_at DESC, l.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
    ]);

    const s = summaryRes.rows[0] || {};
    const totalCalls = Number(s.total_calls || 0);
    const errorCalls = Number(s.error_calls || 0);

    return {
      summary: {
        totalCalls,
        errorCalls,
        errorRate: totalCalls > 0 ? Number(((errorCalls / totalCalls) * 100).toFixed(1)) : 0,
        totalInputTokens: Number(s.total_input_tokens || 0),
        totalOutputTokens: Number(s.total_output_tokens || 0),
        avgLatencyMs: Number(s.avg_latency_ms || 0),
        p95LatencyMs: Number(s.p95_latency_ms || 0),
      },
      byAction: byActionRes.rows.map((r) => ({
        ...r,
        tokens: Number(r.tokens || 0),
        errorRate: r.calls > 0 ? Number(((r.errors / r.calls) * 100).toFixed(1)) : 0,
      })),
      dailyTokens: dailyRes.rows.map((r) => ({
        date: r.date,
        inputTokens: Number(r.input_tokens || 0),
        outputTokens: Number(r.output_tokens || 0),
        calls: r.calls,
      })),
      models: modelsRes.rows.map((r) => r.model_name),
      items: dataRes.rows,
      total: countRes.rows[0]?.total || 0,
      page,
      limit,
    };
  },
};

module.exports = AiUsageLogModel;
