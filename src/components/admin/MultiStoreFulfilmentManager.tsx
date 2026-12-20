import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  BarChart3,
  CheckCircle2,
  Package,
  RefreshCw,
  Save,
  Settings,
  ShieldAlert,
  Split,
  Store,
  XCircle,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import { formatINR } from '../../utils/currency';
import {
  acceptStoreFulfilmentOrder,
  approveFinanceRefundApi,
  cancelFulfilmentOrderApi,
  confirmCounterHandoverApi,
  evaluateSlaEscalationsNowApi,
  fetchMultiStoreAnalyticsApi,
  fetchMultiStoreOrders,
  fetchMultiStoreSettings,
  fetchOrderAuditEventsApi,
  fetchRelayTasksApi,
  fetchSlaEscalationEventsApi,
  fetchSlaEscalationRulesApi,
  fetchStoresAndInventory,
  updateMultiStoreSettings,
  updateSlaEscalationRuleApi,
  upsertStoreInventoryApi,
  verifyConsolidationHandoverApi,
} from '../../services/realtimeFulfilmentApi';
import type {
  FulfilmentOrderRecord,
  MultiStoreAnalyticsReport,
  MultiStoreFulfilmentSettings,
  RelayTaskRecord,
  StoreNodeConfig,
  StoreProductInventoryRecord,
} from '../../types/realtimeFulfilment';

export const MultiStoreFulfilmentManager: React.FC = () => {
  const { currentUser } = useStore();
  const { confirmAction } = useActionConfirmation();

  const [tab, setTab] = useState<'tower' | 'settings' | 'analytics' | 'audit_sla'>('tower');
  const [settings, setSettings] = useState<MultiStoreFulfilmentSettings | null>(null);
  const [stores, setStores] = useState<StoreNodeConfig[]>([]);
  const [inventory, setInventory] = useState<StoreProductInventoryRecord[]>([]);
  const [orders, setOrders] = useState<FulfilmentOrderRecord[]>([]);
  const [relayTasks, setRelayTasks] = useState<RelayTaskRecord[]>([]);
  const [report, setReport] = useState<MultiStoreAnalyticsReport | null>(null);
  const [selectedStoreFilter, setSelectedStoreFilter] = useState('all');
  const [analyticsFilters, setAnalyticsFilters] = useState({
    from: '',
    to: '',
    storeId: 'all',
    city: 'all',
    deliveryMode: 'all',
    orderType: 'all',
    strategy: 'all',
  });
  const [auditEvents, setAuditEvents] = useState<Array<Record<string, unknown>>>([]);
  const [slaRules, setSlaRules] = useState<
    Array<{
      id: string;
      eventCode: string;
      label: string;
      thresholdMinutes: number;
      escalateToRoles: string[];
      audioAlertEnabled: boolean;
      isActive: boolean;
      updatedBy: string;
      updatedAt: string;
    }>
  >([]);
  const [slaEvents, setSlaEvents] = useState<
    Array<{
      id: string;
      eventCode: string;
      fulfilmentOrderId?: string;
      storeId?: string;
      severity: 'medium' | 'high' | 'critical';
      summary: string;
      escalatedToRoles: string[];
      status: string;
      createdAt: string;
    }>
  >([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, invRes, ordersRes, relaysRes, analyticsRes, rulesRes, excRes, auditRes] = await Promise.all([
        fetchMultiStoreSettings(),
        fetchStoresAndInventory(),
        fetchMultiStoreOrders({ storeId: selectedStoreFilter === 'all' ? undefined : selectedStoreFilter }),
        fetchRelayTasksApi(),
        fetchMultiStoreAnalyticsApi(analyticsFilters),
        fetchSlaEscalationRulesApi().catch(() => ({ ok: true, rules: [] })),
        fetchSlaEscalationEventsApi().catch(() => ({ ok: true, events: [] })),
        fetchOrderAuditEventsApi({ limit: 80 }).catch(() => ({ ok: true, events: [] })),
      ]);
      setSettings(settingsRes.settings);
      setStores(invRes.stores || []);
      setInventory(invRes.inventory || []);
      setOrders(ordersRes.orders || []);
      setRelayTasks(relaysRes.relayTasks || []);
      setReport(analyticsRes.report);
      setSlaRules(rulesRes.rules || []);
      setSlaEvents(excRes.events || []);
      setAuditEvents(auditRes.events || []);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Unable to load multi-store control tower.' });
    } finally {
      setLoading(false);
    }
  }, [selectedStoreFilter, analyticsFilters]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveSettings = () => {
    if (!settings) return;
    void confirmAction({
      action: 'update multi-store splitting and relay fulfilment settings',
      module: 'settings_config',
      onConfirm: async () => {
        setSaving(true);
        setFeedback(null);
        try {
          const res = await updateMultiStoreSettings(settings);
          setSettings(res.settings);
          setFeedback({
            type: 'success',
            text: 'Multi-store settings saved (max 2 source stores per order server-enforced).',
          });
        } catch (err: any) {
          setFeedback({ type: 'error', text: err?.message || 'Failed to save multi-store settings.' });
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const handleUpdateStock = (row: StoreProductInventoryRecord, nextOnHand: number) => {
    void confirmAction({
      action: `update ${row.productName} stock at ${row.storeId} to ${nextOnHand}`,
      module: 'inventory',
      targetId: `${row.storeId}:${row.productId}`,
      onConfirm: async () => {
        try {
          await upsertStoreInventoryApi({
            storeId: row.storeId,
            productId: row.productId,
            sku: row.sku,
            barcode: row.barcode,
            productName: row.productName,
            unitPrice: row.unitPrice,
            gstRate: row.gstRate,
            onHand: Math.max(0, nextOnHand),
          });
          setFeedback({ type: 'success', text: `Updated stock for ${row.productName} at ${row.storeId}.` });
          await loadAll();
        } catch (err: any) {
          setFeedback({ type: 'error', text: err?.message || 'Stock update failed.' });
        }
      },
    });
  };

  const handleStoreAccept = (order: FulfilmentOrderRecord, storeId: string) => {
    void confirmAction({
      action: `accept order ${order.customerOrderId} for store ${storeId} and assign packer`,
      module: 'order_management',
      targetId: order.id,
      onConfirm: async () => {
        try {
          await acceptStoreFulfilmentOrder(order.id, {
            storeId,
            packerId: currentUser.id,
            packerName: currentUser.name,
            priority: 'high',
          });
          setFeedback({ type: 'success', text: `Accepted ${order.customerOrderId} at ${storeId} and alerted packer.` });
          await loadAll();
        } catch (err: any) {
          setFeedback({ type: 'error', text: err?.message || 'Failed to accept order.' });
        }
      },
    });
  };

  const handleCounterHandover = (order: FulfilmentOrderRecord, storeId: string, refuse = false) => {
    void confirmAction({
      action: refuse
        ? `refuse counter handover for ${order.customerOrderId} (${storeId})`
        : `confirm counter handover for ${order.customerOrderId} (${storeId})`,
      module: 'order_management',
      targetId: order.id,
      onConfirm: async () => {
        try {
          const res = await confirmCounterHandoverApi(order.id, {
            storeId,
            refuse,
            refusalReason: refuse ? 'Damaged seal — re-packing required' : undefined,
          });
          setFeedback({
            type: 'success',
            text: refuse
              ? `Refused handover for ${order.customerOrderId}. Packer re-alerted.`
              : res.relayTask
                ? `Counter handover confirmed. Relay task ${res.relayTask.id} dispatched.`
                : `Counter handover confirmed. Final rider pickup alert sent.`,
          });
          await loadAll();
        } catch (err: any) {
          setFeedback({ type: 'error', text: err?.message || 'Counter handover failed.' });
        }
      },
    });
  };

  const handleConsolidationVerify = (task: RelayTaskRecord) => {
    const order = orders.find((o) => o.id === task.fulfilmentOrderId);
    const barcodes = order ? order.packages.map((p) => p.packageBarcode) : task.collectedPackageIds;
    void confirmAction({
      action: `verify all ${barcodes.length} consolidated packages for relay task ${task.id}`,
      module: 'delivery_dispatch',
      targetId: task.id,
      onConfirm: async () => {
        try {
          await verifyConsolidationHandoverApi(task.id, { scannedPackageBarcodes: barcodes });
          setFeedback({
            type: 'success',
            text: `All packages verified at ${task.consolidationStoreName}. Final delivery rider notified.`,
          });
          await loadAll();
        } catch (err: any) {
          setFeedback({ type: 'error', text: err?.message || 'Incomplete consolidation blocked.' });
        }
      },
    });
  };

  const handleCancelSplitOrder = (order: FulfilmentOrderRecord) => {
    void confirmAction({
      action: `cancel fulfilment order ${order.customerOrderId} and refund ${formatINR(order.finalTotal)}`,
      module: 'order_management',
      targetId: order.id,
      onConfirm: async () => {
        try {
          const res = await cancelFulfilmentOrderApi(order.id, 'Cancelled from Multi-Store Control Tower');
          setFeedback({
            type: 'success',
            text: `Cancelled ${order.customerOrderId}. Refund ${formatINR(res.refundAmount)} queued for Finance approval.`,
          });
          await loadAll();
        } catch (err: any) {
          setFeedback({ type: 'error', text: err?.message || 'Cancellation failed.' });
        }
      },
    });
  };

  const handleFinanceApproveRefund = (order: FulfilmentOrderRecord) => {
    void confirmAction({
      action: `approve Finance refund for ${order.customerOrderId} (${formatINR(order.finalTotal)})`,
      module: 'finance_accounting',
      targetId: order.id,
      onConfirm: async () => {
        try {
          await approveFinanceRefundApi(order.id, 'Approved by Finance from Control Tower');
          setFeedback({ type: 'success', text: `Finance refund approved for ${order.customerOrderId}.` });
          await loadAll();
        } catch (err: any) {
          setFeedback({ type: 'error', text: err?.message || 'Finance refund approval failed (Finance role required).' });
        }
      },
    });
  };

  const handleUpdateSlaThreshold = (ruleId: string, label: string, nextMinutes: number) => {
    void confirmAction({
      action: `update SLA threshold for "${label}" to ${nextMinutes} minutes`,
      module: 'settings_config',
      targetId: ruleId,
      onConfirm: async () => {
        await updateSlaEscalationRuleApi(ruleId, { thresholdMinutes: nextMinutes });
        setFeedback({ type: 'success', text: `Updated SLA threshold for ${label} to ${nextMinutes} min.` });
        await loadAll();
      },
    });
  };

  const handleEvaluateSlaNow = async () => {
    try {
      const res = await evaluateSlaEscalationsNowApi();
      setFeedback({ type: 'success', text: `SLA scan complete: ${res.raisedCount} new escalation(s) raised.` });
      await loadAll();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'SLA evaluation failed.' });
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Multi-Store Order Splitting & Relay Fulfilment
          </h2>
          <p className="text-xs text-slate-500">
            Hard 2-store allocation cap, store-to-store relay dispatch, consolidation verification & analytics
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 gap-1">
            <button
              type="button"
              onClick={() => setTab('tower')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                tab === 'tower' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Split className="h-3.5 w-3.5" />
              <span>Control Tower ({orders.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('settings')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                tab === 'settings' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Rules & Inventory</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('analytics')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                tab === 'analytics' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Analytics</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('audit_sla')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                tab === 'audit_sla' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>Audit &amp; SLA ({slaEvents.length})</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="rounded-xl border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* TAB 1: LIVE SPLIT ORDERS & RELAY CONTROL TOWER */}
      {tab === 'tower' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <Store className="h-4 w-4 text-slate-500" />
              <select
                value={selectedStoreFilter}
                onChange={(e) => setSelectedStoreFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
              >
                <option value="all">All Serviceable Stores</option>
                {stores.map((s) => (
                  <option key={s.storeId} value={s.storeId}>
                    {s.storeName} ({s.storeId})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-3">
            {orders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                No multi-store fulfilment orders created yet. Checkout on the storefront to watch real-time splitting, audio alerts, packing, and relay dispatch.
              </div>
            ) : (
              orders.map((order) => {
                const relay = order.relayTaskId
                  ? relayTasks.find((t) => t.id === order.relayTaskId)
                  : undefined;

                return (
                  <div
                    key={order.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-sm text-slate-900">
                          {order.customerOrderId}
                        </span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          {order.strategy.replace(/_/g, ' ')}
                        </span>
                        <span className="rounded bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-800 uppercase">
                          {order.workflowStatus.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                          {formatINR(order.finalTotal)}
                        </span>
                        {!['delivered', 'cancelled', 'refund_pending', 'refunded'].includes(order.workflowStatus) && (
                          <button
                            type="button"
                            onClick={() => handleCancelSplitOrder(order)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                          >
                            <XCircle className="h-3 w-3" />
                            Cancel Order
                          </button>
                        )}
                        {['cancelled', 'refund_pending'].includes(order.workflowStatus) && (
                          <button
                            type="button"
                            onClick={() => handleFinanceApproveRefund(order)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Finance Approve Refund
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">Customer</span>
                        <p className="font-semibold text-slate-900">{order.customerName}</p>
                        <p className="text-slate-500">
                          {order.deliveryArea} ({order.deliveryPincode}) · OTP: <strong className="font-mono text-slate-800">{order.deliveryOtp}</strong>
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Source Stores ({order.sourceStoreIds.length}/2 Max)
                        </span>
                        <p className="font-semibold text-slate-900">{order.sourceStoreNames.join(' + ')}</p>
                        {order.consolidationStoreName && (
                          <p className="text-indigo-700 font-medium">
                            Consolidation Hub: {order.consolidationStoreName}
                          </p>
                        )}
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-slate-400 block">
                          Traceable Packages ({order.packages.length})
                        </span>
                        {order.packages.length === 0 ? (
                          <p className="text-slate-500">Awaiting packer seal</p>
                        ) : (
                          <div className="space-y-0.5">
                            {order.packages.map((p) => (
                              <p key={p.id} className="font-mono text-[11px] text-slate-700">
                                {p.packageBarcode} · {p.status.replace(/_/g, ' ')}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Per-Store Workflow Actions */}
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      {order.sourceStoreIds.map((sid) => {
                        const pkg = order.packages.find((p) => p.sourceStoreId === sid);
                        const storeName =
                          stores.find((s) => s.storeId === sid)?.storeName || sid;
                        return (
                          <div
                            key={sid}
                            className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5"
                          >
                            <Package className="h-3.5 w-3.5 text-slate-500" />
                            <span className="font-semibold text-slate-800">{storeName}:</span>
                            {order.workflowStatus === 'placed' && (
                              <button
                                type="button"
                                onClick={() => handleStoreAccept(order, sid)}
                                className="rounded bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                              >
                                Accept & Assign Packer
                              </button>
                            )}
                            {pkg && pkg.status === 'at_source_counter' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleCounterHandover(order, sid, false)}
                                  className="rounded bg-sky-600 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-sky-700"
                                >
                                  Confirm Counter Handover
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCounterHandover(order, sid, true)}
                                  className="rounded border border-rose-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                                >
                                  Refuse
                                </button>
                              </>
                            )}
                          </div>
                        );
                      })}

                      {relay && ['en_route_consolidation', 'handed_over_pending_verify'].includes(relay.status) && (
                        <button
                          type="button"
                          onClick={() => handleConsolidationVerify(relay)}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verify Consolidation Hub Handover ({relay.id})
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MULTI-STORE SETTINGS & STORE INVENTORY MATRIX */}
      {tab === 'settings' && settings && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="h-4 w-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900">Multi-Store Splitting & Relay Rules</h3>
              </div>
              <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-900">
                <ShieldAlert className="h-3.5 w-3.5" />
                Hard Server Limit: Max 2 Source Stores / Order
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Max Source Stores Per Fulfilment</label>
                <select
                  value={settings.maxStoresPerFulfilment}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      maxStoresPerFulfilment: Number(e.target.value) === 1 ? 1 : 2,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
                >
                  <option value={2}>2 Stores (Maximum Allowed)</option>
                  <option value={1}>1 Store (Strict Single-Store Split)</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Default 2-Store Strategy</label>
                <select
                  value={settings.defaultStrategy}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      defaultStrategy: e.target.value as 'direct_collection' | 'store_to_store_relay',
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
                >
                  <option value="store_to_store_relay">Strategy B — Store-to-Store Relay</option>
                  <option value="direct_collection">Strategy A — Direct Multi-Store Collection</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Default Consolidation Store</label>
                <select
                  value={settings.consolidationStoreId}
                  onChange={(e) => setSettings({ ...settings, consolidationStoreId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
                >
                  {stores.map((s) => (
                    <option key={s.storeId} value={s.storeId}>
                      {s.storeName} ({s.storeId})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Relay Distance Limit (km)</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={settings.relayDistanceLimitKm}
                  onChange={(e) =>
                    setSettings({ ...settings, relayDistanceLimitKm: Number(e.target.value) || 8 })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Max Relay Wait Time (mins)</label>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={settings.maxRelayWaitMinutes}
                  onChange={(e) =>
                    setSettings({ ...settings, maxRelayWaitMinutes: Number(e.target.value) || 20 })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Inventory Allocation Priority</label>
                <select
                  value={settings.inventoryAllocationPriority}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      inventoryAllocationPriority: e.target.value as MultiStoreFulfilmentSettings['inventoryAllocationPriority'],
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"
                >
                  <option value="distance_then_stock">Nearest Distance, Then Highest Stock</option>
                  <option value="highest_stock">Highest Available Stock First</option>
                  <option value="store_priority">Admin Store Priority Rank</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Base Delivery Charge (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={settings.baseDeliveryCharge}
                  onChange={(e) =>
                    setSettings({ ...settings, baseDeliveryCharge: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Relay Surcharge (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={settings.relaySurcharge}
                  onChange={(e) =>
                    setSettings({ ...settings, relaySurcharge: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Free Delivery Threshold (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={settings.freeDeliveryThreshold}
                  onChange={(e) =>
                    setSettings({ ...settings, freeDeliveryThreshold: Number(e.target.value) || 0 })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-2 text-xs font-semibold text-slate-800">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.autoOrderSplittingEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, autoOrderSplittingEnabled: e.target.checked })
                  }
                  className="accent-emerald-600"
                />
                <span>Automatic Order Splitting</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.relayFulfilmentEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, relayFulfilmentEnabled: e.target.checked })
                  }
                  className="accent-emerald-600"
                />
                <span>Enable Store-to-Store Relay</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.directCollectionEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, directCollectionEnabled: e.target.checked })
                  }
                  className="accent-emerald-600"
                />
                <span>Enable Direct 2-Store Collection</span>
              </label>
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveSettings}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>{saving ? 'Saving...' : 'Save Multi-Store Configuration'}</span>
              </button>
            </div>
          </div>

          {/* Store Sellable Stock Matrix */}
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 text-xs font-bold text-slate-800">
              Live Store-Level Sellable Stock (On-Hand vs Reserved)
            </div>
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/70 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200 sticky top-0">
                  <tr>
                    <th className="px-3.5 py-2">Store</th>
                    <th className="px-3.5 py-2">Product</th>
                    <th className="px-3.5 py-2">SKU / Barcode</th>
                    <th className="px-3.5 py-2 text-right">On Hand</th>
                    <th className="px-3.5 py-2 text-right">Reserved</th>
                    <th className="px-3.5 py-2 text-right">Sellable</th>
                    <th className="px-3.5 py-2 text-right">Quick Adjust</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inventory.slice(0, 60).map((row) => {
                    const sellable = Math.max(0, row.onHand - row.reserved);
                    return (
                      <tr key={`${row.storeId}-${row.productId}`} className="hover:bg-slate-50/70">
                        <td className="px-3.5 py-2 font-mono font-semibold text-slate-700">{row.storeId}</td>
                        <td className="px-3.5 py-2 font-medium text-slate-900">{row.productName}</td>
                        <td className="px-3.5 py-2 font-mono text-[11px] text-slate-500">
                          {row.sku} / {row.barcode}
                        </td>
                        <td className="px-3.5 py-2 text-right font-mono tabular-nums">{row.onHand}</td>
                        <td className="px-3.5 py-2 text-right font-mono tabular-nums text-amber-700">{row.reserved}</td>
                        <td className="px-3.5 py-2 text-right font-mono font-bold tabular-nums text-emerald-700">
                          {sellable}
                        </td>
                        <td className="px-3.5 py-2 text-right space-x-1 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleUpdateStock(row, row.onHand + 5)}
                            className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-semibold hover:bg-slate-100"
                          >
                            +5
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateStock(row, 0)}
                            className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                          >
                            Zero
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: MULTI-STORE ANALYTICS & REPORTS (15 KPIs + FILTERS + STORE PERFORMANCE) */}
      {tab === 'analytics' && report && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
            <input
              type="date"
              value={analyticsFilters.from}
              onChange={(e) => setAnalyticsFilters((p) => ({ ...p, from: e.target.value }))}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              aria-label="From date"
            />
            <input
              type="date"
              value={analyticsFilters.to}
              onChange={(e) => setAnalyticsFilters((p) => ({ ...p, to: e.target.value }))}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
              aria-label="To date"
            />
            <select
              value={analyticsFilters.storeId}
              onChange={(e) => setAnalyticsFilters((p) => ({ ...p, storeId: e.target.value }))}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
            >
              <option value="all">All Stores</option>
              {stores.map((s) => (
                <option key={s.storeId} value={s.storeId}>{s.storeName}</option>
              ))}
            </select>
            <select
              value={analyticsFilters.orderType}
              onChange={(e) => setAnalyticsFilters((p) => ({ ...p, orderType: e.target.value }))}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
            >
              <option value="all">All Order Types</option>
              <option value="single">Single-Store</option>
              <option value="split">Split / Multi-Store</option>
            </select>
            <select
              value={analyticsFilters.strategy}
              onChange={(e) => setAnalyticsFilters((p) => ({ ...p, strategy: e.target.value }))}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
            >
              <option value="all">All Strategies</option>
              <option value="single_store">Single Store</option>
              <option value="store_to_store_relay">Store-to-Store Relay</option>
              <option value="direct_collection">Direct Collection</option>
            </select>
            <button
              type="button"
              onClick={() =>
                setAnalyticsFilters({
                  from: '',
                  to: '',
                  storeId: 'all',
                  city: 'all',
                  deliveryMode: 'all',
                  orderType: 'all',
                  strategy: 'all',
                })
              }
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
            >
              Reset Filters
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {[
              { label: 'Total Split Cart Groups', value: report.totalSplitOrderGroups },
              { label: 'Single-Store Orders', value: report.singleStoreOrders },
              { label: 'Two-Store Combined Orders', value: report.twoStoreOrders },
              { label: 'Store-to-Store Relay Orders', value: report.relayOrders },
              { label: 'Direct 2-Store Orders', value: report.directCollectionOrders },
              { label: 'Customer Orders Generated', value: report.customerFacingOrdersGenerated },
              { label: 'Avg Relay Time', value: `${report.averageRelayTimeMins} min` },
              { label: 'Total Store Transfer Cost', value: formatINR(report.totalStoreTransferCost) },
              { label: 'Avg Rider Collection Time', value: `${report.averageRiderCollectionTimeMins} min` },
              { label: 'Avg Delivery Cost / Order', value: formatINR(report.averageDeliveryCostPerOrder) },
              { label: 'Split Cancellation Rate', value: `${report.splitOrderCancellationRatePercent}%` },
              { label: 'Inventory Allocation Failures', value: report.inventoryAllocationFailures },
              { label: 'Fulfilment Accuracy', value: `${report.orderFulfilmentAccuracyPercent}%` },
              { label: 'Total Packer Barcode Scans', value: report.totalBarcodeScans },
              { label: 'Wrong-Product Scans Blocked', value: report.wrongProductScansBlocked },
            ].map((kpi) => (
              <div key={kpi.label} className="rounded-xl border border-slate-200 bg-white p-4">
                <span className="text-[11px] font-semibold text-slate-500 block">{kpi.label}</span>
                <span className="mt-1.5 block text-xl font-bold tabular-nums text-slate-900">
                  {kpi.value}
                </span>
              </div>
            ))}
          </div>

          {Array.isArray(report.storeWisePerformance) && report.storeWisePerformance.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 text-xs font-bold text-slate-800">
                Store-Wise Fulfilment Performance
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/70 text-[11px] uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-3.5 py-2">Store</th>
                      <th className="px-3.5 py-2 text-right">Orders</th>
                      <th className="px-3.5 py-2 text-right">Delivered</th>
                      <th className="px-3.5 py-2 text-right">Cancelled</th>
                      <th className="px-3.5 py-2 text-right">Avg Acceptance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.storeWisePerformance.map((st) => (
                      <tr key={st.storeId}>
                        <td className="px-3.5 py-2 font-semibold text-slate-900">{st.storeName} ({st.storeId})</td>
                        <td className="px-3.5 py-2 text-right font-mono">{st.totalOrders}</td>
                        <td className="px-3.5 py-2 text-right font-mono text-emerald-700">{st.deliveredOrders}</td>
                        <td className="px-3.5 py-2 text-right font-mono text-rose-700">{st.cancelledOrders}</td>
                        <td className="px-3.5 py-2 text-right font-mono font-bold">{st.avgAcceptanceMins} min</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: IMMUTABLE AUDIT LOGS & SLA ESCALATIONS */}
      {tab === 'audit_sla' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">Configurable SLA Escalation Rules</h3>
              <button
                type="button"
                onClick={() => void handleEvaluateSlaNow()}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
              >
                Evaluate Active SLA Breaches Now
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
              {slaRules.map((rule) => (
                <div key={rule.id} className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-slate-900">{rule.label}</div>
                    <div className="text-[11px] text-slate-500">
                      Escalate to: {rule.escalateToRoles.join(', ')} · Audio: {rule.audioAlertEnabled ? 'ON' : 'OFF'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono font-bold text-slate-900">{rule.thresholdMinutes}m</span>
                    <button
                      type="button"
                      onClick={() => handleUpdateSlaThreshold(rule.id, rule.label, Math.max(1, rule.thresholdMinutes - 1))}
                      className="rounded border border-slate-300 px-2 py-0.5 font-bold hover:bg-slate-100"
                    >
                      -1m
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateSlaThreshold(rule.id, rule.label, rule.thresholdMinutes + 1)}
                      className="rounded border border-slate-300 px-2 py-0.5 font-bold hover:bg-slate-100"
                    >
                      +1m
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 text-xs font-bold text-slate-800">
              Active SLA Exception Events ({slaEvents.length})
            </div>
            <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto text-xs">
              {slaEvents.length === 0 ? (
                <div className="p-6 text-center text-slate-500">No open SLA exception events.</div>
              ) : (
                slaEvents.map((ev) => (
                  <div key={ev.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <span className="font-bold uppercase text-rose-700 mr-2">[{ev.severity}]</span>
                      <span className="font-semibold text-slate-900">{ev.summary}</span>
                      <div className="text-[11px] text-slate-500">
                        {ev.eventCode} · Escalated to {ev.escalatedToRoles.join(', ')}
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-400 whitespace-nowrap">
                      {new Date(ev.createdAt).toLocaleTimeString('en-IN')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 text-xs font-bold text-slate-800">
              Append-Only Hash-Chained Order &amp; Governance Audit Log ({auditEvents.length})
            </div>
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/70 text-[11px] uppercase text-slate-500 border-b border-slate-200 sticky top-0">
                  <tr>
                    <th className="px-3 py-2">Time</th>
                    <th className="px-3 py-2">Actor / Role</th>
                    <th className="px-3 py-2">Module / Action</th>
                    <th className="px-3 py-2">Record</th>
                    <th className="px-3 py-2">Hash</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditEvents.map((ev: any) => (
                    <tr key={ev.id}>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {new Date(ev.occurredAt).toLocaleTimeString('en-IN')}
                      </td>
                      <td className="px-3 py-2 font-semibold text-slate-800">{ev.userName} ({ev.role})</td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-700">{ev.module} · {ev.action}</td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-600">{ev.recordId}</td>
                      <td className="px-3 py-2 font-mono text-[10px] text-slate-400">{String(ev.integrityHash || '').slice(0, 12)}</td>
                    </tr>
                  ))}
                  {auditEvents.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-slate-500">No audit events recorded yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
