(function () {
  const form = document.getElementById('support-feedback-form');
  const msgEl = document.getElementById('sup-msg');

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    form.reset();
    if (msgEl) {
      msgEl.textContent = 'Cảm ơn bạn! Phản hồi đã được ghi nhận.';
      setTimeout(() => {
        msgEl.textContent = '';
      }, 3500);
    }
  });
})();
