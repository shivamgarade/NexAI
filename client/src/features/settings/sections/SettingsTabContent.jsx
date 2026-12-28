import PropTypes from 'prop-types';
import { MemoryManager } from '@/features/memory';
import { ROUTES } from '@/constants/routes';
import { GeneralSection } from './GeneralSection';
import { AppearanceSection } from './AppearanceSection';
import { AiEngineSection } from './AiEngineSection';
import { WalletQuotaSection } from './WalletQuotaSection';
import { ProfileSection } from './ProfileSection';
import { ShortcutSection } from './ShortcutSection';

export function SettingsTabContent({
  activeTab,
  onSelectTab,
  onNavigate,
  onOpenRecharge,
  onSignOut,
}) {
  switch (activeTab) {
    case 'appearance':
      return <AppearanceSection />;
    case 'ai_engine':
      return <AiEngineSection />;
    case 'memory':
      return <MemoryManager />;
    case 'wallet':
      return (
        <WalletQuotaSection
          onNavigate={onNavigate}
          onOpenRecharge={onOpenRecharge}
        />
      );
    case 'profile':
      return (
        <ProfileSection
          onSelectTab={onSelectTab}
          onSignOut={onSignOut}
        />
      );
    case 'design':
      return (
        <ShortcutSection
          title="Design System Explorer"
          description="Living catalog of UI primitives, tokens, and component states."
          actionLabel="Open Design System"
          onAction={() => onNavigate?.(ROUTES.DESIGN_SYSTEM)}
        />
      );
    case 'admin':
      return (
        <ShortcutSection
          title="Platform Administration"
          description="Governance rules, live Gemini telemetry, and error audit logs."
          actionLabel="Open Admin Portal"
          onAction={() => onNavigate?.(ROUTES.ADMIN)}
        />
      );
    case 'general':
    default:
      return <GeneralSection />;
  }
}

SettingsTabContent.propTypes = {
  activeTab: PropTypes.string.isRequired,
  onSelectTab: PropTypes.func,
  onNavigate: PropTypes.func,
  onOpenRecharge: PropTypes.func,
  onSignOut: PropTypes.func,
};
