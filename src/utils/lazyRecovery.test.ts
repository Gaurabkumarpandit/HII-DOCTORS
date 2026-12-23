import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isChunkLoadError,
  resolveMessagesTabRecipient,
  retryDynamicImport,
  shouldAutoRedirectToOnboarding,
  shouldShowTargetDetailSkeleton,
} from './lazyRecovery';

test('retryDynamicImport resolves immediately when first attempt succeeds', async () => {
  let calls = 0;
  const result = await retryDynamicImport(
    async () => {
      calls += 1;
      return 'ok';
    },
    { retries: 2, delayMs: 0 }
  );
  assert.equal(result, 'ok');
  assert.equal(calls, 1);
});

test('retryDynamicImport recovers from transient import failure', async () => {
  let calls = 0;
  const result = await retryDynamicImport(
    async () => {
      calls += 1;
      if (calls === 1) throw new Error('Failed to fetch dynamically imported module');
      return { default: 42 };
    },
    { retries: 1, delayMs: 0 }
  );
  assert.deepEqual(result, { default: 42 });
  assert.equal(calls, 2);
});

test('retryDynamicImport rethrows after exhausting retries', async () => {
  let calls = 0;
  await assert.rejects(
    retryDynamicImport(
      async () => {
        calls += 1;
        throw new Error('offline');
      },
      { retries: 1, delayMs: 0 }
    ),
    /offline/
  );
  assert.equal(calls, 2);
});

test('isChunkLoadError detects dynamic import and chunk errors accurately', () => {
  assert.equal(
    isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://example.com/a.js')),
    true
  );
  assert.equal(isChunkLoadError(new Error('Loading chunk 12 failed')), true);
  assert.equal(isChunkLoadError(new Error('Importing a module script failed.')), true);
  assert.equal(isChunkLoadError(new Error('Permission denied')), false);
});

test('shouldAutoRedirectToOnboarding redirects incomplete/missing profile only once and skips static views', () => {
  assert.equal(
    shouldAutoRedirectToOnboarding({
      uid: 'u2',
      activeView: 'feed',
      alreadyRedirectedForUid: null,
      profileStatus: 'missing',
      onboardingCompleted: false,
    }),
    true
  );
  // Already redirected for this UID — must not hijack subsequent navigation to Network/Jobs
  assert.equal(
    shouldAutoRedirectToOnboarding({
      uid: 'u2',
      activeView: 'network',
      alreadyRedirectedForUid: 'u2',
      profileStatus: 'missing',
      onboardingCompleted: false,
    }),
    false
  );
  // Completed profile never redirects
  assert.equal(
    shouldAutoRedirectToOnboarding({
      uid: 'u1',
      activeView: 'jobs',
      alreadyRedirectedForUid: null,
      profileStatus: 'loaded',
      onboardingCompleted: true,
    }),
    false
  );
  // Static reading routes are never hijacked
  assert.equal(
    shouldAutoRedirectToOnboarding({
      uid: 'u2',
      activeView: 'blogs',
      alreadyRedirectedForUid: null,
      profileStatus: 'missing',
      onboardingCompleted: false,
    }),
    false
  );
  // Error state never redirects into onboarding
  assert.equal(
    shouldAutoRedirectToOnboarding({
      uid: 'u2',
      activeView: 'feed',
      alreadyRedirectedForUid: null,
      profileStatus: 'error',
      onboardingCompleted: false,
    }),
    false
  );
});

test('resolveMessagesTabRecipient clears stale recipient when entering Messages from another view', () => {
  assert.equal(
    resolveMessagesTabRecipient({ currentView: 'network', activeRecipientUid: 'peer_1' }),
    null
  );
  assert.equal(
    resolveMessagesTabRecipient({ currentView: 'feed', activeRecipientUid: 'peer_1' }),
    null
  );
  assert.equal(
    resolveMessagesTabRecipient({ currentView: 'messages', activeRecipientUid: 'peer_1' }),
    'peer_1'
  );
});

test('shouldShowTargetDetailSkeleton shows skeleton during idle/loading and hides on error or item', () => {
  assert.equal(
    shouldShowTargetDetailSkeleton({
      hasItem: false,
      isLoadingItem: false,
      sectionStatus: 'idle',
      hasError: false,
    }),
    true
  );
  assert.equal(
    shouldShowTargetDetailSkeleton({
      hasItem: false,
      isLoadingItem: true,
      sectionStatus: 'ready',
      hasError: false,
    }),
    true
  );
  assert.equal(
    shouldShowTargetDetailSkeleton({
      hasItem: false,
      isLoadingItem: false,
      sectionStatus: 'error',
      hasError: true,
    }),
    false
  );
  assert.equal(
    shouldShowTargetDetailSkeleton({
      hasItem: true,
      isLoadingItem: true,
      sectionStatus: 'loading',
      hasError: false,
    }),
    false
  );
});
