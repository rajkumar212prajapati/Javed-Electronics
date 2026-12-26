// ============================================================================
// UNIFIED OPERATIONS, SUPPLY CHAIN, WMS, SUPPLIERS, OUTLETS & COMMERCE API
// Hydrates and syncs StoreContext operational collections with Express/Supabase.
// ============================================================================

import { getAdminAuthHeaders } from '../utils/adminServerAuth';

export interface OpsBootstrapResponse {
  ok: boolean;
  persistenceMode: 'supabase' | 'local';
  collections: Record<string, Array<Record<string, unknown>>>;
}

function adminJsonHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...getAdminAuthHeaders(),
  };
}

export async function fetchPublicOpsBootstrap(): Promise<OpsBootstrapResponse | null> {
  try {
    const res = await fetch('/api/ops/bootstrap/public', {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as OpsBootstrapResponse;
    return data?.ok ? data : null;
  } catch {
    return null;
  }
}

export async function fetchAdminOpsBootstrap(): Promise<OpsBootstrapResponse | null> {
  try {
    const res = await fetch('/api/admin/ops/bootstrap', {
      method: 'GET',
      cache: 'no-store',
      credentials: 'include',
      headers: getAdminAuthHeaders(),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as OpsBootstrapResponse;
    return data?.ok ? data : null;
  } catch {
    return null;
  }
}

export async function syncOpsCollectionToServer(
  collection: string,
  items: unknown[]
): Promise<boolean> {
  try {
    const res = await fetch(`/api/admin/ops/${encodeURIComponent(collection)}`, {
      method: 'PUT',
      credentials: 'include',
      headers: adminJsonHeaders(),
      body: JSON.stringify({ items }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function upsertOpsSupplierToServer(
  supplier: Record<string, unknown>
): Promise<{ ok: boolean; item?: Record<string, unknown>; error?: string }> {
  try {
    const id = String(supplier.id || `sup_${Date.now()}`);
    const res = await fetch(`/api/admin/suppliers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      credentials: 'include',
      headers: adminJsonHeaders(),
      body: JSON.stringify({ ...supplier, id }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) return { ok: false, error: data.error || `HTTP ${res.status}` };
    return { ok: true, item: data.item };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function deleteOpsSupplierFromServer(id: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/admin/suppliers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: adminJsonHeaders(),
    });
    return res.ok;
  } catch {
    return false;
  }
}
