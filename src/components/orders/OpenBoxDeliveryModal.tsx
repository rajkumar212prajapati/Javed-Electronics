import React from 'react';
import { X, ShieldCheck, Package, KeyRound, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { OPEN_BOX_TERMS } from '../../utils/openBoxDelivery';

interface OpenBoxDeliveryModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderId?: string;
  itemCount?: number;
}

export const OpenBoxDeliveryModal: React.FC<OpenBoxDeliveryModalProps> = ({
  isOpen,
  onClose,
  orderId,
  itemCount,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-60 bg-white w-screen h-screen flex flex-col overflow-y-auto animate-in fade-in duration-200">
      <div
        className="bg-white w-full max-w-2xl mx-auto flex-1 flex flex-col text-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Visual Banner */}
        <div className="relative bg-linear-to-b from-sky-50/80 via-white to-white p-5 pb-3 border-b border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 transition cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-start justify-between gap-3 pr-8">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-fuchsia-50 text-fuchsia-700 border border-fuchsia-200 text-[10px] font-extrabold uppercase tracking-wider">
                <Package className="w-3 h-3 text-fuchsia-600" />
                {OPEN_BOX_TERMS.badgeTitle}
              </span>
              <h3 className="text-lg font-black text-slate-900 tracking-tight leading-snug">
                {OPEN_BOX_TERMS.headline}
              </h3>
              {orderId && (
                <p className="text-[11px] text-slate-500 font-mono">
                  Order #{orderId} {itemCount ? `• ${itemCount} Item(s)` : ''}
                </p>
              )}
            </div>

            {/* Shield & Delivery Box Graphic Icon */}
            <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col items-center justify-center shrink-0 shadow-xs relative">
              <div className="w-7 h-7 rounded-lg bg-emerald-500 text-white flex items-center justify-center shadow-xs -mt-1">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="w-8 h-3.5 bg-amber-500 rounded-xs mt-1 border-t border-amber-600/30"></div>
            </div>
          </div>
        </div>

        {/* 3 Step Timeline */}
        <div className="p-5 space-y-4">
          <div className="relative space-y-4 pl-2">
            {/* Step 1 */}
            <div className="flex items-start gap-3">
              <div className="w-7 h-7 rounded-full bg-slate-800 text-white font-extrabold text-xs flex items-center justify-center shrink-0 shadow-xs z-10">
                1
              </div>
              <div className="flex-1 min-w-0 bg-slate-50 p-3 rounded-2xl border border-slate-100">
                <h4 className="text-xs font-bold text-slate-900">
                  {OPEN_BOX_TERMS.steps[0].title}
                </h4>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                  {OPEN_BOX_TERMS.steps[0].description}
                </p>
              </div>
            </div>

            {/* Step 2 */}
            <div className="flex items-start gap-3">
              <div className="w-7 h-7 rounded-full bg-slate-800 text-white font-extrabold text-xs flex items-center justify-center shrink-0 shadow-xs z-10">
                2
              </div>
              <div className="flex-1 min-w-0 bg-slate-50 p-3 rounded-2xl border border-slate-100">
                <h4 className="text-xs font-bold text-slate-900">
                  {OPEN_BOX_TERMS.steps[1].title}
                </h4>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                  {OPEN_BOX_TERMS.steps[1].description}
                </p>
              </div>
            </div>

            {/* Step 3 */}
            <div className="flex items-start gap-3">
              <div className="w-7 h-7 rounded-full bg-slate-800 text-white font-extrabold text-xs flex items-center justify-center shrink-0 shadow-xs z-10">
                3
              </div>
              <div className="flex-1 min-w-0 bg-emerald-50/80 p-3 rounded-2xl border border-emerald-200">
                <h4 className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{OPEN_BOX_TERMS.steps[2].title}</span>
                </h4>
                <p className="text-[11px] text-emerald-800 mt-0.5 leading-relaxed">
                  {OPEN_BOX_TERMS.steps[2].description}
                </p>
              </div>
            </div>
          </div>

          {/* Important Terms & Conditions Box (Matching Screenshot) */}
          <div className="bg-amber-50/80 border border-amber-200/90 rounded-2xl p-3.5 space-y-2 text-xs">
            <div className="flex items-start gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-800 shrink-0 mt-1.5"></span>
              <p className="text-[11px] text-slate-700 leading-relaxed font-medium">
                {OPEN_BOX_TERMS.disclaimers[0]}
              </p>
            </div>
            <div className="flex items-start gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-800 shrink-0 mt-1.5"></span>
              <p className="text-[11px] text-slate-700 leading-relaxed font-medium">
                {OPEN_BOX_TERMS.disclaimers[1]}
              </p>
            </div>
          </div>

          {/* CTA Action Button */}
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3 px-4 rounded-2xl bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white font-black text-sm tracking-wide shadow-md transition cursor-pointer text-center"
          >
            Okay, Got it
          </button>
        </div>
      </div>
    </div>
  );
};
