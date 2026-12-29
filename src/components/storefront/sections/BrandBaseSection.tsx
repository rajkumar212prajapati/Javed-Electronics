import React, { useMemo } from 'react';
import { useStore } from '../../../context/StoreContext';
import { X } from 'lucide-react';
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
              className="text-xs font-bold text-rose-600 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2.5 py-1 rounded-xl flex items-center gap-1 cursor-pointer clickable-shadow"
            >
              <span>{selectedBrand}</span>
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Slidable Brands Carousel */}
        <div
          className="flex items-stretch gap-2.5 sm:gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth scrollbar-none pt-0.5 pb-2 px-0.5"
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

            return (
              <button
                key={brand.id}
                type="button"
                onClick={() => handleSelectBrand(brand.name)}
                className={`group w-[118px] sm:w-[142px] shrink-0 snap-start rounded-xl p-2.5 flex flex-col items-center justify-center cursor-pointer border text-center select-none clickable-shadow ${
                  isSelected
                    ? 'bg-slate-900 border-slate-900 text-white shadow-md'
                    : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-900 hover:border-slate-300'
                }`}
              >
                <div className="w-12 h-12 sm:w-14 sm:h-14 mx-auto rounded-lg bg-slate-100 overflow-hidden flex items-center justify-center mb-2 shadow-inner">
                  {brandImg ? (
                    <img
                      src={brandImg}
                      alt={brand.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                  ) : (
                    <span className="text-sm font-bold text-slate-500 uppercase">
                      {brand.name.slice(0, 2)}
                    </span>
                  )}
                </div>

                <span
                  className={`text-xs font-semibold block w-full truncate ${
                    isSelected ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  {brand.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
