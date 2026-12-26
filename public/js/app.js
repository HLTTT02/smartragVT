(function () {
  // Auth form
  const authForm = document.getElementById('authForm');
  if (authForm) {
    authForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const mode = authForm.dataset.mode;
      const errEl = document.getElementById('authError');
      errEl.textContent = '';

      const payload = {
        email: document.getElementById('email').value,
        password: document.getElementById('password').value,
      };
      if (mode === 'register') {
        payload.fullName = document.getElementById('fullName').value;
      }

      const res = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        errEl.textContent = json.message || 'Authentication failed';
        return;
      }
      window.location.href = json.data.user.role === 'admin' ? '/admin' : '/';
    });
  }

  // Logout
  const logoutBtn = document.getElementById('logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      await fetch('/api/auth/logout', { method: 'POST' });
      window.location.href = '/login';
    });
  }

  // Subject creation
  const openSubjectModal = document.getElementById('openSubjectModal');
  const createSubjectForm = document.getElementById('createSubjectForm');
  const cancelSubjectBtn = document.getElementById('cancelSubjectBtn');
  if (openSubjectModal && createSubjectForm) {
    openSubjectModal.addEventListener('click', () => createSubjectForm.classList.remove('hidden'));
    cancelSubjectBtn.addEventListener('click', () => createSubjectForm.classList.add('hidden'));
    createSubjectForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        name: document.getElementById('subjectName').value,
        color: document.getElementById('subjectColor').value,
        description: document.getElementById('subjectDesc').value,
      };
      const res = await fetch('/api/subjects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) window.location.reload();
    });
  }

  // Subject workspace
  const workspace = document.querySelector('.workspace-header');
  if (!workspace) return;
  const subjectId = workspace.dataset.subjectId;

  // Tabs
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabPanels = document.querySelectorAll('.tab-panel');
  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      tabBtns.forEach((b) => b.classList.remove('active'));
      tabPanels.forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');

      if (btn.dataset.tab === 'flashcards') loadFlashcards();
      if (btn.dataset.tab === 'analytics') loadWeakChapters();
    });
  });

  // Upload document
  const uploadForm = document.getElementById('uploadDocForm');
  if (uploadForm) {
    uploadForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const statusEl = document.getElementById('uploadStatus');
      const fileInput = document.getElementById('docFile');
      if (!fileInput.files.length) return;

      statusEl.textContent = 'Uploading & indexing vector embeddings...';
      const formData = new FormData();
      formData.append('file', fileInput.files[0]);

      const res = await fetch(`/api/documents/subject/${subjectId}/upload`, {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        statusEl.textContent = `Error: ${json.message}`;
        return;
      }
      window.location.reload();
    });
  }

  // Delete document
  document.querySelectorAll('.delete-doc-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const res = await fetch(`/api/documents/${id}`, { method: 'DELETE' });
      if (res.ok) window.location.reload();
    });
  });

  // SSE RAG Chat
  const chatForm = document.getElementById('chatForm');
  const chatMessages = document.getElementById('chatMessages');
  if (chatForm && chatMessages) {
    chatForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = document.getElementById('chatInput');
      const sessionInput = document.getElementById('chatSessionId');
      const question = input.value.trim();
      if (!question) return;
      input.value = '';

      const userDiv = document.createElement('div');
      userDiv.className = 'chat-msg user';
      userDiv.textContent = question;
      chatMessages.appendChild(userDiv);

      const botDiv = document.createElement('div');
      botDiv.className = 'chat-msg assistant';
      const textSpan = document.createElement('div');
      const citDiv = document.createElement('div');
      citDiv.className = 'citation-list';
      botDiv.appendChild(textSpan);
      botDiv.appendChild(citDiv);
      chatMessages.appendChild(botDiv);
      chatMessages.scrollTop = chatMessages.scrollHeight;

      const response = await fetch(`/api/rag/subject/${subjectId}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: sessionInput.value || null,
          question,
        }),
      });

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let currentEvent = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();

        for (const line of lines) {
          if (line.startsWith('event: ')) {
            currentEvent = line.slice(7).trim();
          } else if (line.startsWith('data: ')) {
            const data = JSON.parse(line.slice(6));
            if (currentEvent === 'session') {
              sessionInput.value = data.sessionId;
            } else if (currentEvent === 'token') {
              textSpan.textContent += data.token;
              chatMessages.scrollTop = chatMessages.scrollHeight;
            } else if (currentEvent === 'citations' && data.citations?.length) {
              citDiv.innerHTML =
                '<strong>Sources:</strong> ' +
                data.citations
                  .map((c) => `[${c.fileName}, p.${c.pageNumber}]`)
                  .join(' | ');
            } else if (currentEvent === 'error') {
              textSpan.textContent = `Error: ${data.message}`;
            }
          }
        }
      }
    });
  }

  // Quiz generation & submission
  const genQuizForm = document.getElementById('generateQuizForm');
  const quizContainer = document.getElementById('quizContainer');
  if (genQuizForm && quizContainer) {
    genQuizForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      quizContainer.classList.remove('hidden');
      quizContainer.innerHTML = '<p class="muted">Generating quiz...</p>';

      const res = await fetch(`/api/quizzes/subject/${subjectId}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chapterTitle: document.getElementById('quizChapter').value,
          count: Number(document.getElementById('quizCount').value) || 5,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        quizContainer.innerHTML = `<p class="error-text">${json.message}</p>`;
        return;
      }

      const quiz = json.data;
      let html = `<h3>${quiz.title}</h3><form id="takeQuizForm">`;
      quiz.questions.forEach((q, idx) => {
        html += `<div class="form-group"><strong>${idx + 1}. ${q.question_text}</strong> <span class="muted">(p.${q.source_page})</span>`;
        q.options.forEach((opt, optIdx) => {
          html += `<div><label><input type="radio" name="q_${q.id}" value="${optIdx}" required> ${opt}</label></div>`;
        });
        html += `</div>`;
      });
      html += `<button class="btn btn-primary" type="submit">Submit Quiz</button></form><div id="quizResult"></div>`;
      quizContainer.innerHTML = html;

      document.getElementById('takeQuizForm').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const answers = quiz.questions.map((q) => {
          const checked = document.querySelector(`input[name="q_${q.id}"]:checked`);
          return { questionId: q.id, selectedIndex: checked ? Number(checked.value) : 0 };
        });
        const subRes = await fetch(`/api/quizzes/${quiz.id}/submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answers }),
        });
        const subJson = await subRes.json();
        const attempt = subJson.data.attempt;
        document.getElementById('quizResult').innerHTML = `<h4>Score: ${attempt.score} / ${attempt.total_questions}</h4>`;
      });
    });
  }

  // Flashcards (SM-2)
  const genFcForm = document.getElementById('generateFcForm');
  if (genFcForm) {
    genFcForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const stage = document.getElementById('flashcardStage');
      stage.innerHTML = '<p class="muted">Generating flashcards...</p>';
      await fetch(`/api/flashcards/subject/${subjectId}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chapterTitle: document.getElementById('fcChapter').value }),
      });
      loadFlashcards();
    });
  }

  async function loadFlashcards() {
    const stage = document.getElementById('flashcardStage');
    const res = await fetch(`/api/flashcards/subject/${subjectId}?due=true`);
    const json = await res.json();
    const cards = json.data || [];
    if (!cards.length) {
      stage.innerHTML = '<p class="muted">No flashcards due right now. Great job!</p>';
      return;
    }
    const card = cards[0];
    stage.innerHTML = `
      <div class="flashcard-box">
        <div class="muted">${card.chapter_title} (p.${card.source_page}) — ${cards.length} due</div>
        <div class="flashcard-q">${card.front}</div>
        <button id="revealFcBtn" class="btn btn-outline" type="button">Show Answer</button>
        <div id="fcAnswerWrap" class="hidden">
          <div class="flashcard-a">${card.back}</div>
          <div class="sm2-buttons">
            <button class="btn btn-sm btn-danger sm2-btn" data-q="1">Again (1)</button>
            <button class="btn btn-sm btn-outline sm2-btn" data-q="3">Hard (3)</button>
            <button class="btn btn-sm btn-primary sm2-btn" data-q="4">Good (4)</button>
            <button class="btn btn-sm btn-primary sm2-btn" data-q="5">Easy (5)</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('revealFcBtn').addEventListener('click', () => {
      document.getElementById('fcAnswerWrap').classList.remove('hidden');
    });
    document.querySelectorAll('.sm2-btn').forEach((b) => {
      b.addEventListener('click', async () => {
        await fetch(`/api/flashcards/${card.id}/review`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ quality: Number(b.dataset.q) }),
        });
        loadFlashcards();
      });
    });
  }

  // Weak-chapter analytics
  async function loadWeakChapters() {
    const wrap = document.getElementById('weakChapterList');
    const res = await fetch(`/api/analytics/subject/${subjectId}/weak-chapters`);
    const json = await res.json();
    const chapters = json.data || [];
    if (!chapters.length) {
      wrap.innerHTML = '<p class="muted">No chapter data yet. Upload documents and take a quiz.</p>';
      return;
    }
    let html = `<table class="data-table"><thead><tr><th>Chapter</th><th>Quiz Accuracy</th><th>Card Lapses</th><th>Weakness</th><th>Status</th></tr></thead><tbody>`;
    chapters.forEach((c) => {
      html += `<tr>
        <td>${c.chapterTitle}</td>
        <td>${c.quizAccuracy !== null ? c.quizAccuracy + '%' : 'N/A'}</td>
        <td>${c.totalLapses}</td>
        <td><div class="weak-bar-wrap"><div class="weak-bar" style="width:${c.weaknessScore}%"></div></div>${c.weaknessScore}%</td>
        <td><span class="badge badge-${c.status}">${c.status}</span></td>
      </tr>`;
    });
    html += '</tbody></table>';
    wrap.innerHTML = html;
  }
})();
