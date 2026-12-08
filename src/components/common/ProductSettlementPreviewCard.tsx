import React, { useMemo } from 'react';
import { StoreChargeSettings } from '../../types';
import { formatINR } from '../../utils/currency';
import {
  calculateUnitSettlement,
  DEFAULT_STORE_CHARGE_SETTINGS,
} from '../../utils/settlementCalculator';
import { Calculator, Tag, ShieldCheck, Info } from 'lucide-react';

interface ProductSettlementPreviewCardProps {
  salePrice: number;
  regularPrice?: number;
  isPromoOrSalePrice?: boolean;
  promoLabel?: string;
  categoryId?: string;
  outletCommissionRate?: number;
  chargeSettings?: StoreChargeSettings;
  compact?: boolean;
}

export const ProductSettlementPreviewCard: React.FC<ProductSettlementPreviewCardProps> = ({
  salePrice,
  regularPrice,
  isPromoOrSalePrice = false,
  promoLabel,
  categoryId,
  outletCommissionRate,
  chargeSettings = DEFAULT_STORE_CHARGE_SETTINGS,
  compact = false,
}) => {
  const breakdown = useMemo(
    () =>
      calculateUnitSettlement({
        salePrice,
        regularPrice,
        isPromoOrSalePrice,
        promoLabel,
        categoryId,
        outletCommissionRate,
        chargeSettings,
      }),
    [
      salePrice,
      regularPrice,
      isPromoOrSalePrice,
      promoLabel,
      categoryId,
      outletCommissionRate,
      chargeSettings,
    ]
  );

  if (breakdown.salePrice <= 0) {
    return (
      <div className="p-3 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500 flex items-center gap-2">
        <Calculator className="w-4 h-4 text-slate-400 shrink-0" />
        <span>
          Enter a selling price to preview Commission ({breakdown.commissionPercent}%), Platform &amp; Handling charges, and your{' '}
          <strong className="text-slate-700">Final Settlement Amount</strong>.
        </span>
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl border-2 border-emerald-200 bg-linear-to-br from-emerald-50/80 via-white to-sky-50/70 ${
        compact ? 'p-3 space-y-2' : 'p-4 space-y-3'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <Calculator className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-extrabold text-slate-900">
              Seller Commission &amp; Final Settlement Breakdown
            </h4>
            <p className="text-[10px] text-slate-500">
              Per-unit store payout preview (Delivery + {chargeSettings.payoutHoldingDays || 7} Days)
            </p>
          </div>
        </div>

        {breakdown.isPromoOrSalePrice && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold">
            <Tag className="w-3 h-3 text-amber-700" />
            <span>{breakdown.promoLabel || 'Promo / Sale Price'} Commission Active</span>
          </span>
        )}
      </div>

      {/* Price & Deductions Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="bg-white rounded-lg p-2 border border-slate-200">
          <span className="text-[10px] font-semibold text-slate-500 block">
            {breakdown.isPromoOrSalePrice ? 'Current Sale Price' : 'Selling Price'}
          </span>
          <span className="font-mono font-black text-slate-900 text-sm">
            {formatINR(breakdown.salePrice)}
          </span>
          {breakdown.isPromoOrSalePrice && breakdown.regularPrice > breakdown.salePrice && (
            <span className="block text-[9px] text-slate-400 line-through font-mono">
              Reg: {formatINR(breakdown.regularPrice)}
            </span>
          )}
        </div>

        <div className="bg-white rounded-lg p-2 border border-rose-200/80">
          <span className="text-[10px] font-semibold text-rose-700 block">
            Commission ({breakdown.commissionPercent}%)
          </span>
          <span className="font-mono font-black text-rose-700 text-sm">
            -{formatINR(breakdown.commissionAmount)}
          </span>
          <span className="block text-[9px] text-slate-500">
            {breakdown.isPromoOrSalePrice ? 'On promo sale price' : 'Category / store rate'}
          </span>
        </div>

        <div className="bg-white rounded-lg p-2 border border-amber-200/80">
          <span className="text-[10px] font-semibold text-amber-800 block">
            Platform + Handling
          </span>
          <span className="font-mono font-black text-amber-800 text-sm">
            -{formatINR(breakdown.platformCharge + breakdown.handlingCharge)}
          </span>
          <span className="block text-[9px] text-slate-500">
            Plat {formatINR(breakdown.platformCharge)} + Hdl {formatINR(breakdown.handlingCharge)}
          </span>
        </div>

        <div className="bg-emerald-600 text-white rounded-lg p-2 border border-emerald-700 shadow-2xs">
          <span className="text-[10px] font-bold text-emerald-100 block">
            Final Settlement
          </span>
          <span className="font-mono font-black text-base text-white">
            {formatINR(breakdown.finalSettlementAmount)}
          </span>
          <span className="block text-[9px] text-emerald-100 font-semibold">
            Net Store Payout / Unit
          </span>
        </div>
      </div>

      {/* Footer note */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-600 pt-1 border-t border-emerald-100">
        <span className="flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>
            Total Deductions: <strong className="font-mono text-slate-900">{formatINR(breakdown.totalDeductions)}</strong>{' '}
            ({Math.round((breakdown.totalDeductions / Math.max(1, breakdown.salePrice)) * 100)}% of sale price)
          </span>
        </span>
        <span className="flex items-center gap-1 text-slate-500">
          <Info className="w-3 h-3 text-sky-600 shrink-0" />
          <span>
            RTO charge ({formatINR(chargeSettings.rtoChargePerOrder)}) applies only if returned
          </span>
        </span>
      </div>
    </div>
  );
};
