// ============================================================================
// DARK STORE EXPANSION, INVESTMENT & FRANCHISE PLANNING — BACKEND SERVICE
// Authoritative validation, persistence, workflow gating, live conversion, audit
// Zero hardcoded sample financial plans in production
// ============================================================================

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AreaAllocationItem,
  DarkStoreAuditEntry,
  DarkStoreBusinessModelType,
  DarkStorePlan,
  FixedAssetPlanItem,
  InventoryPlanItem,
  LiveBranchFixedAsset,
  ManpowerPlanItem,
  OneTimeInvestmentItem,
  StoreAreaTemplate,
  VendorPaymentScheduleItem,
  WorkflowAttachmentRef,
  WorkflowHistoryEntry,
  WorkflowStageId,
} from '../types/darkStoreExpansion.ts';
import {
  APPROVED_LAUNCH_STAGES,
  WORKFLOW_STAGES,
  createDefaultResponsibilityMatrix,
} from '../types/darkStoreExpansion.ts';
import {
  calculateAreaSummary,
  calculateFixedAssetLine,
  calculateMasterPlan,
  compareBusinessModelsForPlan,
  round2,
  sqftToSqm,
} from '../utils/darkStoreMath.ts';

import { getRuntimeDataDir } from './runtimePaths.ts';

export interface ExpansionActor {
  id: string;
  name: string;
  role: string;
}

interface DarkStorePersistenceState {
  sequenceCounter: number;
  assetTagCounter: number;
  plans: DarkStorePlan[];
  areaTemplates: StoreAreaTemplate[];
  liveAssetRegister: LiveBranchFixedAsset[];
  auditLogs: DarkStoreAuditEntry[];
}

const DATA_DIR = getRuntimeDataDir();
const STATE_FILE = path.join(DATA_DIR, 'dark-store-expansion-state.json');

function isIsolatedTestMode(): boolean {
  return process.env.DARK_STORE_TEST_ISOLATED === '1' || process.env.RBAC_TEST_MODE === '1';
}

const VALID_STAGE_IDS = new Set<string>(WORKFLOW_STAGES.map((s) => s.id));

class DarkStoreExpansionService {
  private state: DarkStorePersistenceState;

  constructor() {
    this.state = this.loadState();
  }

  private createEmptyState(): DarkStorePersistenceState {
    return {
      sequenceCounter: 0,
      assetTagCounter: 0,
      plans: [],
      areaTemplates: [],
      liveAssetRegister: [],
      auditLogs: [],
    };
  }

  private loadState(): DarkStorePersistenceState {
    if (isIsolatedTestMode()) {
      return this.createEmptyState();
    }
    try {
      if (fs.existsSync(STATE_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
        return {
          sequenceCounter: Number(parsed?.sequenceCounter) || 0,
          assetTagCounter: Number(parsed?.assetTagCounter) || 0,
          plans: Array.isArray(parsed?.plans) ? parsed.plans : [],
          areaTemplates: Array.isArray(parsed?.areaTemplates) ? parsed.areaTemplates : [],
          liveAssetRegister: Array.isArray(parsed?.liveAssetRegister) ? parsed.liveAssetRegister : [],
          auditLogs: Array.isArray(parsed?.auditLogs) ? parsed.auditLogs : [],
        };
      }
    } catch {
      // Fallback to clean empty state
    }
    return this.createEmptyState();
  }

  private persist(): void {
    if (isIsolatedTestMode()) return;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(STATE_FILE, JSON.stringify(this.state, null, 2), 'utf8');
    } catch {
      // Non-fatal in read-only environments
    }
  }

  private appendAudit(
    actor: ExpansionActor,
    action: string,
    details: Record<string, unknown>,
    plan?: Pick<DarkStorePlan, 'id' | 'planningId'>
  ): void {
    this.state.auditLogs.unshift({
      id: `dsaud_${crypto.randomUUID()}`,
      planId: plan?.id,
      planningId: plan?.planningId,
      action,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      details,
      createdAt: new Date().toISOString(),
    });
    if (this.state.auditLogs.length > 2000) {
      this.state.auditLogs = this.state.auditLogs.slice(0, 2000);
    }
  }

  public canViewInternalFinancials(role: string): boolean {
    return ['super_admin', 'finance_admin', 'finance_manager', 'business_expansion_manager'].includes(role);
  }

  private generatePlanningId(): string {
    this.state.sequenceCounter += 1;
    const year = new Date().getFullYear();
    return `DSP-${year}-${String(this.state.sequenceCounter).padStart(4, '0')}`;
  }

  private generateAssetTag(storeCode: string): string {
    this.state.assetTagCounter += 1;
    const clean = (storeCode || 'DS').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8);
    return `FA-${clean}-${String(this.state.assetTagCounter).padStart(5, '0')}`;
  }

  // ==========================================================================
  // PORTFOLIO & DASHBOARD QUERIES (MODULE 9)
  // ==========================================================================

  public listPlans(filters?: {
    city?: string;
    state?: string;
    model?: string;
    status?: string;
    minArea?: number;
    maxArea?: number;
    minInvestment?: number;
    maxInvestment?: number;
    openingFrom?: string;
    openingTo?: string;
    search?: string;
  }) {
    const items = this.state.plans.map((plan) => {
      const calc = calculateMasterPlan(plan);
      return {
        plan,
        summary: {
          allocatedAreaSqft: calc.area.allocatedAreaSqft,
          usableAreaSqft: calc.area.usableAreaSqft,
          utilizationPercent: calc.area.utilizationPercent,
          fixedAssetsCash: calc.fixedAssets.totalCashOutflow,
          capexCash: calc.capex.totalNetOneTimeCashOutflow,
          openingInventoryCash: calc.inventory.totalOpeningStockCashOutflow,
          workingCapital: calc.workingCapital.recommendedWorkingCapital,
          totalLaunchCapital: calc.financials.totalLaunchCapital,
          companyLaunchCapital: calc.financials.companyTotalLaunchCapital,
          franchiseeLaunchCapital: calc.financials.franchiseeTotalLaunchCapital,
          monthlyManpowerCost: calc.manpower.totalMonthlyManpowerCost,
          totalHeadcount: calc.manpower.totalHeadcount,
          monthlyOperatingProfit: calc.financials.monthlyAccountingOperatingProfit,
          monthlyOperatingCashFlow: calc.financials.monthlyOperatingCashFlow,
          paybackMonthsNetCash: calc.financials.paybackMonthsNetCash,
          breakEvenMonthlySales: calc.financials.breakEvenMonthlySales,
          investmentPerSqft: calc.financials.investmentPerSqft,
        },
      };
    });

    const filtered = items.filter(({ plan, summary }) => {
      if (filters?.city && filters.city !== 'all' && plan.city.toLowerCase() !== filters.city.toLowerCase()) return false;
      if (filters?.state && filters.state !== 'all' && plan.state.toLowerCase() !== filters.state.toLowerCase()) return false;
      if (filters?.model && filters.model !== 'all' && plan.businessModelType !== filters.model) return false;
      if (filters?.status && filters.status !== 'all' && plan.workflowStage !== filters.status) return false;
      if (filters?.minArea && plan.proposedUsableAreaSqft < filters.minArea) return false;
      if (filters?.maxArea && plan.proposedUsableAreaSqft > filters.maxArea) return false;
      if (filters?.minInvestment && summary.totalLaunchCapital < filters.minInvestment) return false;
      if (filters?.maxInvestment && summary.totalLaunchCapital > filters.maxInvestment) return false;
      if (filters?.openingFrom && plan.proposedOpeningDate < filters.openingFrom) return false;
      if (filters?.openingTo && plan.proposedOpeningDate > filters.openingTo) return false;
      if (filters?.search) {
        const q = filters.search.trim().toLowerCase();
        const hay = `${plan.planningId} ${plan.proposedStoreName} ${plan.storeCode} ${plan.city} ${plan.state} ${plan.pincode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const totalPlans = filtered.length;
    const totalPlannedInvestment = round2(filtered.reduce((a, b) => a + b.summary.totalLaunchCapital, 0));
    const totalCompanyInvestment = round2(filtered.reduce((a, b) => a + b.summary.companyLaunchCapital, 0));
    const totalFranchiseeInvestment = round2(filtered.reduce((a, b) => a + b.summary.franchiseeLaunchCapital, 0));
    const totalFixedAssets = round2(filtered.reduce((a, b) => a + b.summary.fixedAssetsCash, 0));
    const totalOpeningInventory = round2(filtered.reduce((a, b) => a + b.summary.openingInventoryCash, 0));
    const totalWorkingCapital = round2(filtered.reduce((a, b) => a + b.summary.workingCapital, 0));
    const totalMonthlyManpower = round2(filtered.reduce((a, b) => a + b.summary.monthlyManpowerCost, 0));
    const totalPlannedSqft = round2(filtered.reduce((a, b) => a + b.plan.proposedUsableAreaSqft, 0));
    const avgInvestmentPerStore = totalPlans > 0 ? round2(totalPlannedInvestment / totalPlans) : 0;
    const avgInvestmentPerSqft = totalPlannedSqft > 0 ? round2(totalPlannedInvestment / totalPlannedSqft) : 0;
    const approvedCount = filtered.filter((x) => APPROVED_LAUNCH_STAGES.includes(x.plan.workflowStage)).length;
    const liveCount = filtered.filter((x) => x.plan.workflowStage === 'live').length;
    const pendingReviewCount = filtered.filter(
      (x) => !APPROVED_LAUNCH_STAGES.includes(x.plan.workflowStage) && x.plan.workflowStage !== 'rejected'
    ).length;

    return {
      kpis: {
        totalPlans,
        approvedCount,
        liveCount,
        pendingReviewCount,
        totalPlannedInvestment,
        totalCompanyInvestment,
        totalFranchiseeInvestment,
        totalFixedAssets,
        totalOpeningInventory,
        totalWorkingCapital,
        totalMonthlyManpower,
        avgInvestmentPerStore,
        avgInvestmentPerSqft,
        totalPlannedSqft,
      },
      items: filtered,
    };
  }

  public getPlanDetail(planId: string) {
    const plan = this.state.plans.find((p) => p.id === planId);
    if (!plan) return null;
    const calculation = calculateMasterPlan(plan);
    const modelComparison = compareBusinessModelsForPlan(plan);
    return { plan, calculation, modelComparison };
  }

  // ==========================================================================
  // MODULE 1: CREATE / UPDATE / DELETE STORE PLAN
  // ==========================================================================

  public createPlan(
    input: Partial<DarkStorePlan> & {
      proposedStoreName: string;
      city: string;
      state: string;
      pincode: string;
      proposedTotalAreaSqft: number;
    },
    actor: ExpansionActor
  ): { ok: true; plan: DarkStorePlan } | { ok: false; status: number; error: string } {
    const name = String(input.proposedStoreName || '').trim();
    if (name.length < 3) {
      return { ok: false, status: 400, error: 'Proposed store name must be at least 3 characters.' };
    }
    const totalSqft = round2(Number(input.proposedTotalAreaSqft) || 0);
    if (totalSqft <= 0) {
      return { ok: false, status: 400, error: 'Proposed total store area (sq.ft) must be greater than zero.' };
    }
    const usableSqft = round2(Number(input.proposedUsableAreaSqft) || totalSqft);
    if (usableSqft <= 0 || usableSqft > totalSqft) {
      return { ok: false, status: 400, error: 'Proposed usable area must be > 0 and cannot exceed total store area.' };
    }

    const model: DarkStoreBusinessModelType = (['COCO', 'FOFO', 'FOCO', 'CUSTOM'].includes(
      String(input.businessModelType)
    )
      ? input.businessModelType
      : 'COCO') as DarkStoreBusinessModelType;

    const planningId = this.generatePlanningId();
    const dailyOrders = Math.max(0, Math.floor(Number(input.expectedDailyOrders) || 0));
    const monthlyOrders = Math.max(0, Math.floor(Number(input.expectedMonthlyOrders) || dailyOrders * 30));
    const aov = round2(Math.max(0, Number(input.expectedAov) || 0));
    const monthlySales = round2(Number(input.expectedMonthlySales) || monthlyOrders * aov);
    const now = new Date().toISOString();

    const defaultMatrix = createDefaultResponsibilityMatrix(model);
    const mergedMatrix = {
      ...defaultMatrix,
      ...(input.responsibilityMatrix || {}),
    };

    const plan: DarkStorePlan = {
      id: `dsplan_${crypto.randomUUID()}`,
      planningId,
      versionNumber: 1,
      proposedStoreName: name,
      storeCode:
        String(input.storeCode || '').trim() ||
        `DS-${String(input.city || 'IND').slice(0, 3).toUpperCase()}-${String(this.state.sequenceCounter).padStart(3, '0')}`,
      city: String(input.city || '').trim(),
      state: String(input.state || '').trim(),
      district: String(input.district || '').trim(),
      pincode: String(input.pincode || '').trim(),
      completeAddress: String(input.completeAddress || '').trim(),
      latitude: input.latitude !== undefined && input.latitude !== null ? Number(input.latitude) : null,
      longitude: input.longitude !== undefined && input.longitude !== null ? Number(input.longitude) : null,
      storeManagerName: String(input.storeManagerName || '').trim(),
      proposedOpeningDate: String(input.proposedOpeningDate || new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10)),
      storeCategory: String(input.storeCategory || 'electronics_superstore'),
      operatingHoursOpen: String(input.operatingHoursOpen || '07:00'),
      operatingHoursClose: String(input.operatingHoursClose || '23:00'),
      operatingHoursPerDay: Math.max(1, Math.min(24, Number(input.operatingHoursPerDay) || 16)),
      operatingDaysPerWeek: Math.max(1, Math.min(7, Math.floor(Number(input.operatingDaysPerWeek) || 7))),
      numberOfShifts: Math.max(1, Math.min(4, Math.floor(Number(input.numberOfShifts) || 2))),
      deliveryServiceRadiusKm: Math.max(0.5, Number(input.deliveryServiceRadiusKm) || 5),
      expectedDailyOrders: dailyOrders,
      expectedMonthlyOrders: monthlyOrders,
      expectedAov: aov,
      expectedMonthlySales: monthlySales,
      proposedTotalAreaSqft: totalSqft,
      proposedUsableAreaSqft: usableSqft,
      businessModelType: model,
      customModelLabel: input.customModelLabel ? String(input.customModelLabel).trim() : '',
      responsibilityMatrix: mergedMatrix,
      areaAllocations: [],
      fixedAssets: [],
      capexItems: [],
      vendorPayments: [],
      inventoryItems: [],
      manpowerPlans: [],
      workingCapitalConfig: {
        horizonDays: 30,
        customerReceivableDays: 0,
        supplierCreditDays: 0,
        replenishmentBufferDays: 0,
        emergencyBufferPercent: 10,
        fundingParty: mergedMatrix.dailyOperationsResponsibility,
        companyFundingPercent:
          mergedMatrix.dailyOperationsResponsibility === 'company'
            ? 100
            : mergedMatrix.dailyOperationsResponsibility === 'franchisee'
              ? 0
              : 50,
        ...(input.workingCapitalConfig || {}),
      },
      operatingAssumptions: {
        grossMarginPercent: 0,
        monthlyRent: 0,
        monthlyUtilities: 0,
        monthlyMarketing: 0,
        monthlyMaintenance: 0,
        monthlyTechSoftware: 0,
        monthlyOtherOpex: 0,
        variableDeliveryCostPerOrder: 0,
        variablePackagingCostPerOrder: 0,
        paymentGatewayFeePercent: 0,
        gstItcMonthlyOffsetLimitPercent: 100,
        rentFundingParty: mergedMatrix.leaseResponsibility,
        utilitiesFundingParty: mergedMatrix.utilitiesResponsibility,
        marketingFundingParty: mergedMatrix.marketingResponsibility,
        maintenanceFundingParty: mergedMatrix.maintenanceResponsibility,
        techFundingParty: mergedMatrix.technologyResponsibility,
        otherOpexFundingParty: mergedMatrix.dailyOperationsResponsibility,
        ...(input.operatingAssumptions || {}),
      },
      workflowStage: 'draft',
      isLocked: false,
      lockedAt: null,
      approvedBy: null,
      approvedAt: null,
      convertedBranchId: null,
      convertedBranchCode: null,
      convertedAt: null,
      workflowHistory: [
        {
          id: `wf_${crypto.randomUUID()}`,
          planId: '',
          fromStage: 'draft',
          toStage: 'draft',
          department: 'Expansion',
          responsiblePerson: actor.name,
          remarks: 'Initial dark store expansion plan created.',
          attachments: [],
          actorId: actor.id,
          actorName: actor.name,
          actorRole: actor.role,
          createdAt: now,
        },
      ],
      createdById: actor.id,
      createdByName: actor.name,
      updatedById: actor.id,
      updatedByName: actor.name,
      createdAt: now,
      updatedAt: now,
    };
    plan.workflowHistory[0].planId = plan.id;

    this.state.plans.unshift(plan);
    this.appendAudit(actor, 'plan_created', { storeName: plan.proposedStoreName, model: plan.businessModelType }, plan);
    this.persist();
    return { ok: true, plan };
  }

  private assertEditable(plan: DarkStorePlan): { ok: true } | { ok: false; status: number; error: string } {
    if (plan.isLocked || APPROVED_LAUNCH_STAGES.includes(plan.workflowStage)) {
      return {
        ok: false,
        status: 409,
        error: `Plan "${plan.planningId}" is in "${plan.workflowStage}" stage and locked against direct edits. Create a new revision or revert stage via workflow first.`,
      };
    }
    return { ok: true };
  }

  public updatePlan(
    planId: string,
    patch: Partial<DarkStorePlan>,
    actor: ExpansionActor
  ): { ok: true; plan: DarkStorePlan } | { ok: false; status: number; error: string } {
    const plan = this.state.plans.find((p) => p.id === planId);
    if (!plan) return { ok: false, status: 404, error: 'Dark store plan not found.' };

    const editable = this.assertEditable(plan);
    if (!editable.ok) return editable;

    // Validate area invariants before saving
    const nextTotalArea =
      patch.proposedTotalAreaSqft !== undefined ? round2(Number(patch.proposedTotalAreaSqft)) : plan.proposedTotalAreaSqft;
    const nextUsableArea =
      patch.proposedUsableAreaSqft !== undefined ? round2(Number(patch.proposedUsableAreaSqft)) : plan.proposedUsableAreaSqft;
    if (nextTotalArea <= 0 || nextUsableArea <= 0 || nextUsableArea > nextTotalArea) {
      return { ok: false, status: 400, error: 'Usable area must be positive and cannot exceed total store area.' };
    }

    const nextAreas: AreaAllocationItem[] = Array.isArray(patch.areaAllocations)
      ? patch.areaAllocations.map((z) => {
          const areaSqft =
            z.areaSqft > 0 ? round2(Number(z.areaSqft)) : round2(Math.max(0, Number(z.lengthFt) || 0) * Math.max(0, Number(z.widthFt) || 0));
          return {
            ...z,
            id: z.id || `area_${crypto.randomUUID()}`,
            lengthFt: round2(Math.max(0, Number(z.lengthFt) || 0)),
            widthFt: round2(Math.max(0, Number(z.widthFt) || 0)),
            areaSqft,
            areaSqm: sqftToSqm(areaSqft),
            relatedAssetIds: Array.isArray(z.relatedAssetIds) ? z.relatedAssetIds : [],
          };
        })
      : plan.areaAllocations;

    const areaCheck = calculateAreaSummary(nextTotalArea, nextUsableArea, nextAreas);
    if (areaCheck.isOverAllocated) {
      return {
        ok: false,
        status: 400,
        error: `Area over-allocation blocked: allocated ${areaCheck.allocatedAreaSqft} sq.ft exceeds usable area of ${areaCheck.usableAreaSqft} sq.ft by ${areaCheck.overAllocatedBySqft} sq.ft.`,
      };
    }

    // Validate manpower manual overrides require a documented reason
    const nextManpower: ManpowerPlanItem[] = Array.isArray(patch.manpowerPlans)
      ? patch.manpowerPlans
      : plan.manpowerPlans;
    for (const m of nextManpower) {
      if (
        m.manualOverrideHeadcount !== null &&
        m.manualOverrideHeadcount !== undefined &&
        !String(m.overrideReason || '').trim()
      ) {
        return {
          ok: false,
          status: 400,
          error: `Manual headcount override for "${m.roleTitle}" requires a documented override reason.`,
        };
      }
    }

    // Apply validated updates (preserve immutable identity & workflow fields)
    const updated: DarkStorePlan = {
      ...plan,
      proposedStoreName: patch.proposedStoreName !== undefined ? String(patch.proposedStoreName).trim() : plan.proposedStoreName,
      storeCode: patch.storeCode !== undefined ? String(patch.storeCode).trim() : plan.storeCode,
      city: patch.city !== undefined ? String(patch.city).trim() : plan.city,
      state: patch.state !== undefined ? String(patch.state).trim() : plan.state,
      district: patch.district !== undefined ? String(patch.district).trim() : plan.district,
      pincode: patch.pincode !== undefined ? String(patch.pincode).trim() : plan.pincode,
      completeAddress: patch.completeAddress !== undefined ? String(patch.completeAddress).trim() : plan.completeAddress,
      latitude: patch.latitude !== undefined ? (patch.latitude === null ? null : Number(patch.latitude)) : plan.latitude,
      longitude: patch.longitude !== undefined ? (patch.longitude === null ? null : Number(patch.longitude)) : plan.longitude,
      storeManagerName: patch.storeManagerName !== undefined ? String(patch.storeManagerName).trim() : plan.storeManagerName,
      proposedOpeningDate: patch.proposedOpeningDate !== undefined ? String(patch.proposedOpeningDate) : plan.proposedOpeningDate,
      storeCategory: patch.storeCategory !== undefined ? String(patch.storeCategory) : plan.storeCategory,
      operatingHoursOpen: patch.operatingHoursOpen !== undefined ? String(patch.operatingHoursOpen) : plan.operatingHoursOpen,
      operatingHoursClose: patch.operatingHoursClose !== undefined ? String(patch.operatingHoursClose) : plan.operatingHoursClose,
      operatingHoursPerDay: patch.operatingHoursPerDay !== undefined ? Math.max(1, Math.min(24, Number(patch.operatingHoursPerDay))) : plan.operatingHoursPerDay,
      operatingDaysPerWeek: patch.operatingDaysPerWeek !== undefined ? Math.max(1, Math.min(7, Math.floor(Number(patch.operatingDaysPerWeek)))) : plan.operatingDaysPerWeek,
      numberOfShifts: patch.numberOfShifts !== undefined ? Math.max(1, Math.min(4, Math.floor(Number(patch.numberOfShifts)))) : plan.numberOfShifts,
      deliveryServiceRadiusKm: patch.deliveryServiceRadiusKm !== undefined ? Math.max(0.5, Number(patch.deliveryServiceRadiusKm)) : plan.deliveryServiceRadiusKm,
      expectedDailyOrders: patch.expectedDailyOrders !== undefined ? Math.max(0, Math.floor(Number(patch.expectedDailyOrders))) : plan.expectedDailyOrders,
      expectedMonthlyOrders: patch.expectedMonthlyOrders !== undefined ? Math.max(0, Math.floor(Number(patch.expectedMonthlyOrders))) : plan.expectedMonthlyOrders,
      expectedAov: patch.expectedAov !== undefined ? round2(Math.max(0, Number(patch.expectedAov))) : plan.expectedAov,
      expectedMonthlySales: patch.expectedMonthlySales !== undefined ? round2(Math.max(0, Number(patch.expectedMonthlySales))) : plan.expectedMonthlySales,
      proposedTotalAreaSqft: nextTotalArea,
      proposedUsableAreaSqft: nextUsableArea,
      businessModelType: patch.businessModelType !== undefined ? patch.businessModelType : plan.businessModelType,
      customModelLabel: patch.customModelLabel !== undefined ? String(patch.customModelLabel).trim() : plan.customModelLabel,
      responsibilityMatrix: patch.responsibilityMatrix ? { ...plan.responsibilityMatrix, ...patch.responsibilityMatrix } : plan.responsibilityMatrix,
      areaAllocations: nextAreas,
      fixedAssets: Array.isArray(patch.fixedAssets)
        ? patch.fixedAssets.map((a) => ({ ...a, id: a.id || `fa_${crypto.randomUUID()}` }))
        : plan.fixedAssets,
      capexItems: Array.isArray(patch.capexItems)
        ? patch.capexItems.map((c) => ({ ...c, id: c.id || `cap_${crypto.randomUUID()}` }))
        : plan.capexItems,
      vendorPayments: Array.isArray(patch.vendorPayments)
        ? patch.vendorPayments.map((v) => ({ ...v, id: v.id || `vpay_${crypto.randomUUID()}` }))
        : plan.vendorPayments,
      inventoryItems: Array.isArray(patch.inventoryItems)
        ? patch.inventoryItems.map((i) => ({ ...i, id: i.id || `inv_${crypto.randomUUID()}` }))
        : plan.inventoryItems,
      manpowerPlans: nextManpower.map((m) => ({ ...m, id: m.id || `mp_${crypto.randomUUID()}` })),
      workingCapitalConfig: patch.workingCapitalConfig
        ? { ...plan.workingCapitalConfig, ...patch.workingCapitalConfig }
        : plan.workingCapitalConfig,
      operatingAssumptions: patch.operatingAssumptions
        ? { ...plan.operatingAssumptions, ...patch.operatingAssumptions }
        : plan.operatingAssumptions,
      updatedById: actor.id,
      updatedByName: actor.name,
      updatedAt: new Date().toISOString(),
    };

    const idx = this.state.plans.findIndex((p) => p.id === planId);
    this.state.plans[idx] = updated;
    this.appendAudit(actor, 'plan_updated', { updatedFields: Object.keys(patch) }, updated);
    this.persist();
    return { ok: true, plan: updated };
  }

  public deletePlan(
    planId: string,
    actor: ExpansionActor
  ): { ok: true; deletedId: string } | { ok: false; status: number; error: string } {
    const idx = this.state.plans.findIndex((p) => p.id === planId);
    if (idx < 0) return { ok: false, status: 404, error: 'Dark store plan not found.' };
    const plan = this.state.plans[idx];
    const editable = this.assertEditable(plan);
    if (!editable.ok) {
      return {
        ok: false,
        status: 409,
        error: `Cannot delete approved or live store plan "${plan.planningId}".`,
      };
    }
    this.state.plans.splice(idx, 1);
    this.appendAudit(actor, 'plan_deleted', { storeName: plan.proposedStoreName }, plan);
    this.persist();
    return { ok: true, deletedId: planId };
  }

  // Copy fixed assets or inventory from another plan (Modules 3 & 5)
  public copySectionFromPlan(
    targetPlanId: string,
    sourcePlanId: string,
    section: 'fixedAssets' | 'inventoryItems' | 'areaAllocations' | 'manpowerPlans',
    actor: ExpansionActor
  ): { ok: true; plan: DarkStorePlan; copiedCount: number } | { ok: false; status: number; error: string } {
    const target = this.state.plans.find((p) => p.id === targetPlanId);
    const source = this.state.plans.find((p) => p.id === sourcePlanId);
    if (!target || !source) return { ok: false, status: 404, error: 'Source or target dark store plan not found.' };
    const editable = this.assertEditable(target);
    if (!editable.ok) return editable;

    let copiedCount = 0;
    if (section === 'fixedAssets') {
      const clones: FixedAssetPlanItem[] = source.fixedAssets.map((a) => ({
        ...a,
        id: `fa_${crypto.randomUUID()}`,
        isConvertedToRegister: false,
      }));
      target.fixedAssets = [...target.fixedAssets, ...clones];
      copiedCount = clones.length;
    } else if (section === 'inventoryItems') {
      const clones: InventoryPlanItem[] = source.inventoryItems.map((i) => ({
        ...i,
        id: `inv_${crypto.randomUUID()}`,
        poGeneratedId: undefined,
      }));
      target.inventoryItems = [...target.inventoryItems, ...clones];
      copiedCount = clones.length;
    } else if (section === 'manpowerPlans') {
      const clones: ManpowerPlanItem[] = source.manpowerPlans.map((m) => ({
        ...m,
        id: `mp_${crypto.randomUUID()}`,
      }));
      target.manpowerPlans = [...target.manpowerPlans, ...clones];
      copiedCount = clones.length;
    } else if (section === 'areaAllocations') {
      const clones: AreaAllocationItem[] = source.areaAllocations.map((z) => ({
        ...z,
        id: `area_${crypto.randomUUID()}`,
      }));
      const check = calculateAreaSummary(target.proposedTotalAreaSqft, target.proposedUsableAreaSqft, clones);
      if (check.isOverAllocated) {
        return {
          ok: false,
          status: 400,
          error: `Copied area layout (${check.allocatedAreaSqft} sq.ft) exceeds target store usable area (${check.usableAreaSqft} sq.ft).`,
        };
      }
      target.areaAllocations = clones;
      copiedCount = clones.length;
    }

    target.updatedAt = new Date().toISOString();
    target.updatedById = actor.id;
    target.updatedByName = actor.name;
    this.appendAudit(actor, 'section_copied', { sourcePlanId: source.planningId, section, copiedCount }, target);
    this.persist();
    return { ok: true, plan: target, copiedCount };
  }

  // ==========================================================================
  // MODULE 2: CONFIGURABLE AREA FORMAT TEMPLATES
  // ==========================================================================

  public listAreaTemplates(): StoreAreaTemplate[] {
    return this.state.areaTemplates;
  }

  public saveAreaTemplate(
    input: Omit<StoreAreaTemplate, 'id' | 'createdBy' | 'createdAt'>,
    actor: ExpansionActor
  ): { ok: true; template: StoreAreaTemplate } | { ok: false; status: number; error: string } {
    if (!input.name || input.name.trim().length < 2) {
      return { ok: false, status: 400, error: 'Template name is required.' };
    }
    const sumPct = (input.zones || []).reduce((acc, z) => acc + (Number(z.percentOfUsable) || 0), 0);
    if (sumPct > 100.01) {
      return { ok: false, status: 400, error: `Template zone percentages (${round2(sumPct)}%) cannot exceed 100%.` };
    }
    const template: StoreAreaTemplate = {
      id: `tmpl_${crypto.randomUUID()}`,
      name: input.name.trim(),
      description: String(input.description || '').trim(),
      storeCategory: String(input.storeCategory || 'electronics_superstore'),
      recommendedUsableSqft: Math.max(100, round2(Number(input.recommendedUsableSqft) || 1000)),
      zones: input.zones || [],
      createdBy: actor.name,
      createdAt: new Date().toISOString(),
    };
    this.state.areaTemplates.unshift(template);
    this.appendAudit(actor, 'area_template_saved', { templateName: template.name, zoneCount: template.zones.length });
    this.persist();
    return { ok: true, template };
  }

  // ==========================================================================
  // MODULE 10: 15-STAGE WORKFLOW TRANSITIONS & REVISION UNLOCKING
  // ==========================================================================

  public transitionWorkflowStage(
    planId: string,
    payload: {
      toStage: WorkflowStageId;
      department?: string;
      responsiblePerson?: string;
      remarks?: string;
      attachments?: WorkflowAttachmentRef[];
    },
    actor: ExpansionActor
  ): { ok: true; plan: DarkStorePlan } | { ok: false; status: number; error: string } {
    const plan = this.state.plans.find((p) => p.id === planId);
    if (!plan) return { ok: false, status: 404, error: 'Dark store plan not found.' };
    if (!VALID_STAGE_IDS.has(payload.toStage)) {
      return { ok: false, status: 400, error: `Invalid workflow stage "${payload.toStage}".` };
    }

    // Direct jump to 'live' is blocked unless plan is already converted or approved/ready_to_launch
    if (payload.toStage === 'live' && !plan.convertedBranchId) {
      return {
        ok: false,
        status: 400,
        error: 'Cannot set stage to Live directly. Use "Convert Approved Plan to Live Store" once approved or ready to launch.',
      };
    }

    // Approval requires area validation to pass
    if (APPROVED_LAUNCH_STAGES.includes(payload.toStage)) {
      const areaCheck = calculateAreaSummary(
        plan.proposedTotalAreaSqft,
        plan.proposedUsableAreaSqft,
        plan.areaAllocations
      );
      if (areaCheck.isOverAllocated) {
        return {
          ok: false,
          status: 400,
          error: `Cannot approve plan with area over-allocation (${areaCheck.allocatedAreaSqft} > ${areaCheck.usableAreaSqft} sq.ft).`,
        };
      }
    }

    const fromStage = plan.workflowStage;
    const now = new Date().toISOString();
    const stageMeta = WORKFLOW_STAGES.find((s) => s.id === payload.toStage);

    plan.workflowStage = payload.toStage;
    if (payload.toStage === 'approved') {
      plan.isLocked = true;
      plan.lockedAt = now;
      plan.approvedBy = actor.name;
      plan.approvedAt = now;
    } else if (['draft', 'area_planning', 'asset_planning', 'investment_planning', 'inventory_planning', 'manpower_planning', 'financial_review', 'negotiation'].includes(payload.toStage)) {
      if (plan.isLocked && !plan.convertedBranchId) {
        plan.isLocked = false;
        plan.versionNumber += 1;
      }
    }

    const entry: WorkflowHistoryEntry = {
      id: `wf_${crypto.randomUUID()}`,
      planId: plan.id,
      fromStage,
      toStage: payload.toStage,
      department: String(payload.department || stageMeta?.department || 'Executive'),
      responsiblePerson: String(payload.responsiblePerson || actor.name),
      remarks: String(payload.remarks || '').trim(),
      attachments: Array.isArray(payload.attachments) ? payload.attachments : [],
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      createdAt: now,
    };
    plan.workflowHistory.unshift(entry);
    plan.updatedAt = now;
    plan.updatedById = actor.id;
    plan.updatedByName = actor.name;

    this.appendAudit(
      actor,
      'workflow_stage_changed',
      { fromStage, toStage: payload.toStage, remarks: entry.remarks, versionNumber: plan.versionNumber },
      plan
    );
    this.persist();
    return { ok: true, plan };
  }

  // ==========================================================================
  // MODULE 3, 5 & 10: POST-APPROVAL CONVERSIONS (LIVE STORE, ASSET REGISTER, POs)
  // ==========================================================================

  public convertPlanToLiveStore(
    planId: string,
    payload: { branchId: string; branchCode: string; branchName: string },
    actor: ExpansionActor
  ): { ok: true; plan: DarkStorePlan } | { ok: false; status: number; error: string } {
    const plan = this.state.plans.find((p) => p.id === planId);
    if (!plan) return { ok: false, status: 404, error: 'Dark store plan not found.' };

    // Strict guard: block unapproved plans from creating a live store
    if (!['approved', 'store_setup_in_progress', 'ready_to_launch'].includes(plan.workflowStage)) {
      return {
        ok: false,
        status: 403,
        error: `Unapproved store plan (${plan.workflowStage}) cannot be converted into a live store. Plan must reach Approved, Store Setup in Progress, or Ready to Launch first.`,
      };
    }

    // Strict guard: prevent duplicate store creation
    if (plan.convertedBranchId) {
      return {
        ok: false,
        status: 409,
        error: `Plan "${plan.planningId}" was already converted into live store "${plan.convertedBranchCode || plan.convertedBranchId}". Duplicate store creation is blocked.`,
      };
    }

    const dupBranch = this.state.plans.find(
      (p) => p.convertedBranchId && p.convertedBranchId === payload.branchId
    );
    if (dupBranch) {
      return {
        ok: false,
        status: 409,
        error: `Branch ID "${payload.branchId}" is already linked to plan "${dupBranch.planningId}".`,
      };
    }

    const now = new Date().toISOString();
    const prevStage = plan.workflowStage;
    plan.convertedBranchId = payload.branchId;
    plan.convertedBranchCode = payload.branchCode;
    plan.convertedAt = now;
    plan.workflowStage = 'live';
    plan.isLocked = true;
    plan.lockedAt = plan.lockedAt || now;
    plan.updatedAt = now;
    plan.updatedById = actor.id;
    plan.updatedByName = actor.name;

    plan.workflowHistory.unshift({
      id: `wf_${crypto.randomUUID()}`,
      planId: plan.id,
      fromStage: prevStage,
      toStage: 'live',
      department: 'Operations',
      responsiblePerson: actor.name,
      remarks: `Converted approved dark store plan into live outlet "${payload.branchName}" (${payload.branchCode}).`,
      attachments: [],
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      createdAt: now,
    });

    this.appendAudit(
      actor,
      'converted_to_live_store',
      { branchId: payload.branchId, branchCode: payload.branchCode, branchName: payload.branchName },
      plan
    );
    this.persist();
    return { ok: true, plan };
  }

  public convertApprovedAssetsToRegister(
    planId: string,
    payload: { branchId?: string; branchName?: string },
    actor: ExpansionActor
  ): { ok: true; createdAssets: LiveBranchFixedAsset[]; plan: DarkStorePlan } | { ok: false; status: number; error: string } {
    const plan = this.state.plans.find((p) => p.id === planId);
    if (!plan) return { ok: false, status: 404, error: 'Dark store plan not found.' };

    if (!APPROVED_LAUNCH_STAGES.includes(plan.workflowStage)) {
      return {
        ok: false,
        status: 403,
        error: 'Only approved or live store plans can convert planned assets into the Fixed Asset Register.',
      };
    }

    const branchId = payload.branchId || plan.convertedBranchId;
    if (!branchId) {
      return {
        ok: false,
        status: 400,
        error: 'Convert the approved plan to a live store (or select a target branch ID) before registering live assets.',
      };
    }

    const branchName = payload.branchName || plan.proposedStoreName;
    const now = new Date().toISOString();
    const createdAssets: LiveBranchFixedAsset[] = [];

    for (const item of plan.fixedAssets) {
      const alreadyExists = this.state.liveAssetRegister.some(
        (r) => r.sourcePlanAssetId === item.id
      );
      if (alreadyExists || item.isConvertedToRegister) continue;

      const calcLine = calculateFixedAssetLine(item);
      const assetRec: LiveBranchFixedAsset = {
        id: `bfa_${crypto.randomUUID()}`,
        assetTag: this.generateAssetTag(plan.storeCode),
        branchId,
        branchName,
        sourcePlanId: plan.id,
        sourcePlanAssetId: item.id,
        categoryGroup: item.categoryGroup,
        assetName: item.assetName,
        specification: item.specification,
        quantity: item.quantity,
        capitalizedCost: calcLine.capitalizedAssetCost,
        recoverableGstItc: calcLine.recoverableGstItc,
        ownershipParty: item.ownershipParty,
        fundingParty: item.fundingParty,
        vendorName: item.vendorName,
        usefulLifeMonths: item.usefulLifeMonths,
        commissionDate: now.slice(0, 10),
        status: 'active',
        createdBy: actor.name,
        createdAt: now,
      };
      this.state.liveAssetRegister.unshift(assetRec);
      item.isConvertedToRegister = true;
      createdAssets.push(assetRec);
    }

    this.appendAudit(
      actor,
      'assets_converted_to_register',
      { branchId, createdCount: createdAssets.length },
      plan
    );
    this.persist();
    return { ok: true, createdAssets, plan };
  }

  public markInventoryPoGenerated(
    planId: string,
    payload: { itemIds: string[]; poId: string },
    actor: ExpansionActor
  ): { ok: true; plan: DarkStorePlan } | { ok: false; status: number; error: string } {
    const plan = this.state.plans.find((p) => p.id === planId);
    if (!plan) return { ok: false, status: 404, error: 'Dark store plan not found.' };
    if (!APPROVED_LAUNCH_STAGES.includes(plan.workflowStage)) {
      return {
        ok: false,
        status: 403,
        error: 'Initial Purchase Orders can only be generated from approved dark store plans.',
      };
    }

    const idSet = new Set(payload.itemIds || []);
    for (const item of plan.inventoryItems) {
      if (idSet.size === 0 || idSet.has(item.id)) {
        item.poGeneratedId = payload.poId;
      }
    }
    this.appendAudit(
      actor,
      'initial_po_generated',
      { poId: payload.poId, skuCount: idSet.size || plan.inventoryItems.length },
      plan
    );
    this.persist();
    return { ok: true, plan };
  }

  public listLiveAssetRegister(branchId?: string): LiveBranchFixedAsset[] {
    if (!branchId || branchId === 'all') return this.state.liveAssetRegister;
    return this.state.liveAssetRegister.filter((a) => a.branchId === branchId);
  }

  public listAuditLogs(planId?: string, limit = 150): DarkStoreAuditEntry[] {
    const filtered = planId
      ? this.state.auditLogs.filter((l) => l.planId === planId)
      : this.state.auditLogs;
    return filtered.slice(0, Math.min(500, Math.max(1, limit)));
  }

  public recordExportAudit(
    plan: DarkStorePlan,
    reportType: string,
    fileName: string,
    includeInternalFinancials: boolean,
    actor: ExpansionActor
  ): void {
    this.appendAudit(
      actor,
      'report_exported',
      { reportType, fileName, includeInternalFinancials },
      plan
    );
    this.persist();
  }

  public _resetForTests(): void {
    if (!isIsolatedTestMode()) return;
    this.state = this.createEmptyState();
  }
}

export const darkStoreService = new DarkStoreExpansionService();
