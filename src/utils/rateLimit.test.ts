import assert from 'node:assert/strict';
import test from 'node:test';
import { createActionRateLimiter } from './rateLimit';

test('createActionRateLimiter allows actions up to maxActions within window', () => {
  const limiter = createActionRateLimiter();
  const rule = { maxActions: 3, windowMs: 10_000 };

  assert.equal(limiter.check('post:u1', rule, 1000).allowed, true);
  assert.equal(limiter.check('post:u1', rule, 2000).allowed, true);
  assert.equal(limiter.check('post:u1', rule, 3000).allowed, true);

  const blocked = limiter.check('post:u1', rule, 4000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterMs, 7000);
});

test('createActionRateLimiter isolates buckets per key and recovers after window', () => {
  const limiter = createActionRateLimiter();
  const rule = { maxActions: 1, windowMs: 5_000 };

  assert.equal(limiter.check('msg:u1', rule, 0).allowed, true);
  assert.equal(limiter.check('msg:u1', rule, 1000).allowed, false);
  assert.equal(limiter.check('msg:u2', rule, 1000).allowed, true);
  assert.equal(limiter.check('msg:u1', rule, 5001).allowed, true);
});
