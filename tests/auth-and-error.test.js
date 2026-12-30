const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const pug = require('pug');

const documentRouter = require('../routes/api/document.route');
const flashcardRouter = require('../routes/api/flashcard.route');
const quizRouter = require('../routes/api/quiz.route');
const { authenticate } = require('../middlewares/auth.middleware');
const errorHandler = require('../middlewares/error.middleware');
const { UnauthorizedError, NotFoundError } = require('../core/response/error-response');

function hasRouterLevelMiddleware(router, middlewareFn) {
  return router.stack.some((layer) => !layer.route && layer.handle === middlewareFn);
}

test('RED #1: /api/documents router mounts mandatory authenticate middleware', () => {
  assert.equal(hasRouterLevelMiddleware(documentRouter, authenticate), true);
});

test('RED #2: /api/flashcards router mounts mandatory authenticate middleware', () => {
  assert.equal(hasRouterLevelMiddleware(flashcardRouter, authenticate), true);
});

test('RED #3: /api/quizzes router mounts mandatory authenticate middleware', () => {
  assert.equal(hasRouterLevelMiddleware(quizRouter, authenticate), true);
});

test('RED #4: errorHandler redirects SSR 401 Unauthorized to /login', () => {
  let redirectedTo = null;
  const req = { originalUrl: '/documents' };
  const res = {
    redirect(target) {
      redirectedTo = target;
      return this;
    },
    status() {
      return this;
    },
    json() {
      return this;
    },
    render() {
      return this;
    },
  };

  errorHandler(new UnauthorizedError('Authentication required'), req, res, () => {});
  assert.equal(redirectedTo, '/login');
});

test('RED #5: errorHandler renders client/error for SSR 404 and views/client/error.pug compiles', () => {
  const viewPath = path.resolve(__dirname, '../views/client/error.pug');
  assert.equal(fs.existsSync(viewPath), true, 'Expected views/client/error.pug to exist');

  let renderedView = null;
  let renderedLocals = null;
  let statusSent = null;
  const req = { originalUrl: '/non-existent-page' };
  const res = {
    status(code) {
      statusSent = code;
      return this;
    },
    render(view, locals) {
      renderedView = view;
      renderedLocals = locals;
      return this;
    },
    json() {
      return this;
    },
    redirect() {
      return this;
    },
  };

  errorHandler(new NotFoundError('Route not found'), req, res, () => {});
  assert.equal(statusSent, 404);
  assert.equal(renderedView, 'client/error');
  assert.equal(renderedLocals.statusCode, 404);

  const html = pug.renderFile(viewPath, renderedLocals);
  assert.ok(html.includes('404'), 'Rendered error HTML must display statusCode');
  assert.ok(html.includes('Route not found'), 'Rendered error HTML must display message');
});
