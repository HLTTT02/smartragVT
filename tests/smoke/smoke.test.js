/**
 * SmartRag Smoke Test (Phase 5)
 * Usage: node tests/smoke/smoke.test.js
 * Optional: BASE_URL=http://localhost:3000 node tests/smoke/smoke.test.js
 */
const BASE_URL = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');

let passed = 0;
let failed = 0;

async function check(name, fn) {
  try {
    const info = await fn();
    passed++;
    console.log(`[PASS] ${name}${info ? ' -> ' + info : ''}`);
  } catch (err) {
    failed++;
    console.error(`[FAIL] ${name} -> ${err.message}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

(async () => {
  console.log(`Running SmartRag Smoke Test against ${BASE_URL}\n`);

  // 1. SSR Client pages
  const ssrPages = ['/', '/dashboard', '/subjects', '/documents', '/documents/quiz', '/documents/flashcards', '/statistics', '/settings', '/support'];
  for (const p of ssrPages) {
    await check(`SSR GET ${p}`, async () => {
      const res = await fetch(`${BASE_URL}${p}`);
      assert(res.status === 200, `Expected 200, got ${res.status}`);
      return `HTTP 200`;
    });
  }

  // 2. Core API read endpoints
  for (const ep of ['/api/subjects', '/api/documents', '/api/quizzes', '/api/quizzes/overview']) {
    await check(`API GET ${ep}`, async () => {
      const res = await fetch(`${BASE_URL}${ep}`);
      const json = await res.json();
      assert(res.status === 200 && json.success === true, `HTTP ${res.status}`);
      return `HTTP 200`;
    });
  }

  // 3. Auth guard check (401 without token)
  for (const ep of ['/api/auth/me', '/api/rag/subject/1/sessions', '/api/analytics/admin/overview']) {
    await check(`GUARD GET ${ep} (401)`, async () => {
      const res = await fetch(`${BASE_URL}${ep}`);
      assert(res.status === 401, `Expected 401, got ${res.status}`);
      return `HTTP 401`;
    });
  }

  // 4. Safe CRUD roundtrip on Subject (create -> read -> update -> delete)
  let tempSubjectId = null;
  await check('CRUD Subject create/read/update/delete', async () => {
    const createRes = await fetch(`${BASE_URL}/api/subjects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: `__smoke_test_${Date.now()}`, icon: 'book-open', color_theme: 'blue' }),
    });
    const created = await createRes.json();
    assert(createRes.status === 201 && created.data?.id, `Create failed: HTTP ${createRes.status} ${created.message || ''}`);
    tempSubjectId = created.data.id;

    const getRes = await fetch(`${BASE_URL}/api/subjects/${tempSubjectId}`);
    assert(getRes.status === 200, `Get failed: HTTP ${getRes.status}`);

    const patchRes = await fetch(`${BASE_URL}/api/subjects/${tempSubjectId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ color_theme: 'emerald' }),
    });
    assert(patchRes.status === 200, `Patch failed: HTTP ${patchRes.status}`);

    const delRes = await fetch(`${BASE_URL}/api/subjects/${tempSubjectId}`, { method: 'DELETE' });
    assert(delRes.status === 200, `Delete failed: HTTP ${delRes.status}`);
    tempSubjectId = null;
    return 'Create/Get/Patch/Delete OK';
  });

  // Safety cleanup if CRUD failed mid-way
  if (tempSubjectId) {
    await fetch(`${BASE_URL}/api/subjects/${tempSubjectId}`, { method: 'DELETE' }).catch(() => {});
  }

  // 5. Validation & 404 check
  await check('Validation POST /api/subjects ({} -> 400)', async () => {
    const res = await fetch(`${BASE_URL}/api/subjects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert(res.status === 400, `Expected 400, got ${res.status}`);
    return 'HTTP 400';
  });

  await check('NotFound GET /api/subjects/999999 (404)', async () => {
    const res = await fetch(`${BASE_URL}/api/subjects/999999`);
    assert(res.status === 404, `Expected 404, got ${res.status}`);
    return 'HTTP 404';
  });

  console.log(`\nSmoke test summary: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
})();
