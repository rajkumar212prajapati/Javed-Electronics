import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useStore } from '../../context/StoreContext';
import { Product } from '../../types';
import { formatINR, calculateSavings, calculateTaxBreakdown } from '../../utils/currency';
import { getProductEans } from '../../utils/ean';
import { getWhatsAppClickToChatUrl, generateProductInquiryMessage } from '../../utils/whatsapp';
import {
  X,
  ArrowLeft,
  Star,
  ShieldCheck,
  RotateCcw,
  Truck,
  ShoppingCart,
  MessageCircle,
  QrCode,
  Check,
  AlertTriangle,
  Info,
  Percent,
  Sparkles,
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
  Zap,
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
  Gift,
  Image as ImageIcon,
} from 'lucide-react';
import { ProductReviews } from './ProductReviews';
import { getProductBulkDiscountSlabs } from '../../utils/bulkDiscountEngine';
import { ProductShareAndBacklinkModal } from './ProductShareAndBacklinkModal';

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

  // 3. Product Carousel State
  const [recTab, setRecTab] = useState<'all' | 'upsell' | 'downsell' | 'similar' | 'bundle'>('all');
  const [productCarouselPage, setProductCarouselPage] = useState(0);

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

  // Multi-angle Product Gallery Slides (ensures every product has at least 4 interactive gallery slides)
  const galleryImages = useMemo(() => {
    if (!product) return [FALLBACK_PRODUCT_IMAGE];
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
    return base.length > 0 ? base : [FALLBACK_PRODUCT_IMAGE];
  }, [product]);

  // 1. Promotional Offer Banner Carousel Slides (Top Banner Carousel)
  const promoBannerSlides = useMemo(() => {
    if (!product) return [];
    const activeCoupons = coupons.filter((c) => c.isActive);
    const firstCoupon = activeCoupons[0];
    const secondCoupon = activeCoupons[1];
    const activeCampaign = campaigns.find((c) => c.isActive);

    return [
      {
        id: 'promo-slide-1',
        badge: 'FLASH DEAL & COUPON',
        title: firstCoupon
          ? `Use Code ${firstCoupon.code} — Save ${
              firstCoupon.discountType === 'percentage'
                ? `${firstCoupon.value}% OFF`
                : formatINR(firstCoupon.value)
            } Instantly!`
          : 'Extra Instant Discount on UPI & Prepaid Orders',
        subtitle: firstCoupon
          ? `Valid on orders above ${formatINR(firstCoupon.minOrderValue)} • Instant checkout savings on ${product.brand}`
          : `Zero convenience fee + instant GST invoice on ${product.name}`,
        couponCode: firstCoupon?.code || 'WELCOME100',
        gradient: 'from-indigo-900 via-indigo-800 to-slate-900',
        accentText: 'text-amber-300',
      },
      {
        id: 'promo-slide-2',
        badge: 'MAHASALE SPOTLIGHT',
        title: activeCampaign
          ? `${activeCampaign.name}: ${activeCampaign.bannerHeadline}`
          : `MahaSale Price Drop on ${product.brand} Electronics`,
        subtitle:
          'Limited-time store deal with 100% price protection & priority 2-hour doorstep dispatch.',
        couponCode: activeCampaign?.couponCode || secondCoupon?.code || 'MAHASALE',
        gradient: 'from-rose-900 via-rose-800 to-amber-900',
        accentText: 'text-amber-300',
      },
      {
        id: 'promo-slide-3',
        badge: 'EXPRESS 2-HOUR DELIVERY',
        title: 'Hyperlocal Store Dispatch in Under 120 Minutes',
        subtitle:
          'Fulfilled directly from our nearest authorized branch with OTP doorstep verification & live rider tracking.',
        couponCode: null,
        gradient: 'from-emerald-900 via-teal-800 to-slate-900',
        accentText: 'text-emerald-300',
      },
      {
        id: 'promo-slide-4',
        badge: 'JE ASSURED PROTECTION',
        title: '100% Factory Sealed Unit + Official Brand Warranty',
        subtitle:
          'Every unit passes our 4-Pillar SOP Quality Check before dispatch with hassle-free replacement support.',
        couponCode: null,
        gradient: 'from-slate-900 via-blue-900 to-indigo-950',
        accentText: 'text-sky-300',
      },
    ];
  }, [product, coupons, campaigns]);

  useEffect(() => {
    if (isPromoBannerPaused || promoBannerSlides.length <= 1) return;
    const timer = setInterval(() => {
      setPromoBannerIdx((prev) => (prev + 1) % promoBannerSlides.length);
    }, 4000);
    return () => clearInterval(timer);
  }, [isPromoBannerPaused, promoBannerSlides.length]);

  // 2. Visual Image Banner Carousel Slides (Middle Full-Width Image Banner Carousel)
  const imageBannerSlides = useMemo(() => {
    if (!product) return [];

    // Include any store slot product banners matching this product first
    const customProductBanners = storeSlotProductBanners
      .filter((b) => b.isActive && (b.productId === product.id || b.bannerImageUrl))
      .slice(0, 2)
      .map((b, idx) => ({
        id: `custom-img-banner-${b.id}-${idx}`,
        imageUrl: b.bannerImageUrl,
        tag: b.headline || `${product.brand} Featured Showcase`,
        headline: b.headline || `${product.name} — Exclusive Store Deal`,
        subtext:
          b.subheadline ||
          `Special Deal Price ${formatINR(b.salePrice || product.dealPrice || product.regularPrice)} • Official Brand Warranty Included`,
        ctaLabel: b.ctaText || 'Claim Deal Now',
      }));

    const defaultVisualBanners = [
      {
        id: 'visual-banner-1',
        imageUrl:
          product.images[0] ||
          'https://images.unsplash.com/photo-1550009158-9ebf69173e03?auto=format&fit=crop&w=1400&q=80',
        tag: `${product.brand.toUpperCase()} FLAGSHIP SHOWCASE`,
        headline: `Engineered for Peak Performance: ${product.name}`,
        subtext:
          product.shortDescription ||
          `Experience authentic ${product.brand} innovation backed by official GST billing and authorized service center warranty.`,
        ctaLabel: 'Buy Now with Instant Savings',
      },
      {
        id: 'visual-banner-2',
        imageUrl:
          'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1400&q=80',
        tag: 'HYPERLOCAL EXPRESS FULFILLMENT',
        headline: 'Same-Day 2-Hour Doorstep Delivery & Free Store Pickup',
        subtext:
          'Dispatched directly from our nearest verified store hub with real-time packet tracking and doorstep unboxing verification.',
        ctaLabel: 'Add to Cart for Express Dispatch',
      },
      {
        id: 'visual-banner-3',
        imageUrl:
          'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=1400&q=80',
        tag: 'JE ASSURED 4-PILLAR QUALITY STANDARD',
        headline: '100% Genuine Factory-Sealed Electronics & Easy Replacements',
        subtext:
          'Every product is barcode-verified, EAN-matched, and covered under our transparent category return & replacement policy.',
        ctaLabel: 'View Customer Reviews',
      },
    ];

    return [...customProductBanners, ...defaultVisualBanners];
  }, [product, storeSlotProductBanners]);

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

  // 3. Segregated Recommendations for Product Carousel
  const {
    allCarouselProducts,
    upsellProducts,
    downsellProducts,
    similarProducts,
    bundleProducts,
  } = useMemo(() => {
    if (!product) {
      return {
        allCarouselProducts: [],
        upsellProducts: [],
        downsellProducts: [],
        similarProducts: [],
        bundleProducts: [],
      };
    }

    const prodPrice = product.dealPrice || product.regularPrice;
    const otherProducts = products.filter(
      (p) => p.id !== product.id && p.status === 'published'
    );

    const sameCategory = otherProducts.filter((p) => p.categoryId === product.categoryId);
    const otherCategories = otherProducts.filter((p) => p.categoryId !== product.categoryId);

    // Upsell: Higher priced products
    const higherSame = sameCategory
      .filter((p) => (p.dealPrice || p.regularPrice) > prodPrice)
      .sort((a, b) => (a.dealPrice || a.regularPrice) - (b.dealPrice || b.regularPrice));
    const higherOther = otherCategories
      .filter((p) => (p.dealPrice || p.regularPrice) > prodPrice)
      .sort((a, b) => (a.dealPrice || a.regularPrice) - (b.dealPrice || b.regularPrice));
    const upsells = [...higherSame, ...higherOther].slice(0, 8);

    // Downsell: Lower priced alternatives
    const lowerSame = sameCategory
      .filter((p) => (p.dealPrice || p.regularPrice) < prodPrice)
      .sort((a, b) => (b.dealPrice || b.regularPrice) - (a.dealPrice || a.regularPrice));
    const lowerOther = otherCategories
      .filter((p) => (p.dealPrice || p.regularPrice) < prodPrice)
      .sort((a, b) => (b.dealPrice || b.regularPrice) - (a.dealPrice || a.regularPrice));
    const downsells = [...lowerSame, ...lowerOther].slice(0, 8);

    // Similar: same category items
    const similars = [...sameCategory, ...otherProducts].slice(0, 8);

    // Bundle accessories
    const bundles = otherProducts
      .filter(
        (p) =>
          p.categoryId === 'chargers_cables' ||
          p.categoryId === 'computer_accessories' ||
          p.categoryId === 'audio_headphones'
      )
      .slice(0, 8);

    const allCombined = [...sameCategory, ...otherCategories].slice(0, 10);

    return {
      allCarouselProducts: allCombined,
      upsellProducts: upsells.length > 0 ? upsells : allCombined,
      downsellProducts: downsells.length > 0 ? downsells : allCombined,
      similarProducts: similars,
      bundleProducts: bundles.length > 0 ? bundles : allCombined,
    };
  }, [products, product]);

  const activeCarouselProducts = useMemo(() => {
    switch (recTab) {
      case 'upsell':
        return upsellProducts;
      case 'downsell':
        return downsellProducts;
      case 'similar':
        return similarProducts;
      case 'bundle':
        return bundleProducts;
      default:
        return allCarouselProducts;
    }
  }, [
    recTab,
    allCarouselProducts,
    upsellProducts,
    downsellProducts,
    similarProducts,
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

        {/* ========================================================================= */}
        {/* 1. STOREFRONT BANNER CAROUSEL (DEALS, COUPONS & STORE OFFERS CAROUSEL)    */}
        {/* ========================================================================= */}
        {promoBannerSlides.length > 0 && (
          <section
            aria-label="Promotional Offers Banner Carousel"
            onMouseEnter={() => setIsPromoBannerPaused(true)}
            onMouseLeave={() => setIsPromoBannerPaused(false)}
            className={`relative rounded-2xl bg-linear-to-r ${promoBannerSlides[promoBannerIdx].gradient} text-white p-3.5 sm:px-6 sm:py-4 shadow-md border border-white/15 overflow-hidden transition-all duration-300`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {/* Left: Offer Badge, Headline & Subtitle */}
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
                  <Gift className="w-5 h-5 text-amber-300" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-black/30 border border-white/15 ${promoBannerSlides[promoBannerIdx].accentText}`}
                    >
                      {promoBannerSlides[promoBannerIdx].badge}
                    </span>
                    <span className="text-[10px] font-mono text-white/70">
                      Offer {promoBannerIdx + 1} / {promoBannerSlides.length}
                    </span>
                  </div>
                  <h2 className="text-xs sm:text-sm md:text-base font-black text-white mt-1 truncate">
                    {promoBannerSlides[promoBannerIdx].title}
                  </h2>
                  <p className="text-[11px] text-white/80 line-clamp-1 mt-0.5">
                    {promoBannerSlides[promoBannerIdx].subtitle}
                  </p>
                </div>
              </div>

              {/* Right: Coupon Copy CTA & Prev/Next Carousel Controls */}
              <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                {promoBannerSlides[promoBannerIdx].couponCode && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyCoupon(promoBannerSlides[promoBannerIdx].couponCode!)
                    }
                    className="px-3 py-1.5 rounded-xl bg-white text-slate-900 hover:bg-amber-300 font-mono font-black text-xs flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
                  >
                    <Copy className="w-3.5 h-3.5 text-indigo-600" />
                    <span>
                      {copiedCode === promoBannerSlides[promoBannerIdx].couponCode
                        ? 'COPIED!'
                        : promoBannerSlides[promoBannerIdx].couponCode}
                    </span>
                  </button>
                )}

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setPromoBannerIdx(
                        (prev) =>
                          (prev - 1 + promoBannerSlides.length) % promoBannerSlides.length
                      )
                    }
                    className="w-8 h-8 rounded-lg bg-black/30 hover:bg-black/50 border border-white/20 flex items-center justify-center text-white cursor-pointer transition-colors"
                    title="Previous Offer Banner"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPromoBannerIdx((prev) => (prev + 1) % promoBannerSlides.length)
                    }
                    className="w-8 h-8 rounded-lg bg-black/30 hover:bg-black/50 border border-white/20 flex items-center justify-center text-white cursor-pointer transition-colors"
                    title="Next Offer Banner"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Banner Carousel Dots */}
            <div className="flex items-center justify-center gap-1.5 mt-2.5">
              {promoBannerSlides.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setPromoBannerIdx(idx)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === promoBannerIdx
                      ? 'w-5 bg-amber-300'
                      : 'w-1.5 bg-white/35 hover:bg-white/60'
                  }`}
                  title={`Go to offer banner ${idx + 1}`}
                />
              ))}
            </div>
          </section>
        )}

        {/* 2-Column Product Showcase */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
          {/* Left Column: Interactive Product Image Gallery Carousel (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            <div className="sticky top-20 space-y-3.5">
              {/* Main Image Carousel Stage */}
              <div className="relative aspect-square rounded-3xl bg-slate-50 border border-slate-200/90 p-6 flex items-center justify-center overflow-hidden shadow-xs group">
                <img
                  src={galleryImages[activeImageIdx] || galleryImages[0] || FALLBACK_PRODUCT_IMAGE}
                  alt={`${product.name} - Slide ${activeImageIdx + 1}`}
                  onClick={() => setIsLightboxOpen(true)}
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = FALLBACK_PRODUCT_IMAGE;
                  }}
                  className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105 cursor-zoom-in"
                />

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
                {galleryImages.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`w-16 h-16 rounded-2xl border-2 p-1.5 bg-white shrink-0 cursor-pointer transition-all ${
                      activeImageIdx === idx
                        ? 'border-indigo-600 ring-2 ring-indigo-200 shadow-xs'
                        : 'border-slate-200 opacity-70 hover:opacity-100 hover:border-slate-300'
                    }`}
                  >
                    <img
                      src={img}
                      alt={`Thumbnail ${idx + 1}`}
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = FALLBACK_PRODUCT_IMAGE;
                      }}
                      className="w-full h-full object-contain"
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Title, Price, Direct Checkout CTA & Specs (7 cols) */}
          <div className="lg:col-span-7 space-y-6">
            <div>
              {/* Brand & SKU Bar */}
              <div className="flex items-center justify-between text-xs text-slate-500 mb-2 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-lg border border-indigo-200 uppercase tracking-wider text-[11px]">
                    {product.brand}
                  </span>
                  {product.subCategoryName && (
                    <span className="font-bold text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded-lg border border-slate-200 text-[11px]">
                      {product.subCategoryName}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-[11px] text-slate-500">SKU: {product.sku}</span>
                  {(() => {
                    const eans = getProductEans(product);
                    if (eans.length === 0) return null;
                    return (
                      <span className="font-mono text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                        EAN: {eans.join(', ')}
                      </span>
                    );
                  })()}
                </div>
              </div>

              {/* Product Title */}
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-black text-slate-900 leading-snug tracking-tight">
                {product.name}
              </h1>

              {/* Rating & Social Proof (Clickable to scroll to Customer Review Carousel) */}
              <div className="flex items-center gap-2.5 mt-2.5 flex-wrap">
                <div className="flex items-center text-amber-400">
                  {[...Array(5)].map((_, i) => (
                    <Star
                      key={i}
                      className={`w-4 h-4 ${
                        i < Math.floor(product.rating)
                          ? 'fill-amber-400'
                          : 'fill-slate-200 text-slate-200'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-sm font-black text-slate-900 font-mono">
                  {product.rating}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    reviewsSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
                  }
                  className="text-xs text-indigo-600 hover:underline font-bold cursor-pointer"
                >
                  ({product.reviewsCount} verified customer reviews — View Carousel ↓)
                </button>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                  ✓ Verified Authentic
                </span>
              </div>
            </div>

            {/* Live Maha Sale Flash Banner with Countdown */}
            {product.isMahaSaleActive && product.mahaSaleEndTime && (
              <div className="p-4 sm:p-4.5 rounded-2xl bg-linear-to-r from-rose-900 via-rose-800 to-amber-900 text-white shadow-lg border-2 border-rose-400/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-rose-500/30 border border-rose-400/40 flex items-center justify-center shrink-0">
                    <Flame className="w-5 h-5 text-amber-300 animate-pulse fill-amber-300" />
                  </div>
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                      ⚡ Official Maha Flash Sale
                    </div>
                    <div className="text-sm sm:text-base font-black">
                      {product.mahaSaleDiscountPct || discountPercentage}% OFF Store Flash Deal
                    </div>
                  </div>
                </div>

                <div className="bg-black/40 backdrop-blur-xs px-4 py-2 rounded-xl border border-rose-400/30 text-center sm:text-right shrink-0">
                  <div className="text-[10px] uppercase font-bold text-rose-300 flex items-center justify-center sm:justify-end gap-1">
                    <Clock className="w-3 h-3 text-rose-400 animate-spin" />
                    <span>Countdown Ends In</span>
                  </div>
                  <div className="font-mono text-base font-black text-amber-300 tracking-wider">
                    {formatMahaSaleCountdown(product.mahaSaleEndTime)}
                  </div>
                </div>
              </div>
            )}

            {/* Price Box with Savings & GST */}
            <div className="p-4 sm:p-5 bg-linear-to-br from-slate-50 via-white to-indigo-50/30 border border-slate-200 rounded-3xl shadow-xs space-y-3">
              <div className="flex items-baseline gap-3 flex-wrap">
                <span className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900 font-mono tracking-tight tabular-nums">
                  {formatINR(currentPrice)}
                </span>
                {product.mrp > currentPrice && (
                  <span className="text-sm sm:text-base text-slate-400 line-through font-mono tabular-nums">
                    {formatINR(product.mrp)}
                  </span>
                )}
                {savingsAmount > 0 && (
                  <span className="text-xs sm:text-sm font-extrabold text-emerald-800 bg-emerald-100 px-3 py-1 rounded-full border border-emerald-300">
                    Save {formatINR(savingsAmount)} ({discountPercentage}% Off)
                  </span>
                )}
              </div>

              {/* Inclusive of GST */}
              <div className="text-xs text-slate-600 flex items-center justify-between border-t border-slate-200/80 pt-2 flex-wrap gap-2">
                <span>Inclusive of all taxes ({product.gstRate}% GST included)</span>
                <span className="font-mono text-[11px] text-slate-500">
                  Base: {formatINR(tax.basePrice)} + Tax: {formatINR(tax.totalTax)}
                </span>
              </div>

              {/* Stock Status */}
              <div className="flex items-center justify-between text-xs pt-1">
                {isOutOfStock ? (
                  <span className="text-rose-600 font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" /> Out of stock in warehouse
                  </span>
                ) : (
                  <span className="text-emerald-700 font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>In Stock: {availableStock} units ready for same-day dispatch</span>
                  </span>
                )}
                <span className="text-[11px] text-indigo-700 font-medium">
                  Free Store Pickup available
                </span>
              </div>
            </div>

            {/* Volume Tier Discount Slabs */}
            {bulkSlabs.length > 0 && (
              <div className="p-4 bg-linear-to-r from-indigo-50 to-blue-50 border border-indigo-200 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-indigo-950 flex items-center gap-1.5">
                    <Percent className="w-4 h-4 text-indigo-600" />
                    <span>Tiered Wholesale / Bulk Discounts</span>
                  </span>
                  <span className="text-[10px] font-bold text-indigo-700 bg-white px-2.5 py-0.5 rounded-full border border-indigo-200">
                    Auto-Applied at Checkout
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {bulkSlabs.map((slab, i) => {
                    const isTierActive =
                      quantity >= slab.minQty &&
                      (i === bulkSlabs.length - 1 || quantity < bulkSlabs[i + 1]?.minQty);

                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setQuantity(slab.minQty)}
                        className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer ${
                          isTierActive
                            ? 'bg-indigo-600 text-white border-indigo-600 font-bold shadow-xs ring-2 ring-indigo-300'
                            : 'bg-white hover:bg-indigo-50 text-slate-800 border-indigo-100 hover:border-indigo-200'
                        }`}
                      >
                        <div
                          className={`text-[10px] font-semibold ${
                            isTierActive ? 'text-indigo-100' : 'text-slate-500'
                          }`}
                        >
                          {slab.minQty}+ Units
                        </div>
                        <div className="font-extrabold font-mono text-sm mt-0.5">
                          {formatINR(slab.unitPrice)}
                        </div>
                        <div
                          className={`text-[10px] font-bold ${
                            isTierActive ? 'text-indigo-100' : 'text-emerald-700'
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
                {/* 1. Add to Cart */}
                <button
                  type="button"
                  onClick={() => handleAdd()}
                  disabled={isOutOfStock}
                  className="py-3 px-4 bg-white hover:bg-slate-100 text-slate-900 border-2 border-slate-300 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  <ShoppingCart className="w-4 h-4 text-indigo-600" />
                  <span>Add to Cart</span>
                </button>

                {/* 2. Buy Now */}
                <button
                  type="button"
                  onClick={() => handleDirectCheckout()}
                  disabled={isOutOfStock}
                  className="py-3 px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  <Zap className="w-4 h-4 text-amber-300 fill-amber-300" />
                  <span>Buy Now</span>
                </button>
              </div>
            </div>

            {/* Description Overview */}
            <div className="space-y-1.5">
              <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                Product Description
              </h4>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {product.description}
              </p>
            </div>

            {/* Technical Specifications */}
            <div className="space-y-2">
              <h4 className="text-xs font-black text-slate-900 uppercase tracking-wider">
                Technical Specifications
              </h4>
              <div className="rounded-2xl border border-slate-200 overflow-hidden text-xs">
                {getProductEans(product).length > 0 &&
                  !product.specifications['EAN Number(s)'] && (
                    <div className="grid grid-cols-2 p-2.5 bg-blue-50/40">
                      <span className="font-semibold text-slate-600 mr-2">EAN Number(s)</span>
                      <span className="text-slate-900 font-mono font-bold break-words">
                        {getProductEans(product).join(', ')}
                      </span>
                    </div>
                  )}
                {Object.entries(product.specifications).map(([key, value], idx) => (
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

        {/* ========================================================================= */}
        {/* 2. IMAGE BANNER CAROUSEL (VISUAL BRAND & FEATURE SHOWCASE CAROUSEL)       */}
        {/* ========================================================================= */}
        {imageBannerSlides.length > 0 && (
          <section
            aria-label="Visual Feature Image Banner Carousel"
            onMouseEnter={() => setIsImageBannerPaused(true)}
            onMouseLeave={() => setIsImageBannerPaused(false)}
            className="pt-6 border-t border-slate-200 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-bold uppercase tracking-wider">
                  Image Banner Carousel
                </span>
                <h3 className="text-sm sm:text-base font-black text-slate-900">
                  {product.brand} Visual Spotlight &amp; Store Highlights
                </h3>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-mono text-slate-500 mr-1 tabular-nums">
                  {imageBannerIdx + 1} / {imageBannerSlides.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setImageBannerIdx(
                      (prev) =>
                        (prev - 1 + imageBannerSlides.length) % imageBannerSlides.length
                    )
                  }
                  className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center cursor-pointer transition-colors"
                  title="Previous Image Banner"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setImageBannerIdx((prev) => (prev + 1) % imageBannerSlides.length)
                  }
                  className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center cursor-pointer transition-colors"
                  title="Next Image Banner"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Wide Visual Image Banner Stage */}
            <div className="relative rounded-2xl overflow-hidden border border-slate-200 h-60 sm:h-72 md:h-80 bg-slate-950 shadow-md group">
              <img
                src={imageBannerSlides[imageBannerIdx].imageUrl || FALLBACK_PRODUCT_IMAGE}
                alt={imageBannerSlides[imageBannerIdx].headline}
                onError={(e) => {
                  (e.target as HTMLImageElement).src = FALLBACK_PRODUCT_IMAGE;
                }}
                className="w-full h-full object-cover opacity-55 group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-linear-to-r from-slate-950/95 via-slate-950/75 to-transparent" />

              <div className="absolute inset-0 p-5 sm:p-8 flex flex-col justify-between max-w-2xl">
                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[10px] font-black uppercase tracking-wider">
                    <Sparkles className="w-3 h-3" />
                    <span>{imageBannerSlides[imageBannerIdx].tag}</span>
                  </span>
                  <h4 className="text-lg sm:text-2xl md:text-3xl font-black text-white leading-tight">
                    {imageBannerSlides[imageBannerIdx].headline}
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed line-clamp-2">
                    {imageBannerSlides[imageBannerIdx].subtext}
                  </p>
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (imageBannerIdx === 2) {
                        reviewsSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
                      } else if (imageBannerIdx === 1) {
                        handleAdd();
                      } else {
                        handleDirectCheckout();
                      }
                    }}
                    className="px-4 py-2.5 rounded-xl bg-white hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer transition-colors shadow-sm"
                  >
                    <span>{imageBannerSlides[imageBannerIdx].ctaLabel}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  {/* Dot indicators inside Image Banner */}
                  <div className="flex items-center gap-1.5 ml-2">
                    {imageBannerSlides.map((b, idx) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setImageBannerIdx(idx)}
                        className={`h-2 rounded-full transition-all cursor-pointer ${
                          idx === imageBannerIdx
                            ? 'w-7 bg-amber-400'
                            : 'w-2 bg-white/40 hover:bg-white/70'
                        }`}
                        title={`Image banner ${idx + 1}`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ========================================================================= */}
        {/* 3. PRODUCT CAROUSEL (SIMILAR, UPSELL, DOWNSELL & BUNDLE PRODUCT CAROUSEL) */}
        {/* ========================================================================= */}
        <section className="pt-8 border-t-2 border-slate-200 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-md bg-indigo-100 text-indigo-900 text-[10px] font-black uppercase tracking-wider border border-indigo-200">
                  Product Carousel
                </span>
                <span className="text-xs font-bold text-slate-500">
                  Interactive Storefront Recommendations
                </span>
              </div>
              <h3 className="text-lg sm:text-2xl font-black text-slate-900 mt-1">
                Explore Similar Products, Upgrades &amp; Value Picks Carousel
              </h3>
              <p className="text-xs text-slate-500">
                Swipe horizontally or use the carousel arrows to compare related electronics and add directly to your cart.
              </p>
            </div>

            {/* Product Carousel Left / Right Navigation Buttons */}
            <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
              <button
                type="button"
                onClick={() => scrollProductCarousel('prev')}
                className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-900 hover:text-white text-slate-800 border border-slate-200 flex items-center justify-center cursor-pointer transition-colors"
                title="Scroll Product Carousel Left"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollProductCarousel('next')}
                className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-900 hover:text-white text-slate-800 border border-slate-200 flex items-center justify-center cursor-pointer transition-colors"
                title="Scroll Product Carousel Right"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Segregated Category Filter Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            <button
              type="button"
              onClick={() => {
                setRecTab('all');
                setProductCarouselPage(0);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border shrink-0 ${
                recTab === 'all'
                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>All Recommended ({allCarouselProducts.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setRecTab('upsell');
                setProductCarouselPage(0);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border shrink-0 ${
                recTab === 'upsell'
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>Upgrade Models ({upsellProducts.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setRecTab('downsell');
                setProductCarouselPage(0);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border shrink-0 ${
                recTab === 'downsell'
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400 rotate-180" />
              <span>Budget Value Picks ({downsellProducts.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setRecTab('similar');
                setProductCarouselPage(0);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border shrink-0 ${
                recTab === 'similar'
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-blue-400" />
              <span>Similar in Category ({similarProducts.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setRecTab('bundle');
                setProductCarouselPage(0);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border shrink-0 ${
                recTab === 'bundle'
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              <Package className="w-3.5 h-3.5 text-purple-400" />
              <span>Frequently Paired ({bundleProducts.length})</span>
            </button>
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

              return (
                <div
                  key={item.id}
                  className="snap-start shrink-0 w-[240px] sm:w-[265px] bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs hover:shadow-md hover:border-indigo-300 transition-all flex flex-col justify-between group"
                >
                  <div className="space-y-3">
                    {/* Badge */}
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-800 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md">
                        {recTab === 'upsell'
                          ? 'Upgrade Pick'
                          : recTab === 'downsell'
                          ? 'Value Saver'
                          : recTab === 'bundle'
                          ? 'Pair Add-On'
                          : 'Store Pick'}
                      </span>
                      <span className="text-[10px] text-slate-400 font-bold uppercase">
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

                      <div className="flex items-center gap-1.5 mt-1 text-[11px] text-amber-500 font-bold">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        <span>{item.rating}</span>
                        <span className="text-slate-400 font-normal">
                          ({item.reviewsCount})
                        </span>
                      </div>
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

                  {/* Actions: Add to Cart + Buy Now */}
                  <div className="grid grid-cols-2 gap-1.5 pt-3 mt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => handleAdd(item)}
                      className="py-2 px-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold cursor-pointer transition-colors text-center flex items-center justify-center gap-1"
                    >
                      <ShoppingCart className="w-3 h-3 text-indigo-600" />
                      <span>Add Cart</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDirectCheckout(item)}
                      className="py-2 px-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-black flex items-center justify-center gap-1 cursor-pointer transition-colors shadow-2xs"
                      title="Checkout directly with this product"
                    >
                      <Zap className="w-3 h-3 fill-amber-300 text-amber-300" />
                      <span>Buy Now</span>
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
              <img
                src={galleryImages[activeImageIdx] || FALLBACK_PRODUCT_IMAGE}
                alt={product.name}
                className="max-w-full max-h-full object-contain"
              />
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
              {galleryImages.map((img, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setActiveImageIdx(i)}
                  className={`w-12 h-12 rounded-lg overflow-hidden border-2 p-1 bg-white cursor-pointer ${
                    i === activeImageIdx ? 'border-amber-400' : 'border-transparent opacity-60'
                  }`}
                >
                  <img src={img} alt="" className="w-full h-full object-contain" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Sticky Bottom Quick Checkout Bar */}
      <div className="fixed bottom-[56px] inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 p-3 sm:p-4 shadow-xl">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 sm:gap-4">
          {/* Left: Product Info summary */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-slate-100 p-1 border border-slate-200 shrink-0 hidden sm:flex items-center justify-center overflow-hidden">
              <img
                src={product.images[0] || FALLBACK_PRODUCT_IMAGE}
                alt=""
                onError={(e) => {
                  (e.target as HTMLImageElement).src = FALLBACK_PRODUCT_IMAGE;
                }}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <span className="font-bold text-slate-900 text-xs sm:text-sm truncate block">
                {product.name}
              </span>
              <div className="flex items-center gap-2 text-[11px]">
                <span className="font-black font-mono text-indigo-700 sm:text-base">
                  {formatINR(currentPrice * quantity)}
                </span>
                <span className="text-slate-500 hidden sm:inline">
                  (Qty: {quantity} • {selectedColor || selectedSize || 'Standard'})
                </span>
              </div>
            </div>
          </div>

          {/* Right: Dual CTAs (Add to Cart + Instant Buy Now Checkout) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleAdd()}
              disabled={isOutOfStock}
              className="py-2.5 px-3 sm:px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
            >
              <ShoppingCart className="w-4 h-4 text-indigo-600" />
              <span className="hidden sm:inline">Add to Cart</span>
            </button>

            <button
              type="button"
              onClick={() => handleDirectCheckout()}
              disabled={isOutOfStock}
              className="py-2.5 px-4 sm:px-6 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50 transition-all"
            >
              <Zap className="w-4 h-4 fill-amber-300 text-amber-300" />
              <span>Buy Now</span>
            </button>
          </div>
        </div>
      </div>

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
