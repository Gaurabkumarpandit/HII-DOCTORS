import test from 'node:test';
import assert from 'node:assert/strict';
import type { PublicProfile } from '../types';
import {
  buildInitialProfileFormState,
  buildProfileFormInstanceKey,
  resolveOnboardingGateState,
  resolveProfileAccountType,
  shouldShowProfileSkeleton,
} from './profileForm';

const generalUserProfile: PublicProfile = {
  uid: 'user_general_1',
  name: 'Alex Rivera',
  accountType: 'user',
  isPublic: true,
  isActive: true,
  onboardingCompleted: true,
  location: 'Austin, TX',
  age: 29,
  gender: 'Non-binary',
  about: 'Following preventive health updates.',
};

const doctorProfile: PublicProfile = {
  uid: 'user_doctor_1',
  name: 'Dr. Jordan Lee',
  accountType: 'doctor',
  isPublic: true,
  isActive: true,
  onboardingCompleted: true,
  headline: 'Consultant Pediatrician',
  currentPosition: 'Attending Physician',
  currentOrganization: 'Regional Children Clinic',
  specialty: 'Pediatrics',
  experienceYears: 7,
  education: 'MBBS, MD',
  college: 'State Medical University',
  languages: ['English', 'Spanish'],
};

test('resolveProfileAccountType preserves persisted account type and never defaults existing users to doctor', () => {
  assert.equal(resolveProfileAccountType(generalUserProfile, 'doctor'), 'user');
  assert.equal(resolveProfileAccountType(generalUserProfile, null), 'user');
  assert.equal(resolveProfileAccountType(doctorProfile, 'user'), 'doctor');
  assert.equal(resolveProfileAccountType(doctorProfile, null), 'doctor');
  assert.equal(
    resolveProfileAccountType({ accountType: 'unknown' as 'user' }, 'doctor'),
    'user'
  );
  // New profiles respect explicit choice or neutral 'user' default
  assert.equal(resolveProfileAccountType(null, 'doctor'), 'doctor');
  assert.equal(resolveProfileAccountType(null, 'user'), 'user');
  assert.equal(resolveProfileAccountType(null, null), 'user');
});

test('buildInitialProfileFormState keeps existing general user and doctor fields cleanly isolated', () => {
  const userState = buildInitialProfileFormState({
    existingProfile: generalUserProfile,
    pendingRole: 'doctor',
  });
  assert.equal(userState.role, 'user');
  assert.equal(userState.name, 'Alex Rivera');
  assert.equal(userState.location, 'Austin, TX');
  assert.equal(userState.age, '29');
  assert.equal(userState.termsAccepted, true);

  const doctorState = buildInitialProfileFormState({
    existingProfile: doctorProfile,
    pendingRole: 'user',
  });
  assert.equal(doctorState.role, 'doctor');
  assert.equal(doctorState.name, 'Dr. Jordan Lee');
  assert.equal(doctorState.specialty, 'Pediatrics');
  assert.equal(doctorState.experienceYears, '7');
  assert.equal(doctorState.languagesText, 'English, Spanish');
  assert.equal(doctorState.termsAccepted, true);
});

test('buildInitialProfileFormState leaves empty names and fields empty with no hardcoded defaults', () => {
  const emptyNameExisting: PublicProfile = {
    uid: 'user_empty',
    name: '',
    accountType: 'user',
    isPublic: true,
    isActive: true,
    onboardingCompleted: true,
  };
  const existingState = buildInitialProfileFormState({ existingProfile: emptyNameExisting });
  assert.equal(existingState.name, '');
  assert.equal(existingState.photoUrl, '');
  assert.equal(existingState.languagesText, '');

  const newState = buildInitialProfileFormState({ existingProfile: null, pendingRole: null });
  assert.equal(newState.role, 'user');
  assert.equal(newState.name, '');
  assert.equal(newState.photoUrl, '');
  assert.equal(newState.location, '');
  assert.equal(newState.languagesText, '');
  assert.equal(newState.termsAccepted, false);
});

test('buildProfileFormInstanceKey resets across accounts and role hydration without resetting step edits', () => {
  const keyUserA = buildProfileFormInstanceKey('uid_a', generalUserProfile);
  const keyUserB = buildProfileFormInstanceKey('uid_b', doctorProfile);
  const keyNew = buildProfileFormInstanceKey('uid_a', null);

  assert.equal(keyUserA, 'uid_a:existing:user');
  assert.equal(keyUserB, 'uid_b:existing:doctor');
  assert.equal(keyNew, 'uid_a:new');
  assert.notEqual(keyUserA, keyUserB);
  assert.notEqual(keyUserA, keyNew);
  // Same user editing still gets the same key so unsaved edits persist across steps
  assert.equal(
    buildProfileFormInstanceKey('uid_a', { ...generalUserProfile, updatedAt: Date.now() }),
    keyUserA
  );
});

test('resolveOnboardingGateState blocks form mount until persisted profile hydrates or errors', () => {
  assert.equal(
    resolveOnboardingGateState({
      hasCurrentUser: false,
      profileStatus: 'idle',
      hasExistingProfile: false,
    }),
    'unauthenticated'
  );
  assert.equal(
    resolveOnboardingGateState({
      hasCurrentUser: true,
      profileStatus: 'loading',
      hasExistingProfile: false,
    }),
    'loading'
  );
  assert.equal(
    resolveOnboardingGateState({
      hasCurrentUser: true,
      profileStatus: 'idle',
      hasExistingProfile: false,
    }),
    'loading'
  );
  assert.equal(
    resolveOnboardingGateState({
      hasCurrentUser: true,
      profileStatus: 'error',
      hasExistingProfile: false,
    }),
    'error'
  );
  assert.equal(
    resolveOnboardingGateState({
      hasCurrentUser: true,
      profileStatus: 'loaded',
      hasExistingProfile: true,
    }),
    'ready'
  );
  assert.equal(
    resolveOnboardingGateState({
      hasCurrentUser: true,
      profileStatus: 'missing',
      hasExistingProfile: false,
    }),
    'ready'
  );
});

test('shouldShowProfileSkeleton shows skeleton while loading and hides when profile is available', () => {
  assert.equal(
    shouldShowProfileSkeleton({
      hasActiveProfile: true,
      authReady: false,
      isLoadingOwnProfile: true,
      isLoadingTargetProfile: true,
      feedLoading: true,
    }),
    false
  );
  assert.equal(
    shouldShowProfileSkeleton({
      hasActiveProfile: false,
      authReady: true,
      isLoadingOwnProfile: true,
      isLoadingTargetProfile: false,
      feedLoading: false,
    }),
    true
  );
  assert.equal(
    shouldShowProfileSkeleton({
      hasActiveProfile: false,
      authReady: true,
      isLoadingOwnProfile: false,
      isLoadingTargetProfile: true,
      feedLoading: false,
    }),
    true
  );
  assert.equal(
    shouldShowProfileSkeleton({
      hasActiveProfile: false,
      authReady: true,
      isLoadingOwnProfile: false,
      isLoadingTargetProfile: false,
      feedLoading: false,
    }),
    false
  );
});
