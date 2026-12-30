const test = require('node:test');
const assert = require('node:assert/strict');

const QuizService = require('../services/quiz.service');
const DocumentModel = require('../models/document.model');
const ChunkModel = require('../models/chunk.model');
const AIService = require('../services/ai.service');
const UserModel = require('../models/user.model');
const { signToken } = require('../helpers/jwt.helper');
const { authenticate, optionalAuth } = require('../middlewares/auth.middleware');
const { requireAdminAuth } = require('../middlewares/admin-auth.middleware');
const { submitQuizSchema } = require('../validates/quiz.validate');
const quizRouter = require('../routes/api/quiz.route');

test('RED #1: QuizService.generate forwards userId to createWithQuestions', async () => {
  const origDocFind = DocumentModel.findById;
  const origChunkSample = ChunkModel.sampleBySubject;
  const origGenerateJson = AIService.generateJSON;
  const origCreateWithQuestions = QuizService.createWithQuestions;

  let capturedPayload = null;
  DocumentModel.findById = async () => ({
    id: 10,
    subject_id: 5,
    chapter_id: null,
    title: 'Sample Doc',
    content_text: 'Sample content',
  });
  ChunkModel.sampleBySubject = async () => [{ page_number: 1, content: 'Chunk text' }];
  AIService.generateJSON = async () => ({
    title: 'AI Quiz',
    questions: [
      {
        questionText: '2 + 2 = ?',
        options: { A: '3', B: '4', C: '5', D: '6' },
        correctOption: 'B',
        explanation: 'Basic arithmetic',
        sourcePage: 1,
      },
    ],
  });
  QuizService.createWithQuestions = async (payload) => {
    capturedPayload = payload;
    return { id: 99, ...payload };
  };

  try {
    await QuizService.generate({ userId: 42, documentId: 10, count: 1 });
    assert.equal(capturedPayload.userId, 42);
  } finally {
    DocumentModel.findById = origDocFind;
    ChunkModel.sampleBySubject = origChunkSample;
    AIService.generateJSON = origGenerateJson;
    QuizService.createWithQuestions = origCreateWithQuestions;
  }
});

test('RED #2: authenticate rejects locked/suspended user even with valid JWT', async () => {
  const origFindById = UserModel.findById;
  UserModel.findById = async () => ({
    id: 7,
    email: 'locked@example.com',
    status: 'LOCKED',
  });

  try {
    const token = signToken({ id: 7, email: 'locked@example.com', type: 'user' });
    const req = { headers: { authorization: `Bearer ${token}` }, cookies: {} };
    const res = { locals: {} };
    let capturedErr = null;

    await new Promise((resolve) => {
      authenticate(req, res, (err) => {
        capturedErr = err || null;
        resolve();
      });
    });

    assert.ok(capturedErr, 'Expected authenticate to reject locked user with an error');
    assert.equal(capturedErr.statusCode, 403);
  } finally {
    UserModel.findById = origFindById;
  }
});

test('RED #3: optionalAuth ignores locked/suspended user instead of attaching req.user', async () => {
  const origFindById = UserModel.findById;
  UserModel.findById = async () => ({
    id: 8,
    email: 'suspended@example.com',
    status: 'SUSPENDED',
  });

  try {
    const token = signToken({ id: 8, email: 'suspended@example.com', type: 'user' });
    const req = { headers: {}, cookies: { token } };
    const res = { locals: {} };

    await optionalAuth(req, res, () => {});
    assert.equal(req.user, undefined);
  } finally {
    UserModel.findById = origFindById;
  }
});

test('RED #4: requireAdminAuth handles missing req.originalUrl without throwing TypeError', async () => {
  const origDevMode = process.env.ADMIN_DEV_MODE;
  process.env.ADMIN_DEV_MODE = 'false';

  try {
    const req = { headers: {}, cookies: {}, socket: { remoteAddress: '127.0.0.1' } };
    const res = { locals: {}, redirect: () => {}, clearCookie: () => {} };
    let capturedErr = null;

    await assert.doesNotReject(async () => {
      await requireAdminAuth(req, res, (err) => {
        capturedErr = err || null;
      });
    });

    assert.ok(capturedErr || res.locals, 'Should gracefully return 401/redirect instead of TypeError');
  } finally {
    process.env.ADMIN_DEV_MODE = origDevMode;
  }
});

test('RED #5: submitQuizSchema accepts integer questionId and selectedOption matching QuizService', () => {
  const payload = {
    answers: [{ questionId: 12, selectedOption: 'B' }],
    durationSeconds: 45,
  };
  const { error } = submitQuizSchema.validate(payload, { abortEarly: false });
  assert.equal(error, undefined, error ? error.message : '');
});

test('RED #6: POST /api/quizzes/generate mounts Joi validation middleware', () => {
  const generateLayer = quizRouter.stack.find(
    (layer) => layer.route && layer.route.path === '/generate' && layer.route.methods.post
  );
  assert.ok(generateLayer, 'Expected POST /generate route');
  assert.ok(
    generateLayer.route.stack.length >= 2,
    `Expected validation middleware before controller, found only ${generateLayer.route.stack.length} handler(s)`
  );
});
