/**
 * Pekoba — api.js
 * Simulated API layer with realistic delays and mock responses
 */

const API = (() => {
  // Simulated delay helper
  const delay = (ms) => new Promise(res => setTimeout(res, ms));

  // Random delay within range [min, max] ms
  const randDelay = (min, max) => delay(min + Math.random() * (max - min));

  // ---- Mock AI responses ----
  const MOCK_ANSWERS = [
    {
      answer: `Based on the documents in this knowledge base, here's a comprehensive overview of the key insights:\n\n**Main Findings:** The analysis reveals several critical patterns that emerge across the source material. The primary themes center around structured knowledge management, efficiency gains, and systematic retrieval of contextual information.\n\n**Key Points:**\n- Documents indicate a consistent methodology across all source materials\n- Specific metrics show measurable improvements in knowledge retrieval speed\n- Cross-referencing between documents reveals complementary perspectives\n\nWould you like me to elaborate on any of these points?`,
      sources: [
        { file: 'Q3_Report_2024.pdf', snippet: '…the analysis clearly shows a 23% improvement in processing efficiency, with notable gains in the retrieval layer and indexing pipeline…' },
        { file: 'Research_Summary.md', snippet: '…cross-referencing multiple studies confirms that semantic retrieval outperforms keyword-based approaches by a significant margin…' },
      ]
    },
    {
      answer: `I found several relevant sections across your documents that address this topic directly.\n\n**Summary:** Your knowledge base contains detailed information on this subject. The documents collectively suggest a structured approach, beginning with data collection, followed by analysis and synthesis stages.\n\n**Important Details:**\n1. The first document outlines the theoretical framework\n2. Supporting documents provide empirical evidence and case studies\n3. Conclusions drawn are consistent across all referenced sources\n\nAll sources have been cited below for your reference.`,
      sources: [
        { file: 'Project_Brief.docx', snippet: '…the theoretical framework establishes a clear hierarchy of knowledge structures, enabling systematic retrieval and contextualization…' },
        { file: 'Meeting_Notes.txt', snippet: '…discussed and agreed upon the three-stage approach during the team sync on March 15th, with full alignment on priorities…' },
        { file: 'Technical_Spec.pdf', snippet: '…implementation follows the design patterns outlined in section 3.2, with particular attention to the indexing subsystem…' },
      ]
    },
    {
      answer: `Great question! Here's what your documents say about this:\n\n**Direct Answer:** The material in your knowledge base directly addresses this. According to the indexed documents, the recommended approach involves a multi-step process that prioritizes both accuracy and speed.\n\n**Context from Sources:**\nThe documents collectively establish clear best practices, including regular audits of source material, structured tagging for faster retrieval, and maintaining version history for all core documents.\n\n*Note: This answer is grounded exclusively in your uploaded documents.*`,
      sources: [
        { file: 'Best_Practices.pdf', snippet: '…regular audit schedules should be established at minimum on a quarterly basis to ensure consistency and currency of indexed materials…' },
      ]
    },
    {
      answer: `After searching through your knowledge base, I found the following relevant information:\n\n**Key Takeaway:** The documents provide a clear and consistent picture. There is strong consensus across multiple sources regarding this topic, with complementary data that reinforces the core conclusion.\n\n**What the Documents Say:**\n- Strong alignment between theoretical models and observed data\n- Practical recommendations are consistent with research findings\n- Implementation timelines have been validated against historical benchmarks\n\nFeel free to ask follow-up questions for deeper analysis.`,
      sources: [
        { file: 'Analysis_Report.pdf', snippet: '…alignment between theoretical predictions and empirical data exceeds 94%, providing high confidence in the recommended strategy…' },
        { file: 'Historical_Data.xlsx', snippet: '…benchmarks established over a 24-month period confirm the validity of proposed timelines and resource allocation models…' },
      ]
    }
  ];

  let _mockResponseIndex = 0;

  return {
    /**
     * Simulate POST /upload
     * @param {string} kbId
     * @param {File[]} files
     * @returns {Promise<{success: boolean, processed: string[]}>}
     */
    async upload(kbId, files) {
      await randDelay(800, 1800);
      // Simulate occasional failure (5% chance)
      if (Math.random() < 0.05) {
        throw new Error('Upload failed. Server temporarily unavailable.');
      }
      return {
        success: true,
        processed: files.map(f => f.name),
        kbId,
      };
    },

    /**
     * Simulate POST /chat
     * @param {string} kbId
     * @param {string} message
     * @param {Array} history
     * @returns {Promise<{answer: string, sources: Array}>}
     */
    async chat(kbId, message, history = []) {
      await randDelay(1500, 3200);
      if (Math.random() < 0.04) {
        throw new Error('Could not connect to Pekoba AI. Please try again.');
      }
      const response = MOCK_ANSWERS[_mockResponseIndex % MOCK_ANSWERS.length];
      _mockResponseIndex++;
      return { ...response };
    },

    /**
     * Simulate GET /documents
     * @param {string} kbId
     * @returns {Promise<Array>}
     */
    async getDocuments(kbId) {
      await randDelay(200, 500);
      return State.getDocuments(kbId);
    },

    /**
     * Simulate POST /reindex
     * @param {string} kbId
     * @returns {Promise<{success: boolean, message: string}>}
     */
    async reindex(kbId) {
      await randDelay(2000, 3500);
      if (Math.random() < 0.05) {
        throw new Error('Re-indexing failed. Please check your documents and try again.');
      }
      return { success: true, message: 'Knowledge base successfully re-indexed.' };
    },

    /**
     * Simulate POST /clear-memory
     * @returns {Promise<{success: boolean}>}
     */
    async clearMemory() {
      await randDelay(400, 800);
      return { success: true };
    },

    /**
     * Simulate POST /reset-kb
     * @param {string} kbId
     * @returns {Promise<{success: boolean}>}
     */
    async resetKB(kbId) {
      await randDelay(600, 1200);
      return { success: true };
    }
  };
})();
