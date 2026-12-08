import React, { useMemo, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { CustomerSegment, CUSTOMER_SEGMENT_CONFIGS } from '../../types';
import {
  FraudIncidentType,
  MAX_ACTIVE_SERVICE_REQUESTS_PER_CUSTOMER,
  MAX_OPEN_COD_ORDERS_PER_CUSTOMER,
  MAX_RTO_COUNT_BEFORE_COD_BLOCK,
  MAX_SERVICE_WARRANTY_REOPENS,
  MAX_SINGLE_STOCK_ADJUSTMENT_UNITS,
  isServerClockSynced,
  normalizePhoneDigits,
  syncServerClock,
} from '../../utils/fraudGuards';
import {
  ShieldAlert,
  ShieldCheck,
  Clock,
  RefreshCw,
  Ban,
  CheckCircle2,
  Search,
  AlertTriangle,
  Wallet,
  Gift,
  RotateCcw,
  Wrench,
  CreditCard,
  Truck,
  Store,
  Lock,
  Percent,
  PackageCheck,
  Scale,
  Building2,
} from 'lucide-react';
import { RegulatoryAuditSection } from './RegulatoryAuditSection';
import { PnlAndCatalogueAuditSection } from './PnlAndCatalogueAuditSection';

const INCIDENT_LABELS: Record<FraudIncidentType, { label: string; scope: 'customer' | 'seller'; color: string }> = {
  duplicate_utr: { label: 'Duplicate UTR', scope: 'customer', color: 'bg-rose-100 text-rose-800 border-rose-200' },
  invalid_utr: { label: 'Invalid UTR', scope: 'customer', color: 'bg-amber-100 text-amber-800 border-amber-200' },
  cod_rto_blocked: { label: 'COD RTO Block', scope: 'customer', color: 'bg-rose-100 text-rose-800 border-rose-200' },
  cod_spam_limit: { label: 'COD Spam Cap', scope: 'customer', color: 'bg-orange-100 text-orange-800 border-orange-200' },
  wallet_self_refill_blocked: { label: 'Wallet Self-Refill', scope: 'customer', color: 'bg-rose-100 text-rose-800 border-rose-200' },
  referral_abuse: { label: 'Referral Abuse', scope: 'customer', color: 'bg-purple-100 text-purple-800 border-purple-200' },
  coupon_abuse: { label: 'Coupon Abuse', scope: 'customer', color: 'bg-amber-100 text-amber-800 border-amber-200' },
  duplicate_return_blocked: { label: 'Duplicate Return', scope: 'customer', color: 'bg-rose-100 text-rose-800 border-rose-200' },
  return_window_blocked: { label: 'Return Window', scope: 'customer', color: 'bg-amber-100 text-amber-800 border-amber-200' },
  service_spam_blocked: { label: 'Service Spam', scope: 'customer', color: 'bg-orange-100 text-orange-800 border-orange-200' },
  warranty_reopen_limit: { label: 'Warranty Cap', scope: 'customer', color: 'bg-amber-100 text-amber-800 border-amber-200' },
  // Seller / Vendor / Brand Seller / Store / Service Provider Fraud Guards
  seller_self_approval_blocked: { label: 'Self-Approval Blocked', scope: 'seller', color: 'bg-rose-100 text-rose-900 border-rose-300' },
  seller_payout_fraud_blocked: { label: 'Payout Fraud Blocked', scope: 'seller', color: 'bg-rose-100 text-rose-900 border-rose-300' },
  seller_commission_tamper_blocked: { label: 'Commission Tamper', scope: 'seller', color: 'bg-rose-100 text-rose-900 border-rose-300' },
  seller_price_hijack_blocked: { label: 'Price / Stock Abuse', scope: 'seller', color: 'bg-orange-100 text-orange-900 border-orange-300' },
  cross_store_access_blocked: { label: 'Cross-Store Violation', scope: 'seller', color: 'bg-rose-100 text-rose-900 border-rose-300' },
  service_provider_fraud_blocked: { label: 'Service Rule Violation', scope: 'seller', color: 'bg-amber-100 text-amber-900 border-amber-300' },
  otp_bypass_collusion_blocked: { label: 'No-POD OTP Bypass', scope: 'seller', color: 'bg-rose-100 text-rose-900 border-rose-300' },
  double_refund_blocked: { label: 'Double Refund Blocked', scope: 'seller', color: 'bg-rose-100 text-rose-900 border-rose-300' },
};

interface RiskAccountSummary {
  phoneKey: string;
  displayPhone: string;
  customerName: string;
  segment: CustomerSegment;
  segmentReason?: string;
  rtoCount: number;
  openCodCount: number;
  totalOrders: number;
  incidentCount: number;
}

interface StoreComplianceSummary {
  outletId: string;
  outletName: string;
  outletCode: string;
  ownershipModel: string;
  status: string;
  commissionRate: number;
  totalOrders: number;
  rtoOrCancelledCount: number;
  rtoRatePct: number;
  pendingApprovalProducts: number;
  violationCount: number;
}

export const FraudShieldPanel: React.FC = () => {
  const {
    orders,
    products,
    outlets,
    customerSegments,
    getCustomerSegment,
    updateCustomerSegment,
    toggleOutletStatus,
    fraudIncidentLogs,
    currentUser,
  } = useStore();

  const isSuperAdmin = currentUser?.role === 'super_admin';
  const [activeShieldView, setActiveShieldView] = useState<'all' | 'seller' | 'customer' | 'regulatory' | 'pnl_catalogue'>('all');
  const [clockSynced, setClockSynced] = useState<boolean>(() => isServerClockSynced());
  const [syncingClock, setSyncingClock] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | FraudIncidentType>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [actionToast, setActionToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showActionToast = (type: 'success' | 'error', text: string) => {
    setActionToast({ type, text });
    window.setTimeout(() => setActionToast(null), 4500);
  };

  const handleResyncClock = async () => {
    setSyncingClock(true);
    const ok = await syncServerClock();
    setClockSynced(ok || isServerClockSynced());
    setSyncingClock(false);
    showActionToast(
      ok ? 'success' : 'error',
      ok
        ? 'Authoritative server clock synced — D+7 payouts, return windows & service warranty locks are tamper-resistant.'
        : 'Could not reach server clock right now. Local fallback remains active.'
    );
  };

  // Compute high-risk & flagged customer accounts across orders, segments & incidents
  const flaggedAccounts = useMemo<RiskAccountSummary[]>(() => {
    const map = new Map<string, RiskAccountSummary>();

    const ensureEntry = (phoneKey: string, displayPhone: string, name?: string) => {
      let existing = map.get(phoneKey);
      if (!existing) {
        const segInfo = customerSegments[phoneKey];
        existing = {
          phoneKey,
          displayPhone,
          customerName: name || 'Customer',
          segment: getCustomerSegment(phoneKey),
          segmentReason: segInfo?.reason,
          rtoCount: 0,
          openCodCount: 0,
          totalOrders: 0,
          incidentCount: 0,
        };
        map.set(phoneKey, existing);
      } else if (name && existing.customerName === 'Customer') {
        existing.customerName = name;
      }
      return existing;
    };

    for (const [key, meta] of Object.entries(customerSegments)) {
      const phoneKey = normalizePhoneDigits(key);
      if (!phoneKey) continue;
      if (meta.segment === 'D') {
        ensureEntry(phoneKey, phoneKey);
      }
    }

    for (const ord of orders) {
      const phoneKey = normalizePhoneDigits(ord.customer?.phone);
      if (!phoneKey) continue;
      const entry = ensureEntry(phoneKey, ord.customer?.phone || phoneKey, ord.customer?.name);
      entry.totalOrders += 1;
      if (['delivery_failed', 'returned'].includes(ord.orderStatus)) {
        entry.rtoCount += 1;
      }
      if (
        ord.paymentMethod === 'cod' &&
        !ord.isPartialPrepaidCod &&
        ['pending', 'confirmed', 'processing', 'packed', 'assigned_to_delivery', 'out_for_delivery'].includes(
          ord.orderStatus
        )
      ) {
        entry.openCodCount += 1;
      }
    }

    for (const inc of fraudIncidentLogs) {
      const meta = INCIDENT_LABELS[inc.type];
      if (meta?.scope === 'seller') continue;
      const phoneKey = normalizePhoneDigits(inc.actorPhone);
      if (!phoneKey) continue;
      const entry = ensureEntry(phoneKey, inc.actorPhone || phoneKey, inc.actorName);
      entry.incidentCount += 1;
    }

    return Array.from(map.values())
      .filter(
        (acc) =>
          acc.segment === 'D' ||
          acc.rtoCount >= 1 ||
          acc.openCodCount >= MAX_OPEN_COD_ORDERS_PER_CUSTOMER ||
          acc.incidentCount >= 1
      )
      .sort((a, b) => {
        const scoreA = (a.segment === 'D' ? 50 : 0) + a.rtoCount * 10 + a.incidentCount * 5 + a.openCodCount * 3;
        const scoreB = (b.segment === 'D' ? 50 : 0) + b.rtoCount * 10 + b.incidentCount * 5 + b.openCodCount * 3;
        return scoreB - scoreA;
      });
  }, [orders, customerSegments, fraudIncidentLogs, getCustomerSegment]);

  // Compute Seller / Vendor / Brand Seller / Store Compliance Audit metrics
  const storeComplianceRows = useMemo<StoreComplianceSummary[]>(() => {
    const visibleOutlets = isSuperAdmin
      ? outlets
      : outlets.filter((o) => o.id === currentUser?.storeId);

    return visibleOutlets
      .map((outlet) => {
        const outletOrders = orders.filter(
          (o) => (o.outletId || o.dispatchDetails?.outletId || 'out_hazratganj') === outlet.id
        );
        const rtoOrCancelledCount = outletOrders.filter((o) =>
          ['cancelled', 'returned', 'delivery_failed'].includes(o.orderStatus)
        ).length;
        const rtoRatePct =
          outletOrders.length > 0 ? Math.round((rtoOrCancelledCount / outletOrders.length) * 100) : 0;

        const pendingApprovalProducts = products.filter(
          (p) =>
            p.approvalStatus === 'pending' &&
            (p.submittedBy?.storeName === outlet.name ||
              p.sellerListings?.some((sl) => sl.outletId === outlet.id))
        ).length;

        const violationCount = fraudIncidentLogs.filter((inc) => {
          const meta = INCIDENT_LABELS[inc.type];
          if (meta?.scope !== 'seller') return false;
          const haystack = `${inc.summary} ${inc.detail}`.toLowerCase();
          return (
            haystack.includes(outlet.id.toLowerCase()) ||
            haystack.includes(outlet.name.toLowerCase())
          );
        }).length;

        return {
          outletId: outlet.id,
          outletName: outlet.name,
          outletCode: outlet.code,
          ownershipModel: outlet.ownershipModel,
          status: outlet.status,
          commissionRate: outlet.commissionRate,
          totalOrders: outletOrders.length,
          rtoOrCancelledCount,
          rtoRatePct,
          pendingApprovalProducts,
          violationCount,
        };
      })
      .sort((a, b) => {
        const riskA = (a.status === 'suspended' ? 100 : 0) + a.violationCount * 20 + a.rtoRatePct;
        const riskB = (b.status === 'suspended' ? 100 : 0) + b.violationCount * 20 + b.rtoRatePct;
        return riskB - riskA;
      });
  }, [outlets, orders, products, fraudIncidentLogs, isSuperAdmin, currentUser?.storeId]);

  const sellerIncidentsCount = useMemo(
    () => fraudIncidentLogs.filter((i) => INCIDENT_LABELS[i.type]?.scope === 'seller').length,
    [fraudIncidentLogs]
  );

  const filteredIncidents = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return fraudIncidentLogs.filter((item) => {
      const scope = INCIDENT_LABELS[item.type]?.scope || 'customer';
      if (
        activeShieldView !== 'all' &&
        activeShieldView !== 'regulatory' &&
        activeShieldView !== 'pnl_catalogue' &&
        scope !== activeShieldView
      )
        return false;
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (!q) return true;
      return (
        item.actorName.toLowerCase().includes(q) ||
        (item.actorPhone || '').toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.detail.toLowerCase().includes(q)
      );
    });
  }, [fraudIncidentLogs, activeShieldView, typeFilter, searchTerm]);

  const handleToggleCodBlock = (acc: RiskAccountSummary) => {
    if (acc.segment === 'D') {
      const res = updateCustomerSegment(
        acc.phoneKey,
        'B',
        'Restored to Trusted (Segment B) via Fraud Shield review'
      );
      showActionToast(res.success ? 'success' : 'error', res.message);
    } else {
      const res = updateCustomerSegment(
        acc.phoneKey,
        'D',
        `100% COD blocked via Fraud Shield (${acc.rtoCount} RTO, ${acc.incidentCount} blocked attempts)`
      );
      showActionToast(res.success ? 'success' : 'error', res.message);
    }
  };

  const handleToggleStoreSuspension = (row: StoreComplianceSummary) => {
    const nextStatus = row.status === 'suspended' ? 'active' : 'suspended';
    const res = toggleOutletStatus(row.outletId, nextStatus);
    showActionToast(res.success ? 'success' : 'error', res.message);
  };

  const sellerGuards = [
    {
      title: 'Product Self-Approval Lock',
      detail: 'Stores & brand sellers cannot self-approve/publish products; Catalogue Manager or Super Admin review is mandatory.',
      icon: <PackageCheck className="w-4 h-4 text-indigo-600" />,
    },
    {
      title: 'Escrow Payout & D+7 Lock',
      detail: 'Only Super Admin can release payouts/charge slabs; blocks cross-store orders, unpaid/returned claims, clock-skip & RTO dodging.',
      icon: <Lock className="w-4 h-4 text-indigo-600" />,
    },
    {
      title: 'Commission & KYC Contract Lock',
      detail: 'Sellers cannot alter commission %, ownership model, suspension status, payout day, GSTIN/PAN, or category commission slabs.',
      icon: <Percent className="w-4 h-4 text-indigo-600" />,
    },
    {
      title: 'Price Integrity & Anti-Sabotage',
      detail: `Blocks MRP violations (> MRP), predatory bait pricing (< 20% MRP), competitor offer hijacking & >${MAX_SINGLE_STOCK_ADJUSTMENT_UNITS.toLocaleString('en-IN')} phantom stock jumps.`,
      icon: <Scale className="w-4 h-4 text-indigo-600" />,
    },
    {
      title: 'Cross-Store & POD Collusion Lock',
      detail: 'Isolates store orders/UPI approvals/refunds by outletId, blocks unpaid-order delivery, no-POD OTP bypass & double refunds.',
      icon: <Building2 className="w-4 h-4 text-indigo-600" />,
    },
    {
      title: 'Service Provider Quotation Lock',
      detail: 'Locks accepted quotations against post-approval inflation, blocks warranty downgrades, premature close-outs & ticket poaching.',
      icon: <Wrench className="w-4 h-4 text-indigo-600" />,
    },
  ];

  const customerGuards = [
    {
      title: 'Unique UTR Bank Proof',
      detail: 'Requires valid 10–24 char UTR and blocks reuse across all Sales & Service payments.',
      icon: <CreditCard className="w-4 h-4 text-emerald-600" />,
    },
    {
      title: 'COD RTO & Spam Cap',
      detail: `Locks 100% COD at ${MAX_RTO_COUNT_BEFORE_COD_BLOCK}+ RTOs, Segment D, or ${MAX_OPEN_COD_ORDERS_PER_CUSTOMER}+ active unpaid COD orders.`,
      icon: <Truck className="w-4 h-4 text-emerald-600" />,
    },
    {
      title: 'JE Cash Wallet Lock',
      detail: 'Disables unverified customer self-refill & cashback farming; Super Admin / verified refunds only.',
      icon: <Wallet className="w-4 h-4 text-emerald-600" />,
    },
    {
      title: 'Coupon & Referral Cap',
      detail: 'Enforces usage limits, 1-use-per-customer coupons, active-referrer check & no pre-delivery referral credit.',
      icon: <Gift className="w-4 h-4 text-emerald-600" />,
    },
    {
      title: 'Return & Refund Guard',
      detail: 'Blocks undelivered/duplicate item returns, uses server-synced return window & clamps refund to paid item total.',
      icon: <RotateCcw className="w-4 h-4 text-emerald-600" />,
    },
    {
      title: 'Service Spam & Warranty Cap',
      detail: `Caps ${MAX_ACTIVE_SERVICE_REQUESTS_PER_CUSTOMER} active bookings/phone, preserves original warranty expiry & caps reopens at ${MAX_SERVICE_WARRANTY_REOPENS}.`,
      icon: <Wrench className="w-4 h-4 text-emerald-600" />,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-linear-to-r from-slate-900 via-rose-950 to-indigo-950 rounded-2xl p-5 text-white border border-rose-800/40 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/20 border border-rose-400/30 text-rose-200">
              <ShieldAlert className="w-3.5 h-3.5" />
              360° Customer + Seller Fraud Shield
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                clockSynced
                  ? 'bg-emerald-500/20 border-emerald-400/30 text-emerald-200'
                  : 'bg-amber-500/20 border-amber-400/30 text-amber-200'
              }`}
            >
              <Clock className="w-3 h-3" />
              {clockSynced ? 'Server Clock Synced' : 'Local Clock Fallback'}
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold tracking-tight">
            Fraud Shield, Seller Governance &amp; Risk Monitor
          </h2>
          <p className="text-xs text-slate-300 max-w-2xl">
            Enforces real-time rules against Seller/Vendor/Store rule breaking (payout theft, commission tampering, self-approval, price hijacking, cross-store access) and Customer fraud (UTR reuse, COD RTO spam, wallet/return/warranty abuse).
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <div className="bg-white/10 rounded-xl px-3 py-2 border border-white/10 text-center">
            <div className="text-[10px] uppercase tracking-wider text-rose-200 font-bold">Total Blocked</div>
            <div className="text-lg font-extrabold">{fraudIncidentLogs.length}</div>
          </div>
          <div className="bg-white/10 rounded-xl px-3 py-2 border border-white/10 text-center">
            <div className="text-[10px] uppercase tracking-wider text-indigo-200 font-bold">Seller Blocks</div>
            <div className="text-lg font-extrabold">{sellerIncidentsCount}</div>
          </div>
          <div className="bg-white/10 rounded-xl px-3 py-2 border border-white/10 text-center">
            <div className="text-[10px] uppercase tracking-wider text-amber-200 font-bold">Flagged Buyers</div>
            <div className="text-lg font-extrabold">{flaggedAccounts.length}</div>
          </div>
          <button
            type="button"
            onClick={handleResyncClock}
            disabled={syncingClock}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-extrabold cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingClock ? 'animate-spin' : ''}`} />
            <span>{syncingClock ? 'Syncing...' : 'Sync Server Clock'}</span>
          </button>
        </div>
      </div>

      {/* Scope Switcher */}
      <div className="flex items-center gap-2 flex-wrap">
        {(
          [
            { id: 'all', label: 'All Fraud Protections (12 Active)' },
            { id: 'pnl_catalogue', label: 'P&L & Catalogue Audit (Ind AS · HSN · Margin)' },
            { id: 'regulatory', label: 'Gov & Regulatory Audit (RBI · GST · Labour · Police)' },
            { id: 'seller', label: 'Seller, Vendor & Store Rules (6 Active)' },
            { id: 'customer', label: 'Customer Fraud Rules (6 Active)' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveShieldView(tab.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
              activeShieldView === tab.id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeShieldView === 'pnl_catalogue' && <PnlAndCatalogueAuditSection />}
      {activeShieldView === 'regulatory' && <RegulatoryAuditSection />}

      {actionToast && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2 border ${
            actionToast.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-rose-50 text-rose-900 border-rose-200'
          }`}
        >
          {actionToast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{actionToast.text}</span>
        </div>
      )}

      {/* Seller, Vendor, Brand Seller & Store Active Protections */}
      {(activeShieldView === 'all' || activeShieldView === 'seller') && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-indigo-900 flex items-center gap-1.5">
            <Store className="w-4 h-4 text-indigo-600" />
            Seller, Vendor, Brand Seller &amp; Store Anti-Fraud Rules
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {sellerGuards.map((guard) => (
              <div
                key={guard.title}
                className="bg-white rounded-xl border border-indigo-200/80 p-3.5 shadow-2xs flex items-start gap-3"
              >
                <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center shrink-0">
                  {guard.icon}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-xs font-extrabold text-slate-900 truncate">{guard.title}</h4>
                    <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200">
                      LOCKED
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-snug">{guard.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Customer Active Protections */}
      {(activeShieldView === 'all' || activeShieldView === 'customer') && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Customer Anti-Fraud Rules
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {customerGuards.map((guard) => (
              <div
                key={guard.title}
                className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs flex items-start gap-3"
              >
                <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center shrink-0">
                  {guard.icon}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-xs font-extrabold text-slate-900 truncate">{guard.title}</h4>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                      ON
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-snug">{guard.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Seller / Vendor / Store Compliance & Risk Audit Table */}
      {(activeShieldView === 'all' || activeShieldView === 'seller') && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-indigo-50/50">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Store className="w-4 h-4 text-indigo-600" />
                Seller, Brand Store &amp; Service Store Compliance Audit ({storeComplianceRows.length})
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Tracks locked commission %, RTO/cancellation spikes, unapproved product queue, and blocked rule violations per store.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase tracking-wider">
                  <th className="py-2.5 px-4 font-bold">Store / Seller</th>
                  <th className="py-2.5 px-3 font-bold">Model &amp; Comm</th>
                  <th className="py-2.5 px-3 font-bold text-center">Status</th>
                  <th className="py-2.5 px-3 font-bold text-center">RTO / Cancel %</th>
                  <th className="py-2.5 px-3 font-bold text-center">Pending Review</th>
                  <th className="py-2.5 px-3 font-bold text-center">Blocked Violations</th>
                  {isSuperAdmin && <th className="py-2.5 px-4 font-bold text-right">Governance</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {storeComplianceRows.map((row) => (
                  <tr key={row.outletId} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{row.outletName}</div>
                      <div className="text-[10px] font-mono text-slate-500">{row.outletCode}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-800 uppercase text-[11px]">
                        {row.ownershipModel.replace(/_/g, ' ')}
                      </div>
                      <div className="text-[11px] text-indigo-700 font-bold">
                        {row.commissionRate}% Locked
                      </div>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase border ${
                          row.status === 'active'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : row.status === 'suspended'
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center font-bold">
                      <span className={row.rtoRatePct >= 25 ? 'text-rose-700' : 'text-slate-700'}>
                        {row.rtoRatePct}%
                      </span>
                      <span className="text-[10px] text-slate-400 font-normal block">
                        ({row.rtoOrCancelledCount}/{row.totalOrders})
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center font-bold text-amber-700">
                      {row.pendingApprovalProducts}
                    </td>
                    <td className="py-3 px-3 text-center font-bold">
                      <span className={row.violationCount > 0 ? 'text-rose-700' : 'text-emerald-700'}>
                        {row.violationCount}
                      </span>
                    </td>
                    {isSuperAdmin && (
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleStoreSuspension(row)}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                            row.status === 'suspended'
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : 'bg-rose-600 hover:bg-rose-700 text-white'
                          }`}
                        >
                          {row.status === 'suspended' ? 'Reactivate Store' : 'Suspend & Freeze'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* High-Risk & Auto-Flagged COD Customer Accounts */}
      {(activeShieldView === 'all' || activeShieldView === 'customer') && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Ban className="w-4 h-4 text-rose-600" />
                High-Risk &amp; Flagged COD Customers ({flaggedAccounts.length})
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Customers with RTO / failed deliveries, 2+ open COD orders, blocked fraud attempts, or Segment D restrictions.
              </p>
            </div>
          </div>

          {flaggedAccounts.length === 0 ? (
            <div className="p-8 text-center space-y-1.5">
              <ShieldCheck className="w-8 h-8 text-emerald-500 mx-auto" />
              <p className="text-xs font-bold text-slate-700">No high-risk customer accounts flagged yet.</p>
              <p className="text-[11px] text-slate-500">
                Customers who trigger RTO thresholds, COD spam limits, or blocked fraud attempts will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600 uppercase tracking-wider">
                    <th className="py-2.5 px-4 font-bold">Customer &amp; Phone</th>
                    <th className="py-2.5 px-3 font-bold">Segment</th>
                    <th className="py-2.5 px-3 font-bold text-center">RTO / Failed</th>
                    <th className="py-2.5 px-3 font-bold text-center">Open COD</th>
                    <th className="py-2.5 px-3 font-bold text-center">Blocked Attempts</th>
                    <th className="py-2.5 px-4 font-bold text-right">COD Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {flaggedAccounts.map((acc) => {
                    const segConfig = CUSTOMER_SEGMENT_CONFIGS[acc.segment];
                    const isCodBlocked =
                      acc.segment === 'D' ||
                      acc.rtoCount >= MAX_RTO_COUNT_BEFORE_COD_BLOCK ||
                      acc.openCodCount >= MAX_OPEN_COD_ORDERS_PER_CUSTOMER;

                    return (
                      <tr key={acc.phoneKey} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{acc.customerName}</div>
                          <div className="text-[11px] font-mono text-slate-500">{acc.displayPhone}</div>
                          {acc.segmentReason && (
                            <div className="text-[10px] text-slate-500 mt-0.5 max-w-xs truncate">
                              {acc.segmentReason}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                              acc.segment === 'D'
                                ? 'bg-rose-50 text-rose-800 border-rose-200'
                                : 'bg-slate-100 text-slate-800 border-slate-200'
                            }`}
                          >
                            Seg {acc.segment} · {segConfig?.badgeLabel || acc.segment}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center font-bold">
                          <span className={acc.rtoCount >= MAX_RTO_COUNT_BEFORE_COD_BLOCK ? 'text-rose-700' : 'text-slate-700'}>
                            {acc.rtoCount}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center font-bold">
                          <span className={acc.openCodCount >= MAX_OPEN_COD_ORDERS_PER_CUSTOMER ? 'text-amber-700' : 'text-slate-700'}>
                            {acc.openCodCount}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center font-bold text-rose-700">
                          {acc.incidentCount}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            {isCodBlocked && (
                              <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                                100% COD Locked
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleToggleCodBlock(acc)}
                              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                                acc.segment === 'D'
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                  : 'bg-rose-600 hover:bg-rose-700 text-white'
                              }`}
                            >
                              {acc.segment === 'D' ? 'Restore Trusted' : 'Block COD (Seg D)'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Live Blocked Fraud Incidents Feed */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-amber-600" />
              Blocked Fraud &amp; Rule-Violation Log ({filteredIncidents.length})
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Real-time audit trail of blocked Seller/Store violations (payout theft, self-approval, commission/price tamper, cross-store access) and Customer fraud attempts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search store, phone, order..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs w-48 focus:outline-none focus:ring-1 focus:ring-slate-900"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | FraudIncidentType)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
            >
              <option value="all">All Incident Types</option>
              {(Object.keys(INCIDENT_LABELS) as FraudIncidentType[]).map((k) => (
                <option key={k} value={k}>
                  [{INCIDENT_LABELS[k].scope === 'seller' ? 'Seller' : 'Buyer'}] {INCIDENT_LABELS[k].label}
                </option>
              ))}
            </select>

            <span
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-[11px] font-bold"
              title="Deletion disabled under CERT-In 180-Day Forensic Log Retention Directive (28 Apr 2022)"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>CERT-In 180-Day Log Lock</span>
            </span>
          </div>
        </div>

        {filteredIncidents.length === 0 ? (
          <div className="p-8 text-center space-y-1.5">
            <ShieldCheck className="w-8 h-8 text-emerald-500 mx-auto" />
            <p className="text-xs font-bold text-slate-700">No blocked attempts recorded in this view.</p>
            <p className="text-[11px] text-slate-500">
              All 12 Customer &amp; Seller anti-fraud protections are actively enforcing rules in real time.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
            {filteredIncidents.map((inc) => {
              const badge = INCIDENT_LABELS[inc.type] || {
                label: inc.type,
                scope: 'customer' as const,
                color: 'bg-slate-100 text-slate-800 border-slate-200',
              };
              return (
                <div key={inc.id} className="p-3.5 hover:bg-slate-50/70 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                          badge.scope === 'seller'
                            ? 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}
                      >
                        {badge.scope === 'seller' ? 'Seller/Store' : 'Customer'}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${badge.color}`}>
                        {badge.label}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                          inc.severity === 'high'
                            ? 'bg-rose-600 text-white'
                            : 'bg-amber-500 text-white'
                        }`}
                      >
                        {inc.severity}
                      </span>
                      <span className="text-xs font-extrabold text-slate-900">{inc.summary}</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-snug">{inc.detail}</p>
                    <div className="text-[11px] text-slate-500 flex items-center gap-3 flex-wrap">
                      <span>
                        Actor: <strong className="text-slate-700">{inc.actorName}</strong>
                      </span>
                      {inc.actorPhone && (
                        <span className="font-mono">Phone: {inc.actorPhone}</span>
                      )}
                      {inc.actorEmail && <span>Email: {inc.actorEmail}</span>}
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono shrink-0">
                    {new Date(inc.timestamp).toLocaleString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
