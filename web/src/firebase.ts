import { initializeApp, type FirebaseApp } from 'firebase/app'
import { getAI, GoogleAIBackend, type AI } from 'firebase/ai'
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check'
import { getAuth, signInAnonymously } from 'firebase/auth'
import { getFirestore, type Firestore } from 'firebase/firestore'

// Read each variable directly: aliasing import.meta.env makes Vite inline every VITE_* value, debug token included.
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

let instance: { app: FirebaseApp; ai: AI; db: Firestore } | undefined

export function initFirebase() {
  if (instance) return instance
  const app = initializeApp(config)
  // Debug provider prints a token in the console; register it in Firebase. Never commit it.
  // Dev uses a pre-registered debug token from .env.local (gitignored), or prints a new one when unset.
  if (import.meta.env.DEV) (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = import.meta.env.VITE_APPCHECK_DEBUG_TOKEN || true
  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(import.meta.env.VITE_RECAPTCHA_KEY),
    isTokenAutoRefreshEnabled: true,
  })
  void signInAnonymously(getAuth(app)).catch((e) => console.warn('Anonymous sign-in failed', e))
  instance = { app, ai: getAI(app, { backend: new GoogleAIBackend() }), db: getFirestore(app) }
  return instance
}
