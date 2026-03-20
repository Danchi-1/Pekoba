/**
 * Pekoba — ui.js
 * DOM rendering functions and UI helpers
 */

const UI = (() => {

  // ---- TOAST ----
  function toast(msg, type = 'info', duration = 3500) {
    const container = document.getElementById('toast-container');
    const icons = {
      success: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>`,
      error:   `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
      info:    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
    };
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.innerHTML = `<span class="toast-icon">${icons[type]}</span><span class="toast-msg">${msg}</span>`;
    container.appendChild(el);
    setTimeout(() => {
      el.classList.add('fade-out');
      el.addEventListener('animationend', () => el.remove());
    }, duration);
  }

  // ---- KB LIST ----
  function renderKBList(kbs, activeId) {
    const list = document.getElementById('kb-list');
    if (!kbs.length) {
      list.innerHTML = `<li style="padding: 0.75rem 1.25rem; font-size: 0.75rem; color: var(--sidebar-muted); text-align: center;">No knowledge bases yet</li>`;
      return;
    }
    list.innerHTML = kbs.map(kb => `
      <li class="kb-item ${kb.id === activeId ? 'active' : ''}" data-kb-id="${kb.id}" role="button" tabindex="0" aria-label="Select ${kb.name} knowledge base">
        <div class="kb-item-icon">${kb.emoji || '📁'}</div>
        <div class="kb-item-info">
          <div class="kb-item-name">${escHtml(kb.name)}</div>
          <div class="kb-item-count">${kb.docCount} document${kb.docCount !== 1 ? 's' : ''}</div>
        </div>
        <button class="kb-item-delete" data-kb-id="${kb.id}" aria-label="Delete ${escHtml(kb.name)}" title="Delete KB">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
        </button>
      </li>
    `).join('');
  }

  // ---- CHAT MESSAGES ----
  function renderMessages(messages) {
    const body = document.getElementById('chat-body');
    const empty = document.getElementById('chat-empty');

    if (!messages.length) {
      empty.style.display = 'flex';
      // Remove all message nodes
      [...body.children].forEach(c => { if (c !== empty) c.remove(); });
      return;
    }

    empty.style.display = 'none';
    // Remove existing message nodes (preserve empty state)
    [...body.children].forEach(c => { if (c !== empty) c.remove(); });

    messages.forEach(msg => {
      const el = createMessageEl(msg);
      body.appendChild(el);
    });

    scrollToBottom();
  }

  function createMessageEl(msg) {
    const wrap = document.createElement('div');

    if (msg.role === 'user') {
      wrap.className = 'message-wrap user-wrap';
      wrap.innerHTML = `
        <div class="msg-avatar">${State.get('profileInitials') || 'JD'}</div>
        <div class="msg-bubble">
          <div class="msg-text">${escHtml(msg.content)}</div>
          <span class="msg-time">${formatTime(msg.timestamp)}</span>
        </div>`;
    } else {
      wrap.className = 'message-wrap';
      const sourcesHtml = buildSourcesHtml(msg.sources || []);
      wrap.innerHTML = `
        <div class="msg-avatar ai-avatar">P</div>
        <div class="msg-bubble">
          <div class="ai-msg-card">
            <div class="ai-msg-answer">
              <div class="ai-msg-label">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 8v4l3 3"/></svg>
                Pekoba
              </div>
              ${markdownToHtml(msg.content)}
            </div>
            ${sourcesHtml}
          </div>
          <span class="msg-time">${formatTime(msg.timestamp)}</span>
        </div>`;
    }
    return wrap;
  }

  function buildSourcesHtml(sources) {
    if (!sources || !sources.length) return '';
    const itemsHtml = sources.map(s => `
      <li class="source-item">
        <div class="source-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
        </div>
        <div class="source-info">
          <div class="source-name">${escHtml(s.file)}</div>
          <div class="source-snippet">"${escHtml(s.snippet)}"</div>
        </div>
      </li>
    `).join('');
    return `
      <div class="sources-section">
        <button class="sources-toggle" aria-expanded="false">
          <span>📎 ${sources.length} source${sources.length !== 1 ? 's' : ''} referenced</span>
          <svg class="sources-toggle-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
        </button>
        <ul class="sources-list" role="list">${itemsHtml}</ul>
      </div>`;
  }

  function appendTypingIndicator() {
    const body = document.getElementById('chat-body');
    const wrap = document.createElement('div');
    wrap.id = 'typing-indicator';
    wrap.className = 'typing-wrap';
    wrap.innerHTML = `
      <div class="msg-avatar ai-avatar">P</div>
      <div class="typing-bubble">
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
      </div>`;
    body.appendChild(wrap);
    scrollToBottom();
    return wrap;
  }

  function removeTypingIndicator() {
    const el = document.getElementById('typing-indicator');
    if (el) el.remove();
  }

  function scrollToBottom() {
    const body = document.getElementById('chat-body');
    body.scrollTop = body.scrollHeight;
  }

  // ---- FILE LIST ----
  function renderFileList(docs) {
    const list = document.getElementById('file-list');
    const empty = document.getElementById('file-list-empty');
    const countEl = document.getElementById('doc-count');

    countEl.textContent = `${docs.length} file${docs.length !== 1 ? 's' : ''}`;

    if (!docs.length) {
      list.innerHTML = '';
      empty.style.display = 'flex';
      return;
    }
    empty.style.display = 'none';
    list.innerHTML = docs.map(doc => `
      <li class="file-item" data-doc-id="${doc.id}">
        <div class="file-type-icon file-type-${getFileTypeClass(doc.type)}">${getFileTypeLabel(doc.type)}</div>
        <div class="file-info">
          <div class="file-name" title="${escHtml(doc.name)}">${escHtml(doc.name)}</div>
          <div class="file-size">${formatSize(doc.size)}</div>
        </div>
        <button class="file-remove" data-doc-id="${doc.id}" aria-label="Remove ${escHtml(doc.name)}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </li>
    `).join('');
  }

  // ---- CHAT HEADER ----
  function updateChatHeader(kb) {
    const nameEl = document.getElementById('chat-kb-name');
    const statusEl = document.getElementById('chat-status');
    const statusDot = statusEl.querySelector('.status-dot');
    const statusText = document.getElementById('status-text');

    if (!kb) {
      nameEl.textContent = 'Select a Knowledge Base';
      statusDot.className = 'status-dot status-ready';
      statusText.textContent = 'Ready';
      return;
    }
    nameEl.textContent = kb.name;
    setStatus('ready');
  }

  function setStatus(status) {
    const statusEl = document.getElementById('chat-status');
    const dot = statusEl.querySelector('.status-dot');
    const text = document.getElementById('status-text');
    dot.className = 'status-dot';

    const map = {
      ready:    { cls: 'status-ready',    label: 'Ready' },
      indexing: { cls: 'status-indexing', label: 'Indexing…' },
      loading:  { cls: 'status-indexing', label: 'Thinking…' },
      error:    { cls: 'status-error',    label: 'Error' },
    };
    const s = map[status] || map.ready;
    dot.classList.add(s.cls);
    text.textContent = s.label;
  }

  // ---- SETTINGS PANEL ----
  function openSettings() {
    const panel = document.getElementById('settings-panel');
    const overlay = document.getElementById('settings-overlay');
    panel.classList.add('open');
    overlay.classList.add('active');
    panel.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    // Sync theme toggle in settings
    syncThemeToggle();
    setTimeout(() => panel.focus(), 100);
  }

  function closeSettings() {
    const panel = document.getElementById('settings-panel');
    const overlay = document.getElementById('settings-overlay');
    panel.classList.remove('open');
    overlay.classList.remove('active');
    panel.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  function syncThemeToggle() {
    const isDark = State.get('theme') === 'dark';
    const btn = document.getElementById('theme-toggle-settings');
    btn.classList.toggle('on', isDark);
  }

  // ---- MODAL ----
  function openModal() {
    const modal = document.getElementById('modal-overlay');
    modal.classList.remove('hidden');
    document.getElementById('kb-name-input').focus();
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    const modal = document.getElementById('modal-overlay');
    modal.classList.add('hidden');
    document.getElementById('kb-name-input').value = '';
    document.getElementById('kb-desc-input').value = '';
    document.body.style.overflow = '';
  }

  // ---- INPUT STATE ----
  function setInputDisabled(disabled) {
    const input = document.getElementById('chat-input');
    const btn = document.getElementById('send-btn');
    input.disabled = disabled;
    btn.disabled = disabled || !input.value.trim();
    if (!disabled) input.focus();
  }

  function clearInput() {
    const input = document.getElementById('chat-input');
    input.value = '';
    input.style.height = 'auto';
    document.getElementById('send-btn').disabled = true;
    document.getElementById('char-count').textContent = '';
  }

  // ---- PAGE SWITCHING ----
  function showPage(page) {
    document.getElementById('page-home').classList.toggle('hidden', page !== 'home');
    document.getElementById('page-dashboard').classList.toggle('hidden', page !== 'dashboard');
    window.scrollTo(0, 0);
  }

  // ---- THEME ----
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    // Sync all theme toggles
    const isDark = theme === 'dark';
    document.getElementById('theme-toggle-settings').classList.toggle('on', isDark);
  }

  // ---- UPLOAD ZONE ----
  function setUploadZoneDragging(active) {
    document.getElementById('upload-zone').classList.toggle('drag-over', active);
  }

  // ---- UTILITIES ----
  function escHtml(str) {
    if (!str) return '';
    return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function markdownToHtml(text) {
    // Very basic markdown: bold, line breaks, code
    return escHtml(text)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`(.+?)`/g, '<code>$1</code>')
      .replace(/\n\n/g, '</p><p>')
      .replace(/\n/g, '<br/>')
      .replace(/^/, '<p>').replace(/$/, '</p>');
  }

  function formatTime(ts) {
    if (!ts) return '';
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function formatSize(bytes) {
    if (!bytes) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function getFileTypeClass(type) {
    if (!type) return 'default';
    if (type.includes('pdf'))  return 'pdf';
    if (type.includes('word') || type.includes('docx') || type.includes('doc')) return 'docx';
    if (type.includes('markdown') || type.includes('md')) return 'md';
    if (type.includes('text') || type.includes('txt')) return 'txt';
    return 'default';
  }

  function getFileTypeLabel(type) {
    if (!type) return '?';
    if (type.includes('pdf'))  return 'PDF';
    if (type.includes('word') || type.includes('docx') || type.includes('doc')) return 'DOC';
    if (type.includes('markdown')) return 'MD';
    if (type.includes('text')) return 'TXT';
    return type.split('/').pop().toUpperCase().slice(0, 4);
  }

  function generateId() {
    return `id_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  return {
    toast,
    renderKBList,
    renderMessages,
    createMessageEl,
    appendTypingIndicator,
    removeTypingIndicator,
    scrollToBottom,
    renderFileList,
    updateChatHeader,
    setStatus,
    openSettings,
    closeSettings,
    syncThemeToggle,
    openModal,
    closeModal,
    setInputDisabled,
    clearInput,
    showPage,
    applyTheme,
    setUploadZoneDragging,
    escHtml,
    markdownToHtml,
    formatTime,
    formatSize,
    getFileTypeClass,
    getFileTypeLabel,
    generateId,
  };
})();
