const AnalyticsService = require('../../services/analytics.service');
const asyncHandler = require('../../helpers/asyncHandler');
const { sendSuccess } = require('../../core/response/api-response');

const AnalyticsController = {
  weakChapters: asyncHandler(async (req, res) => {
    const data = await AnalyticsService.getWeakChapters(req.params.subjectId, req.user);
    return sendSuccess(res, { data });
  }),

  adminOverview: asyncHandler(async (req, res) => {
    const data = await AnalyticsService.getAdminOverview();
    return sendSuccess(res, { data });
  }),
};

module.exports = AnalyticsController;
