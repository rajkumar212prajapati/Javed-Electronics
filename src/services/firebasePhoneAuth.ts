import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  type ConfirmationResult,
} from 'firebase/auth';
import {
  auth,
  firebaseProjectId,
  syncPhoneVerificationToFirestore,
  type PhoneVerificationPurpose,
} from '../firebase';

export type { PhoneVerificationPurpose };

export type RecaptchaMode = 'invisible' | 'normal';

export interface VerifiedFirebasePhoneResult {
  firebaseUid: string;
  phoneNumberE164: string;
  mobile10: string;
  idToken: string;
  phoneVerificationProofToken: string;
  expiresAt: string;
}

export function normalizePhoneForFirebase(rawPhone: string): {
  valid: boolean;
  e164: string;
  mobile10: string;
  error?: string;
} {
  const trimmed = String(rawPhone || '').trim();
  if (!trimmed) {
    return { valid: false, e164: '', mobile10: '', error: 'Please enter a mobile number.' };
  }

  if (trimmed.startsWith('+')) {
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) {
      return {
        valid: false,
        e164: '',
        mobile10: '',
        error: 'Enter a valid international phone number with country code (e.g. +91 98390 12345).',
      };
    }
    const mobile10 = digits.length >= 10 ? digits.slice(-10) : digits;
    return { valid: true, e164: `+${digits}`, mobile10 };
  }

  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10) {
    return { valid: true, e164: `+91${digits}`, mobile10: digits };
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    const d10 = digits.slice(1);
    return { valid: true, e164: `+91${d10}`, mobile10: d10 };
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return { valid: true, e164: `+${digits}`, mobile10: digits.slice(-10) };
  }

  return {
    valid: false,
    e164: '',
    mobile10: '',
    error: 'Please enter a valid 10-digit mobile number (or include country code like +91).',
  };
}

export function formatFirebasePhoneError(err: unknown): string {
  const code = (err as any)?.code ? String((err as any).code) : '';
  const message = err instanceof Error ? err.message : String(err || '');
  const upperMsg = message.toUpperCase();

  if (code === 'auth/billing-not-enabled' || upperMsg.includes('BILLING_NOT_ENABLED')) {
    return `Firebase SMS requires Blaze (Pay-as-you-go) billing on project "${firebaseProjectId}", OR add this phone number under Firebase Console -> Authentication -> Sign-in method -> Phone -> "Phone numbers for testing".`;
  }

  switch (code) {
    case 'auth/operation-not-allowed':
      return `Phone Sign-In is not enabled yet in Firebase Console for project "${firebaseProjectId}". Enable Authentication -> Sign-in method -> Phone, then retry.`;
    case 'auth/unauthorized-domain':
      return `Current domain "${typeof window !== 'undefined' ? window.location.hostname : ''}" is not in Firebase Authorized Domains. Add it in Firebase Console -> Authentication -> Settings -> Authorized domains.`;
    case 'auth/invalid-phone-number':
      return 'Invalid phone number format. Use a 10-digit Indian mobile number or E.164 format (+91XXXXXXXXXX).';
    case 'auth/too-many-requests':
      return 'Too many OTP requests from this device/number. Please wait a minute and try again.';
    case 'auth/invalid-verification-code':
      return 'Incorrect 6-digit SMS OTP code. Please check the SMS and try again.';
    case 'auth/code-expired':
      return 'The SMS verification code has expired. Please request a new OTP.';
    case 'auth/captcha-check-failed':
    case 'auth/invalid-app-credential':
    case 'auth/missing-app-credential':
    case 'auth/missing-recaptcha-token':
    case 'auth/invalid-recaptcha-token':
      return `reCAPTCHA verification failed (${code}). Try switching to "Visible reCAPTCHA Checkbox" below, or open the app directly in a standalone browser tab instead of an embedded preview iframe.`;
    case 'auth/network-request-failed':
      return 'Network request to Firebase/Google reCAPTCHA failed or was blocked by an ad-blocker/browser extension. Disable trackers for google.com/gstatic.com and retry.';
    case 'auth/quota-exceeded':
      return 'Firebase SMS quota exceeded for this project. Try again later or use a Firebase test phone number.';
    default:
      if (message.toLowerCase().includes('recaptcha')) {
        return `reCAPTCHA could not complete (${code || 'widget-error'}: ${message}). Try switching to "Visible reCAPTCHA Checkbox" or opening the app directly in a new tab.`;
      }
      return code ? `${message} (${code})` : message || 'Mobile verification failed. Please try again.';
  }
}

export function clearRecaptchaVerifier(
  verifier: RecaptchaVerifier | null,
  containerId?: string
): void {
  if (verifier) {
    try {
      verifier.clear();
    } catch {
      // ignore DOM already cleared
    }
  }
  if (containerId && typeof document !== 'undefined') {
    const el = document.getElementById(containerId);
    if (el) {
      el.innerHTML = '';
    }
  }
}

export async function sendFirebaseMobileOtp(params: {
  phoneInput: string;
  recaptchaContainerId: string;
  recaptchaMode?: RecaptchaMode;
  existingVerifier?: RecaptchaVerifier | null;
}): Promise<{
  confirmationResult: ConfirmationResult;
  verifier: RecaptchaVerifier;
  e164: string;
  mobile10: string;
}> {
  const normalized = normalizePhoneForFirebase(params.phoneInput);
  if (!normalized.valid) {
    throw new Error(normalized.error || 'Invalid mobile number.');
  }

  const hostEl = document.getElementById(params.recaptchaContainerId);
  if (!hostEl) {
    throw new Error('Verification widget container is not mounted yet. Please try again.');
  }

  // Always clear prior verifier and mount on a brand-new empty child slot
  clearRecaptchaVerifier(params.existingVerifier || null, params.recaptchaContainerId);
  const freshSlot = document.createElement('div');
  hostEl.appendChild(freshSlot);

  const mode: RecaptchaMode = params.recaptchaMode || 'invisible';
  let widgetRejected: ((err: Error) => void) | null = null;
  const widgetErrorPromise = new Promise<never>((_, reject) => {
    widgetRejected = reject;
  });

  const verifier = new RecaptchaVerifier(auth, freshSlot, {
    size: mode,
    'error-callback': () => {
      if (widgetRejected) {
        widgetRejected(
          new Error(
            'reCAPTCHA widget failed to verify (likely blocked in embedded iframe or network). Switch to Visible reCAPTCHA or open app directly in a new tab.'
          )
        );
      }
    },
    'expired-callback': () => {
      if (widgetRejected) {
        widgetRejected(new Error('reCAPTCHA verification expired. Please retry sending OTP.'));
      }
    },
  });

  try {
    // Pre-render explicitly so reCAPTCHA v2 script & widget initialization errors surface cleanly
    await Promise.race([verifier.render(), widgetErrorPromise]);
    const confirmationResult = await Promise.race([
      signInWithPhoneNumber(auth, normalized.e164, verifier),
      widgetErrorPromise,
    ]);
    return {
      confirmationResult,
      verifier,
      e164: normalized.e164,
      mobile10: normalized.mobile10,
    };
  } catch (err) {
    clearRecaptchaVerifier(verifier, params.recaptchaContainerId);
    throw new Error(formatFirebasePhoneError(err));
  }
}

export async function confirmFirebaseMobileOtp(params: {
  confirmationResult: ConfirmationResult;
  otpCode: string;
  purpose: PhoneVerificationPurpose;
  expectedMobileInput?: string;
  displayName?: string;
  email?: string;
  role?: 'customer' | 'applicant';
}): Promise<VerifiedFirebasePhoneResult> {
  const cleanCode = String(params.otpCode || '').replace(/\D/g, '');
  if (cleanCode.length !== 6) {
    throw new Error('Please enter the 6-digit SMS OTP sent to your mobile number.');
  }

  let userCredential;
  try {
    userCredential = await params.confirmationResult.confirm(cleanCode);
  } catch (err) {
    throw new Error(formatFirebasePhoneError(err));
  }

  const idToken = await userCredential.user.getIdToken();

  // Verify token server-side with firebase-admin and obtain server-signed proof token
  const res = await fetch('/api/auth/firebase-phone/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    credentials: 'include',
    body: JSON.stringify({
      idToken,
      mobileNumber: params.expectedMobileInput || userCredential.user.phoneNumber,
      purpose: params.purpose,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Server verification of Firebase mobile OTP failed.');
  }

  // Sync verification receipt & user profile to Firestore (non-blocking if Firestore rules/network delay)
  await syncPhoneVerificationToFirestore({
    purpose: params.purpose,
    displayName: params.displayName,
    email: params.email,
    role: params.role,
  });

  return {
    firebaseUid: data.firebaseUid,
    phoneNumberE164: data.phoneNumberE164,
    mobile10: data.mobile10,
    idToken,
    phoneVerificationProofToken: data.phoneVerificationProofToken,
    expiresAt: data.expiresAt,
  };
}
