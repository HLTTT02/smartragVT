const bcrypt = require('bcryptjs');
const config = require('../config');
const AdminModel = require('../models/admin.model');
const AdminAuditLogModel = require('../models/adminAuditLog.model');
const AiUsageLogModel = require('../models/aiUsageLog.model');
const SupportTicketModel = require('../models/supportTicket.model');
const SettingsModel = require('../models/settings.model');
const UserModel = require('../models/user.model');
const DocumentService = require('./document.service');
const { NotFoundError, BadRequestError } = require('../core/response/error-response');

function maskSecret(val) {
  const s = String(val || '').trim();
  if (!s) return 'Chưa cấu hình';
  if (s.length <= 4) return '****';
  return `****${s.slice(-4)}`;
}

const EDITABLE_CONFIG_KEYS = new Set([
  'max_file_size_mb',
  'max_docs_per_user',
  'rag_chunk_size',
  'rag_chunk_overlap',
  'rag_top_k',
  'rag_embedding_model',
  'rag_embedding_dimensions',
  'default_llm_model',
  'ai_usage_retention_days',
  'rag_max_context_chars',
  'flashcard_daily_new_limit',
  'flashcard_daily_review_limit',
  'flashcard_daily_goal',
  'flashcard_leech_threshold',
  'flashcard_mastered_interval_days',
]);

const AdminService = {
  async getOverview() {
    const [stats, recentAudit] = await Promise.all([
      AdminModel.getOverviewStats(),
      AdminAuditLogModel.list({ page: 1, limit: 6 }),
    ]);
    return {
      ...stats,
      recentAudit: recentAudit.items,
    };
  },

  async getConfigs() {
    const rows = await SettingsModel.listAll();
    const filtered = rows.filter((r) => EDITABLE_CONFIG_KEYS.has(r.key));
    return {
      configs: filtered,
      secretsStatus: {
        aiProvider: config.ai.provider,
        geminiApiKey: maskSecret(config.ai.gemini.apiKey),
        openaiApiKey: maskSecret(config.ai.openai.apiKey),
        cloudinaryConfigured: Boolean(config.cloudinary.cloudName && config.cloudinary.apiKey),
      },
    };
  },

  async updateConfigs(updates, admin) {
    const entries = Object.entries(updates || {}).filter(([k]) => EDITABLE_CONFIG_KEYS.has(k));
    if (!entries.length) {
      throw new BadRequestError('Không có khóa cấu hình hợp lệ nào để cập nhật');
    }

    // Khóa an toàn rag_embedding_dimensions = 768 khớp cột vector(768)
    const dimPair = entries.find(([k]) => k === 'rag_embedding_dimensions');
    if (dimPair && Number(dimPair[1]) !== 768) {
      throw new BadRequestError(
        'rag_embedding_dimensions bị khóa cố định 768 để khớp với cột document_chunks.embedding vector(768)'
      );
    }

    // Validate rag_chunk_overlap < rag_chunk_size
    const currentRows = await SettingsModel.listAll();
    const currentMap = Object.fromEntries(currentRows.map((r) => [r.key, r.value]));
    const nextChunkSize = Number(
      updates.rag_chunk_size !== undefined ? updates.rag_chunk_size : currentMap.rag_chunk_size || 800
    );
    const nextChunkOverlap = Number(
      updates.rag_chunk_overlap !== undefined ? updates.rag_chunk_overlap : currentMap.rag_chunk_overlap || 100
    );
    if (nextChunkOverlap >= nextChunkSize) {
      throw new BadRequestError(
        `rag_chunk_overlap (${nextChunkOverlap}) phải nhỏ hơn rag_chunk_size (${nextChunkSize})`
      );
    }

    const pairs = entries.map(([key, value]) => ({
      key,
      value: String(value),
    }));

    await SettingsModel.upsertMany(pairs, admin?.id || null);

    // Ghi audit log với admin_id thật + giá trị trước/sau
    await AdminAuditLogModel.create({
      adminId: admin?.id || null,
      action: 'UPDATE_CONFIG',
      targetType: 'SYSTEM_CONFIG',
      targetId: pairs.map((p) => p.key).join(','),
      detail: {
        actor: admin?.username || admin?.name || 'ADMIN',
        changes: pairs.map((p) => ({
          key: p.key,
          from: currentMap[p.key] ?? null,
          to: p.value,
        })),
      },
    });

    const warnings = [];
    const reindexSensitive = ['rag_embedding_model', 'rag_chunk_size', 'rag_chunk_overlap'];
    if (pairs.some((p) => reindexSensitive.includes(p.key))) {
      warnings.push(
        'Lưu ý: Thay đổi mô hình embedding hoặc tham số chunk chỉ áp dụng cho tài liệu mới; tài liệu đã lập chỉ mục trước đó có thể cần re-index để đồng bộ.'
      );
    }

    const result = await this.getConfigs();
    return { ...result, warnings };
  },

  async listAiLogs(filters) {
    return AiUsageLogModel.list(filters);
  },

  async listDocuments(filters) {
    return AdminModel.listDocuments(filters);
  },

  async getDocumentDetail(id) {
    const doc = await AdminModel.getDocumentDetail(id);
    if (!doc) throw new NotFoundError('Không tìm thấy tài liệu');
    return doc;
  },

  async reindexDocument(id, admin) {
    const doc = await AdminModel.getDocumentDetail(id);
    if (!doc) throw new NotFoundError('Không tìm thấy tài liệu');
    if (doc.deleted_at) {
      throw new BadRequestError('Không thể re-index tài liệu đang ở thùng rác. Hãy khôi phục trước.');
    }

    // Gọi lại luồng rebuild/re-index có sẵn
    let rebuildResult = null;
    if (typeof DocumentService.rebuildWithAI === 'function') {
      rebuildResult = await DocumentService.rebuildWithAI(id);
    }

    await AdminAuditLogModel.create({
      adminId: admin?.id || null,
      action: 'REINDEX_DOCUMENT',
      targetType: 'DOCUMENT',
      targetId: id,
      detail: {
        actor: admin?.username || admin?.name || 'ADMIN',
        title: doc.title,
      },
    });

    return {
      documentId: id,
      title: doc.title,
      status: rebuildResult?.processing_status || 'INDEXED',
    };
  },

  async softDeleteDocument(id, admin) {
    const deleted = await AdminModel.softDeleteDocument(id);
    if (!deleted) {
      throw new NotFoundError('Tài liệu không tồn tại hoặc đã được xóa mềm trước đó');
    }

    await AdminAuditLogModel.create({
      adminId: admin?.id || null,
      action: 'SOFT_DELETE_DOCUMENT',
      targetType: 'DOCUMENT',
      targetId: id,
      detail: {
        actor: admin?.username || admin?.name || 'ADMIN',
        title: deleted.title,
      },
    });

    return deleted;
  },

  async restoreDocument(id, admin) {
    const restored = await AdminModel.restoreDocument(id);
    if (!restored) {
      throw new NotFoundError('Tài liệu không tồn tại hoặc chưa bị xóa mềm');
    }

    await AdminAuditLogModel.create({
      adminId: admin?.id || null,
      action: 'RESTORE_DOCUMENT',
      targetType: 'DOCUMENT',
      targetId: id,
      detail: {
        actor: admin?.username || admin?.name || 'ADMIN',
        title: restored.title,
      },
    });

    return restored;
  },

  async listTickets(filters) {
    return SupportTicketModel.list(filters);
  },

  async updateTicket(id, payload, admin) {
    const existing = await SupportTicketModel.findById(id);
    if (!existing) throw new NotFoundError('Không tìm thấy phiếu hỗ trợ');

    const updated = await SupportTicketModel.update(id, {
      ...payload,
      handledBy: admin?.id || null,
    });

    await AdminAuditLogModel.create({
      adminId: admin?.id || null,
      action: 'UPDATE_SUPPORT_TICKET',
      targetType: 'SUPPORT_TICKET',
      targetId: id,
      detail: {
        actor: admin?.username || admin?.name || 'ADMIN',
        prevStatus: existing.status,
        nextStatus: updated.status,
        hasReply: Boolean(updated.admin_reply),
      },
    });

    return updated;
  },

  async listAuditLogs(filters) {
    return AdminAuditLogModel.list(filters);
  },

  async getSystemAnalytics(days) {
    return AdminModel.getSystemAnalytics(days);
  },

  async listUsers(filters) {
    return UserModel.listWithStats(filters);
  },

  async updateUserStatus(id, status, admin) {
    const existing = await UserModel.findById(id);
    if (!existing) throw new NotFoundError('Không tìm thấy tài khoản học viên');

    const updated = await UserModel.updateStatus(id, status);
    await AdminAuditLogModel.create({
      adminId: admin?.id || null,
      action: status === 'LOCKED' ? 'LOCK_USER' : 'UNLOCK_USER',
      targetType: 'USER',
      targetId: id,
      detail: {
        actor: admin?.username || admin?.name || 'ADMIN',
        email: existing.email,
        prevStatus: existing.status,
        nextStatus: status,
      },
    });
    return updated;
  },

  async resetUserPassword(id, newPassword, admin) {
    const existing = await UserModel.findById(id);
    if (!existing) throw new NotFoundError('Không tìm thấy tài khoản học viên');

    const passwordHash = await bcrypt.hash(String(newPassword), 10);
    const updated = await UserModel.updatePassword(id, passwordHash);

    await AdminAuditLogModel.create({
      adminId: admin?.id || null,
      action: 'RESET_USER_PASSWORD',
      targetType: 'USER',
      targetId: id,
      detail: {
        actor: admin?.username || admin?.name || 'ADMIN',
        email: existing.email,
      },
    });
    return updated;
  },

  async softDeleteUser(id, admin) {
    const existing = await UserModel.findById(id);
    if (!existing) throw new NotFoundError('Không tìm thấy tài khoản học viên');

    const deleted = await UserModel.softDelete(id);
    await AdminAuditLogModel.create({
      adminId: admin?.id || null,
      action: 'SOFT_DELETE_USER',
      targetType: 'USER',
      targetId: id,
      detail: {
        actor: admin?.username || admin?.name || 'ADMIN',
        email: existing.email,
        displayName: existing.display_name,
      },
    });
    return deleted;
  },
};

module.exports = AdminService;
