import { useNavigate } from 'react-router-dom';
import PropTypes from 'prop-types';
import {
  Maximize2,
  Download,
  Bookmark,
  FolderOpen,
  Trash2,
  MoreVertical,
} from 'lucide-react';
import { Dropdown } from '@/components/ui/Dropdown';
import { resolveMediaUrl } from '@/lib/utils/mediaUrl';
import { ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils/cn';
import styles from './GeneratedImageCard.module.scss';

const ASPECT_RATIO_CSS = {
  '1:1': '1 / 1',
  '1:1-fast': '1 / 1',
  '16:9': '16 / 9',
  '9:16': '9 / 16',
  '4:3': '4 / 3',
  '3:4': '3 / 4',
};

function resolveAspectCss(image) {
  if (image?.aspectRatio && ASPECT_RATIO_CSS[image.aspectRatio]) {
    return ASPECT_RATIO_CSS[image.aspectRatio];
  }
  if (image?.width && image?.height) {
    return `${image.width} / ${image.height}`;
  }
  return '1 / 1';
}

export function GeneratedImageCard({
  image,
  onExpand,
  onSaveToLibrary,
  onDelete,
  isSaving = false,
  compact = false,
  square = false,
  className,
}) {
  const navigate = useNavigate();

  if (!image) return null;

  const imageId = image._id || image.imageId;
  const resolvedUrl = resolveMediaUrl(image.url);
  const isSaved = Boolean(image.libraryItemId);
  const aspectCss = resolveAspectCss(image);

  const openLightbox = () => {
    onExpand?.({
      src: resolvedUrl,
      name: image.prompt || 'Generated Image',
      type: 'image',
      mimeType: image.mimeType || 'image/png',
      size: image.size,
    });
  };

  const handleDownload = (e) => {
    e?.stopPropagation?.();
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

  const menuItems = [
    {
      label: 'View full size',
      icon: <Maximize2 size={14} />,
      onClick: openLightbox,
    },
    {
      label: 'Download image',
      icon: <Download size={14} />,
      onClick: handleDownload,
    },
    ...(isSaved
      ? [
          {
            label: 'View in Library',
            icon: <FolderOpen size={14} />,
            onClick: () => navigate(`${ROUTES.LIBRARY}?tab=images`),
          },
        ]
      : onSaveToLibrary && imageId
        ? [
            {
              label: isSaving ? 'Saving...' : 'Save to Library',
              icon: <Bookmark size={14} />,
              disabled: isSaving,
              onClick: () => onSaveToLibrary(imageId, image),
            },
          ]
        : []),
    ...(onDelete && imageId
      ? [
          { divider: true },
          {
            label: 'Delete image',
            icon: <Trash2 size={14} />,
            danger: true,
            onClick: () => onDelete(image),
          },
        ]
      : []),
  ];

  return (
    <figure className={cn(styles.card, compact && styles.compact, className)}>
      <div
        className={cn(styles.mediaFrame, square && styles.squareFrame)}
        style={square ? undefined : { aspectRatio: aspectCss }}
        onClick={openLightbox}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openLightbox();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label={`Open image: ${image.prompt || 'AI generated image'}`}
      >
        <img
          src={resolvedUrl}
          alt={image.prompt || 'AI generated image'}
          className={styles.image}
          loading="lazy"
        />

        <div
          className={styles.menuOverlay}
          onClick={(e) => e.stopPropagation()}
        >
          <Dropdown
            align="right"
            portal
            trigger={
              <button
                type="button"
                className={styles.moreBtn}
                aria-label="Image options"
                title="Image options"
              >
                <MoreVertical size={16} />
              </button>
            }
            items={menuItems}
          />
        </div>
      </div>
    </figure>
  );
}

GeneratedImageCard.propTypes = {
  image: PropTypes.shape({
    _id: PropTypes.string,
    imageId: PropTypes.string,
    prompt: PropTypes.string,
    url: PropTypes.string,
    aspectRatio: PropTypes.string,
    width: PropTypes.number,
    height: PropTypes.number,
    mimeType: PropTypes.string,
    size: PropTypes.number,
    libraryItemId: PropTypes.string,
  }).isRequired,
  onExpand: PropTypes.func,
  onSaveToLibrary: PropTypes.func,
  onDelete: PropTypes.func,
  isSaving: PropTypes.bool,
  compact: PropTypes.bool,
  square: PropTypes.bool,
  className: PropTypes.string,
};
