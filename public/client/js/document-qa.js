(function () {
  const page = document.getElementById('document-qa-page');
  if (!page) return;

  const docId = page.dataset.documentId || '';
  const messagesEl = document.getElementById('qa-messages');
  const formEl = document.getElementById('qa-form');
  const inputEl = document.getElementById('qa-input');
  const sendBtn = document.getElementById('qa-send-btn');
  const clearBtn = document.getElementById('qa-clear-btn');

  let isStreaming = false;

  function scrollBottom() {
    if (messagesEl) messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function appendMessage(role, content, citations = []) {
    const welcome = document.getElementById('qa-welcome');
    if (welcome) welcome.remove();

    const isUser = String(role).toUpperCase() === 'USER';
    const wrap = document.createElement('div');
    wrap.className = `dqa-msg ${isUser ? 'dqa-msg--user' : 'dqa-msg--assistant'}`;

    const bubble = document.createElement('div');
    bubble.className = 'dqa-bubble';
    bubble.textContent = content || '';
    wrap.appendChild(bubble);

    const citeWrap = document.createElement('div');
    citeWrap.className = 'dqa-citations';
    wrap.appendChild(citeWrap);

    function renderCitations(list) {
      if (!Array.isArray(list) || !list.length) return;
      citeWrap.innerHTML = '';
      list.forEach((c) => {
        const p = Number(c.page || c.pageNumber || 0);
        if (!p) return;
        const a = document.createElement('a');
        a.className = 'dqa-cite-pill';
        a.href = `/documents/${encodeURIComponent(docId)}/read?page=${p}`;
        a.textContent = `Trang ${p}`;
        a.title = c.snippet || `Mở trang ${p} trong trình đọc`;
        citeWrap.appendChild(a);
      });
    }

    renderCitations(citations);
    messagesEl?.appendChild(wrap);
    scrollBottom();
    return { bubble, renderCitations };
  }

  // Render initial chat history from DB
  try {
    const raw = document.getElementById('initial-qa-history')?.textContent;
    const history = raw ? JSON.parse(raw) : [];
    if (Array.isArray(history) && history.length) {
      history.forEach((m) => appendMessage(m.role, m.content, m.citations || []));
    }
  } catch {}

  async function sendQuestion(text) {
    const question = String(text || '').trim();
    if (!question || !docId || isStreaming) return;

    isStreaming = true;
    if (sendBtn) sendBtn.disabled = true;
    if (inputEl) inputEl.value = '';

    appendMessage('USER', question);
    const bot = appendMessage('ASSISTANT', 'Đang tìm kiếm ngữ cảnh và trả lời...');
    let receivedFirstToken = false;

    try {
      const res = await fetch(`/api/documents/${encodeURIComponent(docId)}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      });

      if (!res.ok || !res.body) {
        throw new Error('Không thể kết nối AI RAG');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let currentEvent = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('event: ')) {
            currentEvent = line.slice(7).trim();
          } else if (line.startsWith('data: ')) {
            try {
              const payload = JSON.parse(line.slice(6));
              if (currentEvent === 'token' && payload.token) {
                if (!receivedFirstToken) {
                  bot.bubble.textContent = '';
                  receivedFirstToken = true;
                }
                bot.bubble.textContent += payload.token;
                scrollBottom();
              } else if (currentEvent === 'done') {
                if (!receivedFirstToken && payload.answer) {
                  bot.bubble.textContent = payload.answer;
                }
                bot.renderCitations(payload.citations || []);
                scrollBottom();
              } else if (currentEvent === 'error') {
                bot.bubble.textContent = payload.message || 'AI gặp lỗi khi trả lời.';
              }
            } catch {}
          }
        }
      }
    } catch (err) {
      bot.bubble.textContent = err.message || 'Không thể kết nối AI RAG.';
    } finally {
      isStreaming = false;
      if (sendBtn) sendBtn.disabled = false;
      inputEl?.focus();
    }
  }

  formEl?.addEventListener('submit', (e) => {
    e.preventDefault();
    sendQuestion(inputEl?.value);
  });

  inputEl?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendQuestion(inputEl.value);
    }
  });

  document.querySelectorAll('[data-prompt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sendQuestion(btn.dataset.prompt);
    });
  });

  clearBtn?.addEventListener('click', async () => {
    if (!docId || isStreaming) return;
    if (!window.confirm('Xóa toàn bộ lịch sử hỏi đáp của tài liệu này?')) return;
    try {
      const res = await fetch(`/api/documents/${encodeURIComponent(docId)}/chat`, { method: 'DELETE' });
      if (res.ok) window.location.reload();
    } catch {}
  });
})();
