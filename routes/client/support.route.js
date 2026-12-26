const express = require('express');
const SupportController = require('../../controllers/client/support.controller');

const router = express.Router();

router.get('/', SupportController.index);

module.exports = router;
