import fs from 'fs';
import path from 'path';
import { getRuntimeDataDir } from './runtimePaths.ts';

export interface VerificationPolicySettings {
  requireEmailVerification: boolean;
  requireMobileVerification: boolean;
  updatedAt: string;
  updatedBy: string;
}

const DATA_DIR = getRuntimeDataDir();
const POLICY_FILE = path.resolve(DATA_DIR, 'verification-policy.json');

function createDefaultPolicy(): VerificationPolicySettings {
  return {
    requireEmailVerification: true,
    requireMobileVerification: true,
    updatedAt: new Date().toISOString(),
    updatedBy: 'system_default',
  };
}

function loadPolicyFromDisk(): VerificationPolicySettings {
  try {
    if (
      POLICY_FILE.startsWith(DATA_DIR + path.sep) &&
      fs.existsSync(POLICY_FILE)
    ) {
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
      };
    }
  } catch {
    // Fall back to secure fail-closed defaults
  }
  return createDefaultPolicy();
}

let policyState: VerificationPolicySettings = loadPolicyFromDisk();

function persistPolicy(): void {
  try {
    if (POLICY_FILE.startsWith(DATA_DIR + path.sep)) {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(POLICY_FILE, JSON.stringify(policyState, null, 2), 'utf-8');
    }
  } catch {
    // Ignore read-only filesystem (e.g. serverless runtime)
  }
}

export function getVerificationPolicy(): VerificationPolicySettings {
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
  };
  policyState = next;
  persistPolicy();
  return { ...policyState };
}

export const verificationPolicyService = {
  getVerificationPolicy,
  updateVerificationPolicy,
};
