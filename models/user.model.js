const { query } = require('../config/database');

const PUBLIC_COLS = `
  id, email, display_name, account_type, phone, avatar_url,
  status, current_semester, last_login_at, deleted_at, created_at, updated_at
`;

const UserModel = {
  async findByEmail(email) {
    const res = await query(
      `SELECT ${PUBLIC_COLS}, password_hash
       FROM users
       WHERE lower(email) = lower($1) AND deleted_at IS NULL
       LIMIT 1`,
      [String(email || '').trim()]
    );
    return res.rows[0] || null;
  },

  async findById(id) {
    const res = await query(
      `SELECT ${PUBLIC_COLS}
       FROM users
       WHERE id = $1 AND deleted_at IS NULL`,
      [id]
    );
    return res.rows[0] || null;
  },

  async create({
    email,
    passwordHash,
    displayName,
    accountType = 'Tài khoản cá nhân',
    phone = null,
    avatarUrl = null,
    currentSemester = null,
  }) {
    const res = await query(
      `INSERT INTO users
         (email, password_hash, display_name, account_type, phone, avatar_url, current_semester)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING ${PUBLIC_COLS}`,
      [
        String(email || '').trim().toLowerCase(),
        passwordHash,
        String(displayName || '').trim(),
        accountType,
        phone,
        avatarUrl,
        currentSemester,
      ]
    );
    return res.rows[0];
  },

  async updateProfile(id, { displayName, phone, avatarUrl, currentSemester, accountType }) {
    const res = await query(
      `UPDATE users
       SET display_name = COALESCE($2, display_name),
           phone = COALESCE($3, phone),
           avatar_url = COALESCE($4, avatar_url),
           current_semester = COALESCE($5, current_semester),
           account_type = COALESCE($6, account_type)
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING ${PUBLIC_COLS}`,
      [
        id,
        displayName !== undefined ? String(displayName).trim() : null,
        phone !== undefined ? phone : null,
        avatarUrl !== undefined ? avatarUrl : null,
        currentSemester !== undefined ? currentSemester : null,
        accountType !== undefined ? accountType : null,
      ]
    );
    return res.rows[0] || null;
  },

  async updatePassword(id, passwordHash) {
    const res = await query(
      `UPDATE users
       SET password_hash = $2
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, email, display_name`,
      [id, passwordHash]
    );
    return res.rows[0] || null;
  },

  async updateStatus(id, status) {
    const res = await query(
      `UPDATE users
       SET status = $2
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING ${PUBLIC_COLS}`,
      [id, status]
    );
    return res.rows[0] || null;
  },

  async touchLastLogin(id) {
    await query('UPDATE users SET last_login_at = now() WHERE id = $1 AND deleted_at IS NULL', [id]);
  },

  async softDelete(id) {
    const res = await query(
      `UPDATE users
       SET deleted_at = now()
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, email, deleted_at`,
      [id]
    );
    return res.rows[0] || null;
  },

  async listAll({ q, status, page = 1, limit = 20 } = {}) {
    const conditions = ['deleted_at IS NULL'];
    const params = [];

    if (status) {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      conditions.push(`(email ILIKE $${params.length} OR display_name ILIKE $${params.length})`);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const offset = (page - 1) * limit;

    const [countRes, dataRes] = await Promise.all([
      query(`SELECT COUNT(*)::int AS total FROM users ${whereClause}`, params),
      query(
        `SELECT ${PUBLIC_COLS}
         FROM users
         ${whereClause}
         ORDER BY created_at DESC, id DESC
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

  async listWithStats({ q, status, deleted = 'exclude', page = 1, limit = 20 } = {}) {
    const conditions = [deleted === 'only' ? 'u.deleted_at IS NOT NULL' : 'u.deleted_at IS NULL'];
    const params = [];

    if (status && deleted !== 'only') {
      params.push(status);
      conditions.push(`u.status = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      conditions.push(
        `(u.email ILIKE $${params.length} OR u.display_name ILIKE $${params.length} OR COALESCE(u.phone, '') ILIKE $${params.length})`
      );
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const offset = (page - 1) * limit;

    const [countRes, summaryRes, dataRes] = await Promise.all([
      query(`SELECT COUNT(*)::int AS total FROM users u ${whereClause}`, params),
      query(
        `SELECT
           COUNT(*) FILTER (WHERE deleted_at IS NULL)::int AS total_users,
           COUNT(*) FILTER (WHERE deleted_at IS NULL AND status = 'ACTIVE')::int AS active_users,
           COUNT(*) FILTER (WHERE deleted_at IS NULL AND status = 'LOCKED')::int AS locked_users,
           COUNT(*) FILTER (WHERE deleted_at IS NOT NULL)::int AS deleted_users
         FROM users`
      ),
      query(
        `SELECT
           u.id, u.email, u.display_name, u.account_type, u.phone, u.avatar_url,
           u.status, u.current_semester, u.last_login_at, u.deleted_at, u.created_at, u.updated_at
         FROM users u
         ${whereClause}
         ORDER BY u.created_at DESC, u.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
    ]);

    return {
      items: dataRes.rows,
      total: countRes.rows[0]?.total || 0,
      summary: summaryRes.rows[0] || {
        total_users: 0,
        active_users: 0,
        locked_users: 0,
        deleted_users: 0,
      },
      page,
      limit,
    };
  },
};

module.exports = UserModel;
