import type { AppView } from '../types';

export interface RouteState {
  view: AppView;
  blogSlug?: string | null;
  profileUid?: string | null;
  orgId?: string | null;
  recipientUid?: string | null;
  searchQuery?: string | null;
}

const VALID_VIEWS = new Set<AppView>([
  'feed',
  'network',
  'search',
  'organizations',
  'org-detail',
  'jobs',
  'messages',
  'blogs',
  'onboarding',
  'profile',
  'notifications',
  'settings',
  'admin',
  'privacy',
  'terms',
  'cookies',
]);

function cleanParam(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function parseRouteFromSearch(search: string): RouteState {
  const params = new URLSearchParams(search);
  const blogSlug = cleanParam(params.get('blog'));
  if (blogSlug) {
    return { view: 'blogs', blogSlug };
  }

  const rawView = cleanParam(params.get('view')) as AppView | null;
  const view: AppView = rawView && VALID_VIEWS.has(rawView) ? rawView : 'feed';

  if (view === 'blogs') {
    return { view: 'blogs', blogSlug: null };
  }
  if (view === 'profile') {
    return { view: 'profile', profileUid: cleanParam(params.get('uid')) };
  }
  if (view === 'org-detail') {
    const orgId = cleanParam(params.get('org'));
    return orgId ? { view: 'org-detail', orgId } : { view: 'organizations' };
  }
  if (view === 'messages') {
    return { view: 'messages', recipientUid: cleanParam(params.get('to')) };
  }
  if (view === 'search') {
    return { view: 'search', searchQuery: cleanParam(params.get('q')) ?? '' };
  }

  return { view };
}

export function buildRouteSearch(route: RouteState): string {
  const params = new URLSearchParams();

  if (route.view === 'blogs' && route.blogSlug) {
    params.set('blog', route.blogSlug);
    return `?${params.toString()}`;
  }

  if (route.view === 'feed') {
    return '';
  }

  params.set('view', route.view);

  if (route.view === 'profile' && route.profileUid) {
    params.set('uid', route.profileUid);
  } else if (route.view === 'org-detail' && route.orgId) {
    params.set('org', route.orgId);
  } else if (route.view === 'messages' && route.recipientUid) {
    params.set('to', route.recipientUid);
  } else if (route.view === 'search' && route.searchQuery && route.searchQuery.trim()) {
    params.set('q', route.searchQuery.trim());
  }

  return `?${params.toString()}`;
}

export function areRoutesEqual(a: RouteState, b: RouteState): boolean {
  return buildRouteSearch(a) === buildRouteSearch(b);
}
