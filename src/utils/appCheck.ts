import type { FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider, type AppCheck } from 'firebase/app-check';

declare global {
  interface Window {
    FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string;
  }
}

let appCheckInstance: AppCheck | null = null;

/**
 * Optionally initializes Firebase App Check with reCAPTCHA v3 when
 * VITE_FIREBASE_APPCHECK_SITE_KEY is configured. Remains a safe no-op
 * until App Check is enabled and monitored in Firebase Console.
 */
export function initAppCheck(app: FirebaseApp): AppCheck | null {
  if (appCheckInstance || typeof window === 'undefined') {
    return appCheckInstance;
  }

  const siteKey = import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY?.trim();
  if (!siteKey) {
    return null;
  }

  if (import.meta.env.DEV) {
    const debugToken = import.meta.env.VITE_FIREBASE_APPCHECK_DEBUG_TOKEN?.trim();
    if (debugToken) {
      window.FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken === 'true' ? true : debugToken;
    }
  }

  try {
    appCheckInstance = initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(siteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (error) {
    if (import.meta.env.DEV) {
      console.warn('App Check initialization skipped:', error);
    }
    return null;
  }

  return appCheckInstance;
}
