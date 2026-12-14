import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, Lock, Save } from 'lucide-react';
import type {
  BusinessResponsibilityMatrix,
  DarkStorePlan,
  MonthlyOperatingAssumptions,
} from '../../../types/darkStoreExpansion';
import {
  calculateMasterPlan,
  compareBusinessModelsForPlan,
  type MasterPlanCalculationResult,
  type ModelComparisonColumn,
} from '../../../utils/darkStoreMath';
import { formatCompactInr, formatInr, formatNum, partyLabel } from './formatters';

interface FranchiseProposalCompareTabProps {
  plan: DarkStorePlan;
  serverCalculation: MasterPlanCalculationResult;
  serverComparison: ModelComparisonColumn[];
  internalFinancialsRedacted?: boolean;
  canEdit: boolean;
  saving: boolean;
  onSave: (patch: Partial<DarkStorePlan>) => Promise<void>;
}

export const FranchiseProposalCompareTab: React.FC<FranchiseProposalCompareTabProps> = ({
  plan,
  serverCalculation,
  serverComparison,
  internalFinancialsRedacted,
  canEdit,
  saving,
  onSave,
}) => {
  const [assumptions, setAssumptions] = useState<MonthlyOperatingAssumptions>(plan.operatingAssumptions);
  const [matrix, setMatrix] = useState<BusinessResponsibilityMatrix>(plan.responsibilityMatrix);

  useEffect(() => {
    setAssumptions(plan.operatingAssumptions);
    setMatrix(plan.responsibilityMatrix);
  }, [plan.id, plan.updatedAt]);

  const isDisabled = !canEdit || plan.isLocked;

  const livePlan = useMemo<DarkStorePlan>(
    () => ({
      ...plan,
      operatingAssumptions: assumptions,
      responsibilityMatrix: matrix,
    }),
    [plan, assumptions, matrix]
  );

  // Use live math preview while editing, but honor server redaction for non-finance viewers
  const calc = useMemo(() => {
    if (internalFinancialsRedacted) return serverCalculation;
    return calculateMasterPlan(livePlan);
  }, [internalFinancialsRedacted, serverCalculation, livePlan]);

  const comparisons = useMemo(() => {
    if (internalFinancialsRedacted) return serverComparison;
    return compareBusinessModelsForPlan(livePlan);
  }, [internalFinancialsRedacted, serverComparison, livePlan]);

  const f = calc.financials;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Franchise Investment Proposal, Model Comparison & Financial Forecast
          </h3>
          <p className="text-xs text-slate-500">
            Side-by-side COCO / FOFO / FOCO / Custom comparison with strictly separated Accounting P&L, Operating Cash Flow, and Investment Payback.
          </p>
        </div>
        {!isDisabled && (
          <button
            type="button"
            disabled={saving}
            onClick={() => onSave({ operatingAssumptions: assumptions, responsibilityMatrix: matrix })}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Financial Assumptions'}
          </button>
        )}
      </div>

      {internalFinancialsRedacted && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-center gap-2 text-xs text-amber-900">
          <Lock className="w-4 h-4 shrink-0 text-amber-700" />
          Internal company profit-sharing figures are redacted for your current RBAC role.
        </div>
      )}

      {/* Configurable Operating & Commercial Inputs */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
        <h4 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
          Configurable Monthly Operating & Commercial Assumptions (Editable)
        </h4>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600">Gross Margin (%)</span>
            <input
              type="number"
              min={0}
              max={95}
              step={0.5}
              disabled={isDisabled}
              value={assumptions.grossMarginPercent}
              onChange={(e) => setAssumptions((p) => ({ ...p, grossMarginPercent: Math.max(0, Math.min(95, Number(e.target.value) || 0)) }))}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600">Monthly Rent (₹)</span>
            <input
              type="number"
              min={0}
              disabled={isDisabled}
              value={assumptions.monthlyRent || ''}
              onChange={(e) => setAssumptions((p) => ({ ...p, monthlyRent: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600">Utilities / Power (₹/mo)</span>
            <input
              type="number"
              min={0}
              disabled={isDisabled}
              value={assumptions.monthlyUtilities || ''}
              onChange={(e) => setAssumptions((p) => ({ ...p, monthlyUtilities: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600">Local Marketing (₹/mo)</span>
            <input
              type="number"
              min={0}
              disabled={isDisabled}
              value={assumptions.monthlyMarketing || ''}
              onChange={(e) => setAssumptions((p) => ({ ...p, monthlyMarketing: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600">Maintenance / AMC (₹/mo)</span>
            <input
              type="number"
              min={0}
              disabled={isDisabled}
              value={assumptions.monthlyMaintenance || ''}
              onChange={(e) => setAssumptions((p) => ({ ...p, monthlyMaintenance: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600">Tech & Software (₹/mo)</span>
            <input
              type="number"
              min={0}
              disabled={isDisabled}
              value={assumptions.monthlyTechSoftware || ''}
              onChange={(e) => setAssumptions((p) => ({ ...p, monthlyTechSoftware: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600">Other Fixed OpEx (₹/mo)</span>
            <input
              type="number"
              min={0}
              disabled={isDisabled}
              value={assumptions.monthlyOtherOpex || ''}
              onChange={(e) => setAssumptions((p) => ({ ...p, monthlyOtherOpex: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600">Delivery Cost / Order (₹)</span>
            <input
              type="number"
              min={0}
              disabled={isDisabled}
              value={assumptions.variableDeliveryCostPerOrder || ''}
              onChange={(e) => setAssumptions((p) => ({ ...p, variableDeliveryCostPerOrder: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600">Packaging / Order (₹)</span>
            <input
              type="number"
              min={0}
              disabled={isDisabled}
              value={assumptions.variablePackagingCostPerOrder || ''}
              onChange={(e) => setAssumptions((p) => ({ ...p, variablePackagingCostPerOrder: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600">Payment Gateway Fee (%)</span>
            <input
              type="number"
              min={0}
              max={10}
              step={0.1}
              disabled={isDisabled}
              value={assumptions.paymentGatewayFeePercent}
              onChange={(e) => setAssumptions((p) => ({ ...p, paymentGatewayFeePercent: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
            />
          </label>
        </div>

        <div className="border-t border-slate-100 pt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600">Royalty on Sales (%)</span>
            <input
              type="number"
              min={0}
              max={50}
              step={0.25}
              disabled={isDisabled}
              value={matrix.royaltyPercentOnSales}
              onChange={(e) => setMatrix((m) => ({ ...m, royaltyPercentOnSales: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600">Platform Fee (%)</span>
            <input
              type="number"
              min={0}
              max={50}
              step={0.25}
              disabled={isDisabled}
              value={matrix.platformTechFeePercent}
              onChange={(e) => setMatrix((m) => ({ ...m, platformTechFeePercent: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600">Fixed Platform Fee (₹/mo)</span>
            <input
              type="number"
              min={0}
              disabled={isDisabled}
              value={matrix.monthlyFixedPlatformFee || ''}
              onChange={(e) => setMatrix((m) => ({ ...m, monthlyFixedPlatformFee: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600">One-Time Franchise Fee (₹)</span>
            <input
              type="number"
              min={0}
              disabled={isDisabled}
              value={matrix.franchiseFeeOneTime || ''}
              onChange={(e) => setMatrix((m) => ({ ...m, franchiseFeeOneTime: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600">Refundable Deposit (₹)</span>
            <input
              type="number"
              min={0}
              disabled={isDisabled}
              value={matrix.refundableSecurityDeposit || ''}
              onChange={(e) => setMatrix((m) => ({ ...m, refundableSecurityDeposit: Math.max(0, Number(e.target.value) || 0) }))}
              className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600">Co / Fr Profit Split (%)</span>
            <div className="grid grid-cols-2 gap-1">
              <input
                type="number"
                min={0}
                max={100}
                disabled={isDisabled}
                value={matrix.profitSharingCompanyPercent}
                onChange={(e) => {
                  const c = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                  setMatrix((m) => ({ ...m, profitSharingCompanyPercent: c, profitSharingFranchiseePercent: 100 - c }));
                }}
                className="w-full px-1.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
              />
              <input
                type="number"
                min={0}
                max={100}
                disabled={isDisabled}
                value={matrix.profitSharingFranchiseePercent}
                onChange={(e) => {
                  const fr = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                  setMatrix((m) => ({ ...m, profitSharingFranchiseePercent: fr, profitSharingCompanyPercent: 100 - fr }));
                }}
                className="w-full px-1.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
          </label>
        </div>
      </div>

      {/* 3 STRICTLY SEPARATED FINANCIAL VIEWS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* View 1: Accounting P&L */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
          <div className="border-b border-slate-200 pb-2">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              1. Monthly Accounting P&L
            </h4>
            <p className="text-[11px] text-slate-500">Excludes refundable deposits & recoverable Input GST (ITC)</p>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">Projected Monthly Sales ({formatNum(f.expectedMonthlyOrders)} ord)</span>
              <span className="font-mono font-semibold text-slate-900">{formatInr(f.expectedMonthlySales)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Less: COGS</span>
              <span className="font-mono text-slate-700">-{formatInr(f.monthlyCogs)}</span>
            </div>
            <div className="flex justify-between font-medium border-t border-slate-100 pt-1">
              <span>Gross Margin ({f.grossMarginPercent}%)</span>
              <span className="font-mono">{formatInr(f.grossMarginAmount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Less: Variable Order, PG & Royalty Costs</span>
              <span className="font-mono text-slate-700">-{formatInr(f.variableOrderCosts)}</span>
            </div>
            <div className="flex justify-between font-medium border-t border-slate-100 pt-1">
              <span>Contribution Margin ({f.contributionMarginPercent}%)</span>
              <span className="font-mono">{formatInr(f.contributionMarginAmount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Less: Fixed OpEx (incl. Manpower {formatCompactInr(f.monthlyFixedOpex.manpower)})</span>
              <span className="font-mono text-slate-700">-{formatInr(f.monthlyFixedOpex.totalFixedOpex)}</span>
            </div>
            <div className="flex justify-between font-semibold border-t border-slate-100 pt-1">
              <span>Monthly EBITDA</span>
              <span className={`font-mono ${f.monthlyEbitda >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                {formatInr(f.monthlyEbitda)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Less: Fixed Asset Depreciation (Non-Cash)</span>
              <span className="font-mono text-slate-700">-{formatInr(f.monthlyDepreciation)}</span>
            </div>
            <div className="flex justify-between font-bold border-t border-slate-200 pt-2 text-slate-900">
              <span>Monthly Accounting Profit (EBIT)</span>
              <span className={`font-mono ${f.monthlyAccountingOperatingProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                {formatInr(f.monthlyAccountingOperatingProfit)}
              </span>
            </div>
            <div className="flex justify-between text-[11px] text-slate-500">
              <span>Annualized Accounting Profit</span>
              <span className="font-mono">{formatInr(f.annualAccountingOperatingProfit)}/yr</span>
            </div>
          </div>
        </div>

        {/* View 2: Operating Cash Flow */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
          <div className="border-b border-slate-200 pb-2">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              2. Operating Cash Flow View
            </h4>
            <p className="text-[11px] text-slate-500">Adds back non-cash depreciation for real cash payback</p>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">Accounting Operating Profit (EBIT)</span>
              <span className="font-mono">{formatInr(f.monthlyAccountingOperatingProfit)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Add Back: Monthly Depreciation</span>
              <span className="font-mono text-teal-700">+{formatInr(f.monthlyDepreciation)}</span>
            </div>
            <div className="flex justify-between font-bold border-t border-slate-200 pt-2 text-slate-900">
              <span>Monthly Operating Cash Flow (OCF)</span>
              <span className={`font-mono text-sm ${f.monthlyOperatingCashFlow >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                {formatInr(f.monthlyOperatingCashFlow)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Annual Operating Cash Flow</span>
              <span className="font-mono font-semibold text-slate-900">{formatInr(f.annualOperatingCashFlow)}</span>
            </div>
            <div className="border-t border-slate-100 pt-2 space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">Profit / Earnings Distribution</div>
              <div className="flex justify-between">
                <span className="text-slate-600">Franchisee Monthly Profit Share</span>
                <span className="font-mono font-semibold text-teal-700">{formatInr(f.franchiseeMonthlyProfitShare)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Company Monthly Earnings Share</span>
                <span className="font-mono font-semibold text-slate-900">
                  {internalFinancialsRedacted ? 'Redacted' : formatInr(f.companyMonthlyProfitShare)}
                </span>
              </div>
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>Monthly Variable Royalty & Platform Fee</span>
                <span className="font-mono">{formatInr(f.monthlyRoyaltyAndPlatformVariableFee)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* View 3: Investment Recovery, Break-Even & Payback */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
          <div className="border-b border-slate-200 pb-2">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              3. Investment Recovery & Payback
            </h4>
            <p className="text-[11px] text-slate-500">Break-even volume, net outlay recovery & cash ROI</p>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-600">Gross Total Launch Capital</span>
              <span className="font-mono font-semibold text-slate-900">{formatInr(f.totalLaunchCapital)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Less: Refundable Deposits & ITC</span>
              <span className="font-mono text-teal-700">
                -{formatInr(f.totalRefundableDeposits + f.totalRecoverableGstItc)}
              </span>
            </div>
            <div className="flex justify-between font-bold border-t border-slate-100 pt-1">
              <span>Net Recoverable Capital Outlay</span>
              <span className="font-mono">{formatInr(f.netRecoverableCapitalOutlay)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-100 pt-1.5">
              <span className="text-slate-600">Break-Even Monthly Sales</span>
              <span className="font-mono font-semibold text-slate-900">
                {f.breakEvenMonthlySales !== null ? formatInr(f.breakEvenMonthlySales) : 'N/A'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Break-Even Monthly Orders</span>
              <span className="font-mono font-semibold text-slate-900">
                {f.breakEvenMonthlyOrders !== null ? `${formatNum(f.breakEvenMonthlyOrders)} orders/mo` : 'N/A'}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-100 pt-1.5 font-bold text-slate-900">
              <span>Net Cash Payback Period</span>
              <span className="font-mono text-teal-700">
                {f.paybackMonthsNetCash !== null ? `${f.paybackMonthsNetCash} months` : 'Not positive'}
              </span>
            </div>
            <div className="flex justify-between text-[11px] text-slate-500">
              <span>Gross Cash Payback (Incl. Deposits & ITC)</span>
              <span className="font-mono">
                {f.paybackMonthsGrossCash !== null ? `${f.paybackMonthsGrossCash} months` : '—'}
              </span>
            </div>
            <div className="flex justify-between font-semibold">
              <span className="text-slate-600">Annualized Cash ROI (on Net Outlay)</span>
              <span className="font-mono text-emerald-700">
                {f.annualizedCashRoiPercent !== null ? `${f.annualizedCashRoiPercent}%` : '—'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Side-by-Side Model Comparison Table (COCO vs FOFO vs FOCO vs Custom) */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
            COCO vs. FOFO vs. FOCO vs. Custom Side-by-Side Comparison
          </h4>
          <span className="text-[11px] text-slate-500">Active Model: <strong>{plan.businessModelType}</strong></span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                <th className="py-2.5 px-3">Business Model</th>
                <th className="py-2.5 px-3 text-right">Company Capital</th>
                <th className="py-2.5 px-3 text-right">Franchisee Capital</th>
                <th className="py-2.5 px-3 text-right">Total Launch</th>
                <th className="py-2.5 px-3 text-right">Monthly OCF</th>
                <th className="py-2.5 px-3 text-right">Co Profit/mo</th>
                <th className="py-2.5 px-3 text-right">Fr Profit/mo</th>
                <th className="py-2.5 px-3 text-right">Net Payback</th>
                <th className="py-2.5 px-3">Ownership / Ops / Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {comparisons.map((row) => {
                const isActive = row.modelType === plan.businessModelType;
                return (
                  <tr key={row.modelType} className={isActive ? 'bg-teal-50/40 font-medium' : 'hover:bg-slate-50/50'}>
                    <td className="py-2.5 px-3">
                      <span className="font-bold text-slate-900">{row.modelType}</span>
                      {isActive && <span className="ml-1.5 text-[10px] text-teal-700 font-semibold">(Selected)</span>}
                      <div className="text-[11px] text-slate-500">{row.label}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatCompactInr(row.companyLaunchCapital)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-teal-700">{formatCompactInr(row.franchiseeLaunchCapital)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">{formatCompactInr(row.totalLaunchCapital)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatCompactInr(row.monthlyOperatingCashFlow)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {internalFinancialsRedacted ? 'Redacted' : formatCompactInr(row.companyMonthlyProfit)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatCompactInr(row.franchiseeMonthlyProfit)}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {row.netPaybackMonths !== null ? `${row.netPaybackMonths} mo` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-[11px] text-slate-600">
                      {partyLabel(row.assetOwner)} · {partyLabel(row.operationsBy)} · {partyLabel(row.inventoryFundedBy)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Explicit Assumptions & Calculation Audit */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
          <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Explicit Model Assumptions</h4>
          <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
            {f.explicitAssumptions.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
          <div className="flex items-center gap-1.5">
            <Calculator className="w-3.5 h-3.5 text-teal-700" />
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Live Calculation Audit (Formula & Result Parity)
            </h4>
          </div>
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-[11px]">
            {calc.calculationAudit.map((row, idx) => (
              <div key={idx} className="py-2 space-y-0.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">{row.module} · {row.metric}</span>
                </div>
                <div className="font-mono text-[10px] text-slate-500">Formula: {row.formula}</div>
                <div className="font-mono text-teal-800 font-medium">{String(row.result)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
