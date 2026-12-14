// ============================================================================
// DARK STORE EXPANSION, INVESTMENT & FRANCHISE PLANNING MODULE — DOMAIN TYPES
// Shared across Frontend (React 19) and Backend (Node.js 22 / Express 5)
// ============================================================================

export type DarkStoreBusinessModelType = 'COCO' | 'FOFO' | 'FOCO' | 'CUSTOM';

export type ResponsibilityParty = 'company' | 'franchisee' | 'shared';

export type WorkflowStageId =
  | 'draft'
  | 'area_planning'
  | 'asset_planning'
  | 'investment_planning'
  | 'inventory_planning'
  | 'manpower_planning'
  | 'financial_review'
  | 'management_approval'
  | 'franchise_proposal_sent'
  | 'negotiation'
  | 'approved'
  | 'store_setup_in_progress'
  | 'ready_to_launch'
  | 'live'
  | 'rejected';

export interface WorkflowStageMeta {
  id: WorkflowStageId;
  order: number;
  label: string;
  department: string;
  description: string;
}

export const WORKFLOW_STAGES: WorkflowStageMeta[] = [
  { id: 'draft', order: 1, label: 'Draft', department: 'Expansion', description: 'Initial store concept and location capture.' },
  { id: 'area_planning', order: 2, label: 'Area Planning', department: 'Operations', description: 'Usable space allocation across operational zones.' },
  { id: 'asset_planning', order: 3, label: 'Asset Planning', department: 'Assets', description: 'Fixed assets, racking, cold chain, IT, and ITC eligibility.' },
  { id: 'investment_planning', order: 4, label: 'Investment Planning', department: 'Finance', description: 'One-time CAPEX, deposits, and vendor payment schedule.' },
  { id: 'inventory_planning', order: 5, label: 'Inventory Planning', department: 'Supply Chain', description: 'SKU opening stock, MOQ, case pack, and reorder levels.' },
  { id: 'manpower_planning', order: 6, label: 'Manpower Planning', department: 'Operations / HR', description: 'Shift coverage, workload sizing, and statutory payroll.' },
  { id: 'financial_review', order: 7, label: 'Financial Review', department: 'Finance', description: 'Working capital, P&L, cash flow, break-even, and payback audit.' },
  { id: 'management_approval', order: 8, label: 'Management Approval', department: 'Executive', description: 'Executive review of capital outlay and business model.' },
  { id: 'franchise_proposal_sent', order: 9, label: 'Franchise Proposal Sent', department: 'Franchise', description: 'Commercial proposal shared with prospective franchise partner.' },
  { id: 'negotiation', order: 10, label: 'Negotiation', department: 'Franchise / Legal', description: 'Commercial term adjustments and agreement alignment.' },
  { id: 'approved', order: 11, label: 'Approved', department: 'Executive', description: 'Formally approved for capital release and store setup.' },
  { id: 'store_setup_in_progress', order: 12, label: 'Store Setup in Progress', department: 'Projects', description: 'Civil work, asset installation, hiring, and initial stock POs.' },
  { id: 'ready_to_launch', order: 13, label: 'Ready to Launch', department: 'Operations', description: 'Pre-opening audit passed; ready to convert to live outlet.' },
  { id: 'live', order: 14, label: 'Live', department: 'Operations', description: 'Converted into active Javed Electronics store/outlet.' },
  { id: 'rejected', order: 15, label: 'Rejected', department: 'Executive', description: 'Proposal declined or deferred.' },
];

export const APPROVED_LAUNCH_STAGES: WorkflowStageId[] = [
  'approved',
  'store_setup_in_progress',
  'ready_to_launch',
  'live',
];

// ============================================================================
// MODULE 1: CONFIGURABLE OWNERSHIP & COMMERCIAL RESPONSIBILITY MATRIX
// ============================================================================

export interface BusinessResponsibilityMatrix {
  assetOwnership: ResponsibilityParty;
  leaseResponsibility: ResponsibilityParty;
  setupInvestmentResponsibility: ResponsibilityParty;
  openingInventoryFunding: ResponsibilityParty;
  manpowerResponsibility: ResponsibilityParty;
  dailyOperationsResponsibility: ResponsibilityParty;
  technologyResponsibility: ResponsibilityParty;
  marketingResponsibility: ResponsibilityParty;
  maintenanceResponsibility: ResponsibilityParty;
  utilitiesResponsibility: ResponsibilityParty;
  revenueCollectionParty: ResponsibilityParty;
  profitSharingCompanyPercent: number;
  profitSharingFranchiseePercent: number;
  royaltyPercentOnSales: number;
  platformTechFeePercent: number;
  monthlyFixedPlatformFee: number;
  franchiseFeeOneTime: number;
  refundableSecurityDeposit: number;
  agreementDurationMonths: number;
  customNotes: string;
}

export function createDefaultResponsibilityMatrix(
  model: DarkStoreBusinessModelType
): BusinessResponsibilityMatrix {
  if (model === 'FOFO') {
    return {
      assetOwnership: 'franchisee',
      leaseResponsibility: 'franchisee',
      setupInvestmentResponsibility: 'franchisee',
      openingInventoryFunding: 'franchisee',
      manpowerResponsibility: 'franchisee',
      dailyOperationsResponsibility: 'franchisee',
      technologyResponsibility: 'company',
      marketingResponsibility: 'shared',
      maintenanceResponsibility: 'franchisee',
      utilitiesResponsibility: 'franchisee',
      revenueCollectionParty: 'company',
      profitSharingCompanyPercent: 0,
      profitSharingFranchiseePercent: 100,
      royaltyPercentOnSales: 0,
      platformTechFeePercent: 0,
      monthlyFixedPlatformFee: 0,
      franchiseFeeOneTime: 0,
      refundableSecurityDeposit: 0,
      agreementDurationMonths: 60,
      customNotes: '',
    };
  }
  if (model === 'FOCO') {
    return {
      assetOwnership: 'franchisee',
      leaseResponsibility: 'franchisee',
      setupInvestmentResponsibility: 'franchisee',
      openingInventoryFunding: 'franchisee',
      manpowerResponsibility: 'company',
      dailyOperationsResponsibility: 'company',
      technologyResponsibility: 'company',
      marketingResponsibility: 'company',
      maintenanceResponsibility: 'shared',
      utilitiesResponsibility: 'franchisee',
      revenueCollectionParty: 'company',
      profitSharingCompanyPercent: 0,
      profitSharingFranchiseePercent: 100,
      royaltyPercentOnSales: 0,
      platformTechFeePercent: 0,
      monthlyFixedPlatformFee: 0,
      franchiseFeeOneTime: 0,
      refundableSecurityDeposit: 0,
      agreementDurationMonths: 60,
      customNotes: '',
    };
  }
  if (model === 'CUSTOM') {
    return {
      assetOwnership: 'shared',
      leaseResponsibility: 'shared',
      setupInvestmentResponsibility: 'shared',
      openingInventoryFunding: 'shared',
      manpowerResponsibility: 'shared',
      dailyOperationsResponsibility: 'shared',
      technologyResponsibility: 'company',
      marketingResponsibility: 'shared',
      maintenanceResponsibility: 'shared',
      utilitiesResponsibility: 'shared',
      revenueCollectionParty: 'company',
      profitSharingCompanyPercent: 50,
      profitSharingFranchiseePercent: 50,
      royaltyPercentOnSales: 0,
      platformTechFeePercent: 0,
      monthlyFixedPlatformFee: 0,
      franchiseFeeOneTime: 0,
      refundableSecurityDeposit: 0,
      agreementDurationMonths: 36,
      customNotes: '',
    };
  }
  // COCO
  return {
    assetOwnership: 'company',
    leaseResponsibility: 'company',
    setupInvestmentResponsibility: 'company',
    openingInventoryFunding: 'company',
    manpowerResponsibility: 'company',
    dailyOperationsResponsibility: 'company',
    technologyResponsibility: 'company',
    marketingResponsibility: 'company',
    maintenanceResponsibility: 'company',
    utilitiesResponsibility: 'company',
    revenueCollectionParty: 'company',
    profitSharingCompanyPercent: 100,
    profitSharingFranchiseePercent: 0,
    royaltyPercentOnSales: 0,
    platformTechFeePercent: 0,
    monthlyFixedPlatformFee: 0,
    franchiseFeeOneTime: 0,
    refundableSecurityDeposit: 0,
    agreementDurationMonths: 60,
    customNotes: '',
  };
}

// ============================================================================
// MODULE 2: STORE AREA DEFINITION & SPACE PLANNING (20 CONFIGURABLE ZONES)
// ============================================================================

export type AreaZoneGroup = 'storage' | 'operational' | 'temperature_controlled' | 'support';

export interface AreaCategoryDefinition {
  code: string;
  label: string;
  defaultGroup: AreaZoneGroup;
}

export const AREA_CATEGORIES: AreaCategoryDefinition[] = [
  { code: 'ambient_racking', label: 'Ambient Racking & Fast-Pick Aisles', defaultGroup: 'storage' },
  { code: 'bulk_pallet_storage', label: 'Bulk Reserve & Pallet Storage', defaultGroup: 'storage' },
  { code: 'high_value_cage', label: 'High-Value Electronics Security Cage', defaultGroup: 'storage' },
  { code: 'chilled_storage', label: 'Chilled Storage (2°C–8°C)', defaultGroup: 'temperature_controlled' },
  { code: 'frozen_storage', label: 'Frozen Cold Room (-18°C)', defaultGroup: 'temperature_controlled' },
  { code: 'fresh_produce_dairy', label: 'Fresh Produce & Dairy Conditioning', defaultGroup: 'temperature_controlled' },
  { code: 'inbound_receiving_dock', label: 'Inbound Receiving & Unloading Dock', defaultGroup: 'operational' },
  { code: 'qc_staging_putaway', label: 'Quality Check & Putaway Staging', defaultGroup: 'operational' },
  { code: 'picking_sorting_zone', label: 'Order Picking & Consolidation Zone', defaultGroup: 'operational' },
  { code: 'packing_station_area', label: 'Packing Benches & Consumables Bay', defaultGroup: 'operational' },
  { code: 'dispatch_handover_bay', label: 'Dispatch Staging & Rider Handover Bay', defaultGroup: 'operational' },
  { code: 'returns_rto_quarantine', label: 'Returns, RTO & Damage Quarantine', defaultGroup: 'operational' },
  { code: 'rider_waiting_parking', label: 'Rider Waiting & EV Charging / Parking', defaultGroup: 'support' },
  { code: 'customer_pickup_counter', label: 'Walk-in / Self-Pickup Counter (Optional)', defaultGroup: 'operational' },
  { code: 'manager_office_it', label: 'Store Manager Cabin & IT Server Rack', defaultGroup: 'support' },
  { code: 'staff_break_locker', label: 'Staff Locker, Restroom & Break Area', defaultGroup: 'support' },
  { code: 'electrical_dg_ups', label: 'Electrical Panel, UPS & Battery Room', defaultGroup: 'support' },
  { code: 'packaging_material_store', label: 'Packaging Cartons & Polybag Store', defaultGroup: 'storage' },
  { code: 'waste_housekeeping', label: 'Waste Segregation & Housekeeping Room', defaultGroup: 'support' },
  { code: 'circulation_aisles', label: 'Main Circulation & Emergency Corridors', defaultGroup: 'support' },
];

export interface AreaAllocationItem {
  id: string;
  categoryCode: string;
  categoryLabel: string;
  zoneGroup: AreaZoneGroup;
  lengthFt: number;
  widthFt: number;
  areaSqft: number;
  areaSqm: number;
  capacityNotes: string;
  relatedAssetIds: string[];
  notes: string;
}

export interface StoreAreaTemplate {
  id: string;
  name: string;
  description: string;
  storeCategory: string;
  recommendedUsableSqft: number;
  zones: Array<{
    categoryCode: string;
    categoryLabel: string;
    zoneGroup: AreaZoneGroup;
    percentOfUsable: number;
    capacityNotes: string;
  }>;
  createdBy: string;
  createdAt: string;
}

// ============================================================================
// MODULE 3: FIXED ASSET PLANNER (8 CATEGORIES A–H) & ASSET REGISTER
// ============================================================================

export type FixedAssetCategoryGroup =
  | 'storage_infrastructure'
  | 'cold_chain_equipment'
  | 'it_technology'
  | 'electrical_infrastructure'
  | 'safety_security'
  | 'operational_equipment'
  | 'office_equipment'
  | 'civil_interior';

export const FIXED_ASSET_CATEGORIES: Array<{
  id: FixedAssetCategoryGroup;
  code: string;
  label: string;
  examples: string;
}> = [
  { id: 'storage_infrastructure', code: 'A', label: 'Storage Infrastructure', examples: 'Slotted-angle racks, heavy-duty pallet racks, plastic crates, bins' },
  { id: 'cold_chain_equipment', code: 'B', label: 'Cold Chain Equipment', examples: 'Visi coolers, deep freezers, walk-in chiller, insulated crates, temp loggers' },
  { id: 'it_technology', code: 'C', label: 'IT & Technology', examples: 'POS/WMS terminals, handheld barcode scanners, thermal printers, routers, biometric' },
  { id: 'electrical_infrastructure', code: 'D', label: 'Electrical & Infrastructure', examples: 'Air conditioning, UPS/inverter bank, DG set, LED high-bay lighting, DB panels' },
  { id: 'safety_security', code: 'E', label: 'Safety & Security', examples: 'CCTV NVR/cameras, fire extinguishers, smoke detectors, access control, safe' },
  { id: 'operational_equipment', code: 'F', label: 'Operational Equipment', examples: 'Packing tables, weighing scales, picking trolleys, pallet jacks, ladders' },
  { id: 'office_equipment', code: 'G', label: 'Office Equipment', examples: 'Manager desk, chairs, lockers, notice board, water dispenser, microwave' },
  { id: 'civil_interior', code: 'H', label: 'Civil & Interior Works', examples: 'Epoxy flooring, partition walls, false ceiling, loading ramp, signage' },
];

export interface FixedAssetPlanItem {
  id: string;
  categoryGroup: FixedAssetCategoryGroup;
  assetName: string;
  specification: string;
  unitCost: number;
  quantity: number;
  gstPercent: number;
  gstInputCreditEligible: boolean;
  transportCost: number;
  installationCost: number;
  otherCharges: number;
  ownershipParty: ResponsibilityParty;
  fundingParty: ResponsibilityParty;
  companyFundingPercent: number;
  vendorName: string;
  usefulLifeMonths: number;
  areaAllocationId?: string;
  isConvertedToRegister?: boolean;
  notes: string;
}

export interface LiveBranchFixedAsset {
  id: string;
  assetTag: string;
  branchId: string;
  branchName: string;
  sourcePlanId: string;
  sourcePlanAssetId: string;
  categoryGroup: FixedAssetCategoryGroup;
  assetName: string;
  specification: string;
  quantity: number;
  capitalizedCost: number;
  recoverableGstItc: number;
  ownershipParty: ResponsibilityParty;
  fundingParty: ResponsibilityParty;
  vendorName: string;
  usefulLifeMonths: number;
  commissionDate: string;
  status: 'active' | 'maintenance' | 'retired' | 'transferred';
  createdBy: string;
  createdAt: string;
}

// ============================================================================
// MODULE 4: ONE-TIME INVESTMENT / CAPEX PLANNER (22 CATEGORIES) & PAYMENTS
// ============================================================================

export const CAPEX_CATEGORIES: Array<{
  code: string;
  label: string;
  defaultClassification: 'capex' | 'opex';
  defaultRefundable: boolean;
}> = [
  { code: 'property_security_deposit', label: 'Property Lease Security Deposit', defaultClassification: 'capex', defaultRefundable: true },
  { code: 'advance_rent', label: 'Advance Rent (Pre-Opening)', defaultClassification: 'opex', defaultRefundable: false },
  { code: 'brokerage_legal_lease', label: 'Property Brokerage & Lease Registration', defaultClassification: 'opex', defaultRefundable: false },
  { code: 'civil_structural_mod', label: 'Civil Structural Modifications', defaultClassification: 'capex', defaultRefundable: false },
  { code: 'flooring_epoxy', label: 'Epoxy / Industrial Flooring', defaultClassification: 'capex', defaultRefundable: false },
  { code: 'electrical_load_sanction', label: 'Electrical Load Sanction & Meter Deposit', defaultClassification: 'capex', defaultRefundable: true },
  { code: 'hvac_ducting_install', label: 'HVAC / Exhaust Ducting Setup', defaultClassification: 'capex', defaultRefundable: false },
  { code: 'plumbing_drainage', label: 'Plumbing, Water & Cold-Room Drainage', defaultClassification: 'capex', defaultRefundable: false },
  { code: 'fire_noc_setup', label: 'Fire Safety Compliance & NOC', defaultClassification: 'capex', defaultRefundable: false },
  { code: 'fssai_trade_licenses', label: 'FSSAI, Shop & Establishment, Trade Licenses', defaultClassification: 'opex', defaultRefundable: false },
  { code: 'gst_legal_registration', label: 'GST Additional Place / Legal Compliance Fees', defaultClassification: 'opex', defaultRefundable: false },
  { code: 'exterior_branding_signage', label: 'Store Facade, Signage & Branding', defaultClassification: 'capex', defaultRefundable: false },
  { code: 'internet_leased_line', label: 'Broadband / Dual ISP Installation', defaultClassification: 'opex', defaultRefundable: false },
  { code: 'wms_pos_onboarding', label: 'WMS / POS Software Setup & Hardware Staging', defaultClassification: 'opex', defaultRefundable: false },
  { code: 'initial_packaging_consumables', label: 'Initial Launch Packaging & Consumables Kit', defaultClassification: 'opex', defaultRefundable: false },
  { code: 'staff_hiring_training', label: 'Pre-Launch Staff Hiring, Uniforms & Training', defaultClassification: 'opex', defaultRefundable: false },
  { code: 'launch_local_marketing', label: 'Hyperlocal Launch Marketing & BTL Flyers', defaultClassification: 'opex', defaultRefundable: false },
  { code: 'franchise_onboarding_fee', label: 'One-Time Franchise / Brand Onboarding Fee', defaultClassification: 'capex', defaultRefundable: false },
  { code: 'franchise_security_deposit', label: 'Franchise Performance Security Deposit', defaultClassification: 'capex', defaultRefundable: true },
  { code: 'pest_control_deep_clean', label: 'Pre-Opening Deep Cleaning & Pest Control', defaultClassification: 'opex', defaultRefundable: false },
  { code: 'insurance_first_year', label: 'Store Asset & Inventory Insurance (Year 1)', defaultClassification: 'opex', defaultRefundable: false },
  { code: 'project_contingency', label: 'Project Setup Contingency Reserve', defaultClassification: 'capex', defaultRefundable: false },
];

export interface OneTimeInvestmentItem {
  id: string;
  categoryCode: string;
  categoryLabel: string;
  description: string;
  classification: 'capex' | 'opex';
  isRefundable: boolean;
  includedInFixedAssets: boolean;
  linkedFixedAssetId?: string;
  baseAmount: number;
  gstPercent: number;
  gstInputCreditEligible: boolean;
  fundingParty: ResponsibilityParty;
  companyFundingPercent: number;
  vendorName: string;
  notes: string;
}

export interface VendorPaymentScheduleItem {
  id: string;
  capexItemId?: string;
  fixedAssetId?: string;
  vendorName: string;
  milestoneLabel: string;
  advanceAmount: number;
  balanceAmount: number;
  dueDate: string;
  paymentStatus: 'scheduled' | 'advance_paid' | 'paid' | 'overdue' | 'cancelled';
  proofReference: string;
  notes: string;
}

// ============================================================================
// MODULE 5: MINIMUM INVENTORY & OPENING STOCK PLANNER
// ============================================================================

export type InventoryDemandSource =
  | 'manual'
  | 'historical_store'
  | 'comparable_store'
  | 'daily_order_estimate'
  | 'excel_upload'
  | 'ai_adjusted_forecast';

export type InventoryStorageClass = 'ambient' | 'chilled' | 'frozen' | 'high_value';

export interface InventoryPlanItem {
  id: string;
  productId?: string;
  sku: string;
  productName: string;
  category: string;
  demandSource: InventoryDemandSource;
  avgDailyDemand: number;
  leadTimeDays: number;
  minStockDays: number;
  safetyStockDays: number;
  openingStockDays: number;
  maxStockDays: number;
  moq: number;
  casePackSize: number;
  storageClass: InventoryStorageClass;
  unitCost: number;
  sellingPrice: number;
  gstPercent: number;
  gstInputCreditEligible: boolean;
  fundingParty: ResponsibilityParty;
  companyFundingPercent: number;
  supplierId?: string;
  supplierName: string;
  shelfLifeDays?: number;
  poGeneratedId?: string;
}

// ============================================================================
// MODULE 6: MANPOWER PLANNER (16 DARK STORE ROLES)
// ============================================================================

export const DARK_STORE_ROLES: Array<{
  code: string;
  title: string;
  department: string;
  workloadDriven: boolean;
}> = [
  { code: 'store_manager', title: 'Dark Store Manager', department: 'Leadership', workloadDriven: false },
  { code: 'assistant_store_manager', title: 'Assistant Store Manager / Shift Lead', department: 'Leadership', workloadDriven: false },
  { code: 'inventory_controller', title: 'Inventory & Audit Controller', department: 'Inventory', workloadDriven: false },
  { code: 'inbound_receiver', title: 'Inbound / GRN Receiving Executive', department: 'Inbound', workloadDriven: true },
  { code: 'putaway_associate', title: 'Putaway & Bin Replenishment Associate', department: 'Inventory', workloadDriven: true },
  { code: 'order_picker', title: 'Order Picker', department: 'Fulfillment', workloadDriven: true },
  { code: 'order_packer', title: 'Order Packer & Quality Checker', department: 'Fulfillment', workloadDriven: true },
  { code: 'dispatch_coordinator', title: 'Dispatch & Rider Captain', department: 'Dispatch', workloadDriven: true },
  { code: 'cold_chain_operator', title: 'Cold-Chain & Perishables Executive', department: 'Cold Chain', workloadDriven: true },
  { code: 'high_value_custodian', title: 'High-Value Electronics Custodian', department: 'Security', workloadDriven: false },
  { code: 'returns_rto_executive', title: 'Returns, RTO & Reverse QC Executive', department: 'Operations', workloadDriven: true },
  { code: 'pos_billing_operator', title: 'POS / Counter Pickup Operator', department: 'Operations', workloadDriven: false },
  { code: 'cash_reconciliation_clerk', title: 'COD & Cash Reconciliation Executive', department: 'Finance Ops', workloadDriven: false },
  { code: 'security_guard', title: 'Security Guard (24x7 / Shift)', department: 'Security', workloadDriven: false },
  { code: 'housekeeping_loader', title: 'Housekeeping & Material Loader', department: 'Support', workloadDriven: false },
  { code: 'delivery_rider_captive', title: 'Dedicated Delivery Rider (If Captive)', department: 'Last Mile', workloadDriven: true },
];

export interface ManpowerPlanItem {
  id: string;
  roleCode: string;
  roleTitle: string;
  department: string;
  shiftMorning: number;
  shiftAfternoon: number;
  shiftEvening: number;
  shiftNight: number;
  shiftDurationHours: number;
  weeklyHoursPerStaff: number;
  absenteeismPercent: number;
  sizingMode: 'shift_hours' | 'productivity_workload' | 'max_of_both';
  ordersPerStaffPerShift: number;
  peakHourMultiplier: number;
  manualOverrideHeadcount?: number | null;
  overrideReason: string;
  monthlyBaseSalary: number;
  statutoryPercent: number;
  monthlyOvertimeBudget: number;
  monthlyIncentiveBudget: number;
  isOutsourced: boolean;
  outsourcedAgencyFeePercent: number;
  fundingParty: ResponsibilityParty;
  companyFundingPercent: number;
}

// ============================================================================
// MODULE 7 & 8: WORKING CAPITAL & FINANCIAL FORECAST CONFIG
// ============================================================================

export type WorkingCapitalHorizonDays = 15 | 30 | 45 | 60;

export interface WorkingCapitalConfig {
  horizonDays: WorkingCapitalHorizonDays;
  customerReceivableDays: number;
  supplierCreditDays: number;
  replenishmentBufferDays: number;
  emergencyBufferPercent: number;
  fundingParty: ResponsibilityParty;
  companyFundingPercent: number;
}

export interface MonthlyOperatingAssumptions {
  grossMarginPercent: number;
  monthlyRent: number;
  monthlyUtilities: number;
  monthlyMarketing: number;
  monthlyMaintenance: number;
  monthlyTechSoftware: number;
  monthlyOtherOpex: number;
  variableDeliveryCostPerOrder: number;
  variablePackagingCostPerOrder: number;
  paymentGatewayFeePercent: number;
  gstItcMonthlyOffsetLimitPercent: number;
  rentFundingParty: ResponsibilityParty;
  utilitiesFundingParty: ResponsibilityParty;
  marketingFundingParty: ResponsibilityParty;
  maintenanceFundingParty: ResponsibilityParty;
  techFundingParty: ResponsibilityParty;
  otherOpexFundingParty: ResponsibilityParty;
}

// ============================================================================
// MODULE 10: WORKFLOW & AUDIT TRAIL
// ============================================================================

export interface WorkflowAttachmentRef {
  id: string;
  fileName: string;
  urlOrRef: string;
  uploadedAt: string;
}

export interface WorkflowHistoryEntry {
  id: string;
  planId: string;
  fromStage: WorkflowStageId;
  toStage: WorkflowStageId;
  department: string;
  responsiblePerson: string;
  remarks: string;
  attachments: WorkflowAttachmentRef[];
  actorId: string;
  actorName: string;
  actorRole: string;
  createdAt: string;
}

export interface DarkStoreAuditEntry {
  id: string;
  planId?: string;
  planningId?: string;
  action: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  details: Record<string, unknown>;
  createdAt: string;
}

// ============================================================================
// MASTER DARK STORE PLAN RECORD
// ============================================================================

export interface DarkStorePlan {
  id: string;
  planningId: string;
  versionNumber: number;
  proposedStoreName: string;
  storeCode: string;
  city: string;
  state: string;
  district: string;
  pincode: string;
  completeAddress: string;
  latitude?: number | null;
  longitude?: number | null;
  storeManagerName?: string;
  proposedOpeningDate: string;
  storeCategory: string;
  operatingHoursOpen: string;
  operatingHoursClose: string;
  operatingHoursPerDay: number;
  operatingDaysPerWeek: number;
  numberOfShifts: number;
  deliveryServiceRadiusKm: number;
  expectedDailyOrders: number;
  expectedMonthlyOrders: number;
  expectedAov: number;
  expectedMonthlySales: number;
  proposedTotalAreaSqft: number;
  proposedUsableAreaSqft: number;
  businessModelType: DarkStoreBusinessModelType;
  customModelLabel?: string;
  responsibilityMatrix: BusinessResponsibilityMatrix;
  areaAllocations: AreaAllocationItem[];
  fixedAssets: FixedAssetPlanItem[];
  capexItems: OneTimeInvestmentItem[];
  vendorPayments: VendorPaymentScheduleItem[];
  inventoryItems: InventoryPlanItem[];
  manpowerPlans: ManpowerPlanItem[];
  workingCapitalConfig: WorkingCapitalConfig;
  operatingAssumptions: MonthlyOperatingAssumptions;
  workflowStage: WorkflowStageId;
  isLocked: boolean;
  lockedAt?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  convertedBranchId?: string | null;
  convertedBranchCode?: string | null;
  convertedAt?: string | null;
  workflowHistory: WorkflowHistoryEntry[];
  createdById: string;
  createdByName: string;
  updatedById?: string;
  updatedByName?: string;
  createdAt: string;
  updatedAt: string;
}

export type ExpansionReportType =
  | 'complete_investment_pdf'
  | 'franchise_proposal_pdf'
  | 'area_space_pdf'
  | 'fixed_asset_pdf'
  | 'manpower_plan_pdf'
  | 'financial_projection_pdf'
  | 'fixed_assets_xlsx'
  | 'opening_inventory_xlsx'
  | 'manpower_sheet_xlsx'
  | 'complete_financial_model_xlsx';
