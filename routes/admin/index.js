const express = require('express');
const AdminController = require('../../controllers/admin/admin.controller');
// const { authenticate } = require('../../middlewares/auth.middleware');
// const { authorize } = require('../../middlewares/role.middleware');
// const ROLES = require('../../core/constants/roles');

const router = express.Router();

// FE Preview Mode: tạm bỏ check quyền admin để test giao diện /admin trực tiếp
// router.use(authenticate, authorize(ROLES.ADMIN));
router.get('/', AdminController.dashboard);

module.exports = router;
