import QRCode from 'qrcode';

/**
 * Generate a dynamic QR code as a base64 Data URL
 */
export async function generateQrDataUrl(text: string, options?: QRCode.QRCodeToDataURLOptions): Promise<string> {
  try {
    const dataUrl = await QRCode.toDataURL(text, {
      width: options?.width || 280,
      margin: options?.margin || 1,
      color: {
        dark: options?.color?.dark || '#0f172a',
        light: options?.color?.light || '#ffffff',
      },
      errorCorrectionLevel: 'M',
      ...options,
    });
    return dataUrl;
  } catch (err) {
    console.error('Failed to generate QR code', err);
    return '';
  }
}

/**
 * Generate Indian UPI QR specification string (NPCI Spec)
 * Spec: upi://pay?pa={upiId}&pn={payeeName}&am={amount}&mam={amount}&tr={transactionRef}&cu=INR&mode=02
 */
export function buildUpiPaymentUri(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  transactionRef: string;
  note?: string;
  merchantCategoryCode?: string;
}): string {
  const {
    upiId,
    payeeName,
    amount,
    transactionRef,
    note = 'Javed Electronics Order',
    merchantCategoryCode,
  } = params;
  const amountStr = amount.toFixed(2);
  const query = [
    `pa=${encodeURIComponent(upiId)}`,
    `pn=${encodeURIComponent(payeeName)}`,
    `tr=${encodeURIComponent(transactionRef)}`,
    `tn=${encodeURIComponent(note)}`,
    `am=${amountStr}`,
    `mam=${amountStr}`,
    `cu=INR`,
    `mode=02`,
  ];
  if (merchantCategoryCode && /^\d{4}$/.test(merchantCategoryCode)) {
    query.push(`mc=${encodeURIComponent(merchantCategoryCode)}`);
  }
  return `upi://pay?${query.join('&')}`;
}

/**
 * Validates that a launch URI strictly uses an allowed UPI app intent scheme (blocks javascript:/data:/http:)
 */
export function isSafeUpiLaunchUri(uri: string): boolean {
  if (!uri || typeof uri !== 'string') return false;
  return /^(upi|tez|phonepe|paytmmp|bhim|intent):\/\//i.test(uri.trim());
}

/**
 * Build a secure, authenticated Orders URL without exposing sequential Order IDs,
 * customer IDs, or phone numbers in the URL.
 * If an opaque session-bound token (`ord_<32 hex>`) is passed, it is used;
 * otherwise returns the clean `/orders` route requiring authenticated login.
 */
export function buildOrderTrackingUrl(_orderId: string, opaqueSessionToken?: string): string {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://www.jemart.co.in';
  if (opaqueSessionToken && /^ord_[a-f0-9]{32}$/i.test(opaqueSessionToken)) {
    return `${origin}/orders/${opaqueSessionToken}`;
  }
  return `${origin}/orders`;
}
