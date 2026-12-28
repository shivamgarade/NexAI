import { create } from 'zustand';
import { imageApi } from '@/lib/api/image.api.js';
import { useAuthStore } from './authStore.js';
import { toast } from './uiStore.js';

export const useImageStore = create((set, get) => ({
  status: null,
  images: [],
  page: 1,
  totalPages: 1,
  total: 0,
  isLoadingStatus: false,
  isLoadingImages: false,
  isGenerating: false,
  savingIds: [],
  deletingId: null,
  error: null,
  generateError: null,
  insufficientCredits: false,

  fetchStatus: async () => {
    set({ isLoadingStatus: true });
    try {
      const response = await imageApi.getStatus();
      const status = response.data || null;
      set({ status, isLoadingStatus: false });
      return status;
    } catch {
      set({ isLoadingStatus: false });
      return null;
    }
  },

  fetchImages: async ({ page = 1, append = false, provider } = {}) => {
    set({ isLoadingImages: true, error: null });
    try {
      const params = { page, limit: 24 };
      if (provider) params.provider = provider;
      const response = await imageApi.list(params);
      const data = response.data || [];
      const meta = response.meta || {};

      set((state) => ({
        images: append ? [...state.images, ...data] : data,
        page: meta.page || page,
        totalPages: meta.totalPages || 1,
        total: meta.total ?? data.length,
        isLoadingImages: false,
        error: null,
      }));
      return data;
    } catch (err) {
      const message = err.message || 'Failed to load generated images';
      set({ isLoadingImages: false, error: message });
      return [];
    }
  },

  generateImage: async ({ prompt, aspectRatio = '1:1', provider = 'auto', seed = null }) => {
    set({ isGenerating: true, generateError: null, insufficientCredits: false });
    try {
      const payload = { prompt, aspectRatio, provider };
      if (seed !== null && seed !== '' && !Number.isNaN(Number(seed))) {
        payload.seed = Number(seed);
      }

      const response = await imageApi.generate(payload);
      const { image, creditsRemaining } = response.data || {};
      const fallbackFrom = response.meta?.fallbackFrom;

      if (typeof creditsRemaining === 'number') {
        useAuthStore.getState().updateCredits(creditsRemaining);
      }

      if (image) {
        set((state) => ({
          images: [image, ...state.images],
          total: state.total + 1,
          isGenerating: false,
          generateError: null,
        }));
      } else {
        set({ isGenerating: false });
      }

      // Refresh quota telemetry in background
      get().fetchStatus();

      if (fallbackFrom) {
        toast.info(`Switched from ${fallbackFrom} to ${image?.provider || 'fallback'} automatically`);
      } else {
        toast.success('Image generated');
      }

      return image;
    } catch (err) {
      const is402 = err.code === 'INSUFFICIENT_CREDITS' || err.status === 402;
      const message = err.message || 'Failed to generate image';
      set({
        isGenerating: false,
        generateError: message,
        insufficientCredits: is402,
      });
      toast.error(message);
      throw err;
    }
  },

  saveToLibrary: async (imageId, overrides = {}) => {
    if (!imageId) return null;
    set((state) => ({
      savingIds: state.savingIds.includes(imageId)
        ? state.savingIds
        : [...state.savingIds, imageId],
    }));

    try {
      const response = await imageApi.saveToLibrary(imageId, overrides);
      const { image, alreadySaved } = response.data || {};

      if (image) {
        set((state) => ({
          images: state.images.map((item) =>
            (item._id || item.imageId) === imageId
              ? { ...item, libraryItemId: image.libraryItemId }
              : item,
          ),
        }));
      }

      toast.success(alreadySaved ? 'Already saved in Library' : 'Saved image to Library');
      return response.data;
    } catch (err) {
      toast.error(err.message || 'Failed to save image to Library');
      throw err;
    } finally {
      set((state) => ({
        savingIds: state.savingIds.filter((id) => id !== imageId),
      }));
    }
  },

  deleteImage: async (imageId) => {
    if (!imageId) return;
    set({ deletingId: imageId });
    try {
      await imageApi.delete(imageId);
      set((state) => ({
        images: state.images.filter((item) => item._id !== imageId),
        total: Math.max(0, state.total - 1),
        deletingId: null,
      }));
      toast.success('Image deleted');
      get().fetchStatus();
    } catch (err) {
      set({ deletingId: null });
      toast.error(err.message || 'Failed to delete image');
    }
  },
}));
