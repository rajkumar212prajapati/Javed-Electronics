import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  CheckCircle2,
  MapPin,
  Package,
  RefreshCw,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { useRealtimeFulfilment } from '../../context/RealtimeFulfilmentContext';
import { AudioNotificationService } from '../../services/AudioNotificationService';
import {
  acceptRelayTaskApi,
  confirmFinalDeliveryApi,
  confirmFinalRiderPickupApi,
  fetchMultiStoreOrders,
  fetchRelayTasksApi,
  relayRiderCollectPackageApi,
  reportRelayFailureApi,
  verifyConsolidationHandoverApi,
} from '../../services/realtimeFulfilmentApi';
import type { FulfilmentOrderRecord, RelayTaskRecord } from '../../types/realtimeFulfilment';

export const RelayRiderDashboard: React.FC<{ riderId?: string; riderName?: string }> = ({
  riderId,
  riderName,
}) => {
  const { currentUser } = useStore();
  const { lastOrderUpdateAt, refreshPending } = useRealtimeFulfilment();

  const activeRiderId = riderId || currentUser.id;
  const activeRiderName = riderName || currentUser.name;

  const [subTab, setSubTab] = useState<'relay' | 'final_delivery'>('relay');
  const [relayTasks, setRelayTasks] = useState<RelayTaskRecord[]>([]);
  const [finalOrders, setFinalOrders] = useState<FulfilmentOrderRecord[]>([]);
  const [scanInputs, setScanInputs] = useState<Record<string, string>>({});
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [failureInputs, setFailureInputs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [relaysRes, finalRes] = await Promise.all([
        fetchRelayTasksApi(),
        fetchMultiStoreOrders({ mode: 'final_rider' }),
      ]);
      setRelayTasks(relaysRes.relayTasks || []);
      setFinalOrders(finalRes.orders || []);
    } catch {
      // ignore initial load failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, lastOrderUpdateAt]);

  const handleAcceptRelay = async (task: RelayTaskRecord) => {
    setBusyId(task.id);
    setFeedback(null);
    try {
      await acceptRelayTaskApi(task.id, { riderId: activeRiderId, riderName: activeRiderName });
      await AudioNotificationService.playPackerScanFeedback('scan_success');
      setFeedback({ type: 'success', text: `Accepted relay task ${task.id} for order ${task.customerOrderId}.` });
      await loadData();
      await refreshPending();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to accept relay task.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleScanCollectPackage = async (task: RelayTaskRecord) => {
    const code = (scanInputs[task.id] || '').trim();
    if (!code) return;
    setBusyId(task.id);
    setFeedback(null);
    try {
      const res = await relayRiderCollectPackageApi(task.id, code);
      await AudioNotificationService.playPackerScanFeedback('scan_success');
      setScanInputs((prev) => ({ ...prev, [task.id]: '' }));
      setFeedback({
        type: 'success',
        text: `Package ${res.packageRecord.packageBarcode} collected (${res.relayTask.collectedPackageIds.length}/${res.relayTask.expectedPackageCount}).`,
      });
      await loadData();
    } catch (err: any) {
      await AudioNotificationService.playPackerScanFeedback('wrong_product');
      setFeedback({ type: 'error', text: err?.message || 'Package scan rejected.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleReportRelayFailure = async (task: RelayTaskRecord) => {
    const reason = (failureInputs[task.id] || '').trim() || 'Source store package unavailable';
    setBusyId(task.id);
    setFeedback(null);
    try {
      await reportRelayFailureApi(task.id, reason);
      setFailureInputs((prev) => ({ ...prev, [task.id]: '' }));
      setFeedback({
        type: 'error',
        text: `Reported collection failure for ${task.id}. Urgent reassignment alert sent.`,
      });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Failed to report relay issue.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyConsolidation = async (task: RelayTaskRecord) => {
    const raw = (scanInputs[`verify-${task.id}`] || '').trim();
    const barcodes = raw
      ? raw.split(',').map((s) => s.trim()).filter(Boolean)
      : task.collectedPackageIds;
    setBusyId(task.id);
    setFeedback(null);
    try {
      const res = await verifyConsolidationHandoverApi(task.id, {
        scannedPackageBarcodes: barcodes,
      });
      await AudioNotificationService.playPackerScanFeedback('scan_success');
      setFeedback({
        type: 'success',
        text: `Consolidation verified at ${task.consolidationStoreName}. Final delivery rider ${res.order.assignedFinalRiderName} alerted.`,
      });
      await loadData();
      await refreshPending();
    } catch (err: any) {
      await AudioNotificationService.playPackerScanFeedback('quantity_mismatch');
      setFeedback({ type: 'error', text: err?.message || 'Consolidation handover incomplete.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleFinalRiderPickup = async (order: FulfilmentOrderRecord) => {
    const raw = (scanInputs[`pickup-${order.id}`] || '').trim();
    const barcodes = raw
      ? raw.split(',').map((s) => s.trim()).filter(Boolean)
      : order.packages.map((p) => p.packageBarcode);
    setBusyId(order.id);
    setFeedback(null);
    try {
      await confirmFinalRiderPickupApi(order.id, barcodes);
      await AudioNotificationService.playPackerScanFeedback('scan_success');
      setFeedback({
        type: 'success',
        text: `Pickup confirmed for ${order.customerOrderId}. Audio alert stopped & order is Out for Delivery.`,
      });
      await loadData();
      await refreshPending();
    } catch (err: any) {
      await AudioNotificationService.playPackerScanFeedback('wrong_product');
      setFeedback({ type: 'error', text: err?.message || 'Incomplete pickup blocked.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleFinalDeliver = async (order: FulfilmentOrderRecord) => {
    const otp = (otpInputs[order.id] || '').trim();
    setBusyId(order.id);
    setFeedback(null);
    try {
      await confirmFinalDeliveryApi(order.id, otp);
      await AudioNotificationService.playPackerScanFeedback('scan_success');
      setFeedback({ type: 'success', text: `Order ${order.customerOrderId} delivered & verified.` });
      await loadData();
    } catch (err: any) {
      await AudioNotificationService.playPackerScanFeedback('wrong_product');
      setFeedback({ type: 'error', text: err?.message || 'Delivery blocked.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200 gap-1">
          <button
            type="button"
            onClick={() => setSubTab('relay')}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
              subTab === 'relay' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Store-to-Store Relay ({relayTasks.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('final_delivery')}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
              subTab === 'final_delivery' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Final Delivery Pickups ({finalOrders.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="p-4 space-y-3">
        {feedback && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* TAB A: RELAY RIDER WORKFLOW */}
        {subTab === 'relay' && (
          <div className="space-y-3">
            {relayTasks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                No active store-to-store relay tasks right now.
              </div>
            ) : (
              relayTasks.map((task) => {
                const isBusy = busyId === task.id;
                return (
                  <div key={task.id} className="rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-slate-900 text-sm">{task.id}</span>
                        <span className="ml-2 text-slate-500">Order: {task.customerOrderId}</span>
                      </div>
                      <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-bold uppercase text-indigo-800">
                        {task.status.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Source Stores (Max 2)</span>
                        <span className="font-semibold text-slate-800">{task.sourceStoreNames.join(' → ')}</span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Consolidation Hub</span>
                        <span className="font-semibold text-slate-800">{task.consolidationStoreName}</span>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Packages Collected</span>
                        <span className="font-bold tabular-nums text-slate-900">
                          {task.collectedPackageIds.length} / {task.expectedPackageCount}
                        </span>
                      </div>
                    </div>

                    {task.failureReason && (
                      <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800 font-medium">
                        Failure Logged: {task.failureReason}
                      </div>
                    )}

                    {/* Action Controls by Relay Status */}
                    {['available', 'assigned', 'failed'].includes(task.status) && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleAcceptRelay(task)}
                        className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        {isBusy ? 'Accepting...' : 'Accept Relay Task'}
                      </button>
                    )}

                    {['collecting_store_1', 'collecting_store_2'].includes(task.status) && (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={scanInputs[task.id] || ''}
                            onChange={(e) => setScanInputs((p) => ({ ...p, [task.id]: e.target.value }))}
                            placeholder="Scan source store package barcode (PKG-...)"
                            className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleScanCollectPackage(task)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 whitespace-nowrap"
                          >
                            <Barcode className="h-3.5 w-3.5" />
                            <span>Scan Collect</span>
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={failureInputs[task.id] || ''}
                            onChange={(e) => setFailureInputs((p) => ({ ...p, [task.id]: e.target.value }))}
                            placeholder="Collection failure reason (if unable to pick up)"
                            className="flex-1 min-w-[200px] rounded-lg border border-rose-200 px-3 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleReportRelayFailure(task)}
                            className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap"
                          >
                            Report Collection Issue
                          </button>
                        </div>
                      </div>
                    )}

                    {['en_route_consolidation', 'handed_over_pending_verify'].includes(task.status) && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={scanInputs[`verify-${task.id}`] || task.collectedPackageIds.join(', ')}
                          onChange={(e) => setScanInputs((p) => ({ ...p, [`verify-${task.id}`]: e.target.value }))}
                          placeholder="Comma-separated package IDs at consolidation counter"
                          className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleVerifyConsolidation(task)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700 whitespace-nowrap"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>Verify Consolidation Handover</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB B: FINAL DELIVERY RIDER WORKFLOW (ONLY CUSTOMER-READY ORDERS) */}
        {subTab === 'final_delivery' && (
          <div className="space-y-3">
            {finalOrders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                No consolidated customer-ready orders awaiting final rider pickup.
              </div>
            ) : (
              finalOrders.map((order) => {
                const isBusy = busyId === order.id;
                const pkgCodes = order.packages.map((p) => p.packageBarcode).join(', ');
                return (
                  <div key={order.id} className="rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-sm text-slate-900">
                          {order.customerOrderId}
                        </span>
                        <span className="ml-2 text-slate-600 font-medium">{order.customerName}</span>
                      </div>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-bold uppercase ${
                          order.workflowStatus === 'delivered'
                            ? 'bg-emerald-50 text-emerald-700'
                            : order.workflowStatus === 'out_for_delivery'
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-sky-50 text-sky-800'
                        }`}
                      >
                        {order.workflowStatus.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5">
                      <div className="flex items-start gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-slate-500 mt-0.5 shrink-0" />
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">Pickup Counter</span>
                          <span className="font-semibold text-slate-800">
                            {order.consolidationStoreName || order.sourceStoreNames.join(', ')}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-start gap-1.5">
                        <Truck className="h-3.5 w-3.5 text-slate-500 mt-0.5 shrink-0" />
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">Customer Area</span>
                          <span className="font-semibold text-slate-800">
                            {order.deliveryArea} ({order.deliveryPincode})
                          </span>
                        </div>
                      </div>
                      <div className="flex items-start gap-1.5">
                        <Package className="h-3.5 w-3.5 text-slate-500 mt-0.5 shrink-0" />
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">
                            Required Packages ({order.packages.length})
                          </span>
                          <span className="font-mono text-[11px] text-slate-700 break-all">{pkgCodes}</span>
                        </div>
                      </div>
                    </div>

                    {order.workflowStatus === 'rider_pickup_ready' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={scanInputs[`pickup-${order.id}`] ?? pkgCodes}
                          onChange={(e) => setScanInputs((p) => ({ ...p, [`pickup-${order.id}`]: e.target.value }))}
                          placeholder="Scan all consolidated package barcodes"
                          className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleFinalRiderPickup(order)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 whitespace-nowrap"
                        >
                          <Barcode className="h-3.5 w-3.5" />
                          <span>Confirm Pickup & Start Delivery</span>
                        </button>
                      </div>
                    )}

                    {order.workflowStatus === 'out_for_delivery' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          maxLength={6}
                          value={otpInputs[order.id] || ''}
                          onChange={(e) => setOtpInputs((p) => ({ ...p, [order.id]: e.target.value }))}
                          placeholder="Enter 4-digit customer delivery OTP"
                          className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleFinalDeliver(order)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 whitespace-nowrap"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Verify OTP & Mark Delivered</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};
