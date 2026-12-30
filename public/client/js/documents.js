let DOCUMENTS_DATA = [];
let SUBJECTS_CACHE = [];

let selectedDocId = null;
let activeTypeFilter = 'all';
let searchQuery = '';
const initialUrlParams = new URLSearchParams(window.location.search);
let activeSubjectId = initialUrlParams.get('subjectId') || null;
let selectedUploadFile = null;
let selectedDocType = 'PDF';
let isTitleManuallyEdited = false;

// State cho component NoteHighlightSummary
let nhState = {
  docId: null,
  loading: false,
  notes: { total: 0, items: [] },
  highlights: { total: 0, colors: [], items: [] },
  expandedTab: null, // 'notes' | 'highlights' | null
};
let nhRequestToken = 0;

function formatFileNameToTitle(fileName) {
  if (!fileName) return '';
  const cleaned = String(fileName)
    .replace(/\.[^/.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned.charAt(0).toLocaleUpperCase('vi-VN') + cleaned.slice(1);
}

const DOC_TYPE_LABELS = {
  PDF: 'PDF',
  NOTE: 'Ghi chú',
  EXERCISE: 'Bài tập',
};

const STATUS_LABELS = {
  PENDING: 'Đang chờ xử lý',
  PROCESSING: 'Đang xử lý...',
  INDEXED: 'Đã lập chỉ mục',
  FAILED: 'Lỗi xử lý',
};

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

function formatDateTime(isoStr) {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '—';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${d.getFullYear()} · ${hh}:${mm}`;
}

function normalizeDocumentFromApi(row) {
  const docType = ['PDF', 'NOTE', 'EXERCISE'].includes(row.doc_type) ? row.doc_type : 'PDF';
  const subjectName = row.subject_name || `Môn #${row.subject_id}`;
  const chapterTitle = row.chapter_title || '';
  const statusText = STATUS_LABELS[row.processing_status] || row.processing_status || 'Đang chờ xử lý';

  return {
    id: String(row.id),
    subjectId: String(row.subject_id),
    chapterId: row.chapter_id,
    title: row.title,
    subject: subjectName,
    chapterTitle,
    docType,
    docTypeLabel: DOC_TYPE_LABELS[docType],
    fileUrl: row.file_url || null,
    fileSizeBytes: Number(row.file_size_bytes || 0),
    previewPage: Math.max(1, Number(row.preview_page) || 1),
    totalPages: Math.max(1, Number(row.total_pages) || Number(row.preview_page) || 1),
    processingStatus: row.processing_status || 'PENDING',
    createdAt: row.created_at || null,
    lastOpenedAt: row.last_opened_at || null,
    meta: chapterTitle
      ? `${subjectName} · ${chapterTitle} · ${statusText}`
      : `${subjectName} · ${statusText}`,
    eyebrow: (chapterTitle || `${subjectName} · ${DOC_TYPE_LABELS[docType]}`).toUpperCase(),
    heading: row.title,
    excerpt:
      row.preview_excerpt ||
      (row.error_message
        ? `Lỗi xử lý: ${row.error_message}`
        : 'Tài liệu đã được lưu vào cơ sở dữ liệu. Chưa có đoạn trích xem trước.'),
    pageLabel:
      docType === 'NOTE' ? 'Ghi chú' : `Trang ${Math.max(1, Number(row.preview_page) || 1)}`,
  };
}

function navigateToReader(docId) {
  if (!docId) return;
  fetch(`/api/documents/${docId}/open`, { method: 'PATCH' }).catch(() => {});
  window.location.href = `/documents/${docId}/read`;
}

function updateStudyToolLinks() {
  const quizLink = document.querySelector('[data-study-tool="quiz"]');
  const flashcardLink = document.querySelector('[data-study-tool="flashcards"]');
  const qaLink = document.querySelector('[data-study-tool="qa"]');
  const summaryLink = document.querySelector('[data-study-tool="summary"]');
  const mindmapLink = document.querySelector('[data-study-tool="mindmap"]');

  if (quizLink) {
    quizLink.setAttribute('href', selectedDocId ? `/documents/${encodeURIComponent(selectedDocId)}/quiz` : '/documents/quiz');
  }
  if (flashcardLink) {
    flashcardLink.setAttribute('href', selectedDocId ? `/documents/${encodeURIComponent(selectedDocId)}/flashcards` : '/documents/flashcards');
  }
  if (qaLink) {
    qaLink.setAttribute('href', selectedDocId ? `/documents/${encodeURIComponent(selectedDocId)}/qa` : '/documents/qa');
  }
  if (summaryLink) {
    summaryLink.setAttribute('href', selectedDocId ? `/documents/${encodeURIComponent(selectedDocId)}/summary` : '/documents/summary');
  }
  if (mindmapLink) {
    mindmapLink.setAttribute('href', selectedDocId ? `/documents/${encodeURIComponent(selectedDocId)}/mindmap` : '/documents/mindmap');
  }
}

function setSelectedDocId(nextId) {
  selectedDocId = nextId ? String(nextId) : null;
  renderDocuments();
  renderPreview();
  updateStudyToolLinks();
}

/**
 * Component DocumentCard: render 1 thẻ tài liệu kèm trạng thái selected, click lần 1/2 và double-click
 */
function DocumentCard({ doc, isSelected, onClick, onDoubleClick }) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('data-doc-id', doc.id);
  btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
  btn.className = isSelected ? 'doc-row is-selected' : 'doc-row';
  btn.title = isSelected
    ? 'Nhấn lần nữa để mở trang đọc tài liệu'
    : 'Nhấn để xem trước · Nhấn đúp để đọc ngay';

  const badgeClass =
    doc.docType === 'PDF' ? 'doc-badge doc-badge--pdf' : 'doc-badge doc-badge--note';

  btn.innerHTML = `
    <div class="doc-row-main">
      <span class="${badgeClass}">${escapeHtml(doc.docTypeLabel)}</span>
      <div class="doc-row-text">
        <span class="doc-row-title">${escapeHtml(doc.title)}</span>
        <span class="doc-row-meta">${escapeHtml(doc.meta)}</span>
      </div>
    </div>
    <span class="material-symbols-outlined icon-sm icon-muted icon-shrink" aria-hidden="true">chevron_right</span>
  `;

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick(doc.id);
  });

  btn.addEventListener('dblclick', (e) => {
    e.stopPropagation();
    onDoubleClick(doc.id);
  });

  return btn;
}

/**
 * Component DocumentPreviewPanel: hiển thị hoặc ẩn panel Bản xem trước cho tài liệu đang chọn
 */
function DocumentPreviewPanel({ doc }) {
  const panelEl = document.getElementById('document-preview-panel');
  const gridEl = document.querySelector('.docs-grid');
  if (!panelEl) return;

  if (!doc) {
    panelEl.classList.add('is-hidden');
    gridEl?.classList.remove('is-preview-open');
    return;
  }

  panelEl.classList.remove('is-hidden');
  gridEl?.classList.add('is-preview-open');

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setText('preview-title', doc.title);
  setText('preview-meta', `Nhấn thêm 1 lần nữa vào thẻ hoặc bấm "Đọc tài liệu" để mở`);
  setText('preview-type-val', doc.docTypeLabel);
  setText('preview-size-val', doc.fileSizeBytes > 0 ? formatFileSize(doc.fileSizeBytes) : 'Chưa có tệp');
  setText('preview-created-val', formatDateTime(doc.createdAt));
  setText('preview-pages-val', doc.docType === 'NOTE' ? 'Ghi chú' : `${doc.totalPages} trang`);
  setText('preview-subject-val', doc.subject);
  setText('preview-chapter-val', doc.chapterTitle || 'Chưa phân chương');
  setText('preview-eyebrow', doc.eyebrow);
  setText('preview-heading', doc.heading);
  setText('preview-excerpt', doc.excerpt);
  setText('preview-page', doc.pageLabel);

  const statusPill = document.getElementById('preview-status-pill');
  if (statusPill) {
    statusPill.classList.remove('is-hidden', 'status-pill--pending', 'status-pill--indexed', 'status-pill--error');
    if (doc.processingStatus === 'INDEXED') {
      statusPill.classList.add('status-pill--indexed');
      statusPill.textContent = 'Đã lập chỉ mục';
    } else if (doc.processingStatus === 'FAILED') {
      statusPill.classList.add('status-pill--error');
      statusPill.textContent = 'Lỗi xử lý';
    } else if (doc.processingStatus === 'PROCESSING') {
      statusPill.classList.add('status-pill--pending');
      statusPill.textContent = 'Đang xử lý...';
    } else {
      statusPill.classList.add('status-pill--pending');
      statusPill.textContent = 'Đang chờ xử lý';
    }
  }

  const canDownload = Boolean(doc.fileUrl);
  ['open-doc-btn', 'edit-doc-btn', 'delete-doc-btn', 'preview-rename-btn', 'preview-delete-btn'].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = false;
  });
  ['download-doc-btn', 'preview-download-btn'].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = !canDownload;
  });
}

function formatShortDate(isoStr) {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '—';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${d.getFullYear()}`;
}

/**
 * Component NoteHighlightSummary:
 * Hiển thị gọn 2 chip GHI CHÚ & ĐÁNH DẤU cùng hàng với nút Xóa; danh sách 5 mục nổi lên phía trên không làm co khung thông tin.
 */
function NoteHighlightSummary() {
  const container = document.getElementById('note-highlight-summary');
  if (!container) return;

  if (!nhState.docId) {
    container.innerHTML = '';
    return;
  }

  if (nhState.loading) {
    container.innerHTML = `
      <span class="nh-skeleton-pill" aria-hidden="true"></span>
      <span class="nh-skeleton-pill" aria-hidden="true"></span>
    `;
    return;
  }

  const noteCount = nhState.notes.total || 0;
  const hlCount = nhState.highlights.total || 0;
  const hlColors = Array.isArray(nhState.highlights.colors) ? nhState.highlights.colors : [];
  const visibleColors = hlColors.slice(0, 4);
  const extraColors = hlColors.length > 4 ? hlColors.length - 4 : 0;

  const dotsHtml =
    hlCount > 0 && visibleColors.length > 0
      ? `<span class="nh-color-dots">${visibleColors
          .map((hex) => `<span class="nh-color-dot" style="background:${escapeHtml(hex)}"></span>`)
          .join('')}${extraColors > 0 ? `<span class="nh-color-more">+${extraColors}</span>` : ''}</span>`
      : '';

  const notesExpanded = nhState.expandedTab === 'notes' && noteCount > 0;
  const hlExpanded = nhState.expandedTab === 'highlights' && hlCount > 0;

  let popoverHtml = '';
  if (notesExpanded) {
    const recentTexts = nhState.notes.items.slice(0, 5);
    popoverHtml = `
      <div class="nh-popover" role="region" aria-label="Danh sách Text gần nhất">
        <div class="nh-popover__head">
          <span>Text gần nhất (${noteCount})</span>
          <button type="button" class="nh-popover__close js-nh-close" aria-label="Đóng">
            <span class="material-symbols-outlined icon-xs" aria-hidden="true">close</span>
          </button>
        </div>
        <div class="nh-accordion__list">
          ${recentTexts
            .map((item) => {
              const page = Math.max(1, Number(item.page || item.page_number) || 1);
              const text = (item.content || item.note_content || '').trim();
              const targetUrl = `/documents/${encodeURIComponent(nhState.docId)}/read?page=${page}&text=${encodeURIComponent(item.id)}`;
              return `
                <button type="button" class="nh-item js-nh-jump" data-jump-url="${escapeHtml(targetUrl)}">
                  <span class="nh-item__text" style="color:${escapeHtml(item.color || '#1F1D36')}">${escapeHtml(text)}</span>
                  <span class="nh-item__meta">
                    <span>Trang ${page}</span>
                    <span>${escapeHtml(formatShortDate(item.created_at))}</span>
                  </span>
                </button>
              `;
            })
            .join('')}
        </div>
        <a class="nh-view-all" href="/documents/${encodeURIComponent(nhState.docId)}/read">
          <span>Xem tất cả</span>
          <span class="material-symbols-outlined icon-xs" aria-hidden="true">arrow_forward</span>
        </a>
      </div>
    `;
  } else if (hlExpanded) {
    const recentHighlights = nhState.highlights.items.slice(0, 5);
    popoverHtml = `
      <div class="nh-popover" role="region" aria-label="Danh sách đánh dấu gần nhất">
        <div class="nh-popover__head">
          <span>Đánh dấu gần nhất (${hlCount})</span>
          <button type="button" class="nh-popover__close js-nh-close" aria-label="Đóng">
            <span class="material-symbols-outlined icon-xs" aria-hidden="true">close</span>
          </button>
        </div>
        <div class="nh-accordion__list">
          ${recentHighlights
            .map((item) => {
              const page = Math.max(1, Number(item.page_number) || 1);
              const text = (item.selected_text || '').trim();
              const bgHex = item.color_hex || '#FEF08A';
              const targetUrl = `/documents/${encodeURIComponent(nhState.docId)}/read?page=${page}&highlight=${encodeURIComponent(item.id)}`;
              return `
                <button type="button" class="nh-item js-nh-jump" data-jump-url="${escapeHtml(targetUrl)}">
                  <span class="nh-item__hl-chip" style="background:${escapeHtml(bgHex)}">${escapeHtml(text)}</span>
                  <span class="nh-item__meta">
                    <span>Trang ${page}</span>
                    <span>${escapeHtml(formatShortDate(item.created_at))}</span>
                  </span>
                </button>
              `;
            })
            .join('')}
        </div>
        <a class="nh-view-all" href="/documents/${encodeURIComponent(nhState.docId)}/read?tab=notes">
          <span>Xem tất cả</span>
          <span class="material-symbols-outlined icon-xs" aria-hidden="true">arrow_forward</span>
        </a>
      </div>
    `;
  }

  container.innerHTML = `
    ${popoverHtml}
    <button type="button" class="nh-pill${notesExpanded ? ' is-expanded' : ''}" data-nh-toggle="notes" aria-expanded="${notesExpanded ? 'true' : 'false'}"${noteCount === 0 ? ' disabled' : ''}>
      <span class="material-symbols-outlined" aria-hidden="true">title</span>
      <span>${noteCount === 0 ? 'Text 0' : `Text (${noteCount})`}</span>
      ${noteCount > 0 ? '<span class="material-symbols-outlined nh-pill__chevron" aria-hidden="true">expand_less</span>' : ''}
    </button>

    <button type="button" class="nh-pill${hlExpanded ? ' is-expanded' : ''}" data-nh-toggle="highlights" aria-expanded="${hlExpanded ? 'true' : 'false'}"${hlCount === 0 ? ' disabled' : ''}>
      <span class="material-symbols-outlined" aria-hidden="true">border_color</span>
      <span>${hlCount === 0 ? 'Đánh dấu 0' : `Đánh dấu (${hlCount})`}</span>
      ${dotsHtml}
      ${hlCount > 0 ? '<span class="material-symbols-outlined nh-pill__chevron" aria-hidden="true">expand_less</span>' : ''}
    </button>
  `;

  container.querySelectorAll('[data-nh-toggle]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const tab = btn.getAttribute('data-nh-toggle');
      nhState.expandedTab = nhState.expandedTab === tab ? null : tab;
      NoteHighlightSummary();
    });
  });

  container.querySelector('.js-nh-close')?.addEventListener('click', (e) => {
    e.stopPropagation();
    nhState.expandedTab = null;
    NoteHighlightSummary();
  });

  container.querySelectorAll('.js-nh-jump').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const url = btn.getAttribute('data-jump-url');
      if (url) window.location.href = url;
    });
  });
}

async function loadNoteHighlightSummary(docId) {
  if (!docId) {
    nhState = {
      docId: null,
      loading: false,
      notes: { total: 0, items: [] },
      highlights: { total: 0, colors: [], items: [] },
      expandedTab: null,
    };
    NoteHighlightSummary();
    return;
  }

  const token = ++nhRequestToken;
  nhState = {
    docId: String(docId),
    loading: true,
    notes: { total: 0, items: [] },
    highlights: { total: 0, colors: [], items: [] },
    expandedTab: null,
  };
  NoteHighlightSummary();

  try {
    const [textsRes, hlRes] = await Promise.all([
      fetch(`/api/documents/${docId}/texts`),
      fetch(`/api/documents/${docId}/highlights`),
    ]);
    if (token !== nhRequestToken) return;

    const textsJson = textsRes.ok ? await textsRes.json() : { data: { total: 0, items: [] } };
    const hlJson = hlRes.ok ? await hlRes.json() : { data: { total: 0, colors: [], items: [] } };

    nhState = {
      docId: String(docId),
      loading: false,
      notes: textsJson.data || { total: 0, items: [] },
      highlights: hlJson.data || { total: 0, colors: [], items: [] },
      expandedTab: null,
    };
    NoteHighlightSummary();
  } catch (err) {
    if (token !== nhRequestToken) return;
    console.error('loadNoteHighlightSummary error:', err);
    nhState.loading = false;
    NoteHighlightSummary();
  }
}

function renderPreview() {
  const doc = selectedDocId ? DOCUMENTS_DATA.find((d) => d.id === selectedDocId) || null : null;
  DocumentPreviewPanel({ doc });
  if (doc) {
    if (nhState.docId !== doc.id) {
      loadNoteHighlightSummary(doc.id);
    } else {
      NoteHighlightSummary();
    }
  } else {
    loadNoteHighlightSummary(null);
  }
}

function handleDownloadSelectedDoc() {
  const doc = DOCUMENTS_DATA.find((d) => d.id === selectedDocId);
  if (!doc || !doc.fileUrl) return;
  const link = document.createElement('a');
  link.href = `/api/documents/${doc.id}/file`;
  link.download = doc.title || 'tai-lieu.pdf';
  link.target = '_blank';
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

document.getElementById('open-doc-btn')?.addEventListener('click', () => {
  if (selectedDocId) navigateToReader(selectedDocId);
});
document.getElementById('close-preview-btn')?.addEventListener('click', () => setSelectedDocId(null));
document.getElementById('download-doc-btn')?.addEventListener('click', handleDownloadSelectedDoc);
document.getElementById('preview-download-btn')?.addEventListener('click', handleDownloadSelectedDoc);

function renderDocuments() {
  const listEl = document.getElementById('documents-list');
  if (!listEl) return;

  const q = searchQuery.toLowerCase();
  const filtered = DOCUMENTS_DATA.filter((d) => {
    const matchesType = activeTypeFilter === 'all' || d.docType === activeTypeFilter;
    const matchesSearch =
      !q || d.title.toLowerCase().includes(q) || d.subject.toLowerCase().includes(q);
    return matchesType && matchesSearch;
  });

  const subtitleEl = document.getElementById('doc-count-subtitle');
  if (subtitleEl) {
    if (activeSubjectId) {
      subtitleEl.innerHTML = `${filtered.length} tài liệu của môn đang chọn · <a href="/documents" style="color:var(--primary,#5236E2);text-decoration:underline;font-weight:600;">Xem tất cả</a>`;
    } else {
      subtitleEl.textContent = `${filtered.length} tài liệu trong danh sách`;
    }
  }

  listEl.innerHTML = '';
  if (filtered.length === 0) {
    const emptyMsg = activeSubjectId
      ? 'Môn học này chưa có tài liệu nào.'
      : 'Chưa có tài liệu nào trong thư viện.';
    listEl.innerHTML = `
      <div class="doc-empty" style="display:flex;flex-direction:column;align-items:center;gap:12px;padding:32px 16px;text-align:center;">
        <p style="margin:0;">${emptyMsg}</p>
        <button type="button" id="empty-upload-doc-btn" class="btn btn--primary">
          <i data-lucide="upload" aria-hidden="true"></i>
          <span>Tải tài liệu lên</span>
        </button>
      </div>
    `;
    document.getElementById('empty-upload-doc-btn')?.addEventListener('click', openUploadModal);
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  const fragment = document.createDocumentFragment();
  filtered.forEach((doc) => {
    const card = DocumentCard({
      doc,
      isSelected: doc.id === selectedDocId,
      onClick: (id) => {
        // Click lần 2 vào đúng tài liệu đang chọn -> chuyển sang trang đọc
        if (id === selectedDocId) {
          navigateToReader(id);
        } else {
          // Click lần 1 -> chọn & mở panel Bản xem trước
          setSelectedDocId(id);
        }
      },
      onDoubleClick: (id) => {
        // Double-click bất kỳ tài liệu nào -> chuyển thẳng sang trang đọc
        navigateToReader(id);
      },
    });
    fragment.appendChild(card);
  });
  listEl.appendChild(fragment);
}

// Click ra ngoài danh sách & ngoài panel xem trước -> bỏ chọn, đóng panel
document.addEventListener('click', (e) => {
  if (!selectedDocId) return;
  const target = e.target;
  if (
    target.closest('#documents-list') ||
    target.closest('#document-preview-panel') ||
    target.closest('#edit-doc-modal') ||
    target.closest('#upload-doc-modal')
  ) {
    return;
  }
  setSelectedDocId(null);
});

let statusPollTimer = null;
const trackedProcessingIds = new Set();

function scheduleStatusPoll() {
  if (statusPollTimer) {
    clearTimeout(statusPollTimer);
    statusPollTimer = null;
  }
  const hasPending = DOCUMENTS_DATA.some(
    (d) => d.processingStatus === 'PENDING' || d.processingStatus === 'PROCESSING'
  );
  if (hasPending) {
    statusPollTimer = setTimeout(() => {
      loadDocuments();
    }, 2500);
  }
}

async function loadDocuments() {
  try {
    const url = activeSubjectId
      ? `/api/documents?subjectId=${encodeURIComponent(activeSubjectId)}`
      : '/api/documents';
    const res = await fetch(url);
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Không tải được danh sách tài liệu');
    }
    const rows = Array.isArray(json.data) ? json.data : [];
    const nextDocs = rows.map(normalizeDocumentFromApi);

    // Phát hiện tài liệu vừa chuyển từ đang xử lý -> đã lập chỉ mục xong
    nextDocs.forEach((doc) => {
      if (doc.processingStatus === 'PENDING' || doc.processingStatus === 'PROCESSING') {
        trackedProcessingIds.add(doc.id);
      } else if (trackedProcessingIds.has(doc.id)) {
        trackedProcessingIds.delete(doc.id);
        if (doc.processingStatus === 'INDEXED' && window.LumioNotify) {
          window.LumioNotify.push({
            category: 'document',
            title: 'Tài liệu đã lập chỉ mục xong!',
            detail: `"${doc.title}" đã sẵn sàng cho hỏi đáp AI RAG, Flashcard và Quiz.`,
            href: `/documents/${doc.id}/read`,
          });
        }
      }
    });

    DOCUMENTS_DATA = nextDocs;
    if (selectedDocId && !DOCUMENTS_DATA.some((d) => d.id === selectedDocId)) {
      selectedDocId = null;
    }
    renderDocuments();
    renderPreview();
    scheduleStatusPoll();
  } catch (err) {
    console.error('loadDocuments error:', err);
    renderDocuments();
    renderPreview();
  }
}

async function fetchSubjectsList() {
  try {
    const res = await fetch('/api/subjects');
    const json = await res.json();
    SUBJECTS_CACHE = res.ok && Array.isArray(json.data) ? json.data : [];
  } catch (err) {
    console.error('fetchSubjectsList error:', err);
    SUBJECTS_CACHE = [];
  }
  return SUBJECTS_CACHE;
}

async function populateSubjectSelect(selectEl, selectedId = null) {
  if (!selectEl) return;
  const subjects = await fetchSubjectsList();
  if (!subjects.length) {
    selectEl.innerHTML = '<option value="">Chưa có môn học (hãy tạo ở mục Môn học)</option>';
    return;
  }
  selectEl.innerHTML = subjects
    .map(
      (s) =>
        `<option value="${escapeHtml(s.id)}"${
          String(s.id) === String(selectedId) ? ' selected' : ''
        }>${escapeHtml(s.name)}</option>`
    )
    .join('');
}

// Search & Filter Events
const searchInput = document.getElementById('doc-search-input');
searchInput?.addEventListener('input', (e) => {
  searchQuery = e.target.value.trim();
  renderDocuments();
});

document.querySelectorAll('.doc-filter-pill').forEach((pill) => {
  pill.addEventListener('click', () => {
    activeTypeFilter = pill.getAttribute('data-filter');
    document.querySelectorAll('.doc-filter-pill').forEach((p) => p.classList.remove('is-active'));
    pill.classList.add('is-active');
    renderDocuments();
  });
});

// =========================================================
// EDIT & DELETE DOCUMENT
// =========================================================
const editDocModal = document.getElementById('edit-doc-modal');
const editDocBtn = document.getElementById('edit-doc-btn');
const deleteDocBtn = document.getElementById('delete-doc-btn');
const closeEditDocBtn = document.getElementById('close-edit-doc-btn');
const cancelEditDocBtn = document.getElementById('cancel-edit-doc-btn');
const editDocForm = document.getElementById('edit-doc-form');

async function openEditDocModal() {
  const doc = DOCUMENTS_DATA.find((d) => d.id === selectedDocId);
  if (!doc || !editDocModal) return;

  document.getElementById('edit-doc-id').value = doc.id;
  document.getElementById('edit-doc-title').value = doc.title;
  document.getElementById('edit-doc-chapter').value = doc.chapterTitle || '';
  document.getElementById('edit-doc-type').value = doc.docType;
  document.getElementById('edit-doc-page').value = doc.previewPage;

  await populateSubjectSelect(document.getElementById('edit-doc-subject'), doc.subjectId);
  editDocModal.classList.remove('is-hidden');
}

function closeEditDocModal() {
  editDocModal?.classList.add('is-hidden');
}

editDocBtn?.addEventListener('click', openEditDocModal);
document.getElementById('preview-rename-btn')?.addEventListener('click', openEditDocModal);
closeEditDocBtn?.addEventListener('click', closeEditDocModal);
cancelEditDocBtn?.addEventListener('click', closeEditDocModal);
editDocModal?.addEventListener('click', (e) => {
  if (e.target === editDocModal) closeEditDocModal();
});

editDocForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const docId = document.getElementById('edit-doc-id')?.value;
  const title = document.getElementById('edit-doc-title')?.value.trim();
  const subjectId = document.getElementById('edit-doc-subject')?.value;
  const chapterTitle = document.getElementById('edit-doc-chapter')?.value.trim() || '';
  const docType = document.getElementById('edit-doc-type')?.value || 'PDF';
  const previewPage = Math.max(1, Number(document.getElementById('edit-doc-page')?.value || 1));

  if (!docId || !title || !subjectId) return;

  const saveBtn = document.getElementById('save-edit-doc-btn');
  if (saveBtn) saveBtn.disabled = true;

  try {
    const res = await fetch(`/api/documents/${docId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        subjectId: Number(subjectId),
        chapterTitle,
        docType,
        previewPage,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      alert(json.message || 'Không thể cập nhật tài liệu');
      return;
    }

    closeEditDocModal();
    await loadDocuments();
  } catch (err) {
    console.error('updateDocument error:', err);
    alert('Lỗi kết nối server khi cập nhật tài liệu');
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
});

async function handleDeleteSelectedDoc() {
  const doc = DOCUMENTS_DATA.find((d) => d.id === selectedDocId);
  if (!doc) return;

  const ok = window.confirm(`Bạn có chắc muốn xóa tài liệu "${doc.title}" khỏi thư viện?`);
  if (!ok) return;

  try {
    const res = await fetch(`/api/documents/${doc.id}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const json = await res.json();
      alert(json.message || 'Không thể xóa tài liệu');
      return;
    }
    selectedDocId = null;
    await loadDocuments();
  } catch (err) {
    console.error('deleteDocument error:', err);
    alert('Lỗi kết nối server khi xóa tài liệu');
  }
}

deleteDocBtn?.addEventListener('click', handleDeleteSelectedDoc);
document.getElementById('preview-delete-btn')?.addEventListener('click', handleDeleteSelectedDoc);

// =========================================================
// UPLOAD DOCUMENT MODAL
// =========================================================
const uploadModal = document.getElementById('upload-doc-modal');
const openUploadBtn = document.getElementById('open-upload-modal-btn');
const closeUploadBtn = document.getElementById('close-upload-modal-btn');
const cancelUploadBtn = document.getElementById('cancel-upload-modal-btn');
const uploadForm = document.getElementById('upload-doc-form');
const dropzoneArea = document.getElementById('dropzone-area');
const fileInput = document.getElementById('file-picker-input');
const fileCard = document.getElementById('uploaded-file-card');
const fileBadgeEl = document.getElementById('uploaded-file-badge');
const fileNameEl = document.getElementById('uploaded-file-name');
const fileSizeEl = document.getElementById('uploaded-file-size');
const fileStatusEl = document.getElementById('uploaded-file-status');
const removeFileBtn = document.getElementById('remove-file-btn');
const titleInput = document.getElementById('doc-title-input');
const subjectSelect = document.getElementById('subject-select');
const chapterInput = document.getElementById('chapter-input');
const previewPageInput = document.getElementById('preview-page-input');
const typeButtons = document.querySelectorAll('.doc-type-btn');
const statusBadge = document.getElementById('status-badge');

function setDocType(type) {
  selectedDocType = ['PDF', 'NOTE', 'EXERCISE'].includes(type) ? type : 'PDF';
  typeButtons.forEach((btn) => {
    const isMatch = btn.getAttribute('data-doc-type') === selectedDocType;
    btn.classList.toggle('is-active', isMatch);
    btn.setAttribute('aria-checked', isMatch ? 'true' : 'false');
  });
}

function setStatusBadge(state) {
  if (!statusBadge) return;
  statusBadge.classList.remove('status-pill--pending', 'status-pill--indexed', 'status-pill--error');
  if (state === 'INDEXED') {
    statusBadge.classList.add('status-pill--indexed');
    statusBadge.textContent = 'Đã lập chỉ mục';
  } else if (state === 'FAILED') {
    statusBadge.classList.add('status-pill--error');
    statusBadge.textContent = 'Lỗi';
  } else {
    statusBadge.classList.add('status-pill--pending');
    statusBadge.textContent = 'Đang chờ xử lý';
  }
}

function applySelectedFile(file) {
  if (!file) return;
  selectedUploadFile = file;

  const ext = (file.name.split('.').pop() || 'FILE').toUpperCase();
  if (fileBadgeEl) fileBadgeEl.textContent = ext.slice(0, 6);
  if (fileNameEl) fileNameEl.textContent = file.name;
  if (fileSizeEl) fileSizeEl.textContent = formatFileSize(file.size);
  if (fileStatusEl) fileStatusEl.textContent = 'Sẵn sàng tải lên · 100%';
  fileCard?.classList.remove('is-hidden');

  if (titleInput && (!titleInput.value.trim() || !isTitleManuallyEdited)) {
    titleInput.value = formatFileNameToTitle(file.name);
    titleInput.classList.remove('is-invalid');
  }

  if (ext === 'MD' || ext === 'MARKDOWN' || ext === 'TXT') {
    setDocType('NOTE');
  } else if (ext === 'PDF') {
    setDocType('PDF');
  }
}

function clearSelectedFile() {
  selectedUploadFile = null;
  if (fileInput) fileInput.value = '';
  fileCard?.classList.add('is-hidden');
}

function openUploadModal() {
  uploadModal?.classList.remove('is-hidden');
  setStatusBadge('PENDING');
  populateSubjectSelect(subjectSelect, activeSubjectId);
}

function closeUploadModal() {
  if (!uploadModal) return;
  uploadModal.classList.add('is-hidden');
  uploadForm?.reset();
  isTitleManuallyEdited = false;
  clearSelectedFile();
  setDocType('PDF');
  setStatusBadge('PENDING');
  titleInput?.classList.remove('is-invalid');
  subjectSelect?.classList.remove('is-invalid');
}

openUploadBtn?.addEventListener('click', openUploadModal);
closeUploadBtn?.addEventListener('click', closeUploadModal);
cancelUploadBtn?.addEventListener('click', closeUploadModal);
uploadModal?.addEventListener('click', (e) => {
  if (e.target === uploadModal) closeUploadModal();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (uploadModal && !uploadModal.classList.contains('is-hidden')) {
      closeUploadModal();
    } else if (editDocModal && !editDocModal.classList.contains('is-hidden')) {
      closeEditDocModal();
    } else if (selectedDocId) {
      setSelectedDocId(null);
    }
  }
});

fileInput?.addEventListener('change', (e) => {
  if (e.target.files?.[0]) applySelectedFile(e.target.files[0]);
});

removeFileBtn?.addEventListener('click', clearSelectedFile);

if (dropzoneArea) {
  ['dragenter', 'dragover'].forEach((evt) => {
    dropzoneArea.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzoneArea.classList.add('is-dragover');
    });
  });

  ['dragleave', 'drop'].forEach((evt) => {
    dropzoneArea.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzoneArea.classList.remove('is-dragover');
    });
  });

  dropzoneArea.addEventListener('drop', (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (file) applySelectedFile(file);
  });
}

typeButtons.forEach((btn) => {
  btn.addEventListener('click', () => setDocType(btn.getAttribute('data-doc-type')));
});

titleInput?.addEventListener('input', () => {
  isTitleManuallyEdited = Boolean(titleInput.value.trim());
  if (titleInput.value.trim()) titleInput.classList.remove('is-invalid');
});

subjectSelect?.addEventListener('change', () => {
  if (subjectSelect.value) subjectSelect.classList.remove('is-invalid');
});

uploadForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = titleInput ? titleInput.value.trim() : '';
  const subjectId = subjectSelect ? subjectSelect.value : '';

  if (!subjectId) {
    subjectSelect?.classList.add('is-invalid');
    subjectSelect?.focus();
    return;
  }
  if (!title) {
    titleInput?.classList.add('is-invalid');
    titleInput?.focus();
    return;
  }

  const chapterTitle = chapterInput ? chapterInput.value.trim() : '';
  const previewPage = Math.max(1, Number(previewPageInput?.value || 1));
  const submitBtn = document.getElementById('submit-upload-btn');
  if (submitBtn) submitBtn.disabled = true;

  try {
    const formData = new FormData();
    formData.append('subjectId', subjectId);
    if (chapterTitle) formData.append('chapterTitle', chapterTitle);
    formData.append('title', title);
    formData.append('docType', selectedDocType);
    formData.append('previewPage', String(previewPage));
    if (selectedUploadFile) {
      formData.append('file', selectedUploadFile);
    }

    const res = await fetch('/api/documents', {
      method: 'POST',
      body: formData,
    });
    const json = await res.json();
    if (!res.ok) {
      setStatusBadge('FAILED');
      alert(json.message || 'Không thể lưu tài liệu vào cơ sở dữ liệu');
      return;
    }

    const created = json.data;
    setStatusBadge(created?.processing_status || 'PENDING');
    if (created?.id) selectedDocId = String(created.id);
    closeUploadModal();
    await loadDocuments();
  } catch (err) {
    console.error('uploadDocument error:', err);
    setStatusBadge('FAILED');
    alert('Lỗi kết nối server khi tải tài liệu lên');
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

loadDocuments();
