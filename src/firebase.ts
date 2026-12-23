import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';
import productionFallbackConfig from '../firebase-applet-config.json';
import { initAppCheck } from './utils/appCheck';
import {
  formatFirebaseStartupSummary,
  resolveFirebaseConfig,
} from './utils/firebaseConfig';

const resolvedFirebase = resolveFirebaseConfig(
  {
    VITE_FIREBASE_API_KEY: import.meta.env.VITE_FIREBASE_API_KEY,
    VITE_FIREBASE_AUTH_DOMAIN: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    VITE_FIREBASE_PROJECT_ID: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    VITE_FIREBASE_STORAGE_BUCKET: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    VITE_FIREBASE_MESSAGING_SENDER_ID: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    VITE_FIREBASE_APP_ID: import.meta.env.VITE_FIREBASE_APP_ID,
    VITE_FIRESTORE_DATABASE_ID: import.meta.env.VITE_FIRESTORE_DATABASE_ID,
    VITE_APP_ENV: import.meta.env.VITE_APP_ENV,
    MODE: import.meta.env.MODE,
  },
  productionFallbackConfig
);

export const FIREBASE_RUNTIME_INFO = Object.freeze({
  environment: resolvedFirebase.environment,
  projectId: resolvedFirebase.config.projectId,
  databaseId: resolvedFirebase.config.firestoreDatabaseId,
  source: resolvedFirebase.source,
});

// Log active project & database ID only (never API keys or credentials).
console.info(formatFirebaseStartupSummary(resolvedFirebase));

const app = initializeApp(resolvedFirebase.config);
initAppCheck(app);
export const db = resolvedFirebase.isDefaultDatabase
  ? getFirestore(app)
  : getFirestore(app, resolvedFirebase.config.firestoreDatabaseId);
export const auth = getAuth(app);
export const functions = getFunctions(
  app,
  import.meta.env.VITE_FIREBASE_FUNCTIONS_REGION?.trim() || 'us-central1'
);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
  authInfo?: {
    userId?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const message = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: message,
    operationType,
    path,
  };
  if (import.meta.env.DEV && auth.currentUser) {
    errInfo.authInfo = {
      userId: auth.currentUser.uid,
      emailVerified: auth.currentUser.emailVerified,
      isAnonymous: auth.currentUser.isAnonymous,
    };
  }
  const serialized = JSON.stringify(errInfo);
  if (import.meta.env.DEV) {
    console.error('Firestore Error:', serialized);
  }
  throw new Error(serialized);
}

/**
 * Converts serialized Firestore errors and runtime errors into clean,
 * non-technical messages safe to display in the UI.
 */
export function formatUserErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.'
): string {
  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  if (!raw) return fallback;

  let detail = raw;
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        detail = parsed.error;
      } else {
        return fallback;
      }
    } catch {
      return fallback;
    }
  }

  const lower = detail.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return 'You do not have permission to perform this action right now.';
  }
  if (lower.includes('unauthenticated')) {
    return 'Please sign in to continue.';
  }
  if (lower.includes('the client is offline') || lower.includes('network')) {
    return 'Network error. Please check your connection and try again.';
  }
  if (lower.includes('not-found') || lower.includes('no document to update')) {
    return 'This record could not be found. Please refresh and try again.';
  }
  if (lower.includes('resource-exhausted')) {
    return 'Service is temporarily busy. Please wait a moment and try again.';
  }
  if (lower.includes('failed-precondition') || lower.includes('requires an index')) {
    return 'This view is temporarily unavailable while data indexes update.';
  }
  if (lower.includes('aborted') || lower.includes('contention')) {
    return 'Please try that action again.';
  }

  if (detail.length <= 140 && !detail.includes('FirebaseError') && !detail.includes('authInfo')) {
    return detail;
  }
  return fallback;
}

export async function testConnection(): Promise<void> {
  if (!import.meta.env.DEV) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
