(function () {
  const page = document.getElementById('document-summary-page');
  if (!page) return;

  const docId = page.dataset.documentId || '';
  const generateBtn = document.getElementById('generate-summary-btn');
  const generateLabel = document.getElementById('generate-summary-label');
  const copyBtn = document.getElementById('copy-summary-btn');
  const feedbackEl = document.getElementById('summary-feedback');
  const emptyEl = document.getElementById('summary-empty');
  const contentEl = document.getElementById('summary-content');
  const metaTimeEl = document.getElementById('summary-meta-time');

  let currentSummary = null;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showFeedback(msg, isError = false) {
    if (!feedbackEl) return;
    feedbackEl.hidden = !msg;
    feedbackEl.textContent = msg || '';
    feedbackEl.classList.toggle('is-error', Boolean(isError));
  }

  function getSelectedStyle() {
    const checked = document.querySelector('input[name="summary-style"]:checked');
    return checked ? checked.value : 'concise';
  }

  function renderSummary(summary, generatedAt) {
    currentSummary = summary;
    if (!summary) {
      if (emptyEl) emptyEl.hidden = false;
      if (contentEl) contentEl.hidden = true;
      if (copyBtn) copyBtn.hidden = true;
      return;
    }

    if (emptyEl) emptyEl.hidden = true;
    if (contentEl) contentEl.hidden = false;
    if (copyBtn) copyBtn.hidden = false;
    if (generateLabel) generateLabel.textContent = 'Tạo lại tóm tắt';
    if (metaTimeEl && generatedAt) {
      metaTimeEl.textContent = `Cập nhật: ${new Date(generatedAt).toLocaleString('vi-VN')}`;
    }

    const parts = [];

    if (summary.overview) {
      parts.push(`
        <section class="ds-overview-box">
          <h3 class="ds-block-title">
            <span class="material-symbols-outlined" aria-hidden="true">summarize</span>
            <span>Tổng quan cốt lõi</span>
          </h3>
          <p class="ds-overview-text">${escapeHtml(summary.overview)}</p>
        </section>
      `);
    }

    if (Array.isArray(summary.keyPoints) && summary.keyPoints.length) {
      const itemsHtml = summary.keyPoints
        .map((kp, i) => {
          const pageBadge =
            kp.sourcePage && docId
              ? `<a class="ds-kp-page" href="/documents/${encodeURIComponent(docId)}/read?page=${kp.sourcePage}">Trang ${kp.sourcePage}</a>`
              : '';
          return `
            <article class="ds-kp-item">
              <span class="ds-kp-num">${i + 1}</span>
              <div class="ds-kp-body">
                <div class="ds-kp-head">
                  <span class="ds-kp-title">${escapeHtml(kp.title)}</span>
                  ${pageBadge}
                </div>
                <p class="ds-kp-detail">${escapeHtml(kp.detail)}</p>
              </div>
            </article>
          `;
        })
        .join('');
      parts.push(`
        <section>
          <h3 class="ds-block-title">
            <span class="material-symbols-outlined" aria-hidden="true">format_list_numbered</span>
            <span>Ý chính cần nắm (${summary.keyPoints.length})</span>
          </h3>
          <div class="ds-keypoints">${itemsHtml}</div>
        </section>
      `);
    }

    if (Array.isArray(summary.concepts) && summary.concepts.length) {
      const cardsHtml = summary.concepts
        .map(
          (c) => `
          <article class="ds-concept-card">
            <div class="ds-concept-term">${escapeHtml(c.term)}</div>
            <p class="ds-concept-def">${escapeHtml(c.definition)}</p>
          </article>
        `
        )
        .join('');
      parts.push(`
        <section>
          <h3 class="ds-block-title">
            <span class="material-symbols-outlined" aria-hidden="true">psychology</span>
            <span>Khái niệm &amp; Công thức trọng tâm</span>
          </h3>
          <div class="ds-concepts-grid">${cardsHtml}</div>
        </section>
      `);
    }

    if (Array.isArray(summary.reviewQuestions) && summary.reviewQuestions.length) {
      const qaHtml = summary.reviewQuestions
        .map(
          (q, idx) => `
          <details class="ds-qa-item">
            <summary>${idx + 1}. ${escapeHtml(q.question)}</summary>
            <p class="ds-qa-hint"><strong>Gợi ý:</strong> ${escapeHtml(q.hint)}</p>
          </details>
        `
        )
        .join('');
      parts.push(`
        <section>
          <h3 class="ds-block-title">
            <span class="material-symbols-outlined" aria-hidden="true">quiz</span>
            <span>Câu hỏi tự kiểm tra nhanh (bấm để xem gợi ý)</span>
          </h3>
          <div class="ds-qa-list">${qaHtml}</div>
        </section>
      `);
    }

    contentEl.innerHTML = parts.join('');
  }

  // Render initial saved summary if present
  try {
    const raw = document.getElementById('initial-summary-data')?.textContent;
    const initData = raw ? JSON.parse(raw) : null;
    if (initData?.summary) {
      renderSummary(initData.summary, initData.generatedAt);
    }
  } catch {}

  generateBtn?.addEventListener('click', async () => {
    if (!docId) return;
    const style = getSelectedStyle();
    generateBtn.disabled = true;
    if (generateLabel) generateLabel.textContent = 'AI đang tóm tắt...';
    showFeedback('AI đang đọc nội dung tài liệu và tổng hợp ý chính. Vui lòng đợi vài giây...');

    try {
      const res = await fetch(`/api/study-tools/summary/${encodeURIComponent(docId)}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ style }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || 'Không thể tạo bản tóm tắt');
      renderSummary(json.data?.summary, json.data?.generatedAt);
      showFeedback('Đã cập nhật bản tóm tắt thành công!');
    } catch (err) {
      showFeedback(err.message || 'Có lỗi xảy ra khi tóm tắt', true);
    } finally {
      generateBtn.disabled = false;
      if (generateLabel) generateLabel.textContent = currentSummary ? 'Tạo lại tóm tắt' : 'Tạo tóm tắt bằng AI';
    }
  });

  copyBtn?.addEventListener('click', async () => {
    if (!currentSummary) return;
    const text = [
      currentSummary.overview || '',
      ...(currentSummary.keyPoints || []).map((k, i) => `${i + 1}. ${k.title}: ${k.detail}`),
      ...(currentSummary.concepts || []).map((c) => `- ${c.term}: ${c.definition}`),
    ]
      .filter(Boolean)
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      showFeedback('Đã sao chép bản tóm tắt vào bộ nhớ tạm!');
    } catch {
      showFeedback('Không thể sao chép tự động trên trình duyệt này.', true);
    }
  });
})();
