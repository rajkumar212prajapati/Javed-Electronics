// ============================================================================
// DARK STORE EXPANSION, INVESTMENT & FRANCHISE PLANNING — FRONTEND API CLIENT
// Typed fetch helpers, binary PDF/XLSX downloaders, and Excel bulk importers
// ============================================================================

import { getAdminAuthHeaders } from '../utils/adminServerAuth';
import { readSheetFromFile } from '../utils/excelHelper';
import type {
  DarkStoreAuditEntry,
  DarkStorePlan,
  ExpansionReportType,
  FixedAssetCategoryGroup,
  FixedAssetPlanItem,
  InventoryPlanItem,
  InventoryStorageClass,
  LiveBranchFixedAsset,
  ResponsibilityParty,
  StoreAreaTemplate,
  WorkflowAttachmentRef,
  WorkflowStageId,
} from '../types/darkStoreExpansion';
import type {
  MasterPlanCalculationResult,
  ModelComparisonColumn,
} from '../utils/darkStoreMath';

export interface ExpansionPlanSummaryItem {
  plan: DarkStorePlan;
  summary: {
    allocatedAreaSqft: number;
    usableAreaSqft: number;
    utilizationPercent: number;
    fixedAssetsCash: number;
    capexCash: number;
    openingInventoryCash: number;
    workingCapital: number;
    totalLaunchCapital: number;
    companyLaunchCapital: number;
    franchiseeLaunchCapital: number;
    monthlyManpowerCost: number;
    totalHeadcount: number;
    monthlyOperatingProfit: number;
    monthlyOperatingCashFlow: number;
    paybackMonthsNetCash: number | null;
    breakEvenMonthlySales: number | null;
    investmentPerSqft: number;
  };
}

export interface ExpansionPortfolioKpis {
  totalPlans: number;
  approvedCount: number;
  liveCount: number;
  pendingReviewCount: number;
  totalPlannedInvestment: number;
  totalCompanyInvestment: number;
  totalFranchiseeInvestment: number;
  totalFixedAssets: number;
  totalOpeningInventory: number;
  totalWorkingCapital: number;
  totalMonthlyManpower: number;
  avgInvestmentPerStore: number;
  avgInvestmentPerSqft: number;
  totalPlannedSqft: number;
}

export interface ExpansionPlanListResponse {
  kpis: ExpansionPortfolioKpis;
  items: ExpansionPlanSummaryItem[];
}

export interface ExpansionPlanDetailResponse {
  plan: DarkStorePlan;
  calculation: MasterPlanCalculationResult;
  modelComparison: ModelComparisonColumn[];
  internalFinancialsRedacted?: boolean;
}

export interface ExpansionPlanFilters {
  city?: string;
  state?: string;
  model?: string;
  status?: string;
  minArea?: string | number;
  maxArea?: string | number;
  minInvestment?: string | number;
  maxInvestment?: string | number;
  openingFrom?: string;
  openingTo?: string;
  search?: string;
}

const DEFAULT_KPIS: ExpansionPortfolioKpis = {
  totalPlans: 0,
  approvedCount: 0,
  liveCount: 0,
  pendingReviewCount: 0,
  totalPlannedInvestment: 0,
  totalCompanyInvestment: 0,
  totalFranchiseeInvestment: 0,
  totalFixedAssets: 0,
  totalOpeningInventory: 0,
  totalWorkingCapital: 0,
  totalMonthlyManpower: 0,
  avgInvestmentPerStore: 0,
  avgInvestmentPerSqft: 0,
  totalPlannedSqft: 0,
};

function adminHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...getAdminAuthHeaders(),
    ...(extra || {}),
  };
}

function fetchWithCredentials(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return fetch(input, { ...init, credentials: 'include' });
}

async function parseJson<T>(res: Response): Promise<T> {
  let data: any = null;
  let parsed = false;
  try {
    data = await res.json();
    parsed = data !== null && typeof data === 'object';
  } catch {
    parsed = false;
  }
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  if (!parsed) {
    throw new Error('Server returned an unexpected non-JSON response. Please refresh or unlock your admin session.');
  }
  return data as T;
}

export async function fetchExpansionPlans(filters?: ExpansionPlanFilters): Promise<ExpansionPlanListResponse> {
  const qs = new URLSearchParams();
  if (filters) {
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== '' && String(v) !== 'all') {
        qs.set(k, String(v));
      }
    });
  }
  const url = `/api/admin/expansion/plans${qs.toString() ? `?${qs.toString()}` : ''}`;
  const res = await fetchWithCredentials(url, { headers: adminHeaders(), cache: 'no-store' });
  const data = await parseJson<{ kpis?: ExpansionPortfolioKpis; items?: ExpansionPlanSummaryItem[] }>(res);
  return {
    kpis: data.kpis || DEFAULT_KPIS,
    items: Array.isArray(data.items) ? data.items : [],
  };
}

export async function createExpansionPlan(
  payload: Partial<DarkStorePlan> & {
    proposedStoreName: string;
    city: string;
    state: string;
    pincode: string;
    proposedTotalAreaSqft: number;
  }
): Promise<ExpansionPlanDetailResponse> {
  const res = await fetchWithCredentials('/api/admin/expansion/plans', {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify(payload),
  });
  return parseJson<ExpansionPlanDetailResponse>(res);
}

export async function fetchExpansionPlanDetail(planId: string): Promise<ExpansionPlanDetailResponse> {
  const res = await fetchWithCredentials(`/api/admin/expansion/plans/${encodeURIComponent(planId)}`, {
    headers: adminHeaders(),
    cache: 'no-store',
  });
  return parseJson<ExpansionPlanDetailResponse>(res);
}

export async function updateExpansionPlan(
  planId: string,
  patch: Partial<DarkStorePlan>
): Promise<ExpansionPlanDetailResponse> {
  const res = await fetchWithCredentials(`/api/admin/expansion/plans/${encodeURIComponent(planId)}`, {
    method: 'PUT',
    headers: adminHeaders(),
    body: JSON.stringify(patch),
  });
  return parseJson<ExpansionPlanDetailResponse>(res);
}

export async function deleteExpansionPlan(planId: string): Promise<{ deletedId: string }> {
  const res = await fetchWithCredentials(`/api/admin/expansion/plans/${encodeURIComponent(planId)}`, {
    method: 'DELETE',
    headers: adminHeaders(),
  });
  return parseJson<{ deletedId: string }>(res);
}

export async function copyExpansionSection(
  targetPlanId: string,
  sourcePlanId: string,
  section: 'fixedAssets' | 'inventoryItems' | 'areaAllocations' | 'manpowerPlans'
): Promise<ExpansionPlanDetailResponse & { copiedCount: number }> {
  const res = await fetchWithCredentials(`/api/admin/expansion/plans/${encodeURIComponent(targetPlanId)}/copy-section`, {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify({ sourcePlanId, section }),
  });
  return parseJson<ExpansionPlanDetailResponse & { copiedCount: number }>(res);
}

export async function transitionExpansionWorkflow(
  planId: string,
  payload: {
    toStage: WorkflowStageId;
    department?: string;
    responsiblePerson?: string;
    remarks?: string;
    attachments?: WorkflowAttachmentRef[];
  }
): Promise<ExpansionPlanDetailResponse> {
  const res = await fetchWithCredentials(`/api/admin/expansion/plans/${encodeURIComponent(planId)}/workflow`, {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify(payload),
  });
  return parseJson<ExpansionPlanDetailResponse>(res);
}

export async function convertExpansionPlanToStore(
  planId: string,
  payload: { branchId: string; branchCode: string; branchName: string }
): Promise<ExpansionPlanDetailResponse> {
  const res = await fetchWithCredentials(`/api/admin/expansion/plans/${encodeURIComponent(planId)}/convert-to-store`, {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify(payload),
  });
  return parseJson<ExpansionPlanDetailResponse>(res);
}

export async function convertExpansionAssetsToRegister(
  planId: string,
  payload: { branchId?: string; branchName?: string } = {}
): Promise<ExpansionPlanDetailResponse & { createdAssets: LiveBranchFixedAsset[] }> {
  const res = await fetchWithCredentials(`/api/admin/expansion/plans/${encodeURIComponent(planId)}/convert-assets`, {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify(payload),
  });
  return parseJson<ExpansionPlanDetailResponse & { createdAssets: LiveBranchFixedAsset[] }>(res);
}

export async function markExpansionInventoryPoGenerated(
  planId: string,
  payload: { itemIds: string[]; poId: string }
): Promise<ExpansionPlanDetailResponse> {
  const res = await fetchWithCredentials(`/api/admin/expansion/plans/${encodeURIComponent(planId)}/mark-po-generated`, {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify(payload),
  });
  return parseJson<ExpansionPlanDetailResponse>(res);
}

export async function fetchExpansionAreaTemplates(): Promise<StoreAreaTemplate[]> {
  const res = await fetchWithCredentials('/api/admin/expansion/area-templates', {
    headers: adminHeaders(),
    cache: 'no-store',
  });
  const data = await parseJson<{ templates?: StoreAreaTemplate[] }>(res);
  return Array.isArray(data.templates) ? data.templates : [];
}

export async function saveExpansionAreaTemplate(
  payload: Omit<StoreAreaTemplate, 'id' | 'createdBy' | 'createdAt'>
): Promise<StoreAreaTemplate> {
  const res = await fetchWithCredentials('/api/admin/expansion/area-templates', {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ template: StoreAreaTemplate }>(res);
  return data.template;
}

export async function fetchLiveAssetRegister(branchId?: string): Promise<LiveBranchFixedAsset[]> {
  const qs = branchId && branchId !== 'all' ? `?branchId=${encodeURIComponent(branchId)}` : '';
  const res = await fetchWithCredentials(`/api/admin/expansion/asset-register${qs}`, {
    headers: adminHeaders(),
    cache: 'no-store',
  });
  const data = await parseJson<{ assets?: LiveBranchFixedAsset[] }>(res);
  return Array.isArray(data.assets) ? data.assets : [];
}

export async function fetchExpansionAuditLogs(planId?: string, limit = 150): Promise<DarkStoreAuditEntry[]> {
  const qs = new URLSearchParams();
  if (planId) qs.set('planId', planId);
  qs.set('limit', String(limit));
  const res = await fetchWithCredentials(`/api/admin/expansion/audit-logs?${qs.toString()}`, {
    headers: adminHeaders(),
    cache: 'no-store',
  });
  const data = await parseJson<{ logs?: DarkStoreAuditEntry[] }>(res);
  return Array.isArray(data.logs) ? data.logs : [];
}

/**
 * Downloads any of the 10 branded PDF or XLSX expansion reports safely via Blob URL.
 */
export async function downloadExpansionReport(
  planId: string,
  reportType: ExpansionReportType,
  options?: { franchiseeSafe?: boolean }
): Promise<{ fileName: string; internalRedacted: boolean }> {
  const qs = options?.franchiseeSafe ? '?franchiseeSafe=1' : '';
  const res = await fetchWithCredentials(
    `/api/admin/expansion/plans/${encodeURIComponent(planId)}/export/${encodeURIComponent(reportType)}${qs}`,
    {
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
        ...getAdminAuthHeaders(),
      },
      cache: 'no-store',
    }
  );
  if (!res.ok) {
    let message = `Export failed (${res.status})`;
    try {
      const err = await res.json();
      if (err?.error) message = err.error;
    } catch {
      // ignore
    }
    throw new Error(message);
  }
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="([^"]+)"/i);
  const ext = reportType.endsWith('_xlsx') ? 'xlsx' : 'pdf';
  const fileName = match?.[1] || `dark-store-${reportType}.${ext}`;
  const internalRedacted = res.headers.get('X-Export-Internal-Redacted') === 'true';

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return { fileName, internalRedacted };
}

// ============================================================================
// EXCEL / CSV IMPORT PARSERS (MODULES 3 & 5)
// ============================================================================

function toNum(v: unknown, fallback = 0): number {
  const n = Number(String(v ?? '').replace(/[₹,\s]/g, ''));
  return Number.isFinite(n) ? n : fallback;
}

function toParty(v: unknown, fallback: ResponsibilityParty = 'company'): ResponsibilityParty {
  const s = String(v ?? '').trim().toLowerCase();
  if (s === 'franchisee' || s === 'shared' || s === 'company') return s;
  return fallback;
}

const VALID_ASSET_GROUPS = new Set<FixedAssetCategoryGroup>([
  'storage_infrastructure',
  'cold_chain_equipment',
  'it_technology',
  'electrical_infrastructure',
  'safety_security',
  'operational_equipment',
  'office_equipment',
  'civil_interior',
]);

export async function parseFixedAssetsFromExcel(
  file: File,
  defaultParty: ResponsibilityParty = 'company'
): Promise<FixedAssetPlanItem[]> {
  const { rows } = await readSheetFromFile(file);
  const parsed: FixedAssetPlanItem[] = [];
  for (const row of rows) {
    const assetName = String(row['Asset Name'] || row['assetName'] || row['Name'] || '').trim();
    if (!assetName) continue;
    const rawGroup = String(row['Category'] || row['categoryGroup'] || 'storage_infrastructure').trim() as FixedAssetCategoryGroup;
    const categoryGroup = VALID_ASSET_GROUPS.has(rawGroup) ? rawGroup : 'storage_infrastructure';
    const fundingParty = toParty(row['Funded By'] || row['fundingParty'], defaultParty);
    const itcRaw = String(row['ITC Eligible'] ?? row['gstInputCreditEligible'] ?? 'yes').trim().toLowerCase();
    const gstInputCreditEligible = !['no', 'false', '0', 'n'].includes(itcRaw);

    parsed.push({
      id: `fa_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      categoryGroup,
      assetName,
      specification: String(row['Specification'] || row['specification'] || '').trim(),
      quantity: Math.max(1, Math.round(toNum(row['Qty'] ?? row['Quantity'] ?? row['quantity'], 1))),
      unitCost: Math.max(0, toNum(row['Unit Cost'] ?? row['Unit Cost (Pre-Tax)'] ?? row['unitCost'], 0)),
      gstPercent: Math.max(0, Math.min(28, toNum(row['GST %'] ?? row['gstPercent'], 18))),
      gstInputCreditEligible,
      transportCost: Math.max(0, toNum(row['Transport'] ?? row['transportCost'], 0)),
      installationCost: Math.max(0, toNum(row['Installation'] ?? row['installationCost'], 0)),
      otherCharges: Math.max(0, toNum(row['Other Charges'] ?? row['otherCharges'], 0)),
      ownershipParty: toParty(row['Ownership'] || row['ownershipParty'], fundingParty),
      fundingParty,
      companyFundingPercent:
        fundingParty === 'company' ? 100 : fundingParty === 'franchisee' ? 0 : toNum(row['Company %'], 50),
      vendorName: String(row['Vendor'] || row['vendorName'] || '').trim(),
      usefulLifeMonths: Math.max(1, Math.round(toNum(row['Useful Life Months'] ?? row['usefulLifeMonths'], 60))),
      notes: String(row['Notes'] || row['notes'] || '').trim(),
      isConvertedToRegister: false,
    });
  }
  return parsed;
}

export async function parseInventoryFromExcel(
  file: File,
  defaultParty: ResponsibilityParty = 'company'
): Promise<InventoryPlanItem[]> {
  const { rows } = await readSheetFromFile(file);
  const parsed: InventoryPlanItem[] = [];
  for (const row of rows) {
    const productName = String(row['Product'] || row['Product Name'] || row['productName'] || '').trim();
    if (!productName) continue;
    const rawStorage = String(row['Storage'] || row['storageClass'] || 'ambient').trim().toLowerCase();
    const storageClass: InventoryStorageClass = (['ambient', 'chilled', 'frozen', 'high_value'].includes(rawStorage)
      ? rawStorage
      : 'ambient') as InventoryStorageClass;
    const fundingParty = toParty(row['Funded By'] || row['fundingParty'], defaultParty);
    const itcRaw = String(row['ITC Eligible'] ?? row['gstInputCreditEligible'] ?? 'yes').trim().toLowerCase();
    const gstInputCreditEligible = !['no', 'false', '0', 'n'].includes(itcRaw);

    parsed.push({
      id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      sku: String(row['SKU'] || row['sku'] || `SKU-${parsed.length + 1}`).trim(),
      productName,
      category: String(row['Category'] || row['category'] || 'General Electronics').trim(),
      storageClass,
      demandSource: 'excel_upload',
      avgDailyDemand: Math.max(0, toNum(row['Daily Units'] ?? row['Avg Daily Demand'] ?? row['avgDailyDemand'], 1)),
      leadTimeDays: Math.max(1, toNum(row['Lead Time'] ?? row['leadTimeDays'], 4)),
      minStockDays: Math.max(1, toNum(row['Min Stock Days'] ?? row['minStockDays'], 7)),
      safetyStockDays: Math.max(0, toNum(row['Safety Days'] ?? row['safetyStockDays'], 3)),
      openingStockDays: Math.max(1, toNum(row['Opening Days'] ?? row['openingStockDays'], 15)),
      maxStockDays: Math.max(1, toNum(row['Max Days'] ?? row['maxStockDays'], 30)),
      moq: Math.max(1, Math.round(toNum(row['MOQ'] ?? row['moq'], 1))),
      casePackSize: Math.max(1, Math.round(toNum(row['Case Pack'] ?? row['casePackSize'], 1))),
      shelfLifeDays: row['Shelf Life Days'] ? Math.max(1, Math.round(toNum(row['Shelf Life Days'], 0))) : undefined,
      unitCost: Math.max(0, toNum(row['Unit Cost'] ?? row['unitCost'], 0)),
      sellingPrice: Math.max(0, toNum(row['Selling Price'] ?? row['sellingPrice'], 0)),
      gstPercent: Math.max(0, Math.min(28, toNum(row['GST %'] ?? row['gstPercent'], 18))),
      gstInputCreditEligible,
      fundingParty,
      companyFundingPercent:
        fundingParty === 'company' ? 100 : fundingParty === 'franchisee' ? 0 : toNum(row['Company %'], 50),
      supplierName: String(row['Supplier'] || row['supplierName'] || '').trim(),
    });
  }
  return parsed;
}
