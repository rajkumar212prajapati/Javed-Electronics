import type { CategoryItem, SubCategoryItem } from '../types';
import { getSupabaseClient } from './supabaseClient';

export interface SupabaseCategoryRow {
  id: string;
  name: string;
  slug?: string | null;
  parent_id?: string | null;
  gst_rate?: number | null;
  is_active?: boolean | null;
  sort_order?: number | null;
  image_url?: string | null;
  icon_name?: string | null;
  description?: string | null;
  metadata?: Record<string, unknown> | null;
  created_at?: string | null;
}

export interface DynamicCategoryLoadResult {
  source: 'supabase' | 'store_fallback';
  categories: CategoryItem[];
  totalRows: number;
  error?: string;
}

function inferIconNameFromCategory(slugOrId: string, name: string): string {
  const hay = `${slugOrId} ${name}`.toLowerCase();
  if (hay.includes('phone') || hay.includes('mobile')) return 'Smartphone';
  if (hay.includes('audio') || hay.includes('earbud') || hay.includes('headphone') || hay.includes('speaker')) return 'Headphones';
  if (hay.includes('watch') || hay.includes('wearable')) return 'Watch';
  if (hay.includes('tv') || hay.includes('display') || hay.includes('monitor')) return 'Tv';
  if (hay.includes('charger') || hay.includes('power') || hay.includes('battery') || hay.includes('cable')) return 'BatteryCharging';
  if (hay.includes('laptop') || hay.includes('computer') || hay.includes('pc')) return 'Laptop';
  if (hay.includes('appliance') || hay.includes('home') || hay.includes('ac') || hay.includes('fridge')) return 'Home';
  if (hay.includes('game') || hay.includes('console')) return 'Gamepad2';
  if (hay.includes('camera')) return 'Camera';
  return 'Package';
}

function readMetaString(meta: Record<string, unknown> | null | undefined, key: string): string | undefined {
  if (!meta || typeof meta !== 'object') return undefined;
  const val = meta[key];
  return typeof val === 'string' && val.trim() ? val.trim() : undefined;
}

function readMetaNumber(meta: Record<string, unknown> | null | undefined, key: string): number | undefined {
  if (!meta || typeof meta !== 'object') return undefined;
  const val = meta[key];
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return undefined;
}

/**
 * Transforms flat Supabase `public.categories` rows (with `parent_id` nesting,
 * `is_active` admin visibility, `sort_order`, and optional image/icon/description)
 * into a sorted nested `CategoryItem[]` hierarchy.
 */
export function buildCategoryTreeFromSupabaseRows(
  rows: SupabaseCategoryRow[]
): CategoryItem[] {
  if (!Array.isArray(rows) || rows.length === 0) return [];

  const rowById = new Map<string, SupabaseCategoryRow>();
  for (const row of rows) {
    if (row && row.id && row.name) {
      rowById.set(String(row.id), row);
    }
  }

  const childrenMap = new Map<string, SupabaseCategoryRow[]>();
  const topLevelRows: SupabaseCategoryRow[] = [];

  for (const row of rowById.values()) {
    const parentId = row.parent_id ? String(row.parent_id) : null;
    if (parentId && parentId !== row.id && rowById.has(parentId)) {
      const siblings = childrenMap.get(parentId) || [];
      siblings.push(row);
      childrenMap.set(parentId, siblings);
    } else {
      topLevelRows.push(row);
    }
  }

  const sortRows = (list: SupabaseCategoryRow[]) =>
    [...list].sort((a, b) => {
      const orderA =
        typeof a.sort_order === 'number'
          ? a.sort_order
          : readMetaNumber(a.metadata, 'sortOrder') ?? 9999;
      const orderB =
        typeof b.sort_order === 'number'
          ? b.sort_order
          : readMetaNumber(b.metadata, 'sortOrder') ?? 9999;
      if (orderA !== orderB) return orderA - orderB;
      return String(a.name).localeCompare(String(b.name));
    });

  const buildSubTree = (
    row: SupabaseCategoryRow,
    rootCategoryId: string,
    visited: Set<string>
  ): SubCategoryItem => {
    const id = String(row.id);
    const meta = row.metadata || undefined;
    const directChildren = sortRows(childrenMap.get(id) || []).filter((c) => !visited.has(String(c.id)));
    const nextVisited = new Set(visited);
    nextVisited.add(id);

    const nestedSubs = directChildren.map((child) => buildSubTree(child, rootCategoryId, nextVisited));
    const sortOrder =
      typeof row.sort_order === 'number'
        ? row.sort_order
        : readMetaNumber(meta, 'sortOrder');

    return {
      id,
      name: String(row.name).trim(),
      slug: row.slug ? String(row.slug).trim() : id,
      parentCategoryId: rootCategoryId,
      parentId: row.parent_id ? String(row.parent_id) : rootCategoryId,
      description:
        row.description?.trim() ||
        readMetaString(meta, 'description') ||
        undefined,
      imageUrl:
        row.image_url?.trim() ||
        readMetaString(meta, 'imageUrl') ||
        readMetaString(meta, 'image_url') ||
        undefined,
      iconName:
        row.icon_name?.trim() ||
        readMetaString(meta, 'iconName') ||
        inferIconNameFromCategory(row.slug || id, row.name),
      isActive: row.is_active !== false,
      sortOrder,
      ...(nestedSubs.length > 0 ? { subCategories: nestedSubs } : {}),
    };
  };

  return sortRows(topLevelRows).map((row, idx) => {
    const id = String(row.id);
    const meta = row.metadata || undefined;
    const visited = new Set<string>([id]);
    const subRows = sortRows(childrenMap.get(id) || []);
    const subCategories = subRows.map((sub) => buildSubTree(sub, id, visited));
    const sortOrder =
      typeof row.sort_order === 'number'
        ? row.sort_order
        : readMetaNumber(meta, 'sortOrder') ?? (idx + 1) * 10;

    return {
      id,
      name: String(row.name).trim(),
      slug: row.slug ? String(row.slug).trim() : id,
      parentId: null,
      iconName:
        row.icon_name?.trim() ||
        readMetaString(meta, 'iconName') ||
        inferIconNameFromCategory(row.slug || id, row.name),
      imageUrl:
        row.image_url?.trim() ||
        readMetaString(meta, 'imageUrl') ||
        readMetaString(meta, 'image_url') ||
        undefined,
      description:
        row.description?.trim() ||
        readMetaString(meta, 'description') ||
        `Shop ${String(row.name).trim()} products`,
      isActive: row.is_active !== false,
      sortOrder,
      subCategories,
    };
  });
}

function sortAndFilterSubCategories(subs?: SubCategoryItem[]): SubCategoryItem[] {
  if (!Array.isArray(subs) || subs.length === 0) return [];
  return subs
    .filter((sub) => sub.isActive !== false)
    .map((sub) => ({
      ...sub,
      subCategories: sortAndFilterSubCategories(sub.subCategories),
    }))
    .sort((a, b) => {
      const orderA = typeof a.sortOrder === 'number' ? a.sortOrder : 9999;
      const orderB = typeof b.sortOrder === 'number' ? b.sortOrder : 9999;
      if (orderA !== orderB) return orderA - orderB;
      return a.name.localeCompare(b.name);
    });
}

/**
 * Returns only active storefront-visible categories & nested subcategories,
 * strictly sorted by admin `sortOrder` (then name).
 */
export function getVisibleSortedCategories(categories: CategoryItem[]): CategoryItem[] {
  if (!Array.isArray(categories)) return [];
  return categories
    .filter((cat) => cat.isActive !== false)
    .map((cat) => ({
      ...cat,
      subCategories: sortAndFilterSubCategories(cat.subCategories),
    }))
    .sort((a, b) => {
      const orderA = typeof a.sortOrder === 'number' ? a.sortOrder : 9999;
      const orderB = typeof b.sortOrder === 'number' ? b.sortOrder : 9999;
      if (orderA !== orderB) return orderA - orderB;
      return a.name.localeCompare(b.name);
    });
}

/**
 * Merges live Supabase categories with existing admin-managed metadata
 * (preserving existing imageUrl / commissionStructure when not yet populated in DB).
 */
export function mergeSupabaseCategoriesWithExisting(
  remoteCategories: CategoryItem[],
  existingCategories: CategoryItem[]
): CategoryItem[] {
  if (!remoteCategories.length) return existingCategories;
  const existingById = new Map<string, CategoryItem>();
  for (const cat of existingCategories) {
    existingById.set(String(cat.id), cat);
  }

  return remoteCategories.map((remote) => {
    const existing = existingById.get(String(remote.id));
    if (!existing) return remote;
    const existingSubs = new Map<string, SubCategoryItem>();
    for (const sub of existing.subCategories || []) {
      existingSubs.set(String(sub.id), sub);
    }

    const mergedSubs =
      remote.subCategories && remote.subCategories.length > 0
        ? remote.subCategories.map((rSub) => {
            const eSub = existingSubs.get(String(rSub.id));
            return {
              ...eSub,
              ...rSub,
              imageUrl: rSub.imageUrl || eSub?.imageUrl,
              iconName: rSub.iconName || eSub?.iconName,
            };
          })
        : existing.subCategories || [];

    return {
      ...existing,
      ...remote,
      imageUrl: remote.imageUrl || existing.imageUrl,
      iconName: remote.iconName || existing.iconName,
      description: remote.description || existing.description,
      commissionStructure: existing.commissionStructure,
      subCategories: mergedSubs,
    };
  });
}

/**
 * Fetches dynamic storefront categories directly from Supabase `public.categories`.
 * RLS automatically restricts unauthenticated storefront users to `is_active = TRUE`.
 */
export async function fetchDynamicCategoriesFromSupabase(): Promise<DynamicCategoryLoadResult> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      source: 'store_fallback',
      categories: [],
      totalRows: 0,
    };
  }

  try {
    const { data, error } = await client
      .from('categories')
      .select('*')
      .order('created_at', { ascending: true });

    if (error) {
      return {
        source: 'store_fallback',
        categories: [],
        totalRows: 0,
        error: error.message,
      };
    }

    const rows = Array.isArray(data) ? (data as SupabaseCategoryRow[]) : [];
    const built = buildCategoryTreeFromSupabaseRows(rows);
    return {
      source: 'supabase',
      categories: built,
      totalRows: rows.length,
    };
  } catch (err) {
    return {
      source: 'store_fallback',
      categories: [],
      totalRows: 0,
      error: err instanceof Error ? err.message : 'Unable to fetch categories from Supabase.',
    };
  }
}
