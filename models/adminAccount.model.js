const { pool } = require('../config/database');

const AdminAccountModel = {
  async findByUsername(username) {
    const { rows } = await pool.query(
      `SELECT id, username, email, password_hash, full_name, department, avatar_url, status,
              must_change_password, last_login_at, created_at, updated_at
       FROM admins
       WHERE (lower(username) = lower($1) OR lower(email) = lower($1))
         AND deleted_at IS NULL
       LIMIT 1`,
      [String(username || '').trim()]
    );
    return rows[0] || null;
  },

  async findById(id) {
    const { rows } = await pool.query(
      `SELECT id, username, email, full_name, department, avatar_url, status,
              must_change_password, last_login_at, created_at, updated_at
       FROM admins
       WHERE id = $1 AND deleted_at IS NULL`,
      [id]
    );
    return rows[0] || null;
  },

  async findByIdWithPassword(id) {
    const { rows } = await pool.query(
      `SELECT id, username, email, password_hash, full_name, department, avatar_url, status,
              must_change_password
       FROM admins
       WHERE id = $1 AND deleted_at IS NULL`,
      [id]
    );
    return rows[0] || null;
  },

  async countActive() {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS cnt FROM admins WHERE status = 'ACTIVE' AND deleted_at IS NULL`
    );
    return rows[0]?.cnt || 0;
  },

  async touchLastLogin(id) {
    await pool.query('UPDATE admins SET last_login_at = now() WHERE id = $1', [id]);
  },

  async list({ q, status, page = 1, limit = 20 } = {}) {
    const conditions = ['deleted_at IS NULL'];
    const params = [];

    if (status) {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      conditions.push(
        `(username ILIKE $${params.length} OR full_name ILIKE $${params.length} OR email ILIKE $${params.length})`
      );
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const offset = (page - 1) * limit;

    const [countRes, activeRes, dataRes] = await Promise.all([
      pool.query(`SELECT COUNT(*)::int AS total FROM admins ${whereClause}`, params),
      pool.query(`SELECT COUNT(*)::int AS active_count FROM admins WHERE status = 'ACTIVE' AND deleted_at IS NULL`),
      pool.query(
        `SELECT id, username, email, full_name, department, avatar_url, status,
                must_change_password, last_login_at, created_at, updated_at
         FROM admins
         ${whereClause}
         ORDER BY id ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
    ]);

    return {
      items: dataRes.rows,
      total: countRes.rows[0]?.total || 0,
      activeCount: activeRes.rows[0]?.active_count || 0,
      page,
      limit,
    };
  },

  /**
   * Tạo tài khoản quản trị mới — luôn ép must_change_password = TRUE.
   */
  async create({ username, email, passwordHash, fullName, department = 'Quản trị hệ thống' }) {
    const { rows } = await pool.query(
      `INSERT INTO admins (username, email, password_hash, full_name, department, status, must_change_password)
       VALUES ($1, $2, $3, $4, $5, 'ACTIVE', TRUE)
       RETURNING id, username, email, full_name, department, avatar_url, status, must_change_password, created_at`,
      [username, email, passwordHash, fullName, department]
    );
    return rows[0];
  },

  async updateStatus(id, status) {
    const { rows } = await pool.query(
      `UPDATE admins
       SET status = $2
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, username, full_name, status`,
      [id, status]
    );
    return rows[0] || null;
  },

  async updatePassword(id, passwordHash, { mustChangePassword = false } = {}) {
    const { rows } = await pool.query(
      `UPDATE admins
       SET password_hash = $2, must_change_password = $3
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, username, full_name, must_change_password`,
      [id, passwordHash, Boolean(mustChangePassword)]
    );
    return rows[0] || null;
  },
};

module.exports = AdminAccountModel;
