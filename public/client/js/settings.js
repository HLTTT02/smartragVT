(function () {
  const form = document.getElementById('settings-main-form');
  if (!form) return;

  const $ = (id) => document.getElementById(id);
  const saveBtn = $('settings-save-btn');
  const resetBtn = $('settings-reset-btn');
  const feedbackEl = $('settings-feedback');
  const navBtns = document.querySelectorAll('[data-set-tab]');
  const panels = document.querySelectorAll('[data-panel]');

  let isDirty = false;

  function showFeedback(msg, isError = false) {
    if (!feedbackEl) return;
    feedbackEl.hidden = !msg;
    feedbackEl.textContent = msg || '';
    feedbackEl.classList.toggle('is-error', Boolean(isError));
  }

  function markDirty(dirty = true) {
    isDirty = dirty;
    if (saveBtn) saveBtn.disabled = !dirty;
  }

  function updateWeeklyHint() {
    const mins = Number($('set-weekly-goal')?.value || 480);
    const hrs = (mins / 60).toFixed(1).replace(/\.0$/, '');
    const hint = $('set-weekly-hours-hint');
    if (hint) hint.textContent = `~${hrs} giờ / tuần`;
  }

  function applySettingsToForm(s) {
    if (!s) return;
    if ($('set-display-name')) $('set-display-name').value = s.profile?.displayName || '';
    if ($('set-semester')) $('set-semester').value = s.profile?.currentSemester || '';

    if ($('set-weekly-goal')) $('set-weekly-goal').value = s.studyGoals?.weeklyGoalMinutes ?? 480;

    if ($('set-theme')) $('set-theme').value = s.appearance?.theme || 'light';
    if ($('set-language')) $('set-language').value = s.appearance?.language || 'vi';
    if ($('set-daily-reminder')) $('set-daily-reminder').checked = Boolean(s.appearance?.dailyReminderEnabled);
    if ($('set-reminder-time')) $('set-reminder-time').value = s.appearance?.dailyReminderTime || '19:00';
    if ($('set-fc-reminder')) $('set-fc-reminder').checked = Boolean(s.appearance?.flashcardReminderEnabled);
    if ($('set-weekly-email')) $('set-weekly-email').checked = Boolean(s.appearance?.weeklyEmailReport);

    updateWeeklyHint();
    markDirty(false);
  }

  function syncChromeUi(s) {
    if (s.appearance?.theme) {
      document.documentElement.setAttribute('data-theme', s.appearance.theme);
    }
    if (s.profile?.displayName) {
      const greeting = document.querySelector('.topbar__greeting');
      if (greeting) greeting.textContent = `Chào, ${s.profile.displayName}`;
      const sideName = document.querySelector('.user-card__name');
      if (sideName) sideName.textContent = s.profile.displayName;
    }
    if (s.profile?.currentSemester) {
      const sem = document.querySelector('.topbar__semester');
      if (sem) sem.textContent = s.profile.currentSemester;
    }
  }

  function collectPayload() {
    return {
      profile: {
        displayName: $('set-display-name')?.value.trim() || undefined,
        currentSemester: $('set-semester')?.value.trim() || undefined,
      },
      studyGoals: {
        weeklyGoalMinutes: Number($('set-weekly-goal')?.value || 480),
      },
      appearance: {
        theme: $('set-theme')?.value || 'light',
        language: $('set-language')?.value || 'vi',
        dailyReminderEnabled: Boolean($('set-daily-reminder')?.checked),
        dailyReminderTime: $('set-reminder-time')?.value || '19:00',
        flashcardReminderEnabled: Boolean($('set-fc-reminder')?.checked),
        weeklyEmailReport: Boolean($('set-weekly-email')?.checked),
      },
    };
  }

  // Tab switching
  navBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.setTab;
      navBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      panels.forEach((p) => {
        p.hidden = p.dataset.panel !== target;
      });
    });
  });

  form.addEventListener('input', () => {
    updateWeeklyHint();
    markDirty(true);
  });
  form.addEventListener('change', () => {
    markDirty(true);
    if ($('set-theme')) {
      document.documentElement.setAttribute('data-theme', $('set-theme').value);
    }
  });

  saveBtn?.addEventListener('click', async () => {
    if (!isDirty) return;
    saveBtn.disabled = true;
    showFeedback('Đang lưu cài đặt...');
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(collectPayload()),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || 'Không thể lưu cài đặt');
      applySettingsToForm(json.data);
      syncChromeUi(json.data);
      showFeedback('Đã lưu cài đặt thành công vào PostgreSQL!');
    } catch (err) {
      showFeedback(err.message || 'Lỗi khi lưu cài đặt', true);
      saveBtn.disabled = false;
    }
  });

  resetBtn?.addEventListener('click', async () => {
    if (!window.confirm('Khôi phục toàn bộ cài đặt về mặc định?')) return;
    resetBtn.disabled = true;
    try {
      const res = await fetch('/api/settings/reset', { method: 'POST' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || 'Không thể khôi phục mặc định');
      applySettingsToForm(json.data);
      syncChromeUi(json.data);
      showFeedback('Đã khôi phục toàn bộ cài đặt về mặc định!');
    } catch (err) {
      showFeedback(err.message || 'Lỗi khôi phục cài đặt', true);
    } finally {
      resetBtn.disabled = false;
    }
  });

  async function loadSettings() {
    try {
      const res = await fetch('/api/settings');
      const json = await res.json();
      if (res.ok && json.data) {
        applySettingsToForm(json.data);
      }
    } catch (err) {
      console.error('loadSettings error:', err);
    }
  }

  loadSettings();
})();
