/**
 * Resolves relative server media paths (e.g. `/uploads/...`) against the configured API origin
 * when `VITE_API_URL` points to a separate backend domain (e.g. Vercel -> Render).
 * Leaves absolute HTTP(S), data:, and blob: URLs untouched.
 *
 * @param {string} url
 * @returns {string}
 */
export function resolveMediaUrl(url) {
  if (!url || typeof url !== 'string') return '';
  if (
    url.startsWith('http://') ||
    url.startsWith('https://') ||
    url.startsWith('data:') ||
    url.startsWith('blob:')
  ) {
    return url;
  }

  const apiUrl = import.meta.env.VITE_API_URL;
  if (apiUrl && /^https?:\/\//i.test(apiUrl)) {
    try {
      const origin = new URL(apiUrl).origin;
      return `${origin}${url.startsWith('/') ? url : `/${url}`}`;
    } catch {
      return url;
    }
  }

  return url;
}
