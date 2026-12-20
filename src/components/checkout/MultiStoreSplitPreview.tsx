import React, { useEffect, useState } from 'react';
import { AlertTriangle, Clock, Package, RefreshCw, Split, Store, Truck } from 'lucide-react';
import { formatINR } from '../../utils/currency';
import { previewMultiStoreAllocation } from '../../services/realtimeFulfilmentApi';
import type {
  MultiStoreAllocationPreviewResult,
  MultiStoreCartItemInput,
} from '../../types/realtimeFulfilment';

interface MultiStoreSplitPreviewProps {
  items: MultiStoreCartItemInput[];
  deliveryPincode: string;
  onPreviewLoaded?: (preview: MultiStoreAllocationPreviewResult | null) => void;
}

export const MultiStoreSplitPreview: React.FC<MultiStoreSplitPreviewProps> = ({
  items,
  deliveryPincode,
  onPreviewLoaded,
}) => {
  const [preview, setPreview] = useState<MultiStoreAllocationPreviewResult | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!items || items.length === 0) {
      setPreview(null);
      onPreviewLoaded?.(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    void previewMultiStoreAllocation({
      items,
      deliveryPincode: deliveryPincode || '401209',
    })
      .then((res) => {
        if (cancelled) return;
        setPreview(res.preview);
        onPreviewLoaded?.(res.preview);
      })
      .catch(() => {
        if (!cancelled) {
          setPreview(null);
          onPreviewLoaded?.(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [items, deliveryPincode, onPreviewLoaded]);

  if (loading && !preview) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 flex items-center gap-2">
        <RefreshCw className="h-3.5 w-3.5 animate-spin text-slate-500" />
        <span>Checking nearby store availability & delivery split...</span>
      </div>
    );
  }

  if (!preview) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3 text-xs">
      {/* Exact Customer Split Notification */}
      {preview.isSplitOrder ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-950 space-y-1">
          <div className="flex items-center gap-2 font-bold text-xs">
            <Split className="h-4 w-4 text-amber-700 shrink-0" />
            <span>
              Your shopping cart has been divided into {preview.totalCustomerOrders} deliveries.
            </span>
          </div>
          <p className="text-[11px] text-amber-900 leading-relaxed">
            Your items are available at different nearby stores, so we have arranged separate deliveries.
          </p>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 text-slate-700">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Store className="h-3.5 w-3.5 text-emerald-600" />
            <span>
              {preview.totalSourceStores > 1
                ? `Combined into 1 delivery (${preview.totalSourceStores} nearby stores)`
                : 'Single-store express fulfilment'}
            </span>
          </span>
          {preview.plannedOrders[0] && (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 tabular-nums">
              <Clock className="h-3 w-3" />
              ~{preview.plannedOrders[0].estimatedDeliveryMins} mins
            </span>
          )}
        </div>
      )}

      {/* Unallocated / Insufficient Stock Alert */}
      {preview.unallocatedItems.length > 0 && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 p-2.5 text-rose-900 space-y-1">
          <div className="flex items-center gap-1.5 font-bold">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span>Insufficient Inventory Nearby</span>
          </div>
          {preview.unallocatedItems.map((u) => (
            <p key={u.productId} className="text-[11px]">
              {u.productName}: requested {u.requestedQuantity}, available {u.availableQuantity} ({u.reason})
            </p>
          ))}
        </div>
      )}

      {/* Planned Customer Delivery Breakdown */}
      <div className="space-y-2">
        {preview.plannedOrders.map((plan) => (
          <div
            key={plan.sequenceNumber}
            className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-slate-900">
                <Truck className="h-3.5 w-3.5 text-slate-600" />
                <span>
                  Delivery #{plan.sequenceNumber}
                  {plan.strategy === 'store_to_store_relay'
                    ? ' (Store-to-Store Relay)'
                    : plan.strategy === 'direct_collection'
                      ? ' (Direct 2-Store Pickup)'
                      : ' (Direct Store)'}
                </span>
              </div>
              <span className="font-mono font-semibold text-slate-700 tabular-nums">
                ETA ~{plan.estimatedDeliveryMins} min
              </span>
            </div>

            <div className="text-[11px] text-slate-600 space-y-1">
              {plan.sourceStores.map((bucket) => (
                <div key={bucket.storeId} className="flex items-start justify-between gap-2">
                  <span className="inline-flex items-center gap-1 min-w-0">
                    <Package className="h-3 w-3 text-slate-400 shrink-0 mt-0.5" />
                    <span className="truncate">
                      {bucket.items.map((it) => `${it.productName} ×${it.quantity}`).join(', ')}
                    </span>
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 pt-1.5 text-[11px]">
              <span className="text-slate-500">
                Delivery Fee: <strong className="text-slate-800">{plan.deliveryCharge === 0 ? 'FREE' : formatINR(plan.deliveryCharge)}</strong>
              </span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {formatINR(plan.totalPayable)}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
