/* Study Tool Shell — JS dùng chung: menu đổi tài liệu nguồn */
(function () {
  const pickerBtn = document.getElementById('doc-picker-btn');
  const pickerMenu = document.getElementById('doc-picker-menu');
  if (!pickerBtn || !pickerMenu) return;

  const searchInput = document.getElementById('doc-picker-search');
  const noResult = document.getElementById('doc-picker-noresult');
  const items = Array.from(pickerMenu.querySelectorAll('.st-picker__item'));

  function filter(query) {
    const q = String(query || '').trim().toLowerCase();
    let visible = 0;
    items.forEach((item) => {
      const match = !q || (item.getAttribute('data-search-text') || '').includes(q);
      item.hidden = !match;
      if (match) visible += 1;
    });
    if (noResult) noResult.hidden = visible > 0;
  }

  function setOpen(open) {
    pickerMenu.hidden = !open;
    pickerBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      if (searchInput) searchInput.value = '';
      filter('');
      setTimeout(() => searchInput?.focus(), 10);
    }
  }

  pickerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(pickerMenu.hidden);
  });

  pickerMenu.addEventListener('click', (e) => e.stopPropagation());
  searchInput?.addEventListener('input', () => filter(searchInput.value));

  searchInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const first = items.find((item) => !item.hidden);
      if (first) window.location.href = first.getAttribute('href');
    }
  });

  document.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setOpen(false);
  });
})();
