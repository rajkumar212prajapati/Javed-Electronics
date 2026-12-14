import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, BookmarkPlus, Layers, Plus, Save, Trash2 } from 'lucide-react';
import {
  AREA_CATEGORIES,
  type AreaAllocationItem,
  type AreaZoneGroup,
  type DarkStorePlan,
  type StoreAreaTemplate,
} from '../../../types/darkStoreExpansion';
import { calculateAreaSummary, round2, sqftToSqm, sqmToSqft } from '../../../utils/darkStoreMath';
import { formatNum } from './formatters';

interface SpaceAreaPlannerTabProps {
  plan: DarkStorePlan;
  templates: StoreAreaTemplate[];
  canEdit: boolean;
  saving: boolean;
  onSave: (patch: Partial<DarkStorePlan>) => Promise<void>;
  onSaveTemplate: (payload: Omit<StoreAreaTemplate, 'id' | 'createdBy' | 'createdAt'>) => Promise<void>;
}

const ZONE_GROUP_META: Record<AreaZoneGroup, { label: string; color: string }> = {
  storage: { label: 'Storage', color: 'bg-slate-900' },
  operational: { label: 'Operational', color: 'bg-teal-600' },
  temperature_controlled: { label: 'Temp-Controlled', color: 'bg-sky-600' },
  support: { label: 'Support', color: 'bg-amber-600' },
};

export const SpaceAreaPlannerTab: React.FC<SpaceAreaPlannerTabProps> = ({
  plan,
  templates,
  canEdit,
  saving,
  onSave,
  onSaveTemplate,
}) => {
  const [totalSqft, setTotalSqft] = useState(plan.proposedTotalAreaSqft);
  const [usableSqft, setUsableSqft] = useState(plan.proposedUsableAreaSqft);
  const [unitMode, setUnitMode] = useState<'sqft' | 'sqm'>('sqft');
  const [zones, setZones] = useState<AreaAllocationItem[]>(plan.areaAllocations || []);
  const [selectedCat, setSelectedCat] = useState(AREA_CATEGORIES[0].code);
  const [templateName, setTemplateName] = useState('');
  const [templateNotice, setTemplateNotice] = useState('');

  useEffect(() => {
    setTotalSqft(plan.proposedTotalAreaSqft);
    setUsableSqft(plan.proposedUsableAreaSqft);
    setZones(plan.areaAllocations || []);
  }, [plan.id, plan.updatedAt]);

  const summary = useMemo(
    () => calculateAreaSummary(totalSqft, usableSqft, zones),
    [totalSqft, usableSqft, zones]
  );

  const isDisabled = !canEdit || plan.isLocked;

  const handleAddZone = () => {
    const cat = AREA_CATEGORIES.find((c) => c.code === selectedCat) || AREA_CATEGORIES[0];
    const defaultArea = Math.min(200, Math.max(0, summary.remainingUsableSqft));
    const item: AreaAllocationItem = {
      id: `area_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      categoryCode: cat.code,
      categoryLabel: cat.label,
      zoneGroup: cat.defaultGroup,
      lengthFt: 0,
      widthFt: 0,
      areaSqft: round2(defaultArea),
      areaSqm: sqftToSqm(defaultArea),
      capacityNotes: '',
      relatedAssetIds: [],
      notes: '',
    };
    setZones((prev) => [...prev, item]);
  };

  const updateZone = (id: string, patch: Partial<AreaAllocationItem>) => {
    setZones((prev) =>
      prev.map((z) => {
        if (z.id !== id) return z;
        const next = { ...z, ...patch };
        if (patch.lengthFt !== undefined || patch.widthFt !== undefined) {
          const l = Math.max(0, Number(next.lengthFt) || 0);
          const w = Math.max(0, Number(next.widthFt) || 0);
          if (l > 0 && w > 0) {
            next.areaSqft = round2(l * w);
            next.areaSqm = sqftToSqm(next.areaSqft);
          }
        } else if (patch.areaSqft !== undefined) {
          next.areaSqft = round2(Math.max(0, Number(patch.areaSqft) || 0));
          next.areaSqm = sqftToSqm(next.areaSqft);
        } else if (patch.areaSqm !== undefined) {
          next.areaSqm = Math.max(0, Number(patch.areaSqm) || 0);
          next.areaSqft = sqmToSqft(next.areaSqm);
        }
        return next;
      })
    );
  };

  const removeZone = (id: string) => {
    setZones((prev) => prev.filter((z) => z.id !== id));
  };

  const handleApplyTemplate = (tmpl: StoreAreaTemplate) => {
    if (isDisabled) return;
    const applied: AreaAllocationItem[] = tmpl.zones.map((tz, i) => {
      const areaSqft = round2((usableSqft * tz.percentOfUsable) / 100);
      return {
        id: `area_${Date.now()}_${i}`,
        categoryCode: tz.categoryCode,
        categoryLabel: tz.categoryLabel,
        zoneGroup: tz.zoneGroup,
        lengthFt: 0,
        widthFt: 0,
        areaSqft,
        areaSqm: sqftToSqm(areaSqft),
        capacityNotes: tz.capacityNotes || '',
        relatedAssetIds: [],
        notes: `Applied from template "${tmpl.name}"`,
      };
    });
    setZones(applied);
    setTemplateNotice(`Applied template "${tmpl.name}" scaled to ${formatNum(usableSqft)} sq.ft usable area. Save changes to persist.`);
  };

  const handleSaveAsTemplate = async () => {
    if (!templateName.trim() || zones.length === 0 || usableSqft <= 0 || summary.isOverAllocated) return;
    await onSaveTemplate({
      name: templateName.trim(),
      description: `Derived from ${plan.proposedStoreName} (${usableSqft} sq.ft usable)`,
      storeCategory: plan.storeCategory,
      recommendedUsableSqft: usableSqft,
      zones: zones.map((z) => ({
        categoryCode: z.categoryCode,
        categoryLabel: z.categoryLabel,
        zoneGroup: z.zoneGroup,
        percentOfUsable: round2((z.areaSqft / usableSqft) * 100),
        capacityNotes: z.capacityNotes,
      })),
    });
    setTemplateName('');
    setTemplateNotice('Reusable format template saved.');
  };

  const handlePersist = async () => {
    if (summary.isOverAllocated || usableSqft <= 0 || usableSqft > totalSqft) return;
    await onSave({
      proposedTotalAreaSqft: totalSqft,
      proposedUsableAreaSqft: usableSqft,
      areaAllocations: zones,
    });
  };

  const groupBars: Array<{ group: AreaZoneGroup; sqft: number; pct: number }> = [
    { group: 'storage', sqft: summary.breakdownByGroup.storageSqft, pct: usableSqft > 0 ? (summary.breakdownByGroup.storageSqft / usableSqft) * 100 : 0 },
    { group: 'operational', sqft: summary.breakdownByGroup.operationalSqft, pct: usableSqft > 0 ? (summary.breakdownByGroup.operationalSqft / usableSqft) * 100 : 0 },
    { group: 'temperature_controlled', sqft: summary.breakdownByGroup.temperatureControlledSqft, pct: usableSqft > 0 ? (summary.breakdownByGroup.temperatureControlledSqft / usableSqft) * 100 : 0 },
    { group: 'support', sqft: summary.breakdownByGroup.supportSqft, pct: usableSqft > 0 ? (summary.breakdownByGroup.supportSqft / usableSqft) * 100 : 0 },
  ];

  return (
    <div className="space-y-5">
      {/* Header & Unit Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Store Area Definition & Space Allocation</h3>
          <p className="text-xs text-slate-500">
            Bidirectional sq.ft / sq.m conversion across 20 dark store operational zones with strict over-allocation guard.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex border border-slate-200 rounded-md overflow-hidden text-xs">
            <button
              type="button"
              onClick={() => setUnitMode('sqft')}
              className={`px-2.5 py-1.5 font-medium ${unitMode === 'sqft' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}`}
            >
              Sq.Ft
            </button>
            <button
              type="button"
              onClick={() => setUnitMode('sqm')}
              className={`px-2.5 py-1.5 font-medium ${unitMode === 'sqm' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600'}`}
            >
              Sq.M
            </button>
          </div>
          {!isDisabled && (
            <button
              type="button"
              disabled={saving || summary.isOverAllocated || usableSqft <= 0 || usableSqft > totalSqft}
              onClick={handlePersist}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Space Plan'}
            </button>
          )}
        </div>
      </div>

      {/* Top Dimensions & Live Utilization Summary */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-1.5">
          <span className="text-[11px] font-medium text-slate-500">
            Total Store Area ({unitMode === 'sqft' ? 'sq.ft' : 'sq.m'})
          </span>
          <input
            type="number"
            min={0}
            step={unitMode === 'sqft' ? 10 : 1}
            disabled={isDisabled}
            value={unitMode === 'sqft' ? totalSqft : sqftToSqm(totalSqft)}
            onChange={(e) => {
              const v = Math.max(0, Number(e.target.value) || 0);
              setTotalSqft(unitMode === 'sqft' ? round2(v) : sqmToSqft(v));
            }}
            className="w-full px-2.5 py-1.5 text-sm font-bold font-mono text-slate-900 border border-slate-200 rounded-md disabled:bg-slate-50"
          />
          <div className="text-[11px] font-mono text-slate-500">
            {unitMode === 'sqft' ? `${sqftToSqm(totalSqft)} sq.m` : `${formatNum(totalSqft)} sq.ft`}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-1.5">
          <span className="text-[11px] font-medium text-slate-500">
            Usable Area ({unitMode === 'sqft' ? 'sq.ft' : 'sq.m'})
          </span>
          <input
            type="number"
            min={0}
            step={unitMode === 'sqft' ? 10 : 1}
            disabled={isDisabled}
            value={unitMode === 'sqft' ? usableSqft : sqftToSqm(usableSqft)}
            onChange={(e) => {
              const v = Math.max(0, Number(e.target.value) || 0);
              setUsableSqft(unitMode === 'sqft' ? round2(v) : sqmToSqft(v));
            }}
            className="w-full px-2.5 py-1.5 text-sm font-bold font-mono text-slate-900 border border-slate-200 rounded-md disabled:bg-slate-50"
          />
          <div className="text-[11px] font-mono text-slate-500">
            {unitMode === 'sqft' ? `${sqftToSqm(usableSqft)} sq.m` : `${formatNum(usableSqft)} sq.ft`}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col justify-between">
          <span className="text-[11px] font-medium text-slate-500">Allocated Space</span>
          <span className={`text-lg font-bold font-mono tabular-nums ${summary.isOverAllocated ? 'text-rose-700' : 'text-slate-900'}`}>
            {formatNum(summary.allocatedAreaSqft, 1)} sq.ft
          </span>
          <span className="text-[11px] font-mono text-slate-500">
            {summary.allocatedAreaSqm} sq.m · {summary.utilizationPercent}% utilized
          </span>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col justify-between">
          <span className="text-[11px] font-medium text-slate-500">Remaining Unallocated</span>
          <span className={`text-lg font-bold font-mono tabular-nums ${summary.isOverAllocated ? 'text-rose-700' : 'text-teal-700'}`}>
            {summary.isOverAllocated
              ? `-${formatNum(summary.overAllocatedBySqft, 1)} sq.ft`
              : `${formatNum(summary.remainingUsableSqft, 1)} sq.ft`}
          </span>
          <span className="text-[11px] font-mono text-slate-500">
            {summary.isOverAllocated ? 'Over-allocation blocked' : `${summary.remainingUsableSqm} sq.m available`}
          </span>
        </div>
      </div>

      {/* Over-Allocation Hard Blocker */}
      {(summary.isOverAllocated || usableSqft > totalSqft) && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2.5 text-xs text-rose-800">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <div>
            <strong>Space Validation Blocked:</strong>{' '}
            {usableSqft > totalSqft
              ? `Usable area (${usableSqft} sq.ft) cannot exceed total store area (${totalSqft} sq.ft).`
              : `Total allocated zones (${summary.allocatedAreaSqft} sq.ft) exceed usable store area (${summary.usableAreaSqft} sq.ft) by ${summary.overAllocatedBySqft} sq.ft. Reduce zone areas before saving.`}
          </div>
        </div>
      )}

      {/* Visual Breakdown Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-900">Zone Category Distribution (% of Usable Area)</span>
          <span className="font-mono text-slate-600">{summary.utilizationPercent}% allocated</span>
        </div>
        <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden flex">
          {groupBars.map((b) => (
            <div
              key={b.group}
              className={ZONE_GROUP_META[b.group].color}
              style={{ width: `${Math.max(0, Math.min(100, b.pct))}%` }}
              title={`${ZONE_GROUP_META[b.group].label}: ${b.sqft} sq.ft (${b.pct.toFixed(1)}%)`}
            />
          ))}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          {groupBars.map((b) => (
            <div key={b.group} className="flex items-center justify-between border border-slate-100 rounded-md px-2.5 py-1.5">
              <div className="flex items-center gap-1.5 text-slate-700">
                <span className={`w-2.5 h-2.5 rounded-sm ${ZONE_GROUP_META[b.group].color}`} />
                <span>{ZONE_GROUP_META[b.group].label}</span>
              </div>
              <span className="font-mono tabular-nums text-slate-900">
                {formatNum(b.sqft, 0)} ({b.pct.toFixed(0)}%)
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Add Zone + Configurable Templates Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedCat}
              disabled={isDisabled}
              onChange={(e) => setSelectedCat(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white max-w-xs"
            >
              {AREA_CATEGORIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label} ({ZONE_GROUP_META[c.defaultGroup].label})
                </option>
              ))}
            </select>
            {!isDisabled && (
              <button
                type="button"
                onClick={handleAddZone}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Zone
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {templates.length > 0 && !isDisabled && (
              <select
                defaultValue=""
                onChange={(e) => {
                  const found = templates.find((t) => t.id === e.target.value);
                  if (found) handleApplyTemplate(found);
                  e.target.value = '';
                }}
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white"
              >
                <option value="">Apply Saved Format Template ({templates.length})...</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.zones.length} zones)
                  </option>
                ))}
              </select>
            )}
            {!isDisabled && (
              <div className="inline-flex items-center gap-1.5">
                <input
                  type="text"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="Save layout as template..."
                  className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-md w-44"
                />
                <button
                  type="button"
                  disabled={!templateName.trim() || zones.length === 0 || summary.isOverAllocated}
                  onClick={handleSaveAsTemplate}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md disabled:opacity-40"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  Save Template
                </button>
              </div>
            )}
          </div>
        </div>
        {templateNotice && (
          <div className="text-xs text-teal-700 bg-teal-50 border border-teal-200 rounded-md px-3 py-2">
            {templateNotice}
          </div>
        )}
      </div>

      {/* Zone Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {zones.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 space-y-2">
            <Layers className="w-6 h-6 text-slate-300 mx-auto" />
            <div>No space zones allocated yet. Choose from the 20 operational zones above to map your floor plan.</div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                  <th className="py-2.5 px-3">Zone Name & Group</th>
                  <th className="py-2.5 px-2 text-right">Length (ft)</th>
                  <th className="py-2.5 px-2 text-right">Width (ft)</th>
                  <th className="py-2.5 px-2 text-right">Area (sq.ft)</th>
                  <th className="py-2.5 px-2 text-right">Area (sq.m)</th>
                  <th className="py-2.5 px-2 text-right">% Usable</th>
                  <th className="py-2.5 px-3">Capacity / Rack Count & Notes</th>
                  <th className="py-2.5 px-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {zones.map((z) => {
                  const pct = usableSqft > 0 ? round2((z.areaSqft / usableSqft) * 100) : 0;
                  return (
                    <tr key={z.id} className="hover:bg-slate-50/50">
                      <td className="py-2 px-3 min-w-[200px]">
                        <input
                          type="text"
                          disabled={isDisabled}
                          value={z.categoryLabel}
                          onChange={(e) => updateZone(z.id, { categoryLabel: e.target.value })}
                          className="w-full px-2 py-1 text-xs font-medium text-slate-900 border border-transparent hover:border-slate-200 focus:border-slate-400 rounded bg-transparent"
                        />
                        <select
                          disabled={isDisabled}
                          value={z.zoneGroup}
                          onChange={(e) => updateZone(z.id, { zoneGroup: e.target.value as AreaZoneGroup })}
                          className="mt-0.5 text-[11px] text-slate-500 bg-transparent border-0 focus:outline-none"
                        >
                          <option value="storage">Storage</option>
                          <option value="operational">Operational</option>
                          <option value="temperature_controlled">Temp-Controlled</option>
                          <option value="support">Support</option>
                        </select>
                      </td>
                      <td className="py-2 px-2 text-right">
                        <input
                          type="number"
                          min={0}
                          step={0.5}
                          disabled={isDisabled}
                          value={z.lengthFt || ''}
                          onChange={(e) => updateZone(z.id, { lengthFt: Number(e.target.value) || 0 })}
                          className="w-16 px-2 py-1 text-right font-mono border border-slate-200 rounded"
                        />
                      </td>
                      <td className="py-2 px-2 text-right">
                        <input
                          type="number"
                          min={0}
                          step={0.5}
                          disabled={isDisabled}
                          value={z.widthFt || ''}
                          onChange={(e) => updateZone(z.id, { widthFt: Number(e.target.value) || 0 })}
                          className="w-16 px-2 py-1 text-right font-mono border border-slate-200 rounded"
                        />
                      </td>
                      <td className="py-2 px-2 text-right">
                        <input
                          type="number"
                          min={0}
                          step={1}
                          disabled={isDisabled}
                          value={z.areaSqft || ''}
                          onChange={(e) => updateZone(z.id, { areaSqft: Number(e.target.value) || 0 })}
                          className="w-20 px-2 py-1 text-right font-mono font-semibold border border-slate-200 rounded"
                        />
                      </td>
                      <td className="py-2 px-2 text-right">
                        <input
                          type="number"
                          min={0}
                          step={0.1}
                          disabled={isDisabled}
                          value={z.areaSqm || ''}
                          onChange={(e) => updateZone(z.id, { areaSqm: Number(e.target.value) || 0 })}
                          className="w-20 px-2 py-1 text-right font-mono text-slate-600 border border-slate-200 rounded"
                        />
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-700">
                        {pct}%
                      </td>
                      <td className="py-2 px-3 min-w-[200px]">
                        <input
                          type="text"
                          disabled={isDisabled}
                          value={z.capacityNotes}
                          onChange={(e) => updateZone(z.id, { capacityNotes: e.target.value })}
                          placeholder="e.g. 18 slotted racks · 360 bins"
                          className="w-full px-2 py-1 text-xs border border-slate-200 rounded"
                        />
                      </td>
                      <td className="py-2 px-2 text-right">
                        {!isDisabled && (
                          <button
                            type="button"
                            onClick={() => removeZone(z.id)}
                            className="p-1 text-slate-400 hover:text-rose-600"
                            title="Remove zone"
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
