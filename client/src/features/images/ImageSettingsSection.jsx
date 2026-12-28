import { useEffect } from 'react';
import PropTypes from 'prop-types';
import { RefreshCw } from 'lucide-react';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuthStore } from '@/store/authStore';
import { useImageStore } from '@/store/imageStore';
import { toast } from '@/store/uiStore';
import {
  SettingsSection,
  SettingsGroup,
  SettingsRow,
} from '@/features/settings/components';
import styles from './ImageSettingsSection.module.scss';

export const IMAGE_ASPECT_RATIO_OPTIONS = [
  { id: '1:1', value: '1:1', label: 'Square (1:1 · 1024×1024)', shortLabel: '1:1' },
  { id: '16:9', value: '16:9', label: 'Landscape (16:9 · 1024×576)', shortLabel: '16:9' },
  { id: '9:16', value: '9:16', label: 'Portrait (9:16 · 576×1024)', shortLabel: '9:16' },
  { id: '4:3', value: '4:3', label: 'Standard (4:3 · 1024×768)', shortLabel: '4:3' },
  { id: '3:4', value: '3:4', label: 'Vertical (3:4 · 768×1024)', shortLabel: '3:4' },
  { id: '1:1-fast', value: '1:1-fast', label: 'Fast Square (512×512)', shortLabel: '512px' },
];

export function ImageSettingsSection({ mode = 'both' }) {
  const { user, updateSettings } = useAuthStore();
  const { status, isLoadingStatus, fetchStatus } = useImageStore();

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const currentProvider = user?.settings?.imageProvider || 'auto';
  const currentRatio = user?.settings?.imageAspectRatio || '1:1';

  const cfProvider = status?.providers?.find((p) => p.id === 'cloudflare');
  const nvProvider = status?.providers?.find((p) => p.id === 'nvidia');
  const geminiProvider = status?.providers?.find((p) => p.id === 'gemini');

  const cfUsed = cfProvider?.quota?.used ?? 0;
  const cfLimit = cfProvider?.quota?.limit ?? 10000;
  const cfPct = Math.min(100, Math.round((cfUsed / Math.max(1, cfLimit)) * 100));

  const providerOptions = [
    { value: 'auto', label: 'Auto (Free tier first)' },
    {
      value: 'cloudflare',
      label: `Cloudflare FLUX${cfProvider?.configured ? '' : ' (Not set)'}`,
    },
    {
      value: 'nvidia',
      label: `NVIDIA NIM${nvProvider?.configured ? '' : ' (Not set)'}`,
    },
    {
      value: 'gemini',
      label: `Gemini Image${geminiProvider?.configured ? ' (Credits)' : ' (Paid)'}`,
    },
  ];

  const handleProviderChange = async (e) => {
    const res = await updateSettings({ imageProvider: e.target.value });
    if (res.success) {
      toast.success('Image provider updated');
    } else {
      toast.error('Failed to update image provider');
    }
  };

  const handleRatioChange = async (e) => {
    const res = await updateSettings({ imageAspectRatio: e.target.value });
    if (res.success) {
      toast.success('Default aspect ratio updated');
    } else {
      toast.error('Failed to update aspect ratio');
    }
  };

  return (
    <div className={styles.wrapper}>
      {(mode === 'config' || mode === 'both') && (
        <SettingsSection title="Image Generation">
          <SettingsGroup>
            <SettingsRow
              title="Default provider"
              description="Used when creating images inline in chat."
              control={
                <div className={styles.selectControl}>
                  <Select
                    size="sm"
                    value={currentProvider}
                    onChange={handleProviderChange}
                    options={providerOptions}
                    aria-label="Image generation provider"
                  />
                </div>
              }
            />
            <SettingsRow
              title="Default aspect ratio"
              description="Can be changed anytime from the + menu."
              control={
                <div className={styles.selectControl}>
                  <Select
                    size="sm"
                    value={currentRatio}
                    onChange={handleRatioChange}
                    options={IMAGE_ASPECT_RATIO_OPTIONS}
                    aria-label="Default aspect ratio"
                  />
                </div>
              }
            />
          </SettingsGroup>
        </SettingsSection>
      )}

      {(mode === 'quota' || mode === 'both') && (
        <div className={styles.quotaWrap}>
          {isLoadingStatus && !status ? (
            <Skeleton height="96px" radius="md" />
          ) : (
            <SettingsGroup>
              <SettingsRow
                title="Cloudflare Workers AI"
                description={
                  cfProvider?.configured
                    ? `${cfUsed.toLocaleString()} / ${cfLimit.toLocaleString()} neurons used today`
                    : 'Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN on the server.'
                }
                control={
                  <Badge tone={cfProvider?.configured ? 'success' : 'neutral'}>
                    {cfProvider?.configured
                      ? `${cfProvider.quota.estimatedImagesLeft} left`
                      : 'Not configured'}
                  </Badge>
                }
              >
                {cfProvider?.configured && (
                  <div
                    className={styles.track}
                    role="progressbar"
                    aria-valuenow={cfPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Cloudflare daily neuron usage"
                  >
                    <div className={styles.fill} style={{ width: `${cfPct}%` }} />
                  </div>
                )}
              </SettingsRow>

              <SettingsRow
                title="NVIDIA Build NIM"
                description="Optional free developer fallback (~40 RPM)."
                control={
                  <Badge tone={nvProvider?.configured ? 'success' : 'neutral'}>
                    {nvProvider?.configured ? 'Configured' : 'Not configured'}
                  </Badge>
                }
              />

              <SettingsRow
                title="Google Gemini Image"
                description="Opt-in paid engine billed via credits."
                control={
                  <Badge tone={geminiProvider?.configured ? 'accent' : 'neutral'}>
                    {geminiProvider?.configured ? 'Ready' : 'Paid only'}
                  </Badge>
                }
              />

              <div className={styles.refreshRow}>
                <span className={styles.resetHint}>Daily pools reset at 00:00 UTC</span>
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={<RefreshCw size={13} />}
                  onClick={() => fetchStatus()}
                  disabled={isLoadingStatus}
                >
                  Refresh
                </Button>
              </div>
            </SettingsGroup>
          )}
        </div>
      )}
    </div>
  );
}

ImageSettingsSection.propTypes = {
  mode: PropTypes.oneOf(['config', 'quota', 'both']),
};
