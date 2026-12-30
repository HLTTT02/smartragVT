const crypto = require('crypto');
const UserModel = require('../models/user.model');
const UserSettingsModel = require('../models/userSettings.model');
const PasswordResetOtpModel = require('../models/passwordResetOtp.model');
const MailService = require('./mail.service');
const { hashPassword, comparePassword } = require('../helpers/password.helper');
const { signToken } = require('../helpers/jwt.helper');
const config = require('../config');
const {
  ConflictError,
  UnauthorizedError,
  ForbiddenError,
  BadRequestError,
  NotFoundError,
} = require('../core/response/error-response');

const MAX_OTP_ATTEMPTS = 5;

function toPublicUser(u) {
  return {
    id: u.id,
    email: u.email,
    display_name: u.display_name,
    account_type: u.account_type,
    phone: u.phone,
    avatar_url: u.avatar_url,
    status: u.status,
    current_semester: u.current_semester,
    last_login_at: u.last_login_at,
    created_at: u.created_at,
  };
}

const AuthService = {
  async register({ displayName, fullName, email, password, currentSemester, semester }) {
    const resolvedName = String(displayName || fullName || '').trim();
    const existing = await UserModel.findByEmail(email);
    if (existing) {
      throw new ConflictError('Email này đã được đăng ký');
    }

    const passwordHash = await hashPassword(password);
    const user = await UserModel.create({
      displayName: resolvedName,
      email,
      passwordHash,
      currentSemester: (currentSemester || semester || '').trim() || null,
    });

    await UserSettingsModel.ensureForUser(user.id);

    const token = signToken({ id: user.id, email: user.email, type: 'user' });
    return { user: toPublicUser(user), token };
  },

  async login({ email, password }) {
    const userRecord = await UserModel.findByEmail(email);
    if (!userRecord) {
      throw new UnauthorizedError('Email hoặc mật khẩu không đúng');
    }

    if (userRecord.status !== 'ACTIVE') {
      throw new ForbiddenError('Tài khoản của bạn đang bị khóa');
    }

    const valid = await comparePassword(password, userRecord.password_hash);
    if (!valid) {
      throw new UnauthorizedError('Email hoặc mật khẩu không đúng');
    }

    await UserModel.touchLastLogin(userRecord.id);
    const token = signToken({ id: userRecord.id, email: userRecord.email, type: 'user' });
    return { user: toPublicUser(userRecord), token };
  },

  async getProfile(userId) {
    const user = await UserModel.findById(userId);
    if (!user) {
      throw new NotFoundError('Không tìm thấy tài khoản');
    }
    return toPublicUser(user);
  },

  async updateProfile(userId, { displayName, phone, currentSemester, avatarUrl }) {
    const updated = await UserModel.updateProfile(userId, {
      displayName,
      phone: phone !== undefined ? String(phone || '').trim() || null : undefined,
      currentSemester:
        currentSemester !== undefined ? String(currentSemester || '').trim() || null : undefined,
      avatarUrl: avatarUrl !== undefined ? String(avatarUrl || '').trim() || null : undefined,
    });
    if (!updated) {
      throw new NotFoundError('Không tìm thấy tài khoản');
    }
    return toPublicUser(updated);
  },

  async requestPasswordReset(email) {
    const user = await UserModel.findByEmail(email);
    if (!user) {
      throw new NotFoundError('Không tìm thấy tài khoản với email này');
    }
    if (user.status !== 'ACTIVE') {
      throw new ForbiddenError('Tài khoản đang bị khóa, không thể đặt lại mật khẩu');
    }

    // Vô hiệu hóa các OTP cũ chưa dùng của user này
    await PasswordResetOtpModel.invalidateAllForUser(user.id);

    // Sinh mã OTP 6 chữ số ngẫu nhiên an toàn & băm bcrypt
    const rawOtp = String(crypto.randomInt(100000, 1000000));
    const otpHash = await hashPassword(rawOtp);
    const record = await PasswordResetOtpModel.create({
      userId: user.id,
      otpHash,
      expiresInMinutes: 10,
    });

    // Gửi email OTP thật qua SMTP (Nodemailer); nếu gửi lỗi thì hủy OTP vừa tạo
    try {
      await MailService.sendPasswordResetOtp({
        to: user.email,
        displayName: user.display_name,
        otp: rawOtp,
        expiresInMinutes: 10,
      });
    } catch (err) {
      await PasswordResetOtpModel.markUsed(record.id);
      throw err;
    }

    return {
      email: user.email,
      expiresAt: record.expires_at,
    };
  },

  async verifyPasswordResetOtp({ email, otp }) {
    const user = await UserModel.findByEmail(email);
    if (!user) {
      throw new BadRequestError('Mã OTP không hợp lệ hoặc đã hết hạn');
    }

    const record = await PasswordResetOtpModel.findLatestActiveByUserId(user.id);
    if (!record) {
      throw new BadRequestError('Mã OTP không hợp lệ hoặc đã hết hạn');
    }

    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      await PasswordResetOtpModel.markUsed(record.id);
      throw new BadRequestError('Bạn đã nhập sai OTP quá 5 lần. Vui lòng yêu cầu mã mới.');
    }

    const matched = await comparePassword(String(otp).trim(), record.otp_hash);
    if (!matched) {
      const inc = await PasswordResetOtpModel.incrementAttempts(record.id);
      const remaining = Math.max(0, MAX_OTP_ATTEMPTS - (inc?.attempts || record.attempts + 1));
      throw new BadRequestError(
        remaining > 0
          ? `Mã OTP không đúng. Bạn còn ${remaining} lần thử.`
          : 'Bạn đã nhập sai OTP quá 5 lần. Vui lòng yêu cầu mã mới.'
      );
    }

    return { valid: true, email: user.email };
  },

  async resetPassword({ email, otp, newPassword }) {
    const user = await UserModel.findByEmail(email);
    if (!user) {
      throw new BadRequestError('Mã OTP không hợp lệ hoặc đã hết hạn');
    }

    const record = await PasswordResetOtpModel.findLatestActiveByUserId(user.id);
    if (!record) {
      throw new BadRequestError('Mã OTP không hợp lệ hoặc đã hết hạn');
    }

    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      await PasswordResetOtpModel.markUsed(record.id);
      throw new BadRequestError('Mã OTP đã bị khóa do nhập sai quá nhiều lần.');
    }

    const matched = await comparePassword(String(otp).trim(), record.otp_hash);
    if (!matched) {
      await PasswordResetOtpModel.incrementAttempts(record.id);
      throw new BadRequestError('Mã OTP không đúng');
    }

    const newHash = await hashPassword(newPassword);
    await UserModel.updatePassword(user.id, newHash);
    await PasswordResetOtpModel.markUsed(record.id);

    return { email: user.email };
  },
};

module.exports = AuthService;
