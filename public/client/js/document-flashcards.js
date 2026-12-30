(function () {
  const page = document.getElementById('document-flashcards-page');
  if (!page) return;

  const docId = page.dataset.documentId || '';
  const subjectId = page.dataset.subjectId || '';

  const $ = (id) => document.getElementById(id);

  // Parse thẻ thật nạp từ PostgreSQL
  let cards = [];
  try {
    const raw = $('initial-flashcards-data')?.textContent || '[]';
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) cards = parsed;
  } catch (_) {
    cards = [];
  }

  const modeStudyBtn = $('mode-study-btn');
  const modeCreateBtn = $('mode-create-btn');
  const panelStudy = $('panel-study');
  const panelCreate = $('panel-create');
  const studyCountPill = $('study-count-pill');
  const railDeckMeta = $('rail-deck-meta');
  const counterBadge = $('card-counter-badge');
  const deleteCardBtn = $('delete-card-btn');
  const studyEmpty = $('study-empty');
  const studyStage = $('study-stage');
  const progressBar = $('card-progress-bar');
  const progressTrack = progressBar ? progressBar.parentElement : null;
  const frontEl = $('card-front');
  const backEl = $('card-back');
  const frontQ = $('card-front-question');
  const backA = $('card-back-answer');
  const backPageLink = $('card-back-page');
  const backPageText = $('card-back-page-text');
  const ratingBox = $('rating-box');
  const flipBtn = $('flip-btn');
  const flipLabel = $('flip-label');
  const prevBtn = $('prev-card-btn');
  const nextBtn = $('next-card-btn');
  const deckListEl = $('deck-card-list');
  const deckEmptyHint = $('deck-empty-hint');

  // Create panel elements
  const subtabAi = $('subtab-ai');
  const subtabManual = $('subtab-manual');
  const aiForm = $('ai-create-form');
  const manualForm = $('manual-create-form');
  const aiCountGroup = $('ai-count-group');
  const aiGenerateBtn = $('ai-generate-btn');
  const aiGenerateLabel = $('ai-generate-label');
  const aiStatus = $('ai-status');
  const manualRowsEl = $('manual-card-rows');
  const manualReadyCount = $('manual-ready-count');
  const manualAddOneBtn = $('manual-add-one-btn');
  const manualAddThreeBtn = $('manual-add-three-btn');
  const manualAddBottomBtn = $('manual-add-bottom-btn');
  const manualSaveBtn = $('manual-save-btn');
  const manualSaveLabel = $('manual-save-label');
  const manualStatus = $('manual-status');

  const ratings = {}; // card.id -> 1 | 3 | 5
  let activeMode = 'study'; // 'study' | 'create'
  let activeCreateTab = 'ai'; // 'ai' | 'manual'
  let currentIndex = 0;
  let flipped = false;
  let cardShownAt = Date.now();

  const pad2 = (n) => String(n).padStart(2, '0');

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showFeedback(el, message, isError = false) {
    if (!el) return;
    el.hidden = !message;
    el.textContent = message || '';
    el.classList.toggle('is-error', Boolean(isError));
  }

  function setMode(mode) {
    activeMode = mode === 'create' ? 'create' : 'study';
    const isStudy = activeMode === 'study';
    if (panelStudy) panelStudy.hidden = !isStudy;
    if (panelCreate) panelCreate.hidden = isStudy;
    modeStudyBtn?.classList.toggle('is-active', isStudy);
    modeStudyBtn?.setAttribute('aria-selected', String(isStudy));
    modeCreateBtn?.classList.toggle('is-active', !isStudy);
    modeCreateBtn?.setAttribute('aria-selected', String(!isStudy));
    if (counterBadge) counterBadge.hidden = !isStudy || !cards.length;
    if (deleteCardBtn) deleteCardBtn.hidden = !isStudy || !cards.length;
  }

  function setCreateTab(tab) {
    activeCreateTab = tab === 'manual' ? 'manual' : 'ai';
    const isAi = activeCreateTab === 'ai';
    if (aiForm) aiForm.hidden = !isAi;
    if (manualForm) manualForm.hidden = isAi;
    subtabAi?.classList.toggle('is-active', isAi);
    subtabAi?.setAttribute('aria-selected', String(isAi));
    subtabManual?.classList.toggle('is-active', !isAi);
    subtabManual?.setAttribute('aria-selected', String(!isAi));
    if (!isAi) setTimeout(() => manualRowsEl?.querySelector('.df-manual-front')?.focus(), 20);
  }

  function setFlipped(next) {
    flipped = Boolean(next);
    if (frontEl) frontEl.hidden = flipped;
    if (backEl) backEl.hidden = !flipped;
    if (ratingBox) ratingBox.hidden = !flipped;
    if (flipLabel) flipLabel.textContent = flipped ? 'Mặt trước' : 'Lật thẻ';
  }

  const deckSearchInput = $('deck-search-input');
  const deckFilterChips = document.querySelectorAll('[data-deck-filter]');
  const statDueToday = $('stat-due-today');
  const statNewCount = $('stat-new-count');
  const statLearningCount = $('stat-learning-count');
  const statMasteredCount = $('stat-mastered-count');
  const statGoalText = $('stat-goal-text');
  const statStreakDays = $('stat-streak-days');

  let deckStateFilter = 'ALL';
  let deckSearchQuery = '';

  const STATE_BADGE_MAP = {
    NEW: { label: 'Mới', cls: 'df-badge--new' },
    LEARNING: { label: 'Đang học', cls: 'df-badge--learn' },
    REVIEW: { label: 'Ôn tập', cls: 'df-badge--review' },
    MASTERED: { label: 'Đã thuộc', cls: 'df-badge--master' },
  };

  function formatIntervalLabel(days) {
    const d = Math.max(1, Number(days) || 1);
    return `${d} ngày`;
  }

  function updateRatingHints(card) {
    const p = card?.interval_preview;
    const setHint = (id, days) => {
      const el = $(id);
      if (el) el.textContent = formatIntervalLabel(days);
    };
    if (p) {
      setHint('rate-hint-again', p.again);
      setHint('rate-hint-hard', p.hard);
      setHint('rate-hint-good', p.good);
      setHint('rate-hint-easy', p.easy);
    } else {
      setHint('rate-hint-again', 1);
      setHint('rate-hint-hard', 1);
      setHint('rate-hint-good', (card?.repetitions || 0) >= 1 ? 6 : 1);
      setHint('rate-hint-easy', (card?.repetitions || 0) >= 1 ? 6 : 1);
    }
  }

  async function loadProgress() {
    const params = new URLSearchParams();
    if (docId) params.set('documentId', docId);
    else if (subjectId) params.set('subjectId', subjectId);
    try {
      const res = await fetch(`/api/flashcards/progress?${params.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.data) return;
      const d = json.data;
      const M = window.MetricUI;
      const fmt = (n) => (M ? M.formatNumber(n ?? 0) : String(n ?? 0));
      const due = d.dueToday ?? 0;
      const streak = d.streakDays ?? 0;
      if (statDueToday) {
        statDueToday.textContent = fmt(due);
        statDueToday.setAttribute('aria-label', `${fmt(due)} thẻ cần ôn hôm nay`);
      }
      if (statNewCount) statNewCount.textContent = fmt(d.byState?.NEW ?? 0);
      if (statLearningCount) {
        statLearningCount.textContent = fmt((d.byState?.LEARNING ?? 0) + (d.byState?.REVIEW ?? 0));
      }
      if (statMasteredCount) statMasteredCount.textContent = fmt(d.byState?.MASTERED ?? 0);
      if (statGoalText) {
        statGoalText.innerHTML = M ? M.fractionHtml(d.reviewedToday ?? 0, d.dailyGoal ?? 30) : `${d.reviewedToday ?? 0}/${d.dailyGoal ?? 30}`;
      }
      if (statStreakDays) {
        statStreakDays.innerHTML = `${fmt(streak)} <span class="metric__unit" style="font-size:0.85em;">ngày</span>`;
        statStreakDays.setAttribute('aria-label', `${fmt(streak)} ngày chuỗi học`);
      }
      const streakPill = $('stat-streak-pill');
      if (streakPill) streakPill.classList.toggle('metric-icon--inactive', streak <= 0);
    } catch {}
  }

  function renderDeckList() {
    const total = cards.length;
    if (studyCountPill) studyCountPill.textContent = String(total);
    if (railDeckMeta) railDeckMeta.textContent = `${total} thẻ`;
    if (deckEmptyHint) deckEmptyHint.hidden = total > 0;
    if (!deckListEl) return;

    const qSearch = deckSearchQuery.trim().toLowerCase();
    const visibleItems = cards
      .map((card, idx) => ({ card, idx }))
      .filter(({ card }) => {
        const st = card.state || 'NEW';
        if (deckStateFilter === 'LEECH' && !card.is_leech) return false;
        if (deckStateFilter === 'NEW' && st !== 'NEW') return false;
        if (deckStateFilter === 'LEARNING' && st !== 'LEARNING' && st !== 'REVIEW') return false;
        if (deckStateFilter === 'MASTERED' && st !== 'MASTERED') return false;
        if (qSearch) {
          const hay = `${card.front || ''} ${card.back || ''} ${(card.tags || []).join(' ')}`.toLowerCase();
          if (!hay.includes(qSearch)) return false;
        }
        return true;
      });

    if (total > 0 && !visibleItems.length) {
      deckListEl.innerHTML = '<p class="df-deck__empty">Không có thẻ nào khớp bộ lọc.</p>';
      return;
    }

    deckListEl.innerHTML = visibleItems
      .map(({ card, idx }) => {
        const active = idx === currentIndex && activeMode === 'study';
        const st = card.state || 'NEW';
        const badge = STATE_BADGE_MAP[st] || STATE_BADGE_MAP.NEW;
        const leechTag = card.is_leech ? '<span class="df-deck-badge df-badge--leech">Yếu</span>' : '';
        return (
          `<button type="button" class="df-deck-item${active ? ' is-active' : ''}" data-card-index="${idx}">` +
          `<span class="df-deck-item__num">${pad2(idx + 1)}</span>` +
          `<span class="df-deck-item__title">${escapeHtml(card.front)}</span>` +
          `${leechTag}` +
          `<span class="df-deck-badge ${badge.cls}">${badge.label}</span>` +
          `</button>`
        );
      })
      .join('');
  }

  deckSearchInput?.addEventListener('input', () => {
    deckSearchQuery = deckSearchInput.value || '';
    renderDeckList();
  });

  deckFilterChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      deckStateFilter = chip.dataset.deckFilter || 'ALL';
      deckFilterChips.forEach((c) => c.classList.toggle('is-active', c === chip));
      renderDeckList();
    });
  });

  function renderStage() {
    const total = cards.length;
    if (studyEmpty) studyEmpty.hidden = total > 0;
    if (studyStage) studyStage.hidden = total === 0;
    if (counterBadge) counterBadge.hidden = activeMode !== 'study' || total === 0;
    if (deleteCardBtn) deleteCardBtn.hidden = activeMode !== 'study' || total === 0;

    if (!total) {
      renderDeckList();
      return;
    }

    if (currentIndex >= total) currentIndex = total - 1;
    if (currentIndex < 0) currentIndex = 0;

    const card = cards[currentIndex];
    const pct = Math.round(((currentIndex + 1) / total) * 100);

    if (counterBadge) counterBadge.textContent = `THẺ ${pad2(currentIndex + 1)} / ${pad2(total)}`;
    if (progressBar) progressBar.style.width = `${pct}%`;
    if (progressTrack) progressTrack.setAttribute('aria-valuenow', String(pct));

    if (frontQ) frontQ.textContent = card.front || '';
    if (backA) backA.textContent = card.back || '';

    if (backPageLink && backPageText) {
      if (card.source_page && docId) {
        backPageLink.hidden = false;
        backPageLink.setAttribute('href', `/documents/${encodeURIComponent(docId)}/read?page=${card.source_page}`);
        backPageText.textContent = `TRANG ${card.source_page}`;
      } else {
        backPageLink.hidden = true;
      }
    }

    if (prevBtn) prevBtn.disabled = currentIndex === 0;
    if (nextBtn) nextBtn.disabled = currentIndex === total - 1;

    updateRatingHints(card);
    cardShownAt = Date.now();
    setFlipped(false);
    renderDeckList();
  }

  function goToCard(index) {
    if (index < 0 || index >= cards.length) return;
    currentIndex = index;
    setMode('study');
    renderStage();
  }

  // Mode switching
  modeStudyBtn?.addEventListener('click', () => {
    setMode('study');
    renderStage();
  });

  modeCreateBtn?.addEventListener('click', () => {
    setMode('create');
    renderDeckList();
  });

  $('rail-quick-add-btn')?.addEventListener('click', () => {
    setMode('create');
    renderDeckList();
  });

  $('empty-ai-btn')?.addEventListener('click', () => {
    setMode('create');
    setCreateTab('ai');
    renderDeckList();
  });

  $('empty-manual-btn')?.addEventListener('click', () => {
    setMode('create');
    setCreateTab('manual');
    renderDeckList();
  });

  subtabAi?.addEventListener('click', () => setCreateTab('ai'));
  subtabManual?.addEventListener('click', () => setCreateTab('manual'));

  // Flip & Navigation
  flipBtn?.addEventListener('click', () => setFlipped(!flipped));
  frontEl?.addEventListener('click', () => setFlipped(!flipped));
  backEl?.addEventListener('click', (e) => {
    if (e.target.closest('a')) return;
    setFlipped(!flipped);
  });
  prevBtn?.addEventListener('click', () => goToCard(currentIndex - 1));
  nextBtn?.addEventListener('click', () => goToCard(currentIndex + 1));

  deckListEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('.df-deck-item');
    if (!btn) return;
    goToCard(Number(btn.dataset.cardIndex));
  });

  // SM-2 Rating (4 nút Quên / Khó / Được / Dễ) -> lưu transaction flashcards + flashcard_reviews + study_sessions
  ratingBox?.addEventListener('click', async (e) => {
    const btn = e.target.closest('.df-rate');
    if (!btn || !cards[currentIndex]) return;
    const card = cards[currentIndex];
    const buttonKey = btn.dataset.button || 'good';
    const quality = Number(btn.dataset.quality);
    const durationMs = Math.max(500, Date.now() - cardShownAt);

    ratings[card.id] = quality;
    const ratedIdx = currentIndex;
    fetch(`/api/flashcards/${encodeURIComponent(card.id)}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ button: buttonKey, durationMs }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.data?.card && cards[ratedIdx]?.id === card.id) {
          cards[ratedIdx] = json.data.card;
          renderDeckList();
        }
        loadProgress();
      })
      .catch(() => {});

    if (currentIndex < cards.length - 1) {
      goToCard(currentIndex + 1);
    } else {
      renderDeckList();
      setFlipped(false);
    }
  });

  // Delete current card
  deleteCardBtn?.addEventListener('click', async () => {
    const card = cards[currentIndex];
    if (!card) return;
    if (!window.confirm('Xóa thẻ flashcard này khỏi bộ ôn tập?')) return;

    try {
      const res = await fetch(`/api/flashcards/${encodeURIComponent(card.id)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Không thể xóa thẻ');
      cards.splice(currentIndex, 1);
      renderStage();
    } catch (err) {
      alert(err.message || 'Lỗi khi xóa thẻ');
    }
  });

  // AI Generate Form
  function getAiCount() {
    const checked = aiForm?.querySelector('input[name="ai-count"]:checked');
    return Number(checked?.value) || 8;
  }

  function getAiStyle() {
    const checked = aiForm?.querySelector('input[name="ai-style"]:checked');
    return checked?.value || 'concise';
  }

  aiCountGroup?.addEventListener('change', () => {
    if (aiGenerateLabel) aiGenerateLabel.textContent = `Tạo ${getAiCount()} flashcard bằng AI`;
  });

  aiGenerateBtn?.addEventListener('click', async () => {
    if (!docId) {
      showFeedback(aiStatus, 'Vui lòng chọn một tài liệu trước khi tạo flashcard.', true);
      return;
    }

    const count = getAiCount();
    const style = getAiStyle();
    aiGenerateBtn.disabled = true;
    if (aiGenerateLabel) aiGenerateLabel.textContent = `Đang tạo ${count} thẻ bằng AI...`;
    showFeedback(aiStatus, 'AI đang đọc tài liệu và trích xuất thẻ ôn tập...');

    try {
      const res = await fetch(`/api/flashcards/document/${encodeURIComponent(docId)}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count, style }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || 'Không thể tạo flashcard bằng AI');

      const newCards = Array.isArray(json.data) ? json.data : [];
      const startIndex = cards.length;
      cards = cards.concat(newCards);
      currentIndex = newCards.length ? startIndex : 0;

      showFeedback(aiStatus, `Đã tạo thành công ${newCards.length} flashcard!`);
      setMode('study');
      renderStage();
    } catch (err) {
      showFeedback(aiStatus, err.message || 'Có lỗi xảy ra khi gọi AI', true);
    } finally {
      aiGenerateBtn.disabled = false;
      if (aiGenerateLabel) aiGenerateLabel.textContent = `Tạo ${getAiCount()} flashcard bằng AI`;
    }
  });

  // Multi-card Manual Builder
  const MAX_MANUAL_ROWS = 50;

  function updateManualRowNumbersAndCounts() {
    if (!manualRowsEl) return;
    const rows = Array.from(manualRowsEl.querySelectorAll('.df-manual-row'));
    let readyCount = 0;

    rows.forEach((row, idx) => {
      const numEl = row.querySelector('.df-manual-row__num');
      const titleEl = row.querySelector('.df-manual-row__label');
      const delBtn = row.querySelector('.df-manual-row__del');
      if (numEl) numEl.textContent = String(idx + 1);
      if (titleEl) titleEl.textContent = `Thẻ #${idx + 1}`;
      if (delBtn) delBtn.hidden = rows.length <= 1;

      const f = row.querySelector('.df-manual-front')?.value.trim() || '';
      const b = row.querySelector('.df-manual-back')?.value.trim() || '';
      if (f && b) {
        readyCount++;
        row.classList.remove('is-incomplete');
      } else if (!f && !b) {
        row.classList.remove('is-incomplete');
      }
    });

    if (manualReadyCount) {
      manualReadyCount.textContent =
        readyCount > 0
          ? `${readyCount} thẻ sẵn sàng lưu (${rows.length} dòng)`
          : `${rows.length} dòng trống · Nhập Mặt trước & Mặt sau để tạo nhiều thẻ cùng lúc`;
    }
    if (manualSaveLabel) {
      manualSaveLabel.textContent =
        readyCount > 1 ? `Lưu ${readyCount} thẻ vào bộ` : 'Lưu thẻ vào bộ';
    }
  }

  function createManualRow({ front = '', back = '', page = '' } = {}) {
    const row = document.createElement('div');
    row.className = 'df-manual-row';
    row.innerHTML = `
      <div class="df-manual-row__head">
        <span class="df-manual-row__badge">
          <span class="df-manual-row__num">1</span>
          <span class="df-manual-row__label">Thẻ #1</span>
        </span>
        <div class="df-manual-row__tools">
          <label class="df-manual-row__page">
            <span>Trang</span>
            <input class="df-manual-page" type="number" min="1" placeholder="VD: 3" value="${escapeHtml(page)}">
          </label>
          <button class="df-manual-row__del" type="button" title="Xóa thẻ này" aria-label="Xóa thẻ này">
            <span class="material-symbols-outlined" aria-hidden="true">close</span>
          </button>
        </div>
      </div>
      <div class="df-manual-grid">
        <div class="df-field">
          <label class="df-field__label">Mặt trước (Câu hỏi / Khái niệm)</label>
          <textarea class="df-textarea df-manual-front" rows="2" placeholder="Nhập câu hỏi hoặc khái niệm...">${escapeHtml(front)}</textarea>
        </div>
        <div class="df-field">
          <label class="df-field__label">Mặt sau (Đáp án / Giải thích)</label>
          <textarea class="df-textarea df-manual-back" rows="2" placeholder="Nhập đáp án hoặc giải thích...">${escapeHtml(back)}</textarea>
        </div>
      </div>
    `;

    row.querySelector('.df-manual-front')?.addEventListener('input', updateManualRowNumbersAndCounts);
    row.querySelector('.df-manual-back')?.addEventListener('input', updateManualRowNumbersAndCounts);
    row.querySelector('.df-manual-row__del')?.addEventListener('click', () => {
      if (manualRowsEl.querySelectorAll('.df-manual-row').length <= 1) return;
      row.remove();
      updateManualRowNumbersAndCounts();
    });
    return row;
  }

  function addManualRows(count = 1, { focusNew = true } = {}) {
    if (!manualRowsEl) return;
    const current = manualRowsEl.querySelectorAll('.df-manual-row').length;
    const allowed = Math.min(count, Math.max(0, MAX_MANUAL_ROWS - current));
    if (allowed <= 0) {
      showFeedback(manualStatus, `Tối đa ${MAX_MANUAL_ROWS} thẻ mỗi lần tạo.`, true);
      return;
    }
    let firstNew = null;
    for (let i = 0; i < allowed; i++) {
      const r = createManualRow();
      if (!firstNew) firstNew = r;
      manualRowsEl.appendChild(r);
    }
    updateManualRowNumbersAndCounts();
    if (focusNew && firstNew) {
      firstNew.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      firstNew.querySelector('.df-manual-front')?.focus();
    }
  }

  function resetManualRows() {
    if (!manualRowsEl) return;
    manualRowsEl.innerHTML = '';
    addManualRows(2, { focusNew: false });
  }

  manualAddOneBtn?.addEventListener('click', () => addManualRows(1));
  manualAddThreeBtn?.addEventListener('click', () => addManualRows(3));
  manualAddBottomBtn?.addEventListener('click', () => addManualRows(1));

  // Khởi tạo sẵn 2 dòng thẻ để user thấy ngay có thể nhập nhiều thẻ
  resetManualRows();

  // Manual Create Form (Batch)
  manualForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!docId && !subjectId) {
      showFeedback(manualStatus, 'Vui lòng chọn tài liệu nguồn trước.', true);
      return;
    }

    const rows = Array.from(manualRowsEl?.querySelectorAll('.df-manual-row') || []);
    const payloadCards = [];
    let firstIncomplete = null;

    rows.forEach((row, idx) => {
      const front = row.querySelector('.df-manual-front')?.value.trim() || '';
      const back = row.querySelector('.df-manual-back')?.value.trim() || '';
      const pageVal = row.querySelector('.df-manual-page')?.value;
      const sourcePage = pageVal ? Number(pageVal) : null;

      if (!front && !back) {
        row.classList.remove('is-incomplete');
        return; // Bỏ qua dòng hoàn toàn trống
      }
      if (!front || !back) {
        row.classList.add('is-incomplete');
        if (!firstIncomplete) {
          firstIncomplete = { idx: idx + 1, missing: !front ? 'Mặt trước' : 'Mặt sau', row };
        }
        return;
      }
      row.classList.remove('is-incomplete');
      payloadCards.push({ front, back, sourcePage });
    });

    if (firstIncomplete) {
      firstIncomplete.row.scrollIntoView({ behavior: 'smooth', block: 'center' });
      showFeedback(
        manualStatus,
        `Thẻ #${firstIncomplete.idx} đang thiếu ${firstIncomplete.missing}. Vui lòng bổ sung hoặc xóa dòng đó.`,
        true
      );
      return;
    }

    if (!payloadCards.length) {
      showFeedback(manualStatus, 'Vui lòng nhập đầy đủ Mặt trước và Mặt sau cho ít nhất 1 thẻ.', true);
      manualRowsEl?.querySelector('.df-manual-front')?.focus();
      return;
    }

    manualSaveBtn.disabled = true;
    showFeedback(manualStatus, `Đang lưu ${payloadCards.length} thẻ vào bộ...`);

    try {
      const res = await fetch('/api/flashcards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: docId ? Number(docId) : null,
          subjectId: subjectId ? Number(subjectId) : null,
          cards: payloadCards,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || 'Không thể lưu thẻ');

      const createdList = Array.isArray(json.data) ? json.data : json.data ? [json.data] : [];
      if (createdList.length) {
        cards = cards.concat(createdList);
        currentIndex = cards.length - createdList.length;
      }

      resetManualRows();
      manualRowsEl?.querySelector('.df-manual-front')?.focus();
      renderDeckList();
      loadProgress();
      showFeedback(
        manualStatus,
        `Đã lưu thành công ${createdList.length} thẻ mới (tổng ${cards.length} thẻ)! Bạn có thể tạo thêm hoặc bấm tab "Ôn tập".`
      );
    } catch (err) {
      showFeedback(manualStatus, err.message || 'Lỗi khi lưu thẻ', true);
    } finally {
      manualSaveBtn.disabled = false;
    }
  });

  // Keyboard shortcuts khi đang ôn tập
  document.addEventListener('keydown', (e) => {
    if (activeMode !== 'study' || !cards.length) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || e.target.isContentEditable) return;

    if (e.key === ' ' || (e.key === 'Enter' && (e.target === frontEl || e.target === backEl))) {
      e.preventDefault();
      setFlipped(!flipped);
    } else if (e.key === 'ArrowLeft') {
      goToCard(currentIndex - 1);
    } else if (e.key === 'ArrowRight') {
      goToCard(currentIndex + 1);
    } else if (flipped && ['1', '2', '3', '4'].includes(e.key)) {
      const keyMap = { 1: 'again', 2: 'hard', 3: 'good', 4: 'easy' };
      ratingBox?.querySelector(`.df-rate[data-button="${keyMap[e.key]}"]`)?.click();
    }
  });

  renderStage();
  loadProgress();
})();
