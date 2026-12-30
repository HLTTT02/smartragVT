(function () {
  const page = document.getElementById('quiz-overview-page');
  if (!page) return;

  const $ = (id) => document.getElementById(id);

  let state = null;
  try {
    state = JSON.parse($('quiz-overview-data')?.textContent || 'null');
  } catch (_) {
    state = null;
  }
  if (!state || !state.hasAnyQuizzes) return;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatShortDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm}`;
  }

  function renderKpis(stats) {
    const M = window.MetricUI;
    const totalQ = stats.totalQuizzes ?? 0;
    const totalA = stats.totalAttempts ?? 0;
    const avg = stats.avgScore !== null && stats.avgScore !== undefined ? stats.avgScore : null;
    const best = stats.bestScore !== null && stats.bestScore !== undefined ? stats.bestScore : null;

    M.setMetric($('kpi-total-quizzes'), totalQ, {
      ariaLabel: `${M.formatNumber(totalQ)} bài kiểm tra`,
    });
    M.setMetric($('kpi-total-attempts'), totalA, {
      ariaLabel: `${M.formatNumber(totalA)} lượt làm bài`,
    });
    M.setMetric($('kpi-avg-score'), avg, {
      unit: '%',
      emptyText: 'Chưa có',
      ariaLabel: avg !== null ? `Điểm trung bình ${avg} phần trăm` : 'Chưa có điểm trung bình',
    });
    M.setMetric($('kpi-best-score'), best, {
      unit: '%',
      emptyText: 'Chưa có',
      ariaLabel: best !== null ? `Điểm cao nhất ${best} phần trăm` : 'Chưa có điểm cao nhất',
    });
  }

  function renderScoreChart(history) {
    const box = $('score-chart-box');
    const badge = $('chart-count-badge');
    if (!box) return;
    const rows = Array.isArray(history) ? history : [];
    if (badge) badge.textContent = `${rows.length} lượt`;

    if (!rows.length) {
      box.innerHTML = `
        <div class="qo-sub-empty">
          <span class="material-symbols-outlined" aria-hidden="true">show_chart</span>
          <span>Chưa có lượt làm bài nào. Hãy làm thử một bài kiểm tra để xem biểu đồ điểm.</span>
        </div>
      `;
      return;
    }

    const W = 520;
    const H = 190;
    const padL = 34;
    const padR = 16;
    const padT = 16;
    const padB = 26;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;

    const points = rows.map((row, idx) => {
      const x = rows.length === 1 ? padL + innerW / 2 : padL + (idx / (rows.length - 1)) * innerW;
      const score = Math.max(0, Math.min(100, Number(row.score_percent) || 0));
      const y = padT + innerH - (score / 100) * innerH;
      return { x, y, score, row };
    });

    const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const areaPath =
      points.length > 1
        ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
        : '';

    const gridLines = [100, 50, 0]
      .map((val) => {
        const y = padT + innerH - (val / 100) * innerH;
        return `
          <line class="qo-chart-grid" x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}"></line>
          <text class="qo-chart-axis-label" x="${padL - 8}" y="${y + 4}" text-anchor="end">${val}%</text>
        `;
      })
      .join('');

    const dots = points
      .map(
        (p, idx) => `
          <circle class="qo-chart-dot" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.8" data-point-idx="${idx}"></circle>
          <text class="qo-chart-axis-label" x="${p.x.toFixed(1)}" y="${H - 6}" text-anchor="middle">${escapeHtml(formatShortDate(p.row.completed_at) || `#${idx + 1}`)}</text>
        `
      )
      .join('');

    box.innerHTML = `
      <svg class="qo-chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Biểu đồ điểm các lượt làm bài">
        <defs>
          <linearGradient id="qoChartGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#5236E2" stop-opacity="0.22"></stop>
            <stop offset="100%" stop-color="#5236E2" stop-opacity="0.01"></stop>
          </linearGradient>
        </defs>
        ${gridLines}
        ${areaPath ? `<path d="${areaPath}" fill="url(#qoChartGrad)"></path>` : ''}
        ${points.length > 1 ? `<path class="qo-chart-line" d="${linePath}"></path>` : ''}
        ${dots}
      </svg>
      <div id="qo-chart-tooltip" class="qo-chart-tooltip" hidden></div>
    `;

    const tooltip = $('qo-chart-tooltip');
    box.querySelectorAll('.qo-chart-dot').forEach((dot) => {
      dot.addEventListener('mouseenter', (e) => {
        const p = points[Number(dot.dataset.pointIdx)];
        if (!p || !tooltip) return;
        tooltip.innerHTML = `<strong>${p.score}%</strong> · ${escapeHtml(p.row.quiz_title)}<br>${p.row.correct_answers}/${p.row.total_questions} câu đúng (${escapeHtml(formatShortDate(p.row.completed_at))})`;
        tooltip.hidden = false;
        const rect = box.getBoundingClientRect();
        const left = Math.min(Math.max(e.clientX - rect.left - 60, 8), Math.max(8, rect.width - 190));
        const top = Math.max(e.clientY - rect.top - 54, 4);
        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${top}px`;
      });
      dot.addEventListener('mouseleave', () => {
        if (tooltip) tooltip.hidden = true;
      });
    });
  }

  function renderWeakChapters(weakChapters) {
    const container = $('weak-chapters-list');
    if (!container) return;
    const list = Array.isArray(weakChapters) ? weakChapters : [];

    if (!list.length) {
      container.innerHTML = `
        <div class="qo-sub-empty">
          <span class="material-symbols-outlined" aria-hidden="true">verified</span>
          <span>Chưa ghi nhận chương yếu. Tiếp tục làm bài để hệ thống phân tích.</span>
        </div>
      `;
      return;
    }

    container.innerHTML = list
      .map((ch) => {
        const rate = Math.min(100, Math.max(0, Number(ch.wrong_rate) || 0));
        const retryHref = ch.latest_quiz_id
          ? `/documents/quiz/${encodeURIComponent(ch.latest_quiz_id)}/take`
          : page.dataset.createUrl || '/documents/quiz/new';
        return `
          <div class="qo-weak-item">
            <div class="qo-weak-item__info">
              <div class="qo-weak-item__top">
                <span class="qo-weak-item__title">${escapeHtml(ch.chapter_title)}</span>
              </div>
              <div class="qo-weak-item__meta">
                <span>${escapeHtml(ch.subject_name)}</span>
                <span class="qo-weak-rate">
                  <span class="material-symbols-outlined" aria-hidden="true">error</span>
                  Sai ${rate}% (${ch.wrong_count}/${ch.total_answered})
                </span>
              </div>
              <div class="qo-weak-bar">
                <div class="qo-weak-bar__fill" style="width:${rate}%"></div>
              </div>
            </div>
            <a class="st-soft-btn qo-retry-btn" href="${escapeHtml(retryHref)}">Luyện lại</a>
          </div>
        `;
      })
      .join('');
  }

  function buildScoreBadge(latestScore) {
    if (latestScore === null || latestScore === undefined) {
      return `
        <span class="qo-score-badge qo-score-badge--none">
          <span class="material-symbols-outlined" aria-hidden="true">radio_button_unchecked</span>
          Chưa làm
        </span>
      `;
    }
    const val = Number(latestScore);
    if (val >= 80) {
      return `
        <span class="qo-score-badge qo-score-badge--pass">
          <span class="material-symbols-outlined" aria-hidden="true">check_circle</span>
          Gần nhất: ${val}%
        </span>
      `;
    }
    if (val >= 50) {
      return `
        <span class="qo-score-badge qo-score-badge--mid">
          <span class="material-symbols-outlined" aria-hidden="true">schedule</span>
          Gần nhất: ${val}%
        </span>
      `;
    }
    return `
      <span class="qo-score-badge qo-score-badge--low">
        <span class="material-symbols-outlined" aria-hidden="true">cancel</span>
        Gần nhất: ${val}%
      </span>
    `;
  }

  function renderQuizList(quizzes) {
    const container = $('quiz-list-container');
    const sub = $('quiz-list-subtitle');
    if (!container) return;
    const list = Array.isArray(quizzes) ? quizzes : [];
    if (sub) sub.textContent = `${list.length} bài kiểm tra sẵn sàng ôn tập.`;

    if (!list.length) {
      container.innerHTML = `
        <div class="qo-sub-empty">
          <span class="material-symbols-outlined" aria-hidden="true">filter_list_off</span>
          <span>Không có bài kiểm tra nào thuộc môn học đang chọn.</span>
        </div>
      `;
      return;
    }

    container.innerHTML = list
      .map((q) => {
        const metaParts = [];
        if (q.chapter_title) metaParts.push(escapeHtml(q.chapter_title));
        if (q.document_title) metaParts.push(escapeHtml(q.document_title));
        metaParts.push(`${q.question_count || 0} câu hỏi`);
        if (q.attempt_count > 0) metaParts.push(`${q.attempt_count} lượt làm`);

        return `
          <article class="qo-quiz-row" data-quiz-id="${q.id}">
            <div class="qo-quiz-row__main">
              <h3 class="qo-quiz-row__title">${escapeHtml(q.title)}</h3>
              <div class="qo-quiz-row__meta">
                <span class="qo-subject-tag">${escapeHtml(q.subject_name)}</span>
                <span>${metaParts.join(' · ')}</span>
              </div>
            </div>
            <div class="qo-quiz-row__right">
              ${buildScoreBadge(q.latest_score_percent)}
              <a class="st-primary-btn qo-take-btn" href="/documents/quiz/${encodeURIComponent(q.id)}/take">
                <span class="material-symbols-outlined" aria-hidden="true">play_arrow</span>
                <span>Làm bài</span>
              </a>
              <button type="button" class="qo-del-btn js-delete-quiz" data-quiz-id="${q.id}" title="Xóa bài kiểm tra" aria-label="Xóa bài kiểm tra">
                <span class="material-symbols-outlined" aria-hidden="true">delete</span>
              </button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderAll(ov) {
    state = ov;
    renderKpis(ov.stats || {});
    renderScoreChart(ov.scoreHistory || []);
    renderWeakChapters(ov.weakChapters || []);
    renderQuizList(ov.quizzes || []);
  }

  // Lọc theo môn học qua API /api/quizzes/overview?subjectId=...
  document.querySelectorAll('.qo-filter-pill').forEach((pill) => {
    pill.addEventListener('click', async () => {
      const subjectId = pill.dataset.subjectId || '';
      document.querySelectorAll('.qo-filter-pill').forEach((p) => {
        const active = p === pill;
        p.classList.toggle('is-active', active);
        p.setAttribute('aria-selected', String(active));
      });

      const url = subjectId
        ? `/api/quizzes/overview?subjectId=${encodeURIComponent(subjectId)}`
        : '/api/quizzes/overview';
      try {
        const res = await fetch(url);
        const json = await res.json();
        if (res.ok && json.data) {
          renderAll(json.data);
        }
      } catch (err) {
        console.error('Lỗi lọc bài kiểm tra theo môn:', err);
      }
    });
  });

  // Xóa bài kiểm tra
  $('quiz-list-container')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('.js-delete-quiz');
    if (!btn) return;
    const quizId = btn.dataset.quizId;
    if (!quizId || !window.confirm('Xóa bài kiểm tra này và toàn bộ lịch sử làm bài liên quan?')) return;

    try {
      const res = await fetch(`/api/quizzes/${encodeURIComponent(quizId)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Không thể xóa bài kiểm tra');
      window.location.reload();
    } catch (err) {
      alert(err.message || 'Lỗi khi xóa bài kiểm tra');
    }
  });

  renderAll(state);
})();
