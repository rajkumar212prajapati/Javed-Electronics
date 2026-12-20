import React, { useMemo } from 'react';
import { useStore } from '../../../context/StoreContext';
import { CheckCircle2, X } from 'lucide-react';
import { isStorefrontVisibleProduct } from '../../../utils/productVisibility';
import { isProductAvailableInOutlets } from '../../../utils/locationServiceability';

export const BrandBaseSection: React.FC = () => {
  const {
    homepageSettings,
    selectedBrand,
    setSelectedBrand,
    products,
    customerLocation,
    locationServiceability,
  } = useStore();
  const hasLocationFilter = Boolean(customerLocation);
  const serviceableOutletIds = locationServiceability.serviceableOutletIds;

  const section = homepageSettings.sections.find((s) => s.id === 'brand_base');

  const mergedBrands = useMemo(() => {
    const activeConfigured = homepageSettings.brands.filter((b) => b.isActive);
    const seen = new Set(activeConfigured.map((b) => b.name.toLowerCase()));

    const extraBrands = Array.from(
      new Set(
        products
          .filter(
            (p) =>
              isStorefrontVisibleProduct(p) &&
              isProductAvailableInOutlets(p, serviceableOutletIds, hasLocationFilter) &&
              p.brand?.trim()
          )
          .map((p) => p.brand.trim())
      )
    )
      .filter((brandName) => !seen.has(brandName.toLowerCase()))
      .map((brandName) => ({
        id: `brand-auto-${brandName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        name: brandName,
        tagline: `Genuine ${brandName} products & warranty`,
        badge: 'VERIFIED BRAND',
        discountTag: 'Explore Deals',
        productCount: 0,
        featuredCategory: 'smartphones' as const,
        isActive: true,
      }));

    return [...activeConfigured, ...extraBrands];
  }, [homepageSettings.brands, products, serviceableOutletIds, hasLocationFilter]);

  if (section && !section.isEnabled) return null;
  if (mergedBrands.length === 0) return null;

  const handleSelectBrand = (brandName: string) => {
    setSelectedBrand(selectedBrand === brandName ? 'all' : brandName);
    const target = document.getElementById('products-section');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section
      id="brands-section"
      className="max-w-7xl mx-auto px-3 sm:px-4 mt-4 sm:mt-6 w-full max-w-full min-w-0 box-border"
    >
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-5 shadow-2xs space-y-3.5">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
            Shop by Brand
          </h2>

          {selectedBrand !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedBrand('all')}
              className="text-xs font-bold text-rose-600 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2.5 py-1 rounded-xl flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>{selectedBrand}</span>
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Slidable Brands Carousel */}
        <div
          className="flex items-stretch gap-2.5 sm:gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth scrollbar-none pb-1"
        >
          {mergedBrands.map((brand) => {
            const isSelected = selectedBrand.toLowerCase() === brand.name.toLowerCase();
            const matchingProducts = products.filter(
              (p) =>
                isStorefrontVisibleProduct(p) &&
                isProductAvailableInOutlets(p, serviceableOutletIds, hasLocationFilter) &&
                p.brand.toLowerCase() === brand.name.toLowerCase()
            );
            const brandImg = matchingProducts[0]?.images?.[0];
            const matchingCount = matchingProducts.length;

            return (
              <button
                key={brand.id}
                type="button"
                onClick={() => handleSelectBrand(brand.name)}
                className={`group w-[124px] sm:w-[148px] shrink-0 snap-start rounded-2xl p-2.5 sm:p-3 flex flex-col justify-between transition-all duration-200 cursor-pointer border text-center select-none ${
                  isSelected
                    ? 'bg-indigo-50 border-indigo-600 shadow-sm ring-2 ring-indigo-500/20'
                    : 'bg-slate-50/70 hover:bg-white border-slate-200/90 hover:border-indigo-300 hover:shadow-sm'
                }`}
              >
                {/* Badge */}
                <div className="flex justify-center mb-1.5">
                  <span
                    className={`text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full truncate max-w-full ${
                      isSelected
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-600'
                    }`}
                  >
                    {brand.badge || 'BRAND'}
                  </span>
                </div>

                {/* Brand Thumbnail or Monogram */}
                <div className="w-12 h-12 sm:w-14 sm:h-14 mx-auto rounded-xl bg-white border border-slate-200/80 overflow-hidden flex items-center justify-center mb-2 shadow-2xs">
                  {brandImg ? (
                    <img
                      src={brandImg}
                      alt={brand.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                  ) : (
                    <span className="text-sm font-black text-indigo-700 uppercase">
                      {brand.name.slice(0, 2)}
                    </span>
                  )}
                </div>

                {/* Brand Name & Offer */}
                <div className="min-w-0 w-full">
                  <span
                    className={`text-xs sm:text-sm font-black block truncate ${
                      isSelected ? 'text-indigo-700' : 'text-slate-900 group-hover:text-indigo-700'
                    }`}
                  >
                    {brand.name}
                  </span>
                  {brand.discountTag && (
                    <span className="text-[10px] font-extrabold text-indigo-600 block truncate mt-0.5">
                      {brand.discountTag}
                    </span>
                  )}
                </div>

                {/* Count & Status */}
                <div className="pt-1.5 mt-1.5 border-t border-slate-200/70 flex items-center justify-between w-full text-[10px] text-slate-500">
                  <span className="tabular-nums font-semibold">
                    {matchingCount || brand.productCount || 1} items
                  </span>
                  {isSelected ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  ) : (
                    <span className="text-slate-400 font-semibold group-hover:text-indigo-600">
                      Shop
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
