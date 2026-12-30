const AdminService = require('../../services/admin.service');
const SupportTicketModel = require('../../models/supportTicket.model');
const asyncHandler = require('../../helpers/asyncHandler');
const { sendSuccess } = require('../../core/response/api-response');

const AdminApiController = {
  overview: asyncHandler(async (req, res) => {
    const data = await AdminService.getOverview();
    return sendSuccess(res, { message: 'Admin overview loaded', data });
  }),

  getConfigs: asyncHandler(async (req, res) => {
    const data = await AdminService.getConfigs();
    return sendSuccess(res, { message: 'System configs loaded', data });
  }),

  updateConfigs: asyncHandler(async (req, res) => {
    const data = await AdminService.updateConfigs(req.body, req.admin);
    return sendSuccess(res, { message: 'Đã cập nhật cấu hình hệ thống', data });
  }),

  listAiLogs: asyncHandler(async (req, res) => {
    const data = await AdminService.listAiLogs({
      actionType: req.query.actionType || undefined,
      modelName: req.query.modelName || undefined,
      status: req.query.status || undefined,
      fromDate: req.query.fromDate || undefined,
      toDate: req.query.toDate || undefined,
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 25,
    });
    return sendSuccess(res, { message: 'AI usage logs loaded', data });
  }),

  listDocuments: asyncHandler(async (req, res) => {
    const data = await AdminService.listDocuments({
      status: req.query.status || undefined,
      docType: req.query.docType || undefined,
      fromDate: req.query.fromDate || undefined,
      toDate: req.query.toDate || undefined,
      includeDeleted: req.query.includeDeleted === true || req.query.includeDeleted === 'true',
      q: req.query.q || undefined,
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 20,
    });
    return sendSuccess(res, { message: 'Admin documents loaded', data });
  }),

  getDocumentDetail: asyncHandler(async (req, res) => {
    const data = await AdminService.getDocumentDetail(Number(req.params.id));
    return sendSuccess(res, { message: 'Document detail loaded', data });
  }),

  reindexDocument: asyncHandler(async (req, res) => {
    const data = await AdminService.reindexDocument(Number(req.params.id), req.admin);
    return sendSuccess(res, { message: 'Đã chạy lại lập chỉ mục RAG cho tài liệu', data });
  }),

  softDeleteDocument: asyncHandler(async (req, res) => {
    const data = await AdminService.softDeleteDocument(Number(req.params.id), req.admin);
    return sendSuccess(res, { message: 'Đã xóa mềm tài liệu (có thể khôi phục)', data });
  }),

  restoreDocument: asyncHandler(async (req, res) => {
    const data = await AdminService.restoreDocument(Number(req.params.id), req.admin);
    return sendSuccess(res, { message: 'Đã khôi phục tài liệu', data });
  }),

  listTickets: asyncHandler(async (req, res) => {
    const data = await AdminService.listTickets({
      status: req.query.status || undefined,
      category: req.query.category || undefined,
      fromDate: req.query.fromDate || undefined,
      toDate: req.query.toDate || undefined,
      q: req.query.q || undefined,
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 20,
    });
    return sendSuccess(res, { message: 'Support tickets loaded', data });
  }),

  updateTicket: asyncHandler(async (req, res) => {
    const data = await AdminService.updateTicket(Number(req.params.id), req.body, req.admin);
    return sendSuccess(res, { message: 'Đã cập nhật phiếu hỗ trợ', data });
  }),

  listAuditLogs: asyncHandler(async (req, res) => {
    const data = await AdminService.listAuditLogs({
      adminId: req.query.adminId || undefined,
      action: req.query.action || undefined,
      targetType: req.query.targetType || undefined,
      fromDate: req.query.fromDate || undefined,
      toDate: req.query.toDate || undefined,
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 25,
    });
    return sendSuccess(res, { message: 'Admin audit logs loaded', data });
  }),

  analytics: asyncHandler(async (req, res) => {
    const data = await AdminService.getSystemAnalytics(Number(req.query.days) || 30);
    return sendSuccess(res, { message: 'System analytics loaded', data });
  }),

  listUsers: asyncHandler(async (req, res) => {
    const data = await AdminService.listUsers({
      q: req.query.q || undefined,
      status: req.query.status || undefined,
      deleted: req.query.deleted || 'exclude',
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 20,
    });
    return sendSuccess(res, { message: 'Users list loaded', data });
  }),

  updateUserStatus: asyncHandler(async (req, res) => {
    const data = await AdminService.updateUserStatus(Number(req.params.id), req.body.status, req.admin);
    return sendSuccess(res, { message: 'Đã cập nhật trạng thái tài khoản học viên', data });
  }),

  resetUserPassword: asyncHandler(async (req, res) => {
    const data = await AdminService.resetUserPassword(Number(req.params.id), req.body.newPassword, req.admin);
    return sendSuccess(res, { message: 'Đã đặt lại mật khẩu học viên', data });
  }),

  softDeleteUser: asyncHandler(async (req, res) => {
    const data = await AdminService.softDeleteUser(Number(req.params.id), req.admin);
    return sendSuccess(res, { message: 'Đã xóa mềm tài khoản học viên', data });
  }),

  // Hook phía học viên: tạo phiếu hỗ trợ từ trang /support
  createPublicSupportTicket: asyncHandler(async (req, res) => {
    const ticket = await SupportTicketModel.create({
      userId: req.user?.id || null,
      category: req.body.category || 'OTHER',
      subject: req.body.subject,
      description: req.body.description,
    });
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Đã gửi yêu cầu hỗ trợ thành công',
      data: ticket,
    });
  }),
};

module.exports = AdminApiController;
