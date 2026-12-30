const express = require('express');
const FlashcardController = require('../../controllers/api/flashcard.controller');
const { authenticate } = require('../../middlewares/auth.middleware');
const { aiRateLimiter } = require('../../middlewares/rateLimit.middleware');
const validate = require('../../middlewares/validate.middleware');
const {
  createFlashcardSchema,
  updateFlashcardSchema,
  generateFlashcardsSchema,
  reviewFlashcardSchema,
} = require('../../validates/flashcard.validate');

const router = express.Router();

router.use(authenticate);
router.get('/', FlashcardController.list);
router.get('/queue', FlashcardController.getQueue);
router.get('/progress', FlashcardController.getProgress);
router.post('/', validate(createFlashcardSchema), FlashcardController.createManual);

router.get('/document/:documentId', FlashcardController.listByDocument);
router.post(
  '/document/:documentId/generate',
  aiRateLimiter,
  validate(generateFlashcardsSchema),
  FlashcardController.generateForDocument
);
router.get('/subject/:subjectId', FlashcardController.listBySubject);
router.post(
  '/subject/:subjectId/generate',
  aiRateLimiter,
  validate(generateFlashcardsSchema),
  FlashcardController.generateForSubject
);

router.patch('/:cardId', validate(updateFlashcardSchema), FlashcardController.update);
router.post('/:cardId/review', validate(reviewFlashcardSchema), FlashcardController.review);
router.delete('/:cardId', FlashcardController.remove);

module.exports = router;
