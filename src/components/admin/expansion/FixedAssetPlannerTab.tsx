import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  CopyPlus,
  Download,
  PackageCheck,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  APPROVED_LAUNCH_STAGES,
  FIXED_ASSET_CATEGORIES,
  type DarkStorePlan,
  type FixedAssetCategoryGroup,
  type FixedAssetPlanItem,
  type LiveBranchFixedAsset,
  type ResponsibilityParty,
} from '../../../types/darkStoreExpansion';
import { calculateFixedAssetLine, calculateFixedAssetSummary } from '../../../utils/darkStoreMath';
import { exportSheetsToExcel } from '../../../utils/excelHelper';
import { parseFixedAssetsFromExcel } from '../../../services/darkStoreExpansionService';
import { formatInr, formatNum } from './formatters';

interface FixedAssetPlannerTabProps {
  plan: DarkStorePlan;
  otherPlans: Array<{ id: string; planningId: string; proposedStoreName: string }>;
  liveAssetRegister: LiveBranchFixedAsset[];
  canEdit: boolean;
  saving: boolean;
  onSave: (patch: Partial<DarkStorePlan>) => Promise<void>;
  onCopyFromPlan: (sourcePlanId: string) => Promise<void>;
  onConvertAssetsToRegister: () => Promise<void>;
}

export const FixedAssetPlannerTab: React.FC<FixedAssetPlannerTabProps> = ({
  plan,
  otherPlans,
  liveAssetRegister,
  canEdit,
  saving,
  onSave,
  onCopyFromPlan,
  onConvertAssetsToRegister,
}) => {
  const [assets, setAssets] = useState<FixedAssetPlanItem[]>(plan.fixedAssets || []);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [showRegister, setShowRegister] = useState(false);
  const [importMsg, setImportMsg] = useState('');
  const [importErr, setImportErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setAssets(plan.fixedAssets || []);
  }, [plan.id, plan.updatedAt]);

  const summary = useMemo(() => calculateFixedAssetSummary(assets), [assets]);
  const isDisabled = !canEdit || plan.isLocked;
  const canConvertAssets =
    canEdit &&
    APPROVED_LAUNCH_STAGES.includes(plan.workflowStage) &&
    Boolean(plan.convertedBranchId) &&
    assets.some((a) => !a.isConvertedToRegister);

  const visibleAssets = useMemo(() => {
    if (activeCategory === 'all') return assets;
    return assets.filter((a) => a.categoryGroup === activeCategory);
  }, [assets, activeCategory]);

  const handleAddAsset = (group?: FixedAssetCategoryGroup) => {
    const defaultParty = plan.responsibilityMatrix.setupInvestmentResponsibility;
    const next: FixedAssetPlanItem = {
      id: `fa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      categoryGroup: group || (activeCategory !== 'all' ? (activeCategory as FixedAssetCategoryGroup) : 'storage_infrastructure'),
      assetName: '',
      specification: '',
      unitCost: 0,
      quantity: 1,
      gstPercent: 18,
      gstInputCreditEligible: true,
      transportCost: 0,
      installationCost: 0,
      otherCharges: 0,
      ownershipParty: plan.responsibilityMatrix.assetOwnership,
      fundingParty: defaultParty,
      companyFundingPercent: defaultParty === 'company' ? 100 : defaultParty === 'franchisee' ? 0 : 50,
      vendorName: '',
      usefulLifeMonths: 60,
      notes: '',
      isConvertedToRegister: false,
    };
    setAssets((prev) => [next, ...prev]);
  };

  const updateAsset = (id: string, patch: Partial<FixedAssetPlanItem>) => {
    setAssets((prev) =>
      prev.map((a) => {
        if (a.id !== id) return a;
        const next = { ...a, ...patch };
        if (patch.fundingParty === 'company') next.companyFundingPercent = 100;
        if (patch.fundingParty === 'franchisee') next.companyFundingPercent = 0;
        return next;
      })
    );
  };

  const duplicateAsset = (item: FixedAssetPlanItem) => {
    const copy: FixedAssetPlanItem = {
      ...item,
      id: `fa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      assetName: `${item.assetName} (Copy)`,
      isConvertedToRegister: false,
    };
    setAssets((prev) => [copy, ...prev]);
  };

  const removeAsset = (id: string) => {
    setAssets((prev) => prev.filter((a) => a.id !== id));
  };

  const handleDownloadTemplate = async () => {
    await exportSheetsToExcel(
      [
        {
          name: 'FixedAssets',
          rows:
            assets.length > 0
              ? assets.map((a) => ({
                  Category: a.categoryGroup,
                  'Asset Name': a.assetName,
                  Specification: a.specification,
                  Qty: a.quantity,
                  'Unit Cost': a.unitCost,
                  'GST %': a.gstPercent,
                  'ITC Eligible': a.gstInputCreditEligible ? 'Yes' : 'No',
                  Transport: a.transportCost,
                  Installation: a.installationCost,
                  'Other Charges': a.otherCharges,
                  Ownership: a.ownershipParty,
                  'Funded By': a.fundingParty,
                  'Company %': a.companyFundingPercent,
                  Vendor: a.vendorName,
                  'Useful Life Months': a.usefulLifeMonths,
                  Notes: a.notes,
                }))
              : [
                  {
                    Category: 'storage_infrastructure',
                    'Asset Name': 'Heavy-Duty Slotted Angle Rack 6ft',
                    Specification: '5-tier powder coated 200kg/shelf',
                    Qty: 10,
                    'Unit Cost': 8500,
                    'GST %': 18,
                    'ITC Eligible': 'Yes',
                    Transport: 2500,
                    Installation: 3000,
                    'Other Charges': 0,
                    Ownership: plan.responsibilityMatrix.assetOwnership,
                    'Funded By': plan.responsibilityMatrix.setupInvestmentResponsibility,
                    'Company %': 100,
                    Vendor: '',
                    'Useful Life Months': 60,
                    Notes: '',
                  },
                ],
        },
      ],
      `${plan.planningId}_fixed_assets_template.xlsx`
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportErr('');
    setImportMsg('');
    try {
      const imported = await parseFixedAssetsFromExcel(
        file,
        plan.responsibilityMatrix.setupInvestmentResponsibility
      );
      if (imported.length === 0) {
        setImportErr('No valid asset rows found in uploaded spreadsheet.');
        return;
      }
      setAssets((prev) => [...imported, ...prev]);
      setImportMsg(`Imported ${imported.length} fixed assets from "${file.name}". Click "Save Fixed Assets" to persist.`);
    } catch (err: any) {
      setImportErr(err?.message || 'Unable to parse fixed asset spreadsheet.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Fixed Asset Planner (Categories A–H)</h3>
          <p className="text-xs text-slate-500">
            Separates Recoverable Input GST (ITC) from Capitalized Asset Cost and tracks straight-line monthly depreciation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowRegister((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
          >
            <PackageCheck className="w-3.5 h-3.5 text-teal-700" />
            {showRegister ? 'Back to Planner' : `Live Asset Register (${liveAssetRegister.length})`}
          </button>
          {canConvertAssets && (
            <button
              type="button"
              disabled={saving}
              onClick={onConvertAssetsToRegister}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Convert Approved Assets to Live Register
            </button>
          )}
          {!isDisabled && (
            <button
              type="button"
              disabled={saving}
              onClick={() => onSave({ fixedAssets: assets })}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Fixed Assets'}
            </button>
          )}
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Base + Ancillary</div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatInr(summary.totalBaseCost + summary.totalAncillaryCharges)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">{assets.length} asset lines</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Capitalized Cost (Excl. ITC)</div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatInr(summary.totalCapitalizedCost)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Depreciable balance-sheet base</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Recoverable GST (ITC)</div>
          <div className="text-sm font-bold font-mono tabular-nums text-teal-700 mt-1">
            {formatInr(summary.totalRecoverableGstItc)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Non-rec GST: {formatInr(summary.totalNonRecoverableGst)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Total Cash Outflow</div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatInr(summary.totalCashOutflow)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Upfront vendor payable</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Company / Franchisee</div>
          <div className="text-xs font-mono tabular-nums text-slate-900 mt-1">
            Co: {formatInr(summary.companyCashOutflow)}
          </div>
          <div className="text-xs font-mono tabular-nums text-teal-700">
            Fr: {formatInr(summary.franchiseeCashOutflow)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Monthly Depreciation</div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatInr(summary.totalMonthlyDepreciation)}/mo
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Straight-line P&L non-cash</div>
        </div>
      </div>

      {showRegister ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h4 className="text-xs font-semibold text-slate-900">
              Live Branch Fixed Asset Register ({liveAssetRegister.length} registered assets)
            </h4>
            <span className="text-[11px] text-slate-500">Auto-tagged when approved store plans are converted</span>
          </div>
          {liveAssetRegister.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No live branch fixed assets registered yet. Approve a plan, convert it to a live store, and click "Convert Approved Assets to Live Register".
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                    <th className="py-2.5 px-3">Asset Tag</th>
                    <th className="py-2.5 px-3">Branch</th>
                    <th className="py-2.5 px-3">Asset & Spec</th>
                    <th className="py-2.5 px-2 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Capitalized Cost</th>
                    <th className="py-2.5 px-3 text-right">Recoverable ITC</th>
                    <th className="py-2.5 px-3">Ownership / Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {liveAssetRegister.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">{r.assetTag}</td>
                      <td className="py-2.5 px-3">{r.branchName}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900">{r.assetName}</div>
                        <div className="text-[11px] text-slate-500">{r.specification}</div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono">{r.quantity}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{formatInr(r.capitalizedCost)}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-teal-700">{formatInr(r.recoverableGstItc)}</td>
                      <td className="py-2.5 px-3 capitalize text-slate-700">
                        {r.ownershipParty} · {r.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Category Filter Tabs + Bulk Actions */}
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className={`px-2.5 py-1 text-xs rounded-md font-medium ${
                  activeCategory === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All ({assets.length})
              </button>
              {FIXED_ASSET_CATEGORIES.map((cat) => {
                const count = assets.filter((a) => a.categoryGroup === cat.id).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategory(cat.id)}
                    className={`px-2.5 py-1 text-xs rounded-md font-medium ${
                      activeCategory === cat.id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {cat.code}. {cat.label} ({count})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                {!isDisabled && (
                  <button
                    type="button"
                    onClick={() => handleAddAsset()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Fixed Asset
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export / Template (.xlsx)
                </button>
                {!isDisabled && (
                  <>
                    <input
                      ref={fileRef}
                      type="file"
                      accept=".xlsx,.csv"
                      onChange={handleImportFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Import Excel / CSV
                    </button>
                  </>
                )}
              </div>

              {!isDisabled && otherPlans.length > 0 && (
                <div className="inline-flex items-center gap-1.5">
                  <CopyPlus className="w-3.5 h-3.5 text-slate-500" />
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (e.target.value) {
                        void onCopyFromPlan(e.target.value);
                        e.target.value = '';
                      }
                    }}
                    className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
                  >
                    <option value="">Copy Assets from Another Plan...</option>
                    {otherPlans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.planningId} — {p.proposedStoreName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {importMsg && (
              <div className="text-xs text-teal-700 bg-teal-50 border border-teal-200 rounded-md px-3 py-2">{importMsg}</div>
            )}
            {importErr && (
              <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-3 py-2">{importErr}</div>
            )}
          </div>

          {/* Fixed Asset Lines Table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            {visibleAssets.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No fixed assets added in this category yet. Click "Add Fixed Asset" or upload an Excel schedule.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                      <th className="py-2.5 px-2.5">Category & Asset Name</th>
                      <th className="py-2.5 px-2 text-right">Qty</th>
                      <th className="py-2.5 px-2 text-right">Unit Cost (₹)</th>
                      <th className="py-2.5 px-2 text-right">GST % / ITC</th>
                      <th className="py-2.5 px-2 text-right">Transp / Inst</th>
                      <th className="py-2.5 px-2 text-right">Capitalized</th>
                      <th className="py-2.5 px-2 text-right">Cash Outflow</th>
                      <th className="py-2.5 px-2">Funding / Life</th>
                      <th className="py-2.5 px-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleAssets.map((a) => {
                      const calc = calculateFixedAssetLine(a);
                      return (
                        <tr key={a.id} className="hover:bg-slate-50/50 align-top">
                          <td className="py-2 px-2.5 min-w-[220px] space-y-1">
                            <select
                              disabled={isDisabled}
                              value={a.categoryGroup}
                              onChange={(e) => updateAsset(a.id, { categoryGroup: e.target.value as FixedAssetCategoryGroup })}
                              className="w-full text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded px-1.5 py-0.5"
                            >
                              {FIXED_ASSET_CATEGORIES.map((c) => (
                                <option key={c.id} value={c.id}>{c.code}. {c.label}</option>
                              ))}
                            </select>
                            <input
                              type="text"
                              disabled={isDisabled}
                              value={a.assetName}
                              onChange={(e) => updateAsset(a.id, { assetName: e.target.value })}
                              placeholder="Asset name (e.g. Visi Cooler 400L)"
                              className="w-full px-2 py-1 text-xs font-medium border border-slate-200 rounded"
                            />
                            <input
                              type="text"
                              disabled={isDisabled}
                              value={a.specification}
                              onChange={(e) => updateAsset(a.id, { specification: e.target.value })}
                              placeholder="Spec / Vendor"
                              className="w-full px-2 py-0.5 text-[11px] text-slate-600 border border-slate-100 rounded"
                            />
                          </td>
                          <td className="py-2 px-2 text-right">
                            <input
                              type="number"
                              min={1}
                              disabled={isDisabled}
                              value={a.quantity}
                              onChange={(e) => updateAsset(a.id, { quantity: Math.max(1, Number(e.target.value) || 1) })}
                              className="w-14 px-1.5 py-1 text-right font-mono border border-slate-200 rounded"
                            />
                          </td>
                          <td className="py-2 px-2 text-right">
                            <input
                              type="number"
                              min={0}
                              disabled={isDisabled}
                              value={a.unitCost || ''}
                              onChange={(e) => updateAsset(a.id, { unitCost: Math.max(0, Number(e.target.value) || 0) })}
                              className="w-24 px-1.5 py-1 text-right font-mono border border-slate-200 rounded"
                            />
                          </td>
                          <td className="py-2 px-2 text-right space-y-1">
                            <input
                              type="number"
                              min={0}
                              max={28}
                              disabled={isDisabled}
                              value={a.gstPercent}
                              onChange={(e) => updateAsset(a.id, { gstPercent: Math.max(0, Math.min(28, Number(e.target.value) || 0)) })}
                              className="w-16 px-1.5 py-1 text-right font-mono border border-slate-200 rounded"
                            />
                            <label className="flex items-center justify-end gap-1 text-[11px] text-slate-600 cursor-pointer">
                              <input
                                type="checkbox"
                                disabled={isDisabled}
                                checked={a.gstInputCreditEligible}
                                onChange={(e) => updateAsset(a.id, { gstInputCreditEligible: e.target.checked })}
                              />
                              ITC
                            </label>
                            <div className="text-[10px] font-mono text-teal-700">
                              {calc.recoverableGstItc > 0 ? `ITC ${formatInr(calc.recoverableGstItc)}` : 'No ITC'}
                            </div>
                          </td>
                          <td className="py-2 px-2 text-right space-y-1">
                            <input
                              type="number"
                              min={0}
                              disabled={isDisabled}
                              value={a.transportCost || ''}
                              onChange={(e) => updateAsset(a.id, { transportCost: Math.max(0, Number(e.target.value) || 0) })}
                              placeholder="Transp"
                              title="Transport Cost"
                              className="w-20 px-1.5 py-1 text-right font-mono border border-slate-200 rounded"
                            />
                            <input
                              type="number"
                              min={0}
                              disabled={isDisabled}
                              value={a.installationCost || ''}
                              onChange={(e) => updateAsset(a.id, { installationCost: Math.max(0, Number(e.target.value) || 0) })}
                              placeholder="Install"
                              title="Installation Cost"
                              className="w-20 px-1.5 py-1 text-right font-mono border border-slate-200 rounded"
                            />
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums">
                            <div className="font-semibold text-slate-900">{formatInr(calc.capitalizedAssetCost)}</div>
                            <div className="text-[10px] text-slate-500">Depr {formatInr(calc.monthlyDepreciation)}/m</div>
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {formatInr(calc.totalCashOutflow)}
                          </td>
                          <td className="py-2 px-2 min-w-[130px] space-y-1">
                            <select
                              disabled={isDisabled}
                              value={a.fundingParty}
                              onChange={(e) => updateAsset(a.id, { fundingParty: e.target.value as ResponsibilityParty })}
                              className="w-full px-1.5 py-1 text-[11px] border border-slate-200 rounded bg-white"
                            >
                              <option value="company">Company</option>
                              <option value="franchisee">Franchisee</option>
                              <option value="shared">Shared ({a.companyFundingPercent}% Co)</option>
                            </select>
                            {a.fundingParty === 'shared' && (
                              <input
                                type="number"
                                min={0}
                                max={100}
                                disabled={isDisabled}
                                value={a.companyFundingPercent}
                                onChange={(e) => updateAsset(a.id, { companyFundingPercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                                title="Company Funding %"
                                className="w-full px-1.5 py-0.5 text-[11px] font-mono border border-slate-200 rounded"
                              />
                            )}
                            <div className="flex items-center gap-1 text-[10px] text-slate-500">
                              <span>Life:</span>
                              <input
                                type="number"
                                min={1}
                                max={240}
                                disabled={isDisabled}
                                value={a.usefulLifeMonths}
                                onChange={(e) => updateAsset(a.id, { usefulLifeMonths: Math.max(1, Number(e.target.value) || 60) })}
                                className="w-12 px-1 py-0.5 font-mono border border-slate-200 rounded text-right"
                              />
                              <span>mo</span>
                            </div>
                          </td>
                          <td className="py-2 px-2 text-right whitespace-nowrap">
                            {a.isConvertedToRegister && (
                              <div className="text-[10px] font-semibold text-emerald-700 mb-1">Registered</div>
                            )}
                            {!isDisabled && (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => duplicateAsset(a)}
                                  title="Duplicate asset"
                                  className="p-1 text-slate-400 hover:text-slate-700"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeAsset(a.id)}
                                  title="Delete asset"
                                  className="p-1 text-slate-400 hover:text-rose-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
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
          {assets.length > 0 && (
            <div className="text-[11px] text-slate-500">
              Total Units across lines: <span className="font-mono font-semibold text-slate-800">{formatNum(assets.reduce((a, b) => a + b.quantity, 0))}</span> · Recoverable Input GST (ITC) is tracked separately and excluded from depreciable asset cost and P&L expenses.
            </div>
          )}
        </>
      )}
    </div>
  );
};
