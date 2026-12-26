const express = require('express');
const DocumentsController = require('../../controllers/client/documents.controller');

const router = express.Router();

router.get('/', DocumentsController.index);
router.get('/quiz', DocumentsController.quiz);
router.get('/quiz/new', DocumentsController.quizBuilder);
router.get('/:documentId/quiz', DocumentsController.quiz);
router.get('/:documentId/quiz/new', DocumentsController.quizBuilder);
router.get('/flashcards', DocumentsController.flashcards);
router.get('/:documentId/flashcards', DocumentsController.flashcards);
router.get('/:documentId/read', DocumentsController.read);

module.exports = router;
