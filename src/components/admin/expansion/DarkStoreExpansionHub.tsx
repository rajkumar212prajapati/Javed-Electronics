import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Calculator,
  ClipboardCheck,
  Download,
  Edit3,
  Layers,
  Lock,
  Package,
  Receipt,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { useStore } from '../../../context/StoreContext';
import { useActionConfirmation } from '../../../context/ActionConfirmationContext';
import { ServerAdminSessionUnlockCard } from '../ServerAdminSessionUnlockCard';
import {
  copyExpansionSection,
  convertExpansionAssetsToRegister,
  convertExpansionPlanToStore,
  createExpansionPlan,
  deleteExpansionPlan,
  fetchExpansionAreaTemplates,
  fetchExpansionAuditLogs,
  fetchExpansionPlanDetail,
  fetchExpansionPlans,
  fetchLiveAssetRegister,
  markExpansionInventoryPoGenerated,
  saveExpansionAreaTemplate,
  transitionExpansionWorkflow,
  updateExpansionPlan,
  type ExpansionPlanDetailResponse,
  type ExpansionPlanFilters,
  type ExpansionPlanSummaryItem,
  type ExpansionPortfolioKpis,
} from '../../../services/darkStoreExpansionService';
import type {
  DarkStoreAuditEntry,
  DarkStorePlan,
  InventoryPlanItem,
  LiveBranchFixedAsset,
  StoreAreaTemplate,
  WorkflowAttachmentRef,
  WorkflowStageId,
} from '../../../types/darkStoreExpansion';
import type { OutletOwnershipModelType } from '../../../types/multiOutlet';
import { calculateInventoryLine } from '../../../utils/darkStoreMath';
import { ExpansionMasterDashboard } from './ExpansionMasterDashboard';
import { StorePlanWizardModal } from './StorePlanWizardModal';
import { SpaceAreaPlannerTab } from './SpaceAreaPlannerTab';
import { FixedAssetPlannerTab } from './FixedAssetPlannerTab';
import { CapexInvestmentPlannerTab } from './CapexInvestmentPlannerTab';
import { InventoryStockPlannerTab } from './InventoryStockPlannerTab';
import { ManpowerPlannerTab } from './ManpowerPlannerTab';
import { WorkingCapitalPlannerTab } from './WorkingCapitalPlannerTab';
import { FranchiseProposalCompareTab } from './FranchiseProposalCompareTab';
import { StoreWorkflowApprovalTab } from './StoreWorkflowApprovalTab';
import { ExpansionExportsTab } from './ExpansionExportsTab';
import { formatCompactInr, getStageMeta, getStageTextTone } from './formatters';

type WorkspaceTabId =
  | 'space'
  | 'assets'
  | 'capex'
  | 'inventory'
  | 'manpower'
  | 'working_capital'
  | 'proposal'
  | 'workflow'
  | 'exports';

const INITIAL_KPIS: ExpansionPortfolioKpis = {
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

export const DarkStoreExpansionHub: React.FC = () => {
  const {
    checkPermission,
    createOutlet,
    createSupplyChainPO,
    requestWarehouseHierarchyChange,
    motherHubs,
    b2bDealers,
    currentUser,
  } = useStore();
  const { confirmAction } = useActionConfirmation();

  const canCreate = checkPermission('business_expansion', 'create').allowed;
  const canEdit = checkPermission('business_expansion', 'edit').allowed;
  const canDelete = checkPermission('business_expansion', 'delete').allowed;
  const canApprove = checkPermission('business_expansion', 'approve').allowed;
  const canExport = checkPermission('business_expansion', 'export').allowed;

  const [filters, setFilters] = useState<ExpansionPlanFilters>({});
  const [kpis, setKpis] = useState<ExpansionPortfolioKpis>(INITIAL_KPIS);
  const [items, setItems] = useState<ExpansionPlanSummaryItem[]>([]);
  const [templates, setTemplates] = useState<StoreAreaTemplate[]>([]);
  const [liveRegister, setLiveRegister] = useState<LiveBranchFixedAsset[]>([]);
  const [auditLogs, setAuditLogs] = useState<DarkStoreAuditEntry[]>([]);
  const [selectedDetail, setSelectedDetail] = useState<ExpansionPlanDetailResponse | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTabId>('space');

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');
  const [successBanner, setSuccessBanner] = useState('');

  const [wizardOpen, setWizardOpen] = useState(false);
  const [editingProfilePlan, setEditingProfilePlan] = useState<DarkStorePlan | null>(null);

  const loadPortfolio = useCallback(
    async (activeFilters: ExpansionPlanFilters = filters) => {
      setLoading(true);
      setErrorBanner('');
      try {
        const [listRes, tmplRes, regRes] = await Promise.all([
          fetchExpansionPlans(activeFilters),
          fetchExpansionAreaTemplates(),
          fetchLiveAssetRegister(),
        ]);
        setKpis(listRes.kpis);
        setItems(listRes.items);
        setTemplates(tmplRes);
        setLiveRegister(regRes);
        setAuthRequired(false);
      } catch (err: any) {
        const msg = err?.message || 'Failed to load dark store expansion portfolio.';
        if (/authentication|bearer|401|403/i.test(msg)) {
          setAuthRequired(true);
        }
        setErrorBanner(msg);
      } finally {
        setLoading(false);
      }
    },
    [filters]
  );

  const loadPlanDetail = useCallback(async (planId: string) => {
    setLoading(true);
    setErrorBanner('');
    try {
      const [detail, logs, reg] = await Promise.all([
        fetchExpansionPlanDetail(planId),
        fetchExpansionAuditLogs(planId, 120),
        fetchLiveAssetRegister(),
      ]);
      setSelectedDetail(detail);
      setAuditLogs(logs);
      setLiveRegister(reg);
      setAuthRequired(false);
    } catch (err: any) {
      setErrorBanner(err?.message || 'Unable to load store plan details.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPortfolio(filters);
  }, [filters, loadPortfolio]);

  const otherPlans = useMemo(() => {
    if (!selectedDetail) return [];
    return items
      .filter((x) => x.plan.id !== selectedDetail.plan.id)
      .map((x) => ({
        id: x.plan.id,
        planningId: x.plan.planningId,
        proposedStoreName: x.plan.proposedStoreName,
      }));
  }, [items, selectedDetail]);

  const handleWizardSubmit = async (
    payload: Partial<DarkStorePlan> & {
      proposedStoreName: string;
      city: string;
      state: string;
      pincode: string;
      proposedTotalAreaSqft: number;
    }
  ) => {
    await confirmAction({
      action: editingProfilePlan
        ? `update dark store plan "${payload.proposedStoreName}"`
        : `create dark store expansion plan "${payload.proposedStoreName}"`,
      module: 'dark_store',
      targetId: editingProfilePlan?.planningId || payload.pincode,
      onConfirm: async () => {
        setSaving(true);
        setErrorBanner('');
        setSuccessBanner('');
        try {
          if (editingProfilePlan) {
            const updated = await updateExpansionPlan(editingProfilePlan.id, payload);
            setSelectedDetail(updated);
            setSuccessBanner(`Updated store profile for ${updated.plan.planningId}.`);
          } else {
            const created = await createExpansionPlan(payload);
            setSelectedDetail(created);
            setActiveTab('space');
            setSuccessBanner(`Created new dark store plan ${created.plan.planningId}.`);
          }
          setWizardOpen(false);
          setEditingProfilePlan(null);
          await loadPortfolio(filters);
        } catch (err: any) {
          setErrorBanner(err?.message || 'Unable to save store plan.');
          throw err;
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const handleUpdatePlan = async (patch: Partial<DarkStorePlan>) => {
    if (!selectedDetail) return;
    const planId = selectedDetail.plan.id;
    const planningId = selectedDetail.plan.planningId;
    await confirmAction({
      action: `update dark store plan ${planningId}`,
      module: 'dark_store',
      targetId: planningId,
      onConfirm: async () => {
        setSaving(true);
        setErrorBanner('');
        setSuccessBanner('');
        try {
          const updated = await updateExpansionPlan(planId, patch);
          setSelectedDetail(updated);
          const logs = await fetchExpansionAuditLogs(updated.plan.id, 120);
          setAuditLogs(logs);
          setSuccessBanner(`Saved changes to ${updated.plan.planningId}.`);
          await loadPortfolio(filters);
        } catch (err: any) {
          setErrorBanner(err?.message || 'Failed to update store plan.');
          throw err;
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const handleDeletePlan = async (planId: string, planningId: string) => {
    await confirmAction({
      action: `delete dark store plan ${planningId}`,
      module: 'dark_store',
      targetId: planningId,
      variant: 'danger',
      onConfirm: async () => {
        setSaving(true);
        setErrorBanner('');
        setSuccessBanner('');
        try {
          await deleteExpansionPlan(planId);
          if (selectedDetail?.plan.id === planId) {
            setSelectedDetail(null);
          }
          setSuccessBanner(`Deleted unapproved plan ${planningId}.`);
          await loadPortfolio(filters);
        } catch (err: any) {
          setErrorBanner(err?.message || 'Unable to delete store plan.');
          throw err;
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const handleCopySection = async (
    sourcePlanId: string,
    section: 'fixedAssets' | 'inventoryItems' | 'areaAllocations' | 'manpowerPlans'
  ) => {
    if (!selectedDetail) return;
    const planId = selectedDetail.plan.id;
    const planningId = selectedDetail.plan.planningId;
    await confirmAction({
      action: `copy ${section} into dark store plan ${planningId}`,
      module: 'dark_store',
      targetId: planningId,
      onConfirm: async () => {
        setSaving(true);
        setErrorBanner('');
        setSuccessBanner('');
        try {
          const res = await copyExpansionSection(planId, sourcePlanId, section);
          setSelectedDetail(res);
          setSuccessBanner(`Copied ${res.copiedCount} items into ${planningId}.`);
          await loadPortfolio(filters);
        } catch (err: any) {
          setErrorBanner(err?.message || 'Failed to copy items from selected plan.');
          throw err;
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const handleSaveTemplate = async (payload: Omit<StoreAreaTemplate, 'id' | 'createdBy' | 'createdAt'>) => {
    await confirmAction({
      action: `save reusable dark store template "${payload.name}"`,
      module: 'dark_store',
      onConfirm: async () => {
        setSaving(true);
        setErrorBanner('');
        try {
          await saveExpansionAreaTemplate(payload);
          const next = await fetchExpansionAreaTemplates();
          setTemplates(next);
          setSuccessBanner(`Saved reusable space template "${payload.name}".`);
        } catch (err: any) {
          setErrorBanner(err?.message || 'Unable to save area template.');
          throw err;
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const handleWorkflowTransition = async (payload: {
    toStage: WorkflowStageId;
    department?: string;
    responsiblePerson?: string;
    remarks?: string;
    attachments?: WorkflowAttachmentRef[];
  }) => {
    if (!selectedDetail) return;
    const planId = selectedDetail.plan.id;
    const planningId = selectedDetail.plan.planningId;
    const stageLabel = getStageMeta(payload.toStage).label;
    await confirmAction({
      action: `move dark store plan ${planningId} to "${stageLabel}"`,
      module: 'dark_store',
      targetId: planningId,
      onConfirm: async () => {
        setSaving(true);
        setErrorBanner('');
        setSuccessBanner('');
        try {
          const updated = await transitionExpansionWorkflow(planId, payload);
          setSelectedDetail(updated);
          const logs = await fetchExpansionAuditLogs(updated.plan.id, 120);
          setAuditLogs(logs);
          setSuccessBanner(
            `Workflow stage updated to "${getStageMeta(updated.plan.workflowStage).label}" (${updated.plan.planningId}).`
          );
          await loadPortfolio(filters);
        } catch (err: any) {
          setErrorBanner(err?.message || 'Unable to update workflow stage.');
          throw err;
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const handleConvertToLiveStore = async (details: {
    ownerName: string;
    ownerPhone: string;
    ownerEmail: string;
    managerPhone: string;
    gstin: string;
  }) => {
    if (!selectedDetail) return;
    const plan = selectedDetail.plan;
    setSaving(true);
    setErrorBanner('');
    setSuccessBanner('');
    try {
      const modelMap: Record<string, OutletOwnershipModelType> = {
        COCO: 'COCO',
        FOFO: 'FOFO',
        FOCO: 'FOCO',
        CUSTOM: 'custom',
      };
      const uniqueSuffix = Date.now().toString().slice(-6);
      const outletResult = createOutlet({
        code: plan.storeCode || `WH-${uniqueSuffix}`,
        name: plan.proposedStoreName,
        storeType: 'warehouse',
        facilityType: 'warehouse',
        wmsEnabled: true,
        posEnabled: false,
        convertedFromPlanId: plan.id,
        businessCategoryId: 'cat_electronics',
        ownershipModel: modelMap[plan.businessModelType] || 'COCO',
        parentCompany: 'Javed Electronics',
        ownerName: details.ownerName || 'Javed Electronics Retail Pvt Ltd',
        ownerPhone: details.ownerPhone || `99${uniqueSuffix}10`,
        ownerEmail: details.ownerEmail || `${plan.storeCode.toLowerCase().replace(/[^a-z0-9]/g, '')}.${uniqueSuffix}@javedelectronics.in`,
        managerName: plan.storeManagerName || currentUser.name,
        managerPhone: details.managerPhone || `98${uniqueSuffix}20`,
        gstin: details.gstin || '',
        address: plan.completeAddress || `${plan.city}, ${plan.state}`,
        city: plan.city,
        district: plan.district || plan.city,
        state: plan.state,
        pincode: plan.pincode,
        coordinates: {
          lat: plan.latitude ?? 19.2183,
          lng: plan.longitude ?? 72.9781,
        },
        operatingHours: {
          open: plan.operatingHoursOpen || '07:00',
          close: plan.operatingHoursClose || '23:00',
          daysOpen: plan.operatingDaysPerWeek >= 7 ? 'Mon - Sun' : `${plan.operatingDaysPerWeek} days/week`,
        },
        holidays: [],
        serviceablePincodes: plan.pincode ? [plan.pincode] : [],
        deliveryRadiusKm: plan.deliveryServiceRadiusKm || 5,
        staffCount: selectedDetail.calculation.manpower.totalHeadcount || 0,
        commissionRate: 0,
        status: 'active',
      });

      if (!outletResult.success || !outletResult.outlet) {
        throw new Error(outletResult.message || 'Warehouse creation failed.');
      }

      // Register directly in WMS Warehouses (Manager + Manpower, Inventory handled by Inventory Manager, Salary by HR)
      requestWarehouseHierarchyChange({
        entityType: 'warehouse',
        action: 'add',
        targetName: outletResult.outlet.name,
        requestedByRole: 'admin',
        requestedByName: currentUser.name || 'Super Admin',
        warehouseName: outletResult.outlet.name,
        details: {
          id: `wh_${outletResult.outlet.id}`,
          code: outletResult.outlet.code,
          name: outletResult.outlet.name,
          outletId: outletResult.outlet.id,
          city: outletResult.outlet.city,
          address: outletResult.outlet.address,
          pincode: outletResult.outlet.pincode,
          totalAisles: 2,
          totalBins: Math.max(8, Math.round((plan.proposedUsableAreaSqft || 800) / 100)),
          activePickersCount: selectedDetail.calculation.manpower.totalHeadcount || 1,
        },
        reason: `Converted from approved Dark Store Plan ${plan.planningId} (WMS enabled, POS disabled).`,
      });

      const updated = await convertExpansionPlanToStore(plan.id, {
        branchId: outletResult.outlet.id,
        branchCode: outletResult.outlet.code,
        branchName: outletResult.outlet.name,
      });
      setSelectedDetail(updated);
      const logs = await fetchExpansionAuditLogs(updated.plan.id, 120);
      setAuditLogs(logs);
      setSuccessBanner(
        `Approved dark store plan ${plan.planningId} converted to Warehouse "${outletResult.outlet.name}" (${outletResult.outlet.code}). WMS enabled, POS disabled. Inventory handled by Inventory Manager; staff salary managed by HR team.`
      );
      await loadPortfolio(filters);
    } catch (err: any) {
      setErrorBanner(err?.message || 'Failed to convert approved plan to Warehouse.');
    } finally {
      setSaving(false);
    }
  };

  const handleConvertAssetsToRegister = async () => {
    if (!selectedDetail) return;
    setSaving(true);
    setErrorBanner('');
    setSuccessBanner('');
    try {
      const res = await convertExpansionAssetsToRegister(selectedDetail.plan.id, {
        branchId: selectedDetail.plan.convertedBranchId || undefined,
        branchName: selectedDetail.plan.proposedStoreName,
      });
      setSelectedDetail(res);
      const [reg, logs] = await Promise.all([
        fetchLiveAssetRegister(),
        fetchExpansionAuditLogs(selectedDetail.plan.id, 120),
      ]);
      setLiveRegister(reg);
      setAuditLogs(logs);
      setSuccessBanner(`Registered ${res.createdAssets.length} approved fixed assets into Live Fixed Asset Register.`);
    } catch (err: any) {
      setErrorBanner(err?.message || 'Unable to register approved fixed assets.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateInitialPos = async (targetItems?: InventoryPlanItem[]) => {
    if (!selectedDetail) return;
    const plan = selectedDetail.plan;
    const pending = (targetItems || plan.inventoryItems).filter((i) => !i.poGeneratedId);
    if (pending.length === 0) return;

    setSaving(true);
    setErrorBanner('');
    setSuccessBanner('');
    try {
      const sourceHub = motherHubs?.[0];
      const sourceDealer = b2bDealers?.[0];
      const poRes = createSupplyChainPO({
        poType: sourceHub ? 'mother_hub' : 'b2b_dealer',
        sourceId: sourceHub?.id || sourceDealer?.id || 'mh_central',
        sourceName: sourceHub?.name || sourceDealer?.name || 'Javed Central Mother Hub',
        sourceType: sourceHub ? 'mother_hub' : 'b2b_dealer',
        destinationType: 'store',
        destinationId: plan.convertedBranchId || plan.id,
        destinationName: plan.proposedStoreName,
        destinationAddress: `${plan.completeAddress || plan.city}, ${plan.state} ${plan.pincode}`,
        items: pending.map((item) => {
          const calc = calculateInventoryLine(item);
          return {
            productId: item.productId || item.id,
            sku: item.sku,
            barcode: item.sku,
            productName: item.productName || item.sku,
            category: (item.category as any) || 'Mobile Accessories',
            orderedQuantity: calc.openingStockUnits,
            unitCost: item.unitCost,
            gstRate: item.gstPercent || 18,
          };
        }),
        requiredDate: plan.proposedOpeningDate,
        priority: 'bulk',
        notes: `Initial opening stock PO generated from approved Dark Store Plan ${plan.planningId}`,
        createdBy: currentUser.name,
      });

      if (!poRes.success || !poRes.po) {
        throw new Error(poRes.message || 'Unable to create initial supply chain PO.');
      }

      const updated = await markExpansionInventoryPoGenerated(plan.id, {
        itemIds: pending.map((i) => i.id),
        poId: poRes.po.id,
      });
      setSelectedDetail(updated);
      const logs = await fetchExpansionAuditLogs(updated.plan.id, 120);
      setAuditLogs(logs);
      setSuccessBanner(`Generated Initial Purchase Order ${poRes.po.id} for ${pending.length} opening inventory SKUs.`);
    } catch (err: any) {
      setErrorBanner(err?.message || 'Unable to generate initial PO.');
    } finally {
      setSaving(false);
    }
  };

  const planTabs: Array<{ id: WorkspaceTabId; label: string; icon: React.ReactNode }> = [
    { id: 'space', label: 'Space & Area', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'assets', label: 'Fixed Assets', icon: <Wrench className="w-3.5 h-3.5" /> },
    { id: 'capex', label: 'CAPEX & Payments', icon: <Receipt className="w-3.5 h-3.5" /> },
    { id: 'inventory', label: 'Opening Inventory', icon: <Package className="w-3.5 h-3.5" /> },
    { id: 'manpower', label: 'Manpower', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'working_capital', label: 'Working Capital', icon: <Wallet className="w-3.5 h-3.5" /> },
    { id: 'proposal', label: 'Proposal & Forecast', icon: <Calculator className="w-3.5 h-3.5" /> },
    { id: 'workflow', label: 'Workflow & Launch', icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
    { id: 'exports', label: 'Exports (10)', icon: <Download className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-5">
      {authRequired && (
        <ServerAdminSessionUnlockCard
          title="Store Expansion"
          onUnlocked={() => {
            setAuthRequired(false);
            void loadPortfolio(filters);
          }}
        />
      )}

      {errorBanner && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-center justify-between text-xs text-rose-800">
          <span>{errorBanner}</span>
          <button type="button" onClick={() => setErrorBanner('')} className="font-semibold underline ml-3">
            Dismiss
          </button>
        </div>
      )}

      {successBanner && (
        <div className="p-3 bg-teal-50 border border-teal-200 rounded-lg flex items-center justify-between text-xs text-teal-900">
          <span>{successBanner}</span>
          <button type="button" onClick={() => setSuccessBanner('')} className="font-semibold underline ml-3">
            Dismiss
          </button>
        </div>
      )}

      {!selectedDetail ? (
        <ExpansionMasterDashboard
          kpis={kpis}
          items={items}
          filters={filters}
          loading={loading}
          canCreate={canCreate}
          canDelete={canDelete}
          onChangeFilters={setFilters}
          onResetFilters={() => setFilters({})}
          onRefresh={() => void loadPortfolio(filters)}
          onCreateNew={() => {
            setEditingProfilePlan(null);
            setWizardOpen(true);
          }}
          onOpenPlan={(id) => {
            setActiveTab('space');
            void loadPlanDetail(id);
          }}
          onDeletePlan={(id, pid) => void handleDeletePlan(id, pid)}
        />
      ) : (
        <div className="space-y-5">
          {/* Active Plan Header */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedDetail(null)}
                  className="mt-0.5 p-1.5 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md"
                  title="Back to Master Dashboard"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-slate-900">{selectedDetail.plan.planningId}</span>
                    <span className="text-slate-400">·</span>
                    <span className="font-mono text-slate-600">v{selectedDetail.plan.versionNumber}</span>
                    <span className="text-slate-400">·</span>
                    <span className="font-semibold text-teal-700">{selectedDetail.plan.businessModelType}</span>
                    <span className="text-slate-400">·</span>
                    <span className={getStageTextTone(selectedDetail.plan.workflowStage)}>
                      {getStageMeta(selectedDetail.plan.workflowStage).order}. {getStageMeta(selectedDetail.plan.workflowStage).label}
                    </span>
                    {selectedDetail.plan.isLocked && (
                      <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                        <Lock className="w-3 h-3" /> Locked
                      </span>
                    )}
                    {selectedDetail.plan.convertedBranchCode && (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-mono font-semibold">
                        <Building2 className="w-3 h-3" /> Live: {selectedDetail.plan.convertedBranchCode}
                      </span>
                    )}
                  </div>
                  <h2 className="text-base font-bold text-slate-900 mt-0.5">
                    {selectedDetail.plan.proposedStoreName}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedDetail.plan.city}, {selectedDetail.plan.state} ({selectedDetail.plan.pincode}) ·{' '}
                    {selectedDetail.plan.proposedUsableAreaSqft} sq.ft usable · Target Launch {selectedDetail.plan.proposedOpeningDate}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-4 text-xs border-r border-slate-200 pr-4">
                  <div>
                    <div className="text-[10px] text-slate-500 uppercase">Launch Capital</div>
                    <div className="font-mono font-bold text-slate-900">
                      {formatCompactInr(selectedDetail.calculation.financials.totalLaunchCapital)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500 uppercase">Monthly OCF</div>
                    <div className="font-mono font-bold text-teal-700">
                      {formatCompactInr(selectedDetail.calculation.financials.monthlyOperatingCashFlow)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500 uppercase">Net Payback</div>
                    <div className="font-mono font-bold text-slate-900">
                      {selectedDetail.calculation.financials.paybackMonthsNetCash !== null
                        ? `${selectedDetail.calculation.financials.paybackMonthsNetCash} mo`
                        : '—'}
                    </div>
                  </div>
                </div>
                {canEdit && !selectedDetail.plan.isLocked && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProfilePlan(selectedDetail.plan);
                      setWizardOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit Store & Model
                  </button>
                )}
              </div>
            </div>

            {/* Sub-Tab Strip */}
            <div className="flex items-center gap-1 overflow-x-auto pt-2 border-t border-slate-100">
              {planTabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                    activeTab === t.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {t.icon}
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Active Workspace Tab */}
          {activeTab === 'space' && (
            <SpaceAreaPlannerTab
              plan={selectedDetail.plan}
              templates={templates}
              canEdit={canEdit}
              saving={saving}
              onSave={handleUpdatePlan}
              onSaveTemplate={handleSaveTemplate}
            />
          )}

          {activeTab === 'assets' && (
            <FixedAssetPlannerTab
              plan={selectedDetail.plan}
              otherPlans={otherPlans}
              liveAssetRegister={liveRegister}
              canEdit={canEdit}
              saving={saving}
              onSave={handleUpdatePlan}
              onCopyFromPlan={(srcId) => handleCopySection(srcId, 'fixedAssets')}
              onConvertAssetsToRegister={handleConvertAssetsToRegister}
            />
          )}

          {activeTab === 'capex' && (
            <CapexInvestmentPlannerTab
              plan={selectedDetail.plan}
              canEdit={canEdit}
              saving={saving}
              onSave={handleUpdatePlan}
            />
          )}

          {activeTab === 'inventory' && (
            <InventoryStockPlannerTab
              plan={selectedDetail.plan}
              otherPlans={otherPlans}
              canEdit={canEdit}
              saving={saving}
              onSave={handleUpdatePlan}
              onCopyFromPlan={(srcId) => handleCopySection(srcId, 'inventoryItems')}
              onGenerateInitialPos={(pending) => handleGenerateInitialPos(pending)}
            />
          )}

          {activeTab === 'manpower' && (
            <ManpowerPlannerTab
              plan={selectedDetail.plan}
              canEdit={canEdit}
              saving={saving}
              onSave={handleUpdatePlan}
            />
          )}

          {activeTab === 'working_capital' && (
            <WorkingCapitalPlannerTab
              plan={selectedDetail.plan}
              canEdit={canEdit}
              saving={saving}
              onSave={handleUpdatePlan}
            />
          )}

          {activeTab === 'proposal' && (
            <FranchiseProposalCompareTab
              plan={selectedDetail.plan}
              serverCalculation={selectedDetail.calculation}
              serverComparison={selectedDetail.modelComparison}
              internalFinancialsRedacted={selectedDetail.internalFinancialsRedacted}
              canEdit={canEdit}
              saving={saving}
              onSave={handleUpdatePlan}
            />
          )}

          {activeTab === 'workflow' && (
            <StoreWorkflowApprovalTab
              plan={selectedDetail.plan}
              auditLogs={auditLogs}
              canEdit={canEdit}
              canApprove={canApprove}
              saving={saving}
              onTransitionStage={handleWorkflowTransition}
              onConvertToLiveStore={handleConvertToLiveStore}
              onConvertAssetsToRegister={handleConvertAssetsToRegister}
              onGenerateInitialPos={() => handleGenerateInitialPos()}
            />
          )}

          {activeTab === 'exports' && (
            <ExpansionExportsTab
              plan={selectedDetail.plan}
              canExport={canExport}
              internalFinancialsRedacted={selectedDetail.internalFinancialsRedacted}
            />
          )}
        </div>
      )}

      {wizardOpen && (
        <StorePlanWizardModal
          initialPlan={editingProfilePlan}
          submitting={saving}
          onClose={() => {
            setWizardOpen(false);
            setEditingProfilePlan(null);
          }}
          onSubmit={handleWizardSubmit}
        />
      )}
    </div>
  );
};

export default DarkStoreExpansionHub;
