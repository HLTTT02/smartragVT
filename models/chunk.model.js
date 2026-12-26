const { query, getClient, pgvector } = require('../config/database');

const ChunkModel = {
  async insertBatch(chunks) {
    if (!chunks.length) return [];
    const client = await getClient();
    try {
      await client.query('BEGIN');
      const insertedIds = [];
      for (const chunk of chunks) {
        const idx = Number(chunk.chunkIndex);
        if (!Number.isInteger(idx) || idx <= 0) {
          throw new Error(`chunkIndex must be >= 1 (received ${chunk.chunkIndex})`);
        }
        const vectorVal = chunk.embedding ? pgvector.toSql(chunk.embedding) : null;
        const res = await client.query(
          `INSERT INTO document_chunks (
             document_id, subject_id, chapter_title, page_number,
             chunk_index, content, embedding_model, embedding
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING id`,
          [
            Number(chunk.documentId),
            Number(chunk.subjectId),
            chunk.chapterTitle || null,
            Math.max(1, Number(chunk.pageNumber) || 1),
            idx,
            chunk.content,
            chunk.embeddingModel || null,
            vectorVal,
          ]
        );
        insertedIds.push(res.rows[0].id);
      }
      await client.query('COMMIT');
      return insertedIds;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },

  async replaceForDocument(documentId, chunks) {
    const client = await getClient();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM document_chunks WHERE document_id = $1', [Number(documentId)]);

      const insertedIds = [];
      for (const chunk of chunks) {
        const idx = Number(chunk.chunkIndex);
        if (!Number.isInteger(idx) || idx <= 0) {
          throw new Error(`chunkIndex must be >= 1 (received ${chunk.chunkIndex})`);
        }
        const vectorVal = chunk.embedding ? pgvector.toSql(chunk.embedding) : null;
        const res = await client.query(
          `INSERT INTO document_chunks (
             document_id, subject_id, chapter_title, page_number,
             chunk_index, content, embedding_model, embedding
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING id`,
          [
            Number(chunk.documentId),
            Number(chunk.subjectId),
            chunk.chapterTitle || null,
            Math.max(1, Number(chunk.pageNumber) || 1),
            idx,
            chunk.content,
            chunk.embeddingModel || null,
            vectorVal,
          ]
        );
        insertedIds.push(res.rows[0].id);
      }

      await client.query('COMMIT');
      return insertedIds;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },

  async deleteByDocumentId(documentId) {
    await query('DELETE FROM document_chunks WHERE document_id = $1', [Number(documentId)]);
  },

  async countByDocumentId(documentId) {
    const res = await query(
      'SELECT COUNT(*)::int AS total FROM document_chunks WHERE document_id = $1',
      [Number(documentId)]
    );
    return res.rows[0]?.total || 0;
  },

  /**
   * Tìm kiếm ngữ nghĩa theo môn học (chạy trong transaction với hnsw.iterative_scan = relaxed_order cho pgvector >= 0.8)
   * LƯU Ý: tầng Service phải kiểm tra subject_id thuộc user hiện tại trước khi gọi hàm này.
   */
  async similaritySearch({ subjectId, queryEmbedding, limit = 6 }) {
    const client = await getClient();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL hnsw.iterative_scan = relaxed_order');
      const res = await client.query(
        `SELECT dc.id, dc.document_id, dc.subject_id, dc.chunk_index, dc.page_number,
                dc.chapter_title, dc.content, dc.embedding_model,
                d.title AS file_name, d.title,
                1 - (dc.embedding <=> $2) AS similarity
         FROM document_chunks dc
         JOIN documents d ON d.id = dc.document_id
         WHERE dc.subject_id = $1
           AND dc.embedding IS NOT NULL
         ORDER BY dc.embedding <=> $2
         LIMIT $3`,
        [Number(subjectId), pgvector.toSql(queryEmbedding), Number(limit)]
      );
      await client.query('COMMIT');
      return res.rows;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },

  async similaritySearchByDocument({ documentId, subjectId, queryEmbedding, limit = 6 }) {
    const client = await getClient();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL hnsw.iterative_scan = relaxed_order');
      const res = await client.query(
        `SELECT dc.id, dc.document_id, dc.subject_id, dc.chunk_index, dc.page_number,
                dc.chapter_title, dc.content, dc.embedding_model,
                d.title AS file_name, d.title,
                1 - (dc.embedding <=> $3) AS similarity
         FROM document_chunks dc
         JOIN documents d ON d.id = dc.document_id
         WHERE dc.document_id = $1
           AND dc.subject_id = $2
           AND dc.embedding IS NOT NULL
         ORDER BY dc.embedding <=> $3
         LIMIT $4`,
        [Number(documentId), Number(subjectId), pgvector.toSql(queryEmbedding), Number(limit)]
      );
      await client.query('COMMIT');
      return res.rows;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },

  async sampleByDocument(documentId, { limit = 12 } = {}) {
    const res = await query(
      `SELECT id, page_number, chapter_title, content
       FROM document_chunks
       WHERE document_id = $1
       ORDER BY chunk_index ASC
       LIMIT $2`,
      [Number(documentId), Number(limit)]
    );
    return res.rows;
  },

  async sampleBySubject(subjectId, { documentId = null, chapterTitle = null, limit = 10 } = {}) {
    if (documentId) {
      return this.sampleByDocument(documentId, { limit });
    }
    if (chapterTitle) {
      const res = await query(
        `SELECT id, page_number, chapter_title, content
         FROM document_chunks
         WHERE subject_id = $1 AND chapter_title ILIKE $2
         ORDER BY chunk_index ASC
         LIMIT $3`,
        [Number(subjectId), `%${chapterTitle}%`, Number(limit)]
      );
      return res.rows;
    }
    const res = await query(
      `SELECT id, page_number, chapter_title, content
       FROM document_chunks
       WHERE subject_id = $1
       ORDER BY RANDOM()
       LIMIT $2`,
      [Number(subjectId), Number(limit)]
    );
    return res.rows;
  },

  async listChapters(subjectId) {
    const res = await query(
      `SELECT chapter_title, COUNT(*)::int AS chunk_count
       FROM document_chunks
       WHERE subject_id = $1
       GROUP BY chapter_title
       ORDER BY MIN(chunk_index) ASC`,
      [Number(subjectId)]
    );
    return res.rows;
  },
};

module.exports = ChunkModel;
