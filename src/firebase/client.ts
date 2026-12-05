import { initializeApp } from 'firebase/app';
import { getAuth, type User } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const PRIMARY_ADMIN_EMAIL = 'azkasaluran@gmail.com';
export const ADMIN_AUTH_EMAIL = 'bracket-admin@turnamen12besar.local';
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const BRACKET_COLLECTION = 'brackets';
export const BRACKET_DOC_ID = 'main';
export const BRACKET_PATH = `${BRACKET_COLLECTION}/${BRACKET_DOC_ID}`;
export const CONFIG_COLLECTION = 'config';
export const ADMIN_LOCK_DOC_ID = 'adminLock';
export const ADMIN_LOCK_PATH = `${CONFIG_COLLECTION}/${ADMIN_LOCK_DOC_ID}`;
export const MATCH_STREAMS_COLLECTION = 'matchStreams';

export function isUserAuthorizedAdmin(user: User | null): boolean {
  if (!user) return false;
  const email = (user.email || '').toLowerCase();
  if (email === PRIMARY_ADMIN_EMAIL.toLowerCase() && user.emailVerified) {
    return true;
  }
  const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
  return hasPasswordProvider && email === ADMIN_AUTH_EMAIL;
}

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
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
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

export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testFirestoreConnection();
