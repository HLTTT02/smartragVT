const asyncHandler = require('../../helpers/asyncHandler');

const SettingsController = {
  index: asyncHandler(async (req, res) => {
    return res.render('client/pages/settings/index', {
      pageTitle: 'Cài đặt',
      activePage: 'settings',
    });
  }),
};

module.exports = SettingsController;
