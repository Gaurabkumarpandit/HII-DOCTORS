/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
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
import { ReportModal } from './components/ReportModal';
import { RoleSelectModal } from './components/RoleSelectModal';
import { TopNav } from './components/TopNav';
import {
  DEFAULT_PLATFORM_SETTINGS,
  SEED_COMMENTS,
  SEED_JOBS,
  SEED_ORGANIZATIONS,
  SEED_POSTS,
  SEED_PROFILES,
} from './data/seedData';
import { auth, googleProvider, testConnection } from './firebase';

const AdminDashboardView = lazy(() =>
  import('./components/AdminDashboardView').then((m) => ({ default: m.AdminDashboardView }))
);
const BlogsView = lazy(() =>
  import('./components/BlogsView').then((m) => ({ default: m.BlogsView }))
);
const JobsView = lazy(() =>
  import('./components/JobsView').then((m) => ({ default: m.JobsView }))
);
const LegalPagesView = lazy(() =>
  import('./components/LegalPagesView').then((m) => ({ default: m.LegalPagesView }))
);
const MessagingView = lazy(() =>
  import('./components/MessagingView').then((m) => ({ default: m.MessagingView }))
);
const NetworkView = lazy(() =>
  import('./components/NetworkView').then((m) => ({ default: m.NetworkView }))
);
const NotificationsView = lazy(() =>
  import('./components/NotificationsAndSettings').then((m) => ({ default: m.NotificationsView }))
);
const SettingsView = lazy(() =>
  import('./components/NotificationsAndSettings').then((m) => ({ default: m.SettingsView }))
);
const OnboardingView = lazy(() =>
  import('./components/OnboardingView').then((m) => ({ default: m.OnboardingView }))
);
const OrganizationsDirectoryView = lazy(() =>
  import('./components/OrganizationsView').then((m) => ({ default: m.OrganizationsDirectoryView }))
);
const OrganizationDetailView = lazy(() =>
  import('./components/OrganizationsView').then((m) => ({ default: m.OrganizationDetailView }))
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const SearchView = lazy(() =>
  import('./components/SearchView').then((m) => ({ default: m.SearchView }))
);
import {
  acceptConnectionRequest,
  addPostComment,
  createFeedPost,
  createJobListing,
  createOrganization,
  deleteJob,
  deleteOrganization,
  deleteOwnAccountData,
  deletePost,
  fetchAdminAccess,
  fetchAdminReports,
  fetchFeedPosts,
  fetchJobs,
  fetchNotifications,
  fetchOrganizations,
  fetchPlatformSettings,
  fetchPostComments,
  fetchPublicProfiles,
  fetchUserConnections,
  fetchUserFollows,
  fetchUserProfile,
  markNotificationRead,
  removeConnection,
  resolveReport,
  savePlatformSettings,
  sendConnectionRequest,
  sendDirectMessage,
  submitReport,
  subscribeConversationMessages,
  subscribeUserConversations,
  toggleFollow,
  togglePostLike,
  toggleUserActiveStatus,
  upsertUserProfile,
} from './services/hiidoctorsService';
import { DENIED_ADMIN_ACCESS } from './utils/adminAuth';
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
import { getConversationId } from './utils/messaging';
import {
  buildGdprExportPayload,
  computeTrendingHashtags,
  filterFeedPosts,
  getConnectionId,
  rankSuggestedProfiles,
} from './utils/validation';
import { applyDocumentSeo, resetDefaultSeo } from './utils/seoBlogs';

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
  const initialRoute = useMemo(() => {
    if (typeof window === 'undefined') {
      return { view: 'feed' as AppView, blogSlug: null as string | null };
    }
    const params = new URLSearchParams(window.location.search);
    const blogSlug = params.get('blog');
    if (blogSlug) return { view: 'blogs' as AppView, blogSlug };
    const viewParam = params.get('view');
    if (viewParam === 'blogs') return { view: 'blogs' as AppView, blogSlug: null };
    if (viewParam === 'messages') return { view: 'messages' as AppView, blogSlug: null };
    if (viewParam === 'network') return { view: 'network' as AppView, blogSlug: null };
    if (viewParam === 'jobs') return { view: 'jobs' as AppView, blogSlug: null };
    if (viewParam === 'privacy') return { view: 'privacy' as AppView, blogSlug: null };
    if (viewParam === 'terms') return { view: 'terms' as AppView, blogSlug: null };
    if (viewParam === 'cookies') return { view: 'cookies' as AppView, blogSlug: null };
    return { view: 'feed' as AppView, blogSlug: null };
  }, []);

  const [activeView, setActiveView] = useState<AppView>(initialRoute.view);
  const [selectedBlogSlug, setSelectedBlogSlug] = useState<string | null>(initialRoute.blogSlug);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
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
  const [adminAccess, setAdminAccess] = useState<AdminAccess>(DENIED_ADMIN_ACCESS);
  const [pendingRole, setPendingRole] = useState<AccountType>('doctor');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [publicProfiles, setPublicProfiles] = useState<PublicProfile[]>(SEED_PROFILES);
  const [organizations, setOrganizations] = useState<Organization[]>(SEED_ORGANIZATIONS);
  const [posts, setPosts] = useState<FeedPost[]>(SEED_POSTS);
  const [jobs, setJobs] = useState<JobListing[]>(SEED_JOBS);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, PostComment[]>>(SEED_COMMENTS);
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [feedLoading, setFeedLoading] = useState(false);

  const [connections, setConnections] = useState<ConnectionRecord[]>([]);
  const [follows, setFollows] = useState<Set<string>>(new Set());
  const [likedPostIds, setLikedPostIds] = useState<Set<string>>(new Set());
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeRecipientUid, setActiveRecipientUid] = useState<string | null>(null);
  const [activeMessages, setActiveMessages] = useState<DirectMessage[]>([]);

  const [selectedProfileUid, setSelectedProfileUid] = useState<string | null>(null);
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [hashtagFilter, setHashtagFilter] = useState('');
  const [reportTarget, setReportTarget] = useState<{
    targetType: ReportTargetType;
    targetId: string;
    targetLabel: string;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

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

  const isAdmin = adminAccess.isAdmin || adminAccess.isModerator;

  // Initial Firestore connectivity probe & public catalog load
  useEffect(() => {
    testConnection();
    let mounted = true;
    const loadPublic = async () => {
      setFeedLoading(true);
      try {
        const [liveProfiles, liveOrgs, livePosts, liveJobs, liveSettings] = await Promise.all([
          fetchPublicProfiles().catch(() => [] as PublicProfile[]),
          fetchOrganizations().catch(() => [] as Organization[]),
          fetchFeedPosts().catch(() => [] as FeedPost[]),
          fetchJobs().catch(() => [] as JobListing[]),
          fetchPlatformSettings().catch(() => null),
        ]);
        if (!mounted) return;
        setPublicProfiles(mergeByKey(SEED_PROFILES, liveProfiles, (p) => p.uid));
        setOrganizations(mergeByKey(SEED_ORGANIZATIONS, liveOrgs, (o) => o.orgId));
        const mergedPosts = mergeByKey(SEED_POSTS, livePosts, (p) => p.postId).sort(
          (a, b) => getTimestampValue(b.createdAt) - getTimestampValue(a.createdAt)
        );
        setPosts(mergedPosts);
        setJobs(mergeByKey(SEED_JOBS, liveJobs, (j) => j.jobId));
        if (liveSettings) setSettings(liveSettings);
      } finally {
        if (mounted) setFeedLoading(false);
      }
    };
    loadPublic();
    return () => {
      mounted = false;
    };
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      setAuthReady(true);
      if (!user) {
        setCurrentProfile(null);
        setAdminAccess(DENIED_ADMIN_ACCESS);
        setConnections([]);
        setFollows(new Set());
        setNotifications([]);
        setReports([]);
        setConversations([]);
        setActiveMessages([]);
        setActiveRecipientUid(null);
        return;
      }

      try {
        const [myProf, myConns, myFollows, myNotifs, myAdmin] = await Promise.all([
          fetchUserProfile(user.uid).catch(() => null),
          fetchUserConnections(user.uid).catch(() => [] as ConnectionRecord[]),
          fetchUserFollows(user.uid).catch(() => [] as string[]),
          fetchNotifications(user.uid).catch(() => [] as AppNotification[]),
          fetchAdminAccess(user.uid).catch(() => DENIED_ADMIN_ACCESS),
        ]);
        setCurrentProfile(myProf);
        setAdminAccess(myAdmin);
        setConnections(myConns);
        setFollows(new Set(myFollows));
        setNotifications(
          [...myNotifs].sort((a, b) => getTimestampValue(b.createdAt) - getTimestampValue(a.createdAt))
        );
        if (myProf) {
          setPublicProfiles((prev) => mergeByKey(prev, [myProf], (p) => p.uid));
          if (!myProf.onboardingCompleted) {
            setActiveView('onboarding');
          }
        } else {
          setActiveView('onboarding');
        }
        if (myAdmin.isAdmin || myAdmin.isModerator) {
          const liveReports = await fetchAdminReports().catch(() => [] as ModerationReport[]);
          setReports(liveReports);
        } else {
          setReports([]);
        }
      } catch (err) {
        if (import.meta.env.DEV) {
          console.warn('Error loading authenticated user data:', err);
        }
      }
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  // Real-time conversations subscription for signed-in user
  useEffect(() => {
    if (!currentUser?.uid) {
      setConversations([]);
      return;
    }
    const unsub = subscribeUserConversations(currentUser.uid, (list) => {
      setConversations(list);
    });
    return unsub;
  }, [currentUser?.uid]);

  // Real-time message thread subscription for active recipient
  useEffect(() => {
    if (!currentUser?.uid || !activeRecipientUid) {
      setActiveMessages([]);
      return;
    }
    const conversationId = getConversationId(currentUser.uid, activeRecipientUid);
    const hasConversation = conversations.some((c) => c.conversationId === conversationId);
    if (!hasConversation) {
      setActiveMessages([]);
      return;
    }
    const unsub = subscribeConversationMessages(conversationId, (msgs) => {
      setActiveMessages(msgs);
    });
    return unsub;
  }, [currentUser?.uid, activeRecipientUid, conversations]);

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
    setActiveView('feed');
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
    setPublicProfiles((prev) => mergeByKey(prev, [updated], (p) => p.uid));
    setActiveView('feed');
    showToast(isNew ? 'Profile created successfully.' : 'Profile updated.');
  };

  const handleNavigate = (view: AppView) => {
    if (view === 'profile') {
      if (!currentUser) {
        openRoleSignIn();
        return;
      }
      setSelectedProfileUid(currentUser.uid);
    }
    if (view === 'admin' && !isAdmin) {
      showToast('Admin access required.');
      return;
    }
    if (view !== 'blogs') {
      setSelectedBlogSlug(null);
    }
    if (typeof window !== 'undefined') {
      if (view === 'blogs' || view === 'privacy' || view === 'terms' || view === 'cookies') {
        window.history.replaceState({}, '', `${window.location.pathname}?view=${view}`);
      } else if (
        window.location.search.includes('blog=') ||
        window.location.search.includes('view=')
      ) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
      handleNavigate('messages');
      return;
    }
    setActiveRecipientUid(targetUid);
    handleNavigate('messages');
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
    const { conversation, message } = await sendDirectMessage({
      recipientUid,
      senderProfile: currentProfile,
      content,
      conversationExists,
    });
    setConversations((prev) => mergeByKey(prev, [conversation], (c) => c.conversationId));
    setActiveMessages((prev) => mergeByKey(prev, [message], (m) => m.messageId));
  };

  const handleSelectBlogSlug = (slug: string | null) => {
    setSelectedBlogSlug(slug);
    setActiveView('blogs');
    if (typeof window !== 'undefined') {
      const nextUrl = slug
        ? `${window.location.pathname}?blog=${encodeURIComponent(slug)}`
        : `${window.location.pathname}?view=blogs`;
      window.history.replaceState({}, '', nextUrl);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenProfile = (uid: string) => {
    setSelectedProfileUid(uid);
    setActiveView('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenOrg = (orgId: string) => {
    setSelectedOrgId(orgId);
    setActiveView('org-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCreatePost = async (content: string) => {
    if (!currentUser || !currentProfile) {
      showToast('Complete your profile before posting.');
      setActiveView('onboarding');
      return;
    }
    const created = await createFeedPost({ content, authorProfile: currentProfile });
    setPosts((prev) => [created, ...prev]);
    showToast('Update published to feed.');
  };

  const handleCreateOrgPost = async (org: Organization, content: string) => {
    if (!currentUser || !currentProfile) return;
    const created = await createFeedPost({ content, authorProfile: currentProfile, asOrg: org });
    setPosts((prev) => [created, ...prev]);
    showToast(`Published update as ${org.name}.`);
  };

  const handleToggleLike = async (post: FeedPost) => {
    if (!currentUser || !currentProfile) {
      openRoleSignIn();
      return;
    }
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
      try {
        await togglePostLike(post.postId, currentlyLiked, post.authorUid, currentProfile.name);
      } catch {
        // Revert optimistic update on error
        setLikedPostIds(likedPostIds);
        setPosts((prev) => prev.map((p) => (p.postId === post.postId ? post : p)));
        showToast('Could not update like. Check your connection or account status.');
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

  const handleDeletePost = async (postId: string) => {
    const prevPosts = posts;
    const target = posts.find((p) => p.postId === postId);
    setPosts((prev) => prev.filter((p) => p.postId !== postId));
    try {
      if (target && !target.isSeed) {
        await deletePost(postId);
      }
      showToast('Post removed.');
    } catch {
      setPosts(prevPosts);
      showToast('Unable to remove post right now.');
    }
  };

  const handleConnect = async (targetUid: string) => {
    if (!currentUser || !currentProfile) {
      openRoleSignIn();
      return;
    }
    if (targetUid === currentUser.uid) return;
    const existingId = getConnectionId(currentUser.uid, targetUid);
    if (connections.some((c) => c.connectionId === existingId)) {
      showToast('Connection already exists or is pending.');
      return;
    }
    try {
      const rec = await sendConnectionRequest(targetUid, currentProfile.name);
      setConnections((prev) => [rec, ...prev]);
      showToast('Connection request sent.');
    } catch {
      showToast('Unable to send connection request.');
    }
  };

  const handleAcceptConnection = async (conn: ConnectionRecord) => {
    if (!currentProfile) return;
    try {
      await acceptConnectionRequest(conn, currentProfile.name);
      setConnections((prev) =>
        prev.map((c) => (c.connectionId === conn.connectionId ? { ...c, status: 'accepted' } : c))
      );
      showToast('Connection accepted.');
    } catch {
      showToast('Unable to accept connection.');
    }
  };

  const handleRemoveConnection = async (connectionId: string) => {
    try {
      await removeConnection(connectionId);
      setConnections((prev) => prev.filter((c) => c.connectionId !== connectionId));
      showToast('Connection removed.');
    } catch {
      showToast('Unable to remove connection.');
    }
  };

  const handleToggleFollow = async (targetType: 'user' | 'org', targetId: string) => {
    if (!currentUser) {
      openRoleSignIn();
      return;
    }
    const key = `${targetType}:${targetId}`;
    const currently = follows.has(key);
    const prevFollows = follows;
    const prevOrgs = organizations;
    const next = new Set(follows);
    if (currently) next.delete(key);
    else next.add(key);
    setFollows(next);

    const org = targetType === 'org' ? organizations.find((o) => o.orgId === targetId) : undefined;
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
      await toggleFollow(targetType, targetId, currently, Boolean(org && !org.isSeed));
      showToast(currently ? 'Unfollowed.' : 'Now following.');
    } catch {
      setFollows(prevFollows);
      setOrganizations(prevOrgs);
      showToast('Unable to update follow status.');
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
    setSelectedOrgId(created.orgId);
    setActiveView('org-detail');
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
    } catch {
      setJobs(previous);
      showToast('Unable to remove job listing. Permission denied or offline.');
    }
  };

  const handleMarkNotificationRead = async (notif: AppNotification) => {
    if (!notif.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n.notifId === notif.notifId ? { ...n, isRead: true } : n))
      );
      await markNotificationRead(notif.notifId).catch(() => {});
    }
    if (notif.referenceType === 'network') setActiveView('network');
    else if (notif.referenceType === 'messages') {
      if (currentUser?.uid && notif.actorUid) {
        setActiveRecipientUid(notif.actorUid);
      }
      setActiveView('messages');
    } else if (notif.referenceType === 'org') handleOpenOrg(notif.referenceId);
    else if (notif.referenceType === 'job') setActiveView('jobs');
    else setActiveView('feed');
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

  const handleDeleteAccount = async () => {
    if (!currentUser) return;
    try {
      await deleteOwnAccountData(currentUser.uid);
      await signOut(auth);
      setPublicProfiles((prev) => prev.filter((p) => p.uid !== currentUser.uid));
      setActiveView('feed');
      showToast('Your account data has been removed.');
    } catch {
      showToast(
        currentProfile?.isActive === false
          ? 'Suspended accounts cannot self-delete. Contact support.'
          : 'Unable to delete account data right now. Please try again.'
      );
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
    } catch {
      setPublicProfiles(previous);
      showToast('Unable to update account status. Permission denied or offline.');
    }
  };

  const handleDeleteOrg = async (orgId: string) => {
    if (!adminAccess.isAdmin) {
      showToast('Admin authorization required.');
      return;
    }
    const target = organizations.find((o) => o.orgId === orgId);
    const previous = organizations;
    setOrganizations((prev) => prev.filter((o) => o.orgId !== orgId));
    try {
      if (target && !target.isSeed) await deleteOrganization(orgId);
      showToast('Organization removed.');
    } catch {
      setOrganizations(previous);
      showToast('Unable to remove organization. Permission denied or offline.');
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

  const activeOrg = useMemo(() => {
    if (!selectedOrgId) return null;
    return organizations.find((o) => o.orgId === selectedOrgId) ?? null;
  }, [selectedOrgId, organizations]);

  const isPublicInstantView =
    activeView === 'feed' ||
    activeView === 'blogs' ||
    activeView === 'privacy' ||
    activeView === 'terms' ||
    activeView === 'cookies';

  if (!authReady && !isPublicInstantView) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center">
        <p className="text-sm text-[#64748B]">Loading HIIDOCTORS...</p>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen flex flex-col bg-[#F4F7FB] text-[#0F172A] ${
        cookieBannerVisible ? 'pb-24 sm:pb-14' : ''
      }`}
    >
      <TopNav
        activeView={activeView}
        searchQuery={globalSearchQuery}
        onSearchQueryChange={(q) => setGlobalSearchQuery(q)}
        onSearchSubmit={(q) => {
          setGlobalSearchQuery(q);
          handleNavigate('search');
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
      <Suspense
        fallback={
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 text-center text-sm text-[#64748B]">
            Loading view...
          </div>
        }
      >

      {activeView === 'onboarding' && currentUser && (
        <OnboardingView
          uid={currentUser.uid}
          email={currentUser.email || ''}
          initialName={currentUser.displayName || ''}
          initialPhotoUrl={currentUser.photoURL || ''}
          initialRole={pendingRole}
          existingProfile={currentProfile}
          settings={settings}
          onComplete={handleCompleteOnboarding}
          onCancel={() => setActiveView(currentProfile?.onboardingCompleted ? 'profile' : 'feed')}
        />
      )}

      {activeView === 'feed' && (
        <FeedView
          profile={currentProfile}
          isSignedIn={Boolean(currentUser)}
          isAdmin={isAdmin}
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
          loading={feedLoading}
          onSetHashtagFilter={setHashtagFilter}
          onCreatePost={handleCreatePost}
          onToggleLike={handleToggleLike}
          onLoadComments={handleLoadComments}
          onAddComment={handleAddComment}
          onDeletePost={handleDeletePost}
          onOpenProfile={handleOpenProfile}
          onOpenOrg={handleOpenOrg}
          onConnect={handleConnect}
          onMessage={handleStartMessage}
          onToggleFollowOrg={(org) => handleToggleFollow('org', org.orgId)}
          onNavigate={(v) => handleNavigate(v)}
          onSignIn={openRoleSignIn}
          onReport={(targetType, targetId, targetLabel) =>
            setReportTarget({ targetType, targetId, targetLabel })
          }
        />
      )}

      {activeView === 'network' && (
        <NetworkView
          isSignedIn={Boolean(currentUser)}
          currentUid={currentUser?.uid ?? null}
          allProfiles={publicProfiles}
          connections={connections}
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
          onSignIn={openRoleSignIn}
          onOpenProfile={handleOpenProfile}
          onOpenOrg={handleOpenOrg}
          onConnect={handleConnect}
          onMessage={handleStartMessage}
          onToggleFollowOrg={(org) => handleToggleFollow('org', org.orgId)}
          externalQuery={globalSearchQuery}
          onExternalQueryChange={setGlobalSearchQuery}
        />
      )}

      {activeView === 'organizations' && (
        <OrganizationsDirectoryView
          organizations={organizations}
          settings={settings}
          followedOrgIds={followedOrgIds}
          isSignedIn={Boolean(currentUser)}
          onSignIn={openRoleSignIn}
          onOpenOrg={handleOpenOrg}
          onToggleFollowOrg={(org) => handleToggleFollow('org', org.orgId)}
          onCreateOrg={handleCreateOrg}
        />
      )}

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
            currentUser && (activeOrg.ownerUid === currentUser.uid || isAdmin)
          )}
          isSignedIn={Boolean(currentUser)}
          currentUid={currentUser?.uid ?? null}
          isAdmin={isAdmin}
          settings={settings}
          likedPostIds={likedPostIds}
          commentsByPost={commentsByPost}
          onBack={() => setActiveView('organizations')}
          onToggleFollow={() => handleToggleFollow('org', activeOrg.orgId)}
          onCreateOrgPost={(content) => handleCreateOrgPost(activeOrg, content)}
          onCreateOrgJob={(input) => handleCreateJob(activeOrg, input)}
          onDeleteJob={handleDeleteJob}
          onToggleLike={handleToggleLike}
          onLoadComments={handleLoadComments}
          onAddComment={handleAddComment}
          onDeletePost={handleDeletePost}
          onOpenProfile={handleOpenProfile}
          onReport={(targetType, targetId, targetLabel) =>
            setReportTarget({ targetType, targetId, targetLabel })
          }
        />
      )}

      {activeView === 'jobs' && (
        <JobsView jobs={jobs} settings={settings} onOpenOrg={handleOpenOrg} />
      )}

      {activeView === 'messages' && (
        <MessagingView
          isSignedIn={Boolean(currentUser)}
          currentUid={currentUser?.uid ?? null}
          currentProfile={currentProfile}
          allProfiles={publicProfiles}
          conversations={conversations}
          activeRecipientUid={activeRecipientUid}
          messages={activeMessages}
          onSelectRecipient={setActiveRecipientUid}
          onSendMessage={handleSendMessage}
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

      {activeView === 'profile' && activeProfile && (
        <ProfileView
          profile={activeProfile}
          isOwnProfile={Boolean(currentUser && activeProfile.uid === currentUser.uid)}
          isSignedIn={Boolean(currentUser)}
          currentUid={currentUser?.uid ?? null}
          isAdmin={isAdmin}
          connection={
            currentUser
              ? connections.find(
                  (c) => c.connectionId === getConnectionId(currentUser.uid, activeProfile.uid)
                ) ?? null
              : null
          }
          isFollowing={follows.has(`user:${activeProfile.uid}`)}
          authoredPosts={posts.filter((p) => p.authorUid === activeProfile.uid)}
          connections={
            currentUser && activeProfile.uid === currentUser.uid
              ? connections
                  .filter((c) => c.status === 'accepted')
                  .map((c) => {
                    const other = c.requesterUid === currentUser.uid ? c.addresseeUid : c.requesterUid;
                    return publicProfiles.find((p) => p.uid === other);
                  })
                  .filter((p): p is PublicProfile => Boolean(p))
              : publicProfiles.filter((p) => p.uid !== activeProfile.uid && p.isActive).slice(0, 4)
          }
          likedPostIds={likedPostIds}
          commentsByPost={commentsByPost}
          onEditProfile={() => setActiveView('onboarding')}
          onConnect={handleConnect}
          onAcceptConnection={handleAcceptConnection}
          onToggleFollow={(uid) => handleToggleFollow('user', uid)}
          onToggleLike={handleToggleLike}
          onLoadComments={handleLoadComments}
          onAddComment={handleAddComment}
          onDeletePost={handleDeletePost}
          onOpenProfile={handleOpenProfile}
          onOpenOrg={handleOpenOrg}
          onReport={(targetType, targetId, targetLabel) =>
            setReportTarget({ targetType, targetId, targetLabel })
          }
          onMessage={handleStartMessage}
        />
      )}

      {activeView === 'notifications' && (
        <NotificationsView
          notifications={notifications}
          onMarkRead={handleMarkNotificationRead}
        />
      )}

      {activeView === 'settings' && (
        <SettingsView
          profile={currentProfile}
          email={currentUser?.email ?? null}
          onEditProfile={() => setActiveView('onboarding')}
          onExportData={handleExportData}
          onDeleteAccount={handleDeleteAccount}
          onSignOut={handleSignOut}
        />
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
          onToggleUserActive={handleToggleUserActive}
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
      </div>

      <Footer
        onNavigate={handleNavigate}
        onOpenCookiePreferences={() => setCookieBannerVisible(true)}
      />

      <CookieConsentBanner
        visible={cookieBannerVisible}
        onChoose={handleCookieConsentChoice}
        onNavigate={handleNavigate}
      />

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
          className={`fixed right-5 z-50 px-4 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm shadow-lg ${
            cookieBannerVisible ? 'bottom-28 sm:bottom-16' : 'bottom-5'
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
