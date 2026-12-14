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
      <div className="bg-white border border-amber-200 rounded-xl p-3.5 text-slate-900 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
            <Flame className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-xs text-slate-900">
                High Order Volume Surge Protection
              </span>
              <span className="font-mono font-semibold text-xs px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 tabular-nums">
                {formattedTimer}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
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
      className="bg-white text-slate-900 border-b border-rose-200 relative z-30"
    >
      <div className="max-w-7xl mx-auto px-4 py-2.5 sm:py-3 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-center sm:text-left">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 shrink-0">
            <Flame className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 justify-center sm:justify-start flex-wrap text-xs">
              <span className="font-semibold text-rose-700">
                High Volume Surge Protection
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="font-semibold text-slate-900">
                Orders Temporarily Paused
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-snug mt-0.5 line-clamp-2 sm:line-clamp-1">
              {settings.surgeCustomMessage ||
                'We are currently facing high order volume right now. Please check back in some time.'}{' '}
              <span className="text-slate-500">
                ({pendingPackCount} orders currently in warehouse packing queue)
              </span>
            </p>
          </div>
        </div>

        {/* Live Countdown Clock Badge */}
        <div className="flex items-center gap-2 shrink-0 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
          <Clock className="w-3.5 h-3.5 text-rose-600" />
          <span className="text-[11px] font-medium text-slate-500">
            Resuming In:
          </span>
          <span className="font-mono font-semibold text-sm text-slate-900 tabular-nums">
            {formattedTimer}
          </span>
        </div>
      </div>
    </aside>
  );
};
