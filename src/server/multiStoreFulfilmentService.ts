import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { getRuntimeDataDir } from './runtimePaths.ts';
import { getServerSupabaseAdmin } from './supabaseAdmin.ts';
import { INITIAL_PRODUCTS } from '../data/mockData.ts';
import { CENTRALIZED_BRANCHES } from '../config/branches.ts';
import { realtimeAudioNotificationService } from './realtimeAudioNotificationService.ts';
import { enterpriseOrderSecurityService } from './enterpriseOrderSecurityService.ts';
import { affiliateService } from './affiliateService.ts';
import type {
  CustomerOrderGroupRecord,
  FulfilmentOrderItemRecord,
  FulfilmentOrderRecord,
  FulfilmentWorkflowStatus,
  MultiStoreAllocationPreviewResult,
  MultiStoreAnalyticsReport,
  MultiStoreCartItemInput,
  MultiStoreFulfilmentSettings,
  MultiStoreStrategy,
  PackerBarcodeScanRecord,
  PackerBarcodeScanRequest,
  PackerBarcodeScanValidationResponse,
  PlannedFulfilmentOrderPreview,
  RelayLegRecord,
  RelayPackageRecord,
  RelayTaskRecord,
  StoreAllocationBucket,
  StoreNodeConfig,
  StoreProductInventoryRecord,
} from '../types/realtimeFulfilment.ts';

interface InventoryReservationRecord {
  id: string;
  customerGroupId: string;
  fulfilmentOrderId?: string;
  storeId: string;
  productId: string;
  quantity: number;
  status: 'reserved' | 'committed' | 'released' | 'expired';
  expiresAt: string;
  createdAt: string;
}

interface PackageScanRecord {
  id: string;
  packageId: string;
  packageBarcode: string;
  fulfilmentOrderId: string;
  scanStage:
    | 'packer_seal'
    | 'source_counter_receive'
    | 'relay_rider_pickup'
    | 'consolidation_counter_receive'
    | 'final_rider_pickup'
    | 'customer_delivery';
  actorId: string;
  actorRole: string;
  storeId?: string;
  deviceId?: string;
  result: 'verified' | 'rejected';
  note?: string;
  scannedAt: string;
}

interface StoreHandoverRecord {
  id: string;
  fulfilmentOrderId: string;
  storeId: string;
  handoverType:
    | 'packer_to_counter'
    | 'counter_to_relay'
    | 'relay_to_consolidation'
    | 'counter_to_final_rider';
  fromActorId: string;
  toActorId?: string;
  packageIds: string[];
  status: 'pending' | 'confirmed' | 'refused' | 'incomplete';
  note?: string;
  createdAt: string;
  verifiedAt?: string;
}

interface PersistedMultiStoreState {
  settings: MultiStoreFulfilmentSettings;
  stores: StoreNodeConfig[];
  inventory: StoreProductInventoryRecord[];
  reservations: InventoryReservationRecord[];
  customerGroups: CustomerOrderGroupRecord[];
  fulfilmentOrders: FulfilmentOrderRecord[];
  relayTasks: RelayTaskRecord[];
  packageScans: PackageScanRecord[];
  handoverRecords: StoreHandoverRecord[];
  barcodeScans: PackerBarcodeScanRecord[];
  allocationFailureCount: number;
}

export interface MultiStoreActor {
  id: string;
  name: string;
  role: string;
  allowedStoreIds?: string[];
  deviceId?: string;
}

// Strict enterprise 25-state workflow transition matrix (prevents skipping stages or unauthorized jumps)
const VALID_WORKFLOW_TRANSITIONS: Record<FulfilmentWorkflowStatus, FulfilmentWorkflowStatus[]> = {
  payment_pending: ['stock_reserved', 'placed', 'payment_failed', 'cancelled'],
  payment_failed: [],
  allocation_failed: ['cancelled'],
  stock_reserved: ['placed', 'allocation_failed', 'cancelled'],
  placed: ['store_accepted', 'cancellation_requested', 'cancelled'],
  store_accepted: ['packing_assigned', 'packing_in_progress', 'packing_completed', 'cancellation_requested', 'cancelled'],
  packing_assigned: ['packing_in_progress', 'packing_exception', 'packing_completed', 'cancellation_requested', 'cancelled'],
  packing_in_progress: ['packing_exception', 'packing_completed', 'cancellation_requested', 'cancelled'],
  packing_exception: ['packing_in_progress', 'packing_completed', 'cancellation_requested', 'cancelled'],
  packing_completed: ['ready_at_counter', 'counter_handover_confirmed', 'cancellation_requested', 'cancelled'],
  ready_at_counter: ['counter_handover_confirmed', 'cancellation_requested', 'cancelled'],
  counter_handover_confirmed: [
    'relay_in_transit',
    'collection_failed',
    'consolidated_at_counter',
    'rider_pickup_ready',
    'cancellation_requested',
    'cancelled',
  ],
  relay_in_transit: ['consolidated_at_counter', 'collection_failed', 'cancelled'],
  collection_failed: ['relay_in_transit', 'consolidated_at_counter', 'cancelled'],
  consolidated_at_counter: ['rider_pickup_ready', 'cancelled'],
  rider_pickup_ready: ['out_for_delivery', 'cancelled'],
  out_for_delivery: ['delivered', 'delivery_failed', 'cancelled'],
  delivery_failed: ['out_for_delivery', 'rider_pickup_ready', 'cancelled', 'refund_pending'],
  delivered: ['return_requested'],
  cancellation_requested: ['cancelled', 'store_accepted', 'packing_assigned'],
  cancelled: ['refund_pending', 'refunded'],
  refund_pending: ['refunded'],
  refunded: [],
  return_requested: ['returned', 'delivered'],
  returned: ['refund_pending', 'refunded'],
};

const GLOBAL_ORDER_OPS_ROLES = new Set([
  'super_admin',
  'admin',
  'operations_manager',
  'order_management_team',
  'dispatch_manager',
  'relay_manager',
  'delivery_manager',
]);

const FINANCE_REFUND_ROLES = new Set(['super_admin', 'finance_admin', 'finance_manager']);
const SUPERVISOR_OVERRIDE_ROLES = new Set([
  'super_admin',
  'admin',
  'operations_manager',
  'store_manager',
  'store_supervisor',
  'warehouse_manager',
]);
const RIDER_ROLES = new Set(['delivery_staff', 'relay_rider', 'final_delivery_rider']);

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function roundMoney(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function buildDefaultStores(): StoreNodeConfig[] {
  const baseCoords: Array<{ lat: number; lng: number }> = [
    { lat: 19.4184, lng: 72.8258 }, // HQ Nalasopara East
    { lat: 19.4125, lng: 72.8012 }, // Vasai West / Dark Store 2
    { lat: 19.4559, lng: 72.8114 }, // Virar East / Dark Store 3
    { lat: 19.3812, lng: 72.8315 }, // Naigaon / Dark Store 4
  ];

  const mapped: StoreNodeConfig[] = CENTRALIZED_BRANCHES.slice(0, 4).map((o, idx) => ({
    storeId: o.id,
    storeName: o.name,
    city: o.city || 'Mumbai MMR',
    pincode: o.pincode || '401209',
    serviceablePincodes:
      Array.isArray(o.serviceablePincodes) && o.serviceablePincodes.length > 0
        ? [...o.serviceablePincodes]
        : ['401209', '401203', '401202', '401201', '401303', '401305', '401208'],
    lat: baseCoords[idx]?.lat ?? 19.4184 + idx * 0.012,
    lng: baseCoords[idx]?.lng ?? 72.8258 + idx * 0.01,
    isOperating: true,
    capacityRemaining: 45,
    priorityRank: idx + 1,
    isConsolidationHub: idx === 0,
  }));

  // Ensure at least 4 stores exist so 1/2/3/4-store split & relay scenarios work seamlessly
  const extraDefaults: StoreNodeConfig[] = [
    {
      storeId: 'store_hub_1',
      storeName: 'JEmart Flagship Hub – Nalasopara East',
      city: 'Palghar',
      pincode: '401209',
      serviceablePincodes: ['401209', '401203', '401202', '401201', '401303', '401305', '401208'],
      lat: 19.4184,
      lng: 72.8258,
      isOperating: true,
      capacityRemaining: 60,
      priorityRank: 1,
      isConsolidationHub: true,
    },
    {
      storeId: 'store_dark_2',
      storeName: 'JEmart Dark Store – Vasai Central',
      city: 'Palghar',
      pincode: '401202',
      serviceablePincodes: ['401209', '401203', '401202', '401201', '401303', '401305', '401208'],
      lat: 19.4052,
      lng: 72.8104,
      isOperating: true,
      capacityRemaining: 40,
      priorityRank: 2,
    },
    {
      storeId: 'store_dark_3',
      storeName: 'JEmart Dark Store – Virar West',
      city: 'Palghar',
      pincode: '401303',
      serviceablePincodes: ['401209', '401203', '401202', '401201', '401303', '401305', '401208'],
      lat: 19.4548,
      lng: 72.8092,
      isOperating: true,
      capacityRemaining: 35,
      priorityRank: 3,
    },
    {
      storeId: 'store_dark_4',
      storeName: 'JEmart Dark Store – Mira Road Express',
      city: 'Thane',
      pincode: '401107',
      serviceablePincodes: ['401209', '401203', '401202', '401201', '401303', '401305', '401208', '401107'],
      lat: 19.2952,
      lng: 72.8685,
      isOperating: true,
      capacityRemaining: 30,
      priorityRank: 4,
    },
  ];

  while (mapped.length < 4) {
    const candidate = extraDefaults[mapped.length];
    if (candidate && !mapped.some((m) => m.storeId === candidate.storeId)) {
      mapped.push(candidate);
    } else {
      break;
    }
  }

  return mapped;
}

function buildDefaultInventory(stores: StoreNodeConfig[]): StoreProductInventoryRecord[] {
  const records: StoreProductInventoryRecord[] = [];
  const storeList = stores.length > 0 ? stores : buildDefaultStores();

  INITIAL_PRODUCTS.forEach((prod, idx) => {
    const effectivePrice = prod.dealPrice || prod.regularPrice || prod.mrp;
    const primaryBarcode = prod.barcode || prod.eanNumbers?.[0] || `89010000${String(idx + 101).padStart(5, '0')}`;

    // Distribute products naturally across stores so customers experience both single-store and multi-store availability
    const primaryStore = storeList[idx % storeList.length];
    records.push({
      storeId: primaryStore.storeId,
      productId: prod.id,
      sku: prod.sku,
      barcode: primaryBarcode,
      productName: prod.name,
      variantLabel: prod.brand,
      unitPrice: effectivePrice,
      gstRate: prod.gstRate || 18,
      onHand: Math.max(prod.stock?.onHand || 8, 6),
      reserved: 0,
    });

    // Also stock popular items at HQ store (store 0) for even-indexed products
    if (idx % 2 === 0 && primaryStore.storeId !== storeList[0].storeId) {
      records.push({
        storeId: storeList[0].storeId,
        productId: prod.id,
        sku: prod.sku,
        barcode: primaryBarcode,
        productName: prod.name,
        variantLabel: prod.brand,
        unitPrice: effectivePrice,
        gstRate: prod.gstRate || 18,
        onHand: 5,
        reserved: 0,
      });
    }
  });

  return records;
}

class MultiStoreFulfilmentService {
  private state: PersistedMultiStoreState | null = null;

  private getStorePath(): string {
    const baseDir = path.resolve(getRuntimeDataDir());
    const target = path.resolve(baseDir, 'multistore-relay-fulfilment.json');
    if (!target.startsWith(baseDir + path.sep) && target !== baseDir) {
      throw new Error('Invalid multi-store persistence path.');
    }
    return target;
  }

  private createDefaultState(): PersistedMultiStoreState {
    const stores = buildDefaultStores();
    return {
      settings: {
        maxStoresPerFulfilment: 2,
        autoOrderSplittingEnabled: true,
        relayFulfilmentEnabled: true,
        directCollectionEnabled: true,
        defaultStrategy: 'store_to_store_relay',
        consolidationStoreId: stores[0]?.storeId || 'out_hazratganj',
        relayDistanceLimitKm: 18,
        maxRelayWaitMinutes: 25,
        baseDeliveryCharge: 49,
        relaySurcharge: 25,
        freeDeliveryThreshold: 1999,
        storePriorityOrder: stores.map((s) => s.storeId),
        riderAssignmentMode: 'nearest_available',
        inventoryAllocationPriority: 'distance_then_stock',
        updatedAt: new Date().toISOString(),
      },
      stores,
      inventory: buildDefaultInventory(stores),
      reservations: [],
      customerGroups: [],
      fulfilmentOrders: [],
      relayTasks: [],
      packageScans: [],
      handoverRecords: [],
      barcodeScans: [],
      allocationFailureCount: 0,
    };
  }

  private loadState(): PersistedMultiStoreState {
    if (this.state) return this.state;
    const filePath = this.getStorePath();
    try {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (parsed && Array.isArray(parsed.stores) && Array.isArray(parsed.inventory)) {
          // Enforce hard server-side 2-store cap even if file was manually edited
          const hardCappedMax = parsed.settings?.maxStoresPerFulfilment === 1 ? 1 : 2;
          this.state = {
            ...this.createDefaultState(),
            ...parsed,
            settings: {
              ...this.createDefaultState().settings,
              ...(parsed.settings || {}),
              maxStoresPerFulfilment: hardCappedMax,
            },
          };
          return this.state!;
        }
      }
    } catch {
      // Fallback to clean seeded state
    }

    this.state = this.createDefaultState();
    return this.state;
  }

  private persist(): void {
    if (!this.state) return;
    const filePath = this.getStorePath();
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify(this.state, null, 2), 'utf8');
    } catch {
      // Read-only runtime fallback
    }
  }

  /**
   * Isolated test helper to seed exact store & inventory topologies for automated verification.
   */
  public resetForTests(custom?: {
    stores?: StoreNodeConfig[];
    inventory?: StoreProductInventoryRecord[];
    settings?: Partial<MultiStoreFulfilmentSettings>;
  }): void {
    const base = this.createDefaultState();
    if (custom?.stores) base.stores = custom.stores;
    if (custom?.inventory) base.inventory = custom.inventory;
    if (custom?.settings) {
      base.settings = {
        ...base.settings,
        ...custom.settings,
        maxStoresPerFulfilment: custom.settings.maxStoresPerFulfilment === 1 ? 1 : 2,
      };
    }
    this.state = base;
    this.persist();
  }

  // --------------------------------------------------------------------------
  // SETTINGS & STORE INVENTORY ACCESS
  // --------------------------------------------------------------------------
  public getSettings(): MultiStoreFulfilmentSettings {
    return this.loadState().settings;
  }

  public updateSettings(
    patch: Partial<MultiStoreFulfilmentSettings>,
    actorLabel: string
  ): MultiStoreFulfilmentSettings {
    const state = this.loadState();
    // HARD SERVER-SIDE RULE: Never allow > 2 source stores per fulfilment order!
    const rawRequestedMax = Number(patch.maxStoresPerFulfilment ?? state.settings.maxStoresPerFulfilment);
    const enforcedMax: 1 | 2 = rawRequestedMax <= 1 ? 1 : 2;

    state.settings = {
      ...state.settings,
      ...patch,
      maxStoresPerFulfilment: enforcedMax,
      relayDistanceLimitKm: Math.max(
        1,
        Number(patch.relayDistanceLimitKm ?? state.settings.relayDistanceLimitKm) || 15
      ),
      maxRelayWaitMinutes: Math.max(
        5,
        Number(patch.maxRelayWaitMinutes ?? state.settings.maxRelayWaitMinutes) || 25
      ),
      baseDeliveryCharge: Math.max(
        0,
        Number(patch.baseDeliveryCharge ?? state.settings.baseDeliveryCharge)
      ),
      relaySurcharge: Math.max(0, Number(patch.relaySurcharge ?? state.settings.relaySurcharge)),
      freeDeliveryThreshold: Math.max(
        0,
        Number(patch.freeDeliveryThreshold ?? state.settings.freeDeliveryThreshold)
      ),
      updatedBy: actorLabel,
      updatedAt: new Date().toISOString(),
    };
    this.persist();
    return state.settings;
  }

  public getStoresAndInventory(): {
    stores: StoreNodeConfig[];
    inventory: StoreProductInventoryRecord[];
  } {
    const state = this.loadState();
    return { stores: state.stores, inventory: state.inventory };
  }

  public upsertStoreInventory(input: {
    storeId: string;
    productId: string;
    sku: string;
    barcode: string;
    productName: string;
    unitPrice: number;
    gstRate?: number;
    onHand: number;
  }): StoreProductInventoryRecord {
    const state = this.loadState();
    const existing = state.inventory.find(
      (inv) => inv.storeId === input.storeId && inv.productId === input.productId
    );
    if (existing) {
      existing.onHand = Math.max(existing.reserved, Math.round(input.onHand));
      existing.unitPrice = Math.max(0, input.unitPrice);
      existing.barcode = input.barcode || existing.barcode;
      this.persist();
      return existing;
    }
    const created: StoreProductInventoryRecord = {
      storeId: input.storeId,
      productId: input.productId,
      sku: input.sku,
      barcode: input.barcode,
      productName: input.productName,
      unitPrice: Math.max(0, input.unitPrice),
      gstRate: input.gstRate ?? 18,
      onHand: Math.max(0, Math.round(input.onHand)),
      reserved: 0,
    };
    state.inventory.push(created);
    this.persist();
    return created;
  }

  // --------------------------------------------------------------------------
  // DETERMINISTIC MULTI-STORE ALLOCATION & SPLITTING ENGINE (HARD MAX 2 STORES)
  // --------------------------------------------------------------------------
  public previewAllocation(input: {
    items: MultiStoreCartItemInput[];
    deliveryPincode: string;
    customerLat?: number;
    customerLng?: number;
    preferredStrategy?: 'direct_collection' | 'store_to_store_relay';
  }): MultiStoreAllocationPreviewResult {
    const state = this.loadState();
    const settings = state.settings;
    const customerLat = Number.isFinite(input.customerLat) ? Number(input.customerLat) : 19.4173;
    const customerLng = Number.isFinite(input.customerLng) ? Number(input.customerLng) : 72.8205;
    const pincode = String(input.deliveryPincode || '401209').trim();

    // Filter active, serviceable stores with remaining fulfilment capacity
    const eligibleStores = state.stores
      .filter((s) => {
        if (!s.isOperating || s.capacityRemaining <= 0) return false;
        if (s.serviceablePincodes.length === 0) return true;
        return s.serviceablePincodes.includes(pincode) || pincode === '';
      })
      .map((s) => ({
        ...s,
        distanceKm: haversineKm(s.lat, s.lng, customerLat, customerLng),
      }));

    // Working copy of sellable inventory (onHand - reserved) so multi-item allocation stays deterministic
    const availableByStoreProduct = new Map<string, StoreProductInventoryRecord & { sellable: number }>();
    for (const inv of state.inventory) {
      const sellable = Math.max(0, inv.onHand - inv.reserved);
      availableByStoreProduct.set(`${inv.storeId}::${inv.productId}`, { ...inv, sellable });
    }

    // Track store buckets as items are allocated
    const allocatedBuckets = new Map<string, StoreAllocationBucket>();
    const unallocatedItems: MultiStoreAllocationPreviewResult['unallocatedItems'] = [];

    // Sort items by fewest candidate stores first (constrained items first minimizes total stores used!)
    const normalizedItems = input.items
      .filter((item) => item && item.productId && Number(item.quantity) > 0)
      .map((item) => {
        const candidates = eligibleStores.filter((st) => {
          const rec = availableByStoreProduct.get(`${st.storeId}::${item.productId}`);
          return Boolean(rec && rec.sellable > 0);
        });
        return { item, candidateCount: candidates.length };
      })
      .sort((a, b) => a.candidateCount - b.candidateCount);

    for (const { item } of normalizedItems) {
      let remainingQty = Math.max(1, Math.round(Number(item.quantity)));
      let totalAvailableForProduct = 0;

      // Score candidate stores deterministically:
      // Prefer stores ALREADY selected for other items in this cart (minimizes splits & delivery charges),
      // then apply admin allocation priority (distance / stock / priority rank).
      const candidates = eligibleStores
        .map((st) => {
          const inv = availableByStoreProduct.get(`${st.storeId}::${item.productId}`);
          const sellable = inv?.sellable || 0;
          totalAvailableForProduct += sellable;
          return { store: st, inv, sellable };
        })
        .filter((c) => c.sellable > 0)
        .sort((a, b) => {
          const aAlreadySelected = allocatedBuckets.has(a.store.storeId) ? 0 : 1;
          const bAlreadySelected = allocatedBuckets.has(b.store.storeId) ? 0 : 1;
          if (aAlreadySelected !== bAlreadySelected) return aAlreadySelected - bAlreadySelected;

          const aCanFulfilAll = a.sellable >= remainingQty ? 0 : 1;
          const bCanFulfilAll = b.sellable >= remainingQty ? 0 : 1;
          if (aCanFulfilAll !== bCanFulfilAll) return aCanFulfilAll - bCanFulfilAll;

          if (settings.inventoryAllocationPriority === 'highest_stock') {
            if (b.sellable !== a.sellable) return b.sellable - a.sellable;
          } else if (settings.inventoryAllocationPriority === 'store_priority') {
            const idxA = settings.storePriorityOrder.indexOf(a.store.storeId);
            const idxB = settings.storePriorityOrder.indexOf(b.store.storeId);
            const rankA = idxA === -1 ? a.store.priorityRank : idxA;
            const rankB = idxB === -1 ? b.store.priorityRank : idxB;
            if (rankA !== rankB) return rankA - rankB;
          }
          if (a.store.distanceKm !== b.store.distanceKm) {
            return a.store.distanceKm - b.store.distanceKm;
          }
          return a.store.priorityRank - b.store.priorityRank;
        });

      for (const candidate of candidates) {
        if (remainingQty <= 0 || !candidate.inv) break;
        const takeQty = Math.min(remainingQty, candidate.sellable);
        if (takeQty <= 0) continue;

        candidate.inv.sellable -= takeQty;
        remainingQty -= takeQty;

        const unitPrice = roundMoney(item.unitPrice || candidate.inv.unitPrice);
        const gstRate = Number(item.gstRate ?? candidate.inv.gstRate ?? 18);
        const lineTotal = roundMoney(unitPrice * takeQty);
        const taxAmount = roundMoney((lineTotal * gstRate) / (100 + gstRate));

        let bucket = allocatedBuckets.get(candidate.store.storeId);
        if (!bucket) {
          bucket = {
            storeId: candidate.store.storeId,
            storeName: candidate.store.storeName,
            distanceKm: candidate.store.distanceKm,
            items: [],
          };
          allocatedBuckets.set(candidate.store.storeId, bucket);
        }
        bucket.items.push({
          productId: item.productId,
          sku: item.sku || candidate.inv.sku,
          barcode: item.barcode || candidate.inv.barcode,
          productName: item.productName || candidate.inv.productName,
          variantLabel: item.variantLabel || candidate.inv.variantLabel,
          quantity: takeQty,
          unitPrice,
          gstRate,
          taxAmount,
          lineTotal,
        });
      }

      if (remainingQty > 0) {
        unallocatedItems.push({
          productId: item.productId,
          productName: item.productName,
          requestedQuantity: item.quantity,
          availableQuantity: Math.max(0, item.quantity - remainingQty),
          reason:
            totalAvailableForProduct === 0
              ? 'Out of stock across serviceable stores'
              : `Only ${item.quantity - remainingQty} unit(s) available in serviceable stores`,
        });
      }
    }

    // Group store buckets into fulfilment orders obeying HARD MAX = 2 source stores (or 1 if auto-split disabled / max=1)
    const maxStoresHardCap = Math.min(2, settings.maxStoresPerFulfilment);
    const bucketsArray = Array.from(allocatedBuckets.values()).sort((a, b) => {
      // Put store with most items first so pairing minimizes split impact
      const itemDiff = b.items.length - a.items.length;
      if (itemDiff !== 0) return itemDiff;
      return a.distanceKm - b.distanceKm;
    });

    const groupedStoreBuckets: StoreAllocationBucket[][] = [];
    if (maxStoresHardCap === 1 || !settings.autoOrderSplittingEnabled) {
      for (const b of bucketsArray) {
        groupedStoreBuckets.push([b]);
      }
    } else {
      // Pair stores deterministically to minimize inter-store relay distance & total customer orders
      const remaining = [...bucketsArray];
      while (remaining.length > 0) {
        const first = remaining.shift()!;
        if (remaining.length === 0) {
          groupedStoreBuckets.push([first]);
          break;
        }
        const firstStoreObj = state.stores.find((s) => s.storeId === first.storeId);
        // Find nearest second store within relayDistanceLimitKm
        let bestIdx = -1;
        let bestDist = Infinity;
        for (let i = 0; i < remaining.length; i++) {
          const secondStoreObj = state.stores.find((s) => s.storeId === remaining[i].storeId);
          const pairDist =
            firstStoreObj && secondStoreObj
              ? haversineKm(firstStoreObj.lat, firstStoreObj.lng, secondStoreObj.lat, secondStoreObj.lng)
              : 5;
          if (pairDist <= settings.relayDistanceLimitKm && pairDist < bestDist) {
            bestDist = pairDist;
            bestIdx = i;
          }
        }
        if (bestIdx !== -1 && (settings.relayFulfilmentEnabled || settings.directCollectionEnabled)) {
          const second = remaining.splice(bestIdx, 1)[0];
          groupedStoreBuckets.push([first, second]);
        } else {
          groupedStoreBuckets.push([first]);
        }
      }
    }

    const consolidationHub =
      state.stores.find((s) => s.storeId === settings.consolidationStoreId) ||
      state.stores.find((s) => s.isConsolidationHub) ||
      state.stores[0];

    const plannedOrders: PlannedFulfilmentOrderPreview[] = groupedStoreBuckets.map(
      (group, idx) => {
        const subtotal = roundMoney(
          group.reduce(
            (sum, b) => sum + b.items.reduce((s2, it) => s2 + it.lineTotal, 0),
            0
          )
        );
        const taxAmount = roundMoney(
          group.reduce(
            (sum, b) => sum + b.items.reduce((s2, it) => s2 + it.taxAmount, 0),
            0
          )
        );

        let strategy: MultiStoreStrategy = 'single_store';
        let relayDistanceKm = 0;
        let relayCost = 0;
        let consolidationStoreId: string | undefined;
        let consolidationStoreName: string | undefined;

        if (group.length === 2) {
          const s1 = state.stores.find((s) => s.storeId === group[0].storeId);
          const s2 = state.stores.find((s) => s.storeId === group[1].storeId);
          relayDistanceKm =
            s1 && s2 ? haversineKm(s1.lat, s1.lng, s2.lat, s2.lng) : 4.2;

          const desired = input.preferredStrategy || settings.defaultStrategy;
          if (desired === 'direct_collection' && settings.directCollectionEnabled) {
            strategy = 'direct_collection';
            relayCost = roundMoney(Math.max(15, relayDistanceKm * 4));
          } else if (settings.relayFulfilmentEnabled) {
            strategy = 'store_to_store_relay';
            relayCost = roundMoney(settings.relaySurcharge + relayDistanceKm * 3);
            // Explicitly designate receiving consolidation point (prefer one of the 2 source stores if it is the hub, else explicit consolidation counter)
            const hubIsSource = group.find((b) => b.storeId === consolidationHub?.storeId);
            const targetHub = hubIsSource
              ? state.stores.find((s) => s.storeId === hubIsSource.storeId)
              : consolidationHub;
            consolidationStoreId = targetHub?.storeId || group[0].storeId;
            consolidationStoreName = targetHub?.storeName || group[0].storeName;
          } else {
            strategy = 'direct_collection';
            relayCost = roundMoney(Math.max(15, relayDistanceKm * 4));
          }
        }

        const baseFee =
          subtotal >= settings.freeDeliveryThreshold ? 0 : settings.baseDeliveryCharge;
        const deliveryCharge = roundMoney(
          baseFee + (strategy === 'store_to_store_relay' ? settings.relaySurcharge : 0)
        );
        const maxDist = Math.max(...group.map((g) => g.distanceKm), 2);
        const estimatedDeliveryMins = Math.round(
          15 + maxDist * 2.5 + (group.length === 2 ? (strategy === 'store_to_store_relay' ? 14 : 8) : 0)
        );

        return {
          sequenceNumber: idx + 1,
          strategy,
          sourceStores: group,
          consolidationStoreId,
          consolidationStoreName,
          subtotal,
          taxAmount,
          deliveryCharge,
          relayCost,
          totalPayable: roundMoney(subtotal + deliveryCharge),
          estimatedDeliveryMins,
          relayDistanceKm,
        };
      }
    );

    const totalSourceStores = allocatedBuckets.size;
    const totalCustomerOrders = plannedOrders.length;
    const isSplitOrder = totalCustomerOrders > 1;
    const splitReason =
      isSplitOrder
        ? 'Your items are available at different nearby stores, so we have arranged separate deliveries.'
        : totalSourceStores === 2
          ? 'Your items are being consolidated from two nearby stores into one delivery.'
          : null;

    const totalItemsAmount = roundMoney(plannedOrders.reduce((s, o) => s + o.subtotal, 0));
    const totalDeliveryCharges = roundMoney(plannedOrders.reduce((s, o) => s + o.deliveryCharge, 0));
    const totalTaxAmount = roundMoney(plannedOrders.reduce((s, o) => s + o.taxAmount, 0));

    return {
      ok: unallocatedItems.length === 0 && plannedOrders.length > 0,
      totalSourceStores,
      totalCustomerOrders,
      isSplitOrder,
      splitReason,
      plannedOrders,
      unallocatedItems,
      totalItemsAmount,
      totalDeliveryCharges,
      totalTaxAmount,
      grandTotal: roundMoney(totalItemsAmount + totalDeliveryCharges),
    };
  }

  // --------------------------------------------------------------------------
  // ATOMIC MULTI-STORE ORDER CREATION (RESERVATION + REVALIDATE + ROLLBACK + IDEMPOTENCY)
  // --------------------------------------------------------------------------
  public createSplitOrdersAtomic(input: {
    idempotencyKey: string;
    customerId: string;
    customerName: string;
    customerPhone: string;
    deliveryPincode: string;
    deliveryArea: string;
    deliveryAddressLine: string;
    customerLat?: number;
    customerLng?: number;
    paymentMethod: string;
    paymentStatus?: string;
    paymentTransactionId?: string;
    requireServerPaymentVerification?: boolean;
    deliveryMode?: 'delivery' | 'store_pickup';
    orderType?: 'b2c' | 'b2b';
    city?: string;
    referralCode?: string;
    preferredStrategy?: 'direct_collection' | 'store_to_store_relay';
    items: MultiStoreCartItemInput[];
  }):
    | {
        ok: true;
        deduplicated: boolean;
        group: CustomerOrderGroupRecord;
        fulfilmentOrders: FulfilmentOrderRecord[];
      }
    | {
        ok: false;
        status: number;
        error: string;
        unallocatedItems?: MultiStoreAllocationPreviewResult['unallocatedItems'];
      } {
    const state = this.loadState();
    const cleanKey = String(input.idempotencyKey || '').trim();
    if (!cleanKey) {
      return { ok: false, status: 400, error: 'idempotencyKey is required to prevent duplicate orders and charges.' };
    }

    // 1. Duplicate payment / order idempotency check
    const existingGroup = state.customerGroups.find((g) => g.idempotencyKey === cleanKey);
    if (existingGroup) {
      const existingOrders = state.fulfilmentOrders.filter(
        (fo) => fo.customerGroupId === existingGroup.id
      );
      return {
        ok: true,
        deduplicated: true,
        group: existingGroup,
        fulfilmentOrders: existingOrders,
      };
    }

    // 2. Real-time stock check & allocation calculation
    const preview = this.previewAllocation({
      items: input.items,
      deliveryPincode: input.deliveryPincode,
      customerLat: input.customerLat,
      customerLng: input.customerLng,
      preferredStrategy: input.preferredStrategy,
    });

    if (!preview.ok || preview.unallocatedItems.length > 0 || preview.plannedOrders.length === 0) {
      state.allocationFailureCount += 1;
      this.persist();
      return {
        ok: false,
        status: 409,
        error:
          preview.unallocatedItems.length > 0
            ? `Insufficient stock for ${preview.unallocatedItems.map((u) => u.productName).join(', ')}. No charge was applied.`
            : 'No serviceable store inventory available for the requested cart.',
        unallocatedItems: preview.unallocatedItems,
      };
    }

    // Hard server-side invariant assertion: NEVER allow > 2 source stores in any fulfilment order
    for (const planned of preview.plannedOrders) {
      if (planned.sourceStores.length < 1 || planned.sourceStores.length > 2) {
        return {
          ok: false,
          status: 500,
          error: 'Server allocation invariant violation: fulfilment order exceeded 2 source stores.',
        };
      }
    }

    // 3. Atomic inventory reservation with rollback guarantee
    const groupId = `GRP-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const appliedReservations: Array<{ inv: StoreProductInventoryRecord; qty: number; res: InventoryReservationRecord }> = [];

    try {
      for (const planned of preview.plannedOrders) {
        for (const bucket of planned.sourceStores) {
          for (const item of bucket.items) {
            const inv = state.inventory.find(
              (r) => r.storeId === bucket.storeId && r.productId === item.productId
            );
            // Revalidate sellable stock immediately before reservation
            if (!inv || inv.onHand - inv.reserved < item.quantity) {
              throw new Error(
                `Real-time stock changed for "${item.productName}" at ${bucket.storeName}. Reservation rolled back.`
              );
            }
            inv.reserved += item.quantity;
            const resRec: InventoryReservationRecord = {
              id: `RES-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
              customerGroupId: groupId,
              storeId: bucket.storeId,
              productId: item.productId,
              quantity: item.quantity,
              status: 'reserved',
              expiresAt,
              createdAt: now,
            };
            appliedReservations.push({ inv, qty: item.quantity, res: resRec });
          }
        }
      }
    } catch (err) {
      // Atomic rollback of all reservations in this checkout attempt
      for (const entry of appliedReservations) {
        entry.inv.reserved = Math.max(0, entry.inv.reserved - entry.qty);
        entry.res.status = 'released';
      }
      state.allocationFailureCount += 1;
      this.persist();
      return {
        ok: false,
        status: 409,
        error: err instanceof Error ? err.message : 'Atomic inventory reservation failed.',
      };
    }

    // 4. Server-authoritative payment status check (never trust unverified client 'paid' when strict verification is requested)
    const payMethodNorm = String(input.paymentMethod || 'cod').toLowerCase();
    const isCodLike = payMethodNorm.includes('cod') || payMethodNorm.includes('store_pickup');
    const verifiedServerTxn = input.paymentTransactionId
      ? enterpriseOrderSecurityService.getPaymentTransaction(input.paymentTransactionId)
      : undefined;
    const isPaymentVerifiedOnServer =
      isCodLike ||
      Boolean(verifiedServerTxn && verifiedServerTxn.verificationStatus === 'verified_paid') ||
      !input.requireServerPaymentVerification;

    const initialWorkflowStatus: FulfilmentWorkflowStatus = isPaymentVerifiedOnServer
      ? 'placed'
      : 'payment_pending';
    const effectivePaymentStatus = isCodLike
      ? 'cod_pending'
      : verifiedServerTxn
        ? verifiedServerTxn.verificationStatus
        : input.requireServerPaymentVerification
          ? 'pending'
          : input.paymentStatus || 'paid';

    // 5. Commit fulfilment orders, reservations, cryptographic hashed OTPs, and store-scoped audio alerts
    const createdOrders: FulfilmentOrderRecord[] = [];
    const customerOtpMap = new Map<string, string>();
    for (const planned of preview.plannedOrders) {
      const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
      const fulfilmentOrderId = `FO-${Date.now().toString().slice(-6)}-${planned.sequenceNumber}-${rand}`;
      const customerOrderId = `JE-${Date.now().toString().slice(-5)}${planned.sequenceNumber}${rand.slice(0, 2)}`;
      const trackingId = `TRK-${customerOrderId}`;
      const finalDeliveryId = `FDL-${customerOrderId}`;
      const issuedOtp = enterpriseOrderSecurityService.issueDeliveryOtp({
        fulfilmentOrderId,
        customerOrderId,
        customerId: input.customerId,
      });
      customerOtpMap.set(fulfilmentOrderId, issuedOtp.plainOtpForCustomerNotification);

      const items: FulfilmentOrderItemRecord[] = [];
      for (const bucket of planned.sourceStores) {
        for (const it of bucket.items) {
          items.push({
            id: `FOI-${crypto.randomBytes(4).toString('hex')}`,
            fulfilmentOrderId,
            sourceStoreId: bucket.storeId,
            sourceStoreName: bucket.storeName,
            productId: it.productId,
            sku: it.sku,
            barcode: it.barcode,
            productName: it.productName,
            variantLabel: it.variantLabel,
            quantity: it.quantity,
            packedQuantity: 0,
            unitPrice: it.unitPrice,
            gstRate: it.gstRate,
            taxAmount: it.taxAmount,
            lineTotal: it.lineTotal,
            storeTaskStatus: 'pending_store_accept',
          });
        }
      }

      const foRecord: FulfilmentOrderRecord = {
        id: fulfilmentOrderId,
        customerOrderId,
        customerGroupId: groupId,
        trackingId,
        finalDeliveryId,
        paymentTransactionId: verifiedServerTxn?.id || input.paymentTransactionId,
        deliveryMode: input.deliveryMode || 'delivery',
        orderType: input.orderType || 'b2c',
        city: input.city || 'Mumbai MMR',
        customerId: input.customerId,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        deliveryArea: input.deliveryArea || 'Local Delivery Zone',
        deliveryPincode: input.deliveryPincode,
        deliveryAddressLine: input.deliveryAddressLine || '',
        sourceStoreIds: planned.sourceStores.map((s) => s.storeId),
        sourceStoreNames: planned.sourceStores.map((s) => s.storeName),
        consolidationStoreId: planned.consolidationStoreId,
        consolidationStoreName: planned.consolidationStoreName,
        strategy: planned.strategy,
        workflowStatus: initialWorkflowStatus,
        items,
        packages: [],
        subtotal: planned.subtotal,
        taxAmount: planned.taxAmount,
        deliveryCharge: planned.deliveryCharge,
        relayCost: planned.relayCost,
        finalTotal: planned.totalPayable,
        estimatedDeliveryMins: planned.estimatedDeliveryMins,
        deliveryOtp: '****', // Stored hashed in enterpriseOrderSecurityService; never plaintext in operational state
        deliveryOtpRequired: true,
        codExpectedAmount: isCodLike ? planned.totalPayable : 0,
        codCollectedAmount: 0,
        codReconciled: !isCodLike,
        slaDueAt: new Date(Date.now() + planned.estimatedDeliveryMins * 60 * 1000).toISOString(),
        referralCode: input.referralCode ? String(input.referralCode).trim().toUpperCase() : undefined,
        refundStatus: 'none',
        refundAmount: 0,
        statusHistory: [
          {
            fromStatus: null,
            toStatus: initialWorkflowStatus,
            actorId: input.customerId,
            actorRole: 'customer',
            note: `Order created (${planned.strategy}, ${planned.sourceStores.length} source store(s), payment: ${effectivePaymentStatus})`,
            timestamp: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };

      createdOrders.push(foRecord);
      state.fulfilmentOrders.unshift(foRecord);

      for (const entry of appliedReservations) {
        if (foRecord.sourceStoreIds.includes(entry.res.storeId)) {
          entry.res.fulfilmentOrderId = fulfilmentOrderId;
          entry.res.status = 'committed';
        }
      }

      enterpriseOrderSecurityService.recordAuditEvent({
        userId: input.customerId,
        userName: input.customerName,
        role: 'customer',
        storeId: foRecord.sourceStoreIds[0],
        module: 'orders',
        action: 'fulfilment_order.created',
        recordId: foRecord.id,
        newValue: {
          customerGroupId: groupId,
          strategy: foRecord.strategy,
          sourceStoreIds: foRecord.sourceStoreIds,
          workflowStatus: foRecord.workflowStatus,
          finalTotal: foRecord.finalTotal,
        },
        confirmationOutcome: 'system',
      });

      // Trigger real-time NEW ORDER audio alert ONLY when payment is verified/eligible COD
      if (initialWorkflowStatus === 'placed') {
        for (const bucket of planned.sourceStores) {
          const storeItemCount = bucket.items.reduce((sum, i) => sum + i.quantity, 0);
          const storeSubtotal = roundMoney(bucket.items.reduce((sum, i) => sum + i.lineTotal, 0));
          realtimeAudioNotificationService.emitNotification({
            eventId: `evt-new-order-${foRecord.id}-${bucket.storeId}`,
            orderId: foRecord.customerOrderId,
            fulfilmentOrderId: foRecord.id,
            notificationType: 'new_order',
            targetRole: 'store',
            targetStoreId: bucket.storeId,
            recipientLabel: `${bucket.storeName} (Store Team)`,
            priority: 'urgent',
            payload: {
              orderId: foRecord.customerOrderId,
              fulfilmentOrderId: foRecord.id,
              customerName: foRecord.customerName,
              orderValue: storeSubtotal,
              itemCount: storeItemCount,
              placedAt: now,
              storeId: bucket.storeId,
              storeName: bucket.storeName,
              strategy: foRecord.strategy,
            },
          });
        }
      }

      // Bind referral attribution server-side if referralCode was present
      if (foRecord.referralCode) {
        try {
          affiliateService.processOrderLifecycleEvent(
            {
              idempotencyKey: `order_placed:${foRecord.id}`,
              eventType: 'order_placed',
              orderId: foRecord.id,
              customerId: foRecord.customerId,
              customerName: foRecord.customerName,
              customerPhone: foRecord.customerPhone,
              orderTotal: foRecord.finalTotal,
              paymentMethod: isCodLike ? 'cod' : 'prepaid',
              referralCode: foRecord.referralCode,
              items: foRecord.items.map((it) => ({
                productId: it.productId,
                productName: it.productName,
                category: 'Electronics',
                quantity: it.quantity,
                unitPrice: it.unitPrice,
                lineTotal: it.lineTotal,
              })),
            },
            { id: input.customerId, name: input.customerName, role: 'customer' }
          );
        } catch {
          // Non-blocking affiliate hook
        }
      }
    }

    for (const entry of appliedReservations) {
      state.reservations.unshift(entry.res);
    }

    const groupRecord: CustomerOrderGroupRecord = {
      id: groupId,
      idempotencyKey: cleanKey,
      customerId: input.customerId,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      deliveryPincode: input.deliveryPincode,
      deliveryArea: input.deliveryArea,
      deliveryAddressLine: input.deliveryAddressLine,
      totalSourceStores: preview.totalSourceStores,
      totalFulfilmentOrders: createdOrders.length,
      fulfilmentOrderIds: createdOrders.map((o) => o.id),
      totalItemsAmount: preview.totalItemsAmount,
      totalDeliveryCharges: preview.totalDeliveryCharges,
      totalTaxAmount: preview.totalTaxAmount,
      grandTotal: preview.grandTotal,
      paymentMethod: input.paymentMethod,
      paymentStatus: effectivePaymentStatus,
      splitReason: preview.splitReason,
      createdAt: now,
    };

    state.customerGroups.unshift(groupRecord);
    this.persist();
    void this.syncGroupAndOrdersToSupabase(groupRecord, createdOrders);

    // Return plaintext deliveryOtp ONLY in the customer's immediate checkout response
    const customerFacingOrders = createdOrders.map((o) => ({
      ...o,
      deliveryOtp: customerOtpMap.get(o.id) || '****',
    }));

    return {
      ok: true,
      deduplicated: false,
      group: groupRecord,
      fulfilmentOrders: customerFacingOrders,
    };
  }

  // --------------------------------------------------------------------------
  // STRICT STORE ISOLATION & ROLE-BASED DTO PROJECTION HELPERS
  // --------------------------------------------------------------------------
  private canActorAccessStore(actor: MultiStoreActor, storeId: string): boolean {
    if (GLOBAL_ORDER_OPS_ROLES.has(actor.role)) return true;
    if (!Array.isArray(actor.allowedStoreIds) || actor.allowedStoreIds.length === 0) return false;
    return actor.allowedStoreIds.includes(storeId);
  }

  private projectOrderForActor(order: FulfilmentOrderRecord, actor: MultiStoreActor): FulfilmentOrderRecord {
    const isOwningCustomer = actor.role === 'customer' && actor.id === order.customerId;
    const isRider = RIDER_ROLES.has(actor.role);
    const customerOtp = isOwningCustomer
      ? enterpriseOrderSecurityService.getCustomerOwnOtp(order.id, actor.id) || '****'
      : '****';

    return {
      ...order,
      items: [...order.items],
      packages: [...order.packages],
      // CRITICAL OTP SECURITY: Never expose plaintext OTP to operational users or riders!
      deliveryOtp: customerOtp,
      // Minimum customer info for non-assigned riders
      customerPhone:
        isRider && order.assignedFinalRiderId && order.assignedFinalRiderId !== actor.id
          ? 'MASKED'
          : order.customerPhone,
    };
  }

  public listFulfilmentOrdersForActor(actor: MultiStoreActor, filters?: {
    storeId?: string;
    customerId?: string;
    riderId?: string;
    mode?: 'customer' | 'store' | 'packer' | 'counter' | 'relay_rider' | 'final_rider' | 'admin';
  }): { ok: true; orders: FulfilmentOrderRecord[]; groups: CustomerOrderGroupRecord[] } | { ok: false; status: number; error: string } {
    const state = this.loadState();

    // Enforce store isolation when storeId filter is explicitly requested by store-scoped roles
    if (
      filters?.storeId &&
      !GLOBAL_ORDER_OPS_ROLES.has(actor.role) &&
      actor.role !== 'customer' &&
      !RIDER_ROLES.has(actor.role)
    ) {
      if (!this.canActorAccessStore(actor, filters.storeId)) {
        return {
          ok: false,
          status: 403,
          error: `Unauthorized store access: you are not permitted to access store "${filters.storeId}" orders.`,
        };
      }
    }

    let orders = state.fulfilmentOrders.map((o) => this.projectOrderForActor(o, actor));

    if (filters?.mode === 'customer' || actor.role === 'customer') {
      const targetCustomerId = actor.role === 'customer' ? actor.id : filters?.customerId || actor.id;
      orders = orders.filter((o) => o.customerId === targetCustomerId);
    } else if (filters?.mode === 'final_rider' || actor.role === 'final_delivery_rider' || actor.role === 'delivery_staff') {
      // Final delivery rider sees ONLY customer-ready / assigned orders (never unconsolidated partial relay orders!)
      const effectiveRiderId = RIDER_ROLES.has(actor.role) ? actor.id : filters?.riderId;
      orders = orders.filter((o) =>
        ['rider_pickup_ready', 'out_for_delivery', 'delivered'].includes(o.workflowStatus)
      );
      if (effectiveRiderId) {
        orders = orders.filter(
          (o) => o.assignedFinalRiderId === effectiveRiderId || (!o.assignedFinalRiderId && !RIDER_ROLES.has(actor.role))
        );
      }
    } else if (filters?.storeId) {
      const targetStore = filters.storeId;
      orders = orders
        .filter(
          (o) =>
            o.sourceStoreIds.includes(targetStore) || o.consolidationStoreId === targetStore
        )
        .map((o) => ({
          ...o,
          items:
            GLOBAL_ORDER_OPS_ROLES.has(actor.role) || o.consolidationStoreId === targetStore
              ? o.items
              : o.items.filter((it) => it.sourceStoreId === targetStore),
        }));
    } else if (
      !GLOBAL_ORDER_OPS_ROLES.has(actor.role) &&
      !RIDER_ROLES.has(actor.role) &&
      !FINANCE_REFUND_ROLES.has(actor.role) &&
      actor.role !== 'customer_support' &&
      Array.isArray(actor.allowedStoreIds) &&
      actor.allowedStoreIds.length > 0
    ) {
      const allowedSet = new Set(actor.allowedStoreIds);
      orders = orders
        .filter(
          (o) =>
            o.sourceStoreIds.some((id) => allowedSet.has(id)) ||
            (o.consolidationStoreId && allowedSet.has(o.consolidationStoreId))
        )
        .map((o) => ({
          ...o,
          items: o.items.filter((it) => allowedSet.has(it.sourceStoreId)),
        }));
    }

    const groupIds = new Set(orders.map((o) => o.customerGroupId));
    const groups = state.customerGroups.filter((g) => groupIds.has(g.id));
    return { ok: true, orders, groups };
  }

  // --------------------------------------------------------------------------
  // EVENT-DRIVEN WORKFLOW TRANSITIONS (WITH STRICT VALIDATION & AUDIO TRIGGERS)
  // --------------------------------------------------------------------------
  private transitionOrder(
    order: FulfilmentOrderRecord,
    nextStatus: FulfilmentWorkflowStatus,
    actor: MultiStoreActor,
    note?: string
  ): { ok: true } | { ok: false; error: string } {
    if (order.workflowStatus === nextStatus) return { ok: true };
    const allowed = VALID_WORKFLOW_TRANSITIONS[order.workflowStatus] || [];
    if (!allowed.includes(nextStatus)) {
      return {
        ok: false,
        error: `Invalid order workflow transition from "${order.workflowStatus}" to "${nextStatus}".`,
      };
    }
    const now = new Date().toISOString();
    order.statusHistory.push({
      fromStatus: order.workflowStatus,
      toStatus: nextStatus,
      actorId: actor.id,
      actorRole: actor.role,
      note,
      timestamp: now,
    });
    order.workflowStatus = nextStatus;
    order.updatedAt = now;
    return { ok: true };
  }

  // STAGE 1 -> 2: Store Accepts Order & Assigns Packer (stops Store New Order alert, fires Packer Task alert)
  public acceptStoreOrderAndAssignPacker(params: {
    fulfilmentOrderId: string;
    storeId: string;
    packerId: string;
    packerName: string;
    pickingInstructions?: string;
    priority?: 'normal' | 'high' | 'urgent';
    actor: MultiStoreActor;
  }): { ok: true; order: FulfilmentOrderRecord } | { ok: false; status: number; error: string } {
    const state = this.loadState();
    const order = state.fulfilmentOrders.find(
      (o) => o.id === params.fulfilmentOrderId || o.customerOrderId === params.fulfilmentOrderId
    );
    if (!order) return { ok: false, status: 404, error: 'Fulfilment order not found.' };
    if (!order.sourceStoreIds.includes(params.storeId)) {
      return { ok: false, status: 403, error: 'Store is not allocated to this fulfilment order.' };
    }
    if (!this.canActorAccessStore(params.actor, params.storeId)) {
      return { ok: false, status: 403, error: 'Unauthorized: store staff cannot modify another store order.' };
    }
    if (order.workflowStatus === 'cancelled' || order.workflowStatus === 'delivered') {
      return { ok: false, status: 409, error: `Cannot accept order in "${order.workflowStatus}" state.` };
    }

    const storeItems = order.items.filter((i) => i.sourceStoreId === params.storeId);
    for (const it of storeItems) {
      if (it.storeTaskStatus === 'pending_store_accept') {
        it.storeTaskStatus = 'packing';
      }
    }

    order.assignedPackerId = params.packerId;
    order.assignedPackerName = params.packerName;

    if (order.workflowStatus === 'placed') {
      order.acceptedAt = order.acceptedAt || new Date().toISOString();
      const t1 = this.transitionOrder(order, 'store_accepted', params.actor, `Accepted by store ${params.storeId}`);
      if (!t1.ok) return { ok: false, status: 409, error: t1.error };
    }
    if (order.workflowStatus === 'store_accepted') {
      order.packingStartedAt = order.packingStartedAt || new Date().toISOString();
      const t2 = this.transitionOrder(
        order,
        'packing_assigned',
        params.actor,
        `Assigned to packer ${params.packerName}`
      );
      if (!t2.ok) return { ok: false, status: 409, error: t2.error };
    }

    // Stop Store New Order alert immediately for this store
    realtimeAudioNotificationService.supersedeOrderAlerts({
      orderId: order.customerOrderId,
      fulfilmentOrderId: order.id,
      notificationTypes: ['new_order'],
      storeId: params.storeId,
      actorLabel: `${params.actor.name} (${params.actor.id})`,
    });

    const storeName =
      state.stores.find((s) => s.storeId === params.storeId)?.storeName || params.storeId;
    const itemCount = storeItems.reduce((s, i) => s + i.quantity, 0);

    // Emit Packer Task audio notification strictly to assigned packer & store
    realtimeAudioNotificationService.emitNotification({
      eventId: `evt-packing-task-${order.id}-${params.storeId}-${params.packerId}`,
      orderId: order.customerOrderId,
      fulfilmentOrderId: order.id,
      notificationType: 'packing_task',
      targetRole: 'packer',
      targetStoreId: params.storeId,
      targetUserId: params.packerId,
      recipientLabel: `${params.packerName} (${storeName})`,
      priority: params.priority || 'high',
      payload: {
        orderId: order.customerOrderId,
        fulfilmentOrderId: order.id,
        itemCount,
        pickingInstructions:
          params.pickingInstructions ||
          `Pick & barcode-verify ${itemCount} item(s): ${storeItems.map((i) => `${i.productName} x${i.quantity}`).join(', ')}`,
        priority: params.priority || 'high',
        storeId: params.storeId,
        storeName,
        strategy: order.strategy,
      },
    });

    this.persist();
    return { ok: true, order };
  }

  // --------------------------------------------------------------------------
  // SERVER-SIDE PACKER BARCODE SCAN VALIDATION (NEVER TRUST DECODER ALONE)
  // --------------------------------------------------------------------------
  public validatePackerBarcodeScan(
    req: PackerBarcodeScanRequest,
    actor: MultiStoreActor
  ): PackerBarcodeScanValidationResponse {
    const state = this.loadState();
    const now = new Date().toISOString();
    const deviceId = String(req.deviceId || actor.deviceId || 'packer-scanner-web').slice(0, 120);

    // Prevent duplicate rapid API requests using idempotencyKey
    if (req.idempotencyKey) {
      const prev = state.barcodeScans.find((s) => s.idempotencyKey === req.idempotencyKey);
      if (prev) {
        const audioCueMap: Record<
          PackerBarcodeScanRecord['scanResult'],
          PackerBarcodeScanValidationResponse['audioCue']
        > = {
          success: 'scan_success',
          failed_decode: 'scan_failed',
          wrong_product: 'wrong_product',
          duplicate_scan: 'duplicate_scan',
          quantity_mismatch: 'quantity_mismatch',
          unauthorized_scan: 'unauthorized_scan',
          pending_validation: 'scan_failed',
        };
        return {
          ok: prev.scanResult === 'success',
          scanResult: prev.scanResult,
          audioCue: audioCueMap[prev.scanResult],
          message:
            prev.scanResult === 'success'
              ? 'Scan Successful'
              : prev.failureReason || 'Duplicate scan request deduplicated',
          expectedProductName: prev.expectedProductName,
          scannedProductName: prev.scannedProductName,
          requiredQuantity: prev.requiredQuantity,
          updatedScannedQuantity: prev.scannedQuantityAfter,
          itemCompleted: prev.scannedQuantityAfter >= prev.requiredQuantity,
          requiresSupervisorApproval: prev.scanResult === 'quantity_mismatch',
          deduplicated: true,
          record: prev,
        };
      }
    }

    // Look up matching fulfilment order & item if present
    const linkedOrder = req.fulfilmentOrderId
      ? state.fulfilmentOrders.find(
          (o) => o.id === req.fulfilmentOrderId || o.customerOrderId === req.fulfilmentOrderId
        )
      : state.fulfilmentOrders.find((o) => o.customerOrderId === req.orderId);

    const linkedItem = linkedOrder?.items.find(
      (it) =>
        (!req.storeId || it.sourceStoreId === req.storeId) &&
        (it.sku.toLowerCase() === String(req.expectedSku || '').trim().toLowerCase() ||
          (req.expectedProductId && it.productId === req.expectedProductId))
    );

    const requiredQty = Math.max(1, Number(linkedItem?.quantity ?? req.requiredQuantity ?? 1));
    const currentQty = Math.max(0, Number(linkedItem?.packedQuantity ?? req.currentScannedQuantity ?? 0));
    const requestedIncrement = Math.max(1, Number(req.requestedIncrement ?? 1));
    const expectedSku = String(linkedItem?.sku || req.expectedSku || '').trim();
    const expectedProductName = String(
      linkedItem?.productName || req.expectedProductName || expectedSku || 'Expected Product'
    );
    const expectedVariant = String(linkedItem?.variantLabel || req.expectedVariant || '').trim().toLowerCase();
    const cleanScanned = String(req.scannedBarcode || '').trim();

    const buildAndPersist = (params: {
      scanResult: PackerBarcodeScanRecord['scanResult'];
      audioCue: PackerBarcodeScanValidationResponse['audioCue'];
      message: string;
      updatedQty: number;
      scannedProductName?: string;
      failureReason?: string;
      requiresSupervisorApproval?: boolean;
    }): PackerBarcodeScanValidationResponse => {
      const record: PackerBarcodeScanRecord = {
        id: `SCAN-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        idempotencyKey: req.idempotencyKey,
        orderId: String(linkedOrder?.customerOrderId || req.orderId),
        fulfilmentOrderId: linkedOrder?.id || req.fulfilmentOrderId,
        storeId: linkedItem?.sourceStoreId || req.storeId,
        packerId: req.packerId || actor.id,
        packerName: req.packerName || actor.name,
        expectedSku,
        expectedProductName,
        scannedBarcode: cleanScanned || 'UNREADABLE',
        scannedProductName: params.scannedProductName,
        productVariant: req.scannedVariant || req.expectedVariant,
        requiredQuantity: requiredQty,
        scannedQuantityAfter: params.updatedQty,
        scanResult: params.scanResult,
        failureReason: params.failureReason,
        deviceId,
        supervisorApprovedBy: req.supervisorOverrideBy,
        scannedAt: now,
      };
      state.barcodeScans.unshift(record);
      if (state.barcodeScans.length > 5000) state.barcodeScans.length = 5000;
      this.persist();
      void this.syncBarcodeScanToSupabase(record);

      return {
        ok: params.scanResult === 'success',
        scanResult: params.scanResult,
        audioCue: params.audioCue,
        message: params.message,
        expectedProductName,
        scannedProductName: params.scannedProductName,
        requiredQuantity: requiredQty,
        updatedScannedQuantity: params.updatedQty,
        itemCompleted: params.updatedQty === requiredQty,
        requiresSupervisorApproval: Boolean(params.requiresSupervisorApproval),
        record,
      };
    };

    // 0. Strict Store Authorization Check on Packing Scan (blocks cross-store scans!)
    const targetStoreId = linkedItem?.sourceStoreId || req.storeId;
    if (targetStoreId && !this.canActorAccessStore(actor, targetStoreId)) {
      enterpriseOrderSecurityService.recordAuditEvent({
        userId: actor.id,
        userName: actor.name,
        role: actor.role,
        storeId: targetStoreId,
        module: 'warehouse_wms',
        action: 'packer_scan.unauthorized_store',
        recordId: String(linkedOrder?.id || req.orderId),
        reason: `Actor attempted barcode scan for unauthorized store "${targetStoreId}"`,
        confirmationOutcome: 'rejected',
      });
      return buildAndPersist({
        scanResult: 'unauthorized_scan',
        audioCue: 'unauthorized_scan',
        message: `Unauthorized Scan – You do not have access to store ${targetStoreId}`,
        updatedQty: currentQty,
        failureReason: `Cross-store scan blocked for actor ${actor.id} on store ${targetStoreId}`,
      });
    }

    // 1. Validate current order status (cannot pack cancelled, payment_pending, or already delivered orders)
    const effectiveOrderStatus = String(linkedOrder?.workflowStatus || req.currentOrderStatus || 'packing_assigned').toLowerCase();
    if (['cancelled', 'delivered', 'out_for_delivery', 'payment_pending', 'payment_failed'].includes(effectiveOrderStatus)) {
      return buildAndPersist({
        scanResult: 'failed_decode',
        audioCue: 'scan_failed',
        message: `Scan Blocked – Order is already ${effectiveOrderStatus.replace(/_/g, ' ')}`,
        updatedQty: currentQty,
        failureReason: `Invalid order status (${effectiveOrderStatus}) for packing scan`,
      });
    }

    // 2. Failed decode / unreadable barcode
    if (req.decodeFailed || !cleanScanned || cleanScanned.length < 3) {
      return buildAndPersist({
        scanResult: 'failed_decode',
        audioCue: 'scan_failed',
        message: 'Scan Failed – Please Scan Again',
        updatedQty: currentQty,
        failureReason: 'Barcode scanner failed to decode barcode cleanly',
      });
    }

    // 3. Validate barcode & SKU & variant match
    const expectedBarcodeSet = new Set<string>(
      [
        linkedItem?.barcode,
        linkedItem?.sku,
        expectedSku,
        ...(Array.isArray(req.expectedBarcodes) ? req.expectedBarcodes : []),
      ]
        .map((b) => String(b || '').trim().toLowerCase())
        .filter(Boolean)
    );

    const matchedInvByBarcode =
      state.inventory.find(
        (inv) =>
          inv.barcode.toLowerCase() === cleanScanned.toLowerCase() ||
          inv.sku.toLowerCase() === cleanScanned.toLowerCase()
      ) ||
      INITIAL_PRODUCTS.find(
        (p) =>
          (p.barcode && p.barcode.toLowerCase() === cleanScanned.toLowerCase()) ||
          p.sku.toLowerCase() === cleanScanned.toLowerCase() ||
          (p.eanNumbers || []).some((e) => e.toLowerCase() === cleanScanned.toLowerCase())
      );

    const isBarcodeMatch = expectedBarcodeSet.has(cleanScanned.toLowerCase());
    const scannedVariantClean = String(req.scannedVariant || '').trim().toLowerCase();
    const isVariantMismatch =
      Boolean(expectedVariant && scannedVariantClean && expectedVariant !== scannedVariantClean);

    if (!isBarcodeMatch || isVariantMismatch) {
      const scannedProdName =
        matchedInvByBarcode && 'productName' in matchedInvByBarcode
          ? matchedInvByBarcode.productName
          : matchedInvByBarcode && 'name' in matchedInvByBarcode
            ? matchedInvByBarcode.name
            : `Unmatched Barcode (${cleanScanned})`;
      return buildAndPersist({
        scanResult: 'wrong_product',
        audioCue: 'wrong_product',
        message: 'Wrong Product Scanned!',
        updatedQty: currentQty,
        scannedProductName: scannedProdName,
        failureReason: isVariantMismatch
          ? `Variant mismatch: scanned "${req.scannedVariant}", expected "${req.expectedVariant}"`
          : `Scanned "${scannedProdName}" (${cleanScanned}), expected "${expectedProductName}" (${expectedSku})`,
      });
    }

    // 4. Duplicate scan (already reached required quantity)
    if (currentQty >= requiredQty && requestedIncrement === 1) {
      return buildAndPersist({
        scanResult: 'duplicate_scan',
        audioCue: 'duplicate_scan',
        message: 'Item Already Scanned',
        updatedQty: currentQty,
        scannedProductName: expectedProductName,
        failureReason: `Item already reached required quantity (${currentQty}/${requiredQty})`,
      });
    }

    // 5. Quantity mismatch (scanned total would exceed required quantity)
    if (currentQty + requestedIncrement > requiredQty) {
      return buildAndPersist({
        scanResult: 'quantity_mismatch',
        audioCue: 'quantity_mismatch',
        message: `Quantity Mismatch – Expected ${requiredQty}, Attempted ${currentQty + requestedIncrement}`,
        updatedQty: currentQty,
        scannedProductName: expectedProductName,
        failureReason: `Attempted quantity (${currentQty + requestedIncrement}) exceeds required quantity (${requiredQty}). Supervisor approval required.`,
        requiresSupervisorApproval: true,
      });
    }

    // 6. Valid scan -> atomically increment packed quantity
    const nextQty = currentQty + requestedIncrement;
    if (linkedItem) {
      linkedItem.packedQuantity = nextQty;
      if (nextQty >= linkedItem.quantity) {
        linkedItem.storeTaskStatus = 'packed';
      }
    }

    return buildAndPersist({
      scanResult: 'success',
      audioCue: 'scan_success',
      message: 'Scan Successful',
      updatedQty: nextQty,
      scannedProductName: expectedProductName,
    });
  }

  public syncOfflinePackerScans(
    queuedScans: PackerBarcodeScanRequest[],
    actor: MultiStoreActor
  ): { ok: true; syncedCount: number; results: PackerBarcodeScanValidationResponse[] } {
    const results: PackerBarcodeScanValidationResponse[] = [];
    for (const scan of queuedScans.slice(0, 100)) {
      results.push(this.validatePackerBarcodeScan(scan, actor));
    }
    return { ok: true, syncedCount: results.length, results };
  }

  public listBarcodeScanHistory(filters?: {
    orderId?: string;
    packerId?: string;
    storeId?: string;
    result?: string;
    limit?: number;
  }): PackerBarcodeScanRecord[] {
    const state = this.loadState();
    const orderId = String(filters?.orderId || '').trim().toLowerCase();
    const packerId = String(filters?.packerId || '').trim().toLowerCase();
    const storeId = String(filters?.storeId || '').trim();
    const result = String(filters?.result || '').trim().toLowerCase();
    const limit = Math.min(Math.max(Number(filters?.limit) || 150, 1), 500);

    return state.barcodeScans
      .filter((s) => {
        if (orderId && !s.orderId.toLowerCase().includes(orderId)) return false;
        if (packerId && !s.packerId.toLowerCase().includes(packerId)) return false;
        if (storeId && s.storeId !== storeId) return false;
        if (result && result !== 'all' && s.scanResult.toLowerCase() !== result) return false;
        return true;
      })
      .slice(0, limit);
  }

  // --------------------------------------------------------------------------
  // STAGE 2 -> 3: PACKER COMPLETES PACKING & CREATES TRACEABLE PACKAGE -> COUNTER ALERT
  // --------------------------------------------------------------------------
  public completeStorePackingAndHandoverToCounter(params: {
    fulfilmentOrderId: string;
    storeId: string;
    packerId: string;
    packerName: string;
    actor: MultiStoreActor;
  }):
    | { ok: true; order: FulfilmentOrderRecord; packageRecord: RelayPackageRecord }
    | { ok: false; status: number; error: string } {
    const state = this.loadState();
    const order = state.fulfilmentOrders.find(
      (o) => o.id === params.fulfilmentOrderId || o.customerOrderId === params.fulfilmentOrderId
    );
    if (!order) return { ok: false, status: 404, error: 'Fulfilment order not found.' };
    if (!order.sourceStoreIds.includes(params.storeId)) {
      return { ok: false, status: 403, error: 'Store is not part of this fulfilment order.' };
    }
    if (!this.canActorAccessStore(params.actor, params.storeId)) {
      return { ok: false, status: 403, error: 'Unauthorized store packing update.' };
    }

    const storeItems = order.items.filter((i) => i.sourceStoreId === params.storeId);
    const unpacked = storeItems.filter((i) => i.packedQuantity < i.quantity);
    if (unpacked.length > 0) {
      return {
        ok: false,
        status: 409,
        error: `Cannot complete packing: ${unpacked.map((u) => `${u.productName} (${u.packedQuantity}/${u.quantity})`).join(', ')} not fully barcode-verified.`,
      };
    }

    const now = new Date().toISOString();
    for (const it of storeItems) {
      it.storeTaskStatus = 'handed_to_counter';
    }

    const sourceStoreName =
      state.stores.find((s) => s.storeId === params.storeId)?.storeName || params.storeId;
    const destStoreId = order.consolidationStoreId || params.storeId;
    const destStoreName =
      state.stores.find((s) => s.storeId === destStoreId)?.storeName || destStoreId;

    // Create traceable package linked to parent customer order & source store
    let pkg = order.packages.find((p) => p.sourceStoreId === params.storeId);
    if (!pkg) {
      const pkgCode = `PKG-${order.customerOrderId.replace(/[^A-Z0-9]/gi, '').slice(-6)}-${params.storeId.slice(-3).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      pkg = {
        id: pkgCode,
        packageBarcode: pkgCode,
        customerOrderId: order.customerOrderId,
        fulfilmentOrderId: order.id,
        sourceStoreId: params.storeId,
        sourceStoreName,
        destinationStoreId: destStoreId,
        destinationStoreName: destStoreName,
        packerId: params.packerId,
        packerName: params.packerName,
        itemCount: storeItems.reduce((s, i) => s + i.quantity, 0),
        itemSummary: storeItems.map((i) => `${i.productName} x${i.quantity}`),
        status: 'at_source_counter',
        packedAt: now,
        updatedAt: now,
      };
      order.packages.push(pkg);
    } else {
      pkg.status = 'at_source_counter';
      pkg.updatedAt = now;
    }

    state.packageScans.unshift({
      id: `PSCAN-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      packageId: pkg.id,
      packageBarcode: pkg.packageBarcode,
      fulfilmentOrderId: order.id,
      scanStage: 'packer_seal',
      actorId: params.packerId,
      actorRole: params.actor.role,
      storeId: params.storeId,
      deviceId: params.actor.deviceId,
      result: 'verified',
      note: 'Package sealed and handed to store counter',
      scannedAt: now,
    });

    state.handoverRecords.unshift({
      id: `HND-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      fulfilmentOrderId: order.id,
      storeId: params.storeId,
      handoverType: 'packer_to_counter',
      fromActorId: params.packerId,
      packageIds: [pkg.id],
      status: 'pending',
      createdAt: now,
    });

    // If all source stores have completed packing, transition order to packing_completed
    const allStoresPacked = order.sourceStoreIds.every((sid) =>
      order.packages.some((p) => p.sourceStoreId === sid)
    );
    if (allStoresPacked && ['store_accepted', 'packing_assigned', 'packing_in_progress'].includes(order.workflowStatus)) {
      order.packingCompletedAt = now;
      this.transitionOrder(order, 'packing_completed', params.actor, 'All allocated store items packed');
    }

    // Stop Packer alert for this store
    realtimeAudioNotificationService.supersedeOrderAlerts({
      orderId: order.customerOrderId,
      fulfilmentOrderId: order.id,
      notificationTypes: ['packing_task'],
      storeId: params.storeId,
      actorLabel: `${params.packerName} (${params.packerId})`,
    });

    // Trigger READY FOR PICKUP audio alert to Counter staff at this store
    realtimeAudioNotificationService.emitNotification({
      eventId: `evt-counter-ready-${order.id}-${params.storeId}`,
      orderId: order.customerOrderId,
      fulfilmentOrderId: order.id,
      notificationType: 'ready_at_counter',
      targetRole: 'counter',
      targetStoreId: params.storeId,
      recipientLabel: `${sourceStoreName} Counter`,
      priority: 'high',
      payload: {
        orderId: order.customerOrderId,
        fulfilmentOrderId: order.id,
        packerName: params.packerName,
        packingCompletedAt: now,
        counterHandoverStatus: 'Pending Counter Confirmation',
        storeId: params.storeId,
        storeName: sourceStoreName,
        destinationStoreName: destStoreName,
        packageIds: [pkg.id],
        strategy: order.strategy,
      },
    });

    this.persist();
    return { ok: true, order, packageRecord: pkg };
  }

  // --------------------------------------------------------------------------
  // STAGE 3 -> 4: COUNTER CONFIRMS HANDOVER -> CREATES RELAY TASK OR RIDER PICKUP ALERT
  // --------------------------------------------------------------------------
  public confirmCounterHandover(params: {
    fulfilmentOrderId: string;
    storeId: string;
    refuse?: boolean;
    refusalReason?: string;
    assignedRiderId?: string;
    assignedRiderName?: string;
    actor: MultiStoreActor;
  }):
    | { ok: true; order: FulfilmentOrderRecord; relayTask?: RelayTaskRecord }
    | { ok: false; status: number; error: string } {
    const state = this.loadState();
    const order = state.fulfilmentOrders.find(
      (o) => o.id === params.fulfilmentOrderId || o.customerOrderId === params.fulfilmentOrderId
    );
    if (!order) return { ok: false, status: 404, error: 'Fulfilment order not found.' };
    if (!this.canActorAccessStore(params.actor, params.storeId)) {
      return { ok: false, status: 403, error: 'Unauthorized counter handover action.' };
    }

    const pkg = order.packages.find((p) => p.sourceStoreId === params.storeId);
    if (!pkg) {
      return { ok: false, status: 409, error: 'No packed package found for this store at counter.' };
    }

    const now = new Date().toISOString();
    const handoverRec = state.handoverRecords.find(
      (h) =>
        h.fulfilmentOrderId === order.id &&
        h.storeId === params.storeId &&
        h.handoverType === 'packer_to_counter'
    );

    // Handle Store Refuses Handover exception cleanly
    if (params.refuse) {
      if (handoverRec) {
        handoverRec.status = 'refused';
        handoverRec.note = params.refusalReason || 'Counter refused handover due to packaging inspection issue';
        handoverRec.verifiedAt = now;
      }
      pkg.status = 'packed';
      pkg.updatedAt = now;
      realtimeAudioNotificationService.supersedeOrderAlerts({
        orderId: order.customerOrderId,
        fulfilmentOrderId: order.id,
        notificationTypes: ['ready_at_counter'],
        storeId: params.storeId,
        actorLabel: `${params.actor.name} (Refused Handover)`,
      });
      // Re-alert packer to repack/fix issue
      realtimeAudioNotificationService.emitNotification({
        eventId: `evt-repack-${order.id}-${params.storeId}-${Date.now()}`,
        orderId: order.customerOrderId,
        fulfilmentOrderId: order.id,
        notificationType: 'packing_task',
        targetRole: 'packer',
        targetStoreId: params.storeId,
        targetUserId: order.assignedPackerId || null,
        recipientLabel: `${order.assignedPackerName || 'Packer'} (Handover Refused)`,
        priority: 'urgent',
        payload: {
          orderId: order.customerOrderId,
          fulfilmentOrderId: order.id,
          itemCount: pkg.itemCount,
          pickingInstructions: `Counter refused package ${pkg.id}: ${params.refusalReason || 'Inspect & reseal package'}`,
          priority: 'urgent',
          storeId: params.storeId,
          storeName: pkg.sourceStoreName,
        },
      });
      this.persist();
      return { ok: true, order };
    }

    if (handoverRec) {
      handoverRec.status = 'confirmed';
      handoverRec.toActorId = params.actor.id;
      handoverRec.verifiedAt = now;
    }

    state.packageScans.unshift({
      id: `PSCAN-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      packageId: pkg.id,
      packageBarcode: pkg.packageBarcode,
      fulfilmentOrderId: order.id,
      scanStage: 'source_counter_receive',
      actorId: params.actor.id,
      actorRole: params.actor.role,
      storeId: params.storeId,
      result: 'verified',
      note: 'Counter confirmed receipt of package',
      scannedAt: now,
    });

    // Stop Counter Ready alert for this store
    realtimeAudioNotificationService.supersedeOrderAlerts({
      orderId: order.customerOrderId,
      fulfilmentOrderId: order.id,
      notificationTypes: ['ready_at_counter'],
      storeId: params.storeId,
      actorLabel: `${params.actor.name} (${params.actor.id})`,
    });

    // Check if all source stores confirmed counter handover
    const confirmedStoreIds = new Set(
      state.handoverRecords
        .filter(
          (h) =>
            h.fulfilmentOrderId === order.id &&
            h.handoverType === 'packer_to_counter' &&
            h.status === 'confirmed'
        )
        .map((h) => h.storeId)
    );
    const allStoresConfirmedAtCounter = order.sourceStoreIds.every((sid) =>
      confirmedStoreIds.has(sid)
    );

    if (!allStoresConfirmedAtCounter) {
      this.persist();
      return { ok: true, order };
    }

    if (order.workflowStatus === 'packing_completed') {
      this.transitionOrder(
        order,
        'counter_handover_confirmed',
        params.actor,
        'All source store counters confirmed package handover'
      );
    }

    // Strategy B: Store-to-Store Relay -> create Relay Task (max 2 stores per leg!) & emit Relay Rider Audio Alert
    if (order.strategy === 'store_to_store_relay' && order.sourceStoreIds.length === 2) {
      const consolidationId = order.consolidationStoreId || order.sourceStoreIds[0];
      const consolidationName =
        state.stores.find((s) => s.storeId === consolidationId)?.storeName || consolidationId;

      let relayTask = state.relayTasks.find((t) => t.fulfilmentOrderId === order.id);
      if (!relayTask) {
        const taskId = `RLY-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
        const legs: RelayLegRecord[] = [];
        let seq = 1;
        for (const srcId of order.sourceStoreIds) {
          if (srcId === consolidationId) continue;
          const srcStore = state.stores.find((s) => s.storeId === srcId);
          const dstStore = state.stores.find((s) => s.storeId === consolidationId);
          const dist =
            srcStore && dstStore
              ? haversineKm(srcStore.lat, srcStore.lng, dstStore.lat, dstStore.lng)
              : 4;
          legs.push({
            id: `LEG-${taskId}-${seq}`,
            relayTaskId: taskId,
            fulfilmentOrderId: order.id,
            sequenceNo: seq++,
            fromStoreId: srcId,
            fromStoreName: srcStore?.storeName || srcId,
            toStoreId: consolidationId,
            toStoreName: consolidationName,
            distanceKm: dist,
            transferCost: roundMoney(order.relayCost / Math.max(1, order.sourceStoreIds.length)),
            status: 'pending',
          });
        }

        // If consolidation store is a separate hub, create 2 sequential legs (Store 1 -> Consolidation, Store 2 -> Consolidation)
        // Every leg strictly involves exactly 2 distinct locations!
        const packagesToRelay = order.packages.filter((p) => p.sourceStoreId !== consolidationId);
        // Mark any package already at consolidation store as received_at_consolidation
        for (const p of order.packages) {
          p.relayTaskId = taskId;
          if (p.sourceStoreId === consolidationId) {
            p.status = 'received_at_consolidation';
          }
        }

        relayTask = {
          id: taskId,
          fulfilmentOrderId: order.id,
          customerOrderId: order.customerOrderId,
          assignedRelayRiderId: params.assignedRiderId,
          assignedRelayRiderName: params.assignedRiderName,
          consolidationStoreId: consolidationId,
          consolidationStoreName: consolidationName,
          sourceStoreIds: [...order.sourceStoreIds],
          sourceStoreNames: [...order.sourceStoreNames],
          legs,
          expectedPackageCount: packagesToRelay.length || order.packages.length,
          collectedPackageIds: [],
          verifiedPackageIds: order.packages
            .filter((p) => p.sourceStoreId === consolidationId)
            .map((p) => p.id),
          status: params.assignedRiderId ? 'assigned' : 'available',
          createdAt: now,
          updatedAt: now,
        };
        order.relayTaskId = taskId;
        state.relayTasks.unshift(relayTask);
      }

      realtimeAudioNotificationService.emitNotification({
        eventId: `evt-relay-assigned-${relayTask.id}`,
        orderId: order.customerOrderId,
        fulfilmentOrderId: order.id,
        notificationType: 'relay_task_assigned',
        targetRole: 'relay_rider',
        targetUserId: params.assignedRiderId || null,
        recipientLabel: params.assignedRiderName || 'Relay Riders Pool',
        priority: 'high',
        payload: {
          orderId: order.customerOrderId,
          fulfilmentOrderId: order.id,
          relayTaskId: relayTask.id,
          storeLocation: order.sourceStoreNames.join(' → '),
          destinationStoreName: consolidationName,
          packageIds: order.packages.map((p) => p.id),
          pickupInstructions: `Collect ${relayTask.expectedPackageCount} package(s) and transfer to ${consolidationName}`,
          strategy: order.strategy,
        },
      });

      this.persist();
      return { ok: true, order, relayTask };
    }

    // Single-store OR Strategy A (Direct Collection): ready immediately for Final Delivery Rider
    for (const p of order.packages) {
      p.status = 'ready_for_final_rider';
      p.updatedAt = now;
    }
    order.assignedFinalRiderId = params.assignedRiderId || order.assignedFinalRiderId || 'rider-1';
    order.assignedFinalRiderName = params.assignedRiderName || order.assignedFinalRiderName || 'Ramesh Kumar';
    this.transitionOrder(
      order,
      'rider_pickup_ready',
      params.actor,
      'Order ready at counter for rider pickup'
    );

    realtimeAudioNotificationService.emitNotification({
      eventId: `evt-rider-pickup-${order.id}-${order.assignedFinalRiderId}`,
      orderId: order.customerOrderId,
      fulfilmentOrderId: order.id,
      notificationType: 'rider_pickup',
      targetRole: 'rider',
      targetUserId: order.assignedFinalRiderId,
      recipientLabel: order.assignedFinalRiderName,
      priority: 'urgent',
      payload: {
        orderId: order.customerOrderId,
        fulfilmentOrderId: order.id,
        storeLocation: order.sourceStoreNames.join(' + '),
        customerDeliveryArea: `${order.deliveryArea} (${order.deliveryPincode})`,
        pickupInstructions: `Scan package(s): ${order.packages.map((p) => p.packageBarcode).join(', ')}`,
        packageIds: order.packages.map((p) => p.id),
        strategy: order.strategy,
      },
    });

    this.persist();
    return { ok: true, order };
  }

  // --------------------------------------------------------------------------
  // RELAY RIDER WORKFLOW (ACCEPT -> SCAN COLLECT -> HANDOVER -> CONSOLIDATION VERIFY)
  // --------------------------------------------------------------------------
  public listRelayTasks(riderId?: string): RelayTaskRecord[] {
    const state = this.loadState();
    if (!riderId) return state.relayTasks;
    return state.relayTasks.filter(
      (t) => t.status === 'available' || t.assignedRelayRiderId === riderId
    );
  }

  public acceptRelayTask(params: {
    relayTaskId: string;
    riderId: string;
    riderName: string;
    actor: MultiStoreActor;
  }): { ok: true; relayTask: RelayTaskRecord } | { ok: false; status: number; error: string } {
    const state = this.loadState();
    const task = state.relayTasks.find((t) => t.id === params.relayTaskId);
    if (!task) return { ok: false, status: 404, error: 'Relay task not found.' };
    if (!['available', 'assigned', 'failed'].includes(task.status)) {
      return { ok: false, status: 409, error: `Relay task cannot be accepted in "${task.status}" status.` };
    }

    const now = new Date().toISOString();
    task.assignedRelayRiderId = params.riderId;
    task.assignedRelayRiderName = params.riderName;
    task.status = 'collecting_store_1';
    task.acceptedAt = now;
    task.failureReason = undefined;
    task.updatedAt = now;
    if (task.legs[0]) {
      task.legs[0].status = 'in_progress';
      task.legs[0].startedAt = now;
    }

    const order = state.fulfilmentOrders.find((o) => o.id === task.fulfilmentOrderId);
    if (order) {
      order.assignedRelayRiderId = params.riderId;
      order.assignedRelayRiderName = params.riderName;
      if (order.workflowStatus === 'counter_handover_confirmed') {
        this.transitionOrder(order, 'relay_in_transit', params.actor, `Relay rider ${params.riderName} accepted relay task`);
      }
    }

    realtimeAudioNotificationService.supersedeOrderAlerts({
      orderId: task.customerOrderId,
      fulfilmentOrderId: task.fulfilmentOrderId,
      notificationTypes: ['relay_task_assigned'],
      actorLabel: `${params.riderName} (${params.riderId})`,
    });

    this.persist();
    return { ok: true, relayTask: task };
  }

  public relayRiderScanCollectPackage(params: {
    relayTaskId: string;
    packageBarcode: string;
    actor: MultiStoreActor;
  }): { ok: true; relayTask: RelayTaskRecord; packageRecord: RelayPackageRecord } | { ok: false; status: number; error: string } {
    const state = this.loadState();
    const task = state.relayTasks.find((t) => t.id === params.relayTaskId);
    if (!task) return { ok: false, status: 404, error: 'Relay task not found.' };

    const order = state.fulfilmentOrders.find((o) => o.id === task.fulfilmentOrderId);
    if (!order) return { ok: false, status: 404, error: 'Linked fulfilment order not found.' };

    const pkg = order.packages.find(
      (p) =>
        p.packageBarcode.toLowerCase() === params.packageBarcode.trim().toLowerCase() ||
        p.id.toLowerCase() === params.packageBarcode.trim().toLowerCase()
    );
    if (!pkg) {
      return {
        ok: false,
        status: 400,
        error: `Package barcode "${params.packageBarcode}" does not belong to relay task ${task.id}.`,
      };
    }

    if (task.collectedPackageIds.includes(pkg.id)) {
      return { ok: false, status: 409, error: `Package ${pkg.id} was already scanned and collected.` };
    }

    const now = new Date().toISOString();
    pkg.status = 'collected_by_relay';
    pkg.updatedAt = now;
    task.collectedPackageIds.push(pkg.id);

    state.packageScans.unshift({
      id: `PSCAN-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      packageId: pkg.id,
      packageBarcode: pkg.packageBarcode,
      fulfilmentOrderId: order.id,
      scanStage: 'relay_rider_pickup',
      actorId: params.actor.id,
      actorRole: params.actor.role,
      storeId: pkg.sourceStoreId,
      deviceId: params.actor.deviceId,
      result: 'verified',
      note: 'Relay rider barcode-verified package pickup',
      scannedAt: now,
    });

    if (task.collectedPackageIds.length >= task.expectedPackageCount) {
      task.status = 'en_route_consolidation';
    } else {
      task.status = 'collecting_store_2';
    }
    task.updatedAt = now;

    this.persist();
    return { ok: true, relayTask: task, packageRecord: pkg };
  }

  public reportRelayCollectionFailure(params: {
    relayTaskId: string;
    reason: string;
    actor: MultiStoreActor;
  }): { ok: true; relayTask: RelayTaskRecord } | { ok: false; status: number; error: string } {
    const state = this.loadState();
    const task = state.relayTasks.find((t) => t.id === params.relayTaskId);
    if (!task) return { ok: false, status: 404, error: 'Relay task not found.' };

    const now = new Date().toISOString();
    task.status = 'failed';
    task.failureReason = params.reason || 'Relay rider failed to collect package from source store';
    task.updatedAt = now;
    for (const leg of task.legs) {
      if (leg.status === 'in_progress') leg.status = 'failed';
    }

    // Re-alert dispatch / relay pool for urgent reassignment
    realtimeAudioNotificationService.emitNotification({
      eventId: `evt-relay-reassign-${task.id}-${Date.now()}`,
      orderId: task.customerOrderId,
      fulfilmentOrderId: task.fulfilmentOrderId,
      notificationType: 'relay_task_assigned',
      targetRole: 'relay_rider',
      recipientLabel: 'Relay Riders Pool (Reassignment Needed)',
      priority: 'urgent',
      payload: {
        orderId: task.customerOrderId,
        fulfilmentOrderId: task.fulfilmentOrderId,
        relayTaskId: task.id,
        storeLocation: task.sourceStoreNames.join(' → '),
        destinationStoreName: task.consolidationStoreName,
        pickupInstructions: `URGENT REASSIGNMENT: Previous relay failed (${task.failureReason})`,
      },
    });

    this.persist();
    return { ok: true, relayTask: task };
  }

  // Consolidation Counter Scans & Verifies All Transferred Packages (BLOCKS incomplete orders!)
  public verifyConsolidationHandover(params: {
    relayTaskId: string;
    scannedPackageBarcodes: string[];
    assignedFinalRiderId?: string;
    assignedFinalRiderName?: string;
    actor: MultiStoreActor;
  }):
    | { ok: true; relayTask: RelayTaskRecord; order: FulfilmentOrderRecord }
    | { ok: false; status: number; error: string; missingPackageIds?: string[] } {
    const state = this.loadState();
    const task = state.relayTasks.find((t) => t.id === params.relayTaskId);
    if (!task) return { ok: false, status: 404, error: 'Relay task not found.' };

    const order = state.fulfilmentOrders.find((o) => o.id === task.fulfilmentOrderId);
    if (!order) return { ok: false, status: 404, error: 'Fulfilment order not found.' };

    if (!this.canActorAccessStore(params.actor, task.consolidationStoreId)) {
      return { ok: false, status: 403, error: 'Unauthorized: only receiving consolidation counter staff can verify handover.' };
    }

    const now = new Date().toISOString();
    const normalizedBarcodes = new Set(
      params.scannedPackageBarcodes.map((b) => String(b || '').trim().toLowerCase()).filter(Boolean)
    );

    for (const pkg of order.packages) {
      if (
        normalizedBarcodes.has(pkg.packageBarcode.toLowerCase()) ||
        normalizedBarcodes.has(pkg.id.toLowerCase())
      ) {
        if (!task.verifiedPackageIds.includes(pkg.id)) {
          task.verifiedPackageIds.push(pkg.id);
        }
        pkg.status = 'received_at_consolidation';
        pkg.updatedAt = now;
        state.packageScans.unshift({
          id: `PSCAN-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          packageId: pkg.id,
          packageBarcode: pkg.packageBarcode,
          fulfilmentOrderId: order.id,
          scanStage: 'consolidation_counter_receive',
          actorId: params.actor.id,
          actorRole: params.actor.role,
          storeId: task.consolidationStoreId,
          result: 'verified',
          note: 'Verified at consolidation counter',
          scannedAt: now,
        });
      }
    }

    // Check completeness: EVERY package belonging to this fulfilment order MUST be verified!
    const missingPackageIds = order.packages
      .filter((p) => !task.verifiedPackageIds.includes(p.id))
      .map((p) => p.id);

    if (missingPackageIds.length > 0) {
      task.status = 'handed_over_pending_verify';
      task.updatedAt = now;
      state.handoverRecords.unshift({
        id: `HND-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        fulfilmentOrderId: order.id,
        storeId: task.consolidationStoreId,
        handoverType: 'relay_to_consolidation',
        fromActorId: task.assignedRelayRiderId || 'relay_rider',
        toActorId: params.actor.id,
        packageIds: [...task.verifiedPackageIds],
        status: 'incomplete',
        note: `Incomplete consolidation handover. Missing package(s): ${missingPackageIds.join(', ')}`,
        createdAt: now,
      });
      this.persist();
      return {
        ok: false,
        status: 409,
        error: `Incomplete consolidation handover! Missing package(s): ${missingPackageIds.join(', ')}. Order cannot be released to Final Delivery Rider until all packages are verified.`,
        missingPackageIds,
      };
    }

    // All packages verified -> Complete Relay Task, mark ready for Final Delivery Rider & fire Final Rider Audio Alert
    task.status = 'completed';
    task.completedAt = now;
    task.updatedAt = now;
    for (const leg of task.legs) {
      leg.status = 'completed';
      leg.completedAt = now;
    }

    for (const p of order.packages) {
      p.status = 'ready_for_final_rider';
      p.updatedAt = now;
    }

    order.assignedFinalRiderId = params.assignedFinalRiderId || order.assignedFinalRiderId || 'rider-2';
    order.assignedFinalRiderName = params.assignedFinalRiderName || order.assignedFinalRiderName || 'Vikram Singh';

    if (order.workflowStatus === 'relay_in_transit' || order.workflowStatus === 'counter_handover_confirmed') {
      this.transitionOrder(
        order,
        'consolidated_at_counter',
        params.actor,
        `All ${order.packages.length} packages verified at ${task.consolidationStoreName}`
      );
    }
    this.transitionOrder(
      order,
      'rider_pickup_ready',
      params.actor,
      `Consolidated parcel ready for Final Rider ${order.assignedFinalRiderName}`
    );

    // Emit Counter Received notification + Final Delivery Rider Pickup alert
    realtimeAudioNotificationService.emitNotification({
      eventId: `evt-counter-received-${order.id}`,
      orderId: order.customerOrderId,
      fulfilmentOrderId: order.id,
      notificationType: 'package_received_counter',
      targetRole: 'counter',
      targetStoreId: task.consolidationStoreId,
      recipientLabel: `${task.consolidationStoreName} Consolidation Counter`,
      priority: 'normal',
      payload: {
        orderId: order.customerOrderId,
        fulfilmentOrderId: order.id,
        storeId: task.consolidationStoreId,
        storeName: task.consolidationStoreName,
        packageIds: order.packages.map((p) => p.id),
        counterHandoverStatus: 'Consolidated & Ready for Final Rider',
      },
    });

    realtimeAudioNotificationService.emitNotification({
      eventId: `evt-final-rider-assigned-${order.id}-${order.assignedFinalRiderId}`,
      orderId: order.customerOrderId,
      fulfilmentOrderId: order.id,
      notificationType: 'final_delivery_assigned',
      targetRole: 'final_rider',
      targetUserId: order.assignedFinalRiderId,
      recipientLabel: order.assignedFinalRiderName,
      priority: 'urgent',
      payload: {
        orderId: order.customerOrderId,
        fulfilmentOrderId: order.id,
        storeLocation: task.consolidationStoreName,
        customerDeliveryArea: `${order.deliveryArea} (${order.deliveryPincode})`,
        pickupInstructions: `Collect all ${order.packages.length} consolidated package(s): ${order.packages.map((p) => p.packageBarcode).join(', ')}`,
        packageIds: order.packages.map((p) => p.id),
        strategy: order.strategy,
      },
    });

    this.persist();
    return { ok: true, relayTask: task, order };
  }

  // --------------------------------------------------------------------------
  // STAGE 4 -> 5: FINAL RIDER SCAN PICKUP (BLOCKS INCOMPLETE ORDER) & DELIVER (BLOCKS BEFORE PICKUP)
  // --------------------------------------------------------------------------
  public confirmFinalRiderPickup(params: {
    fulfilmentOrderId: string;
    scannedPackageBarcodes: string[];
    actor: MultiStoreActor;
  }): { ok: true; order: FulfilmentOrderRecord } | { ok: false; status: number; error: string; missingPackageIds?: string[] } {
    const state = this.loadState();
    const order = state.fulfilmentOrders.find(
      (o) => o.id === params.fulfilmentOrderId || o.customerOrderId === params.fulfilmentOrderId
    );
    if (!order) return { ok: false, status: 404, error: 'Fulfilment order not found.' };

    // Enforce rider task ownership isolation
    if (
      RIDER_ROLES.has(params.actor.role) &&
      order.assignedFinalRiderId &&
      order.assignedFinalRiderId !== params.actor.id
    ) {
      return {
        ok: false,
        status: 403,
        error: 'Unauthorized rider pickup: this delivery is assigned to another rider.',
      };
    }

    if (order.workflowStatus !== 'rider_pickup_ready') {
      return {
        ok: false,
        status: 409,
        error: `Order is not ready for final rider pickup (current state: ${order.workflowStatus}).`,
      };
    }

    // Verify rider scanned EVERY consolidated package (blocks incomplete pickup!)
    const scannedSet = new Set(
      params.scannedPackageBarcodes.map((b) => String(b || '').trim().toLowerCase()).filter(Boolean)
    );
    const missing = order.packages
      .filter(
        (p) =>
          !scannedSet.has(p.packageBarcode.toLowerCase()) && !scannedSet.has(p.id.toLowerCase())
      )
      .map((p) => p.id);

    if (order.packages.length === 0 || missing.length > 0) {
      enterpriseOrderSecurityService.raiseSlaException({
        eventCode: 'missing_package',
        fulfilmentOrderId: order.id,
        storeId: order.consolidationStoreId || order.sourceStoreIds[0],
        severity: 'critical',
        summary: `Incomplete final rider pickup blocked on ${order.customerOrderId}. Missing packages: ${missing.join(', ') || 'none sealed'}.`,
      });
      return {
        ok: false,
        status: 409,
        error:
          order.packages.length === 0
            ? 'No verified packages exist for this order.'
            : `Cannot confirm pickup for incomplete order. Missing package scan(s): ${missing.join(', ')}.`,
        missingPackageIds: missing,
      };
    }

    const now = new Date().toISOString();
    if (!order.assignedFinalRiderId && RIDER_ROLES.has(params.actor.role)) {
      order.assignedFinalRiderId = params.actor.id;
      order.assignedFinalRiderName = params.actor.name;
    }

    for (const p of order.packages) {
      p.status = 'picked_by_final_rider';
      p.updatedAt = now;
      state.packageScans.unshift({
        id: `PSCAN-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        packageId: p.id,
        packageBarcode: p.packageBarcode,
        fulfilmentOrderId: order.id,
        scanStage: 'final_rider_pickup',
        actorId: params.actor.id,
        actorRole: params.actor.role,
        result: 'verified',
        note: 'Final delivery rider confirmed package pickup',
        scannedAt: now,
      });
    }

    order.pickupConfirmedAt = now;
    const tr = this.transitionOrder(
      order,
      'out_for_delivery',
      params.actor,
      `Final rider ${params.actor.name} scanned all ${order.packages.length} package(s) and confirmed pickup`
    );
    if (!tr.ok) return { ok: false, status: 409, error: tr.error };

    enterpriseOrderSecurityService.recordAuditEvent({
      userId: params.actor.id,
      userName: params.actor.name,
      role: params.actor.role,
      storeId: order.consolidationStoreId || order.sourceStoreIds[0],
      module: 'delivery',
      action: 'final_rider.pickup_confirmed',
      recordId: order.id,
      newValue: { status: 'out_for_delivery', packages: order.packages.map((p) => p.packageBarcode) },
      confirmationOutcome: 'confirmed',
    });

    realtimeAudioNotificationService.supersedeOrderAlerts({
      orderId: order.customerOrderId,
      fulfilmentOrderId: order.id,
      notificationTypes: ['rider_pickup', 'final_delivery_assigned', 'package_ready_collection'],
      actorLabel: `${params.actor.name} (${params.actor.id})`,
    });

    this.persist();
    return { ok: true, order: this.projectOrderForActor(order, params.actor) };
  }

  public confirmFinalDelivery(params: {
    fulfilmentOrderId: string;
    deliveryOtp: string;
    podPhotoUrl?: string;
    podNote?: string;
    codCollectedAmount?: number;
    actor: MultiStoreActor;
  }): { ok: true; order: FulfilmentOrderRecord } | { ok: false; status: number; error: string; locked?: boolean } {
    const state = this.loadState();
    const order = state.fulfilmentOrders.find(
      (o) => o.id === params.fulfilmentOrderId || o.customerOrderId === params.fulfilmentOrderId
    );
    if (!order) return { ok: false, status: 404, error: 'Fulfilment order not found.' };

    // Strict rider ownership guard
    if (
      RIDER_ROLES.has(params.actor.role) &&
      order.assignedFinalRiderId &&
      order.assignedFinalRiderId !== params.actor.id
    ) {
      return {
        ok: false,
        status: 403,
        error: 'Unauthorized delivery completion: order is assigned to another rider.',
      };
    }

    // STRICT GUARD: Never allow a rider to mark delivered before valid pickup confirmation!
    if (order.workflowStatus !== 'out_for_delivery' || !order.pickupConfirmedAt) {
      return {
        ok: false,
        status: 409,
        error: 'Delivery blocked: valid rider pickup confirmation is required before marking an order delivered.',
      };
    }

    // Verify COD collection if applicable
    if ((order.codExpectedAmount || 0) > 0 && params.codCollectedAmount !== undefined) {
      if (Math.abs(Number(params.codCollectedAmount) - (order.codExpectedAmount || 0)) > 0.01) {
        return {
          ok: false,
          status: 409,
          error: `COD collection mismatch: expected ₹${order.codExpectedAmount}, received ₹${params.codCollectedAmount}.`,
        };
      }
    }

    // Cryptographic Hashed OTP Verification with attempt lockout & expiry
    const otpCheck = enterpriseOrderSecurityService.verifyDeliveryOtp({
      fulfilmentOrderId: order.id,
      candidateOtp: params.deliveryOtp,
      actorId: params.actor.id,
      actorRole: params.actor.role,
    });
    if (!otpCheck.ok) {
      return { ok: false, status: otpCheck.status, error: otpCheck.error, locked: otpCheck.locked };
    }

    const now = new Date().toISOString();
    order.deliveredAt = now;
    order.podPhotoUrl = params.podPhotoUrl ? String(params.podPhotoUrl).slice(0, 500) : order.podPhotoUrl;
    order.podNote = params.podNote ? String(params.podNote).slice(0, 300) : 'Customer OTP verified at doorstep';
    order.podCapturedAt = now;
    if ((order.codExpectedAmount || 0) > 0) {
      order.codCollectedAmount = params.codCollectedAmount ?? order.codExpectedAmount;
      order.codReconciled = true;
    }

    for (const p of order.packages) {
      p.status = 'delivered';
      p.updatedAt = now;
    }

    // Deduct final onHand + reserved stock cleanly upon delivery
    for (const it of order.items) {
      const inv = state.inventory.find(
        (r) => r.storeId === it.sourceStoreId && r.productId === it.productId
      );
      if (inv) {
        inv.onHand = Math.max(0, inv.onHand - it.quantity);
        inv.reserved = Math.max(0, inv.reserved - it.quantity);
      }
    }

    this.transitionOrder(order, 'delivered', params.actor, 'Hashed OTP verified, POD captured, and delivered');

    enterpriseOrderSecurityService.recordAuditEvent({
      userId: params.actor.id,
      userName: params.actor.name,
      role: params.actor.role,
      storeId: order.consolidationStoreId || order.sourceStoreIds[0],
      module: 'delivery',
      action: 'final_rider.delivery_completed',
      recordId: order.id,
      newValue: {
        status: 'delivered',
        deliveredAt: now,
        codCollectedAmount: order.codCollectedAmount,
        podCapturedAt: order.podCapturedAt,
      },
      confirmationOutcome: 'confirmed',
    });

    // Trigger post-delivery affiliate commission settlement (deduplicated)
    if (order.referralCode) {
      try {
        affiliateService.processOrderLifecycleEvent(
          {
            idempotencyKey: `order_delivered:${order.id}`,
            eventType: 'delivered',
            orderId: order.id,
            customerId: order.customerId,
            orderTotal: order.finalTotal,
            referralCode: order.referralCode,
          },
          { id: params.actor.id, name: params.actor.name, role: params.actor.role }
        );
      } catch {
        // Non-blocking affiliate delivery trigger
      }
    }

    this.persist();
    return { ok: true, order: this.projectOrderForActor(order, params.actor) };
  }

  // --------------------------------------------------------------------------
  // SERVER-VERIFIED PAYMENT UNLOCK, OTP RESEND & CONTROLLED EXCEPTION TRANSITIONS
  // --------------------------------------------------------------------------
  public resendDeliveryOtpForCustomer(params: {
    fulfilmentOrderId: string;
    actor: MultiStoreActor;
  }): { ok: true; expiresAt: string; message: string } | { ok: false; status: number; error: string } {
    const state = this.loadState();
    const order = state.fulfilmentOrders.find(
      (o) => o.id === params.fulfilmentOrderId || o.customerOrderId === params.fulfilmentOrderId
    );
    if (!order) return { ok: false, status: 404, error: 'Fulfilment order not found.' };
    if (params.actor.role !== 'customer' && !GLOBAL_ORDER_OPS_ROLES.has(params.actor.role)) {
      return { ok: false, status: 403, error: 'Unauthorized OTP resend request.' };
    }
    const targetCustomerId = params.actor.role === 'customer' ? params.actor.id : order.customerId;
    const res = enterpriseOrderSecurityService.resendDeliveryOtp({
      fulfilmentOrderId: order.id,
      customerId: targetCustomerId,
    });
    if (!res.ok) return res;
    return {
      ok: true,
      expiresAt: res.expiresAt,
      message: 'A fresh 4-digit delivery OTP has been issued to the customer.',
    };
  }

  public releasePaymentPendingOrder(params: {
    fulfilmentOrderId: string;
    paymentTransactionId: string;
    actor: MultiStoreActor;
  }): { ok: true; order: FulfilmentOrderRecord } | { ok: false; status: number; error: string } {
    if (!FINANCE_REFUND_ROLES.has(params.actor.role) && params.actor.role !== 'system') {
      return { ok: false, status: 403, error: 'Only Finance or verified payment webhooks may release payment-pending orders.' };
    }
    const state = this.loadState();
    const order = state.fulfilmentOrders.find(
      (o) => o.id === params.fulfilmentOrderId || o.customerOrderId === params.fulfilmentOrderId
    );
    if (!order) return { ok: false, status: 404, error: 'Fulfilment order not found.' };
    if (order.workflowStatus !== 'payment_pending') {
      return { ok: true, order: this.projectOrderForActor(order, params.actor) };
    }

    const txn = enterpriseOrderSecurityService.getPaymentTransaction(params.paymentTransactionId);
    if (!txn || txn.verificationStatus !== 'verified_paid') {
      return { ok: false, status: 409, error: 'Payment transaction is not verified_paid on the server.' };
    }

    order.paymentTransactionId = txn.id;
    const tr = this.transitionOrder(order, 'placed', params.actor, `Payment ${txn.id} verified on server`);
    if (!tr.ok) return { ok: false, status: 409, error: tr.error };

    // Fire store-scoped NEW ORDER audio alerts now that payment is verified
    for (const storeId of order.sourceStoreIds) {
      const storeItems = order.items.filter((i) => i.sourceStoreId === storeId);
      const storeName = storeItems[0]?.sourceStoreName || storeId;
      realtimeAudioNotificationService.emitNotification({
        eventId: `evt-new-order-${order.id}-${storeId}`,
        orderId: order.customerOrderId,
        fulfilmentOrderId: order.id,
        notificationType: 'new_order',
        targetRole: 'store',
        targetStoreId: storeId,
        recipientLabel: `${storeName} (Store Team)`,
        priority: 'urgent',
        payload: {
          orderId: order.customerOrderId,
          fulfilmentOrderId: order.id,
          customerName: order.customerName,
          orderValue: roundMoney(storeItems.reduce((s, i) => s + i.lineTotal, 0)),
          itemCount: storeItems.reduce((s, i) => s + i.quantity, 0),
          placedAt: order.createdAt,
          storeId,
          storeName,
          strategy: order.strategy,
        },
      });
    }

    this.persist();
    return { ok: true, order: this.projectOrderForActor(order, params.actor) };
  }

  public transitionControlledException(params: {
    fulfilmentOrderId: string;
    nextStatus: 'packing_exception' | 'delivery_failed' | 'return_requested' | 'returned';
    reason: string;
    actor: MultiStoreActor;
  }): { ok: true; order: FulfilmentOrderRecord } | { ok: false; status: number; error: string } {
    const state = this.loadState();
    const order = state.fulfilmentOrders.find(
      (o) => o.id === params.fulfilmentOrderId || o.customerOrderId === params.fulfilmentOrderId
    );
    if (!order) return { ok: false, status: 404, error: 'Fulfilment order not found.' };

    if (params.nextStatus === 'packing_exception' && !SUPERVISOR_OVERRIDE_ROLES.has(params.actor.role)) {
      return { ok: false, status: 403, error: 'Supervisor or manager authority required to log packing exception.' };
    }
    if (params.nextStatus === 'delivery_failed' && !RIDER_ROLES.has(params.actor.role) && !GLOBAL_ORDER_OPS_ROLES.has(params.actor.role)) {
      return { ok: false, status: 403, error: 'Only assigned rider or delivery ops may report delivery failure.' };
    }
    if (params.nextStatus === 'return_requested' && params.actor.role === 'customer' && order.customerId !== params.actor.id) {
      return { ok: false, status: 403, error: 'Unauthorized return request.' };
    }

    const prevStatus = order.workflowStatus;
    const tr = this.transitionOrder(order, params.nextStatus, params.actor, params.reason);
    if (!tr.ok) return { ok: false, status: 409, error: tr.error };

    enterpriseOrderSecurityService.recordAuditEvent({
      userId: params.actor.id,
      userName: params.actor.name,
      role: params.actor.role,
      storeId: order.sourceStoreIds[0],
      module: 'orders',
      action: `order.exception.${params.nextStatus}`,
      recordId: order.id,
      previousValue: { workflowStatus: prevStatus },
      newValue: { workflowStatus: params.nextStatus },
      reason: params.reason,
      confirmationOutcome: 'confirmed',
    });

    if (params.nextStatus === 'delivery_failed') {
      enterpriseOrderSecurityService.raiseSlaException({
        eventCode: 'delivery_failure',
        fulfilmentOrderId: order.id,
        storeId: order.consolidationStoreId || order.sourceStoreIds[0],
        severity: 'high',
        summary: `Delivery failed on ${order.customerOrderId}: ${params.reason}`,
      });
    }

    if (params.nextStatus === 'returned' && order.referralCode) {
      try {
        affiliateService.processOrderLifecycleEvent(
          {
            idempotencyKey: `order_returned:${order.id}`,
            eventType: 'returned',
            orderId: order.id,
            customerId: order.customerId,
            orderTotal: order.finalTotal,
            referralCode: order.referralCode,
          },
          { id: params.actor.id, name: params.actor.name, role: params.actor.role }
        );
      } catch {
        // Non-blocking affiliate clawback
      }
    }

    this.persist();
    return { ok: true, order: this.projectOrderForActor(order, params.actor) };
  }

  // --------------------------------------------------------------------------
  // INDEPENDENT SPLIT-ORDER CANCELLATION & FINANCE-ISOLATED IDEMPOTENT REFUND
  // --------------------------------------------------------------------------
  public cancelFulfilmentOrder(params: {
    fulfilmentOrderId: string;
    reason: string;
    actor: MultiStoreActor;
  }):
    | { ok: true; order: FulfilmentOrderRecord; refundAmount: number; deduplicatedRefund: boolean; refundId?: string }
    | { ok: false; status: number; error: string } {
    const state = this.loadState();
    const order = state.fulfilmentOrders.find(
      (o) => o.id === params.fulfilmentOrderId || o.customerOrderId === params.fulfilmentOrderId
    );
    if (!order) return { ok: false, status: 404, error: 'Fulfilment order not found.' };

    if (actorIsUnauthorizedCustomer(params.actor, order)) {
      return { ok: false, status: 403, error: 'You are not authorized to cancel this order.' };
    }
    if (RIDER_ROLES.has(params.actor.role)) {
      return { ok: false, status: 403, error: 'Riders cannot cancel customer orders.' };
    }
    if (
      params.actor.role !== 'customer' &&
      !GLOBAL_ORDER_OPS_ROLES.has(params.actor.role) &&
      !FINANCE_REFUND_ROLES.has(params.actor.role) &&
      params.actor.role !== 'customer_support' &&
      !order.sourceStoreIds.some((sid) => this.canActorAccessStore(params.actor, sid))
    ) {
      return { ok: false, status: 403, error: 'Unauthorized store cancellation attempt.' };
    }
    if (order.workflowStatus === 'delivered') {
      return { ok: false, status: 409, error: 'Delivered orders cannot be cancelled; request a return instead.' };
    }

    // Duplicate refund prevention: if already cancelled, return idempotent result without double refund
    if (order.workflowStatus === 'cancelled' || order.workflowStatus === 'refund_pending' || order.workflowStatus === 'refunded') {
      return {
        ok: true,
        order: this.projectOrderForActor(order, params.actor),
        refundAmount: order.refundAmount,
        deduplicatedRefund: true,
        refundId: order.refundReferenceId,
      };
    }

    const prevStatus = order.workflowStatus;
    const now = new Date().toISOString();
    // Release inventory reservations ONLY for this cancelled split order (sibling split orders stay untouched!)
    for (const it of order.items) {
      it.storeTaskStatus = 'cancelled';
      const inv = state.inventory.find(
        (r) => r.storeId === it.sourceStoreId && r.productId === it.productId
      );
      if (inv) {
        inv.reserved = Math.max(0, inv.reserved - it.quantity);
      }
    }
    for (const res of state.reservations) {
      if (res.fulfilmentOrderId === order.id && res.status !== 'released') {
        res.status = 'released';
      }
    }
    for (const pkg of order.packages) {
      pkg.status = 'cancelled';
      pkg.updatedAt = now;
    }
    if (order.relayTaskId) {
      const task = state.relayTasks.find((t) => t.id === order.relayTaskId);
      if (task && task.status !== 'completed') {
        task.status = 'cancelled';
        task.updatedAt = now;
      }
    }

    const cancellationRec = enterpriseOrderSecurityService.recordCancellation({
      customerGroupId: order.customerGroupId,
      fulfilmentOrderId: order.id,
      requestedBy: params.actor.id,
      requestedByRole: params.actor.role,
      reason: params.reason || 'Cancelled by user',
      previousStatus: prevStatus,
      inventoryReleased: true,
      approvedBy: params.actor.role !== 'customer' ? params.actor.id : undefined,
    });

    const actorCanProcessRefund = FINANCE_REFUND_ROLES.has(params.actor.role);
    const refundResult = enterpriseOrderSecurityService.createOrApproveIdempotentRefund({
      idempotencyKey: `refund:${order.id}`,
      paymentTransactionId: order.paymentTransactionId,
      customerGroupId: order.customerGroupId,
      fulfilmentOrderId: order.id,
      cancellationId: cancellationRec.id,
      amount: order.finalTotal,
      reason: params.reason || 'Order cancellation refund',
      initiatedBy: params.actor.id,
      approvedBy: actorCanProcessRefund ? params.actor.id : undefined,
      autoProcess: actorCanProcessRefund,
    });

    order.cancellationReason = params.reason || 'Cancelled by user';
    order.refundAmount = refundResult.refund.amount;
    order.refundStatus = refundResult.refund.status === 'processed' ? 'processed' : 'pending_approval';
    order.refundReferenceId = refundResult.refund.id;

    this.transitionOrder(order, 'cancelled', params.actor, order.cancellationReason);

    enterpriseOrderSecurityService.recordAuditEvent({
      userId: params.actor.id,
      userName: params.actor.name,
      role: params.actor.role,
      storeId: order.sourceStoreIds[0],
      module: 'orders',
      action: 'fulfilment_order.cancelled',
      recordId: order.id,
      previousValue: { workflowStatus: prevStatus },
      newValue: {
        workflowStatus: 'cancelled',
        cancellationId: cancellationRec.id,
        refundId: refundResult.refund.id,
        refundStatus: order.refundStatus,
      },
      reason: order.cancellationReason,
      confirmationOutcome: 'confirmed',
    });

    if (order.referralCode) {
      try {
        affiliateService.processOrderLifecycleEvent(
          {
            idempotencyKey: `order_cancelled:${order.id}`,
            eventType: 'cancelled',
            orderId: order.id,
            customerId: order.customerId,
            orderTotal: order.finalTotal,
            referralCode: order.referralCode,
          },
          { id: params.actor.id, name: params.actor.name, role: params.actor.role }
        );
      } catch {
        // Non-blocking affiliate clawback
      }
    }

    realtimeAudioNotificationService.supersedeOrderAlerts({
      orderId: order.customerOrderId,
      fulfilmentOrderId: order.id,
      actorLabel: `${params.actor.name} (Order Cancelled)`,
    });

    this.persist();
    return {
      ok: true,
      order: this.projectOrderForActor(order, params.actor),
      refundAmount: order.refundAmount,
      deduplicatedRefund: refundResult.deduplicated,
      refundId: refundResult.refund.id,
    };
  }

  public approveRefundForOrder(params: {
    fulfilmentOrderId: string;
    remarks?: string;
    actor: MultiStoreActor;
  }): { ok: true; deduplicated: boolean; order: FulfilmentOrderRecord; refundId: string } | { ok: false; status: number; error: string } {
    if (!FINANCE_REFUND_ROLES.has(params.actor.role)) {
      enterpriseOrderSecurityService.recordAuditEvent({
        userId: params.actor.id,
        userName: params.actor.name,
        role: params.actor.role,
        module: 'finance',
        action: 'refund.unauthorized_attempt',
        recordId: params.fulfilmentOrderId,
        reason: `Role "${params.actor.role}" is not authorized to approve refunds`,
        confirmationOutcome: 'rejected',
      });
      return { ok: false, status: 403, error: 'Finance Manager or Super Admin permission required to approve refunds.' };
    }

    const state = this.loadState();
    const order = state.fulfilmentOrders.find(
      (o) => o.id === params.fulfilmentOrderId || o.customerOrderId === params.fulfilmentOrderId
    );
    if (!order) return { ok: false, status: 404, error: 'Fulfilment order not found.' };

    const res = enterpriseOrderSecurityService.approveRefundByFinance({
      refundIdOrOrderId: order.refundReferenceId || order.id,
      approverId: params.actor.id,
      approverRole: params.actor.role,
      remarks: params.remarks,
    });
    if (!res.ok) return res;

    order.refundStatus = 'processed';
    order.refundReferenceId = res.refund.id;
    order.refundAmount = res.refund.amount;
    if (order.workflowStatus === 'cancelled' || order.workflowStatus === 'returned' || order.workflowStatus === 'refund_pending') {
      this.transitionOrder(order, 'refunded', params.actor, `Refund ${res.refund.id} approved by Finance`);
    }
    this.persist();
    return {
      ok: true,
      deduplicated: res.deduplicated,
      order: this.projectOrderForActor(order, params.actor),
      refundId: res.refund.id,
    };
  }

  public evaluateSlaEscalations(): { evaluatedOrders: number; raisedCount: number } {
    const state = this.loadState();
    const rules = enterpriseOrderSecurityService.getSlaRules();
    const nowMs = Date.now();
    let raisedCount = 0;

    for (const order of state.fulfilmentOrders) {
      if (['delivered', 'cancelled', 'refunded'].includes(order.workflowStatus)) continue;
      const ageMins = (nowMs - new Date(order.createdAt).getTime()) / 60000;

      const unaccRule = rules.find((r) => r.eventCode === 'unaccepted_order' && r.isActive);
      if (order.workflowStatus === 'placed' && unaccRule && ageMins > unaccRule.thresholdMinutes) {
        enterpriseOrderSecurityService.raiseSlaException({
          eventCode: 'unaccepted_order',
          fulfilmentOrderId: order.id,
          storeId: order.sourceStoreIds[0],
          severity: 'high',
          summary: `Order ${order.customerOrderId} unaccepted for ${Math.round(ageMins)}m (SLA ${unaccRule.thresholdMinutes}m).`,
        });
        raisedCount += 1;
      }

      const packRule = rules.find((r) => r.eventCode === 'packing_delay' && r.isActive);
      if (
        ['packing_assigned', 'packing_in_progress'].includes(order.workflowStatus) &&
        packRule &&
        order.packingStartedAt &&
        (nowMs - new Date(order.packingStartedAt).getTime()) / 60000 > packRule.thresholdMinutes
      ) {
        enterpriseOrderSecurityService.raiseSlaException({
          eventCode: 'packing_delay',
          fulfilmentOrderId: order.id,
          storeId: order.sourceStoreIds[0],
          severity: 'high',
          summary: `Packing delay on ${order.customerOrderId} exceeded ${packRule.thresholdMinutes}m SLA.`,
        });
        raisedCount += 1;
      }
    }

    return { evaluatedOrders: state.fulfilmentOrders.length, raisedCount };
  }

  // --------------------------------------------------------------------------
  // ADMIN MULTI-STORE ANALYTICS & REPORTS (ALL 15 VERIFIED KPIs + FILTERS)
  // --------------------------------------------------------------------------
  public getAnalyticsReport(filters?: {
    from?: string;
    to?: string;
    storeId?: string;
    warehouseId?: string;
    city?: string;
    deliveryMode?: string;
    orderType?: string;
    strategy?: string;
  }): MultiStoreAnalyticsReport {
    const state = this.loadState();
    const fromMs = filters?.from ? Date.parse(filters.from) : NaN;
    const toMs = filters?.to ? Date.parse(filters.to) : NaN;

    const orders = state.fulfilmentOrders.filter((o) => {
      const createdMs = Date.parse(o.createdAt);
      if (Number.isFinite(fromMs) && createdMs < fromMs) return false;
      if (Number.isFinite(toMs) && createdMs > toMs) return false;
      if (filters?.storeId && filters.storeId !== 'all' && !o.sourceStoreIds.includes(filters.storeId) && o.consolidationStoreId !== filters.storeId) return false;
      if (filters?.warehouseId && filters.warehouseId !== 'all' && o.warehouseId !== filters.warehouseId) return false;
      if (filters?.city && filters.city !== 'all' && (o.city || '').toLowerCase() !== filters.city.toLowerCase()) return false;
      if (filters?.deliveryMode && filters.deliveryMode !== 'all' && (o.deliveryMode || 'delivery') !== filters.deliveryMode) return false;
      if (filters?.orderType && filters.orderType !== 'all' && (o.orderType || 'b2c') !== filters.orderType) return false;
      if (filters?.strategy && filters.strategy !== 'all' && o.strategy !== filters.strategy) return false;
      return true;
    });

    const orderIds = new Set(orders.map((o) => o.id));
    const groupIds = new Set(orders.map((o) => o.customerGroupId));
    const groups = filters && Object.values(filters).some(Boolean)
      ? state.customerGroups.filter((g) => groupIds.has(g.id))
      : state.customerGroups;
    const relays = state.relayTasks.filter((r) => orderIds.has(r.fulfilmentOrderId) || (!filters?.storeId && !filters?.strategy));
    const scans = state.barcodeScans.filter((s) => !filters?.storeId || filters.storeId === 'all' || s.storeId === filters.storeId);

    const totalSplitOrderGroups = groups.filter((g) => g.totalFulfilmentOrders > 1).length;
    const singleStoreOrders = orders.filter((o) => o.sourceStoreIds.length === 1).length;
    const twoStoreOrders = orders.filter((o) => o.sourceStoreIds.length === 2).length;
    const relayOrders = orders.filter((o) => o.strategy === 'store_to_store_relay').length;
    const directCollectionOrders = orders.filter((o) => o.strategy === 'direct_collection').length;

    const acceptedOrders = orders.filter((o) => o.acceptedAt);
    const averageAcceptanceTimeMins =
      acceptedOrders.length > 0
        ? Math.round(
            (acceptedOrders.reduce(
              (sum, o) => sum + Math.max(0.5, (Date.parse(o.acceptedAt!) - Date.parse(o.createdAt)) / 60000),
              0
            ) / acceptedOrders.length) * 10
          ) / 10
        : 0;

    const packedOrders = orders.filter((o) => o.packingStartedAt && o.packingCompletedAt);
    const averagePackingTimeMins =
      packedOrders.length > 0
        ? Math.round(
            (packedOrders.reduce(
              (sum, o) => sum + Math.max(0.5, (Date.parse(o.packingCompletedAt!) - Date.parse(o.packingStartedAt!)) / 60000),
              0
            ) / packedOrders.length) * 10
          ) / 10
        : 0;

    const totalPackedItems = packedOrders.reduce(
      (sum, o) => sum + o.items.reduce((s, it) => s + it.quantity, 0),
      0
    );
    const totalPackingHours = packedOrders.reduce(
      (sum, o) => sum + Math.max(0.05, (Date.parse(o.packingCompletedAt!) - Date.parse(o.packingStartedAt!)) / 3600000),
      0
    );
    const packingProductivityItemsPerHour =
      totalPackingHours > 0 ? Math.round(totalPackedItems / totalPackingHours) : 0;

    const scopedInventory = state.inventory.filter(
      (inv) => !filters?.storeId || filters.storeId === 'all' || inv.storeId === filters.storeId
    );
    const inStockSkus = scopedInventory.filter((inv) => inv.onHand - inv.reserved > 0).length;
    const inventoryAvailabilityPercent =
      scopedInventory.length > 0 ? Math.round((inStockSkus / scopedInventory.length) * 1000) / 10 : 100;

    const multiStoreOrderPercent =
      orders.length > 0
        ? Math.round(((twoStoreOrders + totalSplitOrderGroups) / Math.max(1, orders.length)) * 1000) / 10
        : 0;

    const completedRelays = relays.filter((r) => r.status === 'completed');
    const relayCompletionRatePercent =
      relays.length > 0 ? Math.round((completedRelays.length / relays.length) * 1000) / 10 : 100;

    const missingPackageIncidents = enterpriseOrderSecurityService
      .listSlaExceptions()
      .filter((e) => e.eventCode === 'missing_package').length;

    const deliveredOrders = orders.filter((o) => o.deliveredAt);
    const onTimeDelivered = deliveredOrders.filter(
      (o) => !o.slaDueAt || Date.parse(o.deliveredAt!) <= Date.parse(o.slaDueAt)
    ).length;
    const onTimeDeliveryPercent =
      deliveredOrders.length > 0
        ? Math.round((onTimeDelivered / deliveredOrders.length) * 1000) / 10
        : 100;

    const avgRelayMins =
      completedRelays.filter((r) => r.completedAt && r.acceptedAt).length > 0
        ? Math.round(
            completedRelays
              .filter((r) => r.completedAt && r.acceptedAt)
              .reduce(
                (sum, r) =>
                  sum + Math.max(1, (Date.parse(r.completedAt!) - Date.parse(r.acceptedAt!)) / 60000),
                0
              ) / completedRelays.filter((r) => r.completedAt && r.acceptedAt).length
          )
        : 0;

    const totalStoreTransferCost = roundMoney(orders.reduce((sum, o) => sum + o.relayCost, 0));

    const pickedOrders = orders.filter((o) => o.pickupConfirmedAt);
    const avgCollectionMins =
      pickedOrders.length > 0
        ? Math.round(
            pickedOrders.reduce(
              (sum, o) =>
                sum + Math.max(1, (Date.parse(o.pickupConfirmedAt!) - Date.parse(o.createdAt)) / 60000),
              0
            ) / pickedOrders.length
          )
        : 0;

    const avgDeliveryCost =
      orders.length > 0
        ? roundMoney(orders.reduce((sum, o) => sum + o.deliveryCharge, 0) / orders.length)
        : 0;

    const splitOrdersList = orders.filter((o) => {
      const grp = groups.find((g) => g.id === o.customerGroupId);
      return Boolean(grp && grp.totalFulfilmentOrders > 1);
    });
    const cancelledSplitCount = splitOrdersList.filter((o) =>
      ['cancelled', 'refund_pending', 'refunded'].includes(o.workflowStatus)
    ).length;
    const splitOrderCancellationRatePercent =
      splitOrdersList.length > 0
        ? Math.round((cancelledSplitCount / splitOrdersList.length) * 1000) / 10
        : 0;

    const totalCancelledOrRefunded = orders.filter((o) =>
      ['cancelled', 'refund_pending', 'refunded', 'returned'].includes(o.workflowStatus)
    ).length;
    const cancellationAndRefundRatePercent =
      orders.length > 0
        ? Math.round((totalCancelledOrRefunded / orders.length) * 1000) / 10
        : 0;

    const wrongProductScansBlocked = scans.filter((s) => s.scanResult === 'wrong_product').length;
    const successfulScans = scans.filter((s) => s.scanResult === 'success').length;
    const orderFulfilmentAccuracyPercent =
      scans.length > 0 ? Math.round((successfulScans / scans.length) * 1000) / 10 : 100;

    const storeWisePerformance = state.stores.map((st) => {
      const stOrders = orders.filter((o) => o.sourceStoreIds.includes(st.storeId));
      const stAccepted = stOrders.filter((o) => o.acceptedAt);
      const stAvgAcc =
        stAccepted.length > 0
          ? Math.round(
              (stAccepted.reduce(
                (s, o) => s + Math.max(0.5, (Date.parse(o.acceptedAt!) - Date.parse(o.createdAt)) / 60000),
                0
              ) / stAccepted.length) * 10
            ) / 10
          : 0;
      return {
        storeId: st.storeId,
        storeName: st.storeName,
        totalOrders: stOrders.length,
        deliveredOrders: stOrders.filter((o) => o.workflowStatus === 'delivered').length,
        cancelledOrders: stOrders.filter((o) => ['cancelled', 'refunded'].includes(o.workflowStatus)).length,
        avgAcceptanceMins: stAvgAcc,
      };
    });

    return {
      totalCustomerGroups: groups.length,
      totalSplitOrderGroups,
      singleStoreOrders,
      twoStoreOrders,
      relayOrders,
      directCollectionOrders,
      customerFacingOrdersGenerated: orders.length,
      averageAcceptanceTimeMins,
      averagePackingTimeMins,
      packingProductivityItemsPerHour,
      inventoryAvailabilityPercent,
      multiStoreOrderPercent,
      relayCompletionRatePercent,
      missingPackageIncidents,
      onTimeDeliveryPercent,
      averageRelayTimeMins: avgRelayMins,
      totalStoreTransferCost,
      averageRiderCollectionTimeMins: avgCollectionMins,
      averageDeliveryCostPerOrder: avgDeliveryCost,
      splitOrderCancellationRatePercent,
      cancellationAndRefundRatePercent,
      inventoryAllocationFailures: state.allocationFailureCount,
      orderFulfilmentAccuracyPercent,
      totalBarcodeScans: scans.length,
      wrongProductScansBlocked,
      storeWisePerformance,
    };
  }

  // --------------------------------------------------------------------------
  // NON-BLOCKING SUPABASE SYNC HELPERS
  // --------------------------------------------------------------------------
  private async syncBarcodeScanToSupabase(record: PackerBarcodeScanRecord): Promise<void> {
    const supa = getServerSupabaseAdmin();
    if (!supa) return;
    try {
      await supa.from('packer_barcode_scans').insert({
        id: record.id,
        idempotency_key: record.idempotencyKey || null,
        order_id: record.orderId,
        fulfilment_order_id: record.fulfilmentOrderId || null,
        store_id: record.storeId || null,
        packer_id: record.packerId,
        packer_name: record.packerName || null,
        expected_sku: record.expectedSku,
        expected_product_name: record.expectedProductName,
        scanned_barcode: record.scannedBarcode,
        scanned_product_name: record.scannedProductName || null,
        product_variant: record.productVariant || null,
        required_quantity: record.requiredQuantity,
        scanned_quantity_after: record.scannedQuantityAfter,
        scan_result: record.scanResult,
        failure_reason: record.failureReason || null,
        device_id: record.deviceId,
        supervisor_approved_by: record.supervisorApprovedBy || null,
        scanned_at: record.scannedAt,
      });
    } catch {
      // Non-blocking
    }
  }

  private async syncGroupAndOrdersToSupabase(
    group: CustomerOrderGroupRecord,
    orders: FulfilmentOrderRecord[]
  ): Promise<void> {
    const supa = getServerSupabaseAdmin();
    if (!supa) return;
    try {
      await supa.from('customer_order_groups').upsert(
        {
          id: group.id,
          idempotency_key: group.idempotencyKey,
          customer_id: group.customerId,
          customer_name: group.customerName,
          customer_phone: group.customerPhone,
          delivery_pincode: group.deliveryPincode,
          delivery_address: {
            area: group.deliveryArea,
            addressLine: group.deliveryAddressLine,
          },
          total_source_stores: group.totalSourceStores,
          total_fulfilment_orders: group.totalFulfilmentOrders,
          total_items_amount: group.totalItemsAmount,
          total_delivery_charges: group.totalDeliveryCharges,
          total_tax_amount: group.totalTaxAmount,
          grand_total: group.grandTotal,
          payment_method: group.paymentMethod,
          payment_status: group.paymentStatus,
          split_reason: group.splitReason,
          created_at: group.createdAt,
        },
        { onConflict: 'id' }
      );
      for (const fo of orders) {
        await supa.from('fulfilment_orders').upsert(
          {
            id: fo.id,
            customer_order_id: fo.customerOrderId,
            customer_group_id: fo.customerGroupId,
            tracking_id: fo.trackingId,
            customer_id: fo.customerId,
            customer_name: fo.customerName,
            customer_phone: fo.customerPhone,
            delivery_area: fo.deliveryArea,
            delivery_pincode: fo.deliveryPincode,
            source_store_ids: fo.sourceStoreIds,
            consolidation_store_id: fo.consolidationStoreId || null,
            strategy: fo.strategy,
            workflow_status: fo.workflowStatus,
            subtotal: fo.subtotal,
            tax_amount: fo.taxAmount,
            delivery_charge: fo.deliveryCharge,
            relay_cost: fo.relayCost,
            final_total: fo.finalTotal,
            estimated_delivery_mins: fo.estimatedDeliveryMins,
            created_at: fo.createdAt,
            updated_at: fo.updatedAt,
          },
          { onConflict: 'id' }
        );
      }
    } catch {
      // Non-blocking
    }
  }
}

function actorIsUnauthorizedCustomer(actor: MultiStoreActor, order: FulfilmentOrderRecord): boolean {
  return actor.role === 'customer' && actor.id !== order.customerId;
}

export const multiStoreFulfilmentService = new MultiStoreFulfilmentService();
