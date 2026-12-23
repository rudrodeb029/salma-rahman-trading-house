import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getFirestore, type Firestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyCq_Gwm8cXxoCkjIRz7qweHyrRK7zXYTxo',
  authDomain: 'srtradinghouse-1fa1d.firebaseapp.com',
  projectId: 'srtradinghouse-1fa1d',
  storageBucket: 'srtradinghouse-1fa1d.firebasestorage.app',
  messagingSenderId: '890993762792',
  appId: '1:890993762792:web:86bb914d0128c99648845d',
};

let cachedApp: FirebaseApp | null = null;
let cachedDb: Firestore | null = null;

/**
 * Returns the browser Firestore instance, or null during SSR/prerender and tests.
 */
export function getFirebaseDb(): Firestore | null {
  if (typeof window === 'undefined') return null;
  if (import.meta.env.MODE === 'test') return null;

  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  if (!cachedDb) {
    cachedDb = getFirestore(cachedApp);
  }
  return cachedDb;
}
