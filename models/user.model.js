const { query } = require('../config/database');

const UserModel = {
  async findByEmail(email) {
    const res = await query('SELECT * FROM users WHERE email = $1', [email]);
    return res.rows[0] || null;
  },

  async findById(id) {
    const res = await query(
      'SELECT id, full_name, email, role, created_at FROM users WHERE id = $1',
      [id]
    );
    return res.rows[0] || null;
  },

  async create({ fullName, email, passwordHash, role }) {
    const res = await query(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, full_name, email, role, created_at`,
      [fullName, email, passwordHash, role]
    );
    return res.rows[0];
  },

  async listAll() {
    const res = await query(
      'SELECT id, full_name, email, role, created_at FROM users ORDER BY created_at DESC'
    );
    return res.rows;
  },
};

module.exports = UserModel;
