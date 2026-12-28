import PropTypes from 'prop-types';
import { Maximize2, Download, Bookmark, Check, Trash2, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { IconButton } from '@/components/ui/IconButton';
import { resolveMediaUrl } from '@/lib/utils/mediaUrl';
import { cn } from '@/lib/utils/cn';
import styles from './GeneratedImageCard.module.scss';

const PROVIDER_LABELS = {
  cloudflare: 'Cloudflare',
  nvidia: 'NVIDIA NIM',
  gemini: 'Gemini',
};

function getShortModelLabel(model = '') {
  if (!model) return '';
  const tail = model.split('/').pop() || model;
  return tail
    .replace('flux-2-klein-4b', 'FLUX.2 Klein')
    .replace('flux-2-klein-9b', 'FLUX.2 Klein 9B')
    .replace('flux-1-schnell', 'FLUX.1 Schnell')
    .replace('flux-1-dev', 'FLUX.1 Dev');
}

export function GeneratedImageCard({
  image,
  onExpand,
  onSaveToLibrary,
  onDelete,
  isSaving = false,
  compact = false,
  className,
}) {
  if (!image) return null;

  const imageId = image._id || image.imageId;
  const resolvedUrl = resolveMediaUrl(image.url);
  const providerLabel = PROVIDER_LABELS[image.provider] || image.provider || 'AI';
  const modelLabel = getShortModelLabel(image.model);
  const isSaved = Boolean(image.libraryItemId);

  const handleDownload = (e) => {
    e.stopPropagation();
    if (!resolvedUrl) return;
    const ext = image.mimeType?.includes('jpeg')
      ? 'jpg'
      : image.mimeType?.includes('webp')
        ? 'webp'
        : 'png';
    const slug = (image.prompt || 'nexai-image')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    const link = document.createElement('a');
    link.href = resolvedUrl;
    link.download = `${slug || 'nexai-image'}.${ext}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <article className={cn(styles.card, compact && styles.compact, className)}>
      <button
        type="button"
        className={styles.mediaFrame}
        onClick={() =>
          onExpand?.({
            src: resolvedUrl,
            name: image.prompt || 'Generated Image',
            type: 'image',
            mimeType: image.mimeType || 'image/png',
            size: image.size,
          })
        }
        aria-label={`Inspect generated image: ${image.prompt || 'AI image'}`}
      >
        <img
          src={resolvedUrl}
          alt={image.prompt || 'AI generated image'}
          className={styles.image}
          loading="lazy"
        />
        <span className={styles.expandOverlay} aria-hidden="true">
          <Maximize2 size={18} />
        </span>
      </button>

      <div className={styles.body}>
        <p className={styles.prompt} title={image.prompt}>
          {image.prompt}
        </p>

        <div className={styles.metaRow}>
          <div className={styles.badges}>
            <Badge tone={image.provider === 'gemini' ? 'accent' : 'success'}>
              <Sparkles size={11} />
              <span>
                {providerLabel}
                {modelLabel ? ` · ${modelLabel}` : ''}
              </span>
            </Badge>
            {image.width && image.height ? (
              <Badge tone="neutral">
                {image.width}×{image.height}
              </Badge>
            ) : null}
            {image.fallbackFrom ? (
              <Badge tone="warning">Fallback</Badge>
            ) : null}
          </div>

          <div className={styles.actions}>
            {onSaveToLibrary && imageId && (
              <IconButton
                icon={isSaved ? <Check size={14} /> : <Bookmark size={14} />}
                label={isSaved ? 'Saved in Library' : 'Save to Library'}
                size="sm"
                variant="ghost"
                disabled={isSaving || isSaved}
                onClick={(e) => {
                  e.stopPropagation();
                  onSaveToLibrary(imageId, image);
                }}
                className={cn(isSaved && styles.savedBtn)}
              />
            )}
            <IconButton
              icon={<Download size={14} />}
              label="Download image"
              size="sm"
              variant="ghost"
              onClick={handleDownload}
            />
            {onDelete && imageId && (
              <IconButton
                icon={<Trash2 size={14} />}
                label="Delete image"
                size="sm"
                variant="ghost"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(image);
                }}
              />
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

GeneratedImageCard.propTypes = {
  image: PropTypes.shape({
    _id: PropTypes.string,
    imageId: PropTypes.string,
    prompt: PropTypes.string,
    url: PropTypes.string,
    provider: PropTypes.string,
    model: PropTypes.string,
    width: PropTypes.number,
    height: PropTypes.number,
    mimeType: PropTypes.string,
    size: PropTypes.number,
    fallbackFrom: PropTypes.string,
    libraryItemId: PropTypes.string,
  }).isRequired,
  onExpand: PropTypes.func,
  onSaveToLibrary: PropTypes.func,
  onDelete: PropTypes.func,
  isSaving: PropTypes.bool,
  compact: PropTypes.bool,
  className: PropTypes.string,
};
