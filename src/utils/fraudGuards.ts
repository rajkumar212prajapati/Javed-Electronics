import { Order } from '../types';
import { ServiceRequest } from '../types/serviceStore';

export const MAX_OPEN_COD_ORDERS_PER_CUSTOMER = 2;
export const MAX_RTO_COUNT_BEFORE_COD_BLOCK = 2;
export const MAX_ACTIVE_SERVICE_REQUESTS_PER_CUSTOMER = 2;
export const MAX_SERVICE_WARRANTY_REOPENS = 2;

// Seller, Vendor, Brand Seller & Store Anti-Fraud Thresholds
export const MIN_VALID_PRICE_RATIO_TO_MRP = 0.2;
export const MAX_SINGLE_STOCK_ADJUSTMENT_UNITS = 10000;

export type FraudIncidentType =
  | 'duplicate_utr'
  | 'invalid_utr'
  | 'cod_rto_blocked'
  | 'cod_spam_limit'
  | 'wallet_self_refill_blocked'
  | 'referral_abuse'
  | 'coupon_abuse'
  | 'duplicate_return_blocked'
  | 'return_window_blocked'
  | 'service_spam_blocked'
  | 'warranty_reopen_limit'
  // Seller, Vendor, Brand Seller, Franchise Store & Service Provider Fraud Guards
  | 'seller_self_approval_blocked'
  | 'seller_payout_fraud_blocked'
  | 'seller_commission_tamper_blocked'
  | 'seller_price_hijack_blocked'
  | 'cross_store_access_blocked'
  | 'service_provider_fraud_blocked'
  | 'otp_bypass_collusion_blocked'
  | 'double_refund_blocked';

export interface FraudIncidentLog {
  id: string;
  type: FraudIncidentType;
  severity: 'high' | 'medium';
  actorName: string;
  actorPhone?: string;
  actorEmail?: string;
  summary: string;
  detail: string;
  timestamp: string;
}

// Authoritative server clock offset (serverMs - localMs) to resist client device clock rollback
let serverClockOffsetMs = 0;
let serverClockSynced = false;

export async function syncServerClock(): Promise<boolean> {
  if (typeof fetch === 'undefined') return false;
  try {
    const before = Date.now();
    const res = await fetch('/api/security/server-time', { cache: 'no-store' });
    if (!res.ok) return false;
    const data = await res.json();
    const after = Date.now();
    if (typeof data?.serverNowMs === 'number' && Number.isFinite(data.serverNowMs)) {
      const midpointLocal = Math.round((before + after) / 2);
      serverClockOffsetMs = data.serverNowMs - midpointLocal;
      serverClockSynced = true;
      return true;
    }
  } catch {
    // Keep default offset 0 if offline
  }
  return false;
}

export function getTrustedNowMs(): number {
  return Date.now() + serverClockOffsetMs;
}

export function isServerClockSynced(): boolean {
  return serverClockSynced;
}

export function normalizePhoneDigits(phone?: string | null): string {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function normalizeUtr(raw?: string | null): string {
  if (!raw) return '';
  return String(raw).trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * Valid UPI UTR / IMPS / NEFT bank reference format:
 * 10 to 24 alphanumeric characters containing at least 6 digits (blocks dummy strings like "123" or "PAID").
 */
export function isValidUtrFormat(raw?: string | null): boolean {
  const cleaned = normalizeUtr(raw);
  if (cleaned.length < 10 || cleaned.length > 24) return false;
  if (!/^[A-Z0-9-]+$/.test(cleaned)) return false;
  const digitCount = (cleaned.match(/\d/g) || []).length;
  if (digitCount < 6) return false;
  // Block trivial repeating digits like 000000000000 or 111111111111
  if (/^(\d)\1{9,}$/.test(cleaned)) return false;
  return true;
}

export function findDuplicateUtrUsage(
  rawUtr: string,
  orders: Order[],
  serviceRequests: ServiceRequest[],
  ignoreOrderId?: string,
  ignoreServiceRequestId?: string
): { isDuplicate: boolean; usedInRef?: string } {
  const normalized = normalizeUtr(rawUtr);
  if (!normalized) return { isDuplicate: false };

  for (const ord of orders) {
    if (ignoreOrderId && ord.id === ignoreOrderId) continue;
    if (ord.orderStatus === 'cancelled') continue;
    const ordUtr = normalizeUtr(ord.paymentDetails?.utrNumber);
    const ordTxn = normalizeUtr(ord.paymentDetails?.transactionId);
    if ((ordUtr && ordUtr === normalized) || (ordTxn && ordTxn === normalized)) {
      return { isDuplicate: true, usedInRef: `Order #${ord.id}` };
    }
  }

  for (const req of serviceRequests) {
    if (ignoreServiceRequestId && req.id === ignoreServiceRequestId) continue;
    if (req.status === 'rejected') continue;
    const reqRef = normalizeUtr(req.payment?.referenceId);
    if (reqRef && reqRef === normalized) {
      return { isDuplicate: true, usedInRef: `Service Request #${req.id}` };
    }
  }

  return { isDuplicate: false };
}

export function evaluateCodFraudRisk(params: {
  phone?: string;
  orders: Order[];
  customerSegment?: string;
  blockCodForSegmentD: boolean;
}): {
  allowed: boolean;
  reason?: string;
  incidentType?: FraudIncidentType;
  rtoCount: number;
  openCodCount: number;
} {
  const phoneKey = normalizePhoneDigits(params.phone);
  const customerOrders = phoneKey
    ? params.orders.filter((o) => normalizePhoneDigits(o.customer?.phone) === phoneKey)
    : [];

  const rtoCount = customerOrders.filter((o) =>
    ['delivery_failed', 'returned'].includes(o.orderStatus)
  ).length;

  const openCodCount = customerOrders.filter(
    (o) =>
      o.paymentMethod === 'cod' &&
      !o.isPartialPrepaidCod &&
      ['pending', 'confirmed', 'processing', 'packed', 'assigned_to_delivery', 'out_for_delivery'].includes(
        o.orderStatus
      )
  ).length;

  if (params.blockCodForSegmentD && params.customerSegment === 'D') {
    return {
      allowed: false,
      incidentType: 'cod_rto_blocked',
      rtoCount,
      openCodCount,
      reason:
        '100% Cash on Delivery is disabled for this high-risk account (Segment D). Please use Partial Prepaid COD (20% deposit) or Full Prepaid.',
    };
  }

  if (rtoCount >= MAX_RTO_COUNT_BEFORE_COD_BLOCK) {
    return {
      allowed: false,
      incidentType: 'cod_rto_blocked',
      rtoCount,
      openCodCount,
      reason: `100% COD is automatically locked due to ${rtoCount} previous failed/returned deliveries on this number. Please choose Partial Prepaid (20% deposit) or Full Prepaid.`,
    };
  }

  if (openCodCount >= MAX_OPEN_COD_ORDERS_PER_CUSTOMER) {
    return {
      allowed: false,
      incidentType: 'cod_spam_limit',
      rtoCount,
      openCodCount,
      reason: `Maximum ${MAX_OPEN_COD_ORDERS_PER_CUSTOMER} active unpaid COD orders allowed at a time. Complete existing COD deliveries or choose Prepaid / Partial Prepaid.`,
    };
  }

  return { allowed: true, rtoCount, openCodCount };
}

/**
 * Strict Cross-Store Isolation Guard:
 * Super Admin has global authority; store/seller/vendor/service accounts can only mutate their assigned outlet.
 */
export function canActorManageOutlet(params: {
  role: string;
  userRole?: string;
  userStoreId?: string;
  targetOutletId?: string;
  allowCatalogueRoles?: boolean;
}): boolean {
  if (params.role === 'super_admin' && (!params.userRole || params.userRole === 'super_admin')) {
    return true;
  }
  if (
    params.allowCatalogueRoles &&
    ['catalogue_manager', 'category_manager'].includes(params.role)
  ) {
    return true;
  }
  if (!params.targetOutletId) return true;
  if (!params.userStoreId) return false;
  return params.userStoreId === params.targetOutletId;
}

/**
 * Seller & Brand Seller Price Integrity Guard:
 * Prevents MRP violations (sellingPrice > MRP), ₹0 glitches, and predatory bait pricing (< 20% of MRP).
 */
export function validateSellerPriceIntegrity(params: {
  sellingPrice: number;
  mrp?: number;
  dealPrice?: number;
  isSuperAdmin?: boolean;
}): { valid: boolean; reason?: string } {
  const price = Number(params.sellingPrice);
  const mrp = Number(params.mrp || 0);
  const deal = params.dealPrice !== undefined ? Number(params.dealPrice) : undefined;

  if (!Number.isFinite(price) || price <= 0) {
    return { valid: false, reason: 'Selling price must be greater than ₹0.' };
  }
  if (mrp > 0 && price > mrp) {
    return {
      valid: false,
      reason: `Price violation: Selling price (₹${price.toLocaleString('en-IN')}) cannot exceed official MRP (₹${mrp.toLocaleString('en-IN')}).`,
    };
  }
  if (deal !== undefined && deal > 0 && deal > price) {
    return {
      valid: false,
      reason: `Deal price (₹${deal.toLocaleString('en-IN')}) cannot exceed regular selling price (₹${price.toLocaleString('en-IN')}).`,
    };
  }
  if (!params.isSuperAdmin && mrp > 0) {
    const effective = deal && deal > 0 ? Math.min(deal, price) : price;
    if (effective < Math.floor(mrp * MIN_VALID_PRICE_RATIO_TO_MRP)) {
      return {
        valid: false,
        reason: `Anti-bait pricing block: Offer price (₹${effective.toLocaleString('en-IN')}) is below 20% of MRP (₹${mrp.toLocaleString('en-IN')}). Super Admin override is required for clearance pricing below 80% off.`,
      };
    }
  }
  return { valid: true };
}
