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
      <li class="kb-item ${kb.id === activeId ? 'active' : ''}" data-kb-id="${kb.id}" role="button" tabindex="0" aria-label="Select ${escHtml(kb.name)} knowledge base">
        <div class="kb-item-icon">${kb.emoji || '📁'}</div>
        <div class="kb-item-info">
          <div class="kb-item-name">${escHtml(kb.name)}</div>
          <div class="kb-item-count">${kb.docCount != null ? kb.docCount : '—'} document${kb.docCount !== 1 ? 's' : ''}</div>
        </div>
        <button class="kb-item-detail" data-kb-id="${kb.id}" aria-label="View ${escHtml(kb.name)} details" title="View Documents">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
        </button>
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
      [...body.children].forEach(c => { if (c !== empty) c.remove(); });
      return;
    }

    empty.style.display = 'none';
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
        <div class="msg-avatar">${State.get('profileInitials') || 'Me'}</div>
        <div class="msg-bubble">
          <div class="msg-text">${escHtml(msg.content)}</div>
          <span class="msg-time">${formatTime(msg.timestamp)}</span>
        </div>`;
    } else {
      wrap.className = 'message-wrap';
      const sourcesHtml = buildSourcesButtonHtml(msg.sources || []);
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

  // Sources button — opens shared drawer instead of inline expand
  function buildSourcesButtonHtml(sources) {
    if (!sources || !sources.length) return '';
    const encoded = escHtml(JSON.stringify(sources));
    return `
      <div class="sources-section">
        <button class="sources-toggle" aria-label="View source references" data-sources="${encoded}">
          <span>📎 ${sources.length} source${sources.length !== 1 ? 's' : ''} referenced</span>
          <svg class="sources-toggle-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
        </button>
      </div>`;
  }

  // ---- SOURCES DRAWER ----
  function openSourcesDrawer(sources) {
    const drawer  = document.getElementById('sources-drawer');
    const overlay = document.getElementById('drawer-overlay');
    const chunks  = document.getElementById('sources-chunks');
    const subtitle = document.getElementById('sources-drawer-subtitle');

    subtitle.textContent = `${sources.length} chunk${sources.length !== 1 ? 's' : ''} retrieved from your documents`;

    chunks.innerHTML = sources.map((s, i) => {
      const score = typeof s.score === 'number' ? Math.round(s.score * 100) : null;
      const scorePct = score != null ? score : 0;
      const scoreColor = scorePct >= 80 ? '#22c55e' : scorePct >= 50 ? '#f59e0b' : '#94a3b8';
      return `
        <div class="chunk-card">
          <div class="chunk-card-header">
            <div class="chunk-file">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
              <span>${escHtml(s.filename || s.file || 'Unknown')}</span>
            </div>
            ${score != null ? `<div class="chunk-score">
              <div class="chunk-score-bar">
                <div class="chunk-score-fill" style="width:${scorePct}%;background:${scoreColor}"></div>
              </div>
              <span class="chunk-score-label" style="color:${scoreColor}">${scorePct}%</span>
            </div>` : ''}
          </div>
          <div class="chunk-text">${escHtml(s.snippet || s.text || '')}</div>
        </div>`;
    }).join('');

    drawer.classList.add('open');
    overlay.classList.add('active');
    drawer.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    setTimeout(() => drawer.focus(), 50);
  }

  function closeSourcesDrawer() {
    const drawer  = document.getElementById('sources-drawer');
    const overlay = document.getElementById('drawer-overlay');
    drawer.classList.remove('open');
    overlay.classList.remove('active');
    drawer.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  // ---- KB DETAIL PAGE ----
  function renderKBDetail(kb, docs) {
    document.getElementById('detail-kb-emoji').textContent = kb.emoji || '📁';
    document.getElementById('detail-kb-name').textContent = kb.name;
    document.getElementById('detail-kb-desc').textContent = kb.description || '';

    const tbody = document.getElementById('detail-table-body');
    const empty = document.getElementById('detail-table-empty');
    const countEl = document.getElementById('detail-doc-count');

    countEl.textContent = `${docs.length} file${docs.length !== 1 ? 's' : ''}`;

    if (!docs.length) {
      tbody.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }
    empty.classList.add('hidden');

    tbody.innerHTML = docs.map(doc => `
      <tr class="detail-table-row" data-doc-id="${doc.id}">
        <td class="detail-col-name">
          <span class="detail-file-ext detail-ext-${(doc.extension || '').replace('.','')}">${(doc.extension || '?').replace('.','').toUpperCase()}</span>
          <span class="detail-file-name" title="${escHtml(doc.original_name)}">${escHtml(doc.original_name)}</span>
        </td>
        <td class="detail-col-size">${formatSize(doc.size)}</td>
        <td class="detail-col-date">${formatDate(doc.uploaded_at)}</td>
        <td class="detail-col-status">
          <span class="status-badge status-indexed">Indexed</span>
        </td>
        <td class="detail-col-action">
          <button class="icon-btn detail-doc-delete" data-doc-id="${doc.id}" aria-label="Delete ${escHtml(doc.original_name)}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
          </button>
        </td>
      </tr>
    `).join('');
  }

  // Skeleton loading state for detail table
  function renderKBDetailSkeleton() {
    const tbody = document.getElementById('detail-table-body');
    document.getElementById('detail-table-empty').classList.add('hidden');
    document.getElementById('detail-doc-count').textContent = '—';
    tbody.innerHTML = Array(3).fill(0).map(() => `
      <tr class="detail-table-row">
        <td><div class="skeleton skeleton-lg"></div></td>
        <td><div class="skeleton skeleton-sm"></div></td>
        <td><div class="skeleton skeleton-md"></div></td>
        <td><div class="skeleton skeleton-sm"></div></td>
        <td></td>
      </tr>
    `).join('');
  }

  // ---- HISTORY PAGE ----
  function renderHistoryPage(conversations) {
    const list  = document.getElementById('history-list');
    const empty = document.getElementById('history-empty');

    if (!conversations.length) {
      list.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }
    empty.classList.add('hidden');
    list.innerHTML = conversations.map(c => `
      <div class="history-card" data-kb-id="${c.knowledge_base_id}" role="button" tabindex="0" aria-label="Open ${escHtml(c.knowledge_base_name)} conversation">
        <div class="history-card-icon">💬</div>
        <div class="history-card-body">
          <div class="history-card-header">
            <span class="history-kb-name">${escHtml(c.knowledge_base_name)}</span>
            <span class="history-msg-count">${c.message_count} msg${c.message_count !== 1 ? 's' : ''}</span>
          </div>
          <p class="history-preview">${escHtml(c.first_question || 'No messages yet')}</p>
          <span class="history-time">${c.last_message_at ? formatDate(c.last_message_at) : '—'}</span>
        </div>
        <svg class="history-card-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>
      </div>
    `).join('');
  }

  function renderHistorySkeleton() {
    const list = document.getElementById('history-list');
    document.getElementById('history-empty').classList.add('hidden');
    list.innerHTML = Array(4).fill(0).map(() => `
      <div class="history-card history-card-skeleton">
        <div class="skeleton skeleton-icon"></div>
        <div class="history-card-body">
          <div class="skeleton skeleton-lg" style="margin-bottom:0.5rem"></div>
          <div class="skeleton skeleton-xl"></div>
          <div class="skeleton skeleton-sm" style="margin-top:0.5rem"></div>
        </div>
      </div>
    `).join('');
  }

  // ---- TYPING INDICATOR ----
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

  // ---- FILE LIST (sidebar panel) ----
  function renderFileList(docs) {
    const list  = document.getElementById('file-list');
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
        <div class="file-type-icon file-type-${getFileTypeClass(doc.extension || doc.type)}">${getFileTypeLabel(doc.extension || doc.type)}</div>
        <div class="file-info">
          <div class="file-name" title="${escHtml(doc.original_name || doc.name)}">${escHtml(doc.original_name || doc.name)}</div>
          <div class="file-size">${formatSize(doc.size)}</div>
        </div>
        <button class="file-remove" data-doc-id="${doc.id}" aria-label="Remove ${escHtml(doc.original_name || doc.name)}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </li>
    `).join('');
  }

  // ---- CHAT HEADER ----
  function updateChatHeader(kb) {
    const nameEl = document.getElementById('chat-kb-name');

    if (!kb) {
      nameEl.textContent = 'Select a Knowledge Base';
      setStatus('ready');
      return;
    }
    nameEl.textContent = kb.name;
    setStatus('ready');
  }

  function setStatus(status) {
    const statusEl = document.getElementById('chat-status');
    const dot  = statusEl.querySelector('.status-dot');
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
    const panel   = document.getElementById('settings-panel');
    const overlay = document.getElementById('settings-overlay');
    panel.classList.add('open');
    overlay.classList.add('active');
    panel.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    syncThemeToggle();
    setTimeout(() => panel.focus(), 100);
  }

  function closeSettings() {
    const panel   = document.getElementById('settings-panel');
    const overlay = document.getElementById('settings-overlay');
    panel.classList.remove('open');
    overlay.classList.remove('active');
    panel.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  function syncThemeToggle() {
    const isDark = State.get('theme') === 'dark';
    document.getElementById('theme-toggle-settings').classList.toggle('on', isDark);
  }

  // ---- MODAL ----
  function openModal() {
    document.getElementById('modal-overlay').classList.remove('hidden');
    document.getElementById('kb-name-input').focus();
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    document.getElementById('modal-overlay').classList.add('hidden');
    document.getElementById('kb-name-input').value = '';
    document.getElementById('kb-desc-input').value = '';
    document.body.style.overflow = '';
  }

  // ---- PAGE SWITCHING ----
  function showPage(page) {
    const pages = ['page-home', 'page-dashboard', 'page-kb-detail', 'page-history', 'page-guide'];
    pages.forEach(id => {
      document.getElementById(id).classList.toggle('hidden', id !== `page-${page}`);
    });
    window.scrollTo(0, 0);
  }

  // ---- INPUT STATE ----
  function setInputDisabled(disabled) {
    const input = document.getElementById('chat-input');
    const btn   = document.getElementById('send-btn');
    input.disabled = disabled;
    btn.disabled   = disabled || !input.value.trim();
    if (!disabled) input.focus();
  }

  function clearInput() {
    const input = document.getElementById('chat-input');
    input.value = '';
    input.style.height = 'auto';
    document.getElementById('send-btn').disabled = true;
    document.getElementById('char-count').textContent = '';
  }

  // ---- THEME ----
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const isDark = theme === 'dark';
    document.getElementById('theme-toggle-settings').classList.toggle('on', isDark);
  }

  // ---- UPLOAD ZONE ----
  function setUploadZoneDragging(active) {
    document.getElementById('upload-zone').classList.toggle('drag-over', active);
  }

  // ---- UTILITIES ----
  function escHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g,'&amp;')
      .replace(/</g,'&lt;')
      .replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;');
  }

  function markdownToHtml(text) {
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
    const d = typeof ts === 'number' ? new Date(ts) : new Date(ts);
    if (isNaN(d)) return '';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  function formatDate(ts) {
    if (!ts) return '—';
    const d = typeof ts === 'number' ? new Date(ts) : new Date(ts);
    if (isNaN(d)) return '—';
    return d.toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
  }

  function formatSize(bytes) {
    if (!bytes) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function getFileTypeClass(extOrMime) {
    if (!extOrMime) return 'default';
    const s = extOrMime.toLowerCase();
    if (s.includes('pdf') || s === '.pdf') return 'pdf';
    if (s.includes('word') || s.includes('docx') || s === '.docx' || s === '.doc') return 'docx';
    if (s.includes('markdown') || s === '.md') return 'md';
    if (s.includes('text') || s === '.txt') return 'txt';
    return 'default';
  }

  function getFileTypeLabel(extOrMime) {
    if (!extOrMime) return '?';
    const s = extOrMime.toLowerCase();
    if (s.includes('pdf') || s === '.pdf') return 'PDF';
    if (s.includes('word') || s.includes('docx') || s === '.docx') return 'DOC';
    if (s.includes('markdown') || s === '.md') return 'MD';
    if (s.includes('text') || s === '.txt') return 'TXT';
    return s.replace('.','').toUpperCase().slice(0, 4);
  }

  function generateId() {
    return `id_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  return {
    toast,
    renderKBList,
    renderMessages,
    createMessageEl,
    buildSourcesButtonHtml,
    openSourcesDrawer,
    closeSourcesDrawer,
    renderKBDetail,
    renderKBDetailSkeleton,
    renderHistoryPage,
    renderHistorySkeleton,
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
    showPage,
    applyTheme,
    setInputDisabled,
    clearInput,
    setUploadZoneDragging,
    escHtml,
    markdownToHtml,
    formatTime,
    formatDate,
    formatSize,
    getFileTypeClass,
    getFileTypeLabel,
    generateId,
  };
})();
