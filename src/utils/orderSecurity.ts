import type { Order, OrderStatus, Role, UserProfile } from '../types/index.ts';
import type { PermissionAction, RbacModuleId } from '../types/rbac.ts';

/**
 * Uniform access-denied message that never reveals whether an Order ID
 * belongs to another customer or does not exist.
 */
export const ORDER_ACCESS_DENIED_MESSAGE = 'Order not found or access denied';

/**
 * Clean unauthenticated guest profile (contains zero customer PII or saved addresses).
 */
export const GUEST_USER_PROFILE: UserProfile = {
  id: 'guest',
  name: 'Guest Visitor',
  phone: '',
  email: '',
  role: 'customer',
  referralCode: '',
  savedAddresses: [],
  rewardBalance: 0,
  jeCashBalance: 0,
};

/**
 * Query parameter names that must never carry raw order IDs, customer IDs,
 * phone numbers, or invoice numbers in browser URLs.
 */
export const SENSITIVE_ORDER_URL_PARAMS = [
  'trackOrder',
  'trackorder',
  'order',
  'orderId',
  'order_id',
  'phone',
  'mobile',
  'customerId',
  'customer_id',
  'userId',
  'user_id',
  'invoice',
  'invoiceNumber',
  'email',
] as const;

/**
 * Browser storage keys containing sensitive order/customer PII that must be
 * cleared immediately on logout or when an unauthenticated visitor hits Orders.
 */
export const SENSITIVE_ORDER_STORAGE_KEYS = [
  'je_retail_store_user',
  'je_retail_store_orders',
  'je_retail_store_return_requests',
  'je_retail_store_jecash_txns',
  'je_customer_chat_sessions_v1',
  'je_chat_history',
  'je_support_chat_history',
  'je_active_exec_session_id',
  'je_abandoned_cart_tracker_v1',
  'je_customer_order_session_token',
] as const;

export const POST_LOGIN_REDIRECT_KEY = 'je_post_login_redirect_target';

const PAST_ORDER_STATUSES = new Set<string>([
  'delivered',
  'cancelled',
  'returned',
  'refunded',
  'rto',
  'rto_delivered',
  'rejected',
]);

/**
 * Normalizes a phone number strictly to its last 10 digits.
 * Returns empty string if fewer than 10 digits so partial phone fragments can never match.
 */
export function normalizeOrderPhone(phone?: string | null): string {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 10) return '';
  return digits.slice(-10);
}

/**
 * Normalizes an email address. Returns empty string if invalid.
 */
export function normalizeOrderEmail(email?: string | null): string {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean || !clean.includes('@')) return '';
  return clean;
}

/**
 * Strict customer ownership check for an Order.
 *
 * Security rules:
 * - Unauthenticated/guest users ALWAYS fail.
 * - If the order has an explicit `userId` or `customer.id`, it MUST match `user.id`
 *   (prevents cross-customer takeover even if phone/email fields are modified).
 * - For legacy orders lacking `userId`/`customer.id`, matches ONLY exact 10-digit
 *   normalized phone or exact lowercased email.
 * - NEVER matches on customer name (eliminates name-collision IDOR).
 */
export function doesOrderBelongToCustomer(
  order: Order | null | undefined,
  user: Pick<UserProfile, 'id' | 'phone' | 'email'> | null | undefined
): boolean {
  if (!order || !user) return false;
  const userId = String(user.id || '').trim();
  if (!userId || userId === 'guest') return false;

  const orderOwnerId = String(order.userId || order.customer?.id || '').trim();
  if (orderOwnerId) {
    if (orderOwnerId === userId) return true;
    // Allow deterministic mapping only when legacy seeded account ID matches verified email+phone
    const orderEmail = normalizeOrderEmail(order.customer?.email);
    const userEmail = normalizeOrderEmail(user.email);
    const orderPhone = normalizeOrderPhone(order.customer?.phone);
    const userPhone = normalizeOrderPhone(user.phone);
    if (
      orderOwnerId === 'usr-customer-1' &&
      orderEmail &&
      userEmail &&
      orderEmail === userEmail &&
      orderPhone &&
      userPhone &&
      orderPhone === userPhone
    ) {
      return true;
    }
    return false;
  }

  // Legacy seeded orders without userId: require exact normalized 10-digit phone or exact email
  const orderPhone = normalizeOrderPhone(order.customer?.phone);
  const userPhone = normalizeOrderPhone(user.phone);
  if (orderPhone && userPhone && orderPhone === userPhone) {
    return true;
  }

  const orderEmail = normalizeOrderEmail(order.customer?.email);
  const userEmail = normalizeOrderEmail(user.email);
  if (orderEmail && userEmail && orderEmail === userEmail) {
    return true;
  }

  return false;
}

/**
 * Determines whether the currently authenticated user is authorized to view/access
 * a specific order across both Customer and Operational/RBAC workflows.
 */
export function canUserAccessOrder(params: {
  order: Order | null | undefined;
  user: UserProfile | null | undefined;
  role: Role | string;
  isAuthenticated: boolean;
  checkPermission?: (module: RbacModuleId, action: PermissionAction) => boolean;
}): boolean {
  const { order, user, role, isAuthenticated, checkPermission } = params;
  if (!isAuthenticated || !order || !user || !user.id || user.id === 'guest') {
    return false;
  }

  // Customers are strictly isolated to their own orders
  if (role === 'customer') {
    return doesOrderBelongToCustomer(order, user);
  }

  // Delivery riders may only access orders assigned to them (or their own personal orders)
  if (role === 'delivery_staff') {
    const assignedId = String(order.assignedDeliveryStaffId || '').trim();
    const riderId = String(user.linkedRiderId || user.id || '').trim();
    if (assignedId && riderId && assignedId === riderId) {
      return true;
    }
    return doesOrderBelongToCustomer(order, user);
  }

  // Super Admin has full audited operational access
  if (role === 'super_admin') {
    return true;
  }

  // Operational staff roles require explicit RBAC order/finance/dispatch/wms view permissions
  if (checkPermission) {
    const hasOpsOrderAccess =
      checkPermission('orders', 'view') ||
      checkPermission('finance', 'view') ||
      checkPermission('gst_taxation', 'view') ||
      checkPermission('dispatch', 'view') ||
      checkPermission('warehouse_wms', 'view') ||
      checkPermission('returns_refunds', 'view');
    if (hasOpsOrderAccess) {
      // If user is restricted to specific outlet IDs and order has an outletId, enforce outlet scoping
      if (
        Array.isArray(user.allowedOutletIds) &&
        user.allowedOutletIds.length > 0 &&
        order.outletId
      ) {
        return user.allowedOutletIds.includes(order.outletId) || doesOrderBelongToCustomer(order, user);
      }
      return true;
    }
  }

  // Deny by default (fallback only if it is the staff member's own personal customer order)
  return doesOrderBelongToCustomer(order, user);
}

/**
 * Filters a list of orders strictly to those the authenticated user is authorized to view.
 * Always returns an empty array for unauthenticated visitors.
 */
export function filterOrdersForUser(params: {
  orders: Order[];
  user: UserProfile | null | undefined;
  role: Role | string;
  isAuthenticated: boolean;
  checkPermission?: (module: RbacModuleId, action: PermissionAction) => boolean;
}): Order[] {
  const { orders, user, role, isAuthenticated, checkPermission } = params;
  if (!isAuthenticated || !user || !user.id || user.id === 'guest') {
    return [];
  }
  return orders.filter((order) =>
    canUserAccessOrder({ order, user, role, isAuthenticated, checkPermission })
  );
}

/**
 * Classifies an order status into Past Orders vs Present/Active Orders.
 */
export function isPastOrderStatus(status?: OrderStatus | string | null): boolean {
  const normalized = String(status || '').trim().toLowerCase();
  return PAST_ORDER_STATUSES.has(normalized);
}

export function isActiveOrderStatus(status?: OrderStatus | string | null): boolean {
  return !isPastOrderStatus(status);
}

// ============================================================================
// OPAQUE SESSION-BOUND ORDER TOKENS (IN-MEMORY ONLY — NON-GUESSABLE)
// ============================================================================

interface OpaqueOrderTokenEntry {
  orderId: string;
  ownerUserId: string;
  expiresAt: number;
}

const OPAQUE_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour per session
const opaqueOrderTokenStore = new Map<string, OpaqueOrderTokenEntry>();
const orderToOpaqueTokenIndex = new Map<string, string>();

function generateOpaqueRandomHex(byteLength = 16): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Creates (or retrieves) an opaque, non-guessable, session-bound token for an owned order.
 * Never embeds sequential order IDs, phone numbers, or customer IDs.
 */
export function getOrCreateOpaqueOrderToken(orderId: string, ownerUserId: string): string {
  const cleanOrderId = String(orderId || '').trim();
  const cleanUserId = String(ownerUserId || '').trim();
  if (!cleanOrderId || !cleanUserId || cleanUserId === 'guest') return '';

  const indexKey = `${cleanUserId}::${cleanOrderId}`;
  const existingToken = orderToOpaqueTokenIndex.get(indexKey);
  if (existingToken) {
    const entry = opaqueOrderTokenStore.get(existingToken);
    if (entry && entry.ownerUserId === cleanUserId && Date.now() < entry.expiresAt) {
      return existingToken;
    }
    opaqueOrderTokenStore.delete(existingToken);
    orderToOpaqueTokenIndex.delete(indexKey);
  }

  const token = `ord_${generateOpaqueRandomHex(16)}`;
  opaqueOrderTokenStore.set(token, {
    orderId: cleanOrderId,
    ownerUserId: cleanUserId,
    expiresAt: Date.now() + OPAQUE_TOKEN_TTL_MS,
  });
  orderToOpaqueTokenIndex.set(indexKey, token);

  // Cap memory growth
  if (opaqueOrderTokenStore.size > 500) {
    const now = Date.now();
    for (const [tok, rec] of opaqueOrderTokenStore.entries()) {
      if (now > rec.expiresAt) {
        opaqueOrderTokenStore.delete(tok);
      }
    }
  }

  return token;
}

/**
 * Resolves an opaque session-bound token ONLY if it belongs to the currently authenticated user.
 */
export function resolveOpaqueOrderToken(token: string, ownerUserId: string): string | null {
  const cleanToken = String(token || '').trim();
  const cleanUserId = String(ownerUserId || '').trim();
  if (!cleanToken || !cleanUserId || cleanUserId === 'guest') return null;

  const entry = opaqueOrderTokenStore.get(cleanToken);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    opaqueOrderTokenStore.delete(cleanToken);
    return null;
  }
  if (entry.ownerUserId !== cleanUserId) {
    return null;
  }
  return entry.orderId;
}

/**
 * Immediately invalidates all in-memory opaque order tokens (must run on logout or account switch).
 */
export function clearOpaqueOrderTokens(): void {
  opaqueOrderTokenStore.clear();
  orderToOpaqueTokenIndex.clear();
}

// ============================================================================
// URL INSPECTION & SANITIZATION (NO PREDICTABLE ORDER IDS / PHONE IN URLS)
// ============================================================================

export interface OrderUrlInspectionResult {
  isOrdersPath: boolean;
  isTrackingShortcut: boolean;
  hadDynamicOrderSegment: boolean;
  hadSensitiveQueryParams: boolean;
  blockedRawValues: string[];
  opaqueTokenFromPath: string | null;
}

/**
 * Inspects a browser pathname + search string to detect order routes, dynamic
 * order segments (e.g. /orders/ORD-1024), or sensitive query params (?trackOrder=, ?phone=).
 */
export function inspectOrderUrlAttempt(pathname: string, search: string): OrderUrlInspectionResult {
  const cleanPath = String(pathname || '/').trim();
  const normalizedPath = cleanPath.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search || '');

  const isExactOrdersPath = normalizedPath === '/orders' || normalizedPath === '/my-orders';
  const ordersSegmentMatch = normalizedPath.match(/^\/(?:orders|my-orders|track-order|track)\/([^/]+)$/i);
  const dynamicSegment = ordersSegmentMatch ? decodeURIComponent(ordersSegmentMatch[1]) : null;

  // Only accept opaque session tokens (`ord_<32 hex>`); any sequential/guessable segment is rejected
  const isOpaqueTokenSegment = Boolean(dynamicSegment && /^ord_[a-f0-9]{32}$/i.test(dynamicSegment));
  const hadDynamicOrderSegment = Boolean(dynamicSegment && !isOpaqueTokenSegment);

  const blockedRawValues: string[] = [];
  if (hadDynamicOrderSegment && dynamicSegment) {
    blockedRawValues.push(dynamicSegment);
  }

  let hadSensitiveQueryParams = false;
  for (const key of SENSITIVE_ORDER_URL_PARAMS) {
    if (params.has(key)) {
      hadSensitiveQueryParams = true;
      const val = params.get(key);
      if (val) blockedRawValues.push(`${key}=${val}`);
    }
  }

  const actionParam = (params.get('action') || '').trim().toLowerCase();
  const isTrackingShortcut = actionParam === 'track' || normalizedPath === '/track' || normalizedPath === '/track-order';

  return {
    isOrdersPath: isExactOrdersPath || Boolean(ordersSegmentMatch) || isTrackingShortcut,
    isTrackingShortcut,
    hadDynamicOrderSegment,
    hadSensitiveQueryParams,
    blockedRawValues,
    opaqueTokenFromPath: isOpaqueTokenSegment ? dynamicSegment : null,
  };
}

/**
 * Rewrites the browser URL cleanly using `history.replaceState` so raw order IDs,
 * customer IDs, phone numbers, or guessable segments never remain in the URL bar.
 */
export function sanitizeOrderUrlInBrowser(targetPath: '/orders' | '/' = '/orders'): void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  try {
    const url = new URL(window.location.href);
    for (const key of SENSITIVE_ORDER_URL_PARAMS) {
      url.searchParams.delete(key);
    }
    if ((url.searchParams.get('action') || '').toLowerCase() === 'track') {
      url.searchParams.delete('action');
    }
    const remainingSearch = url.searchParams.toString();
    const cleanUrl = `${targetPath}${remainingSearch ? `?${remainingSearch}` : ''}`;
    if (window.location.pathname + window.location.search !== cleanUrl) {
      window.history.replaceState(null, '', cleanUrl);
    }
  } catch {
    // Ignore restricted history API contexts
  }
}

/**
 * Clears all sensitive order & customer PII caches from browser memory and storage.
 */
export function clearSensitiveOrderCaches(): void {
  clearOpaqueOrderTokens();
  if (typeof window === 'undefined') return;
  try {
    for (const key of SENSITIVE_ORDER_STORAGE_KEYS) {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors in private browsing modes
  }
}
