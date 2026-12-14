import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Plus, Save, Trash2, Users } from 'lucide-react';
import {
  DARK_STORE_ROLES,
  type DarkStorePlan,
  type ManpowerPlanItem,
  type ResponsibilityParty,
} from '../../../types/darkStoreExpansion';
import { calculateManpowerLine, calculateManpowerSummary } from '../../../utils/darkStoreMath';
import { formatInr, formatNum } from './formatters';

interface ManpowerPlannerTabProps {
  plan: DarkStorePlan;
  canEdit: boolean;
  saving: boolean;
  onSave: (patch: Partial<DarkStorePlan>) => Promise<void>;
}

export const ManpowerPlannerTab: React.FC<ManpowerPlannerTabProps> = ({
  plan,
  canEdit,
  saving,
  onSave,
}) => {
  const [rows, setRows] = useState<ManpowerPlanItem[]>(plan.manpowerPlans || []);
  const [selectedRoleCode, setSelectedRoleCode] = useState(DARK_STORE_ROLES[0].code);
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    setRows(plan.manpowerPlans || []);
  }, [plan.id, plan.updatedAt]);

  const context = useMemo(
    () => ({
      operatingDaysPerWeek: plan.operatingDaysPerWeek || 7,
      expectedDailyOrders: plan.expectedDailyOrders || 0,
      expectedMonthlyOrders: plan.expectedMonthlyOrders || (plan.expectedDailyOrders || 0) * 30,
      activeShiftsCount: plan.numberOfShifts || 2,
      usableAreaSqft: plan.proposedUsableAreaSqft || 0,
    }),
    [plan]
  );

  const summary = useMemo(() => calculateManpowerSummary(rows, context), [rows, context]);
  const isDisabled = !canEdit || plan.isLocked;

  const missingOverrideReason = useMemo(
    () =>
      rows.find(
        (r) =>
          r.manualOverrideHeadcount !== null &&
          r.manualOverrideHeadcount !== undefined &&
          !String(r.overrideReason || '').trim()
      ),
    [rows]
  );

  const handleAddRole = () => {
    const role = DARK_STORE_ROLES.find((r) => r.code === selectedRoleCode) || DARK_STORE_ROLES[0];
    const defaultParty = plan.responsibilityMatrix.manpowerResponsibility;
    const item: ManpowerPlanItem = {
      id: `mp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      roleCode: role.code,
      roleTitle: role.title,
      department: role.department,
      shiftMorning: 1,
      shiftAfternoon: plan.numberOfShifts >= 2 ? 1 : 0,
      shiftEvening: plan.numberOfShifts >= 3 ? 1 : 0,
      shiftNight: plan.numberOfShifts >= 4 ? 1 : 0,
      shiftDurationHours: 8,
      weeklyHoursPerStaff: 48,
      absenteeismPercent: 10,
      sizingMode: role.workloadDriven ? 'max_of_both' : 'shift_hours',
      ordersPerStaffPerShift: role.workloadDriven ? 80 : 0,
      peakHourMultiplier: 1.25,
      manualOverrideHeadcount: null,
      overrideReason: '',
      monthlyBaseSalary: 0,
      statutoryPercent: 13.5,
      monthlyOvertimeBudget: 0,
      monthlyIncentiveBudget: 0,
      isOutsourced: false,
      outsourcedAgencyFeePercent: 0,
      fundingParty: defaultParty,
      companyFundingPercent: defaultParty === 'company' ? 100 : defaultParty === 'franchisee' ? 0 : 50,
    };
    setRows((prev) => [...prev, item]);
  };

  const updateRow = (id: string, patch: Partial<ManpowerPlanItem>) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const next = { ...r, ...patch };
        if (patch.fundingParty === 'company') next.companyFundingPercent = 100;
        if (patch.fundingParty === 'franchisee') next.companyFundingPercent = 0;
        return next;
      })
    );
  };

  const removeRow = (id: string) => setRows((prev) => prev.filter((r) => r.id !== id));

  const handleSave = async () => {
    if (missingOverrideReason) {
      setValidationError(
        `Manual headcount override for "${missingOverrideReason.roleTitle}" requires a documented override reason.`
      );
      return;
    }
    setValidationError('');
    await onSave({ manpowerPlans: rows });
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Dark Store Manpower & Shift Planner (16 Roles)</h3>
          <p className="text-xs text-slate-500">
            Dual sizing engine: Shift Weekly Hours + Absenteeism & Productivity Workload with Peak-Hour Multiplier, statutory payroll, and outsourced agency fee split.
          </p>
        </div>
        {!isDisabled && (
          <button
            type="button"
            disabled={saving || Boolean(missingOverrideReason)}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Manpower Plan'}
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Total Effective Headcount</div>
          <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatNum(summary.totalHeadcount)} staff
          </div>
          <div className="text-[11px] text-slate-500">
            In-House {summary.inHouseHeadcount} · Outsourced {summary.outsourcedHeadcount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Shift vs. Workload Sizing</div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
            {summary.totalShiftBasedHeadcount} / {summary.totalWorkloadBasedHeadcount}
          </div>
          <div className="text-[11px] text-slate-500">{context.operatingDaysPerWeek}d/wk · {context.expectedDailyOrders} ord/d</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Monthly Base + Statutory</div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatInr(summary.totalMonthlyBasePayroll + summary.totalMonthlyStatutory)}
          </div>
          <div className="text-[11px] text-slate-500">Stat: {formatInr(summary.totalMonthlyStatutory)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">OT, Incentives & Agency</div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatInr(summary.totalMonthlyOvertime + summary.totalMonthlyIncentives + summary.totalMonthlyAgencyFees)}
          </div>
          <div className="text-[11px] text-slate-500">Agency: {formatInr(summary.totalMonthlyAgencyFees)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Total Monthly Manpower</div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatInr(summary.totalMonthlyManpowerCost)}
          </div>
          <div className="text-[11px] text-slate-500">
            Co {formatInr(summary.companyMonthlyCost)} · Fr {formatInr(summary.franchiseeMonthlyCost)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Unit Manpower Efficiency</div>
          <div className="text-sm font-bold font-mono tabular-nums text-teal-700 mt-1">
            {formatInr(summary.manpowerCostPerOrder, 2)} / order
          </div>
          <div className="text-[11px] text-slate-500 font-mono">
            {formatInr(summary.manpowerCostPerSqft, 2)} / sq.ft
          </div>
        </div>
      </div>

      {(validationError || missingOverrideReason) && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-center gap-2 text-xs text-rose-800">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>
            {validationError ||
              `Manual headcount override for "${missingOverrideReason?.roleTitle}" requires a documented reason before saving.`}
          </span>
        </div>
      )}

      {/* Add Role Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <select
            disabled={isDisabled}
            value={selectedRoleCode}
            onChange={(e) => setSelectedRoleCode(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white max-w-sm"
          >
            {DARK_STORE_ROLES.map((r) => (
              <option key={r.code} value={r.code}>
                {r.title} — {r.department} {r.workloadDriven ? '(Workload-driven)' : '(Shift-driven)'}
              </option>
            ))}
          </select>
          {!isDisabled && (
            <button
              type="button"
              onClick={handleAddRole}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Role
            </button>
          )}
        </div>
        <div className="text-[11px] text-slate-500 font-mono">
          Shift Formula: ceil((DailySlots × ShiftHrs × Days/Wk / StaffWkHrs) × (1 + Abs%))
        </div>
      </div>

      {/* Manpower Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 space-y-2">
            <Users className="w-6 h-6 text-slate-300 mx-auto" />
            <div>No manpower roles added yet. Add roles from the 16 dark store designations above.</div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                  <th className="py-2.5 px-2.5">Role & Mode</th>
                  <th className="py-2.5 px-2 text-center">Shifts (M/A/E/N)</th>
                  <th className="py-2.5 px-2 text-right">Hrs / Abs% / Peak</th>
                  <th className="py-2.5 px-2 text-right">Calculated vs. Override</th>
                  <th className="py-2.5 px-2 text-right">Salary / Stat%</th>
                  <th className="py-2.5 px-2 text-right">OT / Inc / Agency</th>
                  <th className="py-2.5 px-2 text-right">Monthly Cost</th>
                  <th className="py-2.5 px-2 text-right">Del</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => {
                  const calc = calculateManpowerLine(r, context);
                  const hasOverride = r.manualOverrideHeadcount !== null && r.manualOverrideHeadcount !== undefined;
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/50 align-top">
                      <td className="py-2 px-2.5 min-w-[185px] space-y-1">
                        <div className="font-semibold text-slate-900">{r.roleTitle}</div>
                        <div className="text-[11px] text-slate-500">{r.department}</div>
                        <select
                          disabled={isDisabled}
                          value={r.sizingMode}
                          onChange={(e) => updateRow(r.id, { sizingMode: e.target.value as ManpowerPlanItem['sizingMode'] })}
                          className="w-full px-1.5 py-0.5 text-[11px] border border-slate-200 rounded bg-white"
                        >
                          <option value="shift_hours">Shift Hours Formula</option>
                          <option value="productivity_workload">Workload Productivity</option>
                          <option value="max_of_both">Max of Shift & Workload</option>
                        </select>
                        <select
                          disabled={isDisabled}
                          value={r.fundingParty}
                          onChange={(e) => updateRow(r.id, { fundingParty: e.target.value as ResponsibilityParty })}
                          className="w-full px-1.5 py-0.5 text-[11px] border border-slate-200 rounded bg-slate-50"
                        >
                          <option value="company">Funded: Company</option>
                          <option value="franchisee">Funded: Franchisee</option>
                          <option value="shared">Funded: Shared ({r.companyFundingPercent}%)</option>
                        </select>
                      </td>

                      <td className="py-2 px-2">
                        <div className="grid grid-cols-4 gap-1 w-40 mx-auto">
                          {(['shiftMorning', 'shiftAfternoon', 'shiftEvening', 'shiftNight'] as const).map((sk, idx) => (
                            <input
                              key={sk}
                              type="number"
                              min={0}
                              disabled={isDisabled}
                              value={r[sk]}
                              onChange={(e) => updateRow(r.id, { [sk]: Math.max(0, Number(e.target.value) || 0) })}
                              title={['Morning', 'Afternoon', 'Evening', 'Night'][idx]}
                              className="w-full px-1 py-1 text-center font-mono border border-slate-200 rounded"
                            />
                          ))}
                        </div>
                        <div className="text-[10px] text-center text-slate-400 mt-1">
                          Slots/d: {calc.totalDailyShiftSlots} · {calc.weeklyRequiredHours}h/wk
                        </div>
                      </td>

                      <td className="py-2 px-2 text-right space-y-1 min-w-[130px]">
                        <div className="flex items-center justify-end gap-1 text-[11px]">
                          <span className="text-slate-500">Sh/Wk:</span>
                          <input
                            type="number"
                            min={1}
                            disabled={isDisabled}
                            value={r.shiftDurationHours}
                            onChange={(e) => updateRow(r.id, { shiftDurationHours: Math.max(1, Number(e.target.value) || 8) })}
                            className="w-10 px-1 py-0.5 text-right font-mono border border-slate-200 rounded"
                          />
                          <input
                            type="number"
                            min={1}
                            disabled={isDisabled}
                            value={r.weeklyHoursPerStaff}
                            onChange={(e) => updateRow(r.id, { weeklyHoursPerStaff: Math.max(1, Number(e.target.value) || 48) })}
                            className="w-11 px-1 py-0.5 text-right font-mono border border-slate-200 rounded"
                          />
                        </div>
                        <div className="flex items-center justify-end gap-1 text-[11px]">
                          <span className="text-slate-500">Abs%:</span>
                          <input
                            type="number"
                            min={0}
                            max={50}
                            disabled={isDisabled}
                            value={r.absenteeismPercent}
                            onChange={(e) => updateRow(r.id, { absenteeismPercent: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-12 px-1 py-0.5 text-right font-mono border border-slate-200 rounded"
                          />
                        </div>
                        <div className="flex items-center justify-end gap-1 text-[10px]">
                          <span className="text-slate-500">Ord/Sh · Pk:</span>
                          <input
                            type="number"
                            min={0}
                            disabled={isDisabled}
                            value={r.ordersPerStaffPerShift}
                            onChange={(e) => updateRow(r.id, { ordersPerStaffPerShift: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-12 px-1 py-0.5 text-right font-mono border border-slate-200 rounded"
                          />
                          <input
                            type="number"
                            min={1}
                            step={0.1}
                            disabled={isDisabled}
                            value={r.peakHourMultiplier}
                            onChange={(e) => updateRow(r.id, { peakHourMultiplier: Math.max(1, Number(e.target.value) || 1) })}
                            className="w-11 px-1 py-0.5 text-right font-mono border border-slate-200 rounded"
                          />
                        </div>
                      </td>

                      <td className="py-2 px-2 text-right min-w-[145px] space-y-1">
                        <div className="text-[11px] font-mono text-slate-600">
                          Sh {calc.shiftBasedHeadcount} · Wk {calc.workloadBasedHeadcount} · Rec <strong>{calc.recommendedHeadcount}</strong>
                        </div>
                        <div className="flex items-center justify-end gap-1">
                          <span className="text-[10px] text-slate-500">Override:</span>
                          <input
                            type="number"
                            min={0}
                            disabled={isDisabled}
                            placeholder="Auto"
                            value={r.manualOverrideHeadcount ?? ''}
                            onChange={(e) =>
                              updateRow(r.id, {
                                manualOverrideHeadcount: e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                              })
                            }
                            className="w-16 px-1.5 py-0.5 text-right font-mono border border-slate-200 rounded"
                          />
                        </div>
                        {hasOverride && (
                          <input
                            type="text"
                            disabled={isDisabled}
                            value={r.overrideReason}
                            onChange={(e) => updateRow(r.id, { overrideReason: e.target.value })}
                            placeholder="Required override reason *"
                            className={`w-full px-1.5 py-0.5 text-[11px] border rounded ${
                              !r.overrideReason.trim() ? 'border-rose-400 bg-rose-50' : 'border-slate-200'
                            }`}
                          />
                        )}
                        <div className="text-xs font-mono font-bold text-slate-900">
                          Effective: {calc.effectiveHeadcount}
                        </div>
                      </td>

                      <td className="py-2 px-2 text-right space-y-1">
                        <input
                          type="number"
                          min={0}
                          disabled={isDisabled}
                          value={r.monthlyBaseSalary || ''}
                          onChange={(e) => updateRow(r.id, { monthlyBaseSalary: Math.max(0, Number(e.target.value) || 0) })}
                          placeholder="Salary ₹"
                          className="w-24 px-1.5 py-1 text-right font-mono border border-slate-200 rounded"
                        />
                        <div className="flex items-center justify-end gap-1 text-[10px]">
                          <span className="text-slate-500">Stat %</span>
                          <input
                            type="number"
                            min={0}
                            max={40}
                            step={0.5}
                            disabled={isDisabled || r.isOutsourced}
                            value={r.statutoryPercent}
                            onChange={(e) => updateRow(r.id, { statutoryPercent: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-14 px-1 py-0.5 text-right font-mono border border-slate-200 rounded disabled:bg-slate-100"
                          />
                        </div>
                        <label className="flex items-center justify-end gap-1 text-[10px] text-slate-700">
                          <input
                            type="checkbox"
                            disabled={isDisabled}
                            checked={r.isOutsourced}
                            onChange={(e) => updateRow(r.id, { isOutsourced: e.target.checked })}
                          />
                          Outsourced
                        </label>
                      </td>

                      <td className="py-2 px-2 text-right space-y-1">
                        <input
                          type="number"
                          min={0}
                          disabled={isDisabled}
                          value={r.monthlyOvertimeBudget || ''}
                          onChange={(e) => updateRow(r.id, { monthlyOvertimeBudget: Math.max(0, Number(e.target.value) || 0) })}
                          placeholder="OT ₹"
                          title="Monthly Overtime Budget"
                          className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 rounded"
                        />
                        <input
                          type="number"
                          min={0}
                          disabled={isDisabled}
                          value={r.monthlyIncentiveBudget || ''}
                          onChange={(e) => updateRow(r.id, { monthlyIncentiveBudget: Math.max(0, Number(e.target.value) || 0) })}
                          placeholder="Incent ₹"
                          title="Monthly Incentives Budget"
                          className="w-20 px-1.5 py-0.5 text-right font-mono border border-slate-200 rounded"
                        />
                        {r.isOutsourced && (
                          <div className="flex items-center justify-end gap-1 text-[10px]">
                            <span>Fee%</span>
                            <input
                              type="number"
                              min={0}
                              max={35}
                              disabled={isDisabled}
                              value={r.outsourcedAgencyFeePercent}
                              onChange={(e) => updateRow(r.id, { outsourcedAgencyFeePercent: Math.max(0, Number(e.target.value) || 0) })}
                              className="w-12 px-1 py-0.5 text-right font-mono border border-slate-200 rounded"
                            />
                          </div>
                        )}
                      </td>

                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        <div className="font-bold text-slate-900">{formatInr(calc.totalMonthlyCost)}</div>
                        <div className="text-[10px] text-slate-500">Base {formatInr(calc.monthlyBasePayroll)}</div>
                        {calc.monthlyStatutoryCost > 0 && (
                          <div className="text-[10px] text-slate-500">Stat {formatInr(calc.monthlyStatutoryCost)}</div>
                        )}
                        {calc.monthlyAgencyFee > 0 && (
                          <div className="text-[10px] text-amber-700">Agcy {formatInr(calc.monthlyAgencyFee)}</div>
                        )}
                      </td>

                      <td className="py-2 px-2 text-right">
                        {!isDisabled && (
                          <button
                            type="button"
                            onClick={() => removeRow(r.id)}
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
    </div>
  );
};
