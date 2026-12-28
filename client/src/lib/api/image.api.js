import { apiClient } from './client.js';

export const imageApi = {
  /**
   * Fetches configured image generation providers, free-tier quota telemetry, and aspect ratio presets.
   */
  getStatus() {
    return apiClient.get('/images/status');
  },

  /**
   * Generates a new image via the configured provider hierarchy (free-tier first).
   * @param {{ prompt: string, aspectRatio?: string, provider?: string, steps?: number, seed?: number | null, chatId?: string | null }} payload
   */
  generate(payload) {
    return apiClient.post('/images/generate', payload);
  },

  /**
   * Lists the authenticated user's generated images.
   * @param {{ page?: number, limit?: number, provider?: string }} [params]
   */
  list(params = {}) {
    return apiClient.get('/images', { params });
  },

  /**
   * Explicitly saves a generated image into the user's Library (Suggest -> Review -> Confirm).
   * @param {string} id
   * @param {{ title?: string, tags?: string[] }} [payload]
   */
  saveToLibrary(id, payload = {}) {
    return apiClient.post(`/images/${id}/save-to-library`, payload);
  },

  /**
   * Deletes a generated image record from the user's studio history.
   * @param {string} id
   */
  delete(id) {
    return apiClient.delete(`/images/${id}`);
  },
};
