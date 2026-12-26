import React, { useMemo, useState } from 'react';
import {
  X,
  ArrowLeftRight,
  Search,
  AlertTriangle,
  Send,
  XCircle,
  Check,
} from 'lucide-react';
import { OrderSwapReason, Product } from '../../types';
import { WmsPicklistItem } from '../../types/wms';
import { formatINR } from '../../utils/currency';
import { getEffectiveProductPrice } from '../../utils/orderFulfillmentOps';

interface WmsSwapItemModalProps {
  orderId: string;
  picklistId: string;
  picklistItem: WmsPicklistItem;
  originalUnitPrice: number;
  maxQty: number;
  products: Product[];
  actorName?: string;
  onClose: () => void;
  onRequestSwap: (params: {
    orderId: string;
    picklistId?: string;
    originalProductId: string;
    affectedQuantity: number;
    reason: OrderSwapReason;
    suggestedProductId?: string;
    storeNote?: string;
    requestedBy?: string;
  }) => { success: boolean; message: string };
  onMarkShortRefund: (params: {
    orderId: string;
    originalProductId: string;
    affectedQuantity: number;
    reason: OrderSwapReason;
    note?: string;
    actorName?: string;
  }) => { success: boolean; message: string };
}

export const WmsSwapItemModal: React.FC<WmsSwapItemModalProps> = ({
  orderId,
  picklistId,
  picklistItem,
  originalUnitPrice,
  maxQty,
  products,
  actorName,
  onClose,
  onRequestSwap,
  onMarkShortRefund,
}) => {
  const safeMax = Math.max(1, maxQty);
  const [reason, setReason] = useState<OrderSwapReason>('short_qty');
  const [affectedQty, setAffectedQty] = useState<number>(safeMax);
  const [search, setSearch] = useState('');
  const [suggestedProductId, setSuggestedProductId] = useState<string>('');
  const [storeNote, setStoreNote] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const candidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => {
        if (p.id === picklistItem.productId) return false;
        if (p.status === 'draft') return false;
        const avail = Math.max(0, (p.stock?.onHand ?? 0) - (p.stock?.reserved ?? 0));
        if (avail <= 0) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q)
        );
      })
      .slice(0, 10);
  }, [products, picklistItem.productId, search]);

  const selectedProduct = suggestedProductId
    ? products.find((p) => p.id === suggestedProductId)
    : undefined;
  const selectedPrice = selectedProduct ? getEffectiveProductPrice(selectedProduct) : undefined;
  const refundEstimate = Math.round(affectedQty * originalUnitPrice * 100) / 100;

  const handleSendSwap = () => {
    const res = onRequestSwap({
      orderId,
      picklistId,
      originalProductId: picklistItem.productId,
      affectedQuantity: affectedQty,
      reason,
      suggestedProductId: suggestedProductId || undefined,
      storeNote: storeNote.trim() || undefined,
      requestedBy: actorName,
    });
    if (!res.success) {
      setErrorMsg(res.message);
      return;
    }
    onClose();
  };

  const handleDirectShort = () => {
    const res = onMarkShortRefund({
      orderId,
      originalProductId: picklistItem.productId,
      affectedQuantity: affectedQty,
      reason,
      note: storeNote.trim() || undefined,
      actorName,
    });
    if (!res.success) {
      setErrorMsg(res.message);
      return;
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold truncate">Product Swap / Mark Short</h3>
              <p className="text-[11px] text-slate-300 font-mono truncate">
                Order #{orderId} · Picklist {picklistId}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {errorMsg && (
            <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
              {errorMsg}
            </div>
          )}

          {/* Affected item */}
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <p className="text-[10px] font-bold uppercase text-slate-500">Affected SKU</p>
            <p className="text-sm font-bold text-slate-900">{picklistItem.productName}</p>
            <p className="text-xs font-mono text-slate-600">
              SKU: {picklistItem.sku} · Bin: {picklistItem.sourceBinCode} · {formatINR(originalUnitPrice)}/unit
            </p>
          </div>

          {/* Reason + Qty */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">Issue Reason</label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setReason('short_qty')}
                  className={`py-2 px-2.5 rounded-lg border text-xs font-bold cursor-pointer transition ${
                    reason === 'short_qty'
                      ? 'bg-amber-50 border-amber-400 text-amber-900'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Short Qty
                </button>
                <button
                  type="button"
                  onClick={() => setReason('damaged')}
                  className={`py-2 px-2.5 rounded-lg border text-xs font-bold cursor-pointer transition ${
                    reason === 'damaged'
                      ? 'bg-rose-50 border-rose-400 text-rose-900'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Damaged
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">
                Affected Qty (max {safeMax})
              </label>
              <input
                type="number"
                min={1}
                max={safeMax}
                value={affectedQty}
                onChange={(e) =>
                  setAffectedQty(Math.min(safeMax, Math.max(1, Number(e.target.value) || 1)))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono font-bold focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          {/* Suggested Replacement Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-700">
                Suggest Replacement Item (optional)
              </label>
              {selectedProduct && (
                <button
                  type="button"
                  onClick={() => setSuggestedProductId('')}
                  className="text-[11px] font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search in-stock replacement by name, brand, or SKU..."
                className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
              {candidates.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-4">
                  No matching replacement items in stock.
                </p>
              ) : (
                candidates.map((p) => {
                  const price = getEffectiveProductPrice(p);
                  const diff = Math.round((price - originalUnitPrice) * affectedQty * 100) / 100;
                  const isSelected = p.id === suggestedProductId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSuggestedProductId(isSelected ? '' : p.id)}
                      className={`w-full text-left px-3 py-2 flex items-center gap-2.5 hover:bg-slate-50 transition cursor-pointer ${
                        isSelected ? 'bg-emerald-50' : ''
                      }`}
                    >
                      {p.images?.[0] && (
                        <img
                          src={p.images[0]}
                          alt={p.name}
                          className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900 truncate">{p.name}</p>
                        <p className="text-[10px] font-mono text-slate-500">
                          {p.sku} · {formatINR(price)}
                          {diff !== 0 && (
                            <span
                              className={`ml-1.5 font-bold ${
                                diff > 0 ? 'text-amber-700' : 'text-emerald-700'
                              }`}
                            >
                              {diff > 0 ? `+${formatINR(diff)}` : `-${formatINR(Math.abs(diff))}`}
                            </span>
                          )}
                        </p>
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-emerald-600 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>

            {selectedProduct && selectedPrice !== undefined && (
              <p className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                Selected: <strong>{selectedProduct.name}</strong> ({formatINR(selectedPrice)}/unit)
              </p>
            )}
          </div>

          {/* Note */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700 block">Note for Customer (optional)</label>
            <textarea
              rows={2}
              value={storeNote}
              onChange={(e) => setStoreNote(e.target.value)}
              placeholder="e.g. Box arrived damaged during inspection; suggesting similar model..."
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
            />
          </div>

          <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              If customer rejects the swap on the Order Tracking page,{' '}
              <strong>{affectedQty} unit(s)</strong> will be marked short and{' '}
              <strong>{formatINR(refundEstimate)}</strong> will be refunded / adjusted automatically.
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={handleSendSwap}
            className="flex-1 py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Request Customer Swap</span>
          </button>
          <button
            type="button"
            onClick={handleDirectShort}
            className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
          >
            <XCircle className="w-3.5 h-3.5" />
            <span>Mark Short &amp; Refund {formatINR(refundEstimate)}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
