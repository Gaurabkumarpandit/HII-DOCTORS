import type { PublicProfile } from '../types';

export interface VisualViewportMetrics {
  height: number;
  offsetTop: number;
}

export interface ViewportCssVars {
  heightPx: string;
  offsetTopPx: string;
  isKeyboardLikelyOpen: boolean;
}

const MIN_VALID_VIEWPORT_HEIGHT = 180;
const KEYBOARD_THRESHOLD_PX = 120;

/**
 * Computes CSS custom property values for locking a mobile messaging pane
 * strictly inside the visible viewport as Android Chrome browser chrome or
 * the virtual keyboard opens and closes.
 */
export function computeVisualViewportVars(
  visual: VisualViewportMetrics | null | undefined,
  windowInnerHeight: number
): ViewportCssVars {
  const safeInnerHeight =
    Number.isFinite(windowInnerHeight) && windowInnerHeight >= MIN_VALID_VIEWPORT_HEIGHT
      ? Math.round(windowInnerHeight)
      : 640;

  if (!visual || !Number.isFinite(visual.height) || visual.height < MIN_VALID_VIEWPORT_HEIGHT) {
    return {
      heightPx: `${safeInnerHeight}px`,
      offsetTopPx: '0px',
      isKeyboardLikelyOpen: false,
    };
  }

  const height = Math.round(visual.height);
  const rawOffsetTop = Number.isFinite(visual.offsetTop) ? Math.round(visual.offsetTop) : 0;
  const offsetTop = Math.max(0, rawOffsetTop);
  const isKeyboardLikelyOpen = safeInnerHeight - height >= KEYBOARD_THRESHOLD_PX;

  return {
    heightPx: `${height}px`,
    offsetTopPx: `${offsetTop}px`,
    isKeyboardLikelyOpen,
  };
}

/**
 * Returns true when the page body should lock scrolling so scrolling inside
 * a mobile chat thread does not drag the outer page or push the composer off-screen.
 */
export function shouldLockBodyForMobileThread(params: {
  viewportWidth: number;
  activeRecipientUid: string | null;
  isSignedIn: boolean;
  mobileBreakpointPx?: number;
}): boolean {
  const breakpoint = params.mobileBreakpointPx ?? 768;
  return (
    params.isSignedIn &&
    Boolean(params.activeRecipientUid) &&
    Number.isFinite(params.viewportWidth) &&
    params.viewportWidth < breakpoint
  );
}

/**
 * Returns a concise subtitle for the messaging thread header (role/specialty).
 */
export function formatMessagingPeerSubtitle(
  peer: Pick<PublicProfile, 'accountType' | 'headline' | 'specialty'> | null | undefined,
  compact = false
): string {
  if (!peer) return 'Member';
  const roleLabel = peer.accountType === 'doctor' ? 'Healthcare Professional' : 'General User';
  if (compact) {
    return peer.specialty?.trim() || roleLabel;
  }
  return peer.headline?.trim() || peer.specialty?.trim() || roleLabel;
}
