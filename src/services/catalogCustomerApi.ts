// ============================================================================
// CATALOG (PRODUCTS, CATEGORIES, BRANDS) & CUSTOMER FRONTEND API CLIENT
// Syncs storefront/admin mutations with Express -> Supabase PostgreSQL.
// Gracefully no-ops when Supabase tables are not yet migrated.
// ============================================================================

import type { CategoryItem, Product, UserAccount } from '../types';
import type { BrandBaseItem } from '../types/homepageLayout';
import { getAdminAuthHeaders } from '../utils/adminServerAuth';

export interface CatalogBootstrapPayload {
  ok: boolean;
  persistenceMode: 'supabase' | 'unavailable';
  categories: CategoryItem[] | null;
  brands: BrandBaseItem[] | null;
  products: Product[] | null;
}

export interface ServerCustomerSummary {
  id: string;
  name: string;
  email: string;
  phone: string;
  isMobileOnWhatsapp?: boolean;
  whatsappNumber?: string;
  role: 'customer';
  referralCode?: string;
  state?: string;
  district?: string;
  city?: string;
  pincode?: string;
  isActive: boolean;
  createdAt: string;
  lastLoginAt?: string;
  createdBy?: string;
}

function adminJsonHeaders(): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...getAdminAuthHeaders(),
  };
}

export async function fetchCatalogBootstrapFromServer(): Promise<CatalogBootstrapPayload | null> {
  try {
    const res = await fetch('/api/catalog/bootstrap', {
      method: 'GET',
      credentials: 'include',
      headers: getAdminAuthHeaders(),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.ok) return null;
    return data as CatalogBootstrapPayload;
  } catch {
    return null;
  }
}

export async function syncUpsertCategoryToServer(category: CategoryItem): Promise<void> {
  try {
    await fetch(`/api/admin/catalog/categories/${encodeURIComponent(category.id)}`, {
      method: 'PUT',
      credentials: 'include',
      headers: adminJsonHeaders(),
      body: JSON.stringify(category),
    });
  } catch {
    // Non-blocking fallback when offline or unauthenticated
  }
}

export async function syncDeleteCategoryOnServer(categoryId: string): Promise<void> {
  try {
    await fetch(`/api/admin/catalog/categories/${encodeURIComponent(categoryId)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: adminJsonHeaders(),
    });
  } catch {
    // Non-blocking fallback
  }
}

export async function syncBrandsListToServer(brands: BrandBaseItem[]): Promise<void> {
  try {
    await fetch('/api/admin/catalog/brands', {
      method: 'PUT',
      credentials: 'include',
      headers: adminJsonHeaders(),
      body: JSON.stringify({ brands }),
    });
  } catch {
    // Non-blocking fallback
  }
}

export async function syncUpsertProductToServer(product: Product): Promise<void> {
  try {
    await fetch(`/api/admin/catalog/products/${encodeURIComponent(product.id)}`, {
      method: 'PUT',
      credentials: 'include',
      headers: adminJsonHeaders(),
      body: JSON.stringify(product),
    });
  } catch {
    // Non-blocking fallback
  }
}

export async function syncDeleteProductOnServer(productId: string): Promise<void> {
  try {
    await fetch(`/api/admin/catalog/products/${encodeURIComponent(productId)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: adminJsonHeaders(),
    });
  } catch {
    // Non-blocking fallback
  }
}

export async function syncCustomerRegistrationToServer(payload: {
  id: string;
  name: string;
  email: string;
  phone: string;
  isMobileOnWhatsapp?: boolean;
  whatsappNumber?: string;
  password: string;
  state?: string;
  district?: string;
  city?: string;
  pincode?: string;
  addressLine?: string;
}): Promise<{ ok: boolean; persistenceMode?: string; error?: string }> {
  try {
    const res = await fetch('/api/customers/register', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    return {
      ok: res.ok && Boolean(data?.ok),
      persistenceMode: data?.persistenceMode,
      error: data?.error,
    };
  } catch {
    return { ok: false, error: 'Network error while saving customer account.' };
  }
}

export async function fetchAdminCustomersFromServer(): Promise<ServerCustomerSummary[] | null> {
  try {
    const res = await fetch('/api/admin/customers?limit=500', {
      method: 'GET',
      credentials: 'include',
      headers: getAdminAuthHeaders(),
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (!data?.ok || data.persistenceMode !== 'supabase' || !Array.isArray(data.customers)) {
      return null;
    }
    return data.customers as ServerCustomerSummary[];
  } catch {
    return null;
  }
}

export function mergeServerCustomersIntoAccounts(
  existing: UserAccount[],
  remote: ServerCustomerSummary[]
): UserAccount[] {
  if (remote.length === 0) return existing;
  const byId = new Map<string, UserAccount>();
  const byEmail = new Map<string, string>();
  for (const acc of existing) {
    byId.set(acc.id, acc);
    if (acc.email) byEmail.set(acc.email.toLowerCase(), acc.id);
  }
  const merged = [...existing];
  for (const cust of remote) {
    const emailKey = (cust.email || '').toLowerCase();
    const existingId = byId.has(cust.id) ? cust.id : byEmail.get(emailKey);
    if (existingId) {
      const idx = merged.findIndex((a) => a.id === existingId);
      if (idx >= 0) {
        merged[idx] = {
          ...merged[idx],
          name: cust.name || merged[idx].name,
          phone: cust.phone || merged[idx].phone,
          isMobileOnWhatsapp: cust.isMobileOnWhatsapp ?? merged[idx].isMobileOnWhatsapp,
          whatsappNumber: cust.whatsappNumber || merged[idx].whatsappNumber,
          state: cust.state || merged[idx].state,
          district: cust.district || merged[idx].district,
          referralCode: cust.referralCode || merged[idx].referralCode,
          isActive: cust.isActive,
          lastLoginAt: cust.lastLoginAt || merged[idx].lastLoginAt,
        };
      }
    } else {
      merged.unshift({
        id: cust.id,
        name: cust.name,
        email: cust.email,
        phone: cust.phone,
        isMobileOnWhatsapp: Boolean(cust.isMobileOnWhatsapp),
        whatsappNumber: cust.whatsappNumber,
        password: '', // Password hash never leaves the server
        role: 'customer',
        referralCode: cust.referralCode,
        state: cust.state,
        district: cust.district,
        createdAt: cust.createdAt,
        lastLoginAt: cust.lastLoginAt,
        isActive: cust.isActive,
        createdBy: 'self_registration',
      });
    }
  }
  return merged;
}
