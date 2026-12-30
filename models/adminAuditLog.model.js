const { pool } = require('../config/database');

const AdminAuditLogModel = {
  /**
   * Ghi nhật ký mọi hành động ghi của Admin.
   * // [NHÓM A]: thêm cột admin_id từ req.admin.id và bỏ actor="DEV_NO_AUTH" trong detail.
   */
  async create({ adminId = null, action, targetType, targetId = null, detail = {} }) {
    const { rows } = await pool.query(
      `INSERT INTO admin_audit_logs (admin_id, action, target_type, target_id, detail)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       RETURNING id, admin_id, action, target_type, target_id, detail, created_at`,
      [
        adminId || null,
        action,
        targetType,
        targetId !== null && targetId !== undefined ? String(targetId) : null,
        JSON.stringify(detail),
      ]
    );
    return rows[0];
  },

  async list({ adminId, action, targetType, fromDate, toDate, page = 1, limit = 25 } = {}) {
    const conditions = [];
    const params = [];

    if (adminId) {
      params.push(Number(adminId));
      conditions.push(`l.admin_id = $${params.length}`);
    }
    if (action) {
      params.push(action);
      conditions.push(`l.action = $${params.length}`);
    }
    if (targetType) {
      params.push(targetType);
      conditions.push(`l.target_type = $${params.length}`);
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

    const [countRes, adminsRes, dataRes] = await Promise.all([
      pool.query(`SELECT COUNT(*)::int AS total FROM admin_audit_logs l ${whereClause}`, params),
      pool.query(`SELECT id, username, full_name FROM admins WHERE deleted_at IS NULL ORDER BY id ASC`),
      pool.query(
        `SELECT l.id, l.admin_id, a.username AS admin_username, a.full_name AS admin_name,
                a.deleted_at AS admin_deleted_at,
                l.action, l.target_type, l.target_id, l.detail, l.created_at
         FROM admin_audit_logs l
         LEFT JOIN admins a ON a.id = l.admin_id
         ${whereClause}
         ORDER BY l.created_at DESC, l.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
    ]);

    return {
      admins: adminsRes.rows,
      items: dataRes.rows,
      total: countRes.rows[0]?.total || 0,
      page,
      limit,
    };
  },
};

module.exports = AdminAuditLogModel;
