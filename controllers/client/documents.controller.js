const DocumentService = require('../../services/document.service');
const FlashcardService = require('../../services/flashcard.service');
const QuizService = require('../../services/quiz.service');
const asyncHandler = require('../../helpers/asyncHandler');

const DocumentsController = {
  index: asyncHandler(async (req, res) => {
    return res.render('client/pages/documents/index', {
      pageTitle: 'Tài liệu',
      activePage: 'documents',
    });
  }),

  read: asyncHandler(async (req, res) => {
    const document = await DocumentService.getById(req.params.documentId);
    await DocumentService.markOpened(document.id).catch(() => {});
    return res.render('client/pages/documents/reader', {
      pageTitle: document.title,
      activePage: 'documents',
      document,
    });
  }),

  quiz: asyncHandler(async (req, res) => {
    const requestedDocId = req.params.documentId || req.query.documentId || null;
    const requestedSubjectId = req.query.subjectId || null;
    const overview = await QuizService.getOverview({
      subjectId: requestedSubjectId,
      documentId: requestedDocId,
    });
    const activeDoc = requestedDocId
      ? overview.documents.find((d) => String(d.id) === String(requestedDocId)) || null
      : overview.documents[0] || null;

    return res.render('client/pages/documents/quiz-overview', {
      pageTitle: 'Bài kiểm tra',
      activePage: 'documents',
      document: activeDoc,
      overview,
    });
  }),

  quizBuilder: asyncHandler(async (req, res) => {
    const documents = await DocumentService.listAll();
    const requestedId = req.params.documentId || req.query.documentId;
    let document = null;
    if (requestedId) {
      document =
        documents.find((d) => String(d.id) === String(requestedId)) ||
        (await DocumentService.getById(requestedId).catch(() => null));
    }
    if (!document) {
      document = documents[0] || null;
    }
    return res.render('client/pages/documents/quiz', {
      pageTitle: 'Tạo bài kiểm tra',
      activePage: 'documents',
      document,
      documents,
    });
  }),

  flashcards: asyncHandler(async (req, res) => {
    const documents = await DocumentService.listAll();
    const requestedId = req.params.documentId || req.query.documentId;
    let document = null;
    if (requestedId) {
      document =
        documents.find((d) => String(d.id) === String(requestedId)) ||
        (await DocumentService.getById(requestedId).catch(() => null));
    }
    if (!document) {
      document = documents[0] || null;
    }
    const cards = document
      ? await FlashcardService.listByDocument(document.id).catch(() => [])
      : [];
    return res.render('client/pages/documents/flashcards', {
      pageTitle: 'Flashcard',
      activePage: 'documents',
      document,
      documents,
      cards,
    });
  }),
};

module.exports = DocumentsController;
