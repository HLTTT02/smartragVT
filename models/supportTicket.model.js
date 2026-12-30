const { pool } = require('../config/database');

const SupportTicketModel = {
  /**
   * Tạo phiếu hỗ trợ từ trang /support phía học viên.
   * // [NHÓM A]: bổ sung user_id từ req.user.id khi bật bảng users.
   */
  async create({ userId = null, category = 'OTHER', subject, description }) {
    const { rows } = await pool.query(
      `INSERT INTO support_tickets (user_id, category, subject, description)
       VALUES ($1, $2, $3, $4)
       RETURNING id, user_id, category, subject, description, status, admin_reply, created_at, resolved_at`,
      [userId || null, category, subject, description]
    );
    return rows[0];
  },

  async findById(id) {
    const { rows } = await pool.query(
      `SELECT id, category, subject, description, status, admin_reply, created_at, resolved_at
       FROM support_tickets
       WHERE id = $1`,
      [id]
    );
    return rows[0] || null;
  },

  /**
   * Lấy chi tiết 1 phiếu hỗ trợ của đúng học viên (KHÔNG trả về handled_by).
   */
  async findByIdForUser(id, userId) {
    const { rows } = await pool.query(
      `SELECT id, category, subject, description, status, admin_reply, created_at, resolved_at
       FROM support_tickets
       WHERE id = $1 AND user_id = $2`,
      [id, userId]
    );
    return rows[0] || null;
  },

  /**
   * Danh sách phiếu hỗ trợ của riêng học viên, lọc theo status + phân trang (KHÔNG trả về handled_by).
   */
  async listByUser(userId, { status, page = 1, limit = 6 } = {}) {
    const conditions = ['user_id = $1'];
    const params = [userId];

    if (status) {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const offset = (page - 1) * limit;

    const [countRes, statusCountsRes, dataRes] = await Promise.all([
      pool.query(`SELECT COUNT(*)::int AS total FROM support_tickets ${whereClause}`, params),
      pool.query(
        `SELECT status, COUNT(*)::int AS cnt
         FROM support_tickets
         WHERE user_id = $1
         GROUP BY status`,
        [userId]
      ),
      pool.query(
        `SELECT id, category, subject, description, status, admin_reply, created_at, resolved_at
         FROM support_tickets
         ${whereClause}
         ORDER BY created_at DESC, id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
    ]);

    const counts = { ALL: 0, OPEN: 0, IN_PROGRESS: 0, RESOLVED: 0 };
    for (const r of statusCountsRes.rows) {
      if (counts[r.status] !== undefined) {
        counts[r.status] = r.cnt;
        counts.ALL += r.cnt;
      }
    }

    const total = countRes.rows[0]?.total || 0;
    return {
      counts,
      items: dataRes.rows,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  },

  async list({ status, category, q, page = 1, limit = 20 } = {}) {
    const conditions = [];
    const params = [];

    if (status) {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }
    if (category) {
      params.push(category);
      conditions.push(`category = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      conditions.push(`(subject ILIKE $${params.length} OR description ILIKE $${params.length})`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = (page - 1) * limit;

    const [countRes, statusCountsRes, dataRes] = await Promise.all([
      pool.query(`SELECT COUNT(*)::int AS total FROM support_tickets ${whereClause}`, params),
      pool.query(
        `SELECT status, COUNT(*)::int AS cnt FROM support_tickets GROUP BY status`
      ),
      pool.query(
        `SELECT id, category, subject, description, status, admin_reply, created_at, resolved_at
         FROM support_tickets
         ${whereClause}
         ORDER BY
           CASE status WHEN 'OPEN' THEN 1 WHEN 'IN_PROGRESS' THEN 2 ELSE 3 END,
           created_at DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
    ]);

    const counts = { OPEN: 0, IN_PROGRESS: 0, RESOLVED: 0 };
    for (const r of statusCountsRes.rows) {
      counts[r.status] = r.cnt;
    }

    return {
      counts,
      items: dataRes.rows,
      total: countRes.rows[0]?.total || 0,
      page,
      limit,
    };
  },

  /**
   * Admin phản hồi và cập nhật trạng thái phiếu hỗ trợ.
   * // [NHÓM A]: cập nhật thêm handled_by = req.admin.id khi bật bảng admins.
   */
  async update(id, { status, adminReply, handledBy = null }) {
    const { rows } = await pool.query(
      `UPDATE support_tickets
       SET status = COALESCE($2, status),
           admin_reply = COALESCE($3, admin_reply),
           handled_by = COALESCE($4, handled_by),
           resolved_at = CASE
             WHEN $2 = 'RESOLVED' THEN COALESCE(resolved_at, now())
             WHEN $2 IN ('OPEN', 'IN_PROGRESS') THEN NULL
             ELSE resolved_at
           END
       WHERE id = $1
       RETURNING id, category, subject, description, status, admin_reply, handled_by, created_at, resolved_at`,
      [id, status || null, adminReply !== undefined ? adminReply : null, handledBy || null]
    );
    return rows[0] || null;
  },
};

module.exports = SupportTicketModel;
