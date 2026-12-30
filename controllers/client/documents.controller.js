const DocumentService = require('../../services/document.service');
const FlashcardService = require('../../services/flashcard.service');
const QuizService = require('../../services/quiz.service');
const StudyToolService = require('../../services/studyTool.service');
const asyncHandler = require('../../helpers/asyncHandler');

async function resolveActiveDocument(req) {
  const userId = req.user?.id || null;
  const documents = await DocumentService.listAll({ userId });
  const requestedId = req.params.documentId || req.query.documentId;
  let document = null;
  if (requestedId) {
    document = documents.find((d) => String(d.id) === String(requestedId)) || null;
  }
  if (!document) {
    document = documents[0] || null;
  }
  return { documents, document };
}

const DocumentsController = {
  index: asyncHandler(async (req, res) => {
    return res.render('client/pages/documents/index', {
      pageTitle: 'Tài liệu',
      activePage: 'documents',
    });
  }),

  read: asyncHandler(async (req, res) => {
    const userId = req.user?.id || null;
    const document = await DocumentService.getById(req.params.documentId, userId);
    await DocumentService.markOpened(document.id, userId, { page: req.query.page }).catch(() => {});
    return res.render('client/pages/documents/reader', {
      pageTitle: document.title,
      activePage: 'documents',
      document,
    });
  }),

  quiz: asyncHandler(async (req, res) => {
    const userId = req.user?.id || null;
    const requestedDocId = req.params.documentId || req.query.documentId || null;
    const requestedSubjectId = req.query.subjectId || null;
    const overview = await QuizService.getOverview({
      userId,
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
    const { documents, document } = await resolveActiveDocument(req);
    return res.render('client/pages/documents/quiz', {
      pageTitle: 'Tạo bài kiểm tra',
      activePage: 'documents',
      document,
      documents,
    });
  }),

  flashcards: asyncHandler(async (req, res) => {
    const userId = req.user?.id || null;
    const { documents, document } = await resolveActiveDocument(req);
    const cards = document
      ? await FlashcardService.listByDocument(document.id, { userId }).catch(() => [])
      : [];
    return res.render('client/pages/documents/flashcards', {
      pageTitle: 'Flashcard',
      activePage: 'documents',
      document,
      documents,
      cards,
    });
  }),

  summary: asyncHandler(async (req, res) => {
    const { documents, document } = await resolveActiveDocument(req);
    const summaryData = document
      ? await StudyToolService.getSummary(document.id).catch(() => null)
      : null;
    return res.render('client/pages/documents/summary', {
      pageTitle: 'Tóm tắt nhanh',
      activePage: 'documents',
      document,
      documents,
      summaryData,
    });
  }),

  qa: asyncHandler(async (req, res) => {
    const { documents, document } = await resolveActiveDocument(req);
    const chatHistory = document
      ? await DocumentService.getDocumentChatHistory(document.id).catch(() => ({ messages: [] }))
      : { messages: [] };
    return res.render('client/pages/documents/qa', {
      pageTitle: 'Hỏi đáp tài liệu',
      activePage: 'documents',
      document,
      documents,
      chatHistory,
    });
  }),

  mindmap: asyncHandler(async (req, res) => {
    const { documents, document } = await resolveActiveDocument(req);
    const mindmapData = document
      ? await StudyToolService.getMindmap(document.id).catch(() => null)
      : null;
    return res.render('client/pages/documents/mindmap', {
      pageTitle: 'Bản đồ tư duy',
      activePage: 'documents',
      document,
      documents,
      mindmapData,
    });
  }),
};

module.exports = DocumentsController;
