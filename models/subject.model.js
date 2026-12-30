const { query } = require('../config/database');

const DEFAULT_ICON = '</>';
const DEFAULT_COLOR_THEME = '#5B47E0';
const DEFAULT_STATUS = 'IN_PROGRESS';

const THEME_TO_HEX = {
  violet: '#5B47E0',
  blue: '#2563EB',
  teal: '#0D9488',
  emerald: '#10B981',
  amber: '#D97706',
  orange: '#EA580C',
  red: '#DC2626',
  pink: '#DB2777',
  slate: '#64748B',
};

const HEX_TO_THEME = Object.fromEntries(
  Object.entries(THEME_TO_HEX).map(([name, hex]) => [hex.toUpperCase(), name])
);

function normalizeColorThemeToHex(value, { fallbackToDefault = true } = {}) {
  if (value === undefined || value === null) {
    return fallbackToDefault ? DEFAULT_COLOR_THEME : null;
  }
  const raw = String(value).trim();
  if (!raw) {
    return fallbackToDefault ? DEFAULT_COLOR_THEME : null;
  }
  if (/^#[0-9A-Fa-f]{6}$/.test(raw)) {
    return raw.toUpperCase();
  }
  const mapped = THEME_TO_HEX[raw.toLowerCase()];
  if (mapped) return mapped;
  return fallbackToDefault ? DEFAULT_COLOR_THEME : null;
}

function formatSubjectRow(row) {
  if (!row) return null;
  const hex = (row.color_theme || DEFAULT_COLOR_THEME).toUpperCase();
  return {
    ...row,
    color_theme: HEX_TO_THEME[hex] || row.color_theme,
    color_hex: hex,
  };
}

const SubjectModel = {
  async create({
    userId = null,
    name,
    icon,
    colorTheme,
    color_theme,
    theme,
    status,
  }) {
    const chosenIcon = (icon || DEFAULT_ICON).trim().slice(0, 20);
    const chosenColor = normalizeColorThemeToHex(colorTheme || color_theme || theme, {
      fallbackToDefault: true,
    });
    const chosenStatus = status === 'COMPLETED' ? 'COMPLETED' : DEFAULT_STATUS;

    const res = await query(
      `INSERT INTO subjects (
         user_id,
         name,
         icon,
         color_theme,
         status
       )
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, user_id, name, icon, color_theme, status, last_studied_at, created_at`,
      [userId || null, name, chosenIcon, chosenColor, chosenStatus]
    );
    return formatSubjectRow(res.rows[0]);
  },

  async findAll({ status, userId = null } = {}) {
    const conditions = [];
    const params = [];

    if (userId) {
      params.push(Number(userId));
      conditions.push(`s.user_id = $${params.length}`);
    }
    if (status && ['IN_PROGRESS', 'COMPLETED'].includes(status)) {
      params.push(status);
      conditions.push(`s.status = $${params.length}`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const res = await query(
      `SELECT s.id, s.user_id, s.name, s.icon, s.color_theme, s.status, s.last_studied_at, s.last_document_id, s.last_page, s.created_at,
              (SELECT COUNT(*)::int FROM documents d WHERE d.subject_id = s.id AND d.deleted_at IS NULL) AS document_count,
              (SELECT COUNT(*)::int FROM chapters c WHERE c.subject_id = s.id) AS chapter_count,
              (SELECT COUNT(*)::int FROM chapters c WHERE c.subject_id = s.id AND c.is_completed = TRUE) AS completed_chapters
       FROM subjects s
       ${whereClause}
       ORDER BY s.created_at ASC, s.id ASC`,
      params
    );
    return res.rows.map(formatSubjectRow);
  },

  async findByUserId(userId) {
    return this.findAll({ userId });
  },

  async findById(id) {
    const res = await query(
      `SELECT id, user_id, name, icon, color_theme, status, last_studied_at, last_document_id, last_page, created_at
       FROM subjects
       WHERE id = $1`,
      [id]
    );
    return formatSubjectRow(res.rows[0]);
  },

  async update(id, { name, icon, colorTheme, color_theme, theme, status, lastStudiedAt }) {
    const rawColor = colorTheme ?? color_theme ?? theme;
    const resolvedColor = normalizeColorThemeToHex(rawColor, { fallbackToDefault: false });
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
    return formatSubjectRow(res.rows[0]);
  },

  async touchLastStudied(id) {
    const res = await query(
      `UPDATE subjects
       SET last_studied_at = NOW()
       WHERE id = $1
       RETURNING id, name, icon, color_theme, status, last_studied_at, last_document_id, last_page, created_at`,
      [id]
    );
    return formatSubjectRow(res.rows[0]);
  },

  async updateLastReading(id, { documentId, page = 1 }) {
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const res = await query(
      `UPDATE subjects
       SET last_document_id = $2,
           last_page = $3,
           last_studied_at = NOW()
       WHERE id = $1
       RETURNING id, name, icon, color_theme, status, last_studied_at, last_document_id, last_page, created_at`,
      [id, Number(documentId), safePage]
    );
    return formatSubjectRow(res.rows[0]);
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
    return res.rows.map(formatSubjectRow);
  },
};

module.exports = SubjectModel;
