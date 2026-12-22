/**
 * Server-Side Operational M-PIN & Session Policy Service.
 *
 * Security Guarantees:
 * - M-PINs are validated strictly as 4 or 6 numeric digits.
 * - M-PINs are NEVER stored or logged in plaintext — hashed using crypto.scryptSync
 *   with a unique 16-byte random salt per user and verified via crypto.timingSafeEqual.
 * - Brute-force protection locks M-PIN verification after MAX_FAILED_ATTEMPTS consecutive failures
 *   with a cooldown window, forcing full password/OTP login if repeatedly abused.
 * - Tracks server persistence mode ('supabase' | 'disk' | 'ephemeral') transparently.
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getRuntimeDataDir, isServerlessRuntime } from './runtimePaths.ts';
import { getServerSupabaseAdmin } from './supabaseAdmin.ts';

export type OperationalSessionPersistenceMode = 'supabase' | 'disk' | 'ephemeral';

export interface OperationalSessionPolicy {
  mpinLockAfterMinutes: number;
  mpinReturnGraceSeconds: number;
  sessionMaxHours: number;
  enforceSingleDevice: boolean;
  requireMpinAfterSecondDeviceLogin: boolean;
  updatedAt: string;
  updatedBy: string;
  persistenceMode: OperationalSessionPersistenceMode;
}

interface StoredMpinProfile {
  userId: string;
  pinLength: 4 | 6;
  pinSalt: string;
  pinHash: string;
  failedAttempts: number;
  lockedUntil: string | null;
  createdAt: string;
  updatedAt: string;
  lastVerifiedAt: string | null;
}

interface PersistedState {
  policy: Omit<OperationalSessionPolicy, 'persistenceMode'>;
  profiles: Record<string, StoredMpinProfile>;
}

const DATA_DIR = getRuntimeDataDir();
const STATE_FILE = path.resolve(DATA_DIR, 'operational-mpin-state.json');
const GLOBAL_POLICY_ID = 'global';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 10 * 60 * 1000; // 10 minutes after 5 failed attempts
const SUPABASE_CACHE_TTL_MS = 5000;

let lastDiskMtimeMs = 0;
let lastPolicyFetchMs = 0;
let supabasePolicyTableAvailable: boolean | null = null;
let supabaseProfileTableAvailable: boolean | null = null;

function defaultPersistenceMode(): OperationalSessionPersistenceMode {
  return isServerlessRuntime() ? 'ephemeral' : 'disk';
}

function createDefaultPolicy(): Omit<OperationalSessionPolicy, 'persistenceMode'> {
  return {
    mpinLockAfterMinutes: 5,
    mpinReturnGraceSeconds: 15,
    sessionMaxHours: 24,
    enforceSingleDevice: true,
    requireMpinAfterSecondDeviceLogin: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'system_default',
  };
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function isValidMpinFormat(pin: unknown): pin is string {
  return typeof pin === 'string' && /^(?:\d{4}|\d{6})$/.test(pin);
}

function hashMpin(pin: string, existingSaltHex?: string): { saltHex: string; hashHex: string } {
  const saltHex = existingSaltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, Buffer.from(saltHex, 'hex'), 32);
  return { saltHex, hashHex: derived.toString('hex') };
}

function verifyMpinHash(pin: string, saltHex: string, expectedHashHex: string): boolean {
  try {
    const derived = crypto.scryptSync(pin, Buffer.from(saltHex, 'hex'), 32);
    const expected = Buffer.from(expectedHashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function normalizePolicy(
  raw: Partial<OperationalSessionPolicy> | undefined | null
): Omit<OperationalSessionPolicy, 'persistenceMode'> {
  const def = createDefaultPolicy();
  if (!raw || typeof raw !== 'object') return def;
  return {
    mpinLockAfterMinutes: clampInt(raw.mpinLockAfterMinutes, 1, 120, def.mpinLockAfterMinutes),
    mpinReturnGraceSeconds: clampInt(raw.mpinReturnGraceSeconds, 0, 600, def.mpinReturnGraceSeconds),
    sessionMaxHours: clampInt(raw.sessionMaxHours, 1, 720, def.sessionMaxHours),
    enforceSingleDevice:
      typeof raw.enforceSingleDevice === 'boolean' ? raw.enforceSingleDevice : def.enforceSingleDevice,
    requireMpinAfterSecondDeviceLogin:
      typeof raw.requireMpinAfterSecondDeviceLogin === 'boolean'
        ? raw.requireMpinAfterSecondDeviceLogin
        : def.requireMpinAfterSecondDeviceLogin,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : def.updatedAt,
    updatedBy: typeof raw.updatedBy === 'string' && raw.updatedBy ? raw.updatedBy : def.updatedBy,
  };
}

function loadStateFromDisk(): PersistedState {
  try {
    if (STATE_FILE.startsWith(DATA_DIR + path.sep) && fs.existsSync(STATE_FILE)) {
      const stat = fs.statSync(STATE_FILE);
      lastDiskMtimeMs = stat.mtimeMs;
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8')) as Partial<PersistedState>;
      const profiles: Record<string, StoredMpinProfile> = {};
      if (parsed.profiles && typeof parsed.profiles === 'object') {
        for (const [k, v] of Object.entries(parsed.profiles)) {
          if (v && typeof v === 'object' && typeof v.pinSalt === 'string' && typeof v.pinHash === 'string') {
            profiles[k] = {
              userId: k,
              pinLength: v.pinLength === 6 ? 6 : 4,
              pinSalt: v.pinSalt,
              pinHash: v.pinHash,
              failedAttempts: clampInt(v.failedAttempts, 0, 100, 0),
              lockedUntil: typeof v.lockedUntil === 'string' ? v.lockedUntil : null,
              createdAt: typeof v.createdAt === 'string' ? v.createdAt : new Date().toISOString(),
              updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : new Date().toISOString(),
              lastVerifiedAt: typeof v.lastVerifiedAt === 'string' ? v.lastVerifiedAt : null,
            };
          }
        }
      }
      return {
        policy: normalizePolicy(parsed.policy),
        profiles,
      };
    }
  } catch {
    // Initialize fresh state safely
  }
  return {
    policy: createDefaultPolicy(),
    profiles: {},
  };
}

let state: PersistedState = loadStateFromDisk();

function refreshFromDiskIfChanged(): void {
  try {
    if (STATE_FILE.startsWith(DATA_DIR + path.sep) && fs.existsSync(STATE_FILE)) {
      const stat = fs.statSync(STATE_FILE);
      if (stat.mtimeMs > lastDiskMtimeMs) {
        state = loadStateFromDisk();
      }
    }
  } catch {
    // Keep in-memory state
  }
}

function persistStateToDisk(): boolean {
  try {
    if (!STATE_FILE.startsWith(DATA_DIR + path.sep)) return false;
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${STATE_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf-8');
    fs.renameSync(tmpFile, STATE_FILE);
    lastDiskMtimeMs = fs.statSync(STATE_FILE).mtimeMs;
    return !isServerlessRuntime();
  } catch {
    return false;
  }
}

async function readPolicyFromSupabase(): Promise<Omit<OperationalSessionPolicy, 'persistenceMode'> | null> {
  const admin = getServerSupabaseAdmin();
  if (!admin) return null;
  if (supabasePolicyTableAvailable === false && Date.now() - lastPolicyFetchMs < 60_000) {
    return null;
  }
  lastPolicyFetchMs = Date.now();
  try {
    const { data, error } = await admin
      .from('operational_session_policy')
      .select(
        'mpin_lock_after_minutes, mpin_return_grace_seconds, session_max_hours, enforce_single_device, require_mpin_after_second_device_login, updated_at, updated_by'
      )
      .eq('id', GLOBAL_POLICY_ID)
      .maybeSingle();
    if (error) {
      if (error.code === '42P01' || /relation .* does not exist/i.test(error.message || '')) {
        supabasePolicyTableAvailable = false;
      }
      return null;
    }
    supabasePolicyTableAvailable = true;
    if (!data) return null;
    return normalizePolicy({
      mpinLockAfterMinutes: data.mpin_lock_after_minutes,
      mpinReturnGraceSeconds: data.mpin_return_grace_seconds,
      sessionMaxHours: data.session_max_hours,
      enforceSingleDevice: data.enforce_single_device,
      requireMpinAfterSecondDeviceLogin: data.require_mpin_after_second_device_login,
      updatedAt: data.updated_at,
      updatedBy: data.updated_by,
    });
  } catch {
    return null;
  }
}

async function writePolicyToSupabase(
  policy: Omit<OperationalSessionPolicy, 'persistenceMode'>
): Promise<boolean> {
  const admin = getServerSupabaseAdmin();
  if (!admin) return false;
  try {
    const { error } = await admin.from('operational_session_policy').upsert(
      {
        id: GLOBAL_POLICY_ID,
        mpin_lock_after_minutes: policy.mpinLockAfterMinutes,
        mpin_return_grace_seconds: policy.mpinReturnGraceSeconds,
        session_max_hours: policy.sessionMaxHours,
        enforce_single_device: policy.enforceSingleDevice,
        require_mpin_after_second_device_login: policy.requireMpinAfterSecondDeviceLogin,
        updated_at: policy.updatedAt,
        updated_by: policy.updatedBy,
      },
      { onConflict: 'id' }
    );
    if (error) {
      if (error.code === '42P01' || /relation .* does not exist/i.test(error.message || '')) {
        supabasePolicyTableAvailable = false;
      }
      return false;
    }
    supabasePolicyTableAvailable = true;
    return true;
  } catch {
    return false;
  }
}

async function readProfileFromSupabase(userId: string): Promise<StoredMpinProfile | null> {
  const admin = getServerSupabaseAdmin();
  if (!admin) return null;
  if (supabaseProfileTableAvailable === false) return null;
  try {
    const { data, error } = await admin
      .from('operational_mpin_profiles')
      .select(
        'user_id, pin_length, pin_salt, pin_hash, failed_attempts, locked_until, created_at, updated_at, last_verified_at'
      )
      .eq('user_id', userId)
      .maybeSingle();
    if (error) {
      if (error.code === '42P01' || /relation .* does not exist/i.test(error.message || '')) {
        supabaseProfileTableAvailable = false;
      }
      return null;
    }
    supabaseProfileTableAvailable = true;
    if (!data) return null;
    return {
      userId: String(data.user_id),
      pinLength: data.pin_length === 6 ? 6 : 4,
      pinSalt: String(data.pin_salt),
      pinHash: String(data.pin_hash),
      failedAttempts: clampInt(data.failed_attempts, 0, 100, 0),
      lockedUntil: data.locked_until ? String(data.locked_until) : null,
      createdAt: String(data.created_at),
      updatedAt: String(data.updated_at),
      lastVerifiedAt: data.last_verified_at ? String(data.last_verified_at) : null,
    };
  } catch {
    return null;
  }
}

async function writeProfileToSupabase(profile: StoredMpinProfile): Promise<boolean> {
  const admin = getServerSupabaseAdmin();
  if (!admin) return false;
  try {
    const { error } = await admin.from('operational_mpin_profiles').upsert(
      {
        user_id: profile.userId,
        pin_length: profile.pinLength,
        pin_salt: profile.pinSalt,
        pin_hash: profile.pinHash,
        failed_attempts: profile.failedAttempts,
        locked_until: profile.lockedUntil,
        created_at: profile.createdAt,
        updated_at: profile.updatedAt,
        last_verified_at: profile.lastVerifiedAt,
      },
      { onConflict: 'user_id' }
    );
    if (error) {
      if (error.code === '42P01' || /relation .* does not exist/i.test(error.message || '')) {
        supabaseProfileTableAvailable = false;
      }
      return false;
    }
    supabaseProfileTableAvailable = true;
    return true;
  } catch {
    return false;
  }
}

export function getPolicySync(): OperationalSessionPolicy {
  refreshFromDiskIfChanged();
  return {
    ...state.policy,
    persistenceMode:
      supabasePolicyTableAvailable === true ? 'supabase' : defaultPersistenceMode(),
  };
}

export async function getPolicyAsync(forceFresh = false): Promise<OperationalSessionPolicy> {
  refreshFromDiskIfChanged();
  if (forceFresh || Date.now() - lastPolicyFetchMs >= SUPABASE_CACHE_TTL_MS) {
    const supa = await readPolicyFromSupabase();
    if (supa) {
      state.policy = supa;
      persistStateToDisk();
      return { ...supa, persistenceMode: 'supabase' };
    }
  }
  return getPolicySync();
}

export async function updatePolicyAsync(
  patch: Partial<{
    mpinLockAfterMinutes: number;
    mpinReturnGraceSeconds: number;
    sessionMaxHours: number;
    enforceSingleDevice: boolean;
    requireMpinAfterSecondDeviceLogin: boolean;
  }>,
  updatedBy: string
): Promise<OperationalSessionPolicy> {
  refreshFromDiskIfChanged();
  const next = normalizePolicy({
    ...state.policy,
    ...patch,
    updatedAt: new Date().toISOString(),
    updatedBy: String(updatedBy || 'admin').slice(0, 100),
  });
  state.policy = next;
  const savedSupabase = await writePolicyToSupabase(next);
  const savedDisk = persistStateToDisk();
  const persistenceMode: OperationalSessionPersistenceMode = savedSupabase
    ? 'supabase'
    : savedDisk
      ? 'disk'
      : 'ephemeral';
  return { ...next, persistenceMode };
}

export async function getUserMpinStatusAsync(userId: string): Promise<{
  hasMpin: boolean;
  pinLength: 4 | 6 | null;
  lockedUntil: string | null;
  updatedAt: string | null;
}> {
  const cleanId = String(userId || '').trim();
  if (!cleanId) {
    return { hasMpin: false, pinLength: null, lockedUntil: null, updatedAt: null };
  }
  refreshFromDiskIfChanged();
  let profile: StoredMpinProfile | null = state.profiles[cleanId] || null;
  const supaProfile = await readProfileFromSupabase(cleanId);
  if (supaProfile) {
    profile = supaProfile;
    state.profiles[cleanId] = supaProfile;
  }
  if (!profile) {
    return { hasMpin: false, pinLength: null, lockedUntil: null, updatedAt: null };
  }
  return {
    hasMpin: true,
    pinLength: profile.pinLength,
    lockedUntil:
      profile.lockedUntil && Date.parse(profile.lockedUntil) > Date.now()
        ? profile.lockedUntil
        : null,
    updatedAt: profile.updatedAt,
  };
}

export async function setUserMpinAsync(params: {
  userId: string;
  newPin: string;
  currentPin?: string;
  bypassCurrentPinCheck?: boolean;
}): Promise<
  | { ok: true; pinLength: 4 | 6; persistedDurably: boolean; persistenceMode: OperationalSessionPersistenceMode }
  | { ok: false; status: number; error: string; code?: string }
> {
  const cleanId = String(params.userId || '').trim();
  if (!cleanId) {
    return { ok: false, status: 400, error: 'User ID is required.' };
  }
  if (!isValidMpinFormat(params.newPin)) {
    return { ok: false, status: 400, error: 'M-PIN must be exactly 4 or 6 numeric digits.' };
  }

  refreshFromDiskIfChanged();
  let existing: StoredMpinProfile | null = state.profiles[cleanId] || null;
  const supaExisting = await readProfileFromSupabase(cleanId);
  if (supaExisting) {
    existing = supaExisting;
    state.profiles[cleanId] = supaExisting;
  }

  if (existing && !params.bypassCurrentPinCheck) {
    if (!isValidMpinFormat(params.currentPin)) {
      return {
        ok: false,
        status: 400,
        code: 'CURRENT_PIN_REQUIRED',
        error: 'Enter your current M-PIN to change it.',
      };
    }
    const validCurrent = verifyMpinHash(params.currentPin, existing.pinSalt, existing.pinHash);
    if (!validCurrent) {
      return {
        ok: false,
        status: 401,
        code: 'INVALID_CURRENT_PIN',
        error: 'Current M-PIN is incorrect.',
      };
    }
  }

  const nowIso = new Date().toISOString();
  const { saltHex, hashHex } = hashMpin(params.newPin);
  const profile: StoredMpinProfile = {
    userId: cleanId,
    pinLength: params.newPin.length === 6 ? 6 : 4,
    pinSalt: saltHex,
    pinHash: hashHex,
    failedAttempts: 0,
    lockedUntil: null,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
    lastVerifiedAt: nowIso,
  };

  state.profiles[cleanId] = profile;
  const savedSupabase = await writeProfileToSupabase(profile);
  const savedDisk = persistStateToDisk();
  const persistenceMode: OperationalSessionPersistenceMode = savedSupabase
    ? 'supabase'
    : savedDisk
      ? 'disk'
      : 'ephemeral';

  return {
    ok: true,
    pinLength: profile.pinLength,
    persistedDurably: persistenceMode !== 'ephemeral',
    persistenceMode,
  };
}

export async function verifyUserMpinAsync(params: {
  userId: string;
  pin: string;
}): Promise<
  | { ok: true; verifiedAt: string }
  | {
      ok: false;
      status: number;
      code: string;
      error: string;
      attemptsRemaining?: number;
      lockedUntil?: string;
    }
> {
  const cleanId = String(params.userId || '').trim();
  if (!cleanId) {
    return { ok: false, status: 400, code: 'INVALID_INPUT', error: 'User ID is required.' };
  }
  if (!isValidMpinFormat(params.pin)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_PIN_FORMAT',
      error: 'Enter your 4 or 6 digit numeric M-PIN.',
    };
  }

  refreshFromDiskIfChanged();
  let profile: StoredMpinProfile | null = state.profiles[cleanId] || null;
  const supaProfile = await readProfileFromSupabase(cleanId);
  if (supaProfile) {
    profile = supaProfile;
    state.profiles[cleanId] = supaProfile;
  }

  if (!profile) {
    return {
      ok: false,
      status: 404,
      code: 'MPIN_NOT_SET',
      error: 'No M-PIN has been created yet for this account.',
    };
  }

  if (profile.lockedUntil && Date.parse(profile.lockedUntil) > Date.now()) {
    const minsLeft = Math.max(1, Math.ceil((Date.parse(profile.lockedUntil) - Date.now()) / 60000));
    return {
      ok: false,
      status: 429,
      code: 'MPIN_LOCKED',
      error: `Too many incorrect attempts. Try again in ${minsLeft} min or sign in with password.`,
      lockedUntil: profile.lockedUntil,
      attemptsRemaining: 0,
    };
  }

  const matched = verifyMpinHash(params.pin, profile.pinSalt, profile.pinHash);
  const nowIso = new Date().toISOString();

  if (!matched) {
    const nextAttempts = (profile.failedAttempts || 0) + 1;
    const isNowLocked = nextAttempts >= MAX_FAILED_ATTEMPTS;
    profile.failedAttempts = isNowLocked ? MAX_FAILED_ATTEMPTS : nextAttempts;
    profile.lockedUntil = isNowLocked ? new Date(Date.now() + LOCKOUT_DURATION_MS).toISOString() : null;
    profile.updatedAt = nowIso;
    state.profiles[cleanId] = profile;
    void writeProfileToSupabase(profile);
    persistStateToDisk();

    if (isNowLocked) {
      return {
        ok: false,
        status: 429,
        code: 'MPIN_LOCKED',
        error: 'Too many incorrect M-PIN attempts. Please sign in with your password or wait 10 minutes.',
        lockedUntil: profile.lockedUntil || undefined,
        attemptsRemaining: 0,
      };
    }

    const attemptsRemaining = Math.max(0, MAX_FAILED_ATTEMPTS - nextAttempts);
    return {
      ok: false,
      status: 401,
      code: 'INVALID_PIN',
      error: `Incorrect M-PIN. ${attemptsRemaining} ${attemptsRemaining === 1 ? 'attempt' : 'attempts'} remaining.`,
      attemptsRemaining,
    };
  }

  profile.failedAttempts = 0;
  profile.lockedUntil = null;
  profile.lastVerifiedAt = nowIso;
  profile.updatedAt = nowIso;
  state.profiles[cleanId] = profile;
  void writeProfileToSupabase(profile);
  persistStateToDisk();

  return { ok: true, verifiedAt: nowIso };
}

export const operationalSessionService = {
  getPolicySync,
  getPolicyAsync,
  updatePolicyAsync,
  getUserMpinStatusAsync,
  setUserMpinAsync,
  verifyUserMpinAsync,
  isValidMpinFormat,
};
