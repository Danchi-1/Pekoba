/**
 * Pekoba — app.js
 * Main application controller — bootstraps the app and wires all events
 */

(function () {
  'use strict';

  // ============================================================
  // INIT
  // ============================================================
  function init() {
    applyInitialTheme();
    UI.showPage(State.get('currentPage'));
    renderAll();
    bindEvents();
  }

  function applyInitialTheme() {
    UI.applyTheme(State.get('theme'));
  }

  function renderAll() {
    const activeId = State.get('activeKBId');
    UI.renderKBList(State.get('knowledgeBases'), activeId);
    const activeKB = State.getActiveKB();
    UI.updateChatHeader(activeKB);
    if (activeKB) {
      UI.renderMessages(State.getMessages(activeKB.id));
      UI.renderFileList(State.getDocuments(activeKB.id));
    } else {
      UI.renderMessages([]);
      UI.renderFileList([]);
    }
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
  function goToDashboard() {
    State.set('currentPage', 'dashboard');
    UI.showPage('dashboard');
    // Auto-select first KB if none active
    if (!State.get('activeKBId')) {
      const kbs = State.get('knowledgeBases');
      if (kbs.length) selectKB(kbs[0].id);
    }
  }

  function goToHome() {
    State.set('currentPage', 'home');
    UI.showPage('home');
  }

  // ============================================================
  // KNOWLEDGE BASE
  // ============================================================
  function selectKB(id) {
    State.set('activeKBId', id);
    const kb = State.getActiveKB();
    UI.renderKBList(State.get('knowledgeBases'), id);
    UI.updateChatHeader(kb);
    UI.renderMessages(State.getMessages(id));
    UI.renderFileList(State.getDocuments(id));
    UI.clearInput();
  }

  function createKB() {
    const nameInput = document.getElementById('kb-name-input');
    const descInput = document.getElementById('kb-desc-input');
    const name = nameInput.value.trim();
    if (!name) {
      nameInput.focus();
      nameInput.style.borderColor = '#f87171';
      setTimeout(() => nameInput.style.borderColor = '', 2000);
      return;
    }
    const emojis = ['📚','📁','🗂️','📝','🔬','💼','🌐','💡','🎯','📊'];
    const kb = {
      id: UI.generateId(),
      name,
      description: descInput.value.trim() || '',
      docCount: 0,
      emoji: emojis[Math.floor(Math.random() * emojis.length)],
    };
    State.addKB(kb);
    UI.closeModal();
    selectKB(kb.id);
    UI.toast(`Knowledge base "${name}" created.`, 'success');
  }

  function deleteKB(id) {
    const kb = State.get('knowledgeBases').find(k => k.id === id);
    if (!kb) return;
    if (!confirm(`Delete "${kb.name}"? This cannot be undone.`)) return;
    State.removeKB(id);
    UI.renderKBList(State.get('knowledgeBases'), State.get('activeKBId'));
    if (!State.getActiveKB()) {
      UI.updateChatHeader(null);
      UI.renderMessages([]);
      UI.renderFileList([]);
    }
    UI.toast(`"${kb.name}" deleted.`, 'info');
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

    // Add user message
    const userMsg = { role: 'user', content: text.trim(), timestamp: Date.now() };
    State.addMessage(kbId, userMsg);
    UI.renderMessages(State.getMessages(kbId));

    // Set loading state
    State.set('isLoading', true);
    UI.setInputDisabled(true);
    UI.setStatus('loading');
    UI.clearInput();
    const typingEl = UI.appendTypingIndicator();

    try {
      const history = State.getMessages(kbId);
      const response = await API.chat(kbId, text.trim(), history);
      UI.removeTypingIndicator();

      const aiMsg = {
        role: 'assistant',
        content: response.answer,
        sources: response.sources || [],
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

  function clearChat() {
    const kbId = State.get('activeKBId');
    if (!kbId) return;
    State.clearChat(kbId);
    UI.renderMessages([]);
  }

  // ============================================================
  // DOCUMENTS
  // ============================================================
  async function handleFileUpload(files) {
    const kbId = State.get('activeKBId');
    if (!kbId) {
      UI.toast('Select a Knowledge Base before uploading.', 'error');
      return;
    }
    if (!files || !files.length) return;

    const fileArray = Array.from(files);
    UI.setStatus('indexing');

    // Show upload progress bar
    const zone = document.getElementById('upload-zone');
    const progressHtml = `<div class="upload-progress" id="upload-progress"><div class="upload-progress-bar" id="upload-bar" style="width:0%"></div></div>`;
    zone.insertAdjacentHTML('afterend', progressHtml);

    const progressBar = document.getElementById('upload-bar');
    let progress = 0;
    const progressInterval = setInterval(() => {
      progress = Math.min(progress + Math.random() * 15, 90);
      if (progressBar) progressBar.style.width = progress + '%';
    }, 200);

    try {
      await API.upload(kbId, fileArray);

      clearInterval(progressInterval);
      if (progressBar) progressBar.style.width = '100%';

      // Add to state
      fileArray.forEach(file => {
        State.addDocument(kbId, {
          id: UI.generateId(),
          name: file.name,
          size: file.size,
          type: file.type,
          uploadedAt: Date.now(),
        });
      });

      UI.renderFileList(State.getDocuments(kbId));
      UI.renderKBList(State.get('knowledgeBases'), kbId);
      UI.toast(`${fileArray.length} file${fileArray.length !== 1 ? 's' : ''} uploaded & indexed.`, 'success');
      UI.setStatus('ready');
    } catch (err) {
      clearInterval(progressInterval);
      UI.toast(err.message || 'Upload failed.', 'error');
      UI.setStatus('error');
      setTimeout(() => UI.setStatus('ready'), 3000);
    } finally {
      const bar = document.getElementById('upload-progress');
      if (bar) setTimeout(() => bar.remove(), 600);
    }
  }

  function removeDocument(docId) {
    const kbId = State.get('activeKBId');
    if (!kbId) return;
    State.removeDocument(kbId, docId);
    UI.renderFileList(State.getDocuments(kbId));
    UI.renderKBList(State.get('knowledgeBases'), kbId);
    UI.toast('Document removed.', 'info');
  }

  function clearAllDocuments() {
    const kbId = State.get('activeKBId');
    if (!kbId) return;
    const docs = State.getDocuments(kbId);
    if (!docs.length) return;
    if (!confirm('Remove all documents from this knowledge base?')) return;
    State.clearDocuments(kbId);
    UI.renderFileList([]);
    UI.renderKBList(State.get('knowledgeBases'), kbId);
    UI.toast('All documents cleared.', 'info');
  }

  async function reindexDocuments() {
    const kbId = State.get('activeKBId');
    if (!kbId) return;
    const docs = State.getDocuments(kbId);
    if (!docs.length) {
      UI.toast('No documents to re-index.', 'info');
      return;
    }
    UI.setStatus('indexing');
    try {
      await API.reindex(kbId);
      UI.toast('Knowledge base re-indexed successfully.', 'success');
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
    if (!confirm('Clear all conversation memory? Chat history will be erased.')) return;
    try {
      await API.clearMemory();
      // Clear all chat histories
      State.get('knowledgeBases').forEach(kb => State.clearChat(kb.id));
      const kbId = State.get('activeKBId');
      if (kbId) UI.renderMessages([]);
      UI.toast('Memory cleared successfully.', 'success');
    } catch (err) {
      UI.toast('Failed to clear memory.', 'error');
    }
  }

  async function resetKnowledgeBase() {
    const kb = State.getActiveKB();
    if (!kb) { UI.toast('No active knowledge base.', 'error'); return; }
    if (!confirm(`Reset "${kb.name}"? All documents and chat history will be permanently deleted.`)) return;
    try {
      await API.resetKB(kb.id);
      State.clearDocuments(kb.id);
      State.clearChat(kb.id);
      kb.docCount = 0;
      UI.renderFileList([]);
      UI.renderMessages([]);
      UI.renderKBList(State.get('knowledgeBases'), kb.id);
      UI.toast(`"${kb.name}" has been reset.`, 'success');
    } catch (err) {
      UI.toast('Reset failed. Please try again.', 'error');
    }
  }

  // ============================================================
  // EVENT BINDING
  // ============================================================
  function bindEvents() {

    // ---- THEME TOGGLES ----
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
    document.getElementById('home-logo-link').addEventListener('click', e => { e.preventDefault(); });

    // Sidebar logo → home
    const sidebarLogo = document.getElementById('sidebar-logo-btn');
    sidebarLogo.addEventListener('click', goToHome);
    sidebarLogo.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') goToHome(); });

    // Smooth anchor scroll for nav links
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

    // ---- KB LIST ----
    document.getElementById('kb-list').addEventListener('click', e => {
      const item = e.target.closest('.kb-item');
      const del  = e.target.closest('.kb-item-delete');
      if (del) { e.stopPropagation(); deleteKB(del.dataset.kbId); return; }
      if (item) selectKB(item.dataset.kbId);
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
      // Auto-resize
      chatInput.style.height = 'auto';
      chatInput.style.height = Math.min(chatInput.scrollHeight, 160) + 'px';
      // Enable/disable send
      const hasText = chatInput.value.trim().length > 0;
      sendBtn.disabled = !hasText || State.get('isLoading');
      // Char count (show when > 200)
      const len = chatInput.value.length;
      const ccEl = document.getElementById('char-count');
      ccEl.textContent = len > 200 ? len : '';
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
    document.getElementById('reindex-btn').addEventListener('click', reindexDocuments);

    // ---- SUGGESTION CHIPS ----
    document.getElementById('chat-body').addEventListener('click', e => {
      const chip = e.target.closest('.chip');
      if (chip) {
        chatInput.value = chip.dataset.prompt;
        chatInput.dispatchEvent(new Event('input'));
        chatInput.focus();
      }
      // Sources toggle
      const toggle = e.target.closest('.sources-toggle');
      if (toggle) {
        const list = toggle.nextElementSibling;
        const isOpen = list.classList.toggle('open');
        toggle.setAttribute('aria-expanded', isOpen);
      }
    });

    // ---- FILE UPLOAD ----
    const fileInput = document.getElementById('file-input');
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

    // ---- FILE LIST ----
    document.getElementById('file-list').addEventListener('click', e => {
      const btn = e.target.closest('.file-remove');
      if (btn) removeDocument(btn.dataset.docId);
    });

    document.getElementById('clear-docs-btn').addEventListener('click', clearAllDocuments);

    // ---- SETTINGS ACTIONS ----
    document.getElementById('clear-memory-btn').addEventListener('click', clearMemory);
    document.getElementById('reset-kb-btn').addEventListener('click', resetKnowledgeBase);

    // Profile name save on blur
    document.getElementById('profile-name').addEventListener('blur', e => {
      UI.toast('Display name updated.', 'success');
    });

    // Escape key closes panels/modals
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (!document.getElementById('modal-overlay').classList.contains('hidden')) {
          UI.closeModal();
        } else if (document.getElementById('settings-panel').classList.contains('open')) {
          UI.closeSettings();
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
