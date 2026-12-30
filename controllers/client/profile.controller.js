const asyncHandler = require('../../helpers/asyncHandler');

const ProfileController = {
  index: asyncHandler(async (req, res) => {
    return res.render('client/pages/profile/index', {
      pageTitle: 'Thông tin cá nhân',
      activePage: 'profile',
    });
  }),
};

module.exports = ProfileController;
