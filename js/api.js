/**
 * Pekoba — api.js
 * API client — connects to the FastAPI backend.
 *
 * LOCAL DEV:  set API_BASE_URL to 'http://localhost:8000/api/v1'
 * PRODUCTION: set API_BASE_URL to your Render backend URL.
 */

const API_BASE_URL = 'https://pekoba.onrender.com/api/v1'; // <-- change for local dev

// ---- User identity (persisted in localStorage) ----
function getUserId() {
  let uid = localStorage.getItem('pekoba_user_id');
  if (!uid) {
    uid = crypto.randomUUID();
    localStorage.setItem('pekoba_user_id', uid);
  }
  return uid;
}

const API = (() => {

  // ---- Core fetch wrapper ----
  async function request(method, path, body = null, isFormData = false) {
    const userId = getUserId();
    const headers = isFormData
      ? { 'X-User-ID': userId }
      : { 'Content-Type': 'application/json', 'X-User-ID': userId };

    const opts = { method, headers };
    if (body) {
      opts.body = isFormData ? body : JSON.stringify(body);
    }
    const res = await fetch(`${API_BASE_URL}${path}`, opts);
    if (!res.ok) {
      let detail = `Server error (${res.status})`;
      try {
        const err = await res.json();
        detail = err.detail || detail;
      } catch (_) { /* ignore */ }
      throw new Error(detail);
    }
    return res.json();
  }

  return {
    // ---- Knowledge Bases ----

    /** GET /kb — list all knowledge bases */
    async listKBs() {
      return request('GET', '/kb');
    },

    /** POST /kb — create a knowledge base */
    async createKB(name, description = '') {
      return request('POST', '/kb', { name, description });
    },

    /** GET /kb/:id — get single knowledge base */
    async getKB(kbId) {
      return request('GET', `/kb/${kbId}`);
    },

    /** DELETE /kb/:id — delete a knowledge base */
    async deleteKB(kbId) {
      return request('DELETE', `/kb/${kbId}`);
    },

    // ---- Documents ----

    /**
     * POST /upload — upload a file (multipart/form-data)
     * @param {string} kbId
     * @param {File[]} files
     */
    async upload(kbId, files) {
      const results = [];
      for (const file of Array.from(files)) {
        const form = new FormData();
        form.append('file', file);
        form.append('knowledge_base_id', kbId);
        const meta = await request('POST', '/upload', form, true);
        results.push(meta);
      }
      return { success: true, processed: results };
    },

    /** GET /documents/:kbId — list documents for a KB */
    async getDocuments(kbId) {
      return request('GET', `/documents/${kbId}`);
    },

    /** DELETE /documents/:docId — delete a document */
    async deleteDocument(docId) {
      return request('DELETE', `/documents/${docId}`);
    },

    // ---- Chat ----

    /**
     * POST /chat — send a message, receive a reply
     * @param {string} kbId
     * @param {string} message
     */
    async chat(kbId, message) {
      return request('POST', '/chat', {
        knowledge_base_id: kbId,
        message,
      });
    },

    /** GET /chat — all conversations summary (for history page) */
    async listAllConversations() {
      return request('GET', '/chat');
    },

    /** GET /chat/:kbId — full conversation history */
    async getChatHistory(kbId) {
      return request('GET', `/chat/${kbId}`);
    },

    /** DELETE /chat/:kbId — clear chat history */
    async clearChatHistory(kbId) {
      return request('DELETE', `/chat/${kbId}`);
    },

    // ---- Reindex ----

    /** POST /reindex/:kbId — trigger re-indexing */
    async reindex(kbId) {
      return request('POST', `/reindex/${kbId}`);
    },

    // ---- Health ----

    /** GET /health — check backend connectivity */
    async health() {
      return request('GET', '/health');
    },

    // ---- Conversations (History page) ----

    /** GET /conversations — list all KBs that have chat history */
    async listAllConversations() {
      return request('GET', '/conversations');
    },
  };
})();

