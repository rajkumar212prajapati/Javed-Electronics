import React from 'react';
import { useStore } from '../../../context/StoreContext';
import { HomepageSection, ProductCategory } from '../../../types';

export const CategoryBasedSection: React.FC<{ section?: HomepageSection }> = ({ section }) => {
  const {
    categories,
    selectedCategory,
    setSelectedCategory,
    setFullScreenCategory,
    homepageSettings,
  } = useStore();

  const resolvedSection =
    section ||
    homepageSettings.sections.find((s) => s.id === 'category_based') || {
      title: 'Shop by Category',
      subtitle: 'Browse all verified product categories and subcategories',
    };

  const handleSelectCategory = (catId: ProductCategory) => {
    const nextCat = selectedCategory === catId ? 'all' : catId;
    setSelectedCategory(nextCat);
    setFullScreenCategory(catId);
  };

  return (
    <section className="max-w-7xl mx-auto px-4 pt-6 pb-2">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-4">
        <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
          {resolvedSection.title}
        </h2>

        <button
          onClick={() => setFullScreenCategory('all')}
          className="text-xs font-semibold text-slate-600 hover:text-slate-900 self-start sm:self-auto cursor-pointer"
        >
          View all
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {categories.map((cat) => {
          const isSelected = selectedCategory === cat.id;

          return (
            <button
              key={cat.id}
              onClick={() => handleSelectCategory(cat.id)}
              className={`group relative rounded-xl p-2 text-center transition-colors cursor-pointer border overflow-hidden flex flex-col items-center ${
                isSelected
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-900 hover:border-slate-300'
              }`}
            >
              <div className="w-full aspect-[4/3] rounded-lg overflow-hidden bg-slate-100 mb-2 flex items-center justify-center">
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
                className={`text-xs font-semibold leading-snug line-clamp-1 ${
                  isSelected ? 'text-white' : 'text-slate-900'
                }`}
              >
                {cat.name}
              </h3>
            </button>
          );
        })}
      </div>
    </section>
  );
};
