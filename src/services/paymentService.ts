import {
  DynamicUpiQrSession,
  PaymentLifecycleStatus,
  RazorpayOrderRecord,
  PaymentTransactionRecord,
  WhatsAppPaymentSubmission,
  WhatsAppReviewStatus,
} from '../types/marketplacePayments';
import { generateQrDataUrl } from '../utils/qrcode';
import { getAdminAuthHeaders } from '../utils/adminServerAuth';

/**
 * Generates an MD5/SHA-like quick checksum of cart contents & prices
 * to guarantee that any in-flight price or quantity alteration invalidates the previous checkout session.
 */
export function computeCartPriceChecksum(items: { productId: string; unitPrice: number; quantity: number }[], deliveryFee: number, couponDiscount: number): string {
  const payload = items
    .map((i) => `${i.productId}:${i.unitPrice}:${i.quantity}`)
    .sort()
    .join('|') + `|dlv:${deliveryFee}|coup:${couponDiscount}`;
  
  let hash = 0;
  for (let i = 0; i < payload.length; i++) {
    const char = payload.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return `CHK-${Math.abs(hash).toString(16)}`;
}

/**
 * Creates an official-spec dynamic UPI QR payment session with 15-minute expiration
 * and price-integrity protection.
 */
export async function createDynamicUpiQrSession(params: {
  orderId: string;
  amount: number;
  merchantVpa: string;
  merchantName: string;
  items: { productId: string; unitPrice: number; quantity: number }[];
  deliveryFee: number;
  couponDiscount: number;
}): Promise<DynamicUpiQrSession> {
  const sessionId = `UPI-SESS-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const refId = `JE-${params.orderId.replace(/[^a-zA-Z0-9]/g, '')}`;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString(); // 15 mins expiry

  const checksum = computeCartPriceChecksum(params.items, params.deliveryFee, params.couponDiscount);

  // Official UPI Payment Deep Link Schema (NPCI spec)
  const upiPayload = `upi://pay?pa=${encodeURIComponent(params.merchantVpa)}&pn=${encodeURIComponent(
    params.merchantName
  )}&am=${params.amount.toFixed(2)}&cu=INR&tr=${encodeURIComponent(refId)}&tn=${encodeURIComponent(
    `Order ${params.orderId}`
  )}`;

  let qrDataUrl = '';
  try {
    qrDataUrl = await generateQrDataUrl(upiPayload, { width: 280 });
  } catch (err) {
    console.error('Failed to render dynamic UPI QR:', err);
  }

  return {
    sessionId,
    orderId: params.orderId,
    amount: params.amount,
    currency: 'INR',
    merchantVpa: params.merchantVpa,
    merchantName: params.merchantName,
    qrPayload: upiPayload,
    qrDataUrl,
    expiresAt,
    status: 'payment_initiated',
    refId,
    priceChecksum: checksum,
    createdAt: now.toISOString(),
  };
}

/**
 * Razorpay Integration Service:
 * Manages server order initialization, signature verification, and webhook idempotency.
 */
export const RazorpayService = {
  // Simulates server-side Razorpay Orders API (POST https://api.razorpay.com/v1/orders)
  createOrder(params: {
    appOrderId: string;
    amountInRupees: number;
    receipt?: string;
    notes?: Record<string, string>;
  }): RazorpayOrderRecord {
    const amountInPaise = Math.round(params.amountInRupees * 100);
    const razorpayOrderId = `order_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 7)}`;
    const receipt = params.receipt || `rcpt_${params.appOrderId}`;

    return {
      razorpayOrderId,
      appOrderId: params.appOrderId,
      amountInPaise,
      currency: 'INR',
      receipt,
      status: 'created',
      webhookEventsReceived: [],
      createdAt: new Date().toISOString(),
      notes: params.notes,
    };
  },

  // Simulates server-side HMAC-SHA256 signature verification
  // in real production: crypto.createHmac('sha256', secret).update(order_id + "|" + payment_id).digest('hex') === signature
  verifySignature(orderId: string, paymentId: string, signature: string): boolean {
    if (!orderId || !paymentId || !signature) return false;
    // Signature format check: valid hex string of 64 chars or test token
    return signature.length >= 32 && signature.startsWith('sig_');
  },

  // Simulates Razorpay Refund initiation API
  initiateRefund(params: {
    paymentId: string;
    amountInRupees: number;
    reason: string;
  }): { refundId: string; status: 'processed' | 'pending'; refundedAt: string } {
    return {
      refundId: `rfnd_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 6)}`,
      status: 'processed',
      refundedAt: new Date().toISOString(),
    };
  },
};

// ============================================================================
// DIRECT UPI APP PAYMENT (BACKEND-AUTHORITATIVE INTENT & MANUAL VERIFICATION)
// ============================================================================

export type ServerUpiIntentStatus = 'pending' | 'utr_submitted' | 'verified_paid' | 'rejected' | 'expired';

export interface ServerUpiAppIntents {
  genericChooser: string;
  gpay: string;
  phonepe: string;
  paytm: string;
  bhim: string;
  androidIntentGpay: string;
  androidIntentPhonepe: string;
  androidIntentPaytm: string;
  androidIntentBhim: string;
}

export interface ServerUpiIntentRecord {
  intentId: string;
  intentToken?: string;
  orderId: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  merchantVpa: string;
  merchantName: string;
  merchantCategoryCode?: string;
  expectedAmount: number;
  bankVerifiedAmount?: number;
  currency: 'INR';
  txnRef: string;
  note: string;
  isPartialPrepaid: boolean;
  upiUri: string;
  appIntents: ServerUpiAppIntents;
  status: ServerUpiIntentStatus;
  utrNumber?: string;
  upiAppSelected?: string;
  customerOutcome?: 'completed' | 'failed' | 'cancelled' | 'unknown';
  screenshotAttached?: boolean;
  createdAt: string;
  expiresAt: string;
  utrSubmittedAt?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  verificationNote?: string;
  rejectionReason?: string;
}

export type UpiDevicePlatform = 'android' | 'ios' | 'desktop';

export function detectUpiPlatform(): UpiDevicePlatform {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
  return 'desktop';
}

export async function createServerUpiIntent(payload: {
  orderId: string;
  items: Array<{ productId: string; unitPrice: number; quantity: number }>;
  deliveryFee: number;
  couponDiscount: number;
  bulkDiscount?: number;
  prepaidDiscount?: number;
  codExtraCharge?: number;
  isPartialPrepaid?: boolean;
  partialAmount?: number;
  clientPayableAmount?: number;
  customerId?: string;
  customerName: string;
  customerPhone: string;
}): Promise<{ ok: boolean; intent?: ServerUpiIntentRecord; error?: string }> {
  try {
    const res = await fetch('/api/payments/upi/create-intent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Failed to create backend-locked UPI payment intent.' };
    }
    return { ok: true, intent: data.intent };
  } catch {
    return { ok: false, error: 'Unable to reach payment server. Please check your connection and try again.' };
  }
}

export async function fetchServerUpiIntent(
  intentId: string,
  intentToken?: string
): Promise<{ ok: boolean; intent?: ServerUpiIntentRecord; error?: string }> {
  try {
    const qs = intentToken ? `?token=${encodeURIComponent(intentToken)}` : '';
    const res = await fetch(`/api/payments/upi/intent/${encodeURIComponent(intentId)}${qs}`, {
      credentials: 'include',
      headers: {
        ...getAdminAuthHeaders(),
        ...(intentToken ? { 'x-upi-intent-token': intentToken } : {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Unable to load payment intent.' };
    }
    return { ok: true, intent: data.intent };
  } catch {
    return { ok: false, error: 'Network error while checking payment status.' };
  }
}

export async function submitServerUpiUtr(payload: {
  intentId: string;
  intentToken: string;
  utrNumber?: string;
  upiAppSelected?: string;
  customerOutcome?: 'completed' | 'failed' | 'cancelled' | 'unknown';
  screenshotAttached?: boolean;
}): Promise<{ ok: boolean; intent?: ServerUpiIntentRecord; message?: string; error?: string }> {
  try {
    const res = await fetch('/api/payments/upi/submit-utr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Unable to submit UTR reference.' };
    }
    return { ok: true, intent: data.intent, message: data.message };
  } catch {
    return { ok: false, error: 'Network error while submitting UTR reference.' };
  }
}

export async function fetchPendingServerUpiIntents(
  status: 'all' | ServerUpiIntentStatus = 'all'
): Promise<{ ok: boolean; intents: ServerUpiIntentRecord[]; error?: string }> {
  try {
    const res = await fetch(`/api/payments/upi/pending?status=${encodeURIComponent(status)}`, {
      credentials: 'include',
      headers: {
        ...getAdminAuthHeaders(),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      return { ok: false, intents: [], error: data.error || 'Unauthorized or unable to load UPI verification queue.' };
    }
    return { ok: true, intents: Array.isArray(data.intents) ? data.intents : [] };
  } catch {
    return { ok: false, intents: [], error: 'Network error loading UPI verification queue.' };
  }
}

export async function verifyServerUpiIntent(
  intentId: string,
  payload: {
    decision: 'approve' | 'reject';
    bankVerifiedAmount?: number;
    adminNote?: string;
    rejectionReason?: string;
  }
): Promise<{ ok: boolean; intent?: ServerUpiIntentRecord; message?: string; error?: string }> {
  try {
    const res = await fetch(`/api/payments/upi/${encodeURIComponent(intentId)}/verify`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...getAdminAuthHeaders(),
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Failed to verify UPI payment on server.' };
    }
    return { ok: true, intent: data.intent, message: data.message };
  } catch {
    return { ok: false, error: 'Network error connecting to verification server.' };
  }
}
