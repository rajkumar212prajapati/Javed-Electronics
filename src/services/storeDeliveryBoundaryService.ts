import { getAdminAuthHeaders } from '../utils/adminServerAuth';
import { getStoredDeviceSessionToken } from '../utils/deviceDetection';
import type { DeliveryPolygonZone } from '../types';
import type { Coordinates } from '../utils/geoUtils';

export type BoundaryPersistenceMode = 'supabase' | 'disk' | 'ephemeral';

export interface StoreDeliveryBoundaryDTO {
  outletId: string;
  deliveryBoundaryMode: 'radius' | 'polygon';
  deliveryRadiusKm: number;
  coordinates?: Coordinates;
  deliveryPolygons: DeliveryPolygonZone[];
  updatedAt: string;
  updatedBy: string;
}

export interface BoundaryListResponse {
  ok: boolean;
  boundaries: StoreDeliveryBoundaryDTO[];
  persistenceMode: BoundaryPersistenceMode;
  persistedDurably: boolean;
}

export interface BoundaryMutationResponse {
  ok: boolean;
  boundary: StoreDeliveryBoundaryDTO;
  persistenceMode: BoundaryPersistenceMode;
  persistedDurably: boolean;
}

function buildHeaders(includeAdmin = false): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  const deviceToken = getStoredDeviceSessionToken();
  if (deviceToken) {
    headers['X-Device-Session-Token'] = deviceToken;
  }
  if (includeAdmin) {
    Object.assign(headers, getAdminAuthHeaders());
  }
  return headers;
}

export async function fetchStoreDeliveryBoundaries(): Promise<BoundaryListResponse | null> {
  try {
    const res = await fetch('/api/store-delivery-boundaries', {
      cache: 'no-store',
      credentials: 'include',
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (!data || !data.ok || !Array.isArray(data.boundaries)) return null;
    return {
      ok: true,
      boundaries: data.boundaries as StoreDeliveryBoundaryDTO[],
      persistenceMode:
        data.persistenceMode === 'supabase' || data.persistenceMode === 'disk'
          ? data.persistenceMode
          : 'ephemeral',
      persistedDurably: Boolean(data.persistedDurably),
    };
  } catch {
    return null;
  }
}

export async function saveStoreDeliveryBoundaryApi(
  outletId: string,
  payload: {
    deliveryBoundaryMode: 'radius' | 'polygon';
    deliveryRadiusKm: number;
    coordinates?: Coordinates;
    deliveryPolygons: DeliveryPolygonZone[];
  }
): Promise<BoundaryMutationResponse> {
  const res = await fetch(
    `/api/admin/store-delivery-boundaries/${encodeURIComponent(outletId)}`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: buildHeaders(true),
      body: JSON.stringify(payload),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    const err = new Error(data?.error || `Failed to save store map (${res.status})`) as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return data as BoundaryMutationResponse;
}

export async function copyStoreDeliveryBoundaryApi(
  targetOutletId: string,
  payload: {
    sourceOutletId: string;
    sourcePolygonsFallback?: DeliveryPolygonZone[];
    sourceRadiusFallback?: number;
  }
): Promise<BoundaryMutationResponse> {
  const res = await fetch(
    `/api/admin/store-delivery-boundaries/${encodeURIComponent(targetOutletId)}/copy`,
    {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(true),
      body: JSON.stringify(payload),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    const err = new Error(data?.error || `Failed to copy store map (${res.status})`) as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return data as BoundaryMutationResponse;
}

export async function deleteStoreDeliveryBoundaryApi(
  outletId: string
): Promise<BoundaryMutationResponse> {
  const res = await fetch(
    `/api/admin/store-delivery-boundaries/${encodeURIComponent(outletId)}`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: buildHeaders(true),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    const err = new Error(data?.error || `Failed to delete store map (${res.status})`) as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return data as BoundaryMutationResponse;
}
