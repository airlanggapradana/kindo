import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

function initOfflineCapableFirestore(): Firestore {
  const dbId = firebaseConfig.firestoreDatabaseId;
  if (typeof window !== 'undefined' && typeof indexedDB !== 'undefined') {
    try {
      return initializeFirestore(
        app,
        {
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        },
        dbId,
      );
    } catch {
      // Fallback when already initialized or IndexedDB is restricted (e.g. private window)
    }
  }
  return getFirestore(app, dbId);
}

export const db = initOfflineCapableFirestore();
export const storage = getStorage(app);
