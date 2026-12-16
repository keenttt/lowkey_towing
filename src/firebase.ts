import { initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import appletConfig from '../firebase-applet-config.json';

// ============================================================================
// KONFIGURASI FIREBASE PROJECT (Firebase Web SDK v10+ Modular)
// Ganti nilai di bawah ini dengan objek firebaseConfig dari Firebase Console
// milik Anda apabila men-deploy di luar lingkungan AI Studio.
// ============================================================================
export const firebaseConfig: FirebaseOptions & { firestoreDatabaseId?: string } = {
  apiKey: appletConfig.apiKey,
  authDomain: appletConfig.authDomain,
  projectId: appletConfig.projectId,
  storageBucket: appletConfig.storageBucket,
  messagingSenderId: appletConfig.messagingSenderId,
  appId: appletConfig.appId,
  firestoreDatabaseId: appletConfig.firestoreDatabaseId,
};

const app = initializeApp(firebaseConfig);

export const db = firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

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
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export interface GoogleSignInResult {
  user: User | null;
  errorMessage: string | null;
}

export async function signInWithGooglePopup(): Promise<GoogleSignInResult> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return { user: result.user, errorMessage: null };
  } catch (error: unknown) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code: unknown }).code)
        : '';

    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return {
        user: null,
        errorMessage: 'Login Google dibatalkan karena pop-up ditutup sebelum selesai.',
      };
    }
    if (code === 'auth/popup-blocked') {
      return {
        user: null,
        errorMessage: 'Pop-up login diblokir oleh browser. Izinkan pop-up untuk melanjutkan.',
      };
    }
    if (code === 'auth/network-request-failed') {
      return {
        user: null,
        errorMessage: 'Koneksi internet terganggu saat mencoba masuk dengan Google.',
      };
    }
    if (code === 'auth/unauthorized-domain') {
      return {
        user: null,
        errorMessage:
          'Domain aplikasi ini belum terdaftar di Authorized Domains Firebase Authentication.',
      };
    }
    return {
      user: null,
      errorMessage: 'Gagal masuk dengan akun Google. Silakan coba beberapa saat lagi.',
    };
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}
