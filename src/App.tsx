/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AdminDashboardView } from './components/AdminDashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FeedView } from './components/FeedView';
import { JobsView } from './components/JobsView';
import { LandingView } from './components/LandingView';
import { NetworkView } from './components/NetworkView';
import { NotificationsView, SettingsView } from './components/NotificationsAndSettings';
import { OnboardingView } from './components/OnboardingView';
import { OrganizationDetailView, OrganizationsDirectoryView } from './components/OrganizationsView';
import { ProfileView } from './components/ProfileView';
import { ReportModal } from './components/ReportModal';
import { SearchView } from './components/SearchView';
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
  isCurrentUserAdmin,
  markNotificationRead,
  removeConnection,
  resolveReport,
  savePlatformSettings,
  sendConnectionRequest,
  submitReport,
  toggleFollow,
  togglePostLike,
  toggleUserActiveStatus,
  upsertUserProfile,
} from './services/hiidoctorsService';
import type {
  AccountType,
  AppNotification,
  AppView,
  ConnectionRecord,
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
  buildGdprExportPayload,
  computeTrendingHashtags,
  filterFeedPosts,
  getConnectionId,
  rankSuggestedProfiles,
} from './utils/validation';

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
  const shouldAutostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const [activeView, setActiveView] = useState<AppView>(shouldAutostart ? 'feed' : 'landing');
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [currentProfile, setCurrentProfile] = useState<PublicProfile | null>(null);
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

  const [selectedProfileUid, setSelectedProfileUid] = useState<string | null>(null);
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [hashtagFilter, setHashtagFilter] = useState('');
  const [reportTarget, setReportTarget] = useState<{
    targetType: ReportTargetType;
    targetId: string;
    targetLabel: string;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3200);
  };

  const isAdmin = useMemo(() => {
    void currentUser;
    return isCurrentUserAdmin();
  }, [currentUser]);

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
        setConnections([]);
        setFollows(new Set());
        setNotifications([]);
        setReports([]);
        return;
      }

      try {
        const [myProf, myConns, myFollows, myNotifs] = await Promise.all([
          fetchUserProfile(user.uid).catch(() => null),
          fetchUserConnections(user.uid).catch(() => [] as ConnectionRecord[]),
          fetchUserFollows(user.uid).catch(() => [] as string[]),
          fetchNotifications(user.uid).catch(() => [] as AppNotification[]),
        ]);
        setCurrentProfile(myProf);
        setConnections(myConns);
        setFollows(new Set(myFollows));
        setNotifications(
          [...myNotifs].sort((a, b) => getTimestampValue(b.createdAt) - getTimestampValue(a.createdAt))
        );
        if (myProf) {
          setPublicProfiles((prev) => mergeByKey(prev, [myProf], (p) => p.uid));
          if (!myProf.onboardingCompleted) {
            setActiveView('onboarding');
          } else if (activeView === 'landing' && !shouldAutostart) {
            setActiveView('feed');
          }
        } else {
          setActiveView('onboarding');
        }
        if (isCurrentUserAdmin()) {
          const liveReports = await fetchAdminReports().catch(() => [] as ModerationReport[]);
          setReports(liveReports);
        }
      } catch (err) {
        console.warn('Error loading authenticated user data:', err);
      }
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSignIn = async (role?: AccountType) => {
    if (role) setPendingRole(role);
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in was cancelled or blocked.';
      setAuthError(msg.includes('popup-closed') ? 'Sign-in popup closed before completing.' : msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveView('landing');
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
        handleSignIn();
        return;
      }
      setSelectedProfileUid(currentUser.uid);
    }
    if (view === 'admin' && !isAdmin) {
      showToast('Admin access required.');
      return;
    }
    setActiveView(view);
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

  const handleCreatePost = async (content: string, imageUrl?: string) => {
    if (!currentUser || !currentProfile) {
      showToast('Complete your profile before posting.');
      setActiveView('onboarding');
      return;
    }
    const created = await createFeedPost({ content, imageUrl, authorProfile: currentProfile });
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
      handleSignIn();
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
      handleSignIn();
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
    const target = posts.find((p) => p.postId === postId);
    setPosts((prev) => prev.filter((p) => p.postId !== postId));
    if (target && !target.isSeed) {
      await deletePost(postId);
    }
    showToast('Post removed.');
  };

  const handleConnect = async (targetUid: string) => {
    if (!currentUser || !currentProfile) {
      handleSignIn();
      return;
    }
    if (targetUid === currentUser.uid) return;
    const existingId = getConnectionId(currentUser.uid, targetUid);
    if (connections.some((c) => c.connectionId === existingId)) {
      showToast('Connection already exists or is pending.');
      return;
    }
    const rec = await sendConnectionRequest(targetUid, currentProfile.name);
    setConnections((prev) => [rec, ...prev]);
    showToast('Connection request sent.');
  };

  const handleAcceptConnection = async (conn: ConnectionRecord) => {
    if (!currentProfile) return;
    await acceptConnectionRequest(conn, currentProfile.name);
    setConnections((prev) =>
      prev.map((c) => (c.connectionId === conn.connectionId ? { ...c, status: 'accepted' } : c))
    );
    showToast('Connection accepted.');
  };

  const handleRemoveConnection = async (connectionId: string) => {
    await removeConnection(connectionId);
    setConnections((prev) => prev.filter((c) => c.connectionId !== connectionId));
    showToast('Connection removed.');
  };

  const handleToggleFollow = async (targetType: 'user' | 'org', targetId: string) => {
    if (!currentUser) {
      handleSignIn();
      return;
    }
    const key = `${targetType}:${targetId}`;
    const currently = follows.has(key);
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

    await toggleFollow(targetType, targetId, currently, Boolean(org && !org.isSeed));
    showToast(currently ? 'Unfollowed.' : 'Now following.');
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
    setJobs((prev) => prev.filter((j) => j.jobId !== jobId));
    if (target && !target.isSeed) await deleteJob(jobId);
    showToast('Job listing removed.');
  };

  const handleMarkNotificationRead = async (notif: AppNotification) => {
    if (!notif.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n.notifId === notif.notifId ? { ...n, isRead: true } : n))
      );
      await markNotificationRead(notif.notifId).catch(() => {});
    }
    if (notif.referenceType === 'network') setActiveView('network');
    else if (notif.referenceType === 'org') handleOpenOrg(notif.referenceId);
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
    await deleteOwnAccountData(currentUser.uid);
    await signOut(auth);
    setPublicProfiles((prev) => prev.filter((p) => p.uid !== currentUser.uid));
    setActiveView('landing');
    showToast('Your account data has been removed.');
  };

  const handleToggleUserActive = async (uid: string, nextActive: boolean) => {
    await toggleUserActiveStatus(uid, nextActive);
    setPublicProfiles((prev) => prev.map((p) => (p.uid === uid ? { ...p, isActive: nextActive } : p)));
    showToast(nextActive ? 'Account reactivated.' : 'Account blocked.');
  };

  const handleDeleteOrg = async (orgId: string) => {
    const target = organizations.find((o) => o.orgId === orgId);
    setOrganizations((prev) => prev.filter((o) => o.orgId !== orgId));
    if (target && !target.isSeed) await deleteOrganization(orgId);
    showToast('Organization removed.');
  };

  const handleResolveReport = async (reportId: string, status: ReportStatus) => {
    await resolveReport(reportId, status);
    setReports((prev) => prev.map((r) => (r.reportId === reportId ? { ...r, status } : r)));
    showToast(`Report marked ${status}.`);
  };

  const handleSaveSettings = async (next: PlatformSettings) => {
    await savePlatformSettings(next);
    setSettings(next);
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

  if (!authReady && activeView !== 'landing' && !shouldAutostart) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center">
        <p className="text-sm text-[#64748B]">Loading HIIDOCTORS...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-[#0F172A]">
      <TopNav
        activeView={activeView}
        onNavigate={handleNavigate}
        isSignedIn={Boolean(currentUser)}
        isAdmin={isAdmin}
        profile={currentProfile}
        unreadNotifications={unreadNotifications}
        onSignIn={() => handleSignIn()}
        onSignOut={handleSignOut}
        authLoading={authLoading}
      />

      {activeView === 'landing' && (
        <LandingView
          onSelectRole={(role) => handleSignIn(role)}
          onExploreNetwork={() => handleNavigate('feed')}
          authLoading={authLoading}
          authError={authError}
        />
      )}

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
          onToggleFollowOrg={(org) => handleToggleFollow('org', org.orgId)}
          onNavigate={(v) => handleNavigate(v)}
          onSignIn={() => handleSignIn()}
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
          onSignIn={() => handleSignIn()}
          onOpenProfile={handleOpenProfile}
          onOpenOrg={handleOpenOrg}
          onSendRequest={handleConnect}
          onAcceptRequest={handleAcceptConnection}
          onRemoveConnection={handleRemoveConnection}
          onToggleFollowOrg={(org) => handleToggleFollow('org', org.orgId)}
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
          onSignIn={() => handleSignIn()}
          onOpenProfile={handleOpenProfile}
          onOpenOrg={handleOpenOrg}
          onConnect={handleConnect}
          onToggleFollowOrg={(org) => handleToggleFollow('org', org.orgId)}
        />
      )}

      {activeView === 'organizations' && (
        <OrganizationsDirectoryView
          organizations={organizations}
          settings={settings}
          followedOrgIds={followedOrgIds}
          isSignedIn={Boolean(currentUser)}
          onSignIn={() => handleSignIn()}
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
          onToggleUserActive={handleToggleUserActive}
          onDeletePost={handleDeletePost}
          onDeleteOrg={handleDeleteOrg}
          onResolveReport={handleResolveReport}
          onSaveSettings={handleSaveSettings}
          onOpenProfile={handleOpenProfile}
          onOpenOrg={handleOpenOrg}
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

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm shadow-lg"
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
