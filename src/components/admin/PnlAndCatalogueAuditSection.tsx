import React, { useMemo, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { formatINR } from '../../utils/currency';
import {
  CatalogueIssueType,
  computeBundleMaxBuildableStock,
  computeBundleRequiredMaxGstRate,
  computeTruePnlStatement,
  downloadPnlAndCatalogueAuditJson,
  runFullCatalogueAudit,
  suggestCorrectHsnForProduct,
} from '../../utils/pnlAndCatalogueAudit';
import {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle2,
  PackageSearch,
  Wrench,
  Download,
  Calculator,
  Layers,
  Tag,
  ShieldAlert,
  Store,
} from 'lucide-react';

const ISSUE_META: Record<CatalogueIssueType, { label: string; badge: string }> = {
  negative_real_margin: { label: 'Loss After GST', badge: 'bg-rose-100 text-rose-900 border-rose-300' },
  pricing_ladder_violation: { label: 'Pricing Violation', badge: 'bg-rose-100 text-rose-800 border-rose-200' },
  duplicate_sku: { label: 'Duplicate SKU', badge: 'bg-rose-100 text-rose-800 border-rose-200' },
  duplicate_barcode: { label: 'Duplicate EAN', badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  missing_or_wrong_hsn: { label: 'HSN Defect', badge: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  mixed_supply_gst_mismatch: { label: 'Bundle GST Sec 8(b)', badge: 'bg-rose-100 text-rose-900 border-rose-300' },
  phantom_bundle_stock: { label: 'Phantom Bundle Stock', badge: 'bg-orange-100 text-orange-900 border-orange-300' },
  content_incomplete: { label: 'Incomplete Listing', badge: 'bg-amber-50 text-amber-800 border-amber-200' },
  orphaned_category: { label: 'Orphaned Category', badge: 'bg-slate-100 text-slate-800 border-slate-300' },
};

export const PnlAndCatalogueAuditSection: React.FC = () => {
  const {
    orders,
    products,
    categories,
    outlets,
    wmsBins,
    fbaInboundRequests,
    storeChargeSettings,
    updateProduct,
    currentRole,
  } = useStore();

  const [issueFilter, setIssueFilter] = useState<'all' | CatalogueIssueType>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'warning'>('all');
  const [statusToast, setStatusToast] = useState<string | null>(null);

  const canAutoRepair =
    currentRole === 'super_admin' ||
    currentRole === 'catalogue_manager' ||
    currentRole === 'catalogue_staff';

  const pnl = useMemo(
    () =>
      computeTruePnlStatement({
        orders,
        products,
        outlets,
        wmsBins,
        fbaInboundRequests,
        storeChargeSettings,
      }),
    [orders, products, outlets, wmsBins, fbaInboundRequests, storeChargeSettings]
  );

  const catAudit = useMemo(
    () => runFullCatalogueAudit({ products, categories }),
    [products, categories]
  );

  const filteredIssues = useMemo(() => {
    return catAudit.issues.filter((it) => {
      if (issueFilter !== 'all' && it.type !== issueFilter) return false;
      if (severityFilter !== 'all' && it.severity !== severityFilter) return false;
      return true;
    });
  }, [catAudit.issues, issueFilter, severityFilter]);

  const showNotice = (msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => setStatusToast(null), 5000);
  };

  // 1-Click Safe Repair: Auto-assign missing/mismatched HSN codes
  const handleAutoFixHsn = () => {
    if (!canAutoRepair) return;
    let fixed = 0;
    for (const p of products) {
      const suggested = suggestCorrectHsnForProduct(p);
      const currentHsn = (p.hsnCode || '').trim();
      const needsFix =
        !currentHsn ||
        !/^\d{4,8}$/.test(currentHsn) ||
        (currentHsn === '8517' && suggested.hsnCode !== '8517');
      if (needsFix) {
        updateProduct({ ...p, hsnCode: suggested.hsnCode });
        fixed += 1;
      }
    }
    showNotice(
      fixed > 0
        ? `Auto-repaired HSN codes on ${fixed} SKU(s) for GSTR-1 Table 12 accuracy.`
        : 'All SKUs already have valid category-aligned HSN codes.'
    );
  };

  // 1-Click Safe Repair: Sync Mixed-Supply Bundle Max GST (CGST Sec 8(b)) & Clamp Phantom Bundle Stock
  const handleAutoFixBundles = () => {
    if (!canAutoRepair) return;
    const productById = new Map(products.map((p) => [p.id, p]));
    let fixed = 0;
    for (const p of products) {
      if (!p.isBundle || !p.bundleItems || p.bundleItems.length === 0) continue;
      const reqGst = computeBundleRequiredMaxGstRate(p, productById);
      const maxStock = computeBundleMaxBuildableStock(p, productById);
      let changed = false;
      const next = { ...p, stock: { ...p.stock } };
      if (reqGst !== null && (p.gstRate || 0) < reqGst) {
        next.gstRate = reqGst;
        changed = true;
      }
      if (maxStock !== null && (p.stock?.onHand || 0) > maxStock) {
        next.stock.onHand = maxStock;
        changed = true;
      }
      if (changed) {
        updateProduct(next);
        fixed += 1;
      }
    }
    showNotice(
      fixed > 0
        ? `Repaired ${fixed} bundle SKU(s): synced CGST Sec 8(b) max GST slab & clamped phantom stock to buildable inventory.`
        : 'All bundle SKUs already pass Mixed-Supply GST and component stock checks.'
    );
  };

  const handleExportAudit = () => {
    const file = downloadPnlAndCatalogueAuditJson({ pnl, catalogue: catAudit });
    showNotice(`Exported P&L + Catalogue Audit Report: ${file}`);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-indigo-950 text-white text-[10px] font-extrabold uppercase tracking-wider">
              <Calculator className="w-3 h-3" />
              Financial Controller (P&amp;L) &amp; Catalogue Auditor
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
              Ind AS 115 Ex-GST · Ind AS 2 Cost DEQ · CGST Sec 8(b)
            </span>
          </div>
          <h3 className="text-base font-extrabold text-slate-900">
            True Accrual P&amp;L Waterfall &amp; Catalogue Health Inspection
          </h3>
          <p className="text-xs text-slate-600">
            Eliminates GST-inflated profit illusions, separates COCO vs Marketplace economics, values DEQ at cost, and audits every SKU for real margin, HSN, duplicates &amp; phantom bundle stock.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportAudit}
          className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 self-start md:self-center"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Audit JSON</span>
        </button>
      </div>

      {statusToast && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{statusToast}</span>
        </div>
      )}

      {/* PART 1: TRUE ACCRUAL P&L WATERFALL */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
              {pnl.trueNetProfit >= 0 ? (
                <TrendingUp className="w-4 h-4 text-emerald-600" />
              ) : (
                <TrendingDown className="w-4 h-4 text-rose-600" />
              )}
              1. True Accrual P&amp;L Statement (All-Time Orders: {pnl.totalOrders})
            </h4>
            <p className="text-[11px] text-slate-500">
              Strips Output GST, excludes Cancelled/Refunded revenue, applies active-qty COGS, and deducts PG MDR (2%), Free Shipping Subsidy, RTO Logistics Burn &amp; DEQ Write-Off (at Cost).
            </p>
          </div>
          {pnl.profitOverstatementVariance > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-[11px] font-extrabold">
              Prevented {formatINR(pnl.profitOverstatementVariance)} Naive GST-Inclusive Profit Overstatement
            </span>
          )}
        </div>

        <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
            <span className="text-[10px] font-bold uppercase text-slate-500 block">Gross GMV (Incl. Tax)</span>
            <strong className="text-base font-extrabold text-slate-900 font-mono">{formatINR(pnl.grossGmv)}</strong>
            <span className="text-[10px] text-slate-500 block mt-0.5">
              Cancel/RTO/Refund: -{formatINR(pnl.cancelledAndRefundedDeduction)}
            </span>
          </div>

          <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-3">
            <span className="text-[10px] font-bold uppercase text-blue-700 block">Net Revenue (Ex-GST)</span>
            <strong className="text-base font-extrabold text-blue-950 font-mono">
              {formatINR(pnl.netRevenueExGst)}
            </strong>
            <span className="text-[10px] text-blue-700 block mt-0.5">
              Output GST Stripped: -{formatINR(pnl.outputGstLiability)}
            </span>
          </div>

          <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-3">
            <span className="text-[10px] font-bold uppercase text-indigo-700 block">Gross Profit (Ex-GST)</span>
            <strong className="text-base font-extrabold text-indigo-950 font-mono">
              {formatINR(pnl.grossProfit)}
            </strong>
            <span className="text-[10px] text-indigo-700 block mt-0.5">
              COGS: -{formatINR(pnl.totalCogs)} ({pnl.grossMarginPct}% GM)
            </span>
          </div>

          <div
            className={`rounded-xl border p-3 ${
              pnl.trueNetProfit >= 0
                ? 'bg-emerald-50 border-emerald-300'
                : 'bg-rose-50 border-rose-300'
            }`}
          >
            <span
              className={`text-[10px] font-bold uppercase block ${
                pnl.trueNetProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              True Net EBITDA / Profit
            </span>
            <strong
              className={`text-base font-extrabold font-mono ${
                pnl.trueNetProfit >= 0 ? 'text-emerald-900' : 'text-rose-900'
              }`}
            >
              {formatINR(pnl.trueNetProfit)}
            </strong>
            <span
              className={`text-[10px] font-bold block mt-0.5 ${
                pnl.trueNetProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              Net Margin: {pnl.trueNetMarginPct}% · OPEX: -{formatINR(pnl.totalOperatingExpenses)}
            </span>
          </div>
        </div>

        {/* OPEX & Accounting Leak Breakdown */}
        <div className="px-4 pb-4 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
          <div className="rounded-lg border border-slate-200 px-3 py-2 flex items-center justify-between">
            <span className="text-slate-600">PG MDR (2% Prepaid)</span>
            <strong className="font-mono text-rose-700">-{formatINR(pnl.pgMdrExpense)}</strong>
          </div>
          <div className="rounded-lg border border-slate-200 px-3 py-2 flex items-center justify-between">
            <span className="text-slate-600">Free Delivery Subsidy</span>
            <strong className="font-mono text-rose-700">-{formatINR(pnl.logisticsAndDeliverySubsidy)}</strong>
          </div>
          <div className="rounded-lg border border-slate-200 px-3 py-2 flex items-center justify-between">
            <span className="text-slate-600">RTO Reverse Logistics</span>
            <strong className="font-mono text-rose-700">-{formatINR(pnl.rtoReverseLogisticsLoss)}</strong>
          </div>
          <div className="rounded-lg border border-slate-200 px-3 py-2 flex items-center justify-between">
            <span className="text-slate-600">DEQ Write-Off (At Cost)</span>
            <strong className="font-mono text-rose-700">-{formatINR(pnl.deqWriteOffAtCost)}</strong>
          </div>
        </div>

        {/* Per-Store P&L Table */}
        <div className="border-t border-slate-200 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] text-slate-600 uppercase">
                <th className="py-2 px-4 font-bold">Store / Model</th>
                <th className="py-2 px-3 font-bold text-center">Orders / RTO</th>
                <th className="py-2 px-3 font-bold text-right">Gross GMV</th>
                <th className="py-2 px-3 font-bold text-right">Net Rev (Ex-GST)</th>
                <th className="py-2 px-3 font-bold text-right">COGS + OPEX</th>
                <th className="py-2 px-4 font-bold text-right">True Net P&amp;L</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pnl.storeBreakdown.map((st) => (
                <tr key={st.outletId} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Store className="w-3.5 h-3.5 text-slate-400" />
                      <span>{st.outletName}</span>
                    </div>
                    <span className="text-[10px] font-bold uppercase text-indigo-700">
                      {st.ownershipModel} {st.ownershipModel.toUpperCase() === 'COCO' ? '(Inventory P&L)' : '(Commission P&L)'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono">
                    {st.ordersCount} / <span className={st.rtoCount > 0 ? 'text-rose-700 font-bold' : ''}>{st.rtoCount}</span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-700">{formatINR(st.grossGmv)}</td>
                  <td className="py-2.5 px-3 text-right font-mono font-semibold text-blue-900">
                    {formatINR(st.netRevenueExGst)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-600">
                    {formatINR(st.cogs + st.opexAndRto)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-extrabold">
                    <span className={st.trueNetProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                      {formatINR(st.trueNetProfit)} ({st.netMarginPct}%)
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* PART 2: CATALOGUE QUALITY & INTEGRITY AUDITOR */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 bg-indigo-50/50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
              <PackageSearch className="w-4 h-4 text-indigo-700" />
              2. Catalogue Quality, Pricing, HSN &amp; Bundle Audit ({catAudit.totalSkus} SKUs)
            </h4>
            <p className="text-[11px] text-slate-600">
              Health Score:{' '}
              <strong className={catAudit.healthScore >= 80 ? 'text-emerald-700' : 'text-rose-700'}>
                {catAudit.healthScore}/100
              </strong>{' '}
              · {catAudit.criticalCount} Critical Defect(s) · {catAudit.warningCount} Warning(s)
            </p>
          </div>

          {canAutoRepair && (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleAutoFixHsn}
                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Tag className="w-3.5 h-3.5" />
                <span>Auto-Fix HSN ({catAudit.missingOrWrongHsnCount})</span>
              </button>
              <button
                type="button"
                onClick={handleAutoFixBundles}
                className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>
                  Repair Bundles ({catAudit.mixedSupplyGstIssueCount + catAudit.phantomBundleStockCount})
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Catalogue Defect Summary Strip */}
        <div className="p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 border-b border-slate-100">
          {[
            { label: 'Health Score', value: `${catAudit.healthScore}/100`, bad: catAudit.healthScore < 80 },
            { label: 'Loss After GST', value: catAudit.lossMakingSkusCount, bad: catAudit.lossMakingSkusCount > 0 },
            { label: 'Duplicate SKUs', value: catAudit.duplicateSkuCount, bad: catAudit.duplicateSkuCount > 0 },
            { label: 'HSN Defects', value: catAudit.missingOrWrongHsnCount, bad: catAudit.missingOrWrongHsnCount > 0 },
            { label: 'Bundle GST / Stock', value: catAudit.mixedSupplyGstIssueCount + catAudit.phantomBundleStockCount, bad: catAudit.mixedSupplyGstIssueCount + catAudit.phantomBundleStockCount > 0 },
            { label: 'Incomplete SKUs', value: catAudit.incompleteContentCount, bad: catAudit.incompleteContentCount > 0 },
          ].map((card) => (
            <div
              key={card.label}
              className={`rounded-xl border p-2.5 text-center ${
                card.bad ? 'bg-rose-50/70 border-rose-200' : 'bg-emerald-50/60 border-emerald-200'
              }`}
            >
              <span className="text-[10px] font-bold uppercase text-slate-600 block">{card.label}</span>
              <strong className={`text-base font-extrabold font-mono ${card.bad ? 'text-rose-800' : 'text-emerald-800'}`}>
                {card.value}
              </strong>
            </div>
          ))}
        </div>

        {/* Filter Bar */}
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
            Live SKU Defect Register ({filteredIssues.length})
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as 'all' | 'critical' | 'warning')}
              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical Only</option>
              <option value="warning">Warnings Only</option>
            </select>
            <select
              value={issueFilter}
              onChange={(e) => setIssueFilter(e.target.value as 'all' | CatalogueIssueType)}
              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
            >
              <option value="all">All Defect Types</option>
              {(Object.keys(ISSUE_META) as CatalogueIssueType[]).map((k) => (
                <option key={k} value={k}>
                  {ISSUE_META[k].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredIssues.length === 0 ? (
          <div className="p-8 text-center space-y-1.5">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
            <p className="text-xs font-bold text-slate-700">Zero catalogue issues in this filter!</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
            {filteredIssues.map((issue, idx) => {
              const meta = ISSUE_META[issue.type];
              return (
                <div
                  key={`${issue.productId}-${issue.type}-${idx}`}
                  className="p-3.5 hover:bg-slate-50/70 flex flex-col sm:flex-row sm:items-start justify-between gap-2"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                          issue.severity === 'critical'
                            ? 'bg-rose-600 text-white'
                            : 'bg-amber-500 text-white'
                        }`}
                      >
                        {issue.severity}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${meta.badge}`}>
                        {meta.label}
                      </span>
                      <span className="font-mono text-[11px] font-bold text-slate-700">{issue.sku}</span>
                      <span className="text-xs font-extrabold text-slate-900 truncate">{issue.productName}</span>
                    </div>
                    <p className="text-xs text-slate-700">{issue.message}</p>
                    <p className="text-[11px] text-indigo-700 font-semibold flex items-center gap-1">
                      <Wrench className="w-3 h-3 shrink-0" />
                      <span>Fix: {issue.recommendation}</span>
                    </p>
                  </div>
                  {issue.autoFixable && (
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold shrink-0 self-start">
                      Auto-Fixable
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
