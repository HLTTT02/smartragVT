const asyncHandler = require('../../helpers/asyncHandler');

const DashboardController = {
  index: asyncHandler(async (req, res) => {
    return res.render('client/pages/dashboard/index', {
      pageTitle: 'Tổng quan',
      activePage: 'dashboard',
    });
  }),
};

module.exports = DashboardController;
