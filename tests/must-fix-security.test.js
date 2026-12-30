const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DocumentService = require('../services/document.service');
const DocumentModel = require('../models/document.model');
const FlashcardService = require('../services/flashcard.service');
const FlashcardModel = require('../models/flashcard.model');
const QuizService = require('../services/quiz.service');
const QuizModel = require('../models/quiz.model');
const { authenticate } = require('../middlewares/auth.middleware');
const errorHandler = require('../middlewares/error.middleware');
const subjectRouter = require('../routes/api/subject.route');
const chapterRouter = require('../routes/api/chapter.route');
const annotationRouter = require('../routes/api/annotation.route');
const studyToolRouter = require('../routes/api/studyTool.route');
const dashboardRouter = require('../routes/api/dashboard.route');
const statisticsRouter = require('../routes/api/statistics.route');
const settingsRouter = require('../routes/api/settings.route');

function hasRouterAuth(router) {
  return router.stack.some((layer) => !layer.route && layer.handle === authenticate);
}

test('MUST FIX #1a: DocumentService blocks cross-user getById and remove (IDOR)', async () => {
  const origFind = DocumentModel.findById;
  const origDel = DocumentModel.delete;
  let deleteCalled = false;
  DocumentModel.findById = async () => ({ id: 10, user_id: 1, subject_id: 5, title: 'Private' });
  DocumentModel.delete = async () => {
    deleteCalled = true;
    return true;
  };

  try {
    await assert.rejects(
      () => DocumentService.getById(10, 2),
      (err) => err && err.statusCode === 404
    );
    await assert.rejects(
      () => DocumentService.remove(10, 2),
      (err) => err && err.statusCode === 404
    );
    assert.equal(deleteCalled, false, 'Must not delete another user document');
  } finally {
    DocumentModel.findById = origFind;
    DocumentModel.delete = origDel;
  }
});

test('MUST FIX #1b: FlashcardService blocks cross-user updateCard and deleteCard (IDOR)', async () => {
  const origFind = FlashcardModel.findById;
  const origUpdate = FlashcardModel.update;
  const origDel = FlashcardModel.delete;
  let mutated = false;
  FlashcardModel.findById = async () => ({ id: 20, user_id: 1, subject_id: 5, front: 'Q', back: 'A' });
  FlashcardModel.update = async () => {
    mutated = true;
    return { id: 20 };
  };
  FlashcardModel.delete = async () => {
    mutated = true;
    return { id: 20 };
  };

  try {
    await assert.rejects(
      () => FlashcardService.updateCard(20, { front: 'Hacked' }, 2),
      (err) => err && err.statusCode === 404
    );
    await assert.rejects(
      () => FlashcardService.deleteCard(20, 2),
      (err) => err && err.statusCode === 404
    );
    assert.equal(mutated, false, 'Must not mutate or delete another user flashcard');
  } finally {
    FlashcardModel.findById = origFind;
    FlashcardModel.update = origUpdate;
    FlashcardModel.delete = origDel;
  }
});

test('MUST FIX #1c: QuizService blocks cross-user getByIdWithQuestions and deleteQuiz (IDOR)', async () => {
  const origFind = QuizModel.findById;
  const origDel = QuizModel.delete;
  let deleteCalled = false;
  QuizModel.findById = async () => ({ id: 30, user_id: 1, subject_id: 5, title: 'Private Quiz' });
  QuizModel.delete = async () => {
    deleteCalled = true;
    return { id: 30 };
  };

  try {
    await assert.rejects(
      () => QuizService.getByIdWithQuestions(30, 2),
      (err) => err && err.statusCode === 404
    );
    await assert.rejects(
      () => QuizService.deleteQuiz(30, 2),
      (err) => err && err.statusCode === 404
    );
    assert.equal(deleteCalled, false, 'Must not delete another user quiz');
  } finally {
    QuizModel.findById = origFind;
    QuizModel.delete = origDel;
  }
});

test('MUST FIX #2: Remaining 7 API routers mount mandatory authenticate middleware', () => {
  const routers = [
    ['subjects', subjectRouter],
    ['chapters', chapterRouter],
    ['annotations', annotationRouter],
    ['study-tools', studyToolRouter],
    ['dashboard', dashboardRouter],
    ['statistics', statisticsRouter],
    ['settings', settingsRouter],
  ];
  for (const [name, router] of routers) {
    assert.equal(hasRouterAuth(router), true, `Expected /api/${name} router to mount authenticate`);
  }
});

test('MUST FIX #3: errorHandler maps PostgreSQL 22P02 invalid integer syntax to HTTP 400', () => {
  let statusCode = null;
  let payload = null;
  const pgErr = new Error('invalid input syntax for type integer: "abc"');
  pgErr.code = '22P02';

  const req = { originalUrl: '/api/documents/abc' };
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(body) {
      payload = body;
      return this;
    },
  };

  errorHandler(pgErr, req, res, () => {});
  assert.equal(statusCode, 400);
  assert.equal(payload.statusCode, 400);
});

test('MUST FIX #4: client default layout redirects to /login on 401 API response', () => {
  const layoutPath = path.resolve(__dirname, '../views/client/layouts/default.pug');
  const content = fs.readFileSync(layoutPath, 'utf8');
  assert.ok(
    content.includes('window.fetch') && content.includes('401') && content.includes('/login'),
    'Expected global 401 -> /login fetch handler in views/client/layouts/default.pug'
  );
});

test('MUST FIX #5: createRateLimiter blocks requests over max with HTTP 429', () => {
  const { createRateLimiter } = require('../middlewares/rateLimit.middleware');
  const limiter = createRateLimiter({ windowMs: 60_000, max: 2, message: 'Too many requests' });

  const makeRes = () => {
    const out = { statusCode: 200, headers: {}, body: null };
    out.setHeader = (k, v) => {
      out.headers[k] = v;
    };
    out.status = (c) => {
      out.statusCode = c;
      return out;
    };
    out.json = (b) => {
      out.body = b;
      return out;
    };
    return out;
  };

  let passed = 0;
  const req = { ip: '127.0.0.1', socket: { remoteAddress: '127.0.0.1' } };
  limiter(req, makeRes(), () => { passed += 1; });
  limiter(req, makeRes(), () => { passed += 1; });
  assert.equal(passed, 2);

  const blockedRes = makeRes();
  limiter(req, blockedRes, () => { passed += 1; });
  assert.equal(passed, 2);
  assert.equal(blockedRes.statusCode, 429);
  assert.equal(blockedRes.body.statusCode, 429);
});

test('MUST FIX #6: assertSafeJwtSecret blocks production startup with missing or default JWT_SECRET', () => {
  const { assertSafeJwtSecret } = require('../config');
  const origEnv = process.env.NODE_ENV;
  const origSecret = process.env.JWT_SECRET;

  try {
    process.env.NODE_ENV = 'production';
    delete process.env.JWT_SECRET;
    assert.throws(() => assertSafeJwtSecret({ exitOnFailure: false }), /JWT_SECRET/);

    process.env.JWT_SECRET = 'smartrag-dev-secret-change-in-prod';
    assert.throws(() => assertSafeJwtSecret({ exitOnFailure: false }), /JWT_SECRET/);

    process.env.JWT_SECRET = 'a-strong-unique-production-secret-key-2026';
    assert.doesNotThrow(() => assertSafeJwtSecret({ exitOnFailure: false }));
  } finally {
    process.env.NODE_ENV = origEnv;
    if (origSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = origSecret;
  }
});
