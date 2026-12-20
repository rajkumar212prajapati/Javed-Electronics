import React, { useMemo, useState } from 'react';
import { useStore } from '../../../context/StoreContext';
import {
  ShoppingCart,
  Check,
  CheckCircle2,
  X,
} from 'lucide-react';
import { formatINR } from '../../../utils/currency';
import type { PriceSlabItem } from '../../../types';
import { isStorefrontVisibleProduct } from '../../../utils/productVisibility';
import { isProductAvailableInOutlets } from '../../../utils/locationServiceability';

const SALE_PRICE_DEFAULTS: PriceSlabItem[] = [
  {
    id: 'slab-99',
    label: 'Under ₹99',
    maxPrice: 99,
    minPrice: 0,
    badge: 'MEGA STEAL',
    tagline: 'Super-saver OTG adapters, cable protectors & everyday tech essentials under ₹99',
    isActive: true,
  },
  {
    id: 'slab-199',
    label: 'Under ₹199',
    maxPrice: 199,
    minPrice: 0,
    badge: 'HOT DEAL',
    tagline: 'Fast charging cables, mobile holders & wired audio picks under ₹199',
    isActive: true,
  },
  {
    id: 'slab-299',
    label: 'Under ₹299',
    maxPrice: 299,
    minPrice: 0,
    badge: 'VALUE BUY',
    tagline: 'Braided Type-C cords, wall adapters & desk accessories under ₹299',
    isActive: true,
  },
  {
    id: 'slab-399',
    label: 'Under ₹399',
    maxPrice: 399,
    minPrice: 0,
    badge: 'BESTSELLER',
    tagline: 'High-speed chargers, wired headsets & smart accessories under ₹399',
    isActive: true,
  },
];

export const PriceSaleBaseSection: React.FC = () => {
  const {
    homepageSettings,
    products,
    setSelectedProductForDetail,
    setActiveModal,
    addToCart,
    activeBudgetFilter,
    setActiveBudgetFilter,
    customerLocation,
    locationServiceability,
  } = useStore();
  const hasLocationFilter = Boolean(customerLocation);
  const serviceableOutletIds = locationServiceability.serviceableOutletIds;

  const [selectedSlabId, setSelectedSlabId] = useState<string | null>(null);
  const [addedProductId, setAddedProductId] = useState<string | null>(null);

  const section = homepageSettings.sections.find((s) => s.id === 'price_sale_base');

  const slabs = useMemo(() => {
    const activeConfigured = homepageSettings.priceSlabs.filter((s) => s.isActive);
    const existingMaxSet = new Set(activeConfigured.map((s) => s.maxPrice));
    const missingDefaults = SALE_PRICE_DEFAULTS.filter((d) => !existingMaxSet.has(d.maxPrice));
    return [...missingDefaults, ...activeConfigured].sort((a, b) => a.maxPrice - b.maxPrice);
  }, [homepageSettings.priceSlabs]);

  const activeSlab = useMemo(() => {
    if (selectedSlabId) {
      return slabs.find((s) => s.id === selectedSlabId) || null;
    }
    if (activeBudgetFilter !== null) {
      return slabs.find((s) => s.maxPrice === activeBudgetFilter) || null;
    }
    return null;
  }, [slabs, selectedSlabId, activeBudgetFilter]);

  const slabProducts = useMemo(() => {
    if (!activeSlab) return [];
    return products
      .filter((p) => {
        if (!isStorefrontVisibleProduct(p)) return false;
        if (!isProductAvailableInOutlets(p, serviceableOutletIds, hasLocationFilter)) return false;
        const price = p.dealPrice || p.regularPrice;
        return price <= activeSlab.maxPrice;
      })
      .sort((a, b) => (a.dealPrice || a.regularPrice) - (b.dealPrice || b.regularPrice));
  }, [products, activeSlab, serviceableOutletIds, hasLocationFilter]);

  if (section && !section.isEnabled) return null;
  if (slabs.length === 0) return null;

  const handleSelectSlab = (slab: PriceSlabItem) => {
    const isSame = activeSlab?.id === slab.id && activeBudgetFilter === slab.maxPrice;
    if (isSame) {
      setSelectedSlabId(null);
      setActiveBudgetFilter(null);
    } else {
      setSelectedSlabId(slab.id);
      setActiveBudgetFilter(slab.maxPrice);
    }
  };

  return (
    <section
      id="sale-price-section"
      className="max-w-7xl mx-auto px-3 sm:px-4 mt-4 sm:mt-6 w-full max-w-full min-w-0 box-border"
    >
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-5 shadow-2xs space-y-3.5">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
            Shop by Sale Price
          </h2>

          {activeBudgetFilter !== null && (
            <button
              type="button"
              onClick={() => {
                setSelectedSlabId(null);
                setActiveBudgetFilter(null);
              }}
              className="text-xs font-bold text-rose-600 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2.5 py-1 rounded-xl flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>Under ₹{activeBudgetFilter.toLocaleString('en-IN')}</span>
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Sale Price Cards Slidable Carousel */}
        <div
          className="flex items-stretch gap-2.5 sm:gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth scrollbar-none pb-1"
        >
          {slabs.map((slab) => {
            const isSelected =
              activeSlab?.id === slab.id || activeBudgetFilter === slab.maxPrice;
            const count = products.filter((p) => {
              if (!isStorefrontVisibleProduct(p)) return false;
              if (!isProductAvailableInOutlets(p, serviceableOutletIds, hasLocationFilter)) return false;
              const price = p.dealPrice || p.regularPrice;
              return price <= slab.maxPrice;
            }).length;

            return (
              <button
                key={slab.id}
                type="button"
                onClick={() => handleSelectSlab(slab)}
                className={`group w-[134px] sm:w-[158px] shrink-0 snap-start rounded-2xl border p-3 text-left transition-all cursor-pointer flex flex-col justify-between ${
                  isSelected
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm ring-2 ring-emerald-500/20'
                    : 'bg-linear-to-br from-emerald-50/70 via-white to-slate-50 border-slate-200/90 text-slate-900 hover:border-emerald-400 hover:shadow-sm'
                }`}
              >
                <div className="flex items-center justify-between gap-1 w-full mb-2">
                  <span
                    className={`text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full truncate ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {slab.badge || 'SALE STORE'}
                  </span>
                  {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" />}
                </div>

                <div>
                  <div
                    className={`text-[11px] font-bold uppercase tracking-wide ${
                      isSelected ? 'text-emerald-100' : 'text-slate-500'
                    }`}
                  >
                    {slab.maxPrice >= 200000 ? 'Premium' : 'Under'}
                  </div>
                  <div
                    className={`text-xl sm:text-2xl font-black tracking-tight tabular-nums leading-tight ${
                      isSelected ? 'text-white' : 'text-slate-950'
                    }`}
                  >
                    {slab.maxPrice >= 200000
                      ? '₹5,000+'
                      : `₹${slab.maxPrice.toLocaleString('en-IN')}`}
                  </div>
                </div>

                <div
                  className={`mt-2 pt-1.5 border-t text-[10px] font-semibold flex items-center justify-between w-full ${
                    isSelected
                      ? 'border-white/20 text-emerald-50'
                      : 'border-slate-200/80 text-slate-500'
                  }`}
                >
                  <span className="tabular-nums">{count} items</span>
                  <span className={isSelected ? 'text-white font-bold' : 'text-emerald-700 font-bold'}>
                    {isSelected ? 'Active' : 'Explore'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Slab Slidable Product Preview Carousel */}
        {activeSlab && (
          <div className="pt-2 border-t border-slate-100 space-y-2.5">
            <h3 className="text-xs font-extrabold text-slate-900">
              {activeSlab.label}
            </h3>

            {slabProducts.length === 0 ? (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                <span>
                  No published products are currently priced under ₹
                  {activeSlab.maxPrice.toLocaleString('en-IN')}. Try the next price tier or browse all products.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSlabId(null);
                    setActiveBudgetFilter(null);
                  }}
                  className="px-3 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                >
                  Show All Deals
                </button>
              </div>
            ) : (
              <div
                className="flex items-stretch gap-2.5 sm:gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth scrollbar-none pb-1"
              >
                {slabProducts.map((prod) => {
                  const price = prod.dealPrice || prod.regularPrice;
                  const discountPct =
                    prod.mrp > price ? Math.round(((prod.mrp - price) / prod.mrp) * 100) : 0;
                  const isAdded = addedProductId === prod.id;

                  return (
                    <div
                      key={prod.id}
                      onClick={() => {
                        setSelectedProductForDetail(prod);
                        setActiveModal('product_detail');
                      }}
                      className="w-[162px] sm:w-[196px] shrink-0 snap-start bg-slate-50/70 hover:bg-white rounded-2xl p-2.5 border border-slate-200 hover:border-emerald-300 hover:shadow-sm transition-all cursor-pointer flex flex-col justify-between"
                    >
                      <div>
                        <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-white border border-slate-200/70 mb-2">
                          <img
                            src={prod.images[0]}
                            alt={prod.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                            loading="lazy"
                          />
                          {discountPct > 0 && (
                            <span className="absolute top-1.5 left-1.5 bg-rose-600 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded">
                              {discountPct}% OFF
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block truncate">
                          {prod.brand}
                        </span>
                        <h3 className="text-xs font-bold text-slate-900 line-clamp-1">
                          {prod.name}
                        </h3>
                        <div className="mt-1 flex items-baseline gap-1.5">
                          <span className="text-sm font-black text-slate-950 tabular-nums">
                            {formatINR(price)}
                          </span>
                          {prod.mrp > price && (
                            <span className="text-[10px] text-slate-400 line-through tabular-nums">
                              {formatINR(prod.mrp)}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const res = addToCart(prod, 1);
                          if (res.success) {
                            setAddedProductId(prod.id);
                            setTimeout(() => setAddedProductId(null), 1200);
                          }
                        }}
                        className={`mt-2 w-full py-1.5 px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                          isAdded
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-900 hover:bg-emerald-600 text-white'
                        }`}
                      >
                        {isAdded ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Added</span>
                          </>
                        ) : (
                          <>
                            <ShoppingCart className="w-3.5 h-3.5" />
                            <span>Add to Cart</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
