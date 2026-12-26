const express = require('express');
const authRoutes = require('./auth.route');
const subjectRoutes = require('./subject.route');
const chapterRoutes = require('./chapter.route');
const documentRoutes = require('./document.route');
const annotationRoutes = require('./annotation.route');
const ragRoutes = require('./rag.route');
const quizRoutes = require('./quiz.route');
const flashcardRoutes = require('./flashcard.route');
const analyticsRoutes = require('./analytics.route');

const router = express.Router();

router.use('/auth', authRoutes);
router.use('/subjects', subjectRoutes);
router.use('/chapters', chapterRoutes);
router.use('/documents', documentRoutes);
router.use('/annotations', annotationRoutes);
router.use('/rag', ragRoutes);
router.use('/quizzes', quizRoutes);
router.use('/flashcards', flashcardRoutes);
router.use('/analytics', analyticsRoutes);

module.exports = router;
