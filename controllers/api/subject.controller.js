const SubjectService = require('../../services/subject.service');
const asyncHandler = require('../../helpers/asyncHandler');
const { sendSuccess } = require('../../core/response/api-response');
const HTTP_STATUS = require('../../core/constants/httpStatus');

const SubjectController = {
  list: asyncHandler(async (req, res) => {
    const subjects = await SubjectService.listAll({
      status: req.query.status,
      userId: req.user?.id || null,
    });
    return sendSuccess(res, { data: subjects });
  }),

  create: asyncHandler(async (req, res) => {
    const subject = await SubjectService.create({
      userId: req.user?.id || null,
      ...req.body,
    });
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.CREATED,
      message: 'Subject created',
      data: subject,
    });
  }),

  getOne: asyncHandler(async (req, res) => {
    const subject = await SubjectService.getOwnedSubject(req.params.subjectId, req.user);
    return sendSuccess(res, { data: subject });
  }),

  update: asyncHandler(async (req, res) => {
    const subject = await SubjectService.update(req.params.subjectId, req.user, req.body);
    return sendSuccess(res, {
      message: 'Subject updated',
      data: subject,
    });
  }),

  markStudied: asyncHandler(async (req, res) => {
    const subject = await SubjectService.markStudied(req.params.subjectId, req.user);
    return sendSuccess(res, {
      message: 'Subject study timestamp updated',
      data: subject,
    });
  }),

  continueStudy: asyncHandler(async (req, res) => {
    const target = await SubjectService.resolveContinueStudyTarget(req.params.subjectId, req.user);
    return sendSuccess(res, {
      message: 'Resolved continue study target',
      data: target,
    });
  }),

  remove: asyncHandler(async (req, res) => {
    await SubjectService.remove(req.params.subjectId, req.user);
    return sendSuccess(res, { message: 'Subject deleted' });
  }),
};

module.exports = SubjectController;
