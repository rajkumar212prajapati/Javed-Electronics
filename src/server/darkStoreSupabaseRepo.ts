// ============================================================================
// DARK STORE EXPANSION — SUPABASE POSTGRESQL REPOSITORY
// Server-only persistence layer mapped 1:1 to
// supabase/migrations/20261212000000_dark_store_expansion_module.sql
// Falls back cleanly only when Supabase is unconfigured or tables are missing.
// ============================================================================

import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AreaAllocationItem,
  DarkStoreAuditEntry,
  DarkStoreBusinessModelType,
  DarkStorePlan,
  FixedAssetCategoryGroup,
  FixedAssetPlanItem,
  InventoryDemandSource,
  InventoryPlanItem,
  InventoryStorageClass,
  LiveBranchFixedAsset,
  ManpowerPlanItem,
  MonthlyOperatingAssumptions,
  OneTimeInvestmentItem,
  ResponsibilityParty,
  StoreAreaTemplate,
  VendorPaymentScheduleItem,
  WorkflowAttachmentRef,
  WorkflowHistoryEntry,
  WorkflowStageId,
  WorkingCapitalConfig,
} from '../types/darkStoreExpansion.ts';
import { createDefaultResponsibilityMatrix } from '../types/darkStoreExpansion.ts';
import { getServerSupabaseAdmin } from './supabaseAdmin.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MISSING_TABLE_RETRY_MS = 30_000;

let supabaseTablesMissingAt = 0;
let missingTableWarningLogged = false;

function isMissingTableError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    /could not find the table|relation .* does not exist/i.test(String(err.message || ''))
  );
}

function getReadyClient(): SupabaseClient | null {
  const client = getServerSupabaseAdmin();
  if (!client) return null;
  if (supabaseTablesMissingAt && Date.now() - supabaseTablesMissingAt < MISSING_TABLE_RETRY_MS) {
    return null;
  }
  return client;
}

function markTablesMissing(err: { code?: string; message?: string }): void {
  supabaseTablesMissingAt = Date.now();
  if (!missingTableWarningLogged) {
    missingTableWarningLogged = true;
    console.warn(
      '[darkStoreSupabaseRepo] Dark store expansion tables not found in Supabase. ' +
        'Run supabase/migrations/20261212000000_dark_store_expansion_module.sql to enable persistent storage.',
      err.code || err.message
    );
  }
}

function markTablesAvailable(): void {
  supabaseTablesMissingAt = 0;
}

function toSafeUuid(id?: string): string {
  return id && UUID_RE.test(id) ? id : crypto.randomUUID();
}

function clamp(num: number, min: number, max: number): number {
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, num));
}

function toDateOnly(val?: string | null): string {
  if (val && /^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
  return new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);
}

function safeParty(val: unknown, fallback: ResponsibilityParty = 'company'): ResponsibilityParty {
  return val === 'company' || val === 'franchisee' || val === 'shared' ? val : fallback;
}

function safeModel(val: unknown): DarkStoreBusinessModelType {
  return val === 'COCO' || val === 'FOFO' || val === 'FOCO' || val === 'CUSTOM' ? val : 'COCO';
}

function safeObject(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val) ? (val as Record<string, unknown>) : {};
}

// ============================================================================
// ROW <-> DOMAIN MAPPERS
// ============================================================================

function mapAreaRow(row: Record<string, unknown>): AreaAllocationItem {
  return {
    id: String(row.id),
    categoryCode: String(row.category_code || ''),
    categoryLabel: String(row.category_label || ''),
    zoneGroup: (['storage', 'operational', 'temperature_controlled', 'support'].includes(String(row.zone_group))
      ? row.zone_group
      : 'operational') as AreaAllocationItem['zoneGroup'],
    lengthFt: Number(row.length_ft) || 0,
    widthFt: Number(row.width_ft) || 0,
    areaSqft: Number(row.area_sqft) || 0,
    areaSqm: Number(row.area_sqm) || 0,
    capacityNotes: String(row.capacity_notes || ''),
    relatedAssetIds: Array.isArray(row.related_asset_ids) ? row.related_asset_ids.map(String) : [],
    notes: String(row.notes || ''),
  };
}

function mapFixedAssetRow(row: Record<string, unknown>): FixedAssetPlanItem {
  return {
    id: String(row.id),
    categoryGroup: String(row.category_group || 'operational_equipment') as FixedAssetCategoryGroup,
    assetName: String(row.asset_name || ''),
    specification: String(row.specification || ''),
    unitCost: Number(row.unit_cost) || 0,
    quantity: Math.max(1, Number(row.quantity) || 1),
    gstPercent: Number(row.gst_percent) || 0,
    gstInputCreditEligible: row.gst_input_credit_eligible !== false,
    transportCost: Number(row.transport_cost) || 0,
    installationCost: Number(row.installation_cost) || 0,
    otherCharges: Number(row.other_charges) || 0,
    ownershipParty: safeParty(row.ownership_party),
    fundingParty: safeParty(row.funding_party),
    companyFundingPercent: Number(row.company_funding_percent ?? 100),
    vendorName: String(row.vendor_name || ''),
    usefulLifeMonths: Math.max(1, Number(row.useful_life_months) || 60),
    areaAllocationId: row.area_allocation_id ? String(row.area_allocation_id) : undefined,
    isConvertedToRegister: row.is_converted_to_register === true,
    notes: String(row.notes || ''),
  };
}

function mapCapexRow(row: Record<string, unknown>): OneTimeInvestmentItem {
  return {
    id: String(row.id),
    categoryCode: String(row.category_code || ''),
    categoryLabel: String(row.category_label || ''),
    description: String(row.description || ''),
    classification: row.classification === 'opex' ? 'opex' : 'capex',
    isRefundable: row.is_refundable === true,
    includedInFixedAssets: row.included_in_fixed_assets === true,
    linkedFixedAssetId: row.linked_fixed_asset_id ? String(row.linked_fixed_asset_id) : undefined,
    baseAmount: Number(row.base_amount) || 0,
    gstPercent: Number(row.gst_percent) || 0,
    gstInputCreditEligible: row.gst_input_credit_eligible !== false,
    fundingParty: safeParty(row.funding_party),
    companyFundingPercent: Number(row.company_funding_percent ?? 100),
    vendorName: String(row.vendor_name || ''),
    notes: String(row.notes || ''),
  };
}

function mapVendorPaymentRow(row: Record<string, unknown>): VendorPaymentScheduleItem {
  const validStatuses = ['scheduled', 'advance_paid', 'paid', 'overdue', 'cancelled'];
  return {
    id: String(row.id),
    capexItemId: row.capex_item_id ? String(row.capex_item_id) : undefined,
    fixedAssetId: row.fixed_asset_id ? String(row.fixed_asset_id) : undefined,
    vendorName: String(row.vendor_name || ''),
    milestoneLabel: String(row.milestone_label || ''),
    advanceAmount: Number(row.advance_amount) || 0,
    balanceAmount: Number(row.balance_amount) || 0,
    dueDate: toDateOnly(row.due_date ? String(row.due_date) : null),
    paymentStatus: (validStatuses.includes(String(row.payment_status))
      ? row.payment_status
      : 'scheduled') as VendorPaymentScheduleItem['paymentStatus'],
    proofReference: String(row.proof_reference || ''),
    notes: String(row.notes || ''),
  };
}

function mapInventoryRow(row: Record<string, unknown>): InventoryPlanItem {
  return {
    id: String(row.id),
    productId: row.product_id ? String(row.product_id) : undefined,
    sku: String(row.sku || ''),
    productName: String(row.product_name || ''),
    category: String(row.category || 'general'),
    demandSource: String(row.demand_source || 'manual') as InventoryDemandSource,
    avgDailyDemand: Number(row.avg_daily_demand) || 0,
    leadTimeDays: Math.max(0, Number(row.lead_time_days) || 0),
    minStockDays: Math.max(0, Number(row.min_stock_days) || 0),
    safetyStockDays: Math.max(0, Number(row.safety_stock_days) || 0),
    openingStockDays: Math.max(0, Number(row.opening_stock_days) || 0),
    maxStockDays: Math.max(0, Number(row.max_stock_days) || 0),
    moq: Math.max(1, Number(row.moq) || 1),
    casePackSize: Math.max(1, Number(row.case_pack_size) || 1),
    storageClass: String(row.storage_class || 'ambient') as InventoryStorageClass,
    unitCost: Number(row.unit_cost) || 0,
    sellingPrice: Number(row.selling_price) || 0,
    gstPercent: Number(row.gst_percent) || 0,
    gstInputCreditEligible: row.gst_input_credit_eligible !== false,
    fundingParty: safeParty(row.funding_party),
    companyFundingPercent: Number(row.company_funding_percent ?? 100),
    supplierId: row.supplier_id ? String(row.supplier_id) : undefined,
    supplierName: String(row.supplier_name || ''),
    shelfLifeDays: row.shelf_life_days != null ? Number(row.shelf_life_days) : undefined,
    poGeneratedId: row.po_generated_id ? String(row.po_generated_id) : undefined,
  };
}

function mapManpowerRow(row: Record<string, unknown>): ManpowerPlanItem {
  const validSizing = ['shift_hours', 'productivity_workload', 'max_of_both'];
  return {
    id: String(row.id),
    roleCode: String(row.role_code || ''),
    roleTitle: String(row.role_title || ''),
    department: String(row.department || 'operations'),
    shiftMorning: Math.max(0, Number(row.shift_morning) || 0),
    shiftAfternoon: Math.max(0, Number(row.shift_afternoon) || 0),
    shiftEvening: Math.max(0, Number(row.shift_evening) || 0),
    shiftNight: Math.max(0, Number(row.shift_night) || 0),
    shiftDurationHours: Number(row.shift_duration_hours) || 8,
    weeklyHoursPerStaff: Number(row.weekly_hours_per_staff) || 48,
    absenteeismPercent: Number(row.absenteeism_percent) || 0,
    sizingMode: (validSizing.includes(String(row.sizing_mode))
      ? row.sizing_mode
      : 'max_of_both') as ManpowerPlanItem['sizingMode'],
    ordersPerStaffPerShift: Number(row.orders_per_staff_per_shift) || 0,
    peakHourMultiplier: Number(row.peak_hour_multiplier) || 1,
    manualOverrideHeadcount:
      row.manual_override_headcount !== null && row.manual_override_headcount !== undefined
        ? Number(row.manual_override_headcount)
        : null,
    overrideReason: String(row.override_reason || ''),
    monthlyBaseSalary: Number(row.monthly_base_salary) || 0,
    statutoryPercent: Number(row.statutory_percent) || 0,
    monthlyOvertimeBudget: Number(row.monthly_overtime_budget) || 0,
    monthlyIncentiveBudget: Number(row.monthly_incentive_budget) || 0,
    isOutsourced: row.is_outsourced === true,
    outsourcedAgencyFeePercent: Number(row.outsourced_agency_fee_percent) || 0,
    fundingParty: safeParty(row.funding_party),
    companyFundingPercent: Number(row.company_funding_percent ?? 100),
  };
}

function mapWorkflowRow(row: Record<string, unknown>): WorkflowHistoryEntry {
  return {
    id: String(row.id),
    planId: String(row.plan_id),
    fromStage: String(row.from_stage || 'draft') as WorkflowStageId,
    toStage: String(row.to_stage || 'draft') as WorkflowStageId,
    department: String(row.department || 'Executive'),
    responsiblePerson: String(row.responsible_person || ''),
    remarks: String(row.remarks || ''),
    attachments: Array.isArray(row.attachments) ? (row.attachments as WorkflowAttachmentRef[]) : [],
    actorId: String(row.actor_id || ''),
    actorName: String(row.actor_name || ''),
    actorRole: String(row.actor_role || ''),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

function mapAuditRow(row: Record<string, unknown>): DarkStoreAuditEntry {
  return {
    id: String(row.id),
    planId: row.plan_id ? String(row.plan_id) : undefined,
    planningId: row.planning_id ? String(row.planning_id) : undefined,
    action: String(row.action || ''),
    actorId: String(row.actor_id || ''),
    actorName: String(row.actor_name || ''),
    actorRole: String(row.actor_role || ''),
    details: safeObject(row.details),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

function mapPlanRowToDomain(
  row: Record<string, unknown>,
  children: {
    areaAllocations: AreaAllocationItem[];
    fixedAssets: FixedAssetPlanItem[];
    capexItems: OneTimeInvestmentItem[];
    vendorPayments: VendorPaymentScheduleItem[];
    inventoryItems: InventoryPlanItem[];
    manpowerPlans: ManpowerPlanItem[];
    workflowHistory: WorkflowHistoryEntry[];
  }
): DarkStorePlan {
  const model = safeModel(row.business_model_type);
  const defaultMatrix = createDefaultResponsibilityMatrix(model);
  const rawMatrix = safeObject(row.responsibility_matrix);
  const rawCommercial = safeObject(row.commercial_terms);
  const rawWc = safeObject(row.working_capital_config);
  const rawForecast = safeObject(row.forecast_assumptions);

  const mergedMatrix = {
    ...defaultMatrix,
    ...rawMatrix,
  };

  const workingCapitalConfig: WorkingCapitalConfig = {
    horizonDays: ([15, 30, 45, 60].includes(Number(rawWc.horizonDays))
      ? Number(rawWc.horizonDays)
      : 30) as WorkingCapitalConfig['horizonDays'],
    customerReceivableDays: Number(rawWc.customerReceivableDays) || 0,
    supplierCreditDays: Number(rawWc.supplierCreditDays) || 0,
    replenishmentBufferDays: Number(rawWc.replenishmentBufferDays) || 0,
    emergencyBufferPercent: Number(rawWc.emergencyBufferPercent ?? 10),
    fundingParty: safeParty(rawWc.fundingParty, mergedMatrix.dailyOperationsResponsibility),
    companyFundingPercent: Number(
      rawWc.companyFundingPercent ??
        (mergedMatrix.dailyOperationsResponsibility === 'company'
          ? 100
          : mergedMatrix.dailyOperationsResponsibility === 'franchisee'
            ? 0
            : 50)
    ),
  };

  const operatingAssumptions: MonthlyOperatingAssumptions = {
    grossMarginPercent: Number(rawForecast.grossMarginPercent) || 0,
    monthlyRent: Number(rawForecast.monthlyRent) || 0,
    monthlyUtilities: Number(rawForecast.monthlyUtilities) || 0,
    monthlyMarketing: Number(rawForecast.monthlyMarketing) || 0,
    monthlyMaintenance: Number(rawForecast.monthlyMaintenance) || 0,
    monthlyTechSoftware: Number(rawForecast.monthlyTechSoftware) || 0,
    monthlyOtherOpex: Number(rawForecast.monthlyOtherOpex) || 0,
    variableDeliveryCostPerOrder: Number(rawForecast.variableDeliveryCostPerOrder) || 0,
    variablePackagingCostPerOrder: Number(rawForecast.variablePackagingCostPerOrder) || 0,
    paymentGatewayFeePercent: Number(rawForecast.paymentGatewayFeePercent) || 0,
    gstItcMonthlyOffsetLimitPercent: Number(rawForecast.gstItcMonthlyOffsetLimitPercent ?? 100),
    rentFundingParty: safeParty(rawForecast.rentFundingParty, mergedMatrix.leaseResponsibility),
    utilitiesFundingParty: safeParty(rawForecast.utilitiesFundingParty, mergedMatrix.utilitiesResponsibility),
    marketingFundingParty: safeParty(rawForecast.marketingFundingParty, mergedMatrix.marketingResponsibility),
    maintenanceFundingParty: safeParty(rawForecast.maintenanceFundingParty, mergedMatrix.maintenanceResponsibility),
    techFundingParty: safeParty(rawForecast.techFundingParty, mergedMatrix.technologyResponsibility),
    otherOpexFundingParty: safeParty(rawForecast.otherOpexFundingParty, mergedMatrix.dailyOperationsResponsibility),
  };

  const fallbackBranchId =
    typeof rawCommercial._convertedBranchId === 'string' && rawCommercial._convertedBranchId
      ? rawCommercial._convertedBranchId
      : null;
  const fallbackBranchCode =
    typeof rawCommercial._convertedBranchCode === 'string' && rawCommercial._convertedBranchCode
      ? rawCommercial._convertedBranchCode
      : null;

  return {
    id: String(row.id),
    planningId: String(row.planning_id),
    versionNumber: Math.max(1, Number(row.version_number) || 1),
    proposedStoreName: String(row.proposed_store_name || ''),
    storeCode: String(row.store_code || ''),
    city: String(row.city || ''),
    state: String(row.state || ''),
    district: String(row.district || ''),
    pincode: String(row.pincode || ''),
    completeAddress: String(row.complete_address || ''),
    latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : null,
    longitude: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : null,
    storeManagerName: row.store_manager_name ? String(row.store_manager_name) : '',
    proposedOpeningDate: toDateOnly(row.proposed_opening_date ? String(row.proposed_opening_date) : null),
    storeCategory: String(row.store_category || 'electronics_superstore'),
    operatingHoursOpen: String(row.operating_hours_open || '07:00'),
    operatingHoursClose: String(row.operating_hours_close || '23:00'),
    operatingHoursPerDay: Number(row.operating_hours_per_day) || 16,
    operatingDaysPerWeek: Math.max(1, Math.min(7, Number(row.operating_days_per_week) || 7)),
    numberOfShifts: Math.max(1, Math.min(4, Number(row.number_of_shifts) || 2)),
    deliveryServiceRadiusKm: Number(row.delivery_service_radius_km) || 5,
    expectedDailyOrders: Math.max(0, Number(row.expected_daily_orders) || 0),
    expectedMonthlyOrders: Math.max(0, Number(row.expected_monthly_orders) || 0),
    expectedAov: Number(row.expected_aov) || 0,
    expectedMonthlySales: Number(row.expected_monthly_sales) || 0,
    proposedTotalAreaSqft: Number(row.proposed_total_area_sqft) || 0,
    proposedUsableAreaSqft: Number(row.proposed_usable_area_sqft) || 0,
    businessModelType: model,
    customModelLabel: row.custom_model_label ? String(row.custom_model_label) : '',
    responsibilityMatrix: mergedMatrix,
    areaAllocations: children.areaAllocations,
    fixedAssets: children.fixedAssets,
    capexItems: children.capexItems,
    vendorPayments: children.vendorPayments,
    inventoryItems: children.inventoryItems,
    manpowerPlans: children.manpowerPlans,
    workingCapitalConfig,
    operatingAssumptions,
    workflowStage: String(row.workflow_stage || 'draft') as WorkflowStageId,
    isLocked: row.is_locked === true,
    lockedAt: row.locked_at ? String(row.locked_at) : null,
    approvedBy: row.approved_by ? String(row.approved_by) : null,
    approvedAt: row.approved_at ? String(row.approved_at) : null,
    convertedBranchId: row.converted_branch_id ? String(row.converted_branch_id) : fallbackBranchId,
    convertedBranchCode: fallbackBranchCode,
    convertedAt: row.converted_at ? String(row.converted_at) : null,
    workflowHistory: children.workflowHistory,
    createdById: String(row.created_by_id || ''),
    createdByName: String(row.created_by_name || ''),
    updatedById: row.updated_by_id ? String(row.updated_by_id) : undefined,
    updatedByName: row.updated_by_name ? String(row.updated_by_name) : undefined,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function mapDomainPlanToRow(plan: DarkStorePlan, includeConvertedBranchFk = true): Record<string, unknown> {
  const commercialMeta: Record<string, unknown> = {
    ...(plan.convertedBranchCode ? { _convertedBranchCode: plan.convertedBranchCode } : {}),
    ...(plan.convertedBranchId && !includeConvertedBranchFk ? { _convertedBranchId: plan.convertedBranchId } : {}),
  };

  return {
    id: plan.id,
    planning_id: plan.planningId.slice(0, 40),
    version_number: Math.max(1, Math.floor(Number(plan.versionNumber) || 1)),
    proposed_store_name: String(plan.proposedStoreName || '').slice(0, 200),
    store_code: String(plan.storeCode || '').slice(0, 40),
    city: String(plan.city || '').slice(0, 100),
    state: String(plan.state || '').slice(0, 100),
    district: String(plan.district || '').slice(0, 100),
    pincode: String(plan.pincode || '').slice(0, 12),
    complete_address: String(plan.completeAddress || ''),
    latitude: plan.latitude !== undefined && plan.latitude !== null && Number.isFinite(Number(plan.latitude)) ? Number(plan.latitude) : null,
    longitude: plan.longitude !== undefined && plan.longitude !== null && Number.isFinite(Number(plan.longitude)) ? Number(plan.longitude) : null,
    store_manager_name: plan.storeManagerName ? String(plan.storeManagerName).slice(0, 160) : null,
    proposed_opening_date: toDateOnly(plan.proposedOpeningDate),
    store_category: String(plan.storeCategory || 'electronics_superstore').slice(0, 64),
    operating_hours_open: String(plan.operatingHoursOpen || '07:00').slice(0, 20),
    operating_hours_close: String(plan.operatingHoursClose || '23:00').slice(0, 20),
    operating_hours_per_day: clamp(Number(plan.operatingHoursPerDay) || 16, 0.5, 24),
    operating_days_per_week: Math.round(clamp(Number(plan.operatingDaysPerWeek) || 7, 1, 7)),
    number_of_shifts: Math.round(clamp(Number(plan.numberOfShifts) || 2, 1, 4)),
    delivery_service_radius_km: Math.max(0.1, Number(plan.deliveryServiceRadiusKm) || 5),
    expected_daily_orders: Math.max(0, Math.floor(Number(plan.expectedDailyOrders) || 0)),
    expected_monthly_orders: Math.max(0, Math.floor(Number(plan.expectedMonthlyOrders) || 0)),
    expected_aov: Math.max(0, Number(plan.expectedAov) || 0),
    expected_monthly_sales: Math.max(0, Number(plan.expectedMonthlySales) || 0),
    proposed_total_area_sqft: Math.max(0.01, Number(plan.proposedTotalAreaSqft) || 1),
    proposed_usable_area_sqft: clamp(Number(plan.proposedUsableAreaSqft) || 1, 0.01, Math.max(0.01, Number(plan.proposedTotalAreaSqft) || 1)),
    business_model_type: safeModel(plan.businessModelType),
    custom_model_label: plan.customModelLabel ? String(plan.customModelLabel).slice(0, 120) : null,
    responsibility_matrix: plan.responsibilityMatrix || {},
    commercial_terms: commercialMeta,
    working_capital_config: plan.workingCapitalConfig || {},
    forecast_assumptions: plan.operatingAssumptions || {},
    workflow_stage: plan.workflowStage || 'draft',
    is_locked: Boolean(plan.isLocked),
    locked_at: plan.lockedAt || null,
    approved_by: plan.approvedBy ? String(plan.approvedBy).slice(0, 120) : null,
    approved_at: plan.approvedAt || null,
    converted_branch_id: includeConvertedBranchFk ? plan.convertedBranchId || null : null,
    converted_at: plan.convertedAt || null,
    created_by_id: String(plan.createdById || 'system').slice(0, 120),
    created_by_name: String(plan.createdByName || 'Admin').slice(0, 160),
    updated_by_id: plan.updatedById ? String(plan.updatedById).slice(0, 120) : null,
    updated_by_name: plan.updatedByName ? String(plan.updatedByName).slice(0, 160) : null,
    created_at: plan.createdAt || new Date().toISOString(),
    updated_at: plan.updatedAt || new Date().toISOString(),
  };
}

// ============================================================================
// CHILD TABLE SYNC (UPSERT + DIFF DELETE, FK-SAFE ORDER)
// ============================================================================

async function syncTableDiff(
  client: SupabaseClient,
  table: string,
  planId: string,
  rows: Record<string, unknown>[]
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (rows.length > 0) {
    const { error: upsertErr } = await client.from(table).upsert(rows, { onConflict: 'id' });
    if (upsertErr) {
      return { ok: false, error: `${table} save failed: ${upsertErr.message}` };
    }
  }
  const { data: existing, error: selErr } = await client.from(table).select('id').eq('plan_id', planId);
  if (selErr) {
    return { ok: false, error: `${table} read failed: ${selErr.message}` };
  }
  const keepIds = new Set(rows.map((r) => String(r.id)));
  const toDelete = (existing || []).map((r) => String(r.id)).filter((id) => !keepIds.has(id));
  if (toDelete.length > 0) {
    const { error: delErr } = await client.from(table).delete().in('id', toDelete);
    if (delErr) {
      return { ok: false, error: `${table} cleanup failed: ${delErr.message}` };
    }
  }
  return { ok: true };
}

async function deleteRemovedRowsOnly(
  client: SupabaseClient,
  table: string,
  planId: string,
  keepIds: Set<string>
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: existing, error: selErr } = await client.from(table).select('id').eq('plan_id', planId);
  if (selErr) return { ok: false, error: `${table} read failed: ${selErr.message}` };
  const toDelete = (existing || []).map((r) => String(r.id)).filter((id) => !keepIds.has(id));
  if (toDelete.length > 0) {
    const { error: delErr } = await client.from(table).delete().in('id', toDelete);
    if (delErr) return { ok: false, error: `${table} cleanup failed: ${delErr.message}` };
  }
  return { ok: true };
}

// ============================================================================
// PUBLIC REPOSITORY API
// ============================================================================

export type RepoResult<T> =
  | { status: 'unavailable' }
  | { status: 'ok'; data: T }
  | { status: 'error'; error: string; code?: string };

export async function repoFetchAllPlans(): Promise<RepoResult<DarkStorePlan[]>> {
  const client = getReadyClient();
  if (!client) return { status: 'unavailable' };

  try {
    const { data: planRows, error: planErr } = await client
      .from('dark_store_plans')
      .select('*')
      .order('created_at', { ascending: false });

    if (planErr) {
      if (isMissingTableError(planErr)) {
        markTablesMissing(planErr);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: planErr.message, code: planErr.code };
    }

    markTablesAvailable();
    if (!planRows || planRows.length === 0) {
      return { status: 'ok', data: [] };
    }

    const planIds = planRows.map((p) => String(p.id));
    const [areasRes, assetsRes, capexRes, payRes, invRes, mpRes, wfRes] = await Promise.all([
      client.from('dark_store_area_allocations').select('*').in('plan_id', planIds),
      client.from('dark_store_fixed_assets').select('*').in('plan_id', planIds),
      client.from('dark_store_capex_items').select('*').in('plan_id', planIds),
      client.from('dark_store_vendor_payments').select('*').in('plan_id', planIds),
      client.from('dark_store_inventory_items').select('*').in('plan_id', planIds),
      client.from('dark_store_manpower_plans').select('*').in('plan_id', planIds),
      client.from('dark_store_workflow_history').select('*').in('plan_id', planIds).order('created_at', { ascending: false }),
    ]);

    const firstChildErr =
      areasRes.error || assetsRes.error || capexRes.error || payRes.error || invRes.error || mpRes.error || wfRes.error;
    if (firstChildErr) {
      if (isMissingTableError(firstChildErr)) {
        markTablesMissing(firstChildErr);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: firstChildErr.message, code: firstChildErr.code };
    }

    const groupByPlan = <T>(
      rows: Record<string, unknown>[] | null,
      mapper: (r: Record<string, unknown>) => T
    ): Map<string, T[]> => {
      const map = new Map<string, T[]>();
      for (const r of rows || []) {
        const pid = String(r.plan_id);
        const list = map.get(pid);
        const mapped = mapper(r);
        if (list) list.push(mapped);
        else map.set(pid, [mapped]);
      }
      return map;
    };

    const areasMap = groupByPlan(areasRes.data as Record<string, unknown>[] | null, mapAreaRow);
    const assetsMap = groupByPlan(assetsRes.data as Record<string, unknown>[] | null, mapFixedAssetRow);
    const capexMap = groupByPlan(capexRes.data as Record<string, unknown>[] | null, mapCapexRow);
    const payMap = groupByPlan(payRes.data as Record<string, unknown>[] | null, mapVendorPaymentRow);
    const invMap = groupByPlan(invRes.data as Record<string, unknown>[] | null, mapInventoryRow);
    const mpMap = groupByPlan(mpRes.data as Record<string, unknown>[] | null, mapManpowerRow);
    const wfMap = groupByPlan(wfRes.data as Record<string, unknown>[] | null, mapWorkflowRow);

    const plans = (planRows as Record<string, unknown>[]).map((row) => {
      const pid = String(row.id);
      return mapPlanRowToDomain(row, {
        areaAllocations: areasMap.get(pid) || [],
        fixedAssets: assetsMap.get(pid) || [],
        capexItems: capexMap.get(pid) || [],
        vendorPayments: payMap.get(pid) || [],
        inventoryItems: invMap.get(pid) || [],
        manpowerPlans: mpMap.get(pid) || [],
        workflowHistory: wfMap.get(pid) || [],
      });
    });

    return { status: 'ok', data: plans };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Database read failed.' };
  }
}

export async function repoFetchPlanById(planId: string): Promise<RepoResult<DarkStorePlan | null>> {
  const client = getReadyClient();
  if (!client) return { status: 'unavailable' };

  try {
    const { data: planRow, error: planErr } = await client
      .from('dark_store_plans')
      .select('*')
      .eq('id', planId)
      .maybeSingle();

    if (planErr) {
      if (isMissingTableError(planErr)) {
        markTablesMissing(planErr);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: planErr.message, code: planErr.code };
    }

    markTablesAvailable();
    if (!planRow) return { status: 'ok', data: null };

    const [areasRes, assetsRes, capexRes, payRes, invRes, mpRes, wfRes] = await Promise.all([
      client.from('dark_store_area_allocations').select('*').eq('plan_id', planId),
      client.from('dark_store_fixed_assets').select('*').eq('plan_id', planId),
      client.from('dark_store_capex_items').select('*').eq('plan_id', planId),
      client.from('dark_store_vendor_payments').select('*').eq('plan_id', planId),
      client.from('dark_store_inventory_items').select('*').eq('plan_id', planId),
      client.from('dark_store_manpower_plans').select('*').eq('plan_id', planId),
      client.from('dark_store_workflow_history').select('*').eq('plan_id', planId).order('created_at', { ascending: false }),
    ]);

    const firstChildErr =
      areasRes.error || assetsRes.error || capexRes.error || payRes.error || invRes.error || mpRes.error || wfRes.error;
    if (firstChildErr) {
      return { status: 'error', error: firstChildErr.message, code: firstChildErr.code };
    }

    const plan = mapPlanRowToDomain(planRow as Record<string, unknown>, {
      areaAllocations: ((areasRes.data as Record<string, unknown>[]) || []).map(mapAreaRow),
      fixedAssets: ((assetsRes.data as Record<string, unknown>[]) || []).map(mapFixedAssetRow),
      capexItems: ((capexRes.data as Record<string, unknown>[]) || []).map(mapCapexRow),
      vendorPayments: ((payRes.data as Record<string, unknown>[]) || []).map(mapVendorPaymentRow),
      inventoryItems: ((invRes.data as Record<string, unknown>[]) || []).map(mapInventoryRow),
      manpowerPlans: ((mpRes.data as Record<string, unknown>[]) || []).map(mapManpowerRow),
      workflowHistory: ((wfRes.data as Record<string, unknown>[]) || []).map(mapWorkflowRow),
    });

    return { status: 'ok', data: plan };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Database read failed.' };
  }
}

export async function repoGetNextPlanningSequence(year: number): Promise<RepoResult<number>> {
  const client = getReadyClient();
  if (!client) return { status: 'unavailable' };

  try {
    const prefix = `DSP-${year}-`;
    const { data, error } = await client
      .from('dark_store_plans')
      .select('planning_id')
      .like('planning_id', `${prefix}%`);

    if (error) {
      if (isMissingTableError(error)) {
        markTablesMissing(error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }
    markTablesAvailable();
    let maxSeq = 0;
    for (const row of data || []) {
      const pid = String((row as { planning_id?: string }).planning_id || '');
      const num = parseInt(pid.slice(prefix.length), 10);
      if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
    }
    return { status: 'ok', data: maxSeq + 1 };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Sequence read failed.' };
  }
}

export async function repoSavePlan(plan: DarkStorePlan, options?: { syncChildren?: boolean }): Promise<RepoResult<DarkStorePlan>> {
  const client = getReadyClient();
  if (!client) return { status: 'unavailable' };

  try {
    const nowIso = new Date().toISOString();
    let row = mapDomainPlanToRow(plan, true);
    let { error: planErr } = await client.from('dark_store_plans').upsert(row, { onConflict: 'id' });

    if (planErr && isMissingTableError(planErr)) {
      markTablesMissing(planErr);
      return { status: 'unavailable' };
    }

    // If converted_branch_id FK fails because the outlet lives outside public.branches (e.g. Firestore-only outlet),
    // preserve the link inside commercial_terms JSONB so conversion never crashes.
    if (planErr && planErr.code === '23503' && plan.convertedBranchId) {
      row = mapDomainPlanToRow(plan, false);
      const retry = await client.from('dark_store_plans').upsert(row, { onConflict: 'id' });
      planErr = retry.error;
    }

    if (planErr) {
      return { status: 'error', error: planErr.message, code: planErr.code };
    }

    markTablesAvailable();

    if (options?.syncChildren !== false) {
      const areaIds = new Set(plan.areaAllocations.map((a) => a.id));
      const assetIds = new Set(plan.fixedAssets.map((a) => a.id));
      const capexIds = new Set(plan.capexItems.map((c) => c.id));
      const payIds = new Set(plan.vendorPayments.map((v) => v.id));
      const invIds = new Set(plan.inventoryItems.map((i) => i.id));
      const mpIds = new Set(plan.manpowerPlans.map((m) => m.id));

      // 1. Upsert parents before dependents
      const areaRows = plan.areaAllocations.map((z) => ({
        id: z.id,
        plan_id: plan.id,
        category_code: String(z.categoryCode || '').slice(0, 64),
        category_label: String(z.categoryLabel || '').slice(0, 160),
        zone_group: ['storage', 'operational', 'temperature_controlled', 'support'].includes(z.zoneGroup)
          ? z.zoneGroup
          : 'operational',
        length_ft: Math.max(0, Number(z.lengthFt) || 0),
        width_ft: Math.max(0, Number(z.widthFt) || 0),
        area_sqft: Math.max(0, Number(z.areaSqft) || 0),
        area_sqm: Math.max(0, Number(z.areaSqm) || 0),
        capacity_notes: String(z.capacityNotes || '').slice(0, 200),
        related_asset_ids: Array.isArray(z.relatedAssetIds) ? z.relatedAssetIds.map(String) : [],
        notes: String(z.notes || ''),
        updated_at: nowIso,
      }));
      if (areaRows.length > 0) {
        const { error } = await client.from('dark_store_area_allocations').upsert(areaRows, { onConflict: 'id' });
        if (error) return { status: 'error', error: `Area allocation save failed: ${error.message}` };
      }

      const assetRows = plan.fixedAssets.map((a) => ({
        id: a.id,
        plan_id: plan.id,
        category_group: a.categoryGroup,
        asset_name: String(a.assetName || '').slice(0, 200),
        specification: String(a.specification || ''),
        unit_cost: Math.max(0, Number(a.unitCost) || 0),
        quantity: Math.max(1, Math.floor(Number(a.quantity) || 1)),
        gst_percent: clamp(Number(a.gstPercent) || 0, 0, 28),
        gst_input_credit_eligible: a.gstInputCreditEligible !== false,
        transport_cost: Math.max(0, Number(a.transportCost) || 0),
        installation_cost: Math.max(0, Number(a.installationCost) || 0),
        other_charges: Math.max(0, Number(a.otherCharges) || 0),
        ownership_party: safeParty(a.ownershipParty),
        funding_party: safeParty(a.fundingParty),
        company_funding_percent: clamp(Number(a.companyFundingPercent ?? 100), 0, 100),
        vendor_name: String(a.vendorName || '').slice(0, 160),
        useful_life_months: Math.max(1, Math.floor(Number(a.usefulLifeMonths) || 60)),
        area_allocation_id: a.areaAllocationId && areaIds.has(a.areaAllocationId) ? a.areaAllocationId : null,
        is_converted_to_register: Boolean(a.isConvertedToRegister),
        notes: String(a.notes || ''),
        updated_at: nowIso,
      }));
      if (assetRows.length > 0) {
        const { error } = await client.from('dark_store_fixed_assets').upsert(assetRows, { onConflict: 'id' });
        if (error) return { status: 'error', error: `Fixed asset save failed: ${error.message}` };
      }

      const capexRows = plan.capexItems.map((c) => ({
        id: c.id,
        plan_id: plan.id,
        category_code: String(c.categoryCode || '').slice(0, 64),
        category_label: String(c.categoryLabel || '').slice(0, 160),
        description: String(c.description || ''),
        classification: c.classification === 'opex' ? 'opex' : 'capex',
        is_refundable: Boolean(c.isRefundable),
        included_in_fixed_assets: Boolean(c.includedInFixedAssets),
        linked_fixed_asset_id: c.linkedFixedAssetId && assetIds.has(c.linkedFixedAssetId) ? c.linkedFixedAssetId : null,
        base_amount: Math.max(0, Number(c.baseAmount) || 0),
        gst_percent: clamp(Number(c.gstPercent) || 0, 0, 28),
        gst_input_credit_eligible: c.gstInputCreditEligible !== false,
        funding_party: safeParty(c.fundingParty),
        company_funding_percent: clamp(Number(c.companyFundingPercent ?? 100), 0, 100),
        vendor_name: String(c.vendorName || '').slice(0, 160),
        notes: String(c.notes || ''),
        updated_at: nowIso,
      }));
      if (capexRows.length > 0) {
        const { error } = await client.from('dark_store_capex_items').upsert(capexRows, { onConflict: 'id' });
        if (error) return { status: 'error', error: `CAPEX item save failed: ${error.message}` };
      }

      const payRows = plan.vendorPayments.map((v) => ({
        id: v.id,
        plan_id: plan.id,
        capex_item_id: v.capexItemId && capexIds.has(v.capexItemId) ? v.capexItemId : null,
        fixed_asset_id: v.fixedAssetId && assetIds.has(v.fixedAssetId) ? v.fixedAssetId : null,
        vendor_name: String(v.vendorName || 'Vendor').slice(0, 160),
        milestone_label: String(v.milestoneLabel || 'Milestone').slice(0, 160),
        advance_amount: Math.max(0, Number(v.advanceAmount) || 0),
        balance_amount: Math.max(0, Number(v.balanceAmount) || 0),
        due_date: toDateOnly(v.dueDate),
        payment_status: ['scheduled', 'advance_paid', 'paid', 'overdue', 'cancelled'].includes(v.paymentStatus)
          ? v.paymentStatus
          : 'scheduled',
        proof_reference: String(v.proofReference || '').slice(0, 240),
        notes: String(v.notes || ''),
        updated_at: nowIso,
      }));
      if (payRows.length > 0) {
        const { error } = await client.from('dark_store_vendor_payments').upsert(payRows, { onConflict: 'id' });
        if (error) return { status: 'error', error: `Vendor payment save failed: ${error.message}` };
      }

      const invRows = plan.inventoryItems.map((i) => ({
        id: i.id,
        plan_id: plan.id,
        product_id: i.productId ? String(i.productId).slice(0, 80) : null,
        sku: String(i.sku || '').slice(0, 80),
        product_name: String(i.productName || '').slice(0, 240),
        category: String(i.category || 'general').slice(0, 80),
        demand_source: [
          'manual',
          'historical_store',
          'comparable_store',
          'daily_order_estimate',
          'excel_upload',
          'ai_adjusted_forecast',
        ].includes(i.demandSource)
          ? i.demandSource
          : 'manual',
        avg_daily_demand: Math.max(0, Number(i.avgDailyDemand) || 0),
        lead_time_days: Math.max(0, Math.floor(Number(i.leadTimeDays) || 0)),
        min_stock_days: Math.max(0, Math.floor(Number(i.minStockDays) || 0)),
        safety_stock_days: Math.max(0, Math.floor(Number(i.safetyStockDays) || 0)),
        opening_stock_days: Math.max(0, Math.floor(Number(i.openingStockDays) || 0)),
        max_stock_days: Math.max(0, Math.floor(Number(i.maxStockDays) || 0)),
        moq: Math.max(1, Math.floor(Number(i.moq) || 1)),
        case_pack_size: Math.max(1, Math.floor(Number(i.casePackSize) || 1)),
        storage_class: ['ambient', 'chilled', 'frozen', 'high_value'].includes(i.storageClass)
          ? i.storageClass
          : 'ambient',
        unit_cost: Math.max(0, Number(i.unitCost) || 0),
        selling_price: Math.max(0, Number(i.sellingPrice) || 0),
        gst_percent: clamp(Number(i.gstPercent) || 0, 0, 28),
        gst_input_credit_eligible: i.gstInputCreditEligible !== false,
        funding_party: safeParty(i.fundingParty),
        company_funding_percent: clamp(Number(i.companyFundingPercent ?? 100), 0, 100),
        supplier_id: i.supplierId ? String(i.supplierId).slice(0, 80) : null,
        supplier_name: String(i.supplierName || '').slice(0, 160),
        shelf_life_days: i.shelfLifeDays && Number(i.shelfLifeDays) > 0 ? Math.floor(Number(i.shelfLifeDays)) : null,
        po_generated_id: i.poGeneratedId ? String(i.poGeneratedId).slice(0, 80) : null,
        updated_at: nowIso,
      }));
      const invSync = await syncTableDiff(client, 'dark_store_inventory_items', plan.id, invRows);
      if (!invSync.ok) return { status: 'error', error: invSync.error };

      const mpRows = plan.manpowerPlans.map((m) => ({
        id: m.id,
        plan_id: plan.id,
        role_code: String(m.roleCode || '').slice(0, 64),
        role_title: String(m.roleTitle || '').slice(0, 160),
        department: String(m.department || 'operations').slice(0, 64),
        shift_morning: Math.max(0, Math.floor(Number(m.shiftMorning) || 0)),
        shift_afternoon: Math.max(0, Math.floor(Number(m.shiftAfternoon) || 0)),
        shift_evening: Math.max(0, Math.floor(Number(m.shiftEvening) || 0)),
        shift_night: Math.max(0, Math.floor(Number(m.shiftNight) || 0)),
        shift_duration_hours: clamp(Number(m.shiftDurationHours) || 8, 0.5, 16),
        weekly_hours_per_staff: clamp(Number(m.weeklyHoursPerStaff) || 48, 1, 84),
        absenteeism_percent: clamp(Number(m.absenteeismPercent) || 0, 0, 50),
        sizing_mode: ['shift_hours', 'productivity_workload', 'max_of_both'].includes(m.sizingMode)
          ? m.sizingMode
          : 'max_of_both',
        orders_per_staff_per_shift: Math.max(0, Number(m.ordersPerStaffPerShift) || 0),
        peak_hour_multiplier: clamp(Number(m.peakHourMultiplier) || 1, 1, 5),
        manual_override_headcount:
          m.manualOverrideHeadcount !== null && m.manualOverrideHeadcount !== undefined
            ? Math.max(0, Math.floor(Number(m.manualOverrideHeadcount)))
            : null,
        override_reason: String(m.overrideReason || ''),
        monthly_base_salary: Math.max(0, Number(m.monthlyBaseSalary) || 0),
        statutory_percent: clamp(Number(m.statutoryPercent) || 0, 0, 50),
        monthly_overtime_budget: Math.max(0, Number(m.monthlyOvertimeBudget) || 0),
        monthly_incentive_budget: Math.max(0, Number(m.monthlyIncentiveBudget) || 0),
        is_outsourced: Boolean(m.isOutsourced),
        outsourced_agency_fee_percent: clamp(Number(m.outsourcedAgencyFeePercent) || 0, 0, 50),
        funding_party: safeParty(m.fundingParty),
        company_funding_percent: clamp(Number(m.companyFundingPercent ?? 100), 0, 100),
        updated_at: nowIso,
      }));
      const mpSync = await syncTableDiff(client, 'dark_store_manpower_plans', plan.id, mpRows);
      if (!mpSync.ok) return { status: 'error', error: mpSync.error };

      // 2. Delete removed rows in reverse FK order
      for (const [tbl, keep] of [
        ['dark_store_vendor_payments', payIds],
        ['dark_store_capex_items', capexIds],
        ['dark_store_fixed_assets', assetIds],
        ['dark_store_area_allocations', areaIds],
      ] as Array<[string, Set<string>]>) {
        const res = await deleteRemovedRowsOnly(client, tbl, plan.id, keep);
        if (!res.ok) return { status: 'error', error: res.error };
      }

      // Silence unused variable lint check
      void invIds;
      void mpIds;
    }

    return { status: 'ok', data: plan };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Database save failed.' };
  }
}

export async function repoDeletePlan(planId: string): Promise<RepoResult<string>> {
  const client = getReadyClient();
  if (!client) return { status: 'unavailable' };

  try {
    const { error } = await client.from('dark_store_plans').delete().eq('id', planId);
    if (error) {
      if (isMissingTableError(error)) {
        markTablesMissing(error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }
    markTablesAvailable();
    return { status: 'ok', data: planId };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Database delete failed.' };
  }
}

export async function repoAppendWorkflowHistory(entry: WorkflowHistoryEntry): Promise<RepoResult<WorkflowHistoryEntry>> {
  const client = getReadyClient();
  if (!client) return { status: 'unavailable' };

  try {
    const id = toSafeUuid(entry.id);
    const { error } = await client.from('dark_store_workflow_history').insert({
      id,
      plan_id: entry.planId,
      from_stage: entry.fromStage,
      to_stage: entry.toStage,
      department: String(entry.department || 'executive').slice(0, 64),
      responsible_person: String(entry.responsiblePerson || '').slice(0, 160),
      remarks: String(entry.remarks || ''),
      attachments: Array.isArray(entry.attachments) ? entry.attachments : [],
      actor_id: String(entry.actorId || '').slice(0, 120),
      actor_name: String(entry.actorName || '').slice(0, 160),
      actor_role: String(entry.actorRole || '').slice(0, 64),
      created_at: entry.createdAt || new Date().toISOString(),
    });
    if (error) {
      if (isMissingTableError(error)) {
        markTablesMissing(error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }
    markTablesAvailable();
    return { status: 'ok', data: { ...entry, id } };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Workflow log insert failed.' };
  }
}

export async function repoAppendAuditLog(entry: DarkStoreAuditEntry): Promise<RepoResult<void>> {
  const client = getReadyClient();
  if (!client) return { status: 'unavailable' };

  try {
    const { error } = await client.from('dark_store_audit_logs').insert({
      id: toSafeUuid(entry.id),
      plan_id: entry.planId || null,
      planning_id: entry.planningId || null,
      action: String(entry.action || '').slice(0, 80),
      actor_id: String(entry.actorId || '').slice(0, 120),
      actor_name: String(entry.actorName || '').slice(0, 160),
      actor_role: String(entry.actorRole || '').slice(0, 64),
      details: entry.details || {},
      created_at: entry.createdAt || new Date().toISOString(),
    });
    if (error) {
      if (isMissingTableError(error)) {
        markTablesMissing(error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }
    markTablesAvailable();
    return { status: 'ok', data: undefined };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Audit log insert failed.' };
  }
}

export async function repoListAuditLogs(planId?: string, limit = 150): Promise<RepoResult<DarkStoreAuditEntry[]>> {
  const client = getReadyClient();
  if (!client) return { status: 'unavailable' };

  try {
    let query = client
      .from('dark_store_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(Math.min(500, Math.max(1, limit)));

    if (planId) {
      query = query.eq('plan_id', planId);
    }

    const { data, error } = await query;
    if (error) {
      if (isMissingTableError(error)) {
        markTablesMissing(error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }
    markTablesAvailable();
    return { status: 'ok', data: ((data as Record<string, unknown>[]) || []).map(mapAuditRow) };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Audit log read failed.' };
  }
}

export async function repoListAreaTemplates(): Promise<RepoResult<StoreAreaTemplate[]>> {
  const client = getReadyClient();
  if (!client) return { status: 'unavailable' };

  try {
    const { data, error } = await client
      .from('dark_store_area_templates')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      if (isMissingTableError(error)) {
        markTablesMissing(error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }
    markTablesAvailable();
    const templates: StoreAreaTemplate[] = ((data as Record<string, unknown>[]) || []).map((row) => ({
      id: String(row.id),
      name: String(row.name || ''),
      description: String(row.description || ''),
      storeCategory: String(row.store_category || 'electronics_superstore'),
      recommendedUsableSqft: Number(row.recommended_usable_sqft) || 1000,
      zones: Array.isArray(row.zones) ? (row.zones as StoreAreaTemplate['zones']) : [],
      createdBy: String(row.created_by || ''),
      createdAt: String(row.created_at || new Date().toISOString()),
    }));
    return { status: 'ok', data: templates };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Template read failed.' };
  }
}

export async function repoSaveAreaTemplate(template: StoreAreaTemplate): Promise<RepoResult<StoreAreaTemplate>> {
  const client = getReadyClient();
  if (!client) return { status: 'unavailable' };

  try {
    const { error } = await client.from('dark_store_area_templates').upsert(
      {
        id: template.id,
        name: String(template.name || '').slice(0, 160),
        description: String(template.description || ''),
        store_category: String(template.storeCategory || 'electronics_superstore').slice(0, 64),
        recommended_usable_sqft: Math.max(1, Number(template.recommendedUsableSqft) || 1000),
        zones: Array.isArray(template.zones) ? template.zones : [],
        created_by: String(template.createdBy || 'Admin').slice(0, 120),
        created_at: template.createdAt || new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    if (error) {
      if (isMissingTableError(error)) {
        markTablesMissing(error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }
    markTablesAvailable();
    return { status: 'ok', data: template };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Template save failed.' };
  }
}

export async function repoListLiveAssetRegister(branchId?: string): Promise<RepoResult<LiveBranchFixedAsset[]>> {
  const client = getReadyClient();
  if (!client) return { status: 'unavailable' };

  try {
    let query = client.from('branch_fixed_assets').select('*').order('created_at', { ascending: false });
    if (branchId && branchId !== 'all') {
      query = query.eq('branch_id', branchId);
    }
    const { data, error } = await query;
    if (error) {
      if (isMissingTableError(error)) {
        markTablesMissing(error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }
    markTablesAvailable();
    const assets: LiveBranchFixedAsset[] = ((data as Record<string, unknown>[]) || []).map((row) => ({
      id: String(row.id),
      assetTag: String(row.asset_tag || ''),
      branchId: String(row.branch_id || ''),
      branchName: String(row.branch_id || ''),
      sourcePlanId: row.source_plan_id ? String(row.source_plan_id) : '',
      sourcePlanAssetId: row.source_plan_asset_id ? String(row.source_plan_asset_id) : '',
      categoryGroup: String(row.category_group || 'operational_equipment') as FixedAssetCategoryGroup,
      assetName: String(row.asset_name || ''),
      specification: String(row.specification || ''),
      quantity: Math.max(1, Number(row.quantity) || 1),
      capitalizedCost: Number(row.capitalized_cost) || 0,
      recoverableGstItc: Number(row.recoverable_gst_itc) || 0,
      ownershipParty: safeParty(row.ownership_party),
      fundingParty: safeParty(row.funding_party),
      vendorName: String(row.vendor_name || ''),
      usefulLifeMonths: Math.max(1, Number(row.useful_life_months) || 60),
      commissionDate: toDateOnly(row.commission_date ? String(row.commission_date) : null),
      status: (['active', 'maintenance', 'retired', 'transferred'].includes(String(row.status))
        ? row.status
        : 'active') as LiveBranchFixedAsset['status'],
      createdBy: String(row.created_by || ''),
      createdAt: String(row.created_at || new Date().toISOString()),
    }));
    return { status: 'ok', data: assets };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Asset register read failed.' };
  }
}

export async function repoGetNextAssetTagSequence(): Promise<RepoResult<number>> {
  const client = getReadyClient();
  if (!client) return { status: 'unavailable' };

  try {
    const { data, error } = await client.from('branch_fixed_assets').select('asset_tag');
    if (error) {
      if (isMissingTableError(error)) {
        markTablesMissing(error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }
    markTablesAvailable();
    let maxSeq = 0;
    for (const row of data || []) {
      const tag = String((row as { asset_tag?: string }).asset_tag || '');
      const parts = tag.split('-');
      const num = parseInt(parts[parts.length - 1] || '', 10);
      if (Number.isFinite(num) && num > maxSeq) maxSeq = num;
    }
    return { status: 'ok', data: maxSeq + 1 };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Asset tag sequence read failed.' };
  }
}

export async function repoInsertLiveAssets(assets: LiveBranchFixedAsset[]): Promise<RepoResult<LiveBranchFixedAsset[]>> {
  const client = getReadyClient();
  if (!client) return { status: 'unavailable' };
  if (assets.length === 0) return { status: 'ok', data: [] };

  try {
    const rows = assets.map((a) => ({
      id: a.id,
      asset_tag: String(a.assetTag).slice(0, 60),
      branch_id: String(a.branchId).slice(0, 64),
      source_plan_id: a.sourcePlanId || null,
      source_plan_asset_id: a.sourcePlanAssetId || null,
      category_group: a.categoryGroup,
      asset_name: String(a.assetName || '').slice(0, 200),
      specification: String(a.specification || ''),
      quantity: Math.max(1, Math.floor(Number(a.quantity) || 1)),
      capitalized_cost: Math.max(0, Number(a.capitalizedCost) || 0),
      recoverable_gst_itc: Math.max(0, Number(a.recoverableGstItc) || 0),
      ownership_party: safeParty(a.ownershipParty),
      funding_party: safeParty(a.fundingParty),
      vendor_name: String(a.vendorName || '').slice(0, 160),
      useful_life_months: Math.max(1, Math.floor(Number(a.usefulLifeMonths) || 60)),
      commission_date: toDateOnly(a.commissionDate),
      status: ['active', 'maintenance', 'retired', 'transferred'].includes(a.status) ? a.status : 'active',
      created_by: String(a.createdBy || 'Admin').slice(0, 120),
      created_at: a.createdAt || new Date().toISOString(),
    }));
    const { error } = await client
      .from('branch_fixed_assets')
      .upsert(rows, { onConflict: 'source_plan_asset_id', ignoreDuplicates: true });
    if (error) {
      if (isMissingTableError(error)) {
        markTablesMissing(error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }
    markTablesAvailable();
    return { status: 'ok', data: assets };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Asset register save failed.' };
  }
}
