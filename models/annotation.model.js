const { query } = require('../config/database');

const COLOR_TO_HEX = {
  yellow: '#FEF08A',
  orange: '#FED7AA',
  red: '#FECACA',
  pink: '#FBCFE8',
  violet: '#DDD6FE',
  blue: '#BFDBFE',
  teal: '#99F6E4',
  green: '#A7F3D0',
  brown: '#E7D5C4',
  gray: '#E5E7EB',
};

const HEX_TO_COLOR = {
  ...Object.fromEntries(
    Object.entries(COLOR_TO_HEX).map(([name, hex]) => [hex.toUpperCase(), name])
  ),
  // 10 màu chữ của ô Text Box
  '#1F1D36': 'black',
  '#DC2626': 'red',
  '#EA580C': 'orange',
  '#CA8A04': 'yellow',
  '#16A34A': 'green',
  '#0D9488': 'teal',
  '#2563EB': 'blue',
  '#7C3AED': 'violet',
  '#DB2777': 'pink',
  '#6B7280': 'gray',
};

function normalizeHexColor(color) {
  if (!color) return '#FEF08A';
  const raw = String(color).trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(raw)) return raw.toUpperCase();
  return COLOR_TO_HEX[raw.toLowerCase()] || '#FEF08A';
}

function formatAnnotationRow(row) {
  if (!row) return null;
  const pos = row.position_data && typeof row.position_data === 'object' ? row.position_data : {};
  const hex = (row.color || '#FEF08A').toUpperCase();
  return {
    id: row.id,
    document_id: row.document_id,
    annotation_type: row.annotation_type,
    page_number: row.page_number,
    selected_text: row.selected_text,
    note_content: row.note_content,
    note_text: row.note_content, // tương thích ngược với FE hiện tại
    color: HEX_TO_COLOR[hex] || 'yellow',
    color_hex: hex,
    position_data: pos,
    start_offset: Number.isInteger(pos.start) ? pos.start : null,
    end_offset: Number.isInteger(pos.end) ? pos.end : null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

const AnnotationModel = {
  async findByDocumentId(documentId) {
    const res = await query(
      `SELECT id, document_id, annotation_type, page_number, selected_text,
              note_content, color, position_data, created_at, updated_at
       FROM document_annotations
       WHERE document_id = $1
       ORDER BY page_number ASC,
                COALESCE((position_data->>'start')::int, 2147483647) ASC,
                created_at ASC, id ASC`,
      [documentId]
    );
    return res.rows.map(formatAnnotationRow);
  },

  async findNotesByDocumentId(documentId) {
    const res = await query(
      `SELECT id, document_id, annotation_type, page_number, selected_text,
              note_content, color, position_data, created_at, updated_at
       FROM document_annotations
       WHERE document_id = $1
         AND (annotation_type IN ('NOTE', 'TEXT') OR length(btrim(COALESCE(note_content, ''))) > 0)
       ORDER BY created_at DESC, id DESC`,
      [documentId]
    );
    return res.rows.map(formatAnnotationRow);
  },

  async findHighlightsByDocumentId(documentId) {
    const res = await query(
      `SELECT id, document_id, annotation_type, page_number, selected_text,
              note_content, color, position_data, created_at, updated_at
       FROM document_annotations
       WHERE document_id = $1
         AND annotation_type = 'HIGHLIGHT'
       ORDER BY created_at DESC, id DESC`,
      [documentId]
    );
    return res.rows.map(formatAnnotationRow);
  },

  async findById(id) {
    const res = await query(
      `SELECT id, document_id, annotation_type, page_number, selected_text,
              note_content, color, position_data, created_at, updated_at
       FROM document_annotations
       WHERE id = $1`,
      [id]
    );
    return formatAnnotationRow(res.rows[0]);
  },

  async create({
    documentId,
    annotationType = 'HIGHLIGHT',
    pageNumber = 1,
    selectedText = null,
    noteText = null,
    noteContent = null,
    color = '#FEF08A',
    startOffset = null,
    endOffset = null,
    positionData = null,
  }) {
    const resolvedNote = noteContent !== null ? noteContent : noteText;
    const resolvedPos =
      positionData && typeof positionData === 'object'
        ? positionData
        : startOffset !== null && startOffset !== undefined && endOffset !== null && endOffset !== undefined
          ? { mode: 'text', start: Number(startOffset), end: Number(endOffset) }
          : {};

    const res = await query(
      `INSERT INTO document_annotations (
         document_id, annotation_type, page_number, selected_text,
         note_content, color, position_data
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
       RETURNING id, document_id, annotation_type, page_number, selected_text,
                 note_content, color, position_data, created_at, updated_at`,
      [
        documentId,
        annotationType,
        Math.max(1, Number(pageNumber) || 1),
        selectedText,
        resolvedNote,
        normalizeHexColor(color),
        JSON.stringify(resolvedPos),
      ]
    );
    return formatAnnotationRow(res.rows[0]);
  },

  async update(id, { noteText, noteContent, color, positionData }) {
    const resolvedNote = noteContent !== undefined ? noteContent : noteText;
    const resolvedHex = color !== undefined ? normalizeHexColor(color) : null;
    const resolvedPos = positionData !== undefined ? JSON.stringify(positionData) : null;

    const res = await query(
      `UPDATE document_annotations
       SET note_content = COALESCE($2, note_content),
           color = COALESCE($3, color),
           position_data = COALESCE($4::jsonb, position_data),
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, document_id, annotation_type, page_number, selected_text,
                 note_content, color, position_data, created_at, updated_at`,
      [id, resolvedNote !== undefined ? resolvedNote : null, resolvedHex, resolvedPos]
    );
    return formatAnnotationRow(res.rows[0]);
  },

  async delete(id) {
    const res = await query('DELETE FROM document_annotations WHERE id = $1 RETURNING id', [id]);
    return res.rows[0] || null;
  },
};

module.exports = AnnotationModel;
