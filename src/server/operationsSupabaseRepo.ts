// ============================================================================
// UNIFIED OPERATIONS, SUPPLY CHAIN, WMS, SUPPLIERS, OUTLETS & COMMERCE REPO
// Server-only persistence backed by Supabase PostgreSQL (SUPABASE_SERVICE_ROLE_KEY)
// with local JSON fallback when Supabase is unconfigured or migration not run yet.
// ============================================================================

import fs from 'node:fs';
import path from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { resolveWritableDataFile } from './runtimePaths.ts';
import { getServerSupabaseAdmin } from './supabaseAdmin.ts';

const LOCAL_STATE_FILE = resolveWritableDataFile('operations_collections_state.json');
const MISSING_TABLE_RETRY_MS = 30_000;
const missingTableAt = new Map<string, number>();
const loggedMissingTables = new Set<string>();

export type OpsPersistenceMode = 'supabase' | 'local';

type TableStrategy =
  | { kind: 'direct'; table: string; idField?: string }
  | { kind: 'typed'; table: string; recordType: string; scopeCol?: 'warehouse_id' | 'hub_id' | 'outlet_id' | 'branch_id' | 'scope_id'; scopeField?: string };

export const OPS_COLLECTIONS = {
  // Stores / Outlets & Marketplace Sellers
  outlets: { kind: 'direct', table: 'outlets' },
  participants: { kind: 'direct', table: 'marketplace_participants' },
  suppliers: { kind: 'direct', table: 'suppliers' },
  ownershipModels: { kind: 'typed', table: 'store_ops_records', recordType: 'ownership_models' },
  franchiseAgreements: { kind: 'typed', table: 'store_ops_records', recordType: 'franchise_agreements', scopeCol: 'outlet_id', scopeField: 'outletId' },
  storeChargeSettings: { kind: 'typed', table: 'store_ops_records', recordType: 'store_charge_settings' },
  storePayoutRequests: { kind: 'typed', table: 'store_ops_records', recordType: 'store_payout_requests', scopeCol: 'outlet_id', scopeField: 'outletId' },
  outletCompliance: { kind: 'typed', table: 'store_ops_records', recordType: 'outlet_compliance', scopeCol: 'outlet_id', scopeField: 'outletId' },
  pickupCounters: { kind: 'typed', table: 'store_ops_records', recordType: 'pickup_counters', scopeCol: 'outlet_id', scopeField: 'outletId' },
  categoryFormats: { kind: 'typed', table: 'store_ops_records', recordType: 'category_formats' },

  // Warehouses & WMS
  wmsWarehouses: { kind: 'direct', table: 'wms_warehouses' },
  wmsAisles: { kind: 'typed', table: 'wms_records', recordType: 'aisles', scopeCol: 'warehouse_id', scopeField: 'warehouseId' },
  wmsRacks: { kind: 'typed', table: 'wms_records', recordType: 'racks', scopeCol: 'warehouse_id', scopeField: 'warehouseId' },
  wmsBins: { kind: 'typed', table: 'wms_records', recordType: 'bins', scopeCol: 'warehouse_id', scopeField: 'warehouseId' },
  wmsStaff: { kind: 'typed', table: 'wms_records', recordType: 'staff', scopeCol: 'warehouse_id', scopeField: 'warehouseId' },
  wmsPackerRequests: { kind: 'typed', table: 'wms_records', recordType: 'packer_requests', scopeCol: 'warehouse_id', scopeField: 'warehouseId' },
  wmsPicklists: { kind: 'typed', table: 'wms_records', recordType: 'picklists', scopeCol: 'warehouse_id', scopeField: 'warehouseId' },
  wmsInboundShipments: { kind: 'typed', table: 'wms_records', recordType: 'inbound', scopeCol: 'warehouse_id', scopeField: 'warehouseId' },
  wmsPutawayTasks: { kind: 'typed', table: 'wms_records', recordType: 'putaway', scopeCol: 'warehouse_id', scopeField: 'warehouseId' },
  wmsHierarchyRequests: { kind: 'typed', table: 'wms_records', recordType: 'hierarchy_requests', scopeCol: 'warehouse_id', scopeField: 'warehouseId' },
  wmsTransactionLogs: { kind: 'typed', table: 'wms_records', recordType: 'transaction_logs', scopeCol: 'warehouse_id', scopeField: 'warehouseId' },

  // Mother Hubs & B2B Supply Chain
  motherHubs: { kind: 'direct', table: 'mother_hubs' },
  b2bDealers: { kind: 'direct', table: 'b2b_dealers' },
  supplyChainPOs: { kind: 'typed', table: 'supply_chain_records', recordType: 'purchase_orders', scopeCol: 'hub_id', scopeField: 'motherHubId' },
  supplyChainSettlements: { kind: 'typed', table: 'supply_chain_records', recordType: 'settlements', scopeCol: 'hub_id', scopeField: 'motherHubId' },
  motherHubPallets: { kind: 'typed', table: 'supply_chain_records', recordType: 'pallets', scopeCol: 'hub_id', scopeField: 'motherHubId' },
  motherHubTots: { kind: 'typed', table: 'supply_chain_records', recordType: 'tots', scopeCol: 'hub_id', scopeField: 'motherHubId' },
  motherHubPicklists: { kind: 'typed', table: 'supply_chain_records', recordType: 'picklists', scopeCol: 'hub_id', scopeField: 'motherHubId' },

  // Core Commerce, Orders, Stock, Coupons, Reviews & Finance
  orders: { kind: 'typed', table: 'commerce_records', recordType: 'orders', scopeCol: 'branch_id', scopeField: 'outletId' },
  returnExchangeRequests: { kind: 'typed', table: 'commerce_records', recordType: 'return_exchange_requests', scopeCol: 'branch_id', scopeField: 'outletId' },
  stockMovements: { kind: 'typed', table: 'commerce_records', recordType: 'stock_movements', scopeCol: 'branch_id', scopeField: 'outletId' },
  stockTransfers: { kind: 'typed', table: 'commerce_records', recordType: 'stock_transfers', scopeCol: 'branch_id', scopeField: 'fromOutletId' },
  barcodeRecords: { kind: 'typed', table: 'commerce_records', recordType: 'barcode_records', scopeCol: 'branch_id', scopeField: 'outletId' },
  coupons: { kind: 'typed', table: 'commerce_records', recordType: 'coupons' },
  productReviews: { kind: 'typed', table: 'commerce_records', recordType: 'product_reviews' },
  financialLedger: { kind: 'typed', table: 'commerce_records', recordType: 'financial_ledger', scopeCol: 'branch_id', scopeField: 'outletId' },
  payoutItems: { kind: 'typed', table: 'commerce_records', recordType: 'payout_items', scopeCol: 'branch_id', scopeField: 'outletId' },

  // Service Store
  serviceCategories: { kind: 'typed', table: 'app_module_records', recordType: 'service_categories' },
  serviceListings: { kind: 'typed', table: 'app_module_records', recordType: 'service_listings', scopeCol: 'scope_id', scopeField: 'categoryId' },
  serviceRequests: { kind: 'typed', table: 'app_module_records', recordType: 'service_requests', scopeCol: 'scope_id', scopeField: 'customerId' },

  // Homepage & Promotions
  homepageSettings: { kind: 'typed', table: 'app_module_records', recordType: 'homepage_settings' },
  promotionalPages: { kind: 'typed', table: 'app_module_records', recordType: 'promotional_pages' },
  promotionTypes: { kind: 'typed', table: 'app_module_records', recordType: 'promotion_types' },
  promotionSlots: { kind: 'typed', table: 'app_module_records', recordType: 'promotion_slots' },
  storeSlotProductBanners: { kind: 'typed', table: 'app_module_records', recordType: 'store_slot_product_banners', scopeCol: 'scope_id', scopeField: 'slotId' },
  storePromotionRequests: { kind: 'typed', table: 'app_module_records', recordType: 'store_promotion_requests', scopeCol: 'scope_id', scopeField: 'storeId' },
  mahaSaleParticipations: { kind: 'typed', table: 'app_module_records', recordType: 'maha_sale_participations', scopeCol: 'scope_id', scopeField: 'storeId' },
  mahaSaleSlots: { kind: 'typed', table: 'app_module_records', recordType: 'maha_sale_slots' },
  campaigns: { kind: 'typed', table: 'app_module_records', recordType: 'campaigns' },
  festivalCampaigns: { kind: 'typed', table: 'app_module_records', recordType: 'festival_campaigns' },

  // Combos, Rules & Store Config
  buyTogetherCombos: { kind: 'typed', table: 'app_module_records', recordType: 'buy_together_combos' },
  smartSuggestionRules: { kind: 'typed', table: 'app_module_records', recordType: 'smart_suggestion_rules' },
  bulkDiscountRules: { kind: 'typed', table: 'app_module_records', recordType: 'bulk_discount_rules' },
  categoryReturnPolicies: { kind: 'typed', table: 'app_module_records', recordType: 'category_return_policies' },
  businessRules: { kind: 'typed', table: 'app_module_records', recordType: 'business_rules' },
  businessCategories: { kind: 'typed', table: 'app_module_records', recordType: 'business_categories' },
  deliveryZones: { kind: 'typed', table: 'app_module_records', recordType: 'delivery_zones' },
  jeAssuredSopConfig: { kind: 'typed', table: 'app_module_records', recordType: 'je_assured_sop_config' },
  storeDiscountGuardrails: { kind: 'typed', table: 'app_module_records', recordType: 'store_discount_guardrails' },
  storeCatalogueCostOverrides: { kind: 'typed', table: 'app_module_records', recordType: 'store_catalogue_cost_overrides' },
  platformDocuments: { kind: 'typed', table: 'app_module_records', recordType: 'platform_documents' },
  settings: { kind: 'typed', table: 'app_module_records', recordType: 'store_settings' },

  // Payments, Wallets & POS (Admin-only)
  paymentGateways: { kind: 'typed', table: 'app_module_records', recordType: 'payment_gateways' },
  paymentTransactions: { kind: 'typed', table: 'app_module_records', recordType: 'payment_transactions', scopeCol: 'scope_id', scopeField: 'orderId' },
  paymentGatewayAuditLogs: { kind: 'typed', table: 'app_module_records', recordType: 'payment_gateway_audit_logs' },
  jeCashTransactions: { kind: 'typed', table: 'app_module_records', recordType: 'je_cash_transactions', scopeCol: 'scope_id', scopeField: 'userId' },
  posStaffMembers: { kind: 'typed', table: 'app_module_records', recordType: 'pos_staff_members', scopeCol: 'scope_id', scopeField: 'outletId' },

  // Delivery Riders & SLA (Admin-only)
  ridersList: { kind: 'typed', table: 'app_module_records', recordType: 'inhouse_riders', scopeCol: 'scope_id', scopeField: 'outletId' },
  deliveryPartners: { kind: 'typed', table: 'app_module_records', recordType: 'delivery_partners' },
  riderEarningStructure: { kind: 'typed', table: 'app_module_records', recordType: 'rider_earning_structure' },
  riderPayouts: { kind: 'typed', table: 'app_module_records', recordType: 'rider_payouts', scopeCol: 'scope_id', scopeField: 'riderId' },
  riderRemittances: { kind: 'typed', table: 'app_module_records', recordType: 'rider_remittances', scopeCol: 'scope_id', scopeField: 'riderId' },
  riderSlots: { kind: 'typed', table: 'app_module_records', recordType: 'rider_slots' },
  carrierSettlements: { kind: 'typed', table: 'app_module_records', recordType: 'carrier_settlements' },
  sopSlaConfig: { kind: 'typed', table: 'app_module_records', recordType: 'sop_sla_config' },

  // Referrals, Growth & CRM
  referralProgramConfig: { kind: 'typed', table: 'app_module_records', recordType: 'referral_program_config' },
  referralRecords: { kind: 'typed', table: 'app_module_records', recordType: 'referral_records' },
  customerSegments: { kind: 'typed', table: 'app_module_records', recordType: 'customer_segments' },
  abandonedCartTracker: { kind: 'typed', table: 'app_module_records', recordType: 'abandoned_cart_tracker' },
  whatsAppPaymentSubmissions: { kind: 'typed', table: 'app_module_records', recordType: 'whatsapp_payment_submissions' },
  chatbotAiSettings: { kind: 'typed', table: 'app_module_records', recordType: 'chatbot_ai_settings' },
  customerChatSessions: { kind: 'typed', table: 'app_module_records', recordType: 'customer_chat_sessions' },
  storeNotifications: { kind: 'typed', table: 'app_module_records', recordType: 'store_notifications' },
  fbaInboundRequests: { kind: 'typed', table: 'app_module_records', recordType: 'fba_inbound_requests' },

  // Trust, RBAC & Audit (Admin-only)
  rbacRoles: { kind: 'typed', table: 'app_module_records', recordType: 'rbac_roles' },
  rbacAuditLogs: { kind: 'typed', table: 'app_module_records', recordType: 'rbac_audit_logs' },
  internalStaffApplications: { kind: 'typed', table: 'app_module_records', recordType: 'internal_staff_applications' },
  packerLoginOtps: { kind: 'typed', table: 'app_module_records', recordType: 'packer_login_otps' },
  trustProfiles: { kind: 'typed', table: 'app_module_records', recordType: 'trust_profiles' },
  trustAppeals: { kind: 'typed', table: 'app_module_records', recordType: 'trust_appeals' },
  shopPerformances: { kind: 'typed', table: 'app_module_records', recordType: 'shop_performances' },
  fraudIncidentLogs: { kind: 'typed', table: 'app_module_records', recordType: 'fraud_incident_logs' },
  transactionRetentionStats: { kind: 'typed', table: 'app_module_records', recordType: 'transaction_retention_stats' },
} as const satisfies Record<string, TableStrategy>;

export type OpsCollectionKey = keyof typeof OPS_COLLECTIONS;

export const PUBLIC_OPS_COLLECTIONS: OpsCollectionKey[] = [
  'outlets',
  'ownershipModels',
  'pickupCounters',
  'coupons',
  'productReviews',
  'serviceCategories',
  'serviceListings',
  'homepageSettings',
  'promotionalPages',
  'promotionTypes',
  'promotionSlots',
  'storeSlotProductBanners',
  'mahaSaleSlots',
  'campaigns',
  'festivalCampaigns',
  'buyTogetherCombos',
  'smartSuggestionRules',
  'bulkDiscountRules',
  'categoryReturnPolicies',
  'businessCategories',
  'deliveryZones',
  'jeAssuredSopConfig',
  'settings',
];

function isValidCollection(key: string): key is OpsCollectionKey {
  return Object.prototype.hasOwnProperty.call(OPS_COLLECTIONS, key);
}

export function resolveOpsCollectionKey(raw: string): OpsCollectionKey | null {
  return isValidCollection(raw) ? raw : null;
}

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
  if (ts && Date.now() - ts < MISSING_TABLE_RETRY_MS) return null;
  return client;
}

function markTableMissing(table: string, err: { code?: string; message?: string }): void {
  missingTableAt.set(table, Date.now());
  if (!loggedMissingTables.has(table)) {
    loggedMissingTables.add(table);
    console.warn(
      `[operationsRepo] Table "public.${table}" not found in Supabase. ` +
        'Run supabase/migrations/20261226000000_operations_supply_chain_commerce.sql to enable persistent storage.',
      err.code || err.message
    );
  }
}

function markTableAvailable(table: string): void {
  missingTableAt.delete(table);
}

function readLocalState(): Record<string, Array<Record<string, unknown>>> {
  try {
    if (fs.existsSync(LOCAL_STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_STATE_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object') return parsed as Record<string, Array<Record<string, unknown>>>;
    }
  } catch {
    // ignore corrupt fallback file
  }
  return {};
}

function writeLocalState(state: Record<string, Array<Record<string, unknown>>>): void {
  try {
    const dir = path.dirname(LOCAL_STATE_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(LOCAL_STATE_FILE, JSON.stringify(state), 'utf-8');
  } catch {
    // ignore read-only fs errors
  }
}

function sanitizeId(raw: unknown): string | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const clean = String(raw).trim().slice(0, 160);
  return clean.length > 0 ? clean : null;
}

const SINGLETON_COLLECTIONS = new Set<OpsCollectionKey>([
  'storeChargeSettings',
  'homepageSettings',
  'settings',
  'jeAssuredSopConfig',
  'chatbotAiSettings',
  'riderEarningStructure',
  'sopSlaConfig',
  'referralProgramConfig',
  'abandonedCartTracker',
  'customerSegments',
  'storeDiscountGuardrails',
  'storeCatalogueCostOverrides',
  'transactionRetentionStats',
]);

function extractItemId(collection: OpsCollectionKey, item: Record<string, unknown>): string | null {
  if (SINGLETON_COLLECTIONS.has(collection)) return 'singleton';
  if (collection === 'ownershipModels') {
    return sanitizeId(item.model || item.id || item.code);
  }
  if (collection === 'outletCompliance') {
    return sanitizeId(item.outletId || item.id);
  }
  if (collection === 'categoryReturnPolicies') {
    return sanitizeId(item.categoryId || item.id);
  }
  if (collection === 'shopPerformances') {
    return sanitizeId(item.outletId || item.id);
  }
  if (collection === 'deliveryZones') {
    return sanitizeId(item.pincode || item.id);
  }
  return sanitizeId(item.id || item.code || item.orderId || item.sku || item.outletId || item.slug || item.key || item.role);
}

function strVal(v: unknown, maxLen = 200): string {
  return typeof v === 'string' ? v.trim().slice(0, maxLen) : '';
}

function buildDirectRow(
  table: string,
  id: string,
  item: Record<string, unknown>,
  actorName: string
): Record<string, unknown> {
  const now = new Date().toISOString();
  const base: Record<string, unknown> = {
    id,
    code: strVal(item.code || item.outletCode || item.warehouseCode || item.hubCode, 64) || null,
    name: strVal(item.name || item.businessName || item.title || item.legalName, 200),
    status: strVal(item.status || 'active', 40) || 'active',
    payload: item,
    updated_at: now,
    updated_by: strVal(actorName, 160) || 'Admin',
  };

  if (table === 'outlets') {
    base.city = strVal(item.city, 120);
    base.state = strVal(item.state, 120);
    base.pincode = strVal(item.pincode, 16);
    base.ownership_model = strVal(item.ownershipModel || item.ownership_model, 64);
    base.is_active = item.isActive !== false && item.status !== 'inactive' && item.status !== 'suspended';
  } else if (table === 'marketplace_participants') {
    base.outlet_id = strVal(item.outletId || item.outlet_id, 120) || null;
    base.role_type = strVal(item.roleType || item.type || item.role, 64);
    delete base.code;
  } else if (table === 'suppliers') {
    base.contact_person = strVal(item.contactPerson || item.contact_person, 160);
    base.phone = strVal(item.phone || item.mobile, 40);
    base.email = strVal(item.email, 160);
    base.gstin = strVal(item.gstin, 32).toUpperCase();
    base.city = strVal(item.city, 120);
    base.state = strVal(item.state, 120);
    base.category = strVal(item.category, 120);
    base.is_active = item.isActive !== false && item.status !== 'inactive';
  } else if (table === 'wms_warehouses' || table === 'mother_hubs') {
    base.city = strVal(item.city || (item.location as Record<string, unknown> | undefined)?.city, 120);
    base.is_active = item.isActive !== false && item.status !== 'inactive';
  } else if (table === 'b2b_dealers') {
    base.city = strVal(item.city, 120);
    base.gstin = strVal(item.gstin, 32).toUpperCase();
    base.is_active = item.isActive !== false && item.status !== 'inactive';
  }

  return base;
}

function buildTypedRow(
  strategy: Extract<TableStrategy, { kind: 'typed' }>,
  id: string,
  item: Record<string, unknown>,
  actorName: string
): Record<string, unknown> {
  const row: Record<string, unknown> = {
    record_type: strategy.recordType,
    id,
    status: strVal(item.status || item.approvalStatus || '', 64),
    payload: item,
    updated_at: new Date().toISOString(),
    updated_by: strVal(actorName, 160) || 'Admin',
  };
  if (strategy.scopeCol && strategy.scopeField) {
    const scopeVal = item[strategy.scopeField];
    row[strategy.scopeCol] = scopeVal ? strVal(scopeVal, 120) : null;
  }
  if (strategy.table === 'commerce_records') {
    const customerId = item.customerId || item.userId;
    row.customer_id = customerId ? strVal(customerId, 120) : null;
  }
  return row;
}

export async function listOpsCollection(
  collection: OpsCollectionKey
): Promise<{ items: Array<Record<string, unknown>>; persistenceMode: OpsPersistenceMode }> {
  const strategy = OPS_COLLECTIONS[collection];
  const sb = getReadyClient(strategy.table);
  if (!sb) {
    const local = readLocalState();
    return { items: Array.isArray(local[collection]) ? local[collection] : [], persistenceMode: 'local' };
  }

  const query =
    strategy.kind === 'direct'
      ? sb.from(strategy.table).select('id, payload').limit(2000)
      : sb.from(strategy.table).select('id, payload').eq('record_type', strategy.recordType).limit(2000);

  const { data, error } = await query;
  if (error) {
    if (isMissingTableError(error)) {
      markTableMissing(strategy.table, error);
    } else {
      console.error(`[operationsRepo] Failed to list ${collection}:`, error.message);
    }
    const local = readLocalState();
    return { items: Array.isArray(local[collection]) ? local[collection] : [], persistenceMode: 'local' };
  }

  markTableAvailable(strategy.table);
  const items = (Array.isArray(data) ? data : [])
    .map((r) => (r?.payload && typeof r.payload === 'object' ? (r.payload as Record<string, unknown>) : null))
    .filter((v): v is Record<string, unknown> => Boolean(v));
  return { items, persistenceMode: 'supabase' };
}

export async function upsertOpsCollectionMany(
  collection: OpsCollectionKey,
  items: unknown[],
  actorName: string
): Promise<
  | { ok: true; count: number; persistenceMode: OpsPersistenceMode }
  | { ok: false; status: number; error: string }
> {
  if (!Array.isArray(items)) {
    return { ok: false, status: 400, error: 'Items array is required.' };
  }
  if (items.length > 2000) {
    return { ok: false, status: 400, error: 'Too many records in one sync batch (max 2000).' };
  }

  const sanitized: Array<{ id: string; payload: Record<string, unknown> }> = [];
  for (const raw of items) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const obj = raw as Record<string, unknown>;
    const id = extractItemId(collection, obj);
    if (!id) continue;
    sanitized.push({ id, payload: obj });
  }

  // Always keep local JSON snapshot updated as fallback
  const local = readLocalState();
  local[collection] = sanitized.map((s) => s.payload);
  writeLocalState(local);

  const strategy = OPS_COLLECTIONS[collection];
  const sb = getReadyClient(strategy.table);
  if (!sb) {
    return { ok: true, count: sanitized.length, persistenceMode: 'local' };
  }

  if (sanitized.length === 0) {
    return { ok: true, count: 0, persistenceMode: 'supabase' };
  }

  const rows =
    strategy.kind === 'direct'
      ? sanitized.map((s) => buildDirectRow(strategy.table, s.id, s.payload, actorName))
      : sanitized.map((s) => buildTypedRow(strategy, s.id, s.payload, actorName));

  const onConflict = strategy.kind === 'direct' ? 'id' : 'record_type,id';
  const chunkSize = 200;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const slice = rows.slice(i, i + chunkSize);
    const { error } = await sb.from(strategy.table).upsert(slice, { onConflict });
    if (error) {
      if (isMissingTableError(error)) {
        markTableMissing(strategy.table, error);
        return { ok: true, count: sanitized.length, persistenceMode: 'local' };
      }
      return { ok: false, status: 500, error: `Supabase upsert failed for ${collection}: ${error.message}` };
    }
  }

  markTableAvailable(strategy.table);
  return { ok: true, count: sanitized.length, persistenceMode: 'supabase' };
}

export async function upsertOpsRecord(
  collection: OpsCollectionKey,
  idRaw: string,
  item: Record<string, unknown>,
  actorName: string
): Promise<
  | { ok: true; item: Record<string, unknown>; persistenceMode: OpsPersistenceMode }
  | { ok: false; status: number; error: string }
> {
  const id = sanitizeId(idRaw) || extractItemId(collection, item);
  if (!id) return { ok: false, status: 400, error: 'Valid record id is required.' };
  const payload = { ...item, id };

  const local = readLocalState();
  const list = Array.isArray(local[collection]) ? [...local[collection]] : [];
  const idx = list.findIndex((r) => extractItemId(collection, r) === id);
  if (idx >= 0) list[idx] = payload;
  else list.unshift(payload);
  local[collection] = list;
  writeLocalState(local);

  const strategy = OPS_COLLECTIONS[collection];
  const sb = getReadyClient(strategy.table);
  if (!sb) {
    return { ok: true, item: payload, persistenceMode: 'local' };
  }

  const row =
    strategy.kind === 'direct'
      ? buildDirectRow(strategy.table, id, payload, actorName)
      : buildTypedRow(strategy, id, payload, actorName);
  const onConflict = strategy.kind === 'direct' ? 'id' : 'record_type,id';
  const { error } = await sb.from(strategy.table).upsert(row, { onConflict });
  if (error) {
    if (isMissingTableError(error)) {
      markTableMissing(strategy.table, error);
      return { ok: true, item: payload, persistenceMode: 'local' };
    }
    return { ok: false, status: 500, error: `Supabase upsert failed for ${collection}/${id}: ${error.message}` };
  }
  markTableAvailable(strategy.table);
  return { ok: true, item: payload, persistenceMode: 'supabase' };
}

export async function deleteOpsRecord(
  collection: OpsCollectionKey,
  idRaw: string
): Promise<{ ok: true; persistenceMode: OpsPersistenceMode } | { ok: false; status: number; error: string }> {
  const id = sanitizeId(idRaw);
  if (!id) return { ok: false, status: 400, error: 'Valid record id is required.' };

  const local = readLocalState();
  if (Array.isArray(local[collection])) {
    local[collection] = local[collection].filter((r) => extractItemId(collection, r) !== id);
    writeLocalState(local);
  }

  const strategy = OPS_COLLECTIONS[collection];
  const sb = getReadyClient(strategy.table);
  if (!sb) return { ok: true, persistenceMode: 'local' };

  const query =
    strategy.kind === 'direct'
      ? sb.from(strategy.table).delete().eq('id', id)
      : sb.from(strategy.table).delete().eq('record_type', strategy.recordType).eq('id', id);

  const { error } = await query;
  if (error) {
    if (isMissingTableError(error)) {
      markTableMissing(strategy.table, error);
      return { ok: true, persistenceMode: 'local' };
    }
    return { ok: false, status: 500, error: `Supabase delete failed for ${collection}/${id}: ${error.message}` };
  }
  markTableAvailable(strategy.table);
  return { ok: true, persistenceMode: 'supabase' };
}

export async function loadOpsBootstrap(keys: OpsCollectionKey[]): Promise<{
  collections: Record<string, Array<Record<string, unknown>>>;
  persistenceMode: OpsPersistenceMode;
}> {
  const entries = await Promise.all(
    keys.map(async (k) => {
      const res = await listOpsCollection(k);
      return [k, res] as const;
    })
  );
  const collections: Record<string, Array<Record<string, unknown>>> = {};
  let anySupabase = false;
  for (const [k, res] of entries) {
    collections[k] = res.items;
    if (res.persistenceMode === 'supabase') anySupabase = true;
  }
  return { collections, persistenceMode: anySupabase ? 'supabase' : 'local' };
}
