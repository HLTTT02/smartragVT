const assert = require('assert');
const { spawn } = require('child_process');
const path = require('path');

const PORT = 3474;
const BASE = `http://127.0.0.1:${PORT}`;
const WORKSPACE = path.resolve(__dirname, '..');

async function waitForServer(timeoutMs = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE}/admin/login`);
      if (res.status === 200) return;
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Server did not start in time');
}

(async () => {
  const child = spawn(process.execPath, ['index.js'], {
    cwd: WORKSPACE,
    env: { ...process.env, NODE_ENV: 'development', ADMIN_DEV_MODE: 'false', PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await waitForServer();

    // 1. Public /admin/login & /login/admin
    const loginPage = await fetch(`${BASE}/admin/login`);
    assert.strictEqual(loginPage.status, 200);
    const aliasPage = await fetch(`${BASE}/login/admin`, { redirect: 'manual' });
    assert.strictEqual(aliasPage.status, 302);
    console.log('PASS | /admin/login (200) & /login/admin -> redirect (302)');

    // 2. Unauthenticated access blocked
    const unauthSsr = await fetch(`${BASE}/admin`, { redirect: 'manual' });
    assert.strictEqual(unauthSsr.status, 302);
    assert.strictEqual(unauthSsr.headers.get('location'), '/admin/login');
    const unauthApi = await fetch(`${BASE}/api/admin/overview`);
    assert.strictEqual(unauthApi.status, 401);
    console.log('PASS | Unauthenticated /admin -> 302 /admin/login, /api/admin/overview -> 401');

    // 3. Wrong password -> 401
    const badLogin = await fetch(`${BASE}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin0001', password: 'wrongpassword' }),
    });
    assert.strictEqual(badLogin.status, 401);
    console.log('PASS | Wrong password -> 401');

    // 4. Login admin0001 / 123456
    const okLogin1 = await fetch(`${BASE}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin0001', password: '123456' }),
    });
    assert.strictEqual(okLogin1.status, 200);
    const setCookie = okLogin1.headers.get('set-cookie') || '';
    const match = setCookie.match(/admin_token=([^;]+)/);
    assert.ok(match, 'Expected HttpOnly admin_token cookie');
    const cookieHeader = `admin_token=${match[1]}`;
    const loginData1 = (await okLogin1.json()).data;
    assert.strictEqual(loginData1.admin.username, 'admin0001');
    console.log('PASS | admin0001 login -> 200 + admin_token cookie');

    // 5. Login admin0002 / 123456
    const okLogin2 = await fetch(`${BASE}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin0002', password: '123456' }),
    });
    assert.strictEqual(okLogin2.status, 200);
    console.log('PASS | admin0002 login -> 200');

    // 6. Authenticated Admin SSR & API
    for (const p of ['/admin', '/admin/admins', '/admin/documents', '/admin/configs']) {
      const r = await fetch(`${BASE}${p}`, { headers: { Cookie: cookieHeader } });
      assert.strictEqual(r.status, 200, `${p} expected 200 got ${r.status}`);
    }
    const adminsRes = await fetch(`${BASE}/api/admin/admins`, { headers: { Cookie: cookieHeader } });
    assert.strictEqual(adminsRes.status, 200);
    const adminsList = (await adminsRes.json()).data.items;
    assert.ok(adminsList.some((a) => a.username === 'admin0001'));
    assert.ok(adminsList.some((a) => a.username === 'admin0002'));
    console.log('PASS | Authenticated SSR + GET /api/admin/admins (admin0001 & admin0002 verified)');

    // 7. Self-lock prevented -> 400
    const selfLock = await fetch(`${BASE}/api/admin/admins/${loginData1.admin.id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({ status: 'LOCKED' }),
    });
    assert.strictEqual(selfLock.status, 400);
    console.log('PASS | Self-lock protection -> 400');

    // 8. Audit log recorded real admin_id
    const auditRes = await fetch(`${BASE}/api/admin/audit-logs?action=ADMIN_LOGIN&limit=5`, {
      headers: { Cookie: cookieHeader },
    });
    const auditItems = (await auditRes.json()).data.items;
    assert.ok(auditItems.some((a) => Number(a.admin_id) === Number(loginData1.admin.id) && a.admin_username === 'admin0001'));
    console.log('PASS | Audit log recorded real admin_id & admin_username');

    // 9. Logout clears cookie
    const logoutRes = await fetch(`${BASE}/api/admin/auth/logout`, {
      method: 'POST',
      headers: { Cookie: cookieHeader },
    });
    assert.strictEqual(logoutRes.status, 200);
    console.log('PASS | POST /api/admin/auth/logout -> 200');

    console.log('\nALL ADMIN AUTH TESTS PASSED 100%!');
  } catch (err) {
    console.error('ADMIN AUTH TEST FAILED:', err);
    process.exitCode = 1;
  } finally {
    child.kill();
    setTimeout(() => process.exit(process.exitCode || 0), 300);
  }
})();
