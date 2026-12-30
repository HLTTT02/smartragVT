const test = require('node:test');
const assert = require('node:assert/strict');

process.env.PORT = '3468';
require('../index.js');
const { pool } = require('../config/database');

const BASE = 'http://127.0.0.1:3468';

test('Flashcard API full flow: CRUD, filter, queue, 4-button transactional review, progress', async () => {
  await new Promise((r) => setTimeout(r, 700));

  // Verify unauthenticated access is rejected with 401
  const unauthRes = await fetch(`${BASE}/api/flashcards`);
  assert.equal(unauthRes.status, 401);

  const testEmail = `flashcard_test_${Date.now()}@example.com`;
  const testPassword = 'TestPassword123!';
  const regRes = await fetch(`${BASE}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName: 'Flashcard Tester', email: testEmail, password: testPassword }),
  });
  assert.equal(regRes.status, 201);
  const regJson = await regRes.json();
  const testUserId = regJson.data.user.id;
  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${regJson.data.token}`,
  };

  const subRes = await pool.query('SELECT id FROM subjects ORDER BY id LIMIT 1');
  assert.ok(subRes.rows.length > 0, 'Need at least 1 subject in DB');
  const subjectId = subRes.rows[0].id;

  const createdIds = [];
  try {
    // 1. Create batch with tags & cardType
    const createRes = await fetch(`${BASE}/api/flashcards`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        subjectId,
        cards: [
          { front: 'API Test Q1', back: 'API Test A1', cardType: 'BASIC', tags: ['test-srs', 'chuong1'], sourcePage: 2 },
          { front: 'API Test Q2 {{c1::cloze}}', back: 'API Test A2', cardType: 'CLOZE', tags: ['test-srs'] },
        ],
      }),
    });
    assert.equal(createRes.status, 201);
    const createdJson = await createRes.json();
    assert.equal(createdJson.data.length, 2);
    createdJson.data.forEach((c) => createdIds.push(c.id));
    assert.equal(createdJson.data[0].state, 'NEW');
    assert.deepEqual(createdJson.data[0].tags.sort(), ['chuong1', 'test-srs']);

    // 2. Filter by tag & search
    const listRes = await fetch(`${BASE}/api/flashcards?subjectId=${subjectId}&tag=chuong1&search=API%20Test%20Q1`, {
      headers: authHeaders,
    });
    assert.equal(listRes.status, 200);
    const listJson = await listRes.json();
    assert.ok(listJson.data.some((c) => c.id === createdIds[0]));

    // 3. PATCH update card
    const patchRes = await fetch(`${BASE}/api/flashcards/${createdIds[0]}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ front: 'API Test Q1 Updated', tags: ['test-srs', 'updated'] }),
    });
    assert.equal(patchRes.status, 200);
    const patchJson = await patchRes.json();
    assert.equal(patchJson.data.front, 'API Test Q1 Updated');

    // 4. GET /queue
    const queueRes = await fetch(`${BASE}/api/flashcards/queue?subjectId=${subjectId}`, {
      headers: authHeaders,
    });
    assert.equal(queueRes.status, 200);
    const queueJson = await queueRes.json();
    assert.ok(queueJson.data.counts.total >= 2);
    assert.ok(queueJson.data.cards[0].interval_preview);

    // 5. POST /:cardId/review with 4-button key ('good' -> rating 4) + durationMs (atomic transaction)
    const revRes = await fetch(`${BASE}/api/flashcards/${createdIds[0]}/review`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ button: 'good', durationMs: 4200 }),
    });
    assert.equal(revRes.status, 200);
    const revJson = await revRes.json();
    assert.equal(revJson.data.card.repetitions, 1);
    assert.equal(revJson.data.card.interval_days, 1);
    assert.equal(revJson.data.card.state, 'LEARNING');
    assert.equal(revJson.data.review.rating, 4);
    assert.equal(revJson.data.review.duration_ms, 4200);
    assert.equal(revJson.data.review.prev_interval_days, 0);
    assert.ok(revJson.data.studySession?.id);

    // Cleanup study_session created by test
    if (revJson.data.studySession?.id) {
      await pool.query('DELETE FROM study_sessions WHERE id = $1', [revJson.data.studySession.id]);
    }

    // 6. GET /progress
    const progRes = await fetch(`${BASE}/api/flashcards/progress?subjectId=${subjectId}`, {
      headers: authHeaders,
    });
    assert.equal(progRes.status, 200);
    const progJson = await progRes.json();
    assert.equal(progJson.data.timezone, 'Asia/Ho_Chi_Minh');
    assert.ok(progJson.data.reviewedToday >= 1);
    assert.ok(progJson.data.streakDays >= 1);

    // 7. Invalid review payload -> 400
    const badRes = await fetch(`${BASE}/api/flashcards/${createdIds[0]}/review`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({}),
    });
    assert.equal(badRes.status, 400);
  } finally {
    for (const id of createdIds) {
      await fetch(`${BASE}/api/flashcards/${id}`, { method: 'DELETE', headers: authHeaders });
    }
    await pool.query('DELETE FROM users WHERE id = $1', [testUserId]);
    await pool.end();
    setTimeout(() => process.exit(0), 50).unref();
  }
});
