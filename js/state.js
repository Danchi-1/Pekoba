/**
 * Pekoba — state.js
 * Central state management (observable store pattern)
 */

const State = (() => {
  // ---- Initial State ----
  const _state = {
    currentPage: 'home',          // 'home' | 'dashboard'
    theme: localStorage.getItem('pekoba_theme') || 'light',

    knowledgeBases: [
      { id: 'kb_1', name: 'Research Papers', description: 'Academic research & papers', docCount: 3, emoji: '📚' },
      { id: 'kb_2', name: 'Project Docs',    description: 'Internal project documentation', docCount: 5, emoji: '📁' },
    ],
    activeKBId: null,

    documents: {},          // { [kbId]: [ { id, name, size, type, uploadedAt } ] }
    chatHistory: {},        // { [kbId]: [ { role, content, sources, timestamp } ] }

    isLoading: false,       // AI response loading
    isIndexing: false,      // Document indexing in progress

    settingsOpen: false,
    modalOpen: false,
  };

  const _listeners = {};

  // ---- Helpers ----
  function _notify(key) {
    (_listeners[key] || []).forEach(fn => fn(_state[key]));
    (_listeners['*'] || []).forEach(fn => fn(_state));
  }

  // ---- Public API ----
  return {
    get(key) {
      return key ? _state[key] : { ..._state };
    },

    set(key, value) {
      if (_state[key] === value) return;
      _state[key] = value;
      _notify(key);

      // Persist theme
      if (key === 'theme') {
        localStorage.setItem('pekoba_theme', value);
      }
    },

    on(key, fn) {
      if (!_listeners[key]) _listeners[key] = [];
      _listeners[key].push(fn);
    },

    off(key, fn) {
      if (!_listeners[key]) return;
      _listeners[key] = _listeners[key].filter(f => f !== fn);
    },

    // ---- KB helpers ----
    getActiveKB() {
      return _state.knowledgeBases.find(kb => kb.id === _state.activeKBId) || null;
    },

    addKB(kb) {
      _state.knowledgeBases = [..._state.knowledgeBases, kb];
      _notify('knowledgeBases');
    },

    removeKB(id) {
      _state.knowledgeBases = _state.knowledgeBases.filter(kb => kb.id !== id);
      if (_state.activeKBId === id) _state.activeKBId = null;
      delete _state.documents[id];
      delete _state.chatHistory[id];
      _notify('knowledgeBases');
      _notify('activeKBId');
    },

    // ---- Document helpers ----
    getDocuments(kbId) {
      return _state.documents[kbId] || [];
    },

    addDocument(kbId, doc) {
      if (!_state.documents[kbId]) _state.documents[kbId] = [];
      _state.documents[kbId] = [..._state.documents[kbId], doc];
      // Update KB doc count
      const kb = _state.knowledgeBases.find(k => k.id === kbId);
      if (kb) {
        kb.docCount = _state.documents[kbId].length;
        _notify('knowledgeBases');
      }
      _notify('documents');
    },

    removeDocument(kbId, docId) {
      if (!_state.documents[kbId]) return;
      _state.documents[kbId] = _state.documents[kbId].filter(d => d.id !== docId);
      const kb = _state.knowledgeBases.find(k => k.id === kbId);
      if (kb) {
        kb.docCount = _state.documents[kbId].length;
        _notify('knowledgeBases');
      }
      _notify('documents');
    },

    clearDocuments(kbId) {
      _state.documents[kbId] = [];
      const kb = _state.knowledgeBases.find(k => k.id === kbId);
      if (kb) { kb.docCount = 0; _notify('knowledgeBases'); }
      _notify('documents');
    },

    // ---- Chat helpers ----
    getMessages(kbId) {
      return _state.chatHistory[kbId] || [];
    },

    addMessage(kbId, msg) {
      if (!_state.chatHistory[kbId]) _state.chatHistory[kbId] = [];
      _state.chatHistory[kbId] = [..._state.chatHistory[kbId], msg];
      _notify('chatHistory');
    },

    clearChat(kbId) {
      _state.chatHistory[kbId] = [];
      _notify('chatHistory');
    },
  };
})();
