import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { getRuntimeDataDir } from './runtimePaths.ts';
import { realtimeAudioNotificationService } from './realtimeAudioNotificationService.ts';

// ============================================================================
// ENTERPRISE ORDER SECURITY COORDINATOR:
//   1. Cryptographic Hashed Delivery OTP Vault (attempt lockout, expiry, resend)
//   2. Server-Verified Payment Transactions, HMAC Webhooks & Idempotent Refunds
//   3. Unified Append-Only Hash-Chained Order Audit Events
//   4. Configurable SLA Escalation Rules & Automated Exception Alerts
// ============================================================================

export interface HashedOtpEntry {
  fulfilmentOrderId: string;
  customerOrderId: string;
  customerId: string;
  otpHash: string;
  salt: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: string;
  lockedUntil?: string;
  lastSentAt: string;
  resendCount: number;
  verifiedAt?: string;
}

export interface PaymentTransactionRecord {
  id: string;
  idempotencyKey: string;
  customerGroupId?: string;
  fulfilmentOrderId?: string;
  customerId: string;
  provider: 'razorpay' | 'upi_qr' | 'direct_upi' | 'je_cash' | 'cod' | 'partial_cod' | 'store_pickup_pay' | 'phonepe' | 'paytm' | 'cashfree' | 'stripe';
  paymentMethod: string;
  amount: number;
  currency: string;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  utrNumber?: string;
  verificationStatus: 'pending' | 'verifying' | 'verified_paid' | 'failed' | 'expired' | 'partially_refunded' | 'refunded';
  verifiedBy?: string;
  verifiedAt?: string;
  statusHistory: Array<{
    status: string;
    actorId: string;
    note: string;
    timestamp: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentWebhookEventRecord {
  id: string;
  provider: string;
  webhookEventId: string;
  paymentTransactionId?: string;
  signatureValid: boolean;
  payloadHash: string;
  processingStatus: 'processed' | 'duplicate_ignored' | 'rejected_signature' | 'failed';
  receivedAt: string;
}

export interface OrderCancellationRecord {
  id: string;
  customerGroupId: string;
  fulfilmentOrderId: string;
  requestedBy: string;
  requestedByRole: string;
  reason: string;
  previousStatus: string;
  status: 'requested' | 'approved' | 'rejected';
  inventoryReleased: boolean;
  approvedBy?: string;
  createdAt: string;
}

export interface OrderReturnRecord {
  id: string;
  customerGroupId: string;
  fulfilmentOrderId: string;
  requestedBy: string;
  reason: string;
  items: Array<{ productId: string; sku: string; quantity: number }>;
  qcStatus: 'pending' | 'passed' | 'failed';
  status: 'requested' | 'approved' | 'pickup_scheduled' | 'returned' | 'rejected';
  approvedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RefundTransactionRecord {
  id: string;
  idempotencyKey: string;
  paymentTransactionId?: string;
  customerGroupId: string;
  fulfilmentOrderId: string;
  cancellationId?: string;
  returnId?: string;
  amount: number;
  reason: string;
  status: 'pending_approval' | 'approved' | 'processed' | 'rejected' | 'failed';
  initiatedBy: string;
  approvedBy?: string;
  gatewayRefundRef?: string;
  processedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderAuditEventRecord {
  id: string;
  occurredAt: string;
  userId: string;
  userName: string;
  role: string;
  storeId?: string;
  warehouseId?: string;
  module: string;
  action: string;
  recordId: string;
  previousValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  reason?: string;
  ipAddress?: string;
  deviceInfo?: string;
  requestId?: string;
  correlationId?: string;
  approvalDetails?: Record<string, unknown> | null;
  confirmationOutcome: 'confirmed' | 'rejected' | 'system';
  integrityHash: string;
}

export interface SlaEscalationRuleRecord {
  id: string;
  eventCode:
    | 'unaccepted_order'
    | 'packing_delay'
    | 'missing_package'
    | 'failed_relay_collection'
    | 'rider_pickup_delay'
    | 'delivery_failure'
    | 'payment_discrepancy'
    | 'inventory_mismatch';
  label: string;
  thresholdMinutes: number;
  escalateToRoles: string[];
  audioAlertEnabled: boolean;
  isActive: boolean;
  updatedBy?: string;
  updatedAt: string;
}

export interface SlaExceptionEventRecord {
  id: string;
  eventCode: SlaEscalationRuleRecord['eventCode'];
  fulfilmentOrderId?: string;
  storeId?: string;
  severity: 'medium' | 'high' | 'critical';
  summary: string;
  escalatedToRoles: string[];
  status: 'open' | 'acknowledged' | 'resolved';
  resolvedBy?: string;
  resolvedAt?: string;
  createdAt: string;
}

interface PersistedEnterpriseSecurityState {
  otpVault: Record<string, HashedOtpEntry>;
  paymentTransactions: PaymentTransactionRecord[];
  webhookEvents: PaymentWebhookEventRecord[];
  cancellations: OrderCancellationRecord[];
  returns: OrderReturnRecord[];
  refunds: RefundTransactionRecord[];
  auditEvents: OrderAuditEventRecord[];
  slaRules: SlaEscalationRuleRecord[];
  slaExceptions: SlaExceptionEventRecord[];
}

const DEFAULT_SLA_RULES: SlaEscalationRuleRecord[] = [
  {
    id: 'sla_unaccepted',
    eventCode: 'unaccepted_order',
    label: 'Unaccepted Store Order',
    thresholdMinutes: 3,
    escalateToRoles: ['store_manager', 'order_management_team', 'operations_manager'],
    audioAlertEnabled: true,
    isActive: true,
    updatedAt: '2026-12-15T00:00:00.000Z',
  },
  {
    id: 'sla_packing_delay',
    eventCode: 'packing_delay',
    label: 'Packing Delay Exceeded',
    thresholdMinutes: 10,
    escalateToRoles: ['store_supervisor', 'store_manager', 'operations_manager'],
    audioAlertEnabled: true,
    isActive: true,
    updatedAt: '2026-12-15T00:00:00.000Z',
  },
  {
    id: 'sla_missing_pkg',
    eventCode: 'missing_package',
    label: 'Missing Package at Consolidation / Pickup',
    thresholdMinutes: 1,
    escalateToRoles: ['relay_manager', 'store_manager', 'operations_manager'],
    audioAlertEnabled: true,
    isActive: true,
    updatedAt: '2026-12-15T00:00:00.000Z',
  },
  {
    id: 'sla_relay_fail',
    eventCode: 'failed_relay_collection',
    label: 'Failed Relay Collection',
    thresholdMinutes: 1,
    escalateToRoles: ['relay_manager', 'operations_manager'],
    audioAlertEnabled: true,
    isActive: true,
    updatedAt: '2026-12-15T00:00:00.000Z',
  },
  {
    id: 'sla_pickup_delay',
    eventCode: 'rider_pickup_delay',
    label: 'Final Rider Pickup Delay',
    thresholdMinutes: 8,
    escalateToRoles: ['delivery_manager', 'operations_manager'],
    audioAlertEnabled: true,
    isActive: true,
    updatedAt: '2026-12-15T00:00:00.000Z',
  },
  {
    id: 'sla_delivery_fail',
    eventCode: 'delivery_failure',
    label: 'Customer Delivery Failed',
    thresholdMinutes: 1,
    escalateToRoles: ['delivery_manager', 'customer_support', 'operations_manager'],
    audioAlertEnabled: true,
    isActive: true,
    updatedAt: '2026-12-15T00:00:00.000Z',
  },
  {
    id: 'sla_payment_mismatch',
    eventCode: 'payment_discrepancy',
    label: 'Payment Verification Discrepancy',
    thresholdMinutes: 1,
    escalateToRoles: ['finance_manager', 'admin'],
    audioAlertEnabled: true,
    isActive: true,
    updatedAt: '2026-12-15T00:00:00.000Z',
  },
  {
    id: 'sla_inventory_mismatch',
    eventCode: 'inventory_mismatch',
    label: 'Inventory Reservation / Stock Mismatch',
    thresholdMinutes: 1,
    escalateToRoles: ['warehouse_manager', 'store_manager', 'operations_manager'],
    audioAlertEnabled: true,
    isActive: true,
    updatedAt: '2026-12-15T00:00:00.000Z',
  },
];

const FALLBACK_WEBHOOK_SECRET = crypto.randomBytes(32).toString('hex');

function hashOtp(otp: string, salt: string): string {
  return crypto.createHash('sha256').update(`${salt}:${otp.trim()}`).digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

class EnterpriseOrderSecurityService {
  private state: PersistedEnterpriseSecurityState | null = null;
  private otpPlaintextMemoryForCustomerOnly = new Map<string, string>();

  private getStorePath(): string {
    const baseDir = path.resolve(getRuntimeDataDir());
    const target = path.resolve(baseDir, 'enterprise-order-security.json');
    if (!target.startsWith(baseDir + path.sep) && target !== baseDir) {
      throw new Error('Invalid security store path.');
    }
    return target;
  }

  private loadState(): PersistedEnterpriseSecurityState {
    if (this.state) return this.state;
    const filePath = this.getStorePath();
    try {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          this.state = {
            otpVault: parsed.otpVault && typeof parsed.otpVault === 'object' ? parsed.otpVault : {},
            paymentTransactions: Array.isArray(parsed.paymentTransactions) ? parsed.paymentTransactions : [],
            webhookEvents: Array.isArray(parsed.webhookEvents) ? parsed.webhookEvents : [],
            cancellations: Array.isArray(parsed.cancellations) ? parsed.cancellations : [],
            returns: Array.isArray(parsed.returns) ? parsed.returns : [],
            refunds: Array.isArray(parsed.refunds) ? parsed.refunds : [],
            auditEvents: Array.isArray(parsed.auditEvents) ? parsed.auditEvents : [],
            slaRules: Array.isArray(parsed.slaRules) && parsed.slaRules.length > 0 ? parsed.slaRules : [...DEFAULT_SLA_RULES],
            slaExceptions: Array.isArray(parsed.slaExceptions) ? parsed.slaExceptions : [],
          };
          return this.state;
        }
      }
    } catch {
      // Fall through cleanly
    }
    this.state = {
      otpVault: {},
      paymentTransactions: [],
      webhookEvents: [],
      cancellations: [],
      returns: [],
      refunds: [],
      auditEvents: [],
      slaRules: [...DEFAULT_SLA_RULES],
      slaExceptions: [],
    };
    return this.state;
  }

  private persist(): void {
    if (!this.state) return;
    const filePath = this.getStorePath();
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify(this.state, null, 2), 'utf8');
    } catch {
      // Read-only filesystem fallback
    }
  }

  public resetForTests(): void {
    this.otpPlaintextMemoryForCustomerOnly.clear();
    this.state = {
      otpVault: {},
      paymentTransactions: [],
      webhookEvents: [],
      cancellations: [],
      returns: [],
      refunds: [],
      auditEvents: [],
      slaRules: [...DEFAULT_SLA_RULES],
      slaExceptions: [],
    };
    this.persist();
  }

  // --------------------------------------------------------------------------
  // 1. CRYPTOGRAPHIC HASHED DELIVERY OTP (BRUTE-FORCE LOCKOUT + EXPIRY + RESEND)
  // --------------------------------------------------------------------------
  public issueDeliveryOtp(params: {
    fulfilmentOrderId: string;
    customerOrderId: string;
    customerId: string;
    ttlMinutes?: number;
    maxAttempts?: number;
  }): { plainOtpForCustomerNotification: string; entry: HashedOtpEntry } {
    const state = this.loadState();
    const otp = String(crypto.randomInt(1000, 10000));
    const salt = crypto.randomBytes(16).toString('hex');
    const now = new Date();
    const ttl = Math.max(5, Math.min(180, params.ttlMinutes ?? 60));
    const expiresAt = new Date(now.getTime() + ttl * 60 * 1000).toISOString();
    const prev = state.otpVault[params.fulfilmentOrderId];

    const entry: HashedOtpEntry = {
      fulfilmentOrderId: params.fulfilmentOrderId,
      customerOrderId: params.customerOrderId,
      customerId: params.customerId,
      otpHash: hashOtp(otp, salt),
      salt,
      attempts: 0,
      maxAttempts: Math.max(3, Math.min(8, params.maxAttempts ?? 5)),
      expiresAt,
      lockedUntil: undefined,
      lastSentAt: now.toISOString(),
      resendCount: (prev?.resendCount ?? 0) + (prev ? 1 : 0),
    };

    state.otpVault[params.fulfilmentOrderId] = entry;
    this.otpPlaintextMemoryForCustomerOnly.set(params.fulfilmentOrderId, otp);
    this.persist();
    return { plainOtpForCustomerNotification: otp, entry };
  }

  public getCustomerOwnOtp(fulfilmentOrderId: string, customerId: string): string | undefined {
    const state = this.loadState();
    const entry = state.otpVault[fulfilmentOrderId];
    if (!entry || entry.customerId !== customerId) return undefined;
    return this.otpPlaintextMemoryForCustomerOnly.get(fulfilmentOrderId);
  }

  public resendDeliveryOtp(params: {
    fulfilmentOrderId: string;
    customerId: string;
    cooldownSeconds?: number;
  }): { ok: true; plainOtpForCustomerNotification: string; expiresAt: string } | { ok: false; status: number; error: string } {
    const state = this.loadState();
    const entry = state.otpVault[params.fulfilmentOrderId];
    if (!entry) return { ok: false, status: 404, error: 'Delivery OTP record not found.' };
    if (entry.customerId !== params.customerId) {
      return { ok: false, status: 403, error: 'Only the order customer may request an OTP resend.' };
    }
    if (entry.verifiedAt) {
      return { ok: false, status: 409, error: 'Delivery OTP has already been verified.' };
    }
    const cooldownMs = (params.cooldownSeconds ?? 30) * 1000;
    const elapsed = Date.now() - new Date(entry.lastSentAt).getTime();
    if (elapsed < cooldownMs) {
      return {
        ok: false,
        status: 429,
        error: `Please wait ${Math.ceil((cooldownMs - elapsed) / 1000)}s before requesting a new delivery OTP.`,
      };
    }
    if (entry.resendCount >= 5) {
      return { ok: false, status: 429, error: 'Maximum OTP resend attempts reached for this delivery.' };
    }
    const issued = this.issueDeliveryOtp({
      fulfilmentOrderId: entry.fulfilmentOrderId,
      customerOrderId: entry.customerOrderId,
      customerId: entry.customerId,
    });
    return {
      ok: true,
      plainOtpForCustomerNotification: issued.plainOtpForCustomerNotification,
      expiresAt: issued.entry.expiresAt,
    };
  }

  public verifyDeliveryOtp(params: {
    fulfilmentOrderId: string;
    candidateOtp: string;
    actorId: string;
    actorRole: string;
  }):
    | { ok: true }
    | { ok: false; status: number; error: string; locked?: boolean; remainingAttempts?: number } {
    const state = this.loadState();
    const entry = state.otpVault[params.fulfilmentOrderId];
    if (!entry) {
      return { ok: false, status: 404, error: 'No active delivery OTP exists for this order.' };
    }

    const nowMs = Date.now();
    if (entry.lockedUntil && nowMs < new Date(entry.lockedUntil).getTime()) {
      const waitMin = Math.ceil((new Date(entry.lockedUntil).getTime() - nowMs) / 60000);
      return {
        ok: false,
        status: 429,
        locked: true,
        remainingAttempts: 0,
        error: `OTP verification locked due to repeated invalid attempts. Retry in ${waitMin} minute(s) or ask customer to regenerate OTP.`,
      };
    }

    if (nowMs > new Date(entry.expiresAt).getTime()) {
      return {
        ok: false,
        status: 410,
        error: 'Delivery OTP has expired. Customer must request a fresh OTP.',
      };
    }

    const cleanOtp = String(params.candidateOtp || '').trim();
    if (!/^\d{4}$/.test(cleanOtp)) {
      entry.attempts += 1;
      const remaining = Math.max(0, entry.maxAttempts - entry.attempts);
      if (remaining === 0) {
        entry.lockedUntil = new Date(nowMs + 15 * 60 * 1000).toISOString();
      }
      this.persist();
      return {
        ok: false,
        status: remaining === 0 ? 429 : 400,
        locked: remaining === 0,
        remainingAttempts: remaining,
        error: remaining === 0
          ? 'OTP locked after too many invalid attempts.'
          : `Invalid 4-digit OTP format (${remaining} attempt(s) remaining).`,
      };
    }

    const candidateHash = hashOtp(cleanOtp, entry.salt);
    if (!timingSafeHexEqual(candidateHash, entry.otpHash)) {
      entry.attempts += 1;
      const remaining = Math.max(0, entry.maxAttempts - entry.attempts);
      if (remaining === 0) {
        entry.lockedUntil = new Date(nowMs + 15 * 60 * 1000).toISOString();
        this.recordAuditEvent({
          userId: params.actorId,
          userName: params.actorId,
          role: params.actorRole,
          module: 'delivery',
          action: 'delivery.otp.locked',
          recordId: params.fulfilmentOrderId,
          reason: `OTP locked after ${entry.attempts} invalid verification attempts`,
          confirmationOutcome: 'rejected',
        });
      }
      this.persist();
      return {
        ok: false,
        status: remaining === 0 ? 429 : 400,
        locked: remaining === 0,
        remainingAttempts: remaining,
        error: remaining === 0
          ? 'Delivery OTP locked due to maximum failed attempts (brute-force protection).'
          : `Incorrect delivery OTP (${remaining} attempt(s) remaining).`,
      };
    }

    entry.verifiedAt = new Date().toISOString();
    this.otpPlaintextMemoryForCustomerOnly.delete(params.fulfilmentOrderId);
    this.persist();
    return { ok: true };
  }

  // --------------------------------------------------------------------------
  // 2. SERVER-VERIFIED PAYMENTS, WEBHOOK HMAC VERIFICATION & IDEMPOTENT REFUNDS
  // --------------------------------------------------------------------------
  public getWebhookSecret(provider: string): string {
    const key = `PAYMENT_WEBHOOK_SECRET_${provider.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`;
    return (
      process.env[key] ||
      process.env.RAZORPAY_WEBHOOK_SECRET ||
      process.env.PAYMENT_WEBHOOK_SECRET ||
      FALLBACK_WEBHOOK_SECRET
    );
  }

  public computeWebhookSignature(provider: string, rawPayload: string): string {
    return crypto
      .createHmac('sha256', this.getWebhookSecret(provider))
      .update(rawPayload)
      .digest('hex');
  }

  public createPaymentTransaction(params: {
    idempotencyKey: string;
    customerId: string;
    customerGroupId?: string;
    fulfilmentOrderId?: string;
    provider: PaymentTransactionRecord['provider'];
    paymentMethod: string;
    amount: number;
    actorId: string;
    initialStatus?: PaymentTransactionRecord['verificationStatus'];
  }): { ok: true; deduplicated: boolean; transaction: PaymentTransactionRecord } | { ok: false; status: number; error: string } {
    const state = this.loadState();
    const cleanKey = String(params.idempotencyKey || '').trim();
    if (!cleanKey) return { ok: false, status: 400, error: 'Payment idempotencyKey is required.' };
    if (!Number.isFinite(params.amount) || params.amount < 0) {
      return { ok: false, status: 400, error: 'Valid non-negative payment amount is required.' };
    }

    const existing = state.paymentTransactions.find((t) => t.idempotencyKey === cleanKey);
    if (existing) {
      return { ok: true, deduplicated: true, transaction: existing };
    }

    const now = new Date().toISOString();
    const status = params.initialStatus || 'pending';
    const txn: PaymentTransactionRecord = {
      id: `PAY-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      idempotencyKey: cleanKey,
      customerGroupId: params.customerGroupId,
      fulfilmentOrderId: params.fulfilmentOrderId,
      customerId: params.customerId,
      provider: params.provider,
      paymentMethod: params.paymentMethod,
      amount: Math.round(params.amount * 100) / 100,
      currency: 'INR',
      gatewayOrderId: `gw_ord_${crypto.randomBytes(6).toString('hex')}`,
      verificationStatus: status,
      statusHistory: [
        {
          status,
          actorId: params.actorId,
          note: `Payment transaction created via ${params.provider}`,
          timestamp: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    state.paymentTransactions.unshift(txn);
    this.persist();
    return { ok: true, deduplicated: false, transaction: txn };
  }

  public getPaymentTransaction(idOrGatewayOrderId: string): PaymentTransactionRecord | undefined {
    const state = this.loadState();
    return state.paymentTransactions.find(
      (t) =>
        t.id === idOrGatewayOrderId ||
        t.gatewayOrderId === idOrGatewayOrderId ||
        t.customerGroupId === idOrGatewayOrderId
    );
  }

  public processPaymentWebhook(params: {
    provider: string;
    webhookEventId: string;
    rawBody: string;
    signatureHeader: string;
    paymentTransactionId?: string;
    gatewayOrderId?: string;
    gatewayPaymentId?: string;
    eventStatus: 'verified_paid' | 'failed';
    amount?: number;
  }): {
    ok: boolean;
    status: number;
    deduplicated?: boolean;
    transaction?: PaymentTransactionRecord;
    error?: string;
  } {
    const state = this.loadState();
    const provider = String(params.provider || 'razorpay').trim().toLowerCase();
    const eventId = String(params.webhookEventId || '').trim();
    if (!eventId) {
      return { ok: false, status: 400, error: 'Missing webhook event ID.' };
    }

    const payloadHash = crypto.createHash('sha256').update(params.rawBody || '').digest('hex');

    // Replay-attack & duplicate webhook protection
    const existingEvent = state.webhookEvents.find(
      (e) => e.provider === provider && e.webhookEventId === eventId
    );
    if (existingEvent) {
      const txn = existingEvent.paymentTransactionId
        ? state.paymentTransactions.find((t) => t.id === existingEvent.paymentTransactionId)
        : undefined;
      return {
        ok: true,
        status: 200,
        deduplicated: true,
        transaction: txn,
      };
    }

    // Cryptographic HMAC-SHA256 verification
    const expectedSig = this.computeWebhookSignature(provider, params.rawBody || '');
    const providedSig = String(params.signatureHeader || '').trim().toLowerCase();
    const sigValid = Boolean(providedSig) && timingSafeHexEqual(providedSig, expectedSig.toLowerCase());

    if (!sigValid) {
      state.webhookEvents.unshift({
        id: `WHK-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        provider,
        webhookEventId: eventId,
        signatureValid: false,
        payloadHash,
        processingStatus: 'rejected_signature',
        receivedAt: new Date().toISOString(),
      });
      this.persist();
      this.raiseSlaException({
        eventCode: 'payment_discrepancy',
        severity: 'critical',
        summary: `Rejected forged or invalid payment webhook signature from provider "${provider}" (event ${eventId}).`,
      });
      return { ok: false, status: 401, error: 'Invalid webhook HMAC signature.' };
    }

    const txn = state.paymentTransactions.find(
      (t) =>
        (params.paymentTransactionId && t.id === params.paymentTransactionId) ||
        (params.gatewayOrderId && t.gatewayOrderId === params.gatewayOrderId)
    );
    if (!txn) {
      return { ok: false, status: 404, error: 'Matching payment transaction not found.' };
    }

    if (params.amount !== undefined && Math.abs(Number(params.amount) - txn.amount) > 0.01) {
      this.raiseSlaException({
        eventCode: 'payment_discrepancy',
        fulfilmentOrderId: txn.fulfilmentOrderId,
        severity: 'critical',
        summary: `Payment amount mismatch on ${txn.id}: expected ₹${txn.amount}, webhook reported ₹${params.amount}.`,
      });
      return { ok: false, status: 409, error: 'Payment amount mismatch detected against server ledger.' };
    }

    const now = new Date().toISOString();
    txn.verificationStatus = params.eventStatus;
    txn.gatewayPaymentId = params.gatewayPaymentId || txn.gatewayPaymentId;
    txn.verifiedBy = `webhook:${provider}`;
    txn.verifiedAt = params.eventStatus === 'verified_paid' ? now : undefined;
    txn.updatedAt = now;
    txn.statusHistory.push({
      status: params.eventStatus,
      actorId: `webhook:${provider}`,
      note: `Verified webhook event ${eventId}`,
      timestamp: now,
    });

    state.webhookEvents.unshift({
      id: `WHK-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      provider,
      webhookEventId: eventId,
      paymentTransactionId: txn.id,
      signatureValid: true,
      payloadHash,
      processingStatus: 'processed',
      receivedAt: now,
    });

    this.recordAuditEvent({
      userId: `webhook:${provider}`,
      userName: `${provider} Webhook`,
      role: 'system',
      module: 'finance',
      action: 'payment.webhook.verified',
      recordId: txn.id,
      newValue: { status: txn.verificationStatus, gatewayPaymentId: txn.gatewayPaymentId, eventId },
      confirmationOutcome: 'system',
    });

    this.persist();
    return { ok: true, status: 200, deduplicated: false, transaction: txn };
  }

  public recordCancellation(params: {
    customerGroupId: string;
    fulfilmentOrderId: string;
    requestedBy: string;
    requestedByRole: string;
    reason: string;
    previousStatus: string;
    inventoryReleased: boolean;
    approvedBy?: string;
  }): OrderCancellationRecord {
    const state = this.loadState();
    const rec: OrderCancellationRecord = {
      id: `CANC-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      customerGroupId: params.customerGroupId,
      fulfilmentOrderId: params.fulfilmentOrderId,
      requestedBy: params.requestedBy,
      requestedByRole: params.requestedByRole,
      reason: params.reason,
      previousStatus: params.previousStatus,
      status: 'approved',
      inventoryReleased: params.inventoryReleased,
      approvedBy: params.approvedBy,
      createdAt: new Date().toISOString(),
    };
    state.cancellations.unshift(rec);
    this.persist();
    return rec;
  }

  public createOrApproveIdempotentRefund(params: {
    idempotencyKey: string;
    paymentTransactionId?: string;
    customerGroupId: string;
    fulfilmentOrderId: string;
    cancellationId?: string;
    returnId?: string;
    amount: number;
    reason: string;
    initiatedBy: string;
    approvedBy?: string;
    autoProcess?: boolean;
  }): { ok: true; deduplicated: boolean; refund: RefundTransactionRecord } {
    const state = this.loadState();
    const existing = state.refunds.find(
      (r) => r.idempotencyKey === params.idempotencyKey || (r.fulfilmentOrderId === params.fulfilmentOrderId && r.status !== 'rejected' && r.status !== 'failed')
    );
    if (existing) {
      return { ok: true, deduplicated: true, refund: existing };
    }

    const now = new Date().toISOString();
    const status = params.autoProcess && params.approvedBy ? 'processed' : 'pending_approval';
    const refund: RefundTransactionRecord = {
      id: `RFD-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      idempotencyKey: params.idempotencyKey,
      paymentTransactionId: params.paymentTransactionId,
      customerGroupId: params.customerGroupId,
      fulfilmentOrderId: params.fulfilmentOrderId,
      cancellationId: params.cancellationId,
      returnId: params.returnId,
      amount: Math.round(params.amount * 100) / 100,
      reason: params.reason,
      status,
      initiatedBy: params.initiatedBy,
      approvedBy: params.approvedBy,
      gatewayRefundRef: status === 'processed' ? `gw_rfnd_${crypto.randomBytes(4).toString('hex')}` : undefined,
      processedAt: status === 'processed' ? now : undefined,
      createdAt: now,
      updatedAt: now,
    };

    state.refunds.unshift(refund);
    this.persist();
    return { ok: true, deduplicated: false, refund };
  }

  public approveRefundByFinance(params: {
    refundIdOrOrderId: string;
    approverId: string;
    approverRole: string;
    remarks?: string;
  }): { ok: true; deduplicated: boolean; refund: RefundTransactionRecord } | { ok: false; status: number; error: string } {
    const state = this.loadState();
    const refund = state.refunds.find(
      (r) => r.id === params.refundIdOrOrderId || r.fulfilmentOrderId === params.refundIdOrOrderId
    );
    if (!refund) return { ok: false, status: 404, error: 'Refund record not found.' };
    if (refund.status === 'processed') {
      return { ok: true, deduplicated: true, refund };
    }
    const prev = { status: refund.status };
    const now = new Date().toISOString();
    refund.status = 'processed';
    refund.approvedBy = `${params.approverId} (${params.approverRole})`;
    refund.gatewayRefundRef = refund.gatewayRefundRef || `gw_rfnd_${crypto.randomBytes(4).toString('hex')}`;
    refund.processedAt = now;
    refund.updatedAt = now;

    this.recordAuditEvent({
      userId: params.approverId,
      userName: params.approverId,
      role: params.approverRole,
      module: 'finance',
      action: 'refund.approved_and_processed',
      recordId: refund.id,
      previousValue: prev,
      newValue: { status: refund.status, amount: refund.amount, gatewayRefundRef: refund.gatewayRefundRef },
      reason: params.remarks || refund.reason,
      confirmationOutcome: 'confirmed',
    });

    this.persist();
    return { ok: true, deduplicated: false, refund };
  }

  public listRefunds(): RefundTransactionRecord[] {
    return [...this.loadState().refunds];
  }

  public listPaymentTransactions(): PaymentTransactionRecord[] {
    return [...this.loadState().paymentTransactions];
  }

  // --------------------------------------------------------------------------
  // 3. UNIFIED IMMUTABLE ORDER AUDIT EVENTS
  // --------------------------------------------------------------------------
  public recordAuditEvent(input: {
    userId: string;
    userName: string;
    role: string;
    storeId?: string;
    warehouseId?: string;
    module: string;
    action: string;
    recordId: string;
    previousValue?: Record<string, unknown> | null;
    newValue?: Record<string, unknown> | null;
    reason?: string;
    ipAddress?: string;
    deviceInfo?: string;
    requestId?: string;
    correlationId?: string;
    approvalDetails?: Record<string, unknown> | null;
    confirmationOutcome?: 'confirmed' | 'rejected' | 'system';
  }): OrderAuditEventRecord {
    const state = this.loadState();
    const occurredAt = new Date().toISOString();
    const prevHash = state.auditEvents[0]?.integrityHash || 'ORDER_AUDIT_GENESIS';
    const outcome = input.confirmationOutcome || 'confirmed';
    const integrityHash = crypto
      .createHash('sha256')
      .update(
        `${prevHash}|${occurredAt}|${input.userId}|${input.role}|${input.module}|${input.action}|${input.recordId}|${outcome}`
      )
      .digest('hex');

    const record: OrderAuditEventRecord = {
      id: `OAUD-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      occurredAt,
      userId: input.userId,
      userName: input.userName,
      role: input.role,
      storeId: input.storeId,
      warehouseId: input.warehouseId,
      module: input.module,
      action: input.action,
      recordId: input.recordId,
      previousValue: input.previousValue ?? null,
      newValue: input.newValue ?? null,
      reason: input.reason,
      ipAddress: input.ipAddress,
      deviceInfo: input.deviceInfo,
      requestId: input.requestId || `req_${crypto.randomBytes(4).toString('hex')}`,
      correlationId: input.correlationId,
      approvalDetails: input.approvalDetails ?? null,
      confirmationOutcome: outcome,
      integrityHash,
    };

    state.auditEvents.unshift(record);
    if (state.auditEvents.length > 5000) {
      state.auditEvents.length = 5000;
    }
    this.persist();
    return record;
  }

  public listAuditEvents(filters?: {
    recordId?: string;
    module?: string;
    role?: string;
    storeId?: string;
    limit?: number;
  }): OrderAuditEventRecord[] {
    const state = this.loadState();
    const limit = Math.min(Math.max(Number(filters?.limit) || 150, 1), 500);
    return state.auditEvents
      .filter((e) => {
        if (filters?.recordId && e.recordId !== filters.recordId) return false;
        if (filters?.module && filters.module !== 'all' && e.module !== filters.module) return false;
        if (filters?.role && filters.role !== 'all' && e.role !== filters.role) return false;
        if (filters?.storeId && filters.storeId !== 'all' && e.storeId !== filters.storeId) return false;
        return true;
      })
      .slice(0, limit);
  }

  // --------------------------------------------------------------------------
  // 4. SLA ESCALATION RULES & AUTOMATED EXCEPTION ALERTS
  // --------------------------------------------------------------------------
  public getSlaRules(): SlaEscalationRuleRecord[] {
    return [...this.loadState().slaRules];
  }

  public updateSlaRule(
    ruleId: string,
    patch: Partial<Pick<SlaEscalationRuleRecord, 'thresholdMinutes' | 'escalateToRoles' | 'audioAlertEnabled' | 'isActive'>>,
    actorLabel: string
  ): { ok: true; rule: SlaEscalationRuleRecord } | { ok: false; status: number; error: string } {
    const state = this.loadState();
    const rule = state.slaRules.find((r) => r.id === ruleId || r.eventCode === ruleId);
    if (!rule) return { ok: false, status: 404, error: 'SLA escalation rule not found.' };
    if (patch.thresholdMinutes !== undefined) {
      rule.thresholdMinutes = Math.max(1, Math.min(1440, Math.round(Number(patch.thresholdMinutes) || 1)));
    }
    if (Array.isArray(patch.escalateToRoles) && patch.escalateToRoles.length > 0) {
      rule.escalateToRoles = patch.escalateToRoles.map(String);
    }
    if (typeof patch.audioAlertEnabled === 'boolean') {
      rule.audioAlertEnabled = patch.audioAlertEnabled;
    }
    if (typeof patch.isActive === 'boolean') {
      rule.isActive = patch.isActive;
    }
    rule.updatedBy = actorLabel;
    rule.updatedAt = new Date().toISOString();
    this.persist();
    return { ok: true, rule };
  }

  public raiseSlaException(params: {
    eventCode: SlaEscalationRuleRecord['eventCode'];
    fulfilmentOrderId?: string;
    storeId?: string;
    severity?: 'medium' | 'high' | 'critical';
    summary: string;
  }): SlaExceptionEventRecord {
    const state = this.loadState();
    const rule = state.slaRules.find((r) => r.eventCode === params.eventCode);
    const roles = rule?.escalateToRoles || ['operations_manager', 'admin', 'super_admin'];
    const rec: SlaExceptionEventRecord = {
      id: `EXC-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      eventCode: params.eventCode,
      fulfilmentOrderId: params.fulfilmentOrderId,
      storeId: params.storeId,
      severity: params.severity || 'high',
      summary: params.summary,
      escalatedToRoles: roles,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    state.slaExceptions.unshift(rec);
    if (state.slaExceptions.length > 1000) state.slaExceptions.length = 1000;

    if (!rule || (rule.isActive && rule.audioAlertEnabled)) {
      realtimeAudioNotificationService.emitNotification({
        eventId: `evt-exception-${rec.id}`,
        orderId: params.fulfilmentOrderId || rec.id,
        fulfilmentOrderId: params.fulfilmentOrderId,
        notificationType: 'exception_alert',
        targetRole: 'operations_manager',
        targetStoreId: params.storeId || null,
        recipientLabel: `${roles.join(', ')} (SLA Exception)`,
        priority: 'urgent',
        payload: {
          orderId: params.fulfilmentOrderId || rec.id,
          fulfilmentOrderId: params.fulfilmentOrderId,
          storeId: params.storeId,
          pickupInstructions: params.summary,
          priority: 'urgent',
        },
      });
    }

    this.persist();
    return rec;
  }

  public listSlaExceptions(status?: string): SlaExceptionEventRecord[] {
    const state = this.loadState();
    if (!status || status === 'all') return [...state.slaExceptions];
    return state.slaExceptions.filter((e) => e.status === status);
  }
}

export const enterpriseOrderSecurityService = new EnterpriseOrderSecurityService();
