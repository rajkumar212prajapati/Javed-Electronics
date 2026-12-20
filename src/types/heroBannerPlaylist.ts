export interface HeroPromoBannerSlide {
  id: string;
  title: string;
  subtitle?: string;
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  fileSizeBytes?: number;
  /** Mandatory redirect URL: internal playlist (/playlist/<slug>), storefront route, or https:// URL */
  targetUrl: string;
  playlistId?: string;
  isActive: boolean;
  sortOrder: number;
  updatedAt: string;
  updatedBy?: string;
}

export interface CuratedProductPlaylist {
  id: string;
  slug: string;
  title: string;
  description: string;
  productIds: string[];
  coverImageUrl?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

export interface BannerImageValidationResult {
  ok: boolean;
  error?: string;
  dataUrl?: string;
  width?: number;
  height?: number;
  fileSizeBytes?: number;
  aspectRatio?: number;
}

export interface BannerTargetValidationResult {
  ok: boolean;
  error?: string;
  normalizedUrl?: string;
  kind?: 'playlist' | 'internal' | 'external';
  playlistSlug?: string;
}
