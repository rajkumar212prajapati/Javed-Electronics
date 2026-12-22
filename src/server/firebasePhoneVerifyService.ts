import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { App as FirebaseAdminApp } from 'firebase-admin/app';

export type FirebasePhonePurpose =
  | 'customer_login'
  | 'customer_registration'
  | 'employee_registration'
  | 'operational_login';

export interface FirebasePhoneVerificationProofPayload {
  v: 1;
  jti: string;
  firebaseUid: string;
  phoneNumberE164: string;
  mobile10: string;
  purpose: FirebasePhonePurpose;
  iat: number;
  exp: number;
}

const FALLBACK_PROOF_SECRET = crypto.randomBytes(32).toString('hex');

function getProofSigningSecret(): string {
  return (
    process.env.FIREBASE_PHONE_PROOF_SECRET ||
    process.env.ADMIN_AUTH_SECRET ||
    FALLBACK_PROOF_SECRET
  );
}

let cachedProjectId: string | null = null;

export function getConfiguredFirebaseProjectId(): string {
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
  const existing = getApps().find((a) => a.name === 'jemart-firebase-phone-admin');
  if (existing) return existing;
  if (getApps().length > 0) return getApp();
  const projectId = getConfiguredFirebaseProjectId();
  if (!projectId) {
    throw new Error('Firebase projectId is not configured.');
  }
  return initializeApp({ projectId }, 'jemart-firebase-phone-admin');
}

/**
 * Normalizes an Indian 10-digit or E.164 phone string into canonical E.164.
 * Defaults 10-digit numbers starting with 6-9 (or any bare 10 digits) to +91.
 */
export function normalizeToE164(rawPhone: string, defaultCountryCode = '+91'): string {
  const trimmed = String(rawPhone || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('+')) {
    const digits = trimmed.replace(/\D/g, '');
    return digits ? `+${digits}` : '';
  }
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) {
    return `${defaultCountryCode}${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return `${defaultCountryCode}${digits.slice(1)}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+${digits}`;
  }
  return `+${digits}`;
}

export function extractIndian10Digits(rawPhone: string): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.length === 10) return digits;
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(-10);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function phoneNumbersMatch(submittedPhone: string, verifiedE164Phone: string): boolean {
  const verifiedClean = normalizeToE164(verifiedE164Phone);
  if (!verifiedClean) return false;

  const trimmedSubmitted = String(submittedPhone || '').trim();
  if (!trimmedSubmitted) return true; // If client didn't pass expected phone, accept verified token phone

  const submittedClean = normalizeToE164(trimmedSubmitted);
  if (submittedClean && verifiedClean === submittedClean) {
    return true;
  }

  // Fallback for bare 10-digit Indian mobile compared to +91XXXXXXXXXX
  if (!trimmedSubmitted.startsWith('+')) {
    const sub10 = extractIndian10Digits(trimmedSubmitted);
    const ver10 = extractIndian10Digits(verifiedClean);
    if (sub10.length === 10 && ver10.length === 10 && verifiedClean.startsWith('+91')) {
      return sub10 === ver10;
    }
  }
  return false;
}

export function issuePhoneVerificationProofToken(params: {
  firebaseUid: string;
  phoneNumberE164: string;
  purpose: FirebasePhonePurpose;
  ttlMs?: number;
}): { token: string; expiresAt: string; payload: FirebasePhoneVerificationProofPayload } {
  const now = Date.now();
  const ttl = Math.max(60_000, Math.min(30 * 60_000, params.ttlMs ?? 15 * 60_000));
  const payload: FirebasePhoneVerificationProofPayload = {
    v: 1,
    jti: crypto.randomBytes(12).toString('hex'),
    firebaseUid: params.firebaseUid,
    phoneNumberE164: params.phoneNumberE164,
    mobile10: extractIndian10Digits(params.phoneNumberE164),
    purpose: params.purpose,
    iat: now,
    exp: now + ttl,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getProofSigningSecret())
    .update(encoded)
    .digest('base64url');
  return {
    token: `${encoded}.${sig}`,
    expiresAt: new Date(payload.exp).toISOString(),
    payload,
  };
}

export function verifyPhoneVerificationProofToken(
  token: string,
  expectedPhone?: string,
  allowedPurposes?: FirebasePhonePurpose[]
):
  | { ok: true; payload: FirebasePhoneVerificationProofPayload }
  | { ok: false; error: string } {
  const parts = String(token || '').trim().split('.');
  if (parts.length !== 2) {
    return { ok: false, error: 'Malformed mobile verification proof token.' };
  }
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getProofSigningSecret())
    .update(encoded)
    .digest('base64url');

  const sigBufA = Buffer.from(providedSig, 'utf8');
  const sigBufB = Buffer.from(expectedSig, 'utf8');
  if (sigBufA.length !== sigBufB.length || !crypto.timingSafeEqual(sigBufA, sigBufB)) {
    return { ok: false, error: 'Invalid mobile verification proof signature.' };
  }

  let payload: FirebasePhoneVerificationProofPayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return { ok: false, error: 'Invalid mobile verification proof payload.' };
  }

  if (!payload || payload.v !== 1 || !payload.phoneNumberE164 || !payload.firebaseUid) {
    return { ok: false, error: 'Incomplete mobile verification proof.' };
  }
  if (Date.now() > Number(payload.exp || 0)) {
    return { ok: false, error: 'Mobile verification proof has expired. Please verify your mobile number again.' };
  }
  if (allowedPurposes && allowedPurposes.length > 0 && !allowedPurposes.includes(payload.purpose)) {
    return { ok: false, error: 'Mobile verification proof purpose mismatch.' };
  }
  if (expectedPhone && !phoneNumbersMatch(expectedPhone, payload.phoneNumberE164)) {
    return { ok: false, error: 'Verified Firebase mobile number does not match the submitted mobile number.' };
  }
  return { ok: true, payload };
}

export async function verifyFirebasePhoneIdToken(params: {
  idToken: string;
  expectedMobileNumber?: string;
  purpose: FirebasePhonePurpose;
}): Promise<
  | {
      ok: true;
      firebaseUid: string;
      phoneNumberE164: string;
      mobile10: string;
      phoneVerificationProofToken: string;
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
    // Standard verifyIdToken(idToken) works across all Firebase project tiers without extra IAM roles
    const decoded = await getAuth(adminApp).verifyIdToken(idToken);
    const verifiedPhone = decoded.phone_number ? String(decoded.phone_number).trim() : '';
    if (!verifiedPhone) {
      return {
        ok: false,
        status: 403,
        error: 'The provided Firebase token does not contain a verified phone number.',
      };
    }

    if (
      params.expectedMobileNumber &&
      !phoneNumbersMatch(params.expectedMobileNumber, verifiedPhone)
    ) {
      return {
        ok: false,
        status: 403,
        error: 'Verified Firebase mobile number does not match the mobile number entered in the form.',
      };
    }

    const proof = issuePhoneVerificationProofToken({
      firebaseUid: decoded.uid,
      phoneNumberE164: verifiedPhone,
      purpose: params.purpose,
    });

    return {
      ok: true,
      firebaseUid: decoded.uid,
      phoneNumberE164: verifiedPhone,
      mobile10: proof.payload.mobile10,
      phoneVerificationProofToken: proof.token,
      expiresAt: proof.expiresAt,
    };
  } catch (err: any) {
    const msg = String(err?.message || 'Unable to verify Firebase phone authentication token.');
    return {
      ok: false,
      status: 401,
      error: `Firebase phone verification failed: ${msg}`,
    };
  }
}
