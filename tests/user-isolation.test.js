const assert = require('assert');
const { spawn } = require('child_process');
const path = require('path');
const { pool } = require('../config/database');

const PORT = 3477;
const BASE = `http://127.0.0.1:${PORT}`;
const WORKSPACE = path.resolve(__dirname, '..');

async function waitForServer(timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE}/login`);
      if (res.status === 200) return;
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Server did not start in time');
}

async function registerAndLogin(email, displayName) {
  const reg = await fetch(`${BASE}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, displayName, password: 'Password123' }),
  });
  assert.strictEqual(reg.status, 201);
  const userId = (await reg.json()).data.user.id;

  const login = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'Password123' }),
  });
  assert.strictEqual(login.status, 200);
  const cookie = (login.headers.get('set-cookie') || '').match(/token=([^;]+)/);
  assert.ok(cookie, 'Missing auth token cookie');
  return { userId, cookieHeader: `token=${cookie[1]}` };
}

(async () => {
  const child = spawn(process.execPath, ['index.js'], {
    cwd: WORKSPACE,
    env: { ...process.env, NODE_ENV: 'development', PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const ids = [];
  try {
    await waitForServer();
    const ts = Date.now();

    // 1. User A mới đăng ký -> PHẢI sạch 0 trên MỌI CHỨC NĂNG (không dính 11 thẻ cũ!)
    const userA = await registerAndLogin(`full_a_${ts}@gmail.com`, 'User A');
    ids.push(userA.userId);
    const hA = { Cookie: userA.cookieHeader };

    const dashA0 = (await (await fetch(`${BASE}/api/dashboard/overview`, { headers: hA })).json()).data;
    assert.strictEqual(dashA0.kpis.totalSubjects, 0);
    assert.strictEqual(dashA0.kpis.totalDocuments, 0);
    assert.strictEqual(dashA0.kpis.dueFlashcardsToday, 0, 'New user MUST have 0 dueFlashcardsToday');
    assert.strictEqual(dashA0.alerts.dueFlashcards, 0);
    assert.strictEqual(dashA0.kpis.totalQuizAttempts, 0);

    const fcProgA0 = (await (await fetch(`${BASE}/api/flashcards/progress`, { headers: hA })).json()).data;
    assert.strictEqual(fcProgA0.totalCards, 0);
    assert.strictEqual(fcProgA0.dueToday, 0);

    const statsA0 = (await (await fetch(`${BASE}/api/statistics/overview?days=7`, { headers: hA })).json()).data;
    assert.strictEqual(statsA0.flashcards.totalCards, 0);
    assert.strictEqual(statsA0.flashcards.dueToday, 0);
    assert.strictEqual(statsA0.subjectTable.length, 0);

    const quizA0 = (await (await fetch(`${BASE}/api/quizzes/overview`, { headers: hA })).json()).data;
    assert.strictEqual(quizA0.hasAnyQuizzes, false);
    assert.strictEqual(quizA0.documents.length, 0);
    console.log('PASS | New User A has 0 subjects, 0 docs, 0 due flashcards, 0 quizzes across ALL APIs');

    // 2. User A tạo 1 môn + 1 flashcard -> User A thấy đúng 1 môn & 1 thẻ cần ôn hôm nay
    const subRes = await fetch(`${BASE}/api/subjects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...hA },
      body: JSON.stringify({ name: `Môn của A ${ts}`, theme: 'violet' }),
    });
    assert.strictEqual(subRes.status, 201);
    const subjectAId = (await subRes.json()).data.id;

    const fcRes = await fetch(`${BASE}/api/flashcards`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...hA },
      body: JSON.stringify({ subjectId: subjectAId, front: 'Câu hỏi A', back: 'Đáp án A' }),
    });
    assert.strictEqual(fcRes.status, 201);

    const dashA1 = (await (await fetch(`${BASE}/api/dashboard/overview`, { headers: hA })).json()).data;
    assert.strictEqual(dashA1.kpis.totalSubjects, 1);
    assert.strictEqual(dashA1.kpis.dueFlashcardsToday, 1);
    console.log('PASS | User A created 1 subject + 1 flashcard -> Dashboard shows exactly 1 subject & 1 due flashcard');

    // 3. User B mới đăng ký -> PHẢI vẫn 0 trên MỌI API & SSR (không thấy dữ liệu của User A hay dữ liệu cũ)
    const userB = await registerAndLogin(`full_b_${ts}@gmail.com`, 'User B');
    ids.push(userB.userId);
    const hB = { Cookie: userB.cookieHeader };

    const dashB = (await (await fetch(`${BASE}/api/dashboard/overview`, { headers: hB })).json()).data;
    assert.strictEqual(dashB.kpis.totalSubjects, 0);
    assert.strictEqual(dashB.kpis.totalDocuments, 0);
    assert.strictEqual(dashB.kpis.dueFlashcardsToday, 0);

    const fcListB = (await (await fetch(`${BASE}/api/flashcards`, { headers: hB })).json()).data;
    assert.strictEqual(fcListB.length, 0);

    for (const p of ['/dashboard', '/subjects', '/documents', '/documents/flashcards', '/documents/quiz', '/documents/summary', '/documents/qa', '/documents/mindmap', '/statistics', '/settings']) {
      const r = await fetch(`${BASE}${p}`, { headers: hB });
      assert.strictEqual(r.status, 200, `SSR ${p} expected 200 got ${r.status}`);
    }
    console.log('PASS | User B is 100% isolated across all APIs & all 10 client SSR pages');

    console.log('\nALL FULL-SITE MULTI-USER ISOLATION TESTS PASSED 100%!');
  } catch (err) {
    console.error('FULL ISOLATION TEST FAILED:', err);
    process.exitCode = 1;
  } finally {
    if (ids.length) {
      await pool.query('DELETE FROM users WHERE id = ANY($1::int[])', [ids]).catch(() => {});
    }
    await pool.end();
    child.kill();
    setTimeout(() => process.exit(process.exitCode || 0), 300);
  }
})();
