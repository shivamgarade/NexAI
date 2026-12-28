import { useEffect } from 'react';
import PropTypes from 'prop-types';
import { LogOut, ArrowRight } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useWalletStore } from '@/store/walletStore';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  SettingsSection,
  SettingsGroup,
  SettingsRow,
} from '../components';
import styles from './sections.module.scss';

export function ProfileSection({ onSelectTab, onSignOut }) {
  const user = useAuthStore((state) => state.user);
  const { wallet, fetchWallet } = useWalletStore();

  useEffect(() => {
    fetchWallet();
  }, [fetchWallet]);

  const displayName = user?.name || user?.email?.split('@')[0] || 'User';
  const isAdmin = user?.role === 'admin';
  const isPro = user?.wallet?.tier === 'pro_monthly';
  const creditsRemaining = wallet?.creditsRemaining ?? user?.wallet?.creditsRemaining ?? 100;

  return (
    <div className={styles.stack}>
      <SettingsSection title="Account">
        <SettingsGroup>
          <div className={styles.identityRow}>
            <Avatar name={displayName} size="md" />
            <div className={styles.identityMeta}>
              <h5 className={styles.identityName}>{displayName}</h5>
              <p className={styles.identityEmail}>{user?.email || 'No email attached'}</p>
            </div>
            <Badge tone={isAdmin ? 'warning' : isPro ? 'accent' : 'neutral'}>
              {isAdmin ? 'Admin' : isPro ? 'Pro' : 'Free'}
            </Badge>
          </div>

          <SettingsRow
            title="Workspace role"
            control={
              <span className={styles.valueText}>
                {isAdmin ? 'Administrator' : 'Member'}
              </span>
            }
          />

          <SettingsRow
            title="Credits & quota"
            description={`${creditsRemaining.toLocaleString()} credits available`}
            control={
              <Button
                variant="secondary"
                size="sm"
                rightIcon={<ArrowRight size={14} />}
                onClick={() => onSelectTab?.('wallet')}
              >
                View Wallet
              </Button>
            }
          />
        </SettingsGroup>
      </SettingsSection>

      <SettingsSection title="Session">
        <SettingsGroup>
          <SettingsRow
            title="Sign out"
            description="End your active session on this device."
            control={
              <Button
                variant="danger"
                size="sm"
                leftIcon={<LogOut size={14} />}
                onClick={onSignOut}
              >
                Sign out
              </Button>
            }
          />
        </SettingsGroup>
      </SettingsSection>
    </div>
  );
}

ProfileSection.propTypes = {
  onSelectTab: PropTypes.func,
  onSignOut: PropTypes.func,
};
