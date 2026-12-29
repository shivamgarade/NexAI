import { Suspense, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { Sheet } from '@/components/ui/Sheet';
import { Spinner } from '@/components/ui/Spinner';
import { CommandPalette } from '@/features/command-palette';
import { SaveItemModal } from '@/features/library';
import { SettingsModal } from '@/features/settings';
import { PWAInstallBanner } from '@/components/common/PWAInstallBanner';
import { useUiStore } from '@/store/uiStore';
import { useWalletStore } from '@/store/walletStore';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils/cn';
import styles from './AppLayout.module.scss';


export function AppLayout() {
  const isDrawerOpen = useUiStore((state) => state.isDrawerOpen);
  const setDrawerOpen = useUiStore((state) => state.setDrawerOpen);
  const location = useLocation();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const fetchWallet = useWalletStore((state) => state.fetchWallet);

  // Sync wallet and quota governance status on app mount
  useEffect(() => {
    if (isAuthenticated) {
      fetchWallet();
    }
  }, [isAuthenticated, fetchWallet]);

  // Automatically close mobile drawer when navigating between routes
  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname, setDrawerOpen]);

  // Global Ctrl+B shortcut to toggle sidebar & Auto-collapse below 1100px width
  const toggleSidebarCollapsed = useUiStore((state) => state.toggleSidebarCollapsed);
  const setSidebarCollapsed = useUiStore((state) => state.setSidebarCollapsed);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSidebarCollapsed();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [toggleSidebarCollapsed]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 1099px)');
    if (mq.matches) {
      setSidebarCollapsed(true);
    }
    const handleChange = (e) => {
      setSidebarCollapsed(e.matches);
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, [setSidebarCollapsed]);

  const isChatRoute =
    location.pathname === '/chat' || location.pathname.startsWith('/chat/');
  const isSearchRoute = location.pathname === '/search';
  const isInterviewRoute = location.pathname.startsWith('/interview');
  const isWideRoute = location.pathname.startsWith('/library');
  const isFullWidthRoute = location.pathname.startsWith('/schema');
  const isSkillsRoute = location.pathname.startsWith('/skills');

  // Pages with their own dedicated, pinned sticky headers sit flush at top: 0
  const hasDedicatedHeader =
    isWideRoute || isSkillsRoute || isInterviewRoute || isFullWidthRoute;

  return (
    <div className={styles.layout}>
      {/* Desktop Sidebar */}
      <div className={styles.desktopSidebar}>
        <Sidebar />
      </div>

      {/* Mobile Drawer Sidebar (Native top-layer dialog with swipe-to-close) */}
      <Sheet
        open={isDrawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="NexAI"
        side="left"
        hideHeader
        className={styles.mobileNavDrawer}
      >
        <Sidebar onItemClick={() => setDrawerOpen(false)} isMobile />
      </Sheet>

      <div className={styles.mainWrapper}>
        {!hasDedicatedHeader && <Topbar />}
        <PWAInstallBanner />
        <main
          className={cn(
            styles.content,
            isChatRoute && styles.chatContent,
            isSearchRoute && styles.searchContent,
            isInterviewRoute && styles.interviewContent,
            isWideRoute && styles.wideContent,
            isSkillsRoute && styles.skillsContent,
            isFullWidthRoute && styles.fullWidthContent,
          )}
        >
          <Suspense
            fallback={
              <div
                style={{ display: 'flex', justifyContent: 'center', padding: 'var(--space-12)' }}
              >
                <Spinner size="lg" />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </main>
      </div>

      <CommandPalette />
      <SaveItemModal />
      <SettingsModal />
    </div>
  );
}

