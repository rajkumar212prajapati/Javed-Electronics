import React from 'react';
import { useStore } from '../../context/StoreContext';
import { ProductCategory } from '../../types';
import { getVisibleSortedCategories } from '../../services/categoryCatalogService';

export const CategoryPills: React.FC = () => {
  const {
    categories,
    selectedCategory,
    setSelectedCategory,
    selectedSubCategory,
    setSelectedSubCategory,
    setFullScreenCategory,
  } = useStore();

  const visibleCategories = React.useMemo(
    () => getVisibleSortedCategories(categories),
    [categories]
  );

  const currentCatObj = visibleCategories.find((c) => c.id === selectedCategory);
  const currentSubCategories = currentCatObj?.subCategories || [];

  const handleCategoryClick = (catId: ProductCategory | 'all') => {
    setSelectedCategory(catId);
    setSelectedSubCategory('all');
    if (catId !== 'all') {
      setFullScreenCategory(catId);
    }
  };

  return (
    <section
      id="categories-section"
      className="max-w-7xl mx-auto px-3 sm:px-4 mt-4 sm:mt-6 w-full max-w-full min-w-0 box-border"
    >
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-5 shadow-2xs space-y-4">
        {/* Header Row */}
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
            Shop by Category
          </h2>
        </div>

        {/* All Categories Slidable Horizontal Carousel */}
        <div
          className="flex items-stretch gap-2.5 sm:gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth scrollbar-none pt-0.5 pb-2 px-0.5"
        >
          {visibleCategories.map((cat) => {
            const isSelected = selectedCategory === cat.id;

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategoryClick(cat.id)}
                className={`group w-[118px] sm:w-[142px] md:w-[152px] shrink-0 snap-start rounded-xl border p-2 text-center cursor-pointer flex flex-col items-center clickable-shadow ${
                  isSelected
                    ? 'bg-slate-900 border-slate-900 text-white shadow-md'
                    : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-900 hover:border-slate-300'
                }`}
              >
                <div className="w-full aspect-[4/3] rounded-lg overflow-hidden bg-slate-100 mb-2 flex items-center justify-center shadow-inner">
                  {cat.imageUrl ? (
                    <img
                      src={cat.imageUrl}
                      alt={cat.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <span className="text-sm font-bold uppercase text-slate-500">
                      {cat.name.slice(0, 2)}
                    </span>
                  )}
                </div>

                <h3
                  className={`w-full text-xs font-semibold truncate ${
                    isSelected ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  {cat.name}
                </h3>
              </button>
            );
          })}
        </div>

        {/* Active Subcategories Bar */}
        {selectedCategory !== 'all' && currentSubCategories.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pt-2.5 pb-1 px-0.5 border-t border-slate-100 scrollbar-none">
            <span className="text-[11px] font-bold text-slate-400 shrink-0 uppercase tracking-wider mr-1">
              {currentCatObj?.name} Subcategories:
            </span>
            <button
              type="button"
              onClick={() => setSelectedSubCategory('all')}
              className={`shrink-0 px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer clickable-shadow ${
                selectedSubCategory === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              All {currentCatObj?.name}
            </button>
            {currentSubCategories.map((sub) => {
              const isSubSelected = selectedSubCategory === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => {
                    setSelectedSubCategory(sub.id);
                    setFullScreenCategory(selectedCategory);
                  }}
                  className={`shrink-0 flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-xl text-xs font-bold cursor-pointer border clickable-shadow ${
                    isSubSelected
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700'
                  }`}
                >
                  {sub.imageUrl && (
                    <img
                      src={sub.imageUrl}
                      alt={sub.name}
                      className="w-5 h-5 rounded-md object-cover shrink-0"
                    />
                  )}
                  <span>{sub.name}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
