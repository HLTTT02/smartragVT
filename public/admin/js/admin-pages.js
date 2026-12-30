(function () {
  'use strict';

  const root = document.querySelector('[data-admin-page]');
  if (!root) return;

  const pageName = root.dataset.adminPage;
  const A = window.AdminUI;
  const M = window.MetricUI;
  const $ = (id) => document.getElementById(id);

  function renderPager(el, page, limit, total, onPage) {
    if (!el) return;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    el.innerHTML = `
      <span class="num-tabular">Trang <strong>${page}</strong> / ${totalPages} · Tổng ${M.formatNumber(total)} bản ghi</span>
      <div class="adm-pager__btns">
        <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-p="${page - 1}" ${page <= 1 ? 'disabled' : ''}>
          <i data-lucide="chevron-left" aria-hidden="true"></i><span>Trước</span>
        </button>
        <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-p="${page + 1}" ${page >= totalPages ? 'disabled' : ''}>
          <span>Sau</span><i data-lucide="chevron-right" aria-hidden="true"></i>
        </button>
      </div>
    `;
    el.querySelectorAll('button[data-p]').forEach((btn) => {
      btn.addEventListener('click', () => onPage(Number(btn.dataset.p)));
    });
    A.refreshIcons();
  }

  function renderSvgBarChart(container, points, { valueFn, labelFn, tooltipFn, color = '#5B47E0', emptyMsg }) {
    if (!container) return;
    if (!points || !points.length || !points.some((p) => valueFn(p) > 0)) {
      container.innerHTML = `<div class="adm-state-box"><i data-lucide="bar-chart-2" aria-hidden="true"></i><span>${A.escapeHtml(emptyMsg || 'Chưa có dữ liệu biểu đồ.')}</span></div>`;
      A.refreshIcons();
      return;
    }
    const visible = points.slice(-14);
    const W = 500;
    const H = 160;
    const padL = 44;
    const padR = 12;
    const padT = 12;
    const padB = 24;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;
    const maxVal = Math.max(1, ...visible.map((p) => valueFn(p)));
    const slotW = innerW / visible.length;
    const barW = Math.min(26, Math.max(8, slotW - 6));

    const grid = [0, 0.5, 1]
      .map((ratio) => {
        const y = padT + innerH * (1 - ratio);
        const val = Math.round(maxVal * ratio);
        return `
          <line class="adm-svg-grid" x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}"></line>
          <text class="adm-svg-lbl" x="${padL - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end">${M.formatNumber(val)}</text>
        `;
      })
      .join('');

    const bars = visible
      .map((p, idx) => {
        const val = valueFn(p);
        const h = Math.max(val > 0 ? 4 : 2, (val / maxVal) * innerH);
        const x = padL + idx * slotW + (slotW - barW) / 2;
        const y = padT + innerH - h;
        const tip = tooltipFn ? tooltipFn(p) : `${labelFn(p)}: ${M.formatNumber(val)}`;
        return `
          <g>
            <title>${A.escapeHtml(tip)}</title>
            <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${val > 0 ? color : 'var(--color-border)'}"></rect>
            <text class="adm-svg-lbl" x="${(x + barW / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${A.escapeHtml(labelFn(p))}</text>
          </g>
        `;
      })
      .join('');

    container.innerHTML = `<svg class="adm-svg-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Biểu đồ dữ liệu theo ngày">${grid}${bars}</svg>`;
  }

  /* ======================== 1. OVERVIEW (A2) ======================== */
  async function initOverview() {
    try {
      const { data } = await A.api('/api/admin/overview');

      M.setMetric($('ov-users-active'), data.users?.active ?? 0, { ariaLabel: `${data.users?.active || 0} học viên đang hoạt động` });
      $('ov-users-sub').textContent = `${M.formatNumber(data.users?.total || 0)} tổng · ${M.formatNumber(data.users?.locked || 0)} đang khóa`;

      M.setMetric($('ov-docs-failed'), data.documents?.failed ?? 0, {
        attention: (data.documents?.failed || 0) > 0,
        ariaLabel: `${data.documents?.failed || 0} tài liệu lỗi RAG`,
      });
      $('ov-docs-sub').textContent = `${M.formatNumber(data.documents?.indexed || 0)} đã index · ${M.formatNumber(data.documents?.active || 0)} hoạt động`;

      M.setMetric($('ov-ai-err-rate'), data.ai24h?.errorRate ?? 0, {
        unit: '%',
        decimals: 1,
        attention: (data.ai24h?.errorRate || 0) > 10,
        ariaLabel: `Tỷ lệ lỗi AI 24 giờ là ${data.ai24h?.errorRate || 0} phần trăm`,
      });
      $('ov-ai-sub').textContent = `${M.formatNumber(data.ai24h?.calls || 0)} lượt gọi · ${M.formatNumber(data.ai24h?.avgLatencyMs || 0)} ms TB`;

      M.setMetric($('ov-tickets-open'), data.tickets?.open ?? 0, {
        attention: (data.tickets?.open || 0) > 0,
        ariaLabel: `${data.tickets?.open || 0} phiếu hỗ trợ đang mở`,
      });
      $('ov-tickets-sub').textContent = `${M.formatNumber(data.tickets?.inProgress || 0)} đang xử lý · ${M.formatNumber(data.tickets?.total || 0)} tổng`;

      // Cần xử lý ngay — 1. Tài liệu FAILED mới nhất
      const failedEl = $('ov-failed-docs');
      if (!data.recentIssueDocs?.length) {
        failedEl.innerHTML = '<div class="adm-state-box"><i data-lucide="check-circle-2" aria-hidden="true"></i><span>Không có tài liệu lỗi (FAILED).</span></div>';
      } else {
        failedEl.innerHTML = data.recentIssueDocs
          .map(
            (d) => `
            <a class="adm-issue-item" href="/admin/documents?status=FAILED">
              <div class="adm-issue-item__main">
                <div class="adm-issue-item__title">#${d.id} · ${A.escapeHtml(d.title)}</div>
                <div class="adm-issue-item__sub">${A.escapeHtml(d.subject_name)} · ${A.escapeHtml(d.error_message || 'Lỗi trích xuất RAG')}</div>
              </div>
              <span class="adm-cell-sub num-tabular">${A.formatDateTime(d.created_at)}</span>
            </a>`
          )
          .join('');
      }

      // 2. Phiếu OPEN lâu nhất
      const tkEl = $('ov-open-tickets');
      if (!data.oldestOpenTickets?.length) {
        tkEl.innerHTML = '<div class="adm-state-box"><i data-lucide="check-circle-2" aria-hidden="true"></i><span>Không có phiếu hỗ trợ đang chờ mở.</span></div>';
      } else {
        tkEl.innerHTML = data.oldestOpenTickets
          .map(
            (t) => `
            <a class="adm-issue-item" href="/admin/tickets?status=OPEN">
              <div class="adm-issue-item__main">
                <div class="adm-issue-item__title">#${t.id} · ${A.escapeHtml(t.subject)}</div>
                <div class="adm-issue-item__sub">${A.escapeHtml(t.category)} · ${A.escapeHtml(t.user_email || 'Người dùng đã xóa')}</div>
              </div>
              <span class="adm-cell-sub num-tabular">${A.formatDateTime(t.created_at)}</span>
            </a>`
          )
          .join('');
      }

      // 3. Lỗi AI gần đây
      const aiEl = $('ov-ai-errors');
      if (!data.recentAiErrors?.length) {
        aiEl.innerHTML = '<div class="adm-state-box"><i data-lucide="check-circle-2" aria-hidden="true"></i><span>Không có lỗi gọi AI gần đây.</span></div>';
      } else {
        aiEl.innerHTML = data.recentAiErrors
          .map(
            (e) => `
            <a class="adm-issue-item" href="/admin/ai-logs?status=ERROR">
              <div class="adm-issue-item__main">
                <div class="adm-issue-item__title">${A.escapeHtml(e.action_type)} · ${A.escapeHtml(e.model_name)}</div>
                <div class="adm-issue-item__sub">${A.escapeHtml(e.error_message || 'Lỗi không xác định')}</div>
              </div>
              <span class="adm-cell-sub num-tabular">${A.formatDateTime(e.created_at)}</span>
            </a>`
          )
          .join('');
      }

      // Nhật ký gần đây
      const audTbody = $('ov-audit-tbody');
      if (!data.recentAudit?.length) {
        audTbody.innerHTML = A.renderTableEmpty(4, 'Chưa có hoạt động quản trị nào.');
      } else {
        audTbody.innerHTML = data.recentAudit
          .map((r) => {
            const actor = r.admin_name
              ? (r.admin_deleted_at ? 'Admin đã xóa' : `${r.admin_name} (@${r.admin_username})`)
              : r.admin_id
                ? 'Admin đã xóa'
                : (r.detail?.actor || 'Hệ thống');
            return `
              <tr>
                <td class="num-tabular">${A.formatDateTime(r.created_at)}</td>
                <td><span class="adm-badge adm-badge--violet">${A.escapeHtml(r.action)}</span></td>
                <td>${A.escapeHtml(r.target_type)} #${A.escapeHtml(r.target_id || '')}</td>
                <td>${A.escapeHtml(actor)}</td>
              </tr>`;
          })
          .join('');
      }
      A.refreshIcons();
    } catch (err) {
      $('ov-audit-tbody').innerHTML = A.renderTableError(4, err.message, initOverview);
      A.showToast(err.message, 'error');
    }
  }

  /* ======================== 2. DOCUMENTS & RAG (A3) ======================== */
  function initDocuments() {
    let page = 1;
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('status') && $('doc-status')) {
      $('doc-status').value = urlParams.get('status');
    }

    async function load() {
      const tbody = $('doc-tbody');
      tbody.innerHTML = A.renderTableSkeleton(8, 5);

      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
        includeDeleted: String(Boolean($('doc-include-deleted')?.checked)),
      });
      if ($('doc-q')?.value.trim()) params.set('q', $('doc-q').value.trim());
      if ($('doc-status')?.value) params.set('status', $('doc-status').value);
      if ($('doc-type')?.value) params.set('docType', $('doc-type').value);
      if ($('doc-from')?.value) params.set('fromDate', $('doc-from').value);
      if ($('doc-to')?.value) params.set('toDate', $('doc-to').value);

      try {
        const { data } = await A.api(`/api/admin/documents?${params}`);
        if (!data.items.length) {
          tbody.innerHTML = A.renderTableEmpty(8, 'Không tìm thấy tài liệu phù hợp với bộ lọc.');
        } else {
          tbody.innerHTML = data.items
            .map((d) => {
              const isDeleted = Boolean(d.deleted_at);
              const ownerLabel = d.user_name || d.user_email
                ? `<div>${A.escapeHtml(d.user_name || '')}</div><div class="adm-cell-sub">${A.escapeHtml(d.user_email || '')}</div>`
                : '<span class="adm-cell-sub">Người dùng đã xóa</span>';
              return `
                <tr class="${isDeleted ? 'adm-row-muted' : ''}">
                  <td class="num-tabular">#${d.id}</td>
                  <td>
                    <strong>${A.escapeHtml(d.title)}</strong> ${isDeleted ? '<span class="adm-badge adm-badge--danger">Thùng rác</span>' : ''}
                    <div class="adm-cell-sub">${A.escapeHtml(d.subject_name)}${d.chapter_title ? ' · ' + A.escapeHtml(d.chapter_title) : ''}</div>
                    ${d.error_message ? `<div class="adm-cell-err">Lỗi: ${A.escapeHtml(d.error_message.slice(0, 100))}</div>` : ''}
                  </td>
                  <td>${ownerLabel}</td>
                  <td><span class="adm-badge adm-badge--muted">${A.escapeHtml(d.doc_type)}</span></td>
                  <td>${A.statusBadge(d.processing_status)}</td>
                  <td class="num-tabular">${M.formatNumber(d.total_pages || 0)} trang · ${A.formatBytes(d.file_size_bytes)}</td>
                  <td class="num-tabular">${A.formatDateTime(d.created_at)}</td>
                  <td>
                    <div class="adm-actions">
                      <button type="button" class="adm-btn adm-btn--outline adm-btn--sm js-doc-view" data-id="${d.id}">Chi tiết</button>
                      ${
                        !isDeleted
                          ? `<button type="button" class="adm-btn adm-btn--soft adm-btn--sm js-doc-reindex" data-id="${d.id}" data-title="${A.escapeHtml(d.title)}">Re-index</button>
                             <button type="button" class="adm-btn adm-btn--danger adm-btn--sm js-doc-del" data-id="${d.id}" data-title="${A.escapeHtml(d.title)}">Xóa mềm</button>`
                          : `<button type="button" class="adm-btn adm-btn--emerald adm-btn--sm js-doc-restore" data-id="${d.id}" data-title="${A.escapeHtml(d.title)}">Khôi phục</button>`
                      }
                    </div>
                  </td>
                </tr>`;
            })
            .join('');
        }
        renderPager($('doc-pager'), data.page, data.limit, data.total, (p) => { page = p; load(); });
        A.refreshIcons();
      } catch (err) {
        tbody.innerHTML = A.renderTableError(8, err.message, load);
        A.showToast(err.message, 'error');
      }
    }

    $('doc-tbody')?.addEventListener('click', async (e) => {
      const viewBtn = e.target.closest('.js-doc-view');
      const reindexBtn = e.target.closest('.js-doc-reindex');
      const delBtn = e.target.closest('.js-doc-del');
      const resBtn = e.target.closest('.js-doc-restore');

      if (viewBtn) {
        try {
          const { data } = await A.api(`/api/admin/documents/${viewBtn.dataset.id}`);
          const errHtml = data.error_message
            ? `<div><strong style="font-size:12.5px;">Chi tiết lỗi trích xuất / RAG (error_message)</strong><div class="adm-code-box" style="margin-top:6px;">${A.escapeHtml(data.error_message)}</div></div>`
            : '<div class="adm-alert adm-alert--info"><i data-lucide="check-circle-2" aria-hidden="true"></i><span>Không có thông báo lỗi kỹ thuật cho tài liệu này.</span></div>';

          A.openDrawer({
            title: `Tài liệu #${data.id}: ${data.title}`,
            subtitle: `${data.subject_name}${data.chapter_title ? ' · ' + data.chapter_title : ''}`,
            bodyHtml: `
              <dl class="adm-dl">
                <div><dt>Học viên</dt><dd>${A.escapeHtml(data.user_email || data.user_name || 'Người dùng đã xóa')}</dd></div>
                <div><dt>Loại tệp</dt><dd>${A.escapeHtml(data.doc_type)}</dd></div>
                <div><dt>Trạng thái RAG</dt><dd>${A.statusBadge(data.processing_status)}</dd></div>
                <div><dt>Số trang / Chunks</dt><dd class="num-tabular">${M.formatNumber(data.total_pages || 0)} trang · ${M.formatNumber(data.chunk_count || 0)} chunks</dd></div>
                <div><dt>Dung lượng</dt><dd class="num-tabular">${A.formatBytes(data.file_size_bytes)}</dd></div>
                <div><dt>Ngày tải lên</dt><dd class="num-tabular">${A.formatDateTime(data.created_at)}</dd></div>
              </dl>
              ${errHtml}
              <div class="adm-alert adm-alert--info">
                <i data-lucide="shield" aria-hidden="true"></i>
                <span>Để bảo vệ quyền riêng tư học viên, cổng quản trị chỉ hiển thị siêu dữ liệu và thông báo lỗi kỹ thuật (không hiển thị nội dung văn bản hay bản tóm tắt).</span>
              </div>
            `,
          });
        } catch (err) {
          A.showToast(err.message, 'error');
        }
      } else if (reindexBtn) {
        const ok = await A.confirm({
          title: 'Xác nhận chạy lại lập chỉ mục (Re-index)',
          message: `Bạn muốn chạy lại pipeline tách đoạn và tạo vector embedding cho "${reindexBtn.dataset.title}"?`,
          warning: 'Các phân đoạn vector cũ của tài liệu này sẽ được tạo mới lại và thao tác sẽ ghi vào audit log.',
          confirmLabel: 'Chạy Re-index',
          tone: 'primary',
        });
        if (!ok) return;
        reindexBtn.disabled = true;
        try {
          await A.api(`/api/admin/documents/${reindexBtn.dataset.id}/reindex`, { method: 'POST' });
          A.showToast('Đã chạy lại lập chỉ mục RAG thành công', 'success');
          load();
        } catch (err) {
          A.showToast(err.message, 'error');
          reindexBtn.disabled = false;
        }
      } else if (delBtn) {
        const ok = await A.confirm({
          title: 'Xác nhận xóa mềm tài liệu',
          message: `Xóa mềm tài liệu "${delBtn.dataset.title}" (#${delBtn.dataset.id})?`,
          warning: 'Tài liệu sẽ bị ẩn khỏi thư viện học tập (đặt deleted_at) và có thể khôi phục từ thùng rác Admin.',
          confirmLabel: 'Xóa mềm',
          tone: 'danger',
        });
        if (!ok) return;
        try {
          await A.api(`/api/admin/documents/${delBtn.dataset.id}`, { method: 'DELETE' });
          A.showToast('Đã xóa mềm tài liệu & ghi audit log', 'success');
          load();
        } catch (err) {
          A.showToast(err.message, 'error');
        }
      } else if (resBtn) {
        const ok = await A.confirm({
          title: 'Khôi phục tài liệu',
          message: `Khôi phục tài liệu "${resBtn.dataset.title}" (#${resBtn.dataset.id}) khỏi thùng rác?`,
          confirmLabel: 'Khôi phục',
          tone: 'emerald',
        });
        if (!ok) return;
        try {
          await A.api(`/api/admin/documents/${resBtn.dataset.id}/restore`, { method: 'POST' });
          A.showToast('Đã khôi phục tài liệu thành công', 'success');
          load();
        } catch (err) {
          A.showToast(err.message, 'error');
        }
      }
    });

    $('doc-search-btn')?.addEventListener('click', () => { page = 1; load(); });
    $('doc-include-deleted')?.addEventListener('change', () => { page = 1; load(); });
    $('doc-q')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { page = 1; load(); } });
    load();
  }

  /* ======================== 3. AI LOGS (A4) ======================== */
  function initAiLogs() {
    let page = 1;
    let modelsLoaded = false;
    let cachedItems = [];
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('status') && $('ai-status')) {
      $('ai-status').value = urlParams.get('status');
    }

    async function load() {
      const tbody = $('ai-tbody');
      tbody.innerHTML = A.renderTableSkeleton(8, 6);

      const params = new URLSearchParams({ page: String(page), limit: '25' });
      if ($('ai-action')?.value) params.set('actionType', $('ai-action').value);
      if ($('ai-model')?.value) params.set('modelName', $('ai-model').value);
      if ($('ai-status')?.value) params.set('status', $('ai-status').value);
      if ($('ai-from')?.value) params.set('fromDate', $('ai-from').value);
      if ($('ai-to')?.value) params.set('toDate', $('ai-to').value);

      try {
        const { data } = await A.api(`/api/admin/ai-logs?${params}`);
        cachedItems = data.items || [];
        const s = data.summary || {};

        if (!modelsLoaded && $('ai-model') && Array.isArray(data.models)) {
          modelsLoaded = true;
          $('ai-model').innerHTML =
            '<option value="">Tất cả model</option>' +
            data.models.map((m) => `<option value="${A.escapeHtml(m)}">${A.escapeHtml(m)}</option>`).join('');
        }

        M.setMetric($('ai-total-calls'), s.totalCalls || 0);
        M.setMetric($('ai-tokens'), (s.totalInputTokens || 0) + (s.totalOutputTokens || 0));
        $('ai-tokens-sub').textContent = `${M.formatNumber(s.totalInputTokens || 0)} in · ${M.formatNumber(s.totalOutputTokens || 0)} out`;
        M.setMetric($('ai-latency'), s.avgLatencyMs || 0, { unit: 'ms' });
        $('ai-p95').textContent = `P95: ${M.formatNumber(s.p95LatencyMs || 0)} ms`;
        M.setMetric($('ai-error-rate'), s.errorRate || 0, { unit: '%', decimals: 1, attention: (s.errorRate || 0) > 10 });
        $('ai-error-cnt').textContent = `${M.formatNumber(s.errorCalls || 0)} lượt lỗi`;

        // Biểu đồ Token theo ngày (SVG thuần)
        renderSvgBarChart($('ai-daily-chart'), data.dailyTokens || [], {
          valueFn: (d) => (d.inputTokens || 0) + (d.outputTokens || 0),
          labelFn: (d) => d.date.slice(5).split('-').reverse().join('/'),
          tooltipFn: (d) => `${d.date}: ${M.formatNumber(d.inputTokens)} in + ${M.formatNumber(d.outputTokens)} out (${d.calls} lượt)`,
          color: '#0891B2',
          emptyMsg: 'Chưa có dữ liệu token trong khoảng thời gian đã chọn.',
        });

        // Tỷ lệ lỗi theo loại tác vụ
        const actBox = $('ai-action-chart');
        if (!data.byAction?.length) {
          actBox.innerHTML = '<div class="adm-state-box"><i data-lucide="activity" aria-hidden="true"></i><span>Chưa có dữ liệu phân loại tác vụ.</span></div>';
        } else {
          actBox.innerHTML = data.byAction
            .map((a) => {
              const rate = Math.min(100, Number(a.errorRate) || 0);
              const barColor = rate > 10 ? '#DC2626' : rate > 0 ? '#D97706' : '#059669';
              return `
                <div class="adm-bar-row">
                  <div class="adm-bar-row__head">
                    <span>${A.escapeHtml(a.action_type)} <small class="adm-cell-sub">(${M.formatNumber(a.calls)} lượt · ${M.formatNumber(a.avg_latency_ms)} ms)</small></span>
                    <span class="num-tabular">${rate}% lỗi (${M.formatNumber(a.errors)})</span>
                  </div>
                  <div class="adm-bar-row__track">
                    <div class="adm-bar-row__fill" style="width:${Math.max(rate > 0 ? 4 : 2, rate)}%;background:${barColor}"></div>
                  </div>
                </div>`;
            })
            .join('');
        }

        if (!cachedItems.length) {
          tbody.innerHTML = A.renderTableEmpty(8, 'Chưa có bản ghi gọi AI nào khớp bộ lọc.');
        } else {
          tbody.innerHTML = cachedItems
            .map((r) => {
              const caller = r.user_id && !r.user_deleted_at && (r.user_email || r.user_name)
                ? A.escapeHtml(r.user_email || r.user_name)
                : '<span class="adm-cell-sub">Người dùng đã xóa</span>';
              const errCell = r.error_message
                ? `<button type="button" class="adm-btn adm-btn--danger adm-btn--sm js-ai-err" data-id="${r.id}">Xem lỗi</button>`
                : '<span class="adm-cell-sub">—</span>';
              return `
                <tr>
                  <td class="num-tabular">${A.formatDateTime(r.created_at)}</td>
                  <td>${caller}</td>
                  <td><span class="adm-badge adm-badge--violet">${A.escapeHtml(r.action_type)}</span></td>
                  <td><code>${A.escapeHtml(r.model_name)}</code></td>
                  <td class="num-tabular">${M.formatNumber(r.input_tokens)} / ${M.formatNumber(r.output_tokens)}</td>
                  <td class="num-tabular">${M.formatNumber(r.latency_ms)} ms</td>
                  <td>${A.statusBadge(r.status)}</td>
                  <td>${errCell}</td>
                </tr>`;
            })
            .join('');
        }
        renderPager($('ai-pager'), data.page, data.limit, data.total, (p) => { page = p; load(); });
        A.refreshIcons();
      } catch (err) {
        tbody.innerHTML = A.renderTableError(8, err.message, load);
        A.showToast(err.message, 'error');
      }
    }

    $('ai-tbody')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.js-ai-err');
      if (!btn) return;
      const item = cachedItems.find((x) => String(x.id) === String(btn.dataset.id));
      if (!item) return;
      A.openDrawer({
        title: `Lỗi gọi AI #${item.id}`,
        subtitle: `${item.action_type} · ${item.model_name} · ${A.formatDateTime(item.created_at)}`,
        bodyHtml: `
          <dl class="adm-dl">
            <div><dt>Độ trễ</dt><dd class="num-tabular">${M.formatNumber(item.latency_ms)} ms</dd></div>
            <div><dt>Token (In / Out)</dt><dd class="num-tabular">${M.formatNumber(item.input_tokens)} / ${M.formatNumber(item.output_tokens)}</dd></div>
          </dl>
          <div>
            <strong style="font-size:12.5px;">Thông báo lỗi (error_message)</strong>
            <div class="adm-code-box" style="margin-top:6px;">${A.escapeHtml(item.error_message || '')}</div>
          </div>
        `,
      });
    });

    $('ai-filter-btn')?.addEventListener('click', () => { page = 1; load(); });
    load();
  }

  /* ======================== 4. ANALYTICS (A4) ======================== */
  function initAnalytics() {
    let days = 30;
    const ACT_META = {
      READ_DOC: { label: 'Đọc tài liệu', color: '#0284C7' },
      FLASHCARD: { label: 'Ôn Flashcard', color: '#DB2777' },
      QUIZ: { label: 'Làm bài kiểm tra', color: '#D97706' },
      AI_CHAT: { label: 'Hỏi đáp AI', color: '#0891B2' },
    };

    async function load() {
      try {
        const { data } = await A.api(`/api/admin/analytics?days=${days}`);
        const totalStudyMins = (data.activities || []).reduce((acc, a) => acc + (a.minutes || 0), 0);
        const totalSessions = (data.activities || []).reduce((acc, a) => acc + (a.sessions || 0), 0);

        M.setMetric($('ana-new-users'), data.totalNewUsers || 0);
        M.setMetric($('ana-study-mins'), totalStudyMins, { unit: 'phút' });
        $('ana-study-sessions').textContent = `${M.formatNumber(totalSessions)} phiên học`;
        M.setMetric($('ana-retention'), data.flashcards?.retentionRate, { unit: '%', emptyText: 'Chưa có' });
        $('ana-reviews').textContent = `${M.formatNumber(data.flashcards?.totalReviews || 0)} lượt ôn`;
        M.setMetric($('ana-quiz-avg'), data.quizzes?.avgScore, { unit: '%', emptyText: 'Chưa có' });
        $('ana-quiz-att').textContent = `${M.formatNumber(data.quizzes?.totalAttempts || 0)} lượt nộp bài`;

        // Biểu đồ tăng trưởng học viên mới
        renderSvgBarChart($('ana-growth-chart'), data.userGrowth || [], {
          valueFn: (d) => d.new_users || 0,
          labelFn: (d) => d.date.slice(5).split('-').reverse().join('/'),
          tooltipFn: (d) => `${d.date}: ${M.formatNumber(d.new_users)} học viên mới`,
          color: '#5B47E0',
          emptyMsg: 'Chưa có học viên đăng ký mới trong kỳ này.',
        });

        // Hoạt động học theo study_sessions
        const actEl = $('ana-activities');
        if (!data.activities?.length) {
          actEl.innerHTML = '<div class="adm-state-box"><i data-lucide="clock-3" aria-hidden="true"></i><span>Chưa có phiên học tập trong khoảng thời gian này.</span></div>';
        } else {
          const maxMin = Math.max(1, ...data.activities.map((a) => a.minutes || 0));
          actEl.innerHTML = data.activities
            .map((a) => {
              const meta = ACT_META[a.type] || { label: a.type, color: '#5B47E0' };
              const pct = Math.max(4, Math.round(((a.minutes || 0) / maxMin) * 100));
              return `
                <div class="adm-bar-row">
                  <div class="adm-bar-row__head">
                    <span>${meta.label} <small class="adm-cell-sub">(${M.formatNumber(a.sessions)} phiên)</small></span>
                    <span class="num-tabular">${M.formatNumber(a.minutes)} phút</span>
                  </div>
                  <div class="adm-bar-row__track">
                    <div class="adm-bar-row__fill" style="width:${pct}%;background:${meta.color}"></div>
                  </div>
                </div>`;
            })
            .join('');
        }

        // Flashcard SM-2 States
        const st = data.flashcards?.byState || { NEW: 0, LEARNING: 0, REVIEW: 0, MASTERED: 0 };
        const totalFc = Math.max(1, st.NEW + st.LEARNING + st.REVIEW + st.MASTERED);
        const fcRows = [
          { label: 'Mới (NEW)', cnt: st.NEW, color: '#0284C7' },
          { label: 'Đang học (LEARNING)', cnt: st.LEARNING, color: '#D97706' },
          { label: 'Đang ôn (REVIEW)', cnt: st.REVIEW, color: '#5B47E0' },
          { label: 'Đã thuộc (MASTERED)', cnt: st.MASTERED, color: '#059669' },
        ];
        $('ana-fc-states').innerHTML = fcRows
          .map((r) => {
            const pct = Math.round((r.cnt / totalFc) * 100);
            return `
              <div class="adm-bar-row">
                <div class="adm-bar-row__head">
                  <span>${r.label}</span>
                  <span class="num-tabular">${M.formatNumber(r.cnt)} thẻ (${pct}%)</span>
                </div>
                <div class="adm-bar-row__track">
                  <div class="adm-bar-row__fill" style="width:${Math.max(r.cnt > 0 ? 4 : 0, pct)}%;background:${r.color}"></div>
                </div>
              </div>`;
          })
          .join('');

        // Top chương hay sai
        const weakEl = $('ana-weak-tbody');
        weakEl.innerHTML = data.weakChapters?.length
          ? data.weakChapters
              .map(
                (w) => `
                <tr>
                  <td><strong>${A.escapeHtml(w.chapter_title)}</strong></td>
                  <td>${A.escapeHtml(w.subject_name)}</td>
                  <td class="num-tabular">${M.fractionHtml(w.quiz_wrong, w.quiz_total)}</td>
                  <td>${M.pctChipHtml(w.wrong_rate)}</td>
                </tr>`
              )
              .join('')
          : A.renderTableEmpty(4, 'Chưa ghi nhận chương kiến thức hay sai.');
        A.refreshIcons();
      } catch (err) {
        $('ana-weak-tbody').innerHTML = A.renderTableError(4, err.message, load);
        A.showToast(err.message, 'error');
      }
    }

    document.querySelectorAll('.js-ana-days').forEach((btn) => {
      btn.addEventListener('click', () => {
        days = Number(btn.dataset.days) || 30;
        document.querySelectorAll('.js-ana-days').forEach((b) => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        load();
      });
    });
    load();
  }

  /* ======================== 5. TICKETS (A5) ======================== */
  function initTickets() {
    let page = 1;
    let cachedItems = [];
    const CAT_LABELS = { BUG: 'Báo lỗi', AI_QUALITY: 'Chất lượng AI', ACCOUNT: 'Tài khoản', OTHER: 'Khác' };

    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('status') && $('tk-status')) {
      $('tk-status').value = urlParams.get('status');
    }

    function formatHandler(t) {
      if (!t.handled_by) return '<span class="adm-cell-sub">Chưa phân công</span>';
      if (t.handler_deleted_at || !t.handler_name) return '<span class="adm-cell-sub">Admin đã xóa</span>';
      return A.escapeHtml(t.handler_name);
    }

    async function load() {
      const tbody = $('tk-tbody');
      tbody.innerHTML = A.renderTableSkeleton(7, 5);

      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if ($('tk-q')?.value.trim()) params.set('q', $('tk-q').value.trim());
      if ($('tk-status')?.value) params.set('status', $('tk-status').value);
      if ($('tk-category')?.value) params.set('category', $('tk-category').value);
      if ($('tk-from')?.value) params.set('fromDate', $('tk-from').value);
      if ($('tk-to')?.value) params.set('toDate', $('tk-to').value);

      try {
        const { data } = await A.api(`/api/admin/tickets?${params}`);
        cachedItems = data.items || [];
        M.setMetric($('tk-open'), data.counts?.OPEN || 0, { attention: (data.counts?.OPEN || 0) > 0 });
        M.setMetric($('tk-progress'), data.counts?.IN_PROGRESS || 0);
        M.setMetric($('tk-resolved'), data.counts?.RESOLVED || 0);

        if (!cachedItems.length) {
          tbody.innerHTML = A.renderTableEmpty(7, 'Không có phiếu hỗ trợ nào khớp bộ lọc.');
        } else {
          tbody.innerHTML = cachedItems
            .map((t) => {
              const sender = t.user_id && !t.user_deleted_at && (t.user_email || t.user_name)
                ? A.escapeHtml(t.user_email || t.user_name)
                : 'Người dùng đã xóa';
              return `
                <tr>
                  <td class="num-tabular">#${t.id}</td>
                  <td>
                    <strong>${A.escapeHtml(t.subject)}</strong>
                    <div class="adm-cell-sub">${sender} · ${A.escapeHtml((t.description || '').slice(0, 80))}</div>
                  </td>
                  <td><span class="adm-badge adm-badge--muted">${A.escapeHtml(CAT_LABELS[t.category] || t.category)}</span></td>
                  <td>${A.statusBadge(t.status)}</td>
                  <td>${formatHandler(t)}</td>
                  <td class="num-tabular">${A.formatDateTime(t.created_at)}</td>
                  <td><button type="button" class="adm-btn adm-btn--soft adm-btn--sm js-tk-open" data-id="${t.id}">Xử lý</button></td>
                </tr>`;
            })
            .join('');
        }
        renderPager($('tk-pager'), data.page, data.limit, data.total, (p) => { page = p; load(); });
        A.refreshIcons();
      } catch (err) {
        tbody.innerHTML = A.renderTableError(7, err.message, load);
        A.showToast(err.message, 'error');
      }
    }

    $('tk-tbody')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.js-tk-open');
      if (!btn) return;
      const item = cachedItems.find((x) => String(x.id) === String(btn.dataset.id));
      if (!item) return;

      const senderText = item.user_id && !item.user_deleted_at && (item.user_email || item.user_name)
        ? `${item.user_name || ''} (${item.user_email || ''})`.trim()
        : 'Người dùng đã xóa';
      const handlerText = !item.handled_by
        ? 'Chưa phân công'
        : item.handler_deleted_at || !item.handler_name
          ? 'Admin đã xóa'
          : item.handler_name;

      A.openDrawer({
        title: `Phiếu #${item.id}: ${item.subject}`,
        subtitle: `${CAT_LABELS[item.category] || item.category} · Gửi lúc ${A.formatDateTime(item.created_at)}`,
        bodyHtml: `
          <dl class="adm-dl">
            <div><dt>Người gửi</dt><dd>${A.escapeHtml(senderText)}</dd></div>
            <div><dt>Người xử lý</dt><dd>${A.escapeHtml(handlerText)}</dd></div>
            <div><dt>Trạng thái hiện tại</dt><dd>${A.statusBadge(item.status)}</dd></div>
            <div><dt>Giải quyết lúc</dt><dd class="num-tabular">${item.resolved_at ? A.formatDateTime(item.resolved_at) : 'Chưa giải quyết'}</dd></div>
          </dl>
          <div>
            <strong style="font-size:12.5px;">Nội dung yêu cầu của học viên</strong>
            <div class="adm-code-box" style="margin-top:6px;">${A.escapeHtml(item.description || '')}</div>
          </div>
          <label class="adm-field">
            <span>Cập nhật trạng thái</span>
            <select id="tk-drawer-status" class="adm-select">
              <option value="OPEN" ${item.status === 'OPEN' ? 'selected' : ''}>Mới mở (OPEN)</option>
              <option value="IN_PROGRESS" ${item.status === 'IN_PROGRESS' ? 'selected' : ''}>Đang xử lý (IN_PROGRESS)</option>
              <option value="RESOLVED" ${item.status === 'RESOLVED' ? 'selected' : ''}>Đã giải quyết (RESOLVED)</option>
            </select>
          </label>
          <label class="adm-field">
            <span>Phản hồi của Đội ngũ hỗ trợ (admin_reply)</span>
            <textarea id="tk-drawer-reply" class="adm-textarea" rows="5" placeholder="Nhập phản hồi gửi học viên...">${A.escapeHtml(item.admin_reply || '')}</textarea>
          </label>
        `,
        footerHtml: `
          <button type="button" class="adm-btn adm-btn--outline" id="tk-drawer-cancel">Đóng</button>
          <button type="button" class="adm-btn adm-btn--primary" id="tk-drawer-save">
            <i data-lucide="save" aria-hidden="true"></i><span>Lưu &amp; Ghi nhật ký</span>
          </button>
        `,
      });

      $('tk-drawer-cancel')?.addEventListener('click', A.closeDrawer);
      $('tk-drawer-save')?.addEventListener('click', async () => {
        const saveBtn = $('tk-drawer-save');
        if (saveBtn) saveBtn.disabled = true;
        try {
          await A.api(`/api/admin/tickets/${item.id}`, {
            method: 'PATCH',
            body: JSON.stringify({
              status: $('tk-drawer-status').value,
              adminReply: $('tk-drawer-reply').value.trim(),
            }),
          });
          A.closeDrawer();
          A.showToast('Đã cập nhật phiếu hỗ trợ & ghi audit log', 'success');
          load();
        } catch (err) {
          A.showToast(err.message, 'error');
          if (saveBtn) saveBtn.disabled = false;
        }
      });
    });

    $('tk-filter-btn')?.addEventListener('click', () => { page = 1; load(); });
    $('tk-q')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { page = 1; load(); } });
    load();
  }

  /* ======================== 6. USERS (A6) ======================== */
  function initUsers() {
    let page = 1;
    let deletedMode = 'exclude';
    let pwTargetId = null;

    async function load() {
      const tbody = $('usr-tbody');
      tbody.innerHTML = A.renderTableSkeleton(7, 5);

      const params = new URLSearchParams({ page: String(page), limit: '20', deleted: deletedMode });
      if ($('usr-q')?.value.trim()) params.set('q', $('usr-q').value.trim());
      if ($('usr-status')?.value && deletedMode !== 'only') params.set('status', $('usr-status').value);

      try {
        const { data } = await A.api(`/api/admin/users?${params}`);
        if (data.summary) {
          M.setMetric($('usr-stat-total'), data.summary.total_users || 0);
          M.setMetric($('usr-stat-active'), data.summary.active_users || 0);
          M.setMetric($('usr-stat-locked'), data.summary.locked_users || 0, { attention: (data.summary.locked_users || 0) > 0 });
          M.setMetric($('usr-stat-deleted'), data.summary.deleted_users || 0);
        }

        if (!data.items.length) {
          tbody.innerHTML = A.renderTableEmpty(
            7,
            deletedMode === 'only' ? 'Không có tài khoản học viên nào đã xóa mềm.' : 'Không có tài khoản học viên nào phù hợp.'
          );
        } else {
          tbody.innerHTML = data.items
            .map((u) => {
              const isDeleted = Boolean(u.deleted_at);
              const isLocked = u.status === 'LOCKED';
              const statusHtml = isDeleted
                ? '<span class="adm-badge adm-badge--danger"><i data-lucide="trash-2" aria-hidden="true"></i><span>Đã xóa mềm</span></span>'
                : A.statusBadge(u.status);
              const actionsHtml = isDeleted
                ? `<span class="adm-cell-sub num-tabular">Xóa lúc ${A.formatDateTime(u.deleted_at)}</span>`
                : `
                  <div class="adm-actions">
                    <button type="button" class="adm-btn adm-btn--outline adm-btn--sm js-usr-pw" data-id="${u.id}" data-name="${A.escapeHtml(u.display_name)}">Đổi MK</button>
                    <button type="button" class="adm-btn ${isLocked ? 'adm-btn--emerald' : 'adm-btn--danger'} adm-btn--sm js-usr-toggle" data-id="${u.id}" data-email="${A.escapeHtml(u.email)}" data-next="${isLocked ? 'ACTIVE' : 'LOCKED'}">${isLocked ? 'Mở khóa' : 'Khóa'}</button>
                    <button type="button" class="adm-btn adm-btn--danger adm-btn--sm js-usr-del" data-id="${u.id}" data-email="${A.escapeHtml(u.email)}">Xóa mềm</button>
                  </div>`;

              return `
                <tr class="${isDeleted ? 'adm-row-muted' : ''}">
                  <td class="num-tabular">#${u.id}</td>
                  <td>
                    <strong>${A.escapeHtml(u.display_name)}</strong>
                    <div class="adm-cell-sub">${A.escapeHtml(u.email)}${u.phone ? ' · ' + A.escapeHtml(u.phone) : ''}</div>
                  </td>
                  <td>
                    <div>${A.escapeHtml(u.current_semester || 'Chưa cập nhật')}</div>
                    <div class="adm-cell-sub">${A.escapeHtml(u.account_type || 'Tài khoản cá nhân')}</div>
                  </td>
                  <td>${statusHtml}</td>
                  <td class="num-tabular">${u.last_login_at ? A.formatDateTime(u.last_login_at) : '<span class="adm-cell-sub">Chưa đăng nhập</span>'}</td>
                  <td class="num-tabular">${A.formatDateTime(u.created_at)}</td>
                  <td>${actionsHtml}</td>
                </tr>`;
            })
            .join('');
        }
        renderPager($('usr-pager'), data.page, data.limit, data.total, (p) => { page = p; load(); });
        A.refreshIcons();
      } catch (err) {
        tbody.innerHTML = A.renderTableError(7, err.message, load);
        A.showToast(err.message, 'error');
      }
    }

    document.querySelectorAll('.js-usr-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        deletedMode = tab.dataset.deleted || 'exclude';
        page = 1;
        document.querySelectorAll('.js-usr-tab').forEach((t) => {
          const active = t === tab;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        if ($('usr-status')) $('usr-status').disabled = deletedMode === 'only';
        load();
      });
    });

    $('usr-tbody')?.addEventListener('click', async (e) => {
      const toggleBtn = e.target.closest('.js-usr-toggle');
      const pwBtn = e.target.closest('.js-usr-pw');
      const delBtn = e.target.closest('.js-usr-del');

      if (toggleBtn) {
        const locking = toggleBtn.dataset.next === 'LOCKED';
        const ok = await A.confirm({
          title: locking ? 'Khóa tài khoản học viên' : 'Mở khóa tài khoản học viên',
          message: `${locking ? 'Khóa' : 'Mở khóa'} tài khoản "${toggleBtn.dataset.email}"?`,
          warning: locking
            ? 'Học viên sẽ bị chặn đăng nhập và không thể truy cập API học tập cho tới khi được mở khóa.'
            : 'Học viên sẽ có thể đăng nhập lại ngay lập tức.',
          confirmLabel: locking ? 'Xác nhận khóa' : 'Mở khóa',
          tone: locking ? 'danger' : 'emerald',
        });
        if (!ok) return;
        try {
          await A.api(`/api/admin/users/${toggleBtn.dataset.id}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ status: toggleBtn.dataset.next }),
          });
          A.showToast('Đã cập nhật trạng thái tài khoản học viên', 'success');
          load();
        } catch (err) {
          A.showToast(err.message, 'error');
        }
      } else if (pwBtn) {
        pwTargetId = pwBtn.dataset.id;
        $('usr-pw-title').textContent = `Đặt lại mật khẩu: ${pwBtn.dataset.name}`;
        $('usr-pw-input').value = '';
        $('usr-pw-modal').hidden = false;
        $('usr-pw-input')?.focus();
      } else if (delBtn) {
        const ok = await A.confirm({
          title: 'Xác nhận xóa mềm học viên',
          message: `Bạn có chắc muốn xóa mềm tài khoản "${delBtn.dataset.email}"?`,
          warning: 'Tài khoản sẽ chuyển sang danh sách "Đã xóa mềm" (đặt deleted_at) và không thể đăng nhập nữa.',
          confirmLabel: 'Xóa mềm tài khoản',
          tone: 'danger',
        });
        if (!ok) return;
        try {
          await A.api(`/api/admin/users/${delBtn.dataset.id}`, { method: 'DELETE' });
          A.showToast('Đã xóa mềm tài khoản học viên', 'success');
          load();
        } catch (err) {
          A.showToast(err.message, 'error');
        }
      }
    });

    [$('usr-pw-close'), $('usr-pw-cancel')].forEach((b) =>
      b?.addEventListener('click', () => { $('usr-pw-modal').hidden = true; })
    );
    $('usr-pw-submit')?.addEventListener('click', async () => {
      if (!pwTargetId) return;
      try {
        await A.api(`/api/admin/users/${pwTargetId}/password`, {
          method: 'PATCH',
          body: JSON.stringify({ newPassword: $('usr-pw-input').value }),
        });
        $('usr-pw-modal').hidden = true;
        A.showToast('Đã đặt lại mật khẩu học viên', 'success');
      } catch (err) {
        A.showToast(err.message, 'error');
      }
    });

    $('usr-filter-btn')?.addEventListener('click', () => { page = 1; load(); });
    $('usr-q')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { page = 1; load(); } });
    load();
  }

  /* ======================== 7. ADMINS (A6) ======================== */
  function initAdmins() {
    let page = 1;
    let pwTargetId = null;
    const currentAdminId = Number(root.dataset.currentAdminId || 0);

    async function load() {
      const tbody = $('adm-tbody');
      tbody.innerHTML = A.renderTableSkeleton(6, 4);

      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if ($('adm-q')?.value.trim()) params.set('q', $('adm-q').value.trim());
      if ($('adm-status')?.value) params.set('status', $('adm-status').value);

      try {
        const { data } = await A.api(`/api/admin/admins?${params}`);
        const activeCount = Number(data.activeCount || 0);

        if (!data.items.length) {
          tbody.innerHTML = A.renderTableEmpty(6, 'Không có tài khoản quản trị nào phù hợp.');
        } else {
          tbody.innerHTML = data.items
            .map((u) => {
              const isSelf = Number(u.id) === currentAdminId;
              const isLocked = u.status === 'LOCKED';
              const isLastActive = !isLocked && activeCount <= 1;
              const mustChangePill = u.must_change_password
                ? '<span class="adm-badge adm-badge--warn"><i data-lucide="alert-triangle" aria-hidden="true"></i><span>Chưa đổi MK lần đầu</span></span>'
                : '';
              const lockDisabled = isSelf || isLastActive;
              const lockTitle = isSelf
                ? 'Không thể tự khóa chính mình'
                : isLastActive
                  ? 'Không thể khóa Admin hoạt động cuối cùng'
                  : '';

              return `
                <tr>
                  <td class="num-tabular">#${u.id}</td>
                  <td>
                    <strong>${A.escapeHtml(u.username)}</strong> ${isSelf ? '<span class="adm-badge adm-badge--violet">Bạn</span>' : ''}
                    <div class="adm-cell-sub">${A.escapeHtml(u.full_name)}</div>
                  </td>
                  <td>
                    <div>${A.escapeHtml(u.email)}</div>
                    <div class="adm-cell-sub">${A.escapeHtml(u.department || 'Quản trị hệ thống')}</div>
                  </td>
                  <td>
                    <div style="display:flex;gap:5px;flex-wrap:wrap;">
                      ${A.statusBadge(u.status)}
                      ${mustChangePill}
                    </div>
                  </td>
                  <td class="num-tabular">${u.last_login_at ? A.formatDateTime(u.last_login_at) : '<span class="adm-cell-sub">Chưa đăng nhập</span>'}</td>
                  <td>
                    <div class="adm-actions">
                      <button type="button" class="adm-btn adm-btn--outline adm-btn--sm js-adm-pw" data-id="${u.id}" data-user="${A.escapeHtml(u.username)}">Đổi MK</button>
                      <button type="button" class="adm-btn ${isLocked ? 'adm-btn--emerald' : 'adm-btn--danger'} adm-btn--sm js-adm-toggle" data-id="${u.id}" data-user="${A.escapeHtml(u.username)}" data-next="${isLocked ? 'ACTIVE' : 'LOCKED'}" ${lockDisabled ? 'disabled' : ''} title="${A.escapeHtml(lockTitle)}">${isLocked ? 'Mở khóa' : 'Khóa'}</button>
                    </div>
                  </td>
                </tr>`;
            })
            .join('');
        }
        renderPager($('adm-pager'), data.page, data.limit, data.total, (p) => { page = p; load(); });
        A.refreshIcons();
      } catch (err) {
        tbody.innerHTML = A.renderTableError(6, err.message, load);
        A.showToast(err.message, 'error');
      }
    }

    $('adm-tbody')?.addEventListener('click', async (e) => {
      const toggleBtn = e.target.closest('.js-adm-toggle');
      const pwBtn = e.target.closest('.js-adm-pw');
      if (toggleBtn && !toggleBtn.disabled) {
        const locking = toggleBtn.dataset.next === 'LOCKED';
        const ok = await A.confirm({
          title: locking ? 'Khóa tài khoản Quản trị viên' : 'Mở khóa Quản trị viên',
          message: `Bạn có chắc muốn ${locking ? 'khóa' : 'mở khóa'} tài khoản "@${toggleBtn.dataset.user}"?`,
          warning: locking
            ? 'Tài khoản này sẽ lập tức mất quyền truy cập toàn bộ cổng Admin và API quản trị.'
            : 'Tài khoản này sẽ có thể đăng nhập lại cổng Admin.',
          confirmLabel: locking ? 'Xác nhận khóa' : 'Mở khóa',
          tone: locking ? 'danger' : 'emerald',
        });
        if (!ok) return;
        try {
          await A.api(`/api/admin/admins/${toggleBtn.dataset.id}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ status: toggleBtn.dataset.next }),
          });
          A.showToast('Đã cập nhật trạng thái quản trị viên', 'success');
          load();
        } catch (err) {
          A.showToast(err.message, 'error');
        }
      } else if (pwBtn) {
        pwTargetId = pwBtn.dataset.id;
        $('adm-pw-title').textContent = `Đặt lại mật khẩu: @${pwBtn.dataset.user}`;
        $('adm-pw-input').value = '';
        $('adm-pw-modal').hidden = false;
        $('adm-pw-input')?.focus();
      }
    });

    $('adm-open-create')?.addEventListener('click', () => {
      $('adm-create-form')?.reset();
      $('adm-create-modal').hidden = false;
      $('new-adm-username')?.focus();
    });
    [$('adm-create-close'), $('adm-create-cancel')].forEach((b) =>
      b?.addEventListener('click', () => { $('adm-create-modal').hidden = true; })
    );
    [$('adm-pw-close'), $('adm-pw-cancel')].forEach((b) =>
      b?.addEventListener('click', () => { $('adm-pw-modal').hidden = true; })
    );

    $('adm-create-submit')?.addEventListener('click', async () => {
      try {
        await A.api('/api/admin/admins', {
          method: 'POST',
          body: JSON.stringify({
            username: $('new-adm-username').value.trim(),
            fullName: $('new-adm-fullname').value.trim(),
            department: $('new-adm-dept')?.value.trim() || 'Quản trị hệ thống',
            email: $('new-adm-email').value.trim(),
            password: $('new-adm-password').value,
          }),
        });
        $('adm-create-modal').hidden = true;
        A.showToast('Đã tạo tài khoản quản trị mới (bắt buộc đổi MK lần đầu)', 'success');
        load();
      } catch (err) {
        A.showToast(err.message, 'error');
      }
    });

    $('adm-pw-submit')?.addEventListener('click', async () => {
      if (!pwTargetId) return;
      try {
        await A.api(`/api/admin/admins/${pwTargetId}/password`, {
          method: 'PATCH',
          body: JSON.stringify({ newPassword: $('adm-pw-input').value }),
        });
        $('adm-pw-modal').hidden = true;
        A.showToast('Đã đặt lại mật khẩu thành công', 'success');
        load();
      } catch (err) {
        A.showToast(err.message, 'error');
      }
    });

    $('adm-filter-btn')?.addEventListener('click', () => { page = 1; load(); });
    load();
  }

  /* ======================== 8. SYSTEM CONFIGS (A7) ======================== */
  function initConfigs() {
    const dirtyMap = new Map();
    const origMap = new Map();
    const saveBtn = $('cfg-save-btn');
    const resetBtn = $('cfg-reset-dirty');
    const warnBox = $('cfg-reindex-warning');

    const GROUPS = [
      {
        title: 'Tệp tải lên & Lưu giữ dữ liệu',
        icon: 'hard-drive',
        keys: ['max_file_size_mb', 'max_docs_per_user', 'ai_usage_retention_days'],
      },
      {
        title: 'Pipeline RAG & Vector Embedding',
        icon: 'database',
        keys: ['rag_chunk_size', 'rag_chunk_overlap', 'rag_top_k', 'rag_max_context_chars', 'rag_embedding_dimensions'],
      },
      {
        title: 'Mô hình AI & Tham số Flashcard SM-2',
        icon: 'cpu',
        keys: [
          'default_llm_model',
          'rag_embedding_model',
          'flashcard_daily_new_limit',
          'flashcard_daily_review_limit',
          'flashcard_daily_goal',
          'flashcard_leech_threshold',
          'flashcard_mastered_interval_days',
        ],
      },
    ];
    const NUMERIC_KEYS = new Set([
      'max_file_size_mb', 'max_docs_per_user', 'ai_usage_retention_days',
      'rag_chunk_size', 'rag_chunk_overlap', 'rag_top_k', 'rag_max_context_chars',
      'rag_embedding_dimensions', 'flashcard_daily_new_limit', 'flashcard_daily_review_limit',
      'flashcard_daily_goal', 'flashcard_leech_threshold', 'flashcard_mastered_interval_days',
    ]);
    const REINDEX_KEYS = new Set(['rag_embedding_model', 'rag_chunk_size', 'rag_chunk_overlap']);

    function updateButtons() {
      const hasDirty = dirtyMap.size > 0;
      if (saveBtn) saveBtn.disabled = !hasDirty;
      if (resetBtn) resetBtn.disabled = !hasDirty;
      if (warnBox) {
        warnBox.hidden = ![...dirtyMap.keys()].some((k) => REINDEX_KEYS.has(k));
      }
    }

    async function load() {
      const groupsEl = $('cfg-groups');
      groupsEl.innerHTML = '<div class="adm-skeleton-bar"></div>';
      try {
        const { data } = await A.api('/api/admin/configs');
        const sec = data.secretsStatus || {};
        $('cfg-secrets-box').innerHTML = `
          <div class="adm-kpi"><div class="metric"><span class="metric__value" style="font-size:15px;">${A.escapeHtml((sec.aiProvider || '').toUpperCase())}</span><span class="metric__label">AI Provider</span></div></div>
          <div class="adm-kpi"><div class="metric"><span class="metric__value" style="font-size:15px;"><code>${A.escapeHtml(sec.geminiApiKey)}</code></span><span class="metric__label">GEMINI_API_KEY</span></div></div>
          <div class="adm-kpi"><div class="metric"><span class="metric__value" style="font-size:15px;"><code>${A.escapeHtml(sec.openaiApiKey)}</code></span><span class="metric__label">OPENAI_API_KEY</span></div></div>
          <div class="adm-kpi"><div class="metric"><span class="metric__value" style="font-size:15px;">${sec.cloudinaryConfigured ? 'Đã kết nối' : 'Chưa cấu hình'}</span><span class="metric__label">Cloudinary</span></div></div>
        `;

        const byKey = Object.fromEntries((data.configs || []).map((c) => [c.key, c]));
        origMap.clear();
        dirtyMap.clear();
        (data.configs || []).forEach((c) => origMap.set(c.key, String(c.value)));

        groupsEl.innerHTML = GROUPS.map((g) => {
          const rows = g.keys
            .filter((k) => byKey[k])
            .map((k) => {
              const c = byKey[k];
              const isLockedDim = k === 'rag_embedding_dimensions';
              const isNum = NUMERIC_KEYS.has(k);
              const editorName = c.updated_by
                ? (c.updated_by_deleted_at || !c.updated_by_name ? 'Admin đã xóa' : c.updated_by_name)
                : 'Hệ thống mặc định';
              const lockNote = isLockedDim
                ? '<div class="adm-cell-err">Khóa cố định 768 — phải khớp cột <code>document_chunks.embedding vector(768)</code>.</div>'
                : '';

              return `
                <div class="adm-cfg-row">
                  <div>
                    <code><strong>${A.escapeHtml(c.key)}</strong></code>
                    <div class="adm-cell-sub">${A.escapeHtml(c.description || '')}</div>
                    ${lockNote}
                  </div>
                  <div>
                    <input
                      class="adm-input js-cfg-input"
                      type="${isNum ? 'number' : 'text'}"
                      data-key="${A.escapeHtml(c.key)}"
                      value="${A.escapeHtml(c.value)}"
                      ${isLockedDim ? 'readonly aria-readonly="true"' : ''}
                      style="width:100%;"
                    >
                  </div>
                  <div class="adm-cell-sub">
                    <div>Sửa gần nhất: <strong>${A.escapeHtml(editorName)}</strong></div>
                    <div class="num-tabular">${A.formatDateTime(c.updated_at)}</div>
                  </div>
                </div>`;
            })
            .join('');

          return `
            <div class="adm-card" style="padding:12px 14px;">
              <h3 class="adm-card__title"><i data-lucide="${g.icon}" aria-hidden="true"></i><span>${g.title}</span></h3>
              <div class="adm-cfg-grid">${rows}</div>
            </div>`;
        }).join('');

        groupsEl.querySelectorAll('.js-cfg-input:not([readonly])').forEach((inp) => {
          inp.addEventListener('input', () => {
            const key = inp.dataset.key;
            const val = inp.value.trim();
            if (val !== origMap.get(key)) dirtyMap.set(key, val);
            else dirtyMap.delete(key);
            updateButtons();
          });
        });

        updateButtons();
        A.refreshIcons();
      } catch (err) {
        groupsEl.innerHTML = `<div class="adm-state-box adm-state-box--err"><span>${A.escapeHtml(err.message)}</span></div>`;
        A.showToast(err.message, 'error');
      }
    }

    resetBtn?.addEventListener('click', load);

    saveBtn?.addEventListener('click', async () => {
      if (!dirtyMap.size) return;

      // Kiểm tra nhanh overlap < chunk_size ngay trên client trước khi mở diff
      const nextChunk = Number(dirtyMap.get('rag_chunk_size') ?? origMap.get('rag_chunk_size') ?? 800);
      const nextOverlap = Number(dirtyMap.get('rag_chunk_overlap') ?? origMap.get('rag_chunk_overlap') ?? 100);
      if (nextOverlap >= nextChunk) {
        A.showToast(`rag_chunk_overlap (${nextOverlap}) phải nhỏ hơn rag_chunk_size (${nextChunk})`, 'error');
        return;
      }

      const diffRows = [...dirtyMap.entries()]
        .map(
          ([k, nextVal]) =>
            `<tr><td><code>${A.escapeHtml(k)}</code></td><td class="num-tabular">${A.escapeHtml(origMap.get(k) || '')}</td><td class="num-tabular"><strong>${A.escapeHtml(nextVal)}</strong></td></tr>`
        )
        .join('');

      const hasReindexImpact = [...dirtyMap.keys()].some((k) => REINDEX_KEYS.has(k));
      const ok = await A.confirm({
        title: 'Xem trước thay đổi cấu hình',
        message: `Bạn sắp cập nhật ${dirtyMap.size} tham số hệ thống (sẽ lưu vết vào admin_audit_logs):`,
        extraHtml: `<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th>Khóa</th><th>Giá trị cũ</th><th>Giá trị mới</th></tr></thead><tbody>${diffRows}</tbody></table></div>`,
        warning: hasReindexImpact
          ? 'Thay đổi mô hình embedding hoặc tham số chunk: các tài liệu đã lập chỉ mục trước đó có thể cần re-index.'
          : '',
        confirmLabel: 'Xác nhận lưu cấu hình',
        tone: 'primary',
      });
      if (!ok) return;

      const payload = {};
      dirtyMap.forEach((v, k) => {
        payload[k] = NUMERIC_KEYS.has(k) ? Number(v) : v;
      });

      try {
        const res = await A.api('/api/admin/configs', {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        A.showToast(res.message || 'Đã lưu cấu hình hệ thống', 'success');
        if (res.data?.warnings?.length) {
          setTimeout(() => A.showToast(res.data.warnings[0], 'info'), 900);
        }
        load();
      } catch (err) {
        A.showToast(err.message, 'error');
      }
    });

    load();
  }

  /* ======================== 9. AUDIT LOGS (A7) ======================== */
  function initAuditLogs() {
    let page = 1;
    let adminsLoaded = false;
    let cachedItems = [];

    async function load() {
      const tbody = $('aud-tbody');
      tbody.innerHTML = A.renderTableSkeleton(5, 6);

      const params = new URLSearchParams({ page: String(page), limit: '25' });
      if ($('aud-admin')?.value) params.set('adminId', $('aud-admin').value);
      if ($('aud-action')?.value) params.set('action', $('aud-action').value);
      if ($('aud-target')?.value) params.set('targetType', $('aud-target').value);
      if ($('aud-from')?.value) params.set('fromDate', $('aud-from').value);
      if ($('aud-to')?.value) params.set('toDate', $('aud-to').value);

      try {
        const { data } = await A.api(`/api/admin/audit-logs?${params}`);
        cachedItems = data.items || [];

        if (!adminsLoaded && $('aud-admin') && Array.isArray(data.admins)) {
          adminsLoaded = true;
          $('aud-admin').innerHTML =
            '<option value="">Tất cả quản trị viên</option>' +
            data.admins.map((a) => `<option value="${a.id}">${A.escapeHtml(a.full_name)} (@${A.escapeHtml(a.username)})</option>`).join('');
        }

        if (!cachedItems.length) {
          tbody.innerHTML = A.renderTableEmpty(5, 'Chưa có bản ghi nhật ký nào khớp bộ lọc.');
        } else {
          tbody.innerHTML = cachedItems
            .map((r) => {
              const actor = r.admin_name && !r.admin_deleted_at
                ? `${A.escapeHtml(r.admin_name)} <span class="adm-cell-sub">@${A.escapeHtml(r.admin_username || '')}</span>`
                : '<span class="adm-cell-sub">Admin đã xóa</span>';
              const safeJson = JSON.stringify(A.redactJson(r.detail || {}));
              return `
                <tr>
                  <td class="num-tabular">${A.formatDateTime(r.created_at)}</td>
                  <td>${actor}</td>
                  <td><span class="adm-badge adm-badge--violet">${A.escapeHtml(r.action)}</span></td>
                  <td>${A.escapeHtml(r.target_type)} #${A.escapeHtml(r.target_id || '')}</td>
                  <td>
                    <div style="display:flex;align-items:center;gap:8px;justify-content:space-between;">
                      <code style="font-size:11.5px;max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${A.escapeHtml(safeJson)}</code>
                      <button type="button" class="adm-btn adm-btn--outline adm-btn--sm js-aud-view" data-id="${r.id}">Xem JSON</button>
                    </div>
                  </td>
                </tr>`;
            })
            .join('');
        }
        renderPager($('aud-pager'), data.page, data.limit, data.total, (p) => { page = p; load(); });
        A.refreshIcons();
      } catch (err) {
        tbody.innerHTML = A.renderTableError(5, err.message, load);
        A.showToast(err.message, 'error');
      }
    }

    $('aud-tbody')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.js-aud-view');
      if (!btn) return;
      const item = cachedItems.find((x) => String(x.id) === String(btn.dataset.id));
      if (!item) return;

      const actorText = item.admin_name && !item.admin_deleted_at
        ? `${item.admin_name} (@${item.admin_username})`
        : 'Admin đã xóa';
      const prettyJson = JSON.stringify(A.redactJson(item.detail || {}), null, 2);

      A.openDrawer({
        title: `Nhật ký kiểm toán #${item.id}`,
        subtitle: `${item.action} · ${A.formatDateTime(item.created_at)}`,
        bodyHtml: `
          <dl class="adm-dl">
            <div><dt>Quản trị viên</dt><dd>${A.escapeHtml(actorText)}</dd></div>
            <div><dt>Đối tượng</dt><dd>${A.escapeHtml(item.target_type)} #${A.escapeHtml(item.target_id || '—')}</dd></div>
          </dl>
          <div>
            <strong style="font-size:12.5px;">Chi tiết JSON (đã che các trường nhạy cảm)</strong>
            <div class="adm-code-box" style="margin-top:6px;">${A.escapeHtml(prettyJson)}</div>
          </div>
        `,
      });
    });

    $('aud-filter-btn')?.addEventListener('click', () => { page = 1; load(); });
    load();
  }

  const runners = {
    overview: initOverview,
    documents: initDocuments,
    'ai-logs': initAiLogs,
    analytics: initAnalytics,
    tickets: initTickets,
    users: initUsers,
    admins: initAdmins,
    configs: initConfigs,
    'audit-logs': initAuditLogs,
  };
  if (runners[pageName]) runners[pageName]();
})();
