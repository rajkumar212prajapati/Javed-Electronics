/**
 * Server-Only Supabase PostgreSQL Admin Client & Repository Helpers
 * CRITICAL SECURITY: Never import this file in browser/client code.
 * Uses process.env.SUPABASE_SERVICE_ROLE_KEY strictly on the Node.js server.
 */
import { createClient, SupabaseClient } from '@supabase/supabase-js';

let cachedAdminClient: SupabaseClient | null = null;
let cachedConfigFingerprint = '';

export interface ServerSupabaseStatus {
  configured: boolean;
  urlConfigured: boolean;
  serviceRoleConfigured: boolean;
  mode: 'postgresql_live' | 'ephemeral_fallback';
}

export function isTestIsolatedEnvironment(): boolean {
  if (process.env.ALLOW_TEST_SUPABASE_WRITES === '1') {
    return false;
  }
  return (
    process.env.NODE_ENV === 'test' ||
    process.env.RBAC_TEST_MODE === '1' ||
    process.env.LEGAL_TEST_ISOLATED === '1' ||
    process.env.DEVICE_TEST_ISOLATED === '1' ||
    process.env.WHATSAPP_TEST_ISOLATED === '1' ||
    process.env.DARK_STORE_TEST_ISOLATED === '1' ||
    process.env.AFFILIATE_TEST_ISOLATED === '1' ||
    process.env.DOMAIN_TEST_ISOLATED === '1' ||
    process.env.COMPLIANCE_TEST_ISOLATED === '1'
  );
}

export function getServerSupabaseStatus(): ServerSupabaseStatus {
  if (isTestIsolatedEnvironment()) {
    return {
      configured: false,
      urlConfigured: false,
      serviceRoleConfigured: false,
      mode: 'ephemeral_fallback',
    };
  }
  const url = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const urlConfigured = url.startsWith('https://') && url !== 'https://your-project.supabase.co';
  const serviceRoleConfigured = serviceKey.length > 20;
  const configured = urlConfigured && serviceRoleConfigured;
  return {
    configured,
    urlConfigured,
    serviceRoleConfigured,
    mode: configured ? 'postgresql_live' : 'ephemeral_fallback',
  };
}

export function getServerSupabaseAdmin(): SupabaseClient | null {
  if (isTestIsolatedEnvironment()) return null;
  const status = getServerSupabaseStatus();
  if (!status.configured) return null;

  const url = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const fingerprint = `${url}|${serviceKey.slice(0, 8)}`;

  if (cachedAdminClient && cachedConfigFingerprint === fingerprint) {
    return cachedAdminClient;
  }

  cachedAdminClient = createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    db: { schema: 'public' },
  });
  cachedConfigFingerprint = fingerprint;
  return cachedAdminClient;
}

/**
 * Verify live PostgreSQL connectivity for /api/health readiness probe.
 */
export async function checkServerDatabaseHealth(): Promise<{
  connected: boolean;
  mode: 'postgresql_live' | 'ephemeral_fallback';
  latencyMs?: number;
  error?: string;
}> {
  const status = getServerSupabaseStatus();
  if (!status.configured) {
    return {
      connected: false,
      mode: 'ephemeral_fallback',
      error: isTestIsolatedEnvironment()
        ? 'Isolated test mode active (production database writes disabled).'
        : 'Database service not configured on server.',
    };
  }

  const client = getServerSupabaseAdmin();
  if (!client) {
    return { connected: false, mode: 'ephemeral_fallback', error: 'Client initialization failed.' };
  }

  const startedAt = Date.now();
  const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
  try {
    const { error } = await client.from('branches').select('id').limit(1);
    const latencyMs = Date.now() - startedAt;
    if (error) {
      return {
        connected: false,
        mode: 'postgresql_live',
        latencyMs,
        error: isProd ? 'Database connectivity check failed.' : `${error.code || 'DB_ERR'}: ${error.message}`,
      };
    }
    return { connected: true, mode: 'postgresql_live', latencyMs };
  } catch (err: unknown) {
    return {
      connected: false,
      mode: 'postgresql_live',
      latencyMs: Date.now() - startedAt,
      error: isProd
        ? 'Database connectivity check failed.'
        : err instanceof Error
          ? err.message
          : 'Database connection check failed.',
    };
  }
}

/**
 * Look up authoritative product pricing from PostgreSQL when configured.
 * Prevents client-side unitPrice tampering during UPI intent creation.
 */
export async function fetchAuthoritativeProductPrices(
  productIds: string[]
): Promise<Map<string, number> | null> {
  const client = getServerSupabaseAdmin();
  if (!client || productIds.length === 0) return null;

  try {
    const { data, error } = await client
      .from('products')
      .select('id, regular_price, deal_price, status')
      .in('id', productIds);

    if (error || !Array.isArray(data) || data.length === 0) {
      return null;
    }

    const priceMap = new Map<string, number>();
    for (const row of data) {
      if (row.status !== 'published') continue;
      const effectivePrice = Number(row.deal_price ?? row.regular_price);
      if (Number.isFinite(effectivePrice) && effectivePrice > 0) {
        priceMap.set(String(row.id), effectivePrice);
      }
    }
    return priceMap;
  } catch {
    return null;
  }
}

/**
 * Sync UPI payment intent record into public.payment_transactions when PostgreSQL is live.
 */
export async function syncUpiIntentToPostgres(record: {
  intentId: string;
  orderId: string;
  branchId?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  paymentMethod: 'upi_intent' | 'upi_qr' | 'partial_upi_intent';
  merchantVpa: string;
  merchantName: string;
  expectedAmount: number;
  bankVerifiedAmount?: number;
  txnRef: string;
  utrNumber?: string;
  upiAppSelected?: string;
  customerOutcome?: string;
  status: 'pending' | 'utr_submitted' | 'verified_paid' | 'rejected' | 'expired';
  expiresAt: string;
  utrSubmittedAt?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  verificationNote?: string;
  rejectionReason?: string;
}): Promise<{ synced: boolean; error?: string }> {
  const client = getServerSupabaseAdmin();
  if (!client) return { synced: false };

  try {
    const { error } = await client.from('payment_transactions').upsert(
      {
        id: record.intentId,
        order_id: record.orderId,
        branch_id: record.branchId || null,
        customer_id: record.customerId || null,
        customer_name: record.customerName || null,
        customer_phone: record.customerPhone || null,
        payment_method: record.paymentMethod,
        merchant_vpa: record.merchantVpa,
        merchant_name: record.merchantName,
        expected_amount: record.expectedAmount,
        bank_verified_amount: record.bankVerifiedAmount ?? null,
        currency: 'INR',
        txn_ref: record.txnRef,
        utr_number: record.utrNumber || null,
        upi_app_selected: record.upiAppSelected || null,
        customer_outcome: record.customerOutcome || null,
        status: record.status,
        expires_at: record.expiresAt,
        utr_submitted_at: record.utrSubmittedAt || null,
        verified_by: record.verifiedBy || null,
        verified_at: record.verifiedAt || null,
        verification_note: record.verificationNote || null,
        rejection_reason: record.rejectionReason || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    if (error) return { synced: false, error: error.message };
    return { synced: true };
  } catch (err: unknown) {
    return { synced: false, error: err instanceof Error ? err.message : 'Postgres sync error' };
  }
}

/**
 * Append server RBAC audit log to public.rbac_audit_logs when PostgreSQL is live.
 */
export async function syncAuditLogToPostgres(entry: {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  role: string;
  effectiveRoles: string[];
  eventType: string;
  action: string;
  module: string;
  recordRef?: string;
  department?: string;
  ipAddress: string;
  status: string;
  detail: string;
  integrityHash: string;
}): Promise<void> {
  const client = getServerSupabaseAdmin();
  if (!client) return;

  try {
    await client.from('rbac_audit_logs').insert({
      id: entry.id,
      created_at: entry.timestamp,
      user_id: entry.userId,
      user_name: entry.userName,
      primary_role: entry.role,
      effective_roles: entry.effectiveRoles,
      event_type: entry.eventType,
      action: entry.action,
      module_id: entry.module,
      record_ref: entry.recordRef || null,
      department: entry.department || null,
      ip_address: entry.ipAddress,
      status: entry.status,
      detail: entry.detail,
      integrity_hash: entry.integrityHash,
    });
  } catch {
    // Non-blocking audit sync in case migration hasn't been applied yet
  }
}
