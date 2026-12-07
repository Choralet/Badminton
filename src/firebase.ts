import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

// Public web config: safe to commit. Access is controlled by firestore.rules.
// Analytics is intentionally not used.
const firebaseConfig = {
  apiKey: 'AIzaSyCQ_VRSayVn3Nc2oeWd6WGpdMQPF-ljD74',
  authDomain: 'shuttle-party.firebaseapp.com',
  projectId: 'shuttle-party',
  storageBucket: 'shuttle-party.firebasestorage.app',
  messagingSenderId: '683993677530',
  appId: '1:683993677530:web:b07fbb80c717df59632fe3',
};

const useEmulators = import.meta.env.VITE_EMULATORS === '1';

export const app = initializeApp(useEmulators ? { ...firebaseConfig, projectId: 'demo-shuttle' } : firebaseConfig);
export const auth = getAuth(app);
// Persistent cache: taps made offline survive a reload and sync when the connection returns.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
