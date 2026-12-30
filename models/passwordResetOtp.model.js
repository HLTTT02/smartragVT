const { query } = require('../config/database');

const PasswordResetOtpModel = {
  async create({ userId, otpHash, expiresInMinutes = 10 }) {
    const ttl = Math.max(1, Math.min(60, Number(expiresInMinutes) || 10));
    const res = await query(
      `INSERT INTO password_reset_otps (user_id, otp_hash, expires_at)
       VALUES ($1, $2, now() + ($3 || ' minutes')::interval)
       RETURNING id, user_id, attempts, expires_at, used_at, created_at`,
      [userId, otpHash, String(ttl)]
    );
    return res.rows[0];
  },

  async findLatestActiveByUserId(userId) {
    const res = await query(
      `SELECT id, user_id, otp_hash, attempts, expires_at, used_at, created_at
       FROM password_reset_otps
       WHERE user_id = $1
         AND used_at IS NULL
         AND expires_at > now()
       ORDER BY created_at DESC, id DESC
       LIMIT 1`,
      [userId]
    );
    return res.rows[0] || null;
  },

  async incrementAttempts(id) {
    const res = await query(
      `UPDATE password_reset_otps
       SET attempts = attempts + 1
       WHERE id = $1
       RETURNING id, attempts`,
      [id]
    );
    return res.rows[0] || null;
  },

  async markUsed(id) {
    const res = await query(
      `UPDATE password_reset_otps
       SET used_at = now()
       WHERE id = $1 AND used_at IS NULL
       RETURNING id, used_at`,
      [id]
    );
    return res.rows[0] || null;
  },

  async invalidateAllForUser(userId) {
    await query(
      `UPDATE password_reset_otps
       SET used_at = now()
       WHERE user_id = $1 AND used_at IS NULL`,
      [userId]
    );
  },

  async cleanupExpired() {
    const res = await query(
      `DELETE FROM password_reset_otps
       WHERE expires_at < now() - INTERVAL '1 day' OR used_at IS NOT NULL`
    );
    return res.rowCount || 0;
  },
};

module.exports = PasswordResetOtpModel;
