const StatisticsService = require('../../services/statistics.service');
const asyncHandler = require('../../helpers/asyncHandler');
const { sendSuccess } = require('../../core/response/api-response');

const StatisticsController = {
  overview: asyncHandler(async (req, res) => {
    const data = await StatisticsService.getOverview({
      days: req.query.days,
      subjectId: req.query.subjectId || null,
      userId: req.user?.id || null,
    });
    return sendSuccess(res, { data });
  }),
};

module.exports = StatisticsController;
