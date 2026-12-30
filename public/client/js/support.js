(function () {
  const pageEl = document.getElementById('tro-giup-content');
  const userId = pageEl?.dataset.userId || 'anon';

  // Form elements
  const form = document.getElementById('support-feedback-form');
  const subjectEl = document.getElementById('sup-subject');
  const descEl = document.getElementById('sup-message');
  const subjectCountEl = document.getElementById('sup-subject-count');
  const descCountEl = document.getElementById('sup-desc-count');
  const subjectErrEl = document.getElementById('sup-subject-err');
  const descErrEl = document.getElementById('sup-desc-err');
  const formAlertEl = document.getElementById('sup-form-alert');
  const submitBtn = document.getElementById('sup-submit-btn');
  const submitLabelEl = document.getElementById('sup-submit-label');

  // Ticket list elements
  const filterBtns = document.querySelectorAll('.sup-filter-pill[data-status]');
  const refreshBtn = document.getElementById('sup-refresh-btn');
  const retryBtn = document.getElementById('sup-retry-btn');
  const focusFormBtn = document.getElementById('sup-focus-form-btn');
  const loadingEl = document.getElementById('sup-tickets-loading');
  const errorEl = document.getElementById('sup-tickets-error');
  const errorTextEl = document.getElementById('sup-tickets-error-text');
  const emptyEl = document.getElementById('sup-tickets-empty');
  const emptyTitleEl = document.getElementById('sup-empty-title');
  const emptyDescEl = document.getElementById('sup-empty-desc');
  const listEl = document.getElementById('sup-tickets-list');
  const paginationEl = document.getElementById('sup-pagination');
  const pageInfoEl = document.getElementById('sup-page-info');
  const prevPageBtn = document.getElementById('sup-prev-page');
  const nextPageBtn = document.getElementById('sup-next-page');

  // Drawer elements
  const backdropEl = document.getElementById('sup-drawer-backdrop');
  const drawerCloseBtn = document.getElementById('sup-drawer-close');
  const drawerIdEl = document.getElementById('sup-drawer-id');
  const drawerBadgesEl = document.getElementById('sup-drawer-badges');
  const drawerTitleEl = document.getElementById('sup-drawer-title');
  const drawerCreatedEl = document.getElementById('sup-drawer-created');
  const drawerResolvedWrapEl = document.getElementById('sup-drawer-resolved-wrap');
  const drawerResolvedEl = document.getElementById('sup-drawer-resolved');
  const drawerDescEl = document.getElementById('sup-drawer-desc');
  const drawerReplyBoxEl = document.getElementById('sup-drawer-reply-box');

  const STATUS_META = {
    OPEN: { label: 'Đã gửi', cls: 'sup-badge--open', icon: 'clock' },
    IN_PROGRESS: { label: 'Đang xử lý', cls: 'sup-badge--progress', icon: 'loader' },
    RESOLVED: { label: 'Đã giải quyết', cls: 'sup-badge--resolved', icon: 'check-circle-2' },
  };

  const CATEGORY_META = {
    BUG: { label: 'Báo lỗi', icon: 'bug' },
    AI_QUALITY: { label: 'Chất lượng AI', icon: 'sparkles' },
    ACCOUNT: { label: 'Tài khoản', icon: 'user-cog' },
    OTHER: { label: 'Khác', icon: 'help-circle' },
  };

  const SEEN_REPLIES_KEY = `smartrag_support_seen_replies_v1_${userId}`;
  const state = {
    status: '',
    page: 1,
    limit: 6,
    totalPages: 1,
    items: [],
    isSubmitting: false,
    lastFocusedEl: null,
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function refreshIcons(root) {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons(root ? { attrs: {}, nameAttr: 'data-lucide' } : undefined);
    }
  }

  function formatVnDateTime(iso) {
    if (!iso) return '--';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '--';
    try {
      return new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(d);
    } catch {
      return d.toLocaleString('vi-VN');
    }
  }

  function renderStatusBadge(status) {
    const meta = STATUS_META[status] || STATUS_META.OPEN;
    return `<span class="sup-badge ${meta.cls}"><i data-lucide="${meta.icon}" aria-hidden="true"></i><span>${escapeHtml(meta.label)}</span></span>`;
  }

  function renderCategoryBadge(category) {
    const meta = CATEGORY_META[category] || CATEGORY_META.OTHER;
    return `<span class="sup-badge sup-badge--cat"><i data-lucide="${meta.icon}" aria-hidden="true"></i><span>${escapeHtml(meta.label)}</span></span>`;
  }

  // ---- Character counters & field validation ----
  function updateCounters() {
    if (subjectEl && subjectCountEl) {
      const len = subjectEl.value.length;
      subjectCountEl.textContent = `${len} / 255`;
      subjectCountEl.classList.toggle('is-warn', len >= 220 && len < 255);
      subjectCountEl.classList.toggle('is-limit', len >= 255);
    }
    if (descEl && descCountEl) {
      const len = descEl.value.length;
      descCountEl.textContent = `${len} / 4000`;
      descCountEl.classList.toggle('is-warn', len >= 3600 && len < 4000);
      descCountEl.classList.toggle('is-limit', len >= 4000);
    }
  }

  function setFieldError(inputEl, errEl, message) {
    if (!inputEl || !errEl) return;
    if (message) {
      inputEl.classList.add('is-invalid');
      inputEl.setAttribute('aria-invalid', 'true');
      errEl.textContent = message;
      errEl.hidden = false;
    } else {
      inputEl.classList.remove('is-invalid');
      inputEl.removeAttribute('aria-invalid');
      errEl.textContent = '';
      errEl.hidden = true;
    }
  }

  function showFormAlert(type, text) {
    if (!formAlertEl) return;
    if (!text) {
      formAlertEl.hidden = true;
      formAlertEl.innerHTML = '';
      return;
    }
    const icon = type === 'success' ? 'check-circle-2' : 'alert-circle';
    formAlertEl.className = `sup-alert sup-alert--${type}`;
    formAlertEl.innerHTML = `<i data-lucide="${icon}" aria-hidden="true"></i><span>${escapeHtml(text)}</span>`;
    formAlertEl.hidden = false;
    refreshIcons(formAlertEl);
  }

  function validateForm() {
    const subject = (subjectEl?.value || '').trim();
    const description = (descEl?.value || '').trim();
    let valid = true;

    if (!subject) {
      setFieldError(subjectEl, subjectErrEl, 'Vui lòng nhập tiêu đề yêu cầu.');
      valid = false;
    } else if (subject.length < 3) {
      setFieldError(subjectEl, subjectErrEl, 'Tiêu đề cần ít nhất 3 ký tự.');
      valid = false;
    } else if (subject.length > 255) {
      setFieldError(subjectEl, subjectErrEl, 'Tiêu đề không được vượt quá 255 ký tự.');
      valid = false;
    } else {
      setFieldError(subjectEl, subjectErrEl, '');
    }

    if (!description) {
      setFieldError(descEl, descErrEl, 'Vui lòng mô tả chi tiết yêu cầu của bạn.');
      valid = false;
    } else if (description.length < 5) {
      setFieldError(descEl, descErrEl, 'Nội dung chi tiết cần ít nhất 5 ký tự.');
      valid = false;
    } else {
      setFieldError(descEl, descErrEl, '');
    }

    return valid;
  }

  subjectEl?.addEventListener('input', () => {
    updateCounters();
    if (subjectErrEl && !subjectErrEl.hidden) setFieldError(subjectEl, subjectErrEl, '');
  });

  descEl?.addEventListener('input', () => {
    updateCounters();
    if (descErrEl && !descErrEl.hidden) setFieldError(descEl, descErrEl, '');
  });

  // ---- Notify topbar bell when admin replies to a ticket ----
  function checkNewRepliesForBell(items) {
    if (!Array.isArray(items) || !items.length || !window.LumioNotify) return;
    let seen = {};
    try {
      seen = JSON.parse(localStorage.getItem(SEEN_REPLIES_KEY) || '{}') || {};
    } catch {
      seen = {};
    }

    let changed = false;
    for (const t of items) {
      const reply = (t.admin_reply || '').trim();
      if (!reply) continue;
      const sig = `${t.status}:${reply.length}:${reply.slice(0, 32)}`;
      if (seen[t.id] !== sig) {
        seen[t.id] = sig;
        changed = true;
        window.LumioNotify.push({
          category: 'system',
          title: `Phiếu #${t.id} có phản hồi mới`,
          detail: t.subject || 'Đội ngũ hỗ trợ đã trả lời yêu cầu của bạn.',
          href: '/support',
        });
      }
    }

    if (changed) {
      try {
        localStorage.setItem(SEEN_REPLIES_KEY, JSON.stringify(seen));
      } catch {}
    }
  }

  // ---- Ticket list loading & rendering ----
  function showListView(mode) {
    if (loadingEl) loadingEl.hidden = mode !== 'loading';
    if (errorEl) errorEl.hidden = mode !== 'error';
    if (emptyEl) emptyEl.hidden = mode !== 'empty';
    if (listEl) listEl.hidden = mode !== 'list';
    if (paginationEl && mode !== 'list') paginationEl.hidden = true;
  }

  function updateFilterCounts(counts) {
    if (!counts) return;
    document.querySelectorAll('.sup-filter-pill__count[data-count]').forEach((el) => {
      const key = el.dataset.count;
      el.textContent = String(counts[key] ?? 0);
    });
  }

  function renderTickets(data) {
    state.items = Array.isArray(data.items) ? data.items : [];
    state.totalPages = Math.max(1, Number(data.totalPages) || 1);
    updateFilterCounts(data.counts);

    if (!state.items.length) {
      if (emptyTitleEl && emptyDescEl) {
        if (state.status) {
          const stLabel = STATUS_META[state.status]?.label || '';
          emptyTitleEl.textContent = `Không có phiếu nào ở trạng thái "${stLabel}"`;
          emptyDescEl.textContent = 'Hãy chọn bộ lọc khác hoặc gửi yêu cầu mới nếu bạn cần hỗ trợ.';
        } else {
          emptyTitleEl.textContent = 'Bạn chưa có phiếu hỗ trợ nào';
          emptyDescEl.textContent = 'Nếu gặp lỗi hoặc cần hỗ trợ, hãy gửi yêu cầu ở khung bên cạnh.';
        }
      }
      showListView('empty');
      refreshIcons(emptyEl);
      return;
    }

    listEl.innerHTML = state.items
      .map((t) => {
        const hasReply = Boolean((t.admin_reply || '').trim());
        const excerpt = (t.description || '').replace(/\s+/g, ' ').trim();
        return `
          <button type="button" class="sup-ticket-row" data-ticket-id="${Number(t.id)}">
            <div class="sup-ticket-row__main">
              <div class="sup-ticket-row__top">
                ${renderStatusBadge(t.status)}
                ${renderCategoryBadge(t.category)}
                ${hasReply ? '<span class="sup-badge sup-badge--replied"><i data-lucide="message-circle-check" aria-hidden="true"></i><span>Có phản hồi</span></span>' : ''}
                <span class="sup-ticket-row__time">${escapeHtml(formatVnDateTime(t.created_at))}</span>
              </div>
              <p class="sup-ticket-row__title">${escapeHtml(t.subject)}</p>
              <p class="sup-ticket-row__excerpt">${escapeHtml(excerpt)}</p>
            </div>
            <i class="sup-ticket-row__chev" data-lucide="chevron-right" aria-hidden="true"></i>
          </button>
        `;
      })
      .join('');

    showListView('list');

    if (paginationEl && pageInfoEl && prevPageBtn && nextPageBtn) {
      const total = Number(data.total) || state.items.length;
      paginationEl.hidden = state.totalPages <= 1;
      pageInfoEl.textContent = `Trang ${state.page} / ${state.totalPages} · ${total} phiếu`;
      prevPageBtn.disabled = state.page <= 1;
      nextPageBtn.disabled = state.page >= state.totalPages;
    }

    refreshIcons(listEl);
    checkNewRepliesForBell(state.items);
  }

  async function loadMyTickets() {
    showListView('loading');
    const qs = new URLSearchParams({
      page: String(state.page),
      limit: String(state.limit),
    });
    if (state.status) qs.set('status', state.status);

    try {
      const res = await fetch(`/api/support/tickets?${qs.toString()}`, {
        headers: { Accept: 'application/json' },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.message || 'Không thể tải danh sách phiếu hỗ trợ');
      }
      renderTickets(json.data || {});
    } catch (err) {
      if (errorTextEl) errorTextEl.textContent = err.message || 'Không thể tải danh sách phiếu hỗ trợ';
      showListView('error');
      refreshIcons(errorEl);
    }
  }

  // ---- Drawer detail ----
  function openDrawer(ticket) {
    if (!backdropEl || !ticket) return;
    state.lastFocusedEl = document.activeElement;

    if (drawerIdEl) drawerIdEl.textContent = `#${Number(ticket.id)}`;
    if (drawerBadgesEl) {
      drawerBadgesEl.innerHTML = `${renderStatusBadge(ticket.status)}${renderCategoryBadge(ticket.category)}`;
    }
    if (drawerTitleEl) drawerTitleEl.textContent = ticket.subject || '';
    if (drawerCreatedEl) drawerCreatedEl.textContent = formatVnDateTime(ticket.created_at);

    if (drawerResolvedWrapEl && drawerResolvedEl) {
      if (ticket.resolved_at) {
        drawerResolvedEl.textContent = formatVnDateTime(ticket.resolved_at);
        drawerResolvedWrapEl.hidden = false;
      } else {
        drawerResolvedWrapEl.hidden = true;
      }
    }

    // Escape tuyệt đối bằng textContent (chống XSS)
    if (drawerDescEl) drawerDescEl.textContent = ticket.description || '';

    if (drawerReplyBoxEl) {
      const reply = (ticket.admin_reply || '').trim();
      if (reply) {
        drawerReplyBoxEl.classList.remove('is-empty');
        drawerReplyBoxEl.textContent = reply;
      } else {
        drawerReplyBoxEl.classList.add('is-empty');
        drawerReplyBoxEl.textContent = 'Chưa có phản hồi. Đội ngũ hỗ trợ sẽ xem xét và trả lời sớm nhất.';
      }
    }

    backdropEl.hidden = false;
    document.body.style.overflow = 'hidden';
    refreshIcons(backdropEl);
    drawerCloseBtn?.focus();
  }

  function closeDrawer() {
    if (!backdropEl || backdropEl.hidden) return;
    backdropEl.hidden = true;
    document.body.style.overflow = '';
    if (state.lastFocusedEl && typeof state.lastFocusedEl.focus === 'function') {
      state.lastFocusedEl.focus();
    }
  }

  listEl?.addEventListener('click', async (e) => {
    const row = e.target.closest('.sup-ticket-row[data-ticket-id]');
    if (!row) return;
    const id = Number(row.dataset.ticketId);
    const localTicket = state.items.find((t) => Number(t.id) === id);
    if (localTicket) openDrawer(localTicket);

    // Fetch bản mới nhất từ server để đảm bảo không bị cũ
    try {
      const res = await fetch(`/api/support/tickets/${id}`, { headers: { Accept: 'application/json' } });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.data) {
        openDrawer(json.data);
      }
    } catch {
      // Giữ bản local đã mở
    }
  });

  drawerCloseBtn?.addEventListener('click', closeDrawer);
  backdropEl?.addEventListener('click', (e) => {
    if (e.target === backdropEl) closeDrawer();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && backdropEl && !backdropEl.hidden) {
      closeDrawer();
    }
  });

  // ---- Filter & Pagination events ----
  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextStatus = btn.dataset.status || '';
      if (state.status === nextStatus && state.page === 1) return;
      state.status = nextStatus;
      state.page = 1;
      filterBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      loadMyTickets();
    });
  });

  prevPageBtn?.addEventListener('click', () => {
    if (state.page > 1) {
      state.page -= 1;
      loadMyTickets();
    }
  });

  nextPageBtn?.addEventListener('click', () => {
    if (state.page < state.totalPages) {
      state.page += 1;
      loadMyTickets();
    }
  });

  refreshBtn?.addEventListener('click', () => loadMyTickets());
  retryBtn?.addEventListener('click', () => loadMyTickets());
  focusFormBtn?.addEventListener('click', () => {
    subjectEl?.focus();
    subjectEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  // ---- Submit new ticket ----
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.isSubmitting) return;

    showFormAlert('', '');
    if (!validateForm()) return;

    const category = form.querySelector('input[name="category"]:checked')?.value || 'OTHER';
    const subject = (subjectEl?.value || '').trim();
    const description = (descEl?.value || '').trim();

    state.isSubmitting = true;
    if (submitBtn) submitBtn.disabled = true;
    if (submitLabelEl) submitLabelEl.textContent = 'Đang gửi yêu cầu...';

    try {
      const res = await fetch('/api/support/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, subject, description }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const detailMsg = Array.isArray(json.errors) && json.errors.length ? json.errors[0] : json.message;
        throw new Error(detailMsg || 'Không thể gửi yêu cầu hỗ trợ');
      }

      form.reset();
      updateCounters();
      showFormAlert('success', 'Đã gửi yêu cầu thành công! Bạn có thể theo dõi tiến độ ở danh sách bên cạnh.');

      // Reset về tab Tất cả trang 1 để thấy ngay phiếu vừa tạo
      state.status = '';
      state.page = 1;
      filterBtns.forEach((b) => {
        const active = (b.dataset.status || '') === '';
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      await loadMyTickets();
    } catch (err) {
      showFormAlert('error', err.message || 'Có lỗi xảy ra, vui lòng thử lại.');
    } finally {
      state.isSubmitting = false;
      if (submitBtn) submitBtn.disabled = false;
      if (submitLabelEl) submitLabelEl.textContent = 'Gửi yêu cầu hỗ trợ';
    }
  });

  // Init
  updateCounters();
  loadMyTickets();
})();
