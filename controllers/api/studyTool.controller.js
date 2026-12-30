const StudyToolService = require('../../services/studyTool.service');
const asyncHandler = require('../../helpers/asyncHandler');
const { sendSuccess } = require('../../core/response/api-response');
const HTTP_STATUS = require('../../core/constants/httpStatus');

const StudyToolController = {
  getSummary: asyncHandler(async (req, res) => {
    const data = await StudyToolService.getSummary(req.params.documentId);
    return sendSuccess(res, { data });
  }),

  generateSummary: asyncHandler(async (req, res) => {
    const data = await StudyToolService.generateSummary(req.params.documentId, {
      style: req.body.style,
    });
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.CREATED,
      message: 'Đã tạo bản tóm tắt nhanh thành công',
      data,
    });
  }),

  getMindmap: asyncHandler(async (req, res) => {
    const data = await StudyToolService.getMindmap(req.params.documentId);
    return sendSuccess(res, { data });
  }),

  generateMindmap: asyncHandler(async (req, res) => {
    const data = await StudyToolService.generateMindmap(req.params.documentId, {
      depth: req.body.depth,
      maxBranches: req.body.maxBranches,
    });
    return sendSuccess(res, {
      statusCode: HTTP_STATUS.CREATED,
      message: 'Đã tạo bản đồ tư duy thành công',
      data,
    });
  }),
};

module.exports = StudyToolController;
