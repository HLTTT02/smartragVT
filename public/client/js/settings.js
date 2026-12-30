(function () {
  const rootEl = document.getElementById('cai-dat-content');
  const form = document.getElementById('settings-main-form');
  const skeletonEl = document.getElementById('settings-skeleton');
  const errorBanner = document.getElementById('settings-error-banner');
  const errorText = document.getElementById('settings-error-text');
  const retryBtn = document.getElementById('settings-retry-btn');

  const saveBar = document.getElementById('settings-save-bar');
  const saveBtn = document.getElementById('settings-save-btn');
  const discardBtn = document.getElementById('settings-discard-btn');
  const resetBtn = document.getElementById('settings-reset-btn');
  const toastEl = document.getElementById('settings-toast');

  if (!form) return;
  const $ = (id) => document.getElementById(id);

  let savedSnapshot = null;
  let isDirty = false;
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

  function setDirty(flag) {
    isDirty = Boolean(flag);
    if (saveBar) saveBar.hidden = !isDirty;
  }

  function getTotalGoalMinutes() {
    const h = Math.max(0, parseInt($('set-goal-hours')?.value || '0', 10) || 0);
    const m = Math.max(0, Math.min(59, parseInt($('set-goal-mins')?.value || '0', 10) || 0));
    return h * 60 + m;
  }

  function updateGoalSummaryAndPresets() {
    const total = getTotalGoalMinutes();
    const errEl = $('set-goal-error');
    const sumEl = $('set-weekly-summary');
    const invalid = total < 1 || total > 4200;

    if (errEl) errEl.hidden = !invalid;
    if (saveBtn) saveBtn.disabled = invalid;

    if (sumEl) {
      const hrs = Math.floor(total / 60);
      const mins = total % 60;
      const human = mins > 0 ? `${hrs} giờ ${mins} phút / tuần` : `${hrs} giờ / tuần`;
      sumEl.textContent = `${total.toLocaleString('vi-VN')} phút (${human})`;
    }

    document.querySelectorAll('.set-preset').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.goalMinutes) === total);
    });
  }

  function setThemeSelection(themeVal, applyImmediately = true) {
    const resolved = themeVal === 'dark' ? 'dark' : 'light';
    if ($('set-theme')) $('set-theme').value = resolved;
    document.querySelectorAll('.set-theme-opt').forEach((btn) => {
      const active = btn.dataset.themeValue === resolved;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', String(active));
    });
    if (applyImmediately) {
      document.documentElement.setAttribute('data-theme', resolved);
    }
  }

  function syncDailyReminderTimeState() {
    const enabled = Boolean($('set-daily-reminder')?.checked);
    const timeInput = $('set-reminder-time');
    const wrap = $('set-reminder-time-wrap');
    if (timeInput) timeInput.disabled = !enabled;
    if (wrap) wrap.classList.toggle('is-disabled', !enabled);
  }

  function applySettingsToForm(s) {
    if (!s) return;
    savedSnapshot = JSON.parse(JSON.stringify(s));

    const totalMins = Math.max(1, Number(s.studyGoals?.weeklyGoalMinutes) || 480);
    if ($('set-goal-hours')) $('set-goal-hours').value = String(Math.floor(totalMins / 60));
    if ($('set-goal-mins')) $('set-goal-mins').value = String(totalMins % 60);

    setThemeSelection(s.appearance?.theme || 'light', true);
    if ($('set-language')) $('set-language').value = s.appearance?.language || 'vi';
    if ($('set-daily-reminder')) $('set-daily-reminder').checked = Boolean(s.appearance?.dailyReminderEnabled);
    if ($('set-reminder-time')) $('set-reminder-time').value = s.appearance?.dailyReminderTime || '19:00';
    if ($('set-fc-reminder')) $('set-fc-reminder').checked = Boolean(s.appearance?.flashcardReminderEnabled);
    if ($('set-weekly-email')) $('set-weekly-email').checked = Boolean(s.appearance?.weeklyEmailReport);

    syncDailyReminderTimeState();
    updateGoalSummaryAndPresets();
    setDirty(false);
  }

  function collectPayload() {
    return {
      studyGoals: {
        weeklyGoalMinutes: getTotalGoalMinutes(),
      },
      appearance: {
        theme: $('set-theme')?.value === 'dark' ? 'dark' : 'light',
        language: 'vi',
        dailyReminderEnabled: Boolean($('set-daily-reminder')?.checked),
        dailyReminderTime: $('set-reminder-time')?.value || '19:00',
        flashcardReminderEnabled: Boolean($('set-fc-reminder')?.checked),
        weeklyEmailReport: Boolean($('set-weekly-email')?.checked),
      },
    };
  }

  // Theme radio buttons -> áp dụng NGAY data-theme
  document.querySelectorAll('.set-theme-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      setThemeSelection(btn.dataset.themeValue, true);
      setDirty(true);
    });
  });

  // Goal quick presets (4h, 8h, 12h)
  document.querySelectorAll('.set-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mins = Number(btn.dataset.goalMinutes || 480);
      if ($('set-goal-hours')) $('set-goal-hours').value = String(Math.floor(mins / 60));
      if ($('set-goal-mins')) $('set-goal-mins').value = String(mins % 60);
      updateGoalSummaryAndPresets();
      setDirty(true);
    });
  });

  $('set-goal-hours')?.addEventListener('input', () => {
    updateGoalSummaryAndPresets();
    setDirty(true);
  });
  $('set-goal-mins')?.addEventListener('input', () => {
    updateGoalSummaryAndPresets();
    setDirty(true);
  });

  $('set-daily-reminder')?.addEventListener('change', () => {
    syncDailyReminderTimeState();
    setDirty(true);
  });
  $('set-reminder-time')?.addEventListener('change', () => setDirty(true));
  $('set-fc-reminder')?.addEventListener('change', () => setDirty(true));
  $('set-weekly-email')?.addEventListener('change', () => setDirty(true));

  // Hủy thay đổi -> khôi phục lại snapshot + theme trước đó
  discardBtn?.addEventListener('click', () => {
    if (savedSnapshot) applySettingsToForm(savedSnapshot);
  });

  // Lưu thay đổi vào user_settings
  saveBtn?.addEventListener('click', async () => {
    const total = getTotalGoalMinutes();
    if (total < 1 || total > 4200) {
      updateGoalSummaryAndPresets();
      showToast('Mục tiêu tuần phải lớn hơn 0 phút (tối đa 70 giờ).', true);
      return;
    }

    saveBtn.disabled = true;
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(collectPayload()),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || 'Không thể lưu cài đặt');
      applySettingsToForm(json.data);
      showToast('Đã lưu cài đặt cá nhân thành công!');
    } catch (err) {
      showToast(err.message || 'Lỗi khi lưu cài đặt', true);
      saveBtn.disabled = false;
    }
  });

  // Khôi phục mặc định (chỉ reset user_settings)
  resetBtn?.addEventListener('click', async () => {
    if (!window.confirm('Khôi phục toàn bộ cài đặt cá nhân về mặc định (8 giờ/tuần, giao diện Sáng)?')) return;
    resetBtn.disabled = true;
    try {
      const res = await fetch('/api/settings/reset', { method: 'POST' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || 'Không thể khôi phục mặc định');
      applySettingsToForm(json.data);
      showToast('Đã khôi phục cài đặt mặc định!');
    } catch (err) {
      showToast(err.message || 'Lỗi khôi phục cài đặt', true);
    } finally {
      resetBtn.disabled = false;
    }
  });

  // Cảnh báo khi rời trang với thay đổi chưa lưu
  window.addEventListener('beforeunload', (e) => {
    if (!isDirty) return;
    e.preventDefault();
    e.returnValue = '';
  });

  async function loadSettings() {
    if (rootEl) rootEl.setAttribute('aria-busy', 'true');
    if (errorBanner) errorBanner.hidden = true;
    if (skeletonEl) skeletonEl.hidden = false;
    form.hidden = true;

    try {
      const res = await fetch('/api/settings');
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.data) {
        throw new Error(json.message || 'Không thể tải cài đặt cá nhân');
      }
      applySettingsToForm(json.data);
      if (skeletonEl) skeletonEl.hidden = true;
      form.hidden = false;
      if (window.lucide) window.lucide.createIcons();
    } catch (err) {
      console.error('loadSettings error:', err);
      if (skeletonEl) skeletonEl.hidden = true;
      if (errorText) errorText.textContent = err.message || 'Không thể tải cài đặt cá nhân.';
      if (errorBanner) errorBanner.hidden = false;
      if (window.lucide) window.lucide.createIcons();
    } finally {
      if (rootEl) rootEl.setAttribute('aria-busy', 'false');
    }
  }

  retryBtn?.addEventListener('click', loadSettings);
  loadSettings();
})();
