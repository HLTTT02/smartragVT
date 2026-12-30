(function (global) {
  'use strict';

  const THEME_KEY = 'smartrag_admin_theme';
  const SENSITIVE_KEY_RE = /(password|passwd|secret|token|otp|apikey|api_key|authorization|hash)/i;

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatNumber(n) {
    const num = Number(n);
    if (!Number.isFinite(num)) return '0';
    return num.toLocaleString('vi-VN');
  }

  function formatDateTime(iso) {
    if (!iso) return 'Chưa có';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Chưa có';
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

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return '0 KB';
    if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
    return `${(n / 1024).toFixed(1)} KB`;
  }

  function getCookie(name) {
    const parts = (`; ${document.cookie}`).split(`; ${name}=`);
    if (parts.length === 2) return decodeURIComponent(parts.pop().split(';').shift() || '');
    return '';
  }

  function refreshIcons() {
    if (global.lucide && typeof global.lucide.createIcons === 'function') {
      global.lucide.createIcons();
    }
  }

  let toastTimer = null;
  function showToast(message, type) {
    const el = document.getElementById('adm-toast');
    if (!el) return;
    el.textContent = message;
    el.className = 'adm-toast' + (type ? ` is-${type}` : '');
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 3800);
  }

  async function api(url, opts = {}) {
    const method = String(opts.method || 'GET').toUpperCase();
    const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
      const csrf = getCookie('admin_csrf');
      if (csrf) headers['X-CSRF-Token'] = csrf;
    }

    const res = await fetch(url, { ...opts, method, headers });
    const json = await res.json().catch(() => ({}));

    if (res.status === 401 && !url.includes('/auth/login')) {
      window.location.href = '/admin/login';
      throw new Error(json.message || 'Phiên đăng nhập đã hết hạn');
    }
    if (res.status === 403 && String(json.message || '').includes('đổi mật khẩu lần đầu')) {
      window.location.href = '/admin/change-password';
      throw new Error(json.message);
    }
    if (!res.ok) {
      const detail = Array.isArray(json.errors) && json.errors.length ? json.errors[0] : json.message;
      throw new Error(detail || `HTTP ${res.status}`);
    }
    return json;
  }

  /**
   * Badge chuẩn: luôn gồm chấm/icon Lucide + nhãn chữ (không chỉ dựa vào màu).
   */
  function statusBadge(status) {
    const map = {
      INDEXED: ['adm-badge--success', 'check-circle-2', 'Đã lập chỉ mục'],
      PROCESSING: ['adm-badge--info', 'loader', 'Đang xử lý'],
      PENDING: ['adm-badge--warn', 'clock', 'Đang chờ'],
      FAILED: ['adm-badge--danger', 'x-circle', 'Lỗi RAG'],
      SUCCESS: ['adm-badge--success', 'check-circle-2', 'Thành công'],
      ERROR: ['adm-badge--danger', 'alert-octagon', 'Lỗi'],
      OPEN: ['adm-badge--warn', 'circle-dot', 'Mới mở'],
      IN_PROGRESS: ['adm-badge--info', 'loader', 'Đang xử lý'],
      RESOLVED: ['adm-badge--success', 'check-circle-2', 'Đã giải quyết'],
      ACTIVE: ['adm-badge--success', 'check-circle-2', 'Hoạt động'],
      LOCKED: ['adm-badge--danger', 'lock', 'Đang khóa'],
    };
    const [cls, icon, label] = map[status] || ['adm-badge--muted', 'tag', status || '—'];
    return `<span class="adm-badge ${cls}"><i data-lucide="${icon}" aria-hidden="true"></i><span>${escapeHtml(label)}</span></span>`;
  }

  function redactJson(val, depth = 0) {
    if (depth > 6 || val === null || val === undefined) return val;
    if (Array.isArray(val)) return val.map((item) => redactJson(item, depth + 1));
    if (typeof val === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(val)) {
        out[k] = SENSITIVE_KEY_RE.test(k) ? '[ĐÃ CHE BẢO MẬT]' : redactJson(v, depth + 1);
      }
      return out;
    }
    return val;
  }

  function renderTableSkeleton(colspan, rows = 5) {
    return Array.from({ length: rows })
      .map(
        () =>
          `<tr><td colspan="${colspan}"><div class="adm-skeleton-bar" style="width:${68 + Math.floor(Math.random() * 26)}%"></div></td></tr>`
      )
      .join('');
  }

  function renderTableEmpty(colspan, message = 'Không có dữ liệu phù hợp.') {
    return `<tr><td colspan="${colspan}"><div class="adm-state-box"><i data-lucide="inbox" aria-hidden="true"></i><span>${escapeHtml(message)}</span></div></td></tr>`;
  }

  function renderTableError(colspan, message, onRetry) {
    const btnId = `adm-retry-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setTimeout(() => {
      const btn = document.getElementById(btnId);
      if (btn && typeof onRetry === 'function') btn.addEventListener('click', onRetry);
    }, 0);
    return `<tr><td colspan="${colspan}"><div class="adm-state-box adm-state-box--err"><i data-lucide="alert-circle" aria-hidden="true"></i><span>${escapeHtml(message || 'Không thể tải dữ liệu.')}</span><button id="${btnId}" type="button" class="adm-btn adm-btn--outline adm-btn--sm"><i data-lucide="rotate-cw" aria-hidden="true"></i><span>Thử lại</span></button></div></td></tr>`;
  }

  /* ---- Shared Slide-Over Drawer ---- */
  let lastDrawerFocus = null;
  function openDrawer({ title = 'Chi tiết', subtitle = '', bodyHtml = '', footerHtml = '' } = {}) {
    const backdrop = document.getElementById('adm-drawer-backdrop');
    const titleEl = document.getElementById('adm-drawer-title');
    const subEl = document.getElementById('adm-drawer-sub');
    const bodyEl = document.getElementById('adm-drawer-body');
    const footEl = document.getElementById('adm-drawer-foot');
    if (!backdrop || !bodyEl) return;

    lastDrawerFocus = document.activeElement;
    if (titleEl) titleEl.textContent = title;
    if (subEl) {
      subEl.textContent = subtitle || '';
      subEl.hidden = !subtitle;
    }
    bodyEl.innerHTML = bodyHtml;
    if (footEl) {
      footEl.innerHTML = footerHtml || '';
      footEl.hidden = !footerHtml;
    }
    backdrop.hidden = false;
    document.body.style.overflow = 'hidden';
    refreshIcons();
    document.getElementById('adm-drawer-close')?.focus();
  }

  function closeDrawer() {
    const backdrop = document.getElementById('adm-drawer-backdrop');
    if (!backdrop || backdrop.hidden) return;
    backdrop.hidden = true;
    document.body.style.overflow = '';
    if (lastDrawerFocus && typeof lastDrawerFocus.focus === 'function') lastDrawerFocus.focus();
  }

  /* ---- Shared Confirm Modal ---- */
  let confirmResolver = null;
  function confirm({
    title = 'Xác nhận thao tác',
    message = '',
    warning = '',
    extraHtml = '',
    confirmLabel = 'Xác nhận',
    tone = 'danger',
  } = {}) {
    const backdrop = document.getElementById('adm-confirm-backdrop');
    const titleEl = document.getElementById('adm-confirm-title');
    const iconWrap = document.getElementById('adm-confirm-icon');
    const msgEl = document.getElementById('adm-confirm-message');
    const extraEl = document.getElementById('adm-confirm-extra');
    const warnEl = document.getElementById('adm-confirm-warning');
    const okBtn = document.getElementById('adm-confirm-ok');

    if (!backdrop || !okBtn) return Promise.resolve(false);

    if (titleEl) titleEl.textContent = title;
    if (msgEl) msgEl.textContent = message;
    if (iconWrap) {
      iconWrap.className = `adm-modal__icon adm-modal__icon--${tone === 'primary' ? 'primary' : tone === 'warn' ? 'warn' : 'danger'}`;
    }
    if (extraEl) {
      extraEl.innerHTML = extraHtml || '';
      extraEl.hidden = !extraHtml;
    }
    if (warnEl) {
      warnEl.innerHTML = warning ? `<i data-lucide="alert-triangle" aria-hidden="true"></i><span>${escapeHtml(warning)}</span>` : '';
      warnEl.hidden = !warning;
    }
    okBtn.textContent = confirmLabel;
    okBtn.className = `adm-btn ${tone === 'primary' ? 'adm-btn--primary' : tone === 'emerald' ? 'adm-btn--emerald' : 'adm-btn--danger'}`;

    backdrop.hidden = false;
    refreshIcons();
    okBtn.focus();

    return new Promise((resolve) => {
      confirmResolver = resolve;
    });
  }

  function finishConfirm(result) {
    const backdrop = document.getElementById('adm-confirm-backdrop');
    if (backdrop) backdrop.hidden = true;
    if (confirmResolver) {
      const fn = confirmResolver;
      confirmResolver = null;
      fn(Boolean(result));
    }
  }

  /* ---- Theme Switcher & Mobile Sidebar Drawer ---- */
  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    try {
      localStorage.setItem(THEME_KEY, t);
    } catch {}
    const btn = document.getElementById('adm-theme-btn');
    if (btn) {
      btn.innerHTML = `<i data-lucide="${t === 'dark' ? 'sun' : 'moon'}" aria-hidden="true"></i>`;
      btn.setAttribute('aria-label', t === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối');
      refreshIcons();
    }
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    applyTheme(current === 'dark' ? 'light' : 'dark');
  }

  function setSidebarOpen(open) {
    const sb = document.getElementById('adm-sidebar');
    const bd = document.getElementById('adm-sidebar-backdrop');
    const menuBtn = document.getElementById('adm-menu-btn');
    if (!sb) return;
    sb.classList.toggle('is-open', open);
    if (bd) bd.hidden = !open;
    if (menuBtn) menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  document.addEventListener('DOMContentLoaded', () => {
    const savedTheme = (() => {
      try {
        return localStorage.getItem(THEME_KEY) || 'light';
      } catch {
        return 'light';
      }
    })();
    applyTheme(savedTheme);
    refreshIcons();

    document.getElementById('adm-theme-btn')?.addEventListener('click', toggleTheme);
    document.getElementById('adm-menu-btn')?.addEventListener('click', () => setSidebarOpen(true));
    document.getElementById('adm-sidebar-close')?.addEventListener('click', () => setSidebarOpen(false));
    document.getElementById('adm-sidebar-backdrop')?.addEventListener('click', () => setSidebarOpen(false));

    document.getElementById('adm-drawer-close')?.addEventListener('click', closeDrawer);
    document.getElementById('adm-drawer-backdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'adm-drawer-backdrop') closeDrawer();
    });

    document.getElementById('adm-confirm-ok')?.addEventListener('click', () => finishConfirm(true));
    document.getElementById('adm-confirm-cancel')?.addEventListener('click', () => finishConfirm(false));
    document.getElementById('adm-confirm-close')?.addEventListener('click', () => finishConfirm(false));
    document.getElementById('adm-confirm-backdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'adm-confirm-backdrop') finishConfirm(false);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        finishConfirm(false);
        closeDrawer();
        setSidebarOpen(false);
      }
    });

    document.getElementById('adm-logout-btn')?.addEventListener('click', async () => {
      try {
        await api('/api/admin/auth/logout', { method: 'POST' });
      } catch {}
      window.location.href = '/admin/login';
    });
  });

  global.AdminUI = {
    escapeHtml,
    formatNumber,
    formatDateTime,
    formatBytes,
    refreshIcons,
    showToast,
    api,
    statusBadge,
    redactJson,
    renderTableSkeleton,
    renderTableEmpty,
    renderTableError,
    openDrawer,
    closeDrawer,
    confirm,
    toggleTheme,
  };
})(window);
