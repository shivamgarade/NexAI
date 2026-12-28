import PropTypes from 'prop-types';
import {
  FileText,
  Globe,
  BookOpen,
  Paperclip,
  Mic,
  Pencil,
  Trash2,
  ExternalLink,
  Eye,
  Pin,
  MessageSquare,
  MoreVertical,
  Download,
} from 'lucide-react';
import { Dropdown } from '@/components/ui/Dropdown';
import { formatDate } from '@/lib/utils/formatDate';
import { formatFileSize } from '@/lib/utils/formatFileSize';
import { cn } from '@/lib/utils/cn';
import {
  getFileMediaUrl,
  isImageLibraryItem,
  getFileExtension,
} from './fileMediaUtils';
import styles from './LibraryCard.module.scss';

export function LibraryCard({
  item,
  onCardClick,
  onEdit,
  onDelete,
  onTogglePin,
  onSendToChat,
}) {
  const isNote = item.type === 'note';
  const isLink = item.type === 'link';
  const isDoc = item.type === 'document';
  const isFile = item.type === 'file';
  const isImage = isImageLibraryItem(item);
  const mediaUrl = getFileMediaUrl(item);

  const handleDownload = (e) => {
    e?.stopPropagation?.();
    if (!mediaUrl) return;
    const link = document.createElement('a');
    link.href = mediaUrl;
    link.download = item.fileName || item.title || 'download';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Minimal image file tile — matches GeneratedImageCard (pure preview + 3 dots)
  if (isImage) {
    const imageMenuItems = [
      {
        label: 'Open',
        icon: <Eye size={14} />,
        onClick: () => onCardClick?.(item),
      },
      {
        label: 'Download',
        icon: <Download size={14} />,
        onClick: handleDownload,
      },
      {
        label: 'Use in Chat',
        icon: <MessageSquare size={14} />,
        onClick: () => onSendToChat?.(item),
      },
      {
        label: 'Rename',
        icon: <Pencil size={14} />,
        onClick: () => onEdit?.(item),
      },
      { divider: true },
      {
        label: 'Delete',
        icon: <Trash2 size={14} />,
        danger: true,
        onClick: () => onDelete?.(item),
      },
    ];

    return (
      <figure
        className={cn(styles.mediaCard, item.pinned && styles.isPinned)}
        onClick={() => onCardClick?.(item)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onCardClick?.(item);
          }
        }}
        aria-label={`Open ${item.title}`}
      >
        <img
          src={mediaUrl}
          alt={item.title}
          className={styles.mediaImage}
          loading="lazy"
        />
        <div
          className={styles.mediaMenuOverlay}
          onClick={(e) => e.stopPropagation()}
        >
          <Dropdown
            portal
            align="right"
            trigger={
              <button
                type="button"
                className={styles.mediaMoreBtn}
                aria-label="File options"
                title="Options"
              >
                <MoreVertical size={16} />
              </button>
            }
            items={imageMenuItems}
          />
        </div>
      </figure>
    );
  }

  // Minimal non-image file tile — clean icon, extension, name, optional size, 3 dots
  if (isFile) {
    const extLabel = getFileExtension(item);
    const fileMenuItems = [
      {
        label: 'Open',
        icon: <Eye size={14} />,
        onClick: () => onCardClick?.(item),
      },
      ...(mediaUrl
        ? [
            {
              label: 'Download',
              icon: <Download size={14} />,
              onClick: handleDownload,
            },
          ]
        : []),
      {
        label: 'Use in Chat',
        icon: <MessageSquare size={14} />,
        onClick: () => onSendToChat?.(item),
      },
      {
        label: 'Rename',
        icon: <Pencil size={14} />,
        onClick: () => onEdit?.(item),
      },
      { divider: true },
      {
        label: 'Delete',
        icon: <Trash2 size={14} />,
        danger: true,
        onClick: () => onDelete?.(item),
      },
    ];

    return (
      <div
        className={cn(styles.fileTile, item.pinned && styles.isPinned)}
        onClick={() => onCardClick?.(item)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onCardClick?.(item);
          }
        }}
        aria-label={`Open ${item.title}`}
      >
        <div className={styles.fileTileTop}>
          <span className={styles.fileTileIcon}>
            <FileText size={18} />
          </span>
          <div className={styles.metaRight} onClick={(e) => e.stopPropagation()}>
            <Dropdown
              portal
              align="right"
              trigger={
                <button
                  type="button"
                  className={styles.moreBtn}
                  aria-label="File options"
                  title="Options"
                >
                  <MoreVertical size={15} />
                </button>
              }
              items={fileMenuItems}
            />
          </div>
        </div>

        <div className={styles.fileTileBody}>
          <h3 className={styles.title} title={item.title}>
            {item.title}
          </h3>
          <span className={styles.fileTileMeta}>
            {extLabel}
            {item.size > 0 ? ` · ${formatFileSize(item.size)}` : ''}
          </span>
        </div>
      </div>
    );
  }

  const getTypeMeta = () => {
    switch (item.type) {
      case 'note':
        return { label: 'Note', icon: <FileText size={13} />, class: styles.note };
      case 'link':
        return { label: 'Link', icon: <Globe size={13} />, class: styles.link };
      case 'document':
        return { label: 'Document', icon: <BookOpen size={13} />, class: styles.document };
      case 'interview':
        return { label: 'Interview', icon: <Mic size={13} />, class: styles.interview };
      default:
        return { label: 'File', icon: <Paperclip size={13} />, class: styles.file };
    }
  };

  const typeMeta = getTypeMeta();

  const previewExcerpt =
    item.summary ||
    (isNote && item.content ? item.content : '') ||
    (isDoc && Array.isArray(item.sections) && item.sections[0]
      ? `${item.sections[0].heading}: ${item.sections[0].body}`
      : 'Click to view details...');

  const menuItems = [
    {
      label: item.pinned ? 'Unpin item' : 'Pin to top',
      icon: <Pin size={13} className={item.pinned ? styles.pinnedIconFill : undefined} />,
      onClick: () => onTogglePin?.(item),
    },
    {
      label: 'Use in AI Chat',
      icon: <MessageSquare size={13} />,
      onClick: () => onSendToChat?.(item),
    },
    {
      label: 'Open Details',
      icon: <Eye size={13} />,
      onClick: () => onCardClick?.(item),
    },
    ...(isLink && item.url
      ? [
          {
            label: 'Open URL',
            icon: <ExternalLink size={13} />,
            onClick: () => window.open(item.url, '_blank', 'noopener,noreferrer'),
          },
        ]
      : []),
    {
      label: 'Edit',
      icon: <Pencil size={13} />,
      onClick: () => onEdit?.(item),
    },
    { divider: true },
    {
      label: 'Delete',
      icon: <Trash2 size={13} />,
      danger: true,
      onClick: () => onDelete?.(item),
    },
  ];

  return (
    <div
      className={cn(styles.cardWrapper, item.pinned && styles.isPinned)}
      onClick={() => onCardClick?.(item)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onCardClick?.(item);
        }
      }}
      aria-label={`View details for ${item.title}`}
    >
      <div className={styles.topBar}>
        <div className={styles.metaLeft}>
          <span className={cn(styles.typeBadge, typeMeta.class)} title={typeMeta.label}>
            {typeMeta.icon}
          </span>
          <span className={styles.dateText}>{formatDate(item.createdAt)}</span>
        </div>

        <div className={styles.metaRight} onClick={(e) => e.stopPropagation()}>
          {item.pinned && (
            <span className={styles.pinIndicator} title="Pinned item">
              <Pin size={11} className={styles.pinnedIconFill} />
            </span>
          )}
          <Dropdown
            portal
            align="right"
            trigger={
              <button
                type="button"
                className={styles.moreBtn}
                aria-label="Item actions"
                title="More options"
              >
                <MoreVertical size={14} />
              </button>
            }
            items={menuItems}
          />
        </div>
      </div>

      <div className={styles.textBody}>
        <h3 className={styles.title} title={item.title}>
          {item.title}
        </h3>
        <p className={styles.previewText}>{previewExcerpt}</p>
      </div>
    </div>
  );
}

LibraryCard.propTypes = {
  item: PropTypes.shape({
    _id: PropTypes.string.isRequired,
    title: PropTypes.string.isRequired,
    type: PropTypes.string.isRequired,
    summary: PropTypes.string,
    content: PropTypes.string,
    tags: PropTypes.arrayOf(PropTypes.string),
    url: PropTypes.string,
    mimeType: PropTypes.string,
    category: PropTypes.string,
    sections: PropTypes.array,
    fileName: PropTypes.string,
    fileData: PropTypes.string,
    size: PropTypes.number,
    scorecard: PropTypes.object,
    createdAt: PropTypes.string,
    pinned: PropTypes.bool,
  }).isRequired,
  onCardClick: PropTypes.func,
  onEdit: PropTypes.func,
  onDelete: PropTypes.func,
  onTogglePin: PropTypes.func,
  onSendToChat: PropTypes.func,
};
