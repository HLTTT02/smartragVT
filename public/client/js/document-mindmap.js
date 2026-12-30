(function () {
  const page = document.getElementById('document-mindmap-page');
  if (!page) return;

  const docId = page.dataset.documentId || '';
  const subjectId = page.dataset.subjectId || '';
  const generateBtn = document.getElementById('generate-mindmap-btn');
  const generateLabel = document.getElementById('generate-mindmap-label');
  const feedbackEl = document.getElementById('mindmap-feedback');
  const emptyEl = document.getElementById('mindmap-empty');
  const viewportEl = document.getElementById('mindmap-viewport');
  const canvasEl = document.getElementById('mindmap-canvas');
  const zoomControls = document.getElementById('mm-zoom-controls');
  const zoomLabel = document.getElementById('mm-zoom-label');
  const zoomInBtn = document.getElementById('mm-zoom-in');
  const zoomOutBtn = document.getElementById('mm-zoom-out');
  const toggleAllBtn = document.getElementById('mm-toggle-all');

  const detailTitle = document.getElementById('mm-detail-title');
  const detailDesc = document.getElementById('mm-detail-desc');
  const detailActions = document.getElementById('mm-detail-actions');
  const detailPageLink = document.getElementById('mm-detail-page-link');
  const detailPageText = document.getElementById('mm-detail-page-text');
  const createFcBtn = document.getElementById('mm-create-fc-btn');
  const metaTimeEl = document.getElementById('mm-meta-time');

  let currentMap = null;
  let selectedNode = null;
  let zoom = 1;
  let allCollapsed = false;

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

  function applyZoom() {
    if (canvasEl) canvasEl.style.transform = `scale(${zoom})`;
    if (zoomLabel) zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
  }

  function selectNode(nodeData, btnEl) {
    selectedNode = nodeData;
    canvasEl?.querySelectorAll('.is-selected').forEach((el) => el.classList.remove('is-selected'));
    if (btnEl) btnEl.classList.add('is-selected');

    if (detailTitle) detailTitle.textContent = nodeData.title || '';
    if (detailDesc) detailDesc.textContent = nodeData.desc || 'Không có mô tả chi tiết cho nút này.';
    if (detailActions) detailActions.hidden = false;

    if (detailPageLink && detailPageText) {
      if (nodeData.sourcePage && docId) {
        detailPageLink.hidden = false;
        detailPageLink.href = `/documents/${encodeURIComponent(docId)}/read?page=${nodeData.sourcePage}`;
        detailPageText.textContent = `Mở Trang ${nodeData.sourcePage}`;
      } else {
        detailPageLink.hidden = true;
      }
    }
  }

  function renderMindmap(mindmap, generatedAt) {
    currentMap = mindmap;
    if (!mindmap || !Array.isArray(mindmap.branches) || !mindmap.branches.length) {
      if (emptyEl) emptyEl.hidden = false;
      if (viewportEl) viewportEl.hidden = true;
      if (zoomControls) zoomControls.hidden = true;
      return;
    }

    if (emptyEl) emptyEl.hidden = true;
    if (viewportEl) viewportEl.hidden = false;
    if (zoomControls) zoomControls.hidden = false;
    if (generateLabel) generateLabel.textContent = 'Tạo lại sơ đồ';
    if (metaTimeEl && generatedAt) {
      metaTimeEl.textContent = `Cập nhật: ${new Date(generatedAt).toLocaleString('vi-VN')}`;
    }

    const branchesHtml = mindmap.branches
      .map((b) => {
        const childrenHtml = (b.children || [])
          .map(
            (c) => `
            <button type="button" class="dmm-child" data-node-kind="child" data-branch-id="${escapeHtml(b.id)}" data-child-id="${escapeHtml(c.id)}">
              <span class="dmm-child__title">${escapeHtml(c.title)}</span>
              ${c.detail ? `<span class="dmm-child__detail">${escapeHtml(c.detail)}</span>` : ''}
            </button>
          `
          )
          .join('');
        return `
          <div class="dmm-branch dmm-branch--${escapeHtml(b.color || 'violet')}" data-branch-wrap="${escapeHtml(b.id)}">
            <div class="dmm-branch__head">
              <button type="button" class="dmm-branch__btn" data-node-kind="branch" data-branch-id="${escapeHtml(b.id)}">${escapeHtml(b.title)}</button>
              <button type="button" class="dmm-branch__toggle" data-toggle-branch="${escapeHtml(b.id)}" title="Thu gọn / Mở rộng">
                <span class="material-symbols-outlined" aria-hidden="true">expand_less</span>
              </button>
            </div>
            <div class="dmm-children">${childrenHtml}</div>
          </div>
        `;
      })
      .join('');

    canvasEl.innerHTML = `
      <div class="dmm-root" role="button" tabindex="0" data-node-kind="root">
        <div class="dmm-root__title">${escapeHtml(mindmap.rootTitle)}</div>
        ${mindmap.rootSummary ? `<div class="dmm-root__sub">${escapeHtml(mindmap.rootSummary)}</div>` : ''}
      </div>
      <div class="dmm-branches">${branchesHtml}</div>
    `;
    zoom = 1;
    applyZoom();
  }

  canvasEl?.addEventListener('click', (e) => {
    const toggleBtn = e.target.closest('[data-toggle-branch]');
    if (toggleBtn) {
      const wrap = canvasEl.querySelector(`[data-branch-wrap="${toggleBtn.dataset.toggleBranch}"]`);
      if (wrap) {
        const collapsed = wrap.classList.toggle('is-collapsed');
        const icon = toggleBtn.querySelector('.material-symbols-outlined');
        if (icon) icon.textContent = collapsed ? 'expand_more' : 'expand_less';
      }
      return;
    }

    const nodeEl = e.target.closest('[data-node-kind]');
    if (!nodeEl || !currentMap) return;
    const kind = nodeEl.dataset.nodeKind;

    if (kind === 'root') {
      selectNode(
        { title: currentMap.rootTitle, desc: currentMap.rootSummary, sourcePage: 1 },
        nodeEl
      );
      return;
    }

    const branch = (currentMap.branches || []).find((b) => b.id === nodeEl.dataset.branchId);
    if (!branch) return;

    if (kind === 'branch') {
      selectNode(
        { title: branch.title, desc: branch.summary, sourcePage: branch.sourcePage },
        nodeEl
      );
    } else if (kind === 'child') {
      const child = (branch.children || []).find((c) => c.id === nodeEl.dataset.childId);
      if (child) {
        selectNode(
          { title: child.title, desc: child.detail || branch.summary, sourcePage: child.sourcePage },
          nodeEl
        );
      }
    }
  });

  zoomInBtn?.addEventListener('click', () => {
    zoom = Math.min(1.4, Number((zoom + 0.1).toFixed(2)));
    applyZoom();
  });

  zoomOutBtn?.addEventListener('click', () => {
    zoom = Math.max(0.7, Number((zoom - 0.1).toFixed(2)));
    applyZoom();
  });

  toggleAllBtn?.addEventListener('click', () => {
    allCollapsed = !allCollapsed;
    canvasEl?.querySelectorAll('.dmm-branch').forEach((wrap) => {
      wrap.classList.toggle('is-collapsed', allCollapsed);
      const icon = wrap.querySelector('.dmm-branch__toggle .material-symbols-outlined');
      if (icon) icon.textContent = allCollapsed ? 'expand_more' : 'expand_less';
    });
  });

  createFcBtn?.addEventListener('click', async () => {
    if (!selectedNode || (!docId && !subjectId)) return;
    createFcBtn.disabled = true;
    try {
      const res = await fetch('/api/flashcards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: docId ? Number(docId) : null,
          subjectId: subjectId ? Number(subjectId) : null,
          front: selectedNode.title,
          back: selectedNode.desc || selectedNode.title,
          sourcePage: selectedNode.sourcePage || null,
          tags: ['mindmap'],
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || 'Không thể lưu Flashcard');
      showFeedback(`Đã lưu nhánh "${selectedNode.title}" thành Flashcard mới!`);
    } catch (err) {
      showFeedback(err.message || 'Lỗi khi lưu Flashcard', true);
    } finally {
      createFcBtn.disabled = false;
    }
  });

  generateBtn?.addEventListener('click', async () => {
    if (!docId) return;
    const depth = Number(document.querySelector('input[name="mindmap-depth"]:checked')?.value || 3);
    generateBtn.disabled = true;
    if (generateLabel) generateLabel.textContent = 'AI đang vẽ sơ đồ...';
    showFeedback('AI đang phân tích cấu trúc tài liệu thành bản đồ tư duy. Vui lòng đợi vài giây...');

    try {
      const res = await fetch(`/api/study-tools/mindmap/${encodeURIComponent(docId)}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ depth, maxBranches: 5 }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.message || 'Không thể tạo bản đồ tư duy');
      renderMindmap(json.data?.mindmap, json.data?.generatedAt);
      showFeedback('Đã tạo Bản đồ tư duy thành công!');
    } catch (err) {
      showFeedback(err.message || 'Có lỗi xảy ra khi tạo bản đồ tư duy', true);
    } finally {
      generateBtn.disabled = false;
      if (generateLabel) generateLabel.textContent = currentMap ? 'Tạo lại sơ đồ' : 'Tạo bản đồ tư duy AI';
    }
  });

  try {
    const raw = document.getElementById('initial-mindmap-data')?.textContent;
    const initData = raw ? JSON.parse(raw) : null;
    if (initData?.mindmap) {
      renderMindmap(initData.mindmap, initData.generatedAt);
    }
  } catch {}
})();
