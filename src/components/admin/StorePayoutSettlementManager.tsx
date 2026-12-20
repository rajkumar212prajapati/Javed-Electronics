import React, { useMemo, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { useActionConfirmation } from '../../context/ActionConfirmationContext';
import {
  StoreChargeSettings,
  StorePayoutRequest,
  WeeklyPayoutDay,
} from '../../types';
import { formatINR } from '../../utils/currency';
import {
  calculateUnitSettlement,
  getOrderPayoutEligibility,
  isOrderRto,
  resolveCommissionPercent,
} from '../../utils/settlementCalculator';
import {
  Wallet,
  Clock,
  Lock,
  CheckCircle2,
  XCircle,
  Calendar,
  Sliders,
  Send,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Receipt,
  Sparkles,
  Tag,
  Building2,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';

const WEEKLY_DAYS: WeeklyPayoutDay[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export const StorePayoutSettlementManager: React.FC = () => {
  const {
    currentRole,
    currentUser,
    outlets,
    activeOutletId,
    orders,
    products,
    categories,
    storeChargeSettings,
    updateStoreChargeSettings,
    storePayoutRequests,
    raiseStorePayoutRequest,
    releaseStorePayoutRequest,
    rejectStorePayoutRequest,
    runWeeklyStorePayoutBatch,
  } = useStore();
  const { confirmAction } = useActionConfirmation();

  const isSuperAdmin = currentRole === 'super_admin' && currentUser?.role === 'super_admin';
  const lockedStoreId = !isSuperAdmin ? currentUser?.storeId || activeOutletId : null;

  const [selectedOutletId, setSelectedOutletId] = useState<string>(
    lockedStoreId || activeOutletId || outlets[0]?.id || 'out_hazratganj'
  );
  const [subTab, setSubTab] = useState<'eligible' | 'requests' | 'charges'>('eligible');
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [selectedRtoOrderIds, setSelectedRtoOrderIds] = useState<string[]>([]);
  const [requestNote, setRequestNote] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [expandedRequestId, setExpandedRequestId] = useState<string | null>(null);

  // Admin Release Payout Modal state
  const [releasingRequest, setReleasingRequest] = useState<StorePayoutRequest | null>(null);
  const [releaseCommission, setReleaseCommission] = useState<number>(0);
  const [releaseHandling, setReleaseHandling] = useState<number>(0);
  const [releasePlatform, setReleasePlatform] = useState<number>(0);
  const [releaseRto, setReleaseRto] = useState<number>(0);
  const [releaseOther, setReleaseOther] = useState<number>(0);
  const [releaseUtr, setReleaseUtr] = useState<string>('');
  const [releaseNotes, setReleaseNotes] = useState<string>('');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');

  // Admin Charge Settings draft state
  const [chargeDraft, setChargeDraft] = useState<StoreChargeSettings>(storeChargeSettings);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 4500);
  };

  const effectiveOutletId = lockedStoreId || selectedOutletId;
  const currentOutlet = useMemo(
    () => outlets.find((o) => o.id === effectiveOutletId) || outlets[0],
    [outlets, effectiveOutletId]
  );

  const holdingDays = storeChargeSettings.payoutHoldingDays ?? 7;

  // Already claimed order IDs (pending or released)
  const claimedOrderIds = useMemo(() => {
    const set = new Set<string>();
    storePayoutRequests.forEach((req) => {
      if (req.status !== 'rejected') {
        req.orderIds.forEach((id) => set.add(id));
      }
    });
    return set;
  }, [storePayoutRequests]);

  // Orders belonging to the selected store
  const storeOrders = useMemo(() => {
    return orders.filter(
      (o) => (o.outletId || o.dispatchDetails?.outletId || 'out_hazratganj') === effectiveOutletId
    );
  }, [orders, effectiveOutletId]);

  // Helper: estimate per-order deductions using current sale/promo prices
  const computeOrderPreview = (order: (typeof orders)[0]) => {
    const gross = order.subtotal || order.finalTotal || 0;
    let commissionAmount = 0;
    let hasPromoItem = false;

    order.items.forEach((it) => {
      const prod = products.find((p) => p.id === it.productId);
      const isPromo =
        Boolean(it.isPromoOrSalePrice) ||
        Boolean(prod?.isFestiveDeal) ||
        Boolean(prod?.isMahaSaleActive) ||
        (prod?.dealPrice ? it.unitPrice <= prod.dealPrice && prod.dealPrice < prod.regularPrice : false);
      if (isPromo) hasPromoItem = true;

      const commPct = resolveCommissionPercent(
        storeChargeSettings,
        prod?.categoryId,
        currentOutlet?.commissionRate
      );
      commissionAmount += Math.round((it.unitPrice * it.quantity * commPct) / 100);
    });

    const platformCharge =
      Math.max(0, storeChargeSettings.platformChargePerOrder || 0) +
      Math.round((gross * Math.max(0, storeChargeSettings.platformChargePercent || 0)) / 100);
    const handlingCharge = Math.max(0, storeChargeSettings.handlingChargePerOrder || 0);
    const netAmount = Math.max(0, gross - commissionAmount - platformCharge - handlingCharge);

    return {
      gross,
      commissionAmount,
      platformCharge,
      handlingCharge,
      netAmount,
      hasPromoItem,
    };
  };

  // Categorize orders into: Matured Eligible (D+7), Locked (<7d), and RTO
  const { eligibleOrders, lockedOrders, rtoOrders } = useMemo(() => {
    const eligible: Array<{
      order: (typeof orders)[0];
      eligibility: ReturnType<typeof getOrderPayoutEligibility>;
      preview: ReturnType<typeof computeOrderPreview>;
    }> = [];
    const locked: Array<{
      order: (typeof orders)[0];
      eligibility: ReturnType<typeof getOrderPayoutEligibility>;
      preview: ReturnType<typeof computeOrderPreview>;
    }> = [];
    const rto: (typeof orders)[0][] = [];

    storeOrders.forEach((o) => {
      if (claimedOrderIds.has(o.id)) return;
      if (isOrderRto(o)) {
        rto.push(o);
        return;
      }
      if (o.orderStatus === 'delivered') {
        const elig = getOrderPayoutEligibility(o, holdingDays);
        const preview = computeOrderPreview(o);
        if (elig.isEligible) {
          eligible.push({ order: o, eligibility: elig, preview });
        } else {
          locked.push({ order: o, eligibility: elig, preview });
        }
      }
    });

    return { eligibleOrders: eligible, lockedOrders: locked, rtoOrders: rto };
  }, [storeOrders, claimedOrderIds, holdingDays, storeChargeSettings, currentOutlet, products]);

  // Selected request preview totals
  const selectionTotals = useMemo(() => {
    let gross = 0;
    let commission = 0;
    let platform = 0;
    let handling = 0;
    eligibleOrders
      .filter((e) => selectedOrderIds.includes(e.order.id))
      .forEach((e) => {
        gross += e.preview.gross;
        commission += e.preview.commissionAmount;
        platform += e.preview.platformCharge;
        handling += e.preview.handlingCharge;
      });
    const rtoDeduction = selectedRtoOrderIds.length * Math.max(0, storeChargeSettings.rtoChargePerOrder || 0);
    const totalDeductions = commission + platform + handling + rtoDeduction;
    const netPayout = Math.max(0, gross - totalDeductions);
    return { gross, commission, platform, handling, rtoDeduction, totalDeductions, netPayout };
  }, [eligibleOrders, selectedOrderIds, selectedRtoOrderIds, storeChargeSettings.rtoChargePerOrder]);

  // Visible payout requests
  const visibleRequests = useMemo(() => {
    if (!isSuperAdmin) {
      return storePayoutRequests.filter((r) => r.outletId === effectiveOutletId);
    }
    return storePayoutRequests;
  }, [storePayoutRequests, isSuperAdmin, effectiveOutletId]);

  const storeWeeklyDay =
    storeChargeSettings.storeWeeklyPayoutOverrides?.[effectiveOutletId] ||
    currentOutlet?.weeklyPayoutDay ||
    storeChargeSettings.weeklyPayoutDay ||
    'Friday';

  const handleToggleOrder = (orderId: string) => {
    setSelectedOrderIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId]
    );
  };

  const handleToggleRtoOrder = (orderId: string) => {
    setSelectedRtoOrderIds((prev) =>
      prev.includes(orderId) ? prev.filter((id) => id !== orderId) : [...prev, orderId]
    );
  };

  const handleSelectAllEligible = () => {
    if (selectedOrderIds.length === eligibleOrders.length) {
      setSelectedOrderIds([]);
    } else {
      setSelectedOrderIds(eligibleOrders.map((e) => e.order.id));
    }
  };

  const handleRaiseRequest = () => {
    void confirmAction({
      action: `raise store payout request for ${selectedOrderIds.length} order(s) (${formatINR(selectionTotals.netPayout)})`,
      module: 'finance_accounting',
      targetId: effectiveOutletId,
      onConfirm: () => {
        const res = raiseStorePayoutRequest({
          outletId: effectiveOutletId,
          orderIds: selectedOrderIds,
          rtoOrderIds: selectedRtoOrderIds,
          payoutCycleLabel: requestNote.trim() || undefined,
        });
        if (res.success) {
          setSelectedOrderIds([]);
          setSelectedRtoOrderIds([]);
          setRequestNote('');
          showToast(res.message, 'success');
          setSubTab('requests');
        } else {
          showToast(res.message, 'error');
        }
        return res;
      },
    });
  };

  const openReleaseModal = (req: StorePayoutRequest) => {
    setReleasingRequest(req);
    setReleaseCommission(req.commissionAmount);
    setReleaseHandling(req.handlingCharges);
    setReleasePlatform(req.platformCharges);
    setReleaseRto(req.rtoCharges);
    setReleaseOther(req.otherDeductions || 0);
    setReleaseUtr(`UTR${Date.now().toString().slice(-10)}`);
    setReleaseNotes(req.adminNotes || '');
  };

  const handleConfirmRelease = (e: React.FormEvent) => {
    e.preventDefault();
    if (!releasingRequest) return;
    const req = releasingRequest;
    void confirmAction({
      action: `release store payout ${req.id} (UTR ${releaseUtr.trim() || 'auto'})`,
      module: 'finance_accounting',
      targetId: req.id,
      onConfirm: () => {
        const res = releaseStorePayoutRequest(req.id, {
          commissionAmount: releaseCommission,
          handlingCharges: releaseHandling,
          platformCharges: releasePlatform,
          rtoCharges: releaseRto,
          otherDeductions: releaseOther,
          utrNumber: releaseUtr.trim() || `UTR-${Date.now().toString().slice(-8)}`,
          adminNotes: releaseNotes.trim() || undefined,
        });
        if (res.success) {
          showToast(res.message, 'success');
          setReleasingRequest(null);
        } else {
          showToast(res.message, 'error');
        }
        return res;
      },
    });
  };

  const handleConfirmReject = (requestId: string) => {
    void confirmAction({
      action: `reject store payout request ${requestId}`,
      module: 'finance_accounting',
      targetId: requestId,
      variant: 'danger',
      onConfirm: () => {
        const res = rejectStorePayoutRequest(requestId, rejectReason.trim() || 'Discrepancy found during audit');
        if (res.success) {
          showToast(res.message, 'success');
          setRejectingId(null);
          setRejectReason('');
        } else {
          showToast(res.message, 'error');
        }
        return res;
      },
    });
  };

  const handleSaveChargeSettings = (e: React.FormEvent) => {
    e.preventDefault();
    void confirmAction({
      action: 'save store commission, platform, handling, RTO, and weekly payout settings',
      module: 'finance_accounting',
      onConfirm: () => {
        updateStoreChargeSettings(chargeDraft);
        showToast('Commission, Platform, Handling, RTO & Weekly Payout settings saved and applied live!', 'success');
        return { success: true, message: 'Store charge settings saved.' };
      },
    });
  };

  const handleRunWeeklyBatch = () => {
    void confirmAction({
      action: 'run weekly store payout batch across eligible stores',
      module: 'finance_accounting',
      onConfirm: () => {
        const res = runWeeklyStorePayoutBatch();
        showToast(res.message, res.createdCount > 0 ? 'success' : 'error');
        if (res.createdCount > 0) setSubTab('requests');
        return { success: res.createdCount > 0, message: res.message };
      },
    });
  };

  // KPI metrics
  const totalEligibleNet = eligibleOrders.reduce((s, e) => s + e.preview.netAmount, 0);
  const pendingCount = visibleRequests.filter((r) => r.status === 'requested' || r.status === 'approved').length;
  const releasedTotal = visibleRequests
    .filter((r) => r.status === 'released')
    .reduce((s, r) => s + r.netPayoutAmount, 0);

  // Sample live settlement check for Admin Charges tab
  const samplePreview = useMemo(
    () =>
      calculateUnitSettlement({
        salePrice: 1000,
        regularPrice: 1200,
        isPromoOrSalePrice: true,
        promoLabel: 'Sample Promo Price',
        chargeSettings: chargeDraft,
      }),
    [chargeDraft]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Wallet className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                Store Payouts
              </h2>
              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold">
                Delivery + {holdingDays}d · {storeWeeklyDay}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdmin && (
            <select
              value={effectiveOutletId}
              onChange={(e) => {
                setSelectedOutletId(e.target.value);
                setSelectedOrderIds([]);
                setSelectedRtoOrderIds([]);
              }}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-slate-900 cursor-pointer"
            >
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} ({o.ownershipModel})
                </option>
              ))}
            </select>
          )}

          {isSuperAdmin && (
            <button
              type="button"
              onClick={handleRunWeeklyBatch}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Run Weekly Payout Batch</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Toast */}
      {toast && (
        <div
          className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <span className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{toast.text}</span>
          </span>
          <button type="button" onClick={() => setToast(null)} className="text-[11px] underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-emerald-200 p-4 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
            Eligible (Delivered + {holdingDays}d)
          </span>
          <div className="text-xl font-black font-mono text-slate-900 mt-1">
            {eligibleOrders.length} Orders
          </div>
          <span className="text-[11px] font-semibold text-emerald-700 font-mono">
            Est. Net: {formatINR(totalEligibleNet)}
          </span>
        </div>

        <div className="bg-white rounded-xl border border-amber-200 p-4 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 block">
            Locked (&lt; {holdingDays} Days Holding)
          </span>
          <div className="text-xl font-black font-mono text-slate-900 mt-1">
            {lockedOrders.length} Orders
          </div>
          <span className="text-[11px] text-amber-700">
            Waiting D+{holdingDays} maturity
          </span>
        </div>

        <div className="bg-white rounded-xl border border-blue-200 p-4 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 block">
            Pending Payout Requests
          </span>
          <div className="text-xl font-black font-mono text-slate-900 mt-1">
            {pendingCount} Requests
          </div>
          <span className="text-[11px] text-slate-500">
            Awaiting Admin verification &amp; UTR
          </span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
            Released Net Payouts
          </span>
          <div className="text-xl font-black font-mono text-emerald-700 mt-1">
            {formatINR(releasedTotal)}
          </div>
          <span className="text-[11px] text-slate-500">
            After transparent deductions
          </span>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setSubTab('eligible')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
            subTab === 'eligible'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Send className="w-3.5 h-3.5" />
          <span>Raise Payout (D+{holdingDays} Eligible: {eligibleOrders.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('requests')}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
            subTab === 'requests'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          <span>Payout Requests &amp; Deductions Ledger ({visibleRequests.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setChargeDraft(storeChargeSettings);
            setSubTab('charges');
          }}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
            subTab === 'charges'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>
            {isSuperAdmin
              ? 'Admin Commission, Charges & Weekly Schedule'
              : 'Rate Card & Weekly Schedule (Read-Only)'}
          </span>
        </button>
      </div>

      {/* ==================== TAB 1: ELIGIBLE & LOCKED ORDERS ==================== */}
      {subTab === 'eligible' && (
        <div className="space-y-5">
          {/* Transparent Current Deduction Rate Strip */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-800">Active Store Rate Card ({currentOutlet?.name}):</span>
              <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold text-slate-800">
                Commission: {storeChargeSettings.defaultCommissionPercent}%
              </span>
              <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold text-slate-800">
                Platform: {formatINR(storeChargeSettings.platformChargePerOrder)} + {storeChargeSettings.platformChargePercent}%
              </span>
              <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold text-slate-800">
                Handling: {formatINR(storeChargeSettings.handlingChargePerOrder)}/order
              </span>
              <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold text-rose-700">
                RTO: {formatINR(storeChargeSettings.rtoChargePerOrder)}/RTO
              </span>
            </div>
            <span className="text-indigo-700 font-bold flex items-center gap-1">
              <Tag className="w-3.5 h-3.5" />
              <span>Promo/Sale items taxed on current sale price</span>
            </span>
          </div>

          {/* Eligible Delivered + 7 Days Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="p-4 bg-emerald-50/70 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-emerald-950 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Eligible for Payout — Delivered + {holdingDays} Days Matured ({eligibleOrders.length})</span>
                </h3>
                <p className="text-[11px] text-emerald-800">
                  Select orders below to raise a store payout request.
                </p>
              </div>
              {eligibleOrders.length > 0 && (
                <button
                  type="button"
                  onClick={handleSelectAllEligible}
                  className="px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-900 text-xs font-bold hover:bg-emerald-100 cursor-pointer"
                >
                  {selectedOrderIds.length === eligibleOrders.length ? 'Deselect All' : 'Select All Matured'}
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 font-bold uppercase text-[10px] border-b border-slate-200">
                    <th className="py-2.5 px-3 w-10">Pick</th>
                    <th className="py-2.5 px-3">Order ID &amp; Customer</th>
                    <th className="py-2.5 px-3">Delivered</th>
                    <th className="py-2.5 px-3 text-right">Gross Sale</th>
                    <th className="py-2.5 px-3 text-right">Commission</th>
                    <th className="py-2.5 px-3 text-right">Platform + Handling</th>
                    <th className="py-2.5 px-3 text-right">Est. Net Payout</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {eligibleOrders.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500 text-xs">
                        No unclaimed Delivered + {holdingDays} Days matured orders available for {currentOutlet?.name} right now.
                      </td>
                    </tr>
                  ) : (
                    eligibleOrders.map(({ order, eligibility, preview }) => {
                      const checked = selectedOrderIds.includes(order.id);
                      return (
                        <tr
                          key={order.id}
                          onClick={() => handleToggleOrder(order.id)}
                          className={`cursor-pointer transition-colors ${
                            checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-3 px-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleOrder(order.id)}
                              onClick={(e) => e.stopPropagation()}
                              className="w-4 h-4 rounded text-emerald-600 cursor-pointer"
                            />
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-mono font-bold text-slate-900 flex items-center gap-1.5">
                              <span>{order.id}</span>
                              {preview.hasPromoItem && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 text-[9px] font-extrabold">
                                  PROMO SALE PRICE
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-500">
                              {order.customer.name} • {order.items.length} item(s)
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <span className="font-semibold text-slate-800 block">
                              {eligibility.deliveredAt
                                ? new Date(eligibility.deliveredAt).toLocaleDateString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                  })
                                : '-'}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                              D+{eligibility.daysSinceDelivery} Matured
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold text-slate-900">
                            {formatINR(preview.gross)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-rose-700 font-semibold">
                            -{formatINR(preview.commissionAmount)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-amber-800">
                            -{formatINR(preview.platformCharge + preview.handlingCharge)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-black text-emerald-700">
                            {formatINR(preview.netAmount)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Unsettled RTO Orders (optional inclusion for transparent RTO deduction) */}
          {rtoOrders.length > 0 && (
            <div className="bg-white rounded-2xl border border-rose-200 overflow-hidden shadow-xs">
              <div className="p-3.5 bg-rose-50/70 border-b border-rose-200 flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-extrabold text-rose-950">
                    Unsettled RTO Orders ({rtoOrders.length}) — {formatINR(storeChargeSettings.rtoChargePerOrder)} / RTO
                  </h4>
                  <p className="text-[11px] text-rose-800">
                    Include RTO orders below if reconciling RTO charges in this payout cycle (Admin may also adjust RTO charges during release).
                  </p>
                </div>
              </div>
              <div className="divide-y divide-rose-100">
                {rtoOrders.map((o) => {
                  const checked = selectedRtoOrderIds.includes(o.id);
                  return (
                    <label
                      key={o.id}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs hover:bg-rose-50/40 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleRtoOrder(o.id)}
                          className="w-4 h-4 rounded text-rose-600 cursor-pointer"
                        />
                        <span className="font-mono font-bold text-slate-900">{o.id}</span>
                        <span className="text-slate-600">{o.customer.name}</span>
                        <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold uppercase">
                          {o.orderStatus.replace('_', ' ')}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-rose-700">
                        -{formatINR(storeChargeSettings.rtoChargePerOrder)} RTO Charge
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Raise Payout Sticky Action Card */}
          {selectedOrderIds.length > 0 && (
            <div className="bg-white text-slate-900 rounded-xl p-4 sm:p-5 border border-slate-200/90 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-medium text-[#0F7652] block">
                    Payout Request Preview ({selectedOrderIds.length} Matured Orders)
                  </span>
                  <div className="text-lg font-semibold font-mono text-slate-900 tabular-nums">
                    Estimated Net Payout: {formatINR(selectionTotals.netPayout)}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-600 tabular-nums">
                  <span>Gross: {formatINR(selectionTotals.gross)}</span>
                  <span className="text-rose-700">Comm: -{formatINR(selectionTotals.commission)}</span>
                  <span className="text-slate-600">Plat: -{formatINR(selectionTotals.platform)}</span>
                  <span className="text-slate-600">Hdl: -{formatINR(selectionTotals.handling)}</span>
                  {selectionTotals.rtoDeduction > 0 && (
                    <span className="text-rose-700">RTO: -{formatINR(selectionTotals.rtoDeduction)}</span>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <input
                  type="text"
                  value={requestNote}
                  onChange={(e) => setRequestNote(e.target.value)}
                  placeholder="Optional store payout note (e.g. Weekly bank settlement request)..."
                  className="flex-1 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F7652]"
                />
                <button
                  type="button"
                  onClick={handleRaiseRequest}
                  className="px-4 py-2 rounded-lg bg-[#0F7652] hover:bg-[#0D6546] text-white font-medium text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Raise Payout Request ({formatINR(selectionTotals.netPayout)})</span>
                </button>
              </div>
            </div>
          )}

          {/* Locked Delivered Orders (< 7 Days) */}
          <div className="bg-white rounded-2xl border border-amber-200 overflow-hidden shadow-xs">
            <div className="p-4 bg-amber-50/70 border-b border-amber-200">
              <h3 className="text-sm font-extrabold text-amber-950 flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-amber-600" />
                <span>Locked Delivered Orders — Within {holdingDays}-Day Holding Window ({lockedOrders.length})</span>
              </h3>
              <p className="text-[11px] text-amber-800">
                Payout cannot be raised until <strong>Delivered + {holdingDays} Days</strong> have elapsed to cover return/RTO windows.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 font-bold uppercase text-[10px] border-b border-slate-200">
                    <th className="py-2.5 px-3">Order ID</th>
                    <th className="py-2.5 px-3">Delivered On</th>
                    <th className="py-2.5 px-3">Maturity Countdown</th>
                    <th className="py-2.5 px-3 text-right">Order Value</th>
                    <th className="py-2.5 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {lockedOrders.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500 text-xs">
                        No recently delivered orders are currently waiting in the {holdingDays}-day lock period.
                      </td>
                    </tr>
                  ) : (
                    lockedOrders.map(({ order, eligibility, preview }) => (
                      <tr key={order.id} className="bg-slate-50/50 text-slate-600">
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-800">{order.id}</td>
                        <td className="py-2.5 px-3">
                          {eligibility.deliveredAt
                            ? new Date(eligibility.deliveredAt).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })
                            : '-'}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 font-bold text-[10px]">
                            <Clock className="w-3 h-3" />
                            <span>
                              Unlocks in {eligibility.daysRemaining} day(s) (
                              {eligibility.eligibleAt
                                ? new Date(eligibility.eligibleAt).toLocaleDateString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                  })
                                : ''}
                              )
                            </span>
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                          {formatINR(preview.gross)}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-bold text-[10px]">
                            <Lock className="w-3 h-3" />
                            <span>Locked (D+{eligibility.daysSinceDelivery}/{holdingDays})</span>
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: PAYOUT REQUESTS & TRANSPARENT DEDUCTIONS ==================== */}
      {subTab === 'requests' && (
        <div className="space-y-3">
          {visibleRequests.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
              No store payout requests raised yet. Go to <strong>Raise Payout</strong> to request settlement for Delivered + {holdingDays} Days orders.
            </div>
          ) : (
            visibleRequests.map((req) => {
              const isExpanded = expandedRequestId === req.id;
              return (
                <div
                  key={req.id}
                  className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs"
                >
                  <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-black text-slate-900 text-sm">{req.id}</span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200 text-[10px] font-bold">
                          {req.outletName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                            req.status === 'released'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : req.status === 'rejected'
                              ? 'bg-rose-100 text-rose-800 border border-rose-200'
                              : 'bg-amber-100 text-amber-900 border border-amber-200'
                          }`}
                        >
                          {req.status === 'released'
                            ? 'Released & Paid'
                            : req.status === 'rejected'
                            ? 'Rejected'
                            : 'Pending Admin Release'}
                        </span>
                        {req.payoutCycleLabel && (
                          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold">
                            {req.payoutCycleLabel}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Raised by <strong>{req.requestedBy}</strong> on{' '}
                        {new Date(req.requestedAt).toLocaleString('en-IN')} • {req.orderIds.length} Order(s)
                        {req.utrNumber && (
                          <span className="ml-2 font-mono font-bold text-emerald-700">
                            UTR: {req.utrNumber}
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="text-right">
                        <span className="text-[10px] text-slate-500 block">Final Net Payout</span>
                        <span className="text-base font-black font-mono text-emerald-700">
                          {formatINR(req.netPayoutAmount)}
                        </span>
                      </div>

                      {isSuperAdmin && (req.status === 'requested' || req.status === 'approved') && (
                        <>
                          <button
                            type="button"
                            onClick={() => openReleaseModal(req)}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-xs"
                          >
                            Review Deductions &amp; Release
                          </button>
                          <button
                            type="button"
                            onClick={() => setRejectingId(req.id)}
                            className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
                          >
                            Reject
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => setExpandedRequestId(isExpanded ? null : req.id)}
                        className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <span>{isExpanded ? 'Hide Breakdown' : 'View All Deductions'}</span>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {/* Reject inline box */}
                  {rejectingId === req.id && isSuperAdmin && (
                    <div className="px-4 py-3 bg-rose-50 border-t border-rose-200 flex flex-wrap items-center gap-2 text-xs">
                      <input
                        type="text"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Reason for rejecting payout request..."
                        className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-white border border-rose-300 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleConfirmReject(req.id)}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                      >
                        Confirm Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectingId(null)}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {/* Full Store-Visible Deduction Breakdown */}
                  {isExpanded && (
                    <div className="border-t border-slate-200 bg-slate-50 p-4 space-y-4 text-xs">
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                        <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                          <span className="text-[10px] text-slate-500 block">Gross Order Sales</span>
                          <span className="font-mono font-black text-slate-900">{formatINR(req.grossAmount)}</span>
                        </div>
                        <div className="bg-white p-2.5 rounded-xl border border-rose-200">
                          <span className="text-[10px] text-rose-700 block">Commission Deducted</span>
                          <span className="font-mono font-black text-rose-700">-{formatINR(req.commissionAmount)}</span>
                        </div>
                        <div className="bg-white p-2.5 rounded-xl border border-amber-200">
                          <span className="text-[10px] text-amber-800 block">Handling Charges</span>
                          <span className="font-mono font-black text-amber-800">-{formatINR(req.handlingCharges)}</span>
                        </div>
                        <div className="bg-white p-2.5 rounded-xl border border-amber-200">
                          <span className="text-[10px] text-amber-800 block">Platform Charges</span>
                          <span className="font-mono font-black text-amber-800">-{formatINR(req.platformCharges)}</span>
                        </div>
                        <div className="bg-white p-2.5 rounded-xl border border-rose-200">
                          <span className="text-[10px] text-rose-700 block">RTO Charges</span>
                          <span className="font-mono font-black text-rose-700">-{formatINR(req.rtoCharges)}</span>
                        </div>
                        <div className="bg-emerald-600 text-white p-2.5 rounded-xl">
                          <span className="text-[10px] text-emerald-100 block">Net Store Payout</span>
                          <span className="font-mono font-black">{formatINR(req.netPayoutAmount)}</span>
                        </div>
                      </div>

                      {req.otherDeductions ? (
                        <div className="text-[11px] text-slate-700">
                          <strong>Other Deductions:</strong>{' '}
                          <span className="font-mono font-bold text-rose-700">-{formatINR(req.otherDeductions)}</span>
                        </div>
                      ) : null}

                      {req.adminNotes && (
                        <div className="p-2.5 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-700">
                          <strong>Admin Settlement Note:</strong> {req.adminNotes}
                        </div>
                      )}

                      {req.releasedAt && (
                        <div className="text-[11px] text-emerald-800 font-semibold flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-emerald-600" />
                          <span>
                            Released by {req.releasedBy || 'Super Admin'} on{' '}
                            {new Date(req.releasedAt).toLocaleString('en-IN')} • Bank UTR:{' '}
                            <strong className="font-mono">{req.utrNumber}</strong>
                          </span>
                        </div>
                      )}

                      {/* Order-by-order transparent breakdown */}
                      <div className="overflow-x-auto bg-white rounded-xl border border-slate-200">
                        <table className="w-full text-left text-[11px] border-collapse">
                          <thead>
                            <tr className="bg-slate-100 text-slate-600 font-bold uppercase text-[10px] border-b border-slate-200">
                              <th className="py-2 px-3">Order ID</th>
                              <th className="py-2 px-3">Delivered</th>
                              <th className="py-2 px-3 text-right">Gross</th>
                              <th className="py-2 px-3 text-right">Commission</th>
                              <th className="py-2 px-3 text-right">Handling</th>
                              <th className="py-2 px-3 text-right">Platform</th>
                              <th className="py-2 px-3 text-right">RTO</th>
                              <th className="py-2 px-3 text-right">Net</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {req.orderBreakdowns.map((b) => (
                              <tr key={b.orderId}>
                                <td className="py-2 px-3 font-mono font-bold text-slate-900">
                                  {b.orderId}
                                  {b.isPromoOrSaleOrder && (
                                    <span className="ml-1.5 px-1 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px]">
                                      Promo Price
                                    </span>
                                  )}
                                </td>
                                <td className="py-2 px-3 text-slate-500">
                                  {b.deliveredAt ? new Date(b.deliveredAt).toLocaleDateString('en-IN') : 'RTO'}
                                </td>
                                <td className="py-2 px-3 text-right font-mono">{formatINR(b.grossSaleAmount)}</td>
                                <td className="py-2 px-3 text-right font-mono text-rose-700">
                                  -{formatINR(b.commissionAmount)} ({b.commissionPercent}%)
                                </td>
                                <td className="py-2 px-3 text-right font-mono text-amber-800">
                                  -{formatINR(b.handlingCharge)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono text-amber-800">
                                  -{formatINR(b.platformCharge)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono text-slate-400">
                                  ₹0
                                </td>
                                <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">
                                  {formatINR(b.netOrderSettlement)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ==================== TAB 3: ADMIN COMMISSION, CHARGES & WEEKLY SCHEDULE ==================== */}
      {subTab === 'charges' && (
        <form onSubmit={handleSaveChargeSettings} className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-indigo-600" />
                  <span>Commission, Platform, Handling, RTO &amp; Weekly Payout Settings</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Changes instantly update seller onboarding previews, inventory final settlement columns, and payout calculations.
                </p>
              </div>
              {!isSuperAdmin && (
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold">
                  View Only (Admin Controlled)
                </span>
              )}
            </div>

            {/* Promo / Sale Commission Policy Highlight */}
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong>Promotion &amp; Sale Commission Rule:</strong> When any product is in a Promotion, Flash Deal, Festive Sale, or Maha Sale, commission is automatically calculated on its <strong>current sale price</strong> (not the higher regular price or MRP).
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Default Marketplace Commission (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={50}
                  disabled={!isSuperAdmin}
                  value={chargeDraft.defaultCommissionPercent}
                  onChange={(e) =>
                    setChargeDraft({ ...chargeDraft, defaultCommissionPercent: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-slate-900 bg-white disabled:bg-slate-100"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Platform Charge — Fixed (₹ / Order)
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={!isSuperAdmin}
                  value={chargeDraft.platformChargePerOrder}
                  onChange={(e) =>
                    setChargeDraft({ ...chargeDraft, platformChargePerOrder: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-slate-900 bg-white disabled:bg-slate-100"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Platform Charge — Variable (% of Sale)
                </label>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  max={25}
                  disabled={!isSuperAdmin}
                  value={chargeDraft.platformChargePercent}
                  onChange={(e) =>
                    setChargeDraft({ ...chargeDraft, platformChargePercent: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-slate-900 bg-white disabled:bg-slate-100"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Handling Charge (₹ / Order)
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={!isSuperAdmin}
                  value={chargeDraft.handlingChargePerOrder}
                  onChange={(e) =>
                    setChargeDraft({ ...chargeDraft, handlingChargePerOrder: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-slate-900 bg-white disabled:bg-slate-100"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  RTO Charge (₹ / Returned Order)
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={!isSuperAdmin}
                  value={chargeDraft.rtoChargePerOrder}
                  onChange={(e) =>
                    setChargeDraft({ ...chargeDraft, rtoChargePerOrder: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-rose-700 bg-white disabled:bg-slate-100"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Payout Holding Period (Days after Delivery)
                </label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  disabled={!isSuperAdmin}
                  value={chargeDraft.payoutHoldingDays}
                  onChange={(e) =>
                    setChargeDraft({ ...chargeDraft, payoutHoldingDays: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-indigo-700 bg-white disabled:bg-slate-100"
                />
              </div>
            </div>

            {/* Category-Wise Commission Overrides */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                Category-Wise Commission Overrides (%)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {categories.map((cat) => {
                  const overrideVal = chargeDraft.categoryCommissionOverrides?.[cat.id];
                  return (
                    <div
                      key={cat.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                    >
                      <span className="font-semibold text-slate-800 truncate">{cat.name}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        <input
                          type="number"
                          step="0.5"
                          min={0}
                          max={50}
                          disabled={!isSuperAdmin}
                          placeholder={`${chargeDraft.defaultCommissionPercent}`}
                          value={overrideVal !== undefined ? overrideVal : ''}
                          onChange={(e) => {
                            const nextOverrides = { ...(chargeDraft.categoryCommissionOverrides || {}) };
                            if (e.target.value === '') {
                              delete nextOverrides[cat.id];
                            } else {
                              nextOverrides[cat.id] = Math.max(0, Number(e.target.value));
                            }
                            setChargeDraft({
                              ...chargeDraft,
                              categoryCommissionOverrides: nextOverrides,
                            });
                          }}
                          className="w-16 px-2 py-1 rounded-lg border border-slate-300 bg-white font-mono font-bold text-right disabled:bg-slate-100"
                        />
                        <span className="text-slate-500 font-bold">%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Weekly Payout Schedule Configuration */}
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-indigo-600" />
                  <span>Weekly Store Payout Schedule</span>
                </h4>
                <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!isSuperAdmin}
                    checked={chargeDraft.weeklyPayoutEnabled}
                    onChange={(e) =>
                      setChargeDraft({ ...chargeDraft, weeklyPayoutEnabled: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-indigo-600"
                  />
                  <span>Enable Weekly Store Payout Cycle</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Global Weekly Payout Day
                  </label>
                  <select
                    disabled={!isSuperAdmin}
                    value={chargeDraft.weeklyPayoutDay}
                    onChange={(e) =>
                      setChargeDraft({
                        ...chargeDraft,
                        weeklyPayoutDay: e.target.value as WeeklyPayoutDay,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold text-slate-900 bg-white disabled:bg-slate-100"
                  >
                    {WEEKLY_DAYS.map((d) => (
                      <option key={d} value={d}>
                        Every {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900">
                  <strong>Live Example (₹1,000 Promo Sale):</strong> Commission{' '}
                  <span className="font-mono font-bold">-{formatINR(samplePreview.commissionAmount)}</span> • Platform{' '}
                  <span className="font-mono font-bold">-{formatINR(samplePreview.platformCharge)}</span> • Handling{' '}
                  <span className="font-mono font-bold">-{formatINR(samplePreview.handlingCharge)}</span> → Store Final Settlement:{' '}
                  <strong className="font-mono text-emerald-950">{formatINR(samplePreview.finalSettlementAmount)}</strong>
                </div>
              </div>

              {/* Per-Store Weekly Payout Day Overrides */}
              {isSuperAdmin && (
                <div className="space-y-2 pt-2">
                  <span className="text-[11px] font-bold text-slate-700 block">
                    Store-Specific Weekly Payout Day Overrides
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {outlets.map((o) => {
                      const storeDay =
                        chargeDraft.storeWeeklyPayoutOverrides?.[o.id] ||
                        o.weeklyPayoutDay ||
                        chargeDraft.weeklyPayoutDay;
                      return (
                        <div
                          key={o.id}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-bold text-slate-900 truncate block flex items-center gap-1">
                              <Building2 className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              <span className="truncate">{o.name}</span>
                            </span>
                            <span className="text-[10px] text-slate-500">{o.ownershipModel} • {o.code}</span>
                          </div>
                          <select
                            value={storeDay}
                            onChange={(e) =>
                              setChargeDraft({
                                ...chargeDraft,
                                storeWeeklyPayoutOverrides: {
                                  ...(chargeDraft.storeWeeklyPayoutOverrides || {}),
                                  [o.id]: e.target.value as WeeklyPayoutDay,
                                },
                              })
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-xs text-slate-900"
                          >
                            {WEEKLY_DAYS.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {isSuperAdmin && (
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setChargeDraft(storeChargeSettings)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shadow-xs"
                >
                  Save Commission &amp; Charge Settings
                </button>
              </div>
            )}
          </div>
        </form>
      )}

      {/* ==================== ADMIN RELEASE PAYOUT MODAL (CUSTOMIZE DEDUCTIONS) ==================== */}
      {releasingRequest && isSuperAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleConfirmRelease}
            className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="p-4 bg-white border-b border-slate-200 text-slate-900 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Release Store Payout — {releasingRequest.id}
                </h3>
                <p className="text-xs text-slate-500">
                  {releasingRequest.outletName} · {releasingRequest.orderIds.length} Order(s) · Gross:{' '}
                  {formatINR(releasingRequest.grossAmount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReleasingRequest(null)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer transition-colors"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <p className="text-[11px] text-slate-600 bg-indigo-50 border border-indigo-200 p-2.5 rounded-xl">
                Verify or adjust deductions below. <strong>All deducted line items will be transparently visible to the store.</strong>
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Commission Deducted (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={releaseCommission}
                    onChange={(e) => setReleaseCommission(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-rose-700"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Handling Charges (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={releaseHandling}
                    onChange={(e) => setReleaseHandling(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-amber-800"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Platform Charges (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={releasePlatform}
                    onChange={(e) => setReleasePlatform(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-amber-800"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">RTO Charges (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={releaseRto}
                    onChange={(e) => setReleaseRto(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-rose-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Other Deductions (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={releaseOther}
                    onChange={(e) => setReleaseOther(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Bank UTR / Reference *</label>
                  <input
                    type="text"
                    required
                    value={releaseUtr}
                    onChange={(e) => setReleaseUtr(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Settlement Note (Visible to Store)</label>
                <input
                  type="text"
                  value={releaseNotes}
                  onChange={(e) => setReleaseNotes(e.target.value)}
                  placeholder="e.g. Weekly Friday payout released after D+7 audit"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              {/* Net Payable Preview */}
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase text-emerald-800 block">
                    Final Net Payout to Release
                  </span>
                  <span className="text-[11px] text-slate-600">
                    Gross {formatINR(releasingRequest.grossAmount)} − Deductions{' '}
                    {formatINR(releaseCommission + releaseHandling + releasePlatform + releaseRto + releaseOther)}
                  </span>
                </div>
                <span className="text-xl font-black font-mono text-emerald-800">
                  {formatINR(
                    Math.max(
                      0,
                      releasingRequest.grossAmount -
                        (releaseCommission + releaseHandling + releasePlatform + releaseRto + releaseOther)
                    )
                  )}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReleasingRequest(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer shadow-xs"
                >
                  Confirm &amp; Release Payout
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
