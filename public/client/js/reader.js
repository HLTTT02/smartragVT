(function () {
  const pageEl = document.getElementById('reader-page');
  if (!pageEl) return;

  const documentId = pageEl.getAttribute('data-document-id');
  const workspaceEl = document.getElementById('reader-workspace');
  const pagesScrollEl = document.getElementById('reader-pages-scroll');
  const articleEl = document.getElementById('reader-article');
  const annotationsListEl = document.getElementById('annotations-list');
  const annCountBadge = document.getElementById('ann-count-badge');
  const popover = document.getElementById('selection-popover');

  const explainModal = document.getElementById('explain-modal');
  const explainQuote = document.getElementById('explain-selected-quote');
  const explainForm = document.getElementById('explain-form');
  const explainNoteInput = document.getElementById('explain-note-input');

  const textNoteModal = document.getElementById('text-note-modal');
  const textNoteForm = document.getElementById('text-note-form');
  const textNoteInput = document.getElementById('text-note-input');

  const ragMessagesEl = document.getElementById('rag-messages');
  const ragForm = document.getElementById('rag-chat-form');
  const ragInput = document.getElementById('rag-chat-input');
  const summaryBtn = document.getElementById('generate-summary-btn');
  const summaryResultEl = document.getElementById('summary-result');

  const CHARS_PER_SHEET = 2100;
  const COLOR_LABELS = {
    black: 'Đen',
    yellow: 'Vàng',
    orange: 'Cam',
    red: 'Đỏ',
    pink: 'Hồng',
    violet: 'Tím',
    blue: 'Xanh dương',
    teal: 'Xanh ngọc',
    green: 'Xanh lá',
    brown: 'Nâu',
    gray: 'Xám',
  };

  let rawContentText = '';
  let docTitleText = '';
  let annotations = [];
  let ragHistory = [];
  let activeAnnFilter = 'all';
  let pendingSelection = null;
  let selectedColor = localStorage.getItem('smartrag_reader_hl_color') || 'yellow';
  if (!COLOR_LABELS[selectedColor]) selectedColor = 'yellow';
  let modalSelectedColor = selectedColor;
  let generalNoteColor = 'violet';
  let textModalColor = 'violet';
  let currentPageIndex = 1;
  let totalPagesCount = 1;
  let fontSize = Number(localStorage.getItem('smartrag_reader_fs_v2')) || 17;
  let currentTheme = localStorage.getItem('smartrag_reader_theme') || 'light';
  let isFocusMode = localStorage.getItem('smartrag_reader_focus') === 'true';

  // Bọc ký hiệu toán học bằng font toán chuyên dụng để hiển thị đúng & đều
  function decorateMath(escapedHtml) {
    return escapedHtml.replace(
      /[≤≥≠≈≡⇐⇒⇔→←↔⊂⊃⊆⊇∈∉∀∃∞∫∑∏√±×÷∩∪∅∂∇∠°∧∨¬ℝℕℤℚℂ]/g,
      (m) => `<span class="m-sym">${m}</span>`
    );
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDateTime(isoStr) {
    const d = isoStr ? new Date(isoStr) : new Date();
    if (Number.isNaN(d.getTime())) return '';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${dd}/${mm}/${d.getFullYear()} · ${hh}:${mi}`;
  }

  function applyFontSize() {
    const clamped = Math.max(13, Math.min(28, Number(fontSize) || 17));
    fontSize = clamped;
    pageEl.style.setProperty('--reader-font-size', `${fontSize}px`);
    if (articleEl) {
      articleEl.style.setProperty('--reader-font-size', `${fontSize}px`);
      articleEl.querySelectorAll('.pdf-sheet__body').forEach((body) => {
        body.style.fontSize = `${fontSize}px`;
      });
    }
    const ind = document.getElementById('font-size-indicator');
    if (ind) ind.textContent = `${Math.round(fontSize)}px`;
    localStorage.setItem('smartrag_reader_fs_v2', String(fontSize));
  }

  function applyTheme(theme) {
    currentTheme = theme === 'dark' ? 'dark' : 'light';
    const isDark = currentTheme === 'dark';
    pageEl.setAttribute('data-theme', currentTheme);
    localStorage.setItem('smartrag_reader_theme', currentTheme);

    const toggleBtn = document.getElementById('theme-toggle-btn');
    if (toggleBtn) {
      // Biểu tượng phản ánh đúng trạng thái hiện tại: Mặt trời = đang Sáng, Mặt trăng = đang Tối
      const iconName = isDark ? 'moon' : 'sun';
      const label = isDark
        ? 'Chế độ đọc: Tối (bấm để chuyển Sáng)'
        : 'Chế độ đọc: Sáng (bấm để chuyển Tối)';
      toggleBtn.classList.toggle('is-active', isDark);
      toggleBtn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      toggleBtn.title = label;
      toggleBtn.setAttribute('data-tooltip', isDark ? 'Chế độ đọc: Tối' : 'Chế độ đọc: Sáng');
      toggleBtn.innerHTML = `<i data-lucide="${iconName}" aria-hidden="true"></i>`;
      if (window.lucide) window.lucide.createIcons();
    }
  }

  function applyFocusMode(hidden) {
    isFocusMode = Boolean(hidden);
    workspaceEl?.classList.toggle('is-focus-mode', isFocusMode);
    localStorage.setItem('smartrag_reader_focus', String(isFocusMode));

    const iconName = isFocusMode ? 'panel-right-open' : 'panel-right-close';
    const topBtn = document.getElementById('toggle-sidebar-top-btn');
    const bottomBtn = document.getElementById('toggle-sidebar-bottom-btn');
    const bottomLabel = isFocusMode ? 'Mở khung AI & Ghi chú' : 'Ẩn khung AI & Ghi chú';

    if (topBtn) {
      topBtn.innerHTML = `<i data-lucide="${iconName}" aria-hidden="true"></i><span>${
        isFocusMode ? 'Mở bảng công cụ' : 'Ẩn bảng công cụ'
      }</span>`;
    }
    if (bottomBtn) {
      bottomBtn.title = bottomLabel;
      bottomBtn.setAttribute('aria-label', bottomLabel);
      bottomBtn.setAttribute('data-tooltip', bottomLabel);
      bottomBtn.innerHTML = `<i data-lucide="${iconName}" aria-hidden="true"></i>`;
    }
    if (window.lucide) window.lucide.createIcons();
  }

  let lastSavedPage = null;
  let saveProgressTimer = null;

  function saveReadingProgress(pageNum) {
    const safePage = Math.max(1, parseInt(pageNum, 10) || 1);
    if (!documentId || safePage === lastSavedPage) return;
    clearTimeout(saveProgressTimer);
    saveProgressTimer = setTimeout(() => {
      lastSavedPage = safePage;
      fetch(`/api/documents/${documentId}/open`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page: safePage }),
      }).catch(() => {});
    }, 400);
  }

  function updatePageIndicator() {
    const ind = document.getElementById('page-indicator');
    const prevBtn = document.getElementById('prev-page-btn');
    const nextBtn = document.getElementById('next-page-btn');
    if (ind) ind.textContent = `Trang ${currentPageIndex} / ${totalPagesCount}`;
    if (prevBtn) prevBtn.disabled = currentPageIndex <= 1;
    if (nextBtn) nextBtn.disabled = currentPageIndex >= totalPagesCount;
    saveReadingProgress(currentPageIndex);
  }

  function scrollToSheet(pageNum) {
    const clamped = Math.max(1, Math.min(totalPagesCount, pageNum));
    const sheet = articleEl?.querySelector(`.pdf-sheet[data-page="${clamped}"]`);
    if (sheet) {
      sheet.scrollIntoView({ behavior: 'smooth', block: 'start' });
      currentPageIndex = clamped;
      updatePageIndicator();
    }
  }

  function switchSideTab(tabKey) {
    if (isFocusMode) applyFocusMode(false);
    document.querySelectorAll('.side-tab').forEach((btn) => {
      const active = btn.getAttribute('data-side-tab') === tabKey;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    ['rag', 'summary', 'notes'].forEach((k) => {
      document.getElementById(`side-panel-${k}`)?.classList.toggle('is-hidden', k !== tabKey);
    });
  }

  document.querySelectorAll('.side-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchSideTab(btn.getAttribute('data-side-tab')));
  });

  function renderBlockWithHighlights(blockText, blockStart, blockEnd, validHighlights) {
    let cursor = blockStart;
    let html = '';

    for (const hl of validHighlights) {
      if (hl.end_offset <= blockStart || hl.start_offset >= blockEnd) continue;
      const segStart = Math.max(hl.start_offset, cursor);
      const segEnd = Math.min(hl.end_offset, blockEnd);
      if (segStart >= segEnd) continue;

      if (segStart > cursor) {
        html += decorateMath(escapeHtml(blockText.slice(cursor - blockStart, segStart - blockStart)));
      }

      const marked = decorateMath(escapeHtml(blockText.slice(segStart - blockStart, segEnd - blockStart)));
      const hasNoteText = Boolean((hl.note_text || hl.note_content || '').trim());
      const markTag = hasNoteText ? 'text' : 'note';
      const titleAttr = hasNoteText ? ` title="${escapeHtml(hl.note_text || hl.note_content)}"` : '';
      html += `<mark class="hl hl--${escapeHtml(hl.color || 'yellow')}" data-ann-id="${hl.id}" data-mark-tag="${markTag}"${titleAttr}>${marked}</mark>`;
      cursor = segEnd;
    }

    if (cursor < blockEnd) {
      html += decorateMath(escapeHtml(blockText.slice(cursor - blockStart)));
    }
    return html;
  }

  const LIST_START_RE =
    /^(?:\(?[a-zA-Zđ]\)\s*\S|\(?\d{1,2}\)\s*\S|\(?[ivx]{1,4}\)\s*\S|[-–—•●▪◦+*]\s+\S|[a-zđ]\.\s+\S|\d{1,2}(?:\.\d{1,2}){0,2}\.?\s+\S)/;

  // level > 0: tiêu đề được đánh dấu sẵn khi trích xuất (cỡ chữ/font thật trong file gốc).
  // hasMarkup: tài liệu đã có đánh dấu => KHÔNG đoán in đậm bằng quy tắc chữ HOA / đánh số nữa.
  function classifyBlock(text, level, hasMarkup) {
    const trimmed = text.trim();
    const mathOps = (trimmed.match(/[≤≥≠⇐⇒→⊂⊃∈∉∀∃∞∫∑√=|]/g) || []).length;

    if (level > 0) {
      return level >= 3
        ? { tag: 'h3', cls: 'doc-block doc-block--h3' }
        : { tag: 'h2', cls: 'doc-block doc-block--h2' };
    }
    if (LIST_START_RE.test(trimmed) && !(mathOps >= 3 && trimmed.length <= 220 && !/^[-–—•●]/.test(trimmed))) {
      return { tag: 'p', cls: 'doc-block doc-block--list' };
    }
    if (mathOps >= 2 && trimmed.length <= 220) {
      return { tag: 'p', cls: 'doc-block doc-block--math' };
    }
    if (!hasMarkup && mathOps === 0) {
      if (
        trimmed.length <= 95 &&
        (/^(phần\s+[ivx\d]+|chương\s+[ivx\d]+|bài\s+\d+)/i.test(trimmed) ||
          (trimmed.length >= 8 &&
            /\s/.test(trimmed) &&
            !/[,;.]/.test(trimmed) &&
            trimmed === trimmed.toUpperCase() &&
            /[A-ZÀ-Ỹ]/.test(trimmed)))
      ) {
        return { tag: 'h2', cls: 'doc-block doc-block--h2' };
      }
    }
    return { tag: 'p', cls: 'doc-block doc-block--p' };
  }

  // Khởi tạo Markdown-it (html: false để an toàn) + KaTeX + DOMPurify
  const mdRenderer = window.markdownit
    ? window.markdownit({ html: false, linkify: true, breaks: false, typographer: false })
    : null;

  function renderMathInMarkdown(mdText) {
    const mathTokens = [];
    const stash = (tex, displayMode) => {
      const idx = mathTokens.length;
      let rendered = '';
      if (window.katex) {
        try {
          rendered = window.katex.renderToString(tex.trim(), {
            displayMode,
            throwOnError: false,
            strict: false,
          });
        } catch (err) {
          rendered = `<code>${escapeHtml(tex)}</code>`;
        }
      } else {
        rendered = `<code>${escapeHtml(tex)}</code>`;
      }
      mathTokens.push(rendered);
      return `@@SMARTRAGMATH${idx}@@`;
    };

    // Bảo vệ công thức riêng dòng $$...$$ trước, sau đó đến công thức trong dòng $...$
    let protectedMd = String(mdText || '')
      .replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => `\n\n${stash(tex, true)}\n\n`)
      .replace(/(?<!\\)\$(?!\s)([^$\n]+?)(?<!\s)\$/g, (_, tex) => stash(tex, false));

    let html = mdRenderer ? mdRenderer.render(protectedMd) : `<p>${escapeHtml(protectedMd)}</p>`;
    html = html.replace(/@@SMARTRAGMATH(\d+)@@/g, (_, idx) => mathTokens[Number(idx)] || '');

    if (window.DOMPurify) {
      html = window.DOMPurify.sanitize(html, {
        ADD_TAGS: [
          'math',
          'semantics',
          'mrow',
          'mi',
          'mo',
          'mn',
          'msup',
          'msub',
          'msubsup',
          'mfrac',
          'msqrt',
          'mroot',
          'mtext',
          'mspace',
          'mtable',
          'mtr',
          'mtd',
          'mover',
          'munder',
          'munderover',
          'annotation',
        ],
        ADD_ATTR: ['class', 'style', 'aria-hidden', 'encoding', 'xmlns', 'mathvariant'],
      });
    }
    return html;
  }

  function hasMarkdownOrLatex(text) {
    return (
      /<!--\s*page:\s*\d+/i.test(text) ||
      /\$\$[\s\S]+?\$\$/.test(text) ||
      /(?<!\\)\$(?!\s)[^$\n]+?(?<!\s)\$/.test(text) ||
      /\*\*[^*\n]+\*\*/.test(text) ||
      /^\|.+\|\s*$/m.test(text)
    );
  }

  function splitIntoMarkedPages(text) {
    const markerRegex = /<!--\s*page:\s*(\d+)(?:\s*\|\s*source:\s*([a-z_]+))?\s*-->/gi;
    const matches = [...text.matchAll(markerRegex)];
    if (!matches.length) return null;

    const pages = [];
    for (let i = 0; i < matches.length; i++) {
      const pageNum = Number(matches[i][1]) || i + 1;
      const source = matches[i][2] || 'extract';
      const start = matches[i].index + matches[i][0].length;
      const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
      const content = text.slice(start, end).trim();
      if (content) pages.push({ pageNum, source, content, start, end });
    }
    return pages.length ? pages : null;
  }

  function applyDomHighlightsToSheet(sheetBody, validHighlights) {
    if (!sheetBody || !validHighlights.length) return;
    for (const hl of validHighlights) {
      const needle = (hl.selected_text || '').trim();
      if (!needle || needle.length < 2) continue;
      const walker = document.createTreeWalker(sheetBody, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (node.parentElement?.closest('.katex, mark.hl')) continue;
        const pos = node.nodeValue.indexOf(needle);
        if (pos === -1) continue;
        const range = document.createRange();
        range.setStart(node, pos);
        range.setEnd(node, pos + needle.length);
        const mark = document.createElement('mark');
        const hasNoteText = Boolean((hl.note_text || hl.note_content || '').trim());
        mark.className = `hl hl--${hl.color || 'yellow'}`;
        mark.setAttribute('data-ann-id', String(hl.id));
        mark.setAttribute('data-mark-tag', hasNoteText ? 'text' : 'note');
        if (hasNoteText) mark.title = hl.note_text || hl.note_content;
        range.surroundContents(mark);
        break;
      }
    }
  }

  function renderArticle() {
    if (!articleEl) return;
    if (!rawContentText) {
      totalPagesCount = 1;
      currentPageIndex = 1;
      updatePageIndicator();
      articleEl.innerHTML =
        '<div class="pdf-sheet" data-page="1"><div class="reader-empty">Tài liệu này chưa có nội dung văn bản trích xuất.</div></div>';
      return;
    }

    const validHighlights = annotations
      .filter((a) => a.annotation_type === 'HIGHLIGHT')
      .sort((a, b) => (a.start_offset || 0) - (b.start_offset || 0) || a.id - b.id);

    // Chế độ 1: Nội dung Markdown / LaTeX (từ Gemini PDF hoặc tệp .md)
    if (mdRenderer && hasMarkdownOrLatex(rawContentText)) {
      const markedPages = splitIntoMarkedPages(rawContentText);
      const sheets = markedPages || [{ pageNum: 1, content: rawContentText }];

      totalPagesCount = sheets.length;
      currentPageIndex = Math.min(currentPageIndex, totalPagesCount);
      updatePageIndicator();

      articleEl.innerHTML = sheets
        .map((sheet) => {
          const bodyHtml = renderMathInMarkdown(sheet.content);
          return `
            <article class="pdf-sheet" data-page="${sheet.pageNum}">
              <div class="pdf-sheet__body doc-content" lang="vi" style="font-size:${fontSize}px">${bodyHtml}</div>
              <footer class="pdf-sheet__footer">
                <span>${escapeHtml(docTitleText)}</span>
                <span>Trang ${sheet.pageNum} / ${totalPagesCount}</span>
              </footer>
            </article>
          `;
        })
        .join('');

      articleEl.querySelectorAll('.pdf-sheet__body').forEach((bodyEl) => {
        applyDomHighlightsToSheet(bodyEl, validHighlights);
      });

      articleEl.querySelectorAll('.hl').forEach((mark) => {
        mark.addEventListener('click', (e) => {
          e.stopPropagation();
          const annId = mark.getAttribute('data-ann-id');
          switchSideTab('notes');
          focusAnnotation(annId);
        });
      });
      window.SmartRagTextBoxLayer?.mountAllPages();
      return;
    }

    // Chế độ 2: Văn bản trích xuất cục bộ (fallback khi chưa chạy Gemini)
    const offsetHighlights = validHighlights.filter(
      (a) =>
        Number.isInteger(a.start_offset) &&
        Number.isInteger(a.end_offset) &&
        a.start_offset >= 0 &&
        a.end_offset > a.start_offset &&
        a.end_offset <= rawContentText.length
    );

    const paragraphs = [];
    const hasMarkup = /^#{1,3}\s+\S/m.test(rawContentText);
    const regex = /[^\n]+(?:\n(?!\n)[^\n]+)*/g;
    let match;
    while ((match = regex.exec(rawContentText)) !== null) {
      let text = match[0];
      let start = match.index;
      let level = 0;
      const mk = text.match(/^(#{1,3})\s+(?=\S)/);
      if (mk) {
        level = mk[1].length === 1 ? 2 : mk[1].length;
        text = text.slice(mk[0].length);
        start += mk[0].length;
      }
      if (text.trim()) {
        paragraphs.push({ text, start, end: start + text.length, level });
      }
    }

    const sheets = [];
    let currentSheet = [];
    let currentChars = 0;

    for (const p of paragraphs) {
      if (currentSheet.length > 0 && currentChars + p.text.length > CHARS_PER_SHEET) {
        sheets.push(currentSheet);
        currentSheet = [];
        currentChars = 0;
      }
      currentSheet.push(p);
      currentChars += p.text.length;
    }
    if (currentSheet.length) sheets.push(currentSheet);
    if (!sheets.length) sheets.push([]);

    totalPagesCount = sheets.length;
    currentPageIndex = Math.min(currentPageIndex, totalPagesCount);
    updatePageIndicator();

    articleEl.innerHTML = sheets
      .map((sheetBlocks, idx) => {
        const pageNum = idx + 1;
        const bodyHtml = sheetBlocks
          .map((blk) => {
            const { tag, cls } = classifyBlock(blk.text, blk.level, hasMarkup);
            const inner = renderBlockWithHighlights(blk.text, blk.start, blk.end, offsetHighlights);
            return `<${tag} class="${cls}" data-start="${blk.start}" data-end="${blk.end}">${inner}</${tag}>`;
          })
          .join('');

        return `
          <article class="pdf-sheet" data-page="${pageNum}">
            <div class="pdf-sheet__body doc-content" lang="vi" style="font-size:${fontSize}px">${bodyHtml}</div>
            <footer class="pdf-sheet__footer">
              <span>${escapeHtml(docTitleText)}</span>
              <span>Trang ${pageNum} / ${totalPagesCount}</span>
            </footer>
          </article>
        `;
      })
      .join('');

    articleEl.querySelectorAll('.hl').forEach((mark) => {
      mark.addEventListener('click', (e) => {
        e.stopPropagation();
        const annId = mark.getAttribute('data-ann-id');
        switchSideTab('notes');
        focusAnnotation(annId);
      });
    });
    window.SmartRagTextBoxLayer?.mountAllPages();
  }

  // Cập nhật số trang hiện tại khi người dùng cuộn
  pagesScrollEl?.addEventListener('scroll', () => {
    const sheets = articleEl?.querySelectorAll('.pdf-sheet');
    if (!sheets || !sheets.length) return;
    const containerTop = pagesScrollEl.getBoundingClientRect().top + 80;
    let activePage = 1;
    sheets.forEach((sh) => {
      if (sh.getBoundingClientRect().top <= containerTop) {
        activePage = Number(sh.getAttribute('data-page')) || 1;
      }
    });
    if (activePage !== currentPageIndex) {
      currentPageIndex = activePage;
      updatePageIndicator();
    }
  });

  function getSelectionInfo() {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0);
    if (!articleEl || !articleEl.contains(range.commonAncestorContainer)) return null;

    const selectedText = sel.toString();
    if (!selectedText || !selectedText.trim()) return null;

    const startBlock =
      range.startContainer.nodeType === 1
        ? range.startContainer.closest('.doc-block')
        : range.startContainer.parentElement?.closest('.doc-block');
    const endBlock =
      range.endContainer.nodeType === 1
        ? range.endContainer.closest('.doc-block')
        : range.endContainer.parentElement?.closest('.doc-block');

    if (!startBlock || !endBlock) {
      const idx = rawContentText.indexOf(selectedText.trim());
      return {
        text: selectedText.trim(),
        startOffset: idx >= 0 ? idx : null,
        endOffset: idx >= 0 ? idx + selectedText.trim().length : null,
        rect: range.getBoundingClientRect(),
      };
    }

    const preStart = document.createRange();
    preStart.selectNodeContents(startBlock);
    preStart.setEnd(range.startContainer, range.startOffset);
    const startOffset = Number(startBlock.getAttribute('data-start')) + preStart.toString().length;

    const preEnd = document.createRange();
    preEnd.selectNodeContents(endBlock);
    preEnd.setEnd(range.endContainer, range.endOffset);
    const endOffset = Number(endBlock.getAttribute('data-start')) + preEnd.toString().length;

    if (endOffset <= startOffset) return null;

    return {
      text: selectedText.trim(),
      startOffset,
      endOffset,
      rect: range.getBoundingClientRect(),
    };
  }

  function focusAnnotation(annId) {
    articleEl?.querySelectorAll('.hl').forEach((m) => {
      m.classList.toggle('is-focused', m.getAttribute('data-ann-id') === String(annId));
    });
    const card = annotationsListEl?.querySelector(`.ann-card[data-ann-id="${annId}"]`);
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function renderAnnotations() {
    if (!annotationsListEl) return;
    if (annCountBadge) annCountBadge.textContent = annotations.length;

    const filtered = annotations.filter((a) => {
      if (activeAnnFilter === 'all') return true;
      if (activeAnnFilter === 'TEXT') return a.annotation_type === 'TEXT';
      if (activeAnnFilter === 'HIGHLIGHT') return a.annotation_type === 'HIGHLIGHT';
      if (activeAnnFilter === 'NOTE') return a.annotation_type === 'NOTE';
      return (a.color || 'yellow') === activeAnnFilter;
    });

    if (!filtered.length) {
      annotationsListEl.innerHTML =
        '<div class="reader-empty">Chưa có đánh dấu hoặc Text nào. Hãy bôi đen chữ để đánh dấu hoặc bấm nút "Text" bên dưới!</div>';
      return;
    }

    annotationsListEl.innerHTML = filtered
      .map((a) => {
        const isText = a.annotation_type === 'TEXT';
        const isNoteOnly = a.annotation_type === 'NOTE';
        const colorKey = COLOR_LABELS[a.color] ? a.color : isText ? 'black' : isNoteOnly ? 'violet' : 'yellow';
        const cardColorClass = `ann-card--${escapeHtml(colorKey)}`;
        const typeLabel = isText
          ? `Text · ${COLOR_LABELS[colorKey]}`
          : isNoteOnly
            ? `Ghi chú · ${COLOR_LABELS[colorKey]}`
            : `Đánh dấu · ${COLOR_LABELS[colorKey]}`;
        const quoteBlock = a.selected_text
          ? `<blockquote class="ann-card__quote">"${escapeHtml(a.selected_text)}"</blockquote>`
          : '';
        const noteBlock = a.note_text
          ? `<p class="ann-card__note">${escapeHtml(a.note_text)}</p>`
          : '<p class="ann-card__note" style="opacity:0.65;font-style:italic;">(Chưa có lời giải thích — bấm bút chì để thêm)</p>';
        const timeStr = formatDateTime(a.updated_at || a.created_at);

        return `
          <article class="ann-card ${cardColorClass}" data-ann-id="${a.id}" data-ann-type="${escapeHtml(a.annotation_type)}" data-ann-page="${a.page_number || 1}">
            <div class="ann-card__top">
              <span class="ann-card__type">
                <span class="ann-card__dot ann-card__dot--${escapeHtml(colorKey)}"></span>
                <span>${typeLabel}</span>
              </span>
              <div class="ann-card__actions">
                <button type="button" class="ann-icon-btn js-edit-ann" data-id="${a.id}" title="${isText ? 'Sửa nội dung Text' : 'Sửa ghi chú'}">
                  <i data-lucide="pencil" aria-hidden="true"></i>
                </button>
                <button type="button" class="ann-icon-btn ann-icon-btn--del js-del-ann" data-id="${a.id}" title="Xóa">
                  <i data-lucide="trash-2" aria-hidden="true"></i>
                </button>
              </div>
            </div>
            ${quoteBlock}
            ${noteBlock}
            <span class="ann-card__time">
              <i data-lucide="clock" aria-hidden="true"></i>
              <span>Trang ${a.page_number || 1} · ${escapeHtml(timeStr)}</span>
            </span>
          </article>
        `;
      })
      .join('');

    annotationsListEl.querySelectorAll('.ann-card').forEach((card) => {
      card.addEventListener('click', () => {
        const annId = card.getAttribute('data-ann-id');
        const annType = card.getAttribute('data-ann-type');
        const annPage = Number(card.getAttribute('data-ann-page')) || 1;
        if (annType === 'TEXT') {
          scrollToSheet(annPage);
          window.SmartRagTextBoxLayer?.focusTextBox(annId);
          return;
        }
        const mark = articleEl?.querySelector(`.hl[data-ann-id="${annId}"]`);
        if (mark) {
          mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
          focusAnnotation(annId);
        }
      });
    });

    annotationsListEl.querySelectorAll('.js-edit-ann').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-id');
        const ann = annotations.find((a) => String(a.id) === String(id));
        if (!ann) return;
        const promptLabel = ann.annotation_type === 'TEXT' ? 'Nhập nội dung Text mới:' : 'Nhập lời giải thích / ghi chú mới:';
        const nextNote = window.prompt(promptLabel, ann.note_text || '');
        if (nextNote === null || (ann.annotation_type === 'TEXT' && !nextNote.trim())) return;
        await updateAnnotation(id, { noteText: nextNote });
        if (ann.annotation_type === 'TEXT') {
          await window.SmartRagTextBoxLayer?.init(documentId);
        }
      });
    });

    annotationsListEl.querySelectorAll('.js-del-ann').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-id');
        const ann = annotations.find((a) => String(a.id) === String(id));
        if (!window.confirm(ann?.annotation_type === 'TEXT' ? 'Xóa ô Text này?' : 'Xóa đánh dấu / ghi chú này?')) return;
        await deleteAnnotation(id);
        if (ann?.annotation_type === 'TEXT') {
          await window.SmartRagTextBoxLayer?.init(documentId);
        }
      });
    });

    if (window.lucide) window.lucide.createIcons();
  }

  async function saveAnnotation(payload) {
    const body = {
      pageNumber: currentPageIndex || 1,
      ...payload,
    };
    const res = await fetch(`/api/annotations/document/${documentId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.ok) await loadAnnotations();
  }

  async function updateAnnotation(id, payload) {
    const res = await fetch(`/api/annotations/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) await loadAnnotations();
  }

  async function deleteAnnotation(id) {
    const res = await fetch(`/api/annotations/${id}`, { method: 'DELETE' });
    if (res.ok) await loadAnnotations();
  }

  async function loadAnnotations() {
    try {
      const res = await fetch(`/api/annotations/document/${documentId}`);
      const json = await res.json();
      annotations = res.ok && Array.isArray(json.data) ? json.data : [];
      renderArticle();
      renderAnnotations();
    } catch (err) {
      console.error('loadAnnotations error:', err);
    }
  }

  window.SmartRagReloadAnnotations = loadAnnotations;

  function stripPlainMarkdown(text) {
    return String(text || '')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/__(.*?)__/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/^[ \t]*#{1,6}\s+/gm, '')
      .replace(/^[ \t]*>\s?/gm, '')
      .replace(/^[ \t]*\*\s+/gm, '- ')
      .replace(/(?<!\S)\*([^*\n]+)\*(?!\S)/g, '$1');
  }

  function jumpToSourcePage(pageNum) {
    const target = Math.max(1, Number(pageNum) || 1);
    if (activeViewMode === 'original' && pdfjsContainerEl) {
      const card = pdfjsContainerEl.querySelector(`.pdfjs-page-card[data-pdf-page="${target}"]`);
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'start' });
        pdfJsCurrentPage = target;
        syncBottomBarForView();
        triggerFlashPulse(card);
        return;
      }
    }
    scrollToSheet(target);
    const sheet = articleEl?.querySelector(`.pdf-sheet[data-page="${target}"]`);
    if (sheet) triggerFlashPulse(sheet);
  }

  function renderRagBotContent(container, rawAnswer) {
    const clean = stripPlainMarkdown(rawAnswer).trim();
    if (!clean) {
      container.textContent = '';
      return;
    }

    const srcMatch = clean.match(/\n\s*Nguồn:\s*\n([\s\S]+)$/i);
    if (!srcMatch) {
      container.textContent = clean;
      return;
    }

    const mainBody = clean.slice(0, srcMatch.index).trim();
    const sourceLines = srcMatch[1]
      .split('\n')
      .map((l) => l.replace(/^\s*[-•]\s*/, '').trim())
      .filter(Boolean);

    const uniqueSources = [...new Set(sourceLines)];

    const sourcesHtml = uniqueSources
      .map((line) => {
        const pageMatch = line.match(/Trang\s+(\d+)/i);
        const pageNum = pageMatch ? Number(pageMatch[1]) : 1;
        return `
          <button type="button" class="rag-source-link" data-source-page="${pageNum}" title="Nhấn để di chuyển tới Trang ${pageNum}">
            <i data-lucide="book-open" aria-hidden="true"></i>
            <span>${escapeHtml(line)}</span>
            <i data-lucide="arrow-up-right" aria-hidden="true"></i>
          </button>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="rag-answer-text">${escapeHtml(mainBody)}</div>
      ${
        uniqueSources.length
          ? `<div class="rag-sources"><div class="rag-sources__title">Nguồn:</div><div class="rag-sources__list">${sourcesHtml}</div></div>`
          : ''
      }
    `;

    container.querySelectorAll('.rag-source-link').forEach((btn) => {
      btn.addEventListener('click', () => {
        jumpToSourcePage(Number(btn.getAttribute('data-source-page')) || 1);
      });
    });

    if (window.lucide) window.lucide.createIcons();
  }

  // AI RAG Chat (SSE)
  async function askDocumentAI(question) {
    const cleanQ = (question || '').trim();
    if (!cleanQ || !ragMessagesEl) return;

    const welcome = ragMessagesEl.querySelector('.rag-welcome');
    if (welcome) welcome.remove();

    const userMsg = document.createElement('div');
    userMsg.className = 'rag-msg rag-msg--user';
    userMsg.innerHTML = `<div>${escapeHtml(cleanQ)}</div><span class="rag-msg__time">${formatDateTime()}</span>`;
    ragMessagesEl.appendChild(userMsg);

    const botMsg = document.createElement('div');
    botMsg.className = 'rag-msg rag-msg--bot';
    const botBody = document.createElement('div');
    botBody.textContent = 'Đang suy nghĩ...';
    const botTime = document.createElement('span');
    botTime.className = 'rag-msg__time';
    botTime.textContent = formatDateTime();
    botMsg.appendChild(botBody);
    botMsg.appendChild(botTime);
    ragMessagesEl.appendChild(botMsg);
    ragMessagesEl.scrollTop = ragMessagesEl.scrollHeight;

    try {
      const response = await fetch(`/api/documents/${documentId}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: cleanQ, history: ragHistory }),
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        botBody.textContent = `Lỗi server (${response.status}): ${errText || 'Không thể gọi AI RAG'}`;
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let currentEvent = '';
      let fullAnswer = '';
      let hasError = false;
      botBody.textContent = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();

        for (const line of lines) {
          if (line.startsWith('event: ')) {
            currentEvent = line.slice(7).trim();
          } else if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              if (currentEvent === 'token') {
                fullAnswer += data.token;
                botBody.textContent = stripPlainMarkdown(fullAnswer);
                ragMessagesEl.scrollTop = ragMessagesEl.scrollHeight;
              } else if (currentEvent === 'error') {
                hasError = true;
                botBody.textContent = `Lỗi: ${data.message}`;
              } else if (currentEvent === 'done') {
                renderRagBotContent(botBody, fullAnswer);
                botTime.textContent = formatDateTime(data.timestamp);
                ragMessagesEl.scrollTop = ragMessagesEl.scrollHeight;
              }
            } catch (parseErr) {
              console.warn('SSE parse skip:', parseErr.message);
            }
          }
        }
      }

      if (fullAnswer && !hasError) {
        renderRagBotContent(botBody, fullAnswer);
        ragHistory.push({ role: 'user', content: cleanQ });
        ragHistory.push({ role: 'assistant', content: stripPlainMarkdown(fullAnswer) });
      } else if (!fullAnswer && !hasError) {
        botBody.textContent = 'AI không trả về nội dung. Hãy thử khởi động lại server (npm run dev).';
      }
    } catch (err) {
      botBody.textContent = 'Không thể kết nối AI RAG. Kiểm tra lại cấu hình API Key trong .env.';
    }
  }

  ragForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = ragInput?.value.trim();
    if (!q) return;
    ragInput.value = '';
    askDocumentAI(q);
  });

  document.querySelectorAll('.rag-chip').forEach((chip) => {
    chip.addEventListener('click', () => askDocumentAI(chip.getAttribute('data-prompt')));
  });

  // Tóm tắt AI
  summaryBtn?.addEventListener('click', async () => {
    if (!summaryResultEl) return;
    summaryBtn.disabled = true;
    summaryResultEl.innerHTML = '<div class="reader-empty">AI đang phân tích và tóm tắt tài liệu...</div>';

    try {
      const res = await fetch(`/api/documents/${documentId}/summarize`, { method: 'POST' });
      const json = await res.json();
      if (!res.ok) {
        summaryResultEl.innerHTML = `<div class="reader-empty">Lỗi: ${escapeHtml(json.message || 'Không thể tóm tắt')}</div>`;
        return;
      }

      const data = json.data || {};
      const pointsHtml = (data.keyPoints || []).map((p) => `<li>${escapeHtml(p)}</li>`).join('');
      const kwHtml = (data.keywords || []).map((k) => `<span class="summary-kw">#${escapeHtml(k)}</span>`).join('');

      summaryResultEl.innerHTML = `
        <div class="summary-box">
          <span class="summary-box__time">Tạo lúc ${escapeHtml(formatDateTime(data.generatedAt))}</span>
          <p class="summary-box__overview">${escapeHtml(data.overview)}</p>
          ${pointsHtml ? `<ul class="summary-points">${pointsHtml}</ul>` : ''}
          ${kwHtml ? `<div class="summary-keywords">${kwHtml}</div>` : ''}
        </div>
      `;
    } catch (err) {
      summaryResultEl.innerHTML = '<div class="reader-empty">Lỗi kết nối server khi tạo tóm tắt.</div>';
    } finally {
      summaryBtn.disabled = false;
    }
  });

  // Floating Selection Popover (Đánh dấu + 6 màu + Ghi chú + Hỏi AI)
  function hidePopover() {
    popover?.classList.add('is-hidden');
  }

  // Khởi tạo bộ chọn 10 màu trượt ngang (4 ô hiển thị + kéo chuột + cuộn ngang + mũi tên trái/phải)
  function initColorCarousels() {
    document.querySelectorAll('.color-carousel').forEach((carousel) => {
      const track = carousel.querySelector('.color-carousel__track');
      const prevBtn = carousel.querySelector('.color-carousel__nav--prev');
      const nextBtn = carousel.querySelector('.color-carousel__nav--next');
      if (!track) return;

      const STEP = 80; // trượt 2 ô màu (2 * (32 + 8))

      const updateNavButtons = () => {
        if (prevBtn) prevBtn.disabled = track.scrollLeft <= 2;
        if (nextBtn) {
          nextBtn.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
        }
      };

      prevBtn?.addEventListener('mousedown', (e) => e.preventDefault());
      nextBtn?.addEventListener('mousedown', (e) => e.preventDefault());

      prevBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        track.scrollBy({ left: -STEP, behavior: 'smooth' });
      });

      nextBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        track.scrollBy({ left: STEP, behavior: 'smooth' });
      });

      track.addEventListener('scroll', updateNavButtons, { passive: true });

      // Cuộn chuột dọc -> trượt ngang mượt mà trên desktop
      track.addEventListener(
        'wheel',
        (e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.preventDefault();
            track.scrollLeft += e.deltaY;
          }
        },
        { passive: false }
      );

      // Kéo chuột ngang (drag-to-scroll) mà không làm mất vùng chữ đang bôi đen
      let isPointerDown = false;
      let startX = 0;
      let startScrollLeft = 0;
      let draggedDistance = 0;

      track.addEventListener('mousedown', (e) => {
        e.preventDefault();
        isPointerDown = true;
        draggedDistance = 0;
        startX = e.clientX;
        startScrollLeft = track.scrollLeft;
        track.classList.add('is-dragging');
      });

      window.addEventListener('mousemove', (e) => {
        if (!isPointerDown) return;
        const dx = e.clientX - startX;
        draggedDistance = Math.max(draggedDistance, Math.abs(dx));
        track.scrollLeft = startScrollLeft - dx;
      });

      window.addEventListener('mouseup', () => {
        if (!isPointerDown) return;
        isPointerDown = false;
        track.classList.remove('is-dragging');
        if (draggedDistance > 5) {
          track.dataset.justDragged = '1';
          setTimeout(() => {
            delete track.dataset.justDragged;
          }, 80);
        }
      });

      updateNavButtons();
    });
  }

  initColorCarousels();

  async function applyQuickHighlight(color) {
    if (!pendingSelection) return;
    const sel = pendingSelection;
    pendingSelection = null;
    hidePopover();
    window.getSelection()?.removeAllRanges();

    await saveAnnotation({
      annotationType: 'HIGHLIGHT',
      selectedText: sel.text,
      noteText: '',
      color: color || selectedColor,
      startOffset: sel.startOffset,
      endOffset: sel.endOffset,
    });
  }

  articleEl?.addEventListener('mouseup', () => {
    setTimeout(() => {
      const info = getSelectionInfo();
      if (!info) {
        hidePopover();
        return;
      }
      pendingSelection = {
        text: info.text,
        startOffset: info.startOffset,
        endOffset: info.endOffset,
      };
      const left = Math.max(240, Math.min(window.innerWidth - 240, info.rect.left + info.rect.width / 2));
      const top = Math.max(60, info.rect.top - 10);
      popover.style.left = `${left}px`;
      popover.style.top = `${top}px`;
      popover.classList.remove('is-hidden');
      popover.querySelectorAll('[data-hl-color]').forEach((b) => {
        b.classList.toggle('is-selected', b.getAttribute('data-hl-color') === selectedColor);
      });
    }, 10);
  });

  document.addEventListener('mousedown', (e) => {
    if (popover && !popover.contains(e.target) && !articleEl?.contains(e.target)) {
      hidePopover();
    }
  });

  const highlightQuickBtn = document.getElementById('popover-highlight-btn');
  highlightQuickBtn?.addEventListener('mousedown', (e) => e.preventDefault());
  highlightQuickBtn?.addEventListener('click', () => applyQuickHighlight(selectedColor));

  popover?.querySelectorAll('[data-hl-color]').forEach((btn) => {
    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('click', () => {
      const track = btn.closest('.color-carousel__track');
      if (track?.dataset.justDragged) return;
      selectedColor = btn.getAttribute('data-hl-color') || 'yellow';
      localStorage.setItem('smartrag_reader_hl_color', selectedColor);
      popover.querySelectorAll('[data-hl-color]').forEach((b) => {
        b.classList.toggle('is-selected', b === btn);
      });
      applyQuickHighlight(selectedColor);
    });
  });

  const openExplainBtn = document.getElementById('popover-explain-btn');
  openExplainBtn?.addEventListener('mousedown', (e) => e.preventDefault());
  openExplainBtn?.addEventListener('click', () => {
    if (!pendingSelection || !explainModal) return;
    hidePopover();
    modalSelectedColor = selectedColor;
    explainModal.querySelectorAll('[data-modal-color]').forEach((b) => {
      b.classList.toggle('is-selected', b.getAttribute('data-modal-color') === modalSelectedColor);
    });
    if (explainQuote) explainQuote.textContent = `"${pendingSelection.text}"`;
    if (explainNoteInput) explainNoteInput.value = '';
    explainModal.classList.remove('is-hidden');
    setTimeout(() => explainNoteInput?.focus(), 20);
  });

  const askAiSelectionBtn = document.getElementById('popover-ask-ai-btn');
  askAiSelectionBtn?.addEventListener('mousedown', (e) => e.preventDefault());
  askAiSelectionBtn?.addEventListener('click', () => {
    if (!pendingSelection) return;
    const excerpt = pendingSelection.text;
    pendingSelection = null;
    hidePopover();
    window.getSelection()?.removeAllRanges();
    switchSideTab('rag');
    askDocumentAI(`Hãy giải thích rõ đoạn sau trong tài liệu: "${excerpt}"`);
  });

  function closeExplainModal() {
    explainModal?.classList.add('is-hidden');
    pendingSelection = null;
    window.getSelection()?.removeAllRanges();
  }

  document.getElementById('close-explain-modal')?.addEventListener('click', closeExplainModal);
  document.getElementById('cancel-explain-modal')?.addEventListener('click', closeExplainModal);
  explainModal?.addEventListener('click', (e) => {
    if (e.target === explainModal) closeExplainModal();
  });

  explainModal?.querySelectorAll('[data-modal-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.closest('.color-carousel__track')?.dataset.justDragged) return;
      modalSelectedColor = btn.getAttribute('data-modal-color') || 'yellow';
      selectedColor = modalSelectedColor;
      localStorage.setItem('smartrag_reader_hl_color', selectedColor);
      explainModal.querySelectorAll('[data-modal-color]').forEach((b) => {
        b.classList.toggle('is-selected', b === btn);
      });
    });
  });

  explainForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!pendingSelection) return;
    const sel = pendingSelection;
    const noteText = explainNoteInput ? explainNoteInput.value.trim() : '';
    closeExplainModal();

    await saveAnnotation({
      annotationType: 'HIGHLIGHT',
      selectedText: sel.text,
      noteText,
      color: modalSelectedColor,
      startOffset: sel.startOffset,
      endOffset: sel.endOffset,
    });
    switchSideTab('notes');
  });

  // Modal tính năng Text (thêm giải thích tự do từ thanh điều khiển phía dưới)
  function openTextNoteModal() {
    if (!textNoteModal) return;
    if (textNoteInput) textNoteInput.value = '';
    textNoteModal.classList.remove('is-hidden');
    setTimeout(() => textNoteInput?.focus(), 20);
  }

  function closeTextNoteModal() {
    textNoteModal?.classList.add('is-hidden');
  }

  // Bấm nút "Text" -> chèn trực tiếp 1 Text Box kiểu Word vào giữa trang đang đọc
  document.getElementById('add-text-note-btn')?.addEventListener('click', () => {
    const activePage = activeViewMode === 'original' ? pdfJsCurrentPage : currentPageIndex;
    window.SmartRagTextBoxLayer?.createAtCenter(activePage || 1, activeViewMode === 'original');
  });
  document.getElementById('close-text-modal')?.addEventListener('click', closeTextNoteModal);
  document.getElementById('cancel-text-modal')?.addEventListener('click', closeTextNoteModal);
  textNoteModal?.addEventListener('click', (e) => {
    if (e.target === textNoteModal) closeTextNoteModal();
  });

  textNoteModal?.querySelectorAll('[data-text-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.closest('.color-carousel__track')?.dataset.justDragged) return;
      textModalColor = btn.getAttribute('data-text-color') || 'violet';
      textNoteModal.querySelectorAll('[data-text-color]').forEach((b) => {
        b.classList.toggle('is-selected', b === btn);
      });
    });
  });

  textNoteForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const noteText = textNoteInput ? textNoteInput.value.trim() : '';
    if (!noteText) return;
    closeTextNoteModal();
    await saveAnnotation({
      annotationType: 'NOTE',
      noteText,
      color: textModalColor,
    });
    switchSideTab('notes');
  });

  // Chọn màu cho form ghi chú trong sidebar
  document.querySelectorAll('[data-note-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.closest('.color-carousel__track')?.dataset.justDragged) return;
      generalNoteColor = btn.getAttribute('data-note-color') || 'violet';
      document.querySelectorAll('[data-note-color]').forEach((b) => {
        b.classList.toggle('is-selected', b === btn);
      });
    });
  });

  document.getElementById('general-note-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('general-note-input');
    const noteText = input ? input.value.trim() : '';
    if (!noteText) return;
    input.value = '';
    await saveAnnotation({
      annotationType: 'NOTE',
      noteText,
      color: generalNoteColor,
    });
  });

  document.querySelectorAll('.ann-filter-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      activeAnnFilter = pill.getAttribute('data-ann-filter');
      document.querySelectorAll('.ann-filter-pill').forEach((p) => p.classList.remove('is-active'));
      pill.classList.add('is-active');
      renderAnnotations();
    });
  });

  // Bottom bar controls (hỗ trợ cả tab Bản đọc và tab Bản gốc PDF.js)
  document.getElementById('prev-page-btn')?.addEventListener('click', () => {
    if (activeViewMode === 'original' && pdfjsContainerEl) {
      const target = Math.max(1, pdfJsCurrentPage - 1);
      pdfjsContainerEl.querySelector(`.pdfjs-page-card[data-pdf-page="${target}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      pdfJsCurrentPage = target;
      syncBottomBarForView();
      saveReadingProgress(pdfJsCurrentPage);
      return;
    }
    scrollToSheet(currentPageIndex - 1);
  });

  document.getElementById('next-page-btn')?.addEventListener('click', () => {
    if (activeViewMode === 'original' && pdfjsContainerEl) {
      const target = Math.min(pdfJsPageCount || 1, pdfJsCurrentPage + 1);
      pdfjsContainerEl.querySelector(`.pdfjs-page-card[data-pdf-page="${target}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      pdfJsCurrentPage = target;
      syncBottomBarForView();
      saveReadingProgress(pdfJsCurrentPage);
      return;
    }
    scrollToSheet(currentPageIndex + 1);
  });

  document.getElementById('font-dec-btn')?.addEventListener('click', async () => {
    if (activeViewMode === 'original' && pdfJsDoc) {
      pdfJsScale = Math.max(0.75, Math.round((pdfJsScale - 0.15) * 100) / 100);
      await renderPdfJsPages();
      syncBottomBarForView();
      return;
    }
    fontSize = Math.max(13, fontSize - 1);
    applyFontSize();
  });

  document.getElementById('font-inc-btn')?.addEventListener('click', async () => {
    if (activeViewMode === 'original' && pdfJsDoc) {
      pdfJsScale = Math.min(2.2, Math.round((pdfJsScale + 0.15) * 100) / 100);
      await renderPdfJsPages();
      syncBottomBarForView();
      return;
    }
    fontSize = Math.min(28, fontSize + 1);
    applyFontSize();
  });

  document.getElementById('theme-toggle-btn')?.addEventListener('click', () => {
    applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
  });

  document.getElementById('toggle-sidebar-top-btn')?.addEventListener('click', () => applyFocusMode(!isFocusMode));
  document.getElementById('toggle-sidebar-bottom-btn')?.addEventListener('click', () => applyFocusMode(!isFocusMode));

  // Chuyển tab Bản đọc (Markdown + KaTeX) <-> Bản gốc (PDF.js)
  const originalViewEl = document.getElementById('reader-original-view');
  const pdfjsContainerEl = document.getElementById('pdfjs-pages-container');
  const viewTabBtns = document.querySelectorAll('.reader-view-tab');
  let activeViewMode = 'reading';
  let pdfJsDoc = null;
  let pdfJsScale = 1.25;
  let pdfJsPageCount = 0;
  let pdfJsCurrentPage = 1;
  let pdfJsLoading = false;

  async function renderPdfJsPages() {
    if (!pdfJsDoc || !pdfjsContainerEl) return;
    pdfjsContainerEl.innerHTML = '';
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    for (let pageNo = 1; pageNo <= pdfJsDoc.numPages; pageNo++) {
      const page = await pdfJsDoc.getPage(pageNo);
      const viewport = page.getViewport({ scale: pdfJsScale });

      const card = document.createElement('div');
      card.className = 'pdfjs-page-card';
      card.setAttribute('data-pdf-page', String(pageNo));

      const canvas = document.createElement('canvas');
      canvas.className = 'pdfjs-page-canvas';
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      const caption = document.createElement('span');
      caption.className = 'pdfjs-page-caption';
      caption.textContent = `Trang ${pageNo} / ${pdfJsDoc.numPages}`;

      card.appendChild(canvas);
      card.appendChild(caption);
      pdfjsContainerEl.appendChild(card);

      const ctx = canvas.getContext('2d');
      await page.render({
        canvasContext: ctx,
        viewport,
        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null,
      }).promise;
    }
    window.SmartRagTextBoxLayer?.mountAllPages();
  }

  async function ensureOriginalPdfLoaded(fileUrl) {
    if (pdfJsDoc || pdfJsLoading || !fileUrl || !pdfjsContainerEl) return;
    if (!window.pdfjsLib) {
      pdfjsContainerEl.innerHTML =
        '<div class="reader-empty">Không tải được thư viện PDF.js. Vui lòng tải lại trang.</div>';
      return;
    }

    pdfJsLoading = true;
    pdfjsContainerEl.innerHTML = '<p class="reader-loading">Đang tải bản PDF gốc bằng PDF.js...</p>';
    try {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
      pdfJsDoc = await window.pdfjsLib.getDocument(fileUrl).promise;
      pdfJsPageCount = pdfJsDoc.numPages || 1;
      pdfJsCurrentPage = 1;
      await renderPdfJsPages();
      syncBottomBarForView();
    } catch (err) {
      console.error('PDF.js load error:', err);
      pdfjsContainerEl.innerHTML =
        '<div class="reader-empty">Không thể hiển thị tệp PDF gốc. Kiểm tra lại kết nối hoặc tệp tải lên.</div>';
    } finally {
      pdfJsLoading = false;
    }
  }

  function syncBottomBarForView() {
    const ind = document.getElementById('page-indicator');
    const prevBtn = document.getElementById('prev-page-btn');
    const nextBtn = document.getElementById('next-page-btn');
    const fsInd = document.getElementById('font-size-indicator');

    if (activeViewMode === 'original' && pdfJsPageCount > 0) {
      if (ind) ind.textContent = `Trang ${pdfJsCurrentPage} / ${pdfJsPageCount}`;
      if (prevBtn) prevBtn.disabled = pdfJsCurrentPage <= 1;
      if (nextBtn) nextBtn.disabled = pdfJsCurrentPage >= pdfJsPageCount;
      if (fsInd) fsInd.textContent = `${Math.round(pdfJsScale * 100)}%`;
    } else {
      updatePageIndicator();
      if (fsInd) fsInd.textContent = `${Math.round(fontSize)}px`;
    }
  }

  function switchReaderView(mode) {
    activeViewMode = mode === 'original' ? 'original' : 'reading';
    hidePopover();

    viewTabBtns.forEach((btn) => {
      const isMatch = btn.getAttribute('data-reader-view') === activeViewMode;
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
    });

    pagesScrollEl?.classList.toggle('is-hidden', activeViewMode === 'original');
    originalViewEl?.classList.toggle('is-hidden', activeViewMode !== 'original');

    if (activeViewMode === 'original') {
      const origBtn = document.getElementById('tab-original-view');
      const fileUrl = origBtn?.getAttribute('data-file-url');
      ensureOriginalPdfLoaded(fileUrl);
    }
    syncBottomBarForView();
  }

  viewTabBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchReaderView(btn.getAttribute('data-reader-view')));
  });

  // Cập nhật số trang khi cuộn ở tab Bản gốc (PDF.js)
  originalViewEl?.addEventListener('scroll', () => {
    if (activeViewMode !== 'original' || !pdfjsContainerEl) return;
    const cards = pdfjsContainerEl.querySelectorAll('.pdfjs-page-card');
    if (!cards.length) return;
    const containerTop = originalViewEl.getBoundingClientRect().top + 80;
    let activePage = 1;
    cards.forEach((c) => {
      if (c.getBoundingClientRect().top <= containerTop) {
        activePage = Number(c.getAttribute('data-pdf-page')) || 1;
      }
    });
    if (activePage !== pdfJsCurrentPage) {
      pdfJsCurrentPage = activePage;
      syncBottomBarForView();
    }
  });

  // Dựng lại bản đọc bằng Gemini AI (Markdown + công thức LaTeX chuẩn)
  const rebuildAiBtn = document.getElementById('rebuild-ai-btn');
  rebuildAiBtn?.addEventListener('click', async () => {
    const ok = window.confirm(
      'Dùng Gemini AI đọc trực tiếp tệp PDF gốc (theo cụm 4 trang) để dựng lại Markdown và công thức Toán LaTeX?\nQuá trình có thể mất 15–40 giây tùy số trang.'
    );
    if (!ok) return;

    rebuildAiBtn.disabled = true;
    const oldHtml = rebuildAiBtn.innerHTML;
    rebuildAiBtn.innerHTML = '<i data-lucide="loader-2" aria-hidden="true"></i><span>Đang dựng lại...</span>';
    if (window.lucide) window.lucide.createIcons();

    try {
      const res = await fetch(`/api/documents/${documentId}/reprocess?mode=ai`, { method: 'POST' });
      const json = await res.json();
      if (!res.ok) {
        alert(json.message || 'Không thể dựng lại tài liệu bằng Gemini AI.');
        return;
      }
      rawContentText = json.data?.content_text || rawContentText;
      renderArticle();
      if (pagesScrollEl) pagesScrollEl.scrollTop = 0;
    } catch (err) {
      alert('Lỗi kết nối server khi dựng lại bằng AI.');
    } finally {
      rebuildAiBtn.disabled = false;
      rebuildAiBtn.innerHTML = oldHtml;
      if (window.lucide) window.lucide.createIcons();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (explainModal && !explainModal.classList.contains('is-hidden')) closeExplainModal();
      if (textNoteModal && !textNoteModal.classList.contains('is-hidden')) closeTextNoteModal();
    }
  });

  function triggerFlashPulse(el) {
    if (!el) return;
    el.classList.remove('is-flash-pulse');
    void el.offsetWidth;
    el.classList.add('is-flash-pulse');
    setTimeout(() => el.classList.remove('is-flash-pulse'), 2100);
  }

  function handleDeepLinkParams() {
    const params = new URLSearchParams(window.location.search);
    const targetPage = Number(params.get('page')) || 0;
    const highlightId = params.get('highlight');
    const noteId = params.get('note');
    const textId = params.get('text');
    const tabParam = params.get('tab');

    if (textId) {
      if (targetPage > 0) scrollToSheet(targetPage);
      if (window.SmartRagTextBoxLayer?.focusTextBox(textId)) return true;
    }

    if (tabParam === 'notes' || highlightId || noteId) {
      switchSideTab('notes');
    }

    if (highlightId) {
      const mark = articleEl?.querySelector(`.hl[data-ann-id="${highlightId}"]`);
      const card = annotationsListEl?.querySelector(`.ann-card[data-ann-id="${highlightId}"]`);
      if (mark) {
        mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
        focusAnnotation(highlightId);
        triggerFlashPulse(mark);
        triggerFlashPulse(card);
        return true;
      }
      if (targetPage > 0) scrollToSheet(targetPage);
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        triggerFlashPulse(card);
        return true;
      }
    }

    if (noteId) {
      const mark = articleEl?.querySelector(`.hl[data-ann-id="${noteId}"]`);
      const card = annotationsListEl?.querySelector(`.ann-card[data-ann-id="${noteId}"]`);
      if (mark) {
        mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
        triggerFlashPulse(mark);
      } else if (targetPage > 0) {
        scrollToSheet(targetPage);
      }
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        focusAnnotation(noteId);
        triggerFlashPulse(card);
        return true;
      }
    }

    if (targetPage > 0) {
      scrollToSheet(targetPage);
      return true;
    }

    return false;
  }

  async function loadChatHistory() {
    if (!ragMessagesEl) return;
    try {
      const res = await fetch(`/api/documents/${documentId}/chat`);
      const json = await res.json();
      const msgs = res.ok && Array.isArray(json.data?.messages) ? json.data.messages : [];
      if (!msgs.length) return;

      const welcome = ragMessagesEl.querySelector('.rag-welcome');
      if (welcome) welcome.remove();

      ragHistory = [];
      for (const m of msgs) {
        const isUser = String(m.role).toUpperCase() === 'USER';
        const div = document.createElement('div');
        div.className = isUser ? 'rag-msg rag-msg--user' : 'rag-msg rag-msg--bot';
        const body = document.createElement('div');
        if (isUser) {
          body.textContent = m.content || '';
        } else {
          renderRagBotContent(body, m.content || '');
        }
        const timeEl = document.createElement('span');
        timeEl.className = 'rag-msg__time';
        timeEl.textContent = formatDateTime(m.created_at);
        div.appendChild(body);
        div.appendChild(timeEl);
        ragMessagesEl.appendChild(div);

        ragHistory.push({
          role: isUser ? 'user' : 'assistant',
          content: stripPlainMarkdown(m.content || ''),
        });
      }
      ragMessagesEl.scrollTop = ragMessagesEl.scrollHeight;
    } catch (err) {
      console.error('loadChatHistory error:', err);
    }
  }

  async function initReader() {
    applyFontSize();
    applyTheme(currentTheme);
    applyFocusMode(isFocusMode);

    try {
      const res = await fetch(`/api/documents/${documentId}`);
      const json = await res.json();
      if (res.ok && json.data) {
        rawContentText = json.data.content_text || '';
        docTitleText = json.data.title || '';
      }
    } catch (err) {
      console.error('loadDocument error:', err);
    }

    await loadAnnotations();
    await loadChatHistory();
    await window.SmartRagTextBoxLayer?.init(documentId);
    const jumped = handleDeepLinkParams();
    if (!jumped && pagesScrollEl) pagesScrollEl.scrollTop = 0;
  }

  initReader();
})();
