const express = require('express');
const SubjectsController = require('../../controllers/client/subjects.controller');

const router = express.Router();

router.get('/', SubjectsController.index);

module.exports = router;
