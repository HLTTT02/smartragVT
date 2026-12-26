const express = require('express');
const ChapterController = require('../../controllers/api/chapter.controller');
const validate = require('../../middlewares/validate.middleware');
const { createChapterSchema, updateChapterSchema } = require('../../validates/chapter.validate');

const router = express.Router();

// Tạm không bật authenticate vì bảng subjects/documents đang chưa bật user_id
router.get('/subject/:subjectId', ChapterController.listBySubject);
router.post('/', validate(createChapterSchema), ChapterController.create);
router.patch('/:chapterId', validate(updateChapterSchema), ChapterController.update);
router.delete('/:chapterId', ChapterController.remove);

module.exports = router;
