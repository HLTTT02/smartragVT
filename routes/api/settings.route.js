const express = require('express');
const SettingsController = require('../../controllers/api/settings.controller');
const { authenticate } = require('../../middlewares/auth.middleware');
const validate = require('../../middlewares/validate.middleware');
const { updateSettingsSchema } = require('../../validates/settings.validate');

const router = express.Router();

router.use(authenticate);
router.get('/', SettingsController.get);
router.patch('/', validate(updateSettingsSchema), SettingsController.update);
router.post('/reset', SettingsController.reset);

module.exports = router;
