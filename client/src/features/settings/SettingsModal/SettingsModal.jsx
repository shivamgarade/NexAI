import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { useUiStore } from '@/store/uiStore';
import { useAuthStore } from '@/store/authStore';
import { Avatar } from '@/components/ui/Avatar';
import { RazorpayPaymentModal } from '@/features/wallet/RazorpayPaymentModal';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils/cn';
import {
  getSettingsTabs,
  normalizeSettingsTab,
  SettingsTabContent,
} from '../sections';
import styles from './SettingsModal.module.scss';

export function SettingsModal() {
  const isOpen = useUiStore((state) => state.isSettingsModalOpen);
  const rawTab = useUiStore((state) => state.settingsModalTab || 'general');
  const closeSettingsModal = useUiStore((state) => state.closeSettingsModal);
  const openSettingsModal = useUiStore((state) => state.openSettingsModal);

  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);

  const activeTab = normalizeSettingsTab(rawTab);

  const tabs = useMemo(
    () =>
      getSettingsTabs({
        isDev: Boolean(import.meta.env.DEV),
        isAdmin: user?.role === 'admin',
      }),
    [user?.role],
  );

  const currentTabMeta = tabs.find((tab) => tab.id === activeTab) || tabs[0];

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      // Leave Escape to any nested portal modal (Add Memory, ConfirmDialog, Razorpay)
      const openDialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (openDialogs.length > 1) return;
      closeSettingsModal();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, closeSettingsModal]);

  if (!isOpen) return null;

  const displayName = user?.name || user?.email?.split('@')[0] || 'User';

  const handleNavigate = (path) => {
    closeSettingsModal();
    navigate(path);
  };

  const handleSignOut = async () => {
    closeSettingsModal();
    await logout();
    navigate(ROUTES.LOGIN);
  };

  return (
    <>
      <div className={styles.backdrop} onClick={closeSettingsModal} aria-hidden="true" />
      <div
        className={styles.modalDialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-dialog-title"
      >
        <aside className={styles.innerSidebar}>
          <div className={styles.sidebarHeader}>
            <h2 id="settings-dialog-title" className={styles.sidebarTitle}>
              Settings
            </h2>
          </div>

          <nav className={styles.tabNav} aria-label="Settings categories" role="tablist">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => openSettingsModal(tab.id)}
                  className={cn(styles.navItem, isActive && styles.navItemActive)}
                  aria-selected={isActive}
                  role="tab"
                >
                  <Icon size={16} className={styles.navIcon} />
                  <span className={styles.navLabel}>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            className={cn(
              styles.userProfileFooter,
              activeTab === 'profile' && styles.activeProfileFooter,
            )}
            onClick={() => openSettingsModal('profile')}
            title="Profile & Account"
          >
            <span className={styles.userAvatarWrap}>
              <Avatar name={displayName} size="sm" />
            </span>
            <span className={styles.userInfoWrap}>
              <span className={styles.userName}>{displayName}</span>
              <span className={styles.userEmail}>{user?.email || ''}</span>
            </span>
          </button>
        </aside>

        <main className={styles.contentPanel}>
          <header className={styles.contentHeader}>
            <div className={styles.headerText}>
              <h3 className={styles.sectionHeading}>{currentTabMeta.heading}</h3>
              <p className={styles.sectionSubheading}>{currentTabMeta.description}</p>
            </div>
            <button
              type="button"
              className={styles.closeBtn}
              onClick={closeSettingsModal}
              title="Close settings (Esc)"
              aria-label="Close settings"
            >
              <X size={18} />
            </button>
          </header>

          <div className={styles.tabContentBody}>
            <SettingsTabContent
              activeTab={activeTab}
              onSelectTab={(tabId) => openSettingsModal(tabId)}
              onNavigate={handleNavigate}
              onOpenRecharge={() => setIsPaymentModalOpen(true)}
              onSignOut={handleSignOut}
            />
          </div>
        </main>
      </div>

      {isPaymentModalOpen && (
        <RazorpayPaymentModal
          open={isPaymentModalOpen}
          onClose={() => setIsPaymentModalOpen(false)}
        />
      )}
    </>
  );
}
