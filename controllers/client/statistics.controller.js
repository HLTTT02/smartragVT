const asyncHandler = require('../../helpers/asyncHandler');

const StatisticsController = {
  index: asyncHandler(async (req, res) => {
    return res.render('client/pages/statistics/index', {
      pageTitle: 'Thống kê',
      activePage: 'statistics',
    });
  }),
};

module.exports = StatisticsController;
