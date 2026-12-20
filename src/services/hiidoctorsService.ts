import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AccountType,
  AdminAccess,
  AppNotification,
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
} from '../types';
import { DENIED_ADMIN_ACCESS, resolveAdminAccess } from '../utils/adminAuth';
import { enforceClientRateLimit } from '../utils/rateLimit';
import {
  buildLastMessagePreview,
  getConversationId,
  sortConversationsByRecent,
  sortMessagesChronologically,
  validateMessageContent,
} from '../utils/messaging';
import {
  clampString,
  extractHashtags,
  getConnectionId,
  getFollowId,
  isSafeMediaUrl,
  LIMITS,
  sanitizePlainText,
} from '../utils/validation';

function genId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export async function fetchAdminAccess(uid: string): Promise<AdminAccess> {
  const user = auth.currentUser;
  if (!user || user.uid !== uid || !user.emailVerified) {
    return DENIED_ADMIN_ACCESS;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    if (!snap.exists()) return DENIED_ADMIN_ACCESS;
    return resolveAdminAccess(snap.data() as Record<string, unknown>);
  } catch {
    return DENIED_ADMIN_ACCESS;
  }
}

export async function fetchPublicProfiles(): Promise<PublicProfile[]> {
  try {
    const q = query(
      collection(db, 'profiles'),
      where('isPublic', '==', true),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PublicProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'profiles');
  }
}

export async function fetchUserProfile(uid: string): Promise<PublicProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'profiles', uid));
    return snap.exists() ? (snap.data() as PublicProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `profiles/${uid}`);
  }
}

export async function upsertUserProfile(
  uid: string,
  payload: Partial<PublicProfile> & { name: string; accountType: AccountType; onboardingCompleted: boolean },
  isNew: boolean,
  email?: string
): Promise<void> {
  const profileRef = doc(db, 'profiles', uid);
  const cleanPhoto = payload.photoUrl && isSafeMediaUrl(payload.photoUrl) ? payload.photoUrl.trim() : undefined;
  const cleanCover = payload.coverUrl && isSafeMediaUrl(payload.coverUrl) ? payload.coverUrl.trim() : undefined;
  const cleanWebsite = payload.contactWebsite && isSafeMediaUrl(payload.contactWebsite) ? payload.contactWebsite.trim() : undefined;
  const cleanLinkedIn = payload.linkedinUrl && isSafeMediaUrl(payload.linkedinUrl) ? payload.linkedinUrl.trim() : undefined;

  const docData: Record<string, unknown> = {
    uid,
    name: clampString(sanitizePlainText(payload.name, LIMITS.NAME_MAX), LIMITS.NAME_MAX),
    accountType: payload.accountType,
    isPublic: payload.isPublic ?? true,
    isActive: true,
    onboardingCompleted: payload.onboardingCompleted,
    updatedAt: serverTimestamp(),
  };

  if (cleanPhoto !== undefined) docData.photoUrl = cleanPhoto;
  if (cleanCover !== undefined) docData.coverUrl = cleanCover;
  if (payload.headline !== undefined) docData.headline = sanitizePlainText(payload.headline, LIMITS.HEADLINE_MAX);
  if (payload.currentPosition !== undefined) docData.currentPosition = sanitizePlainText(payload.currentPosition, LIMITS.POSITION_MAX);
  if (payload.currentOrganization !== undefined) docData.currentOrganization = sanitizePlainText(payload.currentOrganization, LIMITS.ORG_NAME_MAX);
  if (payload.specialty !== undefined) docData.specialty = sanitizePlainText(payload.specialty, 100);
  if (payload.subSpecialties !== undefined) docData.subSpecialties = payload.subSpecialties.slice(0, 10);
  if (payload.experienceYears !== undefined && !Number.isNaN(Number(payload.experienceYears))) {
    docData.experienceYears = Math.max(0, Math.min(80, Number(payload.experienceYears)));
  }
  if (payload.education !== undefined) docData.education = sanitizePlainText(payload.education, LIMITS.EDUCATION_MAX);
  if (payload.college !== undefined) docData.college = sanitizePlainText(payload.college, LIMITS.COLLEGE_MAX);
  if (payload.languages !== undefined) docData.languages = payload.languages.slice(0, 10);
  if (payload.about !== undefined) docData.about = sanitizePlainText(payload.about, LIMITS.ABOUT_MAX);
  if (payload.achievements !== undefined) docData.achievements = sanitizePlainText(payload.achievements, LIMITS.ACHIEVEMENTS_MAX);
  if (payload.surgeriesCount !== undefined && !Number.isNaN(Number(payload.surgeriesCount))) {
    docData.surgeriesCount = Math.max(0, Math.min(500000, Number(payload.surgeriesCount)));
  }
  if (payload.proceduresCount !== undefined && !Number.isNaN(Number(payload.proceduresCount))) {
    docData.proceduresCount = Math.max(0, Math.min(500000, Number(payload.proceduresCount)));
  }
  if (payload.otherMetricsLabel !== undefined) docData.otherMetricsLabel = sanitizePlainText(payload.otherMetricsLabel, 80);
  if (payload.otherMetricsCount !== undefined && !Number.isNaN(Number(payload.otherMetricsCount))) {
    docData.otherMetricsCount = Math.max(0, Math.min(1000000, Number(payload.otherMetricsCount)));
  }
  if (payload.skills !== undefined) docData.skills = payload.skills.slice(0, 15);
  if (payload.previousExperience !== undefined) docData.previousExperience = payload.previousExperience.slice(0, 10);
  if (cleanWebsite !== undefined) docData.contactWebsite = cleanWebsite;
  if (payload.age !== undefined && !Number.isNaN(Number(payload.age))) {
    docData.age = Math.max(13, Math.min(120, Number(payload.age)));
  }
  if (payload.gender !== undefined) docData.gender = sanitizePlainText(payload.gender, 40);
  if (payload.location !== undefined) docData.location = sanitizePlainText(payload.location, LIMITS.LOCATION_MAX);
  if (cleanLinkedIn !== undefined) docData.linkedinUrl = cleanLinkedIn;

  try {
    if (isNew) {
      const batch = writeBatch(db);
      batch.set(profileRef, {
        ...docData,
        connectionsCount: 0,
        followersCount: 0,
        createdAt: serverTimestamp(),
      });
      if (email) {
        batch.set(doc(db, 'usersPrivate', uid), {
          uid,
          email: email.slice(0, 200),
          termsAccepted: true,
          emailVerified: Boolean(auth.currentUser?.emailVerified),
          isDeactivated: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } else {
      await updateDoc(profileRef, docData);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `profiles/${uid}`);
  }
}

export async function fetchOrganizations(): Promise<Organization[]> {
  try {
    const q = query(
      collection(db, 'organizations'),
      where('isPublic', '==', true),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Organization);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'organizations');
  }
}

export async function createOrganization(input: {
  name: string;
  industry: string;
  description: string;
  location: string;
  website?: string;
  coverUrl?: string;
}): Promise<Organization> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in to create an organization.');
  const orgId = genId('org');
  const data: Record<string, unknown> = {
    orgId,
    name: sanitizePlainText(input.name, LIMITS.ORG_NAME_MAX),
    industry: sanitizePlainText(input.industry, 80),
    description: sanitizePlainText(input.description, 2000),
    location: sanitizePlainText(input.location, 160),
    ownerUid: uid,
    followersCount: 0,
    isPublic: true,
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.website && isSafeMediaUrl(input.website)) data.website = input.website.trim();
  if (input.coverUrl && isSafeMediaUrl(input.coverUrl)) data.coverUrl = input.coverUrl.trim();

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'organizations', orgId), data);
    batch.set(doc(db, 'organizations', orgId, 'admins', uid), {
      memberUid: uid,
      orgId,
      role: 'owner',
      addedByUid: uid,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return { ...(data as unknown as Organization), createdAt: Date.now(), updatedAt: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organizations/${orgId}`);
  }
}

export async function fetchFeedPosts(): Promise<FeedPost[]> {
  try {
    const q = query(
      collection(db, 'posts'),
      where('isPublic', '==', true),
      orderBy('createdAt', 'desc'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as FeedPost);
  } catch {
    // Fallback without orderBy in case composite index is still warming
    try {
      const q = query(
        collection(db, 'posts'),
        where('isPublic', '==', true),
        limit(60)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as FeedPost);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'posts');
    }
  }
}

export async function createFeedPost(input: {
  content: string;
  authorProfile: PublicProfile;
  asOrg?: Organization;
}): Promise<FeedPost> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in to share an update.');
  enforceClientRateLimit('post', uid);
  const postId = genId('post');
  const content = sanitizePlainText(input.content, LIMITS.POST_MAX);
  const hashtags = extractHashtags(content);
  const data: Record<string, unknown> = {
    postId,
    authorUid: uid,
    authorName: input.asOrg ? input.asOrg.name : input.authorProfile.name,
    authorHeadline: input.asOrg
      ? `${input.asOrg.industry} · ${input.asOrg.location}`
      : input.authorProfile.headline ||
        (input.authorProfile.accountType === 'doctor'
          ? input.authorProfile.specialty || 'Healthcare Professional'
          : input.authorProfile.location || 'General User'),
    authorAccountType: input.asOrg ? 'org' : input.authorProfile.accountType,
    content,
    hashtags,
    likesCount: 0,
    commentsCount: 0,
    isPublic: true,
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (!input.asOrg && input.authorProfile.photoUrl && isSafeMediaUrl(input.authorProfile.photoUrl)) {
    data.authorPhotoUrl = input.authorProfile.photoUrl;
  }
  if (input.asOrg) {
    data.orgId = input.asOrg.orgId;
    data.orgName = input.asOrg.name;
  }

  try {
    await setDoc(doc(db, 'posts', postId), data);
    return { ...(data as unknown as FeedPost), createdAt: Date.now(), updatedAt: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `posts/${postId}`);
  }
}

export async function togglePostLike(
  postId: string,
  currentlyLiked: boolean,
  postAuthorUid: string,
  actorName: string
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in to like posts.');
  const batch = writeBatch(db);
  const likeRef = doc(db, 'posts', postId, 'likes', uid);
  const postRef = doc(db, 'posts', postId);

  try {
    if (currentlyLiked) {
      batch.delete(likeRef);
      batch.update(postRef, { likesCount: increment(-1), updatedAt: serverTimestamp() });
    } else {
      batch.set(likeRef, { likerUid: uid, postId, createdAt: serverTimestamp() });
      batch.update(postRef, { likesCount: increment(1), updatedAt: serverTimestamp() });
    }
    await batch.commit();

    if (!currentlyLiked && postAuthorUid && postAuthorUid !== uid && !postAuthorUid.startsWith('seed_')) {
      await createNotification({
        recipientUid: postAuthorUid,
        actorName,
        type: 'post_like',
        referenceId: postId,
        referenceType: 'post',
        message: `${actorName} liked your post.`,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `posts/${postId}/likes/${uid}`);
  }
}

export async function fetchPostComments(postId: string): Promise<PostComment[]> {
  try {
    const q = query(
      collection(db, 'posts', postId, 'comments'),
      where('postId', '==', postId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PostComment);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `posts/${postId}/comments`);
  }
}

export async function addPostComment(input: {
  postId: string;
  postAuthorUid: string;
  content: string;
  authorProfile: PublicProfile;
}): Promise<PostComment> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in to comment.');
  enforceClientRateLimit('comment', uid);
  const commentId = genId('cmt');
  const data: Record<string, unknown> = {
    commentId,
    postId: input.postId,
    authorUid: uid,
    authorName: input.authorProfile.name,
    authorHeadline: input.authorProfile.headline || input.authorProfile.location || '',
    content: sanitizePlainText(input.content, LIMITS.COMMENT_MAX),
    createdAt: serverTimestamp(),
  };
  if (input.authorProfile.photoUrl && isSafeMediaUrl(input.authorProfile.photoUrl)) {
    data.authorPhotoUrl = input.authorProfile.photoUrl;
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'posts', input.postId, 'comments', commentId), data);
    batch.update(doc(db, 'posts', input.postId), {
      commentsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    if (input.postAuthorUid && input.postAuthorUid !== uid && !input.postAuthorUid.startsWith('seed_')) {
      await createNotification({
        recipientUid: input.postAuthorUid,
        actorName: input.authorProfile.name,
        type: 'post_comment',
        referenceId: input.postId,
        referenceType: 'post',
        message: `${input.authorProfile.name} commented on your post.`,
      });
    }
    return { ...(data as unknown as PostComment), createdAt: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `posts/${input.postId}/comments/${commentId}`);
  }
}

export async function deletePost(postId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'posts', postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `posts/${postId}`);
  }
}

export async function fetchUserConnections(uid: string): Promise<ConnectionRecord[]> {
  try {
    const q = query(
      collection(db, 'connections'),
      where('participantUids', 'array-contains', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ConnectionRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'connections');
  }
}

export async function sendConnectionRequest(targetUid: string, actorName: string): Promise<ConnectionRecord> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in to connect.');
  if (uid === targetUid) throw new Error('Cannot connect with yourself.');
  enforceClientRateLimit('connection', uid);
  const connectionId = getConnectionId(uid, targetUid);
  const data = {
    connectionId,
    requesterUid: uid,
    addresseeUid: targetUid,
    participantUids: [uid, targetUid].sort(),
    status: 'pending' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'connections', connectionId), data);
    if (!targetUid.startsWith('seed_')) {
      await createNotification({
        recipientUid: targetUid,
        actorName,
        type: 'connection_request',
        referenceId: connectionId,
        referenceType: 'network',
        message: `${actorName} sent you a connection request.`,
      });
    }
    return { ...data, createdAt: Date.now(), updatedAt: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `connections/${connectionId}`);
  }
}

export async function acceptConnectionRequest(conn: ConnectionRecord, actorName: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'connections', conn.connectionId), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
    if (!conn.requesterUid.startsWith('seed_')) {
      await createNotification({
        recipientUid: conn.requesterUid,
        actorName,
        type: 'connection_accept',
        referenceId: conn.connectionId,
        referenceType: 'network',
        message: `${actorName} accepted your connection request.`,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `connections/${conn.connectionId}`);
  }
}

export async function removeConnection(connectionId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'connections', connectionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `connections/${connectionId}`);
  }
}

export async function fetchUserFollows(uid: string): Promise<string[]> {
  try {
    const q = query(
      collection(db, 'follows'),
      where('followerUid', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const f = d.data() as { targetType: string; targetId: string };
      return `${f.targetType}:${f.targetId}`;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'follows');
  }
}

export async function toggleFollow(
  targetType: 'user' | 'org',
  targetId: string,
  currentlyFollowing: boolean,
  isFirestoreOrg: boolean
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in to follow.');
  const followId = getFollowId(uid, targetType, targetId);
  try {
    const batch = writeBatch(db);
    if (currentlyFollowing) {
      batch.delete(doc(db, 'follows', followId));
      if (targetType === 'org' && isFirestoreOrg) {
        batch.delete(doc(db, 'organizations', targetId, 'followers', uid));
        batch.update(doc(db, 'organizations', targetId), {
          followersCount: increment(-1),
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      batch.set(doc(db, 'follows', followId), {
        followId,
        followerUid: uid,
        targetType,
        targetId,
        createdAt: serverTimestamp(),
      });
      if (targetType === 'org' && isFirestoreOrg) {
        batch.set(doc(db, 'organizations', targetId, 'followers', uid), {
          followerUid: uid,
          orgId: targetId,
          createdAt: serverTimestamp(),
        });
        batch.update(doc(db, 'organizations', targetId), {
          followersCount: increment(1),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `follows/${followId}`);
  }
}

export async function fetchJobs(): Promise<JobListing[]> {
  try {
    const q = query(
      collection(db, 'jobs'),
      where('isPublic', '==', true),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as JobListing);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'jobs');
  }
}

export async function createJobListing(input: {
  org: Organization;
  title: string;
  department: string;
  specialty?: string;
  location: string;
  experienceRequired: string;
  description: string;
  applicationLink?: string;
}): Promise<JobListing> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in to post a job.');
  const jobId = genId('job');
  const data: Record<string, unknown> = {
    jobId,
    orgId: input.org.orgId,
    orgName: input.org.name,
    title: sanitizePlainText(input.title, 140),
    department: sanitizePlainText(input.department, 100),
    location: sanitizePlainText(input.location, 140),
    experienceRequired: sanitizePlainText(input.experienceRequired, 80),
    description: sanitizePlainText(input.description, LIMITS.JOB_DESC_MAX),
    createdByUid: uid,
    isPublic: true,
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.specialty) data.specialty = sanitizePlainText(input.specialty, 100);
  if (input.applicationLink) data.applicationLink = sanitizePlainText(input.applicationLink, 300);

  try {
    await setDoc(doc(db, 'jobs', jobId), data);
    return { ...(data as unknown as JobListing), createdAt: Date.now(), updatedAt: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `jobs/${jobId}`);
  }
}

export async function deleteJob(jobId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'jobs', jobId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `jobs/${jobId}`);
  }
}

export async function createNotification(input: {
  recipientUid: string;
  actorName: string;
  type: AppNotification['type'];
  referenceId: string;
  referenceType: AppNotification['referenceType'];
  message: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const notifId = genId('ntf');
  try {
    await setDoc(doc(db, 'notifications', notifId), {
      notifId,
      recipientUid: input.recipientUid,
      actorUid: uid,
      actorName: sanitizePlainText(input.actorName, 140),
      type: input.type,
      referenceId: input.referenceId,
      referenceType: input.referenceType,
      message: sanitizePlainText(input.message, 300),
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (import.meta.env.DEV) {
      console.warn('Notification skipped:', error);
    }
  }
}

export async function fetchNotifications(uid: string): Promise<AppNotification[]> {
  try {
    const q = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AppNotification);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'notifications');
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function submitReport(input: {
  targetType: ReportTargetType;
  targetId: string;
  targetLabel: string;
  reason: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in to submit a report.');
  enforceClientRateLimit('report', uid);
  const reportId = genId('rpt');
  try {
    await setDoc(doc(db, 'reports', reportId), {
      reportId,
      reporterUid: uid,
      targetType: input.targetType,
      targetId: input.targetId,
      targetLabel: sanitizePlainText(input.targetLabel, 160),
      reason: sanitizePlainText(input.reason, LIMITS.REPORT_REASON_MAX),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${reportId}`);
  }
}

export async function fetchAdminReports(): Promise<ModerationReport[]> {
  try {
    const q = query(collection(db, 'reports'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ModerationReport);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reports');
  }
}

export async function resolveReport(reportId: string, status: ReportStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function toggleUserActiveStatus(uid: string, isActive: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      isActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `profiles/${uid}`);
  }
}

export async function deleteOrganization(orgId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'organizations', orgId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `organizations/${orgId}`);
  }
}

export async function fetchPlatformSettings(): Promise<PlatformSettings | null> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'platform'));
    return snap.exists() ? (snap.data() as PlatformSettings) : null;
  } catch {
    return null;
  }
}

export async function savePlatformSettings(settings: PlatformSettings): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');
  try {
    await setDoc(doc(db, 'settings', 'platform'), {
      specialties: settings.specialties.slice(0, 50),
      industries: settings.industries.slice(0, 30),
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/platform');
  }
}

export async function deleteOwnAccountData(uid: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || user.uid !== uid) {
    throw new Error('You can only delete your own account data.');
  }
  try {
    const refsToDelete = [doc(db, 'profiles', uid), doc(db, 'usersPrivate', uid)];

    const [followsSnap, notifsSnap, connsSnap] = await Promise.all([
      getDocs(query(collection(db, 'follows'), where('followerUid', '==', uid), limit(100))).catch(() => null),
      getDocs(query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(100))).catch(() => null),
      getDocs(query(collection(db, 'connections'), where('participantUids', 'array-contains', uid), limit(100))).catch(() => null),
    ]);

    for (const snap of [followsSnap, notifsSnap, connsSnap]) {
      if (!snap) continue;
      for (const d of snap.docs) {
        refsToDelete.push(d.ref);
      }
    }

    // Delete in chunks well under Firestore's 500-write batch limit.
    for (let i = 0; i < refsToDelete.length; i += 400) {
      const batch = writeBatch(db);
      for (const ref of refsToDelete.slice(i, i + 400)) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `profiles/${uid}`);
  }
}

export function subscribeUserConversations(
  uid: string,
  onUpdate: (conversations: Conversation[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'conversations'),
    where('participantUids', 'array-contains', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as Conversation);
      onUpdate(sortConversationsByRecent(items));
    },
    (error) => {
      if (onError) onError(error);
      else if (import.meta.env.DEV) console.warn('Conversation subscription error:', error);
    }
  );
}

export function subscribeConversationMessages(
  conversationId: string,
  onUpdate: (messages: DirectMessage[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'conversations', conversationId, 'messages'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as DirectMessage);
      onUpdate(sortMessagesChronologically(items));
    },
    (error) => {
      if (onError) onError(error);
      else if (import.meta.env.DEV) console.warn('Message subscription error:', error);
    }
  );
}

export async function sendDirectMessage(input: {
  recipientUid: string;
  senderProfile: PublicProfile;
  content: string;
  conversationExists: boolean;
}): Promise<{ conversation: Conversation; message: DirectMessage }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in to send messages.');
  if (uid === input.recipientUid) throw new Error('Cannot message yourself.');
  enforceClientRateLimit('message', uid);

  const check = validateMessageContent(input.content);
  if (!check.valid) throw new Error(check.error || 'Message cannot be empty.');

  const sortedPair = [uid, input.recipientUid].sort() as [string, string];
  const conversationId = getConversationId(uid, input.recipientUid);
  const messageId = genId('msg');
  const senderName = sanitizePlainText(input.senderProfile.name || 'Member', 140);
  const preview = buildLastMessagePreview(check.sanitized);

  const convRef = doc(db, 'conversations', conversationId);
  const msgRef = doc(db, 'conversations', conversationId, 'messages', messageId);

  try {
    const batch = writeBatch(db);
    if (input.conversationExists) {
      batch.update(convRef, {
        lastMessage: preview,
        lastSenderUid: uid,
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(convRef, {
        conversationId,
        participantUids: sortedPair,
        lastMessage: preview,
        lastSenderUid: uid,
        lastMessageAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(msgRef, {
      messageId,
      conversationId,
      senderUid: uid,
      senderName,
      content: check.sanitized,
      createdAt: serverTimestamp(),
    });

    await batch.commit();

    if (!input.recipientUid.startsWith('seed_')) {
      await createNotification({
        recipientUid: input.recipientUid,
        actorName: senderName,
        type: 'message',
        referenceId: conversationId,
        referenceType: 'messages',
        message: `${senderName}: ${preview.slice(0, 120)}`,
      });
    }

    const now = Date.now();
    return {
      conversation: {
        conversationId,
        participantUids: sortedPair,
        lastMessage: preview,
        lastSenderUid: uid,
        lastMessageAt: now,
        createdAt: now,
        updatedAt: now,
      },
      message: {
        messageId,
        conversationId,
        senderUid: uid,
        senderName,
        content: check.sanitized,
        createdAt: now,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${conversationId}/messages/${messageId}`);
  }
}
