import { apiClient } from './client.js';

export const interviewApi = {
  /**
   * Warm up Render backend silently when entering Interview Setup.
   */
  warmUpHealth() {
    return apiClient.get('/health').catch(() => null);
  },

  /**
   * Start a new Interview Engine v2 session.
   */
  startInterview(data) {
    return apiClient.post('/interview/start', data);
  },

  /**
   * Request a pre-written blueprint hint (0 tokens). L1-L2 in Strict, L1-L3 in Coach.
   * @param {string} id
   * @param {1 | 2 | 3} level
   */
  requestHint(id, level) {
    return apiClient.post(`/interview/${id}/hint`, { level });
  },

  /**
   * Conclude an interview session, run de-contaminated grading, and archive Report v2.
   */
  concludeInterview(id, data = {}) {
    return apiClient.post(`/interview/${id}/conclude`, data);
  },

  /**
   * Retry grading for a session stuck in status: 'grading'.
   */
  retryGrading(id, data = {}) {
    return apiClient.post(`/interview/${id}/retry-grade`, data);
  },

  /**
   * List all interview sessions for authenticated user (blueprint excluded server-side).
   */
  getInterviews() {
    return apiClient.get('/interview');
  },

  /**
   * Retrieve single interview session by ID (blueprint excluded server-side).
   */
  getInterviewById(id) {
    return apiClient.get(`/interview/${id}`);
  },

  /**
   * Synthesize interview speech via Edge Neural TTS or Gemini 3.8 Flash-Lite TTS.
   */
  synthesizeSpeech(data) {
    return apiClient.post('/interview/tts', data, {
      responseType: 'blob',
    });
  },
};
