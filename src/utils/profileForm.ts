import type { AccountType, PublicProfile } from '../types';

export type ProfileHydrationStatus = 'idle' | 'loading' | 'loaded' | 'missing' | 'error';

export interface ProfileFormState {
  role: AccountType;
  name: string;
  photoUrl: string;
  coverUrl: string;
  location: string;
  about: string;
  headline: string;
  currentPosition: string;
  currentOrganization: string;
  specialty: string;
  subSpecialtiesText: string;
  experienceYears: string;
  education: string;
  college: string;
  languagesText: string;
  achievements: string;
  skillsText: string;
  surgeriesCount: string;
  proceduresCount: string;
  contactWebsite: string;
  age: string;
  gender: string;
  linkedinUrl: string;
  termsAccepted: boolean;
}

/**
 * Resolves the account type safely from persisted profile data or an explicit
 * onboarding choice. Never defaults existing profiles to 'doctor'.
 */
export function resolveProfileAccountType(
  existingProfile: Pick<PublicProfile, 'accountType'> | null | undefined,
  pendingRole?: AccountType | null
): AccountType {
  if (existingProfile) {
    if (existingProfile.accountType === 'doctor') return 'doctor';
    if (existingProfile.accountType === 'user') return 'user';
    return 'user';
  }
  if (pendingRole === 'doctor') return 'doctor';
  return 'user';
}

/**
 * Builds isolated initial form state for OnboardingView.
 *
 * - For an existing profile, strictly uses persisted Firestore values and NEVER
 *   falls back to Google displayName/photoURL or hardcoded defaults (so an empty
 *   saved name remains empty with a neutral placeholder).
 * - For a genuinely new profile (confirmed missing in Firestore), starts from
 *   neutral empty values (never a hardcoded person's name or demo text).
 */
export function buildInitialProfileFormState(params: {
  existingProfile: PublicProfile | null;
  pendingRole?: AccountType | null;
}): ProfileFormState {
  const { existingProfile, pendingRole } = params;
  const role = resolveProfileAccountType(existingProfile, pendingRole);

  if (existingProfile) {
    return {
      role,
      name: typeof existingProfile.name === 'string' ? existingProfile.name : '',
      photoUrl: typeof existingProfile.photoUrl === 'string' ? existingProfile.photoUrl : '',
      coverUrl: typeof existingProfile.coverUrl === 'string' ? existingProfile.coverUrl : '',
      location: typeof existingProfile.location === 'string' ? existingProfile.location : '',
      about: typeof existingProfile.about === 'string' ? existingProfile.about : '',
      headline: typeof existingProfile.headline === 'string' ? existingProfile.headline : '',
      currentPosition:
        typeof existingProfile.currentPosition === 'string' ? existingProfile.currentPosition : '',
      currentOrganization:
        typeof existingProfile.currentOrganization === 'string'
          ? existingProfile.currentOrganization
          : '',
      specialty: typeof existingProfile.specialty === 'string' ? existingProfile.specialty : '',
      subSpecialtiesText: Array.isArray(existingProfile.subSpecialties)
        ? existingProfile.subSpecialties.join(', ')
        : '',
      experienceYears:
        existingProfile.experienceYears !== undefined ? String(existingProfile.experienceYears) : '',
      education: typeof existingProfile.education === 'string' ? existingProfile.education : '',
      college: typeof existingProfile.college === 'string' ? existingProfile.college : '',
      languagesText: Array.isArray(existingProfile.languages)
        ? existingProfile.languages.join(', ')
        : '',
      achievements:
        typeof existingProfile.achievements === 'string' ? existingProfile.achievements : '',
      skillsText: Array.isArray(existingProfile.skills) ? existingProfile.skills.join(', ') : '',
      surgeriesCount:
        existingProfile.surgeriesCount !== undefined ? String(existingProfile.surgeriesCount) : '',
      proceduresCount:
        existingProfile.proceduresCount !== undefined ? String(existingProfile.proceduresCount) : '',
      contactWebsite:
        typeof existingProfile.contactWebsite === 'string' ? existingProfile.contactWebsite : '',
      age: existingProfile.age !== undefined ? String(existingProfile.age) : '',
      gender: typeof existingProfile.gender === 'string' ? existingProfile.gender : '',
      linkedinUrl: typeof existingProfile.linkedinUrl === 'string' ? existingProfile.linkedinUrl : '',
      termsAccepted: Boolean(existingProfile.onboardingCompleted),
    };
  }

  return {
    role,
    name: '',
    photoUrl: '',
    coverUrl: '',
    location: '',
    about: '',
    headline: '',
    currentPosition: '',
    currentOrganization: '',
    specialty: '',
    subSpecialtiesText: '',
    experienceYears: '',
    education: '',
    college: '',
    languagesText: '',
    achievements: '',
    skillsText: '',
    surgeriesCount: '',
    proceduresCount: '',
    contactWebsite: '',
    age: '',
    gender: '',
    linkedinUrl: '',
    termsAccepted: false,
  };
}

/**
 * Generates a stable React key for OnboardingView so switching accounts or
 * resolving from loading/new -> existing cleanly resets form state without
 * resetting unsaved changes while navigating between form steps.
 */
export function buildProfileFormInstanceKey(
  uid: string,
  existingProfile: PublicProfile | null
): string {
  if (!existingProfile) {
    return `${uid}:new`;
  }
  const resolvedRole = resolveProfileAccountType(existingProfile);
  return `${uid}:existing:${resolvedRole}`;
}

export type OnboardingGateState = 'unauthenticated' | 'loading' | 'error' | 'ready';

/**
 * Prevents OnboardingView from mounting with a temporary default role before
 * the authenticated user's persisted profile finishes hydrating from Firestore.
 */
export function resolveOnboardingGateState(params: {
  hasCurrentUser: boolean;
  profileStatus: ProfileHydrationStatus;
  hasExistingProfile: boolean;
}): OnboardingGateState {
  if (!params.hasCurrentUser) return 'unauthenticated';
  if (params.hasExistingProfile) return 'ready';
  if (params.profileStatus === 'idle' || params.profileStatus === 'loading') return 'loading';
  if (params.profileStatus === 'error') return 'error';
  return 'ready';
}

/**
 * Determines whether the profile view should display a loading skeleton rather
 * than flashing "Profile not found." while the requested profile is still loading.
 */
export function shouldShowProfileSkeleton(params: {
  hasActiveProfile: boolean;
  authReady: boolean;
  isLoadingOwnProfile: boolean;
  isLoadingTargetProfile: boolean;
  feedLoading: boolean;
}): boolean {
  if (params.hasActiveProfile) return false;
  return (
    !params.authReady ||
    params.isLoadingOwnProfile ||
    params.isLoadingTargetProfile ||
    params.feedLoading
  );
}
