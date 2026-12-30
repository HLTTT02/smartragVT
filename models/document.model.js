const { query } = require('../config/database');

const DocumentModel = {
  async create({
    userId = null,
    subjectId,
    chapterId = null,
    title,
    docType = 'PDF',
    fileUrl = null,
    fileSizeBytes = 0,
    contentText = null,
    previewExcerpt = null,
    previewPage = 1,
    processingStatus = 'PENDING',
    errorMessage = null,
  }) {
    const res = await query(
      `INSERT INTO documents (
         user_id,
         subject_id,
         chapter_id,
         title,
         doc_type,
         file_url,
         file_size_bytes,
         content_text,
         preview_excerpt,
         preview_page,
         processing_status,
         error_message
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING *`,
      [
        userId || null,
        subjectId,
        chapterId || null,
        title.trim(),
        docType,
        fileUrl,
        Number(fileSizeBytes) || 0,
        contentText,
        previewExcerpt,
        Math.max(1, Number(previewPage) || 1),
        processingStatus,
        errorMessage,
      ]
    );
    return this.findById(res.rows[0].id);
  },

  async findAll({ userId = null, subjectId = null, docType = null, search = null } = {}) {
    const conditions = ['d.deleted_at IS NULL'];
    const params = [];

    if (userId) {
      params.push(Number(userId));
      conditions.push(`d.user_id = $${params.length}`);
    }
    if (subjectId) {
      params.push(subjectId);
      conditions.push(`d.subject_id = $${params.length}`);
    }
    if (docType && ['PDF', 'NOTE', 'EXERCISE'].includes(docType)) {
      params.push(docType);
      conditions.push(`d.doc_type = $${params.length}`);
    }
    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      conditions.push(`(d.title ILIKE $${params.length} OR s.name ILIKE $${params.length})`);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const res = await query(
      `SELECT d.*,
              s.name AS subject_name,
              c.title AS chapter_title,
              c.order_index AS chapter_order
       FROM documents d
       JOIN subjects s ON s.id = d.subject_id
       LEFT JOIN chapters c ON c.id = d.chapter_id
       ${whereClause}
       ORDER BY d.created_at ASC, d.id ASC`,
      params
    );
    return res.rows;
  },

  async findBySubjectId(subjectId) {
    return this.findAll({ subjectId });
  },

  async findById(id) {
    const res = await query(
      `SELECT d.*,
              s.name AS subject_name,
              c.title AS chapter_title,
              c.order_index AS chapter_order
       FROM documents d
       JOIN subjects s ON s.id = d.subject_id
       LEFT JOIN chapters c ON c.id = d.chapter_id
       WHERE d.id = $1`,
      [id]
    );
    return res.rows[0] || null;
  },

  async updateStatus(
    id,
    { processingStatus, contentText, previewExcerpt, errorMessage, fileUrl, totalPages }
  ) {
    const res = await query(
      `UPDATE documents
       SET processing_status = $2,
           content_text = COALESCE($3, content_text),
           preview_excerpt = COALESCE($4, preview_excerpt),
           error_message = $5,
           file_url = COALESCE($6, file_url),
           total_pages = COALESCE($7, total_pages)
       WHERE id = $1
       RETURNING id`,
      [
        id,
        processingStatus,
        contentText ?? null,
        previewExcerpt ?? null,
        errorMessage ?? null,
        fileUrl ?? null,
        totalPages ? Math.max(1, Number(totalPages)) : null,
      ]
    );
    if (!res.rows[0]) return null;
    return this.findById(res.rows[0].id);
  },

  async touchLastOpened(id, { page = null } = {}) {
    const safePage = page !== null && page !== undefined ? Math.max(1, parseInt(page, 10) || 1) : null;
    const res = await query(
      `UPDATE documents
       SET last_opened_at = NOW(),
           last_read_page = CASE
             WHEN $2::int IS NULL THEN last_read_page
             WHEN total_pages IS NOT NULL AND $2::int > total_pages THEN total_pages
             ELSE $2::int
           END
       WHERE id = $1
       RETURNING id`,
      [id, safePage]
    );
    if (!res.rows[0]) return null;
    return this.findById(res.rows[0].id);
  },

  async update(id, { subjectId, chapterId, title, docType, previewPage }) {
    const res = await query(
      `UPDATE documents
       SET subject_id = COALESCE($2, subject_id),
           chapter_id = $3,
           title = COALESCE($4, title),
           doc_type = COALESCE($5, doc_type),
           preview_page = COALESCE($6, preview_page)
       WHERE id = $1
       RETURNING id`,
      [
        id,
        subjectId ?? null,
        chapterId !== undefined ? chapterId : null,
        title ? title.trim() : null,
        docType ?? null,
        previewPage ? Math.max(1, Number(previewPage)) : null,
      ]
    );
    if (!res.rows[0]) return null;
    return this.findById(res.rows[0].id);
  },

  async delete(id) {
    const res = await query('DELETE FROM documents WHERE id = $1 RETURNING *', [id]);
    return res.rows[0] || null;
  },

  async listAll() {
    return this.findAll();
  },
};

module.exports = DocumentModel;
