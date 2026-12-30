const express = require('express');
const AnnotationController = require('../../controllers/api/annotation.controller');
const { authenticate } = require('../../middlewares/auth.middleware');
const validate = require('../../middlewares/validate.middleware');
const { createAnnotationSchema, updateAnnotationSchema } = require('../../validates/annotation.validate');

const router = express.Router();

router.use(authenticate);

router.get('/document/:documentId', AnnotationController.listByDocument);
router.post('/document/:documentId', validate(createAnnotationSchema), AnnotationController.create);
router.patch('/:annotationId', validate(updateAnnotationSchema), AnnotationController.update);
router.delete('/:annotationId', AnnotationController.remove);

module.exports = router;
