import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Package,
  RefreshCw,
  Split,
  Truck,
  XCircle,
} from 'lucide-react';
import { formatINR } from '../../utils/currency';
import {
  cancelFulfilmentOrderApi,
  fetchMultiStoreOrders,
} from '../../services/realtimeFulfilmentApi';
import type {
  CustomerOrderGroupRecord,
  FulfilmentOrderRecord,
} from '../../types/realtimeFulfilment';

export const CustomerSplitOrdersSection: React.FC = () => {
  const [orders, setOrders] = useState<FulfilmentOrderRecord[]>([]);
  const [groups, setGroups] = useState<CustomerOrderGroupRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadCustomerOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchMultiStoreOrders({ mode: 'customer' });
      setOrders(res.orders || []);
      setGroups(res.groups || []);
    } catch {
      // ignore if user has not created a split order yet
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCustomerOrders();
  }, [loadCustomerOrders]);

  const handleIndependentCancel = async (order: FulfilmentOrderRecord) => {
    setCancellingId(order.id);
    setFeedback(null);
    try {
      const res = await cancelFulfilmentOrderApi(order.id, 'Cancelled independently by customer');
      setFeedback(
        res.deduplicatedRefund
          ? `Order ${order.customerOrderId} was already cancelled (refund ${formatINR(res.refundAmount)}).`
          : `Cancelled ${order.customerOrderId}. Refund of ${formatINR(res.refundAmount)} initiated independently without affecting sibling deliveries.`
      );
      await loadCustomerOrders();
    } catch (err: any) {
      setFeedback(err?.message || 'Unable to cancel order.');
    } finally {
      setCancellingId(null);
    }
  };

  if (orders.length === 0 && !loading) return null;

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Split className="h-4 w-4 text-emerald-600" />
          <h2 className="text-sm font-bold text-slate-900">
            Multi-Store Split Deliveries ({orders.length})
          </h2>
        </div>
        <button
          type="button"
          onClick={() => void loadCustomerOrders()}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
          {feedback}
        </div>
      )}

      {groups.map((group) => {
        const groupOrders = orders.filter((o) => o.customerGroupId === group.id);
        if (groupOrders.length === 0) return null;
        return (
          <div key={group.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
            {group.totalFulfilmentOrders > 1 && (
              <div className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Your shopping cart has been divided into {group.totalFulfilmentOrders} deliveries. Each delivery has its own Order ID, tracking, rider, and independent cancellation.
              </div>
            )}

            <div className="space-y-2">
              {groupOrders.map((order) => {
                const isCancelled = order.workflowStatus === 'cancelled';
                const isDelivered = order.workflowStatus === 'delivered';
                const canCancel = !isCancelled && !isDelivered;

                return (
                  <div
                    key={order.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-slate-900 text-sm">
                          {order.customerOrderId}
                        </span>
                        <span className="ml-2 font-mono text-[11px] text-slate-500">
                          Track: {order.trackingId}
                        </span>
                      </div>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${
                          isDelivered
                            ? 'bg-emerald-50 text-emerald-700'
                            : isCancelled
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-sky-50 text-sky-700'
                        }`}
                      >
                        {order.workflowStatus.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div className="space-y-1 border-t border-slate-100 pt-2">
                      {order.items.map((it) => (
                        <div key={it.id} className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-slate-800 font-medium">
                            <Package className="h-3.5 w-3.5 text-slate-400" />
                            <span>
                              {it.productName} × {it.quantity}
                            </span>
                          </span>
                          <span className="font-mono text-slate-700 tabular-nums">
                            {formatINR(it.lineTotal)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] text-slate-600">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          ETA ~{order.estimatedDeliveryMins} mins
                        </span>
                        <span>
                          Delivery Fee: <strong>{order.deliveryCharge === 0 ? 'FREE' : formatINR(order.deliveryCharge)}</strong>
                        </span>
                        <span className="font-mono font-bold text-slate-900">
                          Total: {formatINR(order.finalTotal)}
                        </span>
                        {order.assignedFinalRiderName && (
                          <span className="inline-flex items-center gap-1 text-slate-700 font-semibold">
                            <Truck className="h-3 w-3 text-emerald-600" />
                            Rider: {order.assignedFinalRiderName}
                          </span>
                        )}
                        {!isCancelled && !isDelivered && (
                          <span className="font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                            OTP: {order.deliveryOtp}
                          </span>
                        )}
                      </div>

                      {canCancel && (
                        <button
                          type="button"
                          disabled={cancellingId === order.id}
                          onClick={() => void handleIndependentCancel(order)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 whitespace-nowrap"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>{cancellingId === order.id ? 'Cancelling...' : 'Cancel This Delivery'}</span>
                        </button>
                      )}

                      {isCancelled && order.refundAmount > 0 && (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Refunded {formatINR(order.refundAmount)} ({order.refundReferenceId})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
};
