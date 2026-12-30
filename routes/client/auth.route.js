const express = require('express');
const AuthClientController = require('../../controllers/client/auth.controller');

const router = express.Router();

// [NHÓM A]: khi bật auth thật, redirect về /dashboard nếu user đã đăng nhập
router.get('/login', AuthClientController.login);
router.get('/login/admin', (req, res) => res.redirect('/admin/login'));
router.get('/register', AuthClientController.register);
router.get('/signup', AuthClientController.register);
router.get('/forgot-password', AuthClientController.forgotPassword);

module.exports = router;
