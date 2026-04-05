/**
 * Pekoba — app.js
 * Main application controller — bootstraps the app and wires all events.
 * All KB / document / chat operations hit the real backend API.
 */

(function () {
  'use strict';

  // ============================================================
  // INIT
  // ============================================================
  async function init() {
    applyInitialTheme();
    UI.showPage('home');
    bindEvents();
  }

  function applyInitialTheme() {
    UI.applyTheme(State.get('theme'));
  }

  // ============================================================
  // THEME
  // ============================================================
  function toggleTheme() {
    const next = State.get('theme') === 'light' ? 'dark' : 'light';
    State.set('theme', next);
    UI.applyTheme(next);
    UI.syncThemeToggle();
  }

  // ============================================================
  // PAGE NAVIGATION
  // ============================================================
  async function goToDashboard() {
    closeDrawers();
    State.set('currentPage', 'dashboard');
    UI.showPage('dashboard');
    await loadKBList();
  }

  function goToHome() {
    closeDrawers();
    State.set('currentPage', 'home');
    UI.showPage('home');
  }

  async function goToKBDetail(kbId) {
    const kbs = State.get('knowledgeBases');
    const kb  = kbs.find(k => k.id === kbId) || State.getActiveKB();
    if (!kb) return;

    State.set('detailKBId', kbId);
    State.set('currentPage', 'kb-detail');
    UI.showPage('kb-detail');
    UI.renderKBDetail(kb, []);
    UI.renderKBDetailSkeleton();

    try {
      const data = await API.getDocuments(kbId);
      const docs = data.documents || [];
      State.set('detailDocs', docs);
      UI.renderKBDetail(kb, docs);
    } catch (err) {
      UI.toast('Failed to load documents.', 'error');
      UI.renderKBDetail(kb, []);
    }
  }

  function goBackFromKBDetail() {
    UI.showPage('dashboard');
    State.set('currentPage', 'dashboard');
  }

  async function goToHistory() {
    closeDrawers();
    State.set('currentPage', 'history');
    UI.showPage('history');
    UI.renderHistorySkeleton();

    try {
      const data = await API.listAllConversations();
      UI.renderHistoryPage(data.conversations || []);
    } catch (err) {
      UI.toast('Failed to load history.', 'error');
      UI.renderHistoryPage([]);
    }
  }

  function goBackFromHistory() {
    UI.showPage('dashboard');
    State.set('currentPage', 'dashboard');
  }

  async function goToGuide() {
    closeDrawers();
    State.set('currentPage', 'guide');
    UI.showPage('guide');
  }

  function goBackFromGuide() {
    UI.showPage('dashboard');
    State.set('currentPage', 'dashboard');
  }

  // ============================================================
  // KNOWLEDGE BASES
  // ============================================================
  async function loadKBList() {
    try {
      const data = await API.listKBs();
      const kbs  = (data.knowledge_bases || []).map(kb => ({
        id:          kb.id,
        name:        kb.name,
        description: kb.description || '',
        docCount:    (kb.documents || []).length,
        emoji:       pickEmoji(kb.name),
      }));
      State.set('knowledgeBases', kbs);
      const activeId = State.get('activeKBId');
      UI.renderKBList(kbs, activeId);
      // Re-select active KB if still valid
      if (activeId && kbs.find(k => k.id === activeId)) {
        selectKB(activeId, /* skipLoad */ true);
      } else if (!activeId && kbs.length) {
        selectKB(kbs[0].id);
      } else {
        UI.updateChatHeader(null);
        UI.renderMessages([]);
        UI.renderFileList([]);
      }
    } catch (err) {
      UI.toast('Could not reach server. Is it running?', 'error');
    }
  }

  async function selectKB(id, skipLoad = false) {
    closeDrawers();       // close sidebar after picking a KB on mobile
    State.set('activeKBId', id);
    const kb = State.get('knowledgeBases').find(k => k.id === id) || null;
    UI.renderKBList(State.get('knowledgeBases'), id);
    UI.updateChatHeader(kb);
    UI.clearInput();

    // Load chat history from API
    try {
      const hData = await API.getChatHistory(id);
      const msgs  = (hData.messages || []).map(normaliseMsg);
      State.set('chatHistory', { ...State.get('chatHistory'), [id]: msgs });
      UI.renderMessages(msgs);
    } catch (_) {
      UI.renderMessages([]);
    }

    if (!skipLoad) {
      // Load docs for sidebar panel
      try {
        const dData = await API.getDocuments(id);
        const docs  = dData.documents || [];
        State.set('documents', { ...State.get('documents'), [id]: docs });
        UI.renderFileList(docs);
      } catch (_) {
        UI.renderFileList([]);
      }
    } else {
      UI.renderFileList(State.getDocuments(id));
    }
  }

  async function createKB() {
    const nameInput = document.getElementById('kb-name-input');
    const descInput = document.getElementById('kb-desc-input');
    const name = nameInput.value.trim();
    if (!name) {
      nameInput.focus();
      nameInput.style.borderColor = '#f87171';
      setTimeout(() => nameInput.style.borderColor = '', 2000);
      return;
    }

    const createBtn = document.getElementById('create-kb-btn');
    createBtn.disabled = true;
    createBtn.textContent = 'Creating…';

    try {
      const kb = await API.createKB(name, descInput.value.trim());
      const newKB = {
        id:          kb.id,
        name:        kb.name,
        description: kb.description || '',
        docCount:    0,
        emoji:       pickEmoji(kb.name),
      };
      State.addKB(newKB);
      UI.renderKBList(State.get('knowledgeBases'), newKB.id);
      UI.closeModal();
      selectKB(newKB.id);
      UI.toast(`Knowledge base "${name}" created.`, 'success');
    } catch (err) {
      UI.toast(err.message || 'Failed to create knowledge base.', 'error');
    } finally {
      createBtn.disabled = false;
      createBtn.textContent = 'Create Knowledge Base';
    }
  }

  async function deleteKB(id) {
    const kb = State.get('knowledgeBases').find(k => k.id === id);
    if (!kb) return;
    if (!confirm(`Delete "${kb.name}"? This cannot be undone.`)) return;

    try {
      await API.deleteKB(id);
      State.removeKB(id);
      UI.renderKBList(State.get('knowledgeBases'), State.get('activeKBId'));
      if (!State.getActiveKB()) {
        UI.updateChatHeader(null);
        UI.renderMessages([]);
        UI.renderFileList([]);
      }
      UI.toast(`"${kb.name}" deleted.`, 'info');
    } catch (err) {
      UI.toast(err.message || 'Failed to delete KB.', 'error');
    }
  }

  // ============================================================
  // CHAT
  // ============================================================
  async function sendMessage(text) {
    const kbId = State.get('activeKBId');
    if (!kbId || !text.trim() || State.get('isLoading')) return;

    const kb = State.getActiveKB();
    if (!kb) {
      UI.toast('Please select a Knowledge Base first.', 'error');
      return;
    }

    // Optimistically append user message
    const userMsg = { role: 'user', content: text.trim(), timestamp: Date.now() };
    State.addMessage(kbId, userMsg);
    UI.renderMessages(State.getMessages(kbId));

    State.set('isLoading', true);
    UI.setInputDisabled(true);
    UI.setStatus('loading');
    UI.clearInput();
    UI.appendTypingIndicator();

    try {
      const response = await API.chat(kbId, text.trim());
      UI.removeTypingIndicator();

      // API returns { reply, sources, knowledge_base_id, message_id }
      const aiMsg = {
        role:      'assistant',
        content:   response.reply,
        sources:   response.sources || [],
        timestamp: Date.now(),
      };
      State.addMessage(kbId, aiMsg);
      UI.renderMessages(State.getMessages(kbId));
      UI.setStatus('ready');
    } catch (err) {
      UI.removeTypingIndicator();
      UI.toast(err.message || 'Something went wrong. Please try again.', 'error');
      UI.setStatus('error');
      setTimeout(() => UI.setStatus('ready'), 3000);
    } finally {
      State.set('isLoading', false);
      UI.setInputDisabled(false);
    }
  }

  async function clearChat() {
    const kbId = State.get('activeKBId');
    if (!kbId) return;
    try {
      await API.clearChatHistory(kbId);
      State.clearChat(kbId);
      UI.renderMessages([]);
      UI.toast('Chat history cleared.', 'info');
    } catch (err) {
      UI.toast('Failed to clear chat.', 'error');
    }
  }

  // ============================================================
  // DOCUMENTS
  // ============================================================
  async function handleFileUpload(files, targetKbId = null) {
    const kbId = targetKbId || State.get('activeKBId');
    if (!kbId) {
      UI.toast('Select a Knowledge Base before uploading.', 'error');
      return;
    }
    if (!files || !files.length) return;

    const fileArray = Array.from(files);
    UI.setStatus('indexing');

    // Progress bar (chat area upload zone only)
    const zone = document.getElementById('upload-zone');
    if (zone) {
      zone.insertAdjacentHTML('afterend', `<div class="upload-progress" id="upload-progress"><div class="upload-progress-bar" id="upload-bar" style="width:0%"></div></div>`);
    }
    const progressBar = document.getElementById('upload-bar');
    let progress = 0;
    const ticker = setInterval(() => {
      progress = Math.min(progress + Math.random() * 15, 90);
      if (progressBar) progressBar.style.width = progress + '%';
    }, 200);

    try {
      const result = await API.upload(kbId, fileArray);
      clearInterval(ticker);
      if (progressBar) progressBar.style.width = '100%';

      // Reload documents from API (server-assigned IDs)
      const dData = await API.getDocuments(kbId);
      const docs  = dData.documents || [];
      State.set('documents', { ...State.get('documents'), [kbId]: docs });

      // Update KB doc count
      const kbs = State.get('knowledgeBases').map(k =>
        k.id === kbId ? { ...k, docCount: docs.length } : k
      );
      State.set('knowledgeBases', kbs);

      UI.renderFileList(docs);
      UI.renderKBList(State.get('knowledgeBases'), kbId);

      // If we're on the detail page for this KB, refresh the table too
      if (State.get('detailKBId') === kbId) {
        const kb = kbs.find(k => k.id === kbId);
        if (kb) UI.renderKBDetail(kb, docs);
      }

      UI.toast(`${fileArray.length} file${fileArray.length !== 1 ? 's' : ''} uploaded & indexing.`, 'success');
      UI.setStatus('ready');
    } catch (err) {
      clearInterval(ticker);
      UI.toast(err.message || 'Upload failed.', 'error');
      UI.setStatus('error');
      setTimeout(() => UI.setStatus('ready'), 3000);
    } finally {
      const bar = document.getElementById('upload-progress');
      if (bar) setTimeout(() => bar.remove(), 600);
    }
  }

  async function removeDocument(docId, kbId = null) {
    const activeKbId = kbId || State.get('activeKBId');
    if (!activeKbId) return;
    if (!confirm('Remove this document? It will be un-indexed.')) return;
    try {
      await API.deleteDocument(docId);
      // Refresh document list
      const dData = await API.getDocuments(activeKbId);
      const docs  = dData.documents || [];
      State.set('documents', { ...State.get('documents'), [activeKbId]: docs });
      const kbs = State.get('knowledgeBases').map(k =>
        k.id === activeKbId ? { ...k, docCount: docs.length } : k
      );
      State.set('knowledgeBases', kbs);
      UI.renderFileList(docs);
      UI.renderKBList(kbs, State.get('activeKBId'));
      // Refresh detail table if visible
      if (State.get('detailKBId') === activeKbId) {
        const kb = kbs.find(k => k.id === activeKbId);
        if (kb) UI.renderKBDetail(kb, docs);
      }
      UI.toast('Document removed.', 'info');
    } catch (err) {
      UI.toast(err.message || 'Failed to delete document.', 'error');
    }
  }

  async function reindexDocuments(kbId = null) {
    const id = kbId || State.get('activeKBId');
    if (!id) return;
    const docs = State.getDocuments(id);
    if (!docs.length) {
      UI.toast('No documents to re-index.', 'info');
      return;
    }
    UI.setStatus('indexing');
    try {
      await API.reindex(id);
      UI.toast('Re-indexing started in background.', 'success');
      UI.setStatus('ready');
    } catch (err) {
      UI.toast(err.message || 'Re-indexing failed.', 'error');
      UI.setStatus('error');
      setTimeout(() => UI.setStatus('ready'), 3000);
    }
  }

  // ============================================================
  // SETTINGS ACTIONS
  // ============================================================
  async function clearMemory() {
    if (!confirm('Clear all conversation history for the active KB?')) return;
    const kbId = State.get('activeKBId');
    if (!kbId) { UI.toast('No active KB.', 'info'); return; }
    try {
      await API.clearChatHistory(kbId);
      State.clearChat(kbId);
      UI.renderMessages([]);
      UI.toast('Chat history cleared.', 'success');
    } catch (err) {
      UI.toast('Failed to clear memory.', 'error');
    }
  }

  async function resetKnowledgeBase() {
    const kb = State.getActiveKB();
    if (!kb) { UI.toast('No active knowledge base.', 'error'); return; }
    if (!confirm(`Delete "${kb.name}"? All documents and chat history will be permanently deleted.`)) return;
    try {
      await API.deleteKB(kb.id);
      State.removeKB(kb.id);
      UI.renderKBList(State.get('knowledgeBases'), null);
      UI.updateChatHeader(null);
      UI.renderMessages([]);
      UI.renderFileList([]);
      UI.toast(`"${kb.name}" has been deleted.`, 'success');
    } catch (err) {
      UI.toast('Reset failed. Please try again.', 'error');
    }
  }

  // ============================================================
  // HELPERS
  // ============================================================
  function normaliseMsg(m) {
    return {
      id:        m.id,
      role:      m.role,
      content:   m.content,
      sources:   m.sources || [],
      timestamp: m.timestamp,
    };
  }

  function pickEmoji(name) {
    const pool = ['📚','📁','🗂️','📝','🔬','💼','🌐','💡','🎯','📊'];
    // Deterministic based on name char codes so it's stable across navigations
    const idx = [...(name || '')].reduce((acc, c) => acc + c.charCodeAt(0), 0) % pool.length;
    return pool[idx];
  }

  // ============================================================
  // MOBILE DRAWER HELPERS
  // ============================================================
  const _layout = document.getElementById('layout');

  function toggleSidebar() {
    const isOpen = _layout.classList.toggle('sidebar-open');
    _layout.classList.remove('docs-open');   // only one drawer at a time
    document.body.style.overflow = isOpen ? 'hidden' : '';
  }

  function toggleDocs() {
    const isOpen = _layout.classList.toggle('docs-open');
    _layout.classList.remove('sidebar-open');
    document.body.style.overflow = isOpen ? 'hidden' : '';
  }

  function closeDrawers() {
    _layout.classList.remove('sidebar-open', 'docs-open');
    document.body.style.overflow = '';
  }

  // ============================================================
  // EVENT BINDING
  // ============================================================
  function bindEvents() {

    // ---- THEME ----
    document.getElementById('theme-toggle-home').addEventListener('click', toggleTheme);
    document.getElementById('theme-toggle-settings').addEventListener('click', toggleTheme);

    // ---- AVATAR / SETTINGS ----
    document.getElementById('home-avatar-btn').addEventListener('click', UI.openSettings);
    document.getElementById('sidebar-avatar-btn').addEventListener('click', UI.openSettings);
    document.getElementById('close-settings-btn').addEventListener('click', UI.closeSettings);
    document.getElementById('settings-overlay').addEventListener('click', UI.closeSettings);

    // ---- NAVIGATION ----
    document.getElementById('hero-enter-btn').addEventListener('click', goToDashboard);
    document.getElementById('cta-open-btn').addEventListener('click', goToDashboard);
    document.getElementById('home-logo-link').addEventListener('click', e => e.preventDefault());

    const sidebarLogo = document.getElementById('sidebar-logo-btn');
    sidebarLogo.addEventListener('click', goToHome);
    sidebarLogo.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') goToHome(); });

    // History nav button
    document.getElementById('history-nav-btn').addEventListener('click', goToHistory);
    document.getElementById('history-back-btn').addEventListener('click', goBackFromHistory);
    document.getElementById('kb-detail-back-btn').addEventListener('click', goBackFromKBDetail);
    document.getElementById('guide-nav-btn').addEventListener('click', goToGuide);
    document.getElementById('guide-back-btn').addEventListener('click', goBackFromGuide);

    // Smooth nav links
    document.querySelectorAll('.nav-link').forEach(link => {
      link.addEventListener('click', e => {
        e.preventDefault();
        const target = document.querySelector(link.getAttribute('href'));
        if (target) target.scrollIntoView({ behavior: 'smooth' });
      });
    });

    // Navbar scroll effect
    window.addEventListener('scroll', () => {
      document.getElementById('navbar').style.boxShadow =
        window.scrollY > 10 ? 'var(--shadow-md)' : 'none';
    });

    // ---- MOBILE DRAWERS ----
    document.getElementById('mobile-menu-btn').addEventListener('click', toggleSidebar);
    document.getElementById('mobile-docs-btn').addEventListener('click', toggleDocs);
    document.getElementById('mobile-overlay').addEventListener('click', closeDrawers);

    // ---- KB LIST ----
    document.getElementById('kb-list').addEventListener('click', e => {
      const del    = e.target.closest('.kb-item-delete');
      const detail = e.target.closest('.kb-item-detail');
      const item   = e.target.closest('.kb-item');
      if (del)    { e.stopPropagation(); deleteKB(del.dataset.kbId); return; }
      if (detail) { e.stopPropagation(); goToKBDetail(detail.dataset.kbId); return; }
      if (item)   selectKB(item.dataset.kbId);
    });
    document.getElementById('kb-list').addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        const item = e.target.closest('.kb-item');
        if (item) selectKB(item.dataset.kbId);
      }
    });

    // ---- NEW KB MODAL ----
    document.getElementById('new-kb-btn').addEventListener('click', UI.openModal);
    document.getElementById('close-modal-btn').addEventListener('click', UI.closeModal);
    document.getElementById('cancel-modal-btn').addEventListener('click', UI.closeModal);
    document.getElementById('create-kb-btn').addEventListener('click', createKB);
    document.getElementById('modal-overlay').addEventListener('click', e => {
      if (e.target === document.getElementById('modal-overlay')) UI.closeModal();
    });
    document.getElementById('kb-name-input').addEventListener('keydown', e => {
      if (e.key === 'Enter') createKB();
    });

    // ---- CHAT INPUT ----
    const chatInput = document.getElementById('chat-input');
    const sendBtn   = document.getElementById('send-btn');

    chatInput.addEventListener('input', () => {
      chatInput.style.height = 'auto';
      chatInput.style.height = Math.min(chatInput.scrollHeight, 160) + 'px';
      const hasText = chatInput.value.trim().length > 0;
      sendBtn.disabled = !hasText || State.get('isLoading');
      const len = chatInput.value.length;
      document.getElementById('char-count').textContent = len > 200 ? len : '';
    });

    chatInput.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (!sendBtn.disabled) sendMessage(chatInput.value);
      }
    });
    sendBtn.addEventListener('click', () => {
      if (!sendBtn.disabled) sendMessage(chatInput.value);
    });

    // ---- CHAT ACTIONS ----
    document.getElementById('clear-chat-btn').addEventListener('click', clearChat);
    document.getElementById('reindex-btn').addEventListener('click', () => reindexDocuments());

    // ---- CHAT BODY — chips + sources toggle ----
    document.getElementById('chat-body').addEventListener('click', e => {
      const chip = e.target.closest('.chip');
      if (chip) {
        chatInput.value = chip.dataset.prompt;
        chatInput.dispatchEvent(new Event('input'));
        chatInput.focus();
        return;
      }
      const toggle = e.target.closest('.sources-toggle');
      if (toggle) {
        try {
          const raw = toggle.getAttribute('data-sources');
          const sources = JSON.parse(raw.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g,'<').replace(/&gt;/g,'>'));
          UI.openSourcesDrawer(sources);
        } catch (err) {
          console.warn('Could not parse sources', err);
        }
      }
    });

    // ---- SOURCES DRAWER ----
    document.getElementById('close-drawer-btn').addEventListener('click', UI.closeSourcesDrawer);
    document.getElementById('drawer-overlay').addEventListener('click', UI.closeSourcesDrawer);

    // ---- FILE UPLOAD (sidebar) ----
    const fileInput  = document.getElementById('file-input');
    const uploadZone = document.getElementById('upload-zone');

    fileInput.addEventListener('change', () => {
      if (fileInput.files.length) {
        handleFileUpload(fileInput.files);
        fileInput.value = '';
      }
    });

    uploadZone.addEventListener('dragover', e => { e.preventDefault(); UI.setUploadZoneDragging(true); });
    uploadZone.addEventListener('dragleave', e => {
      if (!uploadZone.contains(e.relatedTarget)) UI.setUploadZoneDragging(false);
    });
    uploadZone.addEventListener('drop', e => {
      e.preventDefault();
      UI.setUploadZoneDragging(false);
      if (e.dataTransfer.files.length) handleFileUpload(e.dataTransfer.files);
    });

    // ---- FILE LIST (sidebar) ----
    document.getElementById('file-list').addEventListener('click', e => {
      const btn = e.target.closest('.file-remove');
      if (btn) removeDocument(btn.dataset.docId);
    });

    document.getElementById('clear-docs-btn').addEventListener('click', async () => {
      const kbId = State.get('activeKBId');
      if (!kbId) return;
      const docs = State.getDocuments(kbId);
      if (!docs.length) return;
      if (!confirm('Remove all documents from this knowledge base?')) return;
      try {
        await Promise.all(docs.map(d => API.deleteDocument(d.id)));
        State.clearDocuments(kbId);
        UI.renderFileList([]);
        const kbs = State.get('knowledgeBases').map(k =>
          k.id === kbId ? { ...k, docCount: 0 } : k
        );
        State.set('knowledgeBases', kbs);
        UI.renderKBList(kbs, kbId);
        UI.toast('All documents cleared.', 'info');
      } catch (err) {
        UI.toast('Some deletions failed.', 'error');
      }
    });

    // ---- KB DETAIL PAGE ----
    document.getElementById('kb-detail-back-btn').addEventListener('click', goBackFromKBDetail);

    document.getElementById('detail-chat-btn').addEventListener('click', () => {
      const kbId = State.get('detailKBId');
      if (!kbId) return;
      goBackFromKBDetail();
      selectKB(kbId);
    });

    document.getElementById('detail-reindex-btn').addEventListener('click', () => {
      reindexDocuments(State.get('detailKBId'));
    });

    // Detail file upload
    const detailFileInput  = document.getElementById('detail-file-input');
    const detailUploadZone = document.getElementById('detail-upload-zone');

    detailFileInput.addEventListener('change', () => {
      if (detailFileInput.files.length) {
        handleFileUpload(detailFileInput.files, State.get('detailKBId'));
        detailFileInput.value = '';
      }
    });
    detailUploadZone.addEventListener('dragover', e => { e.preventDefault(); detailUploadZone.classList.add('drag-over'); });
    detailUploadZone.addEventListener('dragleave', e => {
      if (!detailUploadZone.contains(e.relatedTarget)) detailUploadZone.classList.remove('drag-over');
    });
    detailUploadZone.addEventListener('drop', e => {
      e.preventDefault();
      detailUploadZone.classList.remove('drag-over');
      if (e.dataTransfer.files.length) handleFileUpload(e.dataTransfer.files, State.get('detailKBId'));
    });

    // Detail table delete buttons (delegated)
    document.getElementById('detail-table-body').addEventListener('click', e => {
      const btn = e.target.closest('.detail-doc-delete');
      if (btn) removeDocument(btn.dataset.docId, State.get('detailKBId'));
    });

    // ---- HISTORY PAGE ----
    document.getElementById('history-back-btn').addEventListener('click', goBackFromHistory);
    document.getElementById('history-list').addEventListener('click', e => {
      const card = e.target.closest('.history-card');
      if (card) {
        const kbId = card.dataset.kbId;
        goToDashboard().then(() => selectKB(kbId));
      }
    });
    document.getElementById('history-list').addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        const card = e.target.closest('.history-card');
        if (card) {
          const kbId = card.dataset.kbId;
          goToDashboard().then(() => selectKB(kbId));
        }
      }
    });

    // ---- SETTINGS ACTIONS ----
    document.getElementById('clear-memory-btn').addEventListener('click', clearMemory);
    document.getElementById('reset-kb-btn').addEventListener('click', resetKnowledgeBase);

    document.getElementById('profile-name').addEventListener('blur', () => {
      UI.toast('Display name updated.', 'success');
    });

    // ---- ESCAPE KEY ----
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (_layout.classList.contains('sidebar-open') || _layout.classList.contains('docs-open')) {
          closeDrawers(); return;
        }
        if (!document.getElementById('modal-overlay').classList.contains('hidden')) {
          UI.closeModal();
        } else if (document.getElementById('settings-panel').classList.contains('open')) {
          UI.closeSettings();
        } else if (document.getElementById('sources-drawer').classList.contains('open')) {
          UI.closeSourcesDrawer();
        }
      }
    });
  }

  // ============================================================
  // BOOTSTRAP
  // ============================================================
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
