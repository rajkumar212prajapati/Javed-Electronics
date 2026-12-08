import {
  STATUTORY_PROTECTED_STORAGE_KEYS,
  appendStatutoryAuditLog,
} from './statutoryCompliance';

export const WEBSITE_BACKUP_SCHEMA_VERSION = '2.0.0';

export interface WebsiteBackupSummary {
  totalKeys: number;
  totalSizeKb: number;
  counts: {
    products: number;
    categories: number;
    orders: number;
    accounts: number;
    outlets: number;
    serviceListings: number;
    serviceRequests: number;
    campaigns: number;
    coupons: number;
  };
}

export interface WebsiteBackupPayload {
  schemaVersion: string;
  appName: string;
  exportedAt: string;
  exportedBy: string;
  origin: string;
  summary: WebsiteBackupSummary;
  entries: Record<string, string>;
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const ALLOWED_KEY_PREFIX = 'je_retail_store_';
const EXCLUDED_SESSION_KEYS = new Set([
  'je_retail_store_user',
  'je_retail_store_isAuthenticated',
  'je_retail_store_currentRole',
  'je_retail_store_isOperationalView',
]);
const MAX_BACKUP_TEXT_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_BACKUP_ENTRIES = 150;

function isAllowedBackupKey(key: string): boolean {
  if (!key || FORBIDDEN_KEYS.has(key) || key.length > 200) return false;
  if (!key.startsWith(ALLOWED_KEY_PREFIX)) return false;
  if (EXCLUDED_SESSION_KEYS.has(key)) return false;
  return true;
}

function safeJsonArrayLength(raw: string | null | undefined): number {
  if (!raw) return 0;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

export function computeBackupSummaryFromEntries(
  entries: Record<string, string>
): WebsiteBackupSummary {
  const keys = Object.keys(entries);
  let totalBytes = 0;
  for (const k of keys) {
    totalBytes += k.length * 2 + (entries[k]?.length || 0) * 2;
  }

  return {
    totalKeys: keys.length,
    totalSizeKb: Math.max(1, Math.round((totalBytes / 1024) * 10) / 10),
    counts: {
      products: safeJsonArrayLength(entries['je_retail_store_products']),
      categories: safeJsonArrayLength(entries['je_retail_store_categories']),
      orders: safeJsonArrayLength(entries['je_retail_store_orders']),
      accounts: safeJsonArrayLength(entries['je_retail_store_accounts']),
      outlets: safeJsonArrayLength(entries['je_retail_store_outlets']),
      serviceListings: safeJsonArrayLength(entries['je_retail_store_service_listings']),
      serviceRequests: safeJsonArrayLength(entries['je_retail_store_service_requests']),
      campaigns: safeJsonArrayLength(entries['je_retail_store_campaigns']),
      coupons: safeJsonArrayLength(entries['je_retail_store_coupons']),
    },
  };
}

export function collectFullWebsiteBackup(params: {
  appName: string;
  exportedBy: string;
}): WebsiteBackupPayload {
  const entries: Record<string, string> = {};
  if (typeof window !== 'undefined' && window.localStorage) {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || !isAllowedBackupKey(key)) continue;
      const value = window.localStorage.getItem(key);
      if (value !== null) {
        entries[key] = value;
      }
    }
  }

  return {
    schemaVersion: WEBSITE_BACKUP_SCHEMA_VERSION,
    appName: params.appName || 'Javed Electronics',
    exportedAt: new Date().toISOString(),
    exportedBy: params.exportedBy || 'Super Admin',
    origin: typeof window !== 'undefined' ? window.location.origin : '',
    summary: computeBackupSummaryFromEntries(entries),
    entries,
  };
}

export function downloadWebsiteBackupJson(backup: WebsiteBackupPayload): string {
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
  const filename = `javed-electronics-full-backup-${stamp}.json`;
  const jsonText = JSON.stringify(backup, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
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

export function parseAndValidateBackupFile(rawText: string): {
  valid: boolean;
  error?: string;
  backup?: WebsiteBackupPayload;
} {
  try {
    if (typeof rawText !== 'string' || rawText.length > MAX_BACKUP_TEXT_BYTES) {
      return { valid: false, error: 'Backup file exceeds the 10 MB maximum allowed size.' };
    }
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { valid: false, error: 'Invalid backup file: root JSON must be an object.' };
    }
    if (!parsed.entries || typeof parsed.entries !== 'object' || Array.isArray(parsed.entries)) {
      return {
        valid: false,
        error: 'Invalid backup format: missing "entries" storage map. Please upload a valid Website Backup JSON.',
      };
    }

    const sanitizedEntries: Record<string, string> = Object.create(null);
    const rawEntries = parsed.entries as Record<string, unknown>;
    let addedCount = 0;
    for (const key of Object.keys(rawEntries)) {
      if (!isAllowedBackupKey(key)) continue;
      if (addedCount >= MAX_BACKUP_ENTRIES) break;
      const val = rawEntries[key];
      if (typeof val === 'string') {
        sanitizedEntries[key] = val;
        addedCount++;
      } else if (val !== undefined && val !== null) {
        sanitizedEntries[key] = JSON.stringify(val);
        addedCount++;
      }
    }

    if (addedCount === 0) {
      return {
        valid: false,
        error: 'Backup file contains 0 valid store data entries.',
      };
    }

    const plainEntries: Record<string, string> = {};
    for (const k of Object.keys(sanitizedEntries)) {
      plainEntries[k] = sanitizedEntries[k];
    }

    const summary = computeBackupSummaryFromEntries(plainEntries);
    const normalized: WebsiteBackupPayload = {
      schemaVersion: String(parsed.schemaVersion || '1.0.0').slice(0, 20),
      appName: String(parsed.appName || 'Javed Electronics').slice(0, 80),
      exportedAt: String(parsed.exportedAt || new Date().toISOString()).slice(0, 40),
      exportedBy: String(parsed.exportedBy || 'Admin').slice(0, 80),
      origin: String(parsed.origin || '').slice(0, 120),
      summary,
      entries: plainEntries,
    };

    return { valid: true, backup: normalized };
  } catch {
    return {
      valid: false,
      error: 'Could not parse JSON file. Ensure the file is an uncorrupted website backup (.json).',
    };
  }
}

export function restoreWebsiteBackup(backup: WebsiteBackupPayload): {
  success: boolean;
  restoredKeys: number;
  message: string;
} {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { success: false, restoredKeys: 0, message: 'Browser storage unavailable.' };
    }

    // Preserve active authenticated session so restoring data never hijacks or drops admin role state
    const preservedSession: Array<[string, string]> = [];
    for (const sessionKey of EXCLUDED_SESSION_KEYS) {
      const existingVal = window.localStorage.getItem(sessionKey);
      if (existingVal !== null) {
        preservedSession.push([sessionKey, existingVal]);
      }
    }

    // Clear only store-namespaced keys instead of unrelated origin keys
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && isAllowedBackupKey(k)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }

    let count = 0;
    for (const [key, value] of Object.entries(backup.entries)) {
      if (!isAllowedBackupKey(key) || typeof value !== 'string') continue;
      if (count >= MAX_BACKUP_ENTRIES) break;
      window.localStorage.setItem(key, value);
      count++;
    }

    for (const [sKey, sVal] of preservedSession) {
      window.localStorage.setItem(sKey, sVal);
    }

    appendStatutoryAuditLog({
      authority: 'POLICE_CERT_IN',
      eventType: 'WEBSITE_BACKUP_RESTORED',
      severity: 'warning',
      actorName: 'Super Admin',
      actorRole: 'super_admin',
      summary: `Restored ${count} operational storage modules from backup snapshot (${backup.exportedAt}).`,
      legalBasis: 'CERT-In Directive (28 Apr 2022) & MCA Audit Trail Rules — system state restoration logged',
    });

    return {
      success: true,
      restoredKeys: count,
      message: `Successfully restored ${count} website data modules from backup (${new Date(
        backup.exportedAt
      ).toLocaleString('en-IN')}). Reloading...`,
    };
  } catch (err) {
    return {
      success: false,
      restoredKeys: 0,
      message:
        err instanceof Error
          ? `Restore failed (storage quota or browser error): ${err.message}`
          : 'Restore failed due to browser storage limits.',
    };
  }
}

export function deleteAllWebsiteData(mode: 'wipe_empty' | 'factory_reset'): {
  success: boolean;
  message: string;
} {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { success: false, message: 'Browser storage unavailable.' };
    }

    // Statutory Evidence Preservation Lock (CGST Sec 36 72-month retention & CERT-In 180-day ICT log retention):
    // Preserve immutable audit logs, CGST Sec 34 Credit Notes, Consumer Grievance Tickets & Fraud Incident Logs across wipes.
    const preservedStatutoryRecords: Array<[string, string]> = [];
    for (const protectedKey of STATUTORY_PROTECTED_STORAGE_KEYS) {
      const existingVal = window.localStorage.getItem(protectedKey);
      if (existingVal !== null) {
        preservedStatutoryRecords.push([protectedKey, existingVal]);
      }
    }

    if (mode === 'factory_reset') {
      window.localStorage.clear();
      for (const [pKey, pVal] of preservedStatutoryRecords) {
        window.localStorage.setItem(pKey, pVal);
      }
      appendStatutoryAuditLog({
        authority: 'POLICE_CERT_IN',
        eventType: 'FACTORY_RESET_EXECUTED',
        severity: 'critical',
        actorName: 'Super Admin',
        actorRole: 'super_admin',
        summary: 'Factory reset executed on operational datasets. Statutory audit logs, GST Credit Notes, Fraud Logs & Grievance Tickets preserved under retention lock.',
        legalBasis: 'CGST Act Sec 36 (6-Yr Record Retention) & CERT-In Directive (180-Day Log Retention)',
      });
      return {
        success: true,
        message:
          'Operational website data reset to clean defaults. Statutory Audit Logs, GST Credit Notes, Fraud Logs & Grievance Tickets were preserved under CGST Sec 36 / CERT-In retention lock. Reloading...',
      };
    }

    // Preserve Super Admin authentication & super_admin account so admin isn't locked out after wiping operational data
    const savedUser = window.localStorage.getItem('je_retail_store_user');
    const savedAccountsRaw = window.localStorage.getItem('je_retail_store_accounts');
    let preservedAdminAccounts: unknown[] = [];
    if (savedAccountsRaw) {
      try {
        const parsed = JSON.parse(savedAccountsRaw);
        if (Array.isArray(parsed)) {
          preservedAdminAccounts = parsed.filter(
            (acc: { role?: string }) => acc && acc.role === 'super_admin'
          );
        }
      } catch {
        // Ignore parse error
      }
    }

    window.localStorage.clear();

    // Restore statutory evidence & audit logs immediately
    for (const [pKey, pVal] of preservedStatutoryRecords) {
      window.localStorage.setItem(pKey, pVal);
    }

    // Write explicit empty datasets for all core operational collections so the website starts completely blank
    const emptyCollectionKeys = [
      'je_retail_store_products',
      'je_retail_store_orders',
      'je_retail_store_cart',
      'je_retail_store_wishlist',
      'je_retail_store_stockMovements',
      'je_retail_store_campaigns',
      'je_retail_store_coupons',
      'je_retail_store_referral_records',
      'je_retail_store_promotional_pages',
      'je_retail_store_return_exchange_requests',
      'je_retail_store_payoutItems',
      'je_retail_store_stockTransfers',
      'je_retail_store_service_listings',
      'je_retail_store_service_requests',
      'je_retail_store_customer_chat_sessions',
      'je_retail_store_store_notifications',
      'je_retail_store_maha_sale_deals',
      'je_retail_store_fba_inbound_requests',
      'je_retail_store_supply_chain_pos',
      'je_retail_store_supply_chain_settlements',
    ];
    for (const k of emptyCollectionKeys) {
      window.localStorage.setItem(k, '[]');
    }

    if (preservedAdminAccounts.length > 0) {
      window.localStorage.setItem(
        'je_retail_store_accounts',
        JSON.stringify(preservedAdminAccounts)
      );
    }
    if (savedUser) {
      window.localStorage.setItem('je_retail_store_user', savedUser);
      window.localStorage.setItem('je_retail_store_isAuthenticated', 'true');
      window.localStorage.setItem('je_retail_store_currentRole', 'super_admin');
      window.localStorage.setItem('je_retail_store_isOperationalView', 'true');
    }

    appendStatutoryAuditLog({
      authority: 'POLICE_CERT_IN',
      eventType: 'OPERATIONAL_DATA_WIPED',
      severity: 'critical',
      actorName: 'Super Admin',
      actorRole: 'super_admin',
      summary: 'Super Admin wiped operational store datasets. Immutable CERT-In audit logs, GST Credit Notes, Grievance Tickets & Fraud Logs were automatically preserved.',
      legalBasis: 'CGST Act Sec 36 (72-Month Retention) & CERT-In Directive (180-Day Forensic Log Retention)',
    });

    return {
      success: true,
      message:
        'Operational store data cleared. Statutory Audit Logs, GST Credit Notes, Fraud Logs & Grievance Tickets remain locked & preserved under CGST Sec 36 / CERT-In compliance. Reloading...',
    };
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Failed to delete website data.',
    };
  }
}
