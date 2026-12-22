import fs from 'fs';
import path from 'path';
import { getRuntimeDataDir, isServerlessRuntime } from './runtimePaths.ts';
import { getServerSupabaseAdmin } from './supabaseAdmin.ts';

export type VerificationPolicyPersistenceMode = 'supabase' | 'disk' | 'ephemeral';

export interface VerificationPolicySettings {
  requireEmailVerification: boolean;
  requireMobileVerification: boolean;
  updatedAt: string;
  updatedBy: string;
  persistenceMode: VerificationPolicyPersistenceMode;
}

const DATA_DIR = getRuntimeDataDir();
const POLICY_FILE = path.resolve(DATA_DIR, 'verification-policy.json');
const SUPABASE_CACHE_TTL_MS = 5000;
const GLOBAL_POLICY_ROW_ID = 'global';

let lastDiskMtimeMs = 0;
let lastSupabaseFetchMs = 0;
let supabaseTableAvailable: boolean | null = null;

function defaultPersistenceMode(): VerificationPolicyPersistenceMode {
  return isServerlessRuntime() ? 'ephemeral' : 'disk';
}

function createDefaultPolicy(): VerificationPolicySettings {
  return {
    requireEmailVerification: true,
    requireMobileVerification: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'system_default',
    persistenceMode: defaultPersistenceMode(),
  };
}

function loadPolicyFromDisk(): VerificationPolicySettings {
  try {
    if (
      POLICY_FILE.startsWith(DATA_DIR + path.sep) &&
      fs.existsSync(POLICY_FILE)
    ) {
      const stat = fs.statSync(POLICY_FILE);
      lastDiskMtimeMs = stat.mtimeMs;
      const parsed = JSON.parse(
        fs.readFileSync(POLICY_FILE, 'utf-8')
      ) as Partial<VerificationPolicySettings>;
      return {
        requireEmailVerification: parsed.requireEmailVerification !== false,
        requireMobileVerification: parsed.requireMobileVerification !== false,
        updatedAt:
          typeof parsed.updatedAt === 'string' && parsed.updatedAt
            ? parsed.updatedAt
            : new Date().toISOString(),
        updatedBy:
          typeof parsed.updatedBy === 'string' && parsed.updatedBy
            ? parsed.updatedBy
            : 'system_default',
        persistenceMode: defaultPersistenceMode(),
      };
    }
  } catch {
    // Fall back to secure fail-closed defaults
  }
  return createDefaultPolicy();
}

let policyState: VerificationPolicySettings = loadPolicyFromDisk();

function refreshFromDiskIfChanged(): void {
  try {
    if (
      POLICY_FILE.startsWith(DATA_DIR + path.sep) &&
      fs.existsSync(POLICY_FILE)
    ) {
      const stat = fs.statSync(POLICY_FILE);
      if (stat.mtimeMs > lastDiskMtimeMs) {
        policyState = loadPolicyFromDisk();
      }
    }
  } catch {
    // Keep in-memory policy state
  }
}

function persistPolicyToDisk(): boolean {
  try {
    if (!POLICY_FILE.startsWith(DATA_DIR + path.sep)) return false;
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${POLICY_FILE}.${process.pid}.${Date.now()}.tmp`;
    const payload = {
      requireEmailVerification: policyState.requireEmailVerification,
      requireMobileVerification: policyState.requireMobileVerification,
      updatedAt: policyState.updatedAt,
      updatedBy: policyState.updatedBy,
    };
    fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), 'utf-8');
    fs.renameSync(tmpFile, POLICY_FILE);
    lastDiskMtimeMs = fs.statSync(POLICY_FILE).mtimeMs;
    return !isServerlessRuntime();
  } catch {
    // Read-only filesystem (e.g. serverless runtime)
    return false;
  }
}

async function readPolicyFromSupabase(): Promise<VerificationPolicySettings | null> {
  const admin = getServerSupabaseAdmin();
  if (!admin) return null;
  if (supabaseTableAvailable === false && Date.now() - lastSupabaseFetchMs < 60_000) {
    return null;
  }
  lastSupabaseFetchMs = Date.now();
  try {
    const { data, error } = await admin
      .from('verification_policy_settings')
      .select('require_email_verification, require_mobile_verification, updated_at, updated_by')
      .eq('id', GLOBAL_POLICY_ROW_ID)
      .maybeSingle();

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        supabaseTableAvailable = false;
      }
      return null;
    }

    supabaseTableAvailable = true;
    if (!data) return null;

    return {
      requireEmailVerification: data.require_email_verification !== false,
      requireMobileVerification: data.require_mobile_verification !== false,
      updatedAt:
        typeof data.updated_at === 'string' && data.updated_at
          ? data.updated_at
          : new Date().toISOString(),
      updatedBy:
        typeof data.updated_by === 'string' && data.updated_by
          ? data.updated_by
          : 'system_default',
      persistenceMode: 'supabase',
    };
  } catch {
    return null;
  }
}

async function writePolicyToSupabase(settings: VerificationPolicySettings): Promise<boolean> {
  const admin = getServerSupabaseAdmin();
  if (!admin) return false;
  try {
    const { error } = await admin
      .from('verification_policy_settings')
      .upsert(
        {
          id: GLOBAL_POLICY_ROW_ID,
          require_email_verification: settings.requireEmailVerification,
          require_mobile_verification: settings.requireMobileVerification,
          updated_at: settings.updatedAt,
          updated_by: settings.updatedBy,
        },
        { onConflict: 'id' }
      );

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        supabaseTableAvailable = false;
      }
      return false;
    }

    supabaseTableAvailable = true;
    return true;
  } catch {
    return false;
  }
}

export function getVerificationPolicy(): VerificationPolicySettings {
  refreshFromDiskIfChanged();
  return { ...policyState };
}

export async function getVerificationPolicyAsync(forceFresh = false): Promise<VerificationPolicySettings> {
  const admin = getServerSupabaseAdmin();
  if (admin && (forceFresh || Date.now() - lastSupabaseFetchMs > SUPABASE_CACHE_TTL_MS)) {
    const remote = await readPolicyFromSupabase();
    if (remote) {
      policyState = remote;
      return { ...policyState };
    }
  }
  refreshFromDiskIfChanged();
  return { ...policyState };
}

export function updateVerificationPolicy(
  patch: {
    requireEmailVerification?: boolean;
    requireMobileVerification?: boolean;
  },
  updatedBy: string
): VerificationPolicySettings {
  const next: VerificationPolicySettings = {
    requireEmailVerification:
      typeof patch.requireEmailVerification === 'boolean'
        ? patch.requireEmailVerification
        : policyState.requireEmailVerification,
    requireMobileVerification:
      typeof patch.requireMobileVerification === 'boolean'
        ? patch.requireMobileVerification
        : policyState.requireMobileVerification,
    updatedAt: new Date().toISOString(),
    updatedBy: String(updatedBy || 'Super Admin').trim().slice(0, 100) || 'Super Admin',
    persistenceMode: defaultPersistenceMode(),
  };
  policyState = next;
  const savedToDisk = persistPolicyToDisk();
  policyState.persistenceMode = savedToDisk ? 'disk' : 'ephemeral';
  return { ...policyState };
}

export async function updateVerificationPolicyAsync(
  patch: {
    requireEmailVerification?: boolean;
    requireMobileVerification?: boolean;
  },
  updatedBy: string
): Promise<VerificationPolicySettings> {
  const current = await getVerificationPolicyAsync(true);
  const next: VerificationPolicySettings = {
    requireEmailVerification:
      typeof patch.requireEmailVerification === 'boolean'
        ? patch.requireEmailVerification
        : current.requireEmailVerification,
    requireMobileVerification:
      typeof patch.requireMobileVerification === 'boolean'
        ? patch.requireMobileVerification
        : current.requireMobileVerification,
    updatedAt: new Date().toISOString(),
    updatedBy: String(updatedBy || 'Super Admin').trim().slice(0, 100) || 'Super Admin',
    persistenceMode: defaultPersistenceMode(),
  };

  policyState = next;
  const savedToSupabase = await writePolicyToSupabase(next);
  const savedToDisk = persistPolicyToDisk();

  if (savedToSupabase) {
    policyState.persistenceMode = 'supabase';
    lastSupabaseFetchMs = Date.now();
  } else if (savedToDisk) {
    policyState.persistenceMode = 'disk';
  } else {
    policyState.persistenceMode = 'ephemeral';
  }

  return { ...policyState };
}

export const verificationPolicyService = {
  getVerificationPolicy,
  getVerificationPolicyAsync,
  updateVerificationPolicy,
  updateVerificationPolicyAsync,
};
