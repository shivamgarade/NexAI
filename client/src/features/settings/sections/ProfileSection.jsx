import { useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { LogOut, ArrowRight, Check } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useWalletStore } from '@/store/walletStore';
import { toast } from '@/store/uiStore';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  SettingsSection,
  SettingsGroup,
  SettingsRow,
} from '../components';
import styles from './sections.module.scss';

export function ProfileSection({ onSelectTab, onSignOut }) {
  const user = useAuthStore((state) => state.user);
  const updateProfile = useAuthStore((state) => state.updateProfile);
  const { wallet, fetchWallet } = useWalletStore();

  const savedName = user?.name || '';
  const displayName = savedName || user?.email?.split('@')[0] || 'User';

  const [nameDraft, setNameDraft] = useState(savedName);
  const [nameError, setNameError] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);

  useEffect(() => {
    fetchWallet();
  }, [fetchWallet]);

  useEffect(() => {
    setNameDraft(savedName);
    setNameError('');
  }, [savedName]);

  const trimmedDraft = nameDraft.trim();
  const isNameDirty = trimmedDraft !== savedName.trim();
  const isAdmin = user?.role === 'admin';
  const isPro = user?.wallet?.tier === 'pro_monthly';
  const creditsRemaining = wallet?.creditsRemaining ?? user?.wallet?.creditsRemaining ?? 100;

  const handleSaveName = async (e) => {
    e.preventDefault();
    if (!trimmedDraft) {
      setNameError('Display name cannot be empty');
      return;
    }
    if (trimmedDraft.length > 80) {
      setNameError('Keep your name under 80 characters');
      return;
    }

    setNameError('');
    setIsSavingName(true);
    const res = await updateProfile({ name: trimmedDraft });
    setIsSavingName(false);

    if (res?.success) {
      toast.success('Display name updated');
    } else {
      setNameError(res?.error || 'Failed to update display name');
    }
  };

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
            title="Display name"
            description="Shown across your workspace and profile."
            control={
              <form className={styles.nameEditForm} onSubmit={handleSaveName}>
                <Input
                  size="sm"
                  value={nameDraft}
                  onChange={(e) => {
                    setNameDraft(e.target.value);
                    if (nameError) setNameError('');
                  }}
                  placeholder={user?.email?.split('@')[0] || 'Your name'}
                  aria-label="Display name"
                  maxLength={80}
                  error={nameError}
                  className={styles.nameInput}
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={isSavingName}
                  leftIcon={<Check size={14} />}
                  disabled={!isNameDirty || !trimmedDraft || isSavingName}
                >
                  Save
                </Button>
              </form>
            }
          />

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
