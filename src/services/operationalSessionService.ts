import { getAdminAuthHeaders } from '../utils/adminServerAuth';
import { getStoredDeviceSessionToken } from '../utils/deviceDetection';

export interface OperationalSessionPolicyClient {
  mpinLockAfterMinutes: number;
  mpinReturnGraceSeconds: number;
  sessionMaxHours: number;
  enforceSingleDevice: boolean;
  requireMpinAfterSecondDeviceLogin: boolean;
  updatedAt: string;
}

export interface OperationalSessionPolicyAdmin extends OperationalSessionPolicyClient {
  updatedBy: string;
  persistenceMode: 'supabase' | 'disk' | 'ephemeral';
  persistedDurably: boolean;
}

export interface OperationalMpinStatus {
  hasMpin: boolean;
  pinLength: 4 | 6 | null;
  lockedUntil: string | null;
  updatedAt: string | null;
}

export type MpinGateMode = 'none' | 'setup' | 'verify';

export interface OperationalLockMeta {
  userId: string;
  isLocked: boolean;
  gateMode: MpinGateMode;
  reason: 'initial_setup' | 'second_device' | 'returned' | 'idle' | 'manual' | null;
  lastActiveAt: number;
  leftAt: number | null;
  loginAt: number;
}

const DEFAULT_POLICY: OperationalSessionPolicyClient = {
  mpinLockAfterMinutes: 5,
  mpinReturnGraceSeconds: 15,
  sessionMaxHours: 24,
  enforceSingleDevice: true,
  requireMpinAfterSecondDeviceLogin: true,
  updatedAt: new Date(0).toISOString(),
};

const POLICY_CACHE_KEY = 'je_operational_session_policy_v1';
const LOCK_META_KEY = 'je_operational_lock_meta_v1';
export const OPERATIONAL_POLICY_EVENT = 'je-operational-session-policy-changed';
export const OPERATIONAL_MPIN_EVENT = 'je-operational-mpin-event';

function buildHeaders(includeAdmin = false): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  const deviceToken = getStoredDeviceSessionToken();
  if (deviceToken) {
    headers['X-Device-Session-Token'] = deviceToken;
  }
  if (includeAdmin) {
    Object.assign(headers, getAdminAuthHeaders());
  }
  return headers;
}

export function getCachedOperationalSessionPolicy(): OperationalSessionPolicyClient {
  if (typeof window === 'undefined') return DEFAULT_POLICY;
  try {
    const raw = window.localStorage.getItem(POLICY_CACHE_KEY);
    if (!raw) return DEFAULT_POLICY;
    const parsed = JSON.parse(raw) as Partial<OperationalSessionPolicyClient>;
    return {
      mpinLockAfterMinutes: Math.max(1, Math.min(120, Number(parsed.mpinLockAfterMinutes) || 5)),
      mpinReturnGraceSeconds: Math.max(
        0,
        Math.min(600, Number.isFinite(Number(parsed.mpinReturnGraceSeconds)) ? Number(parsed.mpinReturnGraceSeconds) : 15)
      ),
      sessionMaxHours: Math.max(1, Math.min(720, Number(parsed.sessionMaxHours) || 24)),
      enforceSingleDevice: parsed.enforceSingleDevice !== false,
      requireMpinAfterSecondDeviceLogin: parsed.requireMpinAfterSecondDeviceLogin !== false,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : DEFAULT_POLICY.updatedAt,
    };
  } catch {
    return DEFAULT_POLICY;
  }
}

export function saveCachedOperationalSessionPolicy(policy: OperationalSessionPolicyClient): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(POLICY_CACHE_KEY, JSON.stringify(policy));
    window.dispatchEvent(new CustomEvent(OPERATIONAL_POLICY_EVENT, { detail: policy }));
  } catch {
    // Ignore storage errors
  }
}

export function readOperationalLockMeta(): OperationalLockMeta | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCK_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OperationalLockMeta>;
    if (!parsed || typeof parsed.userId !== 'string' || !parsed.userId) return null;
    return {
      userId: parsed.userId,
      isLocked: Boolean(parsed.isLocked),
      gateMode: parsed.gateMode === 'setup' || parsed.gateMode === 'verify' ? parsed.gateMode : 'none',
      reason:
        parsed.reason === 'initial_setup' ||
        parsed.reason === 'second_device' ||
        parsed.reason === 'returned' ||
        parsed.reason === 'idle' ||
        parsed.reason === 'manual'
          ? parsed.reason
          : null,
      lastActiveAt: Number(parsed.lastActiveAt) || Date.now(),
      leftAt: parsed.leftAt ? Number(parsed.leftAt) : null,
      loginAt: Number(parsed.loginAt) || Date.now(),
    };
  } catch {
    return null;
  }
}

export function writeOperationalLockMeta(meta: OperationalLockMeta | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!meta) {
      window.localStorage.removeItem(LOCK_META_KEY);
    } else {
      window.localStorage.setItem(LOCK_META_KEY, JSON.stringify(meta));
    }
  } catch {
    // Ignore storage errors
  }
}

export async function fetchOperationalSessionPolicy(): Promise<OperationalSessionPolicyClient> {
  try {
    const res = await fetch('/api/operational-session/policy', {
      cache: 'no-store',
      credentials: 'include',
    });
    if (!res.ok) return getCachedOperationalSessionPolicy();
    const data = await res.json().catch(() => null);
    if (!data || !data.ok) return getCachedOperationalSessionPolicy();
    const policy: OperationalSessionPolicyClient = {
      mpinLockAfterMinutes: Math.max(1, Math.min(120, Number(data.mpinLockAfterMinutes) || 5)),
      mpinReturnGraceSeconds: Math.max(0, Math.min(600, Number(data.mpinReturnGraceSeconds ?? 15))),
      sessionMaxHours: Math.max(1, Math.min(720, Number(data.sessionMaxHours) || 24)),
      enforceSingleDevice: data.enforceSingleDevice !== false,
      requireMpinAfterSecondDeviceLogin: data.requireMpinAfterSecondDeviceLogin !== false,
      updatedAt: String(data.updatedAt || new Date().toISOString()),
    };
    saveCachedOperationalSessionPolicy(policy);
    return policy;
  } catch {
    return getCachedOperationalSessionPolicy();
  }
}

export async function fetchAdminOperationalSessionPolicy(): Promise<OperationalSessionPolicyAdmin> {
  const res = await fetch('/api/admin/operational-session-policy', {
    cache: 'no-store',
    credentials: 'include',
    headers: buildHeaders(true),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    const err = new Error(data?.error || `Failed to load session policy (${res.status})`) as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  const policy: OperationalSessionPolicyAdmin = {
    mpinLockAfterMinutes: Number(data.mpinLockAfterMinutes) || 5,
    mpinReturnGraceSeconds: Number(data.mpinReturnGraceSeconds ?? 15),
    sessionMaxHours: Number(data.sessionMaxHours) || 24,
    enforceSingleDevice: data.enforceSingleDevice !== false,
    requireMpinAfterSecondDeviceLogin: data.requireMpinAfterSecondDeviceLogin !== false,
    updatedAt: String(data.updatedAt || new Date().toISOString()),
    updatedBy: String(data.updatedBy || 'system_default'),
    persistenceMode:
      data.persistenceMode === 'supabase' || data.persistenceMode === 'disk'
        ? data.persistenceMode
        : 'ephemeral',
    persistedDurably: Boolean(data.persistedDurably),
  };
  saveCachedOperationalSessionPolicy(policy);
  return policy;
}

export async function updateAdminOperationalSessionPolicy(
  patch: Partial<{
    mpinLockAfterMinutes: number;
    mpinReturnGraceSeconds: number;
    sessionMaxHours: number;
    enforceSingleDevice: boolean;
    requireMpinAfterSecondDeviceLogin: boolean;
  }>
): Promise<OperationalSessionPolicyAdmin> {
  const res = await fetch('/api/admin/operational-session-policy', {
    method: 'PATCH',
    credentials: 'include',
    headers: buildHeaders(true),
    body: JSON.stringify(patch),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    const err = new Error(data?.error || `Failed to update session policy (${res.status})`) as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  const policy: OperationalSessionPolicyAdmin = {
    mpinLockAfterMinutes: Number(data.mpinLockAfterMinutes) || 5,
    mpinReturnGraceSeconds: Number(data.mpinReturnGraceSeconds ?? 15),
    sessionMaxHours: Number(data.sessionMaxHours) || 24,
    enforceSingleDevice: data.enforceSingleDevice !== false,
    requireMpinAfterSecondDeviceLogin: data.requireMpinAfterSecondDeviceLogin !== false,
    updatedAt: String(data.updatedAt || new Date().toISOString()),
    updatedBy: String(data.updatedBy || 'admin'),
    persistenceMode:
      data.persistenceMode === 'supabase' || data.persistenceMode === 'disk'
        ? data.persistenceMode
        : 'ephemeral',
    persistedDurably: Boolean(data.persistedDurably),
  };
  saveCachedOperationalSessionPolicy(policy);
  return policy;
}

export async function fetchMyMpinStatus(
  userId: string
): Promise<{ ok: boolean; status: number; data?: OperationalMpinStatus; error?: string }> {
  try {
    const qs = new URLSearchParams({ userId });
    const res = await fetch(`/api/operational-session/mpin/status?${qs.toString()}`, {
      cache: 'no-store',
      credentials: 'include',
      headers: buildHeaders(false),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return { ok: false, status: res.status, error: data?.error || 'Could not check M-PIN status.' };
    }
    return {
      ok: true,
      status: res.status,
      data: {
        hasMpin: Boolean(data.hasMpin),
        pinLength: data.pinLength === 6 ? 6 : data.pinLength === 4 ? 4 : null,
        lockedUntil: data.lockedUntil || null,
        updatedAt: data.updatedAt || null,
      },
    };
  } catch {
    return { ok: false, status: 0, error: 'Network error while checking M-PIN status.' };
  }
}

export async function setupMyMpin(params: {
  userId: string;
  newPin: string;
  currentPin?: string;
}): Promise<{
  ok: boolean;
  status: number;
  pinLength?: 4 | 6;
  persistedDurably?: boolean;
  persistenceMode?: 'supabase' | 'disk' | 'ephemeral';
  error?: string;
  code?: string;
}> {
  try {
    const res = await fetch('/api/operational-session/mpin/setup', {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(false),
      body: JSON.stringify(params),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        status: res.status,
        error: data?.error || 'Could not save M-PIN.',
        code: data?.code,
      };
    }
    return {
      ok: true,
      status: res.status,
      pinLength: data.pinLength === 6 ? 6 : 4,
      persistedDurably: Boolean(data.persistedDurably),
      persistenceMode: data.persistenceMode,
    };
  } catch {
    return { ok: false, status: 0, error: 'Network error while saving M-PIN.' };
  }
}

export async function verifyMyMpin(params: {
  userId: string;
  pin: string;
}): Promise<{
  ok: boolean;
  status: number;
  code?: string;
  error?: string;
  attemptsRemaining?: number;
  lockedUntil?: string;
}> {
  try {
    const res = await fetch('/api/operational-session/mpin/verify', {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders(false),
      body: JSON.stringify(params),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        status: res.status,
        code: data?.code,
        error: data?.error || 'Incorrect M-PIN.',
        attemptsRemaining: data?.attemptsRemaining,
        lockedUntil: data?.lockedUntil,
      };
    }
    return { ok: true, status: res.status };
  } catch {
    return { ok: false, status: 0, error: 'Network error while verifying M-PIN.' };
  }
}

export function dispatchOperationalMpinAction(action: 'lock' | 'manage'): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPERATIONAL_MPIN_EVENT, { detail: { action } }));
}
