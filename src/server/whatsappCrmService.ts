/**
 * Production WhatsApp CRM Engine & Official Meta WhatsApp Business Platform Cloud API Client.
 *
 * Security & Reliability Principles:
 * - Official Meta Graph API only (no unofficial WhatsApp Web automation or QR scraping).
 * - Zero fake connections or simulated delivery in production: unconfigured credentials
 *   explicitly report `not_connected` and fail transparently with actionable error messages.
 * - Private credentials (Permanent Access Token, App Secret, Verify Token) stay strictly
 *   on the backend (process.env precedence + AES-256-GCM encrypted server store).
 * - Cryptographic X-Hub-Signature-256 HMAC-SHA256 verification against raw webhook bytes.
 * - Strict webhook idempotency (metaMessageId), 24-hour customer service window enforcement,
 *   Meta APPROVED template enforcement, marketing opt-in & STOP/UNSUBSCRIBE suppression.
 * - Real-time SSE event broadcasting for Team Inbox updates & append-only audit ledger.
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import ExcelJS from 'exceljs';
import { getServerSupabaseAdmin } from './supabaseAdmin.ts';
import type {
  WhatsAppAgentRecord,
  WhatsAppAuditLogRecord,
  WhatsAppAutomationAction,
  WhatsAppAutomationCondition,
  WhatsAppAutomationLogRecord,
  WhatsAppAutomationRecord,
  WhatsAppAutomationTrigger,
  WhatsAppCampaignRecipientRecord,
  WhatsAppCampaignRecord,
  WhatsAppConnectionStatus,
  WhatsAppConsentStatus,
  WhatsAppContactRecord,
  WhatsAppContactSource,
  WhatsAppConversationListItem,
  WhatsAppConversationRecord,
  WhatsAppConversationStatus,
  WhatsAppCrmRole,
  WhatsAppCustomerCategory,
  WhatsAppDashboardAnalytics,
  WhatsAppIntegrationPublicView,
  WhatsAppMessageRecord,
  WhatsAppMessageStatusRecord,
  WhatsAppPriority,
  WhatsAppSegmentFilterRules,
  WhatsAppSegmentRecord,
  WhatsAppSuppressionRecord,
  WhatsAppTagRecord,
  WhatsAppTaskRecord,
  WhatsAppTaskStatus,
  WhatsAppTaskType,
  WhatsAppTemplateButton,
  WhatsAppTemplateCategory,
  WhatsAppTemplateHeaderType,
  WhatsAppTemplateMetaStatus,
  WhatsAppTemplateRecord,
} from '../types/whatsappCrm.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STATE_FILE = path.resolve(__dirname, '../../data/whatsapp_crm_state.json');

const WINDOW_24H_MS = 24 * 60 * 60 * 1000;
const STOP_KEYWORDS = new Set([
  'stop',
  'unsubscribe',
  'opt out',
  'opt-out',
  'optout',
  'stop promotions',
  'cancel promo',
  'dnd',
]);

const ALLOWED_META_HOSTS = new Set([
  'graph.facebook.com',
  'lookaside.fbsbx.com',
  'scontent.whatsapp.net',
  'mmg.whatsapp.net',
]);

export interface WhatsAppActor {
  id: string;
  name: string;
  role: string;
  ipAddress?: string;
}

interface StoredIntegrationConfig {
  id: string;
  businessAccountName: string;
  wabaId: string;
  phoneNumberId: string;
  displayPhoneNumber: string;
  apiVersion: string;
  webhookUrl: string;
  accessTokenEncrypted: string | null;
  appSecretEncrypted: string | null;
  webhookVerifyTokenEncrypted: string | null;
  connectionStatus: WhatsAppConnectionStatus;
  lastHealthCheckAt: string | null;
  lastError: string | null;
  updatedBy: string | null;
  updatedAt: string;
}

interface ResolvedMetaCredentials {
  wabaId: string;
  phoneNumberId: string;
  displayPhoneNumber: string;
  apiVersion: string;
  accessToken: string;
  appSecret: string;
  webhookVerifyToken: string;
  source: 'environment' | 'server_encrypted_store' | 'unconfigured';
}

interface OptInLedgerEntry {
  id: string;
  contactId: string;
  phoneE164: string;
  consentAction: 'opted_in' | 'opted_out';
  channelSource: string;
  proofReference: string | null;
  recordedBy: string | null;
  createdAt: string;
}

interface AssignmentRecord {
  id: string;
  conversationId: string;
  fromAgentId: string | null;
  toAgentId: string | null;
  assignedBy: string;
  reason: string | null;
  createdAt: string;
}

interface PersistedWhatsAppState {
  integration: StoredIntegrationConfig;
  agents: WhatsAppAgentRecord[];
  tags: WhatsAppTagRecord[];
  contacts: WhatsAppContactRecord[];
  conversations: WhatsAppConversationRecord[];
  messages: WhatsAppMessageRecord[];
  messageStatuses: WhatsAppMessageStatusRecord[];
  templates: WhatsAppTemplateRecord[];
  segments: WhatsAppSegmentRecord[];
  campaigns: WhatsAppCampaignRecord[];
  campaignRecipients: WhatsAppCampaignRecipientRecord[];
  assignments: AssignmentRecord[];
  tasks: WhatsAppTaskRecord[];
  automations: WhatsAppAutomationRecord[];
  automationLogs: WhatsAppAutomationLogRecord[];
  optIns: OptInLedgerEntry[];
  suppressionList: WhatsAppSuppressionRecord[];
  auditLogs: WhatsAppAuditLogRecord[];
}

export interface WhatsAppRealtimeEvent {
  type:
    | 'message_inbound'
    | 'message_outbound'
    | 'message_status'
    | 'conversation_updated'
    | 'campaign_updated'
    | 'task_updated'
    | 'automation_executed';
  timestamp: string;
  payload: Record<string, unknown>;
}

type SseListener = (event: WhatsAppRealtimeEvent) => void;

type MetaApiTransport = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string }
) => Promise<{ ok: boolean; status: number; json: () => Promise<any> }>;

function uuid(): string {
  return crypto.randomUUID();
}

export function normalizePhoneE164(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits.slice(0, 15);
}

function deriveEncryptionKey(): Buffer {
  const envKey = String(
    process.env.WHATSAPP_CREDENTIALS_ENCRYPTION_KEY ||
      process.env.RBAC_SESSION_SECRET ||
      process.env.ADMIN_API_PASSCODE ||
      'javed-electronics-wa-crm-server-key-v1'
  ).trim();
  return crypto.createHash('sha256').update(envKey).digest();
}

function encryptSecret(plaintext: string): string {
  const key = deriveEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

function decryptSecret(encoded: string | null): string {
  if (!encoded) return '';
  try {
    const parts = encoded.split(':');
    if (parts.length !== 3) return '';
    const [ivHex, tagHex, dataHex] = parts;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      deriveEncryptionKey(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const dec = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return dec.toString('utf8');
  } catch {
    return '';
  }
}

function maskToken(token: string): string | null {
  if (!token) return null;
  if (token.length <= 10) return '••••••••';
  return `${token.slice(0, 6)}••••••${token.slice(-4)}`;
}

function timingSafeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function buildDefaultSystemSegments(): WhatsAppSegmentRecord[] {
  const now = new Date().toISOString();
  const defs: Array<{
    key: string;
    name: string;
    description: string;
    filterRules: WhatsAppSegmentFilterRules;
  }> = [
    {
      key: 'new_customers',
      name: 'New Customers',
      description: 'First-time buyers or newly registered contacts with 0–1 orders.',
      filterRules: { customerCategories: ['new', 'lead'] },
    },
    {
      key: 'returning_customers',
      name: 'Returning Customers',
      description: 'Repeat shoppers with 2 or more completed orders.',
      filterRules: { minOrders: 2 },
    },
    {
      key: 'vip_customers',
      name: 'VIP Customers',
      description: 'VIP category buyers or ₹50,000+ lifetime spend.',
      filterRules: { customerCategories: ['vip'] },
    },
    {
      key: 'high_value_customers',
      name: 'High-Value Customers',
      description: 'Customers with ₹25,000+ total purchase value.',
      filterRules: { minPurchaseValue: 25000 },
    },
    {
      key: 'inactive_customers',
      name: 'Inactive Customers',
      description: 'Contacts classified as inactive or no recent activity.',
      filterRules: { customerCategories: ['inactive'] },
    },
    {
      key: 'pending_orders',
      name: 'Customers with Pending Orders',
      description: 'Contacts currently having open/pending fulfillment orders.',
      filterRules: { hasPendingOrders: true },
    },
    {
      key: 'cancelled_orders',
      name: 'Customers with Cancelled Orders',
      description: 'Contacts who have at least one cancelled order.',
      filterRules: { hasCancelledOrders: true },
    },
    {
      key: 'delivered_orders',
      name: 'Customers with Delivered Orders',
      description: 'Contacts with completed & delivered orders.',
      filterRules: { hasDeliveredOrders: true },
    },
    {
      key: 'abandoned_carts',
      name: 'Customers with Abandoned Carts',
      description: 'Shoppers with items waiting in cart without completed checkout.',
      filterRules: { hasAbandonedCart: true },
    },
    {
      key: 'no_purchase_30d',
      name: 'No Purchase in 30 Days',
      description: 'Customers who have not placed an order in the last 30 days.',
      filterRules: { inactiveDays: 30 },
    },
    {
      key: 'no_purchase_60d',
      name: 'No Purchase in 60 Days',
      description: 'Customers who have not placed an order in the last 60 days.',
      filterRules: { inactiveDays: 60 },
    },
    {
      key: 'no_purchase_90d',
      name: 'No Purchase in 90 Days',
      description: 'Customers who have not placed an order in the last 90 days.',
      filterRules: { inactiveDays: 90 },
    },
  ];

  return defs.map((d) => ({
    id: `seg-${d.key}`,
    name: d.name,
    description: d.description,
    isSystem: true,
    systemKey: d.key,
    filterRules: d.filterRules,
    createdBy: 'system',
    createdAt: now,
    updatedAt: now,
  }));
}

function buildDefaultTags(): WhatsAppTagRecord[] {
  return [
    { id: 'tag-vip', name: 'VIP Buyer', color: 'amber', description: 'High-priority retail/B2B buyer' },
    { id: 'tag-order-help', name: 'Order Support', color: 'blue', description: 'Active order tracking or issue' },
    { id: 'tag-warranty', name: 'Warranty / Repair', color: 'indigo', description: 'Post-sale service request' },
    { id: 'tag-hot-lead', name: 'Purchase Interest', color: 'emerald', description: 'Ready to buy electronics' },
    { id: 'tag-complaint', name: 'Escalated Complaint', color: 'rose', description: 'Requires urgent manager follow-up' },
  ];
}

function buildFreshState(): PersistedWhatsAppState {
  const now = new Date().toISOString();
  const appUrl = String(process.env.APP_URL || '').trim().replace(/\/$/, '');
  return {
    integration: {
      id: uuid(),
      businessAccountName: 'Javed Electronics',
      wabaId: '',
      phoneNumberId: '',
      displayPhoneNumber: '',
      apiVersion: String(process.env.WHATSAPP_API_VERSION || 'v21.0').trim() || 'v21.0',
      webhookUrl: appUrl ? `${appUrl}/api/whatsapp/webhook` : '/api/whatsapp/webhook',
      accessTokenEncrypted: null,
      appSecretEncrypted: null,
      webhookVerifyTokenEncrypted: null,
      connectionStatus: 'not_connected',
      lastHealthCheckAt: null,
      lastError: null,
      updatedBy: null,
      updatedAt: now,
    },
    agents: [],
    tags: buildDefaultTags(),
    contacts: [],
    conversations: [],
    messages: [],
    messageStatuses: [],
    templates: [],
    segments: buildDefaultSystemSegments(),
    campaigns: [],
    campaignRecipients: [],
    assignments: [],
    tasks: [],
    automations: [],
    automationLogs: [],
    optIns: [],
    suppressionList: [],
    auditLogs: [],
  };
}

class WhatsAppCrmEngine {
  private state: PersistedWhatsAppState;
  private listeners = new Set<SseListener>();
  private testTransport: MetaApiTransport | null = null;

  constructor() {
    this.state = this.loadState();
  }

  private isIsolatedTestMode(): boolean {
    return process.env.WHATSAPP_TEST_ISOLATED === '1' || process.env.RBAC_TEST_MODE === '1';
  }

  /**
   * Test-only Graph API transport hook (strictly disabled outside isolated test mode).
   */
  public _setMetaTransportForTests(transport: MetaApiTransport | null): void {
    if (!this.isIsolatedTestMode()) return;
    this.testTransport = transport;
  }

  private loadState(): PersistedWhatsAppState {
    if (!this.isIsolatedTestMode()) {
      try {
        if (fs.existsSync(STATE_FILE)) {
          const raw = fs.readFileSync(STATE_FILE, 'utf-8');
          const parsed = JSON.parse(raw) as Partial<PersistedWhatsAppState>;
          const fresh = buildFreshState();
          return {
            ...fresh,
            ...parsed,
            integration: { ...fresh.integration, ...(parsed.integration || {}) },
            segments:
              Array.isArray(parsed.segments) && parsed.segments.length > 0
                ? parsed.segments
                : fresh.segments,
            tags: Array.isArray(parsed.tags) && parsed.tags.length > 0 ? parsed.tags : fresh.tags,
          };
        }
      } catch (err) {
        console.warn('Could not read whatsapp_crm_state.json, initializing fresh CRM store:', err);
      }
    }
    return buildFreshState();
  }

  private persistState(): void {
    if (this.isIsolatedTestMode()) return;
    try {
      const dir = path.dirname(STATE_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(STATE_FILE, JSON.stringify(this.state, null, 2), 'utf-8');
    } catch (err) {
      console.warn('Could not persist whatsapp_crm_state.json:', err);
    }
  }

  // =========================================================================
  // REAL-TIME SSE BROADCASTING
  // =========================================================================

  public subscribeEvents(listener: SseListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitEvent(type: WhatsAppRealtimeEvent['type'], payload: Record<string, unknown>): void {
    const evt: WhatsAppRealtimeEvent = {
      type,
      timestamp: new Date().toISOString(),
      payload,
    };
    for (const listener of this.listeners) {
      try {
        listener(evt);
      } catch {
        // Ignore broken client stream
      }
    }
  }

  // =========================================================================
  // APPEND-ONLY AUDIT LOGGING + SUPABASE WRITE-THROUGH
  // =========================================================================

  public appendAudit(entry: {
    actor: WhatsAppActor;
    action: string;
    resourceType: string;
    resourceId?: string | null;
    metadata?: Record<string, unknown>;
  }): WhatsAppAuditLogRecord {
    const cleanMeta: Record<string, unknown> = {};
    const blocked = /token|secret|password|authorization/i;
    for (const [k, v] of Object.entries(entry.metadata || {})) {
      if (blocked.test(k)) continue;
      cleanMeta[k] = v;
    }

    const record: WhatsAppAuditLogRecord = {
      id: uuid(),
      actorId: entry.actor.id,
      actorName: entry.actor.name,
      actorRole: entry.actor.role,
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId || null,
      ipAddress: entry.actor.ipAddress || null,
      metadata: cleanMeta,
      createdAt: new Date().toISOString(),
    };
    this.state.auditLogs.unshift(record);
    if (this.state.auditLogs.length > 3000) this.state.auditLogs.length = 3000;

    const client = getServerSupabaseAdmin();
    if (client) {
      void client.from('whatsapp_audit_logs').insert({
        id: record.id,
        actor_id: record.actorId,
        actor_name: record.actorName,
        actor_role: record.actorRole,
        action: record.action,
        resource_type: record.resourceType,
        resource_id: record.resourceId,
        ip_address: record.ipAddress,
        metadata: record.metadata,
        created_at: record.createdAt,
      });
    }
    return record;
  }

  public getAuditLogs(limit = 150): WhatsAppAuditLogRecord[] {
    return this.state.auditLogs.slice(0, Math.min(500, Math.max(1, limit)));
  }

  // =========================================================================
  // META CLOUD API CREDENTIALS & INTEGRATION CONFIGURATION
  // =========================================================================

  private resolveMetaCredentials(): ResolvedMetaCredentials {
    const envWaba = String(process.env.WHATSAPP_WABA_ID || '').trim();
    const envPhone = String(process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
    const envDisplay = String(process.env.WHATSAPP_DISPLAY_PHONE_NUMBER || '').trim();
    const envToken = String(process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
    const envSecret = String(process.env.WHATSAPP_APP_SECRET || '').trim();
    const envVerify = String(process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '').trim();
    const envVersion = String(process.env.WHATSAPP_API_VERSION || '').trim();

    const stored = this.state.integration;
    const storedToken = decryptSecret(stored.accessTokenEncrypted);
    const storedSecret = decryptSecret(stored.appSecretEncrypted);
    const storedVerify = decryptSecret(stored.webhookVerifyTokenEncrypted);

    const hasEnvCore = Boolean(envPhone && envToken);
    const hasStoredCore = Boolean(stored.phoneNumberId && storedToken);

    const source: ResolvedMetaCredentials['source'] = hasEnvCore
      ? 'environment'
      : hasStoredCore
        ? 'server_encrypted_store'
        : 'unconfigured';

    return {
      wabaId: envWaba || stored.wabaId || '',
      phoneNumberId: envPhone || stored.phoneNumberId || '',
      displayPhoneNumber: envDisplay || stored.displayPhoneNumber || '',
      apiVersion: envVersion || stored.apiVersion || 'v21.0',
      accessToken: envToken || storedToken || '',
      appSecret: envSecret || storedSecret || '',
      webhookVerifyToken: envVerify || storedVerify || '',
      source,
    };
  }

  public getPublicIntegrationView(originHint?: string): WhatsAppIntegrationPublicView {
    const creds = this.resolveMetaCredentials();
    const stored = this.state.integration;
    const configured = Boolean(creds.phoneNumberId && creds.accessToken);
    const effectiveStatus: WhatsAppConnectionStatus = !configured
      ? 'not_connected'
      : stored.connectionStatus === 'error'
        ? 'error'
        : stored.connectionStatus === 'connected'
          ? 'connected'
          : 'not_connected';

    const cleanOrigin = (originHint || String(process.env.APP_URL || '').trim()).replace(/\/$/, '');
    const webhookUrl =
      stored.webhookUrl && stored.webhookUrl.startsWith('http')
        ? stored.webhookUrl
        : cleanOrigin
          ? `${cleanOrigin}/api/whatsapp/webhook`
          : '/api/whatsapp/webhook';

    return {
      id: stored.id,
      businessAccountName: stored.businessAccountName || 'Javed Electronics',
      wabaId: creds.wabaId,
      phoneNumberId: creds.phoneNumberId,
      displayPhoneNumber: creds.displayPhoneNumber,
      apiVersion: creds.apiVersion,
      webhookUrl,
      hasAccessToken: Boolean(creds.accessToken),
      accessTokenMasked: maskToken(creds.accessToken),
      hasAppSecret: Boolean(creds.appSecret),
      hasWebhookVerifyToken: Boolean(creds.webhookVerifyToken),
      credentialSource: creds.source,
      connectionStatus: effectiveStatus,
      lastHealthCheckAt: stored.lastHealthCheckAt,
      lastError: configured
        ? stored.lastError
        : 'Meta WhatsApp Business Cloud API credentials are not configured yet.',
      updatedAt: stored.updatedAt,
    };
  }

  public updateIntegrationSettings(
    input: {
      businessAccountName?: string;
      wabaId?: string;
      phoneNumberId?: string;
      displayPhoneNumber?: string;
      apiVersion?: string;
      webhookUrl?: string;
      accessToken?: string;
      appSecret?: string;
      webhookVerifyToken?: string;
      clearStoredSecrets?: boolean;
    },
    actor: WhatsAppActor
  ): WhatsAppIntegrationPublicView {
    const stored = this.state.integration;
    const nowIso = new Date().toISOString();

    if (input.businessAccountName !== undefined) {
      stored.businessAccountName = String(input.businessAccountName).trim().slice(0, 160) || 'Javed Electronics';
    }
    if (input.wabaId !== undefined) stored.wabaId = String(input.wabaId).trim().slice(0, 80);
    if (input.phoneNumberId !== undefined) {
      stored.phoneNumberId = String(input.phoneNumberId).trim().slice(0, 80);
    }
    if (input.displayPhoneNumber !== undefined) {
      stored.displayPhoneNumber = String(input.displayPhoneNumber).trim().slice(0, 32);
    }
    if (input.apiVersion !== undefined) {
      const cleanVer = String(input.apiVersion).trim();
      if (/^v\d+\.\d+$/.test(cleanVer)) stored.apiVersion = cleanVer;
    }
    if (input.webhookUrl !== undefined) {
      const cleanUrl = String(input.webhookUrl).trim();
      if (!cleanUrl || cleanUrl.startsWith('https://') || cleanUrl.startsWith('/')) {
        stored.webhookUrl = cleanUrl.slice(0, 300);
      }
    }

    if (input.clearStoredSecrets) {
      stored.accessTokenEncrypted = null;
      stored.appSecretEncrypted = null;
      stored.webhookVerifyTokenEncrypted = null;
      stored.connectionStatus = 'not_connected';
      stored.lastError = 'Stored credentials cleared.';
    } else {
      if (input.accessToken && input.accessToken.trim().length > 0) {
        stored.accessTokenEncrypted = encryptSecret(input.accessToken.trim());
      }
      if (input.appSecret && input.appSecret.trim().length > 0) {
        stored.appSecretEncrypted = encryptSecret(input.appSecret.trim());
      }
      if (input.webhookVerifyToken && input.webhookVerifyToken.trim().length > 0) {
        stored.webhookVerifyTokenEncrypted = encryptSecret(input.webhookVerifyToken.trim());
      }
    }

    stored.updatedBy = actor.id;
    stored.updatedAt = nowIso;

    const creds = this.resolveMetaCredentials();
    if (!creds.phoneNumberId || !creds.accessToken) {
      stored.connectionStatus = 'not_connected';
    }

    this.appendAudit({
      actor,
      action: 'whatsapp.integration_updated',
      resourceType: 'whatsapp_integration',
      resourceId: stored.id,
      metadata: {
        wabaIdSet: Boolean(creds.wabaId),
        phoneNumberIdSet: Boolean(creds.phoneNumberId),
        apiVersion: creds.apiVersion,
        clearedSecrets: Boolean(input.clearStoredSecrets),
      },
    });
    this.persistState();

    const client = getServerSupabaseAdmin();
    if (client) {
      void client.from('whatsapp_integrations').upsert(
        {
          id: stored.id,
          business_account_name: stored.businessAccountName,
          waba_id: stored.wabaId || null,
          phone_number_id: stored.phoneNumberId || null,
          display_phone_number: stored.displayPhoneNumber || null,
          api_version: stored.apiVersion,
          access_token_encrypted: stored.accessTokenEncrypted,
          app_secret_encrypted: stored.appSecretEncrypted,
          webhook_verify_token_hash: stored.webhookVerifyTokenEncrypted,
          webhook_url: stored.webhookUrl,
          connection_status: stored.connectionStatus,
          last_health_check_at: stored.lastHealthCheckAt,
          last_error: stored.lastError,
          updated_by: actor.id,
          updated_at: nowIso,
        },
        { onConflict: 'id' }
      );
    }

    return this.getPublicIntegrationView();
  }

  private async metaGraphFetch(
    pathSuffix: string,
    options: { method?: string; body?: unknown } = {}
  ): Promise<
    | { ok: true; data: any }
    | { ok: false; status: number; error: string; errorCode?: string }
  > {
    const creds = this.resolveMetaCredentials();
    if (!creds.accessToken || !creds.phoneNumberId) {
      this.state.integration.connectionStatus = 'not_connected';
      this.state.integration.lastError =
        'WhatsApp Cloud API is Not Connected. Configure Phone Number ID and Permanent Access Token in backend settings or environment variables.';
      this.persistState();
      return {
        ok: false,
        status: 503,
        errorCode: 'WHATSAPP_NOT_CONNECTED',
        error: this.state.integration.lastError,
      };
    }

    const cleanSuffix = pathSuffix.startsWith('/') ? pathSuffix : `/${pathSuffix}`;
    const url = `https://graph.facebook.com/${creds.apiVersion}${cleanSuffix}`;
    const init = {
      method: options.method || 'GET',
      headers: {
        Authorization: `Bearer ${creds.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    };

    try {
      const res = this.testTransport
        ? await this.testTransport(url, init)
        : await fetch(url, init);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const metaErr = data?.error;
        const errMsg =
          metaErr?.message ||
          metaErr?.error_user_msg ||
          `Meta Graph API request failed (HTTP ${res.status})`;
        const errCode = metaErr?.code ? String(metaErr.code) : `HTTP_${res.status}`;
        return { ok: false, status: res.status >= 400 ? res.status : 502, error: errMsg, errorCode: errCode };
      }
      return { ok: true, data };
    } catch (err) {
      return {
        ok: false,
        status: 502,
        errorCode: 'NETWORK_ERROR',
        error: err instanceof Error ? err.message : 'Unable to reach Meta WhatsApp Cloud API.',
      };
    }
  }

  public async testMetaConnection(actor: WhatsAppActor): Promise<{
    ok: boolean;
    integration: WhatsAppIntegrationPublicView;
    details?: Record<string, unknown>;
    error?: string;
  }> {
    const creds = this.resolveMetaCredentials();
    const nowIso = new Date().toISOString();
    this.state.integration.lastHealthCheckAt = nowIso;

    if (!creds.phoneNumberId || !creds.accessToken) {
      this.state.integration.connectionStatus = 'not_connected';
      this.state.integration.lastError =
        'Not Connected: Meta Phone Number ID and Permanent Access Token are required.';
      this.persistState();
      return {
        ok: false,
        integration: this.getPublicIntegrationView(),
        error: this.state.integration.lastError,
      };
    }

    const res = await this.metaGraphFetch(
      `/${encodeURIComponent(creds.phoneNumberId)}?fields=id,display_phone_number,verified_name,quality_rating`
    );
    if (!res.ok) {
      this.state.integration.connectionStatus = 'error';
      this.state.integration.lastError = res.error;
      this.persistState();
      this.appendAudit({
        actor,
        action: 'whatsapp.connection_test_failed',
        resourceType: 'whatsapp_integration',
        resourceId: this.state.integration.id,
        metadata: { errorCode: res.errorCode, error: res.error },
      });
      return {
        ok: false,
        integration: this.getPublicIntegrationView(),
        error: res.error,
      };
    }

    this.state.integration.connectionStatus = 'connected';
    this.state.integration.lastError = null;
    if (res.data?.display_phone_number) {
      this.state.integration.displayPhoneNumber = String(res.data.display_phone_number);
    }
    if (res.data?.verified_name) {
      this.state.integration.businessAccountName = String(res.data.verified_name);
    }
    this.persistState();

    this.appendAudit({
      actor,
      action: 'whatsapp.connection_test_passed',
      resourceType: 'whatsapp_integration',
      resourceId: this.state.integration.id,
      metadata: {
        displayPhoneNumber: res.data?.display_phone_number || null,
        verifiedName: res.data?.verified_name || null,
        qualityRating: res.data?.quality_rating || null,
      },
    });

    return {
      ok: true,
      integration: this.getPublicIntegrationView(),
      details: {
        id: res.data?.id,
        displayPhoneNumber: res.data?.display_phone_number,
        verifiedName: res.data?.verified_name,
        qualityRating: res.data?.quality_rating,
      },
    };
  }

  /**
   * SSRF-safe authenticated Meta media proxy helper.
   * Only fetches media metadata from graph.facebook.com and validates binary host against ALLOWED_META_HOSTS.
   */
  public async fetchMediaStream(mediaId: string): Promise<
    | { ok: true; contentType: string; buffer: Buffer; filename?: string }
    | { ok: false; status: number; error: string }
  > {
    if (!/^[a-zA-Z0-9_-]{4,120}$/.test(mediaId)) {
      return { ok: false, status: 400, error: 'Invalid Meta media ID format.' };
    }
    const creds = this.resolveMetaCredentials();
    const metaInfo = await this.metaGraphFetch(`/${encodeURIComponent(mediaId)}`);
    if (!metaInfo.ok) {
      return { ok: false, status: metaInfo.status, error: metaInfo.error };
    }
    const mediaUrl = String(metaInfo.data?.url || '');
    if (!mediaUrl) {
      return { ok: false, status: 404, error: 'Meta did not return a downloadable media URL.' };
    }
    let parsed: URL;
    try {
      parsed = new URL(mediaUrl);
    } catch {
      return { ok: false, status: 502, error: 'Invalid media URL returned by Meta.' };
    }
    if (parsed.protocol !== 'https:' || !ALLOWED_META_HOSTS.has(parsed.hostname)) {
      return { ok: false, status: 403, error: 'Blocked media host outside Meta WhatsApp CDN allowlist.' };
    }
    try {
      const binRes = await fetch(parsed.toString(), {
        headers: { Authorization: `Bearer ${creds.accessToken}` },
      });
      if (!binRes.ok) {
        return { ok: false, status: binRes.status, error: 'Failed to download media from Meta.' };
      }
      const arr = await binRes.arrayBuffer();
      return {
        ok: true,
        contentType: binRes.headers.get('content-type') || metaInfo.data?.mime_type || 'application/octet-stream',
        buffer: Buffer.from(arr),
      };
    } catch (err) {
      return {
        ok: false,
        status: 502,
        error: err instanceof Error ? err.message : 'Media download error.',
      };
    }
  }

  // =========================================================================
  // META WEBHOOK VERIFICATION (GET) & CRYPTOGRAPHIC SIGNATURE CHECK (POST)
  // =========================================================================

  public verifyWebhookSubscription(params: {
    mode?: string;
    token?: string;
    challenge?: string;
  }): { ok: true; challenge: string } | { ok: false; status: number; error: string } {
    const creds = this.resolveMetaCredentials();
    if (!creds.webhookVerifyToken) {
      return {
        ok: false,
        status: 503,
        error: 'Webhook verify token is not configured on the server.',
      };
    }
    if (params.mode !== 'subscribe' || !params.token || !params.challenge) {
      return { ok: false, status: 400, error: 'Missing required hub.mode, hub.verify_token, or hub.challenge.' };
    }
    if (!timingSafeEquals(params.token, creds.webhookVerifyToken)) {
      return { ok: false, status: 403, error: 'Webhook verification token mismatch.' };
    }
    return { ok: true, challenge: params.challenge };
  }

  public verifyWebhookSignature(
    rawBody: Buffer | undefined,
    signatureHeader: string | undefined
  ): { ok: true } | { ok: false; status: number; error: string } {
    const creds = this.resolveMetaCredentials();
    if (!creds.appSecret) {
      return {
        ok: false,
        status: 503,
        error: 'WhatsApp App Secret is not configured on the server; webhook rejected.',
      };
    }
    if (!rawBody || !signatureHeader || !signatureHeader.startsWith('sha256=')) {
      return {
        ok: false,
        status: 401,
        error: 'Missing or malformed X-Hub-Signature-256 webhook signature header.',
      };
    }
    const providedHex = signatureHeader.slice(7).trim().toLowerCase();
    const expectedHex = crypto
      .createHmac('sha256', creds.appSecret)
      .update(rawBody)
      .digest('hex')
      .toLowerCase();
    if (!timingSafeEquals(providedHex, expectedHex)) {
      return {
        ok: false,
        status: 401,
        error: 'Invalid X-Hub-Signature-256 HMAC signature.',
      };
    }
    return { ok: true };
  }

  public async processWebhookPayload(payload: any): Promise<{
    processedMessages: number;
    duplicateMessagesSkipped: number;
    processedStatuses: number;
    suppressionsRecorded: number;
  }> {
    let processedMessages = 0;
    let duplicateMessagesSkipped = 0;
    let processedStatuses = 0;
    let suppressionsRecorded = 0;

    if (!payload || payload.object !== 'whatsapp_business_account' || !Array.isArray(payload.entry)) {
      return { processedMessages, duplicateMessagesSkipped, processedStatuses, suppressionsRecorded };
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    for (const entry of payload.entry) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const change of changes) {
        const value = change?.value || {};

        // 1. Process incoming messages
        const contactsMap = new Map<string, string>();
        if (Array.isArray(value.contacts)) {
          for (const c of value.contacts) {
            const norm = normalizePhoneE164(c?.wa_id || '');
            if (norm && c?.profile?.name) contactsMap.set(norm, String(c.profile.name));
          }
        }

        const incomingMessages = Array.isArray(value.messages) ? value.messages : [];
        for (const msg of incomingMessages) {
          const metaMessageId = String(msg?.id || '').trim();
          if (
            metaMessageId &&
            this.state.messages.some((m) => m.metaMessageId === metaMessageId)
          ) {
            duplicateMessagesSkipped += 1;
            continue;
          }

          const phoneE164 = normalizePhoneE164(msg?.from || '');
          if (!phoneE164) continue;

          const profileName = contactsMap.get(phoneE164) || `WhatsApp ${phoneE164.slice(-4)}`;
          const contact = this.upsertContactInternal({
            phone: phoneE164,
            name: profileName,
            source: 'inbound_whatsapp',
          });
          contact.lastInteractionAt = nowIso;
          contact.updatedAt = nowIso;

          // Extract content & media metadata
          const rawType = String(msg?.type || 'text').toLowerCase();
          let messageType: WhatsAppMessageRecord['messageType'] = 'text';
          let body = '';
          let mediaId: string | null = null;
          let mediaMimeType: string | null = null;
          let mediaFilename: string | null = null;
          let mediaCaption: string | null = null;

          if (rawType === 'text') {
            messageType = 'text';
            body = String(msg?.text?.body || '');
          } else if (rawType === 'image' || rawType === 'video' || rawType === 'document' || rawType === 'audio') {
            messageType = rawType;
            const mediaObj = msg?.[rawType] || {};
            mediaId = mediaObj.id ? String(mediaObj.id) : null;
            mediaMimeType = mediaObj.mime_type ? String(mediaObj.mime_type) : null;
            mediaFilename = mediaObj.filename ? String(mediaObj.filename) : null;
            mediaCaption = mediaObj.caption ? String(mediaObj.caption) : null;
            body = mediaCaption || mediaFilename || `[${rawType.toUpperCase()} attachment]`;
          } else if (rawType === 'interactive') {
            messageType = 'interactive';
            body =
              String(
                msg?.interactive?.button_reply?.title ||
                  msg?.interactive?.list_reply?.title ||
                  '[Interactive reply]'
              );
          } else if (rawType === 'button') {
            messageType = 'interactive';
            body = String(msg?.button?.text || '[Quick reply]');
          } else {
            body = `[${rawType} message]`;
          }

          // Open or update conversation + refresh 24-hour customer service window
          const conv = this.getOrCreateConversation(contact);
          conv.status = conv.status === 'closed' || conv.status === 'resolved' ? 'open' : 'pending_reply';
          conv.unreadCount += 1;
          conv.lastMessagePreview = body.slice(0, 140);
          conv.lastMessageDirection = 'inbound';
          conv.lastMessageAt = nowIso;
          conv.lastInboundAt = nowIso;
          conv.customerServiceWindowExpiresAt = new Date(nowMs + WINDOW_24H_MS).toISOString();
          conv.updatedAt = nowIso;

          const storedMsg: WhatsAppMessageRecord = {
            id: uuid(),
            conversationId: conv.id,
            contactId: contact.id,
            metaMessageId: metaMessageId || null,
            idempotencyKey: metaMessageId ? `webhook:${metaMessageId}` : null,
            direction: 'inbound',
            messageType,
            body,
            mediaId,
            mediaMimeType,
            mediaFilename,
            mediaCaption,
            templateName: null,
            templateLanguage: null,
            templateVariables: null,
            senderAgentId: null,
            senderName: contact.name,
            status: 'received',
            errorCode: null,
            errorMessage: null,
            isAiAssisted: false,
            campaignId: null,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          this.state.messages.push(storedMsg);
          processedMessages += 1;

          // Automatic STOP / UNSUBSCRIBE suppression detection
          const normalizedBody = body.trim().toLowerCase();
          if (STOP_KEYWORDS.has(normalizedBody)) {
            this.addToSuppressionListInternal({
              phoneE164,
              contactId: contact.id,
              reason: 'customer_stop_request',
              triggerKeyword: normalizedBody,
              source: 'inbound_whatsapp',
              actorId: 'meta-webhook',
            });
            suppressionsRecorded += 1;
          }

          this.emitEvent('message_inbound', {
            conversationId: conv.id,
            contactId: contact.id,
            message: storedMsg,
          });

          // Trigger matching inbound_message automations
          await this.triggerAutomationEvent({
            triggerEvent: 'inbound_message',
            contactId: contact.id,
            conversationId: conv.id,
            context: {
              messageText: body,
              customerCategory: contact.customerCategory,
              consentStatus: contact.consentStatus,
            },
          });
        }

        // 2. Process delivery / read / failed status webhooks
        const statuses = Array.isArray(value.statuses) ? value.statuses : [];
        for (const st of statuses) {
          const metaMessageId = String(st?.id || '').trim();
          const rawStatus = String(st?.status || '').toLowerCase();
          if (
            !metaMessageId ||
            !['sent', 'delivered', 'read', 'failed'].includes(rawStatus)
          ) {
            continue;
          }
          const typedStatus = rawStatus as 'sent' | 'delivered' | 'read' | 'failed';
          const errObj = Array.isArray(st?.errors) && st.errors.length > 0 ? st.errors[0] : null;
          const errCode = errObj?.code ? String(errObj.code) : null;
          const errTitle = errObj?.title || errObj?.message || null;

          const targetMsg = this.state.messages.find((m) => m.metaMessageId === metaMessageId) || null;
          if (targetMsg) {
            // Monotonic status progression (don't downgrade read -> delivered)
            const rank: Record<string, number> = {
              queued: 0,
              sent: 1,
              delivered: 2,
              read: 3,
              failed: 4,
            };
            if ((rank[typedStatus] ?? 0) >= (rank[targetMsg.status] ?? 0)) {
              targetMsg.status = typedStatus;
              if (errCode) targetMsg.errorCode = errCode;
              if (errTitle) targetMsg.errorMessage = String(errTitle);
              targetMsg.updatedAt = nowIso;
            }
          }

          // Update campaign recipient counters if this message belongs to a campaign
          const rec = this.state.campaignRecipients.find((r) => r.metaMessageId === metaMessageId);
          if (rec) {
            const camp = this.state.campaigns.find((c) => c.id === rec.campaignId);
            const prevStatus = rec.status;
            if (typedStatus === 'delivered' && prevStatus !== 'delivered' && prevStatus !== 'read') {
              rec.status = 'delivered';
              rec.deliveredAt = nowIso;
              if (camp) camp.deliveredCount += 1;
            } else if (typedStatus === 'read' && prevStatus !== 'read') {
              if (prevStatus !== 'delivered' && camp) camp.deliveredCount += 1;
              rec.status = 'read';
              rec.deliveredAt = rec.deliveredAt || nowIso;
              rec.readAt = nowIso;
              if (camp) camp.readCount += 1;
            } else if (typedStatus === 'failed' && prevStatus !== 'failed') {
              rec.status = 'failed';
              rec.errorMessage = errTitle ? String(errTitle) : 'Delivery failed via Meta webhook';
              if (camp) camp.failedCount += 1;
            }
            rec.updatedAt = nowIso;
          }

          const statusLog: WhatsAppMessageStatusRecord = {
            id: uuid(),
            messageId: targetMsg?.id || null,
            metaMessageId,
            status: typedStatus,
            recipientPhone: st?.recipient_id ? normalizePhoneE164(String(st.recipient_id)) : null,
            errorCode: errCode,
            errorTitle: errTitle ? String(errTitle) : null,
            createdAt: nowIso,
          };
          this.state.messageStatuses.unshift(statusLog);
          if (this.state.messageStatuses.length > 5000) this.state.messageStatuses.length = 5000;
          processedStatuses += 1;

          this.emitEvent('message_status', {
            metaMessageId,
            messageId: targetMsg?.id || null,
            conversationId: targetMsg?.conversationId || null,
            status: typedStatus,
            errorCode: errCode,
            errorTitle: errTitle,
          });
        }
      }
    }

    if (processedMessages > 0 || processedStatuses > 0) {
      this.persistState();
    }

    return { processedMessages, duplicateMessagesSkipped, processedStatuses, suppressionsRecorded };
  }

  // =========================================================================
  // CONTACTS, AUTO-LINKING, DEDUPLICATION, OPT-IN & SUPPRESSION LIST
  // =========================================================================

  public isPhoneSuppressed(phoneE164: string): boolean {
    const clean = normalizePhoneE164(phoneE164);
    return this.state.suppressionList.some((s) => s.phoneE164 === clean);
  }

  private addToSuppressionListInternal(params: {
    phoneE164: string;
    contactId?: string | null;
    reason: string;
    triggerKeyword?: string | null;
    source: string;
    actorId: string;
  }): WhatsAppSuppressionRecord {
    const clean = normalizePhoneE164(params.phoneE164);
    const existing = this.state.suppressionList.find((s) => s.phoneE164 === clean);
    const nowIso = new Date().toISOString();

    const contact =
      this.state.contacts.find((c) => c.phoneE164 === clean) ||
      (params.contactId ? this.state.contacts.find((c) => c.id === params.contactId) : undefined);

    if (contact) {
      contact.consentStatus = 'suppressed';
      contact.updatedAt = nowIso;
      this.state.optIns.unshift({
        id: uuid(),
        contactId: contact.id,
        phoneE164: clean,
        consentAction: 'opted_out',
        channelSource: params.source,
        proofReference: params.triggerKeyword || params.reason,
        recordedBy: params.actorId,
        createdAt: nowIso,
      });
    }

    if (existing) return existing;

    const record: WhatsAppSuppressionRecord = {
      id: uuid(),
      phoneE164: clean,
      contactId: contact?.id || params.contactId || null,
      reason: params.reason,
      triggerKeyword: params.triggerKeyword || null,
      source: params.source,
      createdBy: params.actorId,
      createdAt: nowIso,
    };
    this.state.suppressionList.unshift(record);
    return record;
  }

  public addSuppression(
    phone: string,
    reason: string,
    actor: WhatsAppActor
  ): { ok: true; record: WhatsAppSuppressionRecord } | { ok: false; status: number; error: string } {
    const clean = normalizePhoneE164(phone);
    if (clean.length < 10) {
      return { ok: false, status: 400, error: 'Valid phone number is required.' };
    }
    const record = this.addToSuppressionListInternal({
      phoneE164: clean,
      reason: reason || 'manual_admin_suppression',
      source: 'admin_manual',
      actorId: actor.id,
    });
    this.appendAudit({
      actor,
      action: 'whatsapp.suppression_added',
      resourceType: 'whatsapp_suppression',
      resourceId: record.id,
      metadata: { phoneE164: clean, reason: record.reason },
    });
    this.persistState();
    return { ok: true, record };
  }

  public removeSuppression(
    phone: string,
    actor: WhatsAppActor
  ): { ok: true } | { ok: false; status: number; error: string } {
    const clean = normalizePhoneE164(phone);
    const idx = this.state.suppressionList.findIndex((s) => s.phoneE164 === clean);
    if (idx === -1) {
      return { ok: false, status: 404, error: 'Phone number not found in suppression list.' };
    }
    const [removed] = this.state.suppressionList.splice(idx, 1);
    const contact = this.state.contacts.find((c) => c.phoneE164 === clean);
    if (contact && contact.consentStatus === 'suppressed') {
      contact.consentStatus = 'unknown';
      contact.updatedAt = new Date().toISOString();
    }
    this.appendAudit({
      actor,
      action: 'whatsapp.suppression_removed',
      resourceType: 'whatsapp_suppression',
      resourceId: removed.id,
      metadata: { phoneE164: clean },
    });
    this.persistState();
    return { ok: true };
  }

  public getSuppressionList(): WhatsAppSuppressionRecord[] {
    return this.state.suppressionList;
  }

  private computeCustomerCategory(contact: WhatsAppContactRecord): WhatsAppCustomerCategory {
    if (contact.totalPurchaseValue >= 50000 || contact.totalOrders >= 6) return 'vip';
    if (contact.totalPurchaseValue >= 25000) return 'high_value';
    if (contact.lastOrderAt) {
      const daysSince = (Date.now() - Date.parse(contact.lastOrderAt)) / (24 * 60 * 60 * 1000);
      if (daysSince >= 60) return 'inactive';
    }
    if (contact.totalOrders >= 2) return 'returning';
    if (contact.totalOrders === 1) return 'new';
    return 'lead';
  }

  private upsertContactInternal(input: {
    phone: string;
    name?: string;
    email?: string | null;
    customerUserId?: string | null;
    branchId?: string | null;
    source?: WhatsAppContactSource;
    assignedAgentId?: string | null;
    totalOrders?: number;
    totalPurchaseValue?: number;
    lastOrderAt?: string | null;
    pendingOrdersCount?: number;
    cancelledOrdersCount?: number;
    deliveredOrdersCount?: number;
    hasAbandonedCart?: boolean;
    abandonedCartValue?: number;
    consentStatus?: WhatsAppConsentStatus;
    marketingOptInAt?: string | null;
    tags?: string[];
  }): WhatsAppContactRecord {
    const phoneE164 = normalizePhoneE164(input.phone);
    const nowIso = new Date().toISOString();
    let contact = this.state.contacts.find((c) => c.phoneE164 === phoneE164);

    if (!contact) {
      const isSuppressed = this.isPhoneSuppressed(phoneE164);
      contact = {
        id: uuid(),
        phoneE164,
        customerUserId: input.customerUserId || null,
        branchId: input.branchId || null,
        name: String(input.name || `Customer ${phoneE164.slice(-4)}`).trim().slice(0, 160),
        email: input.email ? String(input.email).trim().slice(0, 160) : null,
        source: input.source || 'manual',
        customerCategory: 'lead',
        assignedAgentId: input.assignedAgentId || null,
        totalOrders: Math.max(0, Number(input.totalOrders || 0)),
        totalPurchaseValue: Math.max(0, Number(input.totalPurchaseValue || 0)),
        lastOrderAt: input.lastOrderAt || null,
        lastInteractionAt: null,
        hasAbandonedCart: Boolean(input.hasAbandonedCart),
        abandonedCartValue: Math.max(0, Number(input.abandonedCartValue || 0)),
        pendingOrdersCount: Math.max(0, Number(input.pendingOrdersCount || 0)),
        cancelledOrdersCount: Math.max(0, Number(input.cancelledOrdersCount || 0)),
        deliveredOrdersCount: Math.max(0, Number(input.deliveredOrdersCount || 0)),
        consentStatus: isSuppressed ? 'suppressed' : input.consentStatus || 'unknown',
        marketingOptInAt:
          !isSuppressed && input.consentStatus === 'opted_in'
            ? input.marketingOptInAt || nowIso
            : null,
        tags: Array.isArray(input.tags) ? Array.from(new Set(input.tags)) : [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      contact.customerCategory = this.computeCustomerCategory(contact);
      this.state.contacts.unshift(contact);
    } else {
      // Never create duplicate phone records; merge non-empty authoritative fields
      if (input.name && input.name.trim() && !input.name.startsWith('WhatsApp ')) {
        contact.name = input.name.trim().slice(0, 160);
      }
      if (input.email) contact.email = input.email.trim().slice(0, 160);
      if (input.customerUserId) contact.customerUserId = input.customerUserId;
      if (input.branchId) contact.branchId = input.branchId;
      if (input.assignedAgentId !== undefined) contact.assignedAgentId = input.assignedAgentId;
      if (input.totalOrders !== undefined) contact.totalOrders = Math.max(0, Number(input.totalOrders));
      if (input.totalPurchaseValue !== undefined) {
        contact.totalPurchaseValue = Math.max(0, Number(input.totalPurchaseValue));
      }
      if (input.lastOrderAt !== undefined) contact.lastOrderAt = input.lastOrderAt;
      if (input.pendingOrdersCount !== undefined) {
        contact.pendingOrdersCount = Math.max(0, Number(input.pendingOrdersCount));
      }
      if (input.cancelledOrdersCount !== undefined) {
        contact.cancelledOrdersCount = Math.max(0, Number(input.cancelledOrdersCount));
      }
      if (input.deliveredOrdersCount !== undefined) {
        contact.deliveredOrdersCount = Math.max(0, Number(input.deliveredOrdersCount));
      }
      if (input.hasAbandonedCart !== undefined) contact.hasAbandonedCart = Boolean(input.hasAbandonedCart);
      if (input.abandonedCartValue !== undefined) {
        contact.abandonedCartValue = Math.max(0, Number(input.abandonedCartValue));
      }
      if (input.tags && input.tags.length > 0) {
        contact.tags = Array.from(new Set([...contact.tags, ...input.tags]));
      }
      if (
        input.consentStatus &&
        !this.isPhoneSuppressed(phoneE164) &&
        contact.consentStatus !== 'suppressed'
      ) {
        contact.consentStatus = input.consentStatus;
        if (input.consentStatus === 'opted_in' && !contact.marketingOptInAt) {
          contact.marketingOptInAt = input.marketingOptInAt || nowIso;
        }
      }
      contact.customerCategory = this.computeCustomerCategory(contact);
      contact.updatedAt = nowIso;
    }

    return contact;
  }

  public createOrUpdateContact(
    input: {
      phone: string;
      name: string;
      email?: string;
      customerUserId?: string;
      source?: WhatsAppContactSource;
      assignedAgentId?: string | null;
      consentStatus?: WhatsAppConsentStatus;
      tags?: string[];
    },
    actor: WhatsAppActor
  ): { ok: true; contact: WhatsAppContactRecord; created: boolean } | { ok: false; status: number; error: string } {
    const clean = normalizePhoneE164(input.phone);
    if (clean.length < 10) {
      return { ok: false, status: 400, error: 'Valid WhatsApp mobile number (10–15 digits) is required.' };
    }
    const existed = this.state.contacts.some((c) => c.phoneE164 === clean);
    const contact = this.upsertContactInternal({
      ...input,
      phone: clean,
      source: input.source || 'manual',
    });
    if (input.consentStatus === 'opted_in' && !this.isPhoneSuppressed(clean)) {
      this.state.optIns.unshift({
        id: uuid(),
        contactId: contact.id,
        phoneE164: clean,
        consentAction: 'opted_in',
        channelSource: input.source || 'manual',
        proofReference: `Recorded by ${actor.name}`,
        recordedBy: actor.id,
        createdAt: new Date().toISOString(),
      });
    }
    this.appendAudit({
      actor,
      action: existed ? 'whatsapp.contact_updated' : 'whatsapp.contact_created',
      resourceType: 'whatsapp_contact',
      resourceId: contact.id,
      metadata: { phoneE164: clean, source: contact.source },
    });
    this.persistState();
    return { ok: true, contact, created: !existed };
  }

  public recordContactOptIn(
    contactId: string,
    consentAction: 'opted_in' | 'opted_out',
    channelSource: string,
    proofReference: string | undefined,
    actor: WhatsAppActor
  ): { ok: true; contact: WhatsAppContactRecord } | { ok: false; status: number; error: string } {
    const contact = this.state.contacts.find((c) => c.id === contactId);
    if (!contact) return { ok: false, status: 404, error: 'WhatsApp contact not found.' };
    const nowIso = new Date().toISOString();

    if (consentAction === 'opted_out') {
      this.addToSuppressionListInternal({
        phoneE164: contact.phoneE164,
        contactId: contact.id,
        reason: proofReference || 'explicit_opt_out',
        source: channelSource || 'crm_console',
        actorId: actor.id,
      });
    } else {
      // Remove from suppression list ONLY when an explicit re-opt-in is recorded
      const sIdx = this.state.suppressionList.findIndex((s) => s.phoneE164 === contact.phoneE164);
      if (sIdx !== -1) this.state.suppressionList.splice(sIdx, 1);
      contact.consentStatus = 'opted_in';
      contact.marketingOptInAt = nowIso;
      contact.updatedAt = nowIso;
      this.state.optIns.unshift({
        id: uuid(),
        contactId: contact.id,
        phoneE164: contact.phoneE164,
        consentAction: 'opted_in',
        channelSource: channelSource || 'crm_console',
        proofReference: proofReference || `Verified by ${actor.name}`,
        recordedBy: actor.id,
        createdAt: nowIso,
      });
    }

    this.appendAudit({
      actor,
      action: `whatsapp.consent_${consentAction}`,
      resourceType: 'whatsapp_contact',
      resourceId: contact.id,
      metadata: { phoneE164: contact.phoneE164, channelSource },
    });
    this.persistState();
    return { ok: true, contact };
  }

  /**
   * Auto-links Javed Electronics storefront customers, orders, and abandoned carts
   * by normalized phone number without creating duplicates.
   */
  public syncStorefrontCustomersAndOrders(
    input: {
      customers: Array<{
        id: string;
        name: string;
        email?: string;
        phone: string;
        whatsappNumber?: string;
        optedInMarketing?: boolean;
      }>;
      orders: Array<{
        id: string;
        customerPhone: string;
        customerName?: string;
        customerEmail?: string;
        customerId?: string;
        finalTotal: number;
        orderStatus: string;
        createdAt: string;
      }>;
      abandonedCarts?: Array<{
        customerPhone: string;
        customerName?: string;
        cartTotal: number;
      }>;
    },
    actor: WhatsAppActor
  ): { syncedCount: number; linkedOrdersCount: number; totalContacts: number } {
    const statsByPhone = new Map<
      string,
      {
        totalOrders: number;
        totalValue: number;
        lastOrderAt: string | null;
        pending: number;
        cancelled: number;
        delivered: number;
        customerName?: string;
        customerEmail?: string;
        customerId?: string;
      }
    >();

    for (const o of input.orders || []) {
      const phone = normalizePhoneE164(o.customerPhone);
      if (phone.length < 10) continue;
      const cur = statsByPhone.get(phone) || {
        totalOrders: 0,
        totalValue: 0,
        lastOrderAt: null,
        pending: 0,
        cancelled: 0,
        delivered: 0,
      };
      cur.totalOrders += 1;
      const st = String(o.orderStatus || '').toLowerCase();
      if (st === 'cancelled' || st === 'rto') {
        cur.cancelled += 1;
      } else if (st === 'delivered') {
        cur.delivered += 1;
        cur.totalValue += Math.max(0, Number(o.finalTotal || 0));
      } else {
        cur.pending += 1;
        cur.totalValue += Math.max(0, Number(o.finalTotal || 0));
      }
      if (!cur.lastOrderAt || Date.parse(o.createdAt) > Date.parse(cur.lastOrderAt)) {
        cur.lastOrderAt = o.createdAt;
      }
      if (o.customerName) cur.customerName = o.customerName;
      if (o.customerEmail) cur.customerEmail = o.customerEmail;
      if (o.customerId) cur.customerId = o.customerId;
      statsByPhone.set(phone, cur);
    }

    const abandonedByPhone = new Map<string, { name?: string; total: number }>();
    for (const ac of input.abandonedCarts || []) {
      const phone = normalizePhoneE164(ac.customerPhone);
      if (phone.length < 10) continue;
      abandonedByPhone.set(phone, { name: ac.customerName, total: Number(ac.cartTotal || 0) });
    }

    const touchedPhones = new Set<string>();
    for (const c of input.customers || []) {
      const phone = normalizePhoneE164(c.whatsappNumber || c.phone);
      if (phone.length < 10) continue;
      touchedPhones.add(phone);
      const ord = statsByPhone.get(phone);
      const ac = abandonedByPhone.get(phone);
      this.upsertContactInternal({
        phone,
        name: c.name,
        email: c.email || null,
        customerUserId: c.id,
        source: 'storefront_sync',
        totalOrders: ord?.totalOrders ?? 0,
        totalPurchaseValue: ord?.totalValue ?? 0,
        lastOrderAt: ord?.lastOrderAt ?? null,
        pendingOrdersCount: ord?.pending ?? 0,
        cancelledOrdersCount: ord?.cancelled ?? 0,
        deliveredOrdersCount: ord?.delivered ?? 0,
        hasAbandonedCart: Boolean(ac),
        abandonedCartValue: ac?.total ?? 0,
        consentStatus: c.optedInMarketing ? 'opted_in' : undefined,
      });
    }

    for (const [phone, ord] of statsByPhone.entries()) {
      if (touchedPhones.has(phone)) continue;
      touchedPhones.add(phone);
      const ac = abandonedByPhone.get(phone);
      this.upsertContactInternal({
        phone,
        name: ord.customerName || `Customer ${phone.slice(-4)}`,
        email: ord.customerEmail || null,
        customerUserId: ord.customerId || null,
        source: 'order_checkout',
        totalOrders: ord.totalOrders,
        totalPurchaseValue: ord.totalValue,
        lastOrderAt: ord.lastOrderAt,
        pendingOrdersCount: ord.pending,
        cancelledOrdersCount: ord.cancelled,
        deliveredOrdersCount: ord.delivered,
        hasAbandonedCart: Boolean(ac),
        abandonedCartValue: ac?.total ?? 0,
      });
    }

    for (const [phone, ac] of abandonedByPhone.entries()) {
      if (touchedPhones.has(phone)) continue;
      touchedPhones.add(phone);
      this.upsertContactInternal({
        phone,
        name: ac.name || `Shopper ${phone.slice(-4)}`,
        source: 'storefront_sync',
        hasAbandonedCart: true,
        abandonedCartValue: ac.total,
      });
    }

    this.appendAudit({
      actor,
      action: 'whatsapp.contacts_synced',
      resourceType: 'whatsapp_contact',
      metadata: {
        syncedCount: touchedPhones.size,
        linkedOrdersCount: (input.orders || []).length,
      },
    });
    this.persistState();

    return {
      syncedCount: touchedPhones.size,
      linkedOrdersCount: (input.orders || []).length,
      totalContacts: this.state.contacts.length,
    };
  }

  public importContactsBatch(
    rows: Array<{
      name?: string;
      phone: string;
      email?: string;
      consentStatus?: WhatsAppConsentStatus;
      tags?: string[];
    }>,
    actor: WhatsAppActor
  ): { imported: number; updated: number; skippedInvalid: number; contacts: WhatsAppContactRecord[] } {
    let imported = 0;
    let updated = 0;
    let skippedInvalid = 0;
    const out: WhatsAppContactRecord[] = [];

    for (const row of rows.slice(0, 2000)) {
      const clean = normalizePhoneE164(row.phone || '');
      if (clean.length < 10) {
        skippedInvalid += 1;
        continue;
      }
      const existed = this.state.contacts.some((c) => c.phoneE164 === clean);
      const contact = this.upsertContactInternal({
        phone: clean,
        name: row.name || `Contact ${clean.slice(-4)}`,
        email: row.email || null,
        source: 'csv_xlsx_import',
        consentStatus: row.consentStatus,
        tags: row.tags,
      });
      if (existed) updated += 1;
      else imported += 1;
      out.push(contact);
    }

    this.appendAudit({
      actor,
      action: 'whatsapp.contacts_imported',
      resourceType: 'whatsapp_contact',
      metadata: { imported, updated, skippedInvalid },
    });
    this.persistState();
    return { imported, updated, skippedInvalid, contacts: out };
  }

  public listContacts(filters?: {
    search?: string;
    category?: string;
    consentStatus?: string;
    tag?: string;
    segmentId?: string;
  }): WhatsAppContactRecord[] {
    let list = [...this.state.contacts];
    if (filters?.segmentId) {
      const seg = this.state.segments.find((s) => s.id === filters.segmentId);
      if (seg) {
        list = this.evaluateSegmentContacts(seg.filterRules, list);
      }
    }
    if (filters?.category && filters.category !== 'all') {
      list = list.filter((c) => c.customerCategory === filters.category);
    }
    if (filters?.consentStatus && filters.consentStatus !== 'all') {
      list = list.filter((c) => c.consentStatus === filters.consentStatus);
    }
    if (filters?.tag) {
      list = list.filter((c) => c.tags.includes(filters.tag!));
    }
    if (filters?.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.phoneE164.includes(q.replace(/\D/g, '') || q) ||
          (c.email || '').toLowerCase().includes(q) ||
          (c.customerUserId || '').toLowerCase().includes(q)
      );
    }
    return list;
  }

  // =========================================================================
  // DYNAMIC CUSTOMER SEGMENTATION
  // =========================================================================

  public evaluateSegmentContacts(
    rules: WhatsAppSegmentFilterRules,
    sourceList = this.state.contacts
  ): WhatsAppContactRecord[] {
    const nowMs = Date.now();
    return sourceList.filter((c) => {
      if (rules.customerCategories && rules.customerCategories.length > 0) {
        if (!rules.customerCategories.includes(c.customerCategory)) return false;
      }
      if (rules.consentStatuses && rules.consentStatuses.length > 0) {
        if (!rules.consentStatuses.includes(c.consentStatus)) return false;
      }
      if (rules.minOrders !== undefined && c.totalOrders < rules.minOrders) return false;
      if (rules.maxOrders !== undefined && c.totalOrders > rules.maxOrders) return false;
      if (rules.minPurchaseValue !== undefined && c.totalPurchaseValue < rules.minPurchaseValue) {
        return false;
      }
      if (rules.hasPendingOrders && c.pendingOrdersCount <= 0) return false;
      if (rules.hasCancelledOrders && c.cancelledOrdersCount <= 0) return false;
      if (rules.hasDeliveredOrders && c.deliveredOrdersCount <= 0) return false;
      if (rules.hasAbandonedCart && !c.hasAbandonedCart) return false;
      if (rules.inactiveDays !== undefined && rules.inactiveDays > 0) {
        const refTs = c.lastOrderAt || c.createdAt;
        const diffDays = (nowMs - Date.parse(refTs)) / (24 * 60 * 60 * 1000);
        if (diffDays < rules.inactiveDays) return false;
      }
      if (rules.tags && rules.tags.length > 0) {
        if (!rules.tags.some((t) => c.tags.includes(t))) return false;
      }
      if (rules.assignedAgentId && c.assignedAgentId !== rules.assignedAgentId) return false;
      return true;
    });
  }

  public listSegments(): WhatsAppSegmentRecord[] {
    return this.state.segments.map((seg) => ({
      ...seg,
      matchedCount: this.evaluateSegmentContacts(seg.filterRules).length,
    }));
  }

  public createSegment(
    input: { name: string; description?: string; filterRules: WhatsAppSegmentFilterRules },
    actor: WhatsAppActor
  ): { ok: true; segment: WhatsAppSegmentRecord } | { ok: false; status: number; error: string } {
    const name = String(input.name || '').trim();
    if (!name) return { ok: false, status: 400, error: 'Segment name is required.' };
    const nowIso = new Date().toISOString();
    const segment: WhatsAppSegmentRecord = {
      id: uuid(),
      name: name.slice(0, 120),
      description: String(input.description || '').slice(0, 300),
      isSystem: false,
      systemKey: null,
      filterRules: input.filterRules || {},
      createdBy: actor.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.state.segments.push(segment);
    this.appendAudit({
      actor,
      action: 'whatsapp.segment_created',
      resourceType: 'whatsapp_segment',
      resourceId: segment.id,
      metadata: { name: segment.name },
    });
    this.persistState();
    return {
      ok: true,
      segment: {
        ...segment,
        matchedCount: this.evaluateSegmentContacts(segment.filterRules).length,
      },
    };
  }

  // =========================================================================
  // AGENTS & TEAM INBOX CONVERSATIONS
  // =========================================================================

  public listAgents(): WhatsAppAgentRecord[] {
    return this.state.agents.map((a) => ({
      ...a,
      activeChatsCount: this.state.conversations.filter(
        (c) => c.assignedAgentId === a.id && (c.status === 'open' || c.status === 'pending_reply')
      ).length,
    }));
  }

  public upsertAgent(
    input: {
      userId: string;
      name: string;
      email: string;
      crmRole: WhatsAppCrmRole;
      branchId?: string | null;
      isAvailable?: boolean;
      maxConcurrentChats?: number;
    },
    actor: WhatsAppActor
  ): WhatsAppAgentRecord {
    const nowIso = new Date().toISOString();
    let agent = this.state.agents.find((a) => a.userId === input.userId);
    if (!agent) {
      agent = {
        id: uuid(),
        userId: input.userId,
        name: input.name.trim().slice(0, 160),
        email: input.email.trim().slice(0, 160),
        crmRole: input.crmRole,
        branchId: input.branchId || null,
        isAvailable: input.isAvailable !== false,
        maxConcurrentChats: Math.max(1, Number(input.maxConcurrentChats || 15)),
        activeChatsCount: 0,
        createdAt: nowIso,
      };
      this.state.agents.push(agent);
    } else {
      agent.name = input.name.trim().slice(0, 160);
      agent.email = input.email.trim().slice(0, 160);
      agent.crmRole = input.crmRole;
      if (input.isAvailable !== undefined) agent.isAvailable = input.isAvailable;
      if (input.maxConcurrentChats !== undefined) {
        agent.maxConcurrentChats = Math.max(1, Number(input.maxConcurrentChats));
      }
    }
    this.appendAudit({
      actor,
      action: 'whatsapp.agent_upserted',
      resourceType: 'whatsapp_agent',
      resourceId: agent.id,
      metadata: { userId: agent.userId, crmRole: agent.crmRole },
    });
    this.persistState();
    return agent;
  }

  public listTags(): WhatsAppTagRecord[] {
    return this.state.tags;
  }

  private getOrCreateConversation(contact: WhatsAppContactRecord): WhatsAppConversationRecord {
    let conv = this.state.conversations.find((c) => c.contactId === contact.id);
    if (!conv) {
      const nowIso = new Date().toISOString();
      conv = {
        id: uuid(),
        contactId: contact.id,
        branchId: contact.branchId,
        assignedAgentId: contact.assignedAgentId,
        status: 'open',
        priority: 'normal',
        unreadCount: 0,
        lastMessagePreview: '',
        lastMessageDirection: null,
        lastMessageAt: nowIso,
        lastInboundAt: null,
        customerServiceWindowExpiresAt: null,
        aiIntent: null,
        aiSentiment: null,
        aiCategory: null,
        aiSummary: null,
        tags: [...contact.tags],
        resolvedAt: null,
        closedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      this.state.conversations.unshift(conv);
    }
    return conv;
  }

  public openOrGetConversationForContact(
    contactId: string,
    actor: WhatsAppActor
  ): { ok: true; conversation: WhatsAppConversationListItem } | { ok: false; status: number; error: string } {
    const contact = this.state.contacts.find((c) => c.id === contactId);
    if (!contact) return { ok: false, status: 404, error: 'WhatsApp contact not found.' };
    const conv = this.getOrCreateConversation(contact);
    this.persistState();
    return { ok: true, conversation: this.hydrateConversation(conv) };
  }

  private hydrateConversation(conv: WhatsAppConversationRecord): WhatsAppConversationListItem {
    const contact = this.state.contacts.find((c) => c.id === conv.contactId)!;
    const assignedAgent = conv.assignedAgentId
      ? this.state.agents.find((a) => a.id === conv.assignedAgentId || a.userId === conv.assignedAgentId) || null
      : null;
    const isWindowOpen = Boolean(
      conv.customerServiceWindowExpiresAt &&
        Date.parse(conv.customerServiceWindowExpiresAt) > Date.now()
    );
    return {
      ...conv,
      contact,
      assignedAgent,
      isWindowOpen,
    };
  }

  public listConversations(params: {
    view?: 'my' | 'unassigned' | 'all';
    status?: string;
    priority?: string;
    search?: string;
    tag?: string;
    actor: WhatsAppActor;
  }): WhatsAppConversationListItem[] {
    const callerAgent = this.state.agents.find((a) => a.userId === params.actor.id);
    const callerAgentIds = new Set<string>([params.actor.id, ...(callerAgent ? [callerAgent.id] : [])]);
    const isRestrictedAgent = params.actor.role === 'crm_agent';

    let list = this.state.conversations.map((c) => this.hydrateConversation(c)).filter((c) => Boolean(c.contact));

    // Role isolation: CRM Agent only accesses their assigned + unassigned conversations
    if (isRestrictedAgent) {
      list = list.filter(
        (c) => !c.assignedAgentId || callerAgentIds.has(c.assignedAgentId)
      );
    }

    if (params.view === 'my') {
      list = list.filter((c) => c.assignedAgentId && callerAgentIds.has(c.assignedAgentId));
    } else if (params.view === 'unassigned') {
      list = list.filter((c) => !c.assignedAgentId);
    }

    if (params.status && params.status !== 'all') {
      list = list.filter((c) => c.status === params.status);
    }
    if (params.priority && params.priority !== 'all') {
      list = list.filter((c) => c.priority === params.priority);
    }
    if (params.tag) {
      list = list.filter((c) => c.tags.includes(params.tag!) || c.contact.tags.includes(params.tag!));
    }
    if (params.search && params.search.trim()) {
      const q = params.search.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.contact.name.toLowerCase().includes(q) ||
          c.contact.phoneE164.includes(q.replace(/\D/g, '') || q) ||
          c.lastMessagePreview.toLowerCase().includes(q)
      );
    }

    return list.sort(
      (a, b) =>
        Date.parse(b.lastMessageAt || b.updatedAt) - Date.parse(a.lastMessageAt || a.updatedAt)
    );
  }

  public getConversationDetail(
    conversationId: string,
    actor: WhatsAppActor,
    markAsRead = true
  ):
    | {
        ok: true;
        conversation: WhatsAppConversationListItem;
        messages: WhatsAppMessageRecord[];
        tasks: WhatsAppTaskRecord[];
        assignments: AssignmentRecord[];
      }
    | { ok: false; status: number; error: string } {
    const conv = this.state.conversations.find((c) => c.id === conversationId);
    if (!conv) return { ok: false, status: 404, error: 'Conversation not found.' };

    // Strict CRM Agent access check
    if (actor.role === 'crm_agent') {
      const agent = this.state.agents.find((a) => a.userId === actor.id);
      const allowedIds = new Set([actor.id, ...(agent ? [agent.id] : [])]);
      if (conv.assignedAgentId && !allowedIds.has(conv.assignedAgentId)) {
        return {
          ok: false,
          status: 403,
          error: 'Access denied: CRM Agents can only access unassigned or personally assigned conversations.',
        };
      }
    }

    if (markAsRead && conv.unreadCount > 0) {
      conv.unreadCount = 0;
      this.persistState();
    }

    const messages = this.state.messages
      .filter((m) => m.conversationId === conv.id)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

    const tasks = this.state.tasks
      .filter((t) => t.conversationId === conv.id || t.contactId === conv.contactId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const assignments = this.state.assignments
      .filter((a) => a.conversationId === conv.id)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    return {
      ok: true,
      conversation: this.hydrateConversation(conv),
      messages,
      tasks,
      assignments,
    };
  }

  public updateConversationMetadata(
    conversationId: string,
    updates: {
      status?: WhatsAppConversationStatus;
      priority?: WhatsAppPriority;
      tags?: string[];
      aiIntent?: string;
      aiSentiment?: 'positive' | 'neutral' | 'frustrated' | 'angry';
      aiCategory?: string;
      aiSummary?: string;
    },
    actor: WhatsAppActor
  ): { ok: true; conversation: WhatsAppConversationListItem } | { ok: false; status: number; error: string } {
    const conv = this.state.conversations.find((c) => c.id === conversationId);
    if (!conv) return { ok: false, status: 404, error: 'Conversation not found.' };

    const nowIso = new Date().toISOString();
    if (updates.status) {
      conv.status = updates.status;
      if (updates.status === 'resolved') conv.resolvedAt = nowIso;
      if (updates.status === 'closed') conv.closedAt = nowIso;
      if (updates.status === 'open') {
        conv.closedAt = null;
      }
    }
    if (updates.priority) conv.priority = updates.priority;
    if (updates.tags) {
      conv.tags = Array.from(new Set(updates.tags.map((t) => t.trim()).filter(Boolean)));
      const contact = this.state.contacts.find((c) => c.id === conv.contactId);
      if (contact) {
        contact.tags = Array.from(new Set([...contact.tags, ...conv.tags]));
      }
    }
    if (updates.aiIntent !== undefined) conv.aiIntent = updates.aiIntent;
    if (updates.aiSentiment !== undefined) conv.aiSentiment = updates.aiSentiment;
    if (updates.aiCategory !== undefined) conv.aiCategory = updates.aiCategory;
    if (updates.aiSummary !== undefined) conv.aiSummary = updates.aiSummary;
    conv.updatedAt = nowIso;

    this.appendAudit({
      actor,
      action: 'whatsapp.conversation_updated',
      resourceType: 'whatsapp_conversation',
      resourceId: conv.id,
      metadata: { status: conv.status, priority: conv.priority },
    });
    this.persistState();
    this.emitEvent('conversation_updated', { conversationId: conv.id, status: conv.status });
    return { ok: true, conversation: this.hydrateConversation(conv) };
  }

  public assignConversation(
    conversationId: string,
    toAgentId: string | null,
    reason: string | undefined,
    actor: WhatsAppActor
  ): { ok: true; conversation: WhatsAppConversationListItem } | { ok: false; status: number; error: string } {
    const conv = this.state.conversations.find((c) => c.id === conversationId);
    if (!conv) return { ok: false, status: 404, error: 'Conversation not found.' };

    const fromAgentId = conv.assignedAgentId;
    conv.assignedAgentId = toAgentId || null;
    conv.updatedAt = new Date().toISOString();

    const contact = this.state.contacts.find((c) => c.id === conv.contactId);
    if (contact) contact.assignedAgentId = toAgentId || null;

    this.state.assignments.unshift({
      id: uuid(),
      conversationId: conv.id,
      fromAgentId,
      toAgentId: toAgentId || null,
      assignedBy: actor.id,
      reason: reason || null,
      createdAt: new Date().toISOString(),
    });

    this.appendAudit({
      actor,
      action: 'whatsapp.conversation_assigned',
      resourceType: 'whatsapp_conversation',
      resourceId: conv.id,
      metadata: { fromAgentId, toAgentId, reason: reason || null },
    });
    this.persistState();
    this.emitEvent('conversation_updated', { conversationId: conv.id, assignedAgentId: toAgentId });
    return { ok: true, conversation: this.hydrateConversation(conv) };
  }

  public addInternalNote(
    conversationId: string,
    body: string,
    actor: WhatsAppActor
  ): { ok: true; message: WhatsAppMessageRecord } | { ok: false; status: number; error: string } {
    const conv = this.state.conversations.find((c) => c.id === conversationId);
    if (!conv) return { ok: false, status: 404, error: 'Conversation not found.' };
    const cleanBody = String(body || '').trim();
    if (!cleanBody) return { ok: false, status: 400, error: 'Internal note text cannot be empty.' };

    const nowIso = new Date().toISOString();
    const msg: WhatsAppMessageRecord = {
      id: uuid(),
      conversationId: conv.id,
      contactId: conv.contactId,
      metaMessageId: null,
      idempotencyKey: null,
      direction: 'internal',
      messageType: 'internal_note',
      body: cleanBody.slice(0, 2000),
      mediaId: null,
      mediaMimeType: null,
      mediaFilename: null,
      mediaCaption: null,
      templateName: null,
      templateLanguage: null,
      templateVariables: null,
      senderAgentId: actor.id,
      senderName: actor.name,
      status: 'internal',
      errorCode: null,
      errorMessage: null,
      isAiAssisted: false,
      campaignId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.state.messages.push(msg);
    this.persistState();
    return { ok: true, message: msg };
  }

  // =========================================================================
  // OUTBOUND MESSAGING VIA OFFICIAL META CLOUD API (24H WINDOW + OPT-IN GUARDS)
  // =========================================================================

  public async sendConversationMessage(
    input: {
      conversationId: string;
      messageType: 'text' | 'image' | 'video' | 'document' | 'audio' | 'template';
      body?: string;
      mediaUrl?: string;
      mediaCaption?: string;
      mediaFilename?: string;
      templateId?: string;
      templateVariables?: string[];
      isAiAssisted?: boolean;
      idempotencyKey?: string;
      campaignId?: string | null;
    },
    actor: WhatsAppActor
  ): Promise<
    | { ok: true; message: WhatsAppMessageRecord }
    | { ok: false; status: number; error: string; code?: string; message?: WhatsAppMessageRecord }
  > {
    const conv = this.state.conversations.find((c) => c.id === input.conversationId);
    if (!conv) return { ok: false, status: 404, error: 'Conversation not found.' };
    const contact = this.state.contacts.find((c) => c.id === conv.contactId);
    if (!contact) return { ok: false, status: 404, error: 'Contact not found.' };

    // CRM Agent ownership isolation
    if (actor.role === 'crm_agent') {
      const agent = this.state.agents.find((a) => a.userId === actor.id);
      const allowedIds = new Set([actor.id, ...(agent ? [agent.id] : [])]);
      if (conv.assignedAgentId && !allowedIds.has(conv.assignedAgentId)) {
        return { ok: false, status: 403, error: 'You cannot reply to conversations assigned to another agent.' };
      }
    }

    // Duplicate send idempotency check
    if (input.idempotencyKey) {
      const dup = this.state.messages.find((m) => m.idempotencyKey === input.idempotencyKey);
      if (dup) return { ok: true, message: dup };
    }

    // Strict STOP/UNSUBSCRIBE suppression enforcement across all outbound messages
    if (this.isPhoneSuppressed(contact.phoneE164) || contact.consentStatus === 'suppressed') {
      return {
        ok: false,
        status: 422,
        code: 'RECIPIENT_SUPPRESSED',
        error: 'Recipient is on the STOP/UNSUBSCRIBE suppression list. Outbound WhatsApp messages are strictly blocked.',
      };
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const isWindowOpen = Boolean(
      conv.customerServiceWindowExpiresAt && Date.parse(conv.customerServiceWindowExpiresAt) > nowMs
    );

    const creds = this.resolveMetaCredentials();
    let metaPayload: Record<string, unknown>;
    let resolvedBody = String(input.body || '').trim();
    let templateUsed: WhatsAppTemplateRecord | null = null;

    if (input.messageType === 'template') {
      templateUsed = this.state.templates.find((t) => t.id === input.templateId) || null;
      if (!templateUsed) {
        return { ok: false, status: 404, error: 'Selected WhatsApp template was not found.' };
      }
      if (templateUsed.metaStatus !== 'APPROVED') {
        return {
          ok: false,
          status: 422,
          code: 'TEMPLATE_NOT_APPROVED',
          error: `Template "${templateUsed.name}" has status "${templateUsed.metaStatus}". Only Meta-APPROVED templates can be sent.`,
        };
      }
      // Strict marketing opt-in enforcement
      if (templateUsed.category === 'MARKETING') {
        if (contact.consentStatus !== 'opted_in') {
          return {
            ok: false,
            status: 422,
            code: 'OPT_IN_REQUIRED',
            error: 'Recipient has not opted in to WhatsApp marketing messages.',
          };
        }
      }

      const vars = Array.isArray(input.templateVariables) ? input.templateVariables : [];
      resolvedBody = templateUsed.bodyText;
      vars.forEach((v, idx) => {
        resolvedBody = resolvedBody.replaceAll(`{{${idx + 1}}}`, String(v));
      });

      metaPayload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: contact.phoneE164,
        type: 'template',
        template: {
          name: templateUsed.name,
          language: { code: templateUsed.language },
          ...(vars.length > 0
            ? {
                components: [
                  {
                    type: 'body',
                    parameters: vars.map((val) => ({ type: 'text', text: String(val).slice(0, 500) })),
                  },
                ],
              }
            : {}),
        },
      };
    } else {
      // Enforce Meta 24-hour customer service window for non-template messages
      if (!isWindowOpen) {
        return {
          ok: false,
          status: 422,
          code: 'WINDOW_24H_EXPIRED',
          error:
            'The 24-hour WhatsApp customer service window is closed for this conversation. Send a Meta-APPROVED WhatsApp template instead.',
        };
      }

      if (input.messageType === 'text') {
        if (!resolvedBody) {
          return { ok: false, status: 400, error: 'Message text cannot be empty.' };
        }
        metaPayload = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: contact.phoneE164,
          type: 'text',
          text: { preview_url: false, body: resolvedBody.slice(0, 4096) },
        };
      } else {
        const mediaUrl = String(input.mediaUrl || '').trim();
        if (!mediaUrl.startsWith('https://')) {
          return {
            ok: false,
            status: 400,
            error: 'Media messages require a valid HTTPS media URL.',
          };
        }
        const mediaObj: Record<string, string> = { link: mediaUrl };
        if (input.mediaCaption && input.messageType !== 'audio') {
          mediaObj.caption = input.mediaCaption.slice(0, 1024);
        }
        if (input.mediaFilename && input.messageType === 'document') {
          mediaObj.filename = input.mediaFilename.slice(0, 200);
        }
        resolvedBody = input.mediaCaption || input.mediaFilename || `[${input.messageType.toUpperCase()} sent]`;
        metaPayload = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: contact.phoneE164,
          type: input.messageType,
          [input.messageType]: mediaObj,
        };
      }
    }

    const msgRecord: WhatsAppMessageRecord = {
      id: uuid(),
      conversationId: conv.id,
      contactId: contact.id,
      metaMessageId: null,
      idempotencyKey: input.idempotencyKey || null,
      direction: 'outbound',
      messageType: input.messageType,
      body: resolvedBody,
      mediaId: null,
      mediaMimeType: null,
      mediaFilename: input.mediaFilename || null,
      mediaCaption: input.mediaCaption || null,
      templateName: templateUsed?.name || null,
      templateLanguage: templateUsed?.language || null,
      templateVariables: input.templateVariables || null,
      senderAgentId: actor.id,
      senderName: actor.name,
      status: 'queued',
      errorCode: null,
      errorMessage: null,
      isAiAssisted: Boolean(input.isAiAssisted),
      campaignId: input.campaignId || null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    // Real Meta Cloud API call (NEVER simulates success when unconfigured!)
    const apiRes = await this.metaGraphFetch(
      `/${encodeURIComponent(creds.phoneNumberId || 'unconfigured')}/messages`,
      { method: 'POST', body: metaPayload }
    );

    if (!apiRes.ok) {
      msgRecord.status = 'failed';
      msgRecord.errorCode = apiRes.errorCode || 'META_API_ERROR';
      msgRecord.errorMessage = apiRes.error;
      msgRecord.updatedAt = new Date().toISOString();
      this.state.messages.push(msgRecord);
      this.persistState();
      return {
        ok: false,
        status: apiRes.status,
        code: apiRes.errorCode,
        error: apiRes.error,
        message: msgRecord,
      };
    }

    const returnedMetaId = String(apiRes.data?.messages?.[0]?.id || '').trim() || null;
    msgRecord.metaMessageId = returnedMetaId;
    msgRecord.status = 'sent';
    msgRecord.updatedAt = new Date().toISOString();
    this.state.messages.push(msgRecord);

    conv.lastMessagePreview = resolvedBody.slice(0, 140);
    conv.lastMessageDirection = 'outbound';
    conv.lastMessageAt = msgRecord.updatedAt;
    if (conv.status === 'pending_reply') conv.status = 'open';
    conv.updatedAt = msgRecord.updatedAt;
    contact.lastInteractionAt = msgRecord.updatedAt;
    contact.updatedAt = msgRecord.updatedAt;

    if (returnedMetaId) {
      this.state.messageStatuses.unshift({
        id: uuid(),
        messageId: msgRecord.id,
        metaMessageId: returnedMetaId,
        status: 'sent',
        recipientPhone: contact.phoneE164,
        errorCode: null,
        errorTitle: null,
        createdAt: msgRecord.updatedAt,
      });
    }

    this.persistState();
    this.emitEvent('message_outbound', {
      conversationId: conv.id,
      message: msgRecord,
    });

    return { ok: true, message: msgRecord };
  }

  // =========================================================================
  // WHATSAPP TEMPLATE MANAGER & LIVE META SYNC
  // =========================================================================

  public listTemplates(filters?: { category?: string; status?: string }): WhatsAppTemplateRecord[] {
    let list = [...this.state.templates];
    if (filters?.category && filters.category !== 'all') {
      list = list.filter((t) => t.category === filters.category);
    }
    if (filters?.status && filters.status !== 'all') {
      list = list.filter((t) => t.metaStatus === filters.status);
    }
    return list.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  public createTemplateDraft(
    input: {
      name: string;
      language?: string;
      category: WhatsAppTemplateCategory;
      headerType?: WhatsAppTemplateHeaderType;
      headerText?: string | null;
      bodyText: string;
      footerText?: string | null;
      variables?: string[];
      buttons?: WhatsAppTemplateButton[];
    },
    actor: WhatsAppActor
  ): { ok: true; template: WhatsAppTemplateRecord } | { ok: false; status: number; error: string } {
    const cleanName = String(input.name || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 128);
    if (!cleanName) {
      return { ok: false, status: 400, error: 'Template name (lowercase letters, numbers, underscores) is required.' };
    }
    const cleanBody = String(input.bodyText || '').trim();
    if (!cleanBody) {
      return { ok: false, status: 400, error: 'Template body content is required.' };
    }
    const language = String(input.language || 'en_IN').trim();
    if (this.state.templates.some((t) => t.name === cleanName && t.language === language)) {
      return { ok: false, status: 409, error: `Template "${cleanName}" (${language}) already exists.` };
    }

    const nowIso = new Date().toISOString();
    // Always start as DRAFT — never assume local drafts are approved by Meta!
    const tpl: WhatsAppTemplateRecord = {
      id: uuid(),
      metaTemplateId: null,
      name: cleanName,
      language,
      category: input.category,
      headerType: input.headerType || 'NONE',
      headerText: input.headerText ? String(input.headerText).slice(0, 200) : null,
      bodyText: cleanBody.slice(0, 1024),
      footerText: input.footerText ? String(input.footerText).slice(0, 60) : null,
      variables: Array.isArray(input.variables) ? input.variables : [],
      buttons: Array.isArray(input.buttons) ? input.buttons.slice(0, 3) : [],
      metaStatus: 'DRAFT',
      rejectionReason: null,
      lastSyncedAt: null,
      createdBy: actor.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.state.templates.unshift(tpl);
    this.appendAudit({
      actor,
      action: 'whatsapp.template_draft_created',
      resourceType: 'whatsapp_template',
      resourceId: tpl.id,
      metadata: { name: tpl.name, category: tpl.category, metaStatus: tpl.metaStatus },
    });
    this.persistState();
    return { ok: true, template: tpl };
  }

  public deleteTemplate(
    templateId: string,
    actor: WhatsAppActor
  ): { ok: true } | { ok: false; status: number; error: string } {
    const idx = this.state.templates.findIndex((t) => t.id === templateId);
    if (idx === -1) return { ok: false, status: 404, error: 'Template not found.' };
    const inUse = this.state.campaigns.some(
      (c) => c.templateId === templateId && (c.status === 'scheduled' || c.status === 'processing')
    );
    if (inUse) {
      return { ok: false, status: 409, error: 'Cannot delete a template currently used by an active or scheduled campaign.' };
    }
    const [removed] = this.state.templates.splice(idx, 1);
    this.appendAudit({
      actor,
      action: 'whatsapp.template_deleted',
      resourceType: 'whatsapp_template',
      resourceId: removed.id,
      metadata: { name: removed.name },
    });
    this.persistState();
    return { ok: true };
  }

  /**
   * Synchronizes real template approval statuses directly from Meta Graph API /{waba_id}/message_templates.
   */
  public async syncTemplatesFromMeta(actor: WhatsAppActor): Promise<
    | { ok: true; syncedCount: number; approvedCount: number; templates: WhatsAppTemplateRecord[] }
    | { ok: false; status: number; error: string }
  > {
    const creds = this.resolveMetaCredentials();
    if (!creds.wabaId || !creds.accessToken) {
      return {
        ok: false,
        status: 503,
        error: 'Not Connected: Configure WhatsApp Business Account ID (WABA ID) and Permanent Access Token before syncing templates from Meta.',
      };
    }

    const res = await this.metaGraphFetch(
      `/${encodeURIComponent(creds.wabaId)}/message_templates?limit=200`
    );
    if (!res.ok) {
      return { ok: false, status: res.status, error: res.error };
    }

    const remoteTemplates = Array.isArray(res.data?.data) ? res.data.data : [];
    const nowIso = new Date().toISOString();
    let syncedCount = 0;

    for (const rt of remoteTemplates) {
      const name = String(rt?.name || '').trim();
      const language = String(rt?.language || 'en_US').trim();
      if (!name) continue;

      const rawStatus = String(rt?.status || 'PENDING').toUpperCase();
      const metaStatus: WhatsAppTemplateMetaStatus = (
        ['DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'PAUSED', 'DISABLED'].includes(rawStatus)
          ? rawStatus
          : 'PENDING'
      ) as WhatsAppTemplateMetaStatus;

      const rawCat = String(rt?.category || 'UTILITY').toUpperCase();
      const category: WhatsAppTemplateCategory = (
        ['MARKETING', 'UTILITY', 'AUTHENTICATION'].includes(rawCat) ? rawCat : 'UTILITY'
      ) as WhatsAppTemplateCategory;

      const components = Array.isArray(rt?.components) ? rt.components : [];
      const headerComp = components.find((c: any) => c.type === 'HEADER');
      const bodyComp = components.find((c: any) => c.type === 'BODY');
      const footerComp = components.find((c: any) => c.type === 'FOOTER');
      const buttonsComp = components.find((c: any) => c.type === 'BUTTONS');

      const bodyText = String(bodyComp?.text || '');
      const varMatches = bodyText.match(/\{\{\d+\}\}/g) || [];
      const buttons: WhatsAppTemplateButton[] = Array.isArray(buttonsComp?.buttons)
        ? buttonsComp.buttons.map((b: any) => ({
            type: b.type === 'URL' ? 'URL' : b.type === 'PHONE_NUMBER' ? 'PHONE_NUMBER' : 'QUICK_REPLY',
            text: String(b.text || ''),
            url: b.url ? String(b.url) : undefined,
            phoneNumber: b.phone_number ? String(b.phone_number) : undefined,
          }))
        : [];

      const existing = this.state.templates.find(
        (t) => t.name === name && t.language === language
      );
      if (existing) {
        existing.metaTemplateId = rt?.id ? String(rt.id) : existing.metaTemplateId;
        existing.category = category;
        existing.bodyText = bodyText || existing.bodyText;
        existing.headerType = headerComp?.format || existing.headerType;
        existing.headerText = headerComp?.text || existing.headerText;
        existing.footerText = footerComp?.text || existing.footerText;
        existing.buttons = buttons.length > 0 ? buttons : existing.buttons;
        existing.metaStatus = metaStatus;
        existing.rejectionReason = rt?.rejected_reason && rt.rejected_reason !== 'NONE'
          ? String(rt.rejected_reason)
          : null;
        existing.lastSyncedAt = nowIso;
        existing.updatedAt = nowIso;
      } else {
        this.state.templates.unshift({
          id: uuid(),
          metaTemplateId: rt?.id ? String(rt.id) : null,
          name,
          language,
          category,
          headerType: headerComp?.format || 'NONE',
          headerText: headerComp?.text || null,
          bodyText,
          footerText: footerComp?.text || null,
          variables: Array.from(new Set(varMatches)),
          buttons,
          metaStatus,
          rejectionReason:
            rt?.rejected_reason && rt.rejected_reason !== 'NONE' ? String(rt.rejected_reason) : null,
          lastSyncedAt: nowIso,
          createdBy: 'meta-sync',
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
      syncedCount += 1;
    }

    this.appendAudit({
      actor,
      action: 'whatsapp.templates_synced_meta',
      resourceType: 'whatsapp_template',
      metadata: { syncedCount },
    });
    this.persistState();
    const templates = this.listTemplates();
    const approvedCount = templates.filter((t) => t.metaStatus === 'APPROVED').length;
    return { ok: true, syncedCount, approvedCount, templates };
  }

  // =========================================================================
  // CAMPAIGN MANAGER, QUEUE PROCESSING, RETRY & DUPLICATE PREVENTION
  // =========================================================================

  public listCampaigns(): WhatsAppCampaignRecord[] {
    return this.state.campaigns
      .map((c) => {
        const tpl = this.state.templates.find((t) => t.id === c.templateId);
        return {
          ...c,
          templateName: tpl?.name || c.templateName,
          templateCategory: tpl?.category || c.templateCategory,
        };
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  public getCampaignDetail(campaignId: string): {
    campaign: WhatsAppCampaignRecord;
    recipients: WhatsAppCampaignRecipientRecord[];
  } | null {
    const campaign = this.listCampaigns().find((c) => c.id === campaignId);
    if (!campaign) return null;
    const recipients = this.state.campaignRecipients.filter((r) => r.campaignId === campaignId);
    return { campaign, recipients };
  }

  public createCampaign(
    input: {
      name: string;
      description?: string;
      templateId: string;
      targetMode: 'segment' | 'contacts' | 'uploaded_list';
      segmentId?: string | null;
      targetContactIds?: string[];
      uploadedPhones?: Array<{ name?: string; phone: string }>;
      variableMapping?: Record<string, string>;
      scheduledAt?: string | null;
      rateLimitPerMinute?: number;
    },
    actor: WhatsAppActor
  ): { ok: true; campaign: WhatsAppCampaignRecord } | { ok: false; status: number; error: string } {
    const name = String(input.name || '').trim();
    if (!name) return { ok: false, status: 400, error: 'Campaign name is required.' };

    const tpl = this.state.templates.find((t) => t.id === input.templateId);
    if (!tpl) return { ok: false, status: 404, error: 'Selected WhatsApp template not found.' };

    // Resolve recipient contact IDs without duplicates
    let resolvedContacts: WhatsAppContactRecord[] = [];
    if (input.targetMode === 'segment') {
      const seg = this.state.segments.find((s) => s.id === input.segmentId);
      if (!seg) return { ok: false, status: 400, error: 'Valid customer segment is required.' };
      resolvedContacts = this.evaluateSegmentContacts(seg.filterRules);
    } else if (input.targetMode === 'contacts') {
      const idSet = new Set(input.targetContactIds || []);
      resolvedContacts = this.state.contacts.filter((c) => idSet.has(c.id));
    } else if (input.targetMode === 'uploaded_list') {
      for (const row of input.uploadedPhones || []) {
        const clean = normalizePhoneE164(row.phone);
        if (clean.length < 10) continue;
        const c = this.upsertContactInternal({
          phone: clean,
          name: row.name || `Lead ${clean.slice(-4)}`,
          source: 'campaign_upload',
        });
        resolvedContacts.push(c);
      }
    }

    // Deduplicate recipients by contact ID
    const uniqueContacts = Array.from(new Map(resolvedContacts.map((c) => [c.id, c])).values());
    const nowIso = new Date().toISOString();
    const isScheduled = Boolean(input.scheduledAt && Date.parse(input.scheduledAt) > Date.now());

    const campaign: WhatsAppCampaignRecord = {
      id: uuid(),
      name: name.slice(0, 160),
      description: String(input.description || '').slice(0, 400),
      templateId: tpl.id,
      templateName: tpl.name,
      templateCategory: tpl.category,
      segmentId: input.segmentId || null,
      targetMode: input.targetMode,
      targetContactIds: uniqueContacts.map((c) => c.id),
      variableMapping: input.variableMapping || {},
      status: isScheduled ? 'scheduled' : 'draft',
      scheduledAt: isScheduled ? new Date(input.scheduledAt!).toISOString() : null,
      startedAt: null,
      completedAt: null,
      rateLimitPerMinute: Math.min(1000, Math.max(1, Number(input.rateLimitPerMinute || 40))),
      totalRecipients: uniqueContacts.length,
      sentCount: 0,
      deliveredCount: 0,
      readCount: 0,
      failedCount: 0,
      skippedOptOutCount: 0,
      convertedOrdersCount: 0,
      attributedRevenue: 0,
      createdBy: actor.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.state.campaigns.unshift(campaign);
    this.appendAudit({
      actor,
      action: 'whatsapp.campaign_created',
      resourceType: 'whatsapp_campaign',
      resourceId: campaign.id,
      metadata: {
        name: campaign.name,
        templateName: tpl.name,
        totalRecipients: campaign.totalRecipients,
        status: campaign.status,
      },
    });
    this.persistState();
    return { ok: true, campaign };
  }

  private resolvePersonalizedVariables(
    contact: WhatsAppContactRecord,
    mapping: Record<string, string>
  ): string[] {
    const keys = Object.keys(mapping).sort((a, b) => Number(a) - Number(b));
    return keys.map((k) => {
      const expr = String(mapping[k] || '');
      return expr
        .replaceAll('{{customer_name}}', contact.name)
        .replaceAll('{{phone}}', contact.phoneE164)
        .replaceAll('{{total_orders}}', String(contact.totalOrders))
        .replaceAll('{{total_spend}}', `₹${Math.round(contact.totalPurchaseValue)}`)
        .replaceAll('{{category}}', contact.customerCategory);
    });
  }

  public async launchCampaign(
    campaignId: string,
    actor: WhatsAppActor
  ): Promise<
    | { ok: true; campaign: WhatsAppCampaignRecord; recipients: WhatsAppCampaignRecipientRecord[] }
    | { ok: false; status: number; error: string; code?: string }
  > {
    const camp = this.state.campaigns.find((c) => c.id === campaignId);
    if (!camp) return { ok: false, status: 404, error: 'Campaign not found.' };
    if (camp.status === 'completed' || camp.status === 'cancelled') {
      return { ok: false, status: 409, error: `Campaign is already ${camp.status}.` };
    }

    const tpl = this.state.templates.find((t) => t.id === camp.templateId);
    if (!tpl || tpl.metaStatus !== 'APPROVED') {
      return {
        ok: false,
        status: 422,
        code: 'TEMPLATE_NOT_APPROVED',
        error: `Template "${tpl?.name || camp.templateId}" is not Meta-APPROVED (current status: ${tpl?.metaStatus || 'MISSING'}). Sync approved templates from Meta before launching.`,
      };
    }

    const nowIso = new Date().toISOString();
    camp.status = 'processing';
    camp.startedAt = camp.startedAt || nowIso;
    camp.updatedAt = nowIso;

    // Populate deduplicated recipient queue rows if not already queued
    for (const contactId of camp.targetContactIds) {
      const exists = this.state.campaignRecipients.some(
        (r) => r.campaignId === camp.id && r.contactId === contactId
      );
      if (exists) continue;
      const contact = this.state.contacts.find((c) => c.id === contactId);
      if (!contact) continue;

      const suppressed = this.isPhoneSuppressed(contact.phoneE164) || contact.consentStatus === 'suppressed';
      const missingMarketingOptIn =
        tpl.category === 'MARKETING' && contact.consentStatus !== 'opted_in';

      const rec: WhatsAppCampaignRecipientRecord = {
        id: uuid(),
        campaignId: camp.id,
        contactId: contact.id,
        contactName: contact.name,
        phoneE164: contact.phoneE164,
        personalizedVariables: this.resolvePersonalizedVariables(contact, camp.variableMapping),
        idempotencyKey: `camp:${camp.id}:contact:${contact.id}`,
        metaMessageId: null,
        status: suppressed
          ? 'skipped_suppressed'
          : missingMarketingOptIn
            ? 'skipped_no_opt_in'
            : 'queued',
        retryCount: 0,
        maxRetries: 3,
        nextRetryAt: null,
        errorMessage: suppressed
          ? 'Suppressed via STOP/UNSUBSCRIBE list'
          : missingMarketingOptIn
            ? 'Skipped: customer has not opted in to marketing messages'
            : null,
        sentAt: null,
        deliveredAt: null,
        readAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      if (rec.status === 'skipped_suppressed' || rec.status === 'skipped_no_opt_in') {
        camp.skippedOptOutCount += 1;
      }
      this.state.campaignRecipients.push(rec);
    }

    await this.processCampaignQueueBatch(camp.id, actor);

    this.appendAudit({
      actor,
      action: 'whatsapp.campaign_launched',
      resourceType: 'whatsapp_campaign',
      resourceId: camp.id,
      metadata: {
        name: camp.name,
        status: camp.status,
        sentCount: camp.sentCount,
        failedCount: camp.failedCount,
        skippedOptOutCount: camp.skippedOptOutCount,
      },
    });
    this.persistState();
    this.emitEvent('campaign_updated', { campaignId: camp.id, status: camp.status });

    const recipients = this.state.campaignRecipients.filter((r) => r.campaignId === camp.id);
    return { ok: true, campaign: camp, recipients };
  }

  public async processCampaignQueueBatch(
    campaignId: string,
    actor: WhatsAppActor = { id: 'campaign-worker', name: 'Campaign Queue Worker', role: 'system' }
  ): Promise<void> {
    const camp = this.state.campaigns.find((c) => c.id === campaignId);
    if (!camp || camp.status !== 'processing') return;

    const nowMs = Date.now();
    const eligible = this.state.campaignRecipients
      .filter(
        (r) =>
          r.campaignId === camp.id &&
          (r.status === 'queued' ||
            (r.status === 'failed' &&
              r.retryCount < r.maxRetries &&
              (!r.nextRetryAt || Date.parse(r.nextRetryAt) <= nowMs)))
      )
      .slice(0, camp.rateLimitPerMinute);

    for (const rec of eligible) {
      const contact = this.state.contacts.find((c) => c.id === rec.contactId);
      if (!contact) continue;
      const conv = this.getOrCreateConversation(contact);

      const sendRes = await this.sendConversationMessage(
        {
          conversationId: conv.id,
          messageType: 'template',
          templateId: camp.templateId,
          templateVariables: rec.personalizedVariables,
          idempotencyKey: rec.idempotencyKey,
          campaignId: camp.id,
        },
        actor
      );

      const ts = new Date().toISOString();
      if (sendRes.ok) {
        rec.status = 'sent';
        rec.metaMessageId = sendRes.message.metaMessageId;
        rec.sentAt = ts;
        rec.errorMessage = null;
        camp.sentCount += 1;
      } else {
        rec.retryCount += 1;
        rec.status = 'failed';
        rec.errorMessage = sendRes.error;
        // Exponential backoff (30s, 60s, 120s) for retryable network/5xx errors; stop retries if unconfigured/4xx policy
        const isPermanent =
          sendRes.code === 'WHATSAPP_NOT_CONNECTED' ||
          sendRes.code === 'OPT_IN_REQUIRED' ||
          sendRes.code === 'RECIPIENT_SUPPRESSED' ||
          sendRes.code === 'TEMPLATE_NOT_APPROVED';
        if (isPermanent) {
          rec.retryCount = rec.maxRetries;
          rec.nextRetryAt = null;
        } else {
          const backoffMs = Math.pow(2, rec.retryCount) * 15_000;
          rec.nextRetryAt = new Date(Date.now() + backoffMs).toISOString();
        }
        camp.failedCount += 1;
      }
      rec.updatedAt = ts;
    }

    // Recompute campaign completion state
    const allRecs = this.state.campaignRecipients.filter((r) => r.campaignId === camp.id);
    const hasPending = allRecs.some(
      (r) =>
        r.status === 'queued' ||
        (r.status === 'failed' && r.retryCount < r.maxRetries && r.nextRetryAt)
    );

    if (!hasPending) {
      camp.completedAt = new Date().toISOString();
      if (camp.sentCount > 0 && camp.failedCount === 0) {
        camp.status = 'completed';
      } else if (camp.sentCount > 0 && camp.failedCount > 0) {
        camp.status = 'partially_failed';
      } else if (camp.failedCount > 0 && camp.sentCount === 0) {
        camp.status = 'failed';
      } else {
        camp.status = 'completed';
      }
    }
    camp.updatedAt = new Date().toISOString();
  }

  public updateCampaignState(
    campaignId: string,
    action: 'pause' | 'cancel' | 'schedule',
    scheduledAt: string | undefined,
    actor: WhatsAppActor
  ): { ok: true; campaign: WhatsAppCampaignRecord } | { ok: false; status: number; error: string } {
    const camp = this.state.campaigns.find((c) => c.id === campaignId);
    if (!camp) return { ok: false, status: 404, error: 'Campaign not found.' };

    const nowIso = new Date().toISOString();
    if (action === 'pause') {
      if (camp.status !== 'scheduled' && camp.status !== 'processing') {
        return { ok: false, status: 409, error: 'Only scheduled or processing campaigns can be paused.' };
      }
      camp.status = 'paused';
    } else if (action === 'cancel') {
      if (camp.status === 'completed') {
        return { ok: false, status: 409, error: 'Completed campaigns cannot be cancelled.' };
      }
      camp.status = 'cancelled';
      for (const r of this.state.campaignRecipients) {
        if (r.campaignId === camp.id && r.status === 'queued') {
          r.status = 'cancelled';
          r.updatedAt = nowIso;
        }
      }
    } else if (action === 'schedule') {
      if (!scheduledAt || Number.isNaN(Date.parse(scheduledAt))) {
        return { ok: false, status: 400, error: 'Valid scheduledAt ISO timestamp is required.' };
      }
      camp.scheduledAt = new Date(scheduledAt).toISOString();
      camp.status = 'scheduled';
    }
    camp.updatedAt = nowIso;
    this.appendAudit({
      actor,
      action: `whatsapp.campaign_${action}`,
      resourceType: 'whatsapp_campaign',
      resourceId: camp.id,
      metadata: { status: camp.status, scheduledAt: camp.scheduledAt },
    });
    this.persistState();
    return { ok: true, campaign: camp };
  }

  public async sendCampaignTestMessage(
    campaignId: string,
    testPhone: string,
    actor: WhatsAppActor
  ): Promise<{ ok: true; message: WhatsAppMessageRecord } | { ok: false; status: number; error: string }> {
    const camp = this.state.campaigns.find((c) => c.id === campaignId);
    if (!camp) return { ok: false, status: 404, error: 'Campaign not found.' };
    const cleanPhone = normalizePhoneE164(testPhone);
    if (cleanPhone.length < 10) {
      return { ok: false, status: 400, error: 'Valid test recipient phone number is required.' };
    }
    const contact = this.upsertContactInternal({
      phone: cleanPhone,
      name: `Campaign Test (${actor.name})`,
      source: 'manual',
      consentStatus: 'opted_in',
    });
    const conv = this.getOrCreateConversation(contact);
    const vars = this.resolvePersonalizedVariables(contact, camp.variableMapping);
    const res = await this.sendConversationMessage(
      {
        conversationId: conv.id,
        messageType: 'template',
        templateId: camp.templateId,
        templateVariables: vars,
        campaignId: camp.id,
      },
      actor
    );
    if (!res.ok) return { ok: false, status: res.status, error: res.error };
    return { ok: true, message: res.message };
  }

  public async tickScheduledCampaigns(): Promise<void> {
    const nowMs = Date.now();
    const due = this.state.campaigns.filter(
      (c) => c.status === 'scheduled' && c.scheduledAt && Date.parse(c.scheduledAt) <= nowMs
    );
    for (const c of due) {
      await this.launchCampaign(c.id, {
        id: 'campaign-scheduler',
        name: 'Scheduled Campaign Worker',
        role: 'system',
      });
    }
    const active = this.state.campaigns.filter((c) => c.status === 'processing');
    for (const c of active) {
      await this.processCampaignQueueBatch(c.id);
    }
  }

  // =========================================================================
  // AUTOMATION WORKFLOW BUILDER & EXECUTION ENGINE
  // =========================================================================

  public listAutomations(): WhatsAppAutomationRecord[] {
    return [...this.state.automations].sort(
      (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt)
    );
  }

  public getAutomationLogs(limit = 100): WhatsAppAutomationLogRecord[] {
    return this.state.automationLogs.slice(0, Math.min(500, Math.max(1, limit)));
  }

  public createAutomation(
    input: {
      name: string;
      description?: string;
      triggerEvent: WhatsAppAutomationTrigger;
      conditionLogic?: 'AND' | 'OR';
      conditions?: WhatsAppAutomationCondition[];
      actions: WhatsAppAutomationAction[];
      isEnabled?: boolean;
      allowAiAutoReply?: boolean;
      maxRetries?: number;
    },
    actor: WhatsAppActor
  ): { ok: true; automation: WhatsAppAutomationRecord } | { ok: false; status: number; error: string } {
    const name = String(input.name || '').trim();
    if (!name) return { ok: false, status: 400, error: 'Automation workflow name is required.' };
    if (!Array.isArray(input.actions) || input.actions.length === 0) {
      return { ok: false, status: 400, error: 'At least one automation action is required.' };
    }
    const nowIso = new Date().toISOString();
    const auto: WhatsAppAutomationRecord = {
      id: uuid(),
      name: name.slice(0, 160),
      description: String(input.description || '').slice(0, 400),
      triggerEvent: input.triggerEvent,
      conditionLogic: input.conditionLogic === 'OR' ? 'OR' : 'AND',
      conditions: Array.isArray(input.conditions) ? input.conditions : [],
      actions: input.actions,
      isEnabled: Boolean(input.isEnabled),
      allowAiAutoReply: Boolean(input.allowAiAutoReply),
      maxRetries: Math.min(5, Math.max(0, Number(input.maxRetries ?? 2))),
      executionCount: 0,
      lastExecutedAt: null,
      createdBy: actor.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.state.automations.unshift(auto);
    this.appendAudit({
      actor,
      action: 'whatsapp.automation_created',
      resourceType: 'whatsapp_automation',
      resourceId: auto.id,
      metadata: { name: auto.name, triggerEvent: auto.triggerEvent, isEnabled: auto.isEnabled },
    });
    this.persistState();
    return { ok: true, automation: auto };
  }

  public updateAutomation(
    automationId: string,
    updates: Partial<WhatsAppAutomationRecord>,
    actor: WhatsAppActor
  ): { ok: true; automation: WhatsAppAutomationRecord } | { ok: false; status: number; error: string } {
    const auto = this.state.automations.find((a) => a.id === automationId);
    if (!auto) return { ok: false, status: 404, error: 'Automation workflow not found.' };
    if (updates.name !== undefined) auto.name = String(updates.name).trim().slice(0, 160);
    if (updates.description !== undefined) auto.description = String(updates.description).slice(0, 400);
    if (updates.isEnabled !== undefined) auto.isEnabled = Boolean(updates.isEnabled);
    if (updates.allowAiAutoReply !== undefined) auto.allowAiAutoReply = Boolean(updates.allowAiAutoReply);
    if (updates.conditionLogic) auto.conditionLogic = updates.conditionLogic === 'OR' ? 'OR' : 'AND';
    if (Array.isArray(updates.conditions)) auto.conditions = updates.conditions;
    if (Array.isArray(updates.actions) && updates.actions.length > 0) auto.actions = updates.actions;
    auto.updatedAt = new Date().toISOString();
    this.appendAudit({
      actor,
      action: 'whatsapp.automation_updated',
      resourceType: 'whatsapp_automation',
      resourceId: auto.id,
      metadata: { isEnabled: auto.isEnabled, triggerEvent: auto.triggerEvent },
    });
    this.persistState();
    return { ok: true, automation: auto };
  }

  public deleteAutomation(
    automationId: string,
    actor: WhatsAppActor
  ): { ok: true } | { ok: false; status: number; error: string } {
    const idx = this.state.automations.findIndex((a) => a.id === automationId);
    if (idx === -1) return { ok: false, status: 404, error: 'Automation workflow not found.' };
    const [removed] = this.state.automations.splice(idx, 1);
    this.appendAudit({
      actor,
      action: 'whatsapp.automation_deleted',
      resourceType: 'whatsapp_automation',
      resourceId: removed.id,
      metadata: { name: removed.name },
    });
    this.persistState();
    return { ok: true };
  }

  private evaluateAutomationConditions(
    logic: 'AND' | 'OR',
    conditions: WhatsAppAutomationCondition[],
    context: Record<string, unknown>
  ): boolean {
    if (!conditions || conditions.length === 0) return true;
    const evalOne = (c: WhatsAppAutomationCondition): boolean => {
      const keyMap: Record<string, unknown> = {
        order_total: context.orderTotal ?? context.order_total ?? context.orderValue,
        payment_method: context.paymentMethod ?? context.payment_method,
        order_status: context.orderStatus ?? context.order_status,
        message_text: context.messageText ?? context.message_text,
        customer_category: context.customerCategory ?? context.customer_category,
        consent_status: context.consentStatus ?? context.consent_status,
        inactive_days: context.inactiveDays ?? context.inactive_days,
      };
      const actual = keyMap[c.field];
      const expected = c.value;
      if (actual === undefined || actual === null) return false;
      const numA = Number(actual);
      const numE = Number(expected);
      switch (c.operator) {
        case 'eq':
          return String(actual).toLowerCase() === String(expected).toLowerCase();
        case 'neq':
          return String(actual).toLowerCase() !== String(expected).toLowerCase();
        case 'gt':
          return Number.isFinite(numA) && Number.isFinite(numE) && numA > numE;
        case 'gte':
          return Number.isFinite(numA) && Number.isFinite(numE) && numA >= numE;
        case 'lt':
          return Number.isFinite(numA) && Number.isFinite(numE) && numA < numE;
        case 'lte':
          return Number.isFinite(numA) && Number.isFinite(numE) && numA <= numE;
        case 'contains':
          return String(actual).toLowerCase().includes(String(expected).toLowerCase());
        default:
          return false;
      }
    };
    return logic === 'OR' ? conditions.some(evalOne) : conditions.every(evalOne);
  }

  public async triggerAutomationEvent(input: {
    triggerEvent: WhatsAppAutomationTrigger;
    contactId?: string;
    phone?: string;
    customerName?: string;
    conversationId?: string;
    orderId?: string;
    context?: Record<string, unknown>;
  }): Promise<{ matched: number; logs: WhatsAppAutomationLogRecord[] }> {
    let contact = input.contactId
      ? this.state.contacts.find((c) => c.id === input.contactId)
      : undefined;
    if (!contact && input.phone) {
      const clean = normalizePhoneE164(input.phone);
      if (clean.length >= 10) {
        contact = this.upsertContactInternal({
          phone: clean,
          name: input.customerName || `Customer ${clean.slice(-4)}`,
          source: 'order_checkout',
        });
      }
    }

    const matching = this.state.automations.filter(
      (a) => a.isEnabled && a.triggerEvent === input.triggerEvent
    );
    const logs: WhatsAppAutomationLogRecord[] = [];
    const systemActor: WhatsAppActor = {
      id: 'automation-engine',
      name: 'WhatsApp Automation Engine',
      role: 'system',
    };

    for (const auto of matching) {
      const passed = this.evaluateAutomationConditions(
        auto.conditionLogic,
        auto.conditions,
        {
          ...(input.context || {}),
          customerCategory: contact?.customerCategory,
          consentStatus: contact?.consentStatus,
        }
      );

      if (!passed) {
        const skipLog: WhatsAppAutomationLogRecord = {
          id: uuid(),
          automationId: auto.id,
          automationName: auto.name,
          triggerEvent: input.triggerEvent,
          contactId: contact?.id || null,
          conversationId: input.conversationId || null,
          orderId: input.orderId || null,
          status: 'skipped',
          retryAttempt: 0,
          actionsSummary: ['Conditions not matched'],
          errorMessage: null,
          createdAt: new Date().toISOString(),
        };
        this.state.automationLogs.unshift(skipLog);
        logs.push(skipLog);
        continue;
      }

      const conv =
        (input.conversationId
          ? this.state.conversations.find((c) => c.id === input.conversationId)
          : undefined) || (contact ? this.getOrCreateConversation(contact) : undefined);

      const summary: string[] = [];
      let failedError: string | null = null;

      for (const act of auto.actions) {
        if (act.type === 'add_tag' && act.tag && contact) {
          if (!contact.tags.includes(act.tag)) contact.tags.push(act.tag);
          if (conv && !conv.tags.includes(act.tag)) conv.tags.push(act.tag);
          summary.push(`Added tag "${act.tag}"`);
        } else if (act.type === 'assign_agent' && act.agentId && conv) {
          this.assignConversation(conv.id, act.agentId, `Automation: ${auto.name}`, systemActor);
          summary.push(`Assigned conversation to agent ${act.agentId}`);
        } else if (act.type === 'create_task' && act.taskTitle) {
          this.createTask(
            {
              contactId: contact?.id || null,
              conversationId: conv?.id || null,
              orderId: input.orderId || null,
              title: act.taskTitle,
              description: `Auto-created by workflow "${auto.name}" on ${input.triggerEvent}`,
              taskType: act.taskType || 'follow_up',
              priority: act.taskPriority || 'normal',
              assignedAgentId: act.agentId || conv?.assignedAgentId || null,
            },
            systemActor
          );
          summary.push(`Created CRM task "${act.taskTitle}"`);
        } else if (act.type === 'update_contact_category' && act.contactCategory && contact) {
          contact.customerCategory = act.contactCategory;
          summary.push(`Updated category to ${act.contactCategory}`);
        } else if (act.type === 'internal_note' && act.noteText && conv) {
          this.addInternalNote(conv.id, `[Automation: ${auto.name}] ${act.noteText}`, systemActor);
          summary.push('Added internal note');
        } else if (act.type === 'notify_admin') {
          this.appendAudit({
            actor: systemActor,
            action: 'whatsapp.automation_admin_alert',
            resourceType: 'whatsapp_automation',
            resourceId: auto.id,
            metadata: {
              triggerEvent: input.triggerEvent,
              contactId: contact?.id || null,
              orderId: input.orderId || null,
            },
          });
          summary.push('Notified admin in audit & alerts feed');
        } else if (act.type === 'send_template' && act.templateId && conv) {
          const sendRes = await this.sendConversationMessage(
            {
              conversationId: conv.id,
              messageType: 'template',
              templateId: act.templateId,
              templateVariables: (act.templateVariables || []).map((v) =>
                v
                  .replaceAll('{{customer_name}}', contact?.name || 'Customer')
                  .replaceAll('{{order_id}}', input.orderId || '')
              ),
            },
            systemActor
          );
          if (sendRes.ok) {
            summary.push(`Sent approved template (${act.templateId})`);
          } else {
            failedError = sendRes.error;
            summary.push(`Template send failed: ${sendRes.error}`);
          }
        }
      }

      const log: WhatsAppAutomationLogRecord = {
        id: uuid(),
        automationId: auto.id,
        automationName: auto.name,
        triggerEvent: input.triggerEvent,
        contactId: contact?.id || null,
        conversationId: conv?.id || null,
        orderId: input.orderId || null,
        status: failedError ? 'failed' : 'executed',
        retryAttempt: 0,
        actionsSummary: summary,
        errorMessage: failedError,
        createdAt: new Date().toISOString(),
      };
      auto.executionCount += 1;
      auto.lastExecutedAt = log.createdAt;
      this.state.automationLogs.unshift(log);
      if (this.state.automationLogs.length > 2000) this.state.automationLogs.length = 2000;
      logs.push(log);
      this.emitEvent('automation_executed', { automationId: auto.id, status: log.status });
    }

    if (matching.length > 0) this.persistState();
    return { matched: matching.length, logs };
  }

  // =========================================================================
  // CRM TASKS & FOLLOW-UP MANAGEMENT
  // =========================================================================

  public listTasks(filters?: { status?: string; assignedAgentId?: string; taskType?: string }): WhatsAppTaskRecord[] {
    let list = this.state.tasks.map((t) => {
      const contact = t.contactId ? this.state.contacts.find((c) => c.id === t.contactId) : null;
      const agent = t.assignedAgentId
        ? this.state.agents.find((a) => a.id === t.assignedAgentId || a.userId === t.assignedAgentId)
        : null;
      return {
        ...t,
        contactName: contact?.name,
        contactPhone: contact?.phoneE164,
        assignedAgentName: agent?.name || null,
      };
    });

    if (filters?.status && filters.status !== 'all') {
      list = list.filter((t) => t.status === filters.status);
    }
    if (filters?.assignedAgentId && filters.assignedAgentId !== 'all') {
      list = list.filter((t) => t.assignedAgentId === filters.assignedAgentId);
    }
    if (filters?.taskType && filters.taskType !== 'all') {
      list = list.filter((t) => t.taskType === filters.taskType);
    }
    return list.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  public createTask(
    input: {
      contactId?: string | null;
      conversationId?: string | null;
      orderId?: string | null;
      title: string;
      description?: string;
      taskType?: WhatsAppTaskType;
      priority?: WhatsAppPriority;
      assignedAgentId?: string | null;
      dueAt?: string | null;
    },
    actor: WhatsAppActor
  ): { ok: true; task: WhatsAppTaskRecord } | { ok: false; status: number; error: string } {
    const title = String(input.title || '').trim();
    if (!title) return { ok: false, status: 400, error: 'Task title is required.' };
    const nowIso = new Date().toISOString();
    const task: WhatsAppTaskRecord = {
      id: uuid(),
      contactId: input.contactId || null,
      conversationId: input.conversationId || null,
      orderId: input.orderId || null,
      title: title.slice(0, 200),
      description: String(input.description || '').slice(0, 1000),
      taskType: input.taskType || 'follow_up',
      priority: input.priority || 'normal',
      status: 'open',
      assignedAgentId: input.assignedAgentId || null,
      dueAt: input.dueAt || null,
      completedAt: null,
      createdBy: actor.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.state.tasks.unshift(task);
    this.persistState();
    this.emitEvent('task_updated', { taskId: task.id, status: task.status });
    return { ok: true, task };
  }

  public updateTask(
    taskId: string,
    updates: {
      status?: WhatsAppTaskStatus;
      priority?: WhatsAppPriority;
      assignedAgentId?: string | null;
      dueAt?: string | null;
      description?: string;
    },
    actor: WhatsAppActor
  ): { ok: true; task: WhatsAppTaskRecord } | { ok: false; status: number; error: string } {
    const task = this.state.tasks.find((t) => t.id === taskId);
    if (!task) return { ok: false, status: 404, error: 'CRM task not found.' };
    const nowIso = new Date().toISOString();
    if (updates.status) {
      task.status = updates.status;
      task.completedAt = updates.status === 'completed' ? nowIso : null;
    }
    if (updates.priority) task.priority = updates.priority;
    if (updates.assignedAgentId !== undefined) task.assignedAgentId = updates.assignedAgentId;
    if (updates.dueAt !== undefined) task.dueAt = updates.dueAt;
    if (updates.description !== undefined) task.description = String(updates.description).slice(0, 1000);
    task.updatedAt = nowIso;
    this.appendAudit({
      actor,
      action: 'whatsapp.task_updated',
      resourceType: 'whatsapp_task',
      resourceId: task.id,
      metadata: { status: task.status, priority: task.priority },
    });
    this.persistState();
    this.emitEvent('task_updated', { taskId: task.id, status: task.status });
    return { ok: true, task };
  }

  // =========================================================================
  // ANALYTICS DASHBOARD & XLSX/CSV REPORT EXPORTS
  // =========================================================================

  private resolveDateBounds(preset: string, customFrom?: string, customTo?: string): { fromMs: number; toMs: number; fromIso: string; toIso: string } {
    const now = new Date();
    const endOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));
    const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));

    let fromMs = startOfToday.getTime() - 29 * 86_400_000;
    let toMs = endOfToday.getTime();

    if (preset === 'today') {
      fromMs = startOfToday.getTime();
    } else if (preset === 'yesterday') {
      fromMs = startOfToday.getTime() - 86_400_000;
      toMs = startOfToday.getTime() - 1;
    } else if (preset === '7d') {
      fromMs = startOfToday.getTime() - 6 * 86_400_000;
    } else if (preset === '30d') {
      fromMs = startOfToday.getTime() - 29 * 86_400_000;
    } else if (preset === 'custom' && customFrom) {
      const f = Date.parse(customFrom);
      const t = customTo ? Date.parse(`${customTo}T23:59:59.999Z`) : endOfToday.getTime();
      if (!Number.isNaN(f)) fromMs = f;
      if (!Number.isNaN(t)) toMs = t;
    }

    return {
      fromMs,
      toMs,
      fromIso: new Date(fromMs).toISOString(),
      toIso: new Date(toMs).toISOString(),
    };
  }

  public getDashboardAnalytics(params?: {
    preset?: string;
    from?: string;
    to?: string;
  }): WhatsAppDashboardAnalytics {
    const preset = params?.preset || '30d';
    const bounds = this.resolveDateBounds(preset, params?.from, params?.to);

    const inRange = (iso?: string | null) => {
      if (!iso) return false;
      const ms = Date.parse(iso);
      return ms >= bounds.fromMs && ms <= bounds.toMs;
    };

    const msgsInRange = this.state.messages.filter((m) => inRange(m.createdAt));
    const sentMsgs = msgsInRange.filter((m) => m.direction === 'outbound');
    const receivedMsgs = msgsInRange.filter((m) => m.direction === 'inbound');
    const deliveredMsgs = sentMsgs.filter((m) => m.status === 'delivered' || m.status === 'read');
    const readMsgs = sentMsgs.filter((m) => m.status === 'read');
    const failedMsgs = sentMsgs.filter((m) => m.status === 'failed');

    const convs = this.state.conversations;
    const activeConvs = convs.filter((c) => c.status === 'open' || c.status === 'pending_reply');
    const unreadTotal = convs.reduce((acc, c) => acc + c.unreadCount, 0);
    const pendingReplies = convs.filter((c) => c.status === 'pending_reply').length;
    const resolvedConvs = convs.filter((c) => c.status === 'resolved' || c.status === 'closed').length;

    const totalContacts = this.state.contacts.length;
    const convertedContacts = this.state.contacts.filter((c) => c.totalOrders > 0).length;
    const optedInContacts = this.state.contacts.filter((c) => c.consentStatus === 'opted_in').length;
    const attributedRevenue = this.state.campaigns.reduce((s, c) => s + c.attributedRevenue, 0);

    const campSentTotal = this.state.campaigns.reduce((s, c) => s + c.sentCount, 0);
    const campDeliveredTotal = this.state.campaigns.reduce((s, c) => s + c.deliveredCount, 0);

    const campaignDeliveryRate =
      campSentTotal > 0
        ? Math.round((campDeliveredTotal / campSentTotal) * 1000) / 10
        : sentMsgs.length > 0
          ? Math.round((deliveredMsgs.length / sentMsgs.length) * 1000) / 10
          : 0;
    const readRate =
      sentMsgs.length > 0 ? Math.round((readMsgs.length / sentMsgs.length) * 1000) / 10 : 0;
    const customerConversionRate =
      totalContacts > 0 ? Math.round((convertedContacts / totalContacts) * 1000) / 10 : 0;

    // Daily trend buckets
    const buckets = new Map<
      string,
      { date: string; sent: number; received: number; delivered: number; read: number; failed: number }
    >();
    for (const m of msgsInRange) {
      const day = m.createdAt.slice(0, 10);
      const b = buckets.get(day) || { date: day, sent: 0, received: 0, delivered: 0, read: 0, failed: 0 };
      if (m.direction === 'inbound') b.received += 1;
      else if (m.direction === 'outbound') {
        b.sent += 1;
        if (m.status === 'delivered' || m.status === 'read') b.delivered += 1;
        if (m.status === 'read') b.read += 1;
        if (m.status === 'failed') b.failed += 1;
      }
      buckets.set(day, b);
    }
    const dailyTrend = Array.from(buckets.values()).sort((a, b) => a.date.localeCompare(b.date));

    const agentPerformance = this.state.agents.map((a) => ({
      agentId: a.id,
      agentName: a.name,
      crmRole: a.crmRole,
      assignedConversations: convs.filter((c) => c.assignedAgentId === a.id || c.assignedAgentId === a.userId).length,
      resolvedConversations: convs.filter(
        (c) => (c.assignedAgentId === a.id || c.assignedAgentId === a.userId) && (c.status === 'resolved' || c.status === 'closed')
      ).length,
      messagesSent: sentMsgs.filter((m) => m.senderAgentId === a.id || m.senderAgentId === a.userId).length,
      openTasks: this.state.tasks.filter(
        (t) => (t.assignedAgentId === a.id || t.assignedAgentId === a.userId) && t.status !== 'completed' && t.status !== 'cancelled'
      ).length,
      completedTasks: this.state.tasks.filter(
        (t) => (t.assignedAgentId === a.id || t.assignedAgentId === a.userId) && t.status === 'completed'
      ).length,
    }));

    const campaignSummary = this.state.campaigns.map((c) => ({
      id: c.id,
      name: c.name,
      status: c.status,
      totalRecipients: c.totalRecipients,
      sentCount: c.sentCount,
      deliveredCount: c.deliveredCount,
      readCount: c.readCount,
      failedCount: c.failedCount,
      deliveryRate: c.sentCount > 0 ? Math.round((c.deliveredCount / c.sentCount) * 1000) / 10 : 0,
      readRate: c.sentCount > 0 ? Math.round((c.readCount / c.sentCount) * 1000) / 10 : 0,
      attributedRevenue: c.attributedRevenue,
    }));

    return {
      dateRange: { preset, from: bounds.fromIso, to: bounds.toIso },
      kpis: {
        totalContacts,
        totalConversations: convs.length,
        activeConversations: activeConvs.length,
        unreadMessages: unreadTotal,
        pendingCustomerReplies: pendingReplies,
        resolvedConversations: resolvedConvs,
        totalMessagesSent: sentMsgs.length,
        totalMessagesReceived: receivedMsgs.length,
        campaignDeliveryRate,
        readRate,
        failedMessages: failedMsgs.length,
        customerConversionRate,
        optedInContacts,
        suppressedContacts: this.state.suppressionList.length,
        attributedRevenue,
      },
      dailyTrend,
      agentPerformance,
      campaignSummary,
    };
  }

  public async exportReport(
    input: {
      reportType:
        | 'agent_performance'
        | 'campaign_performance'
        | 'customer_engagement'
        | 'message_delivery'
        | 'failed_messages';
      format: 'xlsx' | 'csv';
      preset?: string;
      from?: string;
      to?: string;
    },
    actor: WhatsAppActor
  ): Promise<{ filename: string; contentType: string; buffer: Buffer }> {
    const analytics = this.getDashboardAnalytics({
      preset: input.preset || '30d',
      from: input.from,
      to: input.to,
    });

    const wb = new ExcelJS.Workbook();
    wb.creator = 'Javed Electronics WhatsApp CRM';
    wb.created = new Date();
    const ws = wb.addWorksheet(input.reportType.slice(0, 31));

    if (input.reportType === 'agent_performance') {
      ws.columns = [
        { header: 'Agent Name', key: 'agentName', width: 24 },
        { header: 'CRM Role', key: 'crmRole', width: 18 },
        { header: 'Assigned Conversations', key: 'assignedConversations', width: 22 },
        { header: 'Resolved Conversations', key: 'resolvedConversations', width: 22 },
        { header: 'Messages Sent', key: 'messagesSent', width: 16 },
        { header: 'Open Tasks', key: 'openTasks', width: 14 },
        { header: 'Completed Tasks', key: 'completedTasks', width: 16 },
      ];
      ws.addRows(analytics.agentPerformance);
    } else if (input.reportType === 'campaign_performance') {
      ws.columns = [
        { header: 'Campaign Name', key: 'name', width: 28 },
        { header: 'Status', key: 'status', width: 16 },
        { header: 'Total Recipients', key: 'totalRecipients', width: 16 },
        { header: 'Sent', key: 'sentCount', width: 12 },
        { header: 'Delivered', key: 'deliveredCount', width: 12 },
        { header: 'Read', key: 'readCount', width: 12 },
        { header: 'Failed', key: 'failedCount', width: 12 },
        { header: 'Delivery Rate (%)', key: 'deliveryRate', width: 18 },
        { header: 'Read Rate (%)', key: 'readRate', width: 15 },
        { header: 'Attributed Revenue (INR)', key: 'attributedRevenue', width: 22 },
      ];
      ws.addRows(analytics.campaignSummary);
    } else if (input.reportType === 'customer_engagement') {
      ws.columns = [
        { header: 'Customer Name', key: 'name', width: 24 },
        { header: 'WhatsApp Number', key: 'phoneE164', width: 18 },
        { header: 'Category', key: 'customerCategory', width: 14 },
        { header: 'Consent Status', key: 'consentStatus', width: 16 },
        { header: 'Total Orders', key: 'totalOrders', width: 14 },
        { header: 'Total Spend (INR)', key: 'totalPurchaseValue', width: 18 },
        { header: 'Last Interaction', key: 'lastInteractionAt', width: 24 },
      ];
      ws.addRows(this.state.contacts);
    } else if (input.reportType === 'failed_messages') {
      ws.columns = [
        { header: 'Timestamp (UTC)', key: 'createdAt', width: 24 },
        { header: 'Contact ID', key: 'contactId', width: 38 },
        { header: 'Type', key: 'messageType', width: 14 },
        { header: 'Template', key: 'templateName', width: 22 },
        { header: 'Error Code', key: 'errorCode', width: 18 },
        { header: 'Error Message', key: 'errorMessage', width: 42 },
      ];
      ws.addRows(this.state.messages.filter((m) => m.status === 'failed'));
    } else {
      ws.columns = [
        { header: 'Date', key: 'date', width: 14 },
        { header: 'Sent', key: 'sent', width: 12 },
        { header: 'Received', key: 'received', width: 12 },
        { header: 'Delivered', key: 'delivered', width: 12 },
        { header: 'Read', key: 'read', width: 12 },
        { header: 'Failed', key: 'failed', width: 12 },
      ];
      ws.addRows(analytics.dailyTrend);
    }

    const stamp = new Date().toISOString().slice(0, 10);
    let buffer: Buffer;
    let contentType: string;
    let filename: string;

    if (input.format === 'csv') {
      const csvBuf = await wb.csv.writeBuffer();
      buffer = Buffer.from(csvBuf);
      contentType = 'text/csv; charset=utf-8';
      filename = `javed-whatsapp-${input.reportType}-${stamp}.csv`;
    } else {
      const xlsxBuf = await wb.xlsx.writeBuffer();
      buffer = Buffer.from(xlsxBuf);
      contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      filename = `javed-whatsapp-${input.reportType}-${stamp}.xlsx`;
    }

    this.appendAudit({
      actor,
      action: 'whatsapp.report_exported',
      resourceType: 'whatsapp_report',
      metadata: { reportType: input.reportType, format: input.format, filename },
    });
    this.persistState();

    return { filename, contentType, buffer };
  }
}

export const whatsappCrmService = new WhatsAppCrmEngine();
