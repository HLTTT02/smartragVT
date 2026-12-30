const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const AdminAccountModel = require('../models/adminAccount.model');
const AdminAuditLogModel = require('../models/adminAuditLog.model');
const {
  UnauthorizedError,
  ForbiddenError,
  BadRequestError,
  NotFoundError,
  ConflictError,
} = require('../core/response/error-response');

const AdminAuthService = {
  async login({ username, password, remember = true }) {
    const admin = await AdminAccountModel.findByUsername(username);
    if (!admin) {
      throw new UnauthorizedError('Thông tin đăng nhập không chính xác');
    }

    // Kiểm tra mật khẩu TRƯỚC khi kiểm tra trạng thái khóa để tránh account enumeration
    const matched = await bcrypt.compare(password, admin.password_hash);
    if (!matched) {
      throw new UnauthorizedError('Thông tin đăng nhập không chính xác');
    }

    if (admin.status !== 'ACTIVE') {
      throw new ForbiddenError('Tài khoản quản trị này hiện đang bị khóa. Vui lòng liên hệ quản trị viên hệ thống.');
    }

    await AdminAccountModel.touchLastLogin(admin.id);

    const expiresIn = remember ? '7d' : '12h';
    const token = jwt.sign(
      { adminId: admin.id, username: admin.username, type: 'admin' },
      config.jwt.secret,
      { expiresIn }
    );

    await AdminAuditLogModel.create({
      adminId: admin.id,
      action: 'ADMIN_LOGIN',
      targetType: 'ADMIN',
      targetId: admin.id,
      detail: { username: admin.username },
    });

    return {
      token,
      maxAgeMs: (remember ? 7 * 24 : 12) * 60 * 60 * 1000,
      admin: {
        id: admin.id,
        username: admin.username,
        email: admin.email,
        fullName: admin.full_name,
        department: admin.department || 'Quản trị hệ thống',
        avatarUrl: admin.avatar_url || null,
        status: admin.status,
        mustChangePassword: Boolean(admin.must_change_password),
      },
    };
  },

  async changeOwnPassword(adminId, { currentPassword, newPassword }) {
    if (!adminId) {
      throw new ForbiddenError('Không xác định được tài khoản quản trị đang đăng nhập');
    }
    const admin = await AdminAccountModel.findByIdWithPassword(adminId);
    if (!admin) throw new NotFoundError('Không tìm thấy tài khoản quản trị');

    const matched = await bcrypt.compare(currentPassword, admin.password_hash);
    if (!matched) {
      throw new BadRequestError('Mật khẩu hiện tại không chính xác');
    }
    if (currentPassword === newPassword) {
      throw new BadRequestError('Mật khẩu mới không được trùng mật khẩu hiện tại');
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    const updated = await AdminAccountModel.updatePassword(admin.id, newHash, {
      mustChangePassword: false,
    });

    await AdminAuditLogModel.create({
      adminId: admin.id,
      action: 'ADMIN_CHANGE_PASSWORD',
      targetType: 'ADMIN',
      targetId: admin.id,
      detail: { username: admin.username, selfService: true },
    });

    return updated;
  },

  async listAdmins(filters) {
    return AdminAccountModel.list(filters);
  },

  async createAdmin(payload, currentAdmin) {
    const existing = await AdminAccountModel.findByUsername(payload.username);
    if (existing) {
      throw new ConflictError(`Tên đăng nhập "${payload.username}" đã tồn tại`);
    }

    const email =
      payload.email && payload.email.trim()
        ? payload.email.trim()
        : `${payload.username.toLowerCase()}@smartrag.local`;

    const passwordHash = await bcrypt.hash(payload.password, 10);
    const created = await AdminAccountModel.create({
      username: payload.username.trim(),
      email,
      passwordHash,
      fullName: payload.fullName.trim(),
      department: payload.department || 'Quản trị hệ thống',
    });

    // Tuyệt đối không ghi mật khẩu vào audit log
    await AdminAuditLogModel.create({
      adminId: currentAdmin?.id || null,
      action: 'CREATE_ADMIN',
      targetType: 'ADMIN',
      targetId: created.id,
      detail: {
        username: created.username,
        fullName: created.full_name,
        department: created.department,
        mustChangePassword: true,
      },
    });

    return created;
  },

  async updateAdminStatus(targetId, status, currentAdmin) {
    if (currentAdmin && Number(currentAdmin.id) === Number(targetId) && status === 'LOCKED') {
      throw new BadRequestError('Bạn không thể tự khóa tài khoản quản trị đang đăng nhập');
    }

    const target = await AdminAccountModel.findById(targetId);
    if (!target) throw new NotFoundError('Không tìm thấy tài khoản quản trị');

    // Chốt chặn bảo mật: không cho khóa tài khoản Admin ACTIVE cuối cùng
    if (status === 'LOCKED' && target.status === 'ACTIVE') {
      const activeCount = await AdminAccountModel.countActive();
      if (activeCount <= 1) {
        throw new BadRequestError('Không thể khóa tài khoản quản trị hoạt động cuối cùng của hệ thống');
      }
    }

    const updated = await AdminAccountModel.updateStatus(targetId, status);

    await AdminAuditLogModel.create({
      adminId: currentAdmin?.id || null,
      action: status === 'LOCKED' ? 'LOCK_ADMIN' : 'UNLOCK_ADMIN',
      targetType: 'ADMIN',
      targetId: updated.id,
      detail: { username: updated.username, prevStatus: target.status, nextStatus: status },
    });

    return updated;
  },

  async resetAdminPassword(targetId, newPassword, currentAdmin) {
    const hash = await bcrypt.hash(newPassword, 10);
    const isSelf = currentAdmin && Number(currentAdmin.id) === Number(targetId);
    const updated = await AdminAccountModel.updatePassword(targetId, hash, {
      mustChangePassword: !isSelf,
    });
    if (!updated) throw new NotFoundError('Không tìm thấy tài khoản quản trị');

    await AdminAuditLogModel.create({
      adminId: currentAdmin?.id || null,
      action: 'RESET_ADMIN_PASSWORD',
      targetType: 'ADMIN',
      targetId: updated.id,
      detail: { username: updated.username, forceChangeOnNextLogin: !isSelf },
    });

    return updated;
  },
};

module.exports = AdminAuthService;
