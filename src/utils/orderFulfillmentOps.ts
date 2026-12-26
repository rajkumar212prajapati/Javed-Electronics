import { Order, OrderItem, OrderStatus, OrderSwapReason } from '../types';

export const PRE_PACK_ORDER_STATUSES: ReadonlyArray<OrderStatus> = [
  'pending',
  'awaiting_whatsapp_confirmation',
  'payment_verifying',
  'in_progress',
  'confirmed',
  'payment_pending',
  'paid',
  'processing',
];

export function canCustomerAddItemBeforePack(orderStatus: OrderStatus): boolean {
  return PRE_PACK_ORDER_STATUSES.includes(orderStatus);
}

export function getSwapReasonLabel(reason: OrderSwapReason): string {
  return reason === 'damaged' ? 'Product Damaged' : 'Short Quantity';
}

export function getActiveItemQty(item: OrderItem): number {
  if (item.activeQuantity !== undefined) return Math.max(0, item.activeQuantity);
  const cancelled = item.cancelledQuantity || 0;
  return Math.max(0, item.quantity - cancelled);
}

export function getEffectiveProductPrice(product: {
  dealPrice?: number;
  regularPrice: number;
  mrp: number;
}): number {
  if (product.dealPrice && product.dealPrice > 0 && product.dealPrice < product.regularPrice) {
    return product.dealPrice;
  }
  return product.regularPrice > 0 ? product.regularPrice : product.mrp;
}

export function computeOrderFinancials(order: Order, nextItems: OrderItem[]) {
  let subtotal = 0;
  let totalTax = 0;
  let taxableAmount = 0;

  for (const item of nextItems) {
    const activeQty = getActiveItemQty(item);
    if (activeQty <= 0) continue;
    const lineGross = Math.round(activeQty * item.unitPrice * 100) / 100;
    subtotal += lineGross;

    const gstRate = Number(item.gstRate ?? 18);
    if (gstRate > 0) {
      const lineTaxable = lineGross / (1 + gstRate / 100);
      taxableAmount += lineTaxable;
      totalTax += lineGross - lineTaxable;
    } else {
      taxableAmount += lineGross;
    }
  }

  subtotal = Math.round(subtotal * 100) / 100;
  taxableAmount = Math.round(taxableAmount * 100) / 100;
  totalTax = Math.round(totalTax * 100) / 100;

  const isInterState = (order.igstAmount || 0) > 0;
  const cgstAmount = isInterState ? 0 : Math.round((totalTax / 2) * 100) / 100;
  const sgstAmount = isInterState ? 0 : Math.round((totalTax - cgstAmount) * 100) / 100;
  const igstAmount = isInterState ? totalTax : 0;

  const discounts =
    (order.couponDiscount || 0) +
    (order.bulkDiscountAmount || 0) +
    (order.prepaidDiscount || 0);
  const charges = (order.deliveryFee || 0) + (order.codExtraCharge || 0);
  const finalTotal = Math.max(0, Math.round((subtotal - discounts + charges) * 100) / 100);

  const codBalanceOnDelivery = order.isPartialPrepaidCod
    ? Math.max(0, Math.round((finalTotal - (order.partialPrepaidAmount || 0)) * 100) / 100)
    : order.codBalanceOnDelivery;

  return {
    subtotal,
    taxAmount: totalTax,
    taxableAmount,
    cgstAmount,
    sgstAmount,
    igstAmount,
    finalTotal,
    codBalanceOnDelivery,
    originalSubtotal: order.originalSubtotal ?? order.subtotal,
    originalTotal: order.originalTotal ?? order.finalTotal,
  };
}
