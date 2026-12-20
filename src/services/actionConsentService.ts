import { getAdminAuthHeaders } from '../utils/adminServerAuth';
import { getStoredDeviceSessionToken } from '../utils/deviceDetection';
import type { ActionConsentAuditRecord } from '../types/actionConfirmation';

function buildConsentHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...getAdminAuthHeaders(),
  };
  const deviceToken = getStoredDeviceSessionToken();
  if (deviceToken) {
    headers['X-Device-Session-Token'] = deviceToken;
  }
  return headers;
}

export async function recordOperationalConsentAudit(payload: {
  module: string;
  actionName: string;
  targetRecordId?: string | null;
  apiExecutionStatus: 'success' | 'failed';
  errorMessage?: string;
}): Promise<ActionConsentAuditRecord | null> {
  try {
    const res = await fetch('/api/operational-consent/audit', {
      method: 'POST',
      credentials: 'include',
      headers: buildConsentHeaders(),
      body: JSON.stringify({
        module: payload.module,
        actionName: payload.actionName,
        targetRecordId: payload.targetRecordId ?? null,
        confirmationStatus: 'confirmed',
        apiExecutionStatus: payload.apiExecutionStatus,
        ...(payload.errorMessage ? { errorMessage: payload.errorMessage } : {}),
        deviceInfo: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
      }),
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    return data?.ok && data?.record ? (data.record as ActionConsentAuditRecord) : null;
  } catch {
    return null;
  }
}

export async function fetchOperationalConsentAudits(filters?: {
  module?: string;
  role?: string;
  status?: string;
  search?: string;
  limit?: number;
}): Promise<{
  records: ActionConsentAuditRecord[];
  total: number;
  summary: {
    totalConfirmed: number;
    succeeded: number;
    failed: number;
    modulesCovered: number;
  };
}> {
  const qs = new URLSearchParams();
  if (filters?.module && filters.module !== 'all') qs.set('module', filters.module);
  if (filters?.role && filters.role !== 'all') qs.set('role', filters.role);
  if (filters?.status && filters.status !== 'all') qs.set('status', filters.status);
  if (filters?.search?.trim()) qs.set('search', filters.search.trim());
  if (filters?.limit) qs.set('limit', String(filters.limit));

  const res = await fetch(`/api/operational-consent/audit${qs.toString() ? `?${qs.toString()}` : ''}`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    headers: buildConsentHeaders(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || `Failed to load consent audit logs (${res.status})`);
  }
  return {
    records: Array.isArray(data.records) ? data.records : [],
    total: Number(data.total || 0),
    summary: data.summary || {
      totalConfirmed: 0,
      succeeded: 0,
      failed: 0,
      modulesCovered: 0,
    },
  };
}
