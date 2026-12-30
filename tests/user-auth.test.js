const assert = require('assert');
const { spawn } = require('child_process');
const path = require('path');
const { pool } = require('../config/database');
const { hashPassword } = require('../helpers/password.helper');

const PORT = 3475;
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

(async () => {
  const child = spawn(process.execPath, ['index.js'], {
    cwd: WORKSPACE,
    env: { ...process.env, NODE_ENV: 'development', PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const testEmail = `e2e_user_${Date.now()}@smartrag.local`;
  let createdUserId = null;

  try {
    await waitForServer();

    // 1. SSR 3 trang Auth
    for (const p of ['/login', '/register', '/forgot-password']) {
      const r = await fetch(`${BASE}${p}`);
      assert.strictEqual(r.status, 200, `SSR ${p} expected 200 got ${r.status}`);
    }
    console.log('PASS | SSR /login, /register, /forgot-password -> HTTP 200');

    // 2. LOGUP (Register) + kiểm tra trùng email (409) + kiểm tra user_settings tự tạo
    const regRes = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'Nguyễn Minh Anh',
        email: testEmail,
        password: 'OldPassword123',
        currentSemester: 'Học kỳ I, 2026 - 2027',
      }),
    });
    assert.strictEqual(regRes.status, 201);
    const regJson = await regRes.json();
    createdUserId = regJson.data.user.id;
    assert.strictEqual(regJson.data.user.display_name, 'Nguyễn Minh Anh');
    assert.ok(regJson.data.token);

    const dupRes = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'Trùng', email: testEmail, password: 'OldPassword123' }),
    });
    assert.strictEqual(dupRes.status, 409);

    const settingsCheck = await pool.query('SELECT * FROM user_settings WHERE user_id = $1', [createdUserId]);
    assert.strictEqual(settingsCheck.rows.length, 1);
    console.log('PASS | LOGUP (/api/auth/register): 201 + duplicate 409 + user_settings auto-created');

    // 3. LOGIN (sai mật khẩu -> 401, đúng mật khẩu -> 200 + cookie + /api/auth/me)
    const badLogin = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, password: 'WrongPassword' }),
    });
    assert.strictEqual(badLogin.status, 401);

    const okLogin = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, password: 'OldPassword123' }),
    });
    assert.strictEqual(okLogin.status, 200);
    const setCookie = okLogin.headers.get('set-cookie') || '';
    const tokenMatch = setCookie.match(/token=([^;]+)/);
    assert.ok(tokenMatch, 'Expected HttpOnly token cookie');
    const cookieHeader = `token=${tokenMatch[1]}`;

    const meRes = await fetch(`${BASE}/api/auth/me`, { headers: { Cookie: cookieHeader } });
    assert.strictEqual(meRes.status, 200);
    const meJson = await meRes.json();
    assert.strictEqual(meJson.data.email, testEmail);

    // Kiểm tra header/sidebar trang /dashboard hiển thị đúng Tên & Học kỳ của user vừa đăng nhập
    const dashRes = await fetch(`${BASE}/dashboard`, { headers: { Cookie: cookieHeader } });
    const dashHtml = await dashRes.text();
    assert.strictEqual(dashRes.status, 200);
    assert.ok(dashHtml.includes('Chào, Nguyễn Minh Anh'), 'Header must show logged-in user display_name');
    assert.ok(dashHtml.includes('Học kỳ I, 2026 - 2027'), 'Header must show logged-in user current_semester');
    console.log('PASS | LOGIN (/api/auth/login): wrong pw 401, valid 200 + cookie + /api/auth/me 200 + Dashboard header shows user name & semester');

    // 4. LẤY LẠI MẬT KHẨU (Forgot Password -> Wrong OTP -> Verify OTP -> Reset -> Login New PW -> Reuse OTP blocked)
    const forgotRes = await fetch(`${BASE}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail }),
    });
    assert.strictEqual(forgotRes.status, 200);
    const forgotJson = await forgotRes.json();
    assert.strictEqual(forgotJson.data.email, testEmail);
    assert.ok(forgotJson.data.expiresAt, 'Expected expiresAt in forgot-password response');

    // API không lộ devOtp ra response (bảo mật); test xác minh bản ghi OTP đã tạo trong DB và đặt mã kiểm thử đã băm
    const otpRowRes = await pool.query(
      `SELECT o.id FROM password_reset_otps o
       JOIN users u ON u.id = o.user_id
       WHERE u.email = $1 AND o.used_at IS NULL
       ORDER BY o.id DESC LIMIT 1`,
      [testEmail]
    );
    assert.strictEqual(otpRowRes.rows.length, 1, 'Expected active OTP record in password_reset_otps');
    const devOtp = '654321';
    const testOtpHash = await hashPassword(devOtp);
    await pool.query('UPDATE password_reset_otps SET otp_hash = $1 WHERE id = $2', [
      testOtpHash,
      otpRowRes.rows[0].id,
    ]);

    const wrongOtpRes = await fetch(`${BASE}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, otp: devOtp === '000000' ? '111111' : '000000' }),
    });
    assert.strictEqual(wrongOtpRes.status, 400);

    const verifyRes = await fetch(`${BASE}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, otp: devOtp }),
    });
    assert.strictEqual(verifyRes.status, 200);

    const resetRes = await fetch(`${BASE}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, otp: devOtp, newPassword: 'NewPassword456' }),
    });
    assert.strictEqual(resetRes.status, 200);

    // Dùng lại OTP cũ -> phải bị từ chối (400)
    const reuseOtpRes = await fetch(`${BASE}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, otp: devOtp, newPassword: 'AnotherPassword789' }),
    });
    assert.strictEqual(reuseOtpRes.status, 400);

    // Mật khẩu cũ -> 401, mật khẩu mới -> 200
    const oldPwLogin = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, password: 'OldPassword123' }),
    });
    assert.strictEqual(oldPwLogin.status, 401);

    const newPwLogin = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail, password: 'NewPassword456' }),
    });
    assert.strictEqual(newPwLogin.status, 200);
    console.log('PASS | FORGOT PASSWORD: OTP generated -> wrong OTP 400 -> verify 200 -> reset 200 -> reuse blocked 400 -> new pw login 200');

    // 5. LOGOUT
    const logoutRes = await fetch(`${BASE}/api/auth/logout`, { method: 'POST', headers: { Cookie: cookieHeader } });
    assert.strictEqual(logoutRes.status, 200);
    console.log('PASS | LOGOUT (/api/auth/logout) -> 200');

    console.log('\nALL USER AUTH E2E TESTS (LOGUP, LOGIN, FORGOT PASSWORD) PASSED 100%!');
  } catch (err) {
    console.error('USER AUTH E2E TEST FAILED:', err);
    process.exitCode = 1;
  } finally {
    if (createdUserId) {
      await pool.query('DELETE FROM users WHERE id = $1', [createdUserId]).catch(() => {});
    }
    await pool.end();
    child.kill();
    setTimeout(() => process.exit(process.exitCode || 0), 300);
  }
})();
