export const PRODUCTION_PROJECT_ID = 'charged-weaver-66t0w';
export const PRODUCTION_DATABASE_ID = 'ai-studio-e7505b78-be02-436b-9e9f-6b57d1322333';
export const STAGING_PROJECT_ID = 'hiidoctors-staging';
export const STAGING_DATABASE_ID = '(default)';
export const DEFAULT_DATABASE_ID = '(default)';

const VALID_DATABASE_ID_PATTERN = /^[a-zA-Z0-9_()\-]{1,128}$/;

export const REQUIRED_FIREBASE_ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
  'VITE_FIRESTORE_DATABASE_ID',
] as const;

export type RequiredFirebaseEnvKey = (typeof REQUIRED_FIREBASE_ENV_KEYS)[number];

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId: string;
  measurementId?: string;
}

export type FirebaseEnvInput = Partial<Record<RequiredFirebaseEnvKey, string | undefined>> & {
  VITE_APP_ENV?: string;
  MODE?: string;
};

export type FirebaseEnvironmentName = 'production' | 'staging' | 'custom';
export type FirebaseConfigSource = 'env' | 'production-default';

export interface ResolvedFirebaseRuntimeConfig {
  config: FirebaseWebConfig;
  environment: FirebaseEnvironmentName;
  source: FirebaseConfigSource;
  isDefaultDatabase: boolean;
}

function clean(value: string | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function isDefaultFirestoreDatabase(databaseId: string): boolean {
  return databaseId === DEFAULT_DATABASE_ID;
}

function detectEnvironment(
  projectId: string,
  declaredEnv: string
): FirebaseEnvironmentName {
  if (projectId === STAGING_PROJECT_ID) return 'staging';
  if (projectId === PRODUCTION_PROJECT_ID) return 'production';
  if (declaredEnv === 'staging') return 'staging';
  if (declaredEnv === 'production') return 'production';
  return 'custom';
}

function assertSafeProjectDatabasePair(config: FirebaseWebConfig, declaredEnv: string): void {
  const { projectId, firestoreDatabaseId, authDomain, storageBucket } = config;

  if (!VALID_DATABASE_ID_PATTERN.test(firestoreDatabaseId)) {
    throw new Error(
      `[Firebase Config Error] Invalid VITE_FIRESTORE_DATABASE_ID format for project "${projectId}".`
    );
  }

  if (declaredEnv === 'staging' && projectId === PRODUCTION_PROJECT_ID) {
    throw new Error(
      `[Firebase Config Error] Refusing to connect a staging environment to production project "${PRODUCTION_PROJECT_ID}".`
    );
  }

  if (projectId === STAGING_PROJECT_ID) {
    if (firestoreDatabaseId === PRODUCTION_DATABASE_ID) {
      throw new Error(
        `[Firebase Config Error] Misconfiguration: staging project "${STAGING_PROJECT_ID}" cannot use production database "${PRODUCTION_DATABASE_ID}". Expected "${STAGING_DATABASE_ID}".`
      );
    }
    if (firestoreDatabaseId !== STAGING_DATABASE_ID) {
      throw new Error(
        `[Firebase Config Error] Misconfiguration: staging project "${STAGING_PROJECT_ID}" must use database "${STAGING_DATABASE_ID}", got "${firestoreDatabaseId}".`
      );
    }
    if (authDomain.includes(PRODUCTION_PROJECT_ID)) {
      throw new Error(
        `[Firebase Config Error] Misconfiguration: staging project "${STAGING_PROJECT_ID}" cannot use production authDomain.`
      );
    }
    if (storageBucket.includes(PRODUCTION_PROJECT_ID)) {
      throw new Error(
        `[Firebase Config Error] Misconfiguration: staging project "${STAGING_PROJECT_ID}" cannot use production storageBucket.`
      );
    }
  }

  if (projectId === PRODUCTION_PROJECT_ID) {
    if (firestoreDatabaseId === DEFAULT_DATABASE_ID) {
      throw new Error(
        `[Firebase Config Error] Misconfiguration: production project "${PRODUCTION_PROJECT_ID}" cannot use "(default)" database. Expected "${PRODUCTION_DATABASE_ID}".`
      );
    }
    if (firestoreDatabaseId !== PRODUCTION_DATABASE_ID) {
      throw new Error(
        `[Firebase Config Error] Misconfiguration: production project "${PRODUCTION_PROJECT_ID}" must use database "${PRODUCTION_DATABASE_ID}", got "${firestoreDatabaseId}".`
      );
    }
    if (authDomain.includes(STAGING_PROJECT_ID)) {
      throw new Error(
        `[Firebase Config Error] Misconfiguration: production project "${PRODUCTION_PROJECT_ID}" cannot use staging authDomain.`
      );
    }
    if (storageBucket.includes(STAGING_PROJECT_ID)) {
      throw new Error(
        `[Firebase Config Error] Misconfiguration: production project "${PRODUCTION_PROJECT_ID}" cannot use staging storageBucket.`
      );
    }
  }
}

/**
 * Resolves and validates Firebase web + Firestore database configuration.
 *
 * Rules:
 * - Only the 7 core Firebase web/database env vars trigger env mode (so optional vars
 *   like VITE_FIREBASE_FUNCTIONS_REGION never break production default fallback).
 * - When ANY core env var is present, ALL 7 must be non-empty (prevents partial
 *   cross-environment mixing with production fallback defaults).
 * - When running in staging mode (VITE_APP_ENV="staging" or Vite MODE="staging"),
 *   missing core env vars fail loudly instead of silently connecting to production.
 * - Cross-project / cross-database pairings (e.g. staging + production DB or
 *   production + "(default)") are rejected unconditionally.
 */
export function resolveFirebaseConfig(
  env: FirebaseEnvInput,
  productionFallback: FirebaseWebConfig
): ResolvedFirebaseRuntimeConfig {
  const declaredAppEnv = clean(env.VITE_APP_ENV).toLowerCase();
  const mode = clean(env.MODE).toLowerCase();
  const isStagingDeclared = declaredAppEnv === 'staging' || mode === 'staging';

  const presentKeys = REQUIRED_FIREBASE_ENV_KEYS.filter((key) => clean(env[key]).length > 0);
  const missingKeys = REQUIRED_FIREBASE_ENV_KEYS.filter((key) => clean(env[key]).length === 0);

  if (presentKeys.length === 0) {
    if (isStagingDeclared) {
      throw new Error(
        `[Firebase Config Error] Staging mode requires explicit Firebase environment variables (${REQUIRED_FIREBASE_ENV_KEYS.join(', ')}). Refusing to fall back to production.`
      );
    }

    const fallbackConfig: FirebaseWebConfig = {
      apiKey: clean(productionFallback.apiKey),
      authDomain: clean(productionFallback.authDomain),
      projectId: clean(productionFallback.projectId),
      storageBucket: clean(productionFallback.storageBucket),
      messagingSenderId: clean(productionFallback.messagingSenderId),
      appId: clean(productionFallback.appId),
      firestoreDatabaseId: clean(productionFallback.firestoreDatabaseId),
      ...(clean(productionFallback.measurementId)
        ? { measurementId: clean(productionFallback.measurementId) }
        : {}),
    };

    const missingFallback = Object.entries({
      apiKey: fallbackConfig.apiKey,
      authDomain: fallbackConfig.authDomain,
      projectId: fallbackConfig.projectId,
      storageBucket: fallbackConfig.storageBucket,
      messagingSenderId: fallbackConfig.messagingSenderId,
      appId: fallbackConfig.appId,
      firestoreDatabaseId: fallbackConfig.firestoreDatabaseId,
    })
      .filter(([, val]) => val.length === 0)
      .map(([key]) => key);

    if (missingFallback.length > 0) {
      throw new Error(
        `[Firebase Config Error] Production fallback configuration is missing required fields: ${missingFallback.join(', ')}.`
      );
    }

    assertSafeProjectDatabasePair(fallbackConfig, declaredAppEnv);

    return {
      config: fallbackConfig,
      environment: detectEnvironment(fallbackConfig.projectId, declaredAppEnv),
      source: 'production-default',
      isDefaultDatabase: isDefaultFirestoreDatabase(fallbackConfig.firestoreDatabaseId),
    };
  }

  if (missingKeys.length > 0) {
    throw new Error(
      `[Firebase Config Error] Incomplete Firebase environment configuration. Missing: ${missingKeys.join(', ')}. Refusing to mix partial env vars with production defaults.`
    );
  }

  const envConfig: FirebaseWebConfig = {
    apiKey: clean(env.VITE_FIREBASE_API_KEY),
    authDomain: clean(env.VITE_FIREBASE_AUTH_DOMAIN),
    projectId: clean(env.VITE_FIREBASE_PROJECT_ID),
    storageBucket: clean(env.VITE_FIREBASE_STORAGE_BUCKET),
    messagingSenderId: clean(env.VITE_FIREBASE_MESSAGING_SENDER_ID),
    appId: clean(env.VITE_FIREBASE_APP_ID),
    firestoreDatabaseId: clean(env.VITE_FIRESTORE_DATABASE_ID),
  };

  assertSafeProjectDatabasePair(envConfig, isStagingDeclared ? 'staging' : declaredAppEnv);

  return {
    config: envConfig,
    environment: detectEnvironment(envConfig.projectId, isStagingDeclared ? 'staging' : declaredAppEnv),
    source: 'env',
    isDefaultDatabase: isDefaultFirestoreDatabase(envConfig.firestoreDatabaseId),
  };
}

/**
 * Formats a non-sensitive startup diagnostic line identifying the active
 * Firebase environment, project ID, and Firestore database ID.
 * Never includes API keys, app IDs, or sender IDs.
 */
export function formatFirebaseStartupSummary(resolved: ResolvedFirebaseRuntimeConfig): string {
  return `[Firebase] env=${resolved.environment} projectId=${resolved.config.projectId} databaseId=${resolved.config.firestoreDatabaseId} source=${resolved.source}`;
}
