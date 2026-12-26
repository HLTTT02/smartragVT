const express = require('express');
const SubjectController = require('../../controllers/api/subject.controller');
// const { authenticate } = require('../../middlewares/auth.middleware');
const validate = require('../../middlewares/validate.middleware');
const { createSubjectSchema, updateSubjectSchema } = require('../../validates/subject.validate');

const router = express.Router();

// Tạm comment authenticate vì bảng subjects đang chưa bật user_id & đang test FE không cần login
// router.use(authenticate);
router.get('/', SubjectController.list);
router.post('/', validate(createSubjectSchema), SubjectController.create);
router.get('/:subjectId', SubjectController.getOne);
router.patch('/:subjectId/study', SubjectController.markStudied);
router.patch('/:subjectId', validate(updateSubjectSchema), SubjectController.update);
router.delete('/:subjectId', SubjectController.remove);

module.exports = router;
