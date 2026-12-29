import { getAdminAuthHeaders } from '../utils/adminServerAuth';
import {
  detectCurrentDevice,
  getOrCreateInstallationDeviceId,
  getStoredDeviceSessionId,
  getStoredDeviceSessionToken,
  setStoredDeviceSession,
} from '../utils/deviceDetection';
import type {
  AdminDeviceDashboardStats,
  AdminDeviceRegistryRow,
  DeviceActivityLogRecord,
  DeviceRiskConfig,
  DeviceSessionRecord,
  UserDeviceAccountRecord,
  UserDeviceRecord,
  UserDeviceSummaryView,
} from '../types/device';

const HEARTBEAT_THROTTLE_MS = 5 * 60 * 1000; // Throttle last-seen updates to once every 5 minutes
let lastHeartbeatSentAt = 0;
let activeLoginRegistrationCount = 0;

const EXPLICIT_REVOCATION_CODES = new Set([
  'LOGGED_IN_OTHER_DEVICE',
  'SESSION_REVOKED',
  'DEVICE_DEACTIVATED',
  'SESSION_EXPIRED',
]);

const EXPLICIT_INVALID_STATUSES = new Set(['revoked', 'expired', 'logged_out']);

function buildDeviceHeaders(includeAdmin = false): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  const sessionToken = getStoredDeviceSessionToken();
  if (sessionToken) {
    headers['X-Device-Session-Token'] = sessionToken;
  }
  if (includeAdmin) {
    Object.assign(headers, getAdminAuthHeaders());
  }
  return headers;
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

// ============================================================================
// AUTOMATIC DEVICE REGISTRATION & SESSION LIFECYCLE
// ============================================================================

type DeviceLoginResult = {
  session: DeviceSessionRecord;
  sessionToken: string;
  isNewDevice: boolean;
  switchedFromUserId: string | null;
  replacedOtherDevice: boolean;
  replacedSessionCount: number;
  mustVerifyMpinAfterLogin: boolean;
  mpinStatus: {
    hasMpin: boolean;
    pinLength: 4 | 6 | null;
    lockedUntil: string | null;
    updatedAt: string | null;
  } | null;
  sessionPolicy?: {
    mpinLockAfterMinutes: number;
    mpinReturnGraceSeconds: number;
    sessionMaxHours: number;
    enforceSingleDevice: boolean;
    requireMpinAfterSecondDeviceLogin: boolean;
    updatedAt: string;
  };
} | null;

const inFlightRegistrations = new Map<string, Promise<DeviceLoginResult>>();

export async function registerDeviceLoginSession(params: {
  userId: string;
  userName: string;
  userEmail: string;
  userRole: string;
  eventKind?: 'login' | 'register';
}): Promise<DeviceLoginResult> {
  const existing = inFlightRegistrations.get(params.userId);
  if (existing) return existing;

  const task = (async (): Promise<DeviceLoginResult> => {
    activeLoginRegistrationCount += 1;
    try {
      const device = detectCurrentDevice();
      const res = await fetch('/api/devices/session/login', {
        method: 'POST',
        credentials: 'include',
        headers: buildDeviceHeaders(false),
        body: JSON.stringify({
          userId: params.userId,
          userName: params.userName,
          userEmail: params.userEmail,
          userRole: params.userRole,
          eventKind: params.eventKind || 'login',
          device,
        }),
      });
      const data = await parseJson<{
        ok: true;
        session: DeviceSessionRecord;
        sessionToken: string;
        isNewDevice: boolean;
        switchedFromUserId: string | null;
        replacedOtherDevice?: boolean;
        replacedSessionCount?: number;
        mustVerifyMpinAfterLogin?: boolean;
        mpinStatus?: {
          hasMpin: boolean;
          pinLength: 4 | 6 | null;
          lockedUntil: string | null;
          updatedAt: string | null;
        } | null;
        sessionPolicy?: {
          mpinLockAfterMinutes: number;
          mpinReturnGraceSeconds: number;
          sessionMaxHours: number;
          enforceSingleDevice: boolean;
          requireMpinAfterSecondDeviceLogin: boolean;
          updatedAt: string;
        };
      }>(res);
      setStoredDeviceSession(data.session.sessionId, data.sessionToken);
      lastHeartbeatSentAt = Date.now();
      return {
        session: data.session,
        sessionToken: data.sessionToken,
        isNewDevice: data.isNewDevice,
        switchedFromUserId: data.switchedFromUserId,
        replacedOtherDevice: Boolean(data.replacedOtherDevice),
        replacedSessionCount: Number(data.replacedSessionCount || 0),
        mustVerifyMpinAfterLogin: Boolean(data.mustVerifyMpinAfterLogin),
        mpinStatus: data.mpinStatus || null,
        sessionPolicy: data.sessionPolicy,
      };
    } catch {
      return null;
    } finally {
      activeLoginRegistrationCount = Math.max(0, activeLoginRegistrationCount - 1);
      inFlightRegistrations.delete(params.userId);
    }
  })();

  inFlightRegistrations.set(params.userId, task);
  return task;
}

export async function recordDeviceFailedLogin(params: {
  attemptedIdentifier: string;
  reason: string;
  userId?: string;
}): Promise<void> {
  try {
    const device = detectCurrentDevice();
    await fetch('/api/devices/events/failed-login', {
      method: 'POST',
      headers: buildDeviceHeaders(false),
      body: JSON.stringify({
        userId: params.userId || null,
        attemptedIdentifier: params.attemptedIdentifier,
        reason: params.reason,
        device,
      }),
    });
  } catch {
    // Non-blocking audit telemetry
  }
}

export async function recordDeviceLogout(params?: {
  userId?: string;
}): Promise<void> {
  const sessionId = getStoredDeviceSessionId();
  const { deviceId } = getOrCreateInstallationDeviceId();
  try {
    await fetch('/api/devices/session/logout', {
      method: 'POST',
      credentials: 'include',
      headers: buildDeviceHeaders(false),
      body: JSON.stringify({
        sessionId,
        deviceId,
        userId: params?.userId || null,
      }),
    });
  } catch {
    // Non-blocking
  } finally {
    setStoredDeviceSession(null, null);
    lastHeartbeatSentAt = 0;
  }
}

/**
 * Throttled session heartbeat & revocation verification.
 * Returns { valid: false, status, code, reason } if another device logged in, or an admin revoked/expired the session!
 */
export async function checkOrRefreshDeviceSession(
  force = false,
  minIntervalMs?: number,
  options?: { refreshToken?: boolean }
): Promise<{
  checked: boolean;
  valid: boolean;
  code?: string;
  sessionStatus?: string;
  revocationReason?: string | null;
}> {
  if (activeLoginRegistrationCount > 0) {
    return { checked: false, valid: true };
  }
  const sessionId = getStoredDeviceSessionId();
  if (!sessionId) {
    return { checked: false, valid: true };
  }
  const now = Date.now();
  const throttle = typeof minIntervalMs === 'number' ? minIntervalMs : HEARTBEAT_THROTTLE_MS;
  if (!force && now - lastHeartbeatSentAt < throttle) {
    return { checked: false, valid: true };
  }

  try {
    const device = detectCurrentDevice();
    const res = await fetch('/api/devices/session/heartbeat', {
      method: 'POST',
      credentials: 'include',
      headers: buildDeviceHeaders(false),
      body: JSON.stringify({
        sessionId,
        deviceId: device.deviceId,
        browser: device.browser,
        browserVersion: device.browserVersion,
        operatingSystem: device.operatingSystem,
        osVersion: device.osVersion,
        refreshToken: Boolean(options?.refreshToken),
      }),
    });
    const data = await res.json().catch(() => ({}));
    lastHeartbeatSentAt = Date.now();

    // Never auto-logout on rate limits, transient server errors, or missing session records after restart
    if (res.status === 429 || res.status >= 500 || res.status === 404) {
      return {
        checked: false,
        valid: true,
        code: typeof data?.code === 'string' ? data.code : undefined,
      };
    }

    const code = typeof data?.code === 'string' ? data.code : undefined;
    const sessionStatus = typeof data?.sessionStatus === 'string' ? data.sessionStatus : undefined;

    if (code === 'SESSION_NOT_FOUND' || code === 'SESSION_MISSING') {
      return { checked: false, valid: true, code };
    }

    // If a new login started while this heartbeat was in flight, discard stale response
    if (activeLoginRegistrationCount > 0 || getStoredDeviceSessionId() !== sessionId) {
      return { checked: false, valid: true };
    }

    const isExplicitRevocation =
      (code ? EXPLICIT_REVOCATION_CODES.has(code) : false) ||
      (res.status === 401 && sessionStatus ? EXPLICIT_INVALID_STATUSES.has(sessionStatus) : false);

    if (isExplicitRevocation) {
      setStoredDeviceSession(null, null);
      return {
        checked: true,
        valid: false,
        code,
        sessionStatus: sessionStatus || 'revoked',
        revocationReason:
          data?.revocationReason ||
          'Your session on this device was signed out or expired by a security administrator.',
      };
    }

    return { checked: true, valid: true };
  } catch {
    return { checked: false, valid: true };
  }
}

// ============================================================================
// USER-FACING: MY ACCOUNT -> SECURITY -> MY DEVICES
// ============================================================================

export async function fetchMyDevices(userId: string): Promise<{
  devices: UserDeviceSummaryView[];
  currentDeviceId: string;
  currentSessionId: string | null;
}> {
  const { deviceId } = getOrCreateInstallationDeviceId();
  const qs = new URLSearchParams({ userId, currentDeviceId: deviceId });
  const res = await fetch(`/api/devices/me?${qs.toString()}`, {
    cache: 'no-store',
    headers: buildDeviceHeaders(false),
  });
  return parseJson<{
    devices: UserDeviceSummaryView[];
    currentDeviceId: string;
    currentSessionId: string | null;
  }>(res);
}

export async function revokeMyDeviceSession(params: {
  userId: string;
  sessionId: string;
}): Promise<{ ok: true }> {
  const res = await fetch(
    `/api/devices/me/sessions/${encodeURIComponent(params.sessionId)}/revoke`,
    {
      method: 'POST',
      headers: buildDeviceHeaders(false),
      body: JSON.stringify({ userId: params.userId }),
    }
  );
  return parseJson<{ ok: true }>(res);
}

export async function revokeAllMyOtherSessions(params: {
  userId: string;
}): Promise<{ ok: true; revokedCount: number }> {
  const currentSessionId = getStoredDeviceSessionId();
  const res = await fetch('/api/devices/me/sessions/revoke-others', {
    method: 'POST',
    headers: buildDeviceHeaders(false),
    body: JSON.stringify({
      userId: params.userId,
      keepSessionId: currentSessionId,
    }),
  });
  return parseJson<{ ok: true; revokedCount: number }>(res);
}

export async function removeMyDeviceAssociation(params: {
  userId: string;
  deviceId: string;
}): Promise<{ ok: true }> {
  const res = await fetch(
    `/api/devices/me/${encodeURIComponent(params.deviceId)}/remove`,
    {
      method: 'POST',
      headers: buildDeviceHeaders(false),
      body: JSON.stringify({ userId: params.userId }),
    }
  );
  return parseJson<{ ok: true }>(res);
}

// ============================================================================
// ADMIN: SECURITY & ACCESS -> DEVICE MANAGEMENT
// ============================================================================

export async function queryAdminDeviceRegistry(params?: {
  search?: string;
  category?: string;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  multipleUsersOnly?: boolean;
  multipleDevicesOnly?: boolean;
  riskLevel?: string;
  page?: number;
  pageSize?: number;
}): Promise<{
  stats: AdminDeviceDashboardStats;
  rows: AdminDeviceRegistryRow[];
  totalRows: number;
  page: number;
  pageSize: number;
  riskConfig: DeviceRiskConfig;
}> {
  const res = await fetch('/api/admin/devices/registry', {
    method: 'POST',
    credentials: 'include',
    headers: buildDeviceHeaders(true),
    body: JSON.stringify(params || {}),
  });
  return parseJson(res);
}

export async function fetchAdminDeviceDetail(deviceId: string): Promise<{
  device: UserDeviceRecord;
  associatedUsers: UserDeviceAccountRecord[];
  sessions: DeviceSessionRecord[];
  activityLogs: DeviceActivityLogRecord[];
  risk: AdminDeviceRegistryRow['risk'];
}> {
  const res = await fetch(`/api/admin/devices/${encodeURIComponent(deviceId)}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildDeviceHeaders(true),
  });
  return parseJson(res);
}

export async function fetchAdminUserDevices(userId: string): Promise<{
  userId: string;
  devices: Array<{
    device: UserDeviceRecord;
    association: UserDeviceAccountRecord;
    activeSessions: DeviceSessionRecord[];
    sessionHistory: DeviceSessionRecord[];
  }>;
  activityLogs: DeviceActivityLogRecord[];
}> {
  const res = await fetch(`/api/admin/devices/user/${encodeURIComponent(userId)}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildDeviceHeaders(true),
  });
  return parseJson(res);
}

export async function deactivateAdminDevice(
  deviceId: string,
  reason?: string
): Promise<{ ok: true; revokedSessionsCount: number }> {
  const res = await fetch(`/api/admin/devices/${encodeURIComponent(deviceId)}/deactivate`, {
    method: 'POST',
    credentials: 'include',
    headers: buildDeviceHeaders(true),
    body: JSON.stringify({ reason }),
  });
  return parseJson(res);
}

export async function reactivateAdminDevice(deviceId: string): Promise<{ ok: true }> {
  const res = await fetch(`/api/admin/devices/${encodeURIComponent(deviceId)}/reactivate`, {
    method: 'POST',
    credentials: 'include',
    headers: buildDeviceHeaders(true),
  });
  return parseJson(res);
}

export async function revokeAdminDeviceSession(
  sessionId: string,
  reason?: string
): Promise<{ ok: true }> {
  const res = await fetch(
    `/api/admin/devices/sessions/${encodeURIComponent(sessionId)}/revoke`,
    {
      method: 'POST',
      credentials: 'include',
      headers: buildDeviceHeaders(true),
      body: JSON.stringify({ reason }),
    }
  );
  return parseJson(res);
}

export async function revokeAllAdminUserSessions(
  userId: string,
  reason?: string
): Promise<{ ok: true; revokedCount: number }> {
  const res = await fetch(
    `/api/admin/devices/users/${encodeURIComponent(userId)}/revoke-all-sessions`,
    {
      method: 'POST',
      credentials: 'include',
      headers: buildDeviceHeaders(true),
      body: JSON.stringify({ reason }),
    }
  );
  return parseJson(res);
}

export async function removeAdminDeviceAssociation(
  deviceId: string,
  userId: string
): Promise<{ ok: true; revokedCount: number }> {
  const res = await fetch(
    `/api/admin/devices/${encodeURIComponent(deviceId)}/associations/${encodeURIComponent(userId)}/remove`,
    {
      method: 'POST',
      credentials: 'include',
      headers: buildDeviceHeaders(true),
    }
  );
  return parseJson(res);
}

export async function fetchAdminSuspiciousActivities(limit = 100): Promise<{
  activities: DeviceActivityLogRecord[];
  riskConfig: DeviceRiskConfig;
}> {
  const res = await fetch(`/api/admin/devices/suspicious?limit=${limit}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: buildDeviceHeaders(true),
  });
  return parseJson(res);
}

export async function updateAdminDeviceRiskConfig(
  updates: Partial<DeviceRiskConfig>
): Promise<{ ok: true; riskConfig: DeviceRiskConfig }> {
  const res = await fetch('/api/admin/devices/risk-config', {
    method: 'PUT',
    credentials: 'include',
    headers: buildDeviceHeaders(true),
    body: JSON.stringify(updates),
  });
  return parseJson(res);
}
