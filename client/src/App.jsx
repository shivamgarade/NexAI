import { useEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { router } from './router';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ToastViewport } from './components/ui/Toast';
import { useAuthStore } from './store/authStore';
import { useUiStore, toast } from './store/uiStore';
import { normalizePaletteId } from './constants/palettes';
import { useVisualViewport } from './hooks/useVisualViewport';

const LEGACY_DEFAULT_ACCENTS = new Set(['#A2FF00', '#007ACC', '#2563EB']);

function syncThemeColorMeta() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--color-bg-app').trim();
  if (bg) meta.setAttribute('content', bg);
}

export default function App() {
  useVisualViewport();
  const checkAuth = useAuthStore((state) => state.checkAuth);
  const user = useAuthStore((state) => state.user);
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  // Register prompt-mode service worker so updates never reload mid-stream or mid-interview
  useEffect(() => {
    let cancelled = false;
    import('virtual:pwa-register')
      .then(({ registerSW }) => {
        if (cancelled) return;
        const updateSW = registerSW({
          onNeedRefresh() {
            toast.info('A new version of NexAI is available.', {
              duration: 0,
              action: {
                label: 'Update',
                onClick: () => updateSW(true),
              },
            });
          },
        });
      })
      .catch(() => {
        // Safe no-op when virtual PWA module is unavailable (e.g. unit tests)
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Synchronize live appearance tokens (theme, colors, font, layout) from user preferences
  useEffect(() => {
    if (!user?.settings) return;
    const settings = user.settings;

    // 1. Theme (dark, light, system)
    const effectiveTheme =
      settings.theme === 'system'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : settings.theme || 'dark';
    document.documentElement.dataset.theme = effectiveTheme;

    // 1b. Brand Identity Palette (pine, brass, teal, mono)
    const palette = normalizePaletteId(settings.palette);
    useUiStore.getState().setPalette(palette);

    // 2. Contrast
    if (settings.contrast) {
      document.documentElement.dataset.contrast = settings.contrast;
    }

    // 3. Screen Reader Mode
    if (settings.screenReaderMode !== undefined) {
      document.documentElement.dataset.screenReader = String(settings.screenReaderMode);
    }

    // 4. Font Family
    if (settings.font && settings.font !== 'System Default') {
      const fontStack =
        settings.font === 'Google Sans'
          ? '"Google Sans", "Outfit", system-ui, -apple-system, sans-serif'
          : settings.font === 'Geist'
            ? '"Geist", system-ui, -apple-system, sans-serif'
            : settings.font === 'Inter'
              ? '"Inter", system-ui, -apple-system, sans-serif'
              : settings.font === 'JetBrains Mono'
                ? '"JetBrains Mono", monospace'
                : settings.font === 'Fira Code'
                  ? '"Fira Code", monospace'
                  : `"${settings.font}", system-ui, sans-serif`;
      document.documentElement.style.setProperty('--font-sans', fontStack);
      document.documentElement.style.setProperty('--font-family', fontStack);
    }

    // 5. Font Size
    if (settings.fontSize) {
      document.documentElement.style.setProperty('--font-size-base', settings.fontSize);
    }

    // 6. Conversation Width
    if (settings.conversationWidth) {
      const widthMap = {
        narrow: '720px',
        default: '840px',
        wide: '1040px',
        fill: '100%',
      };
      const widthVal = widthMap[settings.conversationWidth] || '1040px';
      document.documentElement.style.setProperty('--chat-max-width', widthVal);
    }

    // 7. Custom Colors (Background, Foreground, Accent)
    // Only override palette SCSS tokens when the user has explicitly selected a custom color.
    // Ignore stale legacy defaults so the selected brand palette remains authoritative.
    const rootStyle = document.documentElement.style;
    const colors = settings.customColors || {};
    const isDark = effectiveTheme === 'dark';
    const rawBg = isDark ? colors.darkBg : colors.lightBg;
    const rawFg = isDark ? colors.darkFg : colors.lightFg;
    const rawAccent = isDark ? colors.darkAccent : colors.lightAccent;
    const isLegacyAccent =
      typeof rawAccent === 'string' &&
      LEGACY_DEFAULT_ACCENTS.has(rawAccent.trim().toUpperCase());
    const accent = !isLegacyAccent && rawAccent ? rawAccent : null;

    if (rawBg) {
      rootStyle.setProperty('--color-bg-app', rawBg);
    } else {
      rootStyle.removeProperty('--color-bg-app');
    }

    if (rawFg) {
      rootStyle.setProperty('--color-text-primary', rawFg);
    } else {
      rootStyle.removeProperty('--color-text-primary');
    }

    const accentTokens = [
      '--color-accent',
      '--color-accent-hover',
      '--color-accent-secondary',
      '--color-accent-text',
      '--color-accent-gradient',
      '--color-focus-ring',
      '--color-logo-primary',
      '--color-logo-accent',
      '--color-logo-glow',
      '--color-logo-gradient',
    ];

    if (accent) {
      const hover = `color-mix(in srgb, ${accent} 85%, black)`;
      rootStyle.setProperty('--color-accent', accent);
      rootStyle.setProperty('--color-accent-hover', hover);
      rootStyle.setProperty('--color-accent-secondary', hover);
      rootStyle.setProperty('--color-accent-text', isDark ? `color-mix(in srgb, ${accent} 70%, white)` : accent);
      rootStyle.setProperty('--color-accent-gradient', `linear-gradient(135deg, ${accent} 0%, ${hover} 100%)`);
      rootStyle.setProperty('--color-focus-ring', `color-mix(in srgb, ${accent} 32%, transparent)`);
      rootStyle.setProperty('--color-logo-primary', accent);
      rootStyle.setProperty('--color-logo-accent', isDark ? `color-mix(in srgb, ${accent} 70%, white)` : accent);
      rootStyle.setProperty('--color-logo-glow', `color-mix(in srgb, ${accent} 30%, transparent)`);
      rootStyle.setProperty('--color-logo-gradient', `linear-gradient(135deg, ${accent} 0%, ${hover} 100%)`);
    } else {
      accentTokens.forEach((token) => rootStyle.removeProperty(token));
    }

    syncThemeColorMeta();
  }, [user?.settings]);

  const content = (
    <ErrorBoundary>
      <RouterProvider router={router} />
      <ToastViewport />
    </ErrorBoundary>
  );

  if (googleClientId) {
    return <GoogleOAuthProvider clientId={googleClientId}>{content}</GoogleOAuthProvider>;
  }

  return content;
}
