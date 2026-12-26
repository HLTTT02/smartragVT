(function () {
  const form = document.getElementById('profile-settings-form');
  const msgEl = document.getElementById('profile-save-msg');

  // Lưu tạm tùy chọn giao diện trên localStorage (sẵn sàng nối PATCH /api/auth/profile sau)
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fullName = document.getElementById('set-fullname')?.value.trim() || '';
    const semester = document.getElementById('set-semester')?.value.trim() || '';
    localStorage.setItem('smartrag_profile_prefs', JSON.stringify({ fullName, semester }));
    if (msgEl) {
      msgEl.textContent = 'Đã lưu tùy chọn cục bộ (sẵn sàng đồng bộ API).';
      setTimeout(() => {
        msgEl.textContent = '';
      }, 3000);
    }
  });
})();
