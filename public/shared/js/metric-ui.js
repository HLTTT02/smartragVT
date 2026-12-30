(function (global) {
  'use strict';

  const reducedMotionQuery =
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  function prefersReducedMotion() {
    return Boolean(reducedMotionQuery && reducedMotionQuery.matches);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /**
   * Định dạng số chuẩn Việt Nam: 1234 -> "1.234", 8.5 -> "8,5"
   */
  function formatNumber(value, decimals) {
    const num = Number(value);
    if (!Number.isFinite(num)) return '0';
    const maxFrac = typeof decimals === 'number' ? decimals : Number.isInteger(num) ? 0 : 1;
    return new Intl.NumberFormat('vi-VN', {
      maximumFractionDigits: maxFrac,
      minimumFractionDigits: 0,
    }).format(num);
  }

  /**
   * Phân bậc màu chip %: 0% | 1-39% | 40-79% | 80-100%
   */
  function pctTier(pct) {
    const n = Number(pct) || 0;
    if (n <= 0) return 'zero';
    if (n < 40) return 'low';
    if (n < 80) return 'mid';
    return 'high';
  }

  function pctTierClass(pct) {
    return `pct-chip--${pctTier(pct)}`;
  }

  function pctChipHtml(pct, extraClass) {
    const safePct = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    const cls = ['pct-chip', pctTierClass(safePct), extraClass || ''].filter(Boolean).join(' ');
    return `<span class="${cls}" aria-label="${safePct} phần trăm">${formatNumber(safePct)}<span class="pct-chip__sym">%</span></span>`;
  }

  function applyPctChip(el, pct) {
    if (!el) return;
    const safePct = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    el.classList.add('pct-chip');
    el.classList.remove('pct-chip--zero', 'pct-chip--low', 'pct-chip--mid', 'pct-chip--high');
    el.classList.add(pctTierClass(safePct));
    el.innerHTML = `${formatNumber(safePct)}<span class="pct-chip__sym">%</span>`;
    el.setAttribute('aria-label', `${safePct} phần trăm`);
  }

  /**
   * Dạng phân số: số hiện tại màu chính, "/mẫu" nhỏ & nhạt
   */
  function fractionHtml(current, total, unit) {
    const cur = formatNumber(current);
    const tot = formatNumber(total);
    const suffix = unit ? ` ${escapeHtml(unit)}` : '';
    return `<span class="metric__num">${cur}</span><span class="metric__denom">/${tot}</span>${suffix}`;
  }

  /**
   * Bọc số nằm trong câu để nổi bật
   */
  function inlineNumHtml(value, tone, unit) {
    const cls = `inline-num inline-num--${tone || 'violet'}`;
    const unitHtml = unit ? `<span class="metric__unit">${escapeHtml(unit)}</span>` : '';
    return `<span class="${cls}">${formatNumber(value)}${unitHtml}</span>`;
  }

  /**
   * Thanh tiến độ: 0% vẫn giữ vạch tối thiểu để dễ nhận biết
   */
  function applyProgressBar(el, pct) {
    if (!el) return;
    const safePct = Math.max(0, Math.min(100, Number(pct) || 0));
    el.classList.add('metric-bar-fill');
    el.classList.toggle('is-zero', safePct <= 0);
    el.style.width = `${safePct}%`;
  }

  /**
   * Hiệu ứng đếm số tăng dần (count-up), chạy 1 lần, tối đa 550ms
   */
  function countUp(numEl, target, opts) {
    const options = opts || {};
    const decimals = typeof options.decimals === 'number' ? options.decimals : Number.isInteger(target) ? 0 : 1;
    const duration = Math.min(600, Math.max(200, options.duration || 520));

    if (!numEl || prefersReducedMotion() || target <= 0) {
      if (numEl) numEl.textContent = formatNumber(target, decimals);
      return;
    }

    const startTime = performance.now();
    function tick(now) {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = target * eased;
      numEl.textContent = formatNumber(progress < 1 ? (decimals ? Number(current.toFixed(decimals)) : Math.round(current)) : target, decimals);
      if (progress < 1) {
        requestAnimationFrame(tick);
      }
    }
    requestAnimationFrame(tick);
  }

  /**
   * Render giá trị chỉ số vào phần tử .metric__value
   * - Tự xử lý trạng thái rỗng (null -> "Chưa có"), trạng thái 0 (is-zero),
   *   đơn vị tách riêng (.metric__unit), icon streak (metric-icon--inactive),
   *   aria-label và count-up 1 lần.
   */
  function setMetric(valueEl, rawValue, opts) {
    if (!valueEl) return;
    const options = opts || {};
    const container = options.container || valueEl.closest('.metric');
    const iconEl = options.iconEl || null;
    const unit = options.unit || '';
    const emptyText = options.emptyText || 'Chưa có';
    const isEmpty = rawValue === null || rawValue === undefined || rawValue === '' || Number.isNaN(Number(rawValue));

    if (isEmpty) {
      if (container) {
        container.classList.add('is-empty');
        container.classList.remove('is-zero', 'is-attention', 'is-done');
      }
      valueEl.textContent = emptyText;
      if (options.ariaLabel) valueEl.setAttribute('aria-label', options.ariaLabel);
      return;
    }

    const num = Number(rawValue);
    const decimals = typeof options.decimals === 'number' ? options.decimals : Number.isInteger(num) ? 0 : 1;

    if (container) {
      container.classList.remove('is-empty');
      container.classList.toggle('is-zero', options.zeroAsInactive !== false && num === 0);
      if (typeof options.attention === 'boolean') {
        container.classList.toggle('is-attention', options.attention);
      }
      if (typeof options.done === 'boolean') {
        container.classList.toggle('is-done', options.done);
      }
    }

    if (iconEl) {
      iconEl.classList.toggle('metric-icon--inactive', num === 0);
    }

    const unitHtml = unit ? `<span class="metric__unit">${escapeHtml(unit)}</span>` : '';
    valueEl.innerHTML = `<span class="metric__num">${formatNumber(num, decimals)}</span>${unitHtml}`;

    if (options.ariaLabel) {
      valueEl.setAttribute('aria-label', options.ariaLabel);
    }

    const shouldAnimate = options.animate !== false && !valueEl.dataset.metricAnimated && num > 0;
    if (shouldAnimate) {
      valueEl.dataset.metricAnimated = '1';
      const numSpan = valueEl.querySelector('.metric__num');
      countUp(numSpan, num, { decimals, duration: options.duration });
    }
  }

  /**
   * Tự động định dạng các phần tử tĩnh có data-metric-auto trên SSR
   */
  function initAutoMetrics() {
    document.querySelectorAll('[data-pct-chip]').forEach((el) => {
      applyPctChip(el, Number(el.dataset.pctChip));
    });
    document.querySelectorAll('[data-metric-bar]').forEach((el) => {
      applyProgressBar(el, Number(el.dataset.metricBar));
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAutoMetrics);
  } else {
    initAutoMetrics();
  }

  global.MetricUI = {
    formatNumber,
    pctTier,
    pctTierClass,
    pctChipHtml,
    applyPctChip,
    fractionHtml,
    inlineNumHtml,
    applyProgressBar,
    countUp,
    setMetric,
  };
})(window);
