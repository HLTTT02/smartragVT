const asyncHandler = require('../../helpers/asyncHandler');

const SupportController = {
  index: asyncHandler(async (req, res) => {
    return res.render('client/pages/support/index', {
      pageTitle: 'Trợ giúp & hỗ trợ',
      activePage: 'support',
    });
  }),
};

module.exports = SupportController;
