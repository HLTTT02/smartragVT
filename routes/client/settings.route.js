const express = require('express');
const SettingsController = require('../../controllers/client/settings.controller');

const router = express.Router();

router.get('/', SettingsController.index);

module.exports = router;
