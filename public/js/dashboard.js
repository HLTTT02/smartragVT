(function () {
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getState(row) {
    if (row.status === 'COMPLETED') return 'completed';
    if (row.status === 'IN_PROGRESS' && row.last_studied_at) return 'active';
    return 'not_started';
  }

  async function loadDashboard() {
    const listEl = document.getElementById('dash-subjects-list');
    if (!listEl) return;

    try {
      const res = await fetch('/api/subjects');
      const json = await res.json();
      const rows = res.ok && Array.isArray(json.data) ? json.data : [];

      const active = rows.filter((r) => getState(r) === 'active').length;
      const notStarted = rows.filter((r) => getState(r) === 'not_started').length;
      const completed = rows.filter((r) => getState(r) === 'completed').length;

      const setText = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
      };

      setText('kpi-total-subjects', rows.length);
      setText('kpi-active-subjects', active);
      setText('kpi-not-started', notStarted);
      setText('kpi-completed-subjects', completed);
      setText(
        'dash-recent-sub',
        rows.length ? `${rows.length} môn học trong hệ thống` : 'Chưa có môn học nào'
      );

      if (!rows.length) {
        listEl.innerHTML =
          '<div class="dash-empty">Chưa có môn học nào. Hãy vào mục Môn học để tạo môn đầu tiên.</div>';
        return;
      }

      const labels = {
        not_started: 'Chưa học',
        active: 'Đang học',
        completed: 'Đã hoàn thành',
      };

      listEl.innerHTML = rows
        .map((r) => {
          const state = getState(r);
          const icon = r.icon === '</>' ? 'code-2' : r.icon || 'book-open';
          return `
            <a class="dash-item" href="/subjects">
              <div class="dash-item__left">
                <span class="dash-item__icon"><i data-lucide="${escapeHtml(icon)}" aria-hidden="true"></i></span>
                <span class="dash-item__name">${escapeHtml(r.name)}</span>
              </div>
              <span class="dash-item__badge dash-item__badge--${state}">${labels[state]}</span>
            </a>
          `;
        })
        .join('');

      if (window.lucide) window.lucide.createIcons();
    } catch (err) {
      console.error('loadDashboard error:', err);
    }
  }

  loadDashboard();
})();
