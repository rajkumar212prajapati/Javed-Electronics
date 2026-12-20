import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { getVisibleSortedCategories } from '../../services/categoryCatalogService';
import { renderCategoryIconByName } from '../admin/CategoryMasterManager';
import { ChevronDown, ChevronRight, LayoutGrid, ArrowUpRight } from 'lucide-react';
import { isStorefrontVisibleProduct } from '../../utils/productVisibility';

interface DesktopCategoryMenuProps {
  onNavigate?: () => void;
}

export const DesktopCategoryMenu: React.FC<DesktopCategoryMenuProps> = ({ onNavigate }) => {
  const {
    categories,
    products,
    selectedCategory,
    setSelectedCategory,
    selectedSubCategory,
    setSelectedSubCategory,
    setSearchQuery,
    setActiveStoreMode,
    setFullScreenCategory,
  } = useStore();

  const [isOpen, setIsOpen] = useState(false);
  const [hoveredCatId, setHoveredCatId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const visibleCategories = useMemo(
    () => getVisibleSortedCategories(categories),
    [categories]
  );

  const activeHoverCat = useMemo(() => {
    if (visibleCategories.length === 0) return null;
    if (hoveredCatId) {
      const found = visibleCategories.find((c) => c.id === hoveredCatId);
      if (found) return found;
    }
    if (selectedCategory !== 'all') {
      const selected = visibleCategories.find((c) => c.id === selectedCategory);
      if (selected) return selected;
    }
    return visibleCategories[0];
  }, [visibleCategories, hoveredCatId, selectedCategory]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const handleSelectCategory = (catId: string, subId: string = 'all') => {
    setActiveStoreMode('sale');
    setSearchQuery('');
    setSelectedCategory(catId);
    setSelectedSubCategory(subId);
    setIsOpen(false);
    onNavigate?.();
    const sec = document.getElementById('products-section');
    if (sec) {
      sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const countPublishedInCategory = (catId: string) =>
    products.filter((p) => isStorefrontVisibleProduct(p) && p.categoryId === catId).length;

  const isFilteredByCategory = selectedCategory !== 'all';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        className={`h-9 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
          isOpen || isFilteredByCategory
            ? 'bg-slate-900 text-white border-slate-900'
            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
        }`}
      >
        <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
        <span>Categories</span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label="Dynamic store categories"
          className="absolute left-0 top-full mt-2 w-[min(740px,calc(100vw-2rem))] bg-white rounded-xl border border-slate-200 shadow-2xl z-50 overflow-hidden grid grid-cols-12 animate-in fade-in zoom-in-95 duration-150"
        >
          {/* Left Rail: Top-Level Active Sorted Categories */}
          <div className="col-span-5 bg-slate-50 border-r border-slate-200 max-h-[420px] overflow-y-auto p-2 space-y-0.5">
            {visibleCategories.length === 0 ? (
              <div className="p-4 text-xs text-slate-500">No active categories available.</div>
            ) : (
              visibleCategories.map((cat) => {
                const isActiveHover = activeHoverCat?.id === cat.id;
                const count = countPublishedInCategory(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onMouseEnter={() => setHoveredCatId(cat.id)}
                    onFocus={() => setHoveredCatId(cat.id)}
                    onClick={() => handleSelectCategory(cat.id, 'all')}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                      isActiveHover
                        ? 'bg-white text-slate-950 shadow-2xs ring-1 ring-slate-200'
                        : 'text-slate-700 hover:bg-white/70'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {cat.imageUrl ? (
                        <img
                          src={cat.imageUrl}
                          alt={cat.name}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-md object-cover bg-slate-100 border border-slate-200 shrink-0"
                        />
                      ) : (
                        <span className="w-8 h-8 rounded-md bg-slate-200/70 text-slate-700 flex items-center justify-center shrink-0">
                          {renderCategoryIconByName(cat.iconName, 'w-4 h-4')}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{cat.name}</div>
                        <div className="text-[10px] text-slate-500 tabular-nums">
                          {count} items
                          {(cat.subCategories?.length || 0) > 0
                            ? ` · ${cat.subCategories?.length} sub`
                            : ''}
                        </div>
                      </div>
                    </div>
                    <ChevronRight
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActiveHover ? 'text-slate-900' : 'text-slate-400'
                      }`}
                    />
                  </button>
                );
              })
            )}
          </div>

          {/* Right Pane: Nested Subcategories & Direct Browse */}
          <div className="col-span-7 p-4 flex flex-col justify-between max-h-[420px] overflow-y-auto bg-white">
            {activeHoverCat ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-slate-900 truncate">
                      {activeHoverCat.name}
                    </h3>
                    <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                      {activeHoverCat.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectCategory(activeHoverCat.id, 'all')}
                    className="text-xs font-bold text-blue-700 hover:text-blue-900 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <span>Shop all</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {activeHoverCat.subCategories && activeHoverCat.subCategories.length > 0 ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    {activeHoverCat.subCategories.map((sub) => {
                      const isSubActive =
                        selectedCategory === activeHoverCat.id && selectedSubCategory === sub.id;
                      return (
                        <div key={sub.id} className="space-y-1">
                          <button
                            type="button"
                            onClick={() => handleSelectCategory(activeHoverCat.id, sub.id)}
                            className={`w-full flex items-center gap-2.5 p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                              isSubActive
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-slate-50/70 hover:bg-slate-100 border-slate-200/80 text-slate-800'
                            }`}
                          >
                            {sub.imageUrl ? (
                              <img
                                src={sub.imageUrl}
                                alt={sub.name}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-md object-cover bg-white border border-slate-200 shrink-0"
                              />
                            ) : (
                              <span
                                className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 ${
                                  isSubActive
                                    ? 'bg-white/15 text-white'
                                    : 'bg-white text-slate-700 border border-slate-200'
                                }`}
                              >
                                {renderCategoryIconByName(
                                  sub.iconName || activeHoverCat.iconName,
                                  'w-4 h-4'
                                )}
                              </span>
                            )}
                            <span className="text-xs font-semibold truncate">{sub.name}</span>
                          </button>

                          {/* Optional 3rd-level nested subcategories from Supabase parent_id hierarchy */}
                          {sub.subCategories && sub.subCategories.length > 0 && (
                            <div className="pl-3 flex flex-wrap gap-x-2.5 gap-y-1">
                              {sub.subCategories.map((leaf) => (
                                <button
                                  key={leaf.id}
                                  type="button"
                                  onClick={() => handleSelectCategory(activeHoverCat.id, leaf.id)}
                                  className="text-[11px] text-slate-600 hover:text-slate-950 hover:underline cursor-pointer"
                                >
                                  {leaf.name}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200/70 text-xs text-slate-600">
                    Explore all {countPublishedInCategory(activeHoverCat.id)} available items in{' '}
                    <strong className="text-slate-900">{activeHoverCat.name}</strong>.
                  </div>
                )}
              </div>
            ) : null}

            {/* Bottom Action Bar */}
            <div className="pt-3 mt-4 border-t border-slate-100 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">
                {visibleCategories.length} active categories
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setFullScreenCategory('all');
                }}
                className="text-xs font-bold text-slate-900 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Browse All Categories</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
