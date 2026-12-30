let SUBJECTS_DATA = [];

const ALL_THEMES = ['violet', 'blue', 'teal', 'emerald', 'amber', 'orange', 'red', 'pink', 'slate'];

let activeFilter = 'all';
let selectedTheme = 'violet';
let selectedIcon = 'book-open';

// State cho Modal Chi tiết & Chỉnh sửa môn học
let currentDetailSubjectId = null;
let editSelectedTheme = 'violet';
let editSelectedIcon = 'book-open';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatShortDate(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${d.getFullYear()}`;
}

function formatDateTime(isoStr) {
  if (!isoStr) return 'Chưa bắt đầu';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return 'Chưa bắt đầu';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${d.getFullYear()} · ${hh}:${mm}`;
}

function computeProgress(row) {
  if (row.status === 'COMPLETED') return 100;
  const totalCh = Number(row.chapter_count || 0);
  const doneCh = Number(row.completed_chapters || 0);
  if (totalCh > 0) {
    return Math.round((doneCh / totalCh) * 100);
  }
  return Number(row.progress || 0);
}

/**
 * Thuật toán phân loại 3 trạng thái tách bạch:
 * - 'completed'   : Đã hoàn thành (status === 'COMPLETED' hoặc progress >= 100)
 * - 'active'      : Đang học (status === 'IN_PROGRESS' VÀ có last_studied_at hoặc progress > 0)
 * - 'not_started' : Chưa học (chưa hoàn thành VÀ chưa có last_studied_at, progress === 0)
 */
function getLearningState(row) {
  const progress = computeProgress(row);
  if (row.status === 'COMPLETED' || progress >= 100) {
    return 'completed';
  }
  const hasStudied = Boolean(row.last_studied_at) || progress > 0;
  if (row.status === 'IN_PROGRESS' && hasStudied) {
    return 'active';
  }
  return 'not_started';
}

function normalizeSubjectFromApi(row) {
  const rawTheme = (row.color_theme || 'violet').toLowerCase();
  const theme = ALL_THEMES.includes(rawTheme) ? rawTheme : 'violet';
  const rawIcon = row.icon || 'book-open';
  const icon = rawIcon === '</>' ? 'code-2' : rawIcon;
  const learningState = getLearningState(row);
  const progress = computeProgress(row);
  const documentCount = Number(row.document_count || 0);
  const chapterCount = Number(row.chapter_count || 0);
  const completedChapters = Number(row.completed_chapters || 0);

  let subtitle = 'Chưa bắt đầu học';
  if (learningState === 'completed') {
    subtitle = row.last_studied_at
      ? `Hoàn thành · ${documentCount} tài liệu`
      : `Đã hoàn thành · ${documentCount} tài liệu`;
  } else if (learningState === 'active') {
    subtitle = `Học gần nhất: ${formatShortDate(row.last_studied_at)} · ${documentCount} tài liệu`;
  } else if (row.created_at) {
    subtitle = `Tạo ngày ${formatShortDate(row.created_at)} · ${documentCount} tài liệu`;
  }

  return {
    id: row.id,
    name: row.name,
    rawStatus: row.status || 'IN_PROGRESS',
    subtitle,
    progress,
    documentCount,
    chapterCount,
    completedChapters,
    learningState,
    icon,
    theme,
    lastStudiedAt: row.last_studied_at || null,
    createdAt: row.created_at || null,
  };
}

function sortSubjectsChronologically(list, filterMode = 'all') {
  return [...list].sort((a, b) => {
    let timeA;
    let timeB;

    if (filterMode === 'active' || filterMode === 'completed') {
      timeA = new Date(a.lastStudiedAt || a.createdAt || 0).getTime();
      timeB = new Date(b.lastStudiedAt || b.createdAt || 0).getTime();
    } else {
      timeA = new Date(a.createdAt || 0).getTime();
      timeB = new Date(b.createdAt || 0).getTime();
    }

    if (timeA !== timeB) {
      return timeA - timeB;
    }
    return Number(a.id) - Number(b.id);
  });
}

function updateHeroBanner(sortedSubjects) {
  const titleEl = document.getElementById('hero-title');
  const chapterEl = document.getElementById('hero-chapter');
  const descEl = document.getElementById('hero-desc');
  const badgeEl = document.getElementById('hero-badge');
  if (!titleEl || !chapterEl) return;

  const activeSubject = sortedSubjects.find((s) => s.learningState === 'active');
  const firstNotStarted = sortedSubjects.find((s) => s.learningState === 'not_started');
  const featured = activeSubject || firstNotStarted || sortedSubjects[0];

  if (!featured) {
    if (badgeEl) badgeEl.textContent = 'CHƯA CÓ MÔN HỌC';
    titleEl.textContent = 'Chưa có môn học nào';
    chapterEl.textContent = 'Hãy thêm môn học đầu tiên của bạn';
    if (descEl) descEl.textContent = 'Tạo môn học và tải tài liệu lên để bắt đầu học tập cùng AI.';
    return;
  }

  if (featured.learningState === 'active') {
    if (badgeEl) badgeEl.textContent = 'ĐANG HỌC';
    titleEl.textContent = featured.name;
    chapterEl.textContent = featured.subtitle;
    if (descEl) descEl.textContent = 'Tiếp tục bài học và kiểm tra kiến thức cùng AI.';
  } else if (featured.learningState === 'not_started') {
    if (badgeEl) badgeEl.textContent = 'CHƯA HỌC';
    titleEl.textContent = featured.name;
    chapterEl.textContent = featured.subtitle;
    if (descEl) descEl.textContent = 'Bấm vào môn học để xem chi tiết, tài liệu hoặc bắt đầu học.';
  } else {
    if (badgeEl) badgeEl.textContent = 'ĐÃ HOÀN THÀNH';
    titleEl.textContent = featured.name;
    chapterEl.textContent = featured.subtitle;
    if (descEl) descEl.textContent = 'Bạn đã hoàn thành môn này. Có thể ôn tập lại bất cứ lúc nào.';
  }
}

function renderSubjects() {
  const listEl = document.getElementById('subjects-list');
  if (!listEl) return;

  const allSorted = sortSubjectsChronologically(SUBJECTS_DATA, 'all');

  const notStartedCount = allSorted.filter((s) => s.learningState === 'not_started').length;
  const activeCount = allSorted.filter((s) => s.learningState === 'active').length;
  const completedCount = allSorted.filter((s) => s.learningState === 'completed').length;

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setText('count-all', allSorted.length);
  setText('count-not-started', notStartedCount);
  setText('count-active', activeCount);
  setText('count-completed', completedCount);
  setText(
    'subject-count-subtitle',
    `${allSorted.length} môn học · ${activeCount} đang học · ${completedCount} hoàn thành`
  );

  updateHeroBanner(allSorted);

  const filteredRaw = SUBJECTS_DATA.filter((item) => {
    if (activeFilter === 'not_started') return item.learningState === 'not_started';
    if (activeFilter === 'active') return item.learningState === 'active';
    if (activeFilter === 'completed') return item.learningState === 'completed';
    return true;
  });

  const filtered = sortSubjectsChronologically(filteredRaw, activeFilter);

  if (filtered.length === 0) {
    const emptyMap = {
      all: 'Chưa có môn học nào. Bấm "+ Thêm môn học" để bắt đầu.',
      not_started: 'Không có môn nào đang ở trạng thái Chưa học.',
      active: 'Chưa có môn nào đang học. Hãy bấm "Bắt đầu học" ở một môn mới tạo.',
      completed: 'Chưa có môn học nào hoàn thành.',
    };
    listEl.innerHTML = `<div class="subjects-list__empty">${emptyMap[activeFilter] || emptyMap.all}</div>`;
    return;
  }

  const statusMeta = {
    not_started: { label: 'Chưa học', tagClass: 'status-tag--not-started', cta: 'Bắt đầu học', btnClass: 'btn--soft' },
    active: { label: 'Đang học', tagClass: 'status-tag--active', cta: 'Học tiếp', btnClass: 'btn--primary' },
    completed: { label: 'Đã hoàn thành', tagClass: 'status-tag--completed', cta: 'Ôn tập lại', btnClass: 'btn--soft' },
  };

  listEl.innerHTML = filtered
    .map((s, idx) => {
      const meta = statusMeta[s.learningState];
      const orderNum = String(idx + 1).padStart(2, '0');
      return `
        <div class="course-item course-item--${escapeHtml(s.theme)} js-subject-row" data-subject-id="${escapeHtml(s.id)}" title="Bấm để xem chi tiết, tài liệu, chỉnh sửa hoặc xóa">
          <div class="course-item__info">
            <span class="course-item__order">${orderNum}</span>
            <span class="course-item__icon">
              <i data-lucide="${escapeHtml(s.icon || 'book-open')}" aria-hidden="true"></i>
            </span>
            <div class="course-item__text">
              <div class="course-item__title-row">
                <span class="course-item__name">${escapeHtml(s.name)}</span>
                <span class="status-tag ${meta.tagClass}">${meta.label}</span>
              </div>
              <span class="course-item__chapter">${escapeHtml(s.subtitle)}</span>
            </div>
          </div>
          <div class="course-item__right">
            <div class="course-item__progress">
              <div class="course-item__progress-head">
                <span>Tiến độ</span>
                <span class="course-item__percent">${s.progress}%</span>
              </div>
              <div class="course-item__track">
                <div class="course-item__bar" style="width: ${s.progress}%;"></div>
              </div>
            </div>
            <button type="button" class="btn ${meta.btnClass} js-study-btn" data-id="${escapeHtml(s.id)}">
              <span>${meta.cta}</span>
              <i data-lucide="arrow-right" aria-hidden="true"></i>
            </button>
          </div>
        </div>
      `;
    })
    .join('');

  listEl.querySelectorAll('.js-study-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      handleStartOrContinueStudy(btn.getAttribute('data-id'));
    });
  });

  listEl.querySelectorAll('.js-subject-row').forEach((row) => {
    row.addEventListener('click', () => {
      openSubjectDetailModal(row.getAttribute('data-subject-id'));
    });
  });

  if (window.lucide) {
    window.lucide.createIcons();
  }
}

async function handleStartOrContinueStudy(subjectId) {
  if (!subjectId) return;
  const subject = SUBJECTS_DATA.find((s) => String(s.id) === String(subjectId));

  // Lần đầu bấm "Bắt đầu học": xác nhận chuyển sang trạng thái Đang học để hiện nút "Học tiếp"
  if (!subject || subject.learningState === 'not_started') {
    try {
      const res = await fetch(`/api/subjects/${subjectId}/study`, {
        method: 'PATCH',
      });
      if (!res.ok) return;
      await loadSubjects();
      if (currentDetailSubjectId && String(currentDetailSubjectId) === String(subjectId)) {
        openSubjectDetailModal(subjectId);
      }
    } catch (err) {
      console.error('markStudied error:', err);
    }
    return;
  }

  // Đã bắt đầu học ("Học tiếp" / "Ôn tập lại"): gọi API điều hướng thông minh 5 trường hợp
  try {
    const res = await fetch(`/api/subjects/${subjectId}/continue`);
    const json = await res.json().catch(() => ({}));
    if (res.ok && json.data?.url) {
      window.location.href = json.data.url;
    }
  } catch (err) {
    console.error('continueStudy error:', err);
  }
}

async function loadSubjects() {
  try {
    const res = await fetch('/api/subjects');
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Không thể tải danh sách môn học');
    }
    const rows = Array.isArray(json.data) ? json.data : [];
    SUBJECTS_DATA = rows.map((row) => normalizeSubjectFromApi(row));
    renderSubjects();
  } catch (err) {
    console.error('loadSubjects error:', err);
    renderSubjects();
  }
}

// =========================================================
// MODAL CHI TIẾT, TÀI LIỆU, CHỈNH SỬA & XÓA MÔN HỌC
// =========================================================
const detailModal = document.getElementById('subject-detail-modal');
const closeDetailBtn = document.getElementById('close-detail-modal-btn');
const detailTabs = document.querySelectorAll('.detail-tab');
const detailPanelOverview = document.getElementById('detail-panel-overview');
const detailPanelEdit = document.getElementById('detail-panel-edit');
const editSubjectForm = document.getElementById('edit-subject-form');
const deleteSubjectBtn = document.getElementById('delete-subject-btn');
const detailStudyBtn = document.getElementById('detail-study-btn');

function switchDetailTab(tabName) {
  detailTabs.forEach((t) => {
    t.classList.toggle('is-active', t.getAttribute('data-detail-tab') === tabName);
  });
  detailPanelOverview?.classList.toggle('is-hidden', tabName !== 'overview');
  detailPanelEdit?.classList.toggle('is-hidden', tabName !== 'edit');
}

detailTabs.forEach((tab) => {
  tab.addEventListener('click', () => switchDetailTab(tab.getAttribute('data-detail-tab')));
});

function setEditTheme(themeKey) {
  editSelectedTheme = ALL_THEMES.includes(themeKey) ? themeKey : 'violet';
  document.querySelectorAll('.js-edit-color').forEach((pill) => {
    pill.classList.toggle('is-selected', pill.getAttribute('data-theme') === editSelectedTheme);
  });
}

function setEditIcon(iconKey) {
  editSelectedIcon = iconKey || 'book-open';
  document.querySelectorAll('.js-edit-icon').forEach((btn) => {
    btn.classList.toggle('is-selected', btn.getAttribute('data-icon') === editSelectedIcon);
  });
}

document.querySelectorAll('.js-edit-color').forEach((pill) => {
  pill.addEventListener('click', () => setEditTheme(pill.getAttribute('data-theme')));
});

document.querySelectorAll('.js-edit-icon').forEach((btn) => {
  btn.addEventListener('click', () => setEditIcon(btn.getAttribute('data-icon')));
});

async function loadSubjectDocumentsInDetail(subjectId) {
  const docsListEl = document.getElementById('detail-docs-list');
  const docsBadgeEl = document.getElementById('detail-docs-badge');
  const docsCountSubEl = document.getElementById('detail-docs-count-sub');
  if (!docsListEl) return;

  docsListEl.innerHTML = '<div class="detail-docs-empty">Đang tải danh sách tài liệu...</div>';

  try {
    const res = await fetch(`/api/documents/subject/${subjectId}`);
    const json = await res.json();
    const docs = res.ok && Array.isArray(json.data) ? json.data : [];

    if (docsBadgeEl) docsBadgeEl.textContent = docs.length;
    if (docsCountSubEl) docsCountSubEl.textContent = `${docs.length} tài liệu đã tải`;

    if (!docs.length) {
      docsListEl.innerHTML =
        '<div class="detail-docs-empty">Môn học này chưa có tài liệu nào. Bấm "Tải thêm tài liệu" để bổ sung.</div>';
      return;
    }

    const typeLabels = { PDF: 'PDF', NOTE: 'Ghi chú', EXERCISE: 'Bài tập' };
    const statusLabels = { PENDING: 'Đang chờ', INDEXED: 'Đã lập chỉ mục', FAILED: 'Lỗi' };

    docsListEl.innerHTML = docs
      .map((d) => {
        const badgeClass =
          d.doc_type === 'PDF'
            ? 'detail-doc-row__badge'
            : 'detail-doc-row__badge detail-doc-row__badge--note';
        const openLink = `<a class="detail-doc-row__open" href="/documents/${escapeHtml(d.id)}/read">Đọc tài liệu →</a>`;
        const chapterInfo = d.chapter_title ? `${d.chapter_title} · ` : '';
        return `
          <div class="detail-doc-row" data-read-url="/documents/${escapeHtml(d.id)}/read" style="cursor:pointer;">
            <div class="detail-doc-row__left">
              <span class="${badgeClass}">${escapeHtml(typeLabels[d.doc_type] || d.doc_type)}</span>
              <div class="detail-doc-row__text">
                <span class="detail-doc-row__title">${escapeHtml(d.title)}</span>
                <span class="detail-doc-row__meta">${escapeHtml(chapterInfo)}${escapeHtml(statusLabels[d.processing_status] || d.processing_status)}</span>
              </div>
            </div>
            ${openLink}
          </div>
        `;
      })
      .join('');

    docsListEl.querySelectorAll('.detail-doc-row').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('a')) return;
        const url = row.getAttribute('data-read-url');
        if (url) window.location.href = url;
      });
    });
  } catch (err) {
    console.error('loadSubjectDocumentsInDetail error:', err);
    docsListEl.innerHTML = '<div class="detail-docs-empty">Không thể tải danh sách tài liệu.</div>';
  }
}

function openSubjectDetailModal(subjectId) {
  const subject = SUBJECTS_DATA.find((s) => String(s.id) === String(subjectId));
  if (!subject || !detailModal) return;

  currentDetailSubjectId = subject.id;
  switchDetailTab('overview');

  const iconEl = document.getElementById('detail-subject-icon');
  if (iconEl) {
    ALL_THEMES.forEach((t) => iconEl.classList.remove(`theme-tint--${t}`));
    iconEl.classList.add(`theme-tint--${subject.theme}`);
    iconEl.innerHTML = `<i data-lucide="${escapeHtml(subject.icon)}" aria-hidden="true"></i>`;
  }

  const statusLabels = {
    not_started: { text: 'Chưa học', cls: 'status-tag--not-started', cta: 'Bắt đầu học' },
    active: { text: 'Đang học', cls: 'status-tag--active', cta: 'Học tiếp' },
    completed: { text: 'Đã hoàn thành', cls: 'status-tag--completed', cta: 'Ôn tập lại' },
  };
  const st = statusLabels[subject.learningState];

  const statusEl = document.getElementById('detail-subject-status');
  if (statusEl) {
    statusEl.className = `status-tag ${st.cls}`;
    statusEl.textContent = st.text;
  }

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setText('detail-subject-title', subject.name);
  setText('detail-subject-meta', `Mã hệ thống #${subject.id}`);
  setText('detail-progress-val', `${subject.progress}%`);
  setText('detail-chapters-val', `${subject.completedChapters}/${subject.chapterCount} chương`);
  setText('detail-created-at', formatDateTime(subject.createdAt));
  setText('detail-last-studied', formatDateTime(subject.lastStudiedAt));
  setText('detail-study-label', st.cta);

  const barEl = document.getElementById('detail-progress-bar');
  if (barEl) barEl.style.width = `${subject.progress}%`;

  // Fill Edit Tab fields
  const editIdEl = document.getElementById('edit-subject-id');
  const editNameEl = document.getElementById('edit-subject-name');
  const editStatusEl = document.getElementById('edit-subject-status');
  if (editIdEl) editIdEl.value = subject.id;
  if (editNameEl) editNameEl.value = subject.name;
  if (editStatusEl) editStatusEl.value = subject.rawStatus;
  setEditTheme(subject.theme);
  setEditIcon(subject.icon);

  detailModal.classList.remove('is-hidden');
  if (window.lucide) window.lucide.createIcons();

  loadSubjectDocumentsInDetail(subject.id);
}

function closeDetailModal() {
  detailModal?.classList.add('is-hidden');
  currentDetailSubjectId = null;
}

closeDetailBtn?.addEventListener('click', closeDetailModal);
detailModal?.addEventListener('click', (e) => {
  if (e.target === detailModal) closeDetailModal();
});

detailStudyBtn?.addEventListener('click', () => {
  if (currentDetailSubjectId) {
    handleStartOrContinueStudy(currentDetailSubjectId);
  }
});

editSubjectForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!currentDetailSubjectId) return;

  const name = document.getElementById('edit-subject-name')?.value.trim() || '';
  const status = document.getElementById('edit-subject-status')?.value || 'IN_PROGRESS';
  if (!name) return;

  const saveBtn = document.getElementById('save-edit-subject-btn');
  if (saveBtn) saveBtn.disabled = true;

  try {
    const res = await fetch(`/api/subjects/${currentDetailSubjectId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        icon: editSelectedIcon,
        color_theme: editSelectedTheme,
        status,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      alert(json.message || 'Không thể cập nhật môn học');
      return;
    }

    await loadSubjects();
    openSubjectDetailModal(currentDetailSubjectId);
  } catch (err) {
    console.error('updateSubject error:', err);
    alert('Lỗi kết nối server khi cập nhật môn học');
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
});

deleteSubjectBtn?.addEventListener('click', async () => {
  if (!currentDetailSubjectId) return;
  const subject = SUBJECTS_DATA.find((s) => String(s.id) === String(currentDetailSubjectId));
  const ok = window.confirm(
    `Bạn có chắc muốn xóa môn "${subject?.name || ''}"?\nLưu ý: Tất cả chương và tài liệu thuộc môn này cũng sẽ bị xóa.`
  );
  if (!ok) return;

  try {
    const res = await fetch(`/api/subjects/${currentDetailSubjectId}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const json = await res.json();
      alert(json.message || 'Không thể xóa môn học');
      return;
    }
    closeDetailModal();
    await loadSubjects();
  } catch (err) {
    console.error('deleteSubject error:', err);
    alert('Lỗi kết nối server khi xóa môn học');
  }
});

// Filter pills
document.querySelectorAll('.filter-pill').forEach((pill) => {
  pill.addEventListener('click', () => {
    activeFilter = pill.getAttribute('data-filter');
    document.querySelectorAll('.filter-pill').forEach((p) => p.classList.remove('is-active'));
    pill.classList.add('is-active');
    renderSubjects();
  });
});

// =========================================================
// MODAL THÊM MÔN HỌC MỚI
// =========================================================
const modal = document.getElementById('add-subject-modal');
const openBtn = document.getElementById('open-add-modal-btn');
const closeBtn = document.getElementById('close-add-modal-btn');
const cancelBtn = document.getElementById('cancel-add-modal-btn');
const form = document.getElementById('add-subject-form');
const nameInput = document.getElementById('new-subject-name');
const themeInput = document.getElementById('new-subject-theme');
const iconInput = document.getElementById('new-subject-icon');
const colorPills = document.querySelectorAll('#add-subject-modal .color-pill');
const iconTrigger = document.getElementById('icon-picker-trigger');
const iconPanel = document.getElementById('icon-picker-panel');
const iconPreview = document.getElementById('selected-icon-preview');
const iconOptions = document.querySelectorAll('#add-subject-modal .icon-option');

function setSelectedTheme(themeKey) {
  selectedTheme = themeKey || 'violet';
  if (themeInput) themeInput.value = selectedTheme;

  colorPills.forEach((pill) => {
    const isMatch = pill.getAttribute('data-theme') === selectedTheme;
    pill.classList.toggle('is-selected', isMatch);
    pill.setAttribute('aria-checked', isMatch ? 'true' : 'false');
  });

  if (iconTrigger) {
    ALL_THEMES.forEach((t) => iconTrigger.classList.remove(`theme-tint--${t}`));
    iconTrigger.classList.add(`theme-tint--${selectedTheme}`);
  }
}

function setSelectedIcon(iconKey) {
  selectedIcon = iconKey || 'book-open';
  if (iconInput) iconInput.value = selectedIcon;

  iconOptions.forEach((btn) => {
    const isMatch = btn.getAttribute('data-icon') === selectedIcon;
    btn.classList.toggle('is-selected', isMatch);
    btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
  });

  if (iconPreview) {
    iconPreview.innerHTML = `<i data-lucide="${escapeHtml(selectedIcon)}" aria-hidden="true"></i>`;
    if (window.lucide) window.lucide.createIcons();
  }
}

function toggleIconPanel(forceOpen) {
  if (!iconPanel || !iconTrigger) return;
  const shouldOpen =
    typeof forceOpen === 'boolean' ? forceOpen : iconPanel.classList.contains('is-hidden');
  iconPanel.classList.toggle('is-hidden', !shouldOpen);
  iconTrigger.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
}

colorPills.forEach((pill) => {
  pill.addEventListener('click', () => {
    setSelectedTheme(pill.getAttribute('data-theme'));
  });
});

iconTrigger?.addEventListener('click', () => toggleIconPanel());

iconOptions.forEach((btn) => {
  btn.addEventListener('click', () => {
    setSelectedIcon(btn.getAttribute('data-icon'));
    toggleIconPanel(false);
  });
});

function openModal() {
  if (!modal) return;
  modal.classList.remove('is-hidden');
  nameInput?.classList.remove('is-invalid');
  toggleIconPanel(false);
  setTimeout(() => nameInput?.focus(), 20);
}

function closeModal() {
  if (!modal) return;
  modal.classList.add('is-hidden');
  form?.reset();
  nameInput?.classList.remove('is-invalid');
  toggleIconPanel(false);
  setSelectedTheme('violet');
  setSelectedIcon('book-open');
}

openBtn?.addEventListener('click', openModal);
closeBtn?.addEventListener('click', closeModal);
cancelBtn?.addEventListener('click', closeModal);

modal?.addEventListener('click', (e) => {
  if (e.target === modal) closeModal();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (modal && !modal.classList.contains('is-hidden')) closeModal();
    if (detailModal && !detailModal.classList.contains('is-hidden')) closeDetailModal();
  }
});

nameInput?.addEventListener('input', () => {
  if (nameInput.value.trim()) {
    nameInput.classList.remove('is-invalid');
  }
});

form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = nameInput ? nameInput.value.trim() : '';
  if (!name) {
    nameInput?.classList.add('is-invalid');
    nameInput?.focus();
    return;
  }

  const submitBtn = form.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.disabled = true;

  try {
    const res = await fetch('/api/subjects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        icon: selectedIcon,
        color_theme: selectedTheme,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      alert(json.message || 'Không thể lưu môn học vào cơ sở dữ liệu');
      return;
    }

    closeModal();
    await loadSubjects();
  } catch (err) {
    console.error('createSubject error:', err);
    alert('Lỗi kết nối tới server khi thêm môn học');
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

loadSubjects();
