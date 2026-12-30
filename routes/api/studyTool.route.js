const express = require('express');
const StudyToolController = require('../../controllers/api/studyTool.controller');
const { authenticate } = require('../../middlewares/auth.middleware');
const { aiRateLimiter } = require('../../middlewares/rateLimit.middleware');
const validate = require('../../middlewares/validate.middleware');
const {
  generateSummarySchema,
  generateMindmapSchema,
} = require('../../validates/studyTool.validate');

const router = express.Router();

router.use(authenticate);
router.get('/summary/:documentId', StudyToolController.getSummary);
router.post(
  '/summary/:documentId/generate',
  aiRateLimiter,
  validate(generateSummarySchema),
  StudyToolController.generateSummary
);

router.get('/mindmap/:documentId', StudyToolController.getMindmap);
router.post(
  '/mindmap/:documentId/generate',
  aiRateLimiter,
  validate(generateMindmapSchema),
  StudyToolController.generateMindmap
);

module.exports = router;
