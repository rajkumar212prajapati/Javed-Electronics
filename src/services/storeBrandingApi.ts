// ============================================================================
// STORE BRANDING & FOOTER SETTINGS — FRONTEND API CLIENT
// Syncs branding/footer details with Express -> Supabase PostgreSQL.
// ============================================================================

import type { BrandingHistoryEntry, BrandingSettings } from '../types/marketplacePayments';
import { getAdminAuthHeaders } from '../utils/adminServerAuth';

export interface StoreBrandingResponse {
  ok: boolean;
  settings: BrandingSettings;
  history?: BrandingHistoryEntry[];
  persistenceMode: 'supabase' | 'local';
  error?: string;
}

function adminJsonHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...getAdminAuthHeaders(),
  };
}

export async function fetchPublicStoreBranding(): Promise<{
  settings: BrandingSettings;
  persistenceMode: 'supabase' | 'local';
} | null> {
  try {
    const res = await fetch('/api/store/branding', {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as StoreBrandingResponse;
    if (!data?.ok || !data.settings) return null;
    return { settings: data.settings, persistenceMode: data.persistenceMode || 'local' };
  } catch {
    return null;
  }
}

export async function fetchAdminStoreBranding(): Promise<{
  settings: BrandingSettings;
  history: BrandingHistoryEntry[];
  persistenceMode: 'supabase' | 'local';
} | null> {
  try {
    const res = await fetch('/api/admin/store/branding', {
      method: 'GET',
      cache: 'no-store',
      credentials: 'include',
      headers: getAdminAuthHeaders(),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as StoreBrandingResponse;
    if (!data?.ok || !data.settings) return null;
    return {
      settings: data.settings,
      history: Array.isArray(data.history) ? data.history : [],
      persistenceMode: data.persistenceMode || 'local',
    };
  } catch {
    return null;
  }
}

export async function saveAdminStoreBranding(
  patch: Partial<BrandingSettings>,
  reason: string
): Promise<{
  settings: BrandingSettings;
  history: BrandingHistoryEntry[];
  persistenceMode: 'supabase' | 'local';
}> {
  const res = await fetch('/api/admin/store/branding', {
    method: 'PUT',
    credentials: 'include',
    headers: adminJsonHeaders(),
    body: JSON.stringify({ settings: patch, reason }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<StoreBrandingResponse>;
  if (!res.ok || !data.ok || !data.settings) {
    throw new Error(data.error || `Failed to save branding settings (${res.status}).`);
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('jemart:branding-updated', { detail: data.settings }));
  }
  return {
    settings: data.settings,
    history: Array.isArray(data.history) ? data.history : [],
    persistenceMode: data.persistenceMode || 'local',
  };
}

export async function rollbackAdminStoreBranding(version: number): Promise<{
  settings: BrandingSettings;
  history: BrandingHistoryEntry[];
  persistenceMode: 'supabase' | 'local';
}> {
  const res = await fetch('/api/admin/store/branding/rollback', {
    method: 'POST',
    credentials: 'include',
    headers: adminJsonHeaders(),
    body: JSON.stringify({ version }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<StoreBrandingResponse>;
  if (!res.ok || !data.ok || !data.settings) {
    throw new Error(data.error || `Failed to rollback branding settings (${res.status}).`);
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('jemart:branding-updated', { detail: data.settings }));
  }
  return {
    settings: data.settings,
    history: Array.isArray(data.history) ? data.history : [],
    persistenceMode: data.persistenceMode || 'local',
  };
}
