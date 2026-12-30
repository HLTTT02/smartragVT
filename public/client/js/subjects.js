let SUBJECTS_DATA = [];

const ALL_THEMES = ['violet', 'blue', 'teal', 'emerald', 'amber', 'orange', 'red', 'pink', 'slate'];

let activeFilter = 'all';
let searchTerm = '';
let selectedTheme = 'violet';
let selectedIcon = 'book-open';

let currentDetailSubjectId = null;
let featuredSubjectId = null;
let editSelectedTheme = 'violet';
let editSelectedIcon = 'book-open';

const pageRoot = document.getElementById('mon-hoc-content');
const errorBanner = document.getElementById('subjects-error-banner');
const errorText = document.getElementById('subjects-error-text');
const retryBtn = document.getElementById('subjects-retry-btn');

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
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function formatDateTime(isoStr) {
  if (!isoStr) return 'Chưa bắt đầu';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return 'Chưa bắt đầu';
  return `${formatShortDate(isoStr)} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function computeProgress(row) {
  if (row.status === 'COMPLETED') return 100;
  const totalChapters = Number(row.chapter_count || 0);
  const completedChapters = Number(row.completed_chapters || 0);
  if (totalChapters > 0) {
    return Math.min(100, Math.round((completedChapters / totalChapters) * 100));
  }
  return 0;
}

function getLearningState(row) {
  const progress = computeProgress(row);
  if (row.status === 'COMPLETED' || progress >= 100) return 'completed';
  if (row.last_studied_at || progress > 0) return 'active';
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
    subtitle = `Đã hoàn thành · ${documentCount} tài liệu · ${completedChapters}/${chapterCount} chương`;
  } else if (learningState === 'active') {
    subtitle = `Học gần nhất: ${formatShortDate(row.last_studied_at)} · ${documentCount} tài liệu · ${completedChapters}/${chapterCount} chương`;
  } else if (row.created_at) {
    subtitle = `Tạo ngày ${formatShortDate(row.created_at)} · ${documentCount} tài liệu · ${chapterCount} chương`;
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
    const timeA =
      filterMode === 'active' || filterMode === 'completed'
        ? new Date(a.lastStudiedAt || a.createdAt || 0).getTime()
        : new Date(a.createdAt || 0).getTime();
    const timeB =
      filterMode === 'active' || filterMode === 'completed'
        ? new Date(b.lastStudiedAt || b.createdAt || 0).getTime()
        : new Date(b.createdAt || 0).getTime();
    if (timeA !== timeB) return timeB - timeA;
    return Number(b.id) - Number(a.id);
  });
}

function updateHeroBanner(sortedSubjects) {
  const titleEl = document.getElementById('hero-title');
  const chapterEl = document.getElementById('hero-chapter');
  const descEl = document.getElementById('hero-desc');
  const badgeEl = document.getElementById('hero-badge');
  const pctPillEl = document.getElementById('hero-progress-pill');
  const barEl = document.getElementById('hero-progress-bar');
  const studyBtn = document.getElementById('hero-study-btn');
  const studyLbl = document.getElementById('hero-study-label');
  const chapBtn = document.getElementById('hero-chapters-btn');
  const iconTile = document.getElementById('hero-icon-tile');
  if (!titleEl || !chapterEl) return;

  const activeSubject = sortedSubjects.find((s) => s.learningState === 'active');
  const firstNotStarted = sortedSubjects.find((s) => s.learningState === 'not_started');
  const featured = activeSubject || firstNotStarted || sortedSubjects[0];

  if (!featured) {
    featuredSubjectId = null;
    if (badgeEl) badgeEl.textContent = 'CHƯA CÓ MÔN HỌC';
    if (pctPillEl) pctPillEl.textContent = '0%';
    if (barEl) barEl.style.width = '0%';
    titleEl.textContent = 'Chưa có môn học nào';
    chapterEl.textContent = 'Hãy thêm môn học đầu tiên của bạn';
    if (descEl) descEl.textContent = 'Tạo môn học và tải tài liệu lên để bắt đầu học tập cùng AI.';
    if (studyBtn) studyBtn.disabled = true;
    if (chapBtn) chapBtn.disabled = true;
    return;
  }

  featuredSubjectId = featured.id;
  if (studyBtn) studyBtn.disabled = false;
  if (chapBtn) chapBtn.disabled = false;
  if (pctPillEl) pctPillEl.textContent = `${featured.progress}%`;
  if (barEl) barEl.style.width = `${featured.progress}%`;
  if (iconTile) {
    iconTile.innerHTML = `<i data-lucide="${escapeHtml(featured.icon || 'book-open')}"></i>`;
  }

  const labelMap = {
    active: { badge: 'ĐANG HỌC', cta: 'Học tiếp', desc: 'Tiếp tục đúng tài liệu & trang bạn đang đọc dở.' },
    not_started: { badge: 'CHƯA HỌC', cta: 'Bắt đầu học', desc: 'Bấm Bắt đầu học để kích hoạt môn và theo dõi tiến độ.' },
    completed: { badge: 'ĐÃ HOÀN THÀNH', cta: 'Ôn tập lại', desc: 'Bạn đã hoàn thành môn này. Có thể mở lại tài liệu ôn tập bất cứ lúc nào.' },
  };
  const info = labelMap[featured.learningState] || labelMap.active;
  if (badgeEl) badgeEl.textContent = info.badge;
  if (studyLbl) studyLbl.textContent = info.cta;
  titleEl.textContent = featured.name;
  chapterEl.textContent = featured.subtitle;
  if (descEl) descEl.textContent = info.desc;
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

  const q = searchTerm.trim().toLowerCase();
  const filteredRaw = SUBJECTS_DATA.filter((item) => {
    const matchFilter =
      activeFilter === 'all' || item.learningState === activeFilter;
    const matchSearch = !q || item.name.toLowerCase().includes(q);
    return matchFilter && matchSearch;
  });

  const filtered = sortSubjectsChronologically(filteredRaw, activeFilter);

  if (filtered.length === 0) {
    const emptyMap = {
      all: q
        ? `Không tìm thấy môn học nào khớp "${escapeHtml(searchTerm)}".`
        : 'Chưa có môn học nào. Hãy tạo môn học đầu tiên để bắt đầu.',
      not_started: 'Không có môn nào đang ở trạng thái Chưa học.',
      active: 'Chưa có môn nào đang học. Hãy bấm "Bắt đầu học" ở một môn mới tạo.',
      completed: 'Chưa có môn học nào hoàn thành.',
    };
    listEl.innerHTML = `
      <div class="subjects-list__empty">
        <span>${emptyMap[activeFilter] || emptyMap.all}</span>
        ${
          !q && activeFilter === 'all'
            ? '<button type="button" class="sub-btn sub-btn--primary sub-btn--sm js-empty-add-sub">Thêm môn học ngay</button>'
            : ''
        }
      </div>
    `;
    listEl.querySelector('.js-empty-add-sub')?.addEventListener('click', openAddModal);
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  const statusMeta = {
    not_started: { label: 'Chưa học', tagClass: 'status-tag--not-started', cta: 'Bắt đầu học', btnClass: 'btn--soft' },
    active: { label: 'Đang học', tagClass: 'status-tag--active', cta: 'Học tiếp', btnClass: 'btn--primary' },
    completed: { label: 'Đã hoàn thành', tagClass: 'status-tag--completed', cta: 'Ôn tập lại', btnClass: 'btn--soft' },
  };

  const M = window.MetricUI;
  listEl.innerHTML = filtered
    .map((s, idx) => {
      const meta = statusMeta[s.learningState];
      const orderNum = String(idx + 1).padStart(2, '0');
      const pct = Math.max(0, Math.min(100, Number(s.progress) || 0));
      const pctHtml = M ? M.pctChipHtml(pct) : `<span>${pct}%</span>`;
      const barZero = pct <= 0 ? ' is-zero' : '';
      return `
        <div class="course-item course-item--${escapeHtml(s.theme)} js-subject-row" data-subject-id="${escapeHtml(s.id)}" title="Bấm để xem chi tiết, chương học, tài liệu hoặc chỉnh sửa">
          <div class="course-item__info">
            <span class="course-item__order num-tabular">${orderNum}</span>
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
                ${pctHtml}
              </div>
              <div class="course-item__track">
                <div class="course-item__bar metric-bar-fill${barZero}" style="width: ${pct}%;"></div>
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
      openSubjectDetailModal(row.getAttribute('data-subject-id'), 'overview');
    });
  });

  if (window.lucide) window.lucide.createIcons();
}

async function handleStartOrContinueStudy(subjectId) {
  if (!subjectId) return;
  const subject = SUBJECTS_DATA.find((s) => String(s.id) === String(subjectId));

  // Lần đầu bấm "Bắt đầu học": chuyển sang Đang học để hiện nút "Học tiếp"
  if (!subject || subject.learningState === 'not_started') {
    try {
      const res = await fetch(`/api/subjects/${subjectId}/study`, { method: 'PATCH' });
      if (!res.ok) return;
      await loadSubjects();
      if (currentDetailSubjectId && String(currentDetailSubjectId) === String(subjectId)) {
        openSubjectDetailModal(subjectId, 'overview');
      }
    } catch (err) {
      console.error('markStudied error:', err);
    }
    return;
  }

  // Đã bắt đầu học ("Học tiếp" / "Ôn tập lại"): điều hướng 5 trường hợp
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

async function loadSideWidgets() {
  try {
    const res = await fetch('/api/dashboard/overview');
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.data) return;

    const { kpis, weeklyGoal } = json.data;
    const M = window.MetricUI;

    const wgSub = document.getElementById('sub-wg-sub');
    const goalHours = (weeklyGoal.goalMinutes / 60).toFixed(1).replace(/\.0$/, '');
    if (wgSub && M) {
      wgSub.innerHTML = `${M.fractionHtml(weeklyGoal.studiedMinutes, weeklyGoal.goalMinutes, 'phút')} (${escapeHtml(goalHours)} giờ/tuần)`;
    }
    if (M) {
      M.applyPctChip(document.getElementById('sub-wg-pct'), weeklyGoal.percent);
      M.applyProgressBar(document.getElementById('sub-wg-fill'), weeklyGoal.percent);
    }

    const due = Number(kpis.dueFlashcardsToday || 0);
    const remTitle = document.getElementById('sub-rem-title');
    const remCount = document.getElementById('sub-rem-count');
    const remIcon = document.getElementById('sub-rem-icon');
    if (remTitle) remTitle.textContent = due > 0 ? 'Đến giờ ôn tập rồi!' : 'Chưa có thẻ cần ôn';
    if (remCount) remCount.textContent = M ? M.formatNumber(due) : String(due);
    if (remIcon) remIcon.classList.toggle('metric-icon--inactive', due === 0);
  } catch (err) {
    console.error('loadSideWidgets error:', err);
  }
}

async function loadSubjects() {
  if (pageRoot) pageRoot.setAttribute('aria-busy', 'true');
  if (errorBanner) errorBanner.hidden = true;
  try {
    const res = await fetch('/api/subjects');
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.message || 'Không thể tải danh sách môn học');
    const rows = Array.isArray(json.data) ? json.data : [];
    SUBJECTS_DATA = rows.map(normalizeSubjectFromApi);
    renderSubjects();
  } catch (err) {
    console.error('loadSubjects error:', err);
    if (errorText) errorText.textContent = err.message || 'Không thể tải danh sách môn học.';
    if (errorBanner) errorBanner.hidden = false;
    renderSubjects();
  } finally {
    if (pageRoot) pageRoot.setAttribute('aria-busy', 'false');
  }
}

// Hero CTA buttons
document.getElementById('hero-study-btn')?.addEventListener('click', () => {
  if (featuredSubjectId) handleStartOrContinueStudy(featuredSubjectId);
});
document.getElementById('hero-chapters-btn')?.addEventListener('click', () => {
  if (featuredSubjectId) openSubjectDetailModal(featuredSubjectId, 'chapters');
});
retryBtn?.addEventListener('click', () => {
  loadSubjects();
  loadSideWidgets();
});

// =========================================================
// MODAL CHI TIẾT 3 TAB (THÔNG TIN & TÀI LIỆU · CHƯƠNG HỌC · CHỈNH SỬA)
// =========================================================
const detailModal = document.getElementById('subject-detail-modal');
const closeDetailBtn = document.getElementById('close-detail-modal-btn');
const detailTabs = document.querySelectorAll('.detail-tab');
const detailPanelOverview = document.getElementById('detail-panel-overview');
const detailPanelChapters = document.getElementById('detail-panel-chapters');
const detailPanelEdit = document.getElementById('detail-panel-edit');
const editSubjectForm = document.getElementById('edit-subject-form');
const deleteSubjectBtn = document.getElementById('delete-subject-btn');
const detailStudyBtn = document.getElementById('detail-study-btn');

const addChapterForm = document.getElementById('add-chapter-form');
const newChapterTitleInput = document.getElementById('new-chapter-title');
const newChapterNoteInput = document.getElementById('new-chapter-note');
const chaptersFeedbackEl = document.getElementById('chapters-feedback');

function switchDetailTab(tabName) {
  detailTabs.forEach((t) => {
    const active = t.getAttribute('data-detail-tab') === tabName;
    t.classList.toggle('is-active', active);
    t.setAttribute('aria-selected', String(active));
  });
  detailPanelOverview?.classList.toggle('is-hidden', tabName !== 'overview');
  detailPanelChapters?.classList.toggle('is-hidden', tabName !== 'chapters');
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

function showChapterFeedback(msg, isError = false) {
  if (!chaptersFeedbackEl) return;
  chaptersFeedbackEl.hidden = !msg;
  chaptersFeedbackEl.textContent = msg || '';
  chaptersFeedbackEl.classList.toggle('is-error', Boolean(isError));
}

async function loadSubjectDocumentsInDetail(subjectId) {
  const docsListEl = document.getElementById('detail-docs-list');
  const docsBadgeEl = document.getElementById('detail-docs-badge');
  const docsCountSubEl = document.getElementById('detail-docs-count-sub');
  const uploadLinkEl = document.getElementById('detail-upload-link');
  if (uploadLinkEl) uploadLinkEl.setAttribute('href', `/documents?subjectId=${encodeURIComponent(subjectId)}`);
  if (!docsListEl) return;

  docsListEl.innerHTML = '<div class="detail-docs-empty">Đang tải danh sách tài liệu...</div>';
  try {
    const res = await fetch(`/api/documents/subject/${subjectId}`);
    const json = await res.json();
    const docs = res.ok && Array.isArray(json.data) ? json.data : [];

    if (docsBadgeEl) docsBadgeEl.textContent = String(docs.length);
    if (docsCountSubEl) docsCountSubEl.textContent = `${docs.length} tài liệu đã tải`;

    if (!docs.length) {
      docsListEl.innerHTML = '<div class="detail-docs-empty">Môn học này chưa có tài liệu nào. Hãy bấm "Tải thêm tài liệu" để thêm PDF hoặc ghi chú.</div>';
      return;
    }

    const typeLabels = { PDF: 'PDF', NOTE: 'Ghi chú', EXERCISE: 'Bài tập' };
    docsListEl.innerHTML = docs
      .map((doc) => {
        const badge = typeLabels[doc.doc_type] || 'PDF';
        const page = Math.max(1, Number(doc.last_read_page) || 1);
        const chapterInfo = doc.chapter_title ? ` · ${doc.chapter_title}` : '';
        return `
          <div class="detail-doc-item">
            <div class="detail-doc-item__left">
              <span class="detail-doc-item__badge">${escapeHtml(badge)}</span>
              <div>
                <span class="detail-doc-item__title">${escapeHtml(doc.title)}</span>
                <span class="detail-doc-item__meta">Đang đọc trang ${page}${escapeHtml(chapterInfo)}</span>
              </div>
            </div>
            <a class="detail-doc-item__open" href="/documents/${doc.id}/read?page=${page}">Đọc →</a>
          </div>
        `;
      })
      .join('');
  } catch (err) {
    console.error('loadSubjectDocumentsInDetail error:', err);
    docsListEl.innerHTML = '<div class="detail-docs-empty">Không tải được danh sách tài liệu.</div>';
  }
}

async function loadSubjectChaptersInDetail(subjectId) {
  const listEl = document.getElementById('detail-chapters-list');
  const badgeEl = document.getElementById('detail-chapters-badge');
  if (!listEl) return;

  listEl.innerHTML = '<div class="detail-docs-empty">Đang tải danh sách chương...</div>';
  try {
    const res = await fetch(`/api/chapters/subject/${subjectId}`);
    const json = await res.json();
    const chapters = res.ok && Array.isArray(json.data) ? json.data : [];

    if (badgeEl) badgeEl.textContent = String(chapters.length);

    if (!chapters.length) {
      listEl.innerHTML = '<div class="detail-docs-empty">Chưa có chương học nào. Hãy thêm chương ở ô phía trên để theo dõi % hoàn thành môn học.</div>';
      return;
    }

    listEl.innerHTML = chapters
      .map((ch) => {
        const doneCls = ch.is_completed ? ' is-done' : '';
        const checkedAttr = ch.is_completed ? ' checked' : '';
        return `
          <div class="chapter-row${doneCls}" data-chapter-id="${ch.id}">
            <label class="chapter-row__check">
              <input type="checkbox" class="js-chapter-toggle" data-id="${ch.id}"${checkedAttr} aria-label="Đánh dấu hoàn thành chương ${escapeHtml(ch.title)}">
              <div>
                <span class="chapter-row__title">${escapeHtml(ch.title)}</span>
                ${ch.summary_note ? `<span class="chapter-row__note">${escapeHtml(ch.summary_note)}</span>` : ''}
              </div>
            </label>
            <button type="button" class="chapter-row__del js-chapter-del" data-id="${ch.id}" title="Xóa chương" aria-label="Xóa chương ${escapeHtml(ch.title)}">
              <i data-lucide="trash-2" aria-hidden="true"></i>
            </button>
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('.js-chapter-toggle').forEach((cb) => {
      cb.addEventListener('change', async () => {
        const id = cb.getAttribute('data-id');
        cb.disabled = true;
        try {
          const r = await fetch(`/api/chapters/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ isCompleted: cb.checked }),
          });
          if (!r.ok) throw new Error('Không thể cập nhật trạng thái chương');
          await loadSubjects();
          syncDetailHeaderStats(subjectId);
          cb.closest('.chapter-row')?.classList.toggle('is-done', cb.checked);
        } catch (err) {
          cb.checked = !cb.checked;
          showChapterFeedback(err.message, true);
        } finally {
          cb.disabled = false;
        }
      });
    });

    listEl.querySelectorAll('.js-chapter-del').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id');
        if (!window.confirm('Xóa chương học này khỏi môn?')) return;
        try {
          const r = await fetch(`/api/chapters/${id}`, { method: 'DELETE' });
          if (!r.ok) throw new Error('Không thể xóa chương');
          await loadSubjects();
          syncDetailHeaderStats(subjectId);
          await loadSubjectChaptersInDetail(subjectId);
          showChapterFeedback('Đã xóa chương học.');
        } catch (err) {
          showChapterFeedback(err.message, true);
        }
      });
    });

    if (window.lucide) window.lucide.createIcons();
  } catch (err) {
    console.error('loadSubjectChaptersInDetail error:', err);
    listEl.innerHTML = '<div class="detail-docs-empty">Không tải được danh sách chương học.</div>';
  }
}

function syncDetailHeaderStats(subjectId) {
  const subject = SUBJECTS_DATA.find((s) => String(s.id) === String(subjectId));
  if (!subject) return;
  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setText('detail-progress-val', `${subject.progress}%`);
  setText('detail-chapters-val', `${subject.completedChapters}/${subject.chapterCount} chương`);
  const barEl = document.getElementById('detail-progress-bar');
  if (barEl) barEl.style.width = `${subject.progress}%`;
}

addChapterForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!currentDetailSubjectId) return;
  const title = newChapterTitleInput?.value.trim() || '';
  const summaryNote = newChapterNoteInput?.value.trim() || '';
  if (!title) {
    newChapterTitleInput?.classList.add('is-invalid');
    newChapterTitleInput?.focus();
    return;
  }
  newChapterTitleInput?.classList.remove('is-invalid');
  const btn = document.getElementById('add-chapter-submit-btn');
  if (btn) btn.disabled = true;
  try {
    const res = await fetch('/api/chapters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subjectId: Number(currentDetailSubjectId),
        title,
        summaryNote: summaryNote || null,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.message || 'Không thể thêm chương mới');
    if (newChapterTitleInput) newChapterTitleInput.value = '';
    if (newChapterNoteInput) newChapterNoteInput.value = '';
    showChapterFeedback('Đã thêm chương học mới!');
    await loadSubjects();
    syncDetailHeaderStats(currentDetailSubjectId);
    await loadSubjectChaptersInDetail(currentDetailSubjectId);
  } catch (err) {
    showChapterFeedback(err.message, true);
  } finally {
    if (btn) btn.disabled = false;
  }
});

function openSubjectDetailModal(subjectId, initialTab = 'overview') {
  const subject = SUBJECTS_DATA.find((s) => String(s.id) === String(subjectId));
  if (!subject || !detailModal) return;

  currentDetailSubjectId = subject.id;
  showChapterFeedback('');
  switchDetailTab(initialTab);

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
  setText('detail-created-at', formatDateTime(subject.createdAt));
  setText('detail-last-studied', formatDateTime(subject.lastStudiedAt));
  setText('detail-study-label', st.cta);
  syncDetailHeaderStats(subject.id);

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
  loadSubjectChaptersInDetail(subject.id);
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
  if (currentDetailSubjectId) handleStartOrContinueStudy(currentDetailSubjectId);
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
      body: JSON.stringify({ name, icon: editSelectedIcon, color_theme: editSelectedTheme, status }),
    });
    const json = await res.json();
    if (!res.ok) {
      alert(json.message || 'Không thể cập nhật môn học');
      return;
    }
    await loadSubjects();
    openSubjectDetailModal(currentDetailSubjectId, 'overview');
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
  if (!window.confirm(`Bạn có chắc muốn xóa môn "${subject?.name || ''}"?\nLưu ý: Tất cả chương và tài liệu thuộc môn này cũng sẽ bị xóa.`)) {
    return;
  }
  try {
    const res = await fetch(`/api/subjects/${currentDetailSubjectId}`, { method: 'DELETE' });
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

// Filter pills & quick search
document.querySelectorAll('.filter-pill').forEach((pill) => {
  pill.addEventListener('click', () => {
    activeFilter = pill.getAttribute('data-filter');
    document.querySelectorAll('.filter-pill').forEach((p) => {
      const active = p === pill;
      p.classList.toggle('is-active', active);
      p.setAttribute('aria-selected', String(active));
    });
    renderSubjects();
  });
});

document.getElementById('subject-search-input')?.addEventListener('input', (e) => {
  searchTerm = e.target.value || '';
  renderSubjects();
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
  const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : iconPanel.classList.contains('is-hidden');
  iconPanel.classList.toggle('is-hidden', !shouldOpen);
  iconTrigger.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');
}

function openAddModal() {
  if (!modal) return;
  modal.classList.remove('is-hidden');
  setSelectedTheme('violet');
  setSelectedIcon('book-open');
  toggleIconPanel(false);
  if (window.lucide) window.lucide.createIcons();
  setTimeout(() => nameInput?.focus(), 40);
}

function closeAddModal() {
  if (!modal) return;
  modal.classList.add('is-hidden');
  form?.reset();
  nameInput?.classList.remove('is-invalid');
  setSelectedTheme('violet');
  setSelectedIcon('book-open');
  toggleIconPanel(false);
}

openBtn?.addEventListener('click', openAddModal);
closeBtn?.addEventListener('click', closeAddModal);
cancelBtn?.addEventListener('click', closeAddModal);
modal?.addEventListener('click', (e) => { if (e.target === modal) closeAddModal(); });

iconTrigger?.addEventListener('click', () => toggleIconPanel());
iconOptions.forEach((btn) => {
  btn.addEventListener('click', () => {
    setSelectedIcon(btn.getAttribute('data-icon'));
    toggleIconPanel(false);
  });
});
colorPills.forEach((pill) => {
  pill.addEventListener('click', () => setSelectedTheme(pill.getAttribute('data-theme')));
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (detailModal && !detailModal.classList.contains('is-hidden')) closeDetailModal();
    else if (iconPanel && !iconPanel.classList.contains('is-hidden')) toggleIconPanel(false);
    else if (modal && !modal.classList.contains('is-hidden')) closeAddModal();
  }
});

nameInput?.addEventListener('input', () => {
  if (nameInput.value.trim()) nameInput.classList.remove('is-invalid');
});

form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = nameInput?.value.trim() || '';
  if (!name) {
    nameInput?.classList.add('is-invalid');
    nameInput?.focus();
    return;
  }

  const submitBtn = form.querySelector('.modal-btn--submit');
  if (submitBtn) submitBtn.disabled = true;
  try {
    const res = await fetch('/api/subjects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        icon: selectedIcon,
        color_theme: selectedTheme,
        status: 'IN_PROGRESS',
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      alert(json.message || 'Không thể lưu môn học vào cơ sở dữ liệu');
      return;
    }
    closeAddModal();
    activeFilter = 'all';
    document.querySelectorAll('.filter-pill').forEach((p) => {
      const isAll = p.getAttribute('data-filter') === 'all';
      p.classList.toggle('is-active', isAll);
      p.setAttribute('aria-selected', String(isAll));
    });
    await loadSubjects();
  } catch (err) {
    console.error('createSubject error:', err);
    alert('Lỗi kết nối server khi tạo môn học');
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

loadSubjects();
loadSideWidgets();
