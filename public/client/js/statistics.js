(function () {
  const rangeGroup = document.getElementById('stats-range-group');
  const subjectFilter = document.getElementById('stats-subject-filter');
  const errorBox = document.getElementById('stats-error-box');
  const errorTextEl = document.getElementById('stats-error-text');
  const retryBtn = document.getElementById('stats-retry-btn');
  const newUserEmptyEl = document.getElementById('stats-new-user-empty');
  const filterEmptyEl = document.getElementById('stats-filter-empty');
  const resetFilterBtn = document.getElementById('stats-reset-filter-btn');
  const mainContentEl = document.getElementById('stats-main-content');
  const tooltipEl = document.getElementById('stats-chart-tooltip');

  if (!rangeGroup) return;

  let activeDays = 7;
  let activeSubjectId = '';
  let subjectsLoaded = false;

  const ACTIVITY_LIST = [
    { key: 'READ_DOC', label: 'Đọc tài liệu' },
    { key: 'FLASHCARD', label: 'Flashcard' },
    { key: 'QUIZ', label: 'Quiz' },
    { key: 'AI_CHAT', label: 'Hỏi đáp AI' },
  ];

  const RING_CIRCUMFERENCE = 2 * Math.PI * 56; // 351.858

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function formatVnDateTime(iso) {
    if (!iso) return 'Chưa học';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Chưa học';
    try {
      return new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(d);
    } catch {
      return d.toLocaleDateString('vi-VN');
    }
  }

  function formatDurationMs(ms) {
    if (ms === null || ms === undefined || Number.isNaN(Number(ms)) || Number(ms) <= 0) {
      return 'Chưa có';
    }
    const sec = Number(ms) / 1000;
    return sec < 10 ? `${sec.toFixed(1).replace('.', ',')} giây` : `${Math.round(sec)} giây`;
  }

  // ---- Shared floating tooltip ----
  function showTooltip(targetEl, html) {
    if (!tooltipEl || !targetEl) return;
    tooltipEl.innerHTML = html;
    tooltipEl.hidden = false;
    const rect = targetEl.getBoundingClientRect();
    const tipRect = tooltipEl.getBoundingClientRect();
    let left = rect.left + rect.width / 2 - tipRect.width / 2;
    let top = rect.top - tipRect.height - 8;
    if (left < 8) left = 8;
    if (left + tipRect.width > window.innerWidth - 8) left = window.innerWidth - tipRect.width - 8;
    if (top < 8) top = rect.bottom + 8;
    tooltipEl.style.left = `${Math.round(left)}px`;
    tooltipEl.style.top = `${Math.round(top)}px`;
  }

  function hideTooltip() {
    if (tooltipEl) tooltipEl.hidden = true;
  }

  // ---- Render Stacked Daily Study Chart ----
  function renderDailyStudyChart(studyTime, M) {
    const legendEl = document.getElementById('stats-activity-legend');
    const chartEl = document.getElementById('stats-daily-chart');
    const srEl = document.getElementById('stats-daily-sr');

    const actTotals = Object.fromEntries((studyTime.activities || []).map((a) => [a.type, a]));
    if (legendEl) {
      legendEl.innerHTML = ACTIVITY_LIST.map((a) => {
        const mins = actTotals[a.key]?.minutes || 0;
        return `
          <span class="stats-legend__item">
            <span class="stats-swatch act-seg--${a.key}" aria-hidden="true"></span>
            <span>${a.label} (${M.formatNumber(mins)}p)</span>
          </span>
        `;
      }).join('');
    }

    if (!chartEl) return;
    const series = studyTime.dailySeries || [];
    const visible = activeDays > 14 ? series.slice(-14) : series;
    const hasStudy = visible.some((d) => (d.minutes || 0) > 0);

    if (!hasStudy) {
      chartEl.innerHTML = '<div class="stats-empty" style="width:100%">Chưa có phiên học nào trong khoảng thời gian này.</div>';
      if (srEl) srEl.textContent = 'Chưa có dữ liệu thời gian học trong khoảng thời gian đã chọn.';
      return;
    }

    const maxMin = Math.max(10, ...visible.map((d) => d.minutes || 0));
    chartEl.innerHTML = visible
      .map((d, idx) => {
        const shortDate = d.date.slice(5).split('-').reverse().join('/');
        const total = d.minutes || 0;
        const byAct = d.byActivity || {};
        const segs = ACTIVITY_LIST.filter((a) => (byAct[a.key] || 0) > 0)
          .map((a) => {
            const pct = Math.max(4, Math.round(((byAct[a.key] || 0) / maxMin) * 100));
            return `<span class="daily-bar-seg act-seg--${a.key}" style="height:${pct}%"></span>`;
          })
          .join('');
        return `
          <button type="button" class="daily-col" data-day-idx="${idx}" aria-label="Ngày ${escapeHtml(shortDate)}: ${total} phút">
            <span class="daily-bar-track">${segs || '<span class="daily-bar-empty"></span>'}</span>
            <span class="daily-lbl">${escapeHtml(shortDate)}</span>
          </button>
        `;
      })
      .join('');

    chartEl.querySelectorAll('.daily-col').forEach((btn) => {
      const d = visible[Number(btn.dataset.dayIdx)];
      if (!d) return;
      const byAct = d.byActivity || {};
      const lines = ACTIVITY_LIST.filter((a) => (byAct[a.key] || 0) > 0)
        .map((a) => `<div class="stats-tooltip__line">${a.label}: ${M.formatNumber(byAct[a.key])} phút</div>`)
        .join('');
      const html = `
        <div class="stats-tooltip__title">${escapeHtml(d.date.split('-').reverse().join('/'))} · ${M.formatNumber(d.minutes)} phút</div>
        ${lines || '<div class="stats-tooltip__line">Không có phiên học</div>'}
      `;
      btn.addEventListener('mouseenter', () => showTooltip(btn, html));
      btn.addEventListener('focus', () => showTooltip(btn, html));
      btn.addEventListener('mouseleave', hideTooltip);
      btn.addEventListener('blur', hideTooltip);
    });

    if (srEl) {
      srEl.textContent = `Biểu đồ cột thời gian học ${visible.length} ngày gần nhất. Tổng ${studyTime.totalMinutes} phút, trung bình ${studyTime.avgMinutesPerDay} phút mỗi ngày.`;
    }
  }

  // ---- Render Weekly Goal Ring ----
  function renderWeeklyGoal(weeklyGoal, M) {
    const arcEl = document.getElementById('stats-goal-arc');
    const pct = Math.max(0, Math.min(100, Number(weeklyGoal?.percent) || 0));
    if (arcEl) {
      arcEl.style.strokeDasharray = String(RING_CIRCUMFERENCE.toFixed(2));
      arcEl.style.strokeDashoffset = String((RING_CIRCUMFERENCE * (1 - pct / 100)).toFixed(2));
    }
    setText('stats-goal-pct', `${pct}%`);
    setText('stats-goal-studied', `${M.formatNumber(weeklyGoal?.studiedMinutes || 0)} phút`);
    setText('stats-goal-target', `${M.formatNumber(weeklyGoal?.goalMinutes || 480)} phút`);

    const noteEl = document.getElementById('stats-goal-note');
    if (noteEl) {
      if ((weeklyGoal?.studiedMinutes || 0) === 0) {
        noteEl.textContent = 'Chưa ghi nhận phiên học nào trong tuần này.';
      } else if ((weeklyGoal?.remainingMinutes || 0) <= 0) {
        noteEl.textContent = 'Tuyệt vời! Bạn đã hoàn thành mục tiêu học tập tuần này.';
      } else {
        noteEl.textContent = `Còn ${M.formatNumber(weeklyGoal.remainingMinutes)} phút nữa để đạt mục tiêu tuần.`;
      }
    }
  }

  // ---- Render Quiz Score Line Chart (Pure SVG) ----
  function renderQuizLineChart(quizzes, M) {
    const wrapEl = document.getElementById('stats-quiz-line-chart');
    const srEl = document.getElementById('stats-quiz-sr');
    const bestEl = document.getElementById('stats-quiz-best');

    if (bestEl) {
      if (quizzes.bestScorePercent !== null && quizzes.bestScorePercent !== undefined) {
        bestEl.textContent = `Cao nhất: ${quizzes.bestScorePercent}%`;
        bestEl.hidden = false;
      } else {
        bestEl.hidden = true;
      }
    }

    if (!wrapEl) return;
    const attempts = Array.isArray(quizzes.attemptsSeries) ? quizzes.attemptsSeries : [];
    if (!attempts.length) {
      wrapEl.innerHTML = '<div class="stats-empty" style="width:100%">Chưa có lượt làm Quiz nào trong khoảng thời gian này.</div>';
      if (srEl) srEl.textContent = 'Chưa có lượt làm bài kiểm tra trong khoảng thời gian đã chọn.';
      return;
    }

    const W = 480;
    const H = 180;
    const padL = 34;
    const padR = 16;
    const padT = 14;
    const padB = 26;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;

    const pts = attempts.map((a, i) => {
      const x = attempts.length === 1 ? padL + innerW / 2 : padL + (i / (attempts.length - 1)) * innerW;
      const score = Math.max(0, Math.min(100, Number(a.score_percent) || 0));
      const y = padT + innerH * (1 - score / 100);
      return { x, y, score, a };
    });

    const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const areaPath =
      pts.length > 1
        ? `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${(padT + innerH).toFixed(1)} L${pts[0].x.toFixed(1)},${(padT + innerH).toFixed(1)} Z`
        : '';

    const gridLines = [0, 25, 50, 75, 100]
      .map((val) => {
        const y = padT + innerH * (1 - val / 100);
        return `
          <line class="quiz-svg__grid" x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}"></line>
          <text class="quiz-svg__axis-lbl" x="${padL - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end">${val}%</text>
        `;
      })
      .join('');

    const labelStep = Math.max(1, Math.ceil(pts.length / 6));
    const xLabels = pts
      .filter((_, i) => i % labelStep === 0 || i === pts.length - 1)
      .map((p) => {
        const dStr = (p.a.completed_date || '').slice(5).split('-').reverse().join('/');
        return `<text class="quiz-svg__axis-lbl" x="${p.x.toFixed(1)}" y="${H - 6}" text-anchor="middle">${escapeHtml(dStr)}</text>`;
      })
      .join('');

    const circles = pts
      .map(
        (p, idx) =>
          `<circle class="quiz-svg__pt" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" tabindex="0" data-pt-idx="${idx}" aria-label="${escapeHtml(p.a.quiz_title)}: ${p.score}%"></circle>`
      )
      .join('');

    wrapEl.innerHTML = `
      <svg class="quiz-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Biểu đồ đường điểm Quiz theo thời gian">
        ${gridLines}
        ${areaPath ? `<path class="quiz-svg__area" d="${areaPath}"></path>` : ''}
        ${pts.length > 1 ? `<path class="quiz-svg__line" d="${linePath}"></path>` : ''}
        ${xLabels}
        ${circles}
      </svg>
    `;

    wrapEl.querySelectorAll('.quiz-svg__pt').forEach((ptEl) => {
      const p = pts[Number(ptEl.dataset.ptIdx)];
      if (!p) return;
      const html = `
        <div class="stats-tooltip__title">${escapeHtml(p.a.quiz_title || 'Bài kiểm tra')}</div>
        <div class="stats-tooltip__line">Điểm: <strong>${p.score}%</strong> (${M.formatNumber(p.a.correct_answers)}/${M.formatNumber(p.a.total_questions)} câu đúng)</div>
        <div class="stats-tooltip__line">${escapeHtml(p.a.subject_name || '')} · ${escapeHtml(formatVnDateTime(p.a.completed_at))}</div>
      `;
      ptEl.addEventListener('mouseenter', () => showTooltip(ptEl, html));
      ptEl.addEventListener('focus', () => showTooltip(ptEl, html));
      ptEl.addEventListener('mouseleave', hideTooltip);
      ptEl.addEventListener('blur', hideTooltip);
    });

    if (srEl) {
      srEl.textContent = `Có ${attempts.length} lượt làm Quiz trong kỳ, điểm trung bình ${quizzes.avgScorePercent}%, cao nhất ${quizzes.bestScorePercent}%.`;
    }
  }

  // ---- Main Load ----
  async function loadStatistics() {
    if (errorBox) errorBox.hidden = true;
    const params = new URLSearchParams({ days: String(activeDays) });
    if (activeSubjectId) params.set('subjectId', activeSubjectId);

    try {
      const res = await fetch(`/api/statistics/overview?${params.toString()}`, {
        headers: { Accept: 'application/json' },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.data) {
        throw new Error(json.message || 'Không thể tải dữ liệu thống kê');
      }

      const {
        hasAnyData,
        hasFilteredData,
        subjects,
        weeklyGoal,
        studyTime,
        flashcards,
        quizzes,
        weakChapters,
        subjectTable,
      } = json.data;

      if (!subjectsLoaded && subjectFilter && Array.isArray(subjects)) {
        subjectsLoaded = true;
        subjectFilter.innerHTML =
          '<option value="">Tất cả môn học</option>' +
          subjects.map((s) => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');
      }

      // Phân biệt người mới chưa có dữ liệu vs lọc không ra dữ liệu
      if (!hasAnyData && !activeSubjectId) {
        if (newUserEmptyEl) newUserEmptyEl.hidden = false;
        if (filterEmptyEl) filterEmptyEl.hidden = true;
        if (mainContentEl) mainContentEl.hidden = true;
        refreshIcons();
        return;
      }

      if (newUserEmptyEl) newUserEmptyEl.hidden = true;
      if (mainContentEl) mainContentEl.hidden = false;
      if (filterEmptyEl) filterEmptyEl.hidden = Boolean(hasFilteredData);

      const M = window.MetricUI;

      // 1. 4 KPIs
      M.setMetric(document.getElementById('stat-hours'), studyTime.totalHours, {
        unit: 'giờ',
        decimals: 1,
        ariaLabel: `${M.formatNumber(studyTime.totalHours, 1)} giờ tổng thời gian học`,
      });
      setText(
        'stat-avg-day',
        `${M.formatNumber(studyTime.avgMinutesPerDay)} phút/ngày (${M.formatNumber(studyTime.totalMinutes)} phút)`
      );

      M.setMetric(document.getElementById('stat-streak'), flashcards.streakDays, {
        unit: 'ngày',
        ariaLabel: `${M.formatNumber(flashcards.streakDays)} ngày chuỗi học liên tiếp`,
      });
      const streakIcon = document.getElementById('stat-streak-icon');
      if (streakIcon) streakIcon.classList.toggle('is-inactive', !(flashcards.streakDays > 0));
      setText(
        'stat-streak-hint',
        flashcards.streakDays > 0 ? 'Đang duy trì chuỗi học tập!' : 'Chưa bắt đầu chuỗi hôm nay'
      );

      M.setMetric(document.getElementById('stat-quiz-avg'), quizzes.avgScorePercent, {
        unit: '%',
        emptyText: 'Chưa có',
        ariaLabel:
          quizzes.avgScorePercent !== null
            ? `Điểm Quiz trung bình ${quizzes.avgScorePercent} phần trăm`
            : 'Chưa có điểm Quiz trung bình',
      });
      setText(
        'stat-quiz-attempts',
        quizzes.totalAttempts > 0 ? `${M.formatNumber(quizzes.totalAttempts)} lượt làm bài` : 'Chưa có lượt làm bài'
      );

      M.setMetric(document.getElementById('stat-retention'), flashcards.retentionRate, {
        unit: '%',
        emptyText: 'Chưa có',
        ariaLabel:
          flashcards.retentionRate !== null
            ? `Tỷ lệ nhớ Flashcard ${flashcards.retentionRate} phần trăm`
            : 'Chưa có tỷ lệ nhớ Flashcard',
      });
      setText(
        'stat-fc-reviews',
        flashcards.totalReviewsInRange > 0
          ? `${M.formatNumber(flashcards.totalReviewsInRange)} lượt ôn trong kỳ`
          : 'Chưa có lượt ôn trong kỳ'
      );

      // 2. Stacked Daily Study Chart + Weekly Goal Ring
      renderDailyStudyChart(studyTime, M);
      renderWeeklyGoal(weeklyGoal, M);

      // 3. Quiz Line Chart
      renderQuizLineChart(quizzes, M);

      // 4. Flashcard SM-2 States + Leech + Avg Response Time
      setText('stats-fc-total', `${M.formatNumber(flashcards.totalCards)} thẻ`);
      const fcEl = document.getElementById('stats-fc-states');
      if (fcEl) {
        const totalFc = Math.max(1, flashcards.totalCards || 0);
        const stateRows = [
          { label: 'Mới (NEW)', icon: 'sparkles', count: flashcards.byState?.NEW || 0, cls: 'sky' },
          { label: 'Đang học (LEARNING)', icon: 'book-open', count: flashcards.byState?.LEARNING || 0, cls: 'amber' },
          { label: 'Đang ôn (REVIEW)', icon: 'repeat', count: flashcards.byState?.REVIEW || 0, cls: 'violet' },
          { label: 'Đã thuộc (MASTERED)', icon: 'check-circle-2', count: flashcards.byState?.MASTERED || 0, cls: 'mint' },
        ];
        fcEl.innerHTML = stateRows
          .map((r) => {
            const pct = flashcards.totalCards ? Math.round((r.count / totalFc) * 100) : 0;
            const barZero = pct <= 0 ? ' is-zero' : '';
            return `
              <div class="bar-row">
                <div class="bar-row__head">
                  <span class="bar-row__title"><i data-lucide="${r.icon}" aria-hidden="true"></i><span>${r.label}</span></span>
                  <span class="bar-row__meta">${M.formatNumber(r.count)} thẻ ${M.pctChipHtml(pct)}</span>
                </div>
                <div class="bar-row__track">
                  <div class="bar-row__fill bar-row__fill--${r.cls} metric-bar-fill${barZero}" style="width: ${pct}%"></div>
                </div>
              </div>
            `;
          })
          .join('');
      }

      setText('stats-fc-leech', `${M.formatNumber(flashcards.leechCount)} thẻ`);
      setText('stats-fc-due', `${M.formatNumber(flashcards.dueToday)} thẻ đến hạn hôm nay`);
      setText('stats-fc-speed', formatDurationMs(flashcards.avgDurationMs));

      // 5. Weak Chapters (Top 5)
      const weakEl = document.getElementById('weak-chapters-box');
      if (weakEl) {
        if (!weakChapters || !weakChapters.length) {
          weakEl.innerHTML =
            '<div class="stats-empty">Chưa phát hiện chương có câu trả lời sai trong khoảng thời gian này.</div>';
        } else {
          weakEl.innerHTML = weakChapters
            .map(
              (w) => `
              <div class="weak-row">
                <div class="weak-row__info">
                  <span class="weak-row__title">${escapeHtml(w.chapter_title)}</span>
                  <span class="weak-row__meta">
                    ${escapeHtml(w.subject_name)} · Sai ${M.inlineNumHtml(w.wrong_rate, 'pink', '%')} (${M.fractionHtml(w.quiz_wrong, w.quiz_total)} câu)
                  </span>
                </div>
                <a class="weak-row__btn" href="/documents?subjectId=${Number(w.subject_id)}">
                  <span>Ôn tập</span>
                  <i data-lucide="arrow-right" aria-hidden="true"></i>
                </a>
              </div>
            `
            )
            .join('');
        }
      }

      // 6. Subject Progress Table
      const tbody = document.getElementById('stats-subject-tbody');
      if (tbody) {
        if (!subjectTable || !subjectTable.length) {
          tbody.innerHTML = '<tr><td colspan="4">Chưa có môn học nào.</td></tr>';
        } else {
          tbody.innerHTML = subjectTable
            .map((s) => {
              const color = /^#[0-9A-Fa-f]{6}$/.test(s.color_theme || '') ? s.color_theme : '#5B47E0';
              return `
                <tr>
                  <td>
                    <span class="subj-cell">
                      <span class="subj-dot" style="background:${color}" aria-hidden="true"></span>
                      <span>${escapeHtml(s.name)}</span>
                    </span>
                  </td>
                  <td class="num-tabular">
                    ${M.pctChipHtml(s.chapter_percent)}
                    <span class="metric__denom">(${M.formatNumber(s.completed_chapters)}/${M.formatNumber(s.total_chapters)})</span>
                  </td>
                  <td class="num-tabular">${M.formatNumber(s.study_minutes)} <span class="metric__denom">phút</span></td>
                  <td class="num-tabular">${escapeHtml(formatVnDateTime(s.last_studied_at))}</td>
                </tr>
              `;
            })
            .join('');
        }
      }

      refreshIcons();
    } catch (err) {
      if (errorTextEl) errorTextEl.textContent = err.message || 'Không thể tải dữ liệu thống kê.';
      if (errorBox) errorBox.hidden = false;
      refreshIcons();
    }
  }

  rangeGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.stats-range-btn');
    if (!btn) return;
    activeDays = Number(btn.dataset.days) || 7;
    rangeGroup.querySelectorAll('.stats-range-btn').forEach((b) => {
      const active = b === btn;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    loadStatistics();
  });

  subjectFilter?.addEventListener('change', () => {
    activeSubjectId = subjectFilter.value || '';
    loadStatistics();
  });

  retryBtn?.addEventListener('click', () => loadStatistics());

  resetFilterBtn?.addEventListener('click', () => {
    activeDays = 7;
    activeSubjectId = '';
    if (subjectFilter) subjectFilter.value = '';
    rangeGroup.querySelectorAll('.stats-range-btn').forEach((b) => {
      const active = Number(b.dataset.days) === 7;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    loadStatistics();
  });

  loadStatistics();
})();
