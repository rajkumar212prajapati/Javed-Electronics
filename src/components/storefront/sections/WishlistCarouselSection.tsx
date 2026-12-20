import React, { useMemo, useState } from 'react';
import { useStore } from '../../../context/StoreContext';
import { formatINR } from '../../../utils/currency';
import { isStorefrontVisibleProduct } from '../../../utils/productVisibility';
import { isProductAvailableInOutlets } from '../../../utils/locationServiceability';
import {
  Heart,
  ShoppingCart,
  Check,
  ArrowRight,
  Star,
} from 'lucide-react';

export const WishlistCarouselSection: React.FC = () => {
  const {
    wishlist,
    toggleWishlist,
    products,
    addToCart,
    setSelectedProductForDetail,
    setActiveModal,
    customerLocation,
    locationServiceability,
  } = useStore();
  const hasLocationFilter = Boolean(customerLocation);
  const serviceableOutletIds = locationServiceability.serviceableOutletIds;

  const [addedProductId, setAddedProductId] = useState<string | null>(null);

  const wishlistProducts = useMemo(
    () =>
      products.filter(
        (p) =>
          isStorefrontVisibleProduct(p) &&
          isProductAvailableInOutlets(p, serviceableOutletIds, hasLocationFilter) &&
          wishlist.includes(p.id)
      ),
    [products, wishlist, serviceableOutletIds, hasLocationFilter]
  );

  return (
    <section
      id="wishlist-carousel-section"
      className="max-w-7xl mx-auto px-3 sm:px-4 mt-4 sm:mt-6 w-full max-w-full min-w-0 box-border"
    >
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-5 shadow-2xs space-y-3.5">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
            Your Wishlist
          </h2>
        </div>

        {/* Carousel Body */}
        {wishlistProducts.length === 0 ? (
          <div className="rounded-xl bg-rose-50/50 border border-dashed border-rose-200 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-white border border-rose-200 flex items-center justify-center shrink-0 shadow-2xs">
                <Heart className="w-5 h-5 text-rose-500" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-extrabold text-slate-900">
                  Your wishlist carousel is empty
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Tap the heart icon on any product card to save it here for easy sliding and quick checkout.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const sec = document.getElementById('products-section');
                if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-rose-600 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <span>Browse Products</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div
            className="flex items-stretch gap-2.5 sm:gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth scrollbar-none pb-1"
          >
            {wishlistProducts.map((prod) => {
              const price = prod.dealPrice || prod.regularPrice;
              const discountPct =
                prod.mrp > price ? Math.round(((prod.mrp - price) / prod.mrp) * 100) : 0;
              const availableStock = prod.stock.onHand - prod.stock.reserved;
              const isOutOfStock = availableStock <= 0;
              const isAdded = addedProductId === prod.id;

              return (
                <div
                  key={prod.id}
                  onClick={() => {
                    setSelectedProductForDetail(prod);
                    setActiveModal('product_detail');
                  }}
                  className="group w-[166px] sm:w-[202px] shrink-0 snap-start rounded-2xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-rose-300 hover:shadow-sm p-2.5 transition-all cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-white border border-slate-200/70 mb-2">
                      <img
                        src={prod.images[0]}
                        alt={prod.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />

                      {discountPct > 0 && (
                        <span className="absolute top-1.5 left-1.5 bg-rose-600 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded">
                          {discountPct}% OFF
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleWishlist(prod.id);
                        }}
                        aria-label={`Remove ${prod.name} from wishlist`}
                        title="Remove from Wishlist"
                        className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-rose-50/95 hover:bg-rose-100 text-rose-500 border border-rose-200 flex items-center justify-center shadow-xs cursor-pointer transition-colors"
                      >
                        <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
                      </button>

                      <div className="absolute bottom-1.5 left-1.5 bg-white/95 rounded-md px-1.5 py-0.5 shadow-2xs flex items-center gap-0.5 text-[10px]">
                        <span className="font-bold text-slate-900 tabular-nums">
                          {prod.rating.toFixed(1)}
                        </span>
                        <Star className="w-2.5 h-2.5 fill-[#16a34a] text-[#16a34a]" />
                      </div>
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
                    disabled={isOutOfStock}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isOutOfStock) return;
                      const res = addToCart(prod, 1);
                      if (res.success) {
                        setAddedProductId(prod.id);
                        setTimeout(() => setAddedProductId(null), 1200);
                      }
                    }}
                    className={`mt-2 w-full py-1.5 px-2.5 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      isAdded
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-900 hover:bg-indigo-600 text-white'
                    }`}
                  >
                    {isOutOfStock ? (
                      <span>Out of Stock</span>
                    ) : isAdded ? (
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
    </section>
  );
};
