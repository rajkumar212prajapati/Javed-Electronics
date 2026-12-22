import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  linkWithCredential,
  sendEmailVerification,
  signInWithEmailAndPassword,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import { auth, firebaseProjectId } from '../firebase';

export type EmailVerificationPurpose =
  | 'customer_registration'
  | 'employee_registration'
  | 'email_login'
  | 'account_verification';

export interface VerifiedFirebaseEmailResult {
  firebaseUid: string;
  email: string;
  idToken: string;
  emailVerificationProofToken: string;
  expiresAt: string;
}

export function normalizeEmailForFirebase(rawEmail: string): {
  valid: boolean;
  email: string;
  error?: string;
} {
  const clean = String(rawEmail || '').trim().toLowerCase();
  if (!clean) {
    return { valid: false, email: '', error: 'Please enter an email address.' };
  }
  if (clean.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    return { valid: false, email: '', error: 'Please enter a valid email address.' };
  }
  return { valid: true, email: clean };
}

export function formatFirebaseEmailError(err: unknown): string {
  const code = (err as any)?.code ? String((err as any).code) : '';
  const message = err instanceof Error ? err.message : String(err || '');

  switch (code) {
    case 'auth/operation-not-allowed':
      return `Email/Password Sign-In is not enabled yet in Firebase Console for project "${firebaseProjectId}". Enable Authentication -> Sign-in method -> Email/Password, then retry.`;
    case 'auth/unauthorized-domain':
      return `Current domain "${typeof window !== 'undefined' ? window.location.hostname : ''}" is not in Firebase Authorized Domains. Add it in Firebase Console -> Authentication -> Settings -> Authorized domains.`;
    case 'auth/invalid-email':
      return 'Invalid email address format. Please check and try again.';
    case 'auth/email-already-in-use':
      return 'This email address is already registered with Firebase. Enter the password used for that email to resend or complete verification.';
    case 'auth/credential-already-in-use':
      return 'This email is already linked to another Firebase account. Enter its existing password to verify it.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Password does not match the existing Firebase account for this email. Enter the correct password to send a verification link.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/too-many-requests':
      return 'Too many verification requests. Please wait a minute and try again.';
    case 'auth/requires-recent-login':
      return 'Your verification session expired. Please re-verify your mobile number or enter a password (6+ chars) to verify your email.';
    case 'auth/network-request-failed':
      return 'Network request to Firebase failed. Check your internet connection and retry.';
    default:
      return code ? `${message} (${code})` : message || 'Email verification failed. Please try again.';
  }
}

export async function sendFirebaseVerificationEmail(params: {
  emailInput: string;
  passwordInput?: string;
}): Promise<{
  email: string;
  alreadyVerified: boolean;
  usedVerifyBeforeUpdate?: boolean;
}> {
  const normalized = normalizeEmailForFirebase(params.emailInput);
  if (!normalized.valid) {
    throw new Error(normalized.error || 'Invalid email address.');
  }
  const cleanEmail = normalized.email;
  const cleanPassword = String(params.passwordInput || '').trim();
  const actionUrl = typeof window !== 'undefined' ? window.location.origin : undefined;

  try {
    // Fast path: already signed in with the exact same verified email
    if (
      auth.currentUser &&
      auth.currentUser.email?.toLowerCase() === cleanEmail
    ) {
      await auth.currentUser.reload();
      if (auth.currentUser.emailVerified) {
        return { email: cleanEmail, alreadyVerified: true };
      }
      await sendEmailVerification(
        auth.currentUser,
        actionUrl ? { url: actionUrl, handleCodeInApp: false } : undefined
      );
      return { email: cleanEmail, alreadyVerified: false };
    }

    // If user is already signed in (e.g. via Firebase Phone Auth) and no password is provided yet
    if (auth.currentUser && !cleanPassword) {
      await verifyBeforeUpdateEmail(
        auth.currentUser,
        cleanEmail,
        actionUrl ? { url: actionUrl, handleCodeInApp: false } : undefined
      );
      return { email: cleanEmail, alreadyVerified: false, usedVerifyBeforeUpdate: true };
    }

    if (cleanPassword.length < 6) {
      throw new Error(
        'Enter a password (at least 6 characters) before sending the email verification link.'
      );
    }

    let user = auth.currentUser;

    // If currently signed in via phone-only without email, link email credential cleanly
    if (user && !user.email) {
      try {
        const cred = EmailAuthProvider.credential(cleanEmail, cleanPassword);
        const linked = await linkWithCredential(user, cred);
        user = linked.user;
      } catch (linkErr: any) {
        const code = String(linkErr?.code || '');
        if (code === 'auth/email-already-in-use' || code === 'auth/credential-already-in-use') {
          const signedIn = await signInWithEmailAndPassword(auth, cleanEmail, cleanPassword);
          user = signedIn.user;
        } else {
          throw linkErr;
        }
      }
    } else {
      try {
        const created = await createUserWithEmailAndPassword(auth, cleanEmail, cleanPassword);
        user = created.user;
      } catch (createErr: any) {
        if (String(createErr?.code || '') === 'auth/email-already-in-use') {
          const signedIn = await signInWithEmailAndPassword(auth, cleanEmail, cleanPassword);
          user = signedIn.user;
        } else {
          throw createErr;
        }
      }
    }

    await user.reload();
    if (user.emailVerified && user.email?.toLowerCase() === cleanEmail) {
      return { email: cleanEmail, alreadyVerified: true };
    }

    await sendEmailVerification(
      user,
      actionUrl ? { url: actionUrl, handleCodeInApp: false } : undefined
    );
    return { email: cleanEmail, alreadyVerified: false };
  } catch (err) {
    throw new Error(formatFirebaseEmailError(err));
  }
}

export async function confirmFirebaseEmailVerified(params: {
  expectedEmailInput: string;
  purpose: EmailVerificationPurpose;
}): Promise<VerifiedFirebaseEmailResult> {
  const normalized = normalizeEmailForFirebase(params.expectedEmailInput);
  if (!normalized.valid) {
    throw new Error(normalized.error || 'Invalid email address.');
  }

  const user = auth.currentUser;
  if (!user) {
    throw new Error(
      'No active email verification session found. Click "Send Verification Link" first.'
    );
  }

  try {
    await user.reload();
  } catch (err) {
    throw new Error(formatFirebaseEmailError(err));
  }

  if (!user.email || user.email.toLowerCase() !== normalized.email) {
    throw new Error(
      `Email "${normalized.email}" has not been confirmed yet. Open the verification link sent to your inbox and try again.`
    );
  }

  if (!user.emailVerified) {
    throw new Error(
      'Email is not verified yet. Please click the verification link in your email inbox (check Spam/Junk too), then click "I’ve Verified My Email" again.'
    );
  }

  // Force token refresh so email_verified: true is embedded in the ID token
  const idToken = await user.getIdToken(true);

  const res = await fetch('/api/auth/firebase-email/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    credentials: 'include',
    body: JSON.stringify({
      idToken,
      email: normalized.email,
      purpose: params.purpose,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || 'Server verification of Firebase email failed.');
  }

  return {
    firebaseUid: data.firebaseUid,
    email: data.email,
    idToken,
    emailVerificationProofToken: data.emailVerificationProofToken,
    expiresAt: data.expiresAt,
  };
}
