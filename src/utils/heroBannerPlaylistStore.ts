import type { Product } from '../types';
import type {
  BannerImageValidationResult,
  BannerTargetValidationResult,
  CuratedProductPlaylist,
  HeroPromoBannerSlide,
} from '../types/heroBannerPlaylist';

export const HERO_BANNERS_STORAGE_KEY = 'je_catalogue_hero_banners_v1';
export const PRODUCT_PLAYLISTS_STORAGE_KEY = 'je_catalogue_product_playlists_v1';
export const HERO_BANNERS_UPDATED_EVENT = 'je:hero-banners-updated';
export const PLAYLISTS_UPDATED_EVENT = 'je:playlists-updated';
export const OPEN_PLAYLIST_EVENT = 'je:open-playlist';

export const MIN_ACTIVE_HERO_BANNERS = 3;
export const RECOMMENDED_HERO_BANNERS = 4;
export const MAX_HERO_BANNERS = 8;

export const BANNER_IMAGE_RULES = {
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'] as const,
  maxFileSizeBytes: 2 * 1024 * 1024, // 2 MB
  minFileSizeBytes: 2 * 1024, // 2 KB
  minWidth: 800,
  minHeight: 220,
  maxWidth: 4096,
  maxHeight: 2400,
  minAspectRatio: 1.6,
  maxAspectRatio: 5.5,
  recommendedLabel: '1600 × 450 px (or 16:9 landscape)',
};

export function slugifyPlaylistName(input: string): string {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function buildPlaylistPath(slug: string): string {
  const clean = slugifyPlaylistName(slug);
  return `/playlist/${clean}`;
}

export function buildPlaylistShareUrl(slug: string): string {
  const path = buildPlaylistPath(slug);
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${path}`;
  }
  return `https://www.jemart.co.in${path}`;
}

/**
 * Extracts a playlist slug if the URL points to `/playlist/<slug>` (relative, hash, or same-brand domain).
 */
export function extractPlaylistSlugFromUrl(rawUrl: string): string | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;

  const directMatch = trimmed.match(/^\/?playlist\/([a-z0-9-]+)(?:[/?#].*)?$/i);
  if (directMatch?.[1]) {
    return slugifyPlaylistName(directMatch[1]);
  }

  const hashMatch = trimmed.match(/^#\/?playlist\/([a-z0-9-]+)(?:[/?#].*)?$/i);
  if (hashMatch?.[1]) {
    return slugifyPlaylistName(hashMatch[1]);
  }

  try {
    const parsed = new URL(trimmed);
    const pathMatch = parsed.pathname.match(/^\/playlist\/([a-z0-9-]+)\/?$/i);
    if (pathMatch?.[1]) {
      return slugifyPlaylistName(pathMatch[1]);
    }
  } catch {
    // Not a full URL
  }
  return null;
}

/**
 * Validates that a banner redirect URL is present, well-formed, and safe (blocks javascript:/data:/vbscript:).
 */
export function validateBannerTargetUrl(rawUrl: string): BannerTargetValidationResult {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Redirect link is mandatory for every hero banner.' };
  }
  if (/[\r\n\t]/.test(trimmed)) {
    return { ok: false, error: 'Redirect link contains invalid whitespace characters.' };
  }

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('file:')
  ) {
    return { ok: false, error: 'Unsafe link protocol. Use a playlist link (/playlist/...) or an https:// URL.' };
  }

  const playlistSlug = extractPlaylistSlugFromUrl(trimmed);
  if (playlistSlug) {
    return {
      ok: true,
      normalizedUrl: buildPlaylistPath(playlistSlug),
      kind: 'playlist',
      playlistSlug,
    };
  }

  if (trimmed.startsWith('/') || trimmed.startsWith('#')) {
    return {
      ok: true,
      normalizedUrl: trimmed,
      kind: 'internal',
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, error: 'External links must start with https:// or http://.' };
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return { ok: false, error: 'Enter a valid domain URL (e.g. https://www.jemart.co.in/playlist/...).' };
    }
    return {
      ok: true,
      normalizedUrl: parsed.toString(),
      kind: 'external',
    };
  } catch {
    return {
      ok: false,
      error: 'Enter a valid link such as /playlist/festive-audio, #products-section, or https://...',
    };
  }
}

/**
 * Validates an uploaded image file against format, file size, pixel dimensions, and landscape aspect ratio.
 * Normalizes oversized files into compressed JPEG/WebP Data URLs so multiple banners persist reliably.
 */
export async function validateBannerImageFile(file: File): Promise<BannerImageValidationResult> {
  if (!file) {
    return { ok: false, error: 'Please select a banner image file to upload.' };
  }

  if (!BANNER_IMAGE_RULES.allowedMimeTypes.includes(file.type as (typeof BANNER_IMAGE_RULES.allowedMimeTypes)[number])) {
    return {
      ok: false,
      error: `Unsupported image format (${file.type || 'unknown'}). Upload JPG, PNG, or WebP.`,
    };
  }

  if (file.size > BANNER_IMAGE_RULES.maxFileSizeBytes) {
    return {
      ok: false,
      error: `Image is too large (${(file.size / (1024 * 1024)).toFixed(2)} MB). Maximum allowed size is 2.00 MB.`,
    };
  }

  if (file.size < BANNER_IMAGE_RULES.minFileSizeBytes) {
    return {
      ok: false,
      error: 'Image file appears too small or corrupted. Upload a sharp banner image.',
    };
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  }).catch(() => '');

  if (!rawDataUrl) {
    return { ok: false, error: 'Could not read the selected image file.' };
  }

  const dims = await new Promise<{ width: number; height: number } | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = rawDataUrl;
  });

  if (!dims || dims.width <= 0 || dims.height <= 0) {
    return { ok: false, error: 'Unable to detect image dimensions. Choose a valid JPG, PNG, or WebP file.' };
  }

  if (dims.width < BANNER_IMAGE_RULES.minWidth || dims.height < BANNER_IMAGE_RULES.minHeight) {
    return {
      ok: false,
      error: `Image resolution (${dims.width} × ${dims.height} px) is too small. Minimum required size is ${BANNER_IMAGE_RULES.minWidth} × ${BANNER_IMAGE_RULES.minHeight} px.`,
    };
  }

  if (dims.width > BANNER_IMAGE_RULES.maxWidth || dims.height > BANNER_IMAGE_RULES.maxHeight) {
    return {
      ok: false,
      error: `Image resolution (${dims.width} × ${dims.height} px) exceeds maximum allowed (${BANNER_IMAGE_RULES.maxWidth} × ${BANNER_IMAGE_RULES.maxHeight} px).`,
    };
  }

  const aspectRatio = Number((dims.width / dims.height).toFixed(2));
  if (aspectRatio < BANNER_IMAGE_RULES.minAspectRatio || aspectRatio > BANNER_IMAGE_RULES.maxAspectRatio) {
    return {
      ok: false,
      error: `Image aspect ratio (${aspectRatio}:1) must be a wide landscape banner between ${BANNER_IMAGE_RULES.minAspectRatio}:1 and ${BANNER_IMAGE_RULES.maxAspectRatio}:1 (recommended ${BANNER_IMAGE_RULES.recommendedLabel}).`,
    };
  }

  // Compress large uploaded images onto an offscreen canvas (max 1600px wide) to fit browser storage comfortably
  let optimizedDataUrl = rawDataUrl;
  if (file.size > 380 * 1024 && typeof document !== 'undefined') {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = rawDataUrl;
      });
      const targetWidth = Math.min(dims.width, 1600);
      const targetHeight = Math.round((dims.height / dims.width) * targetWidth);
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        const compressed = canvas.toDataURL('image/jpeg', 0.84);
        if (compressed.length > 0 && compressed.length < rawDataUrl.length) {
          optimizedDataUrl = compressed;
        }
      }
    } catch {
      // Keep original data URL if canvas compression fails
    }
  }

  return {
    ok: true,
    dataUrl: optimizedDataUrl,
    width: dims.width,
    height: dims.height,
    fileSizeBytes: file.size,
    aspectRatio,
  };
}

export function validateHeroBannerCollection(slides: HeroPromoBannerSlide[]): {
  valid: boolean;
  activeCount: number;
  errors: string[];
} {
  const errors: string[] = [];
  const activeSlides = slides.filter((s) => s.isActive);

  if (activeSlides.length < MIN_ACTIVE_HERO_BANNERS) {
    errors.push(
      `At least ${MIN_ACTIVE_HERO_BANNERS} active hero banner images are required (currently ${activeSlides.length}). Recommended: ${MIN_ACTIVE_HERO_BANNERS}–${RECOMMENDED_HERO_BANNERS} banners.`
    );
  }
  if (slides.length > MAX_HERO_BANNERS) {
    errors.push(`Maximum ${MAX_HERO_BANNERS} hero banner slides are supported.`);
  }

  activeSlides.forEach((slide, idx) => {
    if (!slide.imageUrl?.trim()) {
      errors.push(`Banner #${idx + 1} is missing an uploaded image.`);
    }
    const urlCheck = validateBannerTargetUrl(slide.targetUrl);
    if (!urlCheck.ok) {
      errors.push(`Banner #${idx + 1}: ${urlCheck.error}`);
    }
  });

  return {
    valid: errors.length === 0,
    activeCount: activeSlides.length,
    errors,
  };
}

function pickProductIdsByCategories(
  products: Product[],
  preferredCategories: string[],
  fallbackStart: number,
  count = 6
): string[] {
  const matched = products.filter((p) => preferredCategories.includes(String(p.categoryId || '').toLowerCase()));
  const ids = matched.map((p) => p.id);
  if (ids.length < 3) {
    const extras = products
      .slice(fallbackStart, fallbackStart + count)
      .map((p) => p.id)
      .filter((id) => !ids.includes(id));
    ids.push(...extras);
  }
  return Array.from(new Set(ids)).slice(0, count);
}

export function createDefaultProductPlaylists(products: Product[]): CuratedProductPlaylist[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'pl_audio_flagships',
      slug: 'wireless-audio-picks',
      title: 'Wireless Audio & ANC Picks',
      description: 'Curated earbuds, over-ear ANC headphones, and Bluetooth speakers with GST invoice & brand warranty.',
      productIds: pickProductIdsByCategories(products, ['audio', 'headphones', 'speakers'], 0, 6),
      coverImageUrl: '/banners/hero_audio_playlist.jpg',
      isActive: true,
      createdAt: now,
      updatedAt: now,
      createdBy: 'Catalogue Manager',
    },
    {
      id: 'pl_smart_wearables',
      slug: 'smartwatches-wearables',
      title: 'Smartwatches & AMOLED Wearables',
      description: 'Bluetooth calling watches, fitness trackers, and metallic strap editions handpicked for daily use.',
      productIds: pickProductIdsByCategories(products, ['smartwatches', 'wearables'], 2, 6),
      coverImageUrl: '/banners/hero_smartwatch_playlist.jpg',
      isActive: true,
      createdAt: now,
      updatedAt: now,
      createdBy: 'Catalogue Manager',
    },
    {
      id: 'pl_fast_charging',
      slug: 'fast-chargers-power',
      title: 'Fast GaN Chargers & Power Essentials',
      description: 'Certified GaN wall adapters, high-capacity power banks, and braided USB-C cables for every device.',
      productIds: pickProductIdsByCategories(products, ['chargers_cables', 'power_banks', 'accessories'], 4, 6),
      coverImageUrl: '/banners/hero_power_playlist.jpg',
      isActive: true,
      createdAt: now,
      updatedAt: now,
      createdBy: 'Catalogue Manager',
    },
    {
      id: 'pl_home_entertainment',
      slug: 'home-theatre-smart-tvs',
      title: '4K Smart TVs & Home Soundbars',
      description: 'Living room entertainment upgrades — frameless 4K displays, soundbars, and home appliances.',
      productIds: pickProductIdsByCategories(products, ['tvs', 'appliances', 'home_appliances', 'audio'], 1, 6),
      coverImageUrl: '/banners/hero_entertainment_playlist.jpg',
      isActive: true,
      createdAt: now,
      updatedAt: now,
      createdBy: 'Catalogue Manager',
    },
  ];
}

export function createDefaultHeroBanners(): HeroPromoBannerSlide[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'hero_slide_audio',
      title: 'Wireless Audio & ANC Lineup',
      subtitle: 'Curated earbuds & studio headphones · GST invoice included',
      imageUrl: '/banners/hero_audio_playlist.jpg',
      imageWidth: 1376,
      imageHeight: 768,
      fileSizeBytes: 556000,
      targetUrl: '/playlist/wireless-audio-picks',
      playlistId: 'pl_audio_flagships',
      isActive: true,
      sortOrder: 0,
      updatedAt: now,
      updatedBy: 'Catalogue Manager',
    },
    {
      id: 'hero_slide_watches',
      title: 'AMOLED Smartwatches Collection',
      subtitle: 'Bluetooth calling & all-day battery wearables',
      imageUrl: '/banners/hero_smartwatch_playlist.jpg',
      imageWidth: 1376,
      imageHeight: 768,
      fileSizeBytes: 675000,
      targetUrl: '/playlist/smartwatches-wearables',
      playlistId: 'pl_smart_wearables',
      isActive: true,
      sortOrder: 1,
      updatedAt: now,
      updatedBy: 'Catalogue Manager',
    },
    {
      id: 'hero_slide_power',
      title: 'Fast GaN Chargers & Power Banks',
      subtitle: 'Safe rapid charging accessories for phones & laptops',
      imageUrl: '/banners/hero_power_playlist.jpg',
      imageWidth: 1376,
      imageHeight: 768,
      fileSizeBytes: 723000,
      targetUrl: '/playlist/fast-chargers-power',
      playlistId: 'pl_fast_charging',
      isActive: true,
      sortOrder: 2,
      updatedAt: now,
      updatedBy: 'Catalogue Manager',
    },
    {
      id: 'hero_slide_entertainment',
      title: '4K Smart TVs & Soundbar Picks',
      subtitle: 'Cinema-grade picture & acoustics delivered across Mumbai MMR',
      imageUrl: '/banners/hero_entertainment_playlist.jpg',
      imageWidth: 1376,
      imageHeight: 768,
      fileSizeBytes: 826000,
      targetUrl: '/playlist/home-theatre-smart-tvs',
      playlistId: 'pl_home_entertainment',
      isActive: true,
      sortOrder: 3,
      updatedAt: now,
      updatedBy: 'Catalogue Manager',
    },
  ];
}

export function loadHeroBanners(): HeroPromoBannerSlide[] {
  if (typeof window === 'undefined') return createDefaultHeroBanners();
  try {
    const raw = window.localStorage.getItem(HERO_BANNERS_STORAGE_KEY);
    if (!raw) return createDefaultHeroBanners();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return createDefaultHeroBanners();
    const validSlides = parsed.filter(
      (item): item is HeroPromoBannerSlide =>
        Boolean(item && typeof item.id === 'string' && typeof item.imageUrl === 'string' && typeof item.targetUrl === 'string')
    );
    return validSlides.length >= MIN_ACTIVE_HERO_BANNERS
      ? validSlides.sort((a, b) => a.sortOrder - b.sortOrder)
      : createDefaultHeroBanners();
  } catch {
    return createDefaultHeroBanners();
  }
}

export function saveHeroBanners(slides: HeroPromoBannerSlide[]): { ok: boolean; error?: string } {
  const check = validateHeroBannerCollection(slides);
  if (!check.valid) {
    return { ok: false, error: check.errors[0] };
  }
  const normalized = slides.map((s, idx) => ({
    ...s,
    sortOrder: idx,
    updatedAt: s.updatedAt || new Date().toISOString(),
  }));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(HERO_BANNERS_STORAGE_KEY, JSON.stringify(normalized));
      window.dispatchEvent(new CustomEvent(HERO_BANNERS_UPDATED_EVENT, { detail: normalized }));
    } catch {
      return {
        ok: false,
        error: 'Storage limit reached. Try uploading slightly smaller banner images (under 1 MB each).',
      };
    }
  }
  return { ok: true };
}

export function loadProductPlaylists(products: Product[]): CuratedProductPlaylist[] {
  if (typeof window === 'undefined') return createDefaultProductPlaylists(products);
  try {
    const raw = window.localStorage.getItem(PRODUCT_PLAYLISTS_STORAGE_KEY);
    if (!raw) return createDefaultProductPlaylists(products);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return createDefaultProductPlaylists(products);
    const valid = parsed.filter(
      (item): item is CuratedProductPlaylist =>
        Boolean(item && typeof item.id === 'string' && typeof item.slug === 'string' && typeof item.title === 'string')
    );
    return valid.length > 0 ? valid : createDefaultProductPlaylists(products);
  } catch {
    return createDefaultProductPlaylists(products);
  }
}

export function saveProductPlaylists(playlists: CuratedProductPlaylist[]): { ok: boolean; error?: string } {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(PRODUCT_PLAYLISTS_STORAGE_KEY, JSON.stringify(playlists));
      window.dispatchEvent(new CustomEvent(PLAYLISTS_UPDATED_EVENT, { detail: playlists }));
    } catch {
      return { ok: false, error: 'Failed to save product playlists to browser storage.' };
    }
  }
  return { ok: true };
}

export function navigateToProductPlaylist(slug: string): void {
  const clean = slugifyPlaylistName(slug);
  if (!clean || typeof window === 'undefined') return;
  const targetPath = buildPlaylistPath(clean);
  if (window.location.pathname !== targetPath) {
    window.history.pushState({ playlistSlug: clean }, '', targetPath);
  }
  window.dispatchEvent(new CustomEvent(OPEN_PLAYLIST_EVENT, { detail: { slug: clean } }));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
