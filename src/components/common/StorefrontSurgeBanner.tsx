import React, { useState, useEffect } from 'react';
import { useStore } from '../../context/StoreContext';
import { AlertTriangle, Clock, Flame, ShieldAlert, Sparkles } from 'lucide-react';

interface StorefrontSurgeBannerProps {
  compact?: boolean;
}

export const StorefrontSurgeBanner: React.FC<StorefrontSurgeBannerProps> = ({
  compact = false,
}) => {
  const { isSurgeThrottleActive, surgeRemainingSeconds, pendingPackCount, settings } = useStore();

  const [timeLeft, setTimeLeft] = useState(surgeRemainingSeconds);

  useEffect(() => {
    setTimeLeft(surgeRemainingSeconds);
  }, [surgeRemainingSeconds]);

  useEffect(() => {
    if (!isSurgeThrottleActive || timeLeft <= 0) return;
    const interval = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [isSurgeThrottleActive, timeLeft]);

  if (!isSurgeThrottleActive) return null;

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const formattedTimer = `${minutes.toString().padStart(2, '0')}:${seconds
    .toString()
    .padStart(2, '0')}`;

  if (compact) {
    return (
      <div className="bg-amber-500/15 border border-amber-500/30 rounded-2xl p-3.5 text-amber-900 flex items-center justify-between gap-3 animate-in fade-in">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Flame className="w-4 h-4 animate-bounce" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-xs text-amber-950 uppercase tracking-wider">
                High Order Volume Surge Protection
              </span>
              <span className="font-mono font-black text-xs px-2 py-0.5 rounded-full bg-amber-600 text-white shadow-xs">
                {formattedTimer}
              </span>
            </div>
            <p className="text-[11px] text-amber-800 leading-snug mt-0.5">
              {settings.surgeCustomMessage ||
                'We are facing high order volume right now. Please check back in some time.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <aside
      aria-label="High Order Volume Surge Notice"
      className="bg-gradient-to-r from-amber-600 via-rose-600 to-red-600 text-white shadow-lg border-b border-red-700/40 relative z-30 animate-in slide-in-from-top-2 duration-200"
    >
      <div className="max-w-7xl mx-auto px-4 py-2.5 sm:py-3 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-center sm:text-left">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="p-1.5 rounded-xl bg-white/20 backdrop-blur-xs text-white shrink-0 animate-pulse">
            <Flame className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 justify-center sm:justify-start flex-wrap">
              <span className="text-[11px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-white text-rose-700 shadow-xs">
                High Volume Surge Protection
              </span>
              <span className="text-xs font-extrabold text-white">
                Orders Temporarily Paused
              </span>
            </div>
            <p className="text-xs text-amber-100 font-medium leading-snug mt-0.5 line-clamp-2 sm:line-clamp-1">
              {settings.surgeCustomMessage ||
                'We are currently facing high order volume right now. Please check back in some time.'}{' '}
              <span className="text-white/80 font-normal">
                ({pendingPackCount} orders currently in warehouse packing queue)
              </span>
            </p>
          </div>
        </div>

        {/* Live Countdown Clock Badge */}
        <div className="flex items-center gap-2 shrink-0 bg-black/25 backdrop-blur-xs px-3.5 py-1.5 rounded-full border border-white/20 shadow-inner">
          <Clock className="w-3.5 h-3.5 text-amber-300 animate-spin-slow" />
          <span className="text-[11px] font-bold text-amber-200 uppercase tracking-wider">
            Resuming In:
          </span>
          <span className="font-mono font-black text-sm text-white tracking-widest">
            {formattedTimer}
          </span>
        </div>
      </div>
    </aside>
  );
};
