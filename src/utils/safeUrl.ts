/**
 * URL and media source validation helpers to block javascript:, vbscript:,
 * data:text/html, and SVG script injection in dynamic links and media tags.
 */

const SAFE_EXTERNAL_PROTOCOLS = new Set(['http:', 'https:']);
const SAFE_DATA_IMAGE_REGEX = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i;

/**
 * Returns a normalized http(s) URL string, or null if the URL is invalid
 * or uses a disallowed scheme (such as javascript: or data:).
 */
export function getSafeExternalUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (!SAFE_EXTERNAL_PROTOCOLS.has(parsed.protocol)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Returns a safe image source URL for <img src=...>.
 * Allows http(s) URLs, same-origin relative paths (starting with /),
 * and safe raster base64 data URIs (excluding data:image/svg+xml).
 */
export function getSafeImageSrc(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  if (SAFE_DATA_IMAGE_REGEX.test(trimmed)) {
    return trimmed;
  }

  return getSafeExternalUrl(trimmed);
}

/**
 * Opens an external URL safely only if it uses http: or https:,
 * enforcing noopener and noreferrer.
 */
export function openSafeExternalUrl(rawUrl?: string | null): boolean {
  const safeUrl = getSafeExternalUrl(rawUrl);
  if (!safeUrl || typeof window === 'undefined') return false;
  const link = document.createElement('a');
  link.href = safeUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}
