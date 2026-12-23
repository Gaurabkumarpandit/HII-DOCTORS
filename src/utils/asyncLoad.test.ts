import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDeduplicatedLoader,
  createSectionState,
  isCacheFresh,
  isCurrentRequestSeq,
  RequestTimeoutError,
  withTimeout,
} from './asyncLoad';

test('withTimeout resolves when promise finishes within deadline', async () => {
  const result = await withTimeout(Promise.resolve('ok'), 200, 'Test');
  assert.equal(result, 'ok');
});

test('withTimeout rejects with RequestTimeoutError when promise hangs', async () => {
  const neverResolves = new Promise<string>(() => {});
  await assert.rejects(
    () => withTimeout(neverResolves, 30, 'Jobs fetch'),
    (err: unknown) => {
      assert.ok(err instanceof RequestTimeoutError);
      assert.match(err.message, /Jobs fetch timed out/);
      return true;
    }
  );
});

test('isCacheFresh checks TTL boundaries accurately', () => {
  assert.equal(isCacheFresh(null, 5000, 10000), false);
  assert.equal(isCacheFresh(6000, 5000, 10000), true);
  assert.equal(isCacheFresh(5000, 5000, 10000), false);
  assert.equal(isCacheFresh(12000, 5000, 10000), false);
});

test('createDeduplicatedLoader shares in-flight requests and caches fresh results', async () => {
  let calls = 0;
  let resolveFetch!: (val: string) => void;
  const loader = createDeduplicatedLoader(() => {
    calls += 1;
    return new Promise<string>((resolve) => {
      resolveFetch = resolve;
    });
  }, 60_000);

  const p1 = loader.load();
  const p2 = loader.load();
  assert.equal(calls, 1);

  resolveFetch('data-1');
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1, 'data-1');
  assert.equal(r2, 'data-1');

  const r3 = await loader.load();
  assert.equal(r3, 'data-1');
  assert.equal(calls, 1);

  loader.invalidate();
  const p4 = loader.load();
  assert.equal(calls, 2);
  resolveFetch('data-2');
  assert.equal(await p4, 'data-2');
});

test('createSectionState and isCurrentRequestSeq behave predictably', () => {
  const errState = createSectionState('error', 'Offline');
  assert.equal(errState.status, 'error');
  assert.equal(errState.error, 'Offline');
  assert.equal(isCurrentRequestSeq(3, 3), true);
  assert.equal(isCurrentRequestSeq(2, 3), false);
});
