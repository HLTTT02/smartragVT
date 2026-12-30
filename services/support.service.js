const SupportTicketModel = require('../models/supportTicket.model');
const { NotFoundError } = require('../core/response/error-response');

const SupportService = {
  async createTicket(userId, { category, subject, description }) {
    const ticket = await SupportTicketModel.create({
      userId,
      category: category || 'OTHER',
      subject,
      description,
    });
    // Không trả về user_id hay handled_by dư thừa
    return {
      id: ticket.id,
      category: ticket.category,
      subject: ticket.subject,
      description: ticket.description,
      status: ticket.status,
      admin_reply: ticket.admin_reply,
      created_at: ticket.created_at,
      resolved_at: ticket.resolved_at,
    };
  },

  async listMyTickets(userId, { status, page, limit }) {
    return SupportTicketModel.listByUser(userId, {
      status: status || undefined,
      page: Number(page) || 1,
      limit: Number(limit) || 6,
    });
  },

  async getMyTicketDetail(userId, ticketId) {
    const ticket = await SupportTicketModel.findByIdForUser(ticketId, userId);
    if (!ticket) {
      throw new NotFoundError('Không tìm thấy phiếu hỗ trợ');
    }
    return ticket;
  },
};

module.exports = SupportService;
