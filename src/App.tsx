/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { WifiOff } from 'lucide-react';
import {
  CookieConsentBanner,
  readStoredCookieConsent,
  saveCookieConsent,
  type CookieConsentChoice,
} from './components/CookieConsentBanner';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FeedView } from './components/FeedView';
import { Footer } from './components/Footer';
import { MobileBottomNav } from './components/MobileBottomNav';
import { ReportModal } from './components/ReportModal';
import { RoleSelectModal } from './components/RoleSelectModal';
import { RouteSkeleton } from './components/RouteSkeleton';
import { TopNav } from './components/TopNav';
import {
  DEFAULT_PLATFORM_SETTINGS,
  SEED_COMMENTS,
  SEED_JOBS,
  SEED_ORGANIZATIONS,
  SEED_POSTS,
  SEED_PROFILES,
} from './data/seedData';
import { auth, formatUserErrorMessage, googleProvider, testConnection } from './firebase';

import {
  resolveMessagesTabRecipient,
  retryDynamicImport,
  shouldAutoRedirectToOnboarding,
  shouldShowTargetDetailSkeleton,
} from './utils/lazyRecovery';

const AdminDashboardView = lazy(() =>
  retryDynamicImport(() =>
    import('./components/AdminDashboardView').then((m) => ({ default: m.AdminDashboardView }))
  )
);
const BlogsView = lazy(() =>
  retryDynamicImport(() =>
    import('./components/BlogsView').then((m) => ({ default: m.BlogsView }))
  )
);
const JobsView = lazy(() =>
  retryDynamicImport(() =>
    import('./components/JobsView').then((m) => ({ default: m.JobsView }))
  )
);
const LegalPagesView = lazy(() =>
  retryDynamicImport(() =>
    import('./components/LegalPagesView').then((m) => ({ default: m.LegalPagesView }))
  )
);
const MessagingView = lazy(() =>
  retryDynamicImport(() =>
    import('./components/MessagingView').then((m) => ({ default: m.MessagingView }))
  )
);
const NetworkView = lazy(() =>
  retryDynamicImport(() =>
    import('./components/NetworkView').then((m) => ({ default: m.NetworkView }))
  )
);
const NotificationsView = lazy(() =>
  retryDynamicImport(() =>
    import('./components/NotificationsAndSettings').then((m) => ({ default: m.NotificationsView }))
  )
);
const SettingsView = lazy(() =>
  retryDynamicImport(() =>
    import('./components/NotificationsAndSettings').then((m) => ({ default: m.SettingsView }))
  )
);
const OnboardingView = lazy(() =>
  retryDynamicImport(() =>
    import('./components/OnboardingView').then((m) => ({ default: m.OnboardingView }))
  )
);
const OrganizationsDirectoryView = lazy(() =>
  retryDynamicImport(() =>
    import('./components/OrganizationsView').then((m) => ({
      default: m.OrganizationsDirectoryView,
    }))
  )
);
const OrganizationDetailView = lazy(() =>
  retryDynamicImport(() =>
    import('./components/OrganizationsView').then((m) => ({ default: m.OrganizationDetailView }))
  )
);
const ProfileView = lazy(() =>
  retryDynamicImport(() =>
    import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
  )
);
const SearchView = lazy(() =>
  retryDynamicImport(() =>
    import('./components/SearchView').then((m) => ({ default: m.SearchView }))
  )
);
import {
  acceptConnectionRequest,
  addPostComment,
  createFeedPost,
  createJobListing,
  createOrganization,
  deleteJob,
  deleteOrganization,
  deletePost,
  deletePostComment,
  fetchAdminAccess,
  fetchAdminReportsPage,
  fetchFeedPostsPage,
  fetchJobsPage,
  fetchNotificationsPage,
  fetchOlderConversationMessages,
  fetchOrganizationById,
  fetchOrganizationsPage,
  fetchPlatformSettings,
  fetchPostComments,
  fetchPublicProfilesPage,
  fetchUserConnections,
  fetchUserFollows,
  fetchUserLikedPostIds,
  fetchUserProfile,
  isCurrentUserOrgAdmin,
  markNotificationRead,
  removeConnection,
  requestServerAccountDeletion,
  resolveReport,
  savePlatformSettings,
  sendConnectionRequest,
  sendDirectMessage,
  submitReport,
  subscribeAccountDeletionJob,
  subscribeConversationMessages,
  subscribeUserConversations,
  toggleFollow,
  toggleOrganizationActiveStatus,
  togglePostLike,
  toggleUserActiveStatus,
  upsertUserProfile,
  type MessageWindowUpdate,
  type PageCursor,
  type ServerAccountDeletionJob,
} from './services/hiidoctorsService';
import { DENIED_ADMIN_ACCESS } from './utils/adminAuth';
import { findConnectionBetween, getConnectionRelationship, isAcceptedConnection } from './utils/connections';
import type {
  AccountType,
  AdminAccess,
  AppNotification,
  AppView,
  ConnectionRecord,
  Conversation,
  DirectMessage,
  FeedPost,
  JobListing,
  ModerationReport,
  Organization,
  PlatformSettings,
  PostComment,
  PublicProfile,
  ReportStatus,
  ReportTargetType,
} from './types';
import {
  createDeduplicatedLoader,
  createSectionState,
  INITIAL_SECTION_STATE,
  withTimeout,
  type DeduplicatedLoader,
  type SectionLoadState,
} from './utils/asyncLoad';
import { getConversationId, mergeMessagePages } from './utils/messaging';
import { shouldShowMobileBottomNav } from './utils/mobileNav';
import {
  areRoutesEqual,
  buildRouteSearch,
  parseRouteFromSearch,
  type RouteState,
} from './utils/navigation';
import {
  buildGdprExportPayload,
  computeTrendingHashtags,
  filterFeedPosts,
  rankSuggestedProfiles,
} from './utils/validation';
import {
  buildProfileFormInstanceKey,
  resolveOnboardingGateState,
  shouldShowProfileSkeleton,
  type ProfileHydrationStatus,
} from './utils/profileForm';
import { applyDocumentSeo, resetDefaultSeo } from './utils/seoBlogs';

const PENDING_ROLE_STORAGE_KEY = 'hiidoctors_pending_role';
const PUBLIC_REQUEST_TIMEOUT_MS = 15_000;
const PUBLIC_CACHE_TTL_MS = 60_000;
const MESSAGE_PAGE_SIZE = 30;

function readPendingRole(): AccountType | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.sessionStorage.getItem(PENDING_ROLE_STORAGE_KEY);
    if (raw === 'doctor' || raw === 'user') return raw;
    return null;
  } catch {
    return null;
  }
}

function savePendingRole(role: AccountType): void {
  try {
    if (typeof window === 'undefined') return;
    window.sessionStorage.setItem(PENDING_ROLE_STORAGE_KEY, role);
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
}

function clearPendingRole(): void {
  try {
    if (typeof window === 'undefined') return;
    window.sessionStorage.removeItem(PENDING_ROLE_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
}

function mergeByKey<T>(seed: T[], live: T[], keyFn: (item: T) => string): T[] {
  const map = new Map<string, T>();
  for (const item of seed) map.set(keyFn(item), item);
  for (const item of live) map.set(keyFn(item), item);
  return Array.from(map.values());
}

function getTimestampValue(value: string | number | { toDate?: () => Date } | undefined): number {
  if (!value) return 0;
  if (typeof value === 'number') return value;
  if (typeof value === 'object' && typeof value.toDate === 'function') {
    return value.toDate().getTime();
  }
  const t = new Date(value as string).getTime();
  return Number.isNaN(t) ? 0 : t;
}

function HiiDoctorsApp() {
  const initialRoute = useMemo<RouteState>(() => {
    if (typeof window === 'undefined') {
      return { view: 'feed' };
    }
    return parseRouteFromSearch(window.location.search);
  }, []);

  const [activeView, setActiveView] = useState<AppView>(initialRoute.view);
  const [selectedBlogSlug, setSelectedBlogSlug] = useState<string | null>(initialRoute.blogSlug ?? null);
  const [globalSearchQuery, setGlobalSearchQuery] = useState(initialRoute.searchQuery ?? '');
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(
    () => (typeof navigator === 'undefined' ? true : navigator.onLine)
  );
  const [cookieBannerVisible, setCookieBannerVisible] = useState(
    () => readStoredCookieConsent() === null
  );

  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [currentProfile, setCurrentProfile] = useState<PublicProfile | null>(null);
  const [currentProfileStatus, setCurrentProfileStatus] = useState<ProfileHydrationStatus>('idle');
  const [adminAccess, setAdminAccess] = useState<AdminAccess>(DENIED_ADMIN_ACCESS);
  const [pendingRole, setPendingRole] = useState<AccountType | null>(() => readPendingRole());
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [deletionJob, setDeletionJob] = useState<ServerAccountDeletionJob | null>(null);
  const [deletionError, setDeletionError] = useState<string | null>(null);
  const [deletionBusy, setDeletionBusy] = useState(false);
  const deletionInFlightRef = useRef(false);

  const [publicProfiles, setPublicProfiles] = useState<PublicProfile[]>(SEED_PROFILES);
  const [organizations, setOrganizations] = useState<Organization[]>(SEED_ORGANIZATIONS);
  const [posts, setPosts] = useState<FeedPost[]>(SEED_POSTS);
  const [jobs, setJobs] = useState<JobListing[]>(SEED_JOBS);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, PostComment[]>>(SEED_COMMENTS);
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);

  const [profilesState, setProfilesState] = useState<SectionLoadState>(INITIAL_SECTION_STATE);
  const [orgsState, setOrgsState] = useState<SectionLoadState>(INITIAL_SECTION_STATE);
  const [postsState, setPostsState] = useState<SectionLoadState>(INITIAL_SECTION_STATE);
  const [jobsState, setJobsState] = useState<SectionLoadState>(INITIAL_SECTION_STATE);
  const [settingsState, setSettingsState] = useState<SectionLoadState>(INITIAL_SECTION_STATE);

  const [postsCursor, setPostsCursor] = useState<PageCursor>(null);
  const [postsHasMore, setPostsHasMore] = useState(false);
  const [postsLoadingMore, setPostsLoadingMore] = useState(false);

  const [profilesCursor, setProfilesCursor] = useState<PageCursor>(null);
  const [profilesHasMore, setProfilesHasMore] = useState(false);
  const [profilesLoadingMore, setProfilesLoadingMore] = useState(false);

  const [orgsCursor, setOrgsCursor] = useState<PageCursor>(null);
  const [orgsHasMore, setOrgsHasMore] = useState(false);
  const [orgsLoadingMore, setOrgsLoadingMore] = useState(false);

  const [jobsCursor, setJobsCursor] = useState<PageCursor>(null);
  const [jobsHasMore, setJobsHasMore] = useState(false);
  const [jobsLoadingMore, setJobsLoadingMore] = useState(false);

  const [notifsCursor, setNotifsCursor] = useState<PageCursor>(null);
  const [notifsHasMore, setNotifsHasMore] = useState(false);
  const [notifsLoadingMore, setNotifsLoadingMore] = useState(false);

  const [reportsCursor, setReportsCursor] = useState<PageCursor>(null);
  const [reportsHasMore, setReportsHasMore] = useState(false);
  const [reportsLoadingMore, setReportsLoadingMore] = useState(false);

  const [connections, setConnections] = useState<ConnectionRecord[]>([]);
  const [connectionsLoading, setConnectionsLoading] = useState(false);
  const [connectionsError, setConnectionsError] = useState<string | null>(null);
  const [follows, setFollows] = useState<Set<string>>(new Set());
  const [likedPostIds, setLikedPostIds] = useState<Set<string>>(new Set());
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationsError, setConversationsError] = useState<string | null>(null);
  const [conversationsRetryNonce, setConversationsRetryNonce] = useState(0);
  const [activeRecipientUid, setActiveRecipientUid] = useState<string | null>(
    initialRoute.recipientUid ?? null
  );
  const [liveRecentMessages, setLiveRecentMessages] = useState<DirectMessage[]>([]);
  const [olderMessages, setOlderMessages] = useState<DirectMessage[]>([]);
  const [messagesCursor, setMessagesCursor] = useState<PageCursor>(null);
  const [messagesHasMore, setMessagesHasMore] = useState(false);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesLoadingOlder, setMessagesLoadingOlder] = useState(false);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [messagesRetryNonce, setMessagesRetryNonce] = useState(0);
  const [isActiveOrgAdmin, setIsActiveOrgAdmin] = useState(false);

  const [selectedProfileUid, setSelectedProfileUid] = useState<string | null>(
    initialRoute.profileUid ?? null
  );
  const [targetProfileLoading, setTargetProfileLoading] = useState(false);
  const [targetProfileError, setTargetProfileError] = useState<string | null>(null);
  const [targetProfileRetryNonce, setTargetProfileRetryNonce] = useState(0);
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(initialRoute.orgId ?? null);
  const [targetOrgLoading, setTargetOrgLoading] = useState(false);
  const [targetOrgError, setTargetOrgError] = useState<string | null>(null);
  const [targetOrgRetryNonce, setTargetOrgRetryNonce] = useState(0);
  const [hashtagFilter, setHashtagFilter] = useState('');
  const [reportTarget, setReportTarget] = useState<{
    targetType: ReportTargetType;
    targetId: string;
    targetLabel: string;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const inFlightLikeIdsRef = useRef<Set<string>>(new Set());
  const checkedLikeKeysRef = useRef<Set<string>>(new Set());
  const markedMsgNotifIdsRef = useRef<Set<string>>(new Set());
  const testConnectionCalledRef = useRef(false);
  const activeConversationIdRef = useRef<string | null>(null);
  const hasOlderMessagesLoadedRef = useRef(false);
  const authSeqRef = useRef(0);
  const onboardingRedirectedUidRef = useRef<string | null>(null);
  const activeViewRef = useRef<AppView>(activeView);
  const navigateToRef = useRef<
    ((next: RouteState, options?: { replace?: boolean; scrollTop?: boolean }) => void) | null
  >(null);
  const activeProfileUidRef = useRef<string | null>(selectedProfileUid);
  const activeOrgIdRef = useRef<string | null>(selectedOrgId);
  const publicProfilesRef = useRef<PublicProfile[]>(publicProfiles);
  const organizationsRef = useRef<Organization[]>(organizations);
  const inFlightProfileUidsRef = useRef<Set<string>>(new Set());
  const missingProfileUidsRef = useRef<Set<string>>(new Set());
  const inFlightOrgIdsRef = useRef<Set<string>>(new Set());
  const missingOrgIdsRef = useRef<Set<string>>(new Set());
  const mountedRef = useRef(true);

  const publicLoadersRef = useRef<{
    profiles: DeduplicatedLoader<Awaited<ReturnType<typeof fetchPublicProfilesPage>>>;
    orgs: DeduplicatedLoader<Awaited<ReturnType<typeof fetchOrganizationsPage>>>;
    posts: DeduplicatedLoader<Awaited<ReturnType<typeof fetchFeedPostsPage>>>;
    jobs: DeduplicatedLoader<Awaited<ReturnType<typeof fetchJobsPage>>>;
    settings: DeduplicatedLoader<Awaited<ReturnType<typeof fetchPlatformSettings>>>;
  } | null>(null);

  if (!publicLoadersRef.current) {
    publicLoadersRef.current = {
      profiles: createDeduplicatedLoader(
        () => withTimeout(fetchPublicProfilesPage(24), PUBLIC_REQUEST_TIMEOUT_MS, 'Directory'),
        PUBLIC_CACHE_TTL_MS
      ),
      orgs: createDeduplicatedLoader(
        () => withTimeout(fetchOrganizationsPage(24), PUBLIC_REQUEST_TIMEOUT_MS, 'Organizations'),
        PUBLIC_CACHE_TTL_MS
      ),
      posts: createDeduplicatedLoader(
        () => withTimeout(fetchFeedPostsPage(18), PUBLIC_REQUEST_TIMEOUT_MS, 'Feed posts'),
        PUBLIC_CACHE_TTL_MS
      ),
      jobs: createDeduplicatedLoader(
        () => withTimeout(fetchJobsPage(24), PUBLIC_REQUEST_TIMEOUT_MS, 'Jobs'),
        PUBLIC_CACHE_TTL_MS
      ),
      settings: createDeduplicatedLoader(
        () => withTimeout(fetchPlatformSettings(), PUBLIC_REQUEST_TIMEOUT_MS, 'Platform settings'),
        PUBLIC_CACHE_TTL_MS * 2
      ),
    };
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const activeMessages = useMemo(
    () => mergeMessagePages(olderMessages, liveRecentMessages),
    [olderMessages, liveRecentMessages]
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  };

  const applyRouteState = (route: RouteState) => {
    setActiveView(route.view);
    setSelectedBlogSlug(route.view === 'blogs' ? route.blogSlug ?? null : null);
    if (route.view === 'profile') {
      setSelectedProfileUid(route.profileUid ?? null);
    }
    if (route.view === 'org-detail') {
      setSelectedOrgId(route.orgId ?? null);
    }
    if (route.view === 'messages') {
      setActiveRecipientUid(route.recipientUid ?? null);
    }
    if (route.view === 'search') {
      setGlobalSearchQuery(route.searchQuery ?? '');
    }
  };

  const navigateTo = (
    next: RouteState,
    options?: { replace?: boolean; scrollTop?: boolean }
  ) => {
    const scrollTop = options?.scrollTop ?? true;
    if (typeof window !== 'undefined') {
      const current = parseRouteFromSearch(window.location.search);
      const nextSearch = buildRouteSearch(next);
      const targetUrl = `${window.location.pathname}${nextSearch}`;
      if (options?.replace) {
        window.history.replaceState(next, '', targetUrl);
      } else if (!areRoutesEqual(current, next)) {
        window.history.pushState(next, '', targetUrl);
      }
    }
    applyRouteState(next);
    if (scrollTop && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  activeViewRef.current = activeView;
  navigateToRef.current = navigateTo;
  activeProfileUidRef.current = selectedProfileUid;
  activeOrgIdRef.current = selectedOrgId;
  publicProfilesRef.current = publicProfiles;
  organizationsRef.current = organizations;

  // Seed initial history state and synchronize browser/mobile back-forward navigation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const normalizedSearch = buildRouteSearch(initialRoute);
    window.history.replaceState(
      initialRoute,
      '',
      `${window.location.pathname}${normalizedSearch}`
    );

    const handlePopState = () => {
      const route = parseRouteFromSearch(window.location.search);
      applyRouteState(route);
      window.scrollTo({ top: 0, behavior: 'auto' });
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isAdmin = adminAccess.isAdmin || adminAccess.isModerator;
  const isSuspended = Boolean(currentUser && currentProfile?.isActive === false);
  const isStaticContentView =
    activeView === 'blogs' ||
    activeView === 'privacy' ||
    activeView === 'terms' ||
    activeView === 'cookies';

  const loadProfilesSection = async (force = false) => {
    const loader = publicLoadersRef.current?.profiles;
    if (!loader) return;
    if (!force && loader.getSnapshot().hasValue && profilesState.status === 'ready') return;
    setProfilesState((prev) =>
      force || prev.status !== 'ready' ? createSectionState('loading', null, prev.updatedAt) : prev
    );
    try {
      const profilesRes = await loader.load({ force });
      if (!mountedRef.current) return;
      setPublicProfiles((prev) =>
        mergeByKey(mergeByKey(SEED_PROFILES, prev, (p) => p.uid), profilesRes.items, (p) => p.uid)
      );
      setProfilesCursor(profilesRes.cursor);
      setProfilesHasMore(profilesRes.hasMore);
      setProfilesState(createSectionState('ready', null, Date.now()));
    } catch (err) {
      if (!mountedRef.current) return;
      setProfilesState(
        createSectionState(
          'error',
          formatUserErrorMessage(err, 'Unable to load people directory right now.')
        )
      );
    }
  };

  const loadOrgsSection = async (force = false) => {
    const loader = publicLoadersRef.current?.orgs;
    if (!loader) return;
    if (!force && loader.getSnapshot().hasValue && orgsState.status === 'ready') return;
    setOrgsState((prev) =>
      force || prev.status !== 'ready' ? createSectionState('loading', null, prev.updatedAt) : prev
    );
    try {
      const orgsRes = await loader.load({ force });
      if (!mountedRef.current) return;
      setOrganizations((prev) =>
        mergeByKey(mergeByKey(SEED_ORGANIZATIONS, prev, (o) => o.orgId), orgsRes.items, (o) => o.orgId)
      );
      setOrgsCursor(orgsRes.cursor);
      setOrgsHasMore(orgsRes.hasMore);
      setOrgsState(createSectionState('ready', null, Date.now()));
    } catch (err) {
      if (!mountedRef.current) return;
      setOrgsState(
        createSectionState(
          'error',
          formatUserErrorMessage(err, 'Unable to load organizations right now.')
        )
      );
    }
  };

  const loadPostsSection = async (force = false) => {
    const loader = publicLoadersRef.current?.posts;
    if (!loader) return;
    if (!force && loader.getSnapshot().hasValue && postsState.status === 'ready') return;
    setPostsState((prev) =>
      force || prev.status !== 'ready' ? createSectionState('loading', null, prev.updatedAt) : prev
    );
    try {
      const postsRes = await loader.load({ force });
      if (!mountedRef.current) return;
      setPosts((prev) =>
        mergeByKey(mergeByKey(SEED_POSTS, prev, (p) => p.postId), postsRes.items, (p) => p.postId).sort(
          (a, b) => getTimestampValue(b.createdAt) - getTimestampValue(a.createdAt)
        )
      );
      setPostsCursor(postsRes.cursor);
      setPostsHasMore(postsRes.hasMore);
      setPostsState(createSectionState('ready', null, Date.now()));
    } catch (err) {
      if (!mountedRef.current) return;
      setPostsState(
        createSectionState(
          'error',
          formatUserErrorMessage(err, 'Unable to load latest posts right now.')
        )
      );
    }
  };

  const loadJobsSection = async (force = false) => {
    const loader = publicLoadersRef.current?.jobs;
    if (!loader) return;
    if (!force && loader.getSnapshot().hasValue && jobsState.status === 'ready') return;
    setJobsState((prev) =>
      force || prev.status !== 'ready' ? createSectionState('loading', null, prev.updatedAt) : prev
    );
    try {
      const jobsRes = await loader.load({ force });
      if (!mountedRef.current) return;
      setJobs((prev) =>
        mergeByKey(mergeByKey(SEED_JOBS, prev, (j) => j.jobId), jobsRes.items, (j) => j.jobId)
      );
      setJobsCursor(jobsRes.cursor);
      setJobsHasMore(jobsRes.hasMore);
      setJobsState(createSectionState('ready', null, Date.now()));
    } catch (err) {
      if (!mountedRef.current) return;
      setJobsState(
        createSectionState(
          'error',
          formatUserErrorMessage(err, 'Unable to load job listings right now.')
        )
      );
    }
  };

  const loadSettingsSection = async (force = false) => {
    const loader = publicLoadersRef.current?.settings;
    if (!loader) return;
    if (!force && loader.getSnapshot().hasValue && settingsState.status === 'ready') return;
    setSettingsState((prev) =>
      force || prev.status !== 'ready' ? createSectionState('loading', null, prev.updatedAt) : prev
    );
    try {
      const liveSettings = await loader.load({ force });
      if (!mountedRef.current) return;
      if (liveSettings) setSettings(liveSettings);
      setSettingsState(createSectionState('ready', null, Date.now()));
    } catch {
      if (!mountedRef.current) return;
      setSettingsState(createSectionState('error', 'Using default platform settings.'));
    }
  };

  // Load only the public Firestore sections required for the active route, independently and in parallel.
  // Each section updates its own UI state as soon as it resolves so a slow query never blocks other sections.
  useEffect(() => {
    if (isStaticContentView) return;
    if (!testConnectionCalledRef.current) {
      testConnectionCalledRef.current = true;
      testConnection();
    }

    if (activeView === 'feed') {
      void loadPostsSection();
      void loadProfilesSection();
      void loadOrgsSection();
    } else if (activeView === 'network') {
      void loadProfilesSection();
      void loadOrgsSection();
    } else if (activeView === 'jobs') {
      void loadJobsSection();
      void loadSettingsSection();
    } else if (activeView === 'organizations' || activeView === 'org-detail') {
      void loadOrgsSection();
      void loadSettingsSection();
      if (activeView === 'org-detail') {
        void loadPostsSection();
        void loadJobsSection();
        void loadProfilesSection();
      }
    } else if (activeView === 'search') {
      void loadProfilesSection();
      void loadOrgsSection();
      void loadJobsSection();
      void loadSettingsSection();
    } else if (activeView === 'profile') {
      void loadProfilesSection();
      void loadPostsSection();
    } else if (activeView === 'onboarding') {
      void loadSettingsSection();
    } else if (activeView === 'messages') {
      void loadProfilesSection();
    } else if (activeView === 'admin') {
      void loadProfilesSection();
      void loadOrgsSection();
      void loadPostsSection();
      void loadSettingsSection();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeView, isStaticContentView]);

  // Check co-admin membership for the currently selected organization
  useEffect(() => {
    let active = true;
    if (!currentUser?.uid || !selectedOrgId || selectedOrgId.startsWith('seed_')) {
      setIsActiveOrgAdmin(false);
      return;
    }
    isCurrentUserOrgAdmin(selectedOrgId, currentUser.uid)
      .then((ok) => {
        if (active) setIsActiveOrgAdmin(ok);
      })
      .catch(() => {
        if (active) setIsActiveOrgAdmin(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser?.uid, selectedOrgId]);

  const loadCurrentUserProfile = async (uid: string, seq: number) => {
    setCurrentProfileStatus('loading');
    try {
      const myProf = await withTimeout(
        fetchUserProfile(uid),
        PUBLIC_REQUEST_TIMEOUT_MS,
        'Your profile'
      );
      if (authSeqRef.current !== seq) return;
      if (myProf) {
        setCurrentProfile(myProf);
        setCurrentProfileStatus('loaded');
        missingProfileUidsRef.current.delete(uid);
        setPublicProfiles((prev) => mergeByKey(prev, [myProf], (p) => p.uid));
        if (myProf.onboardingCompleted) {
          clearPendingRole();
          setPendingRole(null);
          onboardingRedirectedUidRef.current = uid;
        } else if (
          shouldAutoRedirectToOnboarding({
            uid,
            activeView: activeViewRef.current,
            alreadyRedirectedForUid: onboardingRedirectedUidRef.current,
            profileStatus: 'loaded',
            onboardingCompleted: false,
          })
        ) {
          onboardingRedirectedUidRef.current = uid;
          navigateToRef.current?.({ view: 'onboarding' }, { replace: true });
        }
      } else {
        setCurrentProfile(null);
        setCurrentProfileStatus('missing');
        if (
          shouldAutoRedirectToOnboarding({
            uid,
            activeView: activeViewRef.current,
            alreadyRedirectedForUid: onboardingRedirectedUidRef.current,
            profileStatus: 'missing',
            onboardingCompleted: false,
          })
        ) {
          onboardingRedirectedUidRef.current = uid;
          navigateToRef.current?.({ view: 'onboarding' }, { replace: true });
        }
      }
    } catch (err) {
      if (authSeqRef.current !== seq) return;
      // Preserve error state instead of masking transient network errors or timeouts as a missing profile.
      setCurrentProfileStatus('error');
      if (import.meta.env.DEV) {
        console.warn('Error loading authenticated user profile:', err);
      }
    }
  };

  const loadUserConnectionsSection = async (uid: string, seq: number) => {
    setConnectionsLoading(true);
    setConnectionsError(null);
    try {
      const myConns = await withTimeout(
        fetchUserConnections(uid),
        PUBLIC_REQUEST_TIMEOUT_MS,
        'Connections'
      );
      if (authSeqRef.current !== seq) return;
      setConnections(myConns);
      setConnectionsError(null);
    } catch (err) {
      if (authSeqRef.current !== seq) return;
      setConnectionsError(
        formatUserErrorMessage(err, 'Unable to load connections right now.')
      );
    } finally {
      if (authSeqRef.current === seq) {
        setConnectionsLoading(false);
      }
    }
  };

  // Firebase Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        console.info(
          '[HIIDOCTORS Auth Diagnostic] Auth state:',
          user ? 'SIGNED_IN' : 'SIGNED_OUT',
          user ? { uid: user.uid, emailVerified: user.emailVerified } : null
        );
      const seq = ++authSeqRef.current;
      setCurrentUser(user);
      setAuthReady(true);

      // Clear previous account data immediately so account switches never leak state.
      setCurrentProfile(null);
      setAdminAccess(DENIED_ADMIN_ACCESS);
      setConnections([]);
      setConnectionsError(null);
      setFollows(new Set());
      setLikedPostIds(new Set());
      checkedLikeKeysRef.current.clear();
      markedMsgNotifIdsRef.current.clear();
      setNotifications([]);
      setNotifsCursor(null);
      setNotifsHasMore(false);
      setReports([]);
      setReportsCursor(null);
      setReportsHasMore(false);
      setConversations([]);
      setConversationsError(null);
      setLiveRecentMessages([]);
      setOlderMessages([]);
      setMessagesCursor(null);
      setMessagesHasMore(false);
      setMessagesLoading(false);
      setMessagesError(null);
      setTargetProfileLoading(false);
      setTargetProfileError(null);
      setTargetOrgLoading(false);
      setTargetOrgError(null);
      hasOlderMessagesLoadedRef.current = false;
      onboardingRedirectedUidRef.current = null;
      setIsActiveOrgAdmin(false);
      inFlightProfileUidsRef.current.clear();
      missingProfileUidsRef.current.clear();
      inFlightOrgIdsRef.current.clear();
      missingOrgIdsRef.current.clear();

      if (!user) {
        setCurrentProfileStatus('idle');
        setConnectionsLoading(false);
        setActiveRecipientUid(null);
        clearPendingRole();
        setPendingRole(null);
        return;
      }

      // 1) Fetch own profile independently so the profile header & editor resolve in 1 fast read.
      void loadCurrentUserProfile(user.uid, seq);

      // 2) Fetch connections independently so Network, Search, Profile, and Messaging never wait on notifications.
      void loadUserConnectionsSection(user.uid, seq);

      // 3) Fetch follows, notifications, and admin access independently in parallel.
      void withTimeout(fetchUserFollows(user.uid), PUBLIC_REQUEST_TIMEOUT_MS, 'Follows')
        .then((myFollows) => {
          if (authSeqRef.current !== seq) return;
          setFollows(new Set(myFollows));
        })
        .catch(() => {
          // Non-blocking secondary preference list.
        });

      void withTimeout(
        fetchNotificationsPage(user.uid, 25),
        PUBLIC_REQUEST_TIMEOUT_MS,
        'Notifications'
      )
        .then((myNotifsRes) => {
          if (authSeqRef.current !== seq) return;
          setNotifications(
            [...myNotifsRes.items].sort(
              (a, b) => getTimestampValue(b.createdAt) - getTimestampValue(a.createdAt)
            )
          );
          setNotifsCursor(myNotifsRes.cursor);
          setNotifsHasMore(myNotifsRes.hasMore);
        })
        .catch(() => {
          // Non-blocking secondary notification feed.
        });

      void withTimeout(fetchAdminAccess(user.uid), PUBLIC_REQUEST_TIMEOUT_MS, 'Admin access')
        .then(async (myAdmin) => {
          if (authSeqRef.current !== seq) return;
          setAdminAccess(myAdmin);
          if (myAdmin.isAdmin || myAdmin.isModerator) {
            const reportsRes = await withTimeout(
              fetchAdminReportsPage(30),
              PUBLIC_REQUEST_TIMEOUT_MS,
              'Moderation reports'
            ).catch(() => ({
              items: [] as ModerationReport[],
              cursor: null,
              hasMore: false,
            }));
            if (authSeqRef.current !== seq) return;
            setReports(reportsRes.items);
            setReportsCursor(reportsRes.cursor);
            setReportsHasMore(reportsRes.hasMore);
          } else {
            setReports([]);
            setReportsCursor(null);
            setReportsHasMore(false);
          }
        })
        .catch(() => {
          if (authSeqRef.current !== seq) return;
          setAdminAccess(DENIED_ADMIN_ACCESS);
        });
      },
      (error) => {
        console.error('[HIIDOCTORS Auth Diagnostic] Auth listener error:', error);
        setAuthReady(true);
        setAuthError(formatUserErrorMessage(error, 'Unable to restore your sign-in session.'));
      }
    );
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Race-safe, timeout-bounded on-demand fetch for deep-linked member profiles not in page 1.
  // Deliberately excludes publicProfiles from dependencies so catalog hydration never cancels an
  // in-flight fetch and leaves targetProfileLoading permanently stuck at true.
  useEffect(() => {
    if (activeView !== 'profile' || !selectedProfileUid) {
      setTargetProfileLoading(false);
      setTargetProfileError(null);
      return;
    }
    if (currentUser && selectedProfileUid === currentUser.uid) {
      setTargetProfileLoading(false);
      setTargetProfileError(null);
      return;
    }
    if (publicProfilesRef.current.some((p) => p.uid === selectedProfileUid)) {
      setTargetProfileLoading(false);
      setTargetProfileError(null);
      return;
    }
    if (missingProfileUidsRef.current.has(selectedProfileUid)) {
      setTargetProfileLoading(false);
      setTargetProfileError(null);
      return;
    }
    if (inFlightProfileUidsRef.current.has(selectedProfileUid)) {
      setTargetProfileLoading(true);
      return;
    }

    const uidToFetch = selectedProfileUid;
    inFlightProfileUidsRef.current.add(uidToFetch);
    setTargetProfileLoading(true);
    setTargetProfileError(null);

    withTimeout(fetchUserProfile(uidToFetch), PUBLIC_REQUEST_TIMEOUT_MS, 'Member profile')
      .then((prof) => {
        if (prof) {
          setPublicProfiles((prev) => mergeByKey(prev, [prof], (p) => p.uid));
          if (activeProfileUidRef.current === uidToFetch) {
            setTargetProfileError(null);
          }
        } else {
          missingProfileUidsRef.current.add(uidToFetch);
        }
      })
      .catch((err) => {
        if (activeProfileUidRef.current === uidToFetch) {
          setTargetProfileError(
            formatUserErrorMessage(err, 'Unable to load this profile right now.')
          );
        }
      })
      .finally(() => {
        inFlightProfileUidsRef.current.delete(uidToFetch);
        if (mountedRef.current && activeProfileUidRef.current === uidToFetch) {
          setTargetProfileLoading(false);
        }
      });
  }, [activeView, selectedProfileUid, currentUser, targetProfileRetryNonce]);

  // Race-safe, timeout-bounded on-demand fetch for deep-linked organizations not in page 1.
  useEffect(() => {
    if (activeView !== 'org-detail' || !selectedOrgId) {
      setTargetOrgLoading(false);
      setTargetOrgError(null);
      return;
    }
    if (organizationsRef.current.some((o) => o.orgId === selectedOrgId)) {
      setTargetOrgLoading(false);
      setTargetOrgError(null);
      return;
    }
    if (selectedOrgId.startsWith('seed_') || missingOrgIdsRef.current.has(selectedOrgId)) {
      setTargetOrgLoading(false);
      setTargetOrgError(null);
      return;
    }
    if (inFlightOrgIdsRef.current.has(selectedOrgId)) {
      setTargetOrgLoading(true);
      return;
    }

    const orgIdToFetch = selectedOrgId;
    inFlightOrgIdsRef.current.add(orgIdToFetch);
    setTargetOrgLoading(true);
    setTargetOrgError(null);

    withTimeout(fetchOrganizationById(orgIdToFetch), PUBLIC_REQUEST_TIMEOUT_MS, 'Organization')
      .then((org) => {
        if (org) {
          setOrganizations((prev) => mergeByKey(prev, [org], (o) => o.orgId));
          if (activeOrgIdRef.current === orgIdToFetch) {
            setTargetOrgError(null);
          }
        } else {
          missingOrgIdsRef.current.add(orgIdToFetch);
        }
      })
      .catch((err) => {
        if (activeOrgIdRef.current === orgIdToFetch) {
          setTargetOrgError(
            formatUserErrorMessage(err, 'Unable to load this organization right now.')
          );
        }
      })
      .finally(() => {
        inFlightOrgIdsRef.current.delete(orgIdToFetch);
        if (mountedRef.current && activeOrgIdRef.current === orgIdToFetch) {
          setTargetOrgLoading(false);
        }
      });
  }, [activeView, selectedOrgId, targetOrgRetryNonce]);

  // Hydrate true liked-post state from Firestore so refresh/other devices stay in sync
  useEffect(() => {
    const uid = currentUser?.uid;
    if (!uid) return;

    const livePostIds = posts
      .filter((p) => !p.isSeed && p.postId)
      .map((p) => p.postId)
      .filter((postId) => !checkedLikeKeysRef.current.has(`${uid}:${postId}`));

    if (livePostIds.length === 0) return;
    for (const id of livePostIds) {
      checkedLikeKeysRef.current.add(`${uid}:${id}`);
    }

    let cancelled = false;
    fetchUserLikedPostIds(uid, livePostIds)
      .then((likedIds) => {
        if (cancelled || likedIds.size === 0) return;
        setLikedPostIds((prev) => {
          const next = new Set(prev);
          for (const id of likedIds) next.add(id);
          return next;
        });
      })
      .catch(() => {
        for (const id of livePostIds) {
          checkedLikeKeysRef.current.delete(`${uid}:${id}`);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentUser?.uid, posts]);

  // Network connectivity listener for graceful offline UX
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Real-time conversations subscription for signed-in user with explicit error reporting
  useEffect(() => {
    if (!currentUser?.uid) {
      setConversations([]);
      setConversationsError(null);
      return;
    }
    setConversationsError(null);
    const uid = currentUser.uid;
    const unsub = subscribeUserConversations(
      uid,
      (list) => {
        setConversations(list);
        setConversationsError(null);
      },
      (err) => {
        setConversationsError(
          formatUserErrorMessage(err, 'Unable to load conversations right now.')
        );
      }
    );
    return unsub;
  }, [currentUser?.uid, conversationsRetryNonce]);

  const activeConversationId = useMemo(() => {
    if (!currentUser?.uid || !activeRecipientUid) return null;
    return getConversationId(currentUser.uid, activeRecipientUid);
  }, [currentUser?.uid, activeRecipientUid]);

  const hasActiveConversation = useMemo(() => {
    if (!activeConversationId) return false;
    return conversations.some((c) => c.conversationId === activeConversationId);
  }, [activeConversationId, conversations]);

  useEffect(() => {
    activeConversationIdRef.current = activeConversationId;
  }, [activeConversationId]);

  // Reset pagination/error state whenever the selected conversation changes.
  useEffect(() => {
    setLiveRecentMessages([]);
    setOlderMessages([]);
    setMessagesCursor(null);
    setMessagesHasMore(false);
    setMessagesLoadingOlder(false);
    setMessagesError(null);
    hasOlderMessagesLoadedRef.current = false;
  }, [activeConversationId]);

  // Real-time recent-messages window for active recipient (newest-first query reversed for display)
  // with a watchdog so a silently stalled Firestore stream cannot leave the thread loading forever.
  useEffect(() => {
    if (!currentUser?.uid || !activeConversationId || !hasActiveConversation) {
      setMessagesLoading(false);
      return;
    }
    setMessagesLoading(true);
    setMessagesError(null);
    const convId = activeConversationId;
    let settled = false;
    const watchdogId = window.setTimeout(() => {
      if (!settled && activeConversationIdRef.current === convId) {
        setMessagesLoading(false);
        setMessagesError('Messages took too long to load. Check your connection and retry.');
      }
    }, PUBLIC_REQUEST_TIMEOUT_MS);

    const unsub = subscribeConversationMessages(
      convId,
      (update: MessageWindowUpdate) => {
        if (activeConversationIdRef.current !== convId) return;
        settled = true;
        window.clearTimeout(watchdogId);
        setLiveRecentMessages(update.items);
        if (!hasOlderMessagesLoadedRef.current) {
          setMessagesCursor(update.oldestCursor);
          setMessagesHasMore(update.hasMore);
        }
        setMessagesLoading(false);
        setMessagesError(null);
      },
      (err) => {
        if (activeConversationIdRef.current !== convId) return;
        settled = true;
        window.clearTimeout(watchdogId);
        setMessagesLoading(false);
        setMessagesError(formatUserErrorMessage(err, 'Unable to load messages right now.'));
      },
      MESSAGE_PAGE_SIZE
    );
    return () => {
      settled = true;
      window.clearTimeout(watchdogId);
      unsub();
    };
  }, [currentUser?.uid, activeConversationId, hasActiveConversation, messagesRetryNonce]);

  const handleLoadOlderMessages = async () => {
    if (
      !activeConversationId ||
      !messagesCursor ||
      !messagesHasMore ||
      messagesLoadingOlder
    ) {
      return;
    }
    const convId = activeConversationId;
    setMessagesLoadingOlder(true);
    setMessagesError(null);
    try {
      const res = await withTimeout(
        fetchOlderConversationMessages(convId, messagesCursor, MESSAGE_PAGE_SIZE),
        PUBLIC_REQUEST_TIMEOUT_MS,
        'Older messages'
      );
      if (activeConversationIdRef.current !== convId) return;
      hasOlderMessagesLoadedRef.current = true;
      setOlderMessages((prev) => mergeMessagePages(res.items, prev));
      setMessagesCursor(res.oldestCursor);
      setMessagesHasMore(res.hasMore);
    } catch (err) {
      if (activeConversationIdRef.current !== convId) return;
      showToast(formatUserErrorMessage(err, 'Unable to load older messages.'));
    } finally {
      if (activeConversationIdRef.current === convId) {
        setMessagesLoadingOlder(false);
      }
    }
  };

  // Mark unread message notifications from the active peer as read when opening a chat thread
  useEffect(() => {
    if (activeView !== 'messages' || !activeRecipientUid || !currentUser?.uid) return;
    const unreadFromPeer = notifications.filter(
      (n) =>
        !n.isRead &&
        n.type === 'message' &&
        n.actorUid === activeRecipientUid &&
        !markedMsgNotifIdsRef.current.has(n.notifId)
    );
    if (unreadFromPeer.length === 0) return;
    const ids = new Set(unreadFromPeer.map((n) => n.notifId));
    for (const id of ids) markedMsgNotifIdsRef.current.add(id);
    setNotifications((prev) =>
      prev.map((n) => (ids.has(n.notifId) ? { ...n, isRead: true } : n))
    );
    for (const n of unreadFromPeer) {
      markNotificationRead(n.notifId).catch(() => {
        markedMsgNotifIdsRef.current.delete(n.notifId);
      });
    }
  }, [activeView, activeRecipientUid, currentUser?.uid, notifications]);

  // Synchronize document SEO metadata for non-blog views (BlogsView manages its own blog/article SEO)
  useEffect(() => {
    if (typeof window === 'undefined' || activeView === 'blogs') return;
    const basePath = `${window.location.origin}${window.location.pathname}`;

    if (activeView === 'privacy') {
      applyDocumentSeo({
        title: 'Privacy Policy | HIIDOCTORS',
        description:
          'Read how HIIDOCTORS handles Google sign-in data, self-declared profiles, private messaging, data export, and account deletion.',
        canonicalUrl: `${basePath}?view=privacy`,
        ogType: 'website',
      });
    } else if (activeView === 'terms') {
      applyDocumentSeo({
        title: 'Terms & Conditions | HIIDOCTORS',
        description:
          'HIIDOCTORS terms of use covering self-declared healthcare profiles, no medical advice disclaimer, acceptable use, and moderation.',
        canonicalUrl: `${basePath}?view=terms`,
        ogType: 'website',
      });
    } else if (activeView === 'cookies') {
      applyDocumentSeo({
        title: 'Cookie Policy | HIIDOCTORS',
        description:
          'Understand essential session storage and cookie consent choices on HIIDOCTORS.',
        canonicalUrl: `${basePath}?view=cookies`,
        ogType: 'website',
      });
    } else {
      resetDefaultSeo();
    }
  }, [activeView]);

  const openRoleSignIn = () => {
    setAuthError(null);
    setRoleModalOpen(true);
  };

  const handleSignInWithRole = async (role: AccountType) => {
    setPendingRole(role);
    savePendingRole(role);
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setRoleModalOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in was cancelled or blocked.';
      setAuthError(msg.includes('popup-closed') ? 'Sign-in popup closed before completing.' : msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    navigateTo({ view: 'feed' }, { replace: true });
    showToast('Signed out.');
  };

  const handleCompleteOnboarding = async (
    payload: Partial<PublicProfile> & { name: string; accountType: AccountType; onboardingCompleted: boolean }
  ) => {
    if (!currentUser) return;
    const isNew = !currentProfile;
    await upsertUserProfile(currentUser.uid, payload, isNew, currentUser.email ?? undefined);
    const updated: PublicProfile = {
      ...(currentProfile ?? {
        uid: currentUser.uid,
        isPublic: true,
        isActive: true,
        connectionsCount: 0,
        followersCount: 0,
      }),
      ...payload,
      uid: currentUser.uid,
      isPublic: true,
      isActive: true,
      updatedAt: Date.now(),
    };
    setCurrentProfile(updated);
    setCurrentProfileStatus('loaded');
    missingProfileUidsRef.current.delete(currentUser.uid);
    clearPendingRole();
    setPendingRole(null);
    setPublicProfiles((prev) => mergeByKey(prev, [updated], (p) => p.uid));
    navigateTo(
      isNew ? { view: 'feed' } : { view: 'profile', profileUid: currentUser.uid },
      { replace: true }
    );
    showToast(isNew ? 'Profile created successfully.' : 'Profile updated.');
  };

  const handleNavigate = (view: AppView) => {
    if (view === 'profile') {
      if (!currentUser) {
        openRoleSignIn();
        return;
      }
      navigateTo({ view: 'profile', profileUid: currentUser.uid });
      return;
    }
    if (view === 'admin' && !isAdmin) {
      showToast('Admin access required.');
      return;
    }
    if (view === 'search') {
      navigateTo({ view: 'search', searchQuery: globalSearchQuery });
      return;
    }
    if (view === 'messages') {
      const nextRecipient = resolveMessagesTabRecipient({
        currentView: activeView,
        activeRecipientUid,
      });
      navigateTo({ view: 'messages', recipientUid: nextRecipient });
      return;
    }
    if (view === 'blogs') {
      navigateTo({ view: 'blogs', blogSlug: null });
      return;
    }
    navigateTo({ view });
  };

  const handleCookieConsentChoice = (choice: CookieConsentChoice) => {
    saveCookieConsent(choice);
    setCookieBannerVisible(false);
    showToast(
      choice === 'all'
        ? 'Cookie preferences saved (Accept All).'
        : 'Cookie preferences saved (Essential Only).'
    );
  };

  const handleStartMessage = (targetUid: string) => {
    if (!currentUser) {
      openRoleSignIn();
      return;
    }
    if (targetUid === currentUser.uid) {
      navigateTo({ view: 'messages', recipientUid: null });
      return;
    }
    const conversationId = getConversationId(currentUser.uid, targetUid);
    const hasExistingThread = conversations.some((c) => c.conversationId === conversationId);
    const rel = getConnectionRelationship(connections, currentUser.uid, targetUid);
    if (!connectionsLoading && rel.state !== 'connected' && !hasExistingThread) {
      showToast(
        rel.state === 'pending_sent' || rel.state === 'pending_received'
          ? 'Messaging unlocks after the connection request is accepted.'
          : 'You can only message accepted connections. Send a connection request first.'
      );
      return;
    }
    navigateTo({ view: 'messages', recipientUid: targetUid });
  };

  const handleSelectRecipient = (recipientUid: string | null) => {
    navigateTo({ view: 'messages', recipientUid }, { scrollTop: false });
  };

  const handleSendMessage = async (
    recipientUid: string,
    content: string,
    conversationExists: boolean
  ) => {
    if (!currentUser || !currentProfile) {
      openRoleSignIn();
      return;
    }
    if (!isAcceptedConnection(connections, currentUser.uid, recipientUid)) {
      throw new Error('You can only message accepted connections.');
    }
    const { conversation, message } = await sendDirectMessage({
      recipientUid,
      senderProfile: currentProfile,
      content,
      conversationExists,
    });
    setConversations((prev) => mergeByKey(prev, [conversation], (c) => c.conversationId));
    setLiveRecentMessages((prev) => mergeByKey(prev, [message], (m) => m.messageId));
  };

  const handleSelectBlogSlug = (slug: string | null) => {
    navigateTo({ view: 'blogs', blogSlug: slug });
  };

  const handleOpenProfile = (uid: string) => {
    navigateTo({ view: 'profile', profileUid: uid });
  };

  const handleOpenOrg = (orgId: string) => {
    navigateTo({ view: 'org-detail', orgId });
  };

  const handleCreatePost = async (content: string) => {
    if (!currentUser || !currentProfile) {
      showToast('Complete your profile before posting.');
      navigateTo({ view: 'onboarding' });
      return;
    }
    if (isSuspended) {
      showToast('Suspended accounts cannot publish posts.');
      return;
    }
    const created = await createFeedPost({ content, authorProfile: currentProfile });
    setPosts((prev) => [created, ...prev]);
    showToast('Update published to feed.');
  };

  const handleCreateOrgPost = async (org: Organization, content: string) => {
    if (!currentUser || !currentProfile) return;
    if (isSuspended) {
      showToast('Suspended accounts cannot publish posts.');
      return;
    }
    if (!org.isActive) {
      showToast('This organization is currently suspended.');
      return;
    }
    const created = await createFeedPost({ content, authorProfile: currentProfile, asOrg: org });
    setPosts((prev) => [created, ...prev]);
    showToast(`Published update as ${org.name}.`);
  };

  const handleLoadMorePosts = async () => {
    if (!postsHasMore || postsLoadingMore || !postsCursor) return;
    setPostsLoadingMore(true);
    try {
      const res = await withTimeout(
        fetchFeedPostsPage(18, postsCursor),
        PUBLIC_REQUEST_TIMEOUT_MS,
        'More posts'
      );
      setPosts((prev) =>
        mergeByKey(prev, res.items, (p) => p.postId).sort(
          (a, b) => getTimestampValue(b.createdAt) - getTimestampValue(a.createdAt)
        )
      );
      setPostsCursor(res.cursor);
      setPostsHasMore(res.hasMore);
    } catch (err) {
      showToast(formatUserErrorMessage(err, 'Unable to load more posts.'));
    } finally {
      setPostsLoadingMore(false);
    }
  };

  const handleLoadMoreProfiles = async () => {
    if (!profilesHasMore || profilesLoadingMore || !profilesCursor) return;
    setProfilesLoadingMore(true);
    try {
      const res = await withTimeout(
        fetchPublicProfilesPage(24, profilesCursor),
        PUBLIC_REQUEST_TIMEOUT_MS,
        'More profiles'
      );
      setPublicProfiles((prev) => mergeByKey(prev, res.items, (p) => p.uid));
      setProfilesCursor(res.cursor);
      setProfilesHasMore(res.hasMore);
    } catch (err) {
      showToast(formatUserErrorMessage(err, 'Unable to load more profiles.'));
    } finally {
      setProfilesLoadingMore(false);
    }
  };

  const handleLoadMoreOrgs = async () => {
    if (!orgsHasMore || orgsLoadingMore || !orgsCursor) return;
    setOrgsLoadingMore(true);
    try {
      const res = await withTimeout(
        fetchOrganizationsPage(24, orgsCursor),
        PUBLIC_REQUEST_TIMEOUT_MS,
        'More organizations'
      );
      setOrganizations((prev) => mergeByKey(prev, res.items, (o) => o.orgId));
      setOrgsCursor(res.cursor);
      setOrgsHasMore(res.hasMore);
    } catch (err) {
      showToast(formatUserErrorMessage(err, 'Unable to load more organizations.'));
    } finally {
      setOrgsLoadingMore(false);
    }
  };

  const handleLoadMoreJobs = async () => {
    if (!jobsHasMore || jobsLoadingMore || !jobsCursor) return;
    setJobsLoadingMore(true);
    try {
      const res = await withTimeout(
        fetchJobsPage(24, jobsCursor),
        PUBLIC_REQUEST_TIMEOUT_MS,
        'More jobs'
      );
      setJobs((prev) => mergeByKey(prev, res.items, (j) => j.jobId));
      setJobsCursor(res.cursor);
      setJobsHasMore(res.hasMore);
    } catch (err) {
      showToast(formatUserErrorMessage(err, 'Unable to load more jobs.'));
    } finally {
      setJobsLoadingMore(false);
    }
  };

  const handleLoadMoreNotifications = async () => {
    if (!currentUser?.uid || !notifsHasMore || notifsLoadingMore || !notifsCursor) return;
    setNotifsLoadingMore(true);
    try {
      const res = await withTimeout(
        fetchNotificationsPage(currentUser.uid, 25, notifsCursor),
        PUBLIC_REQUEST_TIMEOUT_MS,
        'More notifications'
      );
      setNotifications((prev) =>
        mergeByKey(prev, res.items, (n) => n.notifId).sort(
          (a, b) => getTimestampValue(b.createdAt) - getTimestampValue(a.createdAt)
        )
      );
      setNotifsCursor(res.cursor);
      setNotifsHasMore(res.hasMore);
    } catch (err) {
      showToast(formatUserErrorMessage(err, 'Unable to load more notifications.'));
    } finally {
      setNotifsLoadingMore(false);
    }
  };

  const handleLoadMoreReports = async () => {
    if (!reportsHasMore || reportsLoadingMore || !reportsCursor) return;
    setReportsLoadingMore(true);
    try {
      const res = await withTimeout(
        fetchAdminReportsPage(30, reportsCursor),
        PUBLIC_REQUEST_TIMEOUT_MS,
        'More reports'
      );
      setReports((prev) => mergeByKey(prev, res.items, (r) => r.reportId));
      setReportsCursor(res.cursor);
      setReportsHasMore(res.hasMore);
    } catch (err) {
      showToast(formatUserErrorMessage(err, 'Unable to load more reports.'));
    } finally {
      setReportsLoadingMore(false);
    }
  };

  const handleToggleLike = async (post: FeedPost) => {
    if (!currentUser || !currentProfile) {
      openRoleSignIn();
      return;
    }
    if (isSuspended) {
      showToast('Suspended accounts cannot like posts.');
      return;
    }
    if (inFlightLikeIdsRef.current.has(post.postId)) {
      return;
    }

    const prevPost = post;
    const currentlyLiked = likedPostIds.has(post.postId);

    const nextLiked = new Set(likedPostIds);
    if (currentlyLiked) nextLiked.delete(post.postId);
    else nextLiked.add(post.postId);
    setLikedPostIds(nextLiked);

    setPosts((prev) =>
      prev.map((p) =>
        p.postId === post.postId
          ? { ...p, likesCount: Math.max(0, p.likesCount + (currentlyLiked ? -1 : 1)) }
          : p
      )
    );

    if (!post.isSeed) {
      inFlightLikeIdsRef.current.add(post.postId);
      try {
        const result = await togglePostLike(post.postId, post.authorUid, currentProfile.name);
        setLikedPostIds((prev) => {
          const synced = new Set(prev);
          if (result.liked) synced.add(post.postId);
          else synced.delete(post.postId);
          return synced;
        });
        setPosts((prev) =>
          prev.map((p) =>
            p.postId === post.postId ? { ...p, likesCount: result.likesCount } : p
          )
        );
      } catch (err) {
        // Revert only this post's state without clobbering concurrent like toggles.
        setLikedPostIds((prev) => {
          const reverted = new Set(prev);
          if (currentlyLiked) reverted.add(post.postId);
          else reverted.delete(post.postId);
          return reverted;
        });
        setPosts((prev) => prev.map((p) => (p.postId === post.postId ? prevPost : p)));
        showToast(formatUserErrorMessage(err, 'Could not update like. Check your connection or account status.'));
      } finally {
        inFlightLikeIdsRef.current.delete(post.postId);
      }
    }
  };

  const handleLoadComments = async (postId: string) => {
    const target = posts.find((p) => p.postId === postId);
    if (!target || target.isSeed) return;
    try {
      const live = await fetchPostComments(postId);
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: live.sort((a, b) => getTimestampValue(a.createdAt) - getTimestampValue(b.createdAt)),
      }));
    } catch {
      // Keep existing comments
    }
  };

  const handleAddComment = async (post: FeedPost, content: string) => {
    if (!currentUser || !currentProfile) {
      openRoleSignIn();
      return;
    }
    if (isSuspended) {
      throw new Error('Suspended accounts cannot comment on posts.');
    }
    if (post.isSeed) {
      const localComment: PostComment = {
        commentId: `local_c_${Date.now()}`,
        postId: post.postId,
        authorUid: currentUser.uid,
        authorName: currentProfile.name,
        authorHeadline: currentProfile.headline,
        authorPhotoUrl: currentProfile.photoUrl,
        content,
        createdAt: Date.now(),
      };
      setCommentsByPost((prev) => ({
        ...prev,
        [post.postId]: [...(prev[post.postId] ?? []), localComment],
      }));
      setPosts((prev) =>
        prev.map((p) =>
          p.postId === post.postId ? { ...p, commentsCount: p.commentsCount + 1 } : p
        )
      );
      showToast('Comment added (preview post).');
      return;
    }
    const created = await addPostComment({
      postId: post.postId,
      postAuthorUid: post.authorUid,
      content,
      authorProfile: currentProfile,
    });
    setCommentsByPost((prev) => ({
      ...prev,
      [post.postId]: [...(prev[post.postId] ?? []), created],
    }));
    setPosts((prev) =>
      prev.map((p) =>
        p.postId === post.postId ? { ...p, commentsCount: p.commentsCount + 1 } : p
      )
    );
  };

  const handleDeleteComment = async (post: FeedPost, commentId: string) => {
    if (!currentUser) return;
    const prevComments = commentsByPost[post.postId] ?? [];
    const prevPost = post;
    setCommentsByPost((prev) => ({
      ...prev,
      [post.postId]: (prev[post.postId] ?? []).filter((c) => c.commentId !== commentId),
    }));
    setPosts((prev) =>
      prev.map((p) =>
        p.postId === post.postId ? { ...p, commentsCount: Math.max(0, p.commentsCount - 1) } : p
      )
    );
    if (post.isSeed || commentId.startsWith('local_c_')) {
      showToast('Comment removed.');
      return;
    }
    try {
      const res = await deletePostComment(post.postId, commentId);
      setPosts((prev) =>
        prev.map((p) => (p.postId === post.postId ? { ...p, commentsCount: res.commentsCount } : p))
      );
      showToast('Comment removed.');
    } catch (err) {
      setCommentsByPost((prev) => ({ ...prev, [post.postId]: prevComments }));
      setPosts((prev) => prev.map((p) => (p.postId === post.postId ? prevPost : p)));
      showToast(formatUserErrorMessage(err, 'Unable to remove comment right now.'));
    }
  };

  const handleDeletePost = async (postId: string) => {
    const prevPosts = posts;
    const target = posts.find((p) => p.postId === postId);
    setPosts((prev) => prev.filter((p) => p.postId !== postId));
    try {
      if (target && !target.isSeed) {
        await deletePost(postId);
      }
      showToast('Post removed.');
    } catch (err) {
      setPosts(prevPosts);
      showToast(formatUserErrorMessage(err, 'Unable to remove post right now.'));
    }
  };

  const handleConnect = async (targetUid: string) => {
    if (!currentUser || !currentProfile) {
      openRoleSignIn();
      return;
    }
    if (isSuspended) {
      showToast('Suspended accounts cannot send connection requests.');
      return;
    }
    if (targetUid === currentUser.uid) return;
    if (targetUid.startsWith('seed_')) {
      showToast('This is a sample preview profile. Connect with registered members instead.');
      return;
    }
    const existing = findConnectionBetween(connections, currentUser.uid, targetUid);
    if (existing) {
      showToast(
        existing.status === 'accepted'
          ? 'You are already connected with this member.'
          : 'A connection request is already pending.'
      );
      return;
    }
    try {
      const rec = await sendConnectionRequest(targetUid, currentProfile.name);
      setConnections((prev) => mergeByKey(prev, [rec], (c) => c.connectionId));
      showToast('Connection request sent.');
    } catch (err) {
      showToast(formatUserErrorMessage(err, 'Unable to send connection request.'));
      fetchUserConnections(currentUser.uid)
        .then((fresh) => setConnections(fresh))
        .catch(() => {});
    }
  };

  const handleAcceptConnection = async (conn: ConnectionRecord) => {
    if (!currentProfile) return;
    if (isSuspended) {
      showToast('Suspended accounts cannot accept connection requests.');
      return;
    }
    try {
      await acceptConnectionRequest(conn, currentProfile.name);
      setConnections((prev) =>
        prev.map((c) => (c.connectionId === conn.connectionId ? { ...c, status: 'accepted' } : c))
      );
      showToast('Connection accepted.');
    } catch (err) {
      showToast(formatUserErrorMessage(err, 'Unable to accept connection.'));
    }
  };

  const handleRemoveConnection = async (connectionId: string) => {
    if (isSuspended) {
      showToast('Suspended accounts cannot modify connections.');
      return;
    }
    try {
      await removeConnection(connectionId);
      setConnections((prev) => prev.filter((c) => c.connectionId !== connectionId));
      showToast('Connection removed.');
    } catch (err) {
      showToast(formatUserErrorMessage(err, 'Unable to remove connection.'));
    }
  };

  const handleToggleFollow = async (targetType: 'user' | 'org', targetId: string) => {
    if (!currentUser) {
      openRoleSignIn();
      return;
    }
    if (isSuspended) {
      showToast('Suspended accounts cannot change follow settings.');
      return;
    }
    if (targetId.startsWith('seed_')) {
      showToast('This is a sample preview item. Follow registered organizations or members instead.');
      return;
    }
    const key = `${targetType}:${targetId}`;
    const currently = follows.has(key);
    const prevOrgs = organizations;
    const org = targetType === 'org' ? organizations.find((o) => o.orgId === targetId) : undefined;
    if (!currently && org && !org.isActive) {
      showToast('This organization is currently suspended and cannot be followed.');
      return;
    }

    setFollows((prev) => {
      const next = new Set(prev);
      if (currently) next.delete(key);
      else next.add(key);
      return next;
    });

    if (org) {
      setOrganizations((prev) =>
        prev.map((o) =>
          o.orgId === targetId
            ? { ...o, followersCount: Math.max(0, o.followersCount + (currently ? -1 : 1)) }
            : o
        )
      );
    }

    try {
      const res = await toggleFollow(
        targetType,
        targetId,
        currently,
        Boolean(org && !org.isSeed),
        currentProfile?.name
      );
      setFollows((prev) => {
        const synced = new Set(prev);
        if (res.following) synced.add(key);
        else synced.delete(key);
        return synced;
      });
      if (res.followersCount !== undefined && targetType === 'org') {
        setOrganizations((prev) =>
          prev.map((o) => (o.orgId === targetId ? { ...o, followersCount: res.followersCount! } : o))
        );
      }
      showToast(res.following ? 'Now following.' : 'Unfollowed.');
    } catch (err) {
      setFollows((prev) => {
        const reverted = new Set(prev);
        if (currently) reverted.add(key);
        else reverted.delete(key);
        return reverted;
      });
      setOrganizations(prevOrgs);
      showToast(formatUserErrorMessage(err, 'Unable to update follow status.'));
    }
  };

  const handleCreateOrg = async (input: {
    name: string;
    industry: string;
    description: string;
    location: string;
    website?: string;
  }) => {
    const created = await createOrganization(input);
    setOrganizations((prev) => [created, ...prev]);
    navigateTo({ view: 'org-detail', orgId: created.orgId });
    showToast(`Organization page "${created.name}" created.`);
  };

  const handleCreateJob = async (
    org: Organization,
    input: {
      title: string;
      department: string;
      specialty: string;
      location: string;
      experienceRequired: string;
      description: string;
      applicationLink: string;
    }
  ) => {
    const created = await createJobListing({ org, ...input });
    setJobs((prev) => [created, ...prev]);
    showToast('Job listing published.');
  };

  const handleDeleteJob = async (jobId: string) => {
    const target = jobs.find((j) => j.jobId === jobId);
    const previous = jobs;
    setJobs((prev) => prev.filter((j) => j.jobId !== jobId));
    try {
      if (target && !target.isSeed) await deleteJob(jobId);
      showToast('Job listing removed.');
    } catch (err) {
      setJobs(previous);
      showToast(formatUserErrorMessage(err, 'Unable to remove job listing.'));
    }
  };

  const handleMarkNotificationRead = async (notif: AppNotification) => {
    if (!notif.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n.notifId === notif.notifId ? { ...n, isRead: true } : n))
      );
      await markNotificationRead(notif.notifId).catch(() => {});
    }
    if (notif.referenceType === 'network') navigateTo({ view: 'network' });
    else if (notif.referenceType === 'messages') {
      navigateTo({
        view: 'messages',
        recipientUid: currentUser?.uid && notif.actorUid ? notif.actorUid : null,
      });
    } else if (notif.referenceType === 'org') handleOpenOrg(notif.referenceId);
    else if (notif.referenceType === 'job') navigateTo({ view: 'jobs' });
    else navigateTo({ view: 'feed' });
  };

  const handleExportData = () => {
    const authored = currentUser ? posts.filter((p) => p.authorUid === currentUser.uid) : [];
    const payload = buildGdprExportPayload({
      profile: currentProfile,
      email: currentUser?.email ?? null,
      posts: authored,
      connectionsCount: connections.filter((c) => c.status === 'accepted').length,
      followsCount: follows.size,
    });
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hiidoctors-data-export.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Data export downloaded.');
  };

  useEffect(() => {
    if (!currentUser || activeView !== 'settings') {
      return;
    }
    const uid = currentUser.uid;
    const unsubscribe = subscribeAccountDeletionJob(
      uid,
      (job) => {
        setDeletionJob(job);
        if (job?.status === 'failed' && job.lastErrorMessage) {
          setDeletionError(job.lastErrorMessage);
        } else if (job?.status === 'completed') {
          setDeletionError(null);
        }
      },
      () => {
        // Keep UI calm if rules or function aren't deployed yet.
      }
    );
    return unsubscribe;
  }, [currentUser, activeView]);

  useEffect(() => {
    if (!currentUser) {
      setDeletionJob(null);
      setDeletionError(null);
      setDeletionBusy(false);
      deletionInFlightRef.current = false;
    }
  }, [currentUser]);

  const formatDeleteAccountError = (err: unknown): string => {
    const code = ((err as { code?: string } | null)?.code ?? '').toLowerCase();
    const message = err instanceof Error ? err.message : '';
    if (code === 'functions/not-found' || code === 'not-found') {
      return 'Server-side account deletion service is not deployed yet. No data was deleted.';
    }
    if (code === 'functions/unavailable') {
      return 'Account deletion service is temporarily unavailable. Please try again shortly.';
    }
    if (code === 'functions/unauthenticated') {
      return 'Please sign in again to verify your identity before deleting your account.';
    }
    if (code === 'functions/aborted') {
      return message || 'An account deletion request is already in progress. Please wait.';
    }
    if (
      code === 'functions/permission-denied' ||
      code === 'functions/failed-precondition' ||
      code === 'functions/invalid-argument'
    ) {
      return message || formatUserErrorMessage(err, 'Unable to start account deletion.');
    }
    return formatUserErrorMessage(
      err,
      'Unable to complete account deletion right now. Your account was not marked deleted — retry to resume.'
    );
  };

  const handleDeleteAccount = async (options: { confirmPhrase: string; resume?: boolean }) => {
    if (!currentUser) return;
    if (deletionInFlightRef.current) {
      showToast('Account deletion is already in progress. Please wait.');
      return;
    }
    if (deletionJob?.status === 'processing') {
      showToast('Account deletion is already running on the server.');
      return;
    }
    if (options.confirmPhrase.trim() !== 'DELETE') {
      setDeletionError('Type DELETE to confirm permanent account deletion.');
      return;
    }

    setDeletionError(null);
    if (currentProfile?.isActive === false) {
      const msg = 'Suspended accounts cannot self-delete. Contact support.';
      setDeletionError(msg);
      showToast(msg);
      return;
    }

    deletionInFlightRef.current = true;
    setDeletionBusy(true);
    const targetUid = currentUser.uid;

    try {
      // Re-authenticate and force-refresh the ID token BEFORE invoking deleteAccount
      // if the sign-in timestamp is older than 4 minutes (backend enforces <= 5 min).
      const lastSignInMs = currentUser.metadata.lastSignInTime
        ? Date.parse(currentUser.metadata.lastSignInTime)
        : Number.NaN;
      const isSessionStale = Number.isNaN(lastSignInMs) || Date.now() - lastSignInMs > 4 * 60 * 1000;
      if (isSessionStale) {
        try {
          await reauthenticateWithPopup(currentUser, googleProvider);
          await currentUser.getIdToken(true);
        } catch (reauthErr) {
          const msg = formatUserErrorMessage(
            reauthErr,
            'Recent Google re-authentication is required before deleting your account. No data was deleted.'
          );
          setDeletionError(msg);
          showToast(msg);
          return;
        }
      }

      const response = await requestServerAccountDeletion({
        confirmPhrase: options.confirmPhrase.trim(),
        resume: options.resume,
      });

      // Never claim "Account deleted" unless the backend explicitly confirms both
      // job completion AND Firebase Auth user deletion.
      if (response.status === 'pending' || response.hasMoreWork) {
        const msg =
          'Batch completed and progress was saved. Click Continue Account Deletion to finish remaining records.';
        setDeletionError(msg);
        showToast(msg);
        return;
      }
      if (response.status !== 'completed' || !response.authUserDeleted) {
        const msg =
          'Account deletion has not finished yet. Check status below and retry if needed.';
        setDeletionError(msg);
        showToast(msg);
        return;
      }

      setDeletionError(null);
      setDeletionJob(null);
      setPublicProfiles((prev) => prev.filter((p) => p.uid !== targetUid));
      await signOut(auth).catch(() => {});
      navigateTo({ view: 'feed' }, { replace: true });
      showToast('Your account and data have been permanently deleted.');
    } catch (err) {
      const msg = formatDeleteAccountError(err);
      setDeletionError(msg);
      showToast(msg);
    } finally {
      deletionInFlightRef.current = false;
      setDeletionBusy(false);
    }
  };

  const handleToggleUserActive = async (uid: string, nextActive: boolean) => {
    if (!adminAccess.isAdmin) {
      showToast('Admin authorization required.');
      return;
    }
    const previous = publicProfiles;
    setPublicProfiles((prev) => prev.map((p) => (p.uid === uid ? { ...p, isActive: nextActive } : p)));
    try {
      await toggleUserActiveStatus(uid, nextActive);
      showToast(nextActive ? 'Account reactivated.' : 'Account blocked.');
    } catch (err) {
      setPublicProfiles(previous);
      showToast(formatUserErrorMessage(err, 'Unable to update account status.'));
    }
  };

  const handleToggleOrgActive = async (orgId: string, nextActive: boolean) => {
    if (!adminAccess.isAdmin) {
      showToast('Admin authorization required.');
      return;
    }
    const target = organizations.find((o) => o.orgId === orgId);
    if (!target || target.isSeed) return;
    const previous = organizations;
    setOrganizations((prev) =>
      prev.map((o) => (o.orgId === orgId ? { ...o, isActive: nextActive } : o))
    );
    try {
      await toggleOrganizationActiveStatus(orgId, nextActive);
      showToast(nextActive ? 'Organization reactivated.' : 'Organization suspended.');
    } catch (err) {
      setOrganizations(previous);
      showToast(formatUserErrorMessage(err, 'Unable to update organization status.'));
    }
  };

  const handleDeleteOrg = async (orgId: string) => {
    if (!adminAccess.isAdmin) {
      showToast('Admin authorization required.');
      return;
    }
    const target = organizations.find((o) => o.orgId === orgId);
    if (!target || target.isSeed) {
      showToast('Sample preview organizations cannot be deleted.');
      return;
    }
    const previous = organizations;
    setOrganizations((prev) => prev.filter((o) => o.orgId !== orgId));
    try {
      await deleteOrganization(orgId);
      showToast('Organization removed.');
    } catch (err) {
      setOrganizations(previous);
      showToast(formatUserErrorMessage(err, 'Unable to remove organization.'));
    }
  };

  const handleResolveReport = async (reportId: string, status: ReportStatus) => {
    if (!adminAccess.isAdmin && !adminAccess.isModerator) {
      showToast('Moderator or admin authorization required.');
      return;
    }
    const previous = reports;
    setReports((prev) => prev.map((r) => (r.reportId === reportId ? { ...r, status } : r)));
    try {
      await resolveReport(reportId, status);
      showToast(`Report marked ${status}.`);
    } catch {
      setReports(previous);
      showToast('Unable to update report. Permission denied or offline.');
    }
  };

  const handleSaveSettings = async (next: PlatformSettings) => {
    if (!adminAccess.isAdmin) {
      showToast('Admin authorization required.');
      return;
    }
    try {
      await savePlatformSettings(next);
      setSettings(next);
    } catch {
      showToast('Unable to save platform settings. Permission denied or offline.');
      throw new Error('Platform settings save denied.');
    }
  };

  // Derived view helpers
  const followedOrgIds = useMemo(() => {
    const out = new Set<string>();
    for (const f of follows) {
      if (f.startsWith('org:')) out.add(f.slice(4));
    }
    return out;
  }, [follows]);

  const connectedOrPendingUids = useMemo(() => {
    const out = new Set<string>();
    for (const c of connections) {
      if (c.requesterUid !== currentUser?.uid) out.add(c.requesterUid);
      if (c.addresseeUid !== currentUser?.uid) out.add(c.addresseeUid);
    }
    return out;
  }, [connections, currentUser]);

  const suggestedProfiles = useMemo(
    () => rankSuggestedProfiles(publicProfiles, currentProfile, connectedOrPendingUids),
    [publicProfiles, currentProfile, connectedOrPendingUids]
  );

  const visibleFeedPosts = useMemo(
    () => filterFeedPosts(posts, hashtagFilter, ''),
    [posts, hashtagFilter]
  );

  const trendingHashtags = useMemo(() => computeTrendingHashtags(posts, 6), [posts]);
  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );
  const unreadMessages = useMemo(
    () => notifications.filter((n) => !n.isRead && n.type === 'message').length,
    [notifications]
  );
  const acceptedConnectionsCount = useMemo(
    () => connections.filter((c) => c.status === 'accepted').length,
    [connections]
  );

  const activeProfile = useMemo(() => {
    const uid = selectedProfileUid || currentUser?.uid;
    if (!uid) return null;
    if (currentProfile && currentProfile.uid === uid) return currentProfile;
    return publicProfiles.find((p) => p.uid === uid) ?? null;
  }, [selectedProfileUid, currentUser, currentProfile, publicProfiles]);

  const activeProfilePosts = useMemo(() => {
    if (!activeProfile) return [];
    return posts.filter((p) => p.authorUid === activeProfile.uid);
  }, [activeProfile, posts]);

  const ownAcceptedConnectionProfiles = useMemo(() => {
    if (!currentUser || !activeProfile || activeProfile.uid !== currentUser.uid) return [];
    return connections
      .filter((c) => c.status === 'accepted')
      .map((c) => {
        const other = c.requesterUid === currentUser.uid ? c.addresseeUid : c.requesterUid;
        return publicProfiles.find((p) => p.uid === other);
      })
      .filter((p): p is PublicProfile => Boolean(p));
  }, [currentUser, activeProfile, connections, publicProfiles]);

  const activeOrg = useMemo(() => {
    if (!selectedOrgId) return null;
    return organizations.find((o) => o.orgId === selectedOrgId) ?? null;
  }, [selectedOrgId, organizations]);

  const isMobileThreadRoute = activeView === 'messages' && Boolean(currentUser && activeRecipientUid);
  const showMobileBottomNav = shouldShowMobileBottomNav({
    isMobileThreadActive: isMobileThreadRoute,
  });

  const handleRetryFeed = () => {
    void loadPostsSection(true);
    if (profilesState.status === 'error') void loadProfilesSection(true);
    if (orgsState.status === 'error') void loadOrgsSection(true);
  };

  // Delegate PostCard actions through a ref so memoized PostCard instances do not
  // re-render on unrelated root state changes (search input, toasts, banner toggles).
  const postHandlersRef = useRef({
    onToggleLike: handleToggleLike,
    onLoadComments: handleLoadComments,
    onAddComment: handleAddComment,
    onDeleteComment: handleDeleteComment,
    onDeletePost: handleDeletePost,
    onOpenProfile: handleOpenProfile,
    onOpenOrg: handleOpenOrg,
    onReport: (targetType: ReportTargetType, targetId: string, targetLabel: string) =>
      setReportTarget({ targetType, targetId, targetLabel }),
  });
  postHandlersRef.current = {
    onToggleLike: handleToggleLike,
    onLoadComments: handleLoadComments,
    onAddComment: handleAddComment,
    onDeleteComment: handleDeleteComment,
    onDeletePost: handleDeletePost,
    onOpenProfile: handleOpenProfile,
    onOpenOrg: handleOpenOrg,
    onReport: (targetType: ReportTargetType, targetId: string, targetLabel: string) =>
      setReportTarget({ targetType, targetId, targetLabel }),
  };

  const stableToggleLike = useCallback((post: FeedPost) => {
    void postHandlersRef.current.onToggleLike(post);
  }, []);
  const stableLoadComments = useCallback((postId: string) => {
    void postHandlersRef.current.onLoadComments(postId);
  }, []);
  const stableAddComment = useCallback(
    (post: FeedPost, content: string) => postHandlersRef.current.onAddComment(post, content),
    []
  );
  const stableDeleteComment = useCallback((post: FeedPost, commentId: string) => {
    void postHandlersRef.current.onDeleteComment(post, commentId);
  }, []);
  const stableDeletePost = useCallback((postId: string) => {
    void postHandlersRef.current.onDeletePost(postId);
  }, []);
  const stableOpenProfile = useCallback((uid: string) => {
    postHandlersRef.current.onOpenProfile(uid);
  }, []);
  const stableOpenOrg = useCallback((orgId: string) => {
    postHandlersRef.current.onOpenOrg(orgId);
  }, []);
  const stableReport = useCallback(
    (targetType: ReportTargetType, targetId: string, targetLabel: string) => {
      postHandlersRef.current.onReport(targetType, targetId, targetLabel);
    },
    []
  );

  return (
    <div
      className={`min-h-screen flex flex-col bg-[#F4F7FB] text-[#0F172A] ${
        showMobileBottomNav
          ? cookieBannerVisible
            ? 'pb-[calc(7.5rem+env(safe-area-inset-bottom))] lg:pb-14'
            : 'pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pb-0'
          : cookieBannerVisible
            ? 'pb-20 sm:pb-14'
            : ''
      }`}
    >
      <TopNav
        activeView={activeView}
        searchQuery={globalSearchQuery}
        onSearchQueryChange={(q) => {
          setGlobalSearchQuery(q);
          if (activeView === 'search') {
            navigateTo({ view: 'search', searchQuery: q }, { replace: true, scrollTop: false });
          }
        }}
        onSearchSubmit={(q) => {
          setGlobalSearchQuery(q);
          navigateTo({ view: 'search', searchQuery: q });
        }}
        onNavigate={handleNavigate}
        isSignedIn={Boolean(currentUser)}
        isAdmin={isAdmin}
        profile={currentProfile}
        unreadNotifications={unreadNotifications}
        unreadMessages={unreadMessages}
        onSignIn={openRoleSignIn}
        onSignOut={handleSignOut}
        authLoading={authLoading}
      />

      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="bg-[#FEF3C7] border-b border-[#F59E0B]/40 text-[#92400E] px-4 py-2 text-xs font-medium flex items-center justify-center gap-2"
        >
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>You are offline. Viewing loaded content — posting and messaging require a connection.</span>
        </div>
      )}

      {currentUser && currentProfile?.isActive === false && (
        <div
          role="alert"
          className="bg-[#FEF2F2] border-b border-[#FCA5A5] text-[#991B1B] px-4 py-2.5 text-xs font-medium flex items-center justify-center gap-2 text-center"
        >
          <span>
            Your account is currently suspended. Creating posts, commenting, connecting, and editing
            your profile are disabled. Contact support to appeal.
          </span>
        </div>
      )}

      <div className="flex-1">
      <ErrorBoundary
        variant="inline"
        resetKey={`${activeView}:${selectedProfileUid ?? ''}:${selectedOrgId ?? ''}:${activeRecipientUid ?? ''}:${selectedBlogSlug ?? ''}`}
        onNavigateHome={() => navigateTo({ view: 'feed' })}
      >
      <Suspense fallback={<RouteSkeleton view={activeView} />}>

      {activeView === 'onboarding' && !authReady && (
        <div
          aria-busy="true"
          aria-label="Loading profile editor"
          className="max-w-[760px] mx-auto px-4 sm:px-6 py-10"
        >
          <div className="bg-white border border-[#DCE4EE] rounded-xl p-6 sm:p-8 space-y-6 animate-pulse">
            <div className="pb-6 border-b border-[#DCE4EE] space-y-2">
              <div className="h-7 w-48 rounded bg-[#E2EBF6]" />
              <div className="h-4 w-72 max-w-full rounded bg-[#EEF3F8]" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="h-10 rounded-lg bg-[#EEF3F8]" />
              <div className="h-10 rounded-lg bg-[#EEF3F8]" />
            </div>
            <div className="h-24 rounded-lg bg-[#EEF3F8]" />
          </div>
        </div>
      )}

      {activeView === 'onboarding' && authReady && !currentUser && (
        <main className="max-w-[600px] mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-[#0F172A]">Sign in to create your profile</h1>
          <p className="text-sm text-[#64748B]">
            Choose your account type and sign in with Google to complete onboarding.
          </p>
          <button
            type="button"
            onClick={openRoleSignIn}
            className="px-5 py-2.5 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] cursor-pointer"
          >
            Sign In with Google
          </button>
        </main>
      )}

      {activeView === 'onboarding' && authReady && currentUser && (() => {
        const gate = resolveOnboardingGateState({
          hasCurrentUser: true,
          profileStatus: currentProfileStatus,
          hasExistingProfile: Boolean(currentProfile && currentProfile.uid === currentUser.uid),
        });
        if (gate === 'loading') {
          return (
            <div
              aria-busy="true"
              aria-label="Loading profile editor"
              className="max-w-[760px] mx-auto px-4 sm:px-6 py-10"
            >
              <div className="bg-white border border-[#DCE4EE] rounded-xl p-6 sm:p-8 space-y-6 animate-pulse">
                <div className="pb-6 border-b border-[#DCE4EE] space-y-2">
                  <div className="h-7 w-48 rounded bg-[#E2EBF6]" />
                  <div className="h-4 w-72 max-w-full rounded bg-[#EEF3F8]" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="h-10 rounded-lg bg-[#EEF3F8]" />
                  <div className="h-10 rounded-lg bg-[#EEF3F8]" />
                </div>
                <div className="h-24 rounded-lg bg-[#EEF3F8]" />
              </div>
            </div>
          );
        }
        if (gate === 'error') {
          return (
            <main className="max-w-[600px] mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
              <h1 className="font-display text-xl font-bold text-[#0F172A]">
                Unable to load your profile
              </h1>
              <p className="text-sm text-[#64748B]">
                Please check your connection and try again so your existing profile settings are preserved.
              </p>
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => void loadCurrentUserProfile(currentUser.uid, authSeqRef.current)}
                  className="px-5 py-2.5 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] cursor-pointer"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo({ view: 'feed' })}
                  className="px-5 py-2.5 rounded-lg border border-[#CBD5E1] text-[#334155] text-sm font-medium hover:bg-[#F4F7FB] cursor-pointer"
                >
                  Back to Feed
                </button>
              </div>
            </main>
          );
        }
        const verifiedProfile =
          currentProfile && currentProfile.uid === currentUser.uid ? currentProfile : null;
        return (
          <OnboardingView
            key={buildProfileFormInstanceKey(currentUser.uid, verifiedProfile)}
            uid={currentUser.uid}
            email={currentUser.email || ''}
            initialRole={pendingRole}
            existingProfile={verifiedProfile}
            settings={settings}
            isSuspended={isSuspended}
            onComplete={handleCompleteOnboarding}
            onCancel={() =>
              navigateTo(
                verifiedProfile?.onboardingCompleted
                  ? { view: 'profile', profileUid: currentUser.uid }
                  : { view: 'feed' }
              )
            }
          />
        );
      })()}

      {activeView === 'feed' && (
        <FeedView
          profile={currentProfile}
          isSignedIn={Boolean(currentUser)}
          isAdmin={isAdmin}
          isSuspended={isSuspended}
          posts={visibleFeedPosts}
          likedPostIds={likedPostIds}
          commentsByPost={commentsByPost}
          suggestedProfiles={suggestedProfiles}
          suggestedOrgs={organizations}
          followedOrgIds={followedOrgIds}
          trendingHashtags={trendingHashtags}
          hashtagFilter={hashtagFilter}
          unreadNotifications={unreadNotifications}
          connectionsCount={acceptedConnectionsCount}
          connectionsLoading={connectionsLoading}
          loading={postsState.status === 'loading'}
          feedError={postsState.status === 'error' ? postsState.error : null}
          onRetryFeed={handleRetryFeed}
          hasMorePosts={postsHasMore}
          loadingMorePosts={postsLoadingMore}
          onLoadMorePosts={handleLoadMorePosts}
          onSetHashtagFilter={setHashtagFilter}
          onCreatePost={handleCreatePost}
          onToggleLike={stableToggleLike}
          onLoadComments={stableLoadComments}
          onAddComment={stableAddComment}
          onDeleteComment={stableDeleteComment}
          onDeletePost={stableDeletePost}
          onOpenProfile={stableOpenProfile}
          onOpenOrg={stableOpenOrg}
          onConnect={handleConnect}
          onToggleFollowOrg={(org) => handleToggleFollow('org', org.orgId)}
          onNavigate={(v) => handleNavigate(v)}
          onSignIn={openRoleSignIn}
          onReport={stableReport}
        />
      )}

      {activeView === 'network' && (
        <NetworkView
          isSignedIn={Boolean(currentUser)}
          currentUid={currentUser?.uid ?? null}
          isSuspended={isSuspended}
          allProfiles={publicProfiles}
          connections={connections}
          connectionsLoading={connectionsLoading}
          connectionsError={connectionsError}
          onRetryConnections={
            currentUser ? () => void loadUserConnectionsSection(currentUser.uid, authSeqRef.current) : undefined
          }
          profilesLoading={profilesState.status === 'loading'}
          profilesError={profilesState.status === 'error' ? profilesState.error : null}
          onRetryProfiles={() => void loadProfilesSection(true)}
          hasMoreProfiles={profilesHasMore}
          loadingMoreProfiles={profilesLoadingMore}
          onLoadMoreProfiles={handleLoadMoreProfiles}
          orgsLoading={orgsState.status === 'loading'}
          orgsError={orgsState.status === 'error' ? orgsState.error : null}
          onRetryOrgs={() => void loadOrgsSection(true)}
          hasMoreOrgs={orgsHasMore}
          loadingMoreOrgs={orgsLoadingMore}
          onLoadMoreOrgs={handleLoadMoreOrgs}
          suggestedProfiles={suggestedProfiles}
          organizations={organizations}
          followedOrgIds={followedOrgIds}
          onSignIn={openRoleSignIn}
          onOpenProfile={handleOpenProfile}
          onOpenOrg={handleOpenOrg}
          onSendRequest={handleConnect}
          onAcceptRequest={handleAcceptConnection}
          onRemoveConnection={handleRemoveConnection}
          onToggleFollowOrg={(org) => handleToggleFollow('org', org.orgId)}
          onMessage={handleStartMessage}
        />
      )}

      {activeView === 'search' && (
        <SearchView
          profiles={publicProfiles}
          organizations={organizations}
          jobs={jobs}
          settings={settings}
          followedOrgIds={followedOrgIds}
          isSignedIn={Boolean(currentUser)}
          currentUid={currentUser?.uid ?? null}
          isSuspended={isSuspended}
          connections={connections}
          connectionsLoading={connectionsLoading}
          hasMoreProfiles={profilesHasMore}
          loadingMoreProfiles={profilesLoadingMore}
          onLoadMoreProfiles={handleLoadMoreProfiles}
          hasMoreOrgs={orgsHasMore}
          loadingMoreOrgs={orgsLoadingMore}
          onLoadMoreOrgs={handleLoadMoreOrgs}
          hasMoreJobs={jobsHasMore}
          loadingMoreJobs={jobsLoadingMore}
          onLoadMoreJobs={handleLoadMoreJobs}
          onSignIn={openRoleSignIn}
          onOpenProfile={handleOpenProfile}
          onOpenOrg={handleOpenOrg}
          onConnect={handleConnect}
          onAcceptConnection={handleAcceptConnection}
          onRemoveConnection={handleRemoveConnection}
          onMessage={handleStartMessage}
          onToggleFollowOrg={(org) => handleToggleFollow('org', org.orgId)}
          externalQuery={globalSearchQuery}
          onExternalQueryChange={(q) => {
            setGlobalSearchQuery(q);
            navigateTo({ view: 'search', searchQuery: q }, { replace: true, scrollTop: false });
          }}
        />
      )}

      {activeView === 'organizations' && (
        <OrganizationsDirectoryView
          organizations={organizations}
          settings={settings}
          followedOrgIds={followedOrgIds}
          isSignedIn={Boolean(currentUser)}
          isSuspended={isSuspended}
          hasMore={orgsHasMore}
          loadingMore={orgsLoadingMore}
          onLoadMore={handleLoadMoreOrgs}
          onSignIn={openRoleSignIn}
          onOpenOrg={handleOpenOrg}
          onToggleFollowOrg={(org) => handleToggleFollow('org', org.orgId)}
          onCreateOrg={handleCreateOrg}
        />
      )}

      {activeView === 'org-detail' && !activeOrg && (() => {
        const orgDetailError =
          targetOrgError || (orgsState.status === 'error' ? orgsState.error : null);
        const showOrgSkeleton = shouldShowTargetDetailSkeleton({
          hasItem: false,
          isLoadingItem: targetOrgLoading,
          sectionStatus: orgsState.status,
          hasError: Boolean(orgDetailError),
        });
        if (showOrgSkeleton) {
          return <RouteSkeleton view="org-detail" />;
        }
        if (orgDetailError) {
          return (
            <main className="max-w-[600px] mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
              <h1 className="font-display text-xl font-bold text-[#0F172A]">
                Unable to load organization
              </h1>
              <p className="text-sm text-[#64748B]">{orgDetailError}</p>
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (selectedOrgId) missingOrgIdsRef.current.delete(selectedOrgId);
                    setTargetOrgError(null);
                    setTargetOrgRetryNonce((n) => n + 1);
                    void loadOrgsSection(true);
                  }}
                  className="px-5 py-2.5 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] cursor-pointer"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo({ view: 'organizations' })}
                  className="px-5 py-2.5 rounded-lg border border-[#CBD5E1] text-[#334155] text-sm font-medium hover:bg-[#F4F7FB] cursor-pointer"
                >
                  Browse Organizations
                </button>
              </div>
            </main>
          );
        }
        return (
          <main className="max-w-[1000px] mx-auto px-4 sm:px-6 py-16 text-center text-sm text-[#64748B]">
            <div className="space-y-3">
              <p>Organization not found.</p>
              <button
                type="button"
                onClick={() => navigateTo({ view: 'organizations' })}
                className="px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium cursor-pointer"
              >
                Browse Organizations
              </button>
            </div>
          </main>
        );
      })()}

      {activeView === 'org-detail' && activeOrg && (
        <OrganizationDetailView
          org={activeOrg}
          orgPosts={posts.filter((p) => p.orgId === activeOrg.orgId)}
          orgJobs={jobs.filter((j) => j.orgId === activeOrg.orgId)}
          orgPeople={publicProfiles.filter(
            (p) => (p.currentOrganization ?? '').toLowerCase() === activeOrg.name.toLowerCase()
          )}
          isFollowing={followedOrgIds.has(activeOrg.orgId)}
          isOrgOwnerOrAdmin={Boolean(
            currentUser && (activeOrg.ownerUid === currentUser.uid || isActiveOrgAdmin || isAdmin)
          )}
          isSignedIn={Boolean(currentUser)}
          isSuspended={isSuspended}
          currentUid={currentUser?.uid ?? null}
          isAdmin={isAdmin}
          settings={settings}
          likedPostIds={likedPostIds}
          commentsByPost={commentsByPost}
          onBack={() => navigateTo({ view: 'organizations' })}
          onToggleFollow={() => handleToggleFollow('org', activeOrg.orgId)}
          onCreateOrgPost={(content) => handleCreateOrgPost(activeOrg, content)}
          onCreateOrgJob={(input) => handleCreateJob(activeOrg, input)}
          onDeleteJob={handleDeleteJob}
          onToggleLike={stableToggleLike}
          onLoadComments={stableLoadComments}
          onAddComment={stableAddComment}
          onDeleteComment={stableDeleteComment}
          onDeletePost={stableDeletePost}
          onOpenProfile={stableOpenProfile}
          onReport={stableReport}
        />
      )}

      {activeView === 'jobs' && (
        <JobsView
          jobs={jobs}
          settings={settings}
          loading={jobsState.status === 'loading'}
          error={jobsState.status === 'error' ? jobsState.error : null}
          onRetry={() => void loadJobsSection(true)}
          hasMore={jobsHasMore}
          loadingMore={jobsLoadingMore}
          onLoadMore={handleLoadMoreJobs}
          onOpenOrg={handleOpenOrg}
        />
      )}

      {activeView === 'messages' && (
        <MessagingView
          isSignedIn={Boolean(currentUser)}
          currentUid={currentUser?.uid ?? null}
          currentProfile={currentProfile}
          isSuspended={isSuspended}
          allProfiles={publicProfiles}
          connections={connections}
          connectionsLoading={connectionsLoading}
          conversations={conversations}
          conversationsError={conversationsError}
          onRetryConversations={() => setConversationsRetryNonce((n) => n + 1)}
          activeRecipientUid={activeRecipientUid}
          messages={activeMessages}
          messagesLoading={messagesLoading}
          messagesError={messagesError}
          onRetryMessages={() => setMessagesRetryNonce((n) => n + 1)}
          hasOlderMessages={messagesHasMore}
          loadingOlderMessages={messagesLoadingOlder}
          onLoadOlderMessages={() => void handleLoadOlderMessages()}
          onSelectRecipient={handleSelectRecipient}
          onSendMessage={handleSendMessage}
          onConnect={handleConnect}
          onAcceptConnection={handleAcceptConnection}
          onNavigateNetwork={() => navigateTo({ view: 'network' })}
          onOpenProfile={handleOpenProfile}
          onSignIn={openRoleSignIn}
        />
      )}

      {activeView === 'blogs' && (
        <BlogsView
          selectedBlogSlug={selectedBlogSlug}
          onSelectBlogSlug={handleSelectBlogSlug}
          onNavigate={handleNavigate}
        />
      )}

      {activeView === 'profile' && !activeProfile && (() => {
        const isViewingOwn = Boolean(
          currentUser && (!selectedProfileUid || selectedProfileUid === currentUser.uid)
        );
        const hasOwnProfileError = isViewingOwn && currentProfileStatus === 'error';
        const isOwnProfileMissing = isViewingOwn && currentProfileStatus === 'missing';
        const showSkeleton =
          !hasOwnProfileError &&
          !isOwnProfileMissing &&
          !targetProfileError &&
          shouldShowProfileSkeleton({
            hasActiveProfile: false,
            authReady,
            isLoadingOwnProfile:
              isViewingOwn &&
              (currentProfileStatus === 'idle' || currentProfileStatus === 'loading'),
            isLoadingTargetProfile: targetProfileLoading,
            feedLoading: !isViewingOwn && (profilesState.status === 'idle' || profilesState.status === 'loading'),
          });
        if (showSkeleton) {
          return (
            <main
              aria-busy="true"
              aria-label="Loading profile"
              className="max-w-[1000px] mx-auto px-4 sm:px-6 py-6 lg:py-8 space-y-6"
            >
              <section className="bg-white border border-[#DCE4EE] rounded-xl overflow-hidden animate-pulse">
                <div className="h-36 sm:h-48 bg-[#E2EBF6]" />
                <div className="px-4 sm:px-6 pb-6">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 relative z-10 mb-4">
                    <div className="w-24 h-24 rounded-full bg-[#DCE4EE] ring-4 ring-white shrink-0" />
                    <div className="h-9 w-28 rounded-lg bg-[#E2EBF6]" />
                  </div>
                  <div className="h-7 w-52 max-w-full rounded bg-[#E2EBF6]" />
                  <div className="h-4 w-72 max-w-full rounded bg-[#EEF3F8] mt-2.5" />
                  <div className="h-4 w-60 max-w-full rounded bg-[#EEF3F8] mt-2" />
                </div>
                <div className="flex items-center gap-6 px-4 sm:px-6 py-3.5 border-t border-[#DCE4EE]">
                  <div className="h-4 w-24 rounded bg-[#E2EBF6]" />
                  <div className="h-4 w-16 rounded bg-[#EEF3F8]" />
                  <div className="h-4 w-24 rounded bg-[#EEF3F8]" />
                </div>
              </section>
              <section className="bg-white border border-[#DCE4EE] rounded-xl p-6 space-y-3 animate-pulse">
                <div className="h-5 w-20 rounded bg-[#E2EBF6]" />
                <div className="h-4 w-full rounded bg-[#EEF3F8]" />
                <div className="h-4 w-4/5 rounded bg-[#EEF3F8]" />
              </section>
            </main>
          );
        }
        if (hasOwnProfileError) {
          return (
            <main className="max-w-[600px] mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
              <h1 className="font-display text-xl font-bold text-[#0F172A]">
                Unable to load your profile
              </h1>
              <p className="text-sm text-[#64748B]">
                Please check your connection and retry. Your saved profile was not modified.
              </p>
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => void loadCurrentUserProfile(currentUser!.uid, authSeqRef.current)}
                  className="px-5 py-2.5 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] cursor-pointer"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo({ view: 'feed' })}
                  className="px-5 py-2.5 rounded-lg border border-[#CBD5E1] text-[#334155] text-sm font-medium hover:bg-[#F4F7FB] cursor-pointer"
                >
                  Back to Feed
                </button>
              </div>
            </main>
          );
        }
        if (isOwnProfileMissing) {
          return (
            <main className="max-w-[600px] mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
              <h1 className="font-display text-xl font-bold text-[#0F172A]">
                Finish setting up your profile
              </h1>
              <p className="text-sm text-[#64748B]">
                Your account is signed in, but your profile details have not been saved yet.
              </p>
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => navigateTo({ view: 'onboarding' })}
                  className="px-5 py-2.5 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] cursor-pointer"
                >
                  Complete Profile
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo({ view: 'feed' })}
                  className="px-5 py-2.5 rounded-lg border border-[#CBD5E1] text-[#334155] text-sm font-medium hover:bg-[#F4F7FB] cursor-pointer"
                >
                  Back to Feed
                </button>
              </div>
            </main>
          );
        }
        if (targetProfileError && !isViewingOwn) {
          return (
            <main className="max-w-[600px] mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
              <h1 className="font-display text-xl font-bold text-[#0F172A]">
                Unable to load profile
              </h1>
              <p className="text-sm text-[#64748B]">{targetProfileError}</p>
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (selectedProfileUid) {
                      missingProfileUidsRef.current.delete(selectedProfileUid);
                    }
                    setTargetProfileError(null);
                    setTargetProfileRetryNonce((n) => n + 1);
                  }}
                  className="px-5 py-2.5 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] cursor-pointer"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo({ view: 'network' })}
                  className="px-5 py-2.5 rounded-lg border border-[#CBD5E1] text-[#334155] text-sm font-medium hover:bg-[#F4F7FB] cursor-pointer"
                >
                  Browse Network
                </button>
              </div>
            </main>
          );
        }
        return (
          <main className="max-w-[1000px] mx-auto px-4 sm:px-6 py-16 text-center text-sm text-[#64748B]">
            <div className="space-y-3">
              <p>{currentUser ? 'Profile not found.' : 'Sign in to view your profile.'}</p>
              <button
                type="button"
                onClick={() => (currentUser ? navigateTo({ view: 'feed' }) : openRoleSignIn())}
                className="px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium cursor-pointer"
              >
                {currentUser ? 'Back to Feed' : 'Sign In'}
              </button>
            </div>
          </main>
        );
      })()}

      {activeView === 'profile' && activeProfile && (
        <ProfileView
          profile={activeProfile}
          isOwnProfile={Boolean(currentUser && activeProfile.uid === currentUser.uid)}
          isSignedIn={Boolean(currentUser)}
          isSuspended={isSuspended}
          currentUid={currentUser?.uid ?? null}
          isAdmin={isAdmin}
          connection={
            currentUser
              ? findConnectionBetween(connections, currentUser.uid, activeProfile.uid)
              : null
          }
          connectionsLoading={connectionsLoading}
          isFollowing={follows.has(`user:${activeProfile.uid}`)}
          authoredPosts={activeProfilePosts}
          connections={ownAcceptedConnectionProfiles}
          likedPostIds={likedPostIds}
          commentsByPost={commentsByPost}
          onEditProfile={() => navigateTo({ view: 'onboarding' })}
          onConnect={handleConnect}
          onAcceptConnection={handleAcceptConnection}
          onRemoveConnection={handleRemoveConnection}
          onToggleFollow={(uid) => handleToggleFollow('user', uid)}
          onToggleLike={stableToggleLike}
          onLoadComments={stableLoadComments}
          onAddComment={stableAddComment}
          onDeleteComment={stableDeleteComment}
          onDeletePost={stableDeletePost}
          onOpenProfile={stableOpenProfile}
          onOpenOrg={stableOpenOrg}
          onReport={stableReport}
          onMessage={handleStartMessage}
        />
      )}

      {activeView === 'notifications' && (
        <NotificationsView
          isSignedIn={Boolean(currentUser)}
          onSignIn={openRoleSignIn}
          notifications={notifications}
          hasMore={notifsHasMore}
          loadingMore={notifsLoadingMore}
          onLoadMore={handleLoadMoreNotifications}
          onMarkRead={handleMarkNotificationRead}
        />
      )}

      {activeView === 'settings' && (
        <SettingsView
          isSignedIn={Boolean(currentUser)}
          onSignIn={openRoleSignIn}
          profile={currentProfile}
          email={currentUser?.email ?? null}
          onEditProfile={() => navigateTo({ view: 'onboarding' })}
          onExportData={handleExportData}
          onDeleteAccount={handleDeleteAccount}
          onSignOut={handleSignOut}
          deletionJob={deletionJob}
          deletionError={deletionError}
          deletionBusy={deletionBusy}
        />
      )}

      {activeView === 'admin' && !isAdmin && (
        <main className="max-w-[600px] mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-[#0F172A]">Admin access required</h1>
          <p className="text-sm text-[#64748B]">
            {currentUser
              ? 'Your account does not have permission to access the moderation console.'
              : 'Sign in with an authorized administrator account to continue.'}
          </p>
          <button
            type="button"
            onClick={() => (currentUser ? navigateTo({ view: 'feed' }) : openRoleSignIn())}
            className="px-5 py-2.5 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] cursor-pointer"
          >
            {currentUser ? 'Back to Feed' : 'Sign In'}
          </button>
        </main>
      )}

      {activeView === 'admin' && isAdmin && (
        <AdminDashboardView
          profiles={publicProfiles}
          organizations={organizations}
          posts={posts}
          reports={reports}
          settings={settings}
          adminRole={adminAccess.role}
          canManagePlatform={adminAccess.isAdmin}
          hasMoreProfiles={profilesHasMore}
          loadingMoreProfiles={profilesLoadingMore}
          onLoadMoreProfiles={handleLoadMoreProfiles}
          hasMoreOrgs={orgsHasMore}
          loadingMoreOrgs={orgsLoadingMore}
          onLoadMoreOrgs={handleLoadMoreOrgs}
          hasMorePosts={postsHasMore}
          loadingMorePosts={postsLoadingMore}
          onLoadMorePosts={handleLoadMorePosts}
          hasMoreReports={reportsHasMore}
          loadingMoreReports={reportsLoadingMore}
          onLoadMoreReports={handleLoadMoreReports}
          onToggleUserActive={handleToggleUserActive}
          onToggleOrgActive={handleToggleOrgActive}
          onDeletePost={handleDeletePost}
          onDeleteOrg={handleDeleteOrg}
          onResolveReport={handleResolveReport}
          onSaveSettings={handleSaveSettings}
          onOpenProfile={handleOpenProfile}
          onOpenOrg={handleOpenOrg}
        />
      )}

      {(activeView === 'privacy' || activeView === 'terms' || activeView === 'cookies') && (
        <LegalPagesView
          page={activeView}
          onNavigate={handleNavigate}
          onOpenCookiePreferences={() => setCookieBannerVisible(true)}
        />
      )}

      </Suspense>
      </ErrorBoundary>
      </div>

      <div className={isMobileThreadRoute ? 'hidden md:block' : ''}>
        <Footer
          onNavigate={handleNavigate}
          onOpenCookiePreferences={() => setCookieBannerVisible(true)}
        />
      </div>

      <div className={isMobileThreadRoute ? 'hidden md:block' : ''}>
        <CookieConsentBanner
          visible={cookieBannerVisible}
          onChoose={handleCookieConsentChoice}
          onNavigate={handleNavigate}
        />
      </div>

      {showMobileBottomNav && (
        <MobileBottomNav
          activeView={activeView}
          isSignedIn={Boolean(currentUser)}
          profile={currentProfile}
          unreadMessages={unreadMessages}
          onNavigate={handleNavigate}
        />
      )}

      {reportTarget && (
        <ReportModal
          targetType={reportTarget.targetType}
          targetId={reportTarget.targetId}
          targetLabel={reportTarget.targetLabel}
          onClose={() => setReportTarget(null)}
          onSubmit={async (reason) => {
            await submitReport({ ...reportTarget, reason });
            showToast('Report submitted for admin review.');
          }}
        />
      )}

      <RoleSelectModal
        open={roleModalOpen}
        loading={authLoading}
        error={authError}
        onSelectRole={handleSignInWithRole}
        onClose={() => setRoleModalOpen(false)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed right-4 lg:right-5 z-50 px-4 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm shadow-lg max-w-[calc(100vw-2rem)] ${
            showMobileBottomNav
              ? cookieBannerVisible
                ? 'bottom-[calc(10.5rem+env(safe-area-inset-bottom))] lg:bottom-16'
                : 'bottom-[calc(4.25rem+env(safe-area-inset-bottom))] lg:bottom-5'
              : cookieBannerVisible
                ? 'bottom-28 sm:bottom-16'
                : 'bottom-5'
          }`}
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <HiiDoctorsApp />
    </ErrorBoundary>
  );
}
