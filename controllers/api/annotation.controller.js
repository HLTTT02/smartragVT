const AnnotationService = require('../../services/annotation.service');
const asyncHandler = require('../../helpers/asyncHandler');
const { sendSuccess } = require('../../core/response/api-response');
const HTTP_STATUS = require('../../core/constants/httpStatus');

const AnnotationController = {
  listByDocument: asyncHandler(async (req, res) => {
    const annotations = await AnnotationService.listByDocument(req.params.documentId);
    return sendSuccess(res, { data: annotations });
  }),

  create: asyncHandler(async (req, res) => {
    const annotation = await AnnotationService.create(req.params.documentId, req.body);
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.CREATED,
      message: 'Annotation saved',
      data: annotation,
    });
  }),

  update: asyncHandler(async (req, res) => {
    const annotation = await AnnotationService.update(req.params.annotationId, req.body);
    return sendSuccess(res, {
      message: 'Annotation updated',
      data: annotation,
    });
  }),

  remove: asyncHandler(async (req, res) => {
    await AnnotationService.remove(req.params.annotationId);
    return sendSuccess(res, { message: 'Annotation deleted' });
  }),
};

module.exports = AnnotationController;
