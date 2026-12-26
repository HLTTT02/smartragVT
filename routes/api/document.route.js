const express = require('express');
const DocumentController = require('../../controllers/api/document.controller');
// const { authenticate } = require('../../middlewares/auth.middleware');
const upload = require('../../middlewares/upload.middleware');
const validate = require('../../middlewares/validate.middleware');
const { createDocumentSchema, updateDocumentSchema } = require('../../validates/document.validate');
const { createTextBoxSchema, updateTextBoxSchema } = require('../../validates/textBox.validate');

const router = express.Router();

// Tạm comment authenticate vì bảng documents đang chưa bật user_id
// router.use(authenticate);
router.get('/', DocumentController.listAll);
router.post('/', upload.single('file'), validate(createDocumentSchema), DocumentController.upload);
router.get('/subject/:subjectId', DocumentController.listBySubject);
router.post(
  '/subject/:subjectId/upload',
  upload.single('file'),
  validate(createDocumentSchema),
  DocumentController.upload
);
router.get('/:documentId', DocumentController.getOne);
router.get('/:documentId/notes', DocumentController.listNotes);
router.get('/:documentId/highlights', DocumentController.listHighlights);
router.get('/:documentId/texts', DocumentController.listTexts);
router.post('/:documentId/texts', validate(createTextBoxSchema), DocumentController.createText);
router.patch(
  '/:documentId/texts/:textId',
  validate(updateTextBoxSchema),
  DocumentController.updateText
);
router.delete('/:documentId/texts/:textId', DocumentController.removeText);
router.get('/:documentId/file', DocumentController.streamFile);
router.post('/:documentId/reprocess', DocumentController.reprocess);
router.get('/:documentId/chat', DocumentController.getChatHistory);
router.delete('/:documentId/chat', DocumentController.clearChatHistory);
router.post('/:documentId/ask', DocumentController.askStream);
router.post('/:documentId/summarize', DocumentController.summarize);
router.patch('/:documentId/open', DocumentController.markOpened);
router.patch('/:documentId', validate(updateDocumentSchema), DocumentController.update);
router.delete('/:documentId', DocumentController.remove);

module.exports = router;
