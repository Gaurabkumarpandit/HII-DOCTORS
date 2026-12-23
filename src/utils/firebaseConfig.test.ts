import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatFirebaseStartupSummary,
  isDefaultFirestoreDatabase,
  PRODUCTION_DATABASE_ID,
  PRODUCTION_PROJECT_ID,
  resolveFirebaseConfig,
  STAGING_DATABASE_ID,
  STAGING_PROJECT_ID,
  type FirebaseEnvInput,
  type FirebaseWebConfig,
} from './firebaseConfig';

const MOCK_PROD_FALLBACK: FirebaseWebConfig = {
  apiKey: 'fake-prod-api-key-123',
  authDomain: `${PRODUCTION_PROJECT_ID}.firebaseapp.com`,
  projectId: PRODUCTION_PROJECT_ID,
  storageBucket: `${PRODUCTION_PROJECT_ID}.firebasestorage.app`,
  messagingSenderId: '111111111111',
  appId: '1:111111111111:web:prod000000',
  firestoreDatabaseId: PRODUCTION_DATABASE_ID,
};

const MOCK_STAGING_ENV: FirebaseEnvInput = {
  VITE_FIREBASE_API_KEY: 'fake-staging-api-key-456',
  VITE_FIREBASE_AUTH_DOMAIN: `${STAGING_PROJECT_ID}.firebaseapp.com`,
  VITE_FIREBASE_PROJECT_ID: STAGING_PROJECT_ID,
  VITE_FIREBASE_STORAGE_BUCKET: `${STAGING_PROJECT_ID}.firebasestorage.app`,
  VITE_FIREBASE_MESSAGING_SENDER_ID: '222222222222',
  VITE_FIREBASE_APP_ID: '1:222222222222:web:staging000',
  VITE_FIRESTORE_DATABASE_ID: STAGING_DATABASE_ID,
};

const MOCK_PROD_ENV: FirebaseEnvInput = {
  VITE_FIREBASE_API_KEY: 'fake-prod-override-key',
  VITE_FIREBASE_AUTH_DOMAIN: `${PRODUCTION_PROJECT_ID}.firebaseapp.com`,
  VITE_FIREBASE_PROJECT_ID: PRODUCTION_PROJECT_ID,
  VITE_FIREBASE_STORAGE_BUCKET: `${PRODUCTION_PROJECT_ID}.firebasestorage.app`,
  VITE_FIREBASE_MESSAGING_SENDER_ID: '111111111111',
  VITE_FIREBASE_APP_ID: '1:111111111111:web:prod000000',
  VITE_FIRESTORE_DATABASE_ID: PRODUCTION_DATABASE_ID,
};

test('defaults to production fallback exactly when no core Firebase env vars are set', () => {
  const resolved = resolveFirebaseConfig({ MODE: 'production' }, MOCK_PROD_FALLBACK);
  assert.equal(resolved.environment, 'production');
  assert.equal(resolved.source, 'production-default');
  assert.equal(resolved.isDefaultDatabase, false);
  assert.equal(resolved.config.projectId, PRODUCTION_PROJECT_ID);
  assert.equal(resolved.config.firestoreDatabaseId, PRODUCTION_DATABASE_ID);
  assert.equal(resolved.config.authDomain, `${PRODUCTION_PROJECT_ID}.firebaseapp.com`);
});

test('resolves explicit production env vars to charged-weaver-66t0w and named DB', () => {
  const resolved = resolveFirebaseConfig(
    { ...MOCK_PROD_ENV, VITE_APP_ENV: 'production', MODE: 'production' },
    MOCK_PROD_FALLBACK
  );
  assert.equal(resolved.environment, 'production');
  assert.equal(resolved.source, 'env');
  assert.equal(resolved.isDefaultDatabase, false);
  assert.equal(resolved.config.projectId, PRODUCTION_PROJECT_ID);
  assert.equal(resolved.config.firestoreDatabaseId, PRODUCTION_DATABASE_ID);
});

test('resolves staging env vars to hiidoctors-staging and (default) database explicitly', () => {
  const resolved = resolveFirebaseConfig(
    { ...MOCK_STAGING_ENV, VITE_APP_ENV: 'staging', MODE: 'staging' },
    MOCK_PROD_FALLBACK
  );
  assert.equal(resolved.environment, 'staging');
  assert.equal(resolved.source, 'env');
  assert.equal(resolved.isDefaultDatabase, true);
  assert.equal(resolved.config.projectId, STAGING_PROJECT_ID);
  assert.equal(resolved.config.firestoreDatabaseId, '(default)');
  assert.equal(isDefaultFirestoreDatabase(resolved.config.firestoreDatabaseId), true);
});

test('fails safely when staging mode is declared with missing env vars (never falls back to production)', () => {
  assert.throws(
    () => resolveFirebaseConfig({ VITE_APP_ENV: 'staging' }, MOCK_PROD_FALLBACK),
    /Staging mode requires explicit Firebase environment variables/
  );
  assert.throws(
    () => resolveFirebaseConfig({ MODE: 'staging' }, MOCK_PROD_FALLBACK),
    /Staging mode requires explicit Firebase environment variables/
  );
});

test('fails safely when only partial Firebase env vars are provided', () => {
  assert.throws(
    () =>
      resolveFirebaseConfig(
        {
          VITE_FIREBASE_PROJECT_ID: STAGING_PROJECT_ID,
          VITE_FIRESTORE_DATABASE_ID: STAGING_DATABASE_ID,
        },
        MOCK_PROD_FALLBACK
      ),
    /Incomplete Firebase environment configuration/
  );
});

test('blocks staging project paired with production database', () => {
  assert.throws(
    () =>
      resolveFirebaseConfig(
        {
          ...MOCK_STAGING_ENV,
          VITE_FIRESTORE_DATABASE_ID: PRODUCTION_DATABASE_ID,
        },
        MOCK_PROD_FALLBACK
      ),
    /cannot use production database/
  );
});

test('blocks production project paired with (default) database', () => {
  assert.throws(
    () =>
      resolveFirebaseConfig(
        {
          ...MOCK_PROD_ENV,
          VITE_FIRESTORE_DATABASE_ID: '(default)',
        },
        MOCK_PROD_FALLBACK
      ),
    /cannot use "\(default\)" database/
  );
});

test('blocks staging mode pointing at production project ID', () => {
  assert.throws(
    () =>
      resolveFirebaseConfig(
        {
          ...MOCK_PROD_ENV,
          VITE_APP_ENV: 'staging',
          MODE: 'staging',
        },
        MOCK_PROD_FALLBACK
      ),
    /Refusing to connect a staging environment to production project/
  );
});

test('blocks cross-project authDomain and storageBucket mismatches', () => {
  assert.throws(
    () =>
      resolveFirebaseConfig(
        {
          ...MOCK_STAGING_ENV,
          VITE_FIREBASE_AUTH_DOMAIN: `${PRODUCTION_PROJECT_ID}.firebaseapp.com`,
        },
        MOCK_PROD_FALLBACK
      ),
    /cannot use production authDomain/
  );

  assert.throws(
    () =>
      resolveFirebaseConfig(
        {
          ...MOCK_PROD_ENV,
          VITE_FIREBASE_STORAGE_BUCKET: `${STAGING_PROJECT_ID}.firebasestorage.app`,
        },
        MOCK_PROD_FALLBACK
      ),
    /cannot use staging storageBucket/
  );
});

test('startup summary reports projectId and databaseId without leaking API keys or app IDs', () => {
  const resolved = resolveFirebaseConfig(MOCK_STAGING_ENV, MOCK_PROD_FALLBACK);
  const summary = formatFirebaseStartupSummary(resolved);
  assert.equal(
    summary,
    '[Firebase] env=staging projectId=hiidoctors-staging databaseId=(default) source=env'
  );
  assert.ok(!summary.includes('fake-staging-api-key-456'));
  assert.ok(!summary.includes('staging000'));
  assert.ok(!summary.includes('222222222222'));
});
