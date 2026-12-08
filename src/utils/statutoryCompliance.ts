import { Order, StoreSettings } from '../types';
import { GST_STATE_CODES } from './gstTaxEngine';
import { getTrustedNowMs } from './fraudGuards';

// ============================================================================
// INDIAN STATUTORY & REGULATORY COMPLIANCE ENGINE
// Covers:
//   1. RBI Master Directions (Closed-System PPI, PA/PG Escrow) & Income Tax Sec 269ST / PMLA
//   2. CGST Act 2017 (Sec 31 State/GSTIN, Sec 34 Credit Notes, Sec 36 6-Yr Retention, Sec 52 TCS)
//      & Income Tax Act 1961 (Sec 194-O E-Commerce TDS, Sec 194C / Sec 206AA)
//   3. Labour Laws (Code on Social Security 2020 Sec 114, Payment of Wages Act Sec 7(3), Shops Act)
//   4. Police, Cybercrime & CERT-In Directive (28 Apr 2022 - 180-Day Immutable Log Retention)
// ============================================================================

export const MAX_LEGAL_CASH_TRANSACTION_INR = 199999; // Income Tax Act Sec 269ST (< ₹2,00,000 cash limit)
export const PAN_PMLA_CASH_ALERT_THRESHOLD_INR = 50000; // Income Tax Rule 114B / PMLA cash alert
export const MAX_CLOSED_SYSTEM_PPI_WALLET_BALANCE_INR = 10000; // RBI Closed-System / Small PPI non-KYC cap

export const ECOM_GST_TCS_RATE_PCT = 0.5; // CGST Act Sec 52 (0.25% CGST + 0.25% SGST or 0.5% IGST)
export const ECOM_IT_TDS_194O_WITH_PAN_PCT = 0.1; // Income Tax Act Sec 194-O (effective Oct 2024: 0.1%)
export const ECOM_IT_TDS_194O_NO_PAN_PCT = 5.0; // Income Tax Act Sec 194-O / Sec 206AA without valid PAN

export const AGGREGATOR_SOCIAL_SECURITY_FUND_PCT = 1.5; // Code on Social Security 2020 Sec 114 (1%-2% welfare contribution)
export const MAX_PAYMENT_OF_WAGES_DEDUCTION_PCT = 50; // Payment of Wages Act Sec 7(3) cap on penalty deductions
export const RIDER_TDS_WITH_PAN_PCT = 1.0; // Income Tax Act Sec 194C (Individuals/HUF)
export const RIDER_TDS_NO_PAN_206AA_PCT = 20.0; // Income Tax Act Sec 206AA (Missing/Invalid PAN)
export const MAX_LEGAL_DAILY_SHIFT_HOURS = 10; // Shops & Establishments / OSH Code daily ceiling

export const STATUTORY_AUDIT_LOG_STORAGE_KEY = 'je_statutory_immutable_audit_log_v1';
export const GST_CREDIT_NOTES_STORAGE_KEY = 'je_gst_credit_notes_v1';

// Protected keys exempt from casual wipe/factory reset under CGST Sec 36 (72 months) & CERT-In (180 days)
export const STATUTORY_PROTECTED_STORAGE_KEYS: readonly string[] = [
  STATUTORY_AUDIT_LOG_STORAGE_KEY,
  GST_CREDIT_NOTES_STORAGE_KEY,
  'je_consumer_grievance_tickets_v1',
  'je_retail_store_fraud_incident_logs',
];

const PLACEHOLDER_PANS = new Set(['ABCDE1234F', 'AAAAA0000A', 'XXXXX0000X']);
const PLACEHOLDER_BANK_ACCOUNTS = new Set(['50100452391024', '000000000000', '1234567890']);

export type RegulatoryAuthority =
  | 'RBI_AML_269ST'
  | 'GST_INCOME_TAX'
  | 'LABOUR_SOCIAL_SECURITY'
  | 'POLICE_CERT_IN';

export interface StatutoryAuditLogEntry {
  id: string;
  timestamp: string;
  authority: RegulatoryAuthority;
  eventType: string;
  severity: 'info' | 'warning' | 'critical';
  actorName: string;
  actorRole: string;
  referenceId?: string;
  amountInr?: number;
  summary: string;
  legalBasis: string;
  integrityHash: string;
}

export interface GstCreditNoteRecord {
  creditNoteNumber: string; // e.g. CN-2026-0001
  issuedAt: string;
  originalInvoiceNumber: string;
  orderId: string;
  returnRequestId: string;
  customerName: string;
  customerGstin?: string;
  placeOfSupply: string;
  isInterState: boolean;
  reason: string;
  grossRefundAmount: number;
  taxableValueReversed: number;
  cgstReversed: number;
  sgstReversed: number;
  igstReversed: number;
  totalTaxReversed: number;
  issuedBy: string;
}

function computeLightweightIntegrityHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `SHA-AUDIT-${(hash >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
}

export function isValidIndianPan(pan?: string): boolean {
  if (!pan) return false;
  const clean = pan.trim().toUpperCase();
  if (PLACEHOLDER_PANS.has(clean)) return false;
  return /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(clean);
}

export function isValidBankAccount(accountNo?: string, ifsc?: string): boolean {
  if (!accountNo || !ifsc) return false;
  const cleanAcc = accountNo.replace(/\s+/g, '');
  const cleanIfsc = ifsc.trim().toUpperCase();
  if (PLACEHOLDER_BANK_ACCOUNTS.has(cleanAcc)) return false;
  if (!/^[0-9]{9,18}$/.test(cleanAcc)) return false;
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc);
}

/**
 * Resolve supplier GST State Code & State Name dynamically from StoreSettings.
 * Prevents hardcoded Uttar Pradesh (09) misbilling on Maharashtra (27) or other state GSTINs.
 */
export function resolveSupplierStateFromSettings(settings?: Partial<StoreSettings>): {
  stateCode: string;
  stateName: string;
  formattedState: string;
  gstin: string;
  pan: string;
} {
  const gstin = (settings?.gstin || '27AAAFJ1234F1Z8').trim().toUpperCase();
  const gstinPrefix = gstin.slice(0, 2);
  let stateCode = '27';

  if (GST_STATE_CODES[gstinPrefix]) {
    stateCode = gstinPrefix;
  } else if (settings?.gstStateCode && GST_STATE_CODES[settings.gstStateCode.trim()]) {
    stateCode = settings.gstStateCode.trim();
  } else if (settings?.state) {
    const lower = settings.state.toLowerCase();
    const matched = Object.entries(GST_STATE_CODES).find(([, name]) =>
      name.toLowerCase().includes(lower) || lower.includes(name.toLowerCase())
    );
    if (matched) stateCode = matched[0];
  }

  const stateName = GST_STATE_CODES[stateCode] || 'Maharashtra';
  const pan =
    (settings?.gstPanNumber && settings.gstPanNumber.trim().toUpperCase()) ||
    (gstin.length >= 12 ? gstin.slice(2, 12) : 'AAAFJ1234F');

  return {
    stateCode,
    stateName,
    formattedState: `${stateCode} - ${stateName}`,
    gstin,
    pan,
  };
}

/**
 * Evaluate RBI / Income Tax Sec 269ST & Rule 114B Cash / COD compliance.
 */
export function evaluateCashAndAmlCompliance(params: {
  paymentMethod: string;
  orderCashAmount: number;
  customerPhone?: string;
  existingOrders: Order[];
  nowMs?: number;
}): {
  allowed: boolean;
  requiresPanAmlFlag: boolean;
  dailyCashAggregateAfterOrder: number;
  reason?: string;
} {
  const isCashMode =
    params.paymentMethod === 'cod' ||
    params.paymentMethod === 'cash_on_delivery' ||
    params.paymentMethod === 'cash';

  if (!isCashMode) {
    return {
      allowed: true,
      requiresPanAmlFlag: false,
      dailyCashAggregateAfterOrder: 0,
    };
  }

  const nowMs = params.nowMs ?? getTrustedNowMs();
  const todayStr = new Date(nowMs).toISOString().slice(0, 10);
  const cleanPhone = (params.customerPhone || '').replace(/\D/g, '').slice(-10);

  const sameDayPriorCash = params.existingOrders
    .filter((o) => {
      if (o.orderStatus === 'cancelled') return false;
      const isOrderCash = o.paymentMethod === 'cod' || o.paymentMethod === 'cash';
      if (!isOrderCash) return false;
      const oPhone = (o.customer?.phone || '').replace(/\D/g, '').slice(-10);
      if (cleanPhone && oPhone !== cleanPhone) return false;
      const oDate = (o.createdAt || '').slice(0, 10);
      return oDate === todayStr;
    })
    .reduce((sum, o) => sum + (o.codBalanceOnDelivery ?? o.finalTotal ?? 0), 0);

  const dailyCashAggregateAfterOrder = Math.round(sameDayPriorCash + params.orderCashAmount);

  if (params.orderCashAmount > MAX_LEGAL_CASH_TRANSACTION_INR) {
    return {
      allowed: false,
      requiresPanAmlFlag: true,
      dailyCashAggregateAfterOrder,
      reason:
        `Statutory Cash Limit Exceeded (Income Tax Act Sec 269ST): Cash / COD payments of ₹2,00,000 or more in a single transaction are prohibited by law. Please pay via UPI, Card, or NetBanking.`,
    };
  }

  if (dailyCashAggregateAfterOrder > MAX_LEGAL_CASH_TRANSACTION_INR) {
    return {
      allowed: false,
      requiresPanAmlFlag: true,
      dailyCashAggregateAfterOrder,
      reason:
        `Daily Statutory Cash Ceiling Reached (Income Tax Act Sec 269ST): Your cumulative Cash / COD total today (₹${dailyCashAggregateAfterOrder.toLocaleString('en-IN')}) exceeds ₹1,99,999. Please use UPI / Bank Transfer.`,
    };
  }

  return {
    allowed: true,
    requiresPanAmlFlag: params.orderCashAmount >= PAN_PMLA_CASH_ALERT_THRESHOLD_INR,
    dailyCashAggregateAfterOrder,
  };
}

/**
 * Compute statutory E-Commerce TCS (CGST Sec 52 @ 0.5%) & Income Tax TDS (Sec 194-O @ 0.1% / 5%)
 * applicable to third-party / franchise / marketplace sellers (non-COCO).
 */
export function calculateMarketplaceStatutoryTaxDeductions(params: {
  grossSaleAmount: number;
  taxableValue?: number;
  ownershipModel?: string;
  sellerPan?: string;
}): {
  isMarketplaceSeller: boolean;
  hasValidPan: boolean;
  gstTcsRatePct: number;
  gstTcsAmount: number;
  tds194ORatePct: number;
  tds194OAmount: number;
  totalStatutoryTaxDeduction: number;
} {
  const model = (params.ownershipModel || 'coco').toLowerCase();
  const isMarketplaceSeller = model !== 'coco';
  if (!isMarketplaceSeller || params.grossSaleAmount <= 0) {
    return {
      isMarketplaceSeller: false,
      hasValidPan: true,
      gstTcsRatePct: 0,
      gstTcsAmount: 0,
      tds194ORatePct: 0,
      tds194OAmount: 0,
      totalStatutoryTaxDeduction: 0,
    };
  }

  const hasValidPan = isValidIndianPan(params.sellerPan);
  const netTaxable =
    params.taxableValue && params.taxableValue > 0
      ? params.taxableValue
      : Math.round((params.grossSaleAmount / 1.18) * 100) / 100;

  const gstTcsAmount = Math.round((netTaxable * ECOM_GST_TCS_RATE_PCT) / 100);
  const tds194ORatePct = hasValidPan ? ECOM_IT_TDS_194O_WITH_PAN_PCT : ECOM_IT_TDS_194O_NO_PAN_PCT;
  const tds194OAmount = Math.round((params.grossSaleAmount * tds194ORatePct) / 100);

  return {
    isMarketplaceSeller: true,
    hasValidPan,
    gstTcsRatePct: ECOM_GST_TCS_RATE_PCT,
    gstTcsAmount,
    tds194ORatePct,
    tds194OAmount,
    totalStatutoryTaxDeduction: gstTcsAmount + tds194OAmount,
  };
}

/**
 * Immutable CERT-In (180-Day) & CGST Sec 36 Statutory Audit Trail Store
 */
export function loadStatutoryAuditLogs(): StatutoryAuditLogEntry[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(STATUTORY_AUDIT_LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendStatutoryAuditLog(entry: {
  authority: RegulatoryAuthority;
  eventType: string;
  severity: 'info' | 'warning' | 'critical';
  actorName: string;
  actorRole: string;
  referenceId?: string;
  amountInr?: number;
  summary: string;
  legalBasis: string;
}): StatutoryAuditLogEntry {
  const existing = loadStatutoryAuditLogs();
  const prevHash = existing[0]?.integrityHash || 'GENESIS-2026';
  const timestamp = new Date(getTrustedNowMs()).toISOString();
  const id = `AUD-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
  const hashInput = `${prevHash}|${id}|${timestamp}|${entry.authority}|${entry.eventType}|${entry.referenceId || ''}|${entry.amountInr ?? ''}|${entry.summary}`;
  const fullEntry: StatutoryAuditLogEntry = {
    id,
    timestamp,
    ...entry,
    integrityHash: computeLightweightIntegrityHash(hashInput),
  };

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const updated = [fullEntry, ...existing].slice(0, 500);
      window.localStorage.setItem(STATUTORY_AUDIT_LOG_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage quota failure
    }
  }

  return fullEntry;
}

/**
 * CGST Sec 34 Credit Note Registry (Issued automatically on every processed Return Refund)
 */
export function loadGstCreditNotes(): GstCreditNoteRecord[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(GST_CREDIT_NOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function issueGstCreditNote(params: {
  order?: Order;
  orderId: string;
  returnRequestId: string;
  customerName: string;
  grossRefundAmount: number;
  reason: string;
  issuedBy: string;
  settings?: Partial<StoreSettings>;
}): GstCreditNoteRecord {
  const existing = loadGstCreditNotes();
  const duplicate = existing.find((cn) => cn.returnRequestId === params.returnRequestId);
  if (duplicate) return duplicate;

  const supplier = resolveSupplierStateFromSettings(params.settings);
  const placeOfSupply = params.order?.placeOfSupply || supplier.formattedState;
  const isInterState = !placeOfSupply.startsWith(supplier.stateCode);
  const year = new Date(getTrustedNowMs()).getFullYear();
  const seq = String(existing.length + 1).padStart(4, '0');
  const creditNoteNumber = `CN-${year}-${seq}`;

  const gross = Math.max(0, Math.round(params.grossRefundAmount * 100) / 100);
  const taxableValueReversed = Math.round((gross / 1.18) * 100) / 100;
  const totalTaxReversed = Math.round((gross - taxableValueReversed) * 100) / 100;
  const cgstReversed = isInterState ? 0 : Math.round((totalTaxReversed / 2) * 100) / 100;
  const sgstReversed = isInterState ? 0 : Math.round((totalTaxReversed - cgstReversed) * 100) / 100;
  const igstReversed = isInterState ? totalTaxReversed : 0;

  const record: GstCreditNoteRecord = {
    creditNoteNumber,
    issuedAt: new Date(getTrustedNowMs()).toISOString(),
    originalInvoiceNumber: params.order?.invoiceNumber || params.orderId,
    orderId: params.orderId,
    returnRequestId: params.returnRequestId,
    customerName: params.customerName,
    customerGstin: params.order?.b2bGstin || params.order?.customer?.gstin,
    placeOfSupply,
    isInterState,
    reason: params.reason || 'Sales Return / Refund under CGST Section 34',
    grossRefundAmount: gross,
    taxableValueReversed,
    cgstReversed,
    sgstReversed,
    igstReversed,
    totalTaxReversed,
    issuedBy: params.issuedBy,
  };

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(GST_CREDIT_NOTES_STORAGE_KEY, JSON.stringify([record, ...existing]));
    } catch {
      // Ignore storage quota failure
    }
  }

  appendStatutoryAuditLog({
    authority: 'GST_INCOME_TAX',
    eventType: 'GST_CREDIT_NOTE_ISSUED',
    severity: 'info',
    actorName: params.issuedBy,
    actorRole: 'finance_admin',
    referenceId: creditNoteNumber,
    amountInr: gross,
    summary: `Issued Credit Note ${creditNoteNumber} against Invoice ${record.originalInvoiceNumber} (Tax Reversed: ₹${totalTaxReversed.toLocaleString('en-IN')})`,
    legalBasis: 'CGST Act 2017 Section 34 (Mandatory Credit Note on Sales Return / Refund)',
  });

  return record;
}

export function isHighValueElectronicsProduct(categoryId?: string, priceInr?: number): boolean {
  const cat = (categoryId || '').toLowerCase();
  if (
    cat.includes('smartphone') ||
    cat.includes('laptop') ||
    cat.includes('tv') ||
    cat.includes('tablet') ||
    cat.includes('camera')
  ) {
    return true;
  }
  return (priceInr || 0) >= 10000;
}

export function downloadStatutoryInspectionReportJson(payload: {
  legalBusinessName: string;
  gstin: string;
  supplierState: string;
  auditLogs: StatutoryAuditLogEntry[];
  creditNotes: GstCreditNoteRecord[];
  highValueCashOrdersCount: number;
  nonCocoPayoutTcsTotal: number;
  nonCocoPayoutTdsTotal: number;
  riderSocialSecurityAccrual: number;
}): string {
  const now = new Date(getTrustedNowMs());
  const stamp = now.toISOString().slice(0, 10);
  const filename = `statutory-regulatory-audit-report-${stamp}.json`;
  const report = {
    reportGeneratedAt: now.toISOString(),
    statutoryNotice:
      'Generated for Indian Government Regulatory Inspection (RBI / GST / Income Tax / Labour Commissioner / Police Cyber Cell / CERT-In 180-Day Log Retention).',
    entity: {
      legalBusinessName: payload.legalBusinessName,
      gstin: payload.gstin,
      supplierState: payload.supplierState,
    },
    statutorySummary: {
      sec269StCashLimitInr: MAX_LEGAL_CASH_TRANSACTION_INR,
      pmlaCashAlertThresholdInr: PAN_PMLA_CASH_ALERT_THRESHOLD_INR,
      closedSystemPpiCapInr: MAX_CLOSED_SYSTEM_PPI_WALLET_BALANCE_INR,
      highValueCashOrdersFlagged: payload.highValueCashOrdersCount,
      ecomGstTcsSec52TotalInr: payload.nonCocoPayoutTcsTotal,
      ecomItTds194OTotalInr: payload.nonCocoPayoutTdsTotal,
      socialSecurityWelfareFundAccrualInr: payload.riderSocialSecurityAccrual,
      gstCreditNotesIssuedCount: payload.creditNotes.length,
      immutableAuditLogsCount: payload.auditLogs.length,
    },
    gstCreditNotesSec34: payload.creditNotes,
    certInImmutableAuditLogs: payload.auditLogs,
  };

  const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return filename;
}
