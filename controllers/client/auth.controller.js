const AuthClientController = {
  login(req, res) {
    return res.render('client/pages/auth/login', {
      pageTitle: 'Đăng nhập',
      authMode: 'login',
    });
  },

  register(req, res) {
    return res.render('client/pages/auth/register', {
      pageTitle: 'Đăng ký tài khoản',
      authMode: 'register',
    });
  },

  forgotPassword(req, res) {
    return res.render('client/pages/auth/forgot-password', {
      pageTitle: 'Quên mật khẩu',
      authMode: 'forgot',
    });
  },
};

module.exports = AuthClientController;
