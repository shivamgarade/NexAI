import { CreditCard, Zap } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useAuthStore } from '@/store/authStore';
import { useWalletStore } from '@/store/walletStore';
import styles from './CreditBadge.module.scss';

/**
 * CreditBadge component - Displays remaining AI credits and active governance mode
 * Specified in docs/PRD.md Section 8.G and ADR-027
 *
 * @param {object} props
 * @param {number} [props.credits] - Credits balance override (credit_strict mode)
 * @param {() => void} [props.onClick] - Optional click handler (e.g. navigate to /wallet)
 * @param {'sm' | 'md' | 'lg'} [props.size='md'] - Visual size variant
 * @param {boolean} [props.showIcon=true] - Whether to show the status icon
 * @param {'quota_free' | 'credit_strict'} [props.mode] - Optional mode override
 * @param {number} [props.dailyRequestsRemaining] - Optional remaining quota calls override
 * @param {string} [props.className] - Additional CSS class
 */
export function CreditBadge({
  credits,
  onClick,
  size = 'md',
  showIcon = true,
  mode,
  dailyRequestsRemaining,
  className,
}) {
  const storeGovernance = useWalletStore((state) => state.governance);
  const storeCredits = useAuthStore((state) => state.user?.wallet?.creditsRemaining ?? 0);

  const activeMode = mode ?? storeGovernance?.billingEnforcementMode ?? 'quota_free';
  const isQuotaMode = activeMode !== 'credit_strict';
  const remaining =
    dailyRequestsRemaining ?? storeGovernance?.dailyRequestsRemaining ?? 1500;
  const dailyLimit = storeGovernance?.dailyGeminiQuotaLimit ?? 1500;
  const creditBalance = credits ?? storeCredits;
  const isLow = !isQuotaMode && creditBalance <= 10;

  const iconSize = size === 'sm' ? 12 : size === 'lg' ? 16 : 14;
  const tooltip = isQuotaMode
    ? `Google Gemini API Quota: ${remaining.toLocaleString()} / ${dailyLimit.toLocaleString()} daily requests remaining. Resets daily at 00:00 UTC.`
    : `Wallet Credits: ${creditBalance.toLocaleString()} remaining. Click to recharge.`;

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        styles.badge,
        styles[size],
        isQuotaMode ? styles.quotaMode : undefined,
        isLow ? styles.low : undefined,
        className,
      )}
      title={tooltip}
      aria-label={tooltip}
    >
      {showIcon &&
        (isQuotaMode ? (
          <Zap size={iconSize} fill="currentColor" className={styles.icon} />
        ) : (
          <CreditCard size={iconSize} className={styles.icon} />
        ))}
      {isQuotaMode ? (
        <span className={styles.label}>
          <span className={styles.quotaPill}>Quota:</span>
          <strong className={styles.value}>{remaining.toLocaleString()}</strong>
          <span className={styles.unit}> / {dailyLimit.toLocaleString()} left</span>
        </span>
      ) : (
        <span className={styles.label}>
          <strong className={styles.value}>
            {`${creditBalance.toLocaleString()} ${creditBalance === 1 ? 'credit' : 'credits'}`}
          </strong>
        </span>
      )}
    </button>
  );
}

export default CreditBadge;
