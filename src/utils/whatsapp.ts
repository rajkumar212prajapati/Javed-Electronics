import { Order } from '../types';
import { formatINR } from './currency';

/**
 * Format order into a Priority Hub Dispatch Notification message after payment processing
 */
export function generateWhatsAppOrderMessage(order: Order): string {
  const itemsList = order.items
    .map(
      (item) =>
        `• ${item.productName}${item.variant ? ` (${item.variant})` : ''} × ${item.quantity} - ${formatINR(item.total)}`
    )
    .join('\n');

  const paymentLabels: Record<string, string> = {
    je_cash: 'JE Cash (Store Credit)',
    upi_qr: 'Direct Dynamic UPI / QR Code',
    razorpay: 'Razorpay Gateway (Cards/Netbanking/UPI)',
    online_razorpay: 'Razorpay Gateway (Cards/Netbanking/UPI)',
    phonepe: 'PhonePe PG (1-Tap UPI Intent)',
    paytm: 'Paytm Gateway (Wallet & Postpaid)',
    cashfree: 'Cashfree Payments (Auto-Collect)',
    stripe: 'Stripe International (Global Cards)',
    cod: order.isPartialPrepaidCod
      ? 'Partial Prepaid + Cash on Delivery (Split COD)'
      : 'Cash on Delivery (COD)',
    store_pickup_pay: 'Store Counter Pickup Pay',
  };
  const paymentLabel =
    paymentLabels[order.paymentMethod] || order.paymentMethod.replace(/_/g, ' ');

  const deliveryTypeLabel =
    order.deliveryType === 'store_pickup'
      ? '🏪 Store Pickup'
      : `🚚 Express Home Delivery (${order.customer.area}, PIN: ${order.customer.pincode})`;

  const paymentBreakdownBlock = order.isPartialPrepaidCod
    ? `*Payment Method:* ${paymentLabel}\n*Partial Prepaid (Processed):* ${formatINR(order.partialPrepaidAmount || 0)} via ${(order.partialPrepaidMethod || 'UPI').toUpperCase()}\n*Upper / Balance Amount on Delivery (COD):* ${formatINR(order.codBalanceOnDelivery || 0)}`
    : `*Payment Method:* ${paymentLabel} (${order.paymentStatus === 'verified_paid' ? 'Payment Processed & Verified' : 'Processed / Confirmed'})`;

  return `⚡ *HUB FASTER DISPATCH NOTIFICATION (PAYMENT PROCESSED)*

Hello Javed Electronics Dispatch Hub,
My payment has been processed. Please prioritize packing and faster dispatch for my order:

*Order ID:* ${order.id}
*Invoice No:* ${order.invoiceNumber}
*Customer:* ${order.customer.name} (${order.customer.phone})

*Items for Dispatch:*
${itemsList}

*Subtotal:* ${formatINR(order.subtotal)}
${order.discountTotal > 0 ? `*Discount:* -${formatINR(order.discountTotal)}\n` : ''}*Delivery:* ${order.deliveryFee === 0 ? 'FREE' : formatINR(order.deliveryFee)}
*Total Order Value:* ${formatINR(order.finalTotal)}

${paymentBreakdownBlock}
${order.paymentDetails?.transactionId ? `*Transaction Ref:* ${order.paymentDetails.transactionId}\n` : ''}*Delivery Preference:* ${deliveryTypeLabel}
${order.customer.address ? `*Dispatch Address:* ${order.customer.address}, ${order.customer.landmark ? `Near ${order.customer.landmark}, ` : ''}${order.customer.city} - ${order.customer.pincode}` : ''}

Please prioritize hub dispatch and share live tracking details. Thank you!`;
}

/**
 * Normalize phone number for WhatsApp wa.me links (auto-prefixes 91 for 10-digit Indian numbers)
 */
export function normalizeIndianWhatsAppPhone(phoneInput: string): string {
  const digits = (phoneInput || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

/**
 * Create WhatsApp click-to-chat URL
 */
export function getWhatsAppClickToChatUrl(phoneInternational: string, message: string): string {
  const cleanPhone = normalizeIndianWhatsAppPhone(phoneInternational);
  const encodedText = encodeURIComponent(message);
  return `https://wa.me/${cleanPhone}?text=${encodedText}`;
}

/**
 * Quick product inquiry message on WhatsApp
 */
export function generateProductInquiryMessage(
  productName: string,
  price: number,
  sku: string
): string {
  return `Hello Javed Electronics,

I am interested in buying:
*${productName}* (SKU: ${sku})
Price: ${formatINR(price)}

Is this currently available in stock for same-day delivery or store pickup?`;
}

/**
 * Pre-made WhatsApp message for Chat Executive to follow up on abandoned cart customers
 */
export function generateAbandonedCartWhatsAppMessage(params: {
  customerName: string;
  storeName?: string;
  items: Array<{ productName: string; sku: string; quantity: number; unitPrice: number }>;
  cartTotal: number;
  supportPhone?: string;
}): string {
  const brand = params.storeName || 'Javed Electronics';
  const itemLines =
    params.items.length > 0
      ? params.items
          .map(
            (it) =>
              `• *${it.productName}* (SKU: ${it.sku}) × ${it.quantity} — ${formatINR(it.unitPrice * it.quantity)}`
          )
          .join('\n')
      : '• Items currently waiting in your shopping cart';

  return `Hi ${params.customerName || 'Valued Customer'} 👋,

This is the Customer Care Executive from *${brand}*. We noticed you added the following item(s) to your cart a little while ago and didn't get a chance to complete your checkout:

${itemLines}

*Cart Total:* ${formatINR(params.cartTotal)}

Your items are still reserved in stock right now! Reply here if you have any questions about delivery, warranty, payment options, or store pickup — I'll be happy to help you complete your order quickly.${params.supportPhone ? `\n\nDirect Support Desk: ${params.supportPhone}` : ''}`;
}

