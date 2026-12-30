(function () {
  'use strict';

  if (window.lucide) window.lucide.createIcons();

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function setError(form, fieldName, msg) {
    const errEl = form.querySelector(`[data-error-for="${fieldName}"]`);
    const inp = form.querySelector(`[name="${fieldName}"]`);
    if (errEl) errEl.textContent = msg || '';
    if (inp) inp.classList.toggle('is-invalid', Boolean(msg));
  }

  function showFeedback(el, message, type) {
    if (!el) return;
    el.textContent = message;
    el.className = `auth-feedback is-${type || 'info'}`;
    el.hidden = false;
  }

  async function postJson(url, body) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.message || `HTTP ${res.status}`);
    return json;
  }

  /* 1. Ẩn / Hiện mật khẩu */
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

  /* 2. Thanh đo độ mạnh mật khẩu */
  const regPw = document.getElementById('reg-password');
  const strengthWrap = document.getElementById('pw-strength-wrap');
  const strengthLabel = document.getElementById('pw-strength-label');

  function calcStrength(pw) {
    if (!pw) return 0;
    let score = 0;
    if (pw.length >= 8) score++;
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
    if (/\d/.test(pw)) score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    return Math.max(1, score);
  }

  regPw?.addEventListener('input', () => {
    const level = calcStrength(regPw.value);
    const labels = [
      'Nhập mật khẩu ≥ 8 ký tự (chữ hoa, số)',
      'Độ mạnh: Yếu — nên thêm chữ hoa & số',
      'Độ mạnh: Trung bình',
      'Độ mạnh: Khá tốt',
      'Độ mạnh: Rất mạnh',
    ];
    if (strengthWrap) strengthWrap.dataset.level = String(level);
    if (strengthLabel) strengthLabel.textContent = labels[level];
  });

  /* 3. Form Đăng nhập -> POST /api/auth/login */
  const loginForm = document.getElementById('auth-login-form');
  loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = loginForm.email.value.trim();
    const password = loginForm.password.value;
    let valid = true;

    setError(loginForm, 'email', !EMAIL_RE.test(email) ? 'Vui lòng nhập email hợp lệ.' : '');
    if (!EMAIL_RE.test(email)) valid = false;

    setError(loginForm, 'password', password.length < 6 ? 'Mật khẩu phải từ 6 ký tự trở lên.' : '');
    if (password.length < 6) valid = false;

    if (!valid) return;

    const btn = loginForm.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;
    try {
      await postJson('/api/auth/login', {
        email,
        password,
        remember: Boolean(loginForm.remember?.checked),
      });
      showFeedback(document.getElementById('auth-feedback'), 'Đăng nhập thành công! Đang chuyển vào trang Tổng quan...', 'success');
      window.location.href = '/dashboard';
    } catch (err) {
      showFeedback(document.getElementById('auth-feedback'), err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  function showSideToast(title, desc, durationMs, onDone) {
    const toast = document.getElementById('auth-side-toast');
    const titleEl = document.getElementById('auth-toast-title');
    const descEl = document.getElementById('auth-toast-desc');
    const progEl = document.getElementById('auth-toast-progress');
    if (!toast) {
      if (typeof onDone === 'function') onDone();
      return;
    }
    if (titleEl) titleEl.textContent = title;
    if (descEl) descEl.textContent = desc;
    toast.hidden = false;
    if (progEl) {
      progEl.classList.remove('is-running');
      void progEl.offsetWidth;
      progEl.classList.add('is-running');
    }
    if (window.lucide) window.lucide.createIcons();

    setTimeout(() => {
      toast.hidden = true;
      if (progEl) progEl.classList.remove('is-running');
      if (typeof onDone === 'function') onDone();
    }, durationMs || 5000);
  }

  /* 4. Form Đăng ký -> POST /api/auth/register -> hiện toast 5s -> chuyển /login */
  const registerForm = document.getElementById('auth-register-form');
  registerForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const displayName = registerForm.displayName.value.trim();
    const semester = registerForm.semester?.value.trim() || '';
    const email = registerForm.email.value.trim();
    const password = registerForm.password.value;
    const confirm = registerForm.confirmPassword.value;
    const terms = registerForm.terms.checked;
    let valid = true;

    setError(registerForm, 'displayName', displayName.length < 2 ? 'Vui lòng nhập họ tên.' : '');
    if (displayName.length < 2) valid = false;

    setError(registerForm, 'email', !EMAIL_RE.test(email) ? 'Email không hợp lệ.' : '');
    if (!EMAIL_RE.test(email)) valid = false;

    setError(registerForm, 'password', password.length < 6 ? 'Mật khẩu cần tối thiểu 6 ký tự.' : '');
    if (password.length < 6) valid = false;

    setError(registerForm, 'confirmPassword', confirm !== password ? 'Mật khẩu xác nhận chưa khớp.' : '');
    if (confirm !== password) valid = false;

    setError(registerForm, 'terms', !terms ? 'Vui lòng đồng ý điều khoản sử dụng.' : '');
    if (!terms) valid = false;

    if (!valid) return;

    const btn = registerForm.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;
    try {
      await postJson('/api/auth/register', { displayName, email, password, currentSemester: semester });
      registerForm.reset();
      showSideToast(
        'Đăng ký thành công',
        'Tài khoản đã được tạo! Sẽ tự động chuyển sang trang đăng nhập sau 5 giây...',
        5000,
        () => {
          window.location.href = '/login';
        }
      );
    } catch (err) {
      showFeedback(document.getElementById('auth-feedback'), err.message, 'error');
      if (btn) btn.disabled = false;
    }
  });

  /* 5. Luồng 3 bước Quên mật khẩu -> /api/auth/forgot-password, /verify-otp, /reset-password */
  const step1 = document.getElementById('forgot-step-1');
  const step2 = document.getElementById('forgot-step-2');
  const step3 = document.getElementById('forgot-step-3');
  const doneBox = document.getElementById('forgot-done');
  const otpBoxes = Array.from(document.querySelectorAll('.auth-otp-box'));
  const resendBtn = document.getElementById('otp-resend-btn');
  let countdownEl = document.getElementById('otp-countdown');
  let timer = null;
  let resetEmail = '';
  let verifiedOtp = '';

  function goStep(stepNum) {
    if (step1) step1.hidden = stepNum !== 1;
    if (step2) step2.hidden = stepNum !== 2;
    if (step3) step3.hidden = stepNum !== 3;
    if (doneBox) doneBox.hidden = stepNum !== 4;

    document.querySelectorAll('[data-step-dot]').forEach((dot) => {
      const n = Number(dot.dataset.stepDot);
      dot.classList.toggle('is-active', n === stepNum);
      dot.classList.toggle('is-done', n < stepNum);
    });
  }

  function startCountdown() {
    clearInterval(timer);
    let sec = 60;
    if (resendBtn) {
      resendBtn.disabled = true;
      resendBtn.innerHTML = 'Gửi lại mã sau <span id="otp-countdown">60s</span>';
      countdownEl = document.getElementById('otp-countdown');
    }
    timer = setInterval(() => {
      sec -= 1;
      if (sec <= 0) {
        clearInterval(timer);
        if (resendBtn) {
          resendBtn.disabled = false;
          resendBtn.textContent = 'Gửi lại mã OTP';
        }
      } else if (countdownEl) {
        countdownEl.textContent = `${sec}s`;
      }
    }, 1000);
  }

  otpBoxes.forEach((box, idx) => {
    box.addEventListener('input', () => {
      box.value = box.value.replace(/\D/g, '').slice(0, 1);
      if (box.value && idx < otpBoxes.length - 1) otpBoxes[idx + 1].focus();
    });
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !box.value && idx > 0) otpBoxes[idx - 1].focus();
    });
    box.addEventListener('paste', (e) => {
      const pasted = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
      if (!pasted) return;
      e.preventDefault();
      pasted.split('').forEach((ch, i) => {
        if (otpBoxes[i]) otpBoxes[i].value = ch;
      });
      otpBoxes[Math.min(pasted.length, 5)]?.focus();
    });
  });

  step1?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = step1.email.value.trim();
    if (!EMAIL_RE.test(email)) {
      setError(step1, 'email', 'Vui lòng nhập email hợp lệ.');
      return;
    }
    setError(step1, 'email', '');
    try {
      await postJson('/api/auth/forgot-password', { email });
      resetEmail = email;
      const targetEl = document.getElementById('forgot-target-email');
      if (targetEl) targetEl.textContent = email;
      goStep(2);
      startCountdown();
      showFeedback(
        document.getElementById('forgot-fb-2'),
        'Mã OTP 6 chữ số đã được gửi tới email của bạn. Vui lòng kiểm tra hộp thư (kể cả mục Spam).',
        'info'
      );
      otpBoxes[0]?.focus();
    } catch (err) {
      showFeedback(document.getElementById('forgot-fb-1'), err.message, 'error');
    }
  });

  document.getElementById('otp-change-email')?.addEventListener('click', () => goStep(1));

  resendBtn?.addEventListener('click', async () => {
    if (!resetEmail) return;
    try {
      await postJson('/api/auth/forgot-password', { email: resetEmail });
      startCountdown();
      showFeedback(
        document.getElementById('forgot-fb-2'),
        'Đã gửi lại mã OTP mới tới email của bạn.',
        'info'
      );
    } catch (err) {
      showFeedback(document.getElementById('forgot-fb-2'), err.message, 'error');
    }
  });

  step2?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const otp = otpBoxes.map((b) => b.value).join('');
    if (otp.length < 6) {
      setError(step2, 'otp', 'Vui lòng nhập đủ 6 chữ số OTP.');
      return;
    }
    setError(step2, 'otp', '');
    try {
      await postJson('/api/auth/verify-otp', { email: resetEmail, otp });
      verifiedOtp = otp;
      goStep(3);
    } catch (err) {
      showFeedback(document.getElementById('forgot-fb-2'), err.message, 'error');
    }
  });

  step3?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = step3.newPassword.value;
    const cf = step3.confirmNewPassword.value;
    let ok = true;
    setError(step3, 'newPassword', pw.length < 6 ? 'Mật khẩu mới cần tối thiểu 6 ký tự.' : '');
    if (pw.length < 6) ok = false;
    setError(step3, 'confirmNewPassword', cf !== pw ? 'Mật khẩu xác nhận chưa khớp.' : '');
    if (cf !== pw) ok = false;
    if (!ok) return;

    try {
      await postJson('/api/auth/reset-password', {
        email: resetEmail,
        otp: verifiedOtp,
        newPassword: pw,
      });
      goStep(4);
    } catch (err) {
      showFeedback(document.getElementById('forgot-fb-3'), err.message, 'error');
    }
  });
})();
