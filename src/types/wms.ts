import { ProductCategory, OrderStatus } from './index';

export type WarehouseZoneType = 'inbound_dock' | 'fast_pick' | 'bulk_racks' | 'packing_dispatch';

export type VelocityTier = 'fast' | 'medium' | 'slow';

export interface WarehouseBin {
  id: string; // e.g., 'bin_hzt_a01_r01_b01'
  warehouseId: string; // e.g., 'wh_hazratganj_coco'
  warehouseName: string;
  aisleCode: string; // 'A01'
  rackCode: string; // 'R01'
  shelfLevel: number; // 1 to 4
  binCode: string; // 'A01-R01-B01' or 'BDN-A-2'
  binType?: string; // e.g. 'Deep', 'Standard', 'Flow Rack'
  floor?: string; // e.g. 'Ground Floor', 'Floor 1'
  zone: WarehouseZoneType;
  velocityTier: VelocityTier;
  maxCapacityUnits: number;
  currentOccupancyUnits: number;
  allowedCategories: ProductCategory[];
  items: BinInventoryItem[];
  status?: 'active' | 'inactive';
}

export interface BinInventoryItem {
  productId: string;
  sku: string;
  barcode: string;
  productName: string;
  category: ProductCategory;
  quantity: number;
  mrp?: number;
  batchNumber: string;
  lotNumber?: string;
  expiryDate?: string;
  lastAuditedAt: string;
}

export interface WarehouseAisle {
  code: string;
  name: string;
  categorySpecialty: string;
  rackCount: number;
  zone: WarehouseZoneType;
}

export interface WarehouseRack {
  aisleCode: string;
  rackCode: string;
  shelfLevels: number;
  totalBins: number;
}

export interface CocoWarehouse {
  id: string;
  code: string;
  name: string;
  outletId: string;
  city: string;
  address: string;
  pincode: string;
  totalAisles: number;
  totalBins: number;
  activePickersCount: number;
}

export type PicklistStatus =
  | 'unassigned'
  | 'assigned'
  | 'picking'
  | 'picked'
  | 'packing'
  | 'packed'
  | 'ready_for_dispatch'
  | 'dispatched';

export interface WmsPicklistItem {
  id: string;
  productId: string;
  sku: string;
  barcode: string;
  productName: string;
  category: ProductCategory;
  image?: string;
  quantityRequired: number;
  quantityPicked: number;
  sourceBinCode: string;
  sourceBinId: string;
  aisleCode: string;
  rackCode: string;
  isVerified: boolean;
  scannedBarcode?: string;
  scannedAt?: string;
  suggestedBag?: string; // e.g. 'Insulated Bags and Gelpacks', 'Fragile Cushion Pouch', 'Standard Carry Bag'
  skipped?: boolean;
  pickedContainerType?: 'pouch' | 'carton';
  pickedContainerId?: string;
  isShortMarked?: boolean;
  shortQuantity?: number;
  shortReason?: 'short_qty' | 'damaged';
  swapRequestId?: string;
  swapStatus?: 'pending_customer' | 'accepted' | 'rejected_refunded';
  swappedFromSku?: string;
  swappedFromName?: string;
  isCustomerAdded?: boolean;
  customerAddedAt?: string;
}

export interface WmsPackingDetails {
  boxType: 'Pouch S' | 'Carton Medium' | 'Carton Large Heavy' | 'Bubble Bag Eco';
  containerType?: 'pouch' | 'carton' | 'both';
  tareWeightKg: number;
  grossWeightKg: number;
  dimensionsCm: { length: number; width: number; height: number };
  packerName: string;
  packedByOperatorId?: string;
  packedAt: string;
  trackingAwbNumber: string;
  securitySealCode: string;
  packetId?: string;
  bagId?: string;
  cartonBoxId?: string;
  pickupCounterId?: string;
  pickupCounterNumber?: string;
  pickupCounterName?: string;
}

export interface WmsPicklist {
  id: string; // e.g., 'PICK-2026-0041'
  orderId: string; // e.g., 'JE-2026-000114'
  warehouseId: string;
  warehouseName: string;
  status: PicklistStatus;
  priority: 'express_rush' | 'standard' | 'bulk';
  createdAt: string;
  assignedPickerId?: string;
  assignedPickerName?: string;
  assignedPackerId?: string;
  assignedPackerName?: string;
  assignedAt?: string;
  items: WmsPicklistItem[];
  totalUnitsRequired: number;
  totalUnitsPicked: number;
  packingDetails?: WmsPackingDetails;
  notes?: string;
}

export interface WmsPutawayTask {
  id: string; // e.g., 'PUT-2026-091'
  consignmentId?: string;
  productId: string;
  sku: string;
  barcode: string;
  productName: string;
  category: ProductCategory;
  quantity: number;
  suggestedBinId: string;
  suggestedBinCode: string;
  confirmedBinId?: string;
  confirmedBinCode?: string;
  reasonForSuggestion: string; // e.g., 'Fast-moving category near packing aisle A01'
  status: 'suggested' | 'in_transit' | 'putaway_completed';
  assignedOperator: string;
  assignedOperatorId?: string;
  performedByName?: string;
  completedAt?: string;
}

export interface WmsInboundShipment {
  id: string; // e.g., 'GRN-2026-104'
  poNumber: string;
  supplierName: string;
  warehouseId: string;
  expectedDate: string;
  receivedDate?: string;
  status: 'expected' | 'dock_received' | 'qc_inspecting' | 'putaway_in_progress' | 'completed';
  assignedOperatorId?: string;
  assignedOperatorName?: string;
  performedByName?: string;
  items: {
    productId: string;
    productName: string;
    sku: string;
    barcode: string;
    expectedQuantity: number;
    receivedQuantity: number;
    qcPassedQuantity: number;
    category: ProductCategory;
    unitCost: number;
  }[];
  totalUnits: number;
  receiverNotes?: string;
}

export interface WmsPermissions {
  orderPicking: boolean;
  binAudit: boolean; // Quantity adjustment
  putaway: boolean;
  receiving: boolean;
}

export type PackerRequestStatus = 'pending' | 'approved' | 'rejected';

export type PackerFacilityType = 'store' | 'mother_hub';

export interface WmsPackerRequest {
  id: string; // e.g., 'REQ-PKR-2026-001'
  packerName: string;
  mobileNumber: string;
  facilityType?: PackerFacilityType; // 'store' (default) | 'mother_hub'
  motherHubId?: string;
  motherHubName?: string;
  aadharFrontUrl: string; // Aadhaar card front side upload
  aadharBackUrl: string; // Aadhaar card back side upload
  panCardUrl: string; // PAN card upload
  aadharNumber?: string;
  panNumber?: string;
  passportUrl?: string; // Legacy fallback
  storeGeneratedOtp: string; // 6-digit random OTP generated in Store or Admin WMS
  isStoreOtpVerified: boolean;
  storeId: string;
  storeName: string;
  warehouseId: string;
  warehouseName: string;
  requestedBy: string; // Store Manager name
  requestedAt: string;
  status: PackerRequestStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  assignedPermissions: WmsPermissions;
}

export interface PackerLoginOtpSession {
  mobileNumber: string;
  packerName: string;
  packerId: string;
  otp: string; // 6-digit random OTP visible in WMS store desk
  facilityType?: PackerFacilityType;
  motherHubId?: string;
  motherHubName?: string;
  storeId: string;
  storeName: string;
  warehouseId: string;
  createdAt: string;
  expiresAt: string;
  isUsed: boolean;
}

export interface WmsStaffPicker {
  id: string;
  name: string;
  employeeCode?: string;
  role: 'picker' | 'packer' | 'supervisor';
  facilityType?: PackerFacilityType; // 'store' | 'mother_hub' - strict isolation
  motherHubId?: string;
  motherHubName?: string;
  avatar: string;
  assignedWarehouseId: string;
  activePicklistId?: string;
  pickRatePerHour: number;
  phone?: string;
  aadharFrontUrl?: string;
  aadharBackUrl?: string;
  panCardUrl?: string;
  aadharNumber?: string;
  panNumber?: string;
  passportUrl?: string;
  storeId?: string;
  storeName?: string;
  status?: 'active' | 'suspended';
  shiftStatus?: 'online' | 'offline';
  lastShiftChangeAt?: string;
  permissions: WmsPermissions;
}

export type HierarchyEntityType = 'warehouse' | 'aisle_floor' | 'bin';
export type HierarchyActionType = 'add' | 'edit' | 'delete';

export interface WarehouseHierarchyRequest {
  id: string; // e.g., 'REQ-WH-2026-001'
  entityType: HierarchyEntityType;
  action: HierarchyActionType;
  targetId?: string; // id of warehouse or bin or aisleCode
  targetName: string; // descriptive title (e.g., 'New Bin A01-R01-B03')
  requestedByRole: 'store' | 'admin';
  requestedByName: string;
  storeId?: string;
  storeName?: string;
  warehouseId?: string;
  warehouseName?: string;
  details: Record<string, any>;
  reason?: string;
  status: 'pending_admin_approval' | 'approved' | 'rejected';
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  rejectionReason?: string;
}

export type WmsTransactionCategory =
  | 'order_picking'
  | 'packing_dispatch'
  | 'putaway'
  | 'inbound_receiving'
  | 'bin_audit'
  | 'user_lifecycle'
  | 'warehouse_master';

export interface WmsTransactionLogEntry {
  id: string;
  timestamp: string;
  category: WmsTransactionCategory;
  action: string; // e.g., 'Order Picked', 'Picklist Packed', 'Putaway Completed', 'GRN Received', 'Bin Stock Adjusted', 'Packer Approved', 'Staff Deactivated', 'Warehouse Added', 'Bin Deleted'
  referenceId: string; // Order ID, Picklist ID, Putaway ID, GRN ID, Bin Code, Staff ID
  title: string;
  description: string;
  operatorId?: string;
  operatorName?: string;
  operatorRole?: string;
  status: 'completed' | 'in_progress' | 'pending_approval' | 'rejected' | 'inactive';
  metadata?: Record<string, any>;
  changes?: {
    before?: any;
    after?: any;
  };
}


