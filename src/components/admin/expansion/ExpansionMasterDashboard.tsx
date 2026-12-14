import React, { useMemo } from 'react';
import {
  Building2,
  Filter,
  FolderOpen,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  APPROVED_LAUNCH_STAGES,
  WORKFLOW_STAGES,
  type DarkStoreBusinessModelType,
} from '../../../types/darkStoreExpansion';
import type {
  ExpansionPlanFilters,
  ExpansionPlanSummaryItem,
  ExpansionPortfolioKpis,
} from '../../../services/darkStoreExpansionService';
import { formatCompactInr, formatInr, formatNum, getStageMeta, getStageTextTone } from './formatters';

interface ExpansionMasterDashboardProps {
  kpis: ExpansionPortfolioKpis;
  items: ExpansionPlanSummaryItem[];
  filters: ExpansionPlanFilters;
  loading: boolean;
  canCreate: boolean;
  canDelete: boolean;
  onChangeFilters: (next: ExpansionPlanFilters) => void;
  onResetFilters: () => void;
  onRefresh: () => void;
  onCreateNew: () => void;
  onOpenPlan: (planId: string) => void;
  onDeletePlan: (planId: string, planningId: string) => void;
}

export const ExpansionMasterDashboard: React.FC<ExpansionMasterDashboardProps> = ({
  kpis,
  items,
  filters,
  loading,
  canCreate,
  canDelete,
  onChangeFilters,
  onResetFilters,
  onRefresh,
  onCreateNew,
  onOpenPlan,
  onDeletePlan,
}) => {
  const uniqueCities = useMemo(() => {
    const s = new Set<string>();
    items.forEach((x) => {
      if (x.plan.city) s.add(x.plan.city);
    });
    return Array.from(s).sort();
  }, [items]);

  const uniqueStates = useMemo(() => {
    const s = new Set<string>();
    items.forEach((x) => {
      if (x.plan.state) s.add(x.plan.state);
    });
    return Array.from(s).sort();
  }, [items]);

  // Analytics derived strictly from live portfolio items
  const capitalMix = useMemo(() => {
    const capexOther = Math.max(
      0,
      kpis.totalPlannedInvestment - kpis.totalFixedAssets - kpis.totalOpeningInventory - kpis.totalWorkingCapital
    );
    const total = Math.max(1, kpis.totalPlannedInvestment);
    return [
      { label: 'Fixed Assets', amount: kpis.totalFixedAssets, pct: (kpis.totalFixedAssets / total) * 100, color: 'bg-slate-900' },
      { label: 'One-Time CAPEX & Deposits', amount: capexOther, pct: (capexOther / total) * 100, color: 'bg-teal-600' },
      { label: 'Opening Inventory', amount: kpis.totalOpeningInventory, pct: (kpis.totalOpeningInventory / total) * 100, color: 'bg-amber-600' },
      { label: 'Working Capital', amount: kpis.totalWorkingCapital, pct: (kpis.totalWorkingCapital / total) * 100, color: 'bg-indigo-600' },
    ];
  }, [kpis]);

  const fundingSplit = useMemo(() => {
    const total = Math.max(1, kpis.totalCompanyInvestment + kpis.totalFranchiseeInvestment);
    return {
      companyPct: (kpis.totalCompanyInvestment / total) * 100,
      franchiseePct: (kpis.totalFranchiseeInvestment / total) * 100,
    };
  }, [kpis]);

  const byModel = useMemo(() => {
    const map: Record<DarkStoreBusinessModelType, { count: number; capital: number }> = {
      COCO: { count: 0, capital: 0 },
      FOFO: { count: 0, capital: 0 },
      FOCO: { count: 0, capital: 0 },
      CUSTOM: { count: 0, capital: 0 },
    };
    items.forEach(({ plan, summary }) => {
      const m = plan.businessModelType || 'COCO';
      map[m].count += 1;
      map[m].capital += summary.totalLaunchCapital;
    });
    return map;
  }, [items]);

  const byCity = useMemo(() => {
    const map = new Map<string, { city: string; stores: number; capital: number; sqft: number }>();
    items.forEach(({ plan, summary }) => {
      const key = plan.city || 'Unspecified';
      const cur = map.get(key) || { city: key, stores: 0, capital: 0, sqft: 0 };
      cur.stores += 1;
      cur.capital += summary.totalLaunchCapital;
      cur.sqft += plan.proposedUsableAreaSqft;
      map.set(key, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.capital - a.capital).slice(0, 6);
  }, [items]);

  const kpiCards = [
    { label: 'Total Store Plans', value: formatNum(kpis.totalPlans), sub: `${kpis.liveCount} Live · ${kpis.approvedCount} Approved+` },
    { label: 'Pending Review', value: formatNum(kpis.pendingReviewCount), sub: 'Draft to Negotiation stages' },
    { label: 'Total Planned Launch Capital', value: formatCompactInr(kpis.totalPlannedInvestment), sub: formatInr(kpis.totalPlannedInvestment) },
    { label: 'Company Capital Share', value: formatCompactInr(kpis.totalCompanyInvestment), sub: `${fundingSplit.companyPct.toFixed(1)}% of portfolio` },
    { label: 'Franchisee Capital Share', value: formatCompactInr(kpis.totalFranchiseeInvestment), sub: `${fundingSplit.franchiseePct.toFixed(1)}% of portfolio` },
    { label: 'Fixed Assets Cash Outflow', value: formatCompactInr(kpis.totalFixedAssets), sub: 'Equipment, racks, IT & cold chain' },
    { label: 'Opening Inventory Outflow', value: formatCompactInr(kpis.totalOpeningInventory), sub: 'SKU opening stock incl. GST' },
    { label: 'Recommended Working Capital', value: formatCompactInr(kpis.totalWorkingCapital), sub: 'Excludes opening stock' },
    { label: 'Monthly Manpower Budget', value: formatCompactInr(kpis.totalMonthlyManpower), sub: 'Recurring payroll + statutory' },
    { label: 'Avg Investment / Store', value: formatCompactInr(kpis.avgInvestmentPerStore), sub: 'Across filtered plans' },
    { label: 'Avg Investment / Sq.Ft', value: formatInr(kpis.avgInvestmentPerSqft, 0), sub: 'Usable area benchmark' },
    { label: 'Total Planned Usable Area', value: `${formatNum(kpis.totalPlannedSqft)} sq.ft`, sub: `${formatNum(kpis.totalPlannedSqft / 10.7639, 1)} sq.m` },
  ];

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">
            Master Dark Store Investment Dashboard
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Portfolio capital planning, COCO / FOFO / FOCO / Custom expansion pipeline, and launch readiness.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={onCreateNew}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              New Dark Store Plan
            </button>
          )}
        </div>
      </div>

      {/* 12 Portfolio KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col justify-between"
          >
            <span className="text-[11px] font-medium text-slate-500 leading-tight">{card.label}</span>
            <span className="text-base font-bold text-slate-900 tabular-nums font-mono mt-1.5">
              {card.value}
            </span>
            <span className="text-[11px] text-slate-500 mt-1 truncate">{card.sub}</span>
          </div>
        ))}
      </div>

      {/* Filters Panel */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Filter className="w-3.5 h-3.5 text-slate-500" />
            Portfolio Filters
          </div>
          <button
            type="button"
            onClick={onResetFilters}
            className="text-xs font-medium text-teal-700 hover:text-teal-800"
          >
            Reset All Filters
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={filters.search || ''}
              onChange={(e) => onChangeFilters({ ...filters, search: e.target.value })}
              placeholder="Search ID, store, city, PIN..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-slate-400"
            />
          </div>

          <select
            value={filters.city || 'all'}
            onChange={(e) => onChangeFilters({ ...filters, city: e.target.value })}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white focus:outline-none focus:border-slate-400"
          >
            <option value="all">All Cities</option>
            {uniqueCities.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            value={filters.state || 'all'}
            onChange={(e) => onChangeFilters({ ...filters, state: e.target.value })}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white focus:outline-none focus:border-slate-400"
          >
            <option value="all">All States</option>
            {uniqueStates.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            value={filters.model || 'all'}
            onChange={(e) => onChangeFilters({ ...filters, model: e.target.value })}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white focus:outline-none focus:border-slate-400"
          >
            <option value="all">All Models (COCO / FOFO / FOCO / Custom)</option>
            <option value="COCO">COCO — Company-Owned Company-Operated</option>
            <option value="FOFO">FOFO — Franchise-Owned Franchise-Operated</option>
            <option value="FOCO">FOCO — Franchise-Owned Company-Operated</option>
            <option value="CUSTOM">Custom Partnership</option>
          </select>

          <select
            value={filters.status || 'all'}
            onChange={(e) => onChangeFilters({ ...filters, status: e.target.value })}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white focus:outline-none focus:border-slate-400"
          >
            <option value="all">All Workflow Stages (15)</option>
            {WORKFLOW_STAGES.map((st) => (
              <option key={st.id} value={st.id}>
                {st.order}. {st.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <input
            type="number"
            min={0}
            value={filters.minArea ?? ''}
            onChange={(e) => onChangeFilters({ ...filters, minArea: e.target.value })}
            placeholder="Min Usable Sq.Ft"
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-slate-400"
          />
          <input
            type="number"
            min={0}
            value={filters.maxArea ?? ''}
            onChange={(e) => onChangeFilters({ ...filters, maxArea: e.target.value })}
            placeholder="Max Usable Sq.Ft"
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-slate-400"
          />
          <input
            type="number"
            min={0}
            value={filters.minInvestment ?? ''}
            onChange={(e) => onChangeFilters({ ...filters, minInvestment: e.target.value })}
            placeholder="Min Capital (₹)"
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-slate-400"
          />
          <input
            type="number"
            min={0}
            value={filters.maxInvestment ?? ''}
            onChange={(e) => onChangeFilters({ ...filters, maxInvestment: e.target.value })}
            placeholder="Max Capital (₹)"
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-slate-400"
          />
          <input
            type="date"
            value={filters.openingFrom || ''}
            onChange={(e) => onChangeFilters({ ...filters, openingFrom: e.target.value })}
            title="Opening Date From"
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-slate-400"
          />
          <input
            type="date"
            value={filters.openingTo || ''}
            onChange={(e) => onChangeFilters({ ...filters, openingTo: e.target.value })}
            title="Opening Date To"
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-slate-400"
          />
        </div>
      </div>

      {/* Analytics Row: Capital Composition, Company vs Franchisee Split, Model Mix & Top Cities */}
      {items.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Investment Composition */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900">Launch Capital Breakdown</h3>
              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                {formatCompactInr(kpis.totalPlannedInvestment)}
              </span>
            </div>
            <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden flex">
              {capitalMix.map((seg) => (
                <div
                  key={seg.label}
                  className={seg.color}
                  style={{ width: `${Math.max(0, Math.min(100, seg.pct))}%` }}
                  title={`${seg.label}: ${formatInr(seg.amount)} (${seg.pct.toFixed(1)}%)`}
                />
              ))}
            </div>
            <div className="space-y-1.5 pt-1">
              {capitalMix.map((seg) => (
                <div key={seg.label} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-slate-700">
                    <span className={`w-2.5 h-2.5 rounded-sm ${seg.color}`} />
                    <span>{seg.label}</span>
                  </div>
                  <span className="font-mono tabular-nums text-slate-900">
                    {formatCompactInr(seg.amount)} · {seg.pct.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Company vs Franchisee Contribution + Model Breakdown */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <h3 className="text-xs font-semibold text-slate-900">Company vs. Franchisee Contribution</h3>
            <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden flex">
              <div
                className="bg-slate-900"
                style={{ width: `${fundingSplit.companyPct}%` }}
                title={`Company: ${formatInr(kpis.totalCompanyInvestment)}`}
              />
              <div
                className="bg-teal-600"
                style={{ width: `${fundingSplit.franchiseePct}%` }}
                title={`Franchisee: ${formatInr(kpis.totalFranchiseeInvestment)}`}
              />
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-700">
                Company: <strong className="font-mono tabular-nums">{formatCompactInr(kpis.totalCompanyInvestment)}</strong> ({fundingSplit.companyPct.toFixed(1)}%)
              </span>
              <span className="text-teal-700">
                Franchisee: <strong className="font-mono tabular-nums">{formatCompactInr(kpis.totalFranchiseeInvestment)}</strong> ({fundingSplit.franchiseePct.toFixed(1)}%)
              </span>
            </div>
            <div className="border-t border-slate-100 pt-2.5 grid grid-cols-2 gap-2">
              {(['COCO', 'FOFO', 'FOCO', 'CUSTOM'] as DarkStoreBusinessModelType[]).map((m) => (
                <div key={m} className="flex items-center justify-between text-xs py-1">
                  <span className="font-medium text-slate-700">{m} ({byModel[m].count})</span>
                  <span className="font-mono tabular-nums text-slate-900">{formatCompactInr(byModel[m].capital)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* City Capital Distribution */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <h3 className="text-xs font-semibold text-slate-900">Capital Allocation by City</h3>
            <div className="space-y-2">
              {byCity.map((row) => {
                const maxCap = Math.max(1, byCity[0]?.capital || 1);
                const widthPct = (row.capital / maxCap) * 100;
                return (
                  <div key={row.city} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 font-medium">
                        {row.city} · {row.stores} {row.stores === 1 ? 'store' : 'stores'}
                      </span>
                      <span className="font-mono tabular-nums text-slate-900">
                        {formatCompactInr(row.capital)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-teal-600 rounded-full" style={{ width: `${widthPct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Store Plans Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-900">
            Dark Store Expansion Plans ({items.length})
          </h3>
          <span className="text-[11px] text-slate-500">
            Select any plan to configure space, assets, CAPEX, inventory, manpower, financials & exports
          </span>
        </div>

        {items.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Building2 className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-slate-800">
              No Dark Store Expansion Plans Found
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Start by creating a proposed dark store plan with your own store area, business model (COCO, FOFO, FOCO, or Custom), asset requirements, and financial assumptions.
            </p>
            {canCreate && (
              <button
                type="button"
                onClick={onCreateNew}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
              >
                <Plus className="w-3.5 h-3.5" />
                Create First Store Plan
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase tracking-wider">
                  <th className="py-2.5 px-3">Planning ID / Store</th>
                  <th className="py-2.5 px-3">Location & Opening</th>
                  <th className="py-2.5 px-3">Model</th>
                  <th className="py-2.5 px-3 text-right">Usable Area</th>
                  <th className="py-2.5 px-3 text-right">Launch Capital</th>
                  <th className="py-2.5 px-3 text-right">Co / Franchisee</th>
                  <th className="py-2.5 px-3 text-right">Monthly OCF</th>
                  <th className="py-2.5 px-3 text-right">Net Payback</th>
                  <th className="py-2.5 px-3">Stage</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {items.map(({ plan, summary }) => {
                  const stage = getStageMeta(plan.workflowStage);
                  const isLocked = plan.isLocked || APPROVED_LAUNCH_STAGES.includes(plan.workflowStage);
                  return (
                    <tr key={plan.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-3">
                        <div className="font-mono font-semibold text-slate-900">
                          {plan.planningId}
                          <span className="text-[11px] font-normal text-slate-400 ml-1.5">v{plan.versionNumber}</span>
                        </div>
                        <div className="text-slate-700 font-medium mt-0.5">{plan.proposedStoreName}</div>
                        <div className="text-[11px] text-slate-500">{plan.storeCode}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-slate-800">{plan.city}, {plan.state}</div>
                        <div className="text-[11px] text-slate-500">
                          PIN {plan.pincode} · Target {plan.proposedOpeningDate}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900">{plan.businessModelType}</div>
                        {plan.customModelLabel && (
                          <div className="text-[11px] text-slate-500 truncate max-w-[120px]">{plan.customModelLabel}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <div className="text-slate-900">{formatNum(plan.proposedUsableAreaSqft)} sq.ft</div>
                        <div className="text-[11px] text-slate-500">{summary.utilizationPercent}% allocated</div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <div className="font-semibold text-slate-900">{formatCompactInr(summary.totalLaunchCapital)}</div>
                        <div className="text-[11px] text-slate-500">{formatInr(summary.investmentPerSqft)}/sq.ft</div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[11px]">
                        <div className="text-slate-800">Co: {formatCompactInr(summary.companyLaunchCapital)}</div>
                        <div className="text-teal-700">Fr: {formatCompactInr(summary.franchiseeLaunchCapital)}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <span className={summary.monthlyOperatingCashFlow >= 0 ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
                          {formatCompactInr(summary.monthlyOperatingCashFlow)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                        {summary.paybackMonthsNetCash !== null ? `${summary.paybackMonthsNetCash} mo` : '—'}
                      </td>
                      <td className="py-3 px-3">
                        <span className={`text-xs ${getStageTextTone(plan.workflowStage)}`}>
                          {stage.order}. {stage.label}
                        </span>
                        {plan.convertedBranchCode && (
                          <div className="text-[11px] text-emerald-700 font-mono">Live: {plan.convertedBranchCode}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenPlan(plan.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                          >
                            <FolderOpen className="w-3.5 h-3.5" />
                            Open
                          </button>
                          {canDelete && !isLocked && (
                            <button
                              type="button"
                              onClick={() => onDeletePlan(plan.id, plan.planningId)}
                              title="Delete unapproved plan"
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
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
    </div>
  );
};
