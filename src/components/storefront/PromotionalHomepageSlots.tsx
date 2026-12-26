import React, { useMemo } from 'react';
import { useStore } from '../../context/StoreContext';
import { PromoHomepagePlacement, PromotionalPage } from '../../types';
import { isPromotionalPageCurrentlyActive } from '../../utils/promotionalEngine';
import { ArrowRight } from 'lucide-react';
import { AutoplaySilentVideo, isVideoMediaUrl } from '../common/AutoplaySilentVideo';

function cleanPromoText(text?: string): string {
  if (!text) return '';
  return text.replace(/[\p{Extended_Pictographic}\uFE0F]/gu, '').replace(/\s+/g, ' ').trim();
}

interface PromotionalHomepageSlotProps {
  position: PromoHomepagePlacement;
}

export const PromotionalHomepageSlot: React.FC<PromotionalHomepageSlotProps> = ({ position }) => {
  const {
    promotionalPages,
    setActivePromotionalPage,
    setActiveModal,
    storeSlotProductBanners,
    promotionSlots,
    products,
    setSelectedProductForDetail,
  } = useStore();

  // Find all currently active promotional pages assigned to this homepage position
  const activePromos = useMemo(() => {
    return promotionalPages
      .filter((p) => p.homepagePlacements.includes(position) && isPromotionalPageCurrentlyActive(p))
      .sort((a, b) => (a.priority || 0) - (b.priority || 0));
  }, [promotionalPages, position]);

  // Find store product banners linked to slots at this position (+ JE Verified products marked as video banners in middle slot)
  const activeSlotProductBanners = useMemo(() => {
    const slotIdsAtPosition = new Set(
      promotionSlots
        .filter((s) => s.placement === position && s.status === 'active')
        .map((s) => s.id)
    );
    const slotBanners = storeSlotProductBanners.filter((b) => slotIdsAtPosition.has(b.slotId));

    if (position !== 'middle') {
      return slotBanners;
    }

    const existingProductIds = new Set(slotBanners.map((b) => b.productId));
    const jeVideoProductBanners = products
      .filter(
        (p) =>
          (p.isJeAssured || p.jeAssuredHealth?.isLiveWithBadge) &&
          Boolean(p.mainVideoUrl?.trim()) &&
          Boolean(p.useVideoAsBanner) &&
          !existingProductIds.has(p.id)
      )
      .map((p) => {
        const salePrice = p.dealPrice || p.regularPrice;
        const discountPct =
          p.mrp > salePrice ? Math.round(((p.mrp - salePrice) / p.mrp) * 100) : 0;
        return {
          id: `je-video-banner-${p.id}`,
          slotId: 'je-video-spotlight',
          slotName: 'JE Verified Video Showcase',
          storeId: 'master',
          storeName: 'Javed Electronics',
          productId: p.id,
          productName: p.name,
          productSku: p.sku,
          productImage: p.images[0] || '',
          category: p.categoryId,
          regularPrice: p.mrp || p.regularPrice,
          mrp: p.mrp,
          salePrice,
          discountPct,
          bannerImageUrl: p.images[0] || '',
          bannerVideoUrl: p.mainVideoUrl!.trim(),
          headline: p.name,
          subheadline: p.shortDescription || `JE Verified ${p.brand} — Tap video to open product details`,
          ctaText: 'View Product',
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      });

    return [...jeVideoProductBanners, ...slotBanners];
  }, [promotionSlots, storeSlotProductBanners, position, products]);

  if (activePromos.length === 0 && activeSlotProductBanners.length === 0) return null;

  const handleOpenPromo = (promo: PromotionalPage) => {
    setActivePromotionalPage(promo);
    setActiveModal('promotional_page');
  };

  const handleOpenLinkedProduct = (productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (prod) {
      setSelectedProductForDetail(prod);
      setActiveModal('product_detail');
    }
  };

  // ==========================================
  // TOP POSITION (Announcements / Top Marquee Banner)
  // ==========================================
  if (position === 'top') {
    const primaryBanner = activeSlotProductBanners[0];
    const primaryPromo = activePromos[0];

    if (primaryBanner) {
      const topBannerVideoUrl =
        primaryBanner.bannerVideoUrl?.trim() ||
        (isVideoMediaUrl(primaryBanner.bannerImageUrl) ? primaryBanner.bannerImageUrl.trim() : '');

      if (topBannerVideoUrl) {
        return (
          <div className="w-full max-w-7xl mx-auto px-2.5 sm:px-4 pt-2.5 relative z-20">
            <button
              type="button"
              onClick={() => handleOpenLinkedProduct(primaryBanner.productId)}
              aria-label={primaryBanner.productName || primaryBanner.headline}
              className="relative block w-full rounded-2xl overflow-hidden cursor-pointer border border-slate-200 bg-slate-100 h-28 sm:h-36 md:h-44"
            >
              <AutoplaySilentVideo
                src={topBannerVideoUrl}
                poster={primaryBanner.productImage || primaryBanner.bannerImageUrl}
                alt={primaryBanner.productName || primaryBanner.headline}
                className="w-full h-full object-cover"
              />
            </button>
          </div>
        );
      }

      return (
        <div className="w-full bg-slate-900 text-white border-b border-slate-800 relative z-20">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs">
            <button
              type="button"
              onClick={() => handleOpenLinkedProduct(primaryBanner.productId)}
              className="flex items-center gap-2.5 truncate cursor-pointer flex-1 text-left"
            >
              <span className="font-medium text-slate-100 truncate">
                {cleanPromoText(primaryBanner.headline)} — {primaryBanner.productName}
              </span>
              <span className="text-[11px] font-semibold text-white shrink-0">
                ₹{primaryBanner.salePrice.toLocaleString('en-IN')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenLinkedProduct(primaryBanner.productId)}
              className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-slate-200 hover:text-white shrink-0 cursor-pointer"
            >
              <span>{cleanPromoText(primaryBanner.ctaText) || 'View'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      );
    }

    if (primaryPromo) {
      return (
        <div className="w-full bg-slate-900 text-white border-b border-slate-800 relative z-20">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs">
            <button
              type="button"
              onClick={() => handleOpenPromo(primaryPromo)}
              className="flex items-center gap-2 truncate cursor-pointer flex-1 text-left"
            >
              <span className="font-medium text-slate-100 truncate">
                {cleanPromoText(primaryPromo.placementText || primaryPromo.bannerHeadline)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenPromo(primaryPromo)}
              className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-slate-200 hover:text-white shrink-0 cursor-pointer"
            >
              <span>View Deals</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      );
    }
    return null;
  }

  // ==========================================
  // MIDDLE POSITION (Featured Card / Banner between sections)
  // ==========================================
  if (position === 'middle') {
    return (
      <div className="w-full max-w-7xl mx-auto px-2.5 sm:px-4 my-6 sm:my-8 box-border">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Store-linked Uploaded Banners in Middle Slot (clickable image/video only) */}
          {activeSlotProductBanners.slice(0, 2).map((banner) => {
            const bannerVideoSrc =
              banner.bannerVideoUrl?.trim() ||
              (isVideoMediaUrl(banner.bannerImageUrl) ? banner.bannerImageUrl.trim() : '');

            return (
              <button
                key={banner.id}
                type="button"
                onClick={() => handleOpenLinkedProduct(banner.productId)}
                aria-label={banner.productName || banner.headline}
                className="relative block w-full rounded-2xl overflow-hidden cursor-pointer border border-slate-200 bg-slate-100 h-44 sm:h-52"
              >
                {bannerVideoSrc ? (
                  <AutoplaySilentVideo
                    src={bannerVideoSrc}
                    poster={banner.productImage || (!isVideoMediaUrl(banner.bannerImageUrl) ? banner.bannerImageUrl : undefined)}
                    alt={banner.productName || banner.headline}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={banner.bannerImageUrl || banner.productImage}
                    alt={banner.productName || banner.headline}
                    className="w-full h-full object-cover"
                  />
                )}
              </button>
            );
          })}

          {/* Fallback to Active Promos if banners < 2 */}
          {activeSlotProductBanners.length < 2 &&
            activePromos.slice(0, 2 - activeSlotProductBanners.length).map((promo) => {
              const promoVideoSrc =
                promo.bannerVideoUrl?.trim() ||
                (isVideoMediaUrl(promo.bannerImageUrl) ? promo.bannerImageUrl.trim() : '');
              return (
                <button
                  key={promo.id}
                  type="button"
                  onClick={() => handleOpenPromo(promo)}
                  className="group relative rounded-2xl overflow-hidden cursor-pointer border border-slate-200 bg-slate-900 flex flex-col justify-between text-left min-h-[160px] sm:min-h-[188px]"
                >
                  {promoVideoSrc ? (
                    <AutoplaySilentVideo
                      src={promoVideoSrc}
                      poster={!isVideoMediaUrl(promo.bannerImageUrl) ? promo.bannerImageUrl : undefined}
                      alt={cleanPromoText(promo.bannerHeadline)}
                      className="absolute inset-0 z-0 w-full h-full object-cover opacity-35"
                    />
                  ) : promo.bannerImageUrl ? (
                    <img
                      src={promo.bannerImageUrl}
                      alt={cleanPromoText(promo.bannerHeadline)}
                      className="absolute inset-0 z-0 w-full h-full object-cover opacity-35"
                    />
                  ) : null}
                  <div className="absolute inset-0 z-0 bg-slate-950/45" />

                  <div className="relative z-10 p-5 sm:p-6 text-white flex flex-col justify-between h-full gap-4">
                    <div>
                      <h3 className="text-base sm:text-lg font-bold tracking-tight leading-snug">
                        {cleanPromoText(promo.bannerHeadline)}
                      </h3>
                      {promo.bannerSubtext && (
                        <p className="text-xs text-slate-200 line-clamp-2 mt-1.5">
                          {cleanPromoText(promo.bannerSubtext)}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-end">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                        <span>View Deals</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
        </div>
      </div>
    );
  }

  // ==========================================
  // BOTTOM POSITION (Bottom Showcase Bar before Footer)
  // ==========================================
  if (position === 'bottom') {
    const bottomBanner = activeSlotProductBanners[0];
    const bottomPromo = activePromos[0];

    if (bottomBanner) {
      const bottomBannerVideoSrc =
        bottomBanner.bannerVideoUrl?.trim() ||
        (isVideoMediaUrl(bottomBanner.bannerImageUrl) ? bottomBanner.bannerImageUrl.trim() : '');
      return (
        <div className="w-full max-w-7xl mx-auto px-2.5 sm:px-4 my-8 box-border">
          <button
            type="button"
            onClick={() => handleOpenLinkedProduct(bottomBanner.productId)}
            aria-label={bottomBanner.productName || bottomBanner.headline}
            className="relative block w-full rounded-2xl overflow-hidden cursor-pointer border border-slate-200 bg-slate-100 h-44 sm:h-56 md:h-64"
          >
            {bottomBannerVideoSrc ? (
              <AutoplaySilentVideo
                src={bottomBannerVideoSrc}
                poster={bottomBanner.productImage || (!isVideoMediaUrl(bottomBanner.bannerImageUrl) ? bottomBanner.bannerImageUrl : undefined)}
                alt={bottomBanner.productName || bottomBanner.headline}
                className="w-full h-full object-cover"
              />
            ) : (
              <img
                src={bottomBanner.bannerImageUrl || bottomBanner.productImage}
                alt={bottomBanner.productName || bottomBanner.headline}
                className="w-full h-full object-cover"
              />
            )}
          </button>
        </div>
      );
    }

    if (bottomPromo) {
      const bottomPromoVideoSrc =
        bottomPromo.bannerVideoUrl?.trim() ||
        (isVideoMediaUrl(bottomPromo.bannerImageUrl) ? bottomPromo.bannerImageUrl.trim() : '');
      return (
        <div className="w-full max-w-7xl mx-auto px-2.5 sm:px-4 my-8 box-border">
          <div
            onClick={() => handleOpenPromo(bottomPromo)}
            className="relative rounded-2xl overflow-hidden cursor-pointer border border-slate-200 bg-slate-900 p-5 sm:p-7 text-white flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            {bottomPromoVideoSrc ? (
              <AutoplaySilentVideo
                src={bottomPromoVideoSrc}
                poster={!isVideoMediaUrl(bottomPromo.bannerImageUrl) ? bottomPromo.bannerImageUrl : undefined}
                alt={cleanPromoText(bottomPromo.bannerHeadline)}
                className="absolute inset-0 z-0 w-full h-full object-cover opacity-35"
              />
            ) : bottomPromo.bannerImageUrl ? (
              <img
                src={bottomPromo.bannerImageUrl}
                alt={cleanPromoText(bottomPromo.bannerHeadline)}
                className="absolute inset-0 z-0 w-full h-full object-cover opacity-35"
              />
            ) : null}
            <div className="absolute inset-0 z-0 bg-slate-950/45" />

            <div className="relative z-10 space-y-1 max-w-2xl">
              <h3 className="text-lg sm:text-xl font-bold tracking-tight leading-snug">
                {cleanPromoText(bottomPromo.bannerHeadline)}
              </h3>
              {bottomPromo.bannerSubtext && (
                <p className="text-xs sm:text-sm text-slate-200 line-clamp-2">
                  {cleanPromoText(bottomPromo.bannerSubtext)}
                </p>
              )}
            </div>

            <div className="relative z-10 shrink-0">
              <button
                type="button"
                className="w-full sm:w-auto px-5 py-2.5 bg-white hover:bg-slate-100 text-slate-900 font-semibold text-xs rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>View Deals</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      );
    }
    return null;
  }

  return null;
};
