import { create } from 'zustand';
import { DEFAULT_PALETTE_ID, normalizePaletteId } from '@/constants/palettes';

const initialTheme =
  typeof window !== 'undefined' ? localStorage.getItem('nexai_theme') || 'dark' : 'dark';

const initialPalette =
  typeof window !== 'undefined'
    ? normalizePaletteId(localStorage.getItem('nexai_palette') || DEFAULT_PALETTE_ID)
    : DEFAULT_PALETTE_ID;

if (typeof document !== 'undefined') {
  document.documentElement.dataset.palette = initialPalette;
}

const initialSidebarCollapsed =
  typeof window !== 'undefined'
    ? (window.matchMedia?.('(max-width: 1099px)')?.matches ||
        localStorage.getItem('nexai_sidebar_collapsed') === 'true')
    : false;

function syncMetaThemeColor() {
  if (typeof document === 'undefined') return;
  window.requestAnimationFrame(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--color-bg-app').trim();
    if (bg) meta.setAttribute('content', bg);
  });
}

export const useUiStore = create((set, get) => ({
  theme: initialTheme,
  palette: initialPalette,
  isDrawerOpen: false,
  isSidebarCollapsed: initialSidebarCollapsed,
  toasts: [],
  isSettingsModalOpen: false,
  settingsModalTab: 'general',

  openSettingsModal: (tab = 'general') => set({ isSettingsModalOpen: true, settingsModalTab: tab }),
  closeSettingsModal: () => set({ isSettingsModalOpen: false }),

  setSidebarCollapsed: (isSidebarCollapsed) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('nexai_sidebar_collapsed', String(isSidebarCollapsed));
    }
    set({ isSidebarCollapsed });
  },

  toggleSidebarCollapsed: () => {
    const next = !get().isSidebarCollapsed;
    get().setSidebarCollapsed(next);
  },

  setTheme: (theme) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('nexai_theme', theme);
      const effectiveTheme =
        theme === 'system'
          ? window.matchMedia('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light'
          : theme;
      document.documentElement.dataset.theme = effectiveTheme;
      syncMetaThemeColor();
    }
    set({ theme });
  },

  setPalette: (palette) => {
    const normalized = normalizePaletteId(palette);
    if (typeof window !== 'undefined') {
      localStorage.setItem('nexai_palette', normalized);
      document.documentElement.dataset.palette = normalized;
      syncMetaThemeColor();
    }
    set({ palette: normalized });
  },

  toggleTheme: () => {
    const nextTheme = get().theme === 'dark' ? 'light' : 'dark';
    get().setTheme(nextTheme);
  },

  setDrawerOpen: (isDrawerOpen) => set({ isDrawerOpen }),

  addToast: ({ message, tone = 'info', duration = 4000, action }) => {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2);
    set((state) => ({
      toasts: [...state.toasts, { id, message, tone, action }],
    }));

    if (duration > 0) {
      setTimeout(() => {
        get().removeToast(id);
      }, duration);
    }
  },

  removeToast: (id) => {
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }));
  },
}));

export const toast = {
  success: (message, duration) =>
    useUiStore.getState().addToast({ message, tone: 'success', duration }),
  error: (message, duration) =>
    useUiStore.getState().addToast({ message, tone: 'error', duration }),
  info: (message, durationOrOptions) => {
    const opts =
      typeof durationOrOptions === 'object' && durationOrOptions !== null
        ? durationOrOptions
        : { duration: durationOrOptions };
    useUiStore.getState().addToast({ message, tone: 'info', ...opts });
  },
};
