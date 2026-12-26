const RagService = require('../../services/rag.service');
const asyncHandler = require('../../helpers/asyncHandler');
const { sendSuccess } = require('../../core/response/api-response');
const HTTP_STATUS = require('../../core/constants/httpStatus');

const RagController = {
  listSessions: asyncHandler(async (req, res) => {
    const sessions = await RagService.listSessions(req.params.subjectId, req.user);
    return sendSuccess(res, { data: sessions });
  }),

  createSession: asyncHandler(async (req, res) => {
    const session = await RagService.createSession(req.params.subjectId, req.user, req.body.title);
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.CREATED,
      data: session,
    });
  }),

  getMessages: asyncHandler(async (req, res) => {
    const data = await RagService.getSessionMessages(req.params.sessionId, req.user);
    return sendSuccess(res, { data });
  }),

  askStream: async (req, res, next) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (event, payload) => {
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      await RagService.streamAnswer({
        subjectId: req.params.subjectId,
        sessionId: req.body.sessionId || null,
        question: req.body.question,
        user: req.user,
        onEvent: writeEvent,
      });
      res.end();
    } catch (err) {
      writeEvent('error', { message: err.message || 'Streaming failed' });
      res.end();
    }
  },
};

module.exports = RagController;
