const express = require('express');
const { optionalAuth } = require('../../middlewares/auth.middleware');
const authRoutes = require('./auth.route');
const subjectRoutes = require('./subject.route');
const chapterRoutes = require('./chapter.route');
const documentRoutes = require('./document.route');
const annotationRoutes = require('./annotation.route');
const ragRoutes = require('./rag.route');
const quizRoutes = require('./quiz.route');
const flashcardRoutes = require('./flashcard.route');
const studyToolRoutes = require('./studyTool.route');
const dashboardRoutes = require('./dashboard.route');
const statisticsRoutes = require('./statistics.route');
const settingsRoutes = require('./settings.route');
const analyticsRoutes = require('./analytics.route');
const supportRoutes = require('./support.route');
const adminRoutes = require('./admin.route');

const router = express.Router();

// Tự động đọc cookie token (nếu user đã đăng nhập) để gắn req.user cho mọi API
router.use(optionalAuth);

router.use('/auth', authRoutes);
router.use('/subjects', subjectRoutes);
router.use('/chapters', chapterRoutes);
router.use('/documents', documentRoutes);
router.use('/annotations', annotationRoutes);
router.use('/rag', ragRoutes);
router.use('/quizzes', quizRoutes);
router.use('/flashcards', flashcardRoutes);
router.use('/study-tools', studyToolRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/statistics', statisticsRoutes);
router.use('/settings', settingsRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/support', supportRoutes);
router.use('/admin', adminRoutes);

module.exports = router;
