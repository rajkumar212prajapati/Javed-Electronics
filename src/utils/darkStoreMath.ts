// ============================================================================
// CENTRALIZED DECIMAL-SAFE FINANCIAL, SPACE, STOCK & MANPOWER MATH ENGINE
// Uses integer-paise scaling (100) for currency and 10000 scaling for rates
// Shared identically between Frontend UI and Express Backend for audit parity
// ============================================================================

import type {
  AreaAllocationItem,
  DarkStoreBusinessModelType,
  DarkStorePlan,
  FixedAssetPlanItem,
  InventoryPlanItem,
  ManpowerPlanItem,
  OneTimeInvestmentItem,
  ResponsibilityParty,
} from '../types/darkStoreExpansion.ts';
import { createDefaultResponsibilityMatrix } from '../types/darkStoreExpansion.ts';

export const SQFT_PER_SQM = 10.7639;

/** Round half-up to 2 decimal places via integer-paise arithmetic. */
export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Round half-up to 4 decimal places. */
export function round4(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

/** Convert rupees to integer paise safely. */
export function toPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) return 0;
  return Math.round(rupees * 100);
}

/** Convert integer paise back to 2-decimal rupees. */
export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

/** Decimal-safe sum of rupee values in paise. */
export function sumMoney(values: number[]): number {
  let totalPaise = 0;
  for (const v of values) {
    totalPaise += toPaise(v);
  }
  return fromPaise(totalPaise);
}

/** Decimal-safe percentage multiplication returning 2-decimal rupees. */
export function percentOfMoney(amount: number, pct: number): number {
  if (!Number.isFinite(amount) || !Number.isFinite(pct)) return 0;
  const paise = toPaise(amount);
  const bps = Math.round(pct * 100); // 1% = 100 bps, 0.01% = 1 bp
  return fromPaise(Math.round((paise * bps) / 10000));
}

export function sqftToSqm(sqft: number): number {
  if (!Number.isFinite(sqft) || sqft <= 0) return 0;
  return round4(sqft / SQFT_PER_SQM);
}

export function sqmToSqft(sqm: number): number {
  if (!Number.isFinite(sqm) || sqm <= 0) return 0;
  return round2(sqm * SQFT_PER_SQM);
}

export function splitFundingAmount(
  totalAmount: number,
  party: ResponsibilityParty,
  companyPercent: number
): { companyShare: number; franchiseeShare: number } {
  const totalPaise = toPaise(totalAmount);
  if (party === 'company') {
    return { companyShare: fromPaise(totalPaise), franchiseeShare: 0 };
  }
  if (party === 'franchisee') {
    return { companyShare: 0, franchiseeShare: fromPaise(totalPaise) };
  }
  const clampedPct = Math.max(0, Math.min(100, Number.isFinite(companyPercent) ? companyPercent : 50));
  const companyPaise = Math.round((totalPaise * Math.round(clampedPct * 100)) / 10000);
  const franchiseePaise = totalPaise - companyPaise;
  return {
    companyShare: fromPaise(companyPaise),
    franchiseeShare: fromPaise(franchiseePaise),
  };
}

// ============================================================================
// MODULE 2: AREA & SPACE UTILIZATION CALCULATIONS
// ============================================================================

export interface AreaSummary {
  totalProposedSqft: number;
  totalProposedSqm: number;
  usableAreaSqft: number;
  usableAreaSqm: number;
  allocatedAreaSqft: number;
  allocatedAreaSqm: number;
  remainingUsableSqft: number;
  remainingUsableSqm: number;
  utilizationPercent: number;
  isOverAllocated: boolean;
  overAllocatedBySqft: number;
  breakdownByGroup: {
    storageSqft: number;
    operationalSqft: number;
    temperatureControlledSqft: number;
    supportSqft: number;
  };
  zoneRows: Array<{
    id: string;
    categoryCode: string;
    categoryLabel: string;
    zoneGroup: string;
    areaSqft: number;
    areaSqm: number;
    percentOfUsable: number;
  }>;
}

export function calculateAreaSummary(
  proposedTotalSqft: number,
  proposedUsableSqft: number,
  allocations: AreaAllocationItem[]
): AreaSummary {
  const safeTotal = Math.max(0, round2(proposedTotalSqft));
  const safeUsable = Math.max(0, round2(proposedUsableSqft));

  let allocatedSqft = 0;
  let storageSqft = 0;
  let operationalSqft = 0;
  let temperatureControlledSqft = 0;
  let supportSqft = 0;

  const zoneRows = (allocations || []).map((z) => {
    const computedSqft =
      z.areaSqft > 0 ? round2(z.areaSqft) : round2(Math.max(0, z.lengthFt) * Math.max(0, z.widthFt));
    const computedSqm = sqftToSqm(computedSqft);
    allocatedSqft = round2(allocatedSqft + computedSqft);
    if (z.zoneGroup === 'storage') storageSqft = round2(storageSqft + computedSqft);
    else if (z.zoneGroup === 'operational') operationalSqft = round2(operationalSqft + computedSqft);
    else if (z.zoneGroup === 'temperature_controlled') {
      temperatureControlledSqft = round2(temperatureControlledSqft + computedSqft);
    } else {
      supportSqft = round2(supportSqft + computedSqft);
    }
    return {
      id: z.id,
      categoryCode: z.categoryCode,
      categoryLabel: z.categoryLabel,
      zoneGroup: z.zoneGroup,
      areaSqft: computedSqft,
      areaSqm: computedSqm,
      percentOfUsable: safeUsable > 0 ? round2((computedSqft / safeUsable) * 100) : 0,
    };
  });

  const remainingUsableSqft = round2(safeUsable - allocatedSqft);
  const isOverAllocated = allocatedSqft > safeUsable + 0.001;
  const overAllocatedBySqft = isOverAllocated ? round2(allocatedSqft - safeUsable) : 0;

  return {
    totalProposedSqft: safeTotal,
    totalProposedSqm: sqftToSqm(safeTotal),
    usableAreaSqft: safeUsable,
    usableAreaSqm: sqftToSqm(safeUsable),
    allocatedAreaSqft: allocatedSqft,
    allocatedAreaSqm: sqftToSqm(allocatedSqft),
    remainingUsableSqft: Math.max(0, remainingUsableSqft),
    remainingUsableSqm: sqftToSqm(Math.max(0, remainingUsableSqft)),
    utilizationPercent: safeUsable > 0 ? round2((allocatedSqft / safeUsable) * 100) : 0,
    isOverAllocated,
    overAllocatedBySqft,
    breakdownByGroup: {
      storageSqft,
      operationalSqft,
      temperatureControlledSqft,
      supportSqft,
    },
    zoneRows,
  };
}

// ============================================================================
// MODULE 3: FIXED ASSETS (SEPARATING RECOVERABLE INPUT GST FROM CAPITALIZED COST)
// ============================================================================

export interface FixedAssetLineCalc {
  id: string;
  assetName: string;
  categoryGroup: string;
  quantity: number;
  baseCost: number;
  gstAmount: number;
  recoverableGstItc: number;
  nonRecoverableGst: number;
  ancillaryCharges: number;
  capitalizedAssetCost: number;
  totalCashOutflow: number;
  monthlyDepreciation: number;
  companyCashOutflow: number;
  franchiseeCashOutflow: number;
}

export interface FixedAssetSummary {
  lines: FixedAssetLineCalc[];
  totalBaseCost: number;
  totalGstAmount: number;
  totalRecoverableGstItc: number;
  totalNonRecoverableGst: number;
  totalAncillaryCharges: number;
  totalCapitalizedCost: number;
  totalCashOutflow: number;
  totalMonthlyDepreciation: number;
  companyCashOutflow: number;
  franchiseeCashOutflow: number;
  categoryTotals: Record<string, { capitalizedCost: number; cashOutflow: number; itemCount: number }>;
}

export function calculateFixedAssetLine(item: FixedAssetPlanItem): FixedAssetLineCalc {
  const qty = Math.max(0, Math.floor(item.quantity || 0));
  const baseCost = fromPaise(toPaise(item.unitCost || 0) * qty);
  const gstAmount = percentOfMoney(baseCost, item.gstPercent || 0);
  const recoverableGstItc = item.gstInputCreditEligible ? gstAmount : 0;
  const nonRecoverableGst = item.gstInputCreditEligible ? 0 : gstAmount;
  const ancillaryCharges = sumMoney([
    item.transportCost || 0,
    item.installationCost || 0,
    item.otherCharges || 0,
  ]);
  const capitalizedAssetCost = sumMoney([baseCost, nonRecoverableGst, ancillaryCharges]);
  const totalCashOutflow = sumMoney([capitalizedAssetCost, recoverableGstItc]);
  const lifeMonths = Math.max(1, Math.floor(item.usefulLifeMonths || 60));
  const monthlyDepreciation = round2(capitalizedAssetCost / lifeMonths);
  const split = splitFundingAmount(totalCashOutflow, item.fundingParty, item.companyFundingPercent);

  return {
    id: item.id,
    assetName: item.assetName,
    categoryGroup: item.categoryGroup,
    quantity: qty,
    baseCost,
    gstAmount,
    recoverableGstItc,
    nonRecoverableGst,
    ancillaryCharges,
    capitalizedAssetCost,
    totalCashOutflow,
    monthlyDepreciation,
    companyCashOutflow: split.companyShare,
    franchiseeCashOutflow: split.franchiseeShare,
  };
}

export function calculateFixedAssetSummary(assets: FixedAssetPlanItem[]): FixedAssetSummary {
  const lines = (assets || []).map(calculateFixedAssetLine);
  const categoryTotals: Record<string, { capitalizedCost: number; cashOutflow: number; itemCount: number }> = {};

  for (const line of lines) {
    if (!categoryTotals[line.categoryGroup]) {
      categoryTotals[line.categoryGroup] = { capitalizedCost: 0, cashOutflow: 0, itemCount: 0 };
    }
    categoryTotals[line.categoryGroup].capitalizedCost = sumMoney([
      categoryTotals[line.categoryGroup].capitalizedCost,
      line.capitalizedAssetCost,
    ]);
    categoryTotals[line.categoryGroup].cashOutflow = sumMoney([
      categoryTotals[line.categoryGroup].cashOutflow,
      line.totalCashOutflow,
    ]);
    categoryTotals[line.categoryGroup].itemCount += 1;
  }

  return {
    lines,
    totalBaseCost: sumMoney(lines.map((l) => l.baseCost)),
    totalGstAmount: sumMoney(lines.map((l) => l.gstAmount)),
    totalRecoverableGstItc: sumMoney(lines.map((l) => l.recoverableGstItc)),
    totalNonRecoverableGst: sumMoney(lines.map((l) => l.nonRecoverableGst)),
    totalAncillaryCharges: sumMoney(lines.map((l) => l.ancillaryCharges)),
    totalCapitalizedCost: sumMoney(lines.map((l) => l.capitalizedAssetCost)),
    totalCashOutflow: sumMoney(lines.map((l) => l.totalCashOutflow)),
    totalMonthlyDepreciation: sumMoney(lines.map((l) => l.monthlyDepreciation)),
    companyCashOutflow: sumMoney(lines.map((l) => l.companyCashOutflow)),
    franchiseeCashOutflow: sumMoney(lines.map((l) => l.franchiseeCashOutflow)),
    categoryTotals,
  };
}

// ============================================================================
// MODULE 4: ONE-TIME INVESTMENT / CAPEX (ANTI-DOUBLE-COUNTING & REFUNDABLE SPLIT)
// ============================================================================

export interface CapexLineCalc {
  id: string;
  categoryLabel: string;
  classification: 'capex' | 'opex';
  isRefundable: boolean;
  excludedAsDuplicateFixedAsset: boolean;
  baseAmount: number;
  gstAmount: number;
  recoverableGstItc: number;
  netCostExclItc: number;
  totalCashOutflow: number;
  companyCashOutflow: number;
  franchiseeCashOutflow: number;
}

export interface CapexSummary {
  lines: CapexLineCalc[];
  excludedDuplicateCount: number;
  excludedDuplicateAmount: number;
  nonRefundableCapexExclItc: number;
  preLaunchOpexExclItc: number;
  refundableDepositsTotal: number;
  totalRecoverableGstItc: number;
  totalNetOneTimeCashOutflow: number;
  companyCashOutflow: number;
  franchiseeCashOutflow: number;
}

export function calculateCapexSummary(items: OneTimeInvestmentItem[]): CapexSummary {
  const lines: CapexLineCalc[] = [];
  let excludedDuplicateCount = 0;
  let excludedDuplicateAmount = 0;

  for (const item of items || []) {
    const isDup = Boolean(item.includedInFixedAssets || item.linkedFixedAssetId);
    const baseAmount = round2(Math.max(0, item.baseAmount || 0));
    const gstAmount = item.isRefundable ? 0 : percentOfMoney(baseAmount, item.gstPercent || 0);
    const recoverableGstItc = !item.isRefundable && item.gstInputCreditEligible ? gstAmount : 0;
    const nonRecGst = item.isRefundable ? 0 : sumMoney([gstAmount, -recoverableGstItc]);
    const netCostExclItc = sumMoney([baseAmount, nonRecGst]);
    const totalCashOutflow = sumMoney([baseAmount, gstAmount]);

    if (isDup) {
      excludedDuplicateCount += 1;
      excludedDuplicateAmount = sumMoney([excludedDuplicateAmount, totalCashOutflow]);
    }

    const effectiveCash = isDup ? 0 : totalCashOutflow;
    const split = splitFundingAmount(effectiveCash, item.fundingParty, item.companyFundingPercent);

    lines.push({
      id: item.id,
      categoryLabel: item.categoryLabel,
      classification: item.classification,
      isRefundable: item.isRefundable,
      excludedAsDuplicateFixedAsset: isDup,
      baseAmount,
      gstAmount,
      recoverableGstItc: isDup ? 0 : recoverableGstItc,
      netCostExclItc: isDup ? 0 : netCostExclItc,
      totalCashOutflow: effectiveCash,
      companyCashOutflow: split.companyShare,
      franchiseeCashOutflow: split.franchiseeShare,
    });
  }

  const active = lines.filter((l) => !l.excludedAsDuplicateFixedAsset);
  return {
    lines,
    excludedDuplicateCount,
    excludedDuplicateAmount,
    nonRefundableCapexExclItc: sumMoney(
      active.filter((l) => !l.isRefundable && l.classification === 'capex').map((l) => l.netCostExclItc)
    ),
    preLaunchOpexExclItc: sumMoney(
      active.filter((l) => !l.isRefundable && l.classification === 'opex').map((l) => l.netCostExclItc)
    ),
    refundableDepositsTotal: sumMoney(active.filter((l) => l.isRefundable).map((l) => l.baseAmount)),
    totalRecoverableGstItc: sumMoney(active.map((l) => l.recoverableGstItc)),
    totalNetOneTimeCashOutflow: sumMoney(active.map((l) => l.totalCashOutflow)),
    companyCashOutflow: sumMoney(active.map((l) => l.companyCashOutflow)),
    franchiseeCashOutflow: sumMoney(active.map((l) => l.franchiseeCashOutflow)),
  };
}

// ============================================================================
// MODULE 5: MINIMUM INVENTORY & OPENING STOCK PLANNER
// Independent display of Minimum Stock, Safety Stock, Reorder Point, Opening & Max Stock
// ============================================================================

export type InventoryRiskFlag = 'oos_risk' | 'overstock_risk' | 'expiry_risk' | 'lead_time_risk';

export interface InventoryLineCalc {
  id: string;
  sku: string;
  productName: string;
  storageClass: string;
  avgDailyDemand: number;
  minimumStockUnits: number;
  safetyStockUnits: number;
  reorderPointUnits: number;
  rawOpeningStockUnits: number;
  openingStockUnits: number; // After MOQ & Case-Pack rounding
  maximumStockUnits: number;
  minimumStockValueBase: number;
  openingStockValueBase: number;
  openingStockGstAmount: number;
  openingStockRecoverableItc: number;
  openingStockCashOutflow: number;
  maximumStockValueBase: number;
  companyCashOutflow: number;
  franchiseeCashOutflow: number;
  daysOfCoverAtOpening: number;
  riskFlags: InventoryRiskFlag[];
}

export interface InventorySummary {
  lines: InventoryLineCalc[];
  skuCount: number;
  totalMinimumStockUnits: number;
  totalSafetyStockUnits: number;
  totalOpeningStockUnits: number;
  totalMaximumStockUnits: number;
  totalMinimumStockValueBase: number;
  totalOpeningStockValueBase: number;
  totalOpeningStockGst: number;
  totalOpeningStockRecoverableItc: number;
  totalOpeningStockCashOutflow: number;
  totalMaximumStockValueBase: number;
  companyCashOutflow: number;
  franchiseeCashOutflow: number;
  byStorageClass: Record<string, { skuCount: number; openingUnits: number; openingCashOutflow: number }>;
  riskCounts: {
    oosRisk: number;
    overstockRisk: number;
    expiryRisk: number;
    leadTimeRisk: number;
  };
}

export function calculateInventoryLine(item: InventoryPlanItem): InventoryLineCalc {
  const demand = Math.max(0, Number(item.avgDailyDemand) || 0);
  const leadTime = Math.max(0, Math.floor(item.leadTimeDays || 0));
  const minDays = Math.max(0, Math.floor(item.minStockDays || 0));
  const safetyDays = Math.max(0, Math.floor(item.safetyStockDays || 0));
  const openingDays = Math.max(0, Math.floor(item.openingStockDays || 0));
  const maxDays = Math.max(0, Math.floor(item.maxStockDays || 0));
  const moq = Math.max(1, Math.floor(item.moq || 1));
  const casePack = Math.max(1, Math.floor(item.casePackSize || 1));

  const minimumStockUnits = Math.ceil(demand * minDays);
  const safetyStockUnits = Math.ceil(demand * safetyDays);
  const reorderPointUnits = Math.ceil(demand * leadTime) + safetyStockUnits;

  const rawOpeningStockUnits = Math.max(minimumStockUnits, Math.ceil(demand * openingDays));
  const moqAdjusted = rawOpeningStockUnits > 0 ? Math.max(rawOpeningStockUnits, moq) : moq;
  const openingStockUnits = Math.ceil(moqAdjusted / casePack) * casePack;
  const maximumStockUnits = Math.max(minimumStockUnits, Math.ceil(demand * maxDays));

  const unitCostPaise = toPaise(item.unitCost || 0);
  const minimumStockValueBase = fromPaise(unitCostPaise * minimumStockUnits);
  const openingStockValueBase = fromPaise(unitCostPaise * openingStockUnits);
  const maximumStockValueBase = fromPaise(unitCostPaise * maximumStockUnits);

  const openingStockGstAmount = percentOfMoney(openingStockValueBase, item.gstPercent || 0);
  const openingStockRecoverableItc = item.gstInputCreditEligible ? openingStockGstAmount : 0;
  const openingStockCashOutflow = sumMoney([openingStockValueBase, openingStockGstAmount]);
  const split = splitFundingAmount(openingStockCashOutflow, item.fundingParty, item.companyFundingPercent);

  const daysOfCoverAtOpening = demand > 0 ? round2(openingStockUnits / demand) : 0;
  const riskFlags: InventoryRiskFlag[] = [];
  if (demand > 0 && openingStockUnits < reorderPointUnits) {
    riskFlags.push('oos_risk');
  }
  if (maximumStockUnits > 0 && openingStockUnits > maximumStockUnits) {
    riskFlags.push('overstock_risk');
  }
  if (item.shelfLifeDays && item.shelfLifeDays > 0 && demand > 0 && daysOfCoverAtOpening > item.shelfLifeDays * 0.7) {
    riskFlags.push('expiry_risk');
  }
  if (leadTime > minDays && demand > 0) {
    riskFlags.push('lead_time_risk');
  }

  return {
    id: item.id,
    sku: item.sku,
    productName: item.productName,
    storageClass: item.storageClass,
    avgDailyDemand: demand,
    minimumStockUnits,
    safetyStockUnits,
    reorderPointUnits,
    rawOpeningStockUnits,
    openingStockUnits,
    maximumStockUnits,
    minimumStockValueBase,
    openingStockValueBase,
    openingStockGstAmount,
    openingStockRecoverableItc,
    openingStockCashOutflow,
    maximumStockValueBase,
    companyCashOutflow: split.companyShare,
    franchiseeCashOutflow: split.franchiseeShare,
    daysOfCoverAtOpening,
    riskFlags,
  };
}

export function calculateInventorySummary(items: InventoryPlanItem[]): InventorySummary {
  const lines = (items || []).map(calculateInventoryLine);
  const byStorageClass: Record<string, { skuCount: number; openingUnits: number; openingCashOutflow: number }> = {
    ambient: { skuCount: 0, openingUnits: 0, openingCashOutflow: 0 },
    chilled: { skuCount: 0, openingUnits: 0, openingCashOutflow: 0 },
    frozen: { skuCount: 0, openingUnits: 0, openingCashOutflow: 0 },
    high_value: { skuCount: 0, openingUnits: 0, openingCashOutflow: 0 },
  };

  let oosRisk = 0;
  let overstockRisk = 0;
  let expiryRisk = 0;
  let leadTimeRisk = 0;

  for (const l of lines) {
    if (!byStorageClass[l.storageClass]) {
      byStorageClass[l.storageClass] = { skuCount: 0, openingUnits: 0, openingCashOutflow: 0 };
    }
    byStorageClass[l.storageClass].skuCount += 1;
    byStorageClass[l.storageClass].openingUnits += l.openingStockUnits;
    byStorageClass[l.storageClass].openingCashOutflow = sumMoney([
      byStorageClass[l.storageClass].openingCashOutflow,
      l.openingStockCashOutflow,
    ]);
    if (l.riskFlags.includes('oos_risk')) oosRisk += 1;
    if (l.riskFlags.includes('overstock_risk')) overstockRisk += 1;
    if (l.riskFlags.includes('expiry_risk')) expiryRisk += 1;
    if (l.riskFlags.includes('lead_time_risk')) leadTimeRisk += 1;
  }

  return {
    lines,
    skuCount: lines.length,
    totalMinimumStockUnits: lines.reduce((a, b) => a + b.minimumStockUnits, 0),
    totalSafetyStockUnits: lines.reduce((a, b) => a + b.safetyStockUnits, 0),
    totalOpeningStockUnits: lines.reduce((a, b) => a + b.openingStockUnits, 0),
    totalMaximumStockUnits: lines.reduce((a, b) => a + b.maximumStockUnits, 0),
    totalMinimumStockValueBase: sumMoney(lines.map((l) => l.minimumStockValueBase)),
    totalOpeningStockValueBase: sumMoney(lines.map((l) => l.openingStockValueBase)),
    totalOpeningStockGst: sumMoney(lines.map((l) => l.openingStockGstAmount)),
    totalOpeningStockRecoverableItc: sumMoney(lines.map((l) => l.openingStockRecoverableItc)),
    totalOpeningStockCashOutflow: sumMoney(lines.map((l) => l.openingStockCashOutflow)),
    totalMaximumStockValueBase: sumMoney(lines.map((l) => l.maximumStockValueBase)),
    companyCashOutflow: sumMoney(lines.map((l) => l.companyCashOutflow)),
    franchiseeCashOutflow: sumMoney(lines.map((l) => l.franchiseeCashOutflow)),
    byStorageClass,
    riskCounts: { oosRisk, overstockRisk, expiryRisk, leadTimeRisk },
  };
}

// ============================================================================
// MODULE 6: MANPOWER PLANNER (SHIFT HOURS + WORKLOAD PRODUCTIVITY + OVERRIDE)
// ============================================================================

export interface ManpowerLineCalc {
  id: string;
  roleCode: string;
  roleTitle: string;
  department: string;
  totalDailyShiftSlots: number;
  weeklyRequiredHours: number;
  shiftBasedHeadcount: number;
  workloadBasedHeadcount: number;
  recommendedHeadcount: number;
  effectiveHeadcount: number;
  isManualOverride: boolean;
  monthlyBasePayroll: number;
  monthlyStatutoryCost: number;
  monthlyOvertimeCost: number;
  monthlyIncentiveCost: number;
  monthlyAgencyFee: number;
  totalMonthlyCost: number;
  companyMonthlyCost: number;
  franchiseeMonthlyCost: number;
  isOutsourced: boolean;
}

export interface ManpowerSummary {
  lines: ManpowerLineCalc[];
  totalHeadcount: number;
  inHouseHeadcount: number;
  outsourcedHeadcount: number;
  totalShiftBasedHeadcount: number;
  totalWorkloadBasedHeadcount: number;
  totalMonthlyBasePayroll: number;
  totalMonthlyStatutory: number;
  totalMonthlyOvertime: number;
  totalMonthlyIncentives: number;
  totalMonthlyAgencyFees: number;
  totalMonthlyManpowerCost: number;
  inHouseMonthlyCost: number;
  outsourcedMonthlyCost: number;
  companyMonthlyCost: number;
  franchiseeMonthlyCost: number;
  manpowerCostPerOrder: number;
  manpowerCostPerSqft: number;
}

export function calculateManpowerLine(
  item: ManpowerPlanItem,
  context: {
    operatingDaysPerWeek: number;
    expectedDailyOrders: number;
    activeShiftsCount: number;
  }
): ManpowerLineCalc {
  const daysPerWeek = Math.max(1, Math.min(7, Math.floor(context.operatingDaysPerWeek || 7)));
  const dailySlots =
    Math.max(0, Math.floor(item.shiftMorning || 0)) +
    Math.max(0, Math.floor(item.shiftAfternoon || 0)) +
    Math.max(0, Math.floor(item.shiftEvening || 0)) +
    Math.max(0, Math.floor(item.shiftNight || 0));

  const shiftHours = Math.max(1, Number(item.shiftDurationHours) || 8);
  const weeklyHoursPerStaff = Math.max(1, Number(item.weeklyHoursPerStaff) || 48);
  const absenteeismFactor = 1 + Math.max(0, Number(item.absenteeismPercent) || 0) / 100;

  const weeklyRequiredHours = round2(dailySlots * shiftHours * daysPerWeek);
  const shiftBasedHeadcount =
    weeklyRequiredHours > 0
      ? Math.ceil((weeklyRequiredHours / weeklyHoursPerStaff) * absenteeismFactor)
      : 0;

  const peakMultiplier = Math.max(1, Number(item.peakHourMultiplier) || 1);
  const activeShifts = Math.max(1, Math.floor(context.activeShiftsCount || 1));
  const ordersPerStaff = Math.max(0, Number(item.ordersPerStaffPerShift) || 0);
  const workloadBasedHeadcount =
    ordersPerStaff > 0 && context.expectedDailyOrders > 0
      ? Math.ceil(((context.expectedDailyOrders * peakMultiplier) / (ordersPerStaff * activeShifts)) * absenteeismFactor)
      : 0;

  let recommendedHeadcount = shiftBasedHeadcount;
  if (item.sizingMode === 'productivity_workload') {
    recommendedHeadcount = workloadBasedHeadcount;
  } else if (item.sizingMode === 'max_of_both') {
    recommendedHeadcount = Math.max(shiftBasedHeadcount, workloadBasedHeadcount);
  }

  const isManualOverride =
    item.manualOverrideHeadcount !== null &&
    item.manualOverrideHeadcount !== undefined &&
    Number.isFinite(item.manualOverrideHeadcount);
  const effectiveHeadcount = isManualOverride
    ? Math.max(0, Math.floor(item.manualOverrideHeadcount as number))
    : recommendedHeadcount;

  const monthlyBasePayroll = fromPaise(toPaise(item.monthlyBaseSalary || 0) * effectiveHeadcount);
  const monthlyStatutoryCost = item.isOutsourced
    ? 0
    : percentOfMoney(monthlyBasePayroll, item.statutoryPercent || 0);
  const monthlyOvertimeCost = round2(Math.max(0, item.monthlyOvertimeBudget || 0));
  const monthlyIncentiveCost = round2(Math.max(0, item.monthlyIncentiveBudget || 0));
  const monthlyAgencyFee = item.isOutsourced
    ? percentOfMoney(
        sumMoney([monthlyBasePayroll, monthlyOvertimeCost, monthlyIncentiveCost]),
        item.outsourcedAgencyFeePercent || 0
      )
    : 0;

  const totalMonthlyCost = sumMoney([
    monthlyBasePayroll,
    monthlyStatutoryCost,
    monthlyOvertimeCost,
    monthlyIncentiveCost,
    monthlyAgencyFee,
  ]);
  const split = splitFundingAmount(totalMonthlyCost, item.fundingParty, item.companyFundingPercent);

  return {
    id: item.id,
    roleCode: item.roleCode,
    roleTitle: item.roleTitle,
    department: item.department,
    totalDailyShiftSlots: dailySlots,
    weeklyRequiredHours,
    shiftBasedHeadcount,
    workloadBasedHeadcount,
    recommendedHeadcount,
    effectiveHeadcount,
    isManualOverride,
    monthlyBasePayroll,
    monthlyStatutoryCost,
    monthlyOvertimeCost,
    monthlyIncentiveCost,
    monthlyAgencyFee,
    totalMonthlyCost,
    companyMonthlyCost: split.companyShare,
    franchiseeMonthlyCost: split.franchiseeShare,
    isOutsourced: Boolean(item.isOutsourced),
  };
}

export function calculateManpowerSummary(
  items: ManpowerPlanItem[],
  context: {
    operatingDaysPerWeek: number;
    expectedDailyOrders: number;
    expectedMonthlyOrders: number;
    activeShiftsCount: number;
    usableAreaSqft: number;
  }
): ManpowerSummary {
  const lines = (items || []).map((item) => calculateManpowerLine(item, context));
  const totalHeadcount = lines.reduce((a, b) => a + b.effectiveHeadcount, 0);
  const inHouseHeadcount = lines.filter((l) => !l.isOutsourced).reduce((a, b) => a + b.effectiveHeadcount, 0);
  const outsourcedHeadcount = lines.filter((l) => l.isOutsourced).reduce((a, b) => a + b.effectiveHeadcount, 0);
  const totalMonthlyManpowerCost = sumMoney(lines.map((l) => l.totalMonthlyCost));

  return {
    lines,
    totalHeadcount,
    inHouseHeadcount,
    outsourcedHeadcount,
    totalShiftBasedHeadcount: lines.reduce((a, b) => a + b.shiftBasedHeadcount, 0),
    totalWorkloadBasedHeadcount: lines.reduce((a, b) => a + b.workloadBasedHeadcount, 0),
    totalMonthlyBasePayroll: sumMoney(lines.map((l) => l.monthlyBasePayroll)),
    totalMonthlyStatutory: sumMoney(lines.map((l) => l.monthlyStatutoryCost)),
    totalMonthlyOvertime: sumMoney(lines.map((l) => l.monthlyOvertimeCost)),
    totalMonthlyIncentives: sumMoney(lines.map((l) => l.monthlyIncentiveCost)),
    totalMonthlyAgencyFees: sumMoney(lines.map((l) => l.monthlyAgencyFee)),
    totalMonthlyManpowerCost,
    inHouseMonthlyCost: sumMoney(lines.filter((l) => !l.isOutsourced).map((l) => l.totalMonthlyCost)),
    outsourcedMonthlyCost: sumMoney(lines.filter((l) => l.isOutsourced).map((l) => l.totalMonthlyCost)),
    companyMonthlyCost: sumMoney(lines.map((l) => l.companyMonthlyCost)),
    franchiseeMonthlyCost: sumMoney(lines.map((l) => l.franchiseeMonthlyCost)),
    manpowerCostPerOrder:
      context.expectedMonthlyOrders > 0 ? round2(totalMonthlyManpowerCost / context.expectedMonthlyOrders) : 0,
    manpowerCostPerSqft:
      context.usableAreaSqft > 0 ? round2(totalMonthlyManpowerCost / context.usableAreaSqft) : 0,
  };
}

// ============================================================================
// MODULE 7 & 8: WORKING CAPITAL, MASTER FINANCIAL FORECAST & MODEL COMPARISON
// Separates Accounting Profit (EBIT), Operating Cash Flow, and Investment Recovery
// Never treats refundable deposits or recoverable Input GST as P&L expenses
// Never double-counts Opening Inventory inside Working Capital
// ============================================================================

export interface WorkingCapitalSummary {
  horizonDays: number;
  monthlyRecurringOpex: number;
  monthlyCogs: number;
  opexRunwayBuffer: number;
  netCashConversionDays: number;
  replenishmentTradeCycleCash: number;
  minimumWorkingCapital: number;
  emergencyBufferAmount: number;
  recommendedWorkingCapital: number;
  companyWorkingCapital: number;
  franchiseeWorkingCapital: number;
  openingInventoryExcludedNote: string;
}

export interface FinancialForecastSummary {
  expectedMonthlyOrders: number;
  expectedMonthlySales: number;
  monthlyCogs: number;
  grossMarginAmount: number;
  grossMarginPercent: number;
  variableOrderCosts: number;
  contributionMarginAmount: number;
  contributionMarginPercent: number;
  monthlyFixedOpex: {
    rent: number;
    manpower: number;
    utilities: number;
    marketing: number;
    maintenance: number;
    techSoftware: number;
    otherOpex: number;
    fixedPlatformFee: number;
    totalFixedOpex: number;
  };
  monthlyRoyaltyAndPlatformVariableFee: number;
  monthlyDepreciation: number;
  // 1. Accounting Profit (P&L) — excludes refundable deposits & recoverable GST ITC
  monthlyEbitda: number;
  monthlyAccountingOperatingProfit: number;
  annualAccountingOperatingProfit: number;
  companyMonthlyProfitShare: number;
  franchiseeMonthlyProfitShare: number;
  // 2. Operating Cash Flow
  monthlyOperatingCashFlow: number;
  annualOperatingCashFlow: number;
  // 3. Investment Outlay & Recovery / Break-Even / Payback
  totalLaunchCapital: number;
  companyTotalLaunchCapital: number;
  franchiseeTotalLaunchCapital: number;
  totalRecoverableGstItc: number;
  totalRefundableDeposits: number;
  netRecoverableCapitalOutlay: number; // Launch capital excl. refundable deposits & recoverable ITC
  breakEvenMonthlySales: number | null;
  breakEvenMonthlyOrders: number | null;
  paybackMonthsNetCash: number | null;
  paybackMonthsGrossCash: number | null;
  annualizedCashRoiPercent: number | null;
  investmentPerSqft: number;
  explicitAssumptions: string[];
}

export interface CalculationAuditItem {
  module: string;
  metric: string;
  inputs: Record<string, string | number | boolean>;
  formula: string;
  result: string | number;
}

export interface MasterPlanCalculationResult {
  area: AreaSummary;
  fixedAssets: FixedAssetSummary;
  capex: CapexSummary;
  inventory: InventorySummary;
  manpower: ManpowerSummary;
  workingCapital: WorkingCapitalSummary;
  financials: FinancialForecastSummary;
  calculationAudit: CalculationAuditItem[];
}

export function calculateMasterPlan(plan: DarkStorePlan): MasterPlanCalculationResult {
  const expectedMonthlyOrders =
    plan.expectedMonthlyOrders > 0
      ? Math.floor(plan.expectedMonthlyOrders)
      : Math.floor((plan.expectedDailyOrders || 0) * 30);
  const expectedMonthlySales =
    plan.expectedMonthlySales > 0
      ? round2(plan.expectedMonthlySales)
      : fromPaise(toPaise(plan.expectedAov || 0) * expectedMonthlyOrders);

  const area = calculateAreaSummary(
    plan.proposedTotalAreaSqft,
    plan.proposedUsableAreaSqft,
    plan.areaAllocations
  );
  const fixedAssets = calculateFixedAssetSummary(plan.fixedAssets);
  const capex = calculateCapexSummary(plan.capexItems);
  const inventory = calculateInventorySummary(plan.inventoryItems);
  const manpower = calculateManpowerSummary(plan.manpowerPlans, {
    operatingDaysPerWeek: plan.operatingDaysPerWeek || 7,
    expectedDailyOrders: plan.expectedDailyOrders || Math.round(expectedMonthlyOrders / 30),
    expectedMonthlyOrders,
    activeShiftsCount: plan.numberOfShifts || 2,
    usableAreaSqft: area.usableAreaSqft,
  });

  const op = plan.operatingAssumptions;
  const rm = plan.responsibilityMatrix;
  const wcCfg = plan.workingCapitalConfig;

  const grossMarginPercent = Math.max(0, Math.min(100, Number(op.grossMarginPercent) || 0));
  const grossMarginAmount = percentOfMoney(expectedMonthlySales, grossMarginPercent);
  const monthlyCogs = sumMoney([expectedMonthlySales, -grossMarginAmount]);

  const deliveryVarCost = fromPaise(toPaise(op.variableDeliveryCostPerOrder || 0) * expectedMonthlyOrders);
  const packagingVarCost = fromPaise(toPaise(op.variablePackagingCostPerOrder || 0) * expectedMonthlyOrders);
  const pgVarCost = percentOfMoney(expectedMonthlySales, op.paymentGatewayFeePercent || 0);
  const royaltyVarCost = percentOfMoney(expectedMonthlySales, rm.royaltyPercentOnSales || 0);
  const platformPctVarCost = percentOfMoney(expectedMonthlySales, rm.platformTechFeePercent || 0);
  const monthlyRoyaltyAndPlatformVariableFee = sumMoney([royaltyVarCost, platformPctVarCost]);

  const variableOrderCosts = sumMoney([
    deliveryVarCost,
    packagingVarCost,
    pgVarCost,
    monthlyRoyaltyAndPlatformVariableFee,
  ]);
  const contributionMarginAmount = sumMoney([grossMarginAmount, -variableOrderCosts]);
  const contributionMarginPercent =
    expectedMonthlySales > 0 ? round2((contributionMarginAmount / expectedMonthlySales) * 100) : 0;

  const monthlyFixedOpex = {
    rent: round2(op.monthlyRent || 0),
    manpower: manpower.totalMonthlyManpowerCost,
    utilities: round2(op.monthlyUtilities || 0),
    marketing: round2(op.monthlyMarketing || 0),
    maintenance: round2(op.monthlyMaintenance || 0),
    techSoftware: round2(op.monthlyTechSoftware || 0),
    otherOpex: round2(op.monthlyOtherOpex || 0),
    fixedPlatformFee: round2(rm.monthlyFixedPlatformFee || 0),
    totalFixedOpex: 0,
  };
  monthlyFixedOpex.totalFixedOpex = sumMoney([
    monthlyFixedOpex.rent,
    monthlyFixedOpex.manpower,
    monthlyFixedOpex.utilities,
    monthlyFixedOpex.marketing,
    monthlyFixedOpex.maintenance,
    monthlyFixedOpex.techSoftware,
    monthlyFixedOpex.otherOpex,
    monthlyFixedOpex.fixedPlatformFee,
  ]);

  // Working Capital (15/30/45/60 days) — strictly excludes Opening Inventory to avoid double counting
  const horizonDays = wcCfg.horizonDays || 30;
  const opexRunwayBuffer = round2((monthlyFixedOpex.totalFixedOpex / 30) * horizonDays);
  const netCashConversionDays = Math.max(
    0,
    (wcCfg.customerReceivableDays || 0) +
      (wcCfg.replenishmentBufferDays || 0) -
      (wcCfg.supplierCreditDays || 0)
  );
  const replenishmentTradeCycleCash = round2((monthlyCogs / 30) * netCashConversionDays);
  const minimumWorkingCapital = sumMoney([opexRunwayBuffer, replenishmentTradeCycleCash]);
  const emergencyBufferAmount = percentOfMoney(minimumWorkingCapital, wcCfg.emergencyBufferPercent || 0);
  const recommendedWorkingCapital = sumMoney([minimumWorkingCapital, emergencyBufferAmount]);
  const wcSplit = splitFundingAmount(
    recommendedWorkingCapital,
    wcCfg.fundingParty,
    wcCfg.companyFundingPercent
  );

  const workingCapital: WorkingCapitalSummary = {
    horizonDays,
    monthlyRecurringOpex: monthlyFixedOpex.totalFixedOpex,
    monthlyCogs,
    opexRunwayBuffer,
    netCashConversionDays,
    replenishmentTradeCycleCash,
    minimumWorkingCapital,
    emergencyBufferAmount,
    recommendedWorkingCapital,
    companyWorkingCapital: wcSplit.companyShare,
    franchiseeWorkingCapital: wcSplit.franchiseeShare,
    openingInventoryExcludedNote:
      'Opening inventory is funded separately in Total Launch Capital and excluded from Working Capital to prevent double counting.',
  };

  // 1. Accounting P&L (excludes refundable deposits and recoverable input GST)
  const monthlyEbitda = sumMoney([contributionMarginAmount, -monthlyFixedOpex.totalFixedOpex]);
  const monthlyDepreciation = fixedAssets.totalMonthlyDepreciation;
  const monthlyAccountingOperatingProfit = sumMoney([monthlyEbitda, -monthlyDepreciation]);
  const annualAccountingOperatingProfit = fromPaise(toPaise(monthlyAccountingOperatingProfit) * 12);

  // Profit sharing split
  const companySharePct = Math.max(0, Math.min(100, Number(rm.profitSharingCompanyPercent) || 0));
  const franchiseeSharePct = Math.max(0, Math.min(100, Number(rm.profitSharingFranchiseePercent) || 0));
  const companyMonthlyProfitShare = sumMoney([
    percentOfMoney(Math.max(0, monthlyAccountingOperatingProfit), companySharePct),
    monthlyRoyaltyAndPlatformVariableFee,
    monthlyFixedOpex.fixedPlatformFee,
  ]);
  const franchiseeMonthlyProfitShare = percentOfMoney(
    monthlyAccountingOperatingProfit,
    franchiseeSharePct
  );

  // 2. Operating Cash Flow (adds back non-cash depreciation)
  const monthlyOperatingCashFlow = monthlyEbitda;
  const annualOperatingCashFlow = fromPaise(toPaise(monthlyOperatingCashFlow) * 12);

  // 3. Total Launch Capital & Investment Recovery
  const totalRecoverableGstItc = sumMoney([
    fixedAssets.totalRecoverableGstItc,
    capex.totalRecoverableGstItc,
    inventory.totalOpeningStockRecoverableItc,
  ]);

  // Include responsibility-matrix refundable deposit only if not already added in CAPEX refundable items
  const capexHasFranchiseDeposit = plan.capexItems.some(
    (c) => c.categoryCode === 'franchise_security_deposit' && !c.includedInFixedAssets && c.baseAmount > 0
  );
  const extraMatrixDeposit = capexHasFranchiseDeposit ? 0 : round2(rm.refundableSecurityDeposit || 0);
  const capexHasFranchiseFee = plan.capexItems.some(
    (c) => c.categoryCode === 'franchise_onboarding_fee' && !c.includedInFixedAssets && c.baseAmount > 0
  );
  const extraMatrixFranchiseFee = capexHasFranchiseFee ? 0 : round2(rm.franchiseFeeOneTime || 0);

  const totalRefundableDeposits = sumMoney([capex.refundableDepositsTotal, extraMatrixDeposit]);

  const totalLaunchCapital = sumMoney([
    fixedAssets.totalCashOutflow,
    capex.totalNetOneTimeCashOutflow,
    extraMatrixDeposit,
    extraMatrixFranchiseFee,
    inventory.totalOpeningStockCashOutflow,
    workingCapital.recommendedWorkingCapital,
  ]);

  const companyTotalLaunchCapital = sumMoney([
    fixedAssets.companyCashOutflow,
    capex.companyCashOutflow,
    inventory.companyCashOutflow,
    workingCapital.companyWorkingCapital,
  ]);
  const franchiseeTotalLaunchCapital = sumMoney([
    fixedAssets.franchiseeCashOutflow,
    capex.franchiseeCashOutflow,
    extraMatrixDeposit,
    extraMatrixFranchiseFee,
    inventory.franchiseeCashOutflow,
    workingCapital.franchiseeWorkingCapital,
  ]);

  const netRecoverableCapitalOutlay = Math.max(
    0,
    sumMoney([totalLaunchCapital, -totalRefundableDeposits, -totalRecoverableGstItc])
  );

  // Break-even Monthly Sales = Fixed Operating Costs / Contribution Margin Ratio
  const contributionRatio = expectedMonthlySales > 0 ? contributionMarginAmount / expectedMonthlySales : 0;
  const breakEvenMonthlySales =
    contributionRatio > 0 ? round2(monthlyFixedOpex.totalFixedOpex / contributionRatio) : null;
  const breakEvenMonthlyOrders =
    breakEvenMonthlySales !== null && plan.expectedAov > 0
      ? Math.ceil(breakEvenMonthlySales / plan.expectedAov)
      : null;

  const paybackMonthsNetCash =
    monthlyOperatingCashFlow > 0 && netRecoverableCapitalOutlay > 0
      ? round2(netRecoverableCapitalOutlay / monthlyOperatingCashFlow)
      : null;
  const paybackMonthsGrossCash =
    monthlyOperatingCashFlow > 0 && totalLaunchCapital > 0
      ? round2(totalLaunchCapital / monthlyOperatingCashFlow)
      : null;
  const annualizedCashRoiPercent =
    netRecoverableCapitalOutlay > 0
      ? round2((annualOperatingCashFlow / netRecoverableCapitalOutlay) * 100)
      : null;

  const investmentPerSqft =
    area.usableAreaSqft > 0 ? round2(totalLaunchCapital / area.usableAreaSqft) : 0;

  const explicitAssumptions = [
    `Expected Monthly Orders: ${expectedMonthlyOrders.toLocaleString('en-IN')} @ AOV ₹${round2(plan.expectedAov).toLocaleString('en-IN')} = ₹${expectedMonthlySales.toLocaleString('en-IN')}/mo`,
    `Gross Margin: ${grossMarginPercent}% (COGS: ₹${monthlyCogs.toLocaleString('en-IN')}/mo) | Contribution Margin: ${contributionMarginPercent}%`,
    `Working Capital Horizon: ${horizonDays} days OpEx runway + ${netCashConversionDays} net trade cycle days (Opening Stock excluded to avoid double counting)`,
    `Recoverable GST ITC (₹${totalRecoverableGstItc.toLocaleString('en-IN')}) & Refundable Deposits (₹${totalRefundableDeposits.toLocaleString('en-IN')}) are separated from P&L expenses and deducted from Net Recoverable Outlay`,
    `Depreciation calculated straight-line over each fixed asset's useful life (₹${monthlyDepreciation.toLocaleString('en-IN')}/mo); added back in Operating Cash Flow`,
  ];

  const financials: FinancialForecastSummary = {
    expectedMonthlyOrders,
    expectedMonthlySales,
    monthlyCogs,
    grossMarginAmount,
    grossMarginPercent,
    variableOrderCosts,
    contributionMarginAmount,
    contributionMarginPercent,
    monthlyFixedOpex,
    monthlyRoyaltyAndPlatformVariableFee,
    monthlyDepreciation,
    monthlyEbitda,
    monthlyAccountingOperatingProfit,
    annualAccountingOperatingProfit,
    companyMonthlyProfitShare,
    franchiseeMonthlyProfitShare,
    monthlyOperatingCashFlow,
    annualOperatingCashFlow,
    totalLaunchCapital,
    companyTotalLaunchCapital,
    franchiseeTotalLaunchCapital,
    totalRecoverableGstItc,
    totalRefundableDeposits,
    netRecoverableCapitalOutlay,
    breakEvenMonthlySales,
    breakEvenMonthlyOrders,
    paybackMonthsNetCash,
    paybackMonthsGrossCash,
    annualizedCashRoiPercent,
    investmentPerSqft,
    explicitAssumptions,
  };

  // Explicit Calculation Audit for full verification transparency (Module 14)
  const calculationAudit: CalculationAuditItem[] = [
    {
      module: 'Space Planning',
      metric: 'Usable Area Utilization (%)',
      inputs: {
        allocatedAreaSqft: area.allocatedAreaSqft,
        usableAreaSqft: area.usableAreaSqft,
      },
      formula: '(allocatedAreaSqft / usableAreaSqft) * 100',
      result: `${area.utilizationPercent}% (${area.allocatedAreaSqft} / ${area.usableAreaSqft} sq.ft | ${area.allocatedAreaSqm} sq.m)`,
    },
    {
      module: 'Fixed Assets',
      metric: 'Capitalized Cost vs. Recoverable Input GST (ITC)',
      inputs: {
        baseCost: fixedAssets.totalBaseCost,
        nonRecoverableGst: fixedAssets.totalNonRecoverableGst,
        ancillaryCharges: fixedAssets.totalAncillaryCharges,
        recoverableGstItc: fixedAssets.totalRecoverableGstItc,
      },
      formula: 'Capitalized = Base + NonRecoverableGST + Ancillary; CashOutflow = Capitalized + RecoverableITC',
      result: `Capitalized ₹${fixedAssets.totalCapitalizedCost} | Recoverable ITC ₹${fixedAssets.totalRecoverableGstItc} | Cash ₹${fixedAssets.totalCashOutflow}`,
    },
    {
      module: 'One-Time CAPEX',
      metric: 'Net Non-Duplicate One-Time Investment',
      inputs: {
        nonRefundableCapexExclItc: capex.nonRefundableCapexExclItc,
        preLaunchOpexExclItc: capex.preLaunchOpexExclItc,
        refundableDeposits: totalRefundableDeposits,
        excludedDuplicateFixedAssets: capex.excludedDuplicateCount,
      },
      formula: 'SUM(Non-duplicate CAPEX + PreLaunch OPEX + Refundable Deposits + GST)',
      result: `Cash ₹${sumMoney([capex.totalNetOneTimeCashOutflow, extraMatrixDeposit, extraMatrixFranchiseFee])} (Excluded ${capex.excludedDuplicateCount} duplicates)`,
    },
    {
      module: 'Opening Inventory',
      metric: 'Independent Min / Opening / Max Stock & Cash Value',
      inputs: {
        skuCount: inventory.skuCount,
        minUnits: inventory.totalMinimumStockUnits,
        openingUnits: inventory.totalOpeningStockUnits,
        maxUnits: inventory.totalMaximumStockUnits,
      },
      formula: 'Opening = ceil(max(rawOpening, MOQ) / CasePack) * CasePack; Cash = Base + GST',
      result: `Min ₹${inventory.totalMinimumStockValueBase} | Opening Cash ₹${inventory.totalOpeningStockCashOutflow} (ITC ₹${inventory.totalOpeningStockRecoverableItc}) | Max ₹${inventory.totalMaximumStockValueBase}`,
    },
    {
      module: 'Manpower',
      metric: 'Monthly Payroll & Per-Order Cost',
      inputs: {
        totalHeadcount: manpower.totalHeadcount,
        basePayroll: manpower.totalMonthlyBasePayroll,
        statutory: manpower.totalMonthlyStatutory,
        overtimeAndIncentives: sumMoney([manpower.totalMonthlyOvertime, manpower.totalMonthlyIncentives]),
        agencyFees: manpower.totalMonthlyAgencyFees,
      },
      formula: 'Base + Statutory + OT + Incentives + AgencyFees; CostPerOrder = Total / MonthlyOrders',
      result: `₹${manpower.totalMonthlyManpowerCost}/mo (${manpower.totalHeadcount} staff | ₹${manpower.manpowerCostPerOrder}/order | ₹${manpower.manpowerCostPerSqft}/sq.ft)`,
    },
    {
      module: 'Working Capital',
      metric: `${horizonDays}-Day Recommended Working Capital (Excl. Opening Stock)`,
      inputs: {
        monthlyFixedOpex: monthlyFixedOpex.totalFixedOpex,
        horizonDays,
        netCashConversionDays,
        emergencyBufferPercent: wcCfg.emergencyBufferPercent,
      },
      formula: '((MonthlyOpEx/30)*Horizon + (COGS/30)*NetTradeDays) * (1 + EmergencyBuffer%)',
      result: `Min ₹${workingCapital.minimumWorkingCapital} | Recommended ₹${workingCapital.recommendedWorkingCapital}`,
    },
    {
      module: 'Financial Forecast',
      metric: 'Total Launch Capital & Net Recoverable Outlay',
      inputs: {
        fixedAssetsCash: fixedAssets.totalCashOutflow,
        oneTimeCapexCash: sumMoney([capex.totalNetOneTimeCashOutflow, extraMatrixDeposit, extraMatrixFranchiseFee]),
        openingInventoryCash: inventory.totalOpeningStockCashOutflow,
        recommendedWorkingCapital: workingCapital.recommendedWorkingCapital,
        lessRefundableDeposits: totalRefundableDeposits,
        lessRecoverableItc: totalRecoverableGstItc,
      },
      formula: 'TotalLaunch = Assets + OneTime + OpeningStock + WorkingCap; NetOutlay = TotalLaunch - Deposits - ITC',
      result: `Total Launch ₹${totalLaunchCapital} (Company ₹${companyTotalLaunchCapital} | Franchisee ₹${franchiseeTotalLaunchCapital}) | Net Outlay ₹${netRecoverableCapitalOutlay}`,
    },
    {
      module: 'Financial Forecast',
      metric: 'Accounting Profit vs. Operating Cash Flow vs. Break-Even & Payback',
      inputs: {
        expectedMonthlySales,
        contributionMarginPercent,
        monthlyFixedOpex: monthlyFixedOpex.totalFixedOpex,
        monthlyDepreciation,
      },
      formula: 'EBIT = Contribution - FixedOpEx - Depr; OCF = EBIT + Depr; BreakEven = FixedOpEx / (CM%); Payback = NetOutlay / OCF',
      result: `EBIT ₹${monthlyAccountingOperatingProfit}/mo | OCF ₹${monthlyOperatingCashFlow}/mo | Break-Even ${breakEvenMonthlySales !== null ? `₹${breakEvenMonthlySales}/mo` : 'N/A'} | Net Payback ${paybackMonthsNetCash !== null ? `${paybackMonthsNetCash} mo` : 'N/A'}`,
    },
  ];

  return {
    area,
    fixedAssets,
    capex,
    inventory,
    manpower,
    workingCapital,
    financials,
    calculationAudit,
  };
}

// ============================================================================
// MODULE 7: SIDE-BY-SIDE COCO / FOFO / FOCO / CUSTOM MODEL COMPARISON
// Dynamically re-maps funding responsibilities without mutating the source plan
// ============================================================================

export interface ModelComparisonColumn {
  modelType: DarkStoreBusinessModelType;
  label: string;
  companyLaunchCapital: number;
  franchiseeLaunchCapital: number;
  totalLaunchCapital: number;
  companyMonthlyProfit: number;
  franchiseeMonthlyProfit: number;
  monthlyOperatingCashFlow: number;
  netPaybackMonths: number | null;
  breakEvenMonthlySales: number | null;
  annualizedCashRoiPercent: number | null;
  assetOwner: ResponsibilityParty;
  operationsBy: ResponsibilityParty;
  inventoryFundedBy: ResponsibilityParty;
}

export function compareBusinessModelsForPlan(
  plan: DarkStorePlan,
  customOverrides?: Partial<
    Record<
      DarkStoreBusinessModelType,
      {
        royaltyPercentOnSales?: number;
        platformTechFeePercent?: number;
        monthlyFixedPlatformFee?: number;
        franchiseFeeOneTime?: number;
        refundableSecurityDeposit?: number;
        profitSharingCompanyPercent?: number;
        profitSharingFranchiseePercent?: number;
      }
    >
  >
): ModelComparisonColumn[] {
  const models: Array<{ type: DarkStoreBusinessModelType; label: string }> = [
    { type: 'COCO', label: 'COCO (Company-Owned, Company-Operated)' },
    { type: 'FOFO', label: 'FOFO (Franchise-Owned, Franchise-Operated)' },
    { type: 'FOCO', label: 'FOCO (Franchise-Owned, Company-Operated)' },
    { type: 'CUSTOM', label: plan.customModelLabel || 'Custom Partnership Model' },
  ];

  return models.map(({ type, label }) => {
    const baseMatrix =
      type === plan.businessModelType
        ? { ...plan.responsibilityMatrix }
        : {
            ...createDefaultResponsibilityMatrix(type),
            royaltyPercentOnSales:
              customOverrides?.[type]?.royaltyPercentOnSales ??
              (type === 'COCO' ? 0 : plan.responsibilityMatrix.royaltyPercentOnSales),
            platformTechFeePercent:
              customOverrides?.[type]?.platformTechFeePercent ??
              (type === 'COCO' ? 0 : plan.responsibilityMatrix.platformTechFeePercent),
            monthlyFixedPlatformFee:
              customOverrides?.[type]?.monthlyFixedPlatformFee ??
              (type === 'COCO' ? 0 : plan.responsibilityMatrix.monthlyFixedPlatformFee),
            franchiseFeeOneTime:
              customOverrides?.[type]?.franchiseFeeOneTime ??
              (type === 'COCO' ? 0 : plan.responsibilityMatrix.franchiseFeeOneTime),
            refundableSecurityDeposit:
              customOverrides?.[type]?.refundableSecurityDeposit ??
              (type === 'COCO' ? 0 : plan.responsibilityMatrix.refundableSecurityDeposit),
            profitSharingCompanyPercent:
              customOverrides?.[type]?.profitSharingCompanyPercent ??
              createDefaultResponsibilityMatrix(type).profitSharingCompanyPercent,
            profitSharingFranchiseePercent:
              customOverrides?.[type]?.profitSharingFranchiseePercent ??
              createDefaultResponsibilityMatrix(type).profitSharingFranchiseePercent,
          };

    const assetFunding = baseMatrix.setupInvestmentResponsibility;
    const invFunding = baseMatrix.openingInventoryFunding;
    const manFunding = baseMatrix.manpowerResponsibility;
    const wcFunding = baseMatrix.dailyOperationsResponsibility;

    const simulatedPlan: DarkStorePlan = {
      ...plan,
      businessModelType: type,
      responsibilityMatrix: baseMatrix,
      fixedAssets: plan.fixedAssets.map((a) => ({
        ...a,
        ownershipParty: baseMatrix.assetOwnership,
        fundingParty: assetFunding,
        companyFundingPercent: assetFunding === 'company' ? 100 : assetFunding === 'franchisee' ? 0 : 50,
      })),
      capexItems: plan.capexItems.map((c) => ({
        ...c,
        fundingParty: assetFunding,
        companyFundingPercent: assetFunding === 'company' ? 100 : assetFunding === 'franchisee' ? 0 : 50,
      })),
      inventoryItems: plan.inventoryItems.map((i) => ({
        ...i,
        fundingParty: invFunding,
        companyFundingPercent: invFunding === 'company' ? 100 : invFunding === 'franchisee' ? 0 : 50,
      })),
      manpowerPlans: plan.manpowerPlans.map((m) => ({
        ...m,
        fundingParty: manFunding,
        companyFundingPercent: manFunding === 'company' ? 100 : manFunding === 'franchisee' ? 0 : 50,
      })),
      workingCapitalConfig: {
        ...plan.workingCapitalConfig,
        fundingParty: wcFunding,
        companyFundingPercent: wcFunding === 'company' ? 100 : wcFunding === 'franchisee' ? 0 : 50,
      },
    };

    const calc = calculateMasterPlan(simulatedPlan);
    return {
      modelType: type,
      label,
      companyLaunchCapital: calc.financials.companyTotalLaunchCapital,
      franchiseeLaunchCapital: calc.financials.franchiseeTotalLaunchCapital,
      totalLaunchCapital: calc.financials.totalLaunchCapital,
      companyMonthlyProfit: calc.financials.companyMonthlyProfitShare,
      franchiseeMonthlyProfit: calc.financials.franchiseeMonthlyProfitShare,
      monthlyOperatingCashFlow: calc.financials.monthlyOperatingCashFlow,
      netPaybackMonths: calc.financials.paybackMonthsNetCash,
      breakEvenMonthlySales: calc.financials.breakEvenMonthlySales,
      annualizedCashRoiPercent: calc.financials.annualizedCashRoiPercent,
      assetOwner: baseMatrix.assetOwnership,
      operationsBy: baseMatrix.dailyOperationsResponsibility,
      inventoryFundedBy: baseMatrix.openingInventoryFunding,
    };
  });
}
