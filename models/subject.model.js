const { query } = require('../config/database');

const DEFAULT_ICON = '</>';
const DEFAULT_COLOR_THEME = '#5B47E0';
const DEFAULT_STATUS = 'IN_PROGRESS';

const SubjectModel = {
  async create({
    // userId,
    name,
    icon,
    colorTheme,
    color_theme,
    theme,
    status,
  }) {
    const chosenIcon = (icon || DEFAULT_ICON).trim().slice(0, 20);
    const chosenColor = (colorTheme || color_theme || theme || DEFAULT_COLOR_THEME)
      .trim()
      .slice(0, 30);
    const chosenStatus = status === 'COMPLETED' ? 'COMPLETED' : DEFAULT_STATUS;

    const res = await query(
      `INSERT INTO subjects (
         -- user_id,
         name,
         icon,
         color_theme,
         status
       )
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, icon, color_theme, status, last_studied_at, created_at`,
      [name, chosenIcon, chosenColor, chosenStatus]
    );
    return res.rows[0];
  },

  async findAll({ status } = {}) {
    const baseSelect = `
      SELECT s.id, s.name, s.icon, s.color_theme, s.status, s.last_studied_at, s.created_at,
             (SELECT COUNT(*)::int FROM documents d WHERE d.subject_id = s.id) AS document_count,
             (SELECT COUNT(*)::int FROM chapters c WHERE c.subject_id = s.id) AS chapter_count,
             (SELECT COUNT(*)::int FROM chapters c WHERE c.subject_id = s.id AND c.is_completed = TRUE) AS completed_chapters
      FROM subjects s`;

    if (status && ['IN_PROGRESS', 'COMPLETED'].includes(status)) {
      const res = await query(
        `${baseSelect}
         WHERE s.status = $1
         ORDER BY s.created_at ASC, s.id ASC`,
        [status]
      );
      return res.rows;
    }

    const res = await query(
      `${baseSelect}
       ORDER BY s.created_at ASC, s.id ASC`
    );
    return res.rows;
  },

  // Giữ sẵn để sau này mở lại khi bật cột user_id trong bảng subjects
  async findByUserId(/* userId */) {
    return this.findAll();
    // const res = await query(
    //   `SELECT id, user_id, name, icon, color_theme, status, last_studied_at, created_at
    //    FROM subjects
    //    WHERE user_id = $1
    //    ORDER BY last_studied_at DESC NULLS LAST, created_at DESC`,
    //   [userId]
    // );
    // return res.rows;
  },

  async findById(id) {
    const res = await query(
      `SELECT id, name, icon, color_theme, status, last_studied_at, created_at
       FROM subjects
       WHERE id = $1`,
      [id]
    );
    return res.rows[0] || null;
  },

  async update(id, { name, icon, colorTheme, color_theme, theme, status, lastStudiedAt }) {
    const resolvedColor = colorTheme ?? color_theme ?? theme ?? null;
    const res = await query(
      `UPDATE subjects
       SET name = COALESCE($2, name),
           icon = COALESCE($3, icon),
           color_theme = COALESCE($4, color_theme),
           status = COALESCE($5, status),
           last_studied_at = COALESCE($6, last_studied_at)
       WHERE id = $1
       RETURNING id, name, icon, color_theme, status, last_studied_at, created_at`,
      [id, name ?? null, icon ?? null, resolvedColor, status ?? null, lastStudiedAt ?? null]
    );
    return res.rows[0] || null;
  },

  async touchLastStudied(id) {
    const res = await query(
      `UPDATE subjects
       SET last_studied_at = NOW()
       WHERE id = $1
       RETURNING id, name, icon, color_theme, status, last_studied_at, created_at`,
      [id]
    );
    return res.rows[0] || null;
  },

  async delete(id) {
    const res = await query('DELETE FROM subjects WHERE id = $1 RETURNING id', [id]);
    return res.rows[0] || null;
  },

  async listAllWithStats() {
    const res = await query(
      `SELECT s.id, s.name, s.icon, s.color_theme, s.status, s.last_studied_at, s.created_at
       FROM subjects s
       ORDER BY s.created_at DESC`
    );
    return res.rows;
  },
};

module.exports = SubjectModel;
