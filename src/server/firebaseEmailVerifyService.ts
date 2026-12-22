import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { App as FirebaseAdminApp } from 'firebase-admin/app';

export type FirebaseEmailPurpose =
  | 'customer_registration'
  | 'employee_registration'
  | 'email_login'
  | 'account_verification';

export interface FirebaseEmailVerificationProofPayload {
  v: 1;
  jti: string;
  firebaseUid: string;
  email: string;
  purpose: FirebaseEmailPurpose;
  iat: number;
  exp: number;
}

const FALLBACK_EMAIL_PROOF_SECRET = crypto.randomBytes(32).toString('hex');

function getEmailProofSigningSecret(): string {
  return (
    process.env.FIREBASE_EMAIL_PROOF_SECRET ||
    process.env.FIREBASE_PHONE_PROOF_SECRET ||
    process.env.ADMIN_AUTH_SECRET ||
    FALLBACK_EMAIL_PROOF_SECRET
  );
}

let cachedProjectId: string | null = null;

function getConfiguredFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;
  if (process.env.FIREBASE_PROJECT_ID?.trim()) {
    cachedProjectId = process.env.FIREBASE_PROJECT_ID.trim();
    return cachedProjectId;
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
      if (parsed.projectId) {
        cachedProjectId = String(parsed.projectId).trim();
        return cachedProjectId;
      }
    }
  } catch (err) {
    console.warn('[FirebaseAdmin] Could not read firebase-applet-config.json:', err);
  }
  return '';
}

async function getFirebaseAdminApp(): Promise<FirebaseAdminApp> {
  const { initializeApp, getApps, getApp } = await import('firebase-admin/app');
  const existing = getApps().find((a) => a.name === 'jemart-firebase-email-admin');
  if (existing) return existing;
  if (getApps().length > 0) return getApp();
  const projectId = getConfiguredFirebaseProjectId();
  if (!projectId) {
    throw new Error('Firebase projectId is not configured.');
  }
  return initializeApp({ projectId }, 'jemart-firebase-email-admin');
}

export function normalizeEmail(rawEmail: string): string {
  return String(rawEmail || '').trim().toLowerCase();
}

export function isValidEmailFormat(rawEmail: string): boolean {
  const clean = normalizeEmail(rawEmail);
  return clean.length >= 5 && clean.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

export function issueEmailVerificationProofToken(params: {
  firebaseUid: string;
  email: string;
  purpose: FirebaseEmailPurpose;
  ttlMs?: number;
}): { token: string; expiresAt: string; payload: FirebaseEmailVerificationProofPayload } {
  const now = Date.now();
  const ttl = Math.max(60_000, Math.min(30 * 60_000, params.ttlMs ?? 15 * 60_000));
  const payload: FirebaseEmailVerificationProofPayload = {
    v: 1,
    jti: crypto.randomBytes(12).toString('hex'),
    firebaseUid: params.firebaseUid,
    email: normalizeEmail(params.email),
    purpose: params.purpose,
    iat: now,
    exp: now + ttl,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getEmailProofSigningSecret())
    .update(encoded)
    .digest('base64url');
  return {
    token: `${encoded}.${sig}`,
    expiresAt: new Date(payload.exp).toISOString(),
    payload,
  };
}

export function verifyEmailVerificationProofToken(
  token: string,
  expectedEmail?: string,
  allowedPurposes?: FirebaseEmailPurpose[]
):
  | { ok: true; payload: FirebaseEmailVerificationProofPayload }
  | { ok: false; error: string } {
  const parts = String(token || '').trim().split('.');
  if (parts.length !== 2) {
    return { ok: false, error: 'Malformed email verification proof token.' };
  }
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getEmailProofSigningSecret())
    .update(encoded)
    .digest('base64url');

  const sigBufA = Buffer.from(providedSig, 'utf8');
  const sigBufB = Buffer.from(expectedSig, 'utf8');
  if (sigBufA.length !== sigBufB.length || !crypto.timingSafeEqual(sigBufA, sigBufB)) {
    return { ok: false, error: 'Invalid email verification proof signature.' };
  }

  let payload: FirebaseEmailVerificationProofPayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return { ok: false, error: 'Invalid email verification proof payload.' };
  }

  if (!payload || payload.v !== 1 || !payload.email || !payload.firebaseUid) {
    return { ok: false, error: 'Incomplete email verification proof.' };
  }
  if (Date.now() > Number(payload.exp || 0)) {
    return {
      ok: false,
      error: 'Email verification proof has expired. Please verify your email address again.',
    };
  }
  if (allowedPurposes && allowedPurposes.length > 0 && !allowedPurposes.includes(payload.purpose)) {
    return { ok: false, error: 'Email verification proof purpose mismatch.' };
  }
  if (expectedEmail && normalizeEmail(expectedEmail) !== normalizeEmail(payload.email)) {
    return {
      ok: false,
      error: 'Verified Firebase email does not match the submitted email address.',
    };
  }
  return { ok: true, payload };
}

export async function verifyFirebaseEmailIdToken(params: {
  idToken: string;
  expectedEmail?: string;
  purpose: FirebaseEmailPurpose;
}): Promise<
  | {
      ok: true;
      firebaseUid: string;
      email: string;
      emailVerificationProofToken: string;
      expiresAt: string;
    }
  | { ok: false; status: number; error: string }
> {
  const idToken = String(params.idToken || '').trim();
  if (!idToken) {
    return { ok: false, status: 400, error: 'Firebase ID token is required.' };
  }

  try {
    const adminApp = await getFirebaseAdminApp();
    const { getAuth } = await import('firebase-admin/auth');
    const decoded = await getAuth(adminApp).verifyIdToken(idToken);
    const verifiedEmail = decoded.email ? normalizeEmail(String(decoded.email)) : '';
    if (!verifiedEmail) {
      return {
        ok: false,
        status: 403,
        error: 'The provided Firebase token does not contain an email address.',
      };
    }
    if (decoded.email_verified !== true) {
      return {
        ok: false,
        status: 403,
        error:
          'Your email address has not been verified yet. Open the verification link sent to your inbox, then click "I’ve Verified My Email".',
      };
    }

    if (
      params.expectedEmail &&
      normalizeEmail(params.expectedEmail) !== verifiedEmail
    ) {
      return {
        ok: false,
        status: 403,
        error: 'Verified Firebase email address does not match the email entered in the form.',
      };
    }

    const proof = issueEmailVerificationProofToken({
      firebaseUid: decoded.uid,
      email: verifiedEmail,
      purpose: params.purpose,
    });

    return {
      ok: true,
      firebaseUid: decoded.uid,
      email: verifiedEmail,
      emailVerificationProofToken: proof.token,
      expiresAt: proof.expiresAt,
    };
  } catch (err: any) {
    const msg = String(err?.message || 'Unable to verify Firebase email authentication token.');
    return {
      ok: false,
      status: 401,
      error: `Firebase email verification failed: ${msg}`,
    };
  }
}
