import fs from 'fs';
import path from 'path';
import { getRuntimeDataDir, isServerlessRuntime } from './runtimePaths.ts';
import { getServerSupabaseAdmin } from './supabaseAdmin.ts';

export type BoundaryPersistenceMode = 'supabase' | 'disk' | 'ephemeral';

export interface StoredCoordinate {
  lat: number;
  lng: number;
}

export interface StoredDeliveryPolygonZone {
  id: string;
  name: string;
  coordinates: StoredCoordinate[];
  color?: string;
  isActive: boolean;
  source?: 'drawn' | 'uploaded_geojson' | 'uploaded_kml' | 'radius_converted' | 'copied';
  createdAt: string;
  updatedAt?: string;
}

export interface StoreDeliveryBoundaryRecord {
  outletId: string;
  deliveryBoundaryMode: 'radius' | 'polygon';
  deliveryRadiusKm: number;
  coordinates?: StoredCoordinate;
  deliveryPolygons: StoredDeliveryPolygonZone[];
  updatedAt: string;
  updatedBy: string;
}

export interface BoundarySnapshotResponse {
  boundaries: StoreDeliveryBoundaryRecord[];
  persistenceMode: BoundaryPersistenceMode;
  persistedDurably: boolean;
}

const DATA_DIR = getRuntimeDataDir();
const BOUNDARIES_FILE = path.resolve(DATA_DIR, 'store-delivery-boundaries.json');
const SUPABASE_CACHE_TTL_MS = 4000;
const MAX_POLYGONS_PER_STORE = 50;
const MAX_VERTICES_PER_POLYGON = 2000;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

let lastDiskMtimeMs = 0;
let lastSupabaseFetchMs = 0;
let supabaseTableAvailable: boolean | null = null;
let memoryMap: Record<string, StoreDeliveryBoundaryRecord> = loadFromDisk();

function defaultPersistenceMode(): BoundaryPersistenceMode {
  return isServerlessRuntime() ? 'ephemeral' : 'disk';
}

function sanitizeOutletId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 120) return null;
  if (!/^[A-Za-z0-9_.-]+$/.test(trimmed)) return null;
  return trimmed;
}

function sanitizeCoordinates(raw: unknown): StoredCoordinate | null {
  if (!raw || typeof raw !== 'object') return null;
  const lat = Number((raw as { lat?: unknown }).lat);
  const lng = Number((raw as { lng?: unknown }).lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
  };
}

export function sanitizePolygonZones(
  raw: unknown
): { ok: true; polygons: StoredDeliveryPolygonZone[] } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, polygons: [] };
  }
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'Polygon boundaries must be an array.' };
  }
  if (raw.length > MAX_POLYGONS_PER_STORE) {
    return { ok: false, error: `Maximum ${MAX_POLYGONS_PER_STORE} polygons allowed per store.` };
  }

  const allowedSources = new Set([
    'drawn',
    'uploaded_geojson',
    'uploaded_kml',
    'radius_converted',
    'copied',
  ]);
  const out: StoredDeliveryPolygonZone[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') {
      return { ok: false, error: `Polygon #${i + 1} is invalid.` };
    }
    const rawCoords = item.coordinates;
    if (!Array.isArray(rawCoords) || rawCoords.length < 3) {
      return {
        ok: false,
        error: `Polygon "${String(item.name || i + 1)}" requires at least 3 valid coordinate points.`,
      };
    }
    if (rawCoords.length > MAX_VERTICES_PER_POLYGON) {
      return {
        ok: false,
        error: `Polygon "${String(item.name || i + 1)}" exceeds ${MAX_VERTICES_PER_POLYGON} points.`,
      };
    }
    const coords: StoredCoordinate[] = [];
    for (let j = 0; j < rawCoords.length; j++) {
      const pt = sanitizeCoordinates(rawCoords[j]);
      if (!pt) {
        return {
          ok: false,
          error: `Polygon "${String(item.name || i + 1)}" has an invalid coordinate at point #${j + 1}.`,
        };
      }
      coords.push(pt);
    }

    let id =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim().replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 80)
        : `poly_${Date.now()}_${i}`;
    if (!id || seenIds.has(id)) {
      id = `poly_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`;
    }
    seenIds.add(id);

    const name = String(item.name || `Delivery Zone ${i + 1}`).trim().slice(0, 100) || `Delivery Zone ${i + 1}`;
    const color =
      typeof item.color === 'string' && HEX_COLOR_RE.test(item.color.trim())
        ? item.color.trim()
        : '#2563eb';
    const rawSource = typeof item.source === 'string' ? item.source : 'drawn';
    const source = (allowedSources.has(rawSource)
      ? rawSource
      : 'drawn') as StoredDeliveryPolygonZone['source'];
    const nowIso = new Date().toISOString();

    out.push({
      id,
      name,
      coordinates: coords,
      color,
      isActive: item.isActive !== false,
      source,
      createdAt:
        typeof item.createdAt === 'string' && item.createdAt ? item.createdAt : nowIso,
      updatedAt:
        typeof item.updatedAt === 'string' && item.updatedAt ? item.updatedAt : nowIso,
    });
  }

  return { ok: true, polygons: out };
}

function loadFromDisk(): Record<string, StoreDeliveryBoundaryRecord> {
  try {
    if (
      BOUNDARIES_FILE.startsWith(DATA_DIR + path.sep) &&
      fs.existsSync(BOUNDARIES_FILE)
    ) {
      const stat = fs.statSync(BOUNDARIES_FILE);
      lastDiskMtimeMs = stat.mtimeMs;
      const parsed = JSON.parse(fs.readFileSync(BOUNDARIES_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const clean: Record<string, StoreDeliveryBoundaryRecord> = {};
        for (const [k, v] of Object.entries(parsed)) {
          const outletId = sanitizeOutletId(k);
          if (!outletId || !v || typeof v !== 'object') continue;
          const rec = v as Partial<StoreDeliveryBoundaryRecord>;
          const polyCheck = sanitizePolygonZones(rec.deliveryPolygons);
          if (!polyCheck.ok) continue;
          const mode: 'radius' | 'polygon' =
            rec.deliveryBoundaryMode === 'polygon' && polyCheck.polygons.length > 0
              ? 'polygon'
              : 'radius';
          const rad = Math.max(1, Math.min(50, Math.round(Number(rec.deliveryRadiusKm) || 15)));
          clean[outletId] = {
            outletId,
            deliveryBoundaryMode: mode,
            deliveryRadiusKm: rad,
            coordinates: sanitizeCoordinates(rec.coordinates) || undefined,
            deliveryPolygons: polyCheck.polygons,
            updatedAt:
              typeof rec.updatedAt === 'string' && rec.updatedAt
                ? rec.updatedAt
                : new Date().toISOString(),
            updatedBy:
              typeof rec.updatedBy === 'string' && rec.updatedBy
                ? rec.updatedBy
                : 'system',
          };
        }
        return clean;
      }
    }
  } catch {
    // Fall back to empty map
  }
  return {};
}

function refreshFromDiskIfChanged(): void {
  try {
    if (
      BOUNDARIES_FILE.startsWith(DATA_DIR + path.sep) &&
      fs.existsSync(BOUNDARIES_FILE)
    ) {
      const stat = fs.statSync(BOUNDARIES_FILE);
      if (stat.mtimeMs > lastDiskMtimeMs) {
        memoryMap = loadFromDisk();
      }
    }
  } catch {
    // Keep memory state
  }
}

function persistToDisk(): boolean {
  try {
    if (!BOUNDARIES_FILE.startsWith(DATA_DIR + path.sep)) return false;
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${BOUNDARIES_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(memoryMap, null, 2), 'utf-8');
    fs.renameSync(tmpFile, BOUNDARIES_FILE);
    lastDiskMtimeMs = fs.statSync(BOUNDARIES_FILE).mtimeMs;
    return !isServerlessRuntime();
  } catch {
    return false;
  }
}

async function fetchAllFromSupabase(): Promise<Record<string, StoreDeliveryBoundaryRecord> | null> {
  const admin = getServerSupabaseAdmin();
  if (!admin) return null;
  if (supabaseTableAvailable === false && Date.now() - lastSupabaseFetchMs < 60_000) {
    return null;
  }
  lastSupabaseFetchMs = Date.now();
  try {
    const { data, error } = await admin
      .from('store_delivery_boundaries')
      .select('outlet_id, boundary_mode, delivery_radius_km, center_lat, center_lng, polygons, updated_at, updated_by');

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        supabaseTableAvailable = false;
      }
      return null;
    }

    supabaseTableAvailable = true;
    const map: Record<string, StoreDeliveryBoundaryRecord> = {};
    for (const row of data || []) {
      const outletId = sanitizeOutletId(row.outlet_id);
      if (!outletId) continue;
      const polyCheck = sanitizePolygonZones(row.polygons);
      const polygons = polyCheck.ok ? polyCheck.polygons : [];
      const coords =
        Number.isFinite(Number(row.center_lat)) && Number.isFinite(Number(row.center_lng))
          ? sanitizeCoordinates({ lat: row.center_lat, lng: row.center_lng }) || undefined
          : undefined;
      map[outletId] = {
        outletId,
        deliveryBoundaryMode: row.boundary_mode === 'polygon' && polygons.length > 0 ? 'polygon' : 'radius',
        deliveryRadiusKm: Math.max(1, Math.min(50, Math.round(Number(row.delivery_radius_km) || 15))),
        coordinates: coords,
        deliveryPolygons: polygons,
        updatedAt:
          typeof row.updated_at === 'string' && row.updated_at
            ? row.updated_at
            : new Date().toISOString(),
        updatedBy:
          typeof row.updated_by === 'string' && row.updated_by ? row.updated_by : 'admin',
      };
    }
    return map;
  } catch {
    return null;
  }
}

async function upsertToSupabase(record: StoreDeliveryBoundaryRecord): Promise<boolean> {
  const admin = getServerSupabaseAdmin();
  if (!admin) return false;
  try {
    const { error } = await admin
      .from('store_delivery_boundaries')
      .upsert(
        {
          outlet_id: record.outletId,
          boundary_mode: record.deliveryBoundaryMode,
          delivery_radius_km: record.deliveryRadiusKm,
          center_lat: record.coordinates?.lat ?? null,
          center_lng: record.coordinates?.lng ?? null,
          polygons: record.deliveryPolygons,
          updated_at: record.updatedAt,
          updated_by: record.updatedBy,
        },
        { onConflict: 'outlet_id' }
      );
    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        supabaseTableAvailable = false;
      }
      return false;
    }
    supabaseTableAvailable = true;
    return true;
  } catch {
    return false;
  }
}

export async function listAllStoreBoundariesAsync(
  forceRefresh = false
): Promise<BoundarySnapshotResponse> {
  const shouldQuerySupabase =
    forceRefresh || Date.now() - lastSupabaseFetchMs > SUPABASE_CACHE_TTL_MS;

  if (shouldQuerySupabase) {
    const remote = await fetchAllFromSupabase();
    if (remote !== null) {
      // Supabase is authoritative when available; preserve any local-only records if remote empty? No, respect deletions!
      memoryMap = remote;
      return {
        boundaries: Object.values(memoryMap),
        persistenceMode: 'supabase',
        persistedDurably: true,
      };
    }
  } else if (supabaseTableAvailable === true) {
    return {
      boundaries: Object.values(memoryMap),
      persistenceMode: 'supabase',
      persistedDurably: true,
    };
  }

  refreshFromDiskIfChanged();
  const mode = defaultPersistenceMode();
  return {
    boundaries: Object.values(memoryMap),
    persistenceMode: mode,
    persistedDurably: mode !== 'ephemeral',
  };
}

export async function saveStoreBoundaryAsync(params: {
  outletId: string;
  deliveryBoundaryMode: unknown;
  deliveryRadiusKm: unknown;
  coordinates?: unknown;
  deliveryPolygons: unknown;
  actorId: string;
}): Promise<
  | {
      ok: true;
      boundary: StoreDeliveryBoundaryRecord;
      persistenceMode: BoundaryPersistenceMode;
      persistedDurably: boolean;
    }
  | { ok: false; status: number; error: string }
> {
  const outletId = sanitizeOutletId(params.outletId);
  if (!outletId) {
    return { ok: false, status: 400, error: 'Invalid store outlet ID.' };
  }

  const polyCheck = sanitizePolygonZones(params.deliveryPolygons);
  if (!polyCheck.ok) {
    return { ok: false, status: 400, error: polyCheck.error };
  }

  const rawRadius = Number(params.deliveryRadiusKm);
  const deliveryRadiusKm = Number.isFinite(rawRadius)
    ? Math.max(1, Math.min(50, Math.round(rawRadius)))
    : 15;

  const requestedMode = params.deliveryBoundaryMode === 'polygon' ? 'polygon' : 'radius';
  const deliveryBoundaryMode: 'radius' | 'polygon' =
    requestedMode === 'polygon' && polyCheck.polygons.length > 0 ? 'polygon' : 'radius';

  const coords =
    params.coordinates !== undefined ? sanitizeCoordinates(params.coordinates) || undefined : memoryMap[outletId]?.coordinates;

  const record: StoreDeliveryBoundaryRecord = {
    outletId,
    deliveryBoundaryMode,
    deliveryRadiusKm,
    coordinates: coords,
    deliveryPolygons: polyCheck.polygons,
    updatedAt: new Date().toISOString(),
    updatedBy: String(params.actorId || 'super_admin').slice(0, 100),
  };

  memoryMap[outletId] = record;

  const savedSupabase = await upsertToSupabase(record);
  const savedDisk = persistToDisk();
  const persistenceMode: BoundaryPersistenceMode = savedSupabase
    ? 'supabase'
    : savedDisk
    ? 'disk'
    : defaultPersistenceMode();

  return {
    ok: true,
    boundary: record,
    persistenceMode,
    persistedDurably: savedSupabase || savedDisk,
  };
}

export async function copyStoreBoundaryAsync(params: {
  sourceOutletId: string;
  targetOutletId: string;
  sourcePolygonsFallback?: unknown;
  sourceRadiusFallback?: unknown;
  actorId: string;
}): Promise<
  | {
      ok: true;
      boundary: StoreDeliveryBoundaryRecord;
      persistenceMode: BoundaryPersistenceMode;
      persistedDurably: boolean;
    }
  | { ok: false; status: number; error: string }
> {
  const sourceId = sanitizeOutletId(params.sourceOutletId);
  const targetId = sanitizeOutletId(params.targetOutletId);
  if (!sourceId || !targetId) {
    return { ok: false, status: 400, error: 'Invalid source or target store ID.' };
  }
  if (sourceId === targetId) {
    return { ok: false, status: 400, error: 'Choose a different store to copy the map from.' };
  }

  await listAllStoreBoundariesAsync(false);
  const existingSource = memoryMap[sourceId];
  let sourcePolygons: StoredDeliveryPolygonZone[] = [];
  let sourceRadius = 15;

  if (existingSource && existingSource.deliveryPolygons.length > 0) {
    sourcePolygons = existingSource.deliveryPolygons;
    sourceRadius = existingSource.deliveryRadiusKm;
  } else if (params.sourcePolygonsFallback !== undefined) {
    const check = sanitizePolygonZones(params.sourcePolygonsFallback);
    if (!check.ok) return { ok: false, status: 400, error: check.error };
    sourcePolygons = check.polygons;
    const rawR = Number(params.sourceRadiusFallback);
    if (Number.isFinite(rawR)) sourceRadius = Math.max(1, Math.min(50, Math.round(rawR)));
  }

  if (sourcePolygons.length === 0) {
    return { ok: false, status: 404, error: 'The selected source store has no saved polygon map yet.' };
  }

  const now = new Date().toISOString();
  const clonedPolygons: StoredDeliveryPolygonZone[] = sourcePolygons.map((p, idx) => ({
    ...p,
    id: `poly_copy_${targetId}_${Date.now()}_${idx}`,
    coordinates: p.coordinates.map((c) => ({ lat: c.lat, lng: c.lng })),
    source: 'copied',
    createdAt: now,
    updatedAt: now,
  }));

  return saveStoreBoundaryAsync({
    outletId: targetId,
    deliveryBoundaryMode: 'polygon',
    deliveryRadiusKm: sourceRadius,
    coordinates: memoryMap[targetId]?.coordinates,
    deliveryPolygons: clonedPolygons,
    actorId: params.actorId,
  });
}

export async function deleteStoreBoundaryAsync(params: {
  outletId: string;
  actorId: string;
}): Promise<
  | {
      ok: true;
      boundary: StoreDeliveryBoundaryRecord;
      persistenceMode: BoundaryPersistenceMode;
      persistedDurably: boolean;
    }
  | { ok: false; status: number; error: string }
> {
  const outletId = sanitizeOutletId(params.outletId);
  if (!outletId) {
    return { ok: false, status: 400, error: 'Invalid store outlet ID.' };
  }

  const existing = memoryMap[outletId];
  return saveStoreBoundaryAsync({
    outletId,
    deliveryBoundaryMode: 'radius',
    deliveryRadiusKm: existing?.deliveryRadiusKm || 15,
    coordinates: existing?.coordinates,
    deliveryPolygons: [],
    actorId: params.actorId,
  });
}
