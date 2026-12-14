import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Plus, Save, ShieldCheck, Trash2 } from 'lucide-react';
import {
  CAPEX_CATEGORIES,
  type DarkStorePlan,
  type OneTimeInvestmentItem,
  type ResponsibilityParty,
  type VendorPaymentScheduleItem,
} from '../../../types/darkStoreExpansion';
import { calculateCapexSummary } from '../../../utils/darkStoreMath';
import { formatInr } from './formatters';

interface CapexInvestmentPlannerTabProps {
  plan: DarkStorePlan;
  canEdit: boolean;
  saving: boolean;
  onSave: (patch: Partial<DarkStorePlan>) => Promise<void>;
}

export const CapexInvestmentPlannerTab: React.FC<CapexInvestmentPlannerTabProps> = ({
  plan,
  canEdit,
  saving,
  onSave,
}) => {
  const [items, setItems] = useState<OneTimeInvestmentItem[]>(plan.capexItems || []);
  const [payments, setPayments] = useState<VendorPaymentScheduleItem[]>(plan.vendorPayments || []);
  const [selectedCat, setSelectedCat] = useState(CAPEX_CATEGORIES[0].code);

  useEffect(() => {
    setItems(plan.capexItems || []);
    setPayments(plan.vendorPayments || []);
  }, [plan.id, plan.updatedAt]);

  const summary = useMemo(() => calculateCapexSummary(items), [items]);
  const isDisabled = !canEdit || plan.isLocked;

  const handleAddItem = () => {
    const cat = CAPEX_CATEGORIES.find((c) => c.code === selectedCat) || CAPEX_CATEGORIES[0];
    const defaultParty = plan.responsibilityMatrix.setupInvestmentResponsibility;
    const item: OneTimeInvestmentItem = {
      id: `cap_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      categoryCode: cat.code,
      categoryLabel: cat.label,
      description: '',
      classification: cat.defaultClassification,
      isRefundable: cat.defaultRefundable,
      includedInFixedAssets: false,
      baseAmount: 0,
      gstPercent: cat.defaultRefundable ? 0 : 18,
      gstInputCreditEligible: !cat.defaultRefundable,
      fundingParty: defaultParty,
      companyFundingPercent: defaultParty === 'company' ? 100 : defaultParty === 'franchisee' ? 0 : 50,
      vendorName: '',
      notes: '',
    };
    setItems((prev) => [item, ...prev]);
  };

  const updateItem = (id: string, patch: Partial<OneTimeInvestmentItem>) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const next = { ...it, ...patch };
        if (patch.isRefundable === true) {
          next.gstPercent = 0;
          next.gstInputCreditEligible = false;
        }
        if (patch.fundingParty === 'company') next.companyFundingPercent = 100;
        if (patch.fundingParty === 'franchisee') next.companyFundingPercent = 0;
        return next;
      })
    );
  };

  const removeItem = (id: string) => setItems((prev) => prev.filter((x) => x.id !== id));

  const handleAddPayment = () => {
    const rec: VendorPaymentScheduleItem = {
      id: `vpay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      vendorName: '',
      milestoneLabel: 'Advance Mobilization',
      advanceAmount: 0,
      balanceAmount: 0,
      dueDate: plan.proposedOpeningDate || new Date().toISOString().slice(0, 10),
      paymentStatus: 'scheduled',
      proofReference: '',
      notes: '',
    };
    setPayments((prev) => [rec, ...prev]);
  };

  const updatePayment = (id: string, patch: Partial<VendorPaymentScheduleItem>) => {
    setPayments((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const removePayment = (id: string) => setPayments((prev) => prev.filter((x) => x.id !== id));

  const totalScheduledAdvance = payments.reduce((a, b) => a + (Number(b.advanceAmount) || 0), 0);
  const totalScheduledBalance = payments.reduce((a, b) => a + (Number(b.balanceAmount) || 0), 0);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">One-Time Investment / CAPEX & Vendor Payment Schedule</h3>
          <p className="text-xs text-slate-500">
            22 pre-launch investment categories with CAPEX vs. OPEX split, refundable deposit separation, and fixed-asset anti-double-counting guard.
          </p>
        </div>
        {!isDisabled && (
          <button
            type="button"
            disabled={saving}
            onClick={() => onSave({ capexItems: items, vendorPayments: payments })}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save CAPEX & Payments'}
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Non-Refundable CAPEX</div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatInr(summary.nonRefundableCapexExclItc)}
          </div>
          <div className="text-[11px] text-slate-500">Excl. recoverable ITC</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Pre-Launch OPEX</div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatInr(summary.preLaunchOpexExclItc)}
          </div>
          <div className="text-[11px] text-slate-500">Licenses, launch & setup</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Refundable Deposits</div>
          <div className="text-sm font-bold font-mono tabular-nums text-indigo-700 mt-1">
            {formatInr(summary.refundableDepositsTotal)}
          </div>
          <div className="text-[11px] text-slate-500">Excluded from P&L expenses</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Recoverable GST (ITC)</div>
          <div className="text-sm font-bold font-mono tabular-nums text-teal-700 mt-1">
            {formatInr(summary.totalRecoverableGstItc)}
          </div>
          <div className="text-[11px] text-slate-500">Offset against output GST</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Net One-Time Cash Outflow</div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatInr(summary.totalNetOneTimeCashOutflow)}
          </div>
          <div className="text-[11px] text-slate-500">
            Co {formatInr(summary.companyCashOutflow)} · Fr {formatInr(summary.franchiseeCashOutflow)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Duplicate Guard Excluded</div>
          <div className="text-sm font-bold font-mono tabular-nums text-amber-700 mt-1">
            {summary.excludedDuplicateCount} items
          </div>
          <div className="text-[11px] text-slate-500">{formatInr(summary.excludedDuplicateAmount)} prevented</div>
        </div>
      </div>

      {/* Add Category Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <select
            disabled={isDisabled}
            value={selectedCat}
            onChange={(e) => setSelectedCat(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white max-w-sm"
          >
            {CAPEX_CATEGORIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label} ({c.defaultClassification.toUpperCase()}{c.defaultRefundable ? ' · Refundable' : ''})
              </option>
            ))}
          </select>
          {!isDisabled && (
            <button
              type="button"
              onClick={handleAddItem}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Investment Item
            </button>
          )}
        </div>
        <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
          <ShieldCheck className="w-3.5 h-3.5 text-teal-700" />
          Check "In Fixed Assets" on any overlapping line to prevent double-counting.
        </div>
      </div>

      {/* CAPEX Items Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {items.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No one-time investments added yet. Add lease security deposit, civil works, licenses, or pre-launch marketing above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                  <th className="py-2.5 px-3">Category & Description</th>
                  <th className="py-2.5 px-2">Type & Flags</th>
                  <th className="py-2.5 px-2 text-right">Base Amount (₹)</th>
                  <th className="py-2.5 px-2 text-right">GST % / ITC</th>
                  <th className="py-2.5 px-2 text-right">Counted Cash</th>
                  <th className="py-2.5 px-2">Funded By</th>
                  <th className="py-2.5 px-2">Vendor</th>
                  <th className="py-2.5 px-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item, idx) => {
                  const line = summary.lines[idx];
                  return (
                    <tr key={item.id} className={item.includedInFixedAssets ? 'bg-amber-50/40' : 'hover:bg-slate-50/50'}>
                      <td className="py-2 px-3 min-w-[210px] space-y-1">
                        <div className="font-semibold text-slate-900">{item.categoryLabel}</div>
                        <input
                          type="text"
                          disabled={isDisabled}
                          value={item.description}
                          onChange={(e) => updateItem(item.id, { description: e.target.value })}
                          placeholder="Details / scope"
                          className="w-full px-2 py-1 text-xs border border-slate-200 rounded"
                        />
                      </td>
                      <td className="py-2 px-2 min-w-[150px] space-y-1">
                        <select
                          disabled={isDisabled}
                          value={item.classification}
                          onChange={(e) => updateItem(item.id, { classification: e.target.value as 'capex' | 'opex' })}
                          className="w-full px-1.5 py-1 text-[11px] border border-slate-200 rounded bg-white"
                        >
                          <option value="capex">CAPEX</option>
                          <option value="opex">Pre-Launch OPEX</option>
                        </select>
                        <label className="flex items-center gap-1.5 text-[11px] text-slate-700">
                          <input
                            type="checkbox"
                            disabled={isDisabled}
                            checked={item.isRefundable}
                            onChange={(e) => updateItem(item.id, { isRefundable: e.target.checked })}
                          />
                          Refundable Deposit
                        </label>
                        <label className="flex items-center gap-1.5 text-[11px] text-amber-800">
                          <input
                            type="checkbox"
                            disabled={isDisabled}
                            checked={item.includedInFixedAssets}
                            onChange={(e) => updateItem(item.id, { includedInFixedAssets: e.target.checked })}
                          />
                          In Fixed Assets (Exclude)
                        </label>
                      </td>
                      <td className="py-2 px-2 text-right">
                        <input
                          type="number"
                          min={0}
                          disabled={isDisabled}
                          value={item.baseAmount || ''}
                          onChange={(e) => updateItem(item.id, { baseAmount: Math.max(0, Number(e.target.value) || 0) })}
                          className="w-24 px-2 py-1 text-right font-mono border border-slate-200 rounded"
                        />
                      </td>
                      <td className="py-2 px-2 text-right space-y-1">
                        <input
                          type="number"
                          min={0}
                          max={28}
                          disabled={isDisabled || item.isRefundable}
                          value={item.gstPercent}
                          onChange={(e) => updateItem(item.id, { gstPercent: Math.max(0, Math.min(28, Number(e.target.value) || 0)) })}
                          className="w-16 px-1.5 py-1 text-right font-mono border border-slate-200 rounded disabled:bg-slate-100"
                        />
                        <label className="flex items-center justify-end gap-1 text-[11px] text-slate-600">
                          <input
                            type="checkbox"
                            disabled={isDisabled || item.isRefundable}
                            checked={item.gstInputCreditEligible}
                            onChange={(e) => updateItem(item.id, { gstInputCreditEligible: e.target.checked })}
                          />
                          ITC
                        </label>
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        {line?.excludedAsDuplicateFixedAsset ? (
                          <span className="text-amber-700 font-semibold">₹0 (Dup Guard)</span>
                        ) : (
                          <div>
                            <div className="font-semibold text-slate-900">{formatInr(line?.totalCashOutflow)}</div>
                            {line && line.recoverableGstItc > 0 && (
                              <div className="text-[10px] text-teal-700">ITC {formatInr(line.recoverableGstItc)}</div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-2 min-w-[115px] space-y-1">
                        <select
                          disabled={isDisabled}
                          value={item.fundingParty}
                          onChange={(e) => updateItem(item.id, { fundingParty: e.target.value as ResponsibilityParty })}
                          className="w-full px-1.5 py-1 text-[11px] border border-slate-200 rounded bg-white"
                        >
                          <option value="company">Company</option>
                          <option value="franchisee">Franchisee</option>
                          <option value="shared">Shared ({item.companyFundingPercent}%)</option>
                        </select>
                        {item.fundingParty === 'shared' && (
                          <input
                            type="number"
                            min={0}
                            max={100}
                            disabled={isDisabled}
                            value={item.companyFundingPercent}
                            onChange={(e) => updateItem(item.id, { companyFundingPercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                            className="w-full px-1.5 py-0.5 text-[11px] font-mono border border-slate-200 rounded"
                          />
                        )}
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          disabled={isDisabled}
                          value={item.vendorName}
                          onChange={(e) => updateItem(item.id, { vendorName: e.target.value })}
                          placeholder="Vendor / Landlord"
                          className="w-28 px-2 py-1 text-xs border border-slate-200 rounded"
                        />
                      </td>
                      <td className="py-2 px-2 text-right">
                        {!isDisabled && (
                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Vendor Payment Schedule */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-slate-600" />
            <div>
              <h4 className="text-xs font-semibold text-slate-900">Vendor Payment Schedule & Disbursement Tracker</h4>
              <p className="text-[11px] text-slate-500">
                Scheduled Advance: <span className="font-mono font-semibold">{formatInr(totalScheduledAdvance)}</span> · Balance: <span className="font-mono font-semibold">{formatInr(totalScheduledBalance)}</span>
              </p>
            </div>
          </div>
          {!isDisabled && (
            <button
              type="button"
              onClick={handleAddPayment}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Payment Milestone
            </button>
          )}
        </div>

        {payments.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No vendor payment milestones scheduled yet. Track contractor advances, balance due dates, and payment UTR proofs here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                  <th className="py-2 px-3">Vendor</th>
                  <th className="py-2 px-2">Milestone</th>
                  <th className="py-2 px-2 text-right">Advance (₹)</th>
                  <th className="py-2 px-2 text-right">Balance (₹)</th>
                  <th className="py-2 px-2">Due Date</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 px-2">Proof / UTR Ref</th>
                  <th className="py-2 px-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 px-3">
                      <input
                        type="text"
                        disabled={isDisabled}
                        value={p.vendorName}
                        onChange={(e) => updatePayment(p.id, { vendorName: e.target.value })}
                        placeholder="Vendor name"
                        className="w-32 px-2 py-1 text-xs border border-slate-200 rounded"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="text"
                        disabled={isDisabled}
                        value={p.milestoneLabel}
                        onChange={(e) => updatePayment(p.id, { milestoneLabel: e.target.value })}
                        className="w-36 px-2 py-1 text-xs border border-slate-200 rounded"
                      />
                    </td>
                    <td className="py-2 px-2 text-right">
                      <input
                        type="number"
                        min={0}
                        disabled={isDisabled}
                        value={p.advanceAmount || ''}
                        onChange={(e) => updatePayment(p.id, { advanceAmount: Math.max(0, Number(e.target.value) || 0) })}
                        className="w-24 px-2 py-1 text-right font-mono border border-slate-200 rounded"
                      />
                    </td>
                    <td className="py-2 px-2 text-right">
                      <input
                        type="number"
                        min={0}
                        disabled={isDisabled}
                        value={p.balanceAmount || ''}
                        onChange={(e) => updatePayment(p.id, { balanceAmount: Math.max(0, Number(e.target.value) || 0) })}
                        className="w-24 px-2 py-1 text-right font-mono border border-slate-200 rounded"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="date"
                        disabled={isDisabled}
                        value={p.dueDate}
                        onChange={(e) => updatePayment(p.id, { dueDate: e.target.value })}
                        className="px-2 py-1 text-xs border border-slate-200 rounded"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <select
                        disabled={isDisabled}
                        value={p.paymentStatus}
                        onChange={(e) => updatePayment(p.id, { paymentStatus: e.target.value as VendorPaymentScheduleItem['paymentStatus'] })}
                        className="px-2 py-1 text-xs border border-slate-200 rounded bg-white"
                      >
                        <option value="scheduled">Scheduled</option>
                        <option value="advance_paid">Advance Paid</option>
                        <option value="paid">Paid</option>
                        <option value="overdue">Overdue</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                    <td className="py-2 px-2">
                      <input
                        type="text"
                        disabled={isDisabled}
                        value={p.proofReference}
                        onChange={(e) => updatePayment(p.id, { proofReference: e.target.value })}
                        placeholder="UTR / Invoice #"
                        className="w-32 px-2 py-1 text-xs font-mono border border-slate-200 rounded"
                      />
                    </td>
                    <td className="py-2 px-2 text-right">
                      {!isDisabled && (
                        <button
                          type="button"
                          onClick={() => removePayment(p.id)}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
