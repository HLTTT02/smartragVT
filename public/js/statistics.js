(function () {
  function getState(row) {
    if (row.status === 'COMPLETED') return 'completed';
    if (row.status === 'IN_PROGRESS' && row.last_studied_at) return 'active';
    return 'not_started';
  }

  async function loadStatistics() {
    const breakdownEl = document.getElementById('stats-breakdown');
    if (!breakdownEl) return;

    try {
      const res = await fetch('/api/subjects');
      const json = await res.json();
      const rows = res.ok && Array.isArray(json.data) ? json.data : [];

      const total = rows.length;
      const active = rows.filter((r) => getState(r) === 'active').length;
      const notStarted = rows.filter((r) => getState(r) === 'not_started').length;
      const completed = rows.filter((r) => getState(r) === 'completed').length;
      const rate = total > 0 ? Math.round((completed / total) * 100) : 0;

      const setText = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
      };

      setText('stat-total', total);
      setText('stat-active', active);
      setText('stat-rate', `${rate}%`);

      if (!total) {
        breakdownEl.innerHTML =
          '<div class="stats-empty">Chưa có dữ liệu môn học để thống kê.</div>';
        return;
      }

      const items = [
        { key: 'active', label: 'Đang học', count: active },
        { key: 'not_started', label: 'Chưa học', count: notStarted },
        { key: 'completed', label: 'Đã hoàn thành', count: completed },
      ];

      breakdownEl.innerHTML = items
        .map((item) => {
          const pct = Math.round((item.count / total) * 100);
          return `
            <div class="bar-row">
              <div class="bar-row__head">
                <span>${item.label}</span>
                <span class="bar-row__meta">${item.count} môn (${pct}%)</span>
              </div>
              <div class="bar-row__track">
                <div class="bar-row__fill bar-row__fill--${item.key}" style="width: ${pct}%;"></div>
              </div>
            </div>
          `;
        })
        .join('');
    } catch (err) {
      console.error('loadStatistics error:', err);
    }
  }

  loadStatistics();
})();
