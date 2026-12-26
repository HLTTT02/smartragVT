const { query } = require('../config/database');

function formatRow(row) {
  if (!row) return null;
  const pos = row.position_data && typeof row.position_data === 'object' ? row.position_data : {};
  return {
    id: row.id,
    document_id: row.document_id,
    page: Number(row.page_number) || 1,
    content: row.note_content || '',
    color: row.color || '#1F1D36',
    font_size: Number(pos.font_size) || 16,
    bold: Boolean(pos.bold),
    x: pos.x !== undefined ? Number(pos.x) : 32,
    y: pos.y !== undefined ? Number(pos.y) : 42,
    width: pos.width !== undefined ? Number(pos.width) : 36,
    height: pos.height !== undefined && pos.height !== null ? Number(pos.height) : null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

const TextBoxModel = {
  async findByDocumentId(documentId) {
    const res = await query(
      `SELECT id, document_id, page_number, note_content, color, position_data, created_at, updated_at
       FROM document_annotations
       WHERE document_id = $1 AND annotation_type = 'TEXT'
       ORDER BY created_at DESC, id DESC`,
      [Number(documentId)]
    );
    return res.rows.map(formatRow);
  },

  async findById(id) {
    const res = await query(
      `SELECT id, document_id, page_number, note_content, color, position_data, created_at, updated_at
       FROM document_annotations
       WHERE id = $1 AND annotation_type = 'TEXT'`,
      [Number(id)]
    );
    return formatRow(res.rows[0]);
  },

  async create({
    documentId,
    page = 1,
    content = '',
    color = '#1F1D36',
    fontSize = 16,
    bold = false,
    x = 32,
    y = 42,
    width = 36,
    height = null,
  }) {
    const posData = {
      mode: 'textbox',
      x: Number(x),
      y: Number(y),
      width: Number(width),
      height: height !== null && height !== undefined ? Number(height) : null,
      font_size: Math.min(48, Math.max(10, Number(fontSize) || 16)),
      bold: Boolean(bold),
    };

    const res = await query(
      `INSERT INTO document_annotations
         (document_id, annotation_type, page_number, selected_text, note_content, color, position_data)
       VALUES ($1, 'TEXT', $2, NULL, $3, $4, $5::jsonb)
       RETURNING id, document_id, page_number, note_content, color, position_data, created_at, updated_at`,
      [
        Number(documentId),
        Math.max(1, Number(page) || 1),
        String(content || ''),
        color,
        JSON.stringify(posData),
      ]
    );
    return formatRow(res.rows[0]);
  },

  async update(id, { page, content, color, fontSize, bold, x, y, width, height }) {
    const existing = await this.findById(id);
    if (!existing) return null;

    const nextPos = {
      mode: 'textbox',
      x: x !== undefined ? Number(x) : existing.x,
      y: y !== undefined ? Number(y) : existing.y,
      width: width !== undefined ? Number(width) : existing.width,
      height: height !== undefined ? (height === null ? null : Number(height)) : existing.height,
      font_size:
        fontSize !== undefined
          ? Math.min(48, Math.max(10, Number(fontSize)))
          : existing.font_size,
      bold: bold !== undefined ? Boolean(bold) : existing.bold,
    };

    const res = await query(
      `UPDATE document_annotations
       SET page_number = COALESCE($2, page_number),
           note_content = COALESCE($3, note_content),
           color = COALESCE($4, color),
           position_data = $5::jsonb,
           updated_at = NOW()
       WHERE id = $1 AND annotation_type = 'TEXT'
       RETURNING id, document_id, page_number, note_content, color, position_data, created_at, updated_at`,
      [
        Number(id),
        page !== undefined ? Math.max(1, Number(page)) : null,
        content !== undefined ? String(content) : null,
        color !== undefined ? color : null,
        JSON.stringify(nextPos),
      ]
    );
    return formatRow(res.rows[0]);
  },

  async delete(id) {
    const res = await query(
      `DELETE FROM document_annotations WHERE id = $1 AND annotation_type = 'TEXT' RETURNING id`,
      [Number(id)]
    );
    return res.rows[0] || null;
  },
};

module.exports = TextBoxModel;
