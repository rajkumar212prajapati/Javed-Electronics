import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { getRuntimeDataDir } from './runtimePaths.ts';
import type { ActionConsentAuditRecord } from '../types/actionConfirmation.ts';

interface OperationalConsentAuditStore {
  records: ActionConsentAuditRecord[];
}

const MAX_AUDIT_RECORDS = 5000;
let memoryStore: OperationalConsentAuditStore | null = null;

function getStoreFilePath(): string {
  const baseDir = path.resolve(getRuntimeDataDir());
  const target = path.resolve(baseDir, 'operational-consent-audit.json');
  if (!target.startsWith(baseDir + path.sep) && target !== baseDir) {
    throw new Error('Invalid audit storage path.');
  }
  return target;
}

function loadStore(): OperationalConsentAuditStore {
  if (memoryStore) return memoryStore;
  const filePath = getStoreFilePath();
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (parsed && Array.isArray(parsed.records)) {
        memoryStore = { records: parsed.records.slice(0, MAX_AUDIT_RECORDS) };
        return memoryStore;
      }
    }
  } catch {
    // Fallback cleanly to empty in-memory store
  }
  memoryStore = { records: [] };
  return memoryStore;
}

function persistStore(store: OperationalConsentAuditStore): void {
  memoryStore = store;
  const filePath = getStoreFilePath();
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(store, null, 2), 'utf8');
  } catch {
    // Read-only serverless filesystem fallback
  }
}

function sanitizeText(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/[\r\n\t\x00-\x1f\x7f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function computeIntegrityHash(payload: string, prevHash: string): string {
  return crypto
    .createHash('sha256')
    .update(`${prevHash}|${payload}`)
    .digest('hex');
}

export interface AppendConsentAuditInput {
  userId: string;
  userName: string;
  role: string;
  module: string;
  actionName: string;
  targetRecordId?: string | null;
  confirmationStatus: 'confirmed';
  apiExecutionStatus: 'success' | 'failed';
  errorMessage?: string;
  ipAddress: string;
  deviceInfo: string;
  authSource: 'server_rbac_session' | 'device_session';
}

export function appendOperationalConsentAudit(
  input: AppendConsentAuditInput
): ActionConsentAuditRecord {
  if (input.confirmationStatus !== 'confirmed') {
    throw new Error('Only confirmed user actions may be recorded in the consent audit log.');
  }
  if (input.apiExecutionStatus !== 'success' && input.apiExecutionStatus !== 'failed') {
    throw new Error('Invalid apiExecutionStatus. Must be "success" or "failed".');
  }

  const actionName = sanitizeText(input.actionName, 200);
  if (actionName.length < 2) {
    throw new Error('actionName is required and must be at least 2 characters.');
  }

  const moduleName = sanitizeText(input.module || 'operational_portal', 80) || 'operational_portal';
  const targetRecordId = input.targetRecordId ? sanitizeText(input.targetRecordId, 120) : null;
  const errorMessage = input.errorMessage ? sanitizeText(input.errorMessage, 320) : undefined;
  const userId = sanitizeText(input.userId, 100) || 'unknown';
  const userName = sanitizeText(input.userName, 120) || 'Operational User';
  const role = sanitizeText(input.role, 64) || 'staff';
  const ipAddress = sanitizeText(input.ipAddress, 64) || 'unknown';
  const deviceInfo = sanitizeText(input.deviceInfo, 220) || 'unknown';

  const store = loadStore();
  const timestamp = new Date().toISOString();
  const prevHash = store.records.length > 0 ? store.records[0].integrityHash : 'CONSENT_GENESIS';
  const integrityHash = computeIntegrityHash(
    `${timestamp}|${userId}|${role}|${moduleName}|${actionName}|${targetRecordId || ''}|confirmed|${input.apiExecutionStatus}`,
    prevHash
  );

  const record: ActionConsentAuditRecord = {
    id: `consent-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    userId,
    userName,
    role,
    module: moduleName,
    actionName,
    targetRecordId,
    confirmationStatus: 'confirmed',
    timestamp,
    apiExecutionStatus: input.apiExecutionStatus,
    ...(errorMessage ? { errorMessage } : {}),
    ipAddress,
    deviceInfo,
    integrityHash,
    authSource: input.authSource,
  };

  store.records.unshift(record);
  if (store.records.length > MAX_AUDIT_RECORDS) {
    store.records.length = MAX_AUDIT_RECORDS;
  }
  persistStore(store);
  return record;
}

export function listOperationalConsentAudits(filters?: {
  module?: string;
  role?: string;
  status?: string;
  search?: string;
  limit?: number;
}): {
  records: ActionConsentAuditRecord[];
  total: number;
  summary: {
    totalConfirmed: number;
    succeeded: number;
    failed: number;
    modulesCovered: number;
  };
} {
  const store = loadStore();
  const moduleFilter = sanitizeText(filters?.module, 80).toLowerCase();
  const roleFilter = sanitizeText(filters?.role, 64).toLowerCase();
  const statusFilter = sanitizeText(filters?.status, 20).toLowerCase();
  const search = sanitizeText(filters?.search, 120).toLowerCase();
  const limit = Math.min(Math.max(Number(filters?.limit) || 150, 1), 500);

  const filtered = store.records.filter((r) => {
    if (moduleFilter && moduleFilter !== 'all' && r.module.toLowerCase() !== moduleFilter) return false;
    if (roleFilter && roleFilter !== 'all' && r.role.toLowerCase() !== roleFilter) return false;
    if (statusFilter && statusFilter !== 'all' && r.apiExecutionStatus !== statusFilter) return false;
    if (search) {
      const hay = `${r.userName} ${r.userId} ${r.role} ${r.module} ${r.actionName} ${r.targetRecordId || ''} ${r.errorMessage || ''} ${r.ipAddress}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const moduleSet = new Set(store.records.map((r) => r.module));
  let succeeded = 0;
  let failed = 0;
  for (const r of store.records) {
    if (r.apiExecutionStatus === 'success') succeeded += 1;
    else failed += 1;
  }

  return {
    records: filtered.slice(0, limit),
    total: filtered.length,
    summary: {
      totalConfirmed: store.records.length,
      succeeded,
      failed,
      modulesCovered: moduleSet.size,
    },
  };
}
