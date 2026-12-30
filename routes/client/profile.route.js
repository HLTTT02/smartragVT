const express = require('express');
const ProfileController = require('../../controllers/client/profile.controller');

const router = express.Router();

router.get('/', ProfileController.index);

module.exports = router;
