import React, { useState, useEffect } from 'react';
import { useStore } from '../../../context/StoreContext';
import { Clock, Eye } from 'lucide-react';
import { formatINR } from '../../../utils/currency';

export const SaleBaseSection: React.FC = () => {
  const {
    homepageSettings,
    products,
    setSelectedProductForDetail,
    addToCart,
  } = useStore();

  const section = homepageSettings.sections.find((s) => s.id === 'sale_base');
  const config = homepageSettings.saleConfig;

  // Countdown timer strictly derived from configured real campaign endTime
  const [timeLeft, setTimeLeft] = useState<{
    hours: number;
    minutes: number;
    seconds: number;
  } | null>(null);
  const [isExpired, setIsExpired] = useState(false);

  useEffect(() => {
    if (!config?.endTime) {
      setTimeLeft(null);
      setIsExpired(true);
      return;
    }

    const endMs = new Date(config.endTime).getTime();
    if (!Number.isFinite(endMs)) {
      setTimeLeft(null);
      setIsExpired(true);
      return;
    }

    const calcTime = () => {
      const diff = endMs - Date.now();
      if (diff <= 0) {
        setTimeLeft(null);
        setIsExpired(true);
        return;
      }
      setIsExpired(false);
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);
      setTimeLeft({ hours, minutes, seconds });
    };

    calcTime();
    const interval = setInterval(calcTime, 1000);
    return () => clearInterval(interval);
  }, [config?.endTime]);

  // Never display expired flash-sale offers as active (CCPA Dark Patterns Compliance)
  if (!section || !section.isEnabled || isExpired || !timeLeft) return null;

  // Products with deal price or from config
  const saleProducts = products
    .filter((p) => {
      if (config.featuredProductIds && config.featuredProductIds.length > 0) {
        return config.featuredProductIds.includes(p.id);
      }
      return p.dealPrice && p.dealPrice < p.regularPrice;
    })
    .slice(0, 4);

  const displayProducts = saleProducts.length > 0 ? saleProducts : products.slice(0, 4);

  return (
    <section className="w-full max-w-7xl mx-auto px-2.5 sm:px-4 mt-6 sm:mt-10 box-border">
      <div className="bg-white rounded-2xl p-4 sm:p-6 text-slate-900 border border-slate-200">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5 border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
              {config.headline || section.title}
            </h2>
            {(config.subtext || section.subtitle) && (
              <p className="text-xs text-slate-500">
                {config.subtext || section.subtitle}
              </p>
            )}
          </div>

          {/* Countdown Clock */}
          <div className="flex items-center gap-2 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200 shrink-0">
            <Clock className="w-4 h-4 text-slate-500" />
            <div className="text-right">
              <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-medium">
                Ends In
              </span>
              <div className="flex items-center gap-1 font-mono font-bold text-xs sm:text-sm text-slate-900">
                <span>{String(timeLeft.hours).padStart(2, '0')}h</span>
                <span>:</span>
                <span>{String(timeLeft.minutes).padStart(2, '0')}m</span>
                <span>:</span>
                <span>{String(timeLeft.seconds).padStart(2, '0')}s</span>
              </div>
            </div>
          </div>
        </div>

        {/* Optional notice */}
        {config.urgencyBannerText && (
          <div className="mb-4 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-700 font-medium">
            {config.urgencyBannerText}
          </div>
        )}

        {/* Flash Sale Product Cards Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {displayProducts.map((prod) => {
            const price = prod.dealPrice || prod.regularPrice;
            const savings = prod.mrp - price;
            const discountPct = prod.mrp > price ? Math.round((savings / prod.mrp) * 100) : 0;
            const availableStock = Math.max(0, (prod.stock?.onHand || 0) - (prod.stock?.reserved || 0));

            return (
              <div
                key={prod.id}
                className="bg-white rounded-xl p-3 sm:p-4 text-slate-900 flex flex-col justify-between shadow-md hover:shadow-xl transition-all border border-slate-100 group relative"
              >
                {/* Discount */}
                {discountPct > 0 && (
                  <div className="mb-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                      {discountPct}% OFF
                    </span>
                  </div>
                )}

                {/* Product Image */}
                <div
                  onClick={() => setSelectedProductForDetail(prod)}
                  className="w-full h-32 sm:h-36 rounded-lg overflow-hidden bg-slate-50 flex items-center justify-center cursor-pointer mb-2 relative group-hover:scale-[1.02] transition-transform"
                >
                  <img
                    src={prod.images[0]}
                    alt={prod.imageAltTexts?.[0] || `${prod.brand} ${prod.name}`}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-slate-900/10 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <span className="bg-white text-slate-900 text-[10px] font-bold px-2 py-1 rounded shadow flex items-center gap-1">
                      <Eye className="w-3 h-3" /> View
                    </span>
                  </div>
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block truncate">
                    {prod.brand}
                  </span>
                  <h3
                    onClick={() => setSelectedProductForDetail(prod)}
                    className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2 mt-0.5 hover:text-red-600 transition-colors cursor-pointer"
                    title={prod.name}
                  >
                    {prod.name}
                  </h3>

                  {/* Pricing */}
                  <div className="mt-2 flex items-baseline gap-1.5 flex-wrap">
                    <span className="text-base sm:text-lg font-black text-red-600 font-mono">
                      {formatINR(price)}
                    </span>
                    {prod.mrp > price && (
                      <span className="text-xs text-slate-400 line-through font-mono">
                        {formatINR(prod.mrp)}
                      </span>
                    )}
                  </div>

                  {/* Honest Real-Time Stock Availability (No Fake Scarcity) */}
                  <div className="mt-2 text-[10px] font-semibold">
                    {availableStock > 0 ? (
                      <span className="text-emerald-700">
                        In Stock ({availableStock} {availableStock === 1 ? 'unit' : 'units'} available)
                      </span>
                    ) : (
                      <span className="text-rose-600">Currently Out of Stock</span>
                    )}
                  </div>
                </div>

                {/* Action button */}
                <button
                  onClick={() => addToCart(prod, 1)}
                  className="mt-3 w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer min-h-[34px]"
                >
                  Add to Cart
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
