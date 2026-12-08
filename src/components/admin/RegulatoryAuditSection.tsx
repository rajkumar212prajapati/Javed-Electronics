import React, { useMemo, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { formatINR } from '../../utils/currency';
import {
  AGGREGATOR_SOCIAL_SECURITY_FUND_PCT,
  ECOM_GST_TCS_RATE_PCT,
  ECOM_IT_TDS_194O_WITH_PAN_PCT,
  MAX_CLOSED_SYSTEM_PPI_WALLET_BALANCE_INR,
  MAX_LEGAL_CASH_TRANSACTION_INR,
  MAX_LEGAL_DAILY_SHIFT_HOURS,
  MAX_PAYMENT_OF_WAGES_DEDUCTION_PCT,
  PAN_PMLA_CASH_ALERT_THRESHOLD_INR,
  RegulatoryAuthority,
  downloadStatutoryInspectionReportJson,
  isHighValueElectronicsProduct,
  isValidBankAccount,
  isValidIndianPan,
  loadGstCreditNotes,
  loadStatutoryAuditLogs,
  resolveSupplierStateFromSettings,
} from '../../utils/statutoryCompliance';
import {
  Landmark,
  FileSpreadsheet,
  Users,
  Shield,
  Download,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Receipt,
  Fingerprint,
  BadgeCheck,
  RefreshCw,
} from 'lucide-react';

const AUTHORITY_BADGE: Record<RegulatoryAuthority, { label: string; cls: string }> = {
  RBI_AML_269ST: { label: 'RBI / Sec 269ST / PMLA', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
  GST_INCOME_TAX: { label: 'GST / Income Tax', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  LABOUR_SOCIAL_SECURITY: { label: 'Labour / Social Security', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  POLICE_CERT_IN: { label: 'Police / CERT-In', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
};

export const RegulatoryAuditSection: React.FC = () => {
  const { orders, outlets, settings, storePayoutRequests, ridersList, riderPayouts } = useStore();
  const [refreshTick, setRefreshTick] = useState(0);
  const [authorityFilter, setAuthorityFilter] = useState<'all' | RegulatoryAuthority>('all');
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const supplierState = useMemo(() => resolveSupplierStateFromSettings(settings), [settings]);

  const auditLogs = useMemo(() => {
    void refreshTick;
    return loadStatutoryAuditLogs();
  }, [refreshTick]);

  const creditNotes = useMemo(() => {
    void refreshTick;
    return loadGstCreditNotes();
  }, [refreshTick]);

  // 1. RBI / Income Tax Sec 269ST & PMLA Cash Analysis
  const cashAudit = useMemo(() => {
    const activeCashOrders = orders.filter(
      (o) => o.orderStatus !== 'cancelled' && (o.paymentMethod === 'cod' || o.paymentMethod === 'cash')
    );
    const highValueCashOrders = activeCashOrders.filter(
      (o) => (o.codBalanceOnDelivery ?? o.finalTotal) >= PAN_PMLA_CASH_ALERT_THRESHOLD_INR
    );
    const illegal269StOrders = activeCashOrders.filter(
      (o) => (o.codBalanceOnDelivery ?? o.finalTotal) > MAX_LEGAL_CASH_TRANSACTION_INR
    );
    return {
      totalCashOrders: activeCashOrders.length,
      highValueCashOrders,
      illegal269StOrders,
    };
  }, [orders]);

  // 2. GST Sec 52 TCS & Income Tax Sec 194-O TDS Analysis across Marketplace Sellers
  const taxAudit = useMemo(() => {
    const nonCocoOutlets = outlets.filter((o) => (o.ownershipModel || 'coco').toLowerCase() !== 'coco');
    const missingPanOutlets = nonCocoOutlets.filter((o) => {
      const derivedPan = o.pan || (o.gstin && o.gstin.length >= 12 ? o.gstin.slice(2, 12) : undefined);
      return !isValidIndianPan(derivedPan);
    });
    const totalTcs = storePayoutRequests.reduce((s, r) => s + (r.gstTcsAmount || 0), 0);
    const totalTds194O = storePayoutRequests.reduce((s, r) => s + (r.tds194OAmount || 0), 0);
    const totalCreditNoteTaxReversed = creditNotes.reduce((s, cn) => s + cn.totalTaxReversed, 0);
    const gstinPrefixMismatch =
      settings.gstin && settings.gstStateCode
        ? settings.gstin.trim().slice(0, 2) !== settings.gstStateCode.trim()
        : false;

    return {
      nonCocoCount: nonCocoOutlets.length,
      missingPanOutletsCount: missingPanOutlets.length,
      totalTcs,
      totalTds194O,
      totalCreditNoteTaxReversed: Math.round(totalCreditNoteTaxReversed),
      gstinPrefixMismatch,
    };
  }, [outlets, storePayoutRequests, creditNotes, settings.gstin, settings.gstStateCode]);

  // 3. Labour Law, Gig-Worker KYC & Code on Social Security 2020 Analysis
  const labourAudit = useMemo(() => {
    const rows = ridersList.map((r) => {
      const bankOk = isValidBankAccount(r.bankAccountNo, r.ifscCode);
      const panOk = isValidIndianPan(r.panNumber);
      const aadhaarDigits = (r.aadharNumber || '').replace(/\D/g, '');
      const aadhaarOk = aadhaarDigits.length >= 12;
      const gross = r.earnings?.totalEarnings ?? r.earnings?.total ?? 0;
      const welfareAccrual = Math.round((gross * AGGREGATOR_SOCIAL_SECURITY_FUND_PCT) / 100);
      return {
        id: r.id,
        name: r.name,
        phone: r.phone,
        outletName: r.outletName,
        bankOk,
        panOk,
        aadhaarOk,
        aadhaarMasked: aadhaarOk ? `XXXX-XXXX-${aadhaarDigits.slice(-4)}` : 'Pending',
        gross,
        welfareAccrual,
        codCashInHand: r.codCashInHand || 0,
      };
    });

    const totalWelfareAccrual =
      rows.reduce((s, r) => s + r.welfareAccrual, 0) +
      riderPayouts.reduce(
        (s, p) => s + Math.round(((p.breakdown?.grossEarnings || 0) * AGGREGATOR_SOCIAL_SECURITY_FUND_PCT) / 100),
        0
      );

    return {
      rows,
      bankPendingCount: rows.filter((r) => !r.bankOk).length,
      panPendingCount: rows.filter((r) => !r.panOk).length,
      aadhaarPendingCount: rows.filter((r) => !r.aadhaarOk).length,
      totalWelfareAccrual,
    };
  }, [ridersList, riderPayouts]);

  // 4. Police / Anti-Theft Electronics IMEI/Serial Traceability Check
  const policeTraceability = useMemo(() => {
    let highValueItemsCount = 0;
    let itemsWithSerialOrImei = 0;
    for (const ord of orders) {
      if (ord.orderStatus === 'cancelled') continue;
      for (const item of ord.items) {
        if (isHighValueElectronicsProduct(undefined, item.unitPrice)) {
          highValueItemsCount += 1;
          if (item.imeiNumber || item.serialNumber) {
            itemsWithSerialOrImei += 1;
          }
        }
      }
    }
    return { highValueItemsCount, itemsWithSerialOrImei };
  }, [orders]);

  const filteredAuditLogs = useMemo(() => {
    if (authorityFilter === 'all') return auditLogs;
    return auditLogs.filter((l) => l.authority === authorityFilter);
  }, [auditLogs, authorityFilter]);

  const handleExportReport = () => {
    const filename = downloadStatutoryInspectionReportJson({
      legalBusinessName: settings.gstLegalBusinessName || 'JAVED ELECTRONICS PRIVATE LIMITED',
      gstin: supplierState.gstin,
      supplierState: supplierState.formattedState,
      auditLogs,
      creditNotes,
      highValueCashOrdersCount: cashAudit.highValueCashOrders.length,
      nonCocoPayoutTcsTotal: taxAudit.totalTcs,
      nonCocoPayoutTdsTotal: taxAudit.totalTds194O,
      riderSocialSecurityAccrual: labourAudit.totalWelfareAccrual,
    });
    setExportMessage(`Exported regulatory inspection package: ${filename}`);
    window.setTimeout(() => setExportMessage(null), 5000);
  };

  return (
    <div className="space-y-5">
      {/* Top Authority Inspection Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-extrabold uppercase tracking-wider">
              <Landmark className="w-3 h-3" />
              Multi-Authority Statutory Inspection
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
              <Lock className="w-3 h-3" />
              CERT-In 180-Day &amp; CGST Sec 36 Retention Lock Active
            </span>
          </div>
          <h3 className="text-base font-extrabold text-slate-900">
            RBI · GST &amp; Accounts · Labour Law · Police / Cybercrime Audit Center
          </h3>
          <p className="text-xs text-slate-600">
            Live statutory controls for Supplier GSTIN <strong className="font-mono">{supplierState.gstin}</strong> ({supplierState.formattedState}). Export tamper-evident inspection JSON for any government authority.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => setRefreshTick((t) => t + 1)}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleExportReport}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Inspection Bundle (.JSON)</span>
          </button>
        </div>
      </div>

      {exportMessage && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{exportMessage}</span>
        </div>
      )}

      {/* 4 Regulatory Authority Scorecards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 1. RBI & Income Tax Sec 269ST / PMLA */}
        <div className="bg-white rounded-2xl border border-blue-200 p-4 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center">
                <Landmark className="w-4 h-4 text-blue-700" />
              </div>
              <div>
                <h4 className="text-xs font-extrabold text-slate-900">1. RBI Guidelines &amp; Income Tax Sec 269ST / PMLA</h4>
                <p className="text-[10px] text-slate-500">Cash/COD ceiling, Closed-System PPI cap &amp; PA/PG settlement hygiene</p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-extrabold">
              ENFORCED
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
              <span className="text-slate-500 block">Sec 269ST Cash/COD Cap</span>
              <strong className="text-slate-900 font-mono">
                ≤ {formatINR(MAX_LEGAL_CASH_TRANSACTION_INR)} / day
              </strong>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
              <span className="text-slate-500 block">JE Cash Closed-PPI Cap</span>
              <strong className="text-slate-900 font-mono">
                ≤ {formatINR(MAX_CLOSED_SYSTEM_PPI_WALLET_BALANCE_INR)} (Non-Cash)
              </strong>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
              <span className="text-slate-500 block">Rule 114B Cash ≥ ₹50k Flags</span>
              <strong className={cashAudit.highValueCashOrders.length > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                {cashAudit.highValueCashOrders.length} order(s) flagged
              </strong>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
              <span className="text-slate-500 block">Sec 269ST Breach Orders</span>
              <strong className={cashAudit.illegal269StOrders.length > 0 ? 'text-rose-700' : 'text-emerald-700'}>
                {cashAudit.illegal269StOrders.length} (Hard-Blocked)
              </strong>
            </div>
          </div>
        </div>

        {/* 2. GST & Statutory Accounts */}
        <div className="bg-white rounded-2xl border border-emerald-200 p-4 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              </div>
              <div>
                <h4 className="text-xs font-extrabold text-slate-900">2. GST &amp; Statutory Accounts (CGST Act 2017)</h4>
                <p className="text-[10px] text-slate-500">Dynamic State Code, Sec 52 TCS, Sec 194-O TDS &amp; Sec 34 Credit Notes</p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-extrabold">
              {supplierState.formattedState}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
              <span className="text-slate-500 block">E-Com GST TCS (Sec 52 @ {ECOM_GST_TCS_RATE_PCT}%)</span>
              <strong className="text-slate-900 font-mono">{formatINR(taxAudit.totalTcs)}</strong>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
              <span className="text-slate-500 block">IT TDS 194-O ({ECOM_IT_TDS_194O_WITH_PAN_PCT}% / 5%)</span>
              <strong className="text-slate-900 font-mono">{formatINR(taxAudit.totalTds194O)}</strong>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
              <span className="text-slate-500 block">CGST Sec 34 Credit Notes</span>
              <strong className="text-indigo-800 font-mono">
                {creditNotes.length} ({formatINR(taxAudit.totalCreditNoteTaxReversed)} tax)
              </strong>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
              <span className="text-slate-500 block">Non-COCO Sellers Missing PAN</span>
              <strong className={taxAudit.missingPanOutletsCount > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                {taxAudit.missingPanOutletsCount} / {taxAudit.nonCocoCount}
              </strong>
            </div>
          </div>
        </div>

        {/* 3. Labour Law & Gig-Worker Social Security */}
        <div className="bg-white rounded-2xl border border-amber-200 p-4 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center">
                <Users className="w-4 h-4 text-amber-700" />
              </div>
              <div>
                <h4 className="text-xs font-extrabold text-slate-900">3. Labour Law &amp; Gig-Worker Protection</h4>
                <p className="text-[10px] text-slate-500">Social Security Code 2020, Payment of Wages Sec 7(3) &amp; Shift Caps</p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-extrabold">
              MAX {MAX_LEGAL_DAILY_SHIFT_HOURS}H / DAY
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
              <span className="text-slate-500 block">Social Security Fund ({AGGREGATOR_SOCIAL_SECURITY_FUND_PCT}%)</span>
              <strong className="text-slate-900 font-mono">{formatINR(labourAudit.totalWelfareAccrual)}</strong>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
              <span className="text-slate-500 block">Payment of Wages Deduction Cap</span>
              <strong className="text-emerald-700">≤ {MAX_PAYMENT_OF_WAGES_DEDUCTION_PCT}% Hard Cap</strong>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
              <span className="text-slate-500 block">Riders Missing Bank KYC</span>
              <strong className={labourAudit.bankPendingCount > 0 ? 'text-rose-700' : 'text-emerald-700'}>
                {labourAudit.bankPendingCount} / {labourAudit.rows.length} (Blocked on Payout)
              </strong>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
              <span className="text-slate-500 block">Riders Missing PAN (Sec 206AA)</span>
              <strong className={labourAudit.panPendingCount > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                {labourAudit.panPendingCount} (20% TDS Applied)
              </strong>
            </div>
          </div>
        </div>

        {/* 4. Police, Cybercrime & CERT-In 180-Day Forensic Retention */}
        <div className="bg-white rounded-2xl border border-rose-200 p-4 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center">
                <Shield className="w-4 h-4 text-rose-700" />
              </div>
              <div>
                <h4 className="text-xs font-extrabold text-slate-900">4. Police, Cybercrime &amp; CERT-In Forensics</h4>
                <p className="text-[10px] text-slate-500">180-day immutable ICT logs, Evidence Wipe Lock &amp; IMEI Traceability</p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200 text-[10px] font-extrabold">
              180-DAY LOCK
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
              <span className="text-slate-500 block">Immutable Audit Log Entries</span>
              <strong className="text-slate-900 font-mono">{auditLogs.length} (Hash-Chained)</strong>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
              <span className="text-slate-500 block">Evidence Deletion Guard</span>
              <strong className="text-emerald-700">Protected on Wipe/Reset</strong>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
              <span className="text-slate-500 block">High-Value Items w/ IMEI/SN</span>
              <strong className="text-slate-900 font-mono">
                {policeTraceability.itemsWithSerialOrImei} / {policeTraceability.highValueItemsCount}
              </strong>
            </div>
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
              <span className="text-slate-500 block">Doorstep Aadhaar KYC Pending</span>
              <strong className={labourAudit.aadhaarPendingCount > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                {labourAudit.aadhaarPendingCount} staff
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* Gig-Worker / Rider KYC & Labour Law Inspection Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-amber-50/50 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
              <BadgeCheck className="w-4 h-4 text-amber-700" />
              Doorstep Workforce KYC, Police Verification &amp; Social Security Register ({labourAudit.rows.length})
            </h4>
            <p className="text-[11px] text-slate-500">
              Placeholder bank accounts &amp; fake PANs are blocked. Missing PAN triggers statutory 20% TDS under Sec 206AA.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] text-slate-600 uppercase">
                <th className="py-2 px-4 font-bold">Rider / Doorstep Staff</th>
                <th className="py-2 px-3 font-bold">Aadhaar / ID KYC</th>
                <th className="py-2 px-3 font-bold">Bank A/C + IFSC</th>
                <th className="py-2 px-3 font-bold">PAN / TDS Slab</th>
                <th className="py-2 px-4 font-bold text-right">Social Security (1.5%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {labourAudit.rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/60">
                  <td className="py-2.5 px-4">
                    <div className="font-bold text-slate-900">{r.name}</div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      {r.phone} · {r.outletName}
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border ${
                        r.aadhaarOk
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {r.aadhaarOk ? `KYC OK (${r.aadhaarMasked})` : 'Aadhaar/PVC Pending'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border ${
                        r.bankOk
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-rose-50 text-rose-800 border-rose-200'
                      }`}
                    >
                      {r.bankOk ? 'Verified Bank' : 'Missing — Payout Blocked'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border ${
                        r.panOk
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {r.panOk ? 'PAN Valid (1% TDS)' : 'No PAN (20% Sec 206AA)'}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-800">
                    {formatINR(r.welfareAccrual)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* CGST Section 34 Credit Notes Register */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-indigo-50/50">
          <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <Receipt className="w-4 h-4 text-indigo-700" />
            CGST Section 34 Credit Notes Register (Auto-Generated on Return Refunds — {creditNotes.length})
          </h4>
        </div>
        {creditNotes.length === 0 ? (
          <div className="p-5 text-center text-xs text-slate-500">
            No GST Credit Notes issued yet. Every settled return refund automatically generates a sequential Sec 34 Credit Note here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] text-slate-600 uppercase">
                  <th className="py-2 px-4 font-bold">Credit Note #</th>
                  <th className="py-2 px-3 font-bold">Original Invoice / Order</th>
                  <th className="py-2 px-3 font-bold">Customer &amp; POS</th>
                  <th className="py-2 px-3 font-bold text-right">Tax Reversed</th>
                  <th className="py-2 px-4 font-bold text-right">Refund Gross</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {creditNotes.map((cn) => (
                  <tr key={cn.creditNoteNumber} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-4 font-mono font-bold text-indigo-800">{cn.creditNoteNumber}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">
                      {cn.originalInvoiceNumber} ({cn.orderId})
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{cn.customerName}</div>
                      <div className="text-[10px] text-slate-500">{cn.placeOfSupply}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                      {formatINR(cn.totalTaxReversed)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900">
                      {formatINR(cn.grossRefundAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Immutable CERT-In 180-Day Statutory Audit Trail */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
              <Fingerprint className="w-4 h-4 text-rose-700" />
              CERT-In 180-Day Immutable Statutory Audit Trail ({filteredAuditLogs.length})
            </h4>
            <p className="text-[11px] text-slate-500">
              Append-only hash-chained forensic log protected against casual deletion &amp; factory resets.
            </p>
          </div>
          <select
            value={authorityFilter}
            onChange={(e) => setAuthorityFilter(e.target.value as 'all' | RegulatoryAuthority)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
          >
            <option value="all">All Authorities</option>
            <option value="RBI_AML_269ST">RBI / Sec 269ST / PMLA</option>
            <option value="GST_INCOME_TAX">GST &amp; Income Tax</option>
            <option value="LABOUR_SOCIAL_SECURITY">Labour &amp; Social Security</option>
            <option value="POLICE_CERT_IN">Police &amp; CERT-In</option>
          </select>
        </div>

        {filteredAuditLogs.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 space-y-1">
            <AlertTriangle className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="font-semibold text-slate-700">No statutory events logged yet in this session.</p>
            <p>
              High-value cash/COD checks, Sec 269ST blocks, GST Credit Notes, TCS/TDS payout deductions, rider KYC blocks &amp; backup/reset events are automatically recorded here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
            {filteredAuditLogs.map((log) => {
              const authBadge = AUTHORITY_BADGE[log.authority];
              return (
                <div key={log.id} className="p-3.5 hover:bg-slate-50/70 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${authBadge.cls}`}>
                        {authBadge.label}
                      </span>
                      <span className="font-mono text-[10px] font-bold text-slate-600">{log.eventType}</span>
                      {log.referenceId && (
                        <span className="font-mono text-[10px] text-slate-500">Ref: {log.referenceId}</span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-slate-900">{log.summary}</p>
                    <div className="text-[10px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span>Legal Basis: {log.legalBasis}</span>
                      <span className="font-mono text-slate-400">{log.integrityHash}</span>
                    </div>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono shrink-0 text-right">
                    <div>{new Date(log.timestamp).toLocaleString('en-IN')}</div>
                    <div className="text-slate-500">{log.actorName}</div>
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
