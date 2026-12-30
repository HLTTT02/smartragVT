const assert = require('assert');
const { spawn } = require('child_process');
const path = require('path');
const {
  adminAuthStub,
  assertSafeAdminDevMode,
} = require('../middlewares/admin-auth.middleware');

const WORKSPACE = path.resolve(__dirname, '..');

async function runUnitTests() {
  const origEnv = process.env.NODE_ENV;
  const origDev = process.env.ADMIN_DEV_MODE;

  try {
    // 1. Production + ADMIN_DEV_MODE=true -> PHẢI ném lỗi chặn khởi động
    process.env.NODE_ENV = 'production';
    process.env.ADMIN_DEV_MODE = 'true';
    assert.throws(() => assertSafeAdminDevMode({ exitOnFailure: false }), /ADMIN_DEV_MODE=true/);
    console.log('PASS | Guard 1: production + ADMIN_DEV_MODE=true blocks startup');

    // 2. Non-localhost IP -> 401 on API
    process.env.NODE_ENV = 'development';
    process.env.ADMIN_DEV_MODE = 'true';
    let errCaptured = null;
    await adminAuthStub(
      { originalUrl: '/api/admin/overview', headers: {}, cookies: {}, socket: { remoteAddress: '192.168.1.50' } },
      { locals: {}, clearCookie: () => {} },
      (err) => { errCaptured = err; }
    );
    assert.strictEqual(errCaptured?.statusCode, 401);
    console.log('PASS | Guard 2: non-localhost IP receives 401');

    // 3. ADMIN_DEV_MODE=false on localhost -> 401 on API
    process.env.ADMIN_DEV_MODE = 'false';
    errCaptured = null;
    await adminAuthStub(
      { originalUrl: '/api/admin/overview', headers: {}, cookies: {}, socket: { remoteAddress: '127.0.0.1' } },
      { locals: {}, clearCookie: () => {} },
      (err) => { errCaptured = err; }
    );
    assert.strictEqual(errCaptured?.statusCode, 401);
    console.log('PASS | Guard 3: ADMIN_DEV_MODE=false receives 401');

    // 4. Localhost + development + ADMIN_DEV_MODE=true -> passes & attaches req.admin
    process.env.NODE_ENV = 'development';
    process.env.ADMIN_DEV_MODE = 'true';
    const req = { originalUrl: '/api/admin/overview', headers: {}, cookies: {}, socket: { remoteAddress: '127.0.0.1' } };
    const res = { locals: {}, clearCookie: () => {} };
    errCaptured = null;
    await adminAuthStub(req, res, (err) => { errCaptured = err || null; });
    assert.strictEqual(errCaptured, null);
    assert.ok(req.admin && req.admin.name, 'Expected req.admin to be attached in dev mode');
    console.log('PASS | Guard 4: localhost + dev + ADMIN_DEV_MODE=true passes with admin context');
  } finally {
    process.env.NODE_ENV = origEnv;
    process.env.ADMIN_DEV_MODE = origDev;
  }
}

async function waitForPort(port, timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/admin/css/admin.css`);
      if (res.status === 200) return;
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Server on port ${port} did not start`);
}

async function runProcessProductionBlockTest() {
  const code = await new Promise((resolve) => {
    const child = spawn(process.execPath, ['index.js'], {
      cwd: WORKSPACE,
      env: { ...process.env, NODE_ENV: 'production', ADMIN_DEV_MODE: 'true', PORT: '3479' },
      stdio: 'ignore',
    });
    child.on('exit', (exitCode) => resolve(exitCode));
  });
  assert.strictEqual(code, 1);
  console.log('PASS | Process test: NODE_ENV=production + ADMIN_DEV_MODE=true exits with code 1');
}

async function runLiveServerTests() {
  const PORT = 3472;
  const BASE = `http://127.0.0.1:${PORT}`;
  const child = spawn(process.execPath, ['index.js'], {
    cwd: WORKSPACE,
    env: { ...process.env, NODE_ENV: 'development', ADMIN_DEV_MODE: 'true', PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await waitForPort(PORT);

    // 1. All 7 Admin SSR pages
    const ssrPages = ['/admin', '/admin/documents', '/admin/ai-logs', '/admin/analytics', '/admin/tickets', '/admin/configs', '/admin/audit-logs'];
    for (const p of ssrPages) {
      const res = await fetch(`${BASE}${p}`);
      assert.strictEqual(res.status, 200, `SSR ${p} expected 200 got ${res.status}`);
    }
    console.log(`PASS | All ${ssrPages.length} Admin SSR pages returned HTTP 200`);

    // 2. All Admin GET APIs
    const getApis = ['/api/admin/overview', '/api/admin/configs', '/api/admin/ai-logs', '/api/admin/documents', '/api/admin/tickets', '/api/admin/audit-logs', '/api/admin/analytics'];
    for (const u of getApis) {
      const res = await fetch(`${BASE}${u}`);
      const json = await res.json();
      assert.strictEqual(res.status, 200, `GET ${u} expected 200 got ${res.status}`);
      assert.ok(json.data !== undefined, `GET ${u} missing data`);
    }
    console.log(`PASS | All ${getApis.length} Admin GET APIs returned HTTP 200`);

    // 3. Config validation 400
    const badCfg = await fetch(`${BASE}/api/admin/configs`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rag_top_k: 999 }),
    });
    assert.strictEqual(badCfg.status, 400);
    console.log('PASS | PATCH /api/admin/configs invalid range -> HTTP 400');

    // 4. End-to-end Support Ticket + Admin Reply + Audit Log + Cleanup
    const createTk = await fetch(`${BASE}/api/support/tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        category: 'BUG',
        subject: '[TEST] Kiểm tra luồng phiếu hỗ trợ',
        description: 'Dữ liệu kiểm thử tự động sẽ được dọn sạch ngay sau test.',
      }),
    });
    assert.strictEqual(createTk.status, 201);
    const tkData = (await createTk.json()).data;

    const patchTk = await fetch(`${BASE}/api/admin/tickets/${tkData.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'RESOLVED', adminReply: 'Đã kiểm tra xong.' }),
    });
    assert.strictEqual(patchTk.status, 200);

    const auditRes = await fetch(`${BASE}/api/admin/audit-logs?action=UPDATE_SUPPORT_TICKET&limit=5`);
    const auditJson = await auditRes.json();
    const matchedAudit = (auditJson.data?.items || []).find((a) => String(a.target_id) === String(tkData.id));
    assert.ok(matchedAudit && Boolean(matchedAudit.detail?.actor));
    console.log(`PASS | Support Ticket -> Admin Reply -> Audit Log (actor=${matchedAudit.detail.actor}) verified`);

    // Cleanup test ticket & test audit log row
    const { pool } = require('../config/database');
    await pool.query('DELETE FROM support_tickets WHERE id = $1', [tkData.id]);
    await pool.query('DELETE FROM admin_audit_logs WHERE id = $1', [matchedAudit.id]);
    await pool.end();
    console.log('PASS | Test ticket & audit row cleaned up');
  } finally {
    child.kill();
  }
}

async function runForbiddenWhenDevModeOffTest() {
  const PORT = 3473;
  const BASE = `http://127.0.0.1:${PORT}`;
  const child = spawn(process.execPath, ['index.js'], {
    cwd: WORKSPACE,
    env: { ...process.env, NODE_ENV: 'development', ADMIN_DEV_MODE: 'false', PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await waitForPort(PORT);
    const r1 = await fetch(`${BASE}/admin`, { redirect: 'manual' });
    const r2 = await fetch(`${BASE}/api/admin/overview`);
    assert.strictEqual(r1.status, 302);
    assert.strictEqual(r1.headers.get('location'), '/admin/login');
    assert.strictEqual(r2.status, 401);
    console.log('PASS | When ADMIN_DEV_MODE=false, /admin redirects 302 and /api/admin/overview returns HTTP 401');
  } finally {
    child.kill();
  }
}

(async () => {
  try {
    await runUnitTests();
    await runProcessProductionBlockTest();
    await runForbiddenWhenDevModeOffTest();
    await runLiveServerTests();
    console.log('\nALL ADMIN TESTS PASSED 100%!');
  } catch (err) {
    console.error('ADMIN TEST FAILED:', err);
    process.exitCode = 1;
  } finally {
    setTimeout(() => process.exit(process.exitCode || 0), 300);
  }
})();
