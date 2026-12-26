import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useStore } from '../../context/StoreContext';
import { Product } from '../../types';
import { formatINR, calculateSavings, calculateTaxBreakdown } from '../../utils/currency';
import { isStorefrontVisibleProduct } from '../../utils/productVisibility';
import { getWhatsAppClickToChatUrl, generateProductInquiryMessage } from '../../utils/whatsapp';
import { AutoplaySilentVideo, isVideoMediaUrl } from '../common/AutoplaySilentVideo';
import {
  X,
  ArrowLeft,
  Star,
  ShieldCheck,
  RotateCcw,
  Truck,
  ShoppingCart,
  Heart,
  MessageCircle,
  QrCode,
  Check,
  AlertTriangle,
  Info,
  Percent,
  Plus,
  Minus,
  Tag,
  Box,
  Scale,
  Palette,
  Maximize2,
  Cpu,
  Package,
  Share2,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  Layers,
  CreditCard,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  BadgePercent,
  Compass,
  Flame,
  Clock,
  Copy,
  Image as ImageIcon,
  ShieldOff,
  Ban,
  Home,
  Building2,
  MapPin,
  Phone,
  Lock,
} from 'lucide-react';
import { ProductReviews } from './ProductReviews';
import { getProductBulkDiscountSlabs } from '../../utils/bulkDiscountEngine';
import { ProductShareAndBacklinkModal } from './ProductShareAndBacklinkModal';
import {
  resolveProductWarrantyPolicy,
  formatWarrantyProvidedByLabel,
  formatWarrantyClaimTypeLabel,
  stripWarrantyBlockFromDescription,
} from '../../utils/warrantyPolicy';
import { computeSmartProductSuggestions } from '../../utils/smartSuggestionsUtils';

const FALLBACK_PRODUCT_IMAGE =
  'https://images.unsplash.com/photo-1593998066526-65fcab3021a2?auto=format&fit=crop&w=800&q=80';

export const ProductDetailModal: React.FC = () => {
  const {
    activeModal,
    setActiveModal,
    selectedProductForDetail,
    setSelectedProductForDetail,
    addToCart,
    cart,
    products,
    settings,
    openQrModal,
    bulkDiscountRules,
    coupons,
    campaigns,
    promotionalPages,
    storeSlotProductBanners,
    setActivePromotionalPage,
    smartSuggestionRules,
    buyTogetherCombos,
    openPolicyModal,
    activeOutlet,
    wishlist,
    toggleWishlist,
    productReviews,
  } = useStore();

  const containerRef = useRef<HTMLDivElement>(null);
  const productCarouselRef = useRef<HTMLDivElement>(null);
  const reviewsSectionRef = useRef<HTMLElement>(null);

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [quantity, setQuantity] = useState<number>(1);
  const [addedMessage, setAddedMessage] = useState<string | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);

  // 1. Promotional Offer Banner Carousel State
  const [promoBannerIdx, setPromoBannerIdx] = useState(0);
  const [isPromoBannerPaused, setIsPromoBannerPaused] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // 2. Visual Image Banner Carousel State
  const [imageBannerIdx, setImageBannerIdx] = useState(0);
  const [isImageBannerPaused, setIsImageBannerPaused] = useState(false);

  // 3. Product Carousel & Buy Together State
  const [recTab, setRecTab] = useState<
    'smart' | 'other_brands' | 'accessories' | 'upsell' | 'downsell' | 'bundle'
  >('smart');
  const [productCarouselPage, setProductCarouselPage] = useState(0);
  const [comboSelectionMap, setComboSelectionMap] = useState<Record<string, Record<string, boolean>>>({});
  const [addedComboSuccessId, setAddedComboSuccessId] = useState<string | null>(null);

  // Live timer for Maha Sale countdown
  const [detailNowMs, setDetailNowMs] = useState<number>(Date.now());
  useEffect(() => {
    if (activeModal !== 'product_detail') return;
    const timer = setInterval(() => setDetailNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [activeModal]);

  const formatMahaSaleCountdown = (endTimeStr?: string) => {
    if (!endTimeStr) return '00h 00m 00s';
    const end = new Date(endTimeStr).getTime();
    const diff = end - detailNowMs;
    if (diff <= 0) return '00h 00m 00s';

    const h = Math.floor(diff / (1000 * 60 * 60));
    const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const s = Math.floor((diff % (1000 * 60)) / 1000);

    return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  };

  const product = selectedProductForDetail;

  // Defaults for variants
  const defaultColor = product?.colorVariants?.[0]?.name || 'Midnight Black';
  const defaultSize =
    product?.sizeVariants?.[0]?.size || product?.variants?.[0]?.options?.[0] || '';
  const defaultModule = product?.moduleVariants?.[0]?.moduleName || '';

  const [selectedColor, setSelectedColor] = useState<string>(defaultColor);
  const [selectedSize, setSelectedSize] = useState<string>(defaultSize);
  const [selectedModule, setSelectedModule] = useState<string>(defaultModule);
  const [selectedLegacyVariant, setSelectedLegacyVariant] = useState<string>('');

  // Sync state when selected product changes
  useEffect(() => {
    if (product) {
      setActiveImageIdx(0);
      setQuantity(1);
      setPromoBannerIdx(0);
      setImageBannerIdx(0);
      setProductCarouselPage(0);
      setSelectedColor(product.colorVariants?.[0]?.name || 'Midnight Black');
      setSelectedSize(
        product.sizeVariants?.[0]?.size || product.variants?.[0]?.options?.[0] || ''
      );
      setSelectedModule(product.moduleVariants?.[0]?.moduleName || '');
      setSelectedLegacyVariant('');
      containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [product?.id]);

  // Real verified-buyer reviews only (no fake/mock ratings or counts)
  const verifiedReviews = useMemo(() => {
    if (!product) return [];
    return productReviews.filter(
      (r) =>
        r.productId === product.id &&
        r.isVerifiedPurchase === true &&
        r.moderationStatus === 'approved'
    );
  }, [productReviews, product?.id]);

  const verifiedReviewCount = verifiedReviews.length;
  const verifiedAvgRating = useMemo(() => {
    if (verifiedReviewCount === 0) return 0;
    const sum = verifiedReviews.reduce((acc, r) => acc + r.rating, 0);
    return Math.round((sum / verifiedReviewCount) * 10) / 10;
  }, [verifiedReviews, verifiedReviewCount]);

  // Multi-angle Product Gallery Slides (places JE Verified mainVideoUrl as Slide 1 when present)
  const galleryMedia = useMemo(() => {
    if (!product) {
      return [{ type: 'image' as const, src: FALLBACK_PRODUCT_IMAGE, poster: FALLBACK_PRODUCT_IMAGE }];
    }
    const base = [...(product.images || []).filter(Boolean)];
    product.colorVariants?.forEach((cv) => {
      if (cv.image && !base.includes(cv.image)) {
        base.push(cv.image);
      }
    });
    const supplementalAngles = [
      'https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1526738549149-8e07eca6c147?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=900&q=80',
    ];
    let i = 0;
    while (base.length < 4 && i < supplementalAngles.length) {
      if (!base.includes(supplementalAngles[i])) {
        base.push(supplementalAngles[i]);
      }
      i++;
    }
    const finalImages = base.length > 0 ? base : [FALLBACK_PRODUCT_IMAGE];
    const items: Array<{ type: 'video' | 'reel' | 'image'; src: string; poster?: string }> = [];
    const isJeVerified = Boolean(product.isJeAssured || product.jeAssuredHealth?.isLiveWithBadge);
    if (isJeVerified && product.mainVideoUrl?.trim()) {
      items.push({
        type: 'video',
        src: product.mainVideoUrl.trim(),
        poster: finalImages[0] || FALLBACK_PRODUCT_IMAGE,
      });
    }
    finalImages.forEach((img) => {
      items.push({ type: 'image', src: img });
    });
    if (product.reelVideoUrl?.trim()) {
      items.push({
        type: 'reel',
        src: product.reelVideoUrl.trim(),
        poster: finalImages[0] || FALLBACK_PRODUCT_IMAGE,
      });
    }
    return items;
  }, [product]);

  const galleryImages = useMemo(() => galleryMedia.map((m) => m.src), [galleryMedia]);

  // 1. Top Clickable Uploaded Banner Carousel (only uploaded banners, no overlays or arrows)
  const promoBannerSlides = useMemo(() => {
    if (!product) return [];
    const slides: Array<{
      id: string;
      imageUrl: string;
      videoUrl?: string;
      alt: string;
      linkedProduct: Product;
    }> = [];
    const usedIds = new Set<string>();

    storeSlotProductBanners
      .filter((b) => b.isActive && (b.bannerImageUrl?.trim() || b.bannerVideoUrl?.trim()))
      .forEach((b, idx) => {
        if (slides.length >= 5) return;
        const linked = products.find((p) => p.id === b.productId);
        if (!linked || usedIds.has(linked.id)) return;
        const imgUrl = (b.bannerImageUrl || b.productImage || linked.images?.[0] || '').trim();
        if (!imgUrl && !b.bannerVideoUrl?.trim()) return;
        usedIds.add(linked.id);
        slides.push({
          id: `promo-slot-${b.id}-${idx}`,
          imageUrl: imgUrl,
          videoUrl:
            b.bannerVideoUrl?.trim() ||
            (isVideoMediaUrl(b.bannerImageUrl) ? b.bannerImageUrl.trim() : undefined),
          alt: b.headline || linked.name,
          linkedProduct: linked,
        });
      });

    return slides;
  }, [product, storeSlotProductBanners, products]);

  useEffect(() => {
    if (isPromoBannerPaused || promoBannerSlides.length <= 1) return;
    const timer = setInterval(() => {
      setPromoBannerIdx((prev) => (prev + 1) % promoBannerSlides.length);
    }, 4000);
    return () => clearInterval(timer);
  }, [isPromoBannerPaused, promoBannerSlides.length]);

  // 2. Middle Clickable Uploaded Banner Carousel (only uploaded banners, no overlays or arrows)
  const imageBannerSlides = useMemo(() => {
    if (!product) return [];
    const slides: Array<{
      id: string;
      imageUrl: string;
      videoUrl?: string;
      alt: string;
      linkedProduct: Product;
    }> = [];
    const usedKeys = new Set<string>();

    storeSlotProductBanners
      .filter((b) => b.isActive && (b.bannerImageUrl?.trim() || b.bannerVideoUrl?.trim()))
      .forEach((b, idx) => {
        if (slides.length >= 5) return;
        const linked = products.find((p) => p.id === b.productId) || product;
        const imageUrl = (b.bannerImageUrl || b.productImage || linked.images?.[0] || '').trim();
        const key = `${linked.id}:${imageUrl}`;
        if (usedKeys.has(key)) return;
        usedKeys.add(key);
        slides.push({
          id: `custom-img-banner-${b.id}-${idx}`,
          imageUrl,
          videoUrl:
            b.bannerVideoUrl?.trim() ||
            (isVideoMediaUrl(b.bannerImageUrl) ? b.bannerImageUrl.trim() : undefined),
          alt: b.headline || linked.name,
          linkedProduct: linked,
        });
      });

    return slides;
  }, [product, storeSlotProductBanners, products]);

  useEffect(() => {
    if (isImageBannerPaused || imageBannerSlides.length <= 1) return;
    const timer = setInterval(() => {
      setImageBannerIdx((prev) => (prev + 1) % imageBannerSlides.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [isImageBannerPaused, imageBannerSlides.length]);

  // Cart total item count
  const cartItemCount = useMemo(() => {
    return cart.reduce((sum, item) => sum + item.quantity, 0);
  }, [cart]);

  // 3. Category-Based Smart Product Suggestions & Segregated Recommendations
  const smartSuggestions = useMemo(
    () =>
      computeSmartProductSuggestions(
        product,
        products,
        smartSuggestionRules,
        buyTogetherCombos
      ),
    [product, products, smartSuggestionRules, buyTogetherCombos]
  );

  const smartReasonByProductId = useMemo(() => {
    const map = new Map<string, string>();
    smartSuggestions.allSmartProducts.forEach((item) => {
      map.set(item.product.id, item.reasonTag);
    });
    smartSuggestions.otherBrandProducts.forEach((item) => {
      if (!map.has(item.product.id)) map.set(item.product.id, item.reasonTag);
    });
    smartSuggestions.companionProducts.forEach((item) => {
      map.set(item.product.id, item.reasonTag);
    });
    return map;
  }, [smartSuggestions]);

  const {
    allCarouselProducts,
    otherBrandCarouselProducts,
    companionCarouselProducts,
    upsellProducts,
    downsellProducts,
    bundleProducts,
  } = useMemo(() => {
    if (!product) {
      return {
        allCarouselProducts: [],
        otherBrandCarouselProducts: [],
        companionCarouselProducts: [],
        upsellProducts: [],
        downsellProducts: [],
        bundleProducts: [],
      };
    }

    const prodPrice = product.dealPrice || product.regularPrice;
    const otherProducts = products.filter(
      (p) => p.id !== product.id && isStorefrontVisibleProduct(p)
    );

    const sameCategory = otherProducts.filter((p) => p.categoryId === product.categoryId);
    const otherCategories = otherProducts.filter((p) => p.categoryId !== product.categoryId);

    const higherSame = sameCategory
      .filter((p) => (p.dealPrice || p.regularPrice) > prodPrice)
      .sort((a, b) => (a.dealPrice || a.regularPrice) - (b.dealPrice || b.regularPrice));
    const higherOther = otherCategories
      .filter((p) => (p.dealPrice || p.regularPrice) > prodPrice)
      .sort((a, b) => (a.dealPrice || a.regularPrice) - (b.dealPrice || b.regularPrice));
    const upsells = [...higherSame, ...higherOther].slice(0, 8);

    const lowerSame = sameCategory
      .filter((p) => (p.dealPrice || p.regularPrice) < prodPrice)
      .sort((a, b) => (b.dealPrice || b.regularPrice) - (a.dealPrice || a.regularPrice));
    const lowerOther = otherCategories
      .filter((p) => (p.dealPrice || p.regularPrice) < prodPrice)
      .sort((a, b) => (b.dealPrice || b.regularPrice) - (a.dealPrice || a.regularPrice));
    const downsells = [...lowerSame, ...lowerOther].slice(0, 8);

    const smartOtherBrands = smartSuggestions.otherBrandProducts.map((x) => x.product);
    const smartCompanions = smartSuggestions.companionProducts.map((x) => x.product);
    const smartCombined = smartSuggestions.allSmartProducts.map((x) => x.product);
    const allCombined =
      smartCombined.length > 0
        ? smartCombined
        : [...sameCategory, ...otherCategories].slice(0, 10);

    const bundles =
      smartSuggestions.matchingBundles.length > 0
        ? smartSuggestions.matchingBundles
        : smartCompanions.length > 0
        ? smartCompanions
        : otherProducts.slice(0, 8);

    return {
      allCarouselProducts: allCombined,
      otherBrandCarouselProducts:
        smartOtherBrands.length > 0 ? smartOtherBrands : sameCategory.slice(0, 8),
      companionCarouselProducts:
        smartCompanions.length > 0 ? smartCompanions : otherCategories.slice(0, 8),
      upsellProducts: upsells.length > 0 ? upsells : allCombined,
      downsellProducts: downsells.length > 0 ? downsells : allCombined,
      bundleProducts: bundles,
    };
  }, [products, product, smartSuggestions]);

  const activeCarouselProducts = useMemo(() => {
    switch (recTab) {
      case 'other_brands':
        return otherBrandCarouselProducts;
      case 'accessories':
        return companionCarouselProducts;
      case 'upsell':
        return upsellProducts;
      case 'downsell':
        return downsellProducts;
      case 'bundle':
        return bundleProducts;
      default:
        return allCarouselProducts;
    }
  }, [
    recTab,
    allCarouselProducts,
    otherBrandCarouselProducts,
    companionCarouselProducts,
    upsellProducts,
    downsellProducts,
    bundleProducts,
  ]);

  const scrollProductCarousel = (direction: 'prev' | 'next') => {
    if (!productCarouselRef.current) return;
    const container = productCarouselRef.current;
    const scrollAmount = Math.max(280, container.clientWidth * 0.75);
    const nextScrollLeft =
      direction === 'next'
        ? container.scrollLeft + scrollAmount
        : container.scrollLeft - scrollAmount;
    container.scrollTo({ left: nextScrollLeft, behavior: 'smooth' });
    setProductCarouselPage((prev) =>
      direction === 'next'
        ? Math.min(Math.max(0, activeCarouselProducts.length - 1), prev + 1)
        : Math.max(0, prev - 1)
    );
  };

  if (activeModal !== 'product_detail' || !product) {
    return null;
  }

  // Calculate variant price difference
  const colorObj = product.colorVariants?.find((c) => c.name === selectedColor);
  const sizeObj = product.sizeVariants?.find((s) => s.size === selectedSize);
  const moduleObj = product.moduleVariants?.find((m) => m.moduleName === selectedModule);

  const variantDiff =
    (colorObj?.priceDiff || 0) +
    (sizeObj?.priceDiff || 0) +
    (moduleObj?.priceDiff || 0);

  const basePrice = product.dealPrice || product.regularPrice;
  const currentPrice = basePrice + variantDiff;

  const availableStock = product.stock.onHand - product.stock.reserved;
  const isOutOfStock = availableStock <= 0;
  const { savingsAmount, discountPercentage } = calculateSavings(product.mrp, currentPrice);
  const tax = calculateTaxBreakdown(currentPrice, product.gstRate);

  const bulkSlabs = getProductBulkDiscountSlabs(product, bulkDiscountRules);

  const handleClose = () => {
    setActiveModal(null);
    setSelectedProductForDetail(null);
    setQuantity(1);
  };

  const getVariantLabel = () => {
    const variantParts = [
      selectedColor,
      selectedSize,
      selectedModule,
      selectedLegacyVariant,
    ].filter(Boolean);
    return variantParts.length > 0 ? variantParts.join(' • ') : undefined;
  };

  const handleAdd = (targetProd?: Product) => {
    const prodToAdd = targetProd || product;
    const chosenVariantLabel = targetProd ? undefined : getVariantLabel();
    const qtyToAdd = targetProd ? 1 : quantity;
    const res = addToCart(prodToAdd, qtyToAdd, chosenVariantLabel);
    if (res.success) {
      setAddedMessage(`Added ${prodToAdd.name} (${qtyToAdd}) to cart!`);
      setTimeout(() => setAddedMessage(null), 2200);
    } else {
      setAddedMessage(res.message);
    }
  };

  // Direct Checkout from the Product Page
  const handleDirectCheckout = (targetProduct?: Product) => {
    const prodToBuy = targetProduct || product;
    const variantLabel = targetProduct ? undefined : getVariantLabel();
    const qty = targetProduct ? 1 : quantity;

    addToCart(prodToBuy, qty, variantLabel);
    setActiveModal('checkout');
  };

  const handleSelectRecommendation = (recProduct: Product) => {
    setSelectedProductForDetail(recProduct);
  };

  const handleCopyCoupon = (code: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopiedCode(code);
    setAddedMessage(`Coupon code "${code}" copied! Apply at checkout.`);
    setTimeout(() => {
      setCopiedCode(null);
      setAddedMessage(null);
    }, 2500);
  };

  const whatsappMessage = generateProductInquiryMessage(
    product.name,
    currentPrice,
    product.sku
  );
  const whatsappUrl = getWhatsAppClickToChatUrl(settings.whatsappNumber, whatsappMessage);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 bg-white w-full h-full min-h-screen overflow-y-auto flex flex-col scroll-smooth"
    >
      {/* Top Full-Screen Navigation Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3.5 sm:px-6 py-2.5 sm:py-3 shadow-2xs">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          {/* Back & Breadcrumb */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={handleClose}
              className="p-2 sm:px-3 sm:py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              title="Back to Catalog"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Back to Store</span>
            </button>

            <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-500 font-medium truncate">
              <span>Catalog</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="capitalize">{product.categoryId.replace(/_/g, ' ')}</span>
              {product.subCategoryName && (
                <>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  <span className="text-indigo-600 font-semibold">
                    {product.subCategoryName}
                  </span>
                </>
              )}
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="font-bold text-slate-900 truncate">{product.brand}</span>
            </div>
          </div>

          {/* Action icons & Cart */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Wishlist */}
            <button
              type="button"
              onClick={() => toggleWishlist(product.id)}
              aria-pressed={wishlist.includes(product.id)}
              className={`p-2 sm:px-3 sm:py-1.5 border rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                wishlist.includes(product.id)
                  ? 'bg-rose-50 hover:bg-rose-100 text-rose-600 border-rose-200'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
              title={wishlist.includes(product.id) ? 'Remove from Wishlist' : 'Add to Wishlist'}
            >
              <Heart
                className={`w-4 h-4 ${
                  wishlist.includes(product.id) ? 'fill-rose-500 text-rose-500' : 'text-slate-600'
                }`}
              />
              <span className="hidden sm:inline">
                {wishlist.includes(product.id) ? 'Saved' : 'Wishlist'}
              </span>
            </button>

            {/* Share */}
            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              className="p-2 sm:px-3 sm:py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Share Product"
            >
              <Share2 className="w-4 h-4 text-slate-600" />
              <span className="hidden sm:inline">Share</span>
            </button>

            {/* WhatsApp Support */}
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl cursor-pointer transition-colors"
                title="Ask about product on WhatsApp"
              >
                <MessageCircle className="w-4 h-4" />
              </a>
            )}

            {/* Cart Shortcut with Live Badge */}
            <button
              type="button"
              onClick={() => setActiveModal('cart')}
              className="relative p-2 sm:px-3 sm:py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              title="View Cart"
            >
              <ShoppingCart className="w-4 h-4" />
              <span className="hidden sm:inline">Cart</span>
              {cartItemCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-indigo-600 text-white text-[10px] font-black">
                  {cartItemCount}
                </span>
              )}
            </button>

            {/* Close Button */}
            <button
              type="button"
              onClick={handleClose}
              className="p-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
              title="Close Full Screen View"
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline">Close</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Full-Screen Product Body */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-8 pb-32">
        {/* Added Toast Notification */}
        {addedMessage && (
          <div className="fixed top-16 right-4 z-50 bg-emerald-600 text-white font-bold text-xs sm:text-sm px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2 animate-in fade-in slide-in-from-top-4 duration-200">
            <CheckCircle2 className="w-5 h-5" />
            <span>{addedMessage}</span>
          </div>
        )}

        {/* Top Clickable Image Banner Carousel (No Left/Right Arrows) */}
        {promoBannerSlides.length > 0 && (() => {
          const activePromoSlide = promoBannerSlides[promoBannerIdx % promoBannerSlides.length];
          return (
            <section
              aria-label="Featured Product Banners"
              onMouseEnter={() => setIsPromoBannerPaused(true)}
              onMouseLeave={() => setIsPromoBannerPaused(false)}
              className="relative"
            >
              <button
                type="button"
                onClick={() => handleSelectRecommendation(activePromoSlide.linkedProduct)}
                className="relative block w-full h-28 sm:h-40 md:h-48 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 cursor-pointer group"
                aria-label={activePromoSlide.alt}
              >
                {activePromoSlide.videoUrl ? (
                  <AutoplaySilentVideo
                    src={activePromoSlide.videoUrl}
                    poster={activePromoSlide.imageUrl}
                    alt={activePromoSlide.alt}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={activePromoSlide.imageUrl}
                    alt={activePromoSlide.alt}
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = FALLBACK_PRODUCT_IMAGE;
                    }}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                  />
                )}
              </button>

              {promoBannerSlides.length > 1 && (
                <div className="absolute bottom-2.5 inset-x-0 flex items-center justify-center gap-1.5 pointer-events-none">
                  {promoBannerSlides.map((slide, idx) => (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPromoBannerIdx(idx);
                      }}
                      className={`h-1.5 rounded-full transition-all cursor-pointer pointer-events-auto ${
                        idx === promoBannerIdx % promoBannerSlides.length
                          ? 'w-5 bg-white shadow-xs'
                          : 'w-1.5 bg-white/60 hover:bg-white'
                      }`}
                      aria-label={`Banner ${idx + 1}`}
                    />
                  ))}
                </div>
              )}
            </section>
          );
        })()}

        {/* 2-Column Product Showcase */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
          {/* Left Column: Interactive Product Image Gallery Carousel (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            <div className="sticky top-20 space-y-3.5">
              {/* Main Image / Autoplay Video Carousel Stage */}
              <div className="relative aspect-square rounded-3xl bg-slate-50 border border-slate-200/90 p-6 flex items-center justify-center overflow-hidden shadow-xs group">
                {galleryMedia[activeImageIdx]?.type === 'video' || galleryMedia[activeImageIdx]?.type === 'reel' ? (
                  <div
                    onClick={() => setIsLightboxOpen(true)}
                    className="w-full h-full rounded-2xl overflow-hidden cursor-zoom-in"
                  >
                    <AutoplaySilentVideo
                      src={galleryMedia[activeImageIdx].src}
                      poster={galleryMedia[activeImageIdx].poster || FALLBACK_PRODUCT_IMAGE}
                      alt={
                        galleryMedia[activeImageIdx].type === 'reel'
                          ? `${product.name} - Product Reel`
                          : `${product.name} - Featured Video`
                      }
                      className="w-full h-full object-cover"
                      boomerang={galleryMedia[activeImageIdx].type === 'reel'}
                    />
                  </div>
                ) : (
                  <img
                    src={galleryImages[activeImageIdx] || galleryImages[0] || FALLBACK_PRODUCT_IMAGE}
                    alt={`${product.name} - Slide ${activeImageIdx + 1}`}
                    onClick={() => setIsLightboxOpen(true)}
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = FALLBACK_PRODUCT_IMAGE;
                    }}
                    className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105 cursor-zoom-in"
                  />
                )}

                {/* Left / Right Image Gallery Carousel Arrows */}
                {galleryImages.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveImageIdx(
                          (prev) => (prev - 1 + galleryImages.length) % galleryImages.length
                        )
                      }
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-slate-900 hover:text-white text-slate-800 border border-slate-200 shadow-md flex items-center justify-center cursor-pointer transition-all"
                      title="Previous Product Image"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveImageIdx((prev) => (prev + 1) % galleryImages.length)
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-slate-900 hover:text-white text-slate-800 border border-slate-200 shadow-md flex items-center justify-center cursor-pointer transition-all"
                      title="Next Product Image"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                )}

                {/* Deal Discount Badge */}
                {discountPercentage > 0 && (
                  <div className="absolute top-4 left-4 bg-slate-900 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg shadow-sm flex items-center gap-1">
                    <span>{discountPercentage}% OFF</span>
                  </div>
                )}

                {/* Brand & Zoom Badge */}
                <div className="absolute top-4 right-4 flex items-center gap-1.5">
                  <span className="bg-white/90 backdrop-blur-xs text-slate-800 text-[10px] font-bold px-2.5 py-1 rounded-lg border border-slate-200 shadow-2xs">
                    {product.brand}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsLightboxOpen(true)}
                    className="p-1.5 bg-white/90 hover:bg-slate-900 hover:text-white text-slate-700 rounded-lg border border-slate-200 shadow-2xs cursor-pointer transition-colors"
                    title="Zoom Full Screen"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Bottom Slide Counter & Dots */}
                <div className="absolute bottom-3 inset-x-4 flex items-center justify-between">
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-900/80 text-white text-[10px] font-mono font-bold">
                    {activeImageIdx + 1} / {galleryImages.length}
                  </span>
                  <div className="flex items-center gap-1.5 bg-white/85 backdrop-blur-xs px-2.5 py-1 rounded-full border border-slate-200">
                    {galleryImages.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActiveImageIdx(idx)}
                        className={`h-1.5 rounded-full transition-all cursor-pointer ${
                          activeImageIdx === idx
                            ? 'w-5 bg-indigo-600'
                            : 'w-1.5 bg-slate-300 hover:bg-slate-500'
                        }`}
                        title={`View image ${idx + 1}`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Horizontal Thumbnail Carousel Strip */}
              <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-none">
                {galleryMedia.map((media, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`relative w-16 h-16 rounded-2xl border-2 p-1 bg-white shrink-0 cursor-pointer transition-all overflow-hidden ${
                      activeImageIdx === idx
                        ? 'border-indigo-600 ring-2 ring-indigo-200 shadow-xs'
                        : 'border-slate-200 opacity-70 hover:opacity-100 hover:border-slate-300'
                    }`}
                  >
                    {media.type === 'video' || media.type === 'reel' ? (
                      <div className="relative w-full h-full rounded-xl overflow-hidden bg-slate-900">
                        <AutoplaySilentVideo
                          src={media.src}
                          poster={media.poster || FALLBACK_PRODUCT_IMAGE}
                          alt={
                            media.type === 'reel'
                              ? `${product.name} reel preview`
                              : `${product.name} video preview`
                          }
                          className="w-full h-full object-cover"
                          boomerang={media.type === 'reel'}
                        />
                        <span className="absolute bottom-0.5 inset-x-0.5 text-center text-[8px] font-black uppercase tracking-wider bg-slate-950/80 text-white rounded">
                          {media.type === 'reel' ? 'REEL' : 'VIDEO'}
                        </span>
                      </div>
                    ) : (
                      <img
                        src={media.src}
                        alt={`Thumbnail ${idx + 1}`}
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = FALLBACK_PRODUCT_IMAGE;
                        }}
                        className="w-full h-full object-contain"
                      />
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Title, Price, Direct Checkout CTA & Specs (7 cols) */}
          <div className="lg:col-span-7 space-y-6">
            <div>
              {/* Brand & Subcategory */}
              <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1.5 flex-wrap">
                <span className="font-bold text-indigo-700 uppercase tracking-wider text-[11px]">
                  {product.brand}
                </span>
                {product.subCategoryName && (
                  <>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-600 text-[11px] font-medium">
                      {product.subCategoryName}
                    </span>
                  </>
                )}
              </div>

              {/* Product Title */}
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-slate-900 leading-snug tracking-tight">
                {product.name}
              </h1>

              {/* SKU Bundle / Qty Pack Contents Card (When viewing a Catalogue Manager Bundle) */}
              {product.isBundle && product.bundleItems && product.bundleItems.length > 0 && (
                <div className="mt-3 rounded-xl bg-purple-50/80 border border-purple-200 p-3.5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-extrabold text-purple-950 flex items-center gap-1.5">
                      <Package className="w-4 h-4 text-purple-700" />
                      {product.bundleType === 'qty_pack'
                        ? `Value Quantity Pack (${product.bundleItems[0].qty} Units Included)`
                        : `Included in This Bundle (${product.bundleItems.length} Items)`}
                    </span>
                    {product.targetOutletName && (
                      <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-900 text-[10px] font-extrabold">
                        Store Exclusive: {product.targetOutletName}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {product.bundleItems.map((bi, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2.5 bg-white rounded-lg border border-purple-200/80 p-2"
                      >
                        <img
                          src={bi.image || FALLBACK_PRODUCT_IMAGE}
                          alt={bi.name}
                          className="w-10 h-10 rounded-lg object-cover bg-slate-50 border border-slate-100 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-slate-900 truncate">{bi.name}</p>
                          <p className="text-[11px] text-slate-500">
                            <strong className="text-purple-700">Qty: {bi.qty}×</strong>
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Verified Buyer Rating & Count */}
              <div className="flex items-center gap-2 mt-2 flex-wrap">
                {verifiedReviewCount > 0 ? (
                  <>
                    <div className="flex items-center text-amber-400">
                      {[...Array(5)].map((_, i) => (
                        <Star
                          key={i}
                          className={`w-4 h-4 ${
                            i < Math.round(verifiedAvgRating)
                              ? 'fill-amber-400 text-amber-400'
                              : 'fill-slate-200 text-slate-200'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                      {verifiedAvgRating.toFixed(1)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        reviewsSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
                      }
                      className="text-xs text-slate-600 hover:text-indigo-600 hover:underline font-medium cursor-pointer"
                    >
                      ({verifiedReviewCount}{' '}
                      {verifiedReviewCount === 1 ? 'verified review' : 'verified reviews'})
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      reviewsSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
                    }
                    className="text-xs text-slate-500 hover:text-indigo-600 font-medium cursor-pointer"
                  >
                    No verified reviews yet
                  </button>
                )}
              </div>

              {/* Concise Warranty & Delivery Strip */}
              {(() => {
                const wp = resolveProductWarrantyPolicy(product);
                return (
                  <div className="flex items-center gap-2 mt-3 flex-wrap">
                    {wp.isWarrantyApplicable ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{wp.warrantyTimeFrame} Warranty</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                        <ShieldOff className="w-3.5 h-3.5 text-slate-500" />
                        <span>No Warranty</span>
                      </span>
                    )}

                    {wp.openBoxDeliveryEnabled ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
                        <Lock className="w-3.5 h-3.5 text-amber-700" />
                        <span>Open-Box Delivery</span>
                      </span>
                    ) : wp.isReturnable ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-800 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200">
                        <RotateCcw className="w-3.5 h-3.5 text-blue-600" />
                        <span>{wp.returnEligibleDays}-Day Return</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-800 bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200">
                        <Ban className="w-3.5 h-3.5 text-rose-600" />
                        <span>Non-Returnable</span>
                      </span>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Live Maha Sale Flash Banner with Countdown */}
            {product.isMahaSaleActive && product.mahaSaleEndTime && (
              <div className="p-3.5 sm:p-4 rounded-xl bg-white text-slate-900 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-rose-50 border border-rose-200/80 flex items-center justify-center shrink-0">
                    <Flame className="w-4 h-4 text-rose-600" />
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-rose-700">
                      Official Maha Flash Sale
                    </div>
                    <div className="text-sm sm:text-base font-semibold text-slate-900">
                      {product.mahaSaleDiscountPct || discountPercentage}% OFF Store Flash Deal
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50/80 px-3.5 py-2 rounded-lg border border-slate-200/80 text-center sm:text-right shrink-0">
                  <div className="text-[11px] font-medium text-slate-500 flex items-center justify-center sm:justify-end gap-1">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span>Countdown Ends In</span>
                  </div>
                  <div className="font-mono text-sm font-semibold text-rose-700 tabular-nums">
                    {formatMahaSaleCountdown(product.mahaSaleEndTime)}
                  </div>
                </div>
              </div>
            )}

            {/* Price Box */}
            <div className="p-4 sm:p-5 bg-white border border-slate-200 rounded-2xl space-y-2.5">
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <span className="text-2xl sm:text-3xl font-black text-slate-900 font-mono tracking-tight tabular-nums">
                  {formatINR(currentPrice)}
                </span>
                {product.mrp > currentPrice && (
                  <span className="text-sm text-slate-400 line-through font-mono tabular-nums">
                    {formatINR(product.mrp)}
                  </span>
                )}
                {savingsAmount > 0 && (
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-md border border-emerald-200">
                    {discountPercentage}% off · Save {formatINR(savingsAmount)}
                  </span>
                )}
              </div>

              <div className="text-xs flex items-center justify-between border-t border-slate-100 pt-2 flex-wrap gap-2">
                <span className="text-slate-500">Incl. GST</span>
                {isOutOfStock ? (
                  <span className="text-rose-600 font-semibold flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> Out of Stock
                  </span>
                ) : (
                  <span className="text-emerald-700 font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> In Stock
                  </span>
                )}
              </div>
            </div>

            {/* Bulk Pricing */}
            {bulkSlabs.length > 0 && (
              <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900">
                    Bulk pricing
                  </span>
                  <span className="text-xs text-slate-500">Per unit</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                  {bulkSlabs.map((slab, i) => {
                    const isTierActive =
                      quantity >= slab.minQty &&
                      (i === bulkSlabs.length - 1 || quantity < bulkSlabs[i + 1]?.minQty);

                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setQuantity(slab.minQty)}
                        className={`px-3 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          isTierActive
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white hover:bg-slate-50 text-slate-900 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div
                          className={`text-[11px] font-medium ${
                            isTierActive ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {slab.minQty}+ units
                        </div>
                        <div className="font-semibold font-mono text-sm mt-0.5 tabular-nums">
                          {formatINR(slab.unitPrice)}
                        </div>
                        <div
                          className={`text-[11px] mt-0.5 ${
                            isTierActive ? 'text-emerald-300' : 'text-emerald-700'
                          }`}
                        >
                          {slab.label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* DIRECT ACTION SECTION: Quantity + Add to Cart + BUY NOW CHECKOUT! */}
            <div className="p-5 bg-slate-50 border-2 border-indigo-200/80 rounded-3xl space-y-4 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                {/* Quantity Selector */}
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Quantity:
                  </span>
                  <div className="flex items-center border border-slate-300 rounded-xl bg-white shadow-2xs">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      disabled={quantity <= 1}
                      className="p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-40 rounded-l-xl cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-10 text-center font-bold text-sm font-mono text-slate-900">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(availableStock, q + 1))}
                      disabled={quantity >= availableStock}
                      className="p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-40 rounded-r-xl cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Total Calculated Price */}
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 uppercase font-bold block">
                    Subtotal for {quantity} item{quantity > 1 ? 's' : ''}:
                  </span>
                  <span className="text-xl font-black font-mono text-slate-900">
                    {formatINR(currentPrice * quantity)}
                  </span>
                </div>
              </div>

              {/* Dual CTA Buttons: Add to Cart + Buy Now */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => handleAdd()}
                  disabled={isOutOfStock}
                  className="py-3 px-4 bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 rounded-lg font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <span>Add to Cart</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDirectCheckout()}
                  disabled={isOutOfStock}
                  className="py-3 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold text-sm flex items-center justify-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <span>Buy Now</span>
                </button>
              </div>
            </div>

            {/* Description Overview + Structured Warranty & Return Policy Details */}
            {(() => {
              const wp = resolveProductWarrantyPolicy(product);
              const cleanDesc = stripWarrantyBlockFromDescription(product.description || '');
              const originVal =
                product.countryOfOrigin ||
                product.specifications?.['Country of Origin'] ||
                product.specifications?.['country_of_origin'];
              const makerVal =
                product.manufacturerName || product.importerName || product.packerName;
              const netQtyVal =
                product.netQuantity || product.specifications?.['Net Quantity'];

              const detailRows: Array<{ label: string; value: string }> = [
                {
                  label: 'Warranty',
                  value: wp.isWarrantyApplicable
                    ? `${wp.warrantyTimeFrame} (${formatWarrantyProvidedByLabel(
                        wp.warrantyProvidedBy,
                        wp.warrantyProviderName,
                        product.brand
                      )})`
                    : 'No warranty',
                },
                ...(wp.isWarrantyApplicable
                  ? [
                      {
                        label: 'Service type',
                        value: formatWarrantyClaimTypeLabel(wp.warrantyClaimType),
                      },
                      ...(wp.serviceCenterContact
                        ? [{ label: 'Service contact', value: wp.serviceCenterContact }]
                        : []),
                      ...(wp.serviceCenterAddress
                        ? [{ label: 'Service center', value: wp.serviceCenterAddress }]
                        : []),
                    ]
                  : []),
                {
                  label: 'Delivery',
                  value: wp.openBoxDeliveryEnabled
                    ? 'Open-Box Delivery (check before sharing OTP)'
                    : wp.isReturnable
                    ? `${wp.returnEligibleDays}-day return`
                    : 'Non-returnable',
                },
                ...(originVal ? [{ label: 'Country of origin', value: String(originVal) }] : []),
                ...(makerVal ? [{ label: 'Manufacturer', value: makerVal }] : []),
                ...(netQtyVal ? [{ label: 'Net quantity', value: String(netQtyVal) }] : []),
              ];

              return (
                <div className="space-y-4">
                  {cleanDesc && (
                    <div className="space-y-1.5">
                      <h4 className="text-sm font-semibold text-slate-900">About this product</h4>
                      <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                        {cleanDesc}
                      </p>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <h4 className="text-sm font-semibold text-slate-900">Product details</h4>
                    <div className="divide-y divide-slate-100 border-t border-b border-slate-200">
                      {detailRows.map((row) => (
                        <div
                          key={row.label}
                          className="py-2.5 flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-4 text-xs sm:text-sm"
                        >
                          <span className="text-slate-500 sm:w-40 shrink-0">{row.label}</span>
                          <span className="text-slate-900 font-medium">{row.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Technical Specifications */}
            <div className="space-y-2">
              <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                Technical Specifications
              </h4>
              <div className="rounded-2xl border border-slate-200 overflow-hidden text-xs">
                {Object.entries(product.specifications)
                  .filter(
                    ([key]) =>
                      !/^(ean|sku|product\s*code|barcode|upc|gtin|item\s*code)/i.test(key.trim())
                  )
                  .map(([key, value], idx) => (
                    <div
                      key={key}
                      className={`grid grid-cols-2 p-2.5 ${
                        idx % 2 === 0 ? 'bg-slate-50' : 'bg-white'
                      }`}
                    >
                      <span className="font-semibold text-slate-600 mr-2">{key}</span>
                      <span className="text-slate-900 font-bold break-words">{value}</span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>

        {/* Clickable Image Banner Carousel (3 to 5 linked products, No Left/Right Arrows) */}
        {imageBannerSlides.length > 0 && (() => {
          const activeImgSlide = imageBannerSlides[imageBannerIdx % imageBannerSlides.length];
          return (
            <section
              aria-label="Featured Visual Banners"
              onMouseEnter={() => setIsImageBannerPaused(true)}
              onMouseLeave={() => setIsImageBannerPaused(false)}
              className="pt-6 border-t border-slate-200"
            >
              <div className="relative">
                <button
                  type="button"
                  onClick={() => handleSelectRecommendation(activeImgSlide.linkedProduct)}
                  className="relative block w-full h-48 sm:h-64 md:h-72 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 cursor-pointer group"
                  aria-label={activeImgSlide.alt}
                >
                  {activeImgSlide.videoUrl ? (
                    <AutoplaySilentVideo
                      src={activeImgSlide.videoUrl}
                      poster={activeImgSlide.imageUrl}
                      alt={activeImgSlide.alt}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={activeImgSlide.imageUrl}
                      alt={activeImgSlide.alt}
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = FALLBACK_PRODUCT_IMAGE;
                      }}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                    />
                  )}
                </button>

                {imageBannerSlides.length > 1 && (
                  <div className="absolute bottom-3 inset-x-0 flex items-center justify-center gap-1.5 pointer-events-none">
                    {imageBannerSlides.map((b, idx) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setImageBannerIdx(idx);
                        }}
                        className={`h-1.5 rounded-full transition-all cursor-pointer pointer-events-auto ${
                          idx === imageBannerIdx % imageBannerSlides.length
                            ? 'w-6 bg-white shadow-xs'
                            : 'w-1.5 bg-white/60 hover:bg-white'
                        }`}
                        aria-label={`Banner ${idx + 1}`}
                      />
                    ))}
                  </div>
                )}
              </div>
            </section>
          );
        })()}

        {/* ========================================================================= */}
        {/* 2B. FREQUENTLY BOUGHT TOGETHER (CATALOGUE MANAGER & STAFF COMBOS)         */}
        {/* ========================================================================= */}
        {(smartSuggestions.buyTogetherCombos.length > 0 ||
          smartSuggestions.matchingBundles.length > 0) && (
          <section className="pt-8 border-t-2 border-slate-200 space-y-5">
            {smartSuggestions.buyTogetherCombos.map((combo) => {
              const selForCombo = comboSelectionMap[combo.rule.id] || {};
              const checkedCompanions = combo.companions.filter(
                (c) => selForCombo[c.product.id] !== false
              );
              const anchorPrice = combo.anchorProduct.dealPrice || combo.anchorProduct.regularPrice;
              const selectedRegularSum =
                anchorPrice +
                checkedCompanions.reduce((sum, c) => sum + c.unitPrice * c.qty, 0);
              const discountPct =
                checkedCompanions.length > 0 ? combo.rule.discountPercent : 0;
              const selectedSavings = Math.round((selectedRegularSum * discountPct) / 100);
              const selectedFinalTotal = Math.max(1, selectedRegularSum - selectedSavings);
              const totalSelectedItemsCount =
                1 + checkedCompanions.reduce((sum, c) => sum + c.qty, 0);
              const isJustAdded = addedComboSuccessId === combo.rule.id;

              return (
                <div
                  key={combo.rule.id}
                  className="rounded-2xl border-2 border-emerald-200 bg-linear-to-br from-emerald-50/70 via-white to-blue-50/40 p-4 sm:p-5 space-y-4 shadow-2xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wider">
                          Frequently Bought Together
                        </span>
                        {combo.rule.discountPercent > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-extrabold">
                            Extra {combo.rule.discountPercent}% Combo Savings
                          </span>
                        )}
                      </div>
                      <h3 className="text-base sm:text-lg font-black text-slate-900 mt-1">
                        {combo.rule.title}
                      </h3>
                      {combo.rule.subtitle && (
                        <p className="text-xs text-slate-600">{combo.rule.subtitle}</p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                    {/* Visual + Chain */}
                    <div className="lg:col-span-8 flex flex-wrap items-center gap-2.5">
                      {/* Current Anchor Item */}
                      <div className="flex items-center gap-2.5 bg-white rounded-xl border-2 border-slate-900 p-2.5 min-w-[190px] flex-1">
                        <img
                          src={combo.anchorProduct.images[0] || FALLBACK_PRODUCT_IMAGE}
                          alt={combo.anchorProduct.name}
                          className="w-12 h-12 rounded-lg object-contain bg-slate-50 p-1 shrink-0"
                        />
                        <div className="min-w-0">
                          <span className="text-[9px] font-black uppercase text-slate-500 block">
                            This Item
                          </span>
                          <p className="text-xs font-bold text-slate-900 line-clamp-2">
                            {combo.anchorProduct.name}
                          </p>
                          <span className="text-xs font-mono font-black text-slate-900">
                            {formatINR(anchorPrice)}
                          </span>
                        </div>
                      </div>

                      {combo.companions.map((comp) => {
                        const isChecked = selForCombo[comp.product.id] !== false;
                        return (
                          <React.Fragment key={comp.product.id}>
                            <span className="text-lg font-black text-emerald-600">+</span>
                            <div
                              className={`flex items-start gap-2.5 rounded-xl border p-2.5 min-w-[190px] flex-1 transition-all ${
                                isChecked
                                  ? 'bg-white border-emerald-300 shadow-2xs'
                                  : 'bg-slate-50 border-slate-200 opacity-60'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) =>
                                  setComboSelectionMap((prev) => ({
                                    ...prev,
                                    [combo.rule.id]: {
                                      ...(prev[combo.rule.id] || {}),
                                      [comp.product.id]: e.target.checked,
                                    },
                                  }))
                                }
                                className="mt-1 rounded cursor-pointer accent-emerald-600"
                              />
                              <img
                                src={comp.product.images[0] || FALLBACK_PRODUCT_IMAGE}
                                alt={comp.product.name}
                                onClick={() => handleSelectRecommendation(comp.product)}
                                className="w-12 h-12 rounded-lg object-contain bg-slate-50 p-1 shrink-0 cursor-pointer"
                              />
                              <div className="min-w-0">
                                <span className="text-[9px] font-black uppercase text-emerald-700 block">
                                  Qty {comp.qty}× · {comp.product.subCategoryName || comp.product.brand}
                                </span>
                                <p
                                  onClick={() => handleSelectRecommendation(comp.product)}
                                  className="text-xs font-bold text-slate-900 line-clamp-2 hover:text-indigo-600 cursor-pointer"
                                >
                                  {comp.product.name}
                                </p>
                                <span className="text-xs font-mono font-black text-emerald-800">
                                  {formatINR(comp.unitPrice * comp.qty)}
                                </span>
                              </div>
                            </div>
                          </React.Fragment>
                        );
                      })}
                    </div>

                    {/* Total & 1-Click Add Selected Combo CTA */}
                    <div className="lg:col-span-4 bg-white rounded-xl border border-emerald-200 p-4 space-y-2.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-bold text-slate-600">
                          Total ({totalSelectedItemsCount} items):
                        </span>
                        <div className="text-right">
                          <span className="text-xl font-black font-mono text-slate-900">
                            {formatINR(selectedFinalTotal)}
                          </span>
                          {selectedSavings > 0 && (
                            <span className="block text-[11px] font-mono text-slate-400 line-through">
                              {formatINR(selectedRegularSum)}
                            </span>
                          )}
                        </div>
                      </div>
                      {selectedSavings > 0 && (
                        <div className="text-[11px] font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1 text-center">
                          You Save {formatINR(selectedSavings)} ({discountPct}% Combo Offer)
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          addToCart(combo.anchorProduct, 1);
                          checkedCompanions.forEach((c) => addToCart(c.product, c.qty));
                          setAddedComboSuccessId(combo.rule.id);
                          setTimeout(() => setAddedComboSuccessId(null), 2500);
                        }}
                        className={`w-full py-2.5 px-4 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          isJustAdded
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-900 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        <ShoppingCart className="w-4 h-4" />
                        <span>
                          {isJustAdded
                            ? `Added ${totalSelectedItemsCount} Combo Items to Cart!`
                            : `Add All ${totalSelectedItemsCount} Items to Cart`}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* Similar Products & Accessories */}
        <section className="pt-8 border-t border-slate-200 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              Similar products
            </h3>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => scrollProductCarousel('prev')}
                className="w-8 h-8 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center cursor-pointer transition-colors"
                title="Previous"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollProductCarousel('next')}
                className="w-8 h-8 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center cursor-pointer transition-colors"
                title="Next"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {[
              { id: 'smart' as const, label: `All (${allCarouselProducts.length})` },
              { id: 'other_brands' as const, label: `Other brands (${otherBrandCarouselProducts.length})` },
              { id: 'accessories' as const, label: `Accessories (${companionCarouselProducts.length})` },
              { id: 'bundle' as const, label: `Bundles (${bundleProducts.length})` },
              { id: 'upsell' as const, label: `Upgrades (${upsellProducts.length})` },
              { id: 'downsell' as const, label: `Budget (${downsellProducts.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setRecTab(tab.id);
                  setProductCarouselPage(0);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer border shrink-0 ${
                  recTab === tab.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white hover:bg-slate-50 text-slate-600 border-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Horizontal Scroll-Snap Product Carousel Track */}
          <div
            ref={productCarouselRef}
            className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-3 scrollbar-none"
          >
            {activeCarouselProducts.map((item) => {
              const itemPrice = item.dealPrice || item.regularPrice;
              const { discountPercentage: itemDiscount } = calculateSavings(
                item.mrp,
                itemPrice
              );
              const smartTag =
                smartReasonByProductId.get(item.id) ||
                (item.isBundle
                  ? item.badge || 'Bundle Pack'
                  : recTab === 'upsell'
                  ? 'Upgrade Pick'
                  : recTab === 'downsell'
                  ? 'Value Saver'
                  : 'Smart Pick');

              return (
                <div
                  key={item.id}
                  className="snap-start shrink-0 w-[240px] sm:w-[265px] bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs hover:shadow-md hover:border-indigo-300 transition-all flex flex-col justify-between group"
                >
                  <div className="space-y-3">
                    {/* Badge */}
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md truncate">
                        {smartTag}
                      </span>
                      <span className="text-[10px] text-slate-400 font-bold uppercase shrink-0">
                        {item.brand}
                      </span>
                    </div>

                    {/* Image */}
                    <div
                      onClick={() => handleSelectRecommendation(item)}
                      className="aspect-square rounded-xl bg-slate-50 p-3 flex items-center justify-center overflow-hidden cursor-pointer group-hover:bg-indigo-50/20 transition-colors"
                    >
                      <img
                        src={item.images[0] || FALLBACK_PRODUCT_IMAGE}
                        alt={item.name}
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = FALLBACK_PRODUCT_IMAGE;
                        }}
                        className="w-full h-full object-contain group-hover:scale-105 transition-transform"
                      />
                    </div>

                    {/* Title & Rating */}
                    <div>
                      <h4
                        onClick={() => handleSelectRecommendation(item)}
                        className="text-xs font-bold text-slate-900 line-clamp-2 hover:text-indigo-600 cursor-pointer transition-colors"
                        title={item.name}
                      >
                        {item.name}
                      </h4>

                      {(() => {
                        const itemVerified = productReviews.filter(
                          (r) =>
                            r.productId === item.id &&
                            r.isVerifiedPurchase === true &&
                            r.moderationStatus === 'approved'
                        );
                        if (itemVerified.length === 0) return null;
                        const itemAvg =
                          Math.round(
                            (itemVerified.reduce((sum, r) => sum + r.rating, 0) /
                              itemVerified.length) *
                              10
                          ) / 10;
                        return (
                          <div className="flex items-center gap-1 mt-1 text-[11px] text-amber-500 font-bold">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                            <span>{itemAvg.toFixed(1)}</span>
                            <span className="text-slate-400 font-normal">
                              ({itemVerified.length})
                            </span>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Pricing */}
                    <div className="flex items-baseline gap-2 flex-wrap pt-1">
                      <span className="text-base font-black font-mono text-slate-900 tabular-nums">
                        {formatINR(itemPrice)}
                      </span>
                      {item.mrp > itemPrice && (
                        <span className="text-xs text-slate-400 line-through font-mono tabular-nums">
                          {formatINR(item.mrp)}
                        </span>
                      )}
                      {itemDiscount > 0 && (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                          {itemDiscount}% Off
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions: Add Cart + Buy Now */}
                  <div className="grid grid-cols-2 gap-1.5 pt-3 mt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => handleAdd(item)}
                      className="py-2 px-2 rounded-lg bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 text-xs font-medium cursor-pointer transition-colors text-center"
                    >
                      Add Cart
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDirectCheckout(item)}
                      className="py-2 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer transition-colors text-center"
                    >
                      Buy Now
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ========================================================================= */}
        {/* 4. CUSTOMER REVIEW CAROUSEL & RATINGS SECTION                             */}
        {/* ========================================================================= */}
        <section ref={reviewsSectionRef} className="pt-8 border-t-2 border-slate-200">
          <ProductReviews productId={product.id} />
        </section>
      </main>

      {/* Full-Screen Product Image Lightbox Modal */}
      {isLightboxOpen && (
        <div className="fixed inset-0 z-60 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="relative max-w-3xl w-full bg-slate-900 rounded-2xl p-4 border border-slate-800 shadow-2xl">
            <button
              type="button"
              onClick={() => setIsLightboxOpen(false)}
              className="absolute top-4 right-4 z-20 p-2 bg-white/10 hover:bg-white/20 text-white rounded-full cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="relative aspect-square max-h-[75vh] w-full flex items-center justify-center bg-black rounded-xl overflow-hidden">
              {galleryMedia[activeImageIdx]?.type === 'video' || galleryMedia[activeImageIdx]?.type === 'reel' ? (
                <AutoplaySilentVideo
                  src={galleryMedia[activeImageIdx].src}
                  poster={galleryMedia[activeImageIdx].poster || FALLBACK_PRODUCT_IMAGE}
                  alt={product.name}
                  className="max-w-full max-h-full w-full h-full object-contain"
                  boomerang={galleryMedia[activeImageIdx].type === 'reel'}
                />
              ) : (
                <img
                  src={galleryImages[activeImageIdx] || FALLBACK_PRODUCT_IMAGE}
                  alt={product.name}
                  className="max-w-full max-h-full object-contain"
                />
              )}
              <button
                type="button"
                onClick={() =>
                  setActiveImageIdx(
                    (prev) => (prev - 1 + galleryImages.length) % galleryImages.length
                  )
                }
                className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveImageIdx((prev) => (prev + 1) % galleryImages.length)}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
            <div className="flex items-center justify-center gap-2 mt-3">
              {galleryMedia.map((media, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setActiveImageIdx(i)}
                  className={`w-12 h-12 rounded-lg overflow-hidden border-2 p-0.5 bg-white cursor-pointer ${
                    i === activeImageIdx ? 'border-amber-400' : 'border-transparent opacity-60'
                  }`}
                >
                  {media.type === 'video' || media.type === 'reel' ? (
                    <AutoplaySilentVideo
                      src={media.src}
                      poster={media.poster || FALLBACK_PRODUCT_IMAGE}
                      alt=""
                      className="w-full h-full object-cover rounded"
                      boomerang={media.type === 'reel'}
                    />
                  ) : (
                    <img src={media.src} alt="" className="w-full h-full object-contain" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Product Share & Backlink Modal */}
      {showShareModal && (
        <ProductShareAndBacklinkModal
          product={product}
          isOpen={showShareModal}
          onClose={() => setShowShareModal(false)}
        />
      )}
    </div>
  );
};
