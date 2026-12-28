import { useEffect } from 'react';
import PropTypes from 'prop-types';
import { CreditCard, ArrowRight } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useWalletStore } from '@/store/walletStore';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ImageSettingsSection } from '@/features/images';
import { ROUTES } from '@/constants/routes';
import {
  SettingsSection,
  SettingsGroup,
  SettingsRow,
  SettingsAccordion,
} from '../components';
import styles from './sections.module.scss';

export function WalletQuotaSection({ onNavigate, onOpenRecharge }) {
  const user = useAuthStore((state) => state.user);
  const { governance, wallet, fetchWallet } = useWalletStore();

  useEffect(() => {
    fetchWallet();
  }, [fetchWallet]);

  const dailyLimit = governance?.dailyGeminiQuotaLimit || 1500;
  const requestsRemaining = governance?.dailyRequestsRemaining ?? dailyLimit;
  const usedRatio = Math.min(
    100,
    Math.max(0, Math.round(((dailyLimit - requestsRemaining) / Math.max(1, dailyLimit)) * 100)),
  );
  const totalTokens = wallet?.totalTokensConsumed ?? user?.wallet?.totalTokensConsumed ?? 0;
  const creditsRemaining = wallet?.creditsRemaining ?? user?.wallet?.creditsRemaining ?? 100;
  const isQuotaFree = governance?.billingEnforcementMode !== 'credit_strict';
  const tierLabel = user?.wallet?.tier === 'pro_monthly' ? 'Pro' : 'Free';

  return (
    <div className={styles.stack}>
      <div className={styles.summaryStrip}>
        <div className={styles.summaryCell}>
          <span className={styles.summaryLabel}>Credits</span>
          <div className={styles.summaryValueRow}>
            <span className={styles.summaryValue}>{creditsRemaining.toLocaleString()}</span>
            {onOpenRecharge && (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<CreditCard size={13} />}
                onClick={onOpenRecharge}
              >
                Recharge
              </Button>
            )}
          </div>
          <span className={styles.summarySub}>1 credit per 100 tokens</span>
        </div>

        <div className={styles.summaryCell}>
          <span className={styles.summaryLabel}>Gemini calls today</span>
          <div className={styles.summaryValueRow}>
            <span className={styles.summaryValue}>{requestsRemaining.toLocaleString()}</span>
            <span className={styles.summaryValueMuted}>/ {dailyLimit.toLocaleString()}</span>
          </div>
          <div
            className={styles.progressTrack}
            role="progressbar"
            aria-valuenow={usedRatio}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Daily Gemini quota used"
          >
            <div className={styles.progressFill} style={{ width: `${usedRatio}%` }} />
          </div>
        </div>

        <div className={styles.summaryCell}>
          <span className={styles.summaryLabel}>Tokens used</span>
          <span className={styles.summaryValue}>{totalTokens.toLocaleString()}</span>
          <span className={styles.summarySub}>Cumulative tracked usage</span>
        </div>
      </div>

      <SettingsSection title="Billing & Ledger">
        <SettingsGroup>
          <SettingsRow
            title="Plan & billing mode"
            description="Billing enforcement is managed by workspace admins."
            control={
              <div className={styles.inlineBadges}>
                <Badge tone={tierLabel === 'Pro' ? 'accent' : 'neutral'}>{tierLabel}</Badge>
                <Badge tone={isQuotaFree ? 'success' : 'warning'}>
                  {isQuotaFree ? 'Quota-Free' : 'Credit-Strict'}
                </Badge>
              </div>
            }
          />
          <SettingsRow
            title="Transaction ledger & receipts"
            description="Review itemized token deductions and Razorpay receipts."
            control={
              <Button
                variant="secondary"
                size="sm"
                rightIcon={<ArrowRight size={14} />}
                onClick={() => onNavigate?.(ROUTES.WALLET)}
              >
                Open Wallet
              </Button>
            }
          />
        </SettingsGroup>
      </SettingsSection>

      <SettingsAccordion
        title="Image generation providers & quota"
        description="Cloudflare, NVIDIA NIM & Gemini status"
        defaultOpen={false}
      >
        <ImageSettingsSection mode="quota" />
      </SettingsAccordion>
    </div>
  );
}

WalletQuotaSection.propTypes = {
  onNavigate: PropTypes.func,
  onOpenRecharge: PropTypes.func,
};
