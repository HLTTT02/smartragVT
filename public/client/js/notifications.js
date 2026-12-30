(function () {
  const STORAGE_KEY = 'lumio_notifications_v1';
  const MAX_ITEMS = 60;
  const TOAST_DURATION_MS = 5000;

  const CATEGORY_META = {
    study: { icon: '📘', cls: 'topbar-notif__icon--study', group: 'study' },
    document: { icon: '📄', cls: 'topbar-notif__icon--document', group: 'document' },
    assessment: { icon: '📝', cls: 'topbar-notif__icon--assessment', group: 'assessment' },
    flashcard: { icon: '🃏', cls: 'topbar-notif__icon--flashcard', group: 'assessment' },
    system: { icon: '✨', cls: 'topbar-notif__icon--system', group: 'study' },
  };

  let activeFilter = 'all';
  let toastTimer = null;
  let activeToastHref = null;

  function loadItems() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveItems(items) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, MAX_ITEMS)));
    } catch {}
  }

  function formatRelativeTime(iso) {
    const t = new Date(iso).getTime();
    if (Number.isNaN(t)) return 'Vừa xong';
    const diffSec = Math.max(0, Math.floor((Date.now() - t) / 1000));
    if (diffSec < 15) return 'Vừa xong';
    if (diffSec < 60) return `${diffSec} giây trước`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} phút trước`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr} giờ trước`;
    const d = new Date(t);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const wrapEl = document.getElementById('topbar-notif-wrap');
  const btnEl = document.getElementById('topbar-notif-btn');
  const badgeEl = document.getElementById('topbar-notif-badge');
  const panelEl = document.getElementById('topbar-notif-panel');
  const listEl = document.getElementById('topbar-notif-list');
  const emptyEl = document.getElementById('topbar-notif-empty');
  const unreadPillEl = document.getElementById('topbar-notif-unread-pill');
  const readAllBtn = document.getElementById('topbar-notif-read-all');
  const clearAllBtn = document.getElementById('topbar-notif-clear-all');
  const filterBtns = document.querySelectorAll('[data-notif-filter]');

  const toastEl = document.getElementById('topbar-notif-toast');
  const toastIconEl = document.getElementById('topbar-notif-toast-icon');
  const toastTitleEl = document.getElementById('topbar-notif-toast-title');
  const toastDescEl = document.getElementById('topbar-notif-toast-desc');
  const toastCloseBtn = document.getElementById('topbar-notif-toast-close');
  const toastProgressEl = document.getElementById('topbar-notif-toast-progress');

  const BADGE_SEEN_KEY = 'smartrag_notif_badge_seen_v1';

  function isBadgeDismissed() {
    try {
      return localStorage.getItem(BADGE_SEEN_KEY) === '1';
    } catch {
      return false;
    }
  }

  function setBadgeDismissed(flag) {
    try {
      if (flag) localStorage.setItem(BADGE_SEEN_KEY, '1');
      else localStorage.removeItem(BADGE_SEEN_KEY);
    } catch {}
  }

  function updateBadge(items) {
    const unread = items.filter((i) => !i.read).length;
    const isPanelOpen = Boolean(panelEl && !panelEl.hidden);
    if (badgeEl) {
      // Tắt số trên chuông khi đang mở panel hoặc đã bấm chuông xem
      badgeEl.hidden = unread === 0 || isPanelOpen || isBadgeDismissed();
      badgeEl.textContent = unread > 9 ? '9+' : String(unread);
    }
    if (unreadPillEl) {
      unreadPillEl.hidden = unread === 0;
      unreadPillEl.textContent = `${unread} mới`;
    }
  }

  function filterItems(items) {
    if (activeFilter === 'unread') return items.filter((i) => !i.read);
    if (activeFilter === 'all') return items;
    return items.filter((i) => {
      const meta = CATEGORY_META[i.category] || CATEGORY_META.system;
      return meta.group === activeFilter;
    });
  }

  function renderPanel() {
    const items = loadItems();
    updateBadge(items);
    if (!listEl || !emptyEl) return;

    const filtered = filterItems(items);
    if (!filtered.length) {
      listEl.innerHTML = '';
      emptyEl.hidden = false;
      return;
    }

    emptyEl.hidden = true;
    listEl.innerHTML = filtered
      .map((item) => {
        const meta = CATEGORY_META[item.category] || CATEGORY_META.system;
        return `
          <div class="topbar-notif__item${item.read ? '' : ' is-unread'}" data-notif-id="${escapeHtml(item.id)}" data-notif-href="${escapeHtml(item.href || '')}">
            <span class="topbar-notif__icon ${meta.cls}" aria-hidden="true">${meta.icon}</span>
            <div class="topbar-notif__body">
              <span class="topbar-notif__item-title">${escapeHtml(item.title)}</span>
              ${item.detail ? `<span class="topbar-notif__item-desc">${escapeHtml(item.detail)}</span>` : ''}
              <span class="topbar-notif__item-time">${escapeHtml(formatRelativeTime(item.createdAt))}</span>
            </div>
            ${item.read ? '' : '<span class="topbar-notif__dot" aria-label="Chưa đọc"></span>'}
          </div>
        `;
      })
      .join('');
  }

  function hideToast() {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (toastEl) toastEl.hidden = true;
    if (toastProgressEl) toastProgressEl.classList.remove('is-running');
    activeToastHref = null;
  }

  function showToast(item) {
    if (!toastEl || !toastTitleEl || !toastDescEl) return;
    // Nếu đang mở panel danh sách thì không che bằng toast
    if (panelEl && !panelEl.hidden) return;

    const meta = CATEGORY_META[item.category] || CATEGORY_META.system;
    if (toastIconEl) {
      toastIconEl.className = `topbar-notif__toast-icon ${meta.cls}`;
      toastIconEl.textContent = meta.icon;
    }
    toastTitleEl.textContent = item.title;
    toastDescEl.textContent = item.detail || '';
    activeToastHref = item.href || null;

    if (toastTimer) clearTimeout(toastTimer);
    toastEl.hidden = false;

    if (toastProgressEl) {
      toastProgressEl.classList.remove('is-running');
      void toastProgressEl.offsetWidth; // restart 5s CSS animation
      toastProgressEl.classList.add('is-running');
    }

    if (btnEl) {
      btnEl.classList.remove('is-ringing');
      void btnEl.offsetWidth;
      btnEl.classList.add('is-ringing');
    }

    toastTimer = setTimeout(() => {
      hideToast();
    }, TOAST_DURATION_MS);
  }

  function push({ category = 'system', title, detail = '', href = '' }) {
    if (!title) return;
    const items = loadItems();
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      category,
      title: String(title),
      detail: String(detail || ''),
      href: String(href || ''),
      read: false,
      createdAt: new Date().toISOString(),
    };
    items.unshift(entry);
    saveItems(items);
    setBadgeDismissed(false);
    renderPanel();
    showToast(entry);
  }

  function setPanelOpen(open) {
    if (!panelEl || !btnEl) return;
    const wasOpen = !panelEl.hidden;
    panelEl.hidden = !open;
    btnEl.setAttribute('aria-expanded', open ? 'true' : 'false');

    if (open) {
      // Ấn vào chuông: tắt số đếm trên chuông, nhưng các thông báo chưa đọc bên trong vẫn giữ nổi bật
      setBadgeDismissed(true);
      hideToast();
      renderPanel();
    } else if (wasOpen) {
      // Khi đóng bảng thông báo: các thông báo đã hiện ra trở về trạng thái bình thường (đã đọc)
      const items = loadItems();
      if (items.some((i) => !i.read)) {
        saveItems(items.map((i) => ({ ...i, read: true })));
      }
      renderPanel();
    }
  }

  // UI Event Listeners
  btnEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = panelEl && !panelEl.hidden;
    setPanelOpen(!isOpen);
  });

  toastCloseBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    hideToast();
  });

  toastEl?.addEventListener('click', () => {
    const target = activeToastHref;
    hideToast();
    if (target && window.location.pathname !== target) {
      window.location.href = target;
    }
  });

  readAllBtn?.addEventListener('click', () => {
    const items = loadItems().map((i) => ({ ...i, read: true }));
    saveItems(items);
    renderPanel();
  });

  clearAllBtn?.addEventListener('click', () => {
    saveItems([]);
    renderPanel();
  });

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFilter = btn.dataset.notifFilter || 'all';
      filterBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      renderPanel();
    });
  });

  // Di chuyển chuột đến dòng thông báo chưa đọc -> đánh dấu đã đọc ngay (không giật danh sách)
  listEl?.addEventListener('mouseover', (e) => {
    const row = e.target.closest('.topbar-notif__item.is-unread');
    if (!row) return;
    const id = row.dataset.notifId;
    if (!id) return;

    row.classList.remove('is-unread');
    row.querySelector('.topbar-notif__dot')?.remove();

    const items = loadItems();
    let changed = false;
    const updated = items.map((i) => {
      if (i.id === id && !i.read) {
        changed = true;
        return { ...i, read: true };
      }
      return i;
    });
    if (changed) {
      saveItems(updated);
      updateBadge(updated);
    }
  });

  listEl?.addEventListener('click', (e) => {
    const row = e.target.closest('.topbar-notif__item');
    if (!row) return;
    const id = row.dataset.notifId;
    const href = row.dataset.notifHref;
    const items = loadItems().map((i) => (i.id === id ? { ...i, read: true } : i));
    saveItems(items);
    renderPanel();
    if (href && window.location.pathname !== href) {
      window.location.href = href;
    }
  });

  document.addEventListener('click', (e) => {
    if (wrapEl && !wrapEl.contains(e.target)) {
      setPanelOpen(false);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      setPanelOpen(false);
      hideToast();
    }
  });

  // =========================================================
  // TỰ ĐỘNG GHI NHẬN THÔNG BÁO CHO MỌI THAO TÁC API THÀNH CÔNG
  // =========================================================
  function safeParseBody(body) {
    if (!body || typeof body !== 'string') return {};
    try {
      return JSON.parse(body);
    } catch {
      return {};
    }
  }

  function buildNotificationFromApi(method, pathname, reqBody, resJson) {
    const data = resJson?.data || {};
    const m = method.toUpperCase();

    // 1. Môn học
    if (pathname === '/api/subjects' && m === 'POST') {
      return { category: 'study', title: 'Đã tạo môn học mới', detail: data.name || reqBody.name || 'Môn học mới', href: '/subjects' };
    }
    if (/^\/api\/subjects\/\d+\/study$/.test(pathname) && m === 'PATCH') {
      return { category: 'study', title: 'Đã ghi nhận phiên học', detail: data.name ? `Môn "${data.name}"` : 'Cập nhật thời gian học gần nhất', href: '/subjects' };
    }
    if (/^\/api\/subjects\/\d+$/.test(pathname) && m === 'PATCH') {
      const done = data.status === 'COMPLETED' || reqBody.status === 'COMPLETED';
      return {
        category: 'study',
        title: done ? 'Đã hoàn thành môn học' : 'Đã cập nhật môn học',
        detail: data.name || reqBody.name || '',
        href: '/subjects',
      };
    }
    if (/^\/api\/subjects\/\d+$/.test(pathname) && m === 'DELETE') {
      return { category: 'study', title: 'Đã xóa môn học', detail: 'Môn học đã được gỡ khỏi danh sách.', href: '/subjects' };
    }

    // 2. Chương học
    if (pathname === '/api/chapters' && m === 'POST') {
      return { category: 'study', title: 'Đã thêm chương mới', detail: data.title || reqBody.title || '', href: '/subjects' };
    }
    if (/^\/api\/chapters\/\d+$/.test(pathname) && m === 'PATCH') {
      const completed = data.is_completed === true || reqBody.isCompleted === true;
      return {
        category: 'study',
        title: completed ? 'Đã học xong một chương!' : 'Đã cập nhật chương học',
        detail: data.title || reqBody.title || '',
        href: '/subjects',
      };
    }
    if (/^\/api\/chapters\/\d+$/.test(pathname) && m === 'DELETE') {
      return { category: 'study', title: 'Đã xóa chương học', detail: '', href: '/subjects' };
    }

    // 3. Tài liệu & Trình đọc
    if ((pathname === '/api/documents' || /^\/api\/documents\/subject\/\d+\/upload$/.test(pathname)) && m === 'POST') {
      return {
        category: 'document',
        title: 'Đã tải tài liệu lên',
        detail: data.title ? `"${data.title}" đang được xử lý lập chỉ mục RAG.` : 'Tài liệu đã được lưu vào thư viện.',
        href: '/documents',
      };
    }
    if (/^\/api\/documents\/\d+\/summarize$/.test(pathname) && m === 'POST') {
      return { category: 'document', title: 'AI đã tóm tắt xong tài liệu', detail: 'Mở trình đọc để xem bản tóm tắt.', href: '' };
    }
    if (/^\/api\/study-tools\/summary\/\d+\/generate$/.test(pathname) && m === 'POST') {
      return {
        category: 'document',
        title: 'Đã tạo bản Tóm tắt nhanh',
        detail: data.title ? `Tài liệu "${data.title}"` : 'Bản tóm tắt đã được lưu.',
        href: data.documentId ? `/documents/${data.documentId}/summary` : '/documents/summary',
      };
    }
    if (/^\/api\/study-tools\/mindmap\/\d+\/generate$/.test(pathname) && m === 'POST') {
      return {
        category: 'study',
        title: 'Đã tạo Bản đồ tư duy mới',
        detail: data.title ? `Sơ đồ hóa "${data.title}"` : 'Bản đồ tư duy đã sẵn sàng.',
        href: data.documentId ? `/documents/${data.documentId}/mindmap` : '/documents/mindmap',
      };
    }
    if (/^\/api\/documents\/\d+\/reprocess$/.test(pathname) && m === 'POST') {
      return { category: 'document', title: 'Đã xử lý lại nội dung tài liệu', detail: data.title || '', href: '' };
    }
    if (/^\/api\/documents\/\d+\/texts$/.test(pathname) && m === 'POST') {
      return { category: 'document', title: 'Đã thêm ô ghi chú (Text Box)', detail: (reqBody.content || '').slice(0, 60), href: '' };
    }
    if (/^\/api\/documents\/\d+$/.test(pathname) && m === 'PATCH') {
      return { category: 'document', title: 'Đã cập nhật tài liệu', detail: data.title || reqBody.title || '', href: '/documents' };
    }
    if (/^\/api\/documents\/\d+$/.test(pathname) && m === 'DELETE') {
      return { category: 'document', title: 'Đã xóa tài liệu', detail: 'Tài liệu đã được xóa khỏi thư viện.', href: '/documents' };
    }

    // 4. Đánh dấu / Highlight / Note
    if (/^\/api\/annotations\/document\/\d+$/.test(pathname) && m === 'POST') {
      const isNote = (reqBody.annotationType || data.annotation_type) === 'NOTE';
      return {
        category: 'document',
        title: isNote ? 'Đã lưu ghi chú mới' : 'Đã đánh dấu đoạn văn bản',
        detail: (reqBody.noteContent || reqBody.selectedText || '').slice(0, 60),
        href: '',
      };
    }

    // 5. Bài kiểm tra (Quiz)
    if (pathname === '/api/quizzes/generate' && m === 'POST') {
      const title = data.title || data.quiz?.title || reqBody.title || 'Bài kiểm tra mới';
      const count = data.question_count || data.questions?.length || reqBody.count || '';
      return {
        category: 'assessment',
        title: 'Đã tạo bài kiểm tra mới',
        detail: count ? `"${title}" (${count} câu hỏi)` : `"${title}"`,
        href: '/documents/quiz',
      };
    }
    if (/^\/api\/quizzes\/\d+\/submit$/.test(pathname) && m === 'POST') {
      const score = data.score_percent ?? data.attempt?.score_percent;
      const correct = data.correct_answers ?? data.attempt?.correct_answers;
      const total = data.total_questions ?? data.attempt?.total_questions;
      return {
        category: 'assessment',
        title: 'Đã hoàn thành bài kiểm tra!',
        detail: score !== undefined ? `Đạt ${score}% (${correct}/${total} câu đúng)` : 'Kết quả đã được lưu.',
        href: '/documents/quiz',
      };
    }
    if (/^\/api\/quizzes\/\d+$/.test(pathname) && m === 'DELETE') {
      return { category: 'assessment', title: 'Đã xóa bài kiểm tra', detail: '', href: '/documents/quiz' };
    }

    // 6. Flashcard
    if (pathname === '/api/flashcards' && m === 'POST') {
      if (Array.isArray(data)) {
        return {
          category: 'flashcard',
          title: `Đã tạo ${data.length} Flashcard mới`,
          detail: 'Toàn bộ thẻ thủ công đã được lưu vào bộ ôn tập.',
          href: '/documents/flashcards',
        };
      }
      return {
        category: 'flashcard',
        title: 'Đã tạo Flashcard mới',
        detail: (data.front || reqBody.front || '').slice(0, 60),
        href: '/documents/flashcards',
      };
    }
    if (/^\/api\/flashcards\/(document|subject)\/\d+\/generate$/.test(pathname) && m === 'POST') {
      const cnt = data.created?.length || (Array.isArray(data) ? data.length : reqBody.count || '');
      return {
        category: 'flashcard',
        title: 'AI đã tạo bộ Flashcard mới',
        detail: cnt ? `Đã thêm ${cnt} thẻ ghi nhớ vào bộ ôn tập.` : 'Bộ thẻ mới đã sẵn sàng ôn tập.',
        href: '/documents/flashcards',
      };
    }
    if (/^\/api\/flashcards\/\d+\/review$/.test(pathname) && m === 'POST') {
      return {
        category: 'flashcard',
        title: 'Đã ôn tập Flashcard',
        detail: 'Lịch lặp lại SM-2 đã được cập nhật.',
        href: '/documents/flashcards',
      };
    }
    if (/^\/api\/flashcards\/\d+$/.test(pathname) && m === 'DELETE') {
      return { category: 'flashcard', title: 'Đã xóa Flashcard', detail: '', href: '/documents/flashcards' };
    }

    // 7. Cài đặt & Hồ sơ cá nhân
    if (pathname === '/api/auth/profile' && m === 'PATCH') {
      return {
        category: 'system',
        title: 'Đã cập nhật thông tin cá nhân',
        detail: data.display_name ? `Xin chào, ${data.display_name}` : 'Hồ sơ tài khoản đã được lưu.',
        href: '/profile',
      };
    }
    if (pathname === '/api/settings' && m === 'PATCH') {
      return {
        category: 'system',
        title: 'Đã lưu cài đặt học tập',
        detail: 'Các thay đổi đã được áp dụng ngay vào hệ thống.',
        href: '/settings',
      };
    }
    if (pathname === '/api/settings/reset' && m === 'POST') {
      return {
        category: 'system',
        title: 'Đã khôi phục cài đặt mặc định',
        detail: 'Mục tiêu học tập và cấu hình đã trở về giá trị chuẩn.',
        href: '/settings',
      };
    }

    // 8. Trợ giúp & hỗ trợ
    if (pathname === '/api/support/tickets' && m === 'POST') {
      return {
        category: 'system',
        title: 'Đã gửi phiếu hỗ trợ mới',
        detail: data.subject || reqBody.subject || 'Đội ngũ hỗ trợ sẽ phản hồi sớm nhất.',
        href: '/support',
      };
    }

    return null;
  }

  // Wrap window.fetch để tự động bắt thông báo toàn hệ thống mà không ảnh hưởng luồng gốc
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async function patchedFetch(input, init = {}) {
    const res = await nativeFetch(input, init);
    try {
      const method = (init.method || (input && input.method) || 'GET').toUpperCase();
      if (res.ok && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
        const rawUrl = typeof input === 'string' ? input : input?.url || '';
        const url = new URL(rawUrl, window.location.origin);
        if (url.origin === window.location.origin && url.pathname.startsWith('/api/')) {
          const ct = res.headers.get('content-type') || '';
          let resJson = null;
          if (ct.includes('application/json')) {
            resJson = await res.clone().json().catch(() => null);
          }
          const reqBody = safeParseBody(init.body);
          const notif = buildNotificationFromApi(method, url.pathname, reqBody, resJson);
          if (notif) {
            push(notif);
          }
        }
      }
    } catch {
      // Không bao giờ làm ảnh hưởng luồng fetch gốc
    }
    return res;
  };

  window.LumioNotify = {
    push,
    render: renderPanel,
    hideToast,
    getAll: loadItems,
  };

  renderPanel();
})();
