(function () {
  const TEXT_COLORS = [
    { name: 'Đen', hex: '#1F1D36' },
    { name: 'Đỏ', hex: '#DC2626' },
    { name: 'Cam', hex: '#EA580C' },
    { name: 'Vàng', hex: '#CA8A04' },
    { name: 'Xanh lá', hex: '#16A34A' },
    { name: 'Xanh ngọc', hex: '#0D9488' },
    { name: 'Xanh dương', hex: '#2563EB' },
    { name: 'Tím', hex: '#7C3AED' },
    { name: 'Hồng', hex: '#DB2777' },
    { name: 'Xám', hex: '#6B7280' },
  ];

  let docId = null;
  let items = [];
  let activeId = null;
  let movingState = null; // { item, root, layerEl } khi user bật chế độ di chuyển tự do (ấn Enter để dừng)
  const saveTimers = new Map();

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function syncTextareaHeight(textarea, item) {
    if (!textarea) return;
    if (item && item.height) {
      textarea.style.height = `${Math.max(32, item.height)}px`;
    } else {
      textarea.style.height = 'auto';
      textarea.style.height = `${Math.max(32, textarea.scrollHeight)}px`;
    }
  }

  async function persistItem(item, immediate = false) {
    if (!docId || !item) return;
    const key = String(item.id);
    if (saveTimers.has(key)) {
      clearTimeout(saveTimers.get(key));
      saveTimers.delete(key);
    }

    const runSave = async () => {
      if (!String(item.content || '').trim()) return;
      const payload = {
        page: item.page,
        content: item.content,
        color: item.color,
        font_size: item.font_size,
        bold: Boolean(item.bold),
        x: Number(item.x.toFixed(2)),
        y: Number(item.y.toFixed(2)),
        width: Number(item.width.toFixed(2)),
        height: item.height ? Math.round(item.height) : null,
      };

      try {
        if (item._isDraft) {
          const res = await fetch(`/api/documents/${docId}/texts`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const json = await res.json();
          if (res.ok && json.data) {
            const oldTempId = item.id;
            Object.assign(item, json.data, { _isDraft: false });
            if (activeId === oldTempId) activeId = item.id;
            const el = document.querySelector(`.tb-item[data-textbox-id="${oldTempId}"]`);
            if (el) el.setAttribute('data-textbox-id', String(item.id));
            window.SmartRagReloadAnnotations?.();
          }
        } else {
          const res = await fetch(`/api/documents/${docId}/texts/${item.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) window.SmartRagReloadAnnotations?.();
        }
      } catch (err) {
        console.error('persistItem error:', err);
      }
    };

    if (immediate) {
      await runSave();
    } else {
      saveTimers.set(key, setTimeout(runSave, 500));
    }
  }

  async function deleteItem(item) {
    if (movingState && movingState.item.id === item.id) stopMoveMode(false);
    const key = String(item.id);
    if (saveTimers.has(key)) {
      clearTimeout(saveTimers.get(key));
      saveTimers.delete(key);
    }
    items = items.filter((it) => it.id !== item.id);
    if (activeId === item.id) activeId = null;
    document.querySelectorAll(`.tb-item[data-textbox-id="${item.id}"]`).forEach((el) => el.remove());

    if (!item._isDraft && docId) {
      try {
        await fetch(`/api/documents/${docId}/texts/${item.id}`, { method: 'DELETE' });
        window.SmartRagReloadAnnotations?.();
      } catch (err) {
        console.error('deleteItem error:', err);
      }
    }
  }

  function stopMoveMode(shouldSave = true) {
    if (!movingState) return;
    const { item, root } = movingState;
    movingState = null;
    root.classList.remove('is-moving');
    const moveBtn = root.querySelector('.js-tb-move');
    if (moveBtn) moveBtn.classList.remove('is-active');
    if (shouldSave) persistItem(item, true);
  }

  function startMoveMode(item, root, layerEl) {
    if (movingState && movingState.item.id === item.id) {
      stopMoveMode(true);
      return;
    }
    stopMoveMode(true);
    movingState = { item, root, layerEl };
    root.classList.add('is-moving');
    const moveBtn = root.querySelector('.js-tb-move');
    if (moveBtn) moveBtn.classList.add('is-active');
  }

  function deactivateAll() {
    stopMoveMode(true);
    if (activeId === null) return;
    const prev = items.find((it) => it.id === activeId);
    activeId = null;

    if (prev) {
      if (!prev.content.trim()) {
        deleteItem(prev);
        return;
      }
      persistItem(prev, true);
    }

    document.querySelectorAll('.tb-item.is-editing').forEach((el) => {
      el.classList.remove('is-editing');
      const ta = el.querySelector('.tb-textarea');
      if (ta) ta.readOnly = true;
    });
  }

  /**
   * Component TextBoxItem:
   * - Di chuyển tự do (kéo thả trực tiếp hoặc bật chế độ Di chuyển -> ấn Enter để dừng)
   * - Kéo đổi cả chiều rộng (phải), chiều dài (dưới) và góc (rộng + dài cùng lúc)
   */
  function TextBoxItem(item, layerEl) {
    const root = document.createElement('div');
    root.className = `tb-item${activeId === item.id ? ' is-editing' : ''}`;
    root.setAttribute('data-textbox-id', String(item.id));
    root.setAttribute('data-has-text', String(item.content || '').trim() ? '1' : '0');
    root.style.left = `${item.x}%`;
    root.style.top = `${item.y}%`;
    root.style.width = `${item.width}%`;

    const toolbar = document.createElement('div');
    toolbar.className = 'tb-toolbar';
    toolbar.innerHTML = `
      <button type="button" class="tb-btn js-tb-move" title="Di chuyển tự do theo chuột / phím mũi tên — nhấn Enter để dừng">
        <i data-lucide="move" aria-hidden="true"></i>
      </button>
      <div class="tb-color-picker" aria-label="Chọn màu chữ">
        <button type="button" class="tb-color-nav tb-color-nav--prev" aria-label="Màu trước">
          <i data-lucide="chevron-left" aria-hidden="true"></i>
        </button>
        <div class="tb-color-track">
          ${TEXT_COLORS.map(
            (c) =>
              `<button type="button" class="tb-swatch${
                c.hex.toUpperCase() === item.color.toUpperCase() ? ' is-selected' : ''
              }" data-tb-color="${c.hex}" title="${c.name}" style="background:${c.hex}"></button>`
          ).join('')}
        </div>
        <button type="button" class="tb-color-nav tb-color-nav--next" aria-label="Màu sau">
          <i data-lucide="chevron-right" aria-hidden="true"></i>
        </button>
      </div>
      <div class="tb-size-group">
        <button type="button" class="tb-btn js-tb-dec" title="Giảm cỡ chữ">A-</button>
        <span class="tb-size-val">${item.font_size}</span>
        <button type="button" class="tb-btn js-tb-inc" title="Tăng cỡ chữ">A+</button>
      </div>
      <button type="button" class="tb-btn js-tb-bold${item.bold ? ' is-active' : ''}" title="In đậm"><strong>B</strong></button>
      <button type="button" class="tb-btn tb-btn--danger js-tb-del" title="Xóa ô Text" aria-label="Xóa">
        <i data-lucide="trash-2" aria-hidden="true"></i>
      </button>
    `;

    const moveBadge = document.createElement('div');
    moveBadge.className = 'tb-move-hint';
    moveBadge.textContent = 'Đang di chuyển · Nhấn Enter để đặt cố định';

    const textarea = document.createElement('textarea');
    textarea.className = 'tb-textarea';
    textarea.rows = 1;
    textarea.placeholder = 'Nhập văn bản... (Enter để đặt, Shift+Enter xuống dòng)';
    textarea.value = item.content || '';
    textarea.readOnly = activeId !== item.id;
    textarea.style.color = item.color;
    textarea.style.fontSize = `${item.font_size}px`;
    textarea.style.fontWeight = item.bold ? '700' : '400';

    // 3 tay kéo kích thước: cạnh phải (rộng), cạnh dưới (dài), góc dưới-phải (rộng + dài)
    const resizeE = document.createElement('span');
    resizeE.className = 'tb-resize tb-resize--e';
    resizeE.title = 'Kéo để đổi chiều rộng';

    const resizeS = document.createElement('span');
    resizeS.className = 'tb-resize tb-resize--s';
    resizeS.title = 'Kéo để đổi chiều dài';

    const resizeSE = document.createElement('span');
    resizeSE.className = 'tb-resize tb-resize--se';
    resizeSE.title = 'Kéo để đổi cả chiều rộng và chiều dài';

    root.appendChild(toolbar);
    root.appendChild(moveBadge);
    root.appendChild(textarea);
    root.appendChild(resizeE);
    root.appendChild(resizeS);
    root.appendChild(resizeSE);

    root.addEventListener('mousedown', (e) => e.stopPropagation());
    root.addEventListener('mouseup', (e) => e.stopPropagation());
    root.addEventListener('click', (e) => {
      e.stopPropagation();
      if (movingState && movingState.item.id === item.id) return;
      if (activeId !== item.id) {
        deactivateAll();
        activeId = item.id;
        root.classList.add('is-editing');
        textarea.readOnly = false;
        textarea.focus();
      }
    });

    textarea.addEventListener('input', () => {
      item.content = textarea.value;
      root.setAttribute('data-has-text', item.content.trim() ? '1' : '0');
      if (!item.height) syncTextareaHeight(textarea, item);
      persistItem(item, false);
    });

    textarea.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        if (!textarea.value.trim()) {
          deleteItem(item);
        } else {
          deactivateAll();
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (!textarea.value.trim()) {
          deleteItem(item);
        } else {
          deactivateAll();
        }
      }
    });

    // Bật / tắt chế độ di chuyển tự do (nhấn Enter mới dừng)
    toolbar.querySelector('.js-tb-move')?.addEventListener('click', (e) => {
      e.stopPropagation();
      startMoveMode(item, root, layerEl);
    });

    // Bộ chọn 10 màu trượt ngang 4 ô
    const colorTrack = toolbar.querySelector('.tb-color-track');
    toolbar.querySelector('.tb-color-nav--prev')?.addEventListener('click', (e) => {
      e.stopPropagation();
      colorTrack?.scrollBy({ left: -60, behavior: 'smooth' });
    });
    toolbar.querySelector('.tb-color-nav--next')?.addEventListener('click', (e) => {
      e.stopPropagation();
      colorTrack?.scrollBy({ left: 60, behavior: 'smooth' });
    });
    colorTrack?.addEventListener(
      'wheel',
      (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          colorTrack.scrollLeft += e.deltaY;
        }
      },
      { passive: false }
    );

    toolbar.querySelectorAll('[data-tb-color]').forEach((swatch) => {
      swatch.addEventListener('click', (e) => {
        e.stopPropagation();
        item.color = swatch.getAttribute('data-tb-color') || '#1F1D36';
        textarea.style.color = item.color;
        toolbar.querySelectorAll('[data-tb-color]').forEach((s) => {
          s.classList.toggle('is-selected', s === swatch);
        });
        persistItem(item, true);
      });
    });

    // Cỡ chữ A- / A+
    const sizeValEl = toolbar.querySelector('.tb-size-val');
    toolbar.querySelector('.js-tb-dec')?.addEventListener('click', (e) => {
      e.stopPropagation();
      item.font_size = clamp((item.font_size || 16) - 2, 10, 48);
      textarea.style.fontSize = `${item.font_size}px`;
      if (sizeValEl) sizeValEl.textContent = String(item.font_size);
      if (!item.height) syncTextareaHeight(textarea, item);
      persistItem(item, true);
    });
    toolbar.querySelector('.js-tb-inc')?.addEventListener('click', (e) => {
      e.stopPropagation();
      item.font_size = clamp((item.font_size || 16) + 2, 10, 48);
      textarea.style.fontSize = `${item.font_size}px`;
      if (sizeValEl) sizeValEl.textContent = String(item.font_size);
      if (!item.height) syncTextareaHeight(textarea, item);
      persistItem(item, true);
    });

    // In đậm
    const boldBtn = toolbar.querySelector('.js-tb-bold');
    boldBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      item.bold = !item.bold;
      textarea.style.fontWeight = item.bold ? '700' : '400';
      boldBtn.classList.toggle('is-active', item.bold);
      persistItem(item, true);
    });

    // Xóa ô Text
    toolbar.querySelector('.js-tb-del')?.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteItem(item);
    });

    // Kéo thả trực tiếp bất cứ lúc nào (chuột & cảm ứng)
    const startDirectDrag = (e) => {
      if (e.button && e.button !== 0) return;
      if (e.target.closest('.tb-toolbar, .tb-resize')) return;
      if (activeId === item.id && e.target === textarea && !movingState) return;

      e.preventDefault();
      e.stopPropagation();
      const layerRect = layerEl.getBoundingClientRect();
      if (!layerRect.width || !layerRect.height) return;

      const startClientX = e.clientX;
      const startClientY = e.clientY;
      const origX = item.x;
      const origY = item.y;
      let moved = false;

      const onMove = (ev) => {
        const dx = ev.clientX - startClientX;
        const dy = ev.clientY - startClientY;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
        item.x = clamp(origX + (dx / layerRect.width) * 100, 0, Math.max(0, 100 - item.width));
        item.y = clamp(origY + (dy / layerRect.height) * 100, 0, 94);
        root.style.left = `${item.x}%`;
        root.style.top = `${item.y}%`;
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (moved) persistItem(item, true);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    };

    root.addEventListener('pointerdown', startDirectDrag);

    // Kéo đổi kích thước: chiều rộng (e), chiều dài (s), hoặc cả hai (se)
    const bindResize = (handleEl, mode) => {
      handleEl.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const layerRect = layerEl.getBoundingClientRect();
        if (!layerRect.width) return;

        const startClientX = e.clientX;
        const startClientY = e.clientY;
        const origWidth = item.width;
        const origHeight = item.height || textarea.offsetHeight || 36;

        const onMove = (ev) => {
          if (mode === 'e' || mode === 'se') {
            const dxPct = ((ev.clientX - startClientX) / layerRect.width) * 100;
            item.width = clamp(origWidth + dxPct, 10, Math.min(96, 100 - item.x));
            root.style.width = `${item.width}%`;
          }
          if (mode === 's' || mode === 'se') {
            const dyPx = ev.clientY - startClientY;
            item.height = clamp(Math.round(origHeight + dyPx), 32, 900);
            textarea.style.height = `${item.height}px`;
          } else if (!item.height) {
            syncTextareaHeight(textarea, item);
          }
        };

        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          persistItem(item, true);
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    };

    bindResize(resizeE, 'e');
    bindResize(resizeS, 's');
    bindResize(resizeSE, 'se');

    requestAnimationFrame(() => syncTextareaHeight(textarea, item));
    return root;
  }

  // Theo dõi chuột & bàn phím khi đang ở chế độ Di chuyển tự do (nhấn Enter để dừng)
  window.addEventListener('pointermove', (e) => {
    if (!movingState) return;
    const { item, root, layerEl } = movingState;
    const rect = layerEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const xPct = ((e.clientX - rect.left) / rect.width) * 100 - item.width / 2;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100 - 2;
    item.x = clamp(xPct, 0, Math.max(0, 100 - item.width));
    item.y = clamp(yPct, 0, 94);
    root.style.left = `${item.x}%`;
    root.style.top = `${item.y}%`;
  });

  window.addEventListener('keydown', (e) => {
    if (!movingState) return;
    const { item, root } = movingState;
    if (e.key === 'Enter' || e.key === 'Escape') {
      e.preventDefault();
      stopMoveMode(true);
      return;
    }
    const step = e.shiftKey ? 3 : 1;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      item.x = clamp(item.x - step, 0, Math.max(0, 100 - item.width));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      item.x = clamp(item.x + step, 0, Math.max(0, 100 - item.width));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      item.y = clamp(item.y - step, 0, 94);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      item.y = clamp(item.y + step, 0, 94);
    } else {
      return;
    }
    root.style.left = `${item.x}%`;
    root.style.top = `${item.y}%`;
  });

  function mountLayerOnPage(pageEl, pageNum) {
    if (!pageEl) return null;
    let layer = pageEl.querySelector(':scope > .textbox-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'textbox-layer';
      layer.setAttribute('data-tb-page', String(pageNum));
      pageEl.appendChild(layer);
    }
    layer.innerHTML = '';

    items
      .filter((it) => Number(it.page) === Number(pageNum))
      .forEach((it) => {
        layer.appendChild(TextBoxItem(it, layer));
      });

    if (window.lucide) window.lucide.createIcons();
    return layer;
  }

  function mountAllPages() {
    document.querySelectorAll('.pdf-sheet[data-page]').forEach((sheet) => {
      mountLayerOnPage(sheet, Number(sheet.getAttribute('data-page')) || 1);
    });
    document.querySelectorAll('.pdfjs-page-card[data-pdf-page]').forEach((card) => {
      mountLayerOnPage(card, Number(card.getAttribute('data-pdf-page')) || 1);
    });
  }

  function createAtCenter(pageNum, isOriginalMode = false) {
    deactivateAll();
    const targetPage = Math.max(1, Number(pageNum) || 1);
    const tempId = `draft-${Date.now()}`;
    const newItem = {
      id: tempId,
      document_id: Number(docId),
      page: targetPage,
      content: '',
      color: '#1F1D36',
      font_size: 16,
      bold: false,
      x: 32,
      y: 42,
      width: 36,
      height: null,
      _isDraft: true,
    };
    items.push(newItem);
    activeId = tempId;

    const selector = isOriginalMode
      ? `.pdfjs-page-card[data-pdf-page="${targetPage}"]`
      : `.pdf-sheet[data-page="${targetPage}"]`;
    const pageEl = document.querySelector(selector) || document.querySelector('.pdf-sheet[data-page="1"]');
    if (!pageEl) return;

    const layer = mountLayerOnPage(pageEl, targetPage);
    const boxEl = layer?.querySelector(`.tb-item[data-textbox-id="${tempId}"]`);
    const ta = boxEl?.querySelector('.tb-textarea');
    if (boxEl) boxEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (ta) setTimeout(() => ta.focus(), 30);
  }

  function focusTextBox(textId) {
    const el = document.querySelector(`.tb-item[data-textbox-id="${textId}"]`);
    if (!el) return false;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.remove('is-flash-pulse');
    void el.offsetWidth;
    el.classList.add('is-flash-pulse');
    setTimeout(() => el.classList.remove('is-flash-pulse'), 2100);
    return true;
  }

  async function init(documentId) {
    docId = documentId;
    try {
      const res = await fetch(`/api/documents/${docId}/texts`);
      const json = await res.json();
      items = res.ok && Array.isArray(json.data?.items) ? json.data.items : [];
    } catch (err) {
      console.error('TextBoxLayer init error:', err);
      items = [];
    }
    mountAllPages();
  }

  // Click ra ngoài khi không ở chế độ di chuyển -> lưu & ẩn viền
  document.addEventListener('mousedown', (e) => {
    if (movingState) return;
    if (activeId !== null && !e.target.closest('.tb-item') && !e.target.closest('#add-text-note-btn')) {
      deactivateAll();
    }
  });

  window.SmartRagTextBoxLayer = {
    init,
    mountAllPages,
    createAtCenter,
    focusTextBox,
  };
})();
