const ChapterService = require('../../services/chapter.service');
const asyncHandler = require('../../helpers/asyncHandler');
const { sendSuccess } = require('../../core/response/api-response');
const HTTP_STATUS = require('../../core/constants/httpStatus');

const ChapterController = {
  listBySubject: asyncHandler(async (req, res) => {
    const chapters = await ChapterService.listBySubject(req.params.subjectId, req.user);
    return sendSuccess(res, { data: chapters });
  }),

  create: asyncHandler(async (req, res) => {
    const chapter = await ChapterService.create(req.body, req.user);
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.CREATED,
      message: 'Chapter created',
      data: chapter,
    });
  }),

  update: asyncHandler(async (req, res) => {
    const chapter = await ChapterService.update(req.params.chapterId, req.body, req.user);
    return sendSuccess(res, {
      message: 'Chapter updated',
      data: chapter,
    });
  }),

  remove: asyncHandler(async (req, res) => {
    await ChapterService.remove(req.params.chapterId, req.user);
    return sendSuccess(res, { message: 'Chapter deleted' });
  }),
};

module.exports = ChapterController;
