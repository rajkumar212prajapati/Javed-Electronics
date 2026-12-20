import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  ImagePlus,
  Link2,
  ListMusic,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { formatINR } from '../../utils/currency';
import type {
  CuratedProductPlaylist,
  HeroPromoBannerSlide,
} from '../../types/heroBannerPlaylist';
import {
  BANNER_IMAGE_RULES,
  MAX_HERO_BANNERS,
  MIN_ACTIVE_HERO_BANNERS,
  RECOMMENDED_HERO_BANNERS,
  buildPlaylistPath,
  buildPlaylistShareUrl,
  createDefaultHeroBanners,
  createDefaultProductPlaylists,
  extractPlaylistSlugFromUrl,
  loadHeroBanners,
  loadProductPlaylists,
  navigateToProductPlaylist,
  saveHeroBanners,
  saveProductPlaylists,
  slugifyPlaylistName,
  validateBannerImageFile,
  validateBannerTargetUrl,
  validateHeroBannerCollection,
} from '../../utils/heroBannerPlaylistStore';

export const HeroBannersAndPlaylistsManager: React.FC = () => {
  const { products, categories, currentUser, currentRole, setIsOperationalView } = useStore();

  const canManage =
    currentRole === 'super_admin' ||
    currentRole === 'catalogue_manager' ||
    currentRole === 'category_manager';

  const [subTab, setSubTab] = useState<'banners' | 'playlists'>('banners');

  // --- HERO BANNER STATE ---
  const [slides, setSlides] = useState<HeroPromoBannerSlide[]>(() => loadHeroBanners());
  const [bannerNotice, setBannerNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [editingSlideId, setEditingSlideId] = useState<string | null>(null);

  // Add / Edit Banner form state
  const [draftImageUrl, setDraftImageUrl] = useState('');
  const [draftWidth, setDraftWidth] = useState(0);
  const [draftHeight, setDraftHeight] = useState(0);
  const [draftFileSize, setDraftFileSize] = useState<number | undefined>(undefined);
  const [draftTargetUrl, setDraftTargetUrl] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftSubtitle, setDraftSubtitle] = useState('');
  const [draftImageError, setDraftImageError] = useState<string | null>(null);
  const [draftLinkError, setDraftLinkError] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // --- PRODUCT PLAYLISTS STATE ---
  const [playlists, setPlaylists] = useState<CuratedProductPlaylist[]>(() =>
    loadProductPlaylists(products)
  );
  const [playlistNotice, setPlaylistNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [editingPlaylistId, setEditingPlaylistId] = useState<string | null>(null);
  const [plTitle, setPlTitle] = useState('');
  const [plSlug, setPlSlug] = useState('');
  const [plSlugTouched, setPlSlugTouched] = useState(false);
  const [plDescription, setPlDescription] = useState('');
  const [plProductIds, setPlProductIds] = useState<string[]>([]);
  const [plSearch, setPlSearch] = useState('');
  const [plCategoryFilter, setPlCategoryFilter] = useState<string>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const bannerValidation = useMemo(() => validateHeroBannerCollection(slides), [slides]);

  const productMap = useMemo(() => {
    const map = new Map<string, (typeof products)[number]>();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const filteredCatalogueProducts = useMemo(() => {
    const q = plSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (plCategoryFilter !== 'all' && p.categoryId !== plCategoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        String(p.sku || '').toLowerCase().includes(q)
      );
    });
  }, [products, plSearch, plCategoryFilter]);

  const resetBannerForm = () => {
    setEditingSlideId(null);
    setDraftImageUrl('');
    setDraftWidth(0);
    setDraftHeight(0);
    setDraftFileSize(undefined);
    setDraftTargetUrl('');
    setDraftTitle('');
    setDraftSubtitle('');
    setDraftImageError(null);
    setDraftLinkError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleImageFileSelect = async (file: File | null | undefined) => {
    if (!file) return;
    setUploadingImage(true);
    setDraftImageError(null);
    const result = await validateBannerImageFile(file);
    setUploadingImage(false);
    if (!result.ok || !result.dataUrl) {
      setDraftImageError(result.error || 'Image does not meet banner upload conditions.');
      return;
    }
    setDraftImageUrl(result.dataUrl);
    setDraftWidth(result.width || 0);
    setDraftHeight(result.height || 0);
    setDraftFileSize(result.fileSizeBytes);
  };

  const handleAddOrUpdateSlide = (e: React.FormEvent) => {
    e.preventDefault();
    setBannerNotice(null);
    setDraftImageError(null);
    setDraftLinkError(null);

    if (!draftImageUrl) {
      setDraftImageError('Upload a valid landscape banner image first.');
      return;
    }

    const linkCheck = validateBannerTargetUrl(draftTargetUrl);
    if (!linkCheck.ok || !linkCheck.normalizedUrl) {
      setDraftLinkError(linkCheck.error || 'Redirect link is mandatory.');
      return;
    }

    if (!editingSlideId && slides.length >= MAX_HERO_BANNERS) {
      setBannerNotice({
        type: 'error',
        text: `Maximum ${MAX_HERO_BANNERS} hero banner slides allowed. Remove or edit an existing slide.`,
      });
      return;
    }

    const matchedPlaylist =
      linkCheck.playlistSlug
        ? playlists.find((pl) => pl.slug === linkCheck.playlistSlug)
        : undefined;

    const now = new Date().toISOString();
    let updatedSlides: HeroPromoBannerSlide[];

    if (editingSlideId) {
      updatedSlides = slides.map((s) =>
        s.id === editingSlideId
          ? {
              ...s,
              title: draftTitle.trim(),
              subtitle: draftSubtitle.trim() || undefined,
              imageUrl: draftImageUrl,
              imageWidth: draftWidth || s.imageWidth,
              imageHeight: draftHeight || s.imageHeight,
              fileSizeBytes: draftFileSize ?? s.fileSizeBytes,
              targetUrl: linkCheck.normalizedUrl!,
              playlistId: matchedPlaylist?.id,
              updatedAt: now,
              updatedBy: currentUser.name,
            }
          : s
      );
    } else {
      const nextSlide: HeroPromoBannerSlide = {
        id: `hero_slide_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: draftTitle.trim(),
        subtitle: draftSubtitle.trim() || undefined,
        imageUrl: draftImageUrl,
        imageWidth: draftWidth || 1600,
        imageHeight: draftHeight || 450,
        fileSizeBytes: draftFileSize,
        targetUrl: linkCheck.normalizedUrl,
        playlistId: matchedPlaylist?.id,
        isActive: true,
        sortOrder: slides.length,
        updatedAt: now,
        updatedBy: currentUser.name,
      };
      updatedSlides = [...slides, nextSlide];
    }

    setSlides(updatedSlides);
    const saveRes = saveHeroBanners(updatedSlides);
    if (saveRes.ok) {
      setBannerNotice({
        type: 'success',
        text: editingSlideId
          ? 'Banner updated and published live to storefront.'
          : 'Banner added and published live to storefront.',
      });
    } else {
      setBannerNotice({
        type: 'error',
        text: `Banner added to draft, but not yet published: ${saveRes.error}`,
      });
    }
    resetBannerForm();
  };

  const handleEditSlide = (slide: HeroPromoBannerSlide) => {
    setEditingSlideId(slide.id);
    setDraftImageUrl(slide.imageUrl);
    setDraftWidth(slide.imageWidth);
    setDraftHeight(slide.imageHeight);
    setDraftFileSize(slide.fileSizeBytes);
    setDraftTargetUrl(slide.targetUrl);
    setDraftTitle(slide.title || '');
    setDraftSubtitle(slide.subtitle || '');
    setDraftImageError(null);
    setDraftLinkError(null);
    setBannerNotice(null);
  };

  const handleMoveSlide = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= slides.length) return;
    const next = [...slides];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    const reordered = next.map((s, idx) => ({ ...s, sortOrder: idx }));
    setSlides(reordered);
    const res = saveHeroBanners(reordered);
    if (res.ok) {
      setBannerNotice({ type: 'success', text: 'Banner display order saved.' });
    }
  };

  const handleToggleSlideActive = (id: string) => {
    const next = slides.map((s) => (s.id === id ? { ...s, isActive: !s.isActive } : s));
    setSlides(next);
    const check = validateHeroBannerCollection(next);
    if (check.valid) {
      saveHeroBanners(next);
      setBannerNotice({ type: 'success', text: 'Storefront hero banners updated.' });
    } else {
      setBannerNotice({ type: 'error', text: check.errors[0] });
    }
  };

  const handleDeleteSlide = (id: string) => {
    const next = slides.filter((s) => s.id !== id).map((s, idx) => ({ ...s, sortOrder: idx }));
    setSlides(next);
    if (editingSlideId === id) resetBannerForm();
    const check = validateHeroBannerCollection(next);
    if (check.valid) {
      saveHeroBanners(next);
      setBannerNotice({ type: 'success', text: 'Banner removed and storefront updated.' });
    } else {
      setBannerNotice({
        type: 'error',
        text: `Removed from draft. ${check.errors[0]}`,
      });
    }
  };

  const handlePublishBanners = () => {
    const res = saveHeroBanners(slides);
    if (!res.ok) {
      setBannerNotice({ type: 'error', text: res.error || 'Could not publish hero banners.' });
      return;
    }
    setBannerNotice({
      type: 'success',
      text: `Published ${bannerValidation.activeCount} hero banners live to the storefront.`,
    });
  };

  const handleResetDefaultBanners = () => {
    const defaults = createDefaultHeroBanners();
    setSlides(defaults);
    saveHeroBanners(defaults);
    resetBannerForm();
    setBannerNotice({ type: 'success', text: 'Restored 4 default storefront hero banners.' });
  };

  // --- PLAYLIST HANDLERS ---
  const resetPlaylistForm = () => {
    setEditingPlaylistId(null);
    setPlTitle('');
    setPlSlug('');
    setPlSlugTouched(false);
    setPlDescription('');
    setPlProductIds([]);
  };

  const handleEditPlaylist = (pl: CuratedProductPlaylist) => {
    setEditingPlaylistId(pl.id);
    setPlTitle(pl.title);
    setPlSlug(pl.slug);
    setPlSlugTouched(true);
    setPlDescription(pl.description);
    setPlProductIds([...pl.productIds]);
    setPlaylistNotice(null);
  };

  const handleAddProductToPlaylist = (productId: string) => {
    if (plProductIds.includes(productId)) return;
    setPlProductIds((prev) => [...prev, productId]);
  };

  const handleRemoveProductFromPlaylist = (productId: string) => {
    setPlProductIds((prev) => prev.filter((id) => id !== productId));
  };

  const handleMovePlaylistProduct = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= plProductIds.length) return;
    const next = [...plProductIds];
    const [moved] = next.splice(index, 1);
    next.splice(targetIdx, 0, moved);
    setPlProductIds(next);
  };

  const handleSavePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    setPlaylistNotice(null);
    const cleanTitle = plTitle.trim();
    const cleanSlug = slugifyPlaylistName(plSlug || cleanTitle);

    if (!cleanTitle) {
      setPlaylistNotice({ type: 'error', text: 'Enter a playlist title.' });
      return;
    }
    if (!cleanSlug || cleanSlug.length < 2) {
      setPlaylistNotice({ type: 'error', text: 'Enter a valid URL slug (letters, numbers, hyphens).' });
      return;
    }
    if (plProductIds.length === 0) {
      setPlaylistNotice({ type: 'error', text: 'Add at least 1 product to this playlist.' });
      return;
    }

    const duplicateSlug = playlists.find(
      (p) => p.slug === cleanSlug && p.id !== editingPlaylistId
    );
    if (duplicateSlug) {
      setPlaylistNotice({
        type: 'error',
        text: `The playlist link /playlist/${cleanSlug} is already used by "${duplicateSlug.title}". Choose a unique slug.`,
      });
      return;
    }

    const now = new Date().toISOString();
    const firstProductImage = productMap.get(plProductIds[0])?.images?.[0];
    let updated: CuratedProductPlaylist[];

    if (editingPlaylistId) {
      updated = playlists.map((p) =>
        p.id === editingPlaylistId
          ? {
              ...p,
              title: cleanTitle,
              slug: cleanSlug,
              description: plDescription.trim() || `Curated selection of ${plProductIds.length} products.`,
              productIds: [...plProductIds],
              coverImageUrl: p.coverImageUrl || firstProductImage,
              updatedAt: now,
            }
          : p
      );
    } else {
      const nextPl: CuratedProductPlaylist = {
        id: `pl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        slug: cleanSlug,
        title: cleanTitle,
        description: plDescription.trim() || `Curated selection of ${plProductIds.length} products.`,
        productIds: [...plProductIds],
        coverImageUrl: firstProductImage,
        isActive: true,
        createdAt: now,
        updatedAt: now,
        createdBy: currentUser.name,
      };
      updated = [nextPl, ...playlists];
    }

    setPlaylists(updated);
    const saveRes = saveProductPlaylists(updated);
    if (saveRes.ok) {
      setPlaylistNotice({
        type: 'success',
        text: `Playlist saved! Paste ${buildPlaylistPath(cleanSlug)} into any Hero Banner link.`,
      });
      resetPlaylistForm();
    } else {
      setPlaylistNotice({ type: 'error', text: saveRes.error || 'Could not save playlist.' });
    }
  };

  const handleDeletePlaylist = (id: string) => {
    const next = playlists.filter((p) => p.id !== id);
    setPlaylists(next);
    saveProductPlaylists(next);
    if (editingPlaylistId === id) resetPlaylistForm();
    setPlaylistNotice({ type: 'success', text: 'Product playlist deleted.' });
  };

  const handleCopyText = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleAttachPlaylistToBanner = (pl: CuratedProductPlaylist) => {
    setSubTab('banners');
    setDraftTargetUrl(buildPlaylistPath(pl.slug));
    if (!draftTitle.trim()) setDraftTitle(pl.title);
    if (!draftSubtitle.trim()) setDraftSubtitle(pl.description);
    setDraftLinkError(null);
    setBannerNotice({
      type: 'success',
      text: `Playlist link ${buildPlaylistPath(pl.slug)} pasted into the banner form. Upload a banner image to add it.`,
    });
  };

  const handlePreviewPlaylistOnStorefront = (slug: string) => {
    setIsOperationalView(false);
    window.setTimeout(() => {
      navigateToProductPlaylist(slug);
    }, 60);
  };

  const handleResetDefaultPlaylists = () => {
    const defaults = createDefaultProductPlaylists(products);
    setPlaylists(defaults);
    saveProductPlaylists(defaults);
    resetPlaylistForm();
    setPlaylistNotice({ type: 'success', text: 'Restored 4 default product playlists.' });
  };

  if (!canManage) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-600">
        Hero Banner &amp; Product Playlist management is restricted to Catalogue Managers and Super Admins.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Segmented Switch */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">
            Hero Banners &amp; Product Playlists
          </h2>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setSubTab('banners')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              subTab === 'banners'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ImagePlus className="w-3.5 h-3.5" />
            <span>Hero Banners ({slides.filter((s) => s.isActive).length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('playlists')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              subTab === 'playlists'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ListMusic className="w-3.5 h-3.5" />
            <span>Product Playlists ({playlists.length})</span>
          </button>
        </div>
      </div>

      {/* ==================================================================== */}
      {/* SUB-TAB 1: HERO BANNER UPLOADER & SLIDE MANAGER                      */}
      {/* ==================================================================== */}
      {subTab === 'banners' && (
        <div className="space-y-6">
          {/* Publishing Readiness & Rules Strip */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <span>
                  {bannerValidation.valid
                    ? `${bannerValidation.activeCount} active hero banners live on storefront`
                    : `Action required: ${bannerValidation.activeCount} of ${MIN_ACTIVE_HERO_BANNERS} minimum active banners`}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
                <span>Minimum {MIN_ACTIVE_HERO_BANNERS}–{RECOMMENDED_HERO_BANNERS} slides (max {MAX_HERO_BANNERS})</span>
                <span aria-hidden="true">·</span>
                <span>Size: {BANNER_IMAGE_RULES.minWidth}×{BANNER_IMAGE_RULES.minHeight} px min (recommended {BANNER_IMAGE_RULES.recommendedLabel})</span>
                <span aria-hidden="true">·</span>
                <span>Ratio: {BANNER_IMAGE_RULES.minAspectRatio}:1 – {BANNER_IMAGE_RULES.maxAspectRatio}:1 landscape</span>
                <span aria-hidden="true">·</span>
                <span>Max 2 MB (JPG, PNG, WebP)</span>
                <span aria-hidden="true">·</span>
                <span>Redirect link mandatory</span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleResetDefaultBanners}
                className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Defaults</span>
              </button>
              <button
                type="button"
                onClick={handlePublishBanners}
                disabled={!bannerValidation.valid}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-500 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save &amp; Publish Banners</span>
              </button>
            </div>
          </div>

          {!bannerValidation.valid && (
            <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-xl p-3.5 text-xs space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Storefront banner requirements not met yet:</span>
              </div>
              <ul className="list-disc pl-5 space-y-0.5 text-amber-900">
                {bannerValidation.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {bannerNotice && (
            <div
              className={`rounded-xl px-4 py-3 text-xs font-medium border flex items-center gap-2 ${
                bannerNotice.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {bannerNotice.type === 'success' ? (
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{bannerNotice.text}</span>
            </div>
          )}

          {/* 2-Column Layout: Upload Form Left + Active Slides List Right */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Upload & Link Form */}
            <form
              onSubmit={handleAddOrUpdateSlide}
              className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  {editingSlideId ? 'Edit Hero Banner Slide' : 'Upload New Hero Banner'}
                </h3>
                {editingSlideId && (
                  <button
                    type="button"
                    onClick={resetBannerForm}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              {/* Image Upload Dropzone */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-800">
                  Banner Image (Mandatory)
                </label>
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    void handleImageFileSelect(e.dataTransfer.files?.[0]);
                  }}
                  className="border border-dashed border-slate-300 hover:border-slate-500 rounded-xl p-4 bg-slate-50/70 transition-colors"
                >
                  {draftImageUrl ? (
                    <div className="space-y-2.5">
                      <div className="aspect-[21/7] rounded-lg overflow-hidden bg-slate-900">
                        <img
                          src={draftImageUrl}
                          alt="Banner preview"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-600">
                        <span className="font-mono tabular-nums">
                          {draftWidth}×{draftHeight} px
                          {draftFileSize ? ` · ${(draftFileSize / 1024).toFixed(0)} KB` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="font-semibold text-slate-900 hover:underline cursor-pointer"
                        >
                          Replace Image
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-4 space-y-2">
                      <Upload className="w-6 h-6 text-slate-400 mx-auto" />
                      <div className="text-xs text-slate-700 font-medium">
                        Drop a landscape banner image here or{' '}
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="text-slate-950 font-bold underline cursor-pointer"
                        >
                          browse files
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        JPG, PNG, or WebP · Min {BANNER_IMAGE_RULES.minWidth}×{BANNER_IMAGE_RULES.minHeight} px · Landscape {BANNER_IMAGE_RULES.minAspectRatio}:1–{BANNER_IMAGE_RULES.maxAspectRatio}:1 · Max 2 MB
                      </p>
                    </div>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => void handleImageFileSelect(e.target.files?.[0])}
                  />
                </div>
                {uploadingImage && (
                  <p className="text-xs text-slate-600">Validating dimensions and optimizing image...</p>
                )}
                {draftImageError && (
                  <p className="text-xs font-medium text-rose-700">{draftImageError}</p>
                )}
              </div>

              {/* Mandatory Redirect Link */}
              <div className="space-y-2">
                <label htmlFor="hero-banner-target-url" className="block text-xs font-semibold text-slate-800">
                  Redirect Link (Mandatory)
                </label>
                <div className="relative">
                  <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="hero-banner-target-url"
                    type="text"
                    required
                    value={draftTargetUrl}
                    onChange={(e) => {
                      setDraftTargetUrl(e.target.value);
                      setDraftLinkError(null);
                    }}
                    placeholder="Paste /playlist/your-list, /category/audio, or https://..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                {/* Quick Product Playlist Selector */}
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Choose a curated product playlist link"
                    value={extractPlaylistSlugFromUrl(draftTargetUrl) || ''}
                    onChange={(e) => {
                      const slug = e.target.value;
                      if (!slug) return;
                      const picked = playlists.find((p) => p.slug === slug);
                      setDraftTargetUrl(buildPlaylistPath(slug));
                      setDraftLinkError(null);
                      if (picked && !draftTitle.trim()) setDraftTitle(picked.title);
                      if (picked && !draftSubtitle.trim()) setDraftSubtitle(picked.description);
                    }}
                    className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-900"
                  >
                    <option value="">Or pick a Product Playlist link...</option>
                    {playlists.map((pl) => (
                      <option key={pl.id} value={pl.slug}>
                        {pl.title} ({pl.productIds.length} products) — /playlist/{pl.slug}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setSubTab('playlists')}
                    className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    New Playlist
                  </button>
                </div>
                {draftLinkError && (
                  <p className="text-xs font-medium text-rose-700">{draftLinkError}</p>
                )}
              </div>

              {/* Optional Overlay Caption */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="hero-banner-title" className="block text-xs font-semibold text-slate-700">
                    Overlay Headline (Optional)
                  </label>
                  <input
                    id="hero-banner-title"
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder="Leave blank if artwork has text"
                    maxLength={80}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="hero-banner-subtitle" className="block text-xs font-semibold text-slate-700">
                    Subtext (Optional)
                  </label>
                  <input
                    id="hero-banner-subtitle"
                    type="text"
                    value={draftSubtitle}
                    onChange={(e) => setDraftSubtitle(e.target.value)}
                    placeholder="Short offer note"
                    maxLength={120}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={uploadingImage}
                className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>{editingSlideId ? 'Update Banner Slide' : 'Add Hero Banner Slide'}</span>
              </button>
            </form>

            {/* Slides Queue */}
            <div className="xl:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  Configured Hero Slides ({slides.length} / {MAX_HERO_BANNERS})
                </h3>
                <span className="text-xs text-slate-500">
                  Displayed in order on the storefront home banner
                </span>
              </div>

              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white overflow-hidden">
                {slides.map((slide, idx) => {
                  const linkInfo = validateBannerTargetUrl(slide.targetUrl);
                  const linkedPlaylist = linkInfo.playlistSlug
                    ? playlists.find((p) => p.slug === linkInfo.playlistSlug)
                    : undefined;

                  return (
                    <div
                      key={slide.id}
                      className={`p-4 flex flex-col sm:flex-row items-start gap-4 ${
                        !slide.isActive ? 'bg-slate-50/80 opacity-75' : ''
                      }`}
                    >
                      <div className="w-full sm:w-44 aspect-[21/7] sm:aspect-[16/7] rounded-lg overflow-hidden bg-slate-900 shrink-0">
                        <img
                          src={slide.imageUrl}
                          alt={slide.title || `Hero banner ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-semibold text-sm text-slate-900 truncate">
                            {String(idx + 1).padStart(2, '0')}. {slide.title || 'Artwork Banner Slide'}
                          </div>
                          <span
                            className={`text-xs font-semibold shrink-0 ${
                              slide.isActive ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            {slide.isActive ? 'Active' : 'Hidden'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 font-mono tabular-nums">
                          <span>
                            {slide.imageWidth}×{slide.imageHeight} px
                          </span>
                          {slide.fileSizeBytes && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{(slide.fileSizeBytes / 1024).toFixed(0)} KB</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-sans text-slate-700 truncate max-w-[260px]">
                            {linkedPlaylist
                              ? `Playlist: ${linkedPlaylist.title} (${linkedPlaylist.productIds.length} items)`
                              : slide.targetUrl}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1.5">
                          <button
                            type="button"
                            onClick={() => handleEditSlide(slide)}
                            className="px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleSlideActive(slide.id)}
                            className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
                          >
                            {slide.isActive ? 'Hide' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveSlide(idx, -1)}
                            disabled={idx === 0}
                            aria-label="Move banner up"
                            className="p-1.5 text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-md disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveSlide(idx, 1)}
                            disabled={idx === slides.length - 1}
                            aria-label="Move banner down"
                            className="p-1.5 text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-md disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          {linkInfo.kind === 'playlist' && linkInfo.playlistSlug && (
                            <button
                              type="button"
                              onClick={() => handlePreviewPlaylistOnStorefront(linkInfo.playlistSlug!)}
                              className="px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <span>Preview Playlist</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteSlide(slide.id)}
                            aria-label="Delete banner"
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md ml-auto cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* SUB-TAB 2: CURATED PRODUCT PLAYLIST BUILDER                          */}
      {/* ==================================================================== */}
      {subTab === 'playlists' && (
        <div className="space-y-6">
          {playlistNotice && (
            <div
              className={`rounded-xl px-4 py-3 text-xs font-medium border flex items-center gap-2 ${
                playlistNotice.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {playlistNotice.type === 'success' ? (
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{playlistNotice.text}</span>
            </div>
          )}

          {/* Saved Product Playlists Directory */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Saved Product Playlists ({playlists.length})
              </h3>
              <button
                type="button"
                onClick={handleResetDefaultPlaylists}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Defaults</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {playlists.map((pl) => {
                const pathUrl = buildPlaylistPath(pl.slug);
                const fullUrl = buildPlaylistShareUrl(pl.slug);
                const previewProducts = pl.productIds
                  .map((id) => productMap.get(id))
                  .filter((p): p is NonNullable<typeof p> => Boolean(p));

                return (
                  <div
                    key={pl.id}
                    className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-slate-900 truncate">{pl.title}</h4>
                          <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{pl.description}</p>
                        </div>
                        <span className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
                          {previewProducts.length} items
                        </span>
                      </div>

                      {/* Shareable Link Box */}
                      <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 mt-2">
                        <code className="text-[11px] font-mono text-slate-800 truncate">{pathUrl}</code>
                        <button
                          type="button"
                          onClick={() => handleCopyText(`pl-${pl.id}`, fullUrl)}
                          className="text-xs font-semibold text-slate-900 hover:underline flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          {copiedKey === `pl-${pl.id}` ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy Link</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => handleAttachPlaylistToBanner(pl)}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                      >
                        Use in Hero Banner
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditPlaylist(pl)}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                      >
                        Edit Products
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePreviewPlaylistOnStorefront(pl.slug)}
                        className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>Open List</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePlaylist(pl.id)}
                        aria-label={`Delete playlist ${pl.title}`}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md ml-auto cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Create / Edit Playlist Form */}
          <form
            onSubmit={handleSavePlaylist}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {editingPlaylistId ? 'Edit Product Playlist' : 'Create New Product Playlist'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pick products from your catalogue, arrange them in playlist order, and copy the generated link into any Hero Banner.
                </p>
              </div>
              {editingPlaylistId && (
                <button
                  type="button"
                  onClick={resetPlaylistForm}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label htmlFor="playlist-title" className="block text-xs font-semibold text-slate-800">
                  Playlist Name (Mandatory)
                </label>
                <input
                  id="playlist-title"
                  type="text"
                  required
                  value={plTitle}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setPlTitle(nextVal);
                    if (!plSlugTouched) {
                      setPlSlug(slugifyPlaylistName(nextVal));
                    }
                  }}
                  placeholder="e.g., Monsoon Speaker Deals"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="playlist-slug" className="block text-xs font-semibold text-slate-800">
                  Playlist URL Slug
                </label>
                <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white focus-within:ring-2 focus-within:ring-slate-900">
                  <span className="px-2.5 py-2 text-xs font-mono text-slate-500 bg-slate-50 border-r border-slate-200 shrink-0">
                    /playlist/
                  </span>
                  <input
                    id="playlist-slug"
                    type="text"
                    required
                    value={plSlug}
                    onChange={(e) => {
                      setPlSlugTouched(true);
                      setPlSlug(slugifyPlaylistName(e.target.value));
                    }}
                    placeholder="monsoon-speaker-deals"
                    className="flex-1 px-2.5 py-2 text-xs font-mono text-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="md:col-span-2 space-y-1">
                <label htmlFor="playlist-desc" className="block text-xs font-semibold text-slate-800">
                  Short Description
                </label>
                <input
                  id="playlist-desc"
                  type="text"
                  value={plDescription}
                  onChange={(e) => setPlDescription(e.target.value)}
                  placeholder="Handpicked Bluetooth speakers & soundbars with GST invoice"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>
            </div>

            {/* Two-Column Product Selector & Ordered Tracklist */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Left: Search Catalogue & Add */}
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-slate-800">
                  1. Add Products from Master Catalogue
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={plSearch}
                      onChange={(e) => setPlSearch(e.target.value)}
                      placeholder="Search products or brands..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                  <select
                    aria-label="Filter catalogue by category"
                    value={plCategoryFilter}
                    onChange={(e) => setPlCategoryFilter(e.target.value)}
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700"
                  >
                    <option value="all">All Categories</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-72 overflow-y-auto bg-slate-50/50">
                  {filteredCatalogueProducts.slice(0, 40).map((prod) => {
                    const alreadyAdded = plProductIds.includes(prod.id);
                    const price = prod.dealPrice || prod.regularPrice;
                    return (
                      <div key={prod.id} className="p-2.5 flex items-center gap-3 bg-white">
                        <img
                          src={prod.images[0] || '/banners/hero_audio_playlist.jpg'}
                          alt={prod.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-md object-cover bg-slate-100 shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">{prod.name}</div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {prod.brand} · {formatINR(price)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            alreadyAdded
                              ? handleRemoveProductFromPlaylist(prod.id)
                              : handleAddProductToPlaylist(prod.id)
                          }
                          className={`px-2.5 py-1 text-xs font-semibold rounded-md shrink-0 cursor-pointer ${
                            alreadyAdded
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-slate-900 text-white hover:bg-slate-800'
                          }`}
                        >
                          {alreadyAdded ? 'Added' : '+ Add'}
                        </button>
                      </div>
                    );
                  })}
                  {filteredCatalogueProducts.length === 0 && (
                    <div className="p-6 text-center text-xs text-slate-500">
                      No matching products found.
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Current Playlist Order */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                  <span>2. Playlist Product Order ({plProductIds.length} selected)</span>
                  {plProductIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPlProductIds([])}
                      className="text-rose-600 hover:underline cursor-pointer"
                    >
                      Clear All
                    </button>
                  )}
                </div>

                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 min-h-[288px] max-h-72 overflow-y-auto bg-white">
                  {plProductIds.length === 0 ? (
                    <div className="h-72 flex flex-col items-center justify-center text-center p-6 text-slate-500 space-y-1">
                      <ListMusic className="w-6 h-6 text-slate-300" />
                      <span className="text-xs font-medium">No products in this playlist yet</span>
                      <span className="text-[11px]">Click "+ Add" on the left to curate your product list.</span>
                    </div>
                  ) : (
                    plProductIds.map((pid, idx) => {
                      const prod = productMap.get(pid);
                      if (!prod) return null;
                      const price = prod.dealPrice || prod.regularPrice;
                      return (
                        <div key={pid} className="p-2.5 flex items-center gap-2.5">
                          <span className="text-[11px] font-mono tabular-nums text-slate-400 w-5 text-right shrink-0">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <img
                            src={prod.images[0] || '/banners/hero_audio_playlist.jpg'}
                            alt={prod.name}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-md object-cover bg-slate-100 shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">{prod.name}</div>
                            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                              {formatINR(price)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleMovePlaylistProduct(idx, -1)}
                              disabled={idx === 0}
                              aria-label="Move product up"
                              className="p-1 text-slate-500 hover:bg-slate-100 rounded disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMovePlaylistProduct(idx, 1)}
                              disabled={idx === plProductIds.length - 1}
                              aria-label="Move product down"
                              className="p-1 text-slate-500 hover:bg-slate-100 rounded disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveProductFromPlaylist(pid)}
                              aria-label="Remove product from playlist"
                              className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="submit"
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{editingPlaylistId ? 'Save Playlist Changes' : 'Create Product Playlist'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
