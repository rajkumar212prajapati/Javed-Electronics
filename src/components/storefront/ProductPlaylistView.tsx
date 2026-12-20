import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Copy, ListMusic, Search, ShoppingBag } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { formatINR } from '../../utils/currency';
import type { CuratedProductPlaylist } from '../../types/heroBannerPlaylist';
import {
  PLAYLISTS_UPDATED_EVENT,
  buildPlaylistShareUrl,
  loadProductPlaylists,
} from '../../utils/heroBannerPlaylistStore';

interface ProductPlaylistViewProps {
  slug: string;
  onBack: () => void;
}

export const ProductPlaylistView: React.FC<ProductPlaylistViewProps> = ({ slug, onBack }) => {
  const { products, addToCart, setSelectedProductForDetail, setActiveModal } = useStore();

  const [playlists, setPlaylists] = useState<CuratedProductPlaylist[]>(() =>
    loadProductPlaylists(products)
  );
  const [sortBy, setSortBy] = useState<'playlist' | 'price_asc' | 'price_desc' | 'discount'>('playlist');
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [addedFeedbackId, setAddedFeedbackId] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setPlaylists(loadProductPlaylists(products));
    window.addEventListener(PLAYLISTS_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PLAYLISTS_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [products]);

  const playlist = useMemo(
    () => playlists.find((p) => p.isActive && p.slug.toLowerCase() === slug.toLowerCase()) || null,
    [playlists, slug]
  );

  const orderedProducts = useMemo(() => {
    if (!playlist) return [];
    const productById = new Map(products.map((p) => [p.id, p]));
    const base = playlist.productIds
      .map((id) => productById.get(id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));

    const q = query.trim().toLowerCase();
    const filtered = q
      ? base.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.brand.toLowerCase().includes(q)
        )
      : base;

    if (sortBy === 'price_asc') {
      return [...filtered].sort((a, b) => (a.dealPrice || a.regularPrice) - (b.dealPrice || b.regularPrice));
    }
    if (sortBy === 'price_desc') {
      return [...filtered].sort((a, b) => (b.dealPrice || b.regularPrice) - (a.dealPrice || a.regularPrice));
    }
    if (sortBy === 'discount') {
      const pct = (p: (typeof products)[number]) => {
        const price = p.dealPrice || p.regularPrice;
        return p.mrp > price ? (p.mrp - price) / p.mrp : 0;
      };
      return [...filtered].sort((a, b) => pct(b) - pct(a));
    }
    return filtered;
  }, [playlist, products, query, sortBy]);

  const handleCopyShareLink = () => {
    if (!playlist) return;
    const shareUrl = buildPlaylistShareUrl(playlist.slug);
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  if (!playlist) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 mx-auto flex items-center justify-center">
          <ListMusic className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">Product Playlist Not Found</h1>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          The curated product list &ldquo;{slug}&rdquo; is unavailable or has been removed by the catalogue team.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Storefront</span>
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Top Playlist Header */}
      <div className="border-b border-slate-200 pb-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-950 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Store</span>
          </button>

          <button
            type="button"
            onClick={handleCopyShareLink}
            className="px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>Link Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Share Playlist Link</span>
              </>
            )}
          </button>
        </div>

        <div className="space-y-1.5 max-w-3xl">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-950 tracking-tight [text-wrap:balance]">
            {playlist.title}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">{playlist.description}</p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 pt-1">
            <span className="font-mono tabular-nums">{orderedProducts.length} products</span>
            <span aria-hidden="true">·</span>
            <span>Curated by Catalogue Team</span>
            <span aria-hidden="true">·</span>
            <span>GST-Inclusive Pricing</span>
          </div>
        </div>
      </div>

      {/* Filter & Sort Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search within this product list..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="playlist-sort" className="text-xs font-medium text-slate-600 whitespace-nowrap">
            Sort by
          </label>
          <select
            id="playlist-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
          >
            <option value="playlist">Playlist Order</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="discount">Biggest Savings</option>
          </select>
        </div>
      </div>

      {/* Uniform Product Grid */}
      {orderedProducts.length === 0 ? (
        <div className="border border-slate-200 rounded-xl bg-white p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-900">No products match your filter.</p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="text-xs font-semibold text-slate-700 underline cursor-pointer"
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
          {orderedProducts.map((prod) => {
            const price = prod.dealPrice || prod.regularPrice;
            const discountPct =
              prod.mrp > price ? Math.round(((prod.mrp - price) / prod.mrp) * 100) : 0;
            const justAdded = addedFeedbackId === prod.id;

            return (
              <article
                key={prod.id}
                onClick={() => {
                  setSelectedProductForDetail(prod);
                  setActiveModal('product_detail');
                }}
                className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                <div>
                  <div className="aspect-[4/3] bg-slate-50 overflow-hidden relative">
                    <img
                      src={prod.images[0] || '/banners/hero_audio_playlist.jpg'}
                      alt={prod.name}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="p-3.5 sm:p-4 space-y-1">
                    <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500 truncate">
                      {prod.brand}
                    </div>
                    <h2 className="text-sm sm:text-[15px] font-semibold text-slate-900 leading-snug line-clamp-2 min-h-[2.5rem]">
                      {prod.name}
                    </h2>
                  </div>
                </div>

                <div className="px-3.5 sm:px-4 pb-3.5 sm:pb-4 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm sm:text-[15px] font-bold font-mono tabular-nums text-slate-950">
                      {formatINR(price)}
                    </div>
                    {discountPct > 0 && (
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums flex items-center gap-1.5">
                        <span className="line-through">{formatINR(prod.mrp)}</span>
                        <span className="text-emerald-700 font-sans font-semibold">{discountPct}% off</span>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      addToCart(prod, 1);
                      setAddedFeedbackId(prod.id);
                      window.setTimeout(() => setAddedFeedbackId(null), 1500);
                    }}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      justAdded
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                    }`}
                  >
                    {justAdded ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Added</span>
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
