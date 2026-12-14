import React, { useEffect, useMemo, useState } from 'react';
import { Save, ShieldCheck } from 'lucide-react';
import type {
  DarkStorePlan,
  ResponsibilityParty,
  WorkingCapitalConfig,
  WorkingCapitalHorizonDays,
} from '../../../types/darkStoreExpansion';
import { calculateMasterPlan } from '../../../utils/darkStoreMath';
import { formatInr } from './formatters';

interface WorkingCapitalPlannerTabProps {
  plan: DarkStorePlan;
  canEdit: boolean;
  saving: boolean;
  onSave: (patch: Partial<DarkStorePlan>) => Promise<void>;
}

const HORIZONS: WorkingCapitalHorizonDays[] = [15, 30, 45, 60];

export const WorkingCapitalPlannerTab: React.FC<WorkingCapitalPlannerTabProps> = ({
  plan,
  canEdit,
  saving,
  onSave,
}) => {
  const [wc, setWc] = useState<WorkingCapitalConfig>(plan.workingCapitalConfig);

  useEffect(() => {
    setWc(plan.workingCapitalConfig);
  }, [plan.id, plan.updatedAt]);

  const previewCalc = useMemo(
    () =>
      calculateMasterPlan({
        ...plan,
        workingCapitalConfig: wc,
      }),
    [plan, wc]
  );

  const isDisabled = !canEdit || plan.isLocked;
  const w = previewCalc.workingCapital;
  const f = previewCalc.financials;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Working Capital & Launch Liquidity Planner</h3>
          <p className="text-xs text-slate-500">
            Configure 15 / 30 / 45 / 60-day operating runway, trade cash conversion cycle, and emergency reserve without double-counting opening stock.
          </p>
        </div>
        {!isDisabled && (
          <button
            type="button"
            disabled={saving}
            onClick={() => onSave({ workingCapitalConfig: wc })}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Working Capital'}
          </button>
        )}
      </div>

      {/* Anti-Double-Counting Notice */}
      <div className="p-3.5 bg-teal-50 border border-teal-200 rounded-lg flex items-start gap-2.5 text-xs text-teal-900">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-teal-700" />
        <div>
          <strong>Anti-Double-Counting Accounting Guard:</strong> {w.openingInventoryExcludedNote}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Left: Configurable Working Capital Controls */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
          <h4 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
            Runway & Trade Cycle Parameters
          </h4>

          <div>
            <span className="text-xs font-medium text-slate-700 block mb-2">Operating Expense Runway Horizon</span>
            <div className="grid grid-cols-4 gap-2">
              {HORIZONS.map((days) => (
                <button
                  key={days}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => setWc((prev) => ({ ...prev, horizonDays: days }))}
                  className={`py-2 px-3 rounded-md text-xs font-semibold border transition-colors ${
                    wc.horizonDays === days
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {days} Days
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Customer Receivable Days (DSO)</span>
              <input
                type="number"
                min={0}
                max={90}
                disabled={isDisabled}
                value={wc.customerReceivableDays}
                onChange={(e) => setWc((prev) => ({ ...prev, customerReceivableDays: Math.max(0, Number(e.target.value) || 0) }))}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
              />
              <span className="text-[11px] text-slate-500">PG / COD settlement lag</span>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Replenishment Buffer Days</span>
              <input
                type="number"
                min={0}
                max={90}
                disabled={isDisabled}
                value={wc.replenishmentBufferDays}
                onChange={(e) => setWc((prev) => ({ ...prev, replenishmentBufferDays: Math.max(0, Number(e.target.value) || 0) }))}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
              />
              <span className="text-[11px] text-slate-500">Post-launch restock cycle</span>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Supplier Credit Days (DPO)</span>
              <input
                type="number"
                min={0}
                max={90}
                disabled={isDisabled}
                value={wc.supplierCreditDays}
                onChange={(e) => setWc((prev) => ({ ...prev, supplierCreditDays: Math.max(0, Number(e.target.value) || 0) }))}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
              />
              <span className="text-[11px] text-slate-500">Reduces cash conversion days</span>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Emergency Cash Buffer (%)</span>
              <input
                type="number"
                min={0}
                max={50}
                step={1}
                disabled={isDisabled}
                value={wc.emergencyBufferPercent}
                onChange={(e) => setWc((prev) => ({ ...prev, emergencyBufferPercent: Math.max(0, Number(e.target.value) || 0) }))}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
              />
              <span className="text-[11px] text-slate-500">Contingency cushion on WC</span>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Working Capital Funded By</span>
              <select
                disabled={isDisabled}
                value={wc.fundingParty}
                onChange={(e) => {
                  const party = e.target.value as ResponsibilityParty;
                  setWc((prev) => ({
                    ...prev,
                    fundingParty: party,
                    companyFundingPercent: party === 'company' ? 100 : party === 'franchisee' ? 0 : prev.companyFundingPercent,
                  }));
                }}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="company">Company</option>
                <option value="franchisee">Franchisee</option>
                <option value="shared">Shared</option>
              </select>
            </label>
            {wc.fundingParty === 'shared' && (
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Company Share (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={isDisabled}
                  value={wc.companyFundingPercent}
                  onChange={(e) => setWc((prev) => ({ ...prev, companyFundingPercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)) }))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-md"
                />
              </label>
            )}
          </div>
        </div>

        {/* Right: Working Capital & Total Launch Capital Bridge */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
          <h4 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
            Working Capital Calculation & Total Launch Capital Bridge
          </h4>

          <div className="divide-y divide-slate-100 text-xs">
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600">Monthly Recurring Fixed OpEx (Rent + Manpower + Utilities + Fees)</span>
              <span className="font-mono font-semibold text-slate-900">{formatInr(w.monthlyRecurringOpex)}</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600">{w.horizonDays}-Day OpEx Runway Buffer</span>
              <span className="font-mono font-semibold text-slate-900">{formatInr(w.opexRunwayBuffer)}</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600">Net Trade Cash Conversion Cycle ({w.netCashConversionDays} days of COGS)</span>
              <span className="font-mono font-semibold text-slate-900">{formatInr(w.replenishmentTradeCycleCash)}</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-700 font-medium">Minimum Working Capital</span>
              <span className="font-mono font-bold text-slate-900">{formatInr(w.minimumWorkingCapital)}</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600">Emergency Buffer ({wc.emergencyBufferPercent}%)</span>
              <span className="font-mono font-semibold text-slate-900">{formatInr(w.emergencyBufferAmount)}</span>
            </div>
            <div className="py-2.5 flex items-center justify-between bg-slate-50 px-2 rounded">
              <span className="text-slate-900 font-bold">Recommended Working Capital</span>
              <span className="font-mono text-sm font-bold text-teal-700">{formatInr(w.recommendedWorkingCapital)}</span>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-3 space-y-1.5 text-xs">
            <div className="text-[11px] font-semibold text-slate-500 uppercase">Total Launch Capital Summary</div>
            <div className="flex justify-between">
              <span className="text-slate-600">Fixed Assets Cash Outflow</span>
              <span className="font-mono">{formatInr(previewCalc.fixedAssets.totalCashOutflow)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">One-Time CAPEX, Deposits & Pre-Launch OPEX</span>
              <span className="font-mono">{formatInr(f.totalLaunchCapital - previewCalc.fixedAssets.totalCashOutflow - previewCalc.inventory.totalOpeningStockCashOutflow - w.recommendedWorkingCapital)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Opening Stock Inventory (Separate from WC)</span>
              <span className="font-mono">{formatInr(previewCalc.inventory.totalOpeningStockCashOutflow)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Recommended Working Capital</span>
              <span className="font-mono">{formatInr(w.recommendedWorkingCapital)}</span>
            </div>
            <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-2">
              <span>Total Launch Capital Required</span>
              <span className="font-mono text-sm">{formatInr(f.totalLaunchCapital)}</span>
            </div>
            <div className="flex justify-between text-teal-700">
              <span>Less: Recoverable Input GST (ITC)</span>
              <span className="font-mono">-{formatInr(f.totalRecoverableGstItc)}</span>
            </div>
            <div className="flex justify-between text-indigo-700">
              <span>Less: Refundable Security Deposits</span>
              <span className="font-mono">-{formatInr(f.totalRefundableDeposits)}</span>
            </div>
            <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-2">
              <span>Net Recoverable Capital Outlay (Payback Base)</span>
              <span className="font-mono text-sm">{formatInr(f.netRecoverableCapitalOutlay)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
