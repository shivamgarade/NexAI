import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ImagePlus,
  Sparkles,
  RefreshCw,
  AlertCircle,
  KeyRound,
  Cpu,
  Zap,
} from 'lucide-react';
import { WorkspaceHeader } from '@/components/common/WorkspaceHeader';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { Input } from '@/components/ui/Input';
import { AttachmentLightbox } from '@/features/chat/AttachmentLightbox';
import { GeneratedImageCard } from '@/features/images';
import { useImageStore } from '@/store/imageStore';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils/cn';
import styles from './ImagesPage.module.scss';

const DEFAULT_ASPECT_RATIOS = [
  { id: '1:1', label: 'Square (1:1)', width: 1024, height: 1024 },
  { id: '16:9', label: 'Landscape (16:9)', width: 1024, height: 576 },
  { id: '9:16', label: 'Portrait (9:16)', width: 576, height: 1024 },
  { id: '4:3', label: 'Standard (4:3)', width: 1024, height: 768 },
  { id: '3:4', label: 'Vertical (3:4)', width: 768, height: 1024 },
  { id: '1:1-fast', label: 'Fast 512px', width: 512, height: 512 },
];

const PROMPT_IDEAS = [
  'Minimalist isometric illustration of a futuristic developer desk at dusk, clean cobalt blue accent lighting, crisp vector-like detail',
  'Photorealistic architectural photograph of a modern university library flooded with morning sunlight, glass and warm oak',
  'Clean flat-design poster with bold crisp typography reading "NEXAI STUDIO" on deep charcoal background with subtle cobalt glow',
  'Watercolor botanical study of a glowing glass terrarium containing a tiny floating bonsai tree, soft studio lighting',
];

export default function ImagesPage() {
  const {
    status,
    images,
    page,
    totalPages,
    isLoadingImages,
    isGenerating,
    savingIds,
    deletingId,
    error,
    generateError,
    insufficientCredits,
    fetchStatus,
    fetchImages,
    generateImage,
    saveToLibrary,
    deleteImage,
  } = useImageStore();

  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [provider, setProvider] = useState('auto');
  const [seed, setSeed] = useState('');
  const [lightboxItem, setLightboxItem] = useState(null);
  const [imageToDelete, setImageToDelete] = useState(null);

  useEffect(() => {
    fetchStatus();
    fetchImages({ page: 1 });
  }, [fetchStatus, fetchImages]);

  const aspectRatios = status?.aspectRatios?.length ? status.aspectRatios : DEFAULT_ASPECT_RATIOS;
  const cfProvider = status?.providers?.find((p) => p.id === 'cloudflare');
  const nvProvider = status?.providers?.find((p) => p.id === 'nvidia');
  const geminiProvider = status?.providers?.find((p) => p.id === 'gemini');
  const anyConfigured = status ? status.anyConfigured : true;

  const cfUsed = cfProvider?.quota?.used ?? 0;
  const cfLimit = cfProvider?.quota?.limit ?? 10000;
  const cfPct = Math.min(100, Math.round((cfUsed / Math.max(1, cfLimit)) * 100));

  const providerOptions = [
    { value: 'auto', label: 'Auto (Free Tier First)' },
    {
      value: 'cloudflare',
      label: `Cloudflare FLUX.2 Klein${cfProvider?.configured ? ' (Free)' : ' (Unconfigured)'}`,
    },
    {
      value: 'nvidia',
      label: `NVIDIA Build NIM${nvProvider?.configured ? ' (Free Dev)' : ' (Unconfigured)'}`,
    },
    {
      value: 'gemini',
      label: `Google Gemini Image${geminiProvider?.configured ? ' (Credits)' : ' (Paid · Unconfigured)'}`,
    },
  ];

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    const trimmed = prompt.trim();
    if (trimmed.length < 3 || isGenerating) return;
    try {
      await generateImage({
        prompt: trimmed,
        aspectRatio,
        provider,
        seed: seed.trim() === '' ? null : Number(seed),
      });
    } catch {
      // Error surfaced through store banner & toast
    }
  };

  const handleConfirmDelete = async () => {
    if (!imageToDelete?._id) return;
    await deleteImage(imageToDelete._id);
    setImageToDelete(null);
  };

  return (
    <div className={styles.page}>
      <WorkspaceHeader
        titleIcon={<ImagePlus size={16} />}
        titleText="Image Studio"
        actions={
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<RefreshCw size={14} />}
            onClick={() => {
              fetchStatus();
              fetchImages({ page: 1 });
            }}
            disabled={isLoadingImages}
          >
            Refresh
          </Button>
        }
      />

      <div className={styles.content}>
        {/* Provider Status & Free-Tier Quota Telemetry */}
        <section className={styles.statusStrip} aria-label="Image provider quota status">
          <div className={styles.providerPills}>
            <Badge tone={cfProvider?.configured ? 'success' : 'neutral'}>
              <Cpu size={12} />
              <span>
                Cloudflare: {cfProvider?.configured ? `${cfProvider.quota.estimatedImagesLeft} est. left today` : 'Not set'}
              </span>
            </Badge>
            <Badge tone={nvProvider?.configured ? 'success' : 'neutral'}>
              <Zap size={12} />
              <span>NVIDIA NIM: {nvProvider?.configured ? 'Ready (~40 RPM)' : 'Not set'}</span>
            </Badge>
            <Badge tone={geminiProvider?.configured ? 'accent' : 'neutral'}>
              <Sparkles size={12} />
              <span>Gemini: {geminiProvider?.configured ? 'Opt-in (Credits)' : 'Paid only'}</span>
            </Badge>
          </div>

          {cfProvider?.configured && (
            <div className={styles.quotaMeter}>
              <div className={styles.quotaLabelRow}>
                <span>Cloudflare Free Quota</span>
                <span>
                  {cfUsed.toLocaleString()} / {cfLimit.toLocaleString()} neurons (resets 00:00 UTC)
                </span>
              </div>
              <div className={styles.quotaTrack} role="progressbar" aria-valuenow={cfPct} aria-valuemin={0} aria-valuemax={100}>
                <div className={styles.quotaFill} style={{ width: `${cfPct}%` }} />
              </div>
            </div>
          )}
        </section>

        {/* Setup Guide when no provider keys are present */}
        {!anyConfigured && (
          <Card className={styles.setupCard}>
            <div className={styles.setupHeader}>
              <KeyRound size={18} className={styles.setupIcon} />
              <div>
                <h2 className={styles.setupTitle}>Connect a free-tier image provider</h2>
                <p className={styles.setupText}>
                  Gemini&apos;s API has no free tier for image output. Add Cloudflare Workers AI (~95 free
                  1024×1024 FLUX.2 Klein images/day, no credit card) or NVIDIA Build NIM to{' '}
                  <code>server/.env</code> and restart the server.
                </p>
              </div>
            </div>
            <pre className={styles.envSnippet}>
              {`CLOUDFLARE_ACCOUNT_ID=your_account_id
CLOUDFLARE_API_TOKEN=your_workers_ai_token
CLOUDFLARE_IMAGE_MODEL=@cf/black-forest-labs/flux-2-klein-4b
# Optional free fallback
NVIDIA_API_KEY=nvapi-your_key`}
            </pre>
          </Card>
        )}

        {/* Composer Form */}
        <Card className={styles.composerCard}>
          <form onSubmit={handleSubmit} className={styles.form}>
            <Textarea
              label="Prompt"
              placeholder="Describe the image you want to create (subject, lighting, style, text to render)..."
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              autoResize
              maxLength={1000}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
            />

            <div className={styles.ideasRow}>
              <span className={styles.ideasLabel}>Try:</span>
              {PROMPT_IDEAS.map((idea, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={styles.ideaChip}
                  onClick={() => setPrompt(idea)}
                >
                  {idea.slice(0, 38)}…
                </button>
              ))}
            </div>

            <div className={styles.controlsRow}>
              <div className={styles.ratioGroup} role="radiogroup" aria-label="Aspect ratio">
                {aspectRatios.map((ratio) => (
                  <button
                    key={ratio.id}
                    type="button"
                    role="radio"
                    aria-checked={aspectRatio === ratio.id}
                    className={cn(styles.ratioChip, aspectRatio === ratio.id && styles.ratioActive)}
                    onClick={() => setAspectRatio(ratio.id)}
                  >
                    {ratio.id === '1:1-fast' ? '512px Fast' : ratio.id}
                  </button>
                ))}
              </div>

              <div className={styles.rightControls}>
                <div className={styles.providerSelect}>
                  <Select
                    aria-label="Image provider"
                    options={providerOptions}
                    value={provider}
                    onChange={(e) => setProvider(e.target.value)}
                  />
                </div>
                <div className={styles.seedInput}>
                  <Input
                    type="number"
                    min="0"
                    placeholder="Seed (opt.)"
                    value={seed}
                    onChange={(e) => setSeed(e.target.value)}
                    aria-label="Optional seed"
                  />
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  loading={isGenerating}
                  disabled={prompt.trim().length < 3 || isGenerating}
                  leftIcon={<Sparkles size={15} />}
                >
                  Generate
                </Button>
              </div>
            </div>

            {generateError && (
              <div className={styles.errorBanner} role="alert">
                <AlertCircle size={15} />
                <span>{generateError}</span>
                {insufficientCredits && (
                  <Link to={ROUTES.WALLET} className={styles.rechargeLink}>
                    Recharge Wallet
                  </Link>
                )}
              </div>
            )}
          </form>
        </Card>

        {/* Gallery Section */}
        <section className={styles.gallerySection} aria-label="Generated images gallery">
          <div className={styles.galleryHeader}>
            <h2 className={styles.sectionTitle}>Your Creations</h2>
            <span className={styles.countText}>
              {images.length} {images.length === 1 ? 'image' : 'images'}
            </span>
          </div>

          {error ? (
            <Card className={styles.stateCard}>
              <div className={styles.errorBanner}>
                <AlertCircle size={16} />
                <span>{error}</span>
                <Button size="sm" variant="secondary" onClick={() => fetchImages({ page: 1 })}>
                  Retry
                </Button>
              </div>
            </Card>
          ) : isLoadingImages && images.length === 0 ? (
            <div className={styles.grid}>
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className={styles.skeletonCard}>
                  <Skeleton height="240px" radius="lg" />
                  <Skeleton height="16px" width="80%" radius="sm" />
                  <Skeleton height="14px" width="50%" radius="sm" />
                </div>
              ))}
            </div>
          ) : images.length === 0 && !isGenerating ? (
            <EmptyState
              icon={<ImagePlus size={28} />}
              title="No images generated yet"
              description="Enter a prompt above to generate your first image on the free tier. Click Save to Library on any image you want to keep."
            />
          ) : (
            <>
              <div className={styles.grid}>
                {isGenerating && (
                  <div className={styles.generatingPlaceholder} aria-live="polite">
                    <Skeleton height="100%" radius="lg" />
                    <span className={styles.generatingLabel}>Generating image…</span>
                  </div>
                )}
                {images.map((image) => (
                  <GeneratedImageCard
                    key={image._id}
                    image={image}
                    onExpand={setLightboxItem}
                    onSaveToLibrary={(id) => saveToLibrary(id)}
                    onDelete={setImageToDelete}
                    isSaving={savingIds.includes(image._id)}
                  />
                ))}
              </div>

              {page < totalPages && (
                <div className={styles.loadMoreRow}>
                  <Button
                    variant="secondary"
                    onClick={() => fetchImages({ page: page + 1, append: true })}
                    loading={isLoadingImages}
                  >
                    Load more
                  </Button>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      <AttachmentLightbox
        open={Boolean(lightboxItem)}
        item={lightboxItem}
        onClose={() => setLightboxItem(null)}
      />

      <ConfirmDialog
        open={Boolean(imageToDelete)}
        title="Delete generated image?"
        description="This removes the image from your Image Studio history. Any copy you already saved to your Library will stay preserved."
        confirmLabel="Delete"
        loading={Boolean(deletingId)}
        onConfirm={handleConfirmDelete}
        onCancel={() => setImageToDelete(null)}
      />
    </div>
  );
}
