import { useEffect } from 'react';
import PropTypes from 'prop-types';
import { ImagePlus, Cpu, Zap, Sparkles, RefreshCw } from 'lucide-react';
import { Select } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuthStore } from '@/store/authStore';
import { useImageStore } from '@/store/imageStore';
import { toast } from '@/store/uiStore';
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
    { value: 'auto', label: 'Auto (Free Tier First — Cloudflare → NVIDIA)' },
    {
      value: 'cloudflare',
      label: `Cloudflare Workers AI · FLUX.2 Klein${cfProvider?.configured ? ' (Free)' : ' (Not set)'}`,
    },
    {
      value: 'nvidia',
      label: `NVIDIA Build NIM · FLUX.2 Klein${nvProvider?.configured ? ' (Free Dev)' : ' (Not set)'}`,
    },
    {
      value: 'gemini',
      label: `Google Gemini Image${geminiProvider?.configured ? ' (Credits)' : ' (Paid · Not set)'}`,
    },
  ];

  const handleProviderChange = async (e) => {
    const res = await updateSettings({ imageProvider: e.target.value });
    if (res.success) {
      toast.success('Image generation provider updated');
    } else {
      toast.error('Failed to update image provider');
    }
  };

  const handleRatioChange = async (e) => {
    const res = await updateSettings({ imageAspectRatio: e.target.value });
    if (res.success) {
      toast.success('Default image aspect ratio updated');
    } else {
      toast.error('Failed to update aspect ratio');
    }
  };

  return (
    <div className={styles.wrapper}>
      {(mode === 'config' || mode === 'both') && (
        <div className={styles.block}>
          <div className={styles.headingRow}>
            <ImagePlus size={15} className={styles.icon} />
            <span className={styles.heading}>Image Generation Defaults</span>
          </div>

          <div className={styles.grid}>
            <Select
              label="Image Generation Provider"
              value={currentProvider}
              onChange={handleProviderChange}
              options={providerOptions}
              hint="Generated images appear inline in chat and auto-save to Library → Images."
            />
            <Select
              label="Default Aspect Ratio"
              value={currentRatio}
              onChange={handleRatioChange}
              options={IMAGE_ASPECT_RATIO_OPTIONS}
              hint="Can be overridden anytime from the + menu in Chat."
            />
          </div>
        </div>
      )}

      {(mode === 'quota' || mode === 'both') && (
        <div className={styles.block}>
          <div className={styles.quotaHeader}>
            <div className={styles.headingRow}>
              <Cpu size={15} className={styles.icon} />
              <span className={styles.heading}>Image Generation Providers &amp; Free Quota</span>
            </div>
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

          {isLoadingStatus && !status ? (
            <Skeleton height="72px" radius="md" />
          ) : (
            <>
              <div className={styles.badges}>
                <Badge tone={cfProvider?.configured ? 'success' : 'neutral'}>
                  <Cpu size={11} />
                  <span>
                    Cloudflare:{' '}
                    {cfProvider?.configured
                      ? `${cfProvider.quota.estimatedImagesLeft} est. images left today`
                      : 'Not configured'}
                  </span>
                </Badge>
                <Badge tone={nvProvider?.configured ? 'success' : 'neutral'}>
                  <Zap size={11} />
                  <span>
                    NVIDIA NIM: {nvProvider?.configured ? 'Configured (~40 RPM)' : 'Not configured'}
                  </span>
                </Badge>
                <Badge tone={geminiProvider?.configured ? 'accent' : 'neutral'}>
                  <Sparkles size={11} />
                  <span>
                    Gemini Image: {geminiProvider?.configured ? 'Ready (Credits)' : 'Paid only'}
                  </span>
                </Badge>
              </div>

              {cfProvider?.configured ? (
                <div className={styles.meter}>
                  <div className={styles.meterLabels}>
                    <span>Cloudflare Daily Neuron Pool</span>
                    <span>
                      {cfUsed.toLocaleString()} / {cfLimit.toLocaleString()} neurons (resets 00:00 UTC)
                    </span>
                  </div>
                  <div
                    className={styles.track}
                    role="progressbar"
                    aria-valuenow={cfPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div className={styles.fill} style={{ width: `${cfPct}%` }} />
                  </div>
                </div>
              ) : (
                <p className={styles.hintText}>
                  Configure <code>CLOUDFLARE_ACCOUNT_ID</code> and{' '}
                  <code>CLOUDFLARE_API_TOKEN</code> on the server (Render environment variables or
                  local <code>server/.env</code>) to unlock ~95 free 1024×1024 FLUX.2 Klein
                  images/day.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

ImageSettingsSection.propTypes = {
  mode: PropTypes.oneOf(['config', 'quota', 'both']),
};
