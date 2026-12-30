const express = require('express');
const RagController = require('../../controllers/api/rag.controller');
const { authenticate } = require('../../middlewares/auth.middleware');
const { aiRateLimiter } = require('../../middlewares/rateLimit.middleware');
const validate = require('../../middlewares/validate.middleware');
const { createSessionSchema, askSchema } = require('../../validates/rag.validate');

const router = express.Router();

router.use(authenticate);
router.get('/subject/:subjectId/sessions', RagController.listSessions);
router.post('/subject/:subjectId/sessions', validate(createSessionSchema), RagController.createSession);
router.get('/sessions/:sessionId/messages', RagController.getMessages);
router.post('/subject/:subjectId/ask', aiRateLimiter, validate(askSchema), RagController.askStream);

module.exports = router;
