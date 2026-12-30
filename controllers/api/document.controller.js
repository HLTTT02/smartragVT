const DocumentService = require('../../services/document.service');
const AnnotationService = require('../../services/annotation.service');
const TextBoxService = require('../../services/textBox.service');
const asyncHandler = require('../../helpers/asyncHandler');
const { sendSuccess } = require('../../core/response/api-response');
const HTTP_STATUS = require('../../core/constants/httpStatus');

const DocumentController = {
  listAll: asyncHandler(async (req, res) => {
    const documents = await DocumentService.listAll({
      userId: req.user?.id || null,
      subjectId: req.query.subjectId,
      docType: req.query.docType,
      search: req.query.search,
    });
    return sendSuccess(res, { data: documents });
  }),

  listBySubject: asyncHandler(async (req, res) => {
    const documents = await DocumentService.listBySubject(req.params.subjectId, req.user || null);
    return sendSuccess(res, { data: documents });
  }),

  upload: asyncHandler(async (req, res) => {
    const subjectId = req.params.subjectId || req.body.subjectId;
    const document = await DocumentService.uploadAndIndex({
      userId: req.user?.id || null,
      subjectId,
      chapterId: req.body.chapterId,
      chapterTitle: req.body.chapterTitle,
      title: req.body.title,
      docType: req.body.docType,
      previewPage: req.body.previewPage,
      contentText: req.body.contentText,
      file: req.file || null,
    });
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.CREATED,
      message: 'Document created',
      data: document,
    });
  }),

  markOpened: asyncHandler(async (req, res) => {
    const document = await DocumentService.markOpened(req.params.documentId, req.user?.id || null, {
      page: req.body?.page,
    });
    return sendSuccess(res, { data: document });
  }),

  getOne: asyncHandler(async (req, res) => {
    const document = await DocumentService.getById(req.params.documentId, req.user?.id || null);
    return sendSuccess(res, { data: document });
  }),

  listNotes: asyncHandler(async (req, res) => {
    await DocumentService.getById(req.params.documentId, req.user?.id || null);
    const result = await AnnotationService.listNotesByDocument(req.params.documentId);
    return sendSuccess(res, { data: result });
  }),

  listHighlights: asyncHandler(async (req, res) => {
    await DocumentService.getById(req.params.documentId, req.user?.id || null);
    const result = await AnnotationService.listHighlightsByDocument(req.params.documentId);
    return sendSuccess(res, { data: result });
  }),

  listTexts: asyncHandler(async (req, res) => {
    await DocumentService.getById(req.params.documentId, req.user?.id || null);
    const result = await TextBoxService.listByDocument(req.params.documentId);
    return sendSuccess(res, { data: result });
  }),

  createText: asyncHandler(async (req, res) => {
    await DocumentService.getById(req.params.documentId, req.user?.id || null);
    const textBox = await TextBoxService.create(req.params.documentId, req.body);
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.CREATED,
      message: 'Text box created',
      data: textBox,
    });
  }),

  updateText: asyncHandler(async (req, res) => {
    await DocumentService.getById(req.params.documentId, req.user?.id || null);
    const textBox = await TextBoxService.update(
      req.params.documentId,
      req.params.textId,
      req.body
    );
    return sendSuccess(res, {
      message: 'Text box updated',
      data: textBox,
    });
  }),

  removeText: asyncHandler(async (req, res) => {
    await DocumentService.getById(req.params.documentId, req.user?.id || null);
    await TextBoxService.remove(req.params.documentId, req.params.textId);
    return sendSuccess(res, { message: 'Text box deleted' });
  }),

  streamFile: asyncHandler(async (req, res) => {
    const { buffer, contentType, fileName } = await DocumentService.fetchOriginalFileBuffer(
      req.params.documentId,
      req.user?.id || null
    );
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(fileName)}`);
    return res.send(buffer);
  }),

  reprocess: asyncHandler(async (req, res) => {
    await DocumentService.getById(req.params.documentId, req.user?.id || null);
    const mode = req.query.mode || req.body?.mode || 'auto';
    const document = await DocumentService.reprocessText(req.params.documentId, { mode });
    return sendSuccess(res, {
      message: 'Document text reprocessed',
      data: document,
    });
  }),

  getChatHistory: asyncHandler(async (req, res) => {
    await DocumentService.getById(req.params.documentId, req.user?.id || null);
    const history = await DocumentService.getDocumentChatHistory(req.params.documentId);
    return sendSuccess(res, { data: history });
  }),

  clearChatHistory: asyncHandler(async (req, res) => {
    await DocumentService.getById(req.params.documentId, req.user?.id || null);
    await DocumentService.clearDocumentChatHistory(req.params.documentId);
    return sendSuccess(res, { message: 'Chat history cleared' });
  }),

  askStream: async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (event, payload) => {
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      await DocumentService.getById(req.params.documentId, req.user?.id || null);
      await DocumentService.streamDocumentQA({
        documentId: req.params.documentId,
        question: req.body.question,
        history: req.body.history,
        onEvent: writeEvent,
      });
      res.end();
    } catch (err) {
      writeEvent('error', { message: err.message || 'Không thể kết nối AI RAG' });
      res.end();
    }
  },

  summarize: asyncHandler(async (req, res) => {
    await DocumentService.getById(req.params.documentId, req.user?.id || null);
    const summary = await DocumentService.summarizeDocument(req.params.documentId);
    return sendSuccess(res, {
      message: 'Document summarized',
      data: summary,
    });
  }),

  update: asyncHandler(async (req, res) => {
    const document = await DocumentService.update(
      req.params.documentId,
      req.body,
      req.user?.id || null
    );
    return sendSuccess(res, {
      message: 'Document updated',
      data: document,
    });
  }),

  remove: asyncHandler(async (req, res) => {
    await DocumentService.remove(req.params.documentId, req.user?.id || null);
    return sendSuccess(res, { message: 'Document deleted' });
  }),
};

module.exports = DocumentController;
