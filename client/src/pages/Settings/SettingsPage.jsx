import { useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/common/PageHeader';
import { RazorpayPaymentModal } from '@/features/wallet/RazorpayPaymentModal';
import {
  getSettingsTabs,
  normalizeSettingsTab,
  SettingsTabContent,
} from '@/features/settings';
import { useAuthStore } from '@/store/authStore';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils/cn';
import styles from './SettingsPage.module.scss';

export default function SettingsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, logout } = useAuthStore();
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);

  const activeTab = normalizeSettingsTab(searchParams.get('tab'));

  const tabs = useMemo(
    () =>
      getSettingsTabs({
        isDev: Boolean(import.meta.env.DEV),
        isAdmin: user?.role === 'admin',
      }),
    [user?.role],
  );

  const currentTabMeta = tabs.find((tab) => tab.id === activeTab) || tabs[0];

  const handleSelectTab = (tabId) => {
    setSearchParams({ tab: tabId });
  };

  const handleSignOut = async () => {
    await logout();
    navigate(ROUTES.LOGIN);
  };

  return (
    <div className={styles.container}>
      <PageHeader
        title="Settings"
        description="Manage your workspace defaults, appearance, AI engine, memory, and account."
      />

      <div className={styles.layout}>
        <nav className={styles.tabNav} aria-label="Settings navigation" role="tablist">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={cn(styles.navItem, isActive && styles.navItemActive)}
                onClick={() => handleSelectTab(tab.id)}
              >
                <Icon size={16} className={styles.navIcon} />
                <span className={styles.navLabel}>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <main className={styles.content}>
          <header className={styles.sectionHeader}>
            <h2 className={styles.sectionHeading}>{currentTabMeta.heading}</h2>
            <p className={styles.sectionSubheading}>{currentTabMeta.description}</p>
          </header>

          <SettingsTabContent
            activeTab={activeTab}
            onSelectTab={handleSelectTab}
            onNavigate={(path) => navigate(path)}
            onOpenRecharge={() => setIsPaymentModalOpen(true)}
            onSignOut={handleSignOut}
          />
        </main>
      </div>

      {isPaymentModalOpen && (
        <RazorpayPaymentModal
          open={isPaymentModalOpen}
          onClose={() => setIsPaymentModalOpen(false)}
        />
      )}
    </div>
  );
}
