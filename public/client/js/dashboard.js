(function () {
  const rootEl = document.getElementById('tong-quan-content');
  const errorBanner = document.getElementById('dash-error-banner');
  const errorText = document.getElementById('dash-error-text');
  const retryBtn = document.getElementById('dash-retry-btn');

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }

  function renderHero(recentDocuments) {
    const mainEl = document.getElementById('dash-hero-main');
    const listEl = document.getElementById('dash-recent-docs');
    if (!mainEl || !listEl) return;

    if (!recentDocuments.length) {
      mainEl.innerHTML = `
        <div>
          <div class="dash-hero__badges">
            <span class="dash-hero__eyebrow">
              <i data-lucide="book-open" aria-hidden="true"></i>
              <span>Bắt đầu học tập</span>
            </span>
          </div>
          <h2 class="dash-hero__title" style="margin-top:10px;">Tải tài liệu đầu tiên để kích hoạt không gian học tập</h2>
          <p class="dash-hero__meta">Hệ thống sẽ tự động lập chỉ mục PDF / ghi chú để bạn đọc, tóm tắt, hỏi đáp và tạo Flashcard SM-2.</p>
        </div>
        <div class="dash-hero__cta-row">
          <a class="dash-hero__cta" href="/documents">
            <i data-lucide="upload" aria-hidden="true"></i>
            <span>Tải tài liệu ngay</span>
          </a>
          <a class="dash-hero__chip" href="/subjects">
            <i data-lucide="book-open" aria-hidden="true"></i>
            <span>Tạo môn học mới</span>
          </a>
        </div>
      `;
      listEl.innerHTML =
        '<p class="dash-hero-empty">Chưa có tài liệu nào được mở gần đây. Các tài liệu bạn đọc sẽ tự động ghim lại ở đây.</p>';
      return;
    }

    const primary = recentDocuments[0];
    const lastPage = Math.max(1, Number(primary.last_read_page) || 1);
    const totalPages = Math.max(lastPage, Number(primary.total_pages) || 1);
    const readPct = Math.min(100, Math.round((lastPage / totalPages) * 100));
    const meta = [primary.subject_name, primary.chapter_title].filter(Boolean).join(' · ');

    mainEl.innerHTML = `
      <div>
        <div class="dash-hero__badges">
          <span class="dash-hero__eyebrow">
            <i data-lucide="play-circle" aria-hidden="true"></i>
            <span>Học tiếp ngay</span>
          </span>
          <span class="dash-hero__type-pill">${escapeHtml(primary.doc_type || 'PDF')}</span>
        </div>
        <h2 class="dash-hero__title" style="margin-top:10px;">${escapeHtml(primary.title)}</h2>
        <p class="dash-hero__meta">${escapeHtml(meta || 'Tài liệu học tập')}</p>
      </div>

      <div class="dash-hero__progress">
        <div class="dash-hero__progress-row">
          <span>Đang đọc trang <strong>${lastPage}</strong> / ${totalPages}</span>
          <span>${readPct}%</span>
        </div>
        <div class="dash-hero__track">
          <div class="dash-hero__fill" style="width:${readPct}%"></div>
        </div>
      </div>

      <div class="dash-hero__cta-row">
        <a class="dash-hero__cta" href="/documents/${primary.id}/read?page=${lastPage}">
          <i data-lucide="book-open-check" aria-hidden="true"></i>
          <span>Đọc tiếp trang ${lastPage}</span>
          <i data-lucide="arrow-right" aria-hidden="true"></i>
        </a>
        <a class="dash-hero__chip dash-hero__chip--ai" href="/documents/${primary.id}/qa">
          <i data-lucide="message-square-text" aria-hidden="true"></i>
          <span>Hỏi đáp AI</span>
        </a>
        <a class="dash-hero__chip" href="/documents/${primary.id}/summary">
          <i data-lucide="file-text" aria-hidden="true"></i>
          <span>Tóm tắt</span>
        </a>
        <a class="dash-hero__chip" href="/documents/${primary.id}/flashcards">
          <i data-lucide="layers" aria-hidden="true"></i>
          <span>Flashcard</span>
        </a>
      </div>
    `;

    const others = recentDocuments.slice(1, 4);
    if (!others.length) {
      listEl.innerHTML =
        '<p class="dash-hero-empty">Bạn mới có 1 tài liệu gần đây. Tải thêm tài liệu trong Thư viện để chuyển đổi nhanh.</p>';
    } else {
      listEl.innerHTML = others
        .map((doc) => {
          const p = Math.max(1, Number(doc.last_read_page) || 1);
          const tp = doc.total_pages ? `Trang ${p}/${doc.total_pages}` : `Trang ${p}`;
          const sub = [doc.subject_name, tp].filter(Boolean).join(' · ');
          return `
            <a class="dash-recent-item" href="/documents/${doc.id}/read?page=${p}">
              <div class="dash-recent-item__info">
                <span class="dash-recent-item__title">${escapeHtml(doc.title)}</span>
                <span class="dash-recent-item__meta">${escapeHtml(sub)}</span>
              </div>
              <span class="dash-recent-item__go" aria-hidden="true">
                <i data-lucide="arrow-right"></i>
              </span>
            </a>
          `;
        })
        .join('');
    }
  }

  async function loadDashboard() {
    if (rootEl) rootEl.setAttribute('aria-busy', 'true');
    if (errorBanner) errorBanner.hidden = true;

    try {
      const res = await fetch('/api/dashboard/overview');
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.data) {
        throw new Error(json.message || 'Không thể tải dữ liệu tổng quan');
      }

      const { kpis, weeklyGoal, recentDocuments, alerts, subjects } = json.data;
      const M = window.MetricUI;

      // 1. Hero Học tiếp ngay
      renderHero(Array.isArray(recentDocuments) ? recentDocuments : []);

      // 2. 3 KPI trọng tâm
      M.setMetric(document.getElementById('kpi-due-fc'), kpis.dueFlashcardsToday, {
        attention: kpis.dueFlashcardsToday > 0,
        ariaLabel: `${M.formatNumber(kpis.dueFlashcardsToday)} thẻ cần ôn hôm nay`,
      });
      const fcGoalEl = document.getElementById('kpi-fc-goal');
      if (fcGoalEl) {
        fcGoalEl.innerHTML = M.fractionHtml(kpis.reviewedFlashcardsToday, kpis.flashcardDailyGoal, 'lượt hôm nay');
      }

      M.setMetric(document.getElementById('kpi-streak'), kpis.streakDays, {
        unit: 'ngày',
        iconEl: document.getElementById('kpi-streak-icon'),
        ariaLabel: `${M.formatNumber(kpis.streakDays)} ngày chuỗi học`,
      });
      const weekHintEl = document.getElementById('kpi-week-hint');
      if (weekHintEl) {
        weekHintEl.innerHTML = M.fractionHtml(weeklyGoal.studiedMinutes, weeklyGoal.goalMinutes, 'phút tuần này');
      }

      M.setMetric(document.getElementById('kpi-subjects'), kpis.totalSubjects, {
        ariaLabel: `${M.formatNumber(kpis.totalSubjects)} môn học`,
      });
      setText(
        'kpi-docs-sub',
        `${M.formatNumber(kpis.totalDocuments)} tài liệu · ${M.formatNumber(kpis.indexedDocuments)} đã lập chỉ mục`
      );
      setText(
        'kpi-quiz-pill',
        kpis.avgQuizScore !== null ? `Quiz TB: ${kpis.avgQuizScore}%` : 'Quiz TB: Chưa có'
      );

      // 3. Tiến độ môn học — CHỈ HIỂN THỊ 4 MÔN HỌC GẦN NHẤT
      const listEl = document.getElementById('dash-subjects-list');
      const sortedRecentSubjects = [...(Array.isArray(subjects) ? subjects : [])]
        .sort((a, b) => {
          const ta = new Date(a.last_studied_at || a.created_at || 0).getTime();
          const tb = new Date(b.last_studied_at || b.created_at || 0).getTime();
          return tb - ta || Number(b.id) - Number(a.id);
        })
        .slice(0, 4);

      setText(
        'dash-recent-sub',
        sortedRecentSubjects.length
          ? `Hiển thị ${sortedRecentSubjects.length} / ${M.formatNumber(kpis.totalSubjects)} môn gần nhất`
          : 'Chưa có môn học nào trong không gian học tập'
      );
      if (listEl) {
        if (!sortedRecentSubjects.length) {
          listEl.innerHTML = `
            <div class="dash-empty-box">
              <i data-lucide="book-plus" aria-hidden="true"></i>
              <span>Chưa có môn học nào. Hãy tạo môn học đầu tiên để tổ chức tài liệu.</span>
              <a class="dash-v2-btn dash-v2-btn--outline dash-v2-btn--sm" href="/subjects">Tạo môn học</a>
            </div>
          `;
        } else {
          listEl.innerHTML = sortedRecentSubjects
            .map((r) => {
              const icon = r.icon === '</>' ? 'code-2' : r.icon || 'book-open';
              const pct = Math.max(0, Math.min(100, Number(r.progress) || 0));
              const barZero = pct <= 0 ? ' is-zero' : '';
              return `
                <a class="dash-sub-row" href="/subjects">
                  <div class="dash-sub-row__left">
                    <span class="dash-sub-row__ico"><i data-lucide="${escapeHtml(icon)}" aria-hidden="true"></i></span>
                    <div class="dash-sub-row__text">
                      <span class="dash-sub-row__name">${escapeHtml(r.name)}</span>
                      <span class="dash-sub-row__meta">${M.formatNumber(r.document_count || 0)} tài liệu · ${M.fractionHtml(r.completed_chapters || 0, r.chapter_count || 0, 'chương')}</span>
                    </div>
                  </div>
                  <div class="dash-sub-row__prog">
                    <div class="dash-sub-row__bar"><span class="metric-bar-fill${barZero}" style="width: ${pct}%"></span></div>
                    ${M.pctChipHtml(pct)}
                  </div>
                </a>
              `;
            })
            .join('');
        }
      }

      // 4. Gợi ý ôn tập hôm nay (bằng chiều cao Tiến độ môn học, 100% Lucide icons)
      const alertsEl = document.getElementById('dash-alerts-list');
      if (alertsEl) {
        const items = [];
        if (alerts.dueFlashcards > 0) {
          items.push(`
            <a class="dash-alert-row dash-alert-row--pink" href="/documents/flashcards">
              <span class="dash-alert-row__left">
                <i data-lucide="layers" aria-hidden="true"></i>
                <span>Có ${M.inlineNumHtml(alerts.dueFlashcards, 'pink')} Flashcard đến hạn ôn hôm nay</span>
              </span>
              <span class="dash-alert-row__cta">Ôn ngay <i data-lucide="arrow-right" aria-hidden="true"></i></span>
            </a>
          `);
        }
        if (alerts.leechFlashcards > 0) {
          items.push(`
            <a class="dash-alert-row dash-alert-row--rose" href="/documents/flashcards">
              <span class="dash-alert-row__left">
                <i data-lucide="alert-triangle" aria-hidden="true"></i>
                <span>${M.inlineNumHtml(alerts.leechFlashcards, 'pink')} thẻ hay quên (Leech) cần ôn lại</span>
              </span>
              <span class="dash-alert-row__cta">Xem <i data-lucide="arrow-right" aria-hidden="true"></i></span>
            </a>
          `);
        }
        if (alerts.weakestChapter) {
          const wc = alerts.weakestChapter;
          items.push(`
            <a class="dash-alert-row dash-alert-row--amber" href="/statistics">
              <span class="dash-alert-row__left">
                <i data-lucide="trending-down" aria-hidden="true"></i>
                <span>Chương yếu: ${escapeHtml(wc.chapter_title)} (sai ${M.inlineNumHtml(wc.wrong_rate, 'amber', '%')})</span>
              </span>
              <span class="dash-alert-row__cta">Chi tiết <i data-lucide="arrow-right" aria-hidden="true"></i></span>
            </a>
          `);
        }
        if (!items.length) {
          items.push(`
            <div class="dash-alert-row dash-alert-row--mint">
              <span class="dash-alert-row__left">
                <i data-lucide="check-circle-2" aria-hidden="true"></i>
                <span>Tuyệt vời! Chưa có thẻ quá hạn hay cảnh báo chương yếu.</span>
              </span>
            </div>
          `);
        }
        alertsEl.innerHTML = items.join('');
      }

      // 5. Mục tiêu tuần + Biểu đồ 7 ngày
      const goalHours = (weeklyGoal.goalMinutes / 60).toFixed(1).replace(/\.0$/, '');
      const goalSubEl = document.getElementById('dash-goal-sub');
      if (goalSubEl) {
        goalSubEl.innerHTML = `${M.fractionHtml(weeklyGoal.studiedMinutes, weeklyGoal.goalMinutes, 'phút')} (${escapeHtml(goalHours)} giờ/tuần)`;
      }
      M.applyPctChip(document.getElementById('dash-goal-pct'), weeklyGoal.percent);
      M.applyProgressBar(document.getElementById('dash-goal-fill'), weeklyGoal.percent);

      const chartEl = document.getElementById('dash-week-chart');
      if (chartEl && Array.isArray(weeklyGoal.days)) {
        const maxMin = Math.max(15, ...weeklyGoal.days.map((d) => d.minutes || 0));
        chartEl.innerHTML = weeklyGoal.days
          .map((d, idx) => {
            const pct = Math.max(8, Math.round(((d.minutes || 0) / maxMin) * 100));
            const isToday = idx === weeklyGoal.days.length - 1;
            return `
              <div class="dash-bar-col" title="${escapeHtml(d.date)}: ${d.minutes} phút">
                <div class="dash-bar-wrap">
                  <div class="dash-bar${isToday ? ' is-today' : ''}" style="height: ${pct}%"></div>
                </div>
                <span class="dash-bar-lbl">${escapeHtml(d.label)}</span>
              </div>
            `;
          })
          .join('');
      }

      if (window.lucide) window.lucide.createIcons();
    } catch (err) {
      console.error('loadDashboard error:', err);
      if (errorText) errorText.textContent = err.message || 'Không thể tải dữ liệu tổng quan.';
      if (errorBanner) errorBanner.hidden = false;
      renderHero([]);
      if (window.lucide) window.lucide.createIcons();
    } finally {
      if (rootEl) rootEl.setAttribute('aria-busy', 'false');
    }
  }

  retryBtn?.addEventListener('click', loadDashboard);
  loadDashboard();
})();
