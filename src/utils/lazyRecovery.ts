import type { AppView } from '../types';
import type { ProfileHydrationStatus } from './profileForm';

export interface RetryImportOptions {
  retries?: number;
  delayMs?: number;
}

/**
 * Retries a dynamic ES module import on transient network failures before rejecting.
 * Never reloads the page automatically.
 */
export async function retryDynamicImport<T>(
  importer: () => Promise<T>,
  options: RetryImportOptions = {}
): Promise<T> {
  const retries = options.retries ?? 1;
  const delayMs = options.delayMs ?? 250;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await importer();
    } catch (error) {
      lastError = error;
      if (attempt < retries && delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  throw lastError;
}

export function isChunkLoadError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
        ? error
        : '';
  const lower = message.toLowerCase();
  return (
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('loading chunk') ||
    lower.includes('loading css chunk') ||
    lower.includes('error loading dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('chunkloaderror')
  );
}

const STATIC_CONTENT_VIEWS = new Set<AppView>(['blogs', 'privacy', 'terms', 'cookies']);

/**
 * Determines whether an authenticated user with a missing or incomplete profile
 * should be automatically guided to onboarding.
 *
 * Ensures:
 * - Only runs once per authenticated UID (never hijacks subsequent navigation).
 * - Never interrupts static public reading routes (blogs/legal).
 * - Never redirects completed profiles or error states.
 */
export function shouldAutoRedirectToOnboarding(params: {
  uid: string;
  activeView: AppView;
  alreadyRedirectedForUid: string | null;
  profileStatus: ProfileHydrationStatus;
  onboardingCompleted: boolean;
}): boolean {
  if (!params.uid) return false;
  if (params.alreadyRedirectedForUid === params.uid) return false;
  if (params.profileStatus === 'error' || params.profileStatus === 'idle' || params.profileStatus === 'loading') {
    return false;
  }
  if (params.onboardingCompleted) return false;
  if (STATIC_CONTENT_VIEWS.has(params.activeView)) return false;
  if (params.activeView === 'onboarding') return false;
  return true;
}

/**
 * Resolves which recipient UID should stay selected when tapping the Messages tab.
 * Navigating to Messages from a different view opens the inbox cleanly instead of
 * trapping mobile users in a stale full-screen thread overlay.
 */
export function resolveMessagesTabRecipient(params: {
  currentView: AppView;
  activeRecipientUid: string | null;
}): string | null {
  return params.currentView === 'messages' ? params.activeRecipientUid : null;
}

/**
 * Determines whether a target-resource fetch (profile/org detail) should show
 * a loading skeleton instead of prematurely flashing "not found".
 */
export function shouldShowTargetDetailSkeleton(params: {
  hasItem: boolean;
  isLoadingItem: boolean;
  sectionStatus: 'idle' | 'loading' | 'ready' | 'error';
  hasError: boolean;
}): boolean {
  if (params.hasItem || params.hasError) return false;
  return params.isLoadingItem || params.sectionStatus === 'idle' || params.sectionStatus === 'loading';
}
