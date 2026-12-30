const { query } = require('../config/database');

const BASE_SELECT = `
  SELECT f.id,
         f.user_id,
         f.subject_id,
         f.document_id,
         f.chapter_id,
         f.front,
         f.back,
         f.source_page,
         f.ease_factor,
         f.interval_days,
         f.repetitions,
         f.last_reviewed_at,
         f.next_review_at,
         f.state,
         f.lapses,
         f.is_leech,
         f.card_type,
         f.tags,
         f.source,
         f.image_url,
         f.order_index,
         f.created_at,
         s.name AS subject_name,
         d.title AS document_title,
         c.title AS chapter_title
  FROM flashcards f
  JOIN subjects s ON s.id = f.subject_id
  LEFT JOIN documents d ON d.id = f.document_id
  LEFT JOIN chapters c ON c.id = f.chapter_id
`;

const SORT_SQL = Object.freeze({
  order: 'ORDER BY f.order_index ASC, f.id ASC',
  due: 'ORDER BY f.next_review_at ASC, f.id ASC',
  newest: 'ORDER BY f.created_at DESC, f.id DESC',
  hardest: 'ORDER BY f.ease_factor ASC, f.lapses DESC, f.id ASC',
});

function normalizeTags(tags) {
  if (!Array.isArray(tags)) return [];
  return [...new Set(tags.map((t) => String(t || '').trim().toLowerCase()).filter(Boolean))].slice(0, 15);
}

const FlashcardModel = {
  async create(
    {
      userId = null,
      subjectId,
      documentId = null,
      chapterId = null,
      front,
      back,
      sourcePage = null,
      cardType = 'BASIC',
      tags = [],
      source = 'MANUAL',
      imageUrl = null,
      orderIndex = null,
    },
    client = null
  ) {
    const exec = client ? client.query.bind(client) : query;
    let resolvedOrder = Number(orderIndex);
    if (!Number.isInteger(resolvedOrder) || resolvedOrder <= 0) {
      const maxRes = await exec(
        'SELECT COALESCE(MAX(order_index), 0)::int + 1 AS next_order FROM flashcards WHERE subject_id = $1',
        [Number(subjectId)]
      );
      resolvedOrder = maxRes.rows[0].next_order;
    }

    const res = await exec(
      `INSERT INTO flashcards (
         user_id,
         subject_id,
         document_id,
         chapter_id,
         front,
         back,
         source_page,
         card_type,
         tags,
         source,
         image_url,
         order_index
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::text[], $10, $11, $12)
       RETURNING id`,
      [
        userId || null,
        Number(subjectId),
        documentId ? Number(documentId) : null,
        chapterId ? Number(chapterId) : null,
        String(front || '').trim(),
        String(back || '').trim(),
        sourcePage ? Math.max(1, Number(sourcePage)) : null,
        ['BASIC', 'CLOZE', 'REVERSED'].includes(cardType) ? cardType : 'BASIC',
        normalizeTags(tags),
        source === 'AI' ? 'AI' : 'MANUAL',
        imageUrl ? String(imageUrl).trim() : null,
        resolvedOrder,
      ]
    );
    return this.findById(res.rows[0].id, client);
  },

  async createMany({ userId = null, subjectId, documentId = null, chapterId = null, source = 'MANUAL', cards = [] }, client = null) {
    const created = [];
    for (const card of cards) {
      const row = await this.create(
        {
          userId: card.userId ?? userId,
          subjectId,
          documentId: card.documentId ?? documentId,
          chapterId: card.chapterId ?? chapterId,
          front: card.front,
          back: card.back,
          sourcePage: card.sourcePage ?? card.source_page ?? null,
          cardType: card.cardType ?? card.card_type ?? 'BASIC',
          tags: card.tags || [],
          source: card.source || source,
          imageUrl: card.imageUrl ?? card.image_url ?? null,
          orderIndex: card.orderIndex ?? card.order_index ?? null,
        },
        client
      );
      created.push(row);
    }
    return created;
  },

  async findById(id, client = null) {
    const exec = client ? client.query.bind(client) : query;
    // [NHÓM A]: lọc theo user_id
    const res = await exec(`${BASE_SELECT} WHERE f.id = $1`, [Number(id)]);
    return res.rows[0] || null;
  },

  async list({
    userId = null,
    subjectId = null,
    documentId = null,
    chapterId = null,
    tag = null,
    state = null,
    source = null,
    isLeech = null,
    dueOnly = false,
    search = null,
    sort = 'order',
  } = {}) {
    const conditions = [];
    const params = [];

    if (userId) {
      params.push(Number(userId));
      conditions.push(`f.user_id = $${params.length}`);
    }

    if (subjectId) {
      params.push(Number(subjectId));
      conditions.push(`f.subject_id = $${params.length}`);
    }
    if (documentId) {
      params.push(Number(documentId));
      conditions.push(`f.document_id = $${params.length}`);
    }
    if (chapterId) {
      params.push(Number(chapterId));
      conditions.push(`f.chapter_id = $${params.length}`);
    }
    if (tag && String(tag).trim()) {
      params.push(String(tag).trim().toLowerCase());
      conditions.push(`f.tags @> ARRAY[$${params.length}]::text[]`);
    }
    if (state && ['NEW', 'LEARNING', 'REVIEW', 'MASTERED'].includes(String(state).toUpperCase())) {
      params.push(String(state).toUpperCase());
      conditions.push(`f.state = $${params.length}`);
    }
    if (source && ['MANUAL', 'AI'].includes(String(source).toUpperCase())) {
      params.push(String(source).toUpperCase());
      conditions.push(`f.source = $${params.length}`);
    }
    if (isLeech === true || isLeech === 'true') {
      conditions.push('f.is_leech = TRUE');
    } else if (isLeech === false || isLeech === 'false') {
      conditions.push('f.is_leech = FALSE');
    }
    if (dueOnly) {
      conditions.push('f.next_review_at <= NOW()');
    }
    if (search && String(search).trim()) {
      params.push(`%${String(search).trim()}%`);
      conditions.push(`(f.front ILIKE $${params.length} OR f.back ILIKE $${params.length})`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const orderClause = SORT_SQL[sort] || (dueOnly ? SORT_SQL.due : SORT_SQL.order);

    const res = await query(
      `${BASE_SELECT}
       ${whereClause}
       ${orderClause}`,
      params
    );
    return res.rows;
  },

  async listByDocument(documentId, opts = {}) {
    return this.list({ ...opts, documentId });
  },

  async listBySubject(subjectId, opts = {}) {
    return this.list({ ...opts, subjectId });
  },

  /**
   * Lấy hàng đợi học hôm nay:
   * - Thẻ đến hạn ôn (state != 'NEW' AND next_review_at <= NOW()) tối đa reviewLimit
   * - Thẻ mới (state = 'NEW') tối đa newLimit
   */
  async getStudyQueue({ userId = null, subjectId = null, documentId = null, chapterId = null, newLimit = 20, reviewLimit = 100 } = {}) {
    const baseConditions = [];
    const baseParams = [];
    if (userId) {
      baseParams.push(Number(userId));
      baseConditions.push(`f.user_id = $${baseParams.length}`);
    }
    if (subjectId) {
      baseParams.push(Number(subjectId));
      baseConditions.push(`f.subject_id = $${baseParams.length}`);
    }
    if (documentId) {
      baseParams.push(Number(documentId));
      baseConditions.push(`f.document_id = $${baseParams.length}`);
    }
    if (chapterId) {
      baseParams.push(Number(chapterId));
      baseConditions.push(`f.chapter_id = $${baseParams.length}`);
    }
    const baseWhere = baseConditions.length ? `${baseConditions.join(' AND ')} AND ` : '';

    const dueParams = [...baseParams, Math.max(0, Number(reviewLimit) || 0)];
    const dueRes = await query(
      `${BASE_SELECT}
       WHERE ${baseWhere} f.state <> 'NEW' AND f.next_review_at <= NOW()
       ORDER BY f.next_review_at ASC, f.id ASC
       LIMIT $${dueParams.length}`,
      dueParams
    );

    const newParams = [...baseParams, Math.max(0, Number(newLimit) || 0)];
    const newRes = await query(
      `${BASE_SELECT}
       WHERE ${baseWhere} f.state = 'NEW'
       ORDER BY f.order_index ASC, f.id ASC
       LIMIT $${newParams.length}`,
      newParams
    );

    return {
      dueCards: dueRes.rows,
      newCards: newRes.rows,
    };
  },

  async update(id, { front, back, sourcePage, chapterId, cardType, tags, imageUrl, orderIndex, isLeech }) {
    const res = await query(
      `UPDATE flashcards
       SET front = COALESCE($2, front),
           back = COALESCE($3, back),
           source_page = CASE WHEN $4::boolean THEN $5 ELSE source_page END,
           chapter_id = CASE WHEN $6::boolean THEN $7 ELSE chapter_id END,
           card_type = COALESCE($8, card_type),
           tags = COALESCE($9::text[], tags),
           image_url = CASE WHEN $10::boolean THEN $11 ELSE image_url END,
           order_index = COALESCE($12, order_index),
           is_leech = COALESCE($13, is_leech)
       WHERE id = $1
       RETURNING id`,
      [
        Number(id),
        front !== undefined ? String(front).trim() : null,
        back !== undefined ? String(back).trim() : null,
        sourcePage !== undefined,
        sourcePage ? Math.max(1, Number(sourcePage)) : null,
        chapterId !== undefined,
        chapterId ? Number(chapterId) : null,
        cardType !== undefined ? cardType : null,
        tags !== undefined ? normalizeTags(tags) : null,
        imageUrl !== undefined,
        imageUrl ? String(imageUrl).trim() : null,
        orderIndex !== undefined ? Math.max(1, Number(orderIndex)) : null,
        isLeech !== undefined ? Boolean(isLeech) : null,
      ]
    );
    return res.rows[0] ? this.findById(res.rows[0].id) : null;
  },

  async updateSM2(
    id,
    { repetitions, intervalDays, easeFactor, nextReviewAt, state, lapses, isLeech },
    client = null
  ) {
    const exec = client ? client.query.bind(client) : query;
    const safeEase = Math.max(1.3, Number(easeFactor) || 2.5);
    const safeInterval = Math.max(0, Math.round(Number(intervalDays) || 0));
    const safeReps = Math.max(0, Math.round(Number(repetitions) || 0));
    const safeLapses = Math.max(0, Math.round(Number(lapses) || 0));

    const res = await exec(
      `UPDATE flashcards
       SET repetitions = $2,
           interval_days = $3,
           ease_factor = $4,
           last_reviewed_at = NOW(),
           next_review_at = $5,
           state = COALESCE($6, state),
           lapses = $7,
           is_leech = COALESCE($8, is_leech)
       WHERE id = $1
       RETURNING id`,
      [
        Number(id),
        safeReps,
        safeInterval,
        safeEase,
        nextReviewAt,
        state || null,
        safeLapses,
        isLeech !== undefined ? Boolean(isLeech) : null,
      ]
    );
    return res.rows[0] ? this.findById(res.rows[0].id, client) : null;
  },

  async getProgressSummary({ userId = null, subjectId = null, documentId = null } = {}) {
    const conditions = [];
    const params = [];
    if (userId) {
      params.push(Number(userId));
      conditions.push(`user_id = $${params.length}`);
    }
    if (subjectId) {
      params.push(Number(subjectId));
      conditions.push(`subject_id = $${params.length}`);
    }
    if (documentId) {
      params.push(Number(documentId));
      conditions.push(`document_id = $${params.length}`);
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const res = await query(
      `SELECT COUNT(*)::int AS total_cards,
              COUNT(*) FILTER (WHERE state = 'NEW')::int AS new_cards,
              COUNT(*) FILTER (WHERE state = 'LEARNING')::int AS learning_cards,
              COUNT(*) FILTER (WHERE state = 'REVIEW')::int AS review_cards,
              COUNT(*) FILTER (WHERE state = 'MASTERED')::int AS mastered_cards,
              COUNT(*) FILTER (WHERE is_leech = TRUE)::int AS leech_cards,
              COUNT(*) FILTER (WHERE state <> 'NEW' AND next_review_at <= NOW())::int AS due_review_cards,
              COUNT(*) FILTER (WHERE next_review_at <= NOW())::int AS due_total_cards
       FROM flashcards
       ${whereClause}`,
      params
    );
    return res.rows[0];
  },

  async get7DayForecast({ userId = null, subjectId = null, documentId = null } = {}) {
    const conditions = ["state <> 'NEW'", "next_review_at >= (date_trunc('day', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh')", "next_review_at < ((date_trunc('day', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') + INTERVAL '7 days') AT TIME ZONE 'Asia/Ho_Chi_Minh')"];
    const params = [];
    if (userId) {
      params.push(Number(userId));
      conditions.push(`user_id = $${params.length}`);
    }
    if (subjectId) {
      params.push(Number(subjectId));
      conditions.push(`subject_id = $${params.length}`);
    }
    if (documentId) {
      params.push(Number(documentId));
      conditions.push(`document_id = $${params.length}`);
    }

    const res = await query(
      `SELECT (next_review_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS due_date,
              COUNT(*)::int AS due_count
       FROM flashcards
       WHERE ${conditions.join(' AND ')}
       GROUP BY due_date
       ORDER BY due_date ASC`,
      params
    );
    return res.rows;
  },

  async delete(id) {
    const res = await query('DELETE FROM flashcards WHERE id = $1 RETURNING id', [Number(id)]);
    return res.rows[0] || null;
  },

  async deleteByDocument(documentId) {
    const res = await query('DELETE FROM flashcards WHERE document_id = $1 RETURNING id', [
      Number(documentId),
    ]);
    return res.rows.length;
  },

  async getChapterStats(subjectId) {
    const res = await query(
      `SELECT f.chapter_id,
              COALESCE(c.title, 'Chung') AS chapter_title,
              COUNT(*)::int AS total_cards,
              COUNT(*) FILTER (WHERE f.next_review_at <= NOW())::int AS due_cards,
              COUNT(*) FILTER (WHERE f.state = 'MASTERED')::int AS mastered_cards,
              COUNT(*) FILTER (WHERE f.is_leech = TRUE)::int AS leech_cards,
              ROUND(AVG(f.ease_factor)::numeric, 2)::float AS avg_ease_factor
       FROM flashcards f
       LEFT JOIN chapters c ON c.id = f.chapter_id
       WHERE f.subject_id = $1
       GROUP BY f.chapter_id, c.title
       ORDER BY f.chapter_id ASC NULLS LAST`,
      [Number(subjectId)]
    );
    return res.rows;
  },
};

module.exports = FlashcardModel;
