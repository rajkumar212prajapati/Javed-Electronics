import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, type Auth, type User } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    phoneNumber: string | null | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
  };
}

export const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth: Auth = getAuth(app);
export const db: Firestore = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const firebaseProjectId: string = firebaseConfig.projectId;
export const firebaseAuthDomain: string = firebaseConfig.authDomain;

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      phoneNumber: auth.currentUser?.phoneNumber,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export async function testConnection(): Promise<void> {
  if (connectionTested || typeof window === 'undefined') return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration (client appears offline).');
    }
    // Permission-denied on /test/connection is expected when rules default-deny unknown paths
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}

export function subscribeFirebaseAuthState(
  callback: (user: User | null) => void
): () => void {
  return onAuthStateChanged(auth, callback);
}

export type PhoneVerificationPurpose =
  | 'customer_login'
  | 'customer_registration'
  | 'employee_registration'
  | 'operational_login';

/**
 * Syncs verified Firebase Phone Auth receipt & profile document into Firestore
 * using the signed-in user's UID (strictly adhering to firestore.rules).
 */
export async function syncPhoneVerificationToFirestore(params: {
  purpose: PhoneVerificationPurpose;
  displayName?: string;
  email?: string;
  role?: 'customer' | 'applicant';
}): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.phoneNumber) return;

  const uid = currentUser.uid;
  const nowIso = new Date().toISOString();
  const verificationPath = `phoneVerifications/${uid}`;
  const userPath = `users/${uid}`;

  try {
    await setDoc(doc(db, 'phoneVerifications', uid), {
      uid,
      phoneNumber: currentUser.phoneNumber,
      purpose: params.purpose,
      verifiedAt: nowIso,
    });
  } catch (error) {
    // Log structured Firestore error cleanly without crashing non-blocking audit sync
    try {
      handleFirestoreError(error, OperationType.WRITE, verificationPath);
    } catch {
      // swallow so caller's main auth flow still completes via server token verification
    }
  }

  try {
    const existingSnap = await getDoc(doc(db, 'users', uid));
    if (!existingSnap.exists()) {
      await setDoc(doc(db, 'users', uid), {
        uid,
        displayName: (params.displayName || currentUser.displayName || 'JEmart User').slice(0, 120),
        phoneNumber: currentUser.phoneNumber,
        phoneVerified: true,
        ...(params.email ? { email: params.email.trim().toLowerCase().slice(0, 160) } : {}),
        role: params.role === 'applicant' ? 'applicant' : 'customer',
        authProvider: 'phone',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    } else {
      const existingData = existingSnap.data();
      await setDoc(
        doc(db, 'users', uid),
        {
          uid,
          displayName: (
            params.displayName ||
            existingData?.displayName ||
            currentUser.displayName ||
            'JEmart User'
          ).slice(0, 120),
          phoneNumber: currentUser.phoneNumber,
          phoneVerified: true,
          ...(params.email
            ? { email: params.email.trim().toLowerCase().slice(0, 160) }
            : existingData?.email
              ? { email: String(existingData.email) }
              : {}),
          role: existingData?.role || (params.role === 'applicant' ? 'applicant' : 'customer'),
          authProvider: 'phone',
          createdAt: existingData?.createdAt || nowIso,
          updatedAt: nowIso,
        },
        { merge: true }
      );
    }
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    } catch {
      // swallow
    }
  }
}
