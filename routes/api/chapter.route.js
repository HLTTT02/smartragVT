const express = require('express');
const ChapterController = require('../../controllers/api/chapter.controller');
const { authenticate } = require('../../middlewares/auth.middleware');
const validate = require('../../middlewares/validate.middleware');
const { createChapterSchema, updateChapterSchema } = require('../../validates/chapter.validate');

const router = express.Router();

router.use(authenticate);
router.get('/subject/:subjectId', ChapterController.listBySubject);
router.post('/', validate(createChapterSchema), ChapterController.create);
router.patch('/:chapterId', validate(updateChapterSchema), ChapterController.update);
router.delete('/:chapterId', ChapterController.remove);

module.exports = router;
