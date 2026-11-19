import { ProductCategory } from './index';

export type SupplyChainPOType = 'mother_hub' | 'b2b_dealer';

export type SupplyChainPOStatus =
  | 'draft'
  | 'submitted'
  | 'accepted'
  | 'packed'
  | 'dispatched'
  | 'receiving'
  | 'received'
  | 'settled'
  | 'cancelled';

export type SupplyChainPaymentStatus = 'unpaid' | 'partial' | 'settled';

export interface MotherHub {
  id: string; // e.g. 'hub_lucknow_central'
  code: string; // 'MH-LKO-01'
  name: string; // 'Javed Electronics Central Mother Hub (Amausi Logistics Park)'
  shortName: string; // 'Amausi Central Mother Hub'
  city: string; // 'Lucknow'
  district?: string;
  state?: string;
  address: string; // 'Plot 42-48, Amausi Industrial Area, Airport Road, Lucknow'
  gstin: string; // '09AAAFJ1234F1Z8'
  pincode: string; // '226008'
  phone: string; // '+91 98390 12345'
  email: string; // 'motherhub.lko@javedelectronics.com'
  managerName: string; // 'Afzal Khan'
  totalCapacityPallets: number; // e.g. 5000
  occupiedPallets: number; // e.g. 3420
  activeVehiclesCount: number; // e.g. 12
  serviceableOutlets: string[]; // Outlet IDs served by this Mother Hub
  bankDetails: {
    bankName: string;
    accountHolderName: string;
    accountNumber: string;
    ifscCode: string;
    accountType: 'current' | 'escrow';
    upiId: string;
  };
  settlementBalance: number; // Outstanding amount owed from store PO receipts
}

export interface B2BDealer {
  id: string; // e.g. 'dealer_samsung_north'
  code: string; // 'B2B-SAM-01'
  name: string; // 'Samsung India Electronics Authorised Regional Distributor'
  shortName: string; // 'Samsung North DC'
  categories: ProductCategory[];
  gstin: string; // '09AABCS1429M1ZB'
  city: string;
  district?: string;
  state?: string;
  address: string;
  contactPerson: string;
  phone: string;
  email: string;
  creditTermDays: number; // 0 for immediate, 15, 30 days
  paymentModePreferred: 'rtgs_neft' | 'bank_transfer' | 'cheque' | 'upi';
  bankDetails: {
    bankName: string;
    accountHolderName: string;
    accountNumber: string;
    ifscCode: string;
    upiId: string;
  };
  currentOutstanding: number;
  status: 'active' | 'suspended';
  rating: number; // e.g. 4.9
}

export interface SupplyChainPOItem {
  id: string;
  productId: string;
  sku: string;
  barcode: string;
  productName: string;
  category: ProductCategory;
  orderedQuantity: number;
  packedQuantity?: number;
  receivedQuantity?: number;
  damagedQuantity?: number;
  unitCost: number;
  gstRate: number; // e.g. 18
  taxAmount: number;
  totalAmount: number;
}

export interface SupplyChainPackingDetails {
  boxCount: number;
  boxType: 'Heavy Duty Master Carton' | 'Pallet Shrink Wrap' | 'Security Crate' | 'Standard Parcel';
  grossWeightKg: number;
  securitySealNo: string;
  packerName: string;
  packedAt: string;
  packingNotes?: string;
}

export interface SupplyChainDispatchDetails {
  vehicleNo: string; // e.g. 'UP-32-JE-4921'
  driverName: string; // 'Ramesh Chandra'
  driverPhone: string; // '+91 94150 99882'
  carrierName: string; // 'Javed Dedicated Fleet' | 'BlueDart Supply Chain' | 'Delhivery Freight'
  awbOrEwbNo: string; // E-Way Bill / AWB No. e.g. 'EWB-2918291039'
  outwardChallanNo: string; // e.g. 'CHL-2026-9041'
  dispatchedAt: string;
  dispatchedBy: string;
  trackingUrl?: string;
  expectedArrivalDate: string;
}

export interface SupplyChainGRNDetails {
  grnNumber: string; // e.g. 'GRN-2026-0042'
  receivedAt: string;
  receivedBy: string; // Staff name
  dockNumber: string; // e.g. 'Dock-02'
  totalUnitsOrdered: number;
  totalUnitsReceived: number;
  totalUnitsAccepted: number;
  totalUnitsDamaged: number;
  verifiedPayableAmount: number; // verified total based on accepted units
  inspectorNotes?: string;
}

export interface SupplyChainSettlementDetails {
  settlementVoucherNo: string; // e.g. 'VCHR-2026-0091'
  paymentMode: 'bank_transfer' | 'rtgs_neft' | 'cheque' | 'upi' | 'internal_ledger';
  transactionRef: string; // UTR No. or Cheque No.
  paidAmount: number;
  settledAt: string;
  settledBy: string;
  payerAccount: string;
  notes?: string;
  receiptUrl?: string;
}

export interface SupplyChainPO {
  id: string; // e.g. 'PO-2026-MH-0104' or 'PO-2026-B2B-0082'
  poType: SupplyChainPOType;
  sourceId: string; // Mother Hub ID or B2B Dealer ID
  sourceName: string;
  sourceType: 'mother_hub' | 'b2b_dealer';
  destinationType: 'store' | 'warehouse';
  destinationId: string; // Outlet ID or Warehouse ID
  destinationName: string;
  destinationAddress?: string;
  items: SupplyChainPOItem[];
  totalQuantity: number;
  subtotal: number;
  taxTotal: number;
  grandTotal: number;
  status: SupplyChainPOStatus;
  paymentStatus: SupplyChainPaymentStatus;
  settledAmount: number;
  createdAt: string;
  createdBy: string;
  requiredDate: string;
  priority: 'standard' | 'urgent' | 'bulk';
  notes?: string;
  // Workflow timestamps & payload
  assignedOperatorId?: string;
  assignedOperatorName?: string;
  acceptedAt?: string;
  acceptedBy?: string;
  picklistId?: string;
  totIds?: string[];
  grnId?: string;
  packingDetails?: SupplyChainPackingDetails;
  dispatchDetails?: SupplyChainDispatchDetails;
  grnDetails?: SupplyChainGRNDetails;
  settlementDetails?: SupplyChainSettlementDetails;
}

export type MotherHubTotStatus =
  | 'created'
  | 'picklist_assigned'
  | 'picking'
  | 'picked'
  | 'packed'
  | 'dispatched_to_store'
  | 'receiving_started'
  | 'received'
  | 'putaway_in_progress'
  | 'putaway_completed';

export interface MotherHubTotItem {
  id: string;
  productId: string;
  sku: string;
  barcode: string;
  productName: string;
  category: ProductCategory;
  orderedQty: number;
  pickedQty: number;
  isPicked: boolean;
  receivedQty: number;
  putawayQty: number;
  damagedQty: number;
  shortQty: number;
  damageReason?: string;
  shortReason?: string;
  suggestedBinId?: string;
  suggestedBinCode?: string;
  scannedBinCode?: string;
  isPutawayCompleted?: boolean;
  putawayAt?: string;
  putawayBy?: string;
}

export interface MotherHubTot {
  id: string;
  totCode: string; // e.g., 'TOT-MH-1001'
  motherHubId: string;
  motherHubName: string;
  poId: string;
  picklistId?: string;
  destinationStoreId: string;
  destinationStoreName: string;
  grnId?: string; // Generated when Mother Hub marks Dispatched to Store
  status: MotherHubTotStatus;
  assignedPackerId?: string;
  assignedPackerName?: string;
  createdAt: string;
  createdBy: string;
  packedAt?: string;
  packedBy?: string;
  dispatchedAt?: string;
  dispatchedBy?: string;
  receivingStartedAt?: string;
  receivingStartedBy?: string;
  receivedAt?: string;
  receivedBy?: string;
  putawayStartedAt?: string;
  putawayCompletedAt?: string;
  putawayCompletedBy?: string;
  items: MotherHubTotItem[];
}

export interface MotherHubPicklistItem {
  id: string;
  productId: string;
  sku: string;
  barcode: string;
  productName: string;
  category: ProductCategory;
  orderedQty: number;
  pickedQty: number;
  isVerified: boolean;
  palletCode?: string;
}

export interface MotherHubPicklist {
  id: string; // e.g., 'MHPICK-2026-001'
  poId: string;
  motherHubId: string;
  motherHubName: string;
  destinationStoreId: string;
  destinationStoreName: string;
  totIds: string[];
  assignedPackerId?: string;
  assignedPackerName?: string;
  assignedAt?: string;
  status: 'unassigned' | 'assigned' | 'picking' | 'picked' | 'packed' | 'dispatched';
  items: MotherHubPicklistItem[];
  createdAt: string;
  createdBy: string;
}

export interface SupplyChainSettlementRecord {
  id: string; // e.g. 'STL-2026-0081'
  voucherNumber: string; // e.g. 'VCHR-2026-0091'
  poId: string;
  poNumber: string;
  poType: SupplyChainPOType;
  entityId: string; // Mother Hub ID or Dealer ID
  entityName: string;
  payerStoreId: string;
  payerStoreName: string;
  amount: number;
  paymentMode: 'bank_transfer' | 'rtgs_neft' | 'cheque' | 'upi' | 'internal_ledger';
  transactionRef: string;
  settledAt: string;
  settledBy: string;
  status: 'confirmed';
  notes?: string;
  receiptUrl?: string;
}

export interface MotherHubPallet {
  id: string; // e.g. 'plt_amausi_001'
  hubId: string; // references MotherHub id
  palletCode: string; // e.g. 'PLT-A01-01'
  zone: string; // e.g. 'Zone A - Mobile & IT'
  rackNumber: string; // e.g. 'RACK-01'
  bayNumber: string; // e.g. 'BAY-04'
  level: number; // e.g. 1, 2, 3
  maxCapacityKg: number; // e.g. 1000
  currentLoadKg: number; // e.g. 450
  status: 'empty' | 'partially_loaded' | 'full' | 'maintenance' | 'reserved';
  allocatedCategory?: ProductCategory;
  assignedProductCount?: number;
  notes?: string;
  lastAuditedAt?: string;
}

// ============================================================================
// FBA INBOUND TO HUBOS & AUTO-GRN PALLET PUTAWAY TYPES
// ============================================================================
export type FbaRequestStatus =
  | 'pending_hub_assignment'
  | 'assigned_to_packer'
  | 'receiving_in_progress'
  | 'received_auto_grn'
  | 'putaway_assigned'
  | 'putaway_completed';

export interface FbaRequestLineItem {
  id: string;
  productId: string;
  sku: string;
  barcode: string;
  eanNumbers?: string[];
  productName: string;
  category: ProductCategory;
  expectedQty: number;
  scannedQty: number;
  acceptedQty: number;
  rejectedShortQty: number;
  rejectedDeqQty: number;
  rejectionReason?: string;
  isScannedVerified: boolean;
  lastScannedAt?: string;
}

export interface FbaAutoGrnDetails {
  grnNumber: string; // e.g. 'GRN-FBA-2026-4812'
  generatedAt: string;
  generatedBy: string;
  totalExpectedUnits: number;
  totalAcceptedUnits: number;
  totalRejectedShortUnits: number;
  totalRejectedDeqUnits: number;
  assignedPutawayPackerId?: string;
  assignedPutawayPackerName?: string;
  assignedPutawayAt?: string;
  targetPalletId?: string;
  targetPalletCode?: string;
  putawayCompletedAt?: string;
  putawayCompletedBy?: string;
}

export interface FbaInboundRequest {
  id: string; // e.g. 'FBA-REQ-2026-1001'
  sourceOutletId: string;
  sourceOutletName: string;
  sourceOwnershipModel: string;
  targetHubId: string;
  targetHubName: string;
  createdBy: string;
  createdAt: string;
  status: FbaRequestStatus;
  assignedReceivingPackerId?: string;
  assignedReceivingPackerName?: string;
  assignedAt?: string;
  items: FbaRequestLineItem[];
  autoGrn?: FbaAutoGrnDetails;
  notes?: string;
}

