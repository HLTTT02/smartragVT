const express = require('express');
const QuizController = require('../../controllers/api/quiz.controller');
const { authenticate } = require('../../middlewares/auth.middleware');
const { aiRateLimiter } = require('../../middlewares/rateLimit.middleware');
const validate = require('../../middlewares/validate.middleware');
const { generateQuizSchema, submitQuizSchema } = require('../../validates/quiz.validate');

const router = express.Router();

router.use(authenticate);

router.get('/overview', QuizController.overview);
router.get('/', QuizController.list);
router.post('/generate', aiRateLimiter, validate(generateQuizSchema), QuizController.generate);
router.get('/:quizId', QuizController.getForTake);
router.post('/:quizId/submit', validate(submitQuizSchema), QuizController.submit);
router.delete('/:quizId', QuizController.remove);

module.exports = router;
