(function () {
  const pageEl = document.getElementById('document-quiz-page');
  if (!pageEl) return;

  const form = document.getElementById('quiz-config-form');
  const quizNameInput = document.getElementById('quiz-name');
  const explainToggle = document.getElementById('explain-toggle');
  const createBtn = document.getElementById('create-quiz-btn');
  const createLabel = document.getElementById('create-quiz-label');
  const summaryEl = document.getElementById('quiz-summary');
  const estimateText = document.getElementById('quiz-estimate-text');
  const previewPill = document.getElementById('preview-type-pill');
  const previewOpts = document.getElementById('preview-options');
  const scopeAllLabel = document.getElementById('scope-all-label');
  const scopeChapterWrap = document.getElementById('scope-chapter-wrap');
  const scopeChapterLabel = document.getElementById('scope-chapter-label');

  // Thanh "Chọn tài liệu" xổ xuống trong Bước 2
  const docHiddenInput = document.getElementById('quiz-selected-doc-id');
  const docTrigger = document.getElementById('quiz-doc-trigger');
  const docDropdown = document.getElementById('quiz-doc-dropdown');
  const docSearch = document.getElementById('quiz-doc-search');
  const docNoResult = document.getElementById('quiz-doc-noresult');
  const docBarBadge = document.getElementById('quiz-doc-bar-badge');
  const docBarTitle = document.getElementById('quiz-doc-bar-title');
  const docBarMeta = document.getElementById('quiz-doc-bar-meta');
  const docOptions = Array.from(document.querySelectorAll('#quiz-doc-dropdown .dq-doc-option'));

  let isTitleManuallyEdited = false;

  const TYPES = {
    single: { pill: 'MỘT ĐÁP ÁN', label: 'Một đáp án' },
    multiple: { pill: 'NHIỀU ĐÁP ÁN', label: 'Nhiều đáp án' },
    boolean: { pill: 'ĐÚNG / SAI', label: 'Đúng / Sai' },
  };

  const DIFFS = {
    easy: { label: 'Cơ bản', minutesPerQuestion: 0.75 },
    medium: { label: 'Vừa', minutesPerQuestion: 1 },
    hard: { label: 'Nâng cao', minutesPerQuestion: 1.5 },
  };

  const PREVIEW_OPTIONS = {
    single: [
      { key: 'A', text: 'Đáp án bám sát nội dung trang đã chọn', correct: true },
      { key: 'B', text: 'Phương án gây nhiễu cùng chủ đề' },
      { key: 'C', text: 'Phương án mở rộng từ chương liên quan' },
      { key: 'D', text: 'Phương án kiểm tra mức độ hiểu sâu' },
    ],
    multiple: [
      { key: 'A', text: 'Ý đúng thứ nhất trích từ tài liệu', correct: true },
      { key: 'B', text: 'Phương án gây nhiễu cùng chủ đề' },
      { key: 'C', text: 'Ý đúng thứ hai trích từ tài liệu', correct: true },
      { key: 'D', text: 'Phương án sai về điều kiện áp dụng' },
    ],
    boolean: [
      { key: 'Đ', text: 'Đúng', correct: true },
      { key: 'S', text: 'Sai' },
    ],
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getChecked(name, fallback) {
    const input = form?.querySelector(`input[name="${name}"]:checked`);
    return input ? input.value : fallback;
  }

  function getSelectedDoc() {
    const activeOpt =
      docOptions.find((opt) => opt.classList.contains('is-selected')) || docOptions[0] || null;
    if (!activeOpt) return null;
    return {
      id: activeOpt.dataset.docId,
      title: activeOpt.dataset.docTitle || 'Tài liệu',
      docType: activeOpt.dataset.docType || 'PDF',
      subject: activeOpt.dataset.docSubject || '',
      chapter: activeOpt.dataset.docChapter || '',
      pages: Number(activeOpt.dataset.docPages) || 1,
    };
  }

  function filterDocOptions(query) {
    const q = String(query || '').trim().toLowerCase();
    let visible = 0;
    docOptions.forEach((opt) => {
      const match = !q || (opt.dataset.searchText || '').includes(q);
      opt.hidden = !match;
      if (match) visible += 1;
    });
    if (docNoResult) docNoResult.hidden = visible > 0;
  }

  function setDocDropdownOpen(open) {
    if (!docDropdown || !docTrigger) return;
    docDropdown.hidden = !open;
    docTrigger.setAttribute('aria-expanded', String(open));
    if (open) {
      if (docSearch) docSearch.value = '';
      filterDocOptions('');
      setTimeout(() => docSearch?.focus(), 10);
    }
  }

  function selectDocOption(opt) {
    if (!opt) return;
    docOptions.forEach((item) => {
      const isMatch = item === opt;
      item.classList.toggle('is-selected', isMatch);
      item.setAttribute('aria-selected', String(isMatch));
    });

    const doc = getSelectedDoc();
    if (!doc) return;

    if (docHiddenInput) docHiddenInput.value = doc.id;
    if (docBarBadge) docBarBadge.textContent = doc.docType;
    if (docBarTitle) docBarTitle.textContent = doc.title;
    if (docBarMeta) {
      docBarMeta.textContent =
        [doc.subject, doc.chapter, `${doc.pages} trang`].filter(Boolean).join(' · ') ||
        'Tài liệu đã tải lên';
    }

    syncDocumentContext(doc);
    setDocDropdownOpen(false);
    update();
  }

  docTrigger?.addEventListener('click', (e) => {
    e.stopPropagation();
    setDocDropdownOpen(docDropdown ? docDropdown.hidden : false);
  });

  docDropdown?.addEventListener('click', (e) => e.stopPropagation());
  docSearch?.addEventListener('input', () => filterDocOptions(docSearch.value));
  docSearch?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const first = docOptions.find((opt) => !opt.hidden);
      if (first) selectDocOption(first);
    }
  });

  docOptions.forEach((opt) => {
    opt.addEventListener('click', () => selectDocOption(opt));
  });

  document.addEventListener('click', () => setDocDropdownOpen(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setDocDropdownOpen(false);
  });

  function syncDocumentContext(doc) {
    if (!doc) return;
    pageEl.dataset.documentId = doc.id;

    // Cập nhật URL không reload trang (giữ nguyên trang tạo bài kiểm tra /quiz/new)
    const nextUrl = `/documents/${encodeURIComponent(doc.id)}/quiz/new`;
    if (window.location.pathname !== nextUrl) {
      window.history.replaceState(null, '', nextUrl);
    }

    // Tự cập nhật tên bài kiểm tra nếu user chưa tự sửa
    if (quizNameInput && !isTitleManuallyEdited) {
      quizNameInput.value = `Ôn tập: ${doc.title}`;
    }

    // Cập nhật chip phạm vi theo tài liệu vừa chọn
    if (scopeAllLabel) {
      scopeAllLabel.textContent = `Toàn bộ tài liệu · Trang 1–${doc.pages}`;
    }
    if (scopeChapterWrap && scopeChapterLabel) {
      if (doc.chapter) {
        scopeChapterWrap.hidden = false;
        scopeChapterLabel.textContent = doc.chapter;
      } else {
        scopeChapterWrap.hidden = true;
        const allRadio = form?.querySelector('input[name="quiz-scope"][value="all"]');
        if (allRadio) allRadio.checked = true;
      }
    }

    // Đồng bộ thẻ "Tài liệu nguồn" ở cột phải & các tab công cụ trên header
    const sourceBtn = document.getElementById('doc-picker-btn');
    if (sourceBtn) {
      const badge = sourceBtn.querySelector('.st-badge');
      const titleEl = sourceBtn.querySelector('.st-source__title');
      const metaEl = sourceBtn.querySelector('.st-source__meta');
      if (badge) badge.textContent = doc.docType;
      if (titleEl) titleEl.textContent = doc.title;
      if (metaEl) {
        metaEl.textContent = [doc.subject, doc.chapter, `${doc.pages} trang`].filter(Boolean).join(' · ');
      }
    }

    // Cập nhật trạng thái chọn trong menu đổi tài liệu cột phải
    document.querySelectorAll('#doc-picker-menu .st-picker__item').forEach((item) => {
      const href = item.getAttribute('href') || '';
      const isMatch = href.endsWith(`/documents/${doc.id}/quiz`);
      item.classList.toggle('is-selected', isMatch);
      item.setAttribute('aria-selected', String(isMatch));
    });

    // Cập nhật link các tab công cụ (Kiểm tra / Flashcard / Hỏi đáp / Tóm tắt)
    const tabUrls = [
      `/documents/${doc.id}/quiz`,
      `/documents/${doc.id}/flashcards`,
      `/documents/${doc.id}/read`,
      `/documents/${doc.id}/read?tab=summary`,
    ];
    document.querySelectorAll('.st-tabs .st-tab').forEach((tab, idx) => {
      if (tabUrls[idx]) tab.setAttribute('href', tabUrls[idx]);
    });
  }

  function readState() {
    return {
      doc: getSelectedDoc(),
      title: quizNameInput?.value.trim() || 'Bài kiểm tra ôn tập',
      scope: getChecked('quiz-scope', 'all'),
      type: getChecked('quiz-type', 'single'),
      count: Number(getChecked('quiz-count', '10')) || 10,
      diff: getChecked('quiz-diff', 'medium'),
      explain: Boolean(explainToggle?.checked),
    };
  }

  function renderPreview(type) {
    if (!previewOpts) return;
    const options = PREVIEW_OPTIONS[type] || PREVIEW_OPTIONS.single;
    previewOpts.classList.toggle('dq-preview__opts--square', type === 'multiple');
    previewOpts.innerHTML = options
      .map(
        (opt) =>
          `<div class="dq-preview-opt${opt.correct ? ' is-correct' : ''}">` +
          `<span class="dq-preview-opt__key">${escapeHtml(opt.key)}</span>` +
          `<span class="dq-preview-opt__text">${escapeHtml(opt.text)}</span>` +
          `</div>`
      )
      .join('');
  }

  function update() {
    const s = readState();
    const type = TYPES[s.type] || TYPES.single;
    const diff = DIFFS[s.diff] || DIFFS.medium;
    const minutes = Math.max(1, Math.round(s.count * diff.minutesPerQuestion));

    if (createLabel) createLabel.textContent = `Tạo ${s.count} câu hỏi`;
    if (estimateText) estimateText.textContent = `~${minutes} phút`;
    if (previewPill) previewPill.textContent = type.pill;
    if (summaryEl) {
      const docPart = s.doc ? `${s.doc.title} · ` : '';
      summaryEl.textContent = `${docPart}${s.count} câu · ${type.label} · ${diff.label}${
        s.explain ? ' · Có giải thích' : ''
      }`;
    }
    renderPreview(s.type);
  }

  quizNameInput?.addEventListener('input', () => {
    isTitleManuallyEdited = true;
  });

  form?.addEventListener('change', (e) => {
    if (e.target && e.target.name === 'quiz-doc') {
      syncDocumentContext(getSelectedDoc());
    }
    update();
  });

  explainToggle?.addEventListener('change', update);
  form?.addEventListener('submit', (e) => e.preventDefault());

  const feedbackBox = document.getElementById('quiz-create-feedback');
  const feedbackText = document.getElementById('quiz-create-feedback-text');
  const retryBtn = document.getElementById('quiz-retry-btn');
  let isGenerating = false;

  function showFeedback(message, { type = 'info', allowRetry = false } = {}) {
    if (!feedbackBox || !feedbackText) return;
    feedbackBox.hidden = !message;
    feedbackText.textContent = message || '';
    feedbackBox.classList.toggle('is-error', type === 'error');
    feedbackBox.classList.toggle('is-success', type === 'success');
    if (retryBtn) retryBtn.hidden = !allowRetry;
  }

  async function submitGenerateQuiz() {
    if (isGenerating) return;
    const s = readState();
    if (!s.doc) {
      showFeedback('Vui lòng chọn một tài liệu trước khi tạo bài kiểm tra.', { type: 'error' });
      return;
    }

    isGenerating = true;
    if (createBtn) createBtn.disabled = true;
    if (createLabel) createLabel.textContent = `Đang tạo ${s.count} câu hỏi...`;
    showFeedback(`AI đang đọc "${s.doc.title}" và sinh ${s.count} câu hỏi. Vui lòng đợi vài giây...`);

    try {
      const res = await fetch('/api/quizzes/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: Number(s.doc.id),
          title: s.title,
          count: s.count,
          questionType: s.type,
          difficulty: s.diff,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || 'Không thể tạo bài kiểm tra. Vui lòng thử lại.');
      }

      const createdTitle = json.data?.title || s.title;
      const createdCount = json.data?.question_count || s.count;
      showFeedback(`Đã tạo thành công "${createdTitle}" (${createdCount} câu)! Bạn có thể tiếp tục tạo đề mới hoặc mở ở mục Kiểm tra.`, {
        type: 'success',
      });
      if (createBtn) createBtn.disabled = false;
      if (createLabel) createLabel.textContent = `Tạo ${s.count} câu hỏi`;
    } catch (err) {
      showFeedback(err.message || 'Có lỗi xảy ra khi tạo bài kiểm tra.', {
        type: 'error',
        allowRetry: true,
      });
      if (createBtn) createBtn.disabled = false;
      if (createLabel) createLabel.textContent = `Tạo ${s.count} câu hỏi`;
    } finally {
      isGenerating = false;
    }
  }

  createBtn?.addEventListener('click', submitGenerateQuiz);
  retryBtn?.addEventListener('click', submitGenerateQuiz);

  update();
})();
