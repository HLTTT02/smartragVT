const express = require('express');
const { authenticate } = require('../../middlewares/auth.middleware');
const validate = require('../../middlewares/validate.middleware');
const SupportApiController = require('../../controllers/api/support.controller');
const {
  createMyTicketSchema,
  listMyTicketsQuerySchema,
  ticketIdParamSchema,
} = require('../../validates/support.validate');

const router = express.Router();

// Toàn bộ API hỗ trợ phía học viên bắt buộc lấy user_id từ JWT
router.use(authenticate);

router.post('/tickets', validate(createMyTicketSchema, 'body'), SupportApiController.createTicket);
router.get('/tickets', validate(listMyTicketsQuerySchema, 'query'), SupportApiController.listMyTickets);
router.get('/tickets/:id', validate(ticketIdParamSchema, 'params'), SupportApiController.getMyTicketDetail);

module.exports = router;
