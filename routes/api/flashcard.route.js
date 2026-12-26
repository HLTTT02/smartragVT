const express = require('express');
const FlashcardController = require('../../controllers/api/flashcard.controller');
const validate = require('../../middlewares/validate.middleware');
const {
  createFlashcardSchema,
  generateFlashcardsSchema,
  reviewFlashcardSchema,
} = require('../../validates/flashcard.validate');

const router = express.Router();

router.post('/', validate(createFlashcardSchema), FlashcardController.createManual);
router.get('/document/:documentId', FlashcardController.listByDocument);
router.post(
  '/document/:documentId/generate',
  validate(generateFlashcardsSchema),
  FlashcardController.generateForDocument
);
router.get('/subject/:subjectId', FlashcardController.listBySubject);
router.post(
  '/subject/:subjectId/generate',
  validate(generateFlashcardsSchema),
  FlashcardController.generateForSubject
);
router.post('/:cardId/review', validate(reviewFlashcardSchema), FlashcardController.review);
router.delete('/:cardId', FlashcardController.remove);

module.exports = router;
