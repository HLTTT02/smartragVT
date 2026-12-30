const SupportService = require('../../services/support.service');
const asyncHandler = require('../../helpers/asyncHandler');
const { sendSuccess } = require('../../core/response/api-response');

const SupportApiController = {
  createTicket: asyncHandler(async (req, res) => {
    const ticket = await SupportService.createTicket(req.user.id, req.body);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Đã gửi yêu cầu hỗ trợ thành công',
      data: ticket,
    });
  }),

  listMyTickets: asyncHandler(async (req, res) => {
    const data = await SupportService.listMyTickets(req.user.id, req.query);
    return sendSuccess(res, {
      message: 'Đã tải danh sách phiếu hỗ trợ',
      data,
    });
  }),

  getMyTicketDetail: asyncHandler(async (req, res) => {
    const ticket = await SupportService.getMyTicketDetail(req.user.id, Number(req.params.id));
    return sendSuccess(res, {
      message: 'Đã tải chi tiết phiếu hỗ trợ',
      data: ticket,
    });
  }),
};

module.exports = SupportApiController;
