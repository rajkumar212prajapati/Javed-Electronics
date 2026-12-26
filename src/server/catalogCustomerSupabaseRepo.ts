// ============================================================================
// CATALOG (PRODUCTS, CATEGORIES, BRANDS) & CUSTOMER SUPABASE REPOSITORY
// Server-only persistence using SUPABASE_SERVICE_ROLE_KEY.
// Uses scrypt password hashing with random salt + constant-time comparison.
// Falls back cleanly only when Supabase is unconfigured or tables are missing.
// ============================================================================

import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Address, CategoryItem, Product, UserProfile } from '../types/index.ts';
import type { BrandBaseItem } from '../types/homepageLayout.ts';
import { getServerSupabaseAdmin } from './supabaseAdmin.ts';

const MISSING_TABLE_RETRY_MS = 30_000;
const missingTableAt = new Map<string, number>();
const loggedMissingTables = new Set<string>();

export type CatalogRepoResult<T> =
  | { status: 'unavailable' }
  | { status: 'ok'; data: T }
  | { status: 'error'; error: string; code?: string };

function isMissingTableError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    /could not find the table|relation .* does not exist/i.test(String(err.message || ''))
  );
}

function getReadyClient(table: string): SupabaseClient | null {
  const client = getServerSupabaseAdmin();
  if (!client) return null;
  const ts = missingTableAt.get(table);
  if (ts && Date.now() - ts < MISSING_TABLE_RETRY_MS) {
    return null;
  }
  return client;
}

function markTableMissing(table: string, err: { code?: string; message?: string }): void {
  missingTableAt.set(table, Date.now());
  if (!loggedMissingTables.has(table)) {
    loggedMissingTables.add(table);
    console.warn(
      `[catalogCustomerRepo] Table "public.${table}" not found in Supabase. ` +
        'Run supabase/migrations/20261224000000_catalog_and_customer_persistence.sql to enable persistent storage.',
      err.code || err.message
    );
  }
}

function markTableAvailable(table: string): void {
  missingTableAt.delete(table);
}

function safeSlug(input: string, fallbackPrefix: string): string {
  const slug = String(input || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
  return slug || `${fallbackPrefix}-${Date.now()}`;
}

function extractPhone10(phone?: string | null): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

function safeObj(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val) ? (val as Record<string, unknown>) : {};
}

// ============================================================================
// SECURE PASSWORD HASHING (SCRYPT + RANDOM SALT + TIMING-SAFE COMPARE)
// ============================================================================

export function hashPasswordScrypt(plainPassword: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plainPassword, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPasswordScrypt(plainPassword: string, storedHash?: string | null): boolean {
  if (!storedHash || !plainPassword) return false;
  if (!storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(plainPassword, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

// ============================================================================
// CUSTOMERS (public.user_profiles)
// ============================================================================

export interface StoredCustomerRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  isMobileOnWhatsapp: boolean;
  whatsappNumber?: string;
  role: 'customer';
  referralCode?: string;
  state?: string;
  district?: string;
  city?: string;
  pincode?: string;
  savedAddresses: Address[];
  rewardBalance: number;
  isActive: boolean;
  approvalStatus: string;
  createdAt: string;
  lastLoginAt?: string;
  createdBy: string;
}

function mapCustomerRow(row: Record<string, unknown>): StoredCustomerRecord {
  return {
    id: String(row.id),
    name: String(row.name || ''),
    email: String(row.email || ''),
    phone: String(row.phone || ''),
    isMobileOnWhatsapp: row.is_mobile_on_whatsapp === true,
    whatsappNumber: row.whatsapp_number ? String(row.whatsapp_number) : undefined,
    role: 'customer',
    referralCode: row.referral_code ? String(row.referral_code) : undefined,
    state: row.state ? String(row.state) : undefined,
    district: row.district ? String(row.district) : undefined,
    city: row.city ? String(row.city) : undefined,
    pincode: row.pincode ? String(row.pincode) : undefined,
    savedAddresses: Array.isArray(row.saved_addresses) ? (row.saved_addresses as Address[]) : [],
    rewardBalance: Number(row.reward_balance) || 0,
    isActive: row.is_active !== false,
    approvalStatus: String(row.approval_status || 'approved'),
    createdAt: String(row.created_at || new Date().toISOString()),
    lastLoginAt: row.last_login_at ? String(row.last_login_at) : undefined,
    createdBy: String(row.created_by || 'self_registration'),
  };
}

export function customerRecordToProfile(rec: StoredCustomerRecord): UserProfile {
  return {
    id: rec.id,
    name: rec.name,
    email: rec.email,
    phone: rec.phone,
    isMobileOnWhatsapp: rec.isMobileOnWhatsapp,
    whatsappNumber: rec.whatsappNumber,
    role: 'customer',
    referralCode: rec.referralCode || '',
    savedAddresses: rec.savedAddresses,
    rewardBalance: rec.rewardBalance,
  };
}

export async function repoFindCustomerByEmailOrPhone(
  email?: string,
  phone?: string
): Promise<CatalogRepoResult<StoredCustomerRecord | null>> {
  const client = getReadyClient('user_profiles');
  if (!client) return { status: 'unavailable' };

  try {
    const cleanEmail = String(email || '').trim().toLowerCase();
    const phone10 = extractPhone10(phone);

    if (cleanEmail) {
      const { data, error } = await client
        .from('user_profiles')
        .select('id, name, email, phone, is_mobile_on_whatsapp, whatsapp_number, role, referral_code, state, district, city, pincode, saved_addresses, reward_balance, is_active, approval_status, created_at, last_login_at, created_by')
        .ilike('email', cleanEmail)
        .limit(1);

      if (error) {
        if (isMissingTableError(error)) {
          markTableMissing('user_profiles', error);
          return { status: 'unavailable' };
        }
        return { status: 'error', error: error.message, code: error.code };
      }
      markTableAvailable('user_profiles');
      if (data && data.length > 0) {
        return { status: 'ok', data: mapCustomerRow(data[0] as Record<string, unknown>) };
      }
    }

    if (phone10.length === 10) {
      const { data, error } = await client
        .from('user_profiles')
        .select('id, name, email, phone, is_mobile_on_whatsapp, whatsapp_number, role, referral_code, state, district, city, pincode, saved_addresses, reward_balance, is_active, approval_status, created_at, last_login_at, created_by')
        .like('phone', `%${phone10}`)
        .limit(1);

      if (error) {
        if (isMissingTableError(error)) {
          markTableMissing('user_profiles', error);
          return { status: 'unavailable' };
        }
        return { status: 'error', error: error.message, code: error.code };
      }
      markTableAvailable('user_profiles');
      if (data && data.length > 0) {
        return { status: 'ok', data: mapCustomerRow(data[0] as Record<string, unknown>) };
      }
    }

    return { status: 'ok', data: null };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Customer lookup failed.' };
  }
}

export async function repoCreateCustomer(input: {
  id?: string;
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
}): Promise<CatalogRepoResult<StoredCustomerRecord>> {
  const client = getReadyClient('user_profiles');
  if (!client) return { status: 'unavailable' };

  try {
    const cleanName = String(input.name || '').trim().slice(0, 160);
    const cleanEmail = String(input.email || '').trim().toLowerCase().slice(0, 160);
    const cleanPhone = String(input.phone || '').trim().slice(0, 32);
    const nowIso = new Date().toISOString();
    const id = input.id && /^acc_cust_[A-Za-z0-9_-]+$/.test(input.id)
      ? input.id
      : `acc_cust_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const refCode = `JAVED-${cleanName.replace(/[^a-zA-Z]/g, '').slice(0, 4).toUpperCase() || 'USER'}${Math.floor(100 + Math.random() * 900)}`;

    const savedAddresses: Address[] =
      input.addressLine || input.state || input.district
        ? [
            {
              id: `addr-${Date.now()}`,
              fullName: cleanName,
              phone: cleanPhone,
              addressLine: String(input.addressLine || input.district || 'Primary Address').trim(),
              area: String(input.district || input.city || 'Nalasopara East').trim(),
              city: String(input.city || input.district || 'Nalasopara').trim(),
              state: String(input.state || 'Maharashtra').trim(),
              pincode: String(input.pincode || '401209').trim(),
              isDefault: true,
            },
          ]
        : [];

    const row = {
      id,
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      role: 'customer',
      approval_status: 'approved',
      password_hash: hashPasswordScrypt(input.password),
      is_active: true,
      is_mobile_on_whatsapp: Boolean(input.isMobileOnWhatsapp),
      whatsapp_number: input.isMobileOnWhatsapp
        ? cleanPhone
        : input.whatsappNumber
          ? String(input.whatsappNumber).trim().slice(0, 32)
          : null,
      referral_code: refCode,
      state: input.state ? String(input.state).trim().slice(0, 100) : null,
      district: input.district ? String(input.district).trim().slice(0, 100) : null,
      city: input.city ? String(input.city).trim().slice(0, 100) : null,
      pincode: input.pincode ? String(input.pincode).trim().slice(0, 12) : null,
      saved_addresses: savedAddresses,
      reward_balance: 150,
      created_by: 'self_registration',
      last_login_at: nowIso,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const { data, error } = await client
      .from('user_profiles')
      .insert(row)
      .select('id, name, email, phone, is_mobile_on_whatsapp, whatsapp_number, role, referral_code, state, district, city, pincode, saved_addresses, reward_balance, is_active, approval_status, created_at, last_login_at, created_by')
      .single();

    if (error) {
      if (isMissingTableError(error)) {
        markTableMissing('user_profiles', error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }

    markTableAvailable('user_profiles');
    return { status: 'ok', data: mapCustomerRow(data as Record<string, unknown>) };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Customer creation failed.' };
  }
}

export async function repoAuthenticateCustomer(
  identifier: string,
  plainPassword: string
): Promise<CatalogRepoResult<{ ok: true; customer: StoredCustomerRecord } | { ok: false; error: string }>> {
  const client = getReadyClient('user_profiles');
  if (!client) return { status: 'unavailable' };

  try {
    const clean = String(identifier || '').trim();
    const isEmail = clean.includes('@');
    const phone10 = extractPhone10(clean);

    let query = client
      .from('user_profiles')
      .select('id, name, email, phone, password_hash, is_mobile_on_whatsapp, whatsapp_number, role, referral_code, state, district, city, pincode, saved_addresses, reward_balance, is_active, approval_status, created_at, last_login_at, created_by')
      .eq('role', 'customer')
      .limit(1);

    if (isEmail) {
      query = query.ilike('email', clean.toLowerCase());
    } else if (phone10.length === 10) {
      query = query.like('phone', `%${phone10}`);
    } else {
      return { status: 'ok', data: { ok: false, error: 'Enter a valid email address or 10-digit mobile number.' } };
    }

    const { data, error } = await query;
    if (error) {
      if (isMissingTableError(error)) {
        markTableMissing('user_profiles', error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }

    markTableAvailable('user_profiles');
    if (!data || data.length === 0) {
      return { status: 'ok', data: { ok: false, error: 'Account not found.' } };
    }

    const row = data[0] as Record<string, unknown>;
    if (row.is_active === false || String(row.approval_status) === 'suspended') {
      return { status: 'ok', data: { ok: false, error: 'This customer account is currently suspended or inactive.' } };
    }

    if (!verifyPasswordScrypt(plainPassword, row.password_hash ? String(row.password_hash) : null)) {
      return { status: 'ok', data: { ok: false, error: 'Incorrect email/mobile or password.' } };
    }

    const nowIso = new Date().toISOString();
    await client.from('user_profiles').update({ last_login_at: nowIso, updated_at: nowIso }).eq('id', String(row.id));

    return {
      status: 'ok',
      data: {
        ok: true,
        customer: mapCustomerRow({ ...row, last_login_at: nowIso }),
      },
    };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Customer authentication failed.' };
  }
}

export async function repoListCustomers(limit = 500): Promise<CatalogRepoResult<StoredCustomerRecord[]>> {
  const client = getReadyClient('user_profiles');
  if (!client) return { status: 'unavailable' };

  try {
    const { data, error } = await client
      .from('user_profiles')
      .select('id, name, email, phone, is_mobile_on_whatsapp, whatsapp_number, role, referral_code, state, district, city, pincode, saved_addresses, reward_balance, is_active, approval_status, created_at, last_login_at, created_by')
      .eq('role', 'customer')
      .order('created_at', { ascending: false })
      .limit(Math.min(1000, Math.max(1, limit)));

    if (error) {
      if (isMissingTableError(error)) {
        markTableMissing('user_profiles', error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }

    markTableAvailable('user_profiles');
    return {
      status: 'ok',
      data: ((data as Record<string, unknown>[]) || []).map(mapCustomerRow),
    };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Failed to list customers.' };
  }
}

// ============================================================================
// CATEGORIES (public.categories)
// ============================================================================

function mapCategoryRow(row: Record<string, unknown>): CategoryItem {
  const meta = safeObj(row.metadata);
  const subCategories = Array.isArray(row.sub_categories)
    ? (row.sub_categories as CategoryItem['subCategories'])
    : Array.isArray(meta.subCategories)
      ? (meta.subCategories as CategoryItem['subCategories'])
      : undefined;

  return {
    ...(meta as Partial<CategoryItem>),
    id: String(row.id) as CategoryItem['id'],
    name: String(row.name || ''),
    description: row.description ? String(row.description) : String(meta.description || ''),
    imageUrl: row.image_url ? String(row.image_url) : (meta.imageUrl ? String(meta.imageUrl) : undefined),
    iconName: row.icon_name ? String(row.icon_name) : (meta.iconName ? String(meta.iconName) : 'Layers'),
    isActive: row.is_active !== false,
    sortOrder: Number.isFinite(Number(row.sort_order)) ? Number(row.sort_order) : undefined,
    commissionStructure:
      (row.commission_structure as CategoryItem['commissionStructure']) ||
      (meta.commissionStructure as CategoryItem['commissionStructure']),
    subCategories,
    ...(row.approval_status || meta.approvalStatus
      ? { approvalStatus: String(row.approval_status || meta.approvalStatus) }
      : {}),
  } as CategoryItem;
}

export async function repoListCategories(includeInactive = false): Promise<CatalogRepoResult<CategoryItem[]>> {
  const client = getReadyClient('categories');
  if (!client) return { status: 'unavailable' };

  try {
    let query = client.from('categories').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true });
    if (!includeInactive) {
      query = query.eq('is_active', true);
    }
    const { data, error } = await query;
    if (error) {
      if (isMissingTableError(error)) {
        markTableMissing('categories', error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }
    markTableAvailable('categories');
    return { status: 'ok', data: ((data as Record<string, unknown>[]) || []).map(mapCategoryRow) };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Failed to load categories.' };
  }
}

export async function repoUpsertCategory(cat: CategoryItem): Promise<CatalogRepoResult<CategoryItem>> {
  const client = getReadyClient('categories');
  if (!client) return { status: 'unavailable' };

  try {
    const id = String(cat.id || '').trim().slice(0, 64);
    const name = String(cat.name || '').trim().slice(0, 120);
    if (!id || !name) return { status: 'error', error: 'Category id and name are required.' };

    const slug = safeSlug(id || name, 'cat');
    const gstRate = Math.max(0, Math.min(28, Number(cat.commissionStructure?.gstRate ?? 18)));
    const row = {
      id,
      name,
      slug,
      gst_rate: gstRate,
      is_active: cat.isActive !== false,
      image_url: cat.imageUrl || null,
      icon_name: cat.iconName ? String(cat.iconName).slice(0, 64) : null,
      description: cat.description ? String(cat.description) : '',
      sort_order: Number.isFinite(Number(cat.sortOrder)) ? Math.round(Number(cat.sortOrder)) : 100,
      commission_structure: cat.commissionStructure || null,
      sub_categories: Array.isArray(cat.subCategories) ? cat.subCategories : [],
      approval_status: String((cat as CategoryItem & { approvalStatus?: string }).approvalStatus || 'approved').slice(0, 24),
      metadata: cat,
      updated_at: new Date().toISOString(),
    };

    const { error } = await client.from('categories').upsert(row, { onConflict: 'id' });
    if (error) {
      if (isMissingTableError(error)) {
        markTableMissing('categories', error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }
    markTableAvailable('categories');
    return { status: 'ok', data: cat };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Failed to save category.' };
  }
}

export async function repoDeleteCategory(categoryId: string): Promise<CatalogRepoResult<string>> {
  const client = getReadyClient('categories');
  if (!client) return { status: 'unavailable' };

  try {
    const { error } = await client.from('categories').delete().eq('id', categoryId);
    if (error) {
      if (isMissingTableError(error)) {
        markTableMissing('categories', error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }
    markTableAvailable('categories');
    return { status: 'ok', data: categoryId };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Failed to delete category.' };
  }
}

// ============================================================================
// BRANDS (public.brands)
// ============================================================================

function mapBrandRow(row: Record<string, unknown>): BrandBaseItem {
  const meta = safeObj(row.metadata);
  return {
    id: String(row.id),
    name: String(row.name || ''),
    tagline: String(row.tagline || meta.tagline || ''),
    badge: row.badge ? String(row.badge) : undefined,
    logoUrl: row.logo_url ? String(row.logo_url) : undefined,
    discountTag: row.discount_tag ? String(row.discount_tag) : undefined,
    featuredCategory: (row.featured_category || 'all') as BrandBaseItem['featuredCategory'],
    productCount: Number.isFinite(Number(meta.productCount)) ? Number(meta.productCount) : undefined,
    isActive: row.is_active !== false,
  };
}

export async function repoListBrands(includeInactive = false): Promise<CatalogRepoResult<BrandBaseItem[]>> {
  const client = getReadyClient('brands');
  if (!client) return { status: 'unavailable' };

  try {
    let query = client.from('brands').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true });
    if (!includeInactive) {
      query = query.eq('is_active', true);
    }
    const { data, error } = await query;
    if (error) {
      if (isMissingTableError(error)) {
        markTableMissing('brands', error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }
    markTableAvailable('brands');
    return { status: 'ok', data: ((data as Record<string, unknown>[]) || []).map(mapBrandRow) };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Failed to load brands.' };
  }
}

export async function repoUpsertBrand(brand: BrandBaseItem, sortOrder = 100): Promise<CatalogRepoResult<BrandBaseItem>> {
  const client = getReadyClient('brands');
  if (!client) return { status: 'unavailable' };

  try {
    const id = String(brand.id || '').trim().slice(0, 80);
    const name = String(brand.name || '').trim().slice(0, 120);
    if (!id || !name) return { status: 'error', error: 'Brand id and name are required.' };

    const slug = `${safeSlug(name, 'brand')}-${safeSlug(id, 'b').slice(0, 16)}`;
    const row = {
      id,
      name,
      slug,
      tagline: String(brand.tagline || '').slice(0, 200),
      badge: brand.badge ? String(brand.badge).slice(0, 80) : null,
      logo_url: brand.logoUrl || null,
      discount_tag: brand.discountTag ? String(brand.discountTag).slice(0, 80) : null,
      featured_category: brand.featuredCategory ? String(brand.featuredCategory).slice(0, 64) : 'all',
      sort_order: sortOrder,
      is_active: brand.isActive !== false,
      metadata: brand,
      updated_at: new Date().toISOString(),
    };

    const { error } = await client.from('brands').upsert(row, { onConflict: 'id' });
    if (error) {
      if (isMissingTableError(error)) {
        markTableMissing('brands', error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }
    markTableAvailable('brands');
    return { status: 'ok', data: brand };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Failed to save brand.' };
  }
}

export async function repoSyncAllBrands(brands: BrandBaseItem[]): Promise<CatalogRepoResult<BrandBaseItem[]>> {
  const client = getReadyClient('brands');
  if (!client) return { status: 'unavailable' };

  try {
    const nowIso = new Date().toISOString();
    const rows = brands
      .filter((b) => b && b.id && b.name)
      .map((b, idx) => ({
        id: String(b.id).trim().slice(0, 80),
        name: String(b.name).trim().slice(0, 120),
        slug: `${safeSlug(b.name, 'brand')}-${safeSlug(b.id, String(idx)).slice(0, 16)}`,
        tagline: String(b.tagline || '').slice(0, 200),
        badge: b.badge ? String(b.badge).slice(0, 80) : null,
        logo_url: b.logoUrl || null,
        discount_tag: b.discountTag ? String(b.discountTag).slice(0, 80) : null,
        featured_category: b.featuredCategory ? String(b.featuredCategory).slice(0, 64) : 'all',
        sort_order: idx + 1,
        is_active: b.isActive !== false,
        metadata: b,
        updated_at: nowIso,
      }));

    if (rows.length > 0) {
      const { error } = await client.from('brands').upsert(rows, { onConflict: 'id' });
      if (error) {
        if (isMissingTableError(error)) {
          markTableMissing('brands', error);
          return { status: 'unavailable' };
        }
        return { status: 'error', error: error.message, code: error.code };
      }
    }

    const { data: existing, error: selErr } = await client.from('brands').select('id');
    if (selErr) {
      if (isMissingTableError(selErr)) {
        markTableMissing('brands', selErr);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: selErr.message, code: selErr.code };
    }
    const keep = new Set(rows.map((r) => r.id));
    const toDelete = (existing || []).map((r) => String((r as { id: string }).id)).filter((id) => !keep.has(id));
    if (toDelete.length > 0) {
      const { error: delErr } = await client.from('brands').delete().in('id', toDelete);
      if (delErr) return { status: 'error', error: delErr.message, code: delErr.code };
    }

    markTableAvailable('brands');
    return { status: 'ok', data: brands };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Failed to sync brands.' };
  }
}

export async function repoDeleteBrand(brandId: string): Promise<CatalogRepoResult<string>> {
  const client = getReadyClient('brands');
  if (!client) return { status: 'unavailable' };

  try {
    const { error } = await client.from('brands').delete().eq('id', brandId);
    if (error) {
      if (isMissingTableError(error)) {
        markTableMissing('brands', error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }
    markTableAvailable('brands');
    return { status: 'ok', data: brandId };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Failed to delete brand.' };
  }
}

// ============================================================================
// PRODUCTS (public.products)
// ============================================================================

function mapProductRow(row: Record<string, unknown>): Product {
  const meta = safeObj(row.metadata);
  return {
    ...(meta as Partial<Product>),
    id: String(row.id),
    sku: String(row.sku || meta.sku || row.id),
    barcode: row.ean ? String(row.ean) : String(meta.barcode || ''),
    name: String(row.name || meta.name || ''),
    brand: String(row.brand || meta.brand || ''),
    categoryId: String(row.category_id || meta.categoryId || 'accessories') as Product['categoryId'],
    mrp: Number(row.mrp) || Number(meta.mrp) || 1,
    regularPrice: Number(row.regular_price) || Number(meta.regularPrice) || Number(row.mrp) || 1,
    dealPrice:
      row.deal_price !== null && row.deal_price !== undefined
        ? Number(row.deal_price)
        : (meta.dealPrice as number | undefined),
    purchaseCost:
      row.purchase_cost !== null && row.purchase_cost !== undefined
        ? Number(row.purchase_cost)
        : (meta.purchaseCost as number | undefined),
    hsnCode: String(row.hsn_code || meta.hsnCode || '8517'),
    gstRate: Number.isFinite(Number(row.gst_rate)) ? Number(row.gst_rate) : (Number(meta.gstRate) || 18),
    status: (['draft', 'pending_approval', 'published', 'archived'].includes(String(row.status))
      ? row.status
      : (meta.status || 'published')) as Product['status'],
  } as Product;
}

export async function repoListProducts(includeUnpublished = false): Promise<CatalogRepoResult<Product[]>> {
  const client = getReadyClient('products');
  if (!client) return { status: 'unavailable' };

  try {
    let query = client.from('products').select('*').order('updated_at', { ascending: false });
    if (!includeUnpublished) {
      query = query.eq('status', 'published');
    }
    const { data, error } = await query;
    if (error) {
      if (isMissingTableError(error)) {
        markTableMissing('products', error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }
    markTableAvailable('products');
    return { status: 'ok', data: ((data as Record<string, unknown>[]) || []).map(mapProductRow) };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Failed to load products.' };
  }
}

export async function repoUpsertProduct(product: Product): Promise<CatalogRepoResult<Product>> {
  const client = getReadyClient('products');
  if (!client) return { status: 'unavailable' };

  try {
    const id = String(product.id || '').trim().slice(0, 80);
    const name = String(product.name || '').trim().slice(0, 240);
    if (!id || !name) return { status: 'error', error: 'Product id and name are required.' };

    const mrp = Math.max(0.01, Number(product.mrp) || Number(product.regularPrice) || 1);
    const regularPrice = Math.max(0.01, Math.min(mrp, Number(product.regularPrice) || mrp));
    const rawDeal = product.dealPrice !== undefined && product.dealPrice !== null ? Number(product.dealPrice) : null;
    const dealPrice = rawDeal !== null && Number.isFinite(rawDeal) && rawDeal > 0 && rawDeal <= regularPrice ? rawDeal : null;
    const rawCost =
      product.purchaseCost !== undefined && product.purchaseCost !== null ? Number(product.purchaseCost) : null;
    const purchaseCost = rawCost !== null && Number.isFinite(rawCost) && rawCost >= 0 ? rawCost : null;

    const validStatuses = ['draft', 'pending_approval', 'published', 'archived'];
    const status = validStatuses.includes(String(product.status)) ? String(product.status) : 'published';

    const row = {
      id,
      sku: String(product.sku || id).trim().slice(0, 80),
      ean: product.barcode ? String(product.barcode).trim().slice(0, 64) : null,
      name,
      brand: String(product.brand || '').trim().slice(0, 120),
      category_id: product.categoryId ? String(product.categoryId).trim().slice(0, 64) : null,
      mrp,
      regular_price: regularPrice,
      deal_price: dealPrice,
      purchase_cost: purchaseCost,
      hsn_code: String(product.hsnCode || '8517').trim().slice(0, 16),
      gst_rate: Math.max(0, Math.min(28, Number(product.gstRate ?? 18))),
      warranty_months: Math.max(0, Math.floor(Number((product as { warrantyMonths?: number }).warrantyMonths ?? 12))),
      status,
      metadata: {
        ...product,
        mrp,
        regularPrice,
        dealPrice: dealPrice ?? undefined,
      },
      updated_at: new Date().toISOString(),
    };

    const { error } = await client.from('products').upsert(row, { onConflict: 'id' });
    if (error) {
      if (isMissingTableError(error)) {
        markTableMissing('products', error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }
    markTableAvailable('products');
    return { status: 'ok', data: product };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Failed to save product.' };
  }
}

export async function repoDeleteProduct(productId: string): Promise<CatalogRepoResult<string>> {
  const client = getReadyClient('products');
  if (!client) return { status: 'unavailable' };

  try {
    const { error } = await client.from('products').delete().eq('id', productId);
    if (error) {
      if (isMissingTableError(error)) {
        markTableMissing('products', error);
        return { status: 'unavailable' };
      }
      return { status: 'error', error: error.message, code: error.code };
    }
    markTableAvailable('products');
    return { status: 'ok', data: productId };
  } catch (err: unknown) {
    return { status: 'error', error: err instanceof Error ? err.message : 'Failed to delete product.' };
  }
}
