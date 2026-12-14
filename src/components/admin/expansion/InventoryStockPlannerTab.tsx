import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CopyPlus,
  Download,
  Plus,
  Save,
  ShoppingCart,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStore } from '../../../context/StoreContext';
import {
  APPROVED_LAUNCH_STAGES,
  type DarkStorePlan,
  type InventoryDemandSource,
  type InventoryPlanItem,
  type InventoryStorageClass,
  type ResponsibilityParty,
} from '../../../types/darkStoreExpansion';
import { calculateInventoryLine, calculateInventorySummary } from '../../../utils/darkStoreMath';
import { exportSheetsToExcel } from '../../../utils/excelHelper';
import { parseInventoryFromExcel } from '../../../services/darkStoreExpansionService';
import { formatInr, formatNum } from './formatters';

interface InventoryStockPlannerTabProps {
  plan: DarkStorePlan;
  otherPlans: Array<{ id: string; planningId: string; proposedStoreName: string }>;
  canEdit: boolean;
  saving: boolean;
  onSave: (patch: Partial<DarkStorePlan>) => Promise<void>;
  onCopyFromPlan: (sourcePlanId: string) => Promise<void>;
  onGenerateInitialPos: (items: InventoryPlanItem[]) => Promise<void>;
}

const RISK_LABEL: Record<string, { label: string; cls: string }> = {
  oos_risk: { label: 'OOS Risk', cls: 'text-rose-700 font-semibold' },
  overstock_risk: { label: 'Overstock', cls: 'text-amber-700 font-semibold' },
  expiry_risk: { label: 'Expiry Risk', cls: 'text-rose-700 font-semibold' },
  lead_time_risk: { label: 'Lead-Time Risk', cls: 'text-amber-700 font-semibold' },
};

export const InventoryStockPlannerTab: React.FC<InventoryStockPlannerTabProps> = ({
  plan,
  otherPlans,
  canEdit,
  saving,
  onSave,
  onCopyFromPlan,
  onGenerateInitialPos,
}) => {
  const { products, orders } = useStore();
  const [items, setItems] = useState<InventoryPlanItem[]>(plan.inventoryItems || []);
  const [selectedCatalogId, setSelectedCatalogId] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setItems(plan.inventoryItems || []);
  }, [plan.id, plan.updatedAt]);

  const summary = useMemo(() => calculateInventorySummary(items), [items]);
  const isDisabled = !canEdit || plan.isLocked;
  const canGeneratePo =
    canEdit &&
    APPROVED_LAUNCH_STAGES.includes(plan.workflowStage) &&
    items.some((i) => !i.poGeneratedId);

  // Estimate historical daily demand per product from existing live orders (last 30 days)
  const historicalVelocityMap = useMemo(() => {
    const counts = new Map<string, number>();
    const cutoff = Date.now() - 30 * 86400000;
    (orders || []).forEach((ord: any) => {
      const ts = new Date(ord.createdAt || ord.date || 0).getTime();
      if (Number.isFinite(ts) && ts >= cutoff && Array.isArray(ord.items)) {
        ord.items.forEach((line: any) => {
          const pid = String(line.productId || line.id || '');
          if (pid) counts.set(pid, (counts.get(pid) || 0) + (Number(line.quantity) || 1));
        });
      }
    });
    return counts;
  }, [orders]);

  const handleAddFromCatalog = () => {
    const prod = (products || []).find((p) => p.id === selectedCatalogId) as any;
    if (!prod) return;
    const defaultParty = plan.responsibilityMatrix.openingInventoryFunding;
    const hist30 = historicalVelocityMap.get(prod.id) || 0;
    const estimatedDaily = hist30 > 0 ? Math.max(0.5, Math.round((hist30 / 30) * 10) / 10) : 2;
    const sellPrice = Number(prod.sellingPrice ?? prod.price ?? prod.mrp ?? 0);
    const unitCost = Math.round(Number(prod.costPrice ?? sellPrice * 0.78) * 100) / 100;
    const isHighVal = sellPrice >= 10000;

    const item: InventoryPlanItem = {
      id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      productId: prod.id,
      sku: prod.sku || prod.id.slice(0, 10).toUpperCase(),
      productName: prod.name,
      category: String(prod.category || prod.categoryId || 'Electronics'),
      demandSource: hist30 > 0 ? 'historical_store' : 'manual',
      avgDailyDemand: estimatedDaily,
      leadTimeDays: 4,
      minStockDays: 7,
      safetyStockDays: 3,
      openingStockDays: 14,
      maxStockDays: 30,
      moq: 1,
      casePackSize: 1,
      storageClass: isHighVal ? 'high_value' : 'ambient',
      unitCost,
      sellingPrice: sellPrice,
      gstPercent: prod.gstRate ?? 18,
      gstInputCreditEligible: true,
      fundingParty: defaultParty,
      companyFundingPercent: defaultParty === 'company' ? 100 : defaultParty === 'franchisee' ? 0 : 50,
      supplierName: prod.brand || '',
    };
    setItems((prev) => [item, ...prev]);
    setSelectedCatalogId('');
  };

  const handleAddBlankSku = () => {
    const defaultParty = plan.responsibilityMatrix.openingInventoryFunding;
    const item: InventoryPlanItem = {
      id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sku: `SKU-${items.length + 1}`,
      productName: '',
      category: 'Electronics',
      demandSource: 'manual',
      avgDailyDemand: 2,
      leadTimeDays: 4,
      minStockDays: 7,
      safetyStockDays: 3,
      openingStockDays: 15,
      maxStockDays: 30,
      moq: 5,
      casePackSize: 1,
      storageClass: 'ambient',
      unitCost: 0,
      sellingPrice: 0,
      gstPercent: 18,
      gstInputCreditEligible: true,
      fundingParty: defaultParty,
      companyFundingPercent: defaultParty === 'company' ? 100 : defaultParty === 'franchisee' ? 0 : 50,
      supplierName: '',
    };
    setItems((prev) => [item, ...prev]);
  };

  const updateItem = (id: string, patch: Partial<InventoryPlanItem>) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const next = { ...it, ...patch };
        if (patch.fundingParty === 'company') next.companyFundingPercent = 100;
        if (patch.fundingParty === 'franchisee') next.companyFundingPercent = 0;
        return next;
      })
    );
  };

  const removeItem = (id: string) => setItems((prev) => prev.filter((x) => x.id !== id));

  const handleDownloadTemplate = async () => {
    await exportSheetsToExcel(
      [
        {
          name: 'OpeningInventory',
          rows:
            items.length > 0
              ? items.map((i) => ({
                  SKU: i.sku,
                  'Product Name': i.productName,
                  Category: i.category,
                  Storage: i.storageClass,
                  'Avg Daily Demand': i.avgDailyDemand,
                  'Lead Time': i.leadTimeDays,
                  'Min Stock Days': i.minStockDays,
                  'Safety Days': i.safetyStockDays,
                  'Opening Days': i.openingStockDays,
                  'Max Days': i.maxStockDays,
                  MOQ: i.moq,
                  'Case Pack': i.casePackSize,
                  'Unit Cost': i.unitCost,
                  'Selling Price': i.sellingPrice,
                  'GST %': i.gstPercent,
                  'ITC Eligible': i.gstInputCreditEligible ? 'Yes' : 'No',
                  'Funded By': i.fundingParty,
                  Supplier: i.supplierName,
                  'Shelf Life Days': i.shelfLifeDays || '',
                }))
              : [
                  {
                    SKU: 'JE-PWR-20W',
                    'Product Name': '20W USB-C Fast Charger',
                    Category: 'Mobile Accessories',
                    Storage: 'ambient',
                    'Avg Daily Demand': 8,
                    'Lead Time': 4,
                    'Min Stock Days': 7,
                    'Safety Days': 3,
                    'Opening Days': 14,
                    'Max Days': 30,
                    MOQ: 50,
                    'Case Pack': 10,
                    'Unit Cost': 320,
                    'Selling Price': 599,
                    'GST %': 18,
                    'ITC Eligible': 'Yes',
                    'Funded By': plan.responsibilityMatrix.openingInventoryFunding,
                    Supplier: 'Authorized Distributor',
                    'Shelf Life Days': '',
                  },
                ],
        },
      ],
      `${plan.planningId}_opening_inventory_template.xlsx`
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErr('');
    setMsg('');
    try {
      const parsed = await parseInventoryFromExcel(file, plan.responsibilityMatrix.openingInventoryFunding);
      if (parsed.length === 0) {
        setErr('No valid SKU rows found in spreadsheet.');
        return;
      }
      setItems((prev) => [...parsed, ...prev]);
      setMsg(`Imported ${parsed.length} SKUs from "${file.name}". Click "Save Inventory Plan" to persist.`);
    } catch (e2: any) {
      setErr(e2?.message || 'Unable to parse opening inventory spreadsheet.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Minimum Inventory & Opening Stock Planner</h3>
          <p className="text-xs text-slate-500">
            Independently calculates Minimum Stock, Safety Stock, Reorder Point, Opening Stock (MOQ & case-pack rounded), and Maximum Stock.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canGeneratePo && (
            <button
              type="button"
              disabled={saving}
              onClick={() => onGenerateInitialPos(items.filter((i) => !i.poGeneratedId))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              Generate Initial Purchase Order
            </button>
          )}
          {!isDisabled && (
            <button
              type="button"
              disabled={saving}
              onClick={() => onSave({ inventoryItems: items })}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Inventory Plan'}
            </button>
          )}
        </div>
      </div>

      {/* Independent Stock KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Minimum Stock Value</div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatInr(summary.totalMinimumStockValueBase)}
          </div>
          <div className="text-[11px] text-slate-500">{formatNum(summary.totalMinimumStockUnits)} units</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Opening Stock (Pre-Tax)</div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatInr(summary.totalOpeningStockValueBase)}
          </div>
          <div className="text-[11px] text-slate-500">{formatNum(summary.totalOpeningStockUnits)} units (MOQ/Pack)</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Opening Cash Outflow</div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatInr(summary.totalOpeningStockCashOutflow)}
          </div>
          <div className="text-[11px] text-teal-700">ITC: {formatInr(summary.totalOpeningStockRecoverableItc)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Maximum Stock Ceiling</div>
          <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatInr(summary.totalMaximumStockValueBase)}
          </div>
          <div className="text-[11px] text-slate-500">{formatNum(summary.totalMaximumStockUnits)} units</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Storage Class Mix</div>
          <div className="text-[11px] font-mono text-slate-800 mt-1">
            Amb {summary.byStorageClass.ambient?.skuCount || 0} · HV {summary.byStorageClass.high_value?.skuCount || 0}
          </div>
          <div className="text-[11px] font-mono text-sky-700">
            Chil {summary.byStorageClass.chilled?.skuCount || 0} · Frz {summary.byStorageClass.frozen?.skuCount || 0}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-[11px] text-slate-500">Inventory Risk Flags</div>
          <div className="text-xs font-mono text-rose-700 mt-1">
            OOS {summary.riskCounts.oosRisk} · Exp {summary.riskCounts.expiryRisk}
          </div>
          <div className="text-xs font-mono text-amber-700">
            Over {summary.riskCounts.overstockRisk} · LT {summary.riskCounts.leadTimeRisk}
          </div>
        </div>
      </div>

      {/* Add SKU Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {!isDisabled && (
              <>
                <select
                  value={selectedCatalogId}
                  onChange={(e) => setSelectedCatalogId(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white max-w-xs"
                >
                  <option value="">Pick SKU from Live Catalogue ({products.length})...</option>
                  {products.slice(0, 200).map((p: any) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — ₹{p.price}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!selectedCatalogId}
                  onClick={handleAddFromCatalog}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Catalog SKU
                </button>
                <button
                  type="button"
                  onClick={handleAddBlankSku}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                >
                  + Custom SKU
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              Template (.xlsx)
            </button>
            {!isDisabled && (
              <>
                <input ref={fileRef} type="file" accept=".xlsx,.csv" onChange={handleImportFile} className="hidden" />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Excel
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
                <option value="">Copy Inventory from Plan...</option>
                {otherPlans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.planningId} — {p.proposedStoreName}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {msg && <div className="text-xs text-teal-700 bg-teal-50 border border-teal-200 rounded px-3 py-2">{msg}</div>}
        {err && <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded px-3 py-2">{err}</div>}
      </div>

      {/* SKU Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {items.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No opening inventory SKUs configured yet. Pick products from the live Javed Electronics catalog or upload an Excel stock list.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                  <th className="py-2.5 px-2.5">SKU / Product / Source</th>
                  <th className="py-2.5 px-2 text-right">Daily / LT</th>
                  <th className="py-2.5 px-2 text-right">Days (Min/Saf/Opn/Max)</th>
                  <th className="py-2.5 px-2 text-right">MOQ / Pack</th>
                  <th className="py-2.5 px-2 text-right">Independent Stock Units</th>
                  <th className="py-2.5 px-2 text-right">Unit Cost / GST</th>
                  <th className="py-2.5 px-2 text-right">Opening Cash</th>
                  <th className="py-2.5 px-2">Risks & PO</th>
                  <th className="py-2.5 px-2 text-right">Del</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const calc = calculateInventoryLine(item);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/50 align-top">
                      <td className="py-2 px-2.5 min-w-[200px] space-y-1">
                        <input
                          type="text"
                          disabled={isDisabled}
                          value={item.productName}
                          onChange={(e) => updateItem(item.id, { productName: e.target.value })}
                          placeholder="Product name"
                          className="w-full px-2 py-1 text-xs font-medium border border-slate-200 rounded"
                        />
                        <div className="grid grid-cols-2 gap-1">
                          <input
                            type="text"
                            disabled={isDisabled}
                            value={item.sku}
                            onChange={(e) => updateItem(item.id, { sku: e.target.value })}
                            className="px-1.5 py-0.5 text-[11px] font-mono border border-slate-200 rounded"
                          />
                          <select
                            disabled={isDisabled}
                            value={item.storageClass}
                            onChange={(e) => updateItem(item.id, { storageClass: e.target.value as InventoryStorageClass })}
                            className="px-1 py-0.5 text-[11px] border border-slate-200 rounded bg-white"
                          >
                            <option value="ambient">Ambient</option>
                            <option value="high_value">High-Value</option>
                            <option value="chilled">Chilled</option>
                            <option value="frozen">Frozen</option>
                          </select>
                        </div>
                        <select
                          disabled={isDisabled}
                          value={item.demandSource}
                          onChange={(e) => updateItem(item.id, { demandSource: e.target.value as InventoryDemandSource })}
                          className="w-full px-1 py-0.5 text-[10px] text-slate-600 border border-slate-100 rounded bg-slate-50"
                        >
                          <option value="manual">Manual Forecast</option>
                          <option value="historical_store">Historical Store Sales</option>
                          <option value="comparable_store">Comparable Store Benchmark</option>
                          <option value="daily_order_estimate">Daily Order Estimate</option>
                          <option value="excel_upload">Excel Upload</option>
                          <option value="ai_adjusted_forecast">Seasonality Adjusted</option>
                        </select>
                      </td>

                      <td className="py-2 px-2 text-right space-y-1">
                        <input
                          type="number"
                          min={0}
                          step={0.5}
                          disabled={isDisabled}
                          value={item.avgDailyDemand}
                          onChange={(e) => updateItem(item.id, { avgDailyDemand: Math.max(0, Number(e.target.value) || 0) })}
                          title="Avg Daily Demand"
                          className="w-16 px-1.5 py-1 text-right font-mono border border-slate-200 rounded"
                        />
                        <div className="flex items-center justify-end gap-1 text-[10px] text-slate-500">
                          <span>LT</span>
                          <input
                            type="number"
                            min={0}
                            disabled={isDisabled}
                            value={item.leadTimeDays}
                            onChange={(e) => updateItem(item.id, { leadTimeDays: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-12 px-1 py-0.5 text-right font-mono border border-slate-200 rounded"
                          />
                          <span>d</span>
                        </div>
                      </td>

                      <td className="py-2 px-2 text-right">
                        <div className="grid grid-cols-2 gap-1 w-28 ml-auto">
                          <input
                            type="number"
                            min={0}
                            disabled={isDisabled}
                            value={item.minStockDays}
                            onChange={(e) => updateItem(item.id, { minStockDays: Math.max(0, Number(e.target.value) || 0) })}
                            title="Min Stock Days"
                            className="px-1 py-0.5 text-right font-mono border border-slate-200 rounded"
                          />
                          <input
                            type="number"
                            min={0}
                            disabled={isDisabled}
                            value={item.safetyStockDays}
                            onChange={(e) => updateItem(item.id, { safetyStockDays: Math.max(0, Number(e.target.value) || 0) })}
                            title="Safety Stock Days"
                            className="px-1 py-0.5 text-right font-mono border border-slate-200 rounded"
                          />
                          <input
                            type="number"
                            min={0}
                            disabled={isDisabled}
                            value={item.openingStockDays}
                            onChange={(e) => updateItem(item.id, { openingStockDays: Math.max(0, Number(e.target.value) || 0) })}
                            title="Opening Stock Days"
                            className="px-1 py-0.5 text-right font-mono font-semibold border border-teal-300 rounded"
                          />
                          <input
                            type="number"
                            min={0}
                            disabled={isDisabled}
                            value={item.maxStockDays}
                            onChange={(e) => updateItem(item.id, { maxStockDays: Math.max(0, Number(e.target.value) || 0) })}
                            title="Max Stock Days"
                            className="px-1 py-0.5 text-right font-mono border border-slate-200 rounded"
                          />
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">Min/Saf · Opn/Max</div>
                      </td>

                      <td className="py-2 px-2 text-right space-y-1">
                        <input
                          type="number"
                          min={1}
                          disabled={isDisabled}
                          value={item.moq}
                          onChange={(e) => updateItem(item.id, { moq: Math.max(1, Number(e.target.value) || 1) })}
                          title="MOQ Units"
                          className="w-16 px-1.5 py-0.5 text-right font-mono border border-slate-200 rounded"
                        />
                        <input
                          type="number"
                          min={1}
                          disabled={isDisabled}
                          value={item.casePackSize}
                          onChange={(e) => updateItem(item.id, { casePackSize: Math.max(1, Number(e.target.value) || 1) })}
                          title="Case Pack Size"
                          className="w-16 px-1.5 py-0.5 text-right font-mono border border-slate-200 rounded"
                        />
                      </td>

                      <td className="py-2 px-2 text-right font-mono tabular-nums text-[11px] min-w-[140px]">
                        <div>Min: <strong>{calc.minimumStockUnits}</strong> · Saf: <strong>{calc.safetyStockUnits}</strong></div>
                        <div>ROP: <strong>{calc.reorderPointUnits}</strong> · Max: <strong>{calc.maximumStockUnits}</strong></div>
                        <div className="text-teal-700 font-bold">Open: {calc.openingStockUnits} u ({calc.daysOfCoverAtOpening}d)</div>
                      </td>

                      <td className="py-2 px-2 text-right space-y-1">
                        <input
                          type="number"
                          min={0}
                          disabled={isDisabled}
                          value={item.unitCost || ''}
                          onChange={(e) => updateItem(item.id, { unitCost: Math.max(0, Number(e.target.value) || 0) })}
                          className="w-20 px-1.5 py-1 text-right font-mono border border-slate-200 rounded"
                        />
                        <div className="flex items-center justify-end gap-1">
                          <input
                            type="number"
                            min={0}
                            max={28}
                            disabled={isDisabled}
                            value={item.gstPercent}
                            onChange={(e) => updateItem(item.id, { gstPercent: Math.max(0, Math.min(28, Number(e.target.value) || 0)) })}
                            className="w-12 px-1 py-0.5 text-right font-mono text-[11px] border border-slate-200 rounded"
                          />
                          <label className="text-[10px] text-slate-600 flex items-center gap-0.5">
                            <input
                              type="checkbox"
                              disabled={isDisabled}
                              checked={item.gstInputCreditEligible}
                              onChange={(e) => updateItem(item.id, { gstInputCreditEligible: e.target.checked })}
                            />
                            ITC
                          </label>
                        </div>
                      </td>

                      <td className="py-2 px-2 text-right font-mono tabular-nums">
                        <div className="font-semibold text-slate-900">{formatInr(calc.openingStockCashOutflow)}</div>
                        <select
                          disabled={isDisabled}
                          value={item.fundingParty}
                          onChange={(e) => updateItem(item.id, { fundingParty: e.target.value as ResponsibilityParty })}
                          className="mt-1 px-1 py-0.5 text-[10px] border border-slate-200 rounded bg-white"
                        >
                          <option value="company">Company</option>
                          <option value="franchisee">Franchisee</option>
                          <option value="shared">Shared</option>
                        </select>
                      </td>

                      <td className="py-2 px-2 min-w-[115px] space-y-0.5">
                        {calc.riskFlags.length === 0 ? (
                          <span className="text-[11px] text-emerald-700">Healthy</span>
                        ) : (
                          calc.riskFlags.map((rf) => (
                            <div key={rf} className={`text-[11px] flex items-center gap-1 ${RISK_LABEL[rf]?.cls || ''}`}>
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              {RISK_LABEL[rf]?.label || rf}
                            </div>
                          ))
                        )}
                        {item.poGeneratedId && (
                          <div className="text-[10px] font-mono text-teal-700">PO: {item.poGeneratedId}</div>
                        )}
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
    </div>
  );
};
