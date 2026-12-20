// ============================================================================
// CLIENT API HELPER: REAL-TIME AUDIO NOTIFICATIONS, PACKER SCANS & MULTI-STORE
// ============================================================================

import { getAdminAuthHeaders } from '../utils/adminServerAuth';
import { getOrCreateInstallationDeviceId, getStoredDeviceSessionToken } from '../utils/deviceDetection';
import type {
  AudioNotificationSettings,
  AudioPlaybackStatus,
  CustomerOrderGroupRecord,
  FulfilmentOrderRecord,
  MultiStoreAllocationPreviewResult,
  MultiStoreAnalyticsReport,
  MultiStoreCartItemInput,
  MultiStoreFulfilmentSettings,
  OrderAudioNotificationRecord,
  PackerAudioSettings,
  PackerBarcodeScanRecord,
  PackerBarcodeScanRequest,
  PackerBarcodeScanValidationResponse,
  RelayPackageRecord,
  RelayTaskRecord,
  StoreNodeConfig,
  StoreProductInventoryRecord,
} from '../types/realtimeFulfilment';

function buildHeaders(includeJson = true): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...getAdminAuthHeaders(),
  };
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  const deviceToken = getStoredDeviceSessionToken();
  if (deviceToken) {
    headers['X-Device-Session-Token'] = deviceToken;
  }
  try {
    const devInfo = getOrCreateInstallationDeviceId();
    if (devInfo?.deviceId) headers['X-Device-Id'] = devInfo.deviceId;
  } catch {
    // ignore
  }
  return headers;
}

export function buildRealtimeSseUrl(storeId?: string): string {
  const params = new URLSearchParams();
  const authHeaders = getAdminAuthHeaders();
  const bearer = authHeaders.Authorization || '';
  if (bearer.startsWith('Bearer ')) {
    params.set('token', bearer.slice(7).trim());
  }
  const deviceToken = getStoredDeviceSessionToken();
  if (deviceToken) {
    params.set('deviceToken', deviceToken);
  }
  if (storeId) {
    params.set('storeId', storeId);
  }
  const qs = params.toString();
  return `/api/realtime/events${qs ? `?${qs}` : ''}`;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      ...buildHeaders(Boolean(init?.body)),
      ...(init?.headers as Record<string, string> | undefined),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`) as Error & {
      status?: number;
      missingPackageIds?: string[];
      unallocatedItems?: unknown[];
    };
    err.status = res.status;
    err.missingPackageIds = data?.missingPackageIds;
    err.unallocatedItems = data?.unallocatedItems;
    throw err;
  }
  return data as T;
}

// ----------------------------------------------------------------------------
// AUDIO NOTIFICATIONS API
// ----------------------------------------------------------------------------

export async function fetchPendingAudioNotifications(storeId?: string): Promise<{
  ok: boolean;
  pending: OrderAudioNotificationRecord[];
  audioSettings: AudioNotificationSettings;
  packerAudioSettings: PackerAudioSettings;
}> {
  const qs = storeId ? `?storeId=${encodeURIComponent(storeId)}` : '';
  return requestJson(`/api/audio-notifications/pending${qs}`);
}

export async function acknowledgeServerAudioNotification(
  notificationId: string
): Promise<{ ok: boolean; notification: OrderAudioNotificationRecord }> {
  return requestJson(`/api/audio-notifications/${encodeURIComponent(notificationId)}/acknowledge`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function reportAudioNotificationTelemetry(
  notificationId: string,
  payload: { markDelivered?: boolean; audioPlaybackStatus?: AudioPlaybackStatus }
): Promise<{ ok: boolean; notification: OrderAudioNotificationRecord }> {
  return requestJson(`/api/audio-notifications/${encodeURIComponent(notificationId)}/telemetry`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchAudioNotificationHistory(filters?: {
  orderId?: string;
  notificationType?: string;
  status?: string;
  storeId?: string;
  search?: string;
  limit?: number;
}): Promise<{
  ok: boolean;
  records: OrderAudioNotificationRecord[];
  total: number;
  summary: {
    total: number;
    active: number;
    acknowledged: number;
    played: number;
    blockedAutoplay: number;
  };
}> {
  const qs = new URLSearchParams();
  if (filters?.orderId) qs.set('orderId', filters.orderId);
  if (filters?.notificationType && filters.notificationType !== 'all') qs.set('notificationType', filters.notificationType);
  if (filters?.status && filters.status !== 'all') qs.set('status', filters.status);
  if (filters?.storeId && filters.storeId !== 'all') qs.set('storeId', filters.storeId);
  if (filters?.search) qs.set('search', filters.search);
  if (filters?.limit) qs.set('limit', String(filters.limit));
  return requestJson(`/api/audio-notifications/history?${qs.toString()}`);
}

export async function fetchAudioSettings(): Promise<{
  ok: boolean;
  audioSettings: AudioNotificationSettings;
  packerAudioSettings: PackerAudioSettings;
}> {
  return requestJson('/api/audio-notifications/settings');
}

export async function updateAudioSettings(
  patch: Partial<AudioNotificationSettings>
): Promise<{ ok: boolean; audioSettings: AudioNotificationSettings }> {
  return requestJson('/api/audio-notifications/settings', {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
}

// ----------------------------------------------------------------------------
// PACKER BARCODE SCAN API
// ----------------------------------------------------------------------------

export async function fetchPackerAudioSettings(): Promise<{
  ok: boolean;
  settings: PackerAudioSettings;
  canDisableCriticalWarnings: boolean;
}> {
  return requestJson('/api/packer-scans/audio-settings');
}

export async function updatePackerAudioSettings(
  patch: Partial<PackerAudioSettings>
): Promise<{ ok: boolean; settings: PackerAudioSettings }> {
  return requestJson('/api/packer-scans/audio-settings', {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
}

export async function validatePackerBarcodeScanApi(
  payload: PackerBarcodeScanRequest
): Promise<PackerBarcodeScanValidationResponse> {
  return requestJson('/api/packer-scans/validate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchPackerBarcodeScanHistory(filters?: {
  orderId?: string;
  storeId?: string;
  result?: string;
  limit?: number;
}): Promise<{ ok: boolean; records: PackerBarcodeScanRecord[] }> {
  const qs = new URLSearchParams();
  if (filters?.orderId) qs.set('orderId', filters.orderId);
  if (filters?.storeId) qs.set('storeId', filters.storeId);
  if (filters?.result && filters.result !== 'all') qs.set('result', filters.result);
  if (filters?.limit) qs.set('limit', String(filters.limit));
  return requestJson(`/api/packer-scans/history?${qs.toString()}`);
}

// ----------------------------------------------------------------------------
// MULTI-STORE SPLITTING & RELAY DELIVERY API
// ----------------------------------------------------------------------------

export async function fetchMultiStoreSettings(): Promise<{
  ok: boolean;
  settings: MultiStoreFulfilmentSettings;
}> {
  return requestJson('/api/multistore/settings');
}

export async function updateMultiStoreSettings(
  patch: Partial<MultiStoreFulfilmentSettings>
): Promise<{ ok: boolean; settings: MultiStoreFulfilmentSettings }> {
  return requestJson('/api/multistore/settings', {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
}

export async function fetchStoresAndInventory(): Promise<{
  ok: boolean;
  stores: StoreNodeConfig[];
  inventory: StoreProductInventoryRecord[];
}> {
  return requestJson('/api/multistore/stores-inventory');
}

export async function upsertStoreInventoryApi(payload: {
  storeId: string;
  productId: string;
  sku?: string;
  barcode?: string;
  productName?: string;
  unitPrice?: number;
  gstRate?: number;
  onHand: number;
}): Promise<{ ok: boolean; record: StoreProductInventoryRecord }> {
  return requestJson('/api/multistore/stores-inventory', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function previewMultiStoreAllocation(payload: {
  items: MultiStoreCartItemInput[];
  deliveryPincode: string;
  customerLat?: number;
  customerLng?: number;
  preferredStrategy?: 'direct_collection' | 'store_to_store_relay';
}): Promise<{ ok: boolean; preview: MultiStoreAllocationPreviewResult }> {
  return requestJson('/api/multistore/preview', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createMultiStoreOrdersAtomic(payload: {
  idempotencyKey: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  deliveryPincode: string;
  deliveryArea: string;
  deliveryAddressLine: string;
  paymentMethod: string;
  paymentStatus?: string;
  preferredStrategy?: 'direct_collection' | 'store_to_store_relay';
  items: MultiStoreCartItemInput[];
}): Promise<{
  ok: boolean;
  deduplicated: boolean;
  group: CustomerOrderGroupRecord;
  fulfilmentOrders: FulfilmentOrderRecord[];
}> {
  return requestJson('/api/multistore/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchMultiStoreOrders(filters?: {
  mode?: 'customer' | 'store' | 'packer' | 'counter' | 'relay_rider' | 'final_rider' | 'admin';
  storeId?: string;
  customerId?: string;
  riderId?: string;
}): Promise<{
  ok: boolean;
  orders: FulfilmentOrderRecord[];
  groups: CustomerOrderGroupRecord[];
}> {
  const qs = new URLSearchParams();
  if (filters?.mode) qs.set('mode', filters.mode);
  if (filters?.storeId) qs.set('storeId', filters.storeId);
  if (filters?.customerId) qs.set('customerId', filters.customerId);
  if (filters?.riderId) qs.set('riderId', filters.riderId);
  return requestJson(`/api/multistore/orders?${qs.toString()}`);
}

export async function acceptStoreFulfilmentOrder(
  fulfilmentOrderId: string,
  payload: {
    storeId: string;
    packerId?: string;
    packerName?: string;
    pickingInstructions?: string;
    priority?: 'normal' | 'high' | 'urgent';
  }
): Promise<{ ok: boolean; order: FulfilmentOrderRecord }> {
  return requestJson(`/api/multistore/orders/${encodeURIComponent(fulfilmentOrderId)}/accept-store`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function completeStorePackingApi(
  fulfilmentOrderId: string,
  payload: { storeId: string; packerId?: string; packerName?: string }
): Promise<{ ok: boolean; order: FulfilmentOrderRecord; packageRecord: RelayPackageRecord }> {
  return requestJson(`/api/multistore/orders/${encodeURIComponent(fulfilmentOrderId)}/complete-packing`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function confirmCounterHandoverApi(
  fulfilmentOrderId: string,
  payload: {
    storeId: string;
    refuse?: boolean;
    refusalReason?: string;
    assignedRiderId?: string;
    assignedRiderName?: string;
  }
): Promise<{ ok: boolean; order: FulfilmentOrderRecord; relayTask?: RelayTaskRecord }> {
  return requestJson(`/api/multistore/orders/${encodeURIComponent(fulfilmentOrderId)}/counter-handover`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchRelayTasksApi(riderId?: string): Promise<{
  ok: boolean;
  relayTasks: RelayTaskRecord[];
}> {
  const qs = riderId ? `?riderId=${encodeURIComponent(riderId)}` : '';
  return requestJson(`/api/multistore/relay-tasks${qs}`);
}

export async function acceptRelayTaskApi(
  relayTaskId: string,
  payload?: { riderId?: string; riderName?: string }
): Promise<{ ok: boolean; relayTask: RelayTaskRecord }> {
  return requestJson(`/api/multistore/relay-tasks/${encodeURIComponent(relayTaskId)}/accept`, {
    method: 'POST',
    body: JSON.stringify(payload || {}),
  });
}

export async function relayRiderCollectPackageApi(
  relayTaskId: string,
  packageBarcode: string
): Promise<{ ok: boolean; relayTask: RelayTaskRecord; packageRecord: RelayPackageRecord }> {
  return requestJson(`/api/multistore/relay-tasks/${encodeURIComponent(relayTaskId)}/collect-package`, {
    method: 'POST',
    body: JSON.stringify({ packageBarcode }),
  });
}

export async function reportRelayFailureApi(
  relayTaskId: string,
  reason: string
): Promise<{ ok: boolean; relayTask: RelayTaskRecord }> {
  return requestJson(`/api/multistore/relay-tasks/${encodeURIComponent(relayTaskId)}/report-failure`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function verifyConsolidationHandoverApi(
  relayTaskId: string,
  payload: {
    scannedPackageBarcodes: string[];
    assignedFinalRiderId?: string;
    assignedFinalRiderName?: string;
  }
): Promise<{ ok: boolean; relayTask: RelayTaskRecord; order: FulfilmentOrderRecord }> {
  return requestJson(`/api/multistore/relay-tasks/${encodeURIComponent(relayTaskId)}/verify-consolidation`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function confirmFinalRiderPickupApi(
  fulfilmentOrderId: string,
  scannedPackageBarcodes: string[]
): Promise<{ ok: boolean; order: FulfilmentOrderRecord }> {
  return requestJson(`/api/multistore/orders/${encodeURIComponent(fulfilmentOrderId)}/final-rider-pickup`, {
    method: 'POST',
    body: JSON.stringify({ scannedPackageBarcodes }),
  });
}

export async function confirmFinalDeliveryApi(
  fulfilmentOrderId: string,
  deliveryOtp: string
): Promise<{ ok: boolean; order: FulfilmentOrderRecord }> {
  return requestJson(`/api/multistore/orders/${encodeURIComponent(fulfilmentOrderId)}/deliver`, {
    method: 'POST',
    body: JSON.stringify({ deliveryOtp }),
  });
}

export async function cancelFulfilmentOrderApi(
  fulfilmentOrderId: string,
  reason: string
): Promise<{
  ok: boolean;
  order: FulfilmentOrderRecord;
  refundAmount: number;
  deduplicatedRefund: boolean;
}> {
  return requestJson(`/api/multistore/orders/${encodeURIComponent(fulfilmentOrderId)}/cancel`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export async function fetchMultiStoreAnalyticsApi(filters?: {
  from?: string;
  to?: string;
  storeId?: string;
  warehouseId?: string;
  city?: string;
  deliveryMode?: string;
  orderType?: string;
  strategy?: string;
}): Promise<{
  ok: boolean;
  report: MultiStoreAnalyticsReport;
}> {
  const qs = new URLSearchParams();
  if (filters?.from) qs.set('from', filters.from);
  if (filters?.to) qs.set('to', filters.to);
  if (filters?.storeId && filters.storeId !== 'all') qs.set('storeId', filters.storeId);
  if (filters?.warehouseId && filters.warehouseId !== 'all') qs.set('warehouseId', filters.warehouseId);
  if (filters?.city && filters.city !== 'all') qs.set('city', filters.city);
  if (filters?.deliveryMode && filters.deliveryMode !== 'all') qs.set('deliveryMode', filters.deliveryMode);
  if (filters?.orderType && filters.orderType !== 'all') qs.set('orderType', filters.orderType);
  if (filters?.strategy && filters.strategy !== 'all') qs.set('strategy', filters.strategy);
  const query = qs.toString();
  return requestJson(`/api/multistore/analytics${query ? `?${query}` : ''}`);
}

export async function syncOfflinePackerScansApi(
  scans: PackerBarcodeScanRequest[]
): Promise<{
  ok: boolean;
  count: number;
  results: PackerBarcodeScanValidationResponse[];
}> {
  return requestJson('/api/packer-scans/sync-offline', {
    method: 'POST',
    body: JSON.stringify({ scans }),
  });
}

export async function approveFinanceRefundApi(
  fulfilmentOrderId: string,
  remarks?: string
): Promise<{ ok: boolean; deduplicated: boolean; refund: Record<string, unknown> }> {
  return requestJson(`/api/multistore/orders/${encodeURIComponent(fulfilmentOrderId)}/refund`, {
    method: 'POST',
    body: JSON.stringify({ remarks }),
  });
}

export async function fetchOrderAuditEventsApi(filters?: {
  recordId?: string;
  module?: string;
  role?: string;
  limit?: number;
}): Promise<{ ok: boolean; events: Array<Record<string, unknown>> }> {
  const qs = new URLSearchParams();
  if (filters?.recordId) qs.set('recordId', filters.recordId);
  if (filters?.module && filters.module !== 'all') qs.set('module', filters.module);
  if (filters?.role && filters.role !== 'all') qs.set('role', filters.role);
  if (filters?.limit) qs.set('limit', String(filters.limit));
  return requestJson(`/api/audit/events?${qs.toString()}`);
}

export async function fetchSlaEscalationRulesApi(): Promise<{
  ok: boolean;
  rules: Array<{
    id: string;
    eventCode: string;
    label: string;
    thresholdMinutes: number;
    escalateToRoles: string[];
    audioAlertEnabled: boolean;
    isActive: boolean;
    updatedBy: string;
    updatedAt: string;
  }>;
}> {
  return requestJson('/api/escalations/rules');
}

export async function updateSlaEscalationRuleApi(
  ruleId: string,
  patch: { thresholdMinutes?: number; audioAlertEnabled?: boolean; isActive?: boolean }
): Promise<{ ok: boolean; rule: Record<string, unknown> }> {
  return requestJson(`/api/escalations/rules/${encodeURIComponent(ruleId)}`, {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
}

export async function fetchSlaEscalationEventsApi(status?: string): Promise<{
  ok: boolean;
  events: Array<{
    id: string;
    eventCode: string;
    fulfilmentOrderId?: string;
    storeId?: string;
    severity: 'medium' | 'high' | 'critical';
    summary: string;
    escalatedToRoles: string[];
    status: string;
    createdAt: string;
  }>;
}> {
  const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
  return requestJson(`/api/escalations/events${qs}`);
}

export async function evaluateSlaEscalationsNowApi(): Promise<{
  ok: boolean;
  raisedCount: number;
  raised: Array<Record<string, unknown>>;
}> {
  return requestJson('/api/escalations/evaluate', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

