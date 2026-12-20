import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Image as ImageIcon } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { ProductCategory } from '../../types';
import type { HeroPromoBannerSlide } from '../../types/heroBannerPlaylist';
import {
  HERO_BANNERS_UPDATED_EVENT,
  loadHeroBanners,
  navigateToProductPlaylist,
  validateBannerTargetUrl,
} from '../../utils/heroBannerPlaylistStore';

export const HeroBannerCarousel: React.FC = () => {
  const { setSelectedCategory } = useStore();
  const [slides, setSlides] = useState<HeroPromoBannerSlide[]>(() =>
    loadHeroBanners().filter((s) => s.isActive)
  );
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    const syncSlides = () => {
      const active = loadHeroBanners().filter((s) => s.isActive);
      setSlides(active);
      setCurrentIndex((prev) => (active.length > 0 ? prev % active.length : 0));
    };

    window.addEventListener(HERO_BANNERS_UPDATED_EVENT, syncSlides);
    window.addEventListener('storage', syncSlides);
    return () => {
      window.removeEventListener(HERO_BANNERS_UPDATED_EVENT, syncSlides);
      window.removeEventListener('storage', syncSlides);
    };
  }, []);

  useEffect(() => {
    if (slides.length <= 1 || isPaused) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % slides.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [slides.length, isPaused]);

  if (slides.length === 0) return null;

  const activeSlide = slides[currentIndex] || slides[0];
  const parsedTarget = validateBannerTargetUrl(activeSlide.targetUrl);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || slides.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const delta = touchStartXRef.current - endX;
    touchStartXRef.current = null;
    if (Math.abs(delta) > 40) {
      setCurrentIndex((prev) =>
        delta > 0 ? (prev + 1) % slides.length : (prev - 1 + slides.length) % slides.length
      );
    }
  };

  const handleSlideClick = (e: React.MouseEvent) => {
    if (!parsedTarget.ok || !parsedTarget.normalizedUrl) {
      e.preventDefault();
      return;
    }

    if (parsedTarget.kind === 'playlist' && parsedTarget.playlistSlug) {
      e.preventDefault();
      navigateToProductPlaylist(parsedTarget.playlistSlug);
      return;
    }

    if (parsedTarget.kind === 'internal') {
      const target = parsedTarget.normalizedUrl;
      const categoryMatch = target.match(/^\/?category\/([a-z0-9_-]+)/i);
      if (categoryMatch?.[1]) {
        e.preventDefault();
        setSelectedCategory(categoryMatch[1] as ProductCategory);
        document.getElementById('products-section')?.scrollIntoView({ behavior: 'smooth' });
        return;
      }
      if (target.startsWith('#')) {
        e.preventDefault();
        const el = document.getElementById(target.slice(1));
        el?.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    // For validated external https:// links, let native <a target="_blank" rel="noopener noreferrer"> handle navigation safely
  };

  const isExternal = parsedTarget.ok && parsedTarget.kind === 'external';
  const hrefValue = parsedTarget.ok && parsedTarget.normalizedUrl ? parsedTarget.normalizedUrl : '#products-section';
  const hasOverlayText = Boolean(activeSlide.title?.trim() || activeSlide.subtitle?.trim());

  return (
    <section
      aria-label="Featured store promotions"
      className="w-full bg-slate-950 pb-5 pt-2 sm:pt-3 px-2.5 sm:px-4"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="max-w-7xl mx-auto">
        <div className="relative rounded-2xl overflow-hidden bg-slate-900 border border-white/10 shadow-lg">
          <a
            href={hrefValue}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            onClick={handleSlideClick}
            className="block relative w-full aspect-[16/7] sm:aspect-[21/7] md:aspect-[24/7] min-h-[144px] max-h-[360px] group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
          >
            {!failedImages[activeSlide.id] ? (
              <img
                key={activeSlide.id}
                src={activeSlide.imageUrl}
                alt={activeSlide.title || 'Featured electronics banner'}
                referrerPolicy="no-referrer"
                onError={() =>
                  setFailedImages((prev) => ({
                    ...prev,
                    [activeSlide.id]: true,
                  }))
                }
                className="w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.02]"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex flex-col items-center justify-center gap-2 text-slate-300 px-6 text-center">
                <ImageIcon className="w-8 h-8 text-slate-400" />
                <span className="text-sm font-semibold text-white">
                  {activeSlide.title || 'Curated Electronics Collection'}
                </span>
              </div>
            )}

            {/* Measured bottom contrast scrim when caption text is provided */}
            {hasOverlayText && (
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent pointer-events-none" />
            )}

            {/* Clean caption & directional cue */}
            <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-6 flex items-end justify-between gap-4">
              {hasOverlayText ? (
                <div className="max-w-xl min-w-0">
                  {activeSlide.title?.trim() && (
                    <h2 className="text-sm sm:text-xl md:text-2xl font-bold text-white tracking-tight leading-snug line-clamp-1 [text-wrap:balance]">
                      {activeSlide.title}
                    </h2>
                  )}
                  {activeSlide.subtitle?.trim() && (
                    <p className="text-[11px] sm:text-sm text-slate-200 mt-0.5 line-clamp-1">
                      {activeSlide.subtitle}
                    </p>
                  )}
                </div>
              ) : (
                <span className="sr-only">Open banner destination</span>
              )}

              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg bg-white text-slate-950 text-xs font-semibold shadow-sm whitespace-nowrap shrink-0 group-hover:bg-amber-300 transition-colors">
                <span>{parsedTarget.kind === 'playlist' ? 'Shop List' : 'Explore'}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </a>

        </div>

        {/* Clean Slide Indicators */}
        {slides.length > 1 && (
          <div className="flex items-center justify-center mt-2.5 px-1">
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Banner slides">
              {slides.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === currentIndex}
                  aria-label={`View banner ${idx + 1}: ${slide.title || 'Promotion'}`}
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === currentIndex
                      ? 'w-7 bg-white'
                      : 'w-2 bg-slate-600 hover:bg-slate-400'
                  }`}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
