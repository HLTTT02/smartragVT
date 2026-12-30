(function () {
  'use strict';

  const page = document.getElementById('profile-page');
  if (!page) return;

  const form = document.getElementById('profile-edit-form');
  const saveBtn = document.getElementById('prof-save-btn');
  const toastEl = document.getElementById('prof-toast');
  const avatarImg = document.getElementById('prof-avatar-img');
  const avatarFallback = document.getElementById('prof-avatar-fallback');
  const avatarInput = document.getElementById('prof-input-avatar');
  const clearAvatarBtn = document.getElementById('prof-clear-avatar');
  const studyCard = document.getElementById('prof-study-card');
  const statsErrorEl = document.getElementById('prof-stats-error');
  const statsRetryBtn = document.getElementById('prof-stats-retry');
  const M = window.MetricUI;

  let toastTimer = null;

  function showToast(msg, isError = false) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.toggle('is-error', Boolean(isError));
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 3600);
  }

  function setFieldError(fieldKey, inputId, msg) {
    const errEl = document.getElementById(`err-${fieldKey}`);
    const inputEl = document.getElementById(inputId);
    if (errEl) {
      errEl.textContent = msg || '';
      errEl.hidden = !msg;
    }
    if (inputEl) {
      inputEl.classList.toggle('is-invalid', Boolean(msg));
    }
  }

  function clearAllFieldErrors() {
    setFieldError('displayName', 'prof-input-name', '');
    setFieldError('phone', 'prof-input-phone', '');
    setFieldError('currentSemester', 'prof-input-semester', '');
    setFieldError('avatarUrl', 'prof-input-avatar', '');
  }

  function computeInitials(name) {
    return (
      String(name || '')
        .trim()
        .split(/\s+/)
        .slice(-2)
        .map((w) => w[0] || '')
        .join('')
        .toUpperCase() || 'U'
    );
  }

  function previewAvatar(url, nameForFallback) {
    const trimmed = String(url || '').trim();
    if (avatarFallback && nameForFallback) {
      avatarFallback.textContent = computeInitials(nameForFallback);
    }
    if (clearAvatarBtn) {
      clearAvatarBtn.hidden = !trimmed;
    }
    if (!avatarImg || !avatarFallback) return;

    if (!trimmed) {
      avatarImg.hidden = true;
      avatarFallback.hidden = false;
      return;
    }

    avatarImg.onerror = () => {
      avatarImg.hidden = true;
      avatarFallback.hidden = false;
    };
    avatarImg.onload = () => {
      avatarImg.hidden = false;
      avatarFallback.hidden = true;
    };
    avatarImg.src = trimmed;
  }

  function validateForm() {
    clearAllFieldErrors();
    let ok = true;

    const displayName = (document.getElementById('prof-input-name')?.value || '').trim();
    const phone = (document.getElementById('prof-input-phone')?.value || '').trim();
    const currentSemester = (document.getElementById('prof-input-semester')?.value || '').trim();
    const avatarUrl = (avatarInput?.value || '').trim();

    if (!displayName) {
      setFieldError('displayName', 'prof-input-name', 'Tên hiển thị không được để trống.');
      ok = false;
    } else if (displayName.length > 150) {
      setFieldError('displayName', 'prof-input-name', 'Tên hiển thị tối đa 150 ký tự.');
      ok = false;
    }

    if (phone.length > 20) {
      setFieldError('phone', 'prof-input-phone', 'Số điện thoại tối đa 20 ký tự.');
      ok = false;
    }

    if (currentSemester.length > 100) {
      setFieldError('currentSemester', 'prof-input-semester', 'Học kỳ tối đa 100 ký tự.');
      ok = false;
    }

    if (avatarUrl) {
      try {
        const parsed = new URL(avatarUrl);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          throw new Error('invalid protocol');
        }
      } catch {
        setFieldError('avatarUrl', 'prof-input-avatar', 'Vui lòng nhập đường dẫn URL ảnh hợp lệ (https://...).');
        ok = false;
      }
    }

    return { ok, payload: { displayName, phone, currentSemester, avatarUrl } };
  }

  // Live preview avatar khi nhập URL hoặc bấm xóa ảnh
  avatarInput?.addEventListener('input', () => {
    setFieldError('avatarUrl', 'prof-input-avatar', '');
    previewAvatar(avatarInput.value, document.getElementById('prof-input-name')?.value);
  });

  clearAvatarBtn?.addEventListener('click', () => {
    if (avatarInput) avatarInput.value = '';
    setFieldError('avatarUrl', 'prof-input-avatar', '');
    previewAvatar('', document.getElementById('prof-input-name')?.value);
  });

  document.getElementById('prof-input-name')?.addEventListener('input', (e) => {
    setFieldError('displayName', 'prof-input-name', '');
    if (avatarFallback && !avatarInput?.value.trim()) {
      avatarFallback.textContent = computeInitials(e.target.value);
    }
  });
  document.getElementById('prof-input-phone')?.addEventListener('input', () => setFieldError('phone', 'prof-input-phone', ''));
  document.getElementById('prof-input-semester')?.addEventListener('input', () => setFieldError('currentSemester', 'prof-input-semester', ''));

  // Tải Tóm tắt học tập chỉ đọc từ API hiện có
  async function loadStudySummary() {
    if (studyCard) studyCard.setAttribute('aria-busy', 'true');
    if (statsErrorEl) statsErrorEl.hidden = true;
    try {
      const [dashRes, statsRes] = await Promise.all([
        fetch('/api/dashboard/overview'),
        fetch('/api/statistics/overview?days=90'),
      ]);
      if (!dashRes.ok) throw new Error('Không thể tải tóm tắt học tập');
      const dashJson = await dashRes.json();
      const statsJson = statsRes.ok ? await statsRes.json().catch(() => null) : null;

      const k = dashJson.data?.kpis || {};
      const totalMins =
        statsJson?.data?.studyTime?.totalMinutes ??
        dashJson.data?.weeklyGoal?.studiedMinutes ??
        0;
      const totalHours = Math.round((Number(totalMins) / 60) * 10) / 10;

      if (M) {
        M.setMetric(document.getElementById('prof-stat-subjects'), k.totalSubjects || 0, {
          ariaLabel: `${M.formatNumber(k.totalSubjects || 0)} môn học`,
        });
        M.setMetric(document.getElementById('prof-stat-docs'), k.totalDocuments || 0, {
          ariaLabel: `${M.formatNumber(k.totalDocuments || 0)} tài liệu`,
        });
        M.setMetric(document.getElementById('prof-stat-hours'), totalHours, {
          unit: 'giờ',
          ariaLabel: `${totalHours} giờ học`,
        });
        M.setMetric(document.getElementById('prof-stat-streak'), k.streakDays || 0, {
          unit: 'ngày',
          ariaLabel: `${M.formatNumber(k.streakDays || 0)} ngày chuỗi học`,
        });
      }
    } catch (err) {
      console.error('loadStudySummary error:', err);
      if (statsErrorEl) statsErrorEl.hidden = false;
    } finally {
      if (studyCard) studyCard.setAttribute('aria-busy', 'false');
    }
  }

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (page.dataset.loggedIn !== 'true') return;

    const { ok, payload } = validateForm();
    if (!ok) return;

    if (saveBtn) saveBtn.disabled = true;
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || 'Không thể cập nhật thông tin cá nhân');

      const u = json.data;
      const cardName = document.getElementById('prof-card-name');
      const metaSem = document.getElementById('prof-meta-semester');
      const metaPhone = document.getElementById('prof-meta-phone');
      if (cardName) cardName.textContent = u.display_name;
      if (metaSem) {
        metaSem.textContent = u.current_semester || 'Chưa chọn học kỳ';
        metaSem.classList.toggle('is-muted', !u.current_semester);
      }
      if (metaPhone) {
        metaPhone.textContent = u.phone || 'Chưa cập nhật';
        metaPhone.classList.toggle('is-muted', !u.phone);
      }
      previewAvatar(u.avatar_url || '', u.display_name);

      const greet = document.querySelector('.topbar__greeting');
      if (greet) greet.textContent = `Chào, ${u.display_name}`;
      const semEl = document.querySelector('.topbar__semester');
      if (semEl && u.current_semester) semEl.textContent = u.current_semester;
      const sideName = document.querySelector('.user-card__name');
      if (sideName) sideName.textContent = u.display_name;

      showToast('Đã lưu thông tin cá nhân thành công!');
    } catch (err) {
      showToast(err.message || 'Có lỗi xảy ra khi lưu hồ sơ', true);
    } finally {
      if (saveBtn) saveBtn.disabled = false;
    }
  });

  statsRetryBtn?.addEventListener('click', loadStudySummary);
  loadStudySummary();
})();
