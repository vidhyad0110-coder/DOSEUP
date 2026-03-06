import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAuth, Auth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, Firestore, connectFirestoreEmulator } from 'firebase/firestore';

const useEmulator = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATOR === 'true';

const firebaseConfig = {
  apiKey: useEmulator ? 'demo-key' : process.env.NEXT_PUBLIC_FIREBASE_API_KEY!,
  authDomain: useEmulator ? 'demo-medguardian.firebaseapp.com' : process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN!,
  projectId: useEmulator ? 'demo-medguardian' : process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!,
  storageBucket: useEmulator ? 'demo-medguardian.appspot.com' : process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET!,
  messagingSenderId: useEmulator ? '000000000000' : process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID!,
  appId: useEmulator ? '1:000000000000:web:demo' : process.env.NEXT_PUBLIC_FIREBASE_APP_ID!,
};

// Prevent re-initialization on hot reload
const app: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const auth: Auth = getAuth(app);
export const db: Firestore = getFirestore(app);

// Connect to local emulators in development
if (useEmulator && process.env.NEXT_PUBLIC_DEMO_AUTH !== 'true' && typeof window !== 'undefined') {
  // Only connect once — guard against hot-reload double-connect
  const anyAuth = auth as unknown as { _canInitEmulator?: boolean };
  if (anyAuth._canInitEmulator !== false) {
    connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
  }
  const anyDb = db as unknown as { _settings?: { host?: string } };
  if (!anyDb._settings?.host?.includes('localhost')) {
    connectFirestoreEmulator(db, 'localhost', 8080);
  }
}

export default app;
