/**
 * Server-Side Device Detection, Device Registration, Multi-Device / Multi-User Tracking,
 * Server Session Revocation, Append-Only Activity Ledger, and Risk Assessment Engine.
 *
 * - Syncs to Supabase PostgreSQL via getServerSupabaseAdmin() when configured.
 * - Maintains synchronized server state for instant operation in local/preview/test environments.
 * - Never logs passwords, access tokens, or sensitive credentials.
 * - All timestamps are generated strictly on the server (UTC ISO-8601).
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { resolveWritableDataFile } from './runtimePaths.ts';
import { getServerSupabaseAdmin } from './supabaseAdmin.ts';
import { isValidDeviceUuid, parseUserAgentDevice } from '../utils/deviceDetection.ts';
import type {
  AdminDeviceDashboardStats,
  AdminDeviceRegistryRow,
  DetectedDeviceInfo,
  DeviceActivityEventType,
  DeviceActivityLogRecord,
  DeviceCategory,
  DeviceRiskAssessment,
  DeviceRiskConfig,
  DeviceRiskLevel,
  DeviceSessionRecord,
  UserDeviceAccountRecord,
  UserDeviceRecord,
  UserDeviceSummaryView,
} from '../types/device.ts';

const STATE_FILE = resolveWritableDataFile('device_registry_state.json');

const DEFAULT_SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const INACTIVE_DEVICE_THRESHOLD_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

const VALID_CATEGORIES = new Set<DeviceCategory>([
  'Android',
  'iPhone',
  'iPad',
  'Windows',
  'macOS',
  'Linux',
  'ChromeOS',
  'Other',
]);

export interface DeviceActor {
  id: string;
  name: string;
  role: string;
  ipAddress?: string;
}

interface PersistedDeviceState {
  devices: UserDeviceRecord[];
  associations: UserDeviceAccountRecord[];
  sessions: DeviceSessionRecord[];
  activityLogs: DeviceActivityLogRecord[];
  riskConfig: DeviceRiskConfig;
}

interface ActiveSessionTokenEntry {
  sessionId: string;
  userId: string;
  deviceId: string;
  expiresAtMs: number;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function buildDefaultRiskConfig(): DeviceRiskConfig {
  return {
    multiDeviceAttentionThreshold: 3,
    sharedDeviceAttentionThreshold: 2,
    accountSwitchWindowMinutes: 60,
    accountSwitchHighRiskCount: 4,
    failedLoginWindowMinutes: 15,
    failedLoginHighRiskCount: 5,
    rapidSessionWindowMinutes: 10,
    rapidSessionHighRiskCount: 6,
    activityLogRetentionDays: 90,
    updatedBy: 'system',
    updatedAt: new Date().toISOString(),
  };
}

function sanitizeMetadata(meta?: Record<string, unknown>): Record<string, unknown> {
  if (!meta || typeof meta !== 'object') return {};
  const blocked = /pass|secret|token|cookie|authorization|otp|cvv|pin/i;
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (blocked.test(k)) continue;
    if (typeof v === 'string') clean[k] = v.slice(0, 240);
    else if (typeof v === 'number' || typeof v === 'boolean' || v === null) clean[k] = v;
    else if (Array.isArray(v)) clean[k] = v.slice(0, 12);
  }
  return clean;
}

class DeviceManagementEngine {
  private state: PersistedDeviceState;
  private activeSessionTokens = new Map<string, ActiveSessionTokenEntry>();
  private externalSessionRevoker: ((userId: string) => void) | null = null;
  private lastHydratedAtMs = 0;
  private hydrationPromise: Promise<void> | null = null;

  constructor() {
    this.state = this.loadState();
  }

  public setExternalSessionRevoker(fn: (userId: string) => void): void {
    this.externalSessionRevoker = fn;
  }

  private isIsolatedTestMode(): boolean {
    return process.env.DEVICE_TEST_ISOLATED === '1' || process.env.RBAC_TEST_MODE === '1';
  }

  public async hydrateAllFromPostgres(force = false): Promise<void> {
    if (this.isIsolatedTestMode()) return;
    const now = Date.now();
    if (!force && this.lastHydratedAtMs > 0 && now - this.lastHydratedAtMs < 30_000) {
      return;
    }
    if (this.hydrationPromise) {
      return this.hydrationPromise;
    }

    const client = getServerSupabaseAdmin();
    if (!client) return;

    this.hydrationPromise = (async () => {
      try {
        const [devRes, assocRes, sessRes, logRes] = await Promise.all([
          client
            .from('user_devices')
            .select('*')
            .order('last_seen_at', { ascending: false })
            .limit(1000),
          client
            .from('user_device_accounts')
            .select('*')
            .order('last_login_at', { ascending: false })
            .limit(2000),
          client
            .from('device_sessions')
            .select('*')
            .order('login_at', { ascending: false })
            .limit(2000),
          client
            .from('device_activity_logs')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(1000),
        ]);

        let changed = false;

        if (!devRes.error && Array.isArray(devRes.data)) {
          const map = new Map(this.state.devices.map((d) => [d.deviceId, d]));
          for (const data of devRes.data) {
            const deviceId = String(data.device_id || '');
            if (!deviceId) continue;
            const row: UserDeviceRecord = {
              id: String(data.id),
              deviceId,
              deviceName: String(data.device_name || 'Unknown Device'),
              deviceCategory: (VALID_CATEGORIES.has(data.device_category)
                ? data.device_category
                : 'Other') as DeviceCategory,
              deviceType:
                data.device_type === 'Mobile' || data.device_type === 'Tablet'
                  ? data.device_type
                  : 'Desktop',
              operatingSystem: String(data.operating_system || 'Unknown'),
              osVersion: String(data.os_version || 'Unknown'),
              browser: String(data.browser || 'Unknown'),
              browserVersion: String(data.browser_version || 'Unknown'),
              browserEngine: String(data.browser_engine || 'Unknown'),
              screenResolution: data.screen_resolution ? String(data.screen_resolution) : null,
              browserLanguage: data.browser_language ? String(data.browser_language) : null,
              timezone: data.timezone ? String(data.timezone) : null,
              userAgent: String(data.user_agent || ''),
              lastIpAddress: data.last_ip_address ? String(data.last_ip_address) : null,
              firstRegisteredAt: String(data.first_registered_at || new Date().toISOString()),
              lastSeenAt: String(data.last_seen_at || new Date().toISOString()),
              deviceStatus:
                data.device_status === 'deactivated' || data.device_status === 'inactive'
                  ? data.device_status
                  : 'active',
              deactivatedAt: data.deactivated_at ? String(data.deactivated_at) : null,
              deactivatedBy: data.deactivated_by ? String(data.deactivated_by) : null,
              deactivationReason: data.deactivation_reason ? String(data.deactivation_reason) : null,
              createdAt: String(data.created_at || new Date().toISOString()),
              updatedAt: String(data.updated_at || new Date().toISOString()),
            };
            const existing = map.get(deviceId);
            if (!existing || Date.parse(row.updatedAt) > Date.parse(existing.updatedAt || '')) {
              map.set(deviceId, row);
              changed = true;
            }
          }
          this.state.devices = Array.from(map.values()).sort(
            (a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt)
          );
        }

        if (!assocRes.error && Array.isArray(assocRes.data)) {
          const map = new Map(
            this.state.associations.map((a) => [`${a.userId}::${a.deviceId}`, a])
          );
          for (const data of assocRes.data) {
            const userId = String(data.user_id || '');
            const deviceId = String(data.device_id || '');
            if (!userId || !deviceId) continue;
            const key = `${userId}::${deviceId}`;
            const row: UserDeviceAccountRecord = {
              id: String(data.id),
              userId,
              userName: String(data.user_name || ''),
              userEmail: String(data.user_email || ''),
              userRole: String(data.user_role || 'customer'),
              deviceId,
              firstLoginAt: String(data.first_login_at || new Date().toISOString()),
              lastLoginAt: String(data.last_login_at || new Date().toISOString()),
              lastLogoutAt: data.last_logout_at ? String(data.last_logout_at) : null,
              totalLogins: Number(data.total_logins || 1),
              accountStatus:
                data.account_status === 'removed' || data.account_status === 'suspended'
                  ? data.account_status
                  : 'active',
              removedAt: data.removed_at ? String(data.removed_at) : null,
              removedBy: data.removed_by ? String(data.removed_by) : null,
            };
            const existing = map.get(key);
            if (
              !existing ||
              Date.parse(row.lastLoginAt) > Date.parse(existing.lastLoginAt || '')
            ) {
              map.set(key, row);
              changed = true;
            }
          }
          this.state.associations = Array.from(map.values()).sort(
            (a, b) => Date.parse(b.lastLoginAt) - Date.parse(a.lastLoginAt)
          );
        }

        if (!sessRes.error && Array.isArray(sessRes.data)) {
          const map = new Map(this.state.sessions.map((s) => [s.sessionId, s]));
          for (const data of sessRes.data) {
            const sessionId = String(data.session_id || '');
            if (!sessionId) continue;
            const row: DeviceSessionRecord = {
              id: String(data.id),
              userId: String(data.user_id),
              userName: String(data.user_name || 'User'),
              userEmail: String(data.user_email || ''),
              userRole: String(data.user_role || 'customer'),
              deviceId: String(data.device_id),
              sessionId,
              loginAt: String(data.login_at || new Date().toISOString()),
              lastActivityAt: String(data.last_activity_at || new Date().toISOString()),
              expiresAt: String(data.expires_at || new Date().toISOString()),
              logoutAt: data.logout_at ? String(data.logout_at) : null,
              sessionStatus:
                data.session_status === 'logged_out' ||
                data.session_status === 'expired' ||
                data.session_status === 'revoked'
                  ? data.session_status
                  : 'active',
              revokedBy: data.revoked_by ? String(data.revoked_by) : null,
              revocationReason: data.revocation_reason ? String(data.revocation_reason) : null,
              ipAddress: data.ip_address ? String(data.ip_address) : null,
              browser: String(data.browser || 'Unknown'),
              operatingSystem: String(data.operating_system || 'Unknown'),
            };
            const existing = map.get(sessionId);
            if (
              !existing ||
              Date.parse(row.lastActivityAt) > Date.parse(existing.lastActivityAt || '')
            ) {
              map.set(sessionId, row);
              changed = true;
            }
          }
          this.state.sessions = Array.from(map.values()).sort(
            (a, b) => Date.parse(b.loginAt) - Date.parse(a.loginAt)
          );
        }

        if (!logRes.error && Array.isArray(logRes.data)) {
          const map = new Map(this.state.activityLogs.map((l) => [l.id, l]));
          for (const data of logRes.data) {
            const id = String(data.id || '');
            if (!id || map.has(id)) continue;
            map.set(id, {
              id,
              userId: data.user_id ? String(data.user_id) : null,
              userName: data.user_name ? String(data.user_name) : null,
              userEmail: data.user_email ? String(data.user_email) : null,
              userRole: data.user_role ? String(data.user_role) : null,
              deviceId: String(data.device_id || ''),
              sessionId: data.session_id ? String(data.session_id) : null,
              eventType: String(data.event_type || 'login_success') as DeviceActivityEventType,
              riskLevel:
                data.risk_level === 'high_risk' || data.risk_level === 'attention_required'
                  ? data.risk_level
                  : 'normal',
              browser: String(data.browser || 'Unknown'),
              operatingSystem: String(data.operating_system || 'Unknown'),
              ipAddress: data.ip_address ? String(data.ip_address) : null,
              eventMetadata:
                data.event_metadata && typeof data.event_metadata === 'object'
                  ? (data.event_metadata as Record<string, unknown>)
                  : {},
              createdAt: String(data.created_at || new Date().toISOString()),
            });
            changed = true;
          }
          this.state.activityLogs = Array.from(map.values())
            .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
            .slice(0, 5000);
        }

        this.lastHydratedAtMs = Date.now();
        if (changed) {
          this.persistState();
        }
      } catch {
        // Non-blocking: local state continues to operate cleanly
      } finally {
        this.hydrationPromise = null;
      }
    })();

    return this.hydrationPromise;
  }

  private loadState(): PersistedDeviceState {
    if (!this.isIsolatedTestMode()) {
      try {
        if (fs.existsSync(STATE_FILE)) {
          const raw = fs.readFileSync(STATE_FILE, 'utf-8');
          const parsed = JSON.parse(raw) as Partial<PersistedDeviceState>;
          if (parsed && Array.isArray(parsed.devices)) {
            return {
              devices: parsed.devices,
              associations: Array.isArray(parsed.associations) ? parsed.associations : [],
              sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
              activityLogs: Array.isArray(parsed.activityLogs) ? parsed.activityLogs : [],
              riskConfig: parsed.riskConfig
                ? { ...buildDefaultRiskConfig(), ...parsed.riskConfig }
                : buildDefaultRiskConfig(),
            };
          }
        }
      } catch (err) {
        console.warn('Could not read device_registry_state.json, initializing fresh registry:', err);
      }
    }

    return {
      devices: [],
      associations: [],
      sessions: [],
      activityLogs: [],
      riskConfig: buildDefaultRiskConfig(),
    };
  }

  private persistState(): void {
    if (this.isIsolatedTestMode()) return;
    try {
      const dir = path.dirname(STATE_FILE);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(STATE_FILE, JSON.stringify(this.state, null, 2), 'utf-8');
    } catch (err) {
      console.warn('Could not persist device_registry_state.json:', err);
    }
  }

  private async syncDeviceToPostgres(device: UserDeviceRecord): Promise<void> {
    const client = getServerSupabaseAdmin();
    if (!client) return;
    try {
      await client.from('user_devices').upsert(
        {
          id: device.id,
          device_id: device.deviceId,
          device_name: device.deviceName,
          device_category: device.deviceCategory,
          device_type: device.deviceType,
          operating_system: device.operatingSystem,
          os_version: device.osVersion,
          browser: device.browser,
          browser_version: device.browserVersion,
          browser_engine: device.browserEngine,
          screen_resolution: device.screenResolution,
          browser_language: device.browserLanguage,
          timezone: device.timezone,
          user_agent: device.userAgent,
          last_ip_address: device.lastIpAddress,
          first_registered_at: device.firstRegisteredAt,
          last_seen_at: device.lastSeenAt,
          device_status: device.deviceStatus,
          deactivated_at: device.deactivatedAt,
          deactivated_by: device.deactivatedBy,
          deactivation_reason: device.deactivationReason,
          created_at: device.createdAt,
          updated_at: device.updatedAt,
        },
        { onConflict: 'device_id' }
      );
    } catch {
      // Non-blocking write-through
    }
  }

  private async syncAssociationToPostgres(assoc: UserDeviceAccountRecord): Promise<void> {
    const client = getServerSupabaseAdmin();
    if (!client) return;
    try {
      await client.from('user_device_accounts').upsert(
        {
          id: assoc.id,
          user_id: assoc.userId,
          user_name: assoc.userName,
          user_email: assoc.userEmail,
          user_role: assoc.userRole,
          device_id: assoc.deviceId,
          first_login_at: assoc.firstLoginAt,
          last_login_at: assoc.lastLoginAt,
          last_logout_at: assoc.lastLogoutAt,
          total_logins: assoc.totalLogins,
          account_status: assoc.accountStatus,
          removed_at: assoc.removedAt,
          removed_by: assoc.removedBy,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,device_id' }
      );
    } catch {
      // Non-blocking
    }
  }

  private async syncSessionToPostgres(session: DeviceSessionRecord): Promise<void> {
    const client = getServerSupabaseAdmin();
    if (!client) return;
    try {
      await client.from('device_sessions').upsert(
        {
          id: session.id,
          user_id: session.userId,
          user_name: session.userName,
          user_email: session.userEmail,
          user_role: session.userRole,
          device_id: session.deviceId,
          session_id: session.sessionId,
          login_at: session.loginAt,
          last_activity_at: session.lastActivityAt,
          expires_at: session.expiresAt,
          logout_at: session.logoutAt,
          session_status: session.sessionStatus,
          revoked_by: session.revokedBy,
          revocation_reason: session.revocationReason,
          ip_address: session.ipAddress,
          browser: session.browser,
          operating_system: session.operatingSystem,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'session_id' }
      );
    } catch {
      // Non-blocking
    }
  }

  private async hydrateDeviceFromPostgres(deviceId: string): Promise<UserDeviceRecord | null> {
    const client = getServerSupabaseAdmin();
    if (!client) return null;
    try {
      const { data, error } = await client
        .from('user_devices')
        .select('*')
        .eq('device_id', deviceId)
        .maybeSingle();
      if (error || !data) return null;
      const hydrated: UserDeviceRecord = {
        id: String(data.id),
        deviceId: String(data.device_id),
        deviceName: String(data.device_name || 'Unknown Device'),
        deviceCategory: (VALID_CATEGORIES.has(data.device_category)
          ? data.device_category
          : 'Other') as DeviceCategory,
        deviceType:
          data.device_type === 'Mobile' || data.device_type === 'Tablet'
            ? data.device_type
            : 'Desktop',
        operatingSystem: String(data.operating_system || 'Unknown'),
        osVersion: String(data.os_version || 'Unknown'),
        browser: String(data.browser || 'Unknown'),
        browserVersion: String(data.browser_version || 'Unknown'),
        browserEngine: String(data.browser_engine || 'Unknown'),
        screenResolution: data.screen_resolution ? String(data.screen_resolution) : null,
        browserLanguage: data.browser_language ? String(data.browser_language) : null,
        timezone: data.timezone ? String(data.timezone) : null,
        userAgent: String(data.user_agent || ''),
        lastIpAddress: data.last_ip_address ? String(data.last_ip_address) : null,
        firstRegisteredAt: String(data.first_registered_at || new Date().toISOString()),
        lastSeenAt: String(data.last_seen_at || new Date().toISOString()),
        deviceStatus:
          data.device_status === 'deactivated' || data.device_status === 'inactive'
            ? data.device_status
            : 'active',
        deactivatedAt: data.deactivated_at ? String(data.deactivated_at) : null,
        deactivatedBy: data.deactivated_by ? String(data.deactivated_by) : null,
        deactivationReason: data.deactivation_reason ? String(data.deactivation_reason) : null,
        createdAt: String(data.created_at || new Date().toISOString()),
        updatedAt: String(data.updated_at || new Date().toISOString()),
      };
      const existingIdx = this.state.devices.findIndex((d) => d.deviceId === hydrated.deviceId);
      if (existingIdx >= 0) {
        this.state.devices[existingIdx] = hydrated;
      } else {
        this.state.devices.unshift(hydrated);
      }
      return hydrated;
    } catch {
      return null;
    }
  }

  private async hydrateSessionFromPostgres(sessionId: string): Promise<DeviceSessionRecord | null> {
    const client = getServerSupabaseAdmin();
    if (!client) return null;
    try {
      const { data, error } = await client
        .from('device_sessions')
        .select('*')
        .eq('session_id', sessionId)
        .maybeSingle();
      if (error || !data) return null;
      const hydrated: DeviceSessionRecord = {
        id: String(data.id),
        userId: String(data.user_id),
        userName: String(data.user_name || 'User'),
        userEmail: String(data.user_email || ''),
        userRole: String(data.user_role || 'customer'),
        deviceId: String(data.device_id),
        sessionId: String(data.session_id),
        loginAt: String(data.login_at || new Date().toISOString()),
        lastActivityAt: String(data.last_activity_at || new Date().toISOString()),
        expiresAt: String(data.expires_at || new Date(Date.now() + DEFAULT_SESSION_TTL_MS).toISOString()),
        logoutAt: data.logout_at ? String(data.logout_at) : null,
        sessionStatus:
          data.session_status === 'revoked' ||
          data.session_status === 'expired' ||
          data.session_status === 'logged_out'
            ? data.session_status
            : 'active',
        revokedBy: data.revoked_by ? String(data.revoked_by) : null,
        revocationReason: data.revocation_reason ? String(data.revocation_reason) : null,
        ipAddress: data.ip_address ? String(data.ip_address) : null,
        browser: String(data.browser || 'Unknown'),
        operatingSystem: String(data.operating_system || 'Unknown'),
      };
      const existingIdx = this.state.sessions.findIndex((s) => s.sessionId === hydrated.sessionId);
      if (existingIdx >= 0) {
        this.state.sessions[existingIdx] = hydrated;
      } else {
        this.state.sessions.unshift(hydrated);
      }
      return hydrated;
    } catch {
      return null;
    }
  }

  private async syncActivityLogToPostgres(log: DeviceActivityLogRecord): Promise<void> {
    const client = getServerSupabaseAdmin();
    if (!client) return;
    try {
      await client.from('device_activity_logs').insert({
        id: log.id,
        user_id: log.userId,
        user_name: log.userName,
        user_email: log.userEmail,
        user_role: log.userRole,
        device_id: log.deviceId,
        session_id: log.sessionId,
        event_type: log.eventType,
        risk_level: log.riskLevel,
        browser: log.browser,
        operating_system: log.operatingSystem,
        ip_address: log.ipAddress,
        event_metadata: log.eventMetadata,
        created_at: log.createdAt,
      });
    } catch {
      // Non-blocking
    }
  }

  private appendActivity(input: {
    userId?: string | null;
    userName?: string | null;
    userEmail?: string | null;
    userRole?: string | null;
    deviceId: string;
    sessionId?: string | null;
    eventType: DeviceActivityEventType;
    riskLevel?: DeviceRiskLevel;
    browser?: string;
    operatingSystem?: string;
    ipAddress?: string | null;
    eventMetadata?: Record<string, unknown>;
  }): DeviceActivityLogRecord {
    const entry: DeviceActivityLogRecord = {
      id: makeId('DEVLOG'),
      userId: input.userId || null,
      userName: input.userName || null,
      userEmail: input.userEmail || null,
      userRole: input.userRole || null,
      deviceId: input.deviceId,
      sessionId: input.sessionId || null,
      eventType: input.eventType,
      riskLevel: input.riskLevel || 'normal',
      browser: String(input.browser || 'Unknown').slice(0, 80),
      operatingSystem: String(input.operatingSystem || 'Unknown').slice(0, 80),
      ipAddress: input.ipAddress ? String(input.ipAddress).slice(0, 64) : null,
      eventMetadata: sanitizeMetadata(input.eventMetadata),
      createdAt: new Date().toISOString(),
    };

    this.state.activityLogs.unshift(entry);
    if (this.state.activityLogs.length > 5000) {
      this.state.activityLogs.length = 5000;
    }
    void this.syncActivityLogToPostgres(entry);
    return entry;
  }

  private issueDeviceSessionToken(session: DeviceSessionRecord): string {
    const token = `dsess_${crypto.randomBytes(24).toString('hex')}`;
    this.activeSessionTokens.set(token, {
      sessionId: session.sessionId,
      userId: session.userId,
      deviceId: session.deviceId,
      expiresAtMs: Date.parse(session.expiresAt),
    });
    return token;
  }

  private revokeTokensForSessionId(sessionId: string): void {
    for (const [tok, entry] of this.activeSessionTokens.entries()) {
      if (entry.sessionId === sessionId) {
        this.activeSessionTokens.delete(tok);
      }
    }
  }

  public resolveSessionByToken(token: string | undefined): ActiveSessionTokenEntry | null {
    if (!token) return null;
    const entry = this.activeSessionTokens.get(token.trim());
    if (!entry) return null;
    const session = this.state.sessions.find((s) => s.sessionId === entry.sessionId);
    if (!session || session.sessionStatus !== 'active' || Date.now() >= Date.parse(session.expiresAt)) {
      this.activeSessionTokens.delete(token.trim());
      return null;
    }
    return entry;
  }

  public resolveActiveSessionRecordByToken(token: string | undefined): DeviceSessionRecord | null {
    const entry = this.resolveSessionByToken(token);
    if (!entry) return null;
    return this.state.sessions.find((s) => s.sessionId === entry.sessionId) || null;
  }

  /**
   * Marks any expired active sessions as 'expired' and appends 'session_expired' events.
   */
  public sweepExpiredSessions(nowMs = Date.now()): number {
    let expiredCount = 0;
    const nowIso = new Date(nowMs).toISOString();

    for (const s of this.state.sessions) {
      if (s.sessionStatus === 'active' && Date.parse(s.expiresAt) <= nowMs) {
        s.sessionStatus = 'expired';
        s.logoutAt = nowIso;
        this.revokeTokensForSessionId(s.sessionId);
        this.appendActivity({
          userId: s.userId,
          userName: s.userName,
          userEmail: s.userEmail,
          userRole: s.userRole,
          deviceId: s.deviceId,
          sessionId: s.sessionId,
          eventType: 'session_expired',
          browser: s.browser,
          operatingSystem: s.operatingSystem,
          ipAddress: s.ipAddress,
          eventMetadata: { expiredAt: nowIso },
        });
        void this.syncSessionToPostgres(s);
        expiredCount += 1;
      }
    }

    if (expiredCount > 0) {
      this.persistState();
    }
    return expiredCount;
  }

  private normalizeIncomingDevice(
    raw: Partial<DetectedDeviceInfo> | undefined,
    reqUserAgent: string
  ): DetectedDeviceInfo {
    const ua = String(raw?.userAgent || reqUserAgent || '').slice(0, 500);
    const parsed = parseUserAgentDevice(ua);
    const incomingId = String(raw?.deviceId || '').trim();
    const deviceId = isValidDeviceUuid(incomingId) ? incomingId : crypto.randomUUID();
    const category: DeviceCategory =
      raw?.deviceCategory && VALID_CATEGORIES.has(raw.deviceCategory)
        ? raw.deviceCategory
        : parsed.deviceCategory;

    const deviceType =
      raw?.deviceType === 'Mobile' || raw?.deviceType === 'Tablet' || raw?.deviceType === 'Desktop'
        ? raw.deviceType
        : parsed.deviceType;

    return {
      deviceId,
      deviceName: String(raw?.deviceName || parsed.deviceName).trim().slice(0, 140),
      deviceCategory: category,
      deviceType,
      operatingSystem: String(raw?.operatingSystem || parsed.operatingSystem).trim().slice(0, 60),
      osVersion: String(raw?.osVersion || parsed.osVersion).trim().slice(0, 40),
      browser: String(raw?.browser || parsed.browser).trim().slice(0, 60),
      browserVersion: String(raw?.browserVersion || parsed.browserVersion).trim().slice(0, 40),
      browserEngine: String(raw?.browserEngine || parsed.browserEngine).trim().slice(0, 40),
      screenResolution: raw?.screenResolution ? String(raw.screenResolution).slice(0, 32) : undefined,
      browserLanguage: raw?.browserLanguage ? String(raw.browserLanguage).slice(0, 32) : undefined,
      timezone: raw?.timezone ? String(raw.timezone).slice(0, 64) : undefined,
      userAgent: ua,
      isPrivateOrEphemeral: Boolean(raw?.isPrivateOrEphemeral),
    };
  }

  private upsertDevice(
    info: DetectedDeviceInfo,
    ipAddress: string | null,
    userContext?: { userId?: string; userName?: string; userEmail?: string; userRole?: string }
  ): { device: UserDeviceRecord; isNewlyRegistered: boolean; characteristicsChanged: boolean } {
    const nowIso = new Date().toISOString();
    let device = this.state.devices.find((d) => d.deviceId === info.deviceId);
    let isNewlyRegistered = false;
    let characteristicsChanged = false;

    if (!device) {
      isNewlyRegistered = true;
      device = {
        id: makeId('DEV'),
        deviceId: info.deviceId,
        deviceName: info.deviceName,
        deviceCategory: info.deviceCategory,
        deviceType: info.deviceType,
        operatingSystem: info.operatingSystem,
        osVersion: info.osVersion,
        browser: info.browser,
        browserVersion: info.browserVersion,
        browserEngine: info.browserEngine,
        screenResolution: info.screenResolution || null,
        browserLanguage: info.browserLanguage || null,
        timezone: info.timezone || null,
        userAgent: info.userAgent,
        lastIpAddress: ipAddress,
        firstRegisteredAt: nowIso,
        lastSeenAt: nowIso,
        deviceStatus: 'active',
        deactivatedAt: null,
        deactivatedBy: null,
        deactivationReason: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      this.state.devices.unshift(device);
      this.appendActivity({
        userId: userContext?.userId || null,
        userName: userContext?.userName || null,
        userEmail: userContext?.userEmail || null,
        userRole: userContext?.userRole || null,
        deviceId: device.deviceId,
        eventType: 'device_registered',
        browser: `${device.browser} ${device.browserVersion}`.trim(),
        operatingSystem: `${device.operatingSystem} ${device.osVersion}`.trim(),
        ipAddress,
        eventMetadata: {
          deviceCategory: device.deviceCategory,
          deviceType: device.deviceType,
          isPrivateOrEphemeral: Boolean(info.isPrivateOrEphemeral),
        },
      });
    } else {
      // Detect unusual OS/category/browser mutation on the same persistent Device ID
      if (
        device.deviceCategory !== info.deviceCategory ||
        device.operatingSystem !== info.operatingSystem
      ) {
        characteristicsChanged = true;
      }
      device.deviceName = info.deviceName;
      device.deviceCategory = info.deviceCategory;
      device.deviceType = info.deviceType;
      device.operatingSystem = info.operatingSystem;
      device.osVersion = info.osVersion;
      device.browser = info.browser;
      device.browserVersion = info.browserVersion;
      device.browserEngine = info.browserEngine;
      if (info.screenResolution) device.screenResolution = info.screenResolution;
      if (info.browserLanguage) device.browserLanguage = info.browserLanguage;
      if (info.timezone) device.timezone = info.timezone;
      if (info.userAgent) device.userAgent = info.userAgent;
      if (ipAddress) device.lastIpAddress = ipAddress;
      device.lastSeenAt = nowIso;
      if (device.deviceStatus === 'inactive') {
        device.deviceStatus = 'active';
      }
      device.updatedAt = nowIso;
    }

    void this.syncDeviceToPostgres(device);
    return { device, isNewlyRegistered, characteristicsChanged };
  }

  // =========================================================================
  // LOGIN, FAILED LOGIN, LOGOUT, HEARTBEAT & TOKEN REFRESH
  // =========================================================================

  public recordLoginSession(input: {
    userId: string;
    userName: string;
    userEmail: string;
    userRole: string;
    device: Partial<DetectedDeviceInfo>;
    reqUserAgent: string;
    ipAddress: string | null;
    eventKind?: 'login' | 'register';
    sessionTtlMs?: number;
    enforceSingleDevice?: boolean;
  }):
    | {
        ok: true;
        device: UserDeviceRecord;
        association: UserDeviceAccountRecord;
        session: DeviceSessionRecord;
        sessionToken: string;
        isNewDevice: boolean;
        switchedFromUserId: string | null;
        replacedOtherDevice: boolean;
        replacedSessionCount: number;
        risk: DeviceRiskAssessment;
      }
    | { ok: false; status: number; error: string; code?: string } {
    this.sweepExpiredSessions();

    const userId = String(input.userId || '').trim();
    if (!userId) {
      return { ok: false, status: 400, error: 'userId is required to register a device session.' };
    }

    const userName = String(input.userName || input.userEmail || userId).trim().slice(0, 120);
    const userEmail = String(input.userEmail || '').trim().slice(0, 160);
    const userRole = String(input.userRole || 'customer').trim().slice(0, 64);

    const normalized = this.normalizeIncomingDevice(input.device, input.reqUserAgent);

    // Check if this device was deactivated by an administrator
    const existingDevice = this.state.devices.find((d) => d.deviceId === normalized.deviceId);
    if (existingDevice && existingDevice.deviceStatus === 'deactivated') {
      this.appendActivity({
        userId,
        userName,
        userEmail,
        userRole,
        deviceId: existingDevice.deviceId,
        eventType: 'login_failed',
        riskLevel: 'high_risk',
        browser: `${normalized.browser} ${normalized.browserVersion}`.trim(),
        operatingSystem: `${normalized.operatingSystem} ${normalized.osVersion}`.trim(),
        ipAddress: input.ipAddress,
        eventMetadata: {
          reason: 'Device deactivated by administrator',
          deactivationReason: existingDevice.deactivationReason || 'Security restriction',
        },
      });
      this.persistState();
      return {
        ok: false,
        status: 403,
        code: 'DEVICE_DEACTIVATED',
        error:
          existingDevice.deactivationReason ||
          'This device has been deactivated by an administrator. Contact support to restore access.',
      };
    }

    const { device, isNewlyRegistered, characteristicsChanged } = this.upsertDevice(
      normalized,
      input.ipAddress,
      { userId, userName, userEmail, userRole }
    );

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    // Detect account switch on the SAME Device ID (Scenario B / C)
    const priorSessionsOnDevice = this.state.sessions
      .filter((s) => s.deviceId === device.deviceId)
      .sort((a, b) => Date.parse(b.loginAt) - Date.parse(a.loginAt));
    const lastSessionOnDevice = priorSessionsOnDevice[0] || null;
    const switchedFromUserId =
      lastSessionOnDevice && lastSessionOnDevice.userId !== userId
        ? lastSessionOnDevice.userId
        : null;

    // Detect whether this user has ever logged in on this Device ID before
    let assoc = this.state.associations.find(
      (a) => a.userId === userId && a.deviceId === device.deviceId
    );
    const isNewDeviceForUser = !assoc || assoc.accountStatus === 'removed';

    if (!assoc) {
      assoc = {
        id: makeId('DEVACC'),
        userId,
        userName,
        userEmail,
        userRole,
        deviceId: device.deviceId,
        firstLoginAt: nowIso,
        lastLoginAt: nowIso,
        lastLogoutAt: null,
        totalLogins: 1,
        accountStatus: 'active',
        removedAt: null,
        removedBy: null,
      };
      this.state.associations.unshift(assoc);
    } else {
      assoc.userName = userName;
      assoc.userEmail = userEmail;
      assoc.userRole = userRole;
      assoc.lastLoginAt = nowIso;
      assoc.totalLogins += 1;
      assoc.accountStatus = 'active';
      assoc.removedAt = null;
      assoc.removedBy = null;
    }

    const ttlMs = Math.max(1000, Number(input.sessionTtlMs) || DEFAULT_SESSION_TTL_MS);
    const session: DeviceSessionRecord = {
      id: makeId('DSESROW'),
      userId,
      userName,
      userEmail,
      userRole,
      deviceId: device.deviceId,
      sessionId: makeId('DSESS'),
      loginAt: nowIso,
      lastActivityAt: nowIso,
      expiresAt: new Date(nowMs + ttlMs).toISOString(),
      logoutAt: null,
      sessionStatus: 'active',
      revokedBy: null,
      revocationReason: null,
      ipAddress: input.ipAddress,
      browser: `${device.browser} ${device.browserVersion}`.trim(),
      operatingSystem: `${device.operatingSystem} ${device.osVersion}`.trim(),
    };
    this.state.sessions.unshift(session);
    const sessionToken = this.issueDeviceSessionToken(session);

    // Single-device enforcement for operational accounts:
    // Logging in on a second device immediately revokes active session(s) on OTHER device(s).
    // Same-device logins/tab re-authentications preserve the current device's active session.
    let replacedSessionCount = 0;
    let replacedOtherDevice = false;
    if (input.enforceSingleDevice && userRole.toLowerCase() !== 'customer') {
      for (const other of this.state.sessions) {
        if (
          other.userId === userId &&
          other.sessionId !== session.sessionId &&
          other.sessionStatus === 'active' &&
          other.deviceId !== device.deviceId
        ) {
          other.sessionStatus = 'revoked';
          other.logoutAt = nowIso;
          other.revokedBy = 'single_device_policy';
          other.revocationReason =
            'You were signed out because this account logged in on another device.';
          this.revokeTokensForSessionId(other.sessionId);
          void this.syncSessionToPostgres(other);
          this.appendActivity({
            userId: other.userId,
            userName: other.userName,
            userEmail: other.userEmail,
            userRole: other.userRole,
            deviceId: other.deviceId,
            sessionId: other.sessionId,
            eventType: 'session_revoked',
            riskLevel: 'attention_required',
            browser: other.browser,
            operatingSystem: other.operatingSystem,
            ipAddress: input.ipAddress || other.ipAddress,
            eventMetadata: {
              reason: 'single_device_enforcement',
              replacedByDeviceId: device.deviceId,
              replacedBySessionId: session.sessionId,
              differentDevice: true,
            },
          });
          replacedSessionCount += 1;
          replacedOtherDevice = true;
        }
      }
    }

    // Log login_success
    this.appendActivity({
      userId,
      userName,
      userEmail,
      userRole,
      deviceId: device.deviceId,
      sessionId: session.sessionId,
      eventType: 'login_success',
      browser: session.browser,
      operatingSystem: session.operatingSystem,
      ipAddress: input.ipAddress,
      eventMetadata: {
        eventKind: input.eventKind || 'login',
        deviceCategory: device.deviceCategory,
        deviceType: device.deviceType,
      },
    });

    // Log new_device_login if first time this user accessed from this Device ID
    if (isNewDeviceForUser) {
      this.appendActivity({
        userId,
        userName,
        userEmail,
        userRole,
        deviceId: device.deviceId,
        sessionId: session.sessionId,
        eventType: 'new_device_login',
        riskLevel: 'normal',
        browser: session.browser,
        operatingSystem: session.operatingSystem,
        ipAddress: input.ipAddress,
        eventMetadata: {
          isNewlyRegisteredDevice: isNewlyRegistered,
          deviceCategory: device.deviceCategory,
        },
      });
    }

    // Log account_switched when a different user logs into the same Device ID
    if (switchedFromUserId) {
      const priorStillActive = this.state.sessions.some(
        (s) =>
          s.deviceId === device.deviceId &&
          s.userId === switchedFromUserId &&
          s.sessionStatus === 'active'
      );
      this.appendActivity({
        userId,
        userName,
        userEmail,
        userRole,
        deviceId: device.deviceId,
        sessionId: session.sessionId,
        eventType: 'account_switched',
        riskLevel: priorStillActive ? 'attention_required' : 'normal',
        browser: session.browser,
        operatingSystem: session.operatingSystem,
        ipAddress: input.ipAddress,
        eventMetadata: {
          previousUserId: switchedFromUserId,
          simultaneousActiveSession: priorStillActive,
        },
      });
    }

    // Evaluate risk indicators (never auto-blocks on shared device or multi-device alone)
    const risk = this.assessDeviceRisk(device.deviceId, {
      userId,
      characteristicsChanged,
    });

    if (risk.riskLevel !== 'normal' && (characteristicsChanged || risk.riskLevel === 'high_risk')) {
      this.appendActivity({
        userId,
        userName,
        userEmail,
        userRole,
        deviceId: device.deviceId,
        sessionId: session.sessionId,
        eventType: 'suspicious_activity',
        riskLevel: risk.riskLevel,
        browser: session.browser,
        operatingSystem: session.operatingSystem,
        ipAddress: input.ipAddress,
        eventMetadata: {
          indicators: risk.indicators,
          simultaneousUsersDetected: risk.simultaneousUsersDetected,
        },
      });
    }

    void this.syncAssociationToPostgres(assoc);
    void this.syncSessionToPostgres(session);
    this.persistState();

    return {
      ok: true,
      device,
      association: assoc,
      session,
      sessionToken,
      isNewDevice: isNewDeviceForUser,
      switchedFromUserId,
      replacedOtherDevice,
      replacedSessionCount,
      risk,
    };
  }

  public recordFailedLogin(input: {
    userId?: string | null;
    attemptedIdentifier: string;
    reason: string;
    device: Partial<DetectedDeviceInfo>;
    reqUserAgent: string;
    ipAddress: string | null;
  }): { ok: true; risk: DeviceRiskAssessment } {
    const normalized = this.normalizeIncomingDevice(input.device, input.reqUserAgent);
    const { device } = this.upsertDevice(normalized, input.ipAddress);

    this.appendActivity({
      userId: input.userId || null,
      userEmail: String(input.attemptedIdentifier || '').slice(0, 120),
      deviceId: device.deviceId,
      eventType: 'login_failed',
      riskLevel: 'normal',
      browser: `${device.browser} ${device.browserVersion}`.trim(),
      operatingSystem: `${device.operatingSystem} ${device.osVersion}`.trim(),
      ipAddress: input.ipAddress,
      eventMetadata: {
        reason: String(input.reason || 'Invalid credentials').slice(0, 180),
      },
    });

    const risk = this.assessDeviceRisk(device.deviceId, { userId: input.userId || undefined });
    if (risk.riskLevel === 'high_risk') {
      this.appendActivity({
        userId: input.userId || null,
        userEmail: String(input.attemptedIdentifier || '').slice(0, 120),
        deviceId: device.deviceId,
        eventType: 'suspicious_activity',
        riskLevel: 'high_risk',
        browser: `${device.browser} ${device.browserVersion}`.trim(),
        operatingSystem: `${device.operatingSystem} ${device.osVersion}`.trim(),
        ipAddress: input.ipAddress,
        eventMetadata: { indicators: risk.indicators },
      });
    }

    this.persistState();
    return { ok: true, risk };
  }

  public recordLogout(input: {
    sessionId?: string | null;
    deviceId?: string | null;
    userId?: string | null;
    ipAddress?: string | null;
  }): { ok: true; closedSessionId: string | null } {
    this.sweepExpiredSessions();
    const nowIso = new Date().toISOString();

    let session = input.sessionId
      ? this.state.sessions.find((s) => s.sessionId === input.sessionId)
      : undefined;

    if (!session && input.deviceId && input.userId) {
      session = this.state.sessions.find(
        (s) =>
          s.deviceId === input.deviceId &&
          s.userId === input.userId &&
          s.sessionStatus === 'active'
      );
    }

    if (!session) {
      return { ok: true, closedSessionId: null };
    }

    if (session.sessionStatus === 'active') {
      session.sessionStatus = 'logged_out';
      session.logoutAt = nowIso;
      session.lastActivityAt = nowIso;
      this.revokeTokensForSessionId(session.sessionId);

      const assoc = this.state.associations.find(
        (a) => a.userId === session!.userId && a.deviceId === session!.deviceId
      );
      if (assoc) {
        assoc.lastLogoutAt = nowIso;
        void this.syncAssociationToPostgres(assoc);
      }

      this.appendActivity({
        userId: session.userId,
        userName: session.userName,
        userEmail: session.userEmail,
        userRole: session.userRole,
        deviceId: session.deviceId,
        sessionId: session.sessionId,
        eventType: 'logout',
        browser: session.browser,
        operatingSystem: session.operatingSystem,
        ipAddress: input.ipAddress || session.ipAddress,
        eventMetadata: { logoutMethod: 'user_initiated' },
      });

      void this.syncSessionToPostgres(session);
      this.persistState();
    }

    return { ok: true, closedSessionId: session.sessionId };
  }

  public async heartbeatOrRefreshSessionAsync(input: {
    sessionId: string;
    deviceId?: string;
    browser?: string;
    browserVersion?: string;
    operatingSystem?: string;
    osVersion?: string;
    ipAddress?: string | null;
    refreshToken?: boolean;
    sessionTtlMs?: number;
  }): Promise<{
    valid: boolean;
    sessionStatus: string;
    code?: string;
    revocationReason?: string | null;
    session?: DeviceSessionRecord;
  }> {
    this.sweepExpiredSessions();
    let local = this.state.sessions.find((s) => s.sessionId === input.sessionId);

    // Check Supabase Postgres when session is absent locally OR when confirming cross-instance revocations
    if (!this.isIsolatedTestMode()) {
      const client = getServerSupabaseAdmin();
      if (client) {
        if (!local) {
          const hydrated = await this.hydrateSessionFromPostgres(input.sessionId);
          if (hydrated) {
            local = hydrated;
            await this.hydrateDeviceFromPostgres(hydrated.deviceId);
          }
        } else if (local.sessionStatus === 'active') {
          try {
            const { data } = await client
              .from('device_sessions')
              .select('session_status, revoked_by, revocation_reason, logout_at')
              .eq('session_id', input.sessionId)
              .maybeSingle();
            if (data && data.session_status && data.session_status !== 'active') {
              local.sessionStatus =
                data.session_status === 'revoked' ||
                data.session_status === 'expired' ||
                data.session_status === 'logged_out'
                  ? data.session_status
                  : 'revoked';
              local.revokedBy = data.revoked_by ? String(data.revoked_by) : local.revokedBy;
              local.revocationReason = data.revocation_reason
                ? String(data.revocation_reason)
                : local.revocationReason;
              local.logoutAt = data.logout_at ? String(data.logout_at) : new Date().toISOString();
              this.revokeTokensForSessionId(local.sessionId);
            }
          } catch {
            // Keep active local session if Postgres check transiently fails
          }
          // Also verify device deactivation across serverless instances
          const localDevice = this.state.devices.find((d) => d.deviceId === local!.deviceId);
          if (localDevice && localDevice.deviceStatus !== 'deactivated') {
            try {
              const { data: devData } = await client
                .from('user_devices')
                .select('device_status, deactivation_reason')
                .eq('device_id', local.deviceId)
                .maybeSingle();
              if (devData && devData.device_status === 'deactivated') {
                localDevice.deviceStatus = 'deactivated';
                localDevice.deactivationReason = devData.deactivation_reason
                  ? String(devData.deactivation_reason)
                  : localDevice.deactivationReason;
              }
            } catch {
              // Fail-open on transient DB error
            }
          }
        }
      }
    }

    return this.heartbeatOrRefreshSession(input);
  }

  public heartbeatOrRefreshSession(input: {
    sessionId: string;
    deviceId?: string;
    browser?: string;
    browserVersion?: string;
    operatingSystem?: string;
    osVersion?: string;
    ipAddress?: string | null;
    refreshToken?: boolean;
    sessionTtlMs?: number;
  }): {
    valid: boolean;
    sessionStatus: string;
    code?: string;
    revocationReason?: string | null;
    session?: DeviceSessionRecord;
  } {
    this.sweepExpiredSessions();
    const session = this.state.sessions.find((s) => s.sessionId === input.sessionId);
    if (!session) {
      return {
        valid: false,
        sessionStatus: 'not_found',
        code: 'SESSION_NOT_FOUND',
        revocationReason: 'Device session record was not found on this server instance.',
      };
    }

    const device = this.state.devices.find((d) => d.deviceId === session.deviceId);
    if (device && device.deviceStatus === 'deactivated') {
      if (session.sessionStatus === 'active') {
        session.sessionStatus = 'revoked';
        session.logoutAt = new Date().toISOString();
        session.revocationReason = device.deactivationReason || 'Device deactivated by administrator.';
        this.revokeTokensForSessionId(session.sessionId);
      }
      return {
        valid: false,
        sessionStatus: 'revoked',
        code: 'DEVICE_DEACTIVATED',
        revocationReason: session.revocationReason,
      };
    }

    if (session.sessionStatus !== 'active') {
      return {
        valid: false,
        sessionStatus: session.sessionStatus,
        code:
          session.revokedBy === 'single_device_policy'
            ? 'LOGGED_IN_OTHER_DEVICE'
            : session.sessionStatus === 'expired'
              ? 'SESSION_EXPIRED'
              : 'SESSION_REVOKED',
        revocationReason:
          session.revocationReason ||
          (session.sessionStatus === 'expired'
            ? 'Your device session has expired. Please sign in again.'
            : 'This device session has been signed out or revoked.'),
      };
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    session.lastActivityAt = nowIso;
    if (device) {
      device.lastSeenAt = nowIso;
      if (input.ipAddress) device.lastIpAddress = input.ipAddress;
      device.updatedAt = nowIso;
      void this.syncDeviceToPostgres(device);
    }

    if (input.refreshToken) {
      const refreshTtlMs = Math.max(1000, Number(input.sessionTtlMs) || DEFAULT_SESSION_TTL_MS);
      const prevExpiresMs = Date.parse(session.expiresAt) || 0;
      const shouldLogRefresh = prevExpiresMs - nowMs < refreshTtlMs * 0.75;
      session.expiresAt = new Date(nowMs + refreshTtlMs).toISOString();
      if (shouldLogRefresh) {
        this.appendActivity({
          userId: session.userId,
          userName: session.userName,
          userEmail: session.userEmail,
          userRole: session.userRole,
          deviceId: session.deviceId,
          sessionId: session.sessionId,
          eventType: 'token_refreshed',
          browser: session.browser,
          operatingSystem: session.operatingSystem,
          ipAddress: input.ipAddress || session.ipAddress,
        });
      }
    }

    void this.syncSessionToPostgres(session);
    this.persistState();

    return { valid: true, sessionStatus: 'active', session };
  }

  // =========================================================================
  // CONFIGURABLE SUSPICIOUS ACTIVITY RISK ASSESSMENT
  // (Shared device / multiple devices alone NEVER auto-block!)
  // =========================================================================

  public assessDeviceRisk(
    deviceId: string,
    context?: { userId?: string; characteristicsChanged?: boolean }
  ): DeviceRiskAssessment {
    this.sweepExpiredSessions();
    const cfg = this.state.riskConfig;
    const nowMs = Date.now();
    const indicators: string[] = [];
    let level: DeviceRiskLevel = 'normal';

    const escalate = (next: DeviceRiskLevel) => {
      if (next === 'high_risk') level = 'high_risk';
      else if (next === 'attention_required' && level === 'normal') level = 'attention_required';
    };

    // 1. Simultaneous active sessions across multiple distinct users on this same Device ID
    const activeSessionsOnDevice = this.state.sessions.filter(
      (s) => s.deviceId === deviceId && s.sessionStatus === 'active'
    );
    const activeUserIds = Array.from(new Set(activeSessionsOnDevice.map((s) => s.userId)));
    const simultaneousUsersDetected = activeUserIds.length > 1;
    if (simultaneousUsersDetected) {
      indicators.push(
        `Simultaneous active sessions detected on this device (${activeUserIds.length} accounts active concurrently).`
      );
      escalate('attention_required');
    }

    // 2. Shared device (multiple active associations — informational/attention, NOT automatically suspicious)
    const activeAssocs = this.state.associations.filter(
      (a) => a.deviceId === deviceId && a.accountStatus === 'active'
    );
    if (activeAssocs.length >= cfg.sharedDeviceAttentionThreshold) {
      indicators.push(`Shared device associated with ${activeAssocs.length} user accounts.`);
      if (activeAssocs.length >= cfg.sharedDeviceAttentionThreshold + 2) {
        escalate('attention_required');
      }
    }

    // 3. Account using multiple devices
    if (context?.userId) {
      const userDeviceCount = this.state.associations.filter(
        (a) => a.userId === context.userId && a.accountStatus === 'active'
      ).length;
      if (userDeviceCount >= cfg.multiDeviceAttentionThreshold) {
        indicators.push(`Account is active across ${userDeviceCount} registered devices.`);
        if (userDeviceCount >= cfg.multiDeviceAttentionThreshold + 2) {
          escalate('attention_required');
        }
      }
    }

    // 4. Frequent account switching on this device within window
    const switchCutoff = nowMs - cfg.accountSwitchWindowMinutes * 60 * 1000;
    const recentSwitches = this.state.activityLogs.filter(
      (l) =>
        l.deviceId === deviceId &&
        l.eventType === 'account_switched' &&
        Date.parse(l.createdAt) >= switchCutoff
    ).length;
    if (recentSwitches >= cfg.accountSwitchHighRiskCount) {
      indicators.push(
        `Frequent account switching: ${recentSwitches} switches in the last ${cfg.accountSwitchWindowMinutes} min.`
      );
      escalate('high_risk');
    } else if (recentSwitches >= Math.max(2, Math.floor(cfg.accountSwitchHighRiskCount / 2))) {
      indicators.push(`Repeated account switching (${recentSwitches} recent switches).`);
      escalate('attention_required');
    }

    // 5. Repeated failed login attempts
    const failedCutoff = nowMs - cfg.failedLoginWindowMinutes * 60 * 1000;
    const recentFailures = this.state.activityLogs.filter(
      (l) =>
        l.deviceId === deviceId &&
        l.eventType === 'login_failed' &&
        Date.parse(l.createdAt) >= failedCutoff
    ).length;
    if (recentFailures >= cfg.failedLoginHighRiskCount) {
      indicators.push(
        `Repeated failed logins: ${recentFailures} failed attempts in the last ${cfg.failedLoginWindowMinutes} min.`
      );
      escalate('high_risk');
    } else if (recentFailures >= 3) {
      indicators.push(`Multiple failed login attempts (${recentFailures} recent).`);
      escalate('attention_required');
    }

    // 6. Unusually frequent session creation
    const rapidCutoff = nowMs - cfg.rapidSessionWindowMinutes * 60 * 1000;
    const recentSessions = this.state.sessions.filter(
      (s) => s.deviceId === deviceId && Date.parse(s.loginAt) >= rapidCutoff
    ).length;
    if (recentSessions >= cfg.rapidSessionHighRiskCount) {
      indicators.push(
        `Unusually frequent session creation: ${recentSessions} sessions in ${cfg.rapidSessionWindowMinutes} min.`
      );
      escalate('high_risk');
    }

    // 7. Unusual OS/category change on same persistent Device ID
    if (context?.characteristicsChanged) {
      indicators.push('Unusual operating system or device category change on the same Device ID.');
      escalate('high_risk');
    }

    return {
      riskLevel: level,
      indicators,
      simultaneousUsersDetected,
      simultaneousUserIds: activeUserIds,
    };
  }

  // =========================================================================
  // USER-FACING: MY ACCOUNT -> SECURITY -> MY DEVICES (STRICTLY SCOPED)
  // =========================================================================

  public getUserDevicesForSelf(userId: string, currentDeviceId?: string): UserDeviceSummaryView[] {
    this.sweepExpiredSessions();
    const myAssocs = this.state.associations.filter(
      (a) => a.userId === userId && a.accountStatus === 'active'
    );

    return myAssocs
      .map((assoc) => {
        const dev = this.state.devices.find((d) => d.deviceId === assoc.deviceId);
        if (!dev) return null;

        // Privacy: strip IP address from customer self-view
        const { lastIpAddress: _hiddenIp, ...safeDevice } = dev;
        const userSessionsOnDevice = this.state.sessions
          .filter((s) => s.userId === userId && s.deviceId === dev.deviceId)
          .sort((a, b) => Date.parse(b.loginAt) - Date.parse(a.loginAt))
          .map(({ ipAddress: _sIp, ...safeSess }) => safeSess);

        return {
          device: safeDevice,
          association: assoc,
          activeSessions: userSessionsOnDevice.filter((s) => s.sessionStatus === 'active'),
          recentSessions: userSessionsOnDevice.slice(0, 8),
          isCurrentDevice: Boolean(currentDeviceId && dev.deviceId === currentDeviceId),
        };
      })
      .filter((x): x is UserDeviceSummaryView => x !== null)
      .sort((a, b) => {
        if (a.isCurrentDevice !== b.isCurrentDevice) return a.isCurrentDevice ? -1 : 1;
        return Date.parse(b.association.lastLoginAt) - Date.parse(a.association.lastLoginAt);
      });
  }

  public revokeUserOwnSession(
    userId: string,
    sessionId: string,
    ipAddress?: string | null
  ): { ok: true } | { ok: false; status: number; error: string } {
    this.sweepExpiredSessions();
    const session = this.state.sessions.find((s) => s.sessionId === sessionId);
    if (!session) {
      return { ok: false, status: 404, error: 'Device session not found.' };
    }
    if (session.userId !== userId) {
      return {
        ok: false,
        status: 403,
        error: 'Access denied: you can only sign out your own device sessions.',
      };
    }

    if (session.sessionStatus === 'active') {
      const nowIso = new Date().toISOString();
      session.sessionStatus = 'revoked';
      session.logoutAt = nowIso;
      session.revokedBy = userId;
      session.revocationReason = 'Signed out remotely by account owner from My Devices.';
      this.revokeTokensForSessionId(session.sessionId);

      this.appendActivity({
        userId,
        userName: session.userName,
        userEmail: session.userEmail,
        userRole: session.userRole,
        deviceId: session.deviceId,
        sessionId: session.sessionId,
        eventType: 'session_revoked',
        browser: session.browser,
        operatingSystem: session.operatingSystem,
        ipAddress: ipAddress || session.ipAddress,
        eventMetadata: { revokedBySelf: true },
      });

      void this.syncSessionToPostgres(session);
      this.persistState();
    }

    return { ok: true };
  }

  public revokeAllOtherUserSessions(
    userId: string,
    keepSessionId?: string | null,
    ipAddress?: string | null
  ): { ok: true; revokedCount: number } {
    this.sweepExpiredSessions();
    const nowIso = new Date().toISOString();
    let revokedCount = 0;

    for (const s of this.state.sessions) {
      if (
        s.userId === userId &&
        s.sessionStatus === 'active' &&
        (!keepSessionId || s.sessionId !== keepSessionId)
      ) {
        s.sessionStatus = 'revoked';
        s.logoutAt = nowIso;
        s.revokedBy = userId;
        s.revocationReason = 'Signed out remotely via Sign Out Other Devices.';
        this.revokeTokensForSessionId(s.sessionId);
        this.appendActivity({
          userId,
          userName: s.userName,
          userEmail: s.userEmail,
          userRole: s.userRole,
          deviceId: s.deviceId,
          sessionId: s.sessionId,
          eventType: 'session_revoked',
          browser: s.browser,
          operatingSystem: s.operatingSystem,
          ipAddress: ipAddress || s.ipAddress,
          eventMetadata: { revokedBySelf: true, bulkOtherDevices: true },
        });
        void this.syncSessionToPostgres(s);
        revokedCount += 1;
      }
    }

    if (revokedCount > 0) this.persistState();
    return { ok: true, revokedCount };
  }

  public removeOwnDeviceAssociation(
    userId: string,
    deviceId: string,
    ipAddress?: string | null
  ): { ok: true } | { ok: false; status: number; error: string } {
    const assoc = this.state.associations.find(
      (a) => a.userId === userId && a.deviceId === deviceId && a.accountStatus === 'active'
    );
    if (!assoc) {
      return { ok: false, status: 404, error: 'Device association not found for your account.' };
    }
    const nowIso = new Date().toISOString();
    assoc.accountStatus = 'removed';
    assoc.removedAt = nowIso;
    assoc.removedBy = userId;

    // Also revoke any active sessions for this user on that device
    for (const s of this.state.sessions) {
      if (s.userId === userId && s.deviceId === deviceId && s.sessionStatus === 'active') {
        s.sessionStatus = 'revoked';
        s.logoutAt = nowIso;
        s.revokedBy = userId;
        s.revocationReason = 'Device removed by account owner.';
        this.revokeTokensForSessionId(s.sessionId);
        void this.syncSessionToPostgres(s);
      }
    }

    this.appendActivity({
      userId,
      userName: assoc.userName,
      userEmail: assoc.userEmail,
      userRole: assoc.userRole,
      deviceId,
      eventType: 'device_association_removed',
      ipAddress: ipAddress || null,
      eventMetadata: { removedBySelf: true },
    });

    void this.syncAssociationToPostgres(assoc);
    this.persistState();
    return { ok: true };
  }

  // =========================================================================
  // ADMIN: SECURITY & ACCESS -> DEVICE MANAGEMENT
  // =========================================================================

  private computeEffectiveDeviceStatus(device: UserDeviceRecord): UserDeviceRecord['deviceStatus'] {
    if (device.deviceStatus === 'deactivated') return 'deactivated';
    const hasActiveSession = this.state.sessions.some(
      (s) => s.deviceId === device.deviceId && s.sessionStatus === 'active'
    );
    if (hasActiveSession) return 'active';
    const lastSeenMs = Date.parse(device.lastSeenAt || device.createdAt);
    if (Date.now() - lastSeenMs > INACTIVE_DEVICE_THRESHOLD_MS) return 'inactive';
    return 'active';
  }

  public queryAdminRegistry(filters?: {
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
  }): {
    stats: AdminDeviceDashboardStats;
    rows: AdminDeviceRegistryRow[];
    totalRows: number;
    page: number;
    pageSize: number;
    riskConfig: DeviceRiskConfig;
  } {
    this.sweepExpiredSessions();

    // Count devices per user for multi-device KPI & filter
    const userDeviceCounts = new Map<string, number>();
    for (const a of this.state.associations) {
      if (a.accountStatus === 'active') {
        userDeviceCounts.set(a.userId, (userDeviceCounts.get(a.userId) || 0) + 1);
      }
    }
    const multiDeviceUsers = new Set(
      Array.from(userDeviceCounts.entries())
        .filter(([, count]) => count > 1)
        .map(([uid]) => uid)
    );

    const enriched: AdminDeviceRegistryRow[] = this.state.devices.map((dev) => {
      const effectiveStatus = this.computeEffectiveDeviceStatus(dev);
      const deviceView: UserDeviceRecord = { ...dev, deviceStatus: effectiveStatus };
      const assocs = this.state.associations
        .filter((a) => a.deviceId === dev.deviceId)
        .sort((a, b) => Date.parse(b.lastLoginAt) - Date.parse(a.lastLoginAt));
      const devSessions = this.state.sessions.filter((s) => s.deviceId === dev.deviceId);
      const activeSessions = devSessions.filter((s) => s.sessionStatus === 'active');
      const activeUniqueUsers = new Set(activeSessions.map((s) => s.userId)).size;
      const risk = this.assessDeviceRisk(dev.deviceId, { userId: assocs[0]?.userId });

      return {
        device: deviceView,
        associatedUsers: assocs,
        activeSessionCount: activeSessions.length,
        totalSessionCount: devSessions.length,
        simultaneousActiveUsers: activeUniqueUsers,
        risk,
      };
    });

    // Global Dashboard KPIs
    const totalRegisteredDevices = enriched.length;
    const activeDevices = enriched.filter((r) => r.device.deviceStatus === 'active').length;
    const inactiveDevices = enriched.filter((r) => r.device.deviceStatus !== 'active').length;
    const totalDeviceSessions = this.state.sessions.length;
    const activeSessions = this.state.sessions.filter((s) => s.sessionStatus === 'active').length;
    const usersWithMultipleDevices = multiDeviceUsers.size;
    const devicesSharedByMultipleUsers = enriched.filter(
      (r) => r.associatedUsers.filter((a) => a.accountStatus === 'active').length > 1
    ).length;
    const suspiciousDeviceActivities = this.state.activityLogs.filter(
      (l) => l.riskLevel === 'high_risk' || l.eventType === 'suspicious_activity'
    ).length;

    // Apply Filters
    const searchQ = String(filters?.search || '').trim().toLowerCase();
    const catFilter = String(filters?.category || 'all').trim();
    const statusFilter = String(filters?.status || 'all').trim().toLowerCase();
    const riskFilter = String(filters?.riskLevel || 'all').trim().toLowerCase();
    const fromMs = filters?.dateFrom ? Date.parse(filters.dateFrom) : NaN;
    const toMs = filters?.dateTo ? Date.parse(`${filters.dateTo}T23:59:59.999Z`) : NaN;

    const filtered = enriched.filter((row) => {
      if (searchQ) {
        const usersHay = row.associatedUsers
          .map((u) => `${u.userId} ${u.userName} ${u.userEmail} ${u.userRole}`)
          .join(' ');
        const hay =
          `${row.device.deviceId} ${row.device.deviceName} ${row.device.deviceCategory} ${row.device.operatingSystem} ${row.device.browser} ${usersHay}`.toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      if (catFilter !== 'all' && row.device.deviceCategory !== catFilter) return false;
      if (statusFilter !== 'all') {
        if (statusFilter === 'inactive' && row.device.deviceStatus === 'active') return false;
        if (statusFilter === 'active' && row.device.deviceStatus !== 'active') return false;
        if (statusFilter === 'deactivated' && row.device.deviceStatus !== 'deactivated') return false;
      }
      if (riskFilter !== 'all' && row.risk.riskLevel !== riskFilter) return false;
      if (filters?.multipleUsersOnly) {
        const activeUserCount = row.associatedUsers.filter((a) => a.accountStatus === 'active').length;
        if (activeUserCount <= 1) return false;
      }
      if (filters?.multipleDevicesOnly) {
        const belongsToMultiDeviceUser = row.associatedUsers.some(
          (a) => a.accountStatus === 'active' && multiDeviceUsers.has(a.userId)
        );
        if (!belongsToMultiDeviceUser) return false;
      }
      if (Number.isFinite(fromMs) && Date.parse(row.device.lastSeenAt) < fromMs) return false;
      if (Number.isFinite(toMs) && Date.parse(row.device.lastSeenAt) > toMs) return false;
      return true;
    });

    filtered.sort((a, b) => Date.parse(b.device.lastSeenAt) - Date.parse(a.device.lastSeenAt));

    const page = Math.max(1, Number(filters?.page) || 1);
    const pageSize = Math.min(100, Math.max(5, Number(filters?.pageSize) || 20));
    const startIdx = (page - 1) * pageSize;

    return {
      stats: {
        totalRegisteredDevices,
        activeDevices,
        inactiveDevices,
        totalDeviceSessions,
        activeSessions,
        usersWithMultipleDevices,
        devicesSharedByMultipleUsers,
        suspiciousDeviceActivities,
      },
      rows: filtered.slice(startIdx, startIdx + pageSize),
      totalRows: filtered.length,
      page,
      pageSize,
      riskConfig: { ...this.state.riskConfig },
    };
  }

  public getAdminDeviceDetail(deviceId: string): {
    device: UserDeviceRecord;
    associatedUsers: UserDeviceAccountRecord[];
    sessions: DeviceSessionRecord[];
    activityLogs: DeviceActivityLogRecord[];
    risk: DeviceRiskAssessment;
  } | null {
    this.sweepExpiredSessions();
    const dev = this.state.devices.find((d) => d.deviceId === deviceId);
    if (!dev) return null;

    const associatedUsers = this.state.associations
      .filter((a) => a.deviceId === deviceId)
      .sort((a, b) => Date.parse(b.lastLoginAt) - Date.parse(a.lastLoginAt));
    const sessions = this.state.sessions
      .filter((s) => s.deviceId === deviceId)
      .sort((a, b) => Date.parse(b.loginAt) - Date.parse(a.loginAt));
    const activityLogs = this.state.activityLogs
      .filter((l) => l.deviceId === deviceId)
      .slice(0, 200);
    const risk = this.assessDeviceRisk(deviceId, { userId: associatedUsers[0]?.userId });

    return {
      device: { ...dev, deviceStatus: this.computeEffectiveDeviceStatus(dev) },
      associatedUsers,
      sessions,
      activityLogs,
      risk,
    };
  }

  public getAdminUserDevices(userId: string): {
    userId: string;
    devices: Array<{
      device: UserDeviceRecord;
      association: UserDeviceAccountRecord;
      activeSessions: DeviceSessionRecord[];
      sessionHistory: DeviceSessionRecord[];
    }>;
    activityLogs: DeviceActivityLogRecord[];
  } {
    this.sweepExpiredSessions();
    const assocs = this.state.associations
      .filter((a) => a.userId === userId)
      .sort((a, b) => Date.parse(b.lastLoginAt) - Date.parse(a.lastLoginAt));

    const devices = assocs
      .map((association) => {
        const dev = this.state.devices.find((d) => d.deviceId === association.deviceId);
        if (!dev) return null;
        const sessionHistory = this.state.sessions
          .filter((s) => s.userId === userId && s.deviceId === dev.deviceId)
          .sort((a, b) => Date.parse(b.loginAt) - Date.parse(a.loginAt));
        return {
          device: { ...dev, deviceStatus: this.computeEffectiveDeviceStatus(dev) },
          association,
          activeSessions: sessionHistory.filter((s) => s.sessionStatus === 'active'),
          sessionHistory: sessionHistory.slice(0, 20),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const activityLogs = this.state.activityLogs
      .filter((l) => l.userId === userId)
      .slice(0, 150);

    return { userId, devices, activityLogs };
  }

  public adminDeactivateDevice(
    deviceId: string,
    reason: string | undefined,
    actor: DeviceActor
  ): { ok: true; revokedSessionsCount: number } | { ok: false; status: number; error: string } {
    const device = this.state.devices.find((d) => d.deviceId === deviceId);
    if (!device) {
      return { ok: false, status: 404, error: 'Registered device not found.' };
    }
    const nowIso = new Date().toISOString();
    const cleanReason = String(reason || 'Deactivated by security administrator.').slice(0, 240);

    device.deviceStatus = 'deactivated';
    device.deactivatedAt = nowIso;
    device.deactivatedBy = actor.id;
    device.deactivationReason = cleanReason;
    device.updatedAt = nowIso;

    let revokedSessionsCount = 0;
    const affectedUsers = new Set<string>();
    for (const s of this.state.sessions) {
      if (s.deviceId === deviceId && s.sessionStatus === 'active') {
        s.sessionStatus = 'revoked';
        s.logoutAt = nowIso;
        s.revokedBy = actor.id;
        s.revocationReason = cleanReason;
        this.revokeTokensForSessionId(s.sessionId);
        affectedUsers.add(s.userId);
        void this.syncSessionToPostgres(s);
        revokedSessionsCount += 1;
      }
    }

    this.appendActivity({
      userId: null,
      userName: actor.name,
      userRole: actor.role,
      deviceId,
      eventType: 'device_deactivated',
      riskLevel: 'attention_required',
      browser: `${device.browser} ${device.browserVersion}`.trim(),
      operatingSystem: `${device.operatingSystem} ${device.osVersion}`.trim(),
      ipAddress: actor.ipAddress || null,
      eventMetadata: {
        deactivatedBy: actor.id,
        reason: cleanReason,
        revokedSessionsCount,
      },
    });

    if (this.externalSessionRevoker) {
      for (const uid of affectedUsers) {
        this.externalSessionRevoker(uid);
      }
    }

    void this.syncDeviceToPostgres(device);
    this.persistState();
    return { ok: true, revokedSessionsCount };
  }

  public adminReactivateDevice(
    deviceId: string,
    actor: DeviceActor
  ): { ok: true } | { ok: false; status: number; error: string } {
    const device = this.state.devices.find((d) => d.deviceId === deviceId);
    if (!device) {
      return { ok: false, status: 404, error: 'Registered device not found.' };
    }
    const nowIso = new Date().toISOString();
    device.deviceStatus = 'active';
    device.deactivatedAt = null;
    device.deactivatedBy = null;
    device.deactivationReason = null;
    device.updatedAt = nowIso;

    this.appendActivity({
      userName: actor.name,
      userRole: actor.role,
      deviceId,
      eventType: 'device_reactivated',
      ipAddress: actor.ipAddress || null,
      eventMetadata: { reactivatedBy: actor.id },
    });

    void this.syncDeviceToPostgres(device);
    this.persistState();
    return { ok: true };
  }

  public adminRevokeSession(
    sessionId: string,
    reason: string | undefined,
    actor: DeviceActor
  ): { ok: true; session: DeviceSessionRecord } | { ok: false; status: number; error: string } {
    const session = this.state.sessions.find((s) => s.sessionId === sessionId);
    if (!session) {
      return { ok: false, status: 404, error: 'Device session not found.' };
    }
    const nowIso = new Date().toISOString();
    const cleanReason = String(reason || 'Session revoked by security administrator.').slice(0, 240);

    session.sessionStatus = 'revoked';
    session.logoutAt = nowIso;
    session.revokedBy = actor.id;
    session.revocationReason = cleanReason;
    this.revokeTokensForSessionId(session.sessionId);

    this.appendActivity({
      userId: session.userId,
      userName: session.userName,
      userEmail: session.userEmail,
      userRole: session.userRole,
      deviceId: session.deviceId,
      sessionId: session.sessionId,
      eventType: 'session_revoked',
      riskLevel: 'attention_required',
      browser: session.browser,
      operatingSystem: session.operatingSystem,
      ipAddress: actor.ipAddress || session.ipAddress,
      eventMetadata: { revokedByAdminId: actor.id, revokedByAdminName: actor.name, reason: cleanReason },
    });

    void this.syncSessionToPostgres(session);
    this.persistState();
    return { ok: true, session };
  }

  public adminRevokeAllUserSessions(
    userId: string,
    reason: string | undefined,
    actor: DeviceActor
  ): { ok: true; revokedCount: number } {
    const nowIso = new Date().toISOString();
    const cleanReason = String(reason || 'All sessions revoked by security administrator.').slice(0, 240);
    let revokedCount = 0;

    for (const s of this.state.sessions) {
      if (s.userId === userId && s.sessionStatus === 'active') {
        s.sessionStatus = 'revoked';
        s.logoutAt = nowIso;
        s.revokedBy = actor.id;
        s.revocationReason = cleanReason;
        this.revokeTokensForSessionId(s.sessionId);
        this.appendActivity({
          userId: s.userId,
          userName: s.userName,
          userEmail: s.userEmail,
          userRole: s.userRole,
          deviceId: s.deviceId,
          sessionId: s.sessionId,
          eventType: 'session_revoked',
          riskLevel: 'attention_required',
          browser: s.browser,
          operatingSystem: s.operatingSystem,
          ipAddress: actor.ipAddress || s.ipAddress,
          eventMetadata: { revokedByAdminId: actor.id, bulkAllUserSessions: true, reason: cleanReason },
        });
        void this.syncSessionToPostgres(s);
        revokedCount += 1;
      }
    }

    if (this.externalSessionRevoker) {
      this.externalSessionRevoker(userId);
    }

    if (revokedCount > 0) this.persistState();
    return { ok: true, revokedCount };
  }

  public adminRemoveDeviceAssociation(
    deviceId: string,
    userId: string,
    actor: DeviceActor
  ): { ok: true; revokedCount: number } | { ok: false; status: number; error: string } {
    const assoc = this.state.associations.find(
      (a) => a.deviceId === deviceId && a.userId === userId
    );
    if (!assoc) {
      return { ok: false, status: 404, error: 'User-device association not found.' };
    }
    const nowIso = new Date().toISOString();
    assoc.accountStatus = 'removed';
    assoc.removedAt = nowIso;
    assoc.removedBy = actor.id;

    let revokedCount = 0;
    for (const s of this.state.sessions) {
      if (s.deviceId === deviceId && s.userId === userId && s.sessionStatus === 'active') {
        s.sessionStatus = 'revoked';
        s.logoutAt = nowIso;
        s.revokedBy = actor.id;
        s.revocationReason = 'Device association removed by administrator.';
        this.revokeTokensForSessionId(s.sessionId);
        void this.syncSessionToPostgres(s);
        revokedCount += 1;
      }
    }

    this.appendActivity({
      userId,
      userName: assoc.userName,
      userEmail: assoc.userEmail,
      userRole: assoc.userRole,
      deviceId,
      eventType: 'device_association_removed',
      riskLevel: 'attention_required',
      ipAddress: actor.ipAddress || null,
      eventMetadata: { removedByAdminId: actor.id, revokedCount },
    });

    void this.syncAssociationToPostgres(assoc);
    this.persistState();
    return { ok: true, revokedCount };
  }

  public getSuspiciousActivities(limit = 100): {
    activities: DeviceActivityLogRecord[];
    riskConfig: DeviceRiskConfig;
  } {
    const activities = this.state.activityLogs
      .filter((l) => l.riskLevel !== 'normal' || l.eventType === 'suspicious_activity')
      .slice(0, Math.min(500, Math.max(1, limit)));
    return {
      activities,
      riskConfig: { ...this.state.riskConfig },
    };
  }

  public updateRiskConfig(
    updates: Partial<DeviceRiskConfig>,
    actor: DeviceActor
  ): DeviceRiskConfig {
    const cfg = this.state.riskConfig;
    const clamp = (val: unknown, fallback: number, min: number, max: number) => {
      const n = Math.round(Number(val));
      return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
    };

    this.state.riskConfig = {
      multiDeviceAttentionThreshold: clamp(
        updates.multiDeviceAttentionThreshold,
        cfg.multiDeviceAttentionThreshold,
        2,
        50
      ),
      sharedDeviceAttentionThreshold: clamp(
        updates.sharedDeviceAttentionThreshold,
        cfg.sharedDeviceAttentionThreshold,
        2,
        50
      ),
      accountSwitchWindowMinutes: clamp(
        updates.accountSwitchWindowMinutes,
        cfg.accountSwitchWindowMinutes,
        5,
        1440
      ),
      accountSwitchHighRiskCount: clamp(
        updates.accountSwitchHighRiskCount,
        cfg.accountSwitchHighRiskCount,
        2,
        50
      ),
      failedLoginWindowMinutes: clamp(
        updates.failedLoginWindowMinutes,
        cfg.failedLoginWindowMinutes,
        1,
        1440
      ),
      failedLoginHighRiskCount: clamp(
        updates.failedLoginHighRiskCount,
        cfg.failedLoginHighRiskCount,
        2,
        50
      ),
      rapidSessionWindowMinutes: clamp(
        updates.rapidSessionWindowMinutes,
        cfg.rapidSessionWindowMinutes,
        1,
        1440
      ),
      rapidSessionHighRiskCount: clamp(
        updates.rapidSessionHighRiskCount,
        cfg.rapidSessionHighRiskCount,
        3,
        100
      ),
      activityLogRetentionDays: clamp(
        updates.activityLogRetentionDays,
        cfg.activityLogRetentionDays,
        7,
        3650
      ),
      updatedBy: actor.id,
      updatedAt: new Date().toISOString(),
    };

    this.persistState();
    return { ...this.state.riskConfig };
  }

  /**
   * Purges append-only activity logs older than configured retention window.
   */
  public purgeExpiredActivityLogs(nowMs = Date.now()): number {
    const cutoffMs = nowMs - this.state.riskConfig.activityLogRetentionDays * 86400 * 1000;
    const before = this.state.activityLogs.length;
    this.state.activityLogs = this.state.activityLogs.filter(
      (l) => Date.parse(l.createdAt) >= cutoffMs
    );
    const removed = before - this.state.activityLogs.length;
    if (removed > 0) this.persistState();
    return removed;
  }

  /**
   * Test-only helper for expiring a session immediately during automated tests.
   */
  public _unsafeExpireSessionForTests(sessionId: string): boolean {
    if (process.env.DEVICE_TEST_ISOLATED !== '1' && process.env.RBAC_TEST_MODE !== '1') {
      return false;
    }
    const session = this.state.sessions.find((s) => s.sessionId === sessionId);
    if (!session) return false;
    session.expiresAt = new Date(Date.now() - 5000).toISOString();
    this.sweepExpiredSessions();
    return true;
  }
}

export const deviceService = new DeviceManagementEngine();
