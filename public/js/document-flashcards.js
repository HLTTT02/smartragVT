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
  const manualFront = $('manual-front');
  const manualBack = $('manual-back');
  const manualPage = $('manual-page');
  const manualSaveBtn = $('manual-save-btn');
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
    if (!isAi) setTimeout(() => manualFront?.focus(), 20);
  }

  function setFlipped(next) {
    flipped = Boolean(next);
    if (frontEl) frontEl.hidden = flipped;
    if (backEl) backEl.hidden = !flipped;
    if (ratingBox) ratingBox.hidden = !flipped;
    if (flipLabel) flipLabel.textContent = flipped ? 'Mặt trước' : 'Lật thẻ';
  }

  function renderDeckList() {
    const total = cards.length;
    if (studyCountPill) studyCountPill.textContent = String(total);
    if (railDeckMeta) railDeckMeta.textContent = `${total} thẻ`;
    if (deckEmptyHint) deckEmptyHint.hidden = total > 0;
    if (!deckListEl) return;

    deckListEl.innerHTML = cards
      .map((card, idx) => {
        const active = idx === currentIndex && activeMode === 'study';
        const q = ratings[card.id];
        return (
          `<button type="button" class="df-deck-item${active ? ' is-active' : ''}" data-card-index="${idx}">` +
          `<span class="df-deck-item__num">${pad2(idx + 1)}</span>` +
          `<span class="df-deck-item__title">${escapeHtml(card.front)}</span>` +
          `<span class="df-deck-item__state${q ? ` df-deck-item__state--${q}` : ''}" title="${
            q ? `Đã đánh giá mức ${q}` : 'Chưa ôn trong phiên này'
          }"></span>` +
          `</button>`
        );
      })
      .join('');
  }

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

  // SM-2 Rating -> gọi API lưu thật vào flashcards + flashcard_reviews
  ratingBox?.addEventListener('click', async (e) => {
    const btn = e.target.closest('.df-rate');
    if (!btn || !cards[currentIndex]) return;
    const card = cards[currentIndex];
    const quality = Number(btn.dataset.quality);
    const durationSeconds = Math.max(1, Math.round((Date.now() - cardShownAt) / 1000));

    ratings[card.id] = quality;
    fetch(`/api/flashcards/${encodeURIComponent(card.id)}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quality, durationSeconds }),
    }).catch(() => {});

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

  // Manual Create Form
  manualForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const front = manualFront?.value.trim() || '';
    const back = manualBack?.value.trim() || '';
    const sourcePage = manualPage?.value ? Number(manualPage.value) : null;

    if (!front || !back) {
      showFeedback(manualStatus, 'Vui lòng nhập đầy đủ cả Mặt trước và Mặt sau.', true);
      return;
    }
    if (!docId && !subjectId) {
      showFeedback(manualStatus, 'Vui lòng chọn tài liệu nguồn trước.', true);
      return;
    }

    manualSaveBtn.disabled = true;
    showFeedback(manualStatus, 'Đang lưu thẻ...');

    try {
      const res = await fetch('/api/flashcards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: docId ? Number(docId) : null,
          subjectId: subjectId ? Number(subjectId) : null,
          front,
          back,
          sourcePage,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || 'Không thể lưu thẻ');

      if (json.data) {
        cards.push(json.data);
        currentIndex = cards.length - 1;
      }
      if (manualFront) manualFront.value = '';
      if (manualBack) manualBack.value = '';
      if (manualPage) manualPage.value = '';
      manualFront?.focus();

      renderDeckList();
      showFeedback(manualStatus, `Đã lưu thẻ #${cards.length}! Bạn có thể tạo tiếp hoặc bấm tab "Ôn tập".`);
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
    } else if (flipped && ['1', '3', '5'].includes(e.key)) {
      ratingBox?.querySelector(`.df-rate[data-quality="${e.key}"]`)?.click();
    }
  });

  renderStage();
})();
