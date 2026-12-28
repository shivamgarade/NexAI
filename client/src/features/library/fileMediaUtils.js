import { resolveMediaUrl } from '@/lib/utils/mediaUrl';

const IMAGE_EXT_REGEX = /\.(png|jpe?g|webp|gif|svg|bmp|avif)$/i;
const PLACEHOLDER_CONTENT_REGEX = /^\[(Image Asset|PDF Document|Attached File):[^\]]*\]$/i;

export function getFileMediaUrl(item) {
  if (!item) return '';
  if (item.url) return resolveMediaUrl(item.url);
  return item.fileData || '';
}

export function isImageLibraryItem(item) {
  if (!item || item.type !== 'file') return false;
  const mediaUrl = getFileMediaUrl(item);
  if (!mediaUrl) return false;
  return Boolean(
    item.mimeType?.startsWith('image/') ||
      IMAGE_EXT_REGEX.test(item.fileName || '') ||
      IMAGE_EXT_REGEX.test(item.url || '') ||
      item.fileData?.startsWith('data:image'),
  );
}

export function isPdfLibraryItem(item) {
  if (!item || item.type !== 'file') return false;
  return Boolean(
    item.mimeType === 'application/pdf' ||
      (item.fileName || item.url || '').toLowerCase().endsWith('.pdf'),
  );
}

export function isPlaceholderFileContent(content) {
  if (typeof content !== 'string') return false;
  return PLACEHOLDER_CONTENT_REGEX.test(content.trim());
}

export function getFileExtension(item) {
  const source = item?.fileName || item?.url || '';
  const match = source.match(/\.([a-zA-Z0-9]{1,6})(?:[?#]|$)/);
  if (match) return match[1].toUpperCase();
  if (item?.mimeType === 'application/pdf') return 'PDF';
  if (item?.mimeType?.startsWith('image/')) return 'IMG';
  return 'FILE';
}
