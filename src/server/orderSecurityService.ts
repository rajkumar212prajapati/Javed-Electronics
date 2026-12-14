import crypto from 'crypto';
import type { Order } from '../types/index.ts';
import type { RbacSubject } from '../types/rbac.ts';
import { INITIAL_ORDERS } from '../data/mockData.ts';
import { getServerSupabaseAdmin } from './supabaseAdmin.ts';
import {
  ORDER_ACCESS_DENIED_MESSAGE,
  isActiveOrderStatus,
  isPastOrderStatus,
  normalizeOrderEmail,
  normalizeOrderPhone,
} from '../utils/orderSecurity.ts';

export interface ServerOrderSubject extends RbacSubject {
  phone?: string;
}

export interface ServerOrderRecord {
  id: string;
  userId?: string;
  invoiceNumber: string;
  createdAt: string;
  outletId?: string;
  outletName?: string;
  customer: Order['customer'];
  items: Order['items'];
  subtotal: number;
  discountTotal: number;
  couponDiscount: number;
  deliveryFee: number;
  taxAmount: number;
  finalTotal: number;
  deliveryType: Order['deliveryType'];
  deliverySlot?: string;
  paymentMethod: Order['paymentMethod'];
  paymentStatus: Order['paymentStatus'];
  orderStatus: Order['orderStatus'];
  statusHistory: Order['statusHistory'];
  assignedDeliveryStaffId?: string;
  deliveryStaffName?: string;
  deliveryCode?: string;
  paymentDetails?: Order['paymentDetails'];
}

export interface OpaqueServerOrderTokenEntry {
  token: string;
  orderId: string;
  ownerUserId: string;
  sessionTokenHash: string;
  expiresAt: number;
}

export interface SecureOrderView {
  accessToken: string;
  bucket: 'active' | 'past';
  order: ServerOrderRecord;
}

const TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour

const OPS_ORDER_VIEW_ROLES = new Set<string>([
  'super_admin',
  'store_manager',
  'outlet_owner',
  'franchise_manager',
  'dispatch_manager',
  'dispatch_staff',
  'finance_admin',
  'finance_manager',
  'finance_staff',
  'warehouse_manager',
  'warehouse_staff',
  'mother_hub_admin',
  'mother_hub_user',
  'pos_user',
  'crm_manager',
  'crm_agent',
  'support_manager',
  'support_agent',
]);

function hashSessionToken(rawSessionToken: string): string {
  return crypto
    .createHash('sha256')
    .update(String(rawSessionToken || 'anon'))
    .digest('hex')
    .slice(0, 32);
}

class OrderSecurityService {
  private ordersById = new Map<string, ServerOrderRecord>();
  private opaqueTokens = new Map<string, OpaqueServerOrderTokenEntry>();
  private indexBySessionOrder = new Map<string, string>();

  constructor() {
    this.seedInitialOrders();
  }

  private seedInitialOrders(): void {
    for (const order of INITIAL_ORDERS) {
      this.ordersById.set(order.id, {
        ...order,
        customer: { ...order.customer },
        items: Array.isArray(order.items) ? order.items.map((i) => ({ ...i })) : [],
        statusHistory: Array.isArray(order.statusHistory)
          ? order.statusHistory.map((h) => ({ ...h }))
          : [],
      });
    }
  }

  /**
   * Checks strict customer ownership on the backend.
   * NEVER matches by customer name.
   */
  public doesOrderBelongToSubject(order: ServerOrderRecord, subject: ServerOrderSubject): boolean {
    if (!order || !subject || !subject.id || !subject.isAuthenticated) return false;
    const subId = String(subject.id).trim();
    if (!subId || subId === 'guest' || subId === 'anonymous') return false;

    const orderOwnerId = String(order.userId || order.customer?.id || '').trim();
    if (orderOwnerId) {
      if (orderOwnerId === subId) return true;
      return false;
    }

    const subPhone = normalizeOrderPhone(subject.phone);
    const orderPhone = normalizeOrderPhone(order.customer?.phone);
    if (subPhone && orderPhone && subPhone === orderPhone) {
      return true;
    }

    const subEmail = normalizeOrderEmail(subject.email);
    const orderEmail = normalizeOrderEmail(order.customer?.email);
    if (subEmail && orderEmail && subEmail === orderEmail) {
      return true;
    }

    return false;
  }

  /**
   * Authorizes whether a verified server subject may view a specific order.
   */
  public canSubjectAccessOrder(order: ServerOrderRecord, subject: ServerOrderSubject): boolean {
    if (!subject || !subject.isAuthenticated || subject.isActive === false) return false;

    if (subject.role === 'customer') {
      return this.doesOrderBelongToSubject(order, subject);
    }

    if (subject.role === 'delivery_staff') {
      const assigned = String(order.assignedDeliveryStaffId || '').trim();
      const riderId = String(subject.linkedRiderId || subject.id || '').trim();
      if (assigned && riderId && assigned === riderId) {
        return true;
      }
      return this.doesOrderBelongToSubject(order, subject);
    }

    if (subject.role === 'super_admin') {
      return true;
    }

    if (OPS_ORDER_VIEW_ROLES.has(subject.role)) {
      if (
        Array.isArray(subject.allowedOutletIds) &&
        subject.allowedOutletIds.length > 0 &&
        order.outletId
      ) {
        return subject.allowedOutletIds.includes(order.outletId) || this.doesOrderBelongToSubject(order, subject);
      }
      return true;
    }

    return this.doesOrderBelongToSubject(order, subject);
  }

  /**
   * Issues an opaque, non-guessable, session-bound token for an authorized order.
   */
  public issueOpaqueAccessToken(
    orderId: string,
    subject: ServerOrderSubject,
    rawSessionToken: string
  ): string {
    const sessionHash = hashSessionToken(rawSessionToken);
    const indexKey = `${sessionHash}::${subject.id}::${orderId}`;
    const existing = this.indexBySessionOrder.get(indexKey);
    if (existing) {
      const rec = this.opaqueTokens.get(existing);
      if (rec && Date.now() < rec.expiresAt) {
        return existing;
      }
      this.opaqueTokens.delete(existing);
      this.indexBySessionOrder.delete(indexKey);
    }

    const token = `ord_${crypto.randomBytes(16).toString('hex')}`;
    this.opaqueTokens.set(token, {
      token,
      orderId,
      ownerUserId: subject.id,
      sessionTokenHash: sessionHash,
      expiresAt: Date.now() + TOKEN_TTL_MS,
    });
    this.indexBySessionOrder.set(indexKey, token);

    if (this.opaqueTokens.size > 5000) {
      const now = Date.now();
      for (const [k, v] of this.opaqueTokens.entries()) {
        if (now > v.expiresAt) this.opaqueTokens.delete(k);
      }
    }

    return token;
  }

  /**
   * Revokes all opaque order tokens bound to a logged-out session.
   */
  public revokeTokensForSession(rawSessionToken: string): void {
    const sessionHash = hashSessionToken(rawSessionToken);
    for (const [token, rec] of this.opaqueTokens.entries()) {
      if (rec.sessionTokenHash === sessionHash) {
        this.opaqueTokens.delete(token);
      }
    }
    for (const [idxKey] of this.indexBySessionOrder.entries()) {
      if (idxKey.startsWith(`${sessionHash}::`)) {
        this.indexBySessionOrder.delete(idxKey);
      }
    }
  }

  /**
   * Fetches strictly scoped orders for the authenticated subject.
   * Also queries Supabase PostgreSQL `orders` when configured and merges owned records.
   */
  public async listOrdersForSubject(
    subject: ServerOrderSubject,
    rawSessionToken: string,
    filter?: 'all' | 'active' | 'past'
  ): Promise<SecureOrderView[]> {
    const merged = new Map<string, ServerOrderRecord>();

    // 1. In-memory authorized records
    for (const order of this.ordersById.values()) {
      if (this.canSubjectAccessOrder(order, subject)) {
        merged.set(order.id, order);
      }
    }

    // 2. Supabase PostgreSQL authoritative customer-scoped query (when configured)
    const supa = getServerSupabaseAdmin();
    if (supa && process.env.RBAC_TEST_MODE !== '1' && process.env.ORDER_SECURITY_TEST_ISOLATED !== '1') {
      try {
        let query = supa
          .from('orders')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100);

        if (subject.role === 'customer') {
          const conditions: string[] = [`customer_id.eq.${subject.id}`];
          const email = normalizeOrderEmail(subject.email);
          if (email) conditions.push(`customer_email.eq.${email}`);
          query = query.or(conditions.join(','));
        } else if (subject.role === 'delivery_staff') {
          const riderId = String(subject.linkedRiderId || subject.id);
          query = query.eq('assigned_rider_id', riderId);
        }

        const { data: rows } = await query;
        if (Array.isArray(rows)) {
          for (const row of rows) {
            const mapped: ServerOrderRecord = {
              id: String(row.id),
              userId: row.customer_id ? String(row.customer_id) : undefined,
              invoiceNumber: String(row.invoice_number || `INV-${row.id}`),
              createdAt: String(row.created_at || new Date().toISOString()),
              outletId: row.branch_id ? String(row.branch_id) : undefined,
              customer: {
                id: row.customer_id ? String(row.customer_id) : undefined,
                name: String(row.customer_name || ''),
                phone: String(row.customer_phone || ''),
                email: row.customer_email ? String(row.customer_email) : undefined,
                address: String(row.shipping_address_line || ''),
                area: String(row.shipping_area || ''),
                city: String(row.shipping_city || ''),
                state: String(row.shipping_state || ''),
                pincode: String(row.shipping_pincode || ''),
              },
              items: [],
              subtotal: Number(row.subtotal || 0),
              discountTotal: Number(row.discount_total || 0),
              couponDiscount: Number(row.coupon_discount || 0),
              deliveryFee: Number(row.delivery_fee || 0),
              taxAmount: Number(row.tax_amount || 0),
              finalTotal: Number(row.final_total || 0),
              deliveryType: row.delivery_type === 'pickup' || row.delivery_type === 'store_pickup' ? 'store_pickup' : 'delivery',
              paymentMethod: (row.payment_method || 'cod') as Order['paymentMethod'],
              paymentStatus: (row.payment_status || 'pending') as Order['paymentStatus'],
              orderStatus: (row.order_status || 'pending') as Order['orderStatus'],
              statusHistory: [],
              assignedDeliveryStaffId: row.assigned_rider_id ? String(row.assigned_rider_id) : undefined,
            };
            if (this.canSubjectAccessOrder(mapped, subject) && !merged.has(mapped.id)) {
              merged.set(mapped.id, mapped);
            }
          }
        }
      } catch {
        // Non-blocking fallback when Supabase table is unavailable
      }
    }

    const list = Array.from(merged.values())
      .filter((order) => {
        if (filter === 'active') return isActiveOrderStatus(order.orderStatus);
        if (filter === 'past') return isPastOrderStatus(order.orderStatus);
        return true;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return list.map((order) => ({
      accessToken: this.issueOpaqueAccessToken(order.id, subject, rawSessionToken),
      bucket: isPastOrderStatus(order.orderStatus) ? 'past' : 'active',
      order,
    }));
  }

  /**
   * Resolves an opaque session-bound order token strictly for the owning session & user.
   */
  public resolveOrderByOpaqueToken(
    opaqueToken: string,
    subject: ServerOrderSubject,
    rawSessionToken: string
  ): { ok: true; view: SecureOrderView } | { ok: false; reason: 'invalid' | 'cross_customer'; error: string } {
    const cleanToken = String(opaqueToken || '').trim();
    if (!/^ord_[a-f0-9]{32}$/i.test(cleanToken)) {
      return { ok: false, reason: 'invalid', error: ORDER_ACCESS_DENIED_MESSAGE };
    }

    const entry = this.opaqueTokens.get(cleanToken);
    if (!entry) {
      return { ok: false, reason: 'invalid', error: ORDER_ACCESS_DENIED_MESSAGE };
    }

    if (Date.now() > entry.expiresAt) {
      this.opaqueTokens.delete(cleanToken);
      return { ok: false, reason: 'invalid', error: ORDER_ACCESS_DENIED_MESSAGE };
    }

    const sessionHash = hashSessionToken(rawSessionToken);
    if (entry.ownerUserId !== subject.id || entry.sessionTokenHash !== sessionHash) {
      return { ok: false, reason: 'cross_customer', error: ORDER_ACCESS_DENIED_MESSAGE };
    }

    const order = this.ordersById.get(entry.orderId);
    if (!order || !this.canSubjectAccessOrder(order, subject)) {
      return { ok: false, reason: 'cross_customer', error: ORDER_ACCESS_DENIED_MESSAGE };
    }

    return {
      ok: true,
      view: {
        accessToken: cleanToken,
        bucket: isPastOrderStatus(order.orderStatus) ? 'past' : 'active',
        order,
      },
    };
  }

  /**
   * Strictly owner-scoped Order ID lookup.
   * Never leaks existence or metadata if the Order ID belongs to another customer.
   */
  public lookupOrderByIdForSubject(
    orderIdInput: string,
    subject: ServerOrderSubject,
    rawSessionToken: string
  ): {
    ok: true;
    view: SecureOrderView;
  } | {
    ok: false;
    isCrossCustomerAttempt: boolean;
    error: string;
  } {
    const cleanId = String(orderIdInput || '').trim();
    if (!cleanId || cleanId.length > 64) {
      return { ok: false, isCrossCustomerAttempt: false, error: ORDER_ACCESS_DENIED_MESSAGE };
    }

    const target = Array.from(this.ordersById.values()).find(
      (o) =>
        o.id.toLowerCase() === cleanId.toLowerCase() ||
        o.invoiceNumber.toLowerCase() === cleanId.toLowerCase()
    );

    if (!target) {
      return { ok: false, isCrossCustomerAttempt: false, error: ORDER_ACCESS_DENIED_MESSAGE };
    }

    if (!this.canSubjectAccessOrder(target, subject)) {
      return { ok: false, isCrossCustomerAttempt: true, error: ORDER_ACCESS_DENIED_MESSAGE };
    }

    const accessToken = this.issueOpaqueAccessToken(target.id, subject, rawSessionToken);
    return {
      ok: true,
      view: {
        accessToken,
        bucket: isPastOrderStatus(target.orderStatus) ? 'past' : 'active',
        order: target,
      },
    };
  }

  /**
   * Registers/updates an order in the server registry bound strictly to the authenticated subject.
   * Customers can NEVER overwrite another customer's order or forge `userId`.
   */
  public upsertOrderForSubject(
    payload: Partial<ServerOrderRecord>,
    subject: ServerOrderSubject,
    rawSessionToken: string
  ): { ok: true; view: SecureOrderView } | { ok: false; status: number; error: string } {
    const orderId = String(payload.id || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 64);

    if (!orderId) {
      return { ok: false, status: 400, error: 'Valid order ID is required.' };
    }

    const existing = this.ordersById.get(orderId);
    if (existing && !this.canSubjectAccessOrder(existing, subject)) {
      return { ok: false, status: 404, error: ORDER_ACCESS_DENIED_MESSAGE };
    }

    const ownerUserId =
      subject.role === 'customer'
        ? subject.id
        : String(payload.userId || existing?.userId || subject.id);

    const record: ServerOrderRecord = {
      id: orderId,
      userId: ownerUserId,
      invoiceNumber: String(payload.invoiceNumber || existing?.invoiceNumber || `INV-${orderId}`),
      createdAt: String(payload.createdAt || existing?.createdAt || new Date().toISOString()),
      outletId: payload.outletId || existing?.outletId,
      outletName: payload.outletName || existing?.outletName,
      customer: {
        ...(existing?.customer || {
          name: subject.name,
          phone: subject.phone || '',
          email: subject.email,
          address: '',
          area: '',
          city: '',
          state: '',
          pincode: '',
        }),
        ...(payload.customer || {}),
        id: ownerUserId,
      },
      items: Array.isArray(payload.items) ? payload.items : existing?.items || [],
      subtotal: Number(payload.subtotal ?? existing?.subtotal ?? 0),
      discountTotal: Number(payload.discountTotal ?? existing?.discountTotal ?? 0),
      couponDiscount: Number(payload.couponDiscount ?? existing?.couponDiscount ?? 0),
      deliveryFee: Number(payload.deliveryFee ?? existing?.deliveryFee ?? 0),
      taxAmount: Number(payload.taxAmount ?? existing?.taxAmount ?? 0),
      finalTotal: Number(payload.finalTotal ?? existing?.finalTotal ?? 0),
      deliveryType: payload.deliveryType || existing?.deliveryType || 'delivery',
      deliverySlot: payload.deliverySlot || existing?.deliverySlot,
      paymentMethod: payload.paymentMethod || existing?.paymentMethod || 'cod',
      paymentStatus: payload.paymentStatus || existing?.paymentStatus || 'pending',
      orderStatus: payload.orderStatus || existing?.orderStatus || 'pending',
      statusHistory: Array.isArray(payload.statusHistory)
        ? payload.statusHistory
        : existing?.statusHistory || [],
      assignedDeliveryStaffId:
        subject.role === 'customer'
          ? existing?.assignedDeliveryStaffId
          : payload.assignedDeliveryStaffId || existing?.assignedDeliveryStaffId,
      deliveryStaffName:
        subject.role === 'customer'
          ? existing?.deliveryStaffName
          : payload.deliveryStaffName || existing?.deliveryStaffName,
      deliveryCode: existing?.deliveryCode || payload.deliveryCode,
      paymentDetails: payload.paymentDetails || existing?.paymentDetails,
    };

    this.ordersById.set(orderId, record);
    const accessToken = this.issueOpaqueAccessToken(orderId, subject, rawSessionToken);
    return {
      ok: true,
      view: {
        accessToken,
        bucket: isPastOrderStatus(record.orderStatus) ? 'past' : 'active',
        order: record,
      },
    };
  }
}

export const orderSecurityService = new OrderSecurityService();
