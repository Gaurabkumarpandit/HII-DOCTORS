import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCollapsedPostPreview,
  MOBILE_BOTTOM_NAV_ITEMS,
  resolveActiveBottomTab,
  shouldCollapseLongPost,
  shouldShowMobileBottomNav,
} from './mobileNav';

test('MOBILE_BOTTOM_NAV_ITEMS defines exact 5 primary mobile tabs', () => {
  assert.deepEqual(
    MOBILE_BOTTOM_NAV_ITEMS.map((item) => item.label),
    ['Home', 'Network', 'Jobs', 'Messages', 'Profile']
  );
});

test('resolveActiveBottomTab maps routes accurately and returns null for secondary menu views', () => {
  assert.equal(resolveActiveBottomTab('feed'), 'feed');
  assert.equal(resolveActiveBottomTab('network'), 'network');
  assert.equal(resolveActiveBottomTab('search'), 'network');
  assert.equal(resolveActiveBottomTab('organizations'), 'network');
  assert.equal(resolveActiveBottomTab('org-detail'), 'network');
  assert.equal(resolveActiveBottomTab('jobs'), 'jobs');
  assert.equal(resolveActiveBottomTab('messages'), 'messages');
  assert.equal(resolveActiveBottomTab('profile'), 'profile');
  assert.equal(resolveActiveBottomTab('onboarding'), 'profile');
  assert.equal(resolveActiveBottomTab('notifications'), null);
  assert.equal(resolveActiveBottomTab('blogs'), null);
  assert.equal(resolveActiveBottomTab('settings'), null);
  assert.equal(resolveActiveBottomTab('admin'), null);
});

test('shouldShowMobileBottomNav hides during active mobile chat thread', () => {
  assert.equal(shouldShowMobileBottomNav({ isMobileThreadActive: false }), true);
  assert.equal(shouldShowMobileBottomNav({ isMobileThreadActive: true }), false);
});

test('long post collapsing detects character and newline thresholds cleanly', () => {
  assert.equal(shouldCollapseLongPost('Short update'), false);
  const longText = 'word '.repeat(90).trim();
  assert.equal(shouldCollapseLongPost(longText), true);
  const preview = getCollapsedPostPreview(longText);
  assert.ok(preview.endsWith('…'));
  assert.ok(preview.length < longText.length);

  const manyLines = Array.from({ length: 10 }, (_, i) => `Line ${i + 1}`).join('\n');
  assert.equal(shouldCollapseLongPost(manyLines), true);
});
