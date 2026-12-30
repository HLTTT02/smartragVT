const DashboardService = require('../../services/dashboard.service');
const asyncHandler = require('../../helpers/asyncHandler');
const { sendSuccess } = require('../../core/response/api-response');

const DashboardController = {
  overview: asyncHandler(async (req, res) => {
    const data = await DashboardService.getOverview({ userId: req.user?.id || null });
    return sendSuccess(res, { data });
  }),
};

module.exports = DashboardController;
