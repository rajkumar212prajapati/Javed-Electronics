// ============================================================================
// SHARED TYPES: REAL-TIME ORDER AUDIO, PACKER BARCODE AUDIO & MULTI-STORE RELAY
// ============================================================================

export type OrderAudioEventType =
  | 'new_order'
  | 'packing_task'
  | 'ready_at_counter'
  | 'rider_pickup'
  | 'relay_task_assigned'
  | 'package_ready_collection'
  | 'package_received_counter'
  | 'final_delivery_assigned'
  | 'exception_alert';

export type AudioToneProfile =
  | 'chime_bright'
  | 'pulse_urgent'
  | 'bell_counter'
  | 'dispatch_dual'
  | 'relay_beacon'
  | 'harp_clean'
  | 'radar_ping';

export type NotificationPriority = 'normal' | 'high' | 'urgent';

export type AudioPlaybackStatus =
  | 'pending'
  | 'played'
  | 'blocked_autoplay'
  | 'muted'
  | 'disabled'
  | 'stopped';

export type NotificationLifecycleStatus =
  | 'active'
  | 'acknowledged'
  | 'superseded'
  | 'expired';

export type BrowserAudioPermissionState =
  | 'enabled'
  | 'disabled'
  | 'permission_required';

export type FulfilmentWorkflowStatus =
  | 'payment_pending'
  | 'payment_failed'
  | 'allocation_failed'
  | 'stock_reserved'
  | 'placed'
  | 'store_accepted'
  | 'packing_assigned'
  | 'packing_in_progress'
  | 'packing_exception'
  | 'packing_completed'
  | 'ready_at_counter'
  | 'counter_handover_confirmed'
  | 'relay_in_transit'
  | 'collection_failed'
  | 'consolidated_at_counter'
  | 'rider_pickup_ready'
  | 'out_for_delivery'
  | 'delivery_failed'
  | 'delivered'
  | 'cancellation_requested'
  | 'cancelled'
  | 'refund_pending'
  | 'refunded'
  | 'return_requested'
  | 'returned';

export interface OrderAudioNotificationPayload {
  orderId: string;
  fulfilmentOrderId?: string;
  customerName?: string;
  orderValue?: number;
  itemCount?: number;
  placedAt?: string;
  pickingInstructions?: string;
  priority?: NotificationPriority;
  packerName?: string;
  packingCompletedAt?: string;
  counterHandoverStatus?: string;
  storeId?: string;
  storeName?: string;
  storeLocation?: string;
  destinationStoreName?: string;
  customerDeliveryArea?: string;
  pickupInstructions?: string;
  packageIds?: string[];
  relayTaskId?: string;
  strategy?: MultiStoreStrategy;
}

export interface OrderAudioNotificationRecord {
  id: string;
  eventId: string;
  orderId: string;
  fulfilmentOrderId?: string;
  notificationType: OrderAudioEventType;
  targetRole: string;
  targetStoreId?: string | null;
  targetUserId?: string | null;
  recipientLabel: string;
  priority: NotificationPriority;
  repeatIntervalSec: number;
  payload: OrderAudioNotificationPayload;
  sentAt: string;
  deliveredAt?: string | null;
  acknowledgedAt?: string | null;
  acknowledgedBy?: string | null;
  audioPlaybackStatus: AudioPlaybackStatus;
  currentStatus: NotificationLifecycleStatus;
}

export interface AudioNotificationSettings {
  globalEnabled: boolean;
  volume: number; // 0..1
  repeatIntervalSec: number; // default 10s
  soundProfiles: Record<OrderAudioEventType, AudioToneProfile>;
  priorityByEvent: Record<OrderAudioEventType, NotificationPriority>;
  enabledByRole: Record<string, boolean>;
  enabledByStore: Record<string, boolean>;
  updatedBy?: string;
  updatedAt: string;
}

// ============================================================================
// PACKER BARCODE SCAN AUDIO & SERVER VALIDATION TYPES
// ============================================================================

export type BarcodeScanResultType =
  | 'success'
  | 'failed_decode'
  | 'wrong_product'
  | 'duplicate_scan'
  | 'quantity_mismatch'
  | 'unauthorized_scan'
  | 'pending_validation';

export interface PackerAudioSettings {
  successSoundEnabled: boolean;
  failedScanSoundEnabled: boolean;
  wrongProductWarningEnabled: boolean; // ON by default; admin-only disable
  duplicateScanWarningEnabled: boolean;
  quantityMismatchWarningEnabled: boolean; // ON by default; admin-only disable
  volume: number; // 0..1
  updatedBy?: string;
  updatedAt: string;
}

export interface PackerBarcodeScanRequest {
  idempotencyKey?: string;
  orderId: string;
  fulfilmentOrderId?: string;
  storeId?: string;
  packerId: string;
  packerName?: string;
  expectedSku: string;
  expectedProductId?: string;
  expectedProductName?: string;
  expectedBarcodes?: string[];
  expectedVariant?: string;
  scannedBarcode: string;
  scannedVariant?: string;
  requiredQuantity: number;
  currentScannedQuantity: number;
  requestedIncrement?: number;
  currentOrderStatus?: string;
  decodeFailed?: boolean;
  deviceId?: string;
  supervisorOverrideBy?: string;
}

export interface PackerBarcodeScanRecord {
  id: string;
  idempotencyKey?: string;
  orderId: string;
  fulfilmentOrderId?: string;
  storeId?: string;
  packerId: string;
  packerName?: string;
  expectedSku: string;
  expectedProductName: string;
  scannedBarcode: string;
  scannedProductName?: string;
  productVariant?: string;
  requiredQuantity: number;
  scannedQuantityAfter: number;
  scanResult: BarcodeScanResultType;
  failureReason?: string;
  deviceId: string;
  supervisorApprovedBy?: string;
  scannedAt: string;
}

export interface PackerBarcodeScanValidationResponse {
  ok: boolean;
  scanResult: BarcodeScanResultType;
  audioCue:
    | 'scan_success'
    | 'scan_failed'
    | 'wrong_product'
    | 'duplicate_scan'
    | 'quantity_mismatch'
    | 'unauthorized_scan';
  message: string;
  expectedProductName: string;
  scannedProductName?: string;
  requiredQuantity: number;
  updatedScannedQuantity: number;
  itemCompleted: boolean;
  requiresSupervisorApproval: boolean;
  deduplicated?: boolean;
  record: PackerBarcodeScanRecord;
}

// ============================================================================
// MULTI-STORE ORDER SPLITTING & RELAY DELIVERY TYPES
// ============================================================================

export type MultiStoreStrategy =
  | 'single_store'
  | 'direct_collection'
  | 'store_to_store_relay';

export interface StoreNodeConfig {
  storeId: string;
  storeName: string;
  city: string;
  pincode: string;
  serviceablePincodes: string[];
  lat: number;
  lng: number;
  isOperating: boolean;
  capacityRemaining: number;
  priorityRank: number;
  isConsolidationHub?: boolean;
}

export interface StoreProductInventoryRecord {
  storeId: string;
  productId: string;
  sku: string;
  barcode: string;
  productName: string;
  variantLabel?: string;
  unitPrice: number;
  gstRate: number;
  onHand: number;
  reserved: number;
  batchCode?: string;
  expiryDate?: string; // ISO YYYY-MM-DD for FEFO allocation
  substitutionAllowed?: boolean;
  substituteProductId?: string;
}

export interface MultiStoreCartItemInput {
  productId: string;
  sku?: string;
  barcode?: string;
  productName: string;
  variantLabel?: string;
  quantity: number;
  unitPrice: number;
  gstRate?: number;
}

export interface MultiStoreFulfilmentSettings {
  maxStoresPerFulfilment: 1 | 2; // Hard server-side cap <= 2
  autoOrderSplittingEnabled: boolean;
  relayFulfilmentEnabled: boolean;
  directCollectionEnabled: boolean;
  defaultStrategy: 'direct_collection' | 'store_to_store_relay';
  consolidationStoreId: string;
  relayDistanceLimitKm: number;
  maxRelayWaitMinutes: number;
  baseDeliveryCharge: number;
  relaySurcharge: number;
  freeDeliveryThreshold: number;
  storePriorityOrder: string[];
  riderAssignmentMode: 'nearest_available' | 'round_robin' | 'manual';
  inventoryAllocationPriority: 'distance_then_stock' | 'highest_stock' | 'store_priority';
  updatedBy?: string;
  updatedAt: string;
}

export interface StoreAllocationBucket {
  storeId: string;
  storeName: string;
  distanceKm: number;
  items: Array<{
    productId: string;
    sku: string;
    barcode: string;
    productName: string;
    variantLabel?: string;
    quantity: number;
    unitPrice: number;
    gstRate: number;
    taxAmount: number;
    lineTotal: number;
  }>;
}

export interface PlannedFulfilmentOrderPreview {
  sequenceNumber: number;
  strategy: MultiStoreStrategy;
  sourceStores: StoreAllocationBucket[];
  consolidationStoreId?: string;
  consolidationStoreName?: string;
  subtotal: number;
  taxAmount: number;
  deliveryCharge: number;
  relayCost: number;
  totalPayable: number;
  estimatedDeliveryMins: number;
  relayDistanceKm: number;
}

export interface MultiStoreAllocationPreviewResult {
  ok: boolean;
  totalSourceStores: number;
  totalCustomerOrders: number;
  isSplitOrder: boolean;
  splitReason: string | null;
  plannedOrders: PlannedFulfilmentOrderPreview[];
  unallocatedItems: Array<{
    productId: string;
    productName: string;
    requestedQuantity: number;
    availableQuantity: number;
    reason: string;
  }>;
  totalItemsAmount: number;
  totalDeliveryCharges: number;
  totalTaxAmount: number;
  grandTotal: number;
}

export interface FulfilmentOrderItemRecord {
  id: string;
  fulfilmentOrderId: string;
  sourceStoreId: string;
  sourceStoreName: string;
  productId: string;
  sku: string;
  barcode: string;
  productName: string;
  variantLabel?: string;
  quantity: number;
  packedQuantity: number;
  unitPrice: number;
  gstRate: number;
  taxAmount: number;
  lineTotal: number;
  storeTaskStatus:
    | 'pending_store_accept'
    | 'store_accepted'
    | 'packing'
    | 'packed'
    | 'handed_to_counter'
    | 'collected'
    | 'cancelled';
}

export interface RelayLegRecord {
  id: string;
  relayTaskId: string;
  fulfilmentOrderId: string;
  sequenceNo: number;
  fromStoreId: string;
  fromStoreName: string;
  toStoreId: string;
  toStoreName: string;
  distanceKm: number;
  transferCost: number;
  status: 'pending' | 'in_progress' | 'completed' | 'failed' | 'cancelled';
  startedAt?: string;
  completedAt?: string;
}

export interface RelayPackageRecord {
  id: string;
  packageBarcode: string;
  customerOrderId: string;
  fulfilmentOrderId: string;
  relayTaskId?: string;
  sourceStoreId: string;
  sourceStoreName: string;
  destinationStoreId: string;
  destinationStoreName: string;
  packerId?: string;
  packerName?: string;
  itemCount: number;
  itemSummary: string[];
  status:
    | 'packed'
    | 'at_source_counter'
    | 'collected_by_relay'
    | 'received_at_consolidation'
    | 'ready_for_final_rider'
    | 'picked_by_final_rider'
    | 'delivered'
    | 'cancelled';
  packedAt: string;
  updatedAt: string;
}

export interface RelayTaskRecord {
  id: string;
  fulfilmentOrderId: string;
  customerOrderId: string;
  assignedRelayRiderId?: string;
  assignedRelayRiderName?: string;
  consolidationStoreId: string;
  consolidationStoreName: string;
  sourceStoreIds: string[];
  sourceStoreNames: string[];
  legs: RelayLegRecord[];
  expectedPackageCount: number;
  collectedPackageIds: string[];
  verifiedPackageIds: string[];
  status:
    | 'available'
    | 'assigned'
    | 'collecting_store_1'
    | 'collecting_store_2'
    | 'en_route_consolidation'
    | 'handed_over_pending_verify'
    | 'completed'
    | 'failed'
    | 'cancelled';
  failureReason?: string;
  acceptedAt?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FulfilmentOrderRecord {
  id: string;
  customerOrderId: string;
  customerGroupId: string;
  trackingId: string;
  finalDeliveryId?: string;
  paymentTransactionId?: string;
  deliveryMode?: 'delivery' | 'store_pickup';
  orderType?: 'b2c' | 'b2b';
  city?: string;
  warehouseId?: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  deliveryArea: string;
  deliveryPincode: string;
  deliveryAddressLine: string;
  sourceStoreIds: string[];
  sourceStoreNames: string[];
  consolidationStoreId?: string;
  consolidationStoreName?: string;
  strategy: MultiStoreStrategy;
  workflowStatus: FulfilmentWorkflowStatus;
  items: FulfilmentOrderItemRecord[];
  packages: RelayPackageRecord[];
  relayTaskId?: string;
  subtotal: number;
  taxAmount: number;
  deliveryCharge: number;
  relayCost: number;
  finalTotal: number;
  estimatedDeliveryMins: number;
  assignedPackerId?: string;
  assignedPackerName?: string;
  assignedRelayRiderId?: string;
  assignedRelayRiderName?: string;
  assignedFinalRiderId?: string;
  assignedFinalRiderName?: string;
  deliveryOtp: string; // Masked ("****") for operational users; revealed ONLY to owning customer
  deliveryOtpRequired?: boolean;
  podPhotoUrl?: string;
  podNote?: string;
  podCapturedAt?: string;
  codExpectedAmount?: number;
  codCollectedAmount?: number;
  codReconciled?: boolean;
  acceptedAt?: string;
  packingStartedAt?: string;
  packingCompletedAt?: string;
  pickupConfirmedAt?: string;
  deliveredAt?: string;
  slaDueAt?: string;
  referralCode?: string;
  cancellationReason?: string;
  refundStatus: 'none' | 'initiated' | 'pending_approval' | 'processed' | 'failed';
  refundAmount: number;
  refundReferenceId?: string;
  statusHistory: Array<{
    fromStatus: string | null;
    toStatus: string;
    actorId: string;
    actorRole: string;
    note?: string;
    timestamp: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerOrderGroupRecord {
  id: string;
  idempotencyKey: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  deliveryPincode: string;
  deliveryArea: string;
  deliveryAddressLine: string;
  totalSourceStores: number;
  totalFulfilmentOrders: number;
  fulfilmentOrderIds: string[];
  totalItemsAmount: number;
  totalDeliveryCharges: number;
  totalTaxAmount: number;
  grandTotal: number;
  paymentMethod: string;
  paymentStatus: string;
  splitReason: string | null;
  createdAt: string;
}

export interface MultiStoreAnalyticsReport {
  totalCustomerGroups: number;
  totalSplitOrderGroups: number;
  singleStoreOrders: number;
  twoStoreOrders: number;
  relayOrders: number;
  directCollectionOrders: number;
  customerFacingOrdersGenerated: number;
  averageAcceptanceTimeMins: number;
  averagePackingTimeMins: number;
  packingProductivityItemsPerHour: number;
  inventoryAvailabilityPercent: number;
  multiStoreOrderPercent: number;
  relayCompletionRatePercent: number;
  missingPackageIncidents: number;
  onTimeDeliveryPercent: number;
  averageRelayTimeMins: number;
  totalStoreTransferCost: number;
  averageRiderCollectionTimeMins: number;
  averageDeliveryCostPerOrder: number;
  splitOrderCancellationRatePercent: number;
  cancellationAndRefundRatePercent: number;
  inventoryAllocationFailures: number;
  orderFulfilmentAccuracyPercent: number;
  totalBarcodeScans: number;
  wrongProductScansBlocked: number;
  storeWisePerformance: Array<{
    storeId: string;
    storeName: string;
    totalOrders: number;
    deliveredOrders: number;
    cancelledOrders: number;
    avgAcceptanceMins: number;
  }>;
}
