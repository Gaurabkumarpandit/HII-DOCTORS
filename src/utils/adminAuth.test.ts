import assert from 'node:assert/strict';
import test from 'node:test';
import { DENIED_ADMIN_ACCESS, resolveAdminAccess } from './adminAuth';

test('resolveAdminAccess denies missing or non-object records', () => {
  assert.deepEqual(resolveAdminAccess(null), DENIED_ADMIN_ACCESS);
  assert.deepEqual(resolveAdminAccess(undefined), DENIED_ADMIN_ACCESS);
});

test('resolveAdminAccess grants full access to active super_admin', () => {
  assert.deepEqual(resolveAdminAccess({ role: 'super_admin', isActive: true }), {
    isAdmin: true,
    isModerator: true,
    isSuperAdmin: true,
    role: 'super_admin',
  });
});

test('resolveAdminAccess grants admin access only to active explicit admin', () => {
  assert.deepEqual(resolveAdminAccess({ role: 'admin', isActive: true }), {
    isAdmin: true,
    isModerator: true,
    isSuperAdmin: false,
    role: 'admin',
  });
});

test('resolveAdminAccess denies records missing role or isActive', () => {
  assert.deepEqual(resolveAdminAccess({}), DENIED_ADMIN_ACCESS);
  assert.deepEqual(resolveAdminAccess({ role: 'admin' }), DENIED_ADMIN_ACCESS);
  assert.deepEqual(resolveAdminAccess({ role: 'super_admin' }), DENIED_ADMIN_ACCESS);
  assert.deepEqual(resolveAdminAccess({ isActive: true }), DENIED_ADMIN_ACCESS);
});

test('resolveAdminAccess scopes moderator and support roles cleanly', () => {
  assert.deepEqual(resolveAdminAccess({ role: 'moderator', isActive: true }), {
    isAdmin: false,
    isModerator: true,
    isSuperAdmin: false,
    role: 'moderator',
  });
  assert.deepEqual(resolveAdminAccess({ role: 'support', isActive: true }), {
    isAdmin: false,
    isModerator: false,
    isSuperAdmin: false,
    role: 'support',
  });
});

test('resolveAdminAccess fails closed on deactivated accounts or unknown roles', () => {
  assert.deepEqual(
    resolveAdminAccess({ role: 'super_admin', isActive: false }),
    DENIED_ADMIN_ACCESS
  );
  assert.deepEqual(
    resolveAdminAccess({ role: 'owner', isActive: true }),
    DENIED_ADMIN_ACCESS
  );
  assert.deepEqual(
    resolveAdminAccess({ role: 'admin', isActive: 'true' }),
    DENIED_ADMIN_ACCESS
  );
});
