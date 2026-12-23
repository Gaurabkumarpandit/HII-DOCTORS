import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeVisualViewportVars,
  formatMessagingPeerSubtitle,
  shouldLockBodyForMobileThread,
} from './mobileViewport';

test('computeVisualViewportVars tracks Android keyboard shrinking viewport', () => {
  const closed = computeVisualViewportVars({ height: 740, offsetTop: 0 }, 740);
  assert.deepEqual(closed, {
    heightPx: '740px',
    offsetTopPx: '0px',
    isKeyboardLikelyOpen: false,
  });

  const keyboardOpen = computeVisualViewportVars({ height: 410, offsetTop: 0 }, 740);
  assert.deepEqual(keyboardOpen, {
    heightPx: '410px',
    offsetTopPx: '0px',
    isKeyboardLikelyOpen: true,
  });
});

test('computeVisualViewportVars handles scrolled visual viewport offsetTop safely', () => {
  const res = computeVisualViewportVars({ height: 390, offsetTop: 24.4 }, 780);
  assert.deepEqual(res, {
    heightPx: '390px',
    offsetTopPx: '24px',
    isKeyboardLikelyOpen: true,
  });

  const negativeOffset = computeVisualViewportVars({ height: 390, offsetTop: -12 }, 780);
  assert.equal(negativeOffset.offsetTopPx, '0px');
});

test('computeVisualViewportVars falls back safely when visualViewport is unavailable or invalid', () => {
  assert.deepEqual(computeVisualViewportVars(null, 680), {
    heightPx: '680px',
    offsetTopPx: '0px',
    isKeyboardLikelyOpen: false,
  });

  assert.deepEqual(computeVisualViewportVars({ height: 0, offsetTop: 0 }, 680), {
    heightPx: '680px',
    offsetTopPx: '0px',
    isKeyboardLikelyOpen: false,
  });

  assert.deepEqual(computeVisualViewportVars(undefined, Number.NaN), {
    heightPx: '640px',
    offsetTopPx: '0px',
    isKeyboardLikelyOpen: false,
  });
});

test('shouldLockBodyForMobileThread locks only signed-in active mobile threads', () => {
  for (const width of [320, 360, 390, 412, 767]) {
    assert.equal(
      shouldLockBodyForMobileThread({
        viewportWidth: width,
        activeRecipientUid: 'peer_1',
        isSignedIn: true,
      }),
      true
    );
  }

  // Desktop should never lock body
  assert.equal(
    shouldLockBodyForMobileThread({
      viewportWidth: 768,
      activeRecipientUid: 'peer_1',
      isSignedIn: true,
    }),
    false
  );
  assert.equal(
    shouldLockBodyForMobileThread({
      viewportWidth: 1440,
      activeRecipientUid: 'peer_1',
      isSignedIn: true,
    }),
    false
  );

  // Inbox (no active thread) and signed-out states should not lock body
  assert.equal(
    shouldLockBodyForMobileThread({
      viewportWidth: 360,
      activeRecipientUid: null,
      isSignedIn: true,
    }),
    false
  );
  assert.equal(
    shouldLockBodyForMobileThread({
      viewportWidth: 360,
      activeRecipientUid: 'peer_1',
      isSignedIn: false,
    }),
    false
  );
});

test('formatMessagingPeerSubtitle shows compact role/specialty on mobile and headline on desktop', () => {
  const doctor = {
    accountType: 'doctor' as const,
    headline: 'Senior Interventional Cardiologist at City Medical Center',
    specialty: 'Cardiology',
  };
  assert.equal(formatMessagingPeerSubtitle(doctor, true), 'Cardiology');
  assert.equal(
    formatMessagingPeerSubtitle(doctor, false),
    'Senior Interventional Cardiologist at City Medical Center'
  );

  const generalUser = { accountType: 'user' as const };
  assert.equal(formatMessagingPeerSubtitle(generalUser, true), 'General User');
  assert.equal(formatMessagingPeerSubtitle(generalUser, false), 'General User');
  assert.equal(formatMessagingPeerSubtitle(null, true), 'Member');
});
