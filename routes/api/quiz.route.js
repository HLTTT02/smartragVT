const express = require('express');
const QuizController = require('../../controllers/api/quiz.controller');

const router = express.Router();

router.get('/overview', QuizController.overview);
router.get('/', QuizController.list);
router.post('/generate', QuizController.generate);
router.get('/:quizId', QuizController.getForTake);
router.post('/:quizId/submit', QuizController.submit);
router.delete('/:quizId', QuizController.remove);

module.exports = router;
