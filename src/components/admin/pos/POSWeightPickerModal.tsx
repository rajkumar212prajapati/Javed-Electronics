import React, { useState } from 'react';
import { Product } from '../../../types';
import { formatUnitPrice, formatWeightQty } from '../../../utils/productVisibility';
import { formatINR } from '../../../utils/currency';
import { Scale, X } from 'lucide-react';

interface POSWeightPickerModalProps {
  product: Product | null;
  availableStock?: number;
  onConfirm: (product: Product, quantity: number) => void;
  onClose: () => void;
}

const PRESETS_KG = [
  { label: '100 g', qty: 0.1 },
  { label: '250 g', qty: 0.25 },
  { label: '500 g', qty: 0.5 },
  { label: '750 g', qty: 0.75 },
  { label: '1 kg', qty: 1 },
  { label: '2 kg', qty: 2 },
];

const PRESETS_LTR = [
  { label: '250 ml', qty: 0.25 },
  { label: '500 ml', qty: 0.5 },
  { label: '1 ltr', qty: 1 },
  { label: '2 ltr', qty: 2 },
  { label: '5 ltr', qty: 5 },
];

export const POSWeightPickerModal: React.FC<POSWeightPickerModalProps> = ({
  product,
  availableStock,
  onConfirm,
  onClose,
}) => {
  const [customQty, setCustomQty] = useState('0.5');

  if (!product) return null;

  const unit = product.saleUnit || 'kg';
  const unitPrice = product.dealPrice || product.regularPrice;
  const parsedQty = Number(customQty);
  const isValid = Number.isFinite(parsedQty) && parsedQty > 0;
  const computedTotal = isValid ? Math.round(parsedQty * unitPrice * 100) / 100 : 0;

  const presets = unit === 'ltr' ? PRESETS_LTR : unit === 'kg' ? PRESETS_KG : [
    { label: `1 ${unit}`, qty: 1 },
    { label: `2 ${unit}`, qty: 2 },
    { label: `5 ${unit}`, qty: 5 },
    { label: `10 ${unit}`, qty: 10 },
  ];

  return (
    <div className="fixed inset-0 z-[10002] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
              <Scale className="w-5 h-5 text-emerald-600" />
              Enter Weight / Quantity
            </h3>
            <p className="text-xs font-semibold text-slate-600 mt-0.5">{product.name}</p>
            <p className="text-[11px] font-mono text-slate-500">
              Rate: {formatUnitPrice(unitPrice, unit)}
              {typeof availableStock === 'number' && ` • Stock: ${formatWeightQty(availableStock, unit)}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {presets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => setCustomQty(String(preset.qty))}
              className={`min-h-[42px] rounded-xl border text-xs font-bold cursor-pointer transition-all ${
                Number(customQty) === preset.qty
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-600'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            Custom Quantity ({unit})
          </label>
          <input
            type="number"
            step="0.001"
            min="0.001"
            value={customQty}
            onChange={(e) => setCustomQty(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-base font-mono font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
            autoFocus
          />
        </div>

        <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
          <span className="text-xs font-bold text-slate-600">
            Line Total ({isValid ? formatWeightQty(parsedQty, unit) : '—'})
          </span>
          <span className="text-lg font-black text-emerald-700 font-mono">
            {formatINR(computedTotal)}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!isValid}
            onClick={() => {
              if (!isValid) return;
              onConfirm(product, parsedQty);
              onClose();
            }}
            className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black cursor-pointer"
          >
            Add to Bill
          </button>
        </div>
      </div>
    </div>
  );
};
