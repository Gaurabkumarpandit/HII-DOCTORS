import type { AppView } from '../types';

export type BottomNavTabId = 'feed' | 'network' | 'jobs' | 'messages' | 'profile';

export interface BottomNavItem {
  id: BottomNavTabId;
  label: string;
}

export const MOBILE_BOTTOM_NAV_ITEMS: readonly BottomNavItem[] = [
  { id: 'feed', label: 'Home' },
  { id: 'network', label: 'Network' },
  { id: 'jobs', label: 'Jobs' },
  { id: 'messages', label: 'Messages' },
  { id: 'profile', label: 'Profile' },
];

/**
 * Maps any AppView (including nested detail routes) to the matching mobile bottom nav tab,
 * or null for secondary menu views (Notifications, Blogs, Settings, Legal, Admin).
 */
export function resolveActiveBottomTab(activeView: AppView): BottomNavTabId | null {
  switch (activeView) {
    case 'feed':
      return 'feed';
    case 'network':
    case 'search':
    case 'organizations':
    case 'org-detail':
      return 'network';
    case 'jobs':
      return 'jobs';
    case 'messages':
      return 'messages';
    case 'profile':
    case 'onboarding':
      return 'profile';
    default:
      return null;
  }
}

/**
 * Determines whether the fixed mobile bottom navigation bar should be visible.
 * Always hidden during an active mobile chat thread so it never covers the message composer.
 */
export function shouldShowMobileBottomNav(params: {
  isMobileThreadActive: boolean;
}): boolean {
  return !params.isMobileThreadActive;
}

/**
 * Computes whether a post text is long enough to offer mobile collapse/expand.
 */
export const LONG_POST_PREVIEW_CHARS = 320;

export function shouldCollapseLongPost(content: string, threshold = LONG_POST_PREVIEW_CHARS): boolean {
  if (!content) return false;
  return content.length > threshold || content.split('\n').length > 7;
}

export function getCollapsedPostPreview(content: string, threshold = LONG_POST_PREVIEW_CHARS): string {
  const lines = content.split('\n');
  let candidate = content;
  if (lines.length > 7) {
    candidate = lines.slice(0, 7).join('\n');
  }
  if (candidate.length > threshold) {
    const sliced = candidate.slice(0, threshold);
    const lastSpace = sliced.lastIndexOf(' ');
    candidate = (lastSpace > threshold * 0.65 ? sliced.slice(0, lastSpace) : sliced).trimEnd();
  }
  return `${candidate}…`;
}
