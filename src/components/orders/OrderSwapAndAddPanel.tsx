import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Plus,
  Search,
  Lock,
  ShoppingBag,
  Minus,
} from 'lucide-react';
import { Order, OrderItemSwapRequest, Product } from '../../types';
import { formatINR } from '../../utils/currency';
import {
  canCustomerAddItemBeforePack,
  getEffectiveProductPrice,
  getSwapReasonLabel,
} from '../../utils/orderFulfillmentOps';

interface OrderSwapRequestsBannerProps {
  order: Order;
  products: Product[];
  onRespondSwap: (params: {
    orderId: string;
    swapRequestId: string;
    decision: 'accept' | 'reject';
    replacementProductId?: string;
    customerNote?: string;
  }) => { success: boolean; message: string };
}

export const OrderSwapRequestsBanner: React.FC<OrderSwapRequestsBannerProps> = ({
  order,
  products,
  onRespondSwap,
}) => {
  const swapRequests = order.swapRequests || [];
  const [choosingAltForId, setChoosingAltForId] = useState<string | null>(null);
  const [altSearch, setAltSearch] = useState('');
  const [selectedReplacementByReq, setSelectedReplacementByReq] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const canModify = canCustomerAddItemBeforePack(order.orderStatus);

  const candidateProducts = useMemo(() => {
    const q = altSearch.trim().toLowerCase();
    return products
      .filter((p) => {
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
      .slice(0, 8);
  }, [products, altSearch]);

  if (swapRequests.length === 0) return null;

  const pending = swapRequests.filter((r) => r.status === 'pending_customer');
  const resolved = swapRequests.filter((r) => r.status !== 'pending_customer');

  const handleAction = (
    req: OrderItemSwapRequest,
    decision: 'accept' | 'reject',
    overrideProductId?: string
  ) => {
    const res = onRespondSwap({
      orderId: order.id,
      swapRequestId: req.id,
      decision,
      replacementProductId:
        decision === 'accept'
          ? overrideProductId || selectedReplacementByReq[req.id] || req.suggestedProductId
          : undefined,
    });
    setFeedback({ type: res.success ? 'success' : 'error', text: res.message });
    if (res.success) {
      setChoosingAltForId(null);
      setAltSearch('');
    }
  };

  return (
    <div className="space-y-3">
      {feedback && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {pending.map((req) => {
        const chosenId = selectedReplacementByReq[req.id] || req.suggestedProductId || '';
        const chosenProd = chosenId ? products.find((p) => p.id === chosenId) : undefined;
        const chosenPrice = chosenProd ? getEffectiveProductPrice(chosenProd) : undefined;
        const priceDiff =
          chosenPrice !== undefined
            ? Math.round((chosenPrice - req.originalUnitPrice) * req.affectedQuantity * 100) / 100
            : undefined;
        const isChoosingAlt = choosingAltForId === req.id;
        const shortRefundValue =
          Math.round(req.affectedQuantity * req.originalUnitPrice * 100) / 100;

        return (
          <div
            key={req.id}
            className="bg-amber-50 border-2 border-amber-300 rounded-xl p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0">
                  <ArrowLeftRight className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-xs font-extrabold text-amber-950 uppercase tracking-wide">
                    Store Swap Request — Action Required
                  </p>
                  <p className="text-[11px] text-amber-900">
                    Reason: <strong>{getSwapReasonLabel(req.reason)}</strong> · Affected Qty:{' '}
                    <strong>{req.affectedQuantity}</strong>
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-amber-200/80 text-amber-950">
                {req.id}
              </span>
            </div>

            <div className="bg-white rounded-lg border border-amber-200 p-3 flex items-center gap-3">
              {req.originalImage && (
                <img
                  src={req.originalImage}
                  alt={req.originalProductName}
                  className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0"
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase text-rose-700">
                  Unable to fulfill ({getSwapReasonLabel(req.reason)})
                </p>
                <p className="text-xs font-bold text-slate-900 truncate">
                  {req.affectedQuantity}× {req.originalProductName}
                </p>
                <p className="text-[11px] text-slate-500 font-mono">
                  {formatINR(req.originalUnitPrice)} each · Total {formatINR(shortRefundValue)}
                </p>
              </div>
            </div>

            {req.storeNote && (
              <p className="text-[11px] text-amber-950 bg-amber-100/70 rounded-lg px-3 py-2 border border-amber-200/80">
                <strong>Store Note:</strong> {req.storeNote}
              </p>
            )}

            {/* Selected or Suggested Replacement */}
            {chosenProd ? (
              <div className="bg-emerald-50/80 rounded-lg border border-emerald-200 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase text-emerald-800">
                    {chosenProd.id === req.suggestedProductId
                      ? 'Store Suggested Replacement'
                      : 'Your Selected Replacement'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setChoosingAltForId(isChoosingAlt ? null : req.id)}
                    className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                  >
                    {isChoosingAlt ? 'Hide List' : 'Choose Different Item'}
                  </button>
                </div>
                <div className="flex items-center gap-3">
                  {chosenProd.images?.[0] && (
                    <img
                      src={chosenProd.images[0]}
                      alt={chosenProd.name}
                      className="w-11 h-11 rounded-lg object-cover border border-emerald-200 shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {req.affectedQuantity}× {chosenProd.name}
                    </p>
                    <p className="text-[11px] font-mono text-slate-600">
                      {formatINR(chosenPrice || 0)} each
                      {priceDiff !== undefined && priceDiff !== 0 && (
                        <span
                          className={`ml-2 font-bold ${
                            priceDiff > 0 ? 'text-amber-800' : 'text-emerald-700'
                          }`}
                        >
                          {priceDiff > 0
                            ? `(+${formatINR(priceDiff)} extra)`
                            : `(${formatINR(Math.abs(priceDiff))} refund diff)`}
                        </span>
                      )}
                      {priceDiff === 0 && (
                        <span className="ml-2 font-bold text-emerald-700">(Same price)</span>
                      )}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-lg border border-dashed border-amber-300 p-3 flex items-center justify-between gap-2">
                <span className="text-xs text-slate-700">
                  No replacement selected yet. Choose an alternative product or reject for a refund.
                </span>
                <button
                  type="button"
                  onClick={() => setChoosingAltForId(isChoosingAlt ? null : req.id)}
                  className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer shrink-0"
                >
                  Pick Item
                </button>
              </div>
            )}

            {/* Inline alternative picker */}
            {isChoosingAlt && (
              <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={altSearch}
                    onChange={(e) => setAltSearch(e.target.value)}
                    placeholder="Search in-stock replacement product..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div className="max-h-44 overflow-y-auto divide-y divide-slate-100">
                  {candidateProducts.length === 0 ? (
                    <p className="text-[11px] text-slate-500 py-3 text-center">
                      No matching in-stock items found.
                    </p>
                  ) : (
                    candidateProducts.map((p) => {
                      const price = getEffectiveProductPrice(p);
                      const isSel = chosenId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSelectedReplacementByReq((prev) => ({ ...prev, [req.id]: p.id }));
                            setChoosingAltForId(null);
                          }}
                          className={`w-full text-left py-2 px-2 flex items-center gap-2.5 hover:bg-slate-50 transition cursor-pointer ${
                            isSel ? 'bg-emerald-50' : ''
                          }`}
                        >
                          {p.images?.[0] && (
                            <img
                              src={p.images[0]}
                              alt={p.name}
                              className="w-9 h-9 rounded object-cover border border-slate-200 shrink-0"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-900 truncate">{p.name}</p>
                            <p className="text-[10px] text-slate-500 font-mono">
                              {p.brand} · {formatINR(price)}
                            </p>
                          </div>
                          <span className="text-[10px] font-bold text-blue-700 shrink-0">
                            {isSel ? 'Selected' : 'Select'}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Action buttons */}
            {canModify ? (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={!chosenProd}
                  onClick={() => handleAction(req, 'accept', chosenProd?.id)}
                  className={`flex-1 min-w-[160px] py-2 px-3 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
                    chosenProd
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                      : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Accept Swap</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAction(req, 'reject')}
                  className="flex-1 min-w-[170px] py-2 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Reject &amp; Refund {formatINR(shortRefundValue)}</span>
                </button>
              </div>
            ) : (
              <p className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                <span>Order already packed — swap actions are locked.</span>
              </p>
            )}
          </div>
        );
      })}

      {/* Resolved Swap / Short Summary */}
      {resolved.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-slate-500" />
            <span>Item Swap &amp; Short Updates ({resolved.length})</span>
          </p>
          <div className="space-y-1.5">
            {resolved.map((req) => (
              <div
                key={req.id}
                className="text-[11px] rounded-lg px-2.5 py-2 border flex items-start justify-between gap-2 bg-slate-50 border-slate-200"
              >
                <div className="min-w-0">
                  {req.status === 'accepted' ? (
                    <p className="text-slate-800">
                      <span className="font-bold text-emerald-700">SWAPPED:</span>{' '}
                      {req.affectedQuantity}× {req.originalProductName} →{' '}
                      <strong>{req.chosenProductName}</strong>
                      {req.refundAmount && req.refundAmount > 0 && (
                        <span className="text-emerald-700 font-semibold">
                          {' '}
                          (Diff {formatINR(req.refundAmount)} refunded)
                        </span>
                      )}
                    </p>
                  ) : (
                    <p className="text-slate-800">
                      <span className="font-bold text-rose-700">MARKED SHORT &amp; REFUNDED:</span>{' '}
                      {req.affectedQuantity}× {req.originalProductName} ({getSwapReasonLabel(req.reason)}) —{' '}
                      <strong>{formatINR(req.refundAmount || 0)}</strong>{' '}
                      {req.refundStatus === 'cod_adjusted' ? 'adjusted from COD' : 'refunded'}
                      {req.refundReference ? ` (${req.refundReference})` : ''}
                    </p>
                  )}
                </div>
                <span className="text-[10px] font-mono text-slate-400 shrink-0">{req.id}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

interface AddExtraItemBeforePackPanelProps {
  order: Order;
  products: Product[];
  onAddExtraItem: (params: {
    orderId: string;
    productId: string;
    quantity: number;
  }) => { success: boolean; message: string };
}

export const AddExtraItemBeforePackPanel: React.FC<AddExtraItemBeforePackPanelProps> = ({
  order,
  products,
  onAddExtraItem,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const canAdd = canCustomerAddItemBeforePack(order.orderStatus);

  const matchingProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => {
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
      .slice(0, 12);
  }, [products, search]);

  if (!canAdd) {
    return (
      <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-500">
        <Lock className="w-3 h-3 shrink-0" />
        <span>Order packed — adding extra items closed</span>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="w-full py-2 px-3 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>{isOpen ? 'Close Extra Item Picker' : 'Add Extra Item Before Packing'}</span>
      </button>

      {feedback && (
        <div
          className={`px-3 py-2 rounded-lg border text-[11px] font-semibold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[10px] underline cursor-pointer shrink-0"
          >
            OK
          </button>
        </div>
      )}

      {isOpen && (
        <div className="p-3 rounded-xl bg-slate-50 border border-indigo-200 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5 text-indigo-600" />
              <span>Add items while order is still being prepared</span>
            </span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search product name, brand, or SKU..."
              className="w-full pl-8 pr-3 py-2 text-xs rounded-lg bg-white border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="max-h-60 overflow-y-auto divide-y divide-slate-200/70 bg-white rounded-lg border border-slate-200">
            {matchingProducts.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-6">
                No matching in-stock items found.
              </p>
            ) : (
              matchingProducts.map((p) => {
                const price = getEffectiveProductPrice(p);
                const avail = Math.max(1, (p.stock?.onHand ?? 0) - (p.stock?.reserved ?? 0));
                const qty = qtyMap[p.id] || 1;

                return (
                  <div key={p.id} className="p-2.5 flex items-center gap-2.5">
                    {p.images?.[0] && (
                      <img
                        src={p.images[0]}
                        alt={p.name}
                        className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-900 truncate">{p.name}</p>
                      <p className="text-[10px] text-slate-500 font-mono">
                        {formatINR(price)} · Stock: {avail}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50">
                        <button
                          type="button"
                          onClick={() =>
                            setQtyMap((prev) => ({
                              ...prev,
                              [p.id]: Math.max(1, (prev[p.id] || 1) - 1),
                            }))
                          }
                          className="p-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-1.5 text-[11px] font-mono font-bold text-slate-800">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setQtyMap((prev) => ({
                              ...prev,
                              [p.id]: Math.min(avail, (prev[p.id] || 1) + 1),
                            }))
                          }
                          className="p-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const res = onAddExtraItem({
                            orderId: order.id,
                            productId: p.id,
                            quantity: qty,
                          });
                          setFeedback({
                            type: res.success ? 'success' : 'error',
                            text: res.message,
                          });
                          if (res.success) {
                            setQtyMap((prev) => ({ ...prev, [p.id]: 1 }));
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer transition"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
