(function () {
  'use strict';

  if (window.lucide) window.lucide.createIcons();

  function getCookie(name) {
    const parts = (`; ${document.cookie}`).split(`; ${name}=`);
    if (parts.length === 2) return decodeURIComponent(parts.pop().split(';').shift() || '');
    return '';
  }

  document.querySelectorAll('[data-toggle-pw]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.togglePw);
      if (!target) return;
      const isHidden = target.type === 'password';
      target.type = isHidden ? 'text' : 'password';
      btn.innerHTML = `<i data-lucide="${isHidden ? 'eye-off' : 'eye'}" aria-hidden="true"></i>`;
      if (window.lucide) window.lucide.createIcons();
    });
  });

  /* ---- 1. Admin Login Form ---- */
  const loginForm = document.getElementById('admin-login-form');
  if (loginForm) {
    const feedbackEl = document.getElementById('admin-login-feedback');
    const submitBtn = document.getElementById('admin-login-btn');

    const setErr = (field, msg) => {
      const errEl = loginForm.querySelector(`[data-error-for="${field}"]`);
      const inp = loginForm.querySelector(`[name="${field}"]`);
      if (errEl) errEl.textContent = msg || '';
      if (inp) inp.classList.toggle('is-invalid', Boolean(msg));
    };

    const showFeedback = (message, type) => {
      if (!feedbackEl) return;
      feedbackEl.textContent = message;
      feedbackEl.className = `adml-feedback is-${type || 'error'}`;
      feedbackEl.hidden = false;
    };

    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = loginForm.username.value.trim();
      const password = loginForm.password.value;
      let valid = true;

      setErr('username', !username ? 'Vui lòng nhập tên đăng nhập hoặc email.' : '');
      if (!username) valid = false;
      setErr('password', password.length < 4 ? 'Vui lòng nhập mật khẩu.' : '');
      if (password.length < 4) valid = false;
      if (!valid) return;

      if (submitBtn) submitBtn.disabled = true;
      try {
        const res = await fetch('/api/admin/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username,
            password,
            remember: Boolean(loginForm.remember?.checked),
          }),
        });
        const json = await res.json().catch(() => ({}));

        if (!res.ok) {
          showFeedback(json.message || 'Thông tin đăng nhập không chính xác.', 'error');
          return;
        }

        const mustChange = Boolean(json.data?.admin?.mustChangePassword);
        showFeedback(
          mustChange
            ? 'Đăng nhập thành công. Đang chuyển tới trang đổi mật khẩu lần đầu...'
            : 'Đăng nhập thành công! Đang chuyển vào Cổng Quản Trị...',
          'success'
        );
        window.location.href = mustChange ? '/admin/change-password' : '/admin';
      } catch {
        showFeedback('Không thể kết nối máy chủ. Vui lòng thử lại.', 'error');
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });
  }

  /* ---- 2. Admin Forced / Self Change Password Form ---- */
  const cpwForm = document.getElementById('admin-change-pw-form');
  if (cpwForm) {
    const feedbackEl = document.getElementById('admin-cpw-feedback');
    const submitBtn = document.getElementById('admin-cpw-btn');

    const setErr = (field, msg) => {
      const errEl = cpwForm.querySelector(`[data-error-for="${field}"]`);
      const inp = cpwForm.querySelector(`[name="${field}"]`);
      if (errEl) errEl.textContent = msg || '';
      if (inp) inp.classList.toggle('is-invalid', Boolean(msg));
    };

    const showFeedback = (message, type) => {
      if (!feedbackEl) return;
      feedbackEl.textContent = message;
      feedbackEl.className = `adml-feedback is-${type || 'error'}`;
      feedbackEl.hidden = false;
    };

    cpwForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const currentPassword = cpwForm.currentPassword.value;
      const newPassword = cpwForm.newPassword.value;
      const confirmPassword = cpwForm.confirmPassword.value;
      let valid = true;

      setErr('currentPassword', !currentPassword ? 'Vui lòng nhập mật khẩu hiện tại.' : '');
      if (!currentPassword) valid = false;

      setErr('newPassword', newPassword.length < 6 ? 'Mật khẩu mới cần tối thiểu 6 ký tự.' : '');
      if (newPassword.length < 6) valid = false;

      setErr('confirmPassword', newPassword !== confirmPassword ? 'Xác nhận mật khẩu không khớp.' : '');
      if (newPassword !== confirmPassword) valid = false;

      if (!valid) return;

      if (submitBtn) submitBtn.disabled = true;
      try {
        const headers = { 'Content-Type': 'application/json' };
        const csrf = getCookie('admin_csrf');
        if (csrf) headers['X-CSRF-Token'] = csrf;

        const res = await fetch('/api/admin/auth/change-password', {
          method: 'POST',
          headers,
          body: JSON.stringify({ currentPassword, newPassword }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          showFeedback(json.message || 'Không thể đổi mật khẩu.', 'error');
          return;
        }
        showFeedback('Đã đổi mật khẩu thành công! Đang chuyển vào Cổng Quản Trị...', 'success');
        setTimeout(() => {
          window.location.href = '/admin';
        }, 700);
      } catch {
        showFeedback('Không thể kết nối máy chủ. Vui lòng thử lại.', 'error');
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });

    document.getElementById('adml-logout-link')?.addEventListener('click', async () => {
      try {
        await fetch('/api/admin/auth/logout', { method: 'POST' });
      } catch {}
      window.location.href = '/admin/login';
    });
  }
})();
