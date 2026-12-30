const SettingsService = require('../../services/settings.service');
const asyncHandler = require('../../helpers/asyncHandler');
const { sendSuccess } = require('../../core/response/api-response');

const SettingsController = {
  get: asyncHandler(async (req, res) => {
    const settings = await SettingsService.getSettings(req.user?.id || null);
    return sendSuccess(res, { data: settings });
  }),

  update: asyncHandler(async (req, res) => {
    const settings = await SettingsService.updateSettings(req.user?.id || null, req.body);
    return sendSuccess(res, {
      message: 'Đã lưu cài đặt cá nhân thành công',
      data: settings,
    });
  }),

  reset: asyncHandler(async (req, res) => {
    const settings = await SettingsService.resetSettings(req.user?.id || null);
    return sendSuccess(res, {
      message: 'Đã khôi phục cài đặt cá nhân về mặc định',
      data: settings,
    });
  }),
};

module.exports = SettingsController;
