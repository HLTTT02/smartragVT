const assert = require('assert');
const bcrypt = require('bcryptjs');
const { pool } = require('../config/database');
const UserModel = require('../models/user.model');
const UserSettingsModel = require('../models/userSettings.model');
const PasswordResetOtpModel = require('../models/passwordResetOtp.model');
const AdminsModel = require('../models/admins.model');

(async () => {
  let testUserId = null;
  let testAdminId = null;
  const suffix = Date.now();

  try {
    // 1. Test bảng users (models/user.model.js)
    const pwHash = await bcrypt.hash('Test@1234', 10);
    const createdUser = await UserModel.create({
      email: `test_user_${suffix}@smartrag.local`,
      passwordHash: pwHash,
      displayName: 'Học viên Test',
      currentSemester: 'Học kỳ I, 2026 - 2027',
    });
    testUserId = createdUser.id;
    assert.strictEqual(createdUser.display_name, 'Học viên Test');
    assert.strictEqual(createdUser.status, 'ACTIVE');

    const byEmail = await UserModel.findByEmail(createdUser.email);
    assert.strictEqual(byEmail.id, testUserId);

    const updatedUser = await UserModel.updateProfile(testUserId, {
      displayName: 'Học viên Updated',
      phone: '0901234567',
    });
    assert.strictEqual(updatedUser.display_name, 'Học viên Updated');
    assert.strictEqual(updatedUser.phone, '0901234567');

    await UserModel.touchLastLogin(testUserId);
    const lockedUser = await UserModel.updateStatus(testUserId, 'LOCKED');
    assert.strictEqual(lockedUser.status, 'LOCKED');
    console.log('PASS | [BẢNG 1] users (models/user.model.js): create, findByEmail, updateProfile, touchLastLogin, updateStatus');

    // 2. Test bảng user_settings (models/userSettings.model.js)
    const ensured = await UserSettingsModel.ensureForUser(testUserId);
    assert.strictEqual(ensured.weekly_goal_minutes, 480);
    assert.strictEqual(ensured.language, 'vi');
    assert.strictEqual(ensured.theme, 'light');

    const upserted = await UserSettingsModel.upsert(testUserId, {
      weeklyGoalMinutes: 600,
      theme: 'dark',
      language: 'en',
      weeklyEmailReport: true,
    });
    assert.strictEqual(upserted.weekly_goal_minutes, 600);
    assert.strictEqual(upserted.theme, 'dark');
    assert.strictEqual(upserted.language, 'en');
    assert.strictEqual(upserted.weekly_email_report, true);

    const reset = await UserSettingsModel.resetDefaults(testUserId);
    assert.strictEqual(reset.weekly_goal_minutes, 480);
    assert.strictEqual(reset.theme, 'light');
    console.log('PASS | [BẢNG 2] user_settings (models/userSettings.model.js): ensureForUser, upsert, resetDefaults');

    // 3. Test bảng password_reset_otps (models/passwordResetOtp.model.js)
    const otpHash = await bcrypt.hash('123456', 10);
    const otpRow = await PasswordResetOtpModel.create({
      userId: testUserId,
      otpHash,
      expiresInMinutes: 10,
    });
    assert.ok(otpRow.id);

    const activeOtp = await PasswordResetOtpModel.findLatestActiveByUserId(testUserId);
    assert.strictEqual(activeOtp.id, otpRow.id);

    const inc = await PasswordResetOtpModel.incrementAttempts(otpRow.id);
    assert.strictEqual(inc.attempts, 1);

    const used = await PasswordResetOtpModel.markUsed(otpRow.id);
    assert.ok(used.used_at);

    const afterUsed = await PasswordResetOtpModel.findLatestActiveByUserId(testUserId);
    assert.strictEqual(afterUsed, null);
    console.log('PASS | [BẢNG 3] password_reset_otps (models/passwordResetOtp.model.js): create, findLatestActive, incrementAttempts, markUsed');

    // 4. Test bảng admins (models/admins.model.js)
    const a1 = await AdminsModel.findByUsername('admin0001');
    const a2 = await AdminsModel.findByUsername('admin0002');
    assert.ok(a1 && a2, 'admin0001 & admin0002 must exist');

    const createdAdmin = await AdminsModel.create({
      username: `test_adm_${suffix}`,
      email: `test_adm_${suffix}@smartrag.local`,
      passwordHash: pwHash,
      fullName: 'Admin Test',
    });
    testAdminId = createdAdmin.id;
    const lockedAdm = await AdminsModel.updateStatus(testAdminId, 'LOCKED');
    assert.strictEqual(lockedAdm.status, 'LOCKED');
    console.log('PASS | [BẢNG 4] admins (models/admins.model.js): findByUsername, create, updateStatus');

    console.log('\nALL 4 GROUP A MODEL TESTS PASSED 100%!');
  } catch (err) {
    console.error('GROUP A MODEL TEST FAILED:', err);
    process.exitCode = 1;
  } finally {
    if (testUserId) {
      await pool.query('DELETE FROM users WHERE id = $1', [testUserId]).catch(() => {});
    }
    if (testAdminId) {
      await pool.query('DELETE FROM admins WHERE id = $1', [testAdminId]).catch(() => {});
    }
    await pool.end();
  }
})();
