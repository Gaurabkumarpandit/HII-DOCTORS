import {
  collection,
  collectionGroup,
  deleteDoc,
  deleteField,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { auth, db, functions, handleFirestoreError, OperationType } from '../firebase';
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
import {
  AccountDeletionError,
  clearDeletionCheckpointFromStorage,
  loadDeletionCheckpointFromStorage,
  runResumableAccountDeletion,
  saveDeletionCheckpointToStorage,
  type AccountDeletionDeps,
  type AccountDeletionOptions,
  type AccountDeletionResult,
  type DeletionCommentItem,
  type DeletionFollowItem,
  type DeletionLikeItem,
  type DeletionProgress,
} from '../utils/accountDeletion';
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
  isSafeApplicationLink,
  isSafeExternalUrl,
  isSafeMediaUrl,
  LIMITS,
  sanitizePlainText,
} from '../utils/validation';

export type PageCursor = QueryDocumentSnapshot<DocumentData> | null;

export interface PagedResult<T> {
  items: T[];
  cursor: PageCursor;
  hasMore: boolean;
}

function genId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function buildPagedResult<T>(
  docs: QueryDocumentSnapshot<DocumentData>[],
  pageSize: number
): PagedResult<T> {
  const hasMore = docs.length > pageSize;
  const pageDocs = hasMore ? docs.slice(0, pageSize) : docs;
  return {
    items: pageDocs.map((d) => d.data() as T),
    cursor: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
    hasMore,
  };
}

function isMissingIndexError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return msg.includes('requires an index') || msg.includes('failed-precondition');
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

export async function isCurrentUserOrgAdmin(orgId: string, uid?: string): Promise<boolean> {
  const targetUid = uid ?? auth.currentUser?.uid;
  if (!targetUid || !orgId || orgId.startsWith('seed_')) return false;
  try {
    const snap = await getDoc(doc(db, 'organizations', orgId, 'admins', targetUid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function fetchPublicProfilesPage(
  pageSize = 24,
  cursor: PageCursor = null
): Promise<PagedResult<PublicProfile>> {
  try {
    const constraints: QueryConstraint[] = [
      where('isPublic', '==', true),
      orderBy(documentId()),
      limit(pageSize + 1),
    ];
    if (cursor) constraints.push(startAfter(cursor));
    const snap = await getDocs(query(collection(db, 'profiles'), ...constraints));
    return buildPagedResult<PublicProfile>(snap.docs, pageSize);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'profiles');
  }
}

export async function fetchPublicProfiles(): Promise<PublicProfile[]> {
  return (await fetchPublicProfilesPage(100)).items;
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

  const rawPhoto = payload.photoUrl?.trim();
  const rawCover = payload.coverUrl?.trim();
  const rawWebsite = payload.contactWebsite?.trim();
  const rawLinkedIn = payload.linkedinUrl?.trim();

  if (rawPhoto && !isSafeMediaUrl(rawPhoto)) {
    throw new Error('Profile photo URL must start with https://');
  }
  if (rawCover && !isSafeMediaUrl(rawCover)) {
    throw new Error('Cover image URL must start with https://');
  }
  if (rawWebsite && !isSafeExternalUrl(rawWebsite)) {
    throw new Error('Website URL must start with https://');
  }
  if (rawLinkedIn && !isSafeExternalUrl(rawLinkedIn)) {
    throw new Error('LinkedIn URL must start with https://');
  }

  const docData: Record<string, unknown> = {
    uid,
    name: clampString(sanitizePlainText(payload.name, LIMITS.NAME_MAX), LIMITS.NAME_MAX),
    accountType: payload.accountType,
    isPublic: payload.isPublic ?? true,
    onboardingCompleted: payload.onboardingCompleted,
    updatedAt: serverTimestamp(),
  };

  if (isNew) {
    docData.isActive = true;
  }

  const applyOptionalUrl = (key: string, provided: string | undefined) => {
    if (provided === undefined) return;
    const trimmed = provided.trim();
    if (trimmed) {
      docData[key] = trimmed;
    } else if (!isNew) {
      docData[key] = deleteField();
    }
  };

  applyOptionalUrl('photoUrl', payload.photoUrl);
  applyOptionalUrl('coverUrl', payload.coverUrl);
  applyOptionalUrl('contactWebsite', payload.contactWebsite);
  applyOptionalUrl('linkedinUrl', payload.linkedinUrl);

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
  } else if (!isNew && 'surgeriesCount' in payload) {
    docData.surgeriesCount = deleteField();
  }

  if (payload.proceduresCount !== undefined && !Number.isNaN(Number(payload.proceduresCount))) {
    docData.proceduresCount = Math.max(0, Math.min(500000, Number(payload.proceduresCount)));
  } else if (!isNew && 'proceduresCount' in payload) {
    docData.proceduresCount = deleteField();
  }

  if (payload.otherMetricsLabel !== undefined) docData.otherMetricsLabel = sanitizePlainText(payload.otherMetricsLabel, 80);
  if (payload.otherMetricsCount !== undefined && !Number.isNaN(Number(payload.otherMetricsCount))) {
    docData.otherMetricsCount = Math.max(0, Math.min(1000000, Number(payload.otherMetricsCount)));
  } else if (!isNew && 'otherMetricsCount' in payload) {
    docData.otherMetricsCount = deleteField();
  }

  if (payload.skills !== undefined) docData.skills = payload.skills.slice(0, 15);
  if (payload.previousExperience !== undefined) docData.previousExperience = payload.previousExperience.slice(0, 10);
  if (payload.age !== undefined && !Number.isNaN(Number(payload.age))) {
    docData.age = Math.max(13, Math.min(120, Number(payload.age)));
  } else if (!isNew && 'age' in payload) {
    docData.age = deleteField();
  }
  if (payload.gender !== undefined) docData.gender = sanitizePlainText(payload.gender, 40);
  if (payload.location !== undefined) docData.location = sanitizePlainText(payload.location, LIMITS.LOCATION_MAX);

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

export async function fetchOrganizationsPage(
  pageSize = 24,
  cursor: PageCursor = null
): Promise<PagedResult<Organization>> {
  try {
    const constraints: QueryConstraint[] = [
      where('isPublic', '==', true),
      orderBy(documentId()),
      limit(pageSize + 1),
    ];
    if (cursor) constraints.push(startAfter(cursor));
    const snap = await getDocs(query(collection(db, 'organizations'), ...constraints));
    return buildPagedResult<Organization>(snap.docs, pageSize);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'organizations');
  }
}

export async function fetchOrganizations(): Promise<Organization[]> {
  return (await fetchOrganizationsPage(100)).items;
}

export async function fetchOrganizationById(orgId: string): Promise<Organization | null> {
  if (!orgId || orgId.startsWith('seed_')) return null;
  try {
    const snap = await getDoc(doc(db, 'organizations', orgId));
    return snap.exists() ? (snap.data() as Organization) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `organizations/${orgId}`);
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
  const trimmedWebsite = input.website?.trim();
  const trimmedCover = input.coverUrl?.trim();
  if (trimmedWebsite && !isSafeExternalUrl(trimmedWebsite)) {
    throw new Error('Website must start with https://');
  }
  if (trimmedCover && !isSafeMediaUrl(trimmedCover)) {
    throw new Error('Cover image URL must start with https://');
  }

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
  if (trimmedWebsite) data.website = trimmedWebsite;
  if (trimmedCover) data.coverUrl = trimmedCover;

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

export async function fetchFeedPostsPage(
  pageSize = 18,
  cursor: PageCursor = null
): Promise<PagedResult<FeedPost>> {
  try {
    const constraints: QueryConstraint[] = [
      where('isPublic', '==', true),
      orderBy('createdAt', 'desc'),
      orderBy(documentId(), 'desc'),
      limit(pageSize + 1),
    ];
    if (cursor) constraints.push(startAfter(cursor));
    const snap = await getDocs(query(collection(db, 'posts'), ...constraints));
    return buildPagedResult<FeedPost>(snap.docs, pageSize);
  } catch (error) {
    if (!isMissingIndexError(error)) {
      handleFirestoreError(error, OperationType.LIST, 'posts');
    }
    // Fallback without orderBy(documentId()) while composite index is being created.
    try {
      const constraints: QueryConstraint[] = [
        where('isPublic', '==', true),
        orderBy('createdAt', 'desc'),
        limit(pageSize + 1),
      ];
      if (cursor) constraints.push(startAfter(cursor));
      const snap = await getDocs(query(collection(db, 'posts'), ...constraints));
      return buildPagedResult<FeedPost>(snap.docs, pageSize);
    } catch (innerError) {
      if (!isMissingIndexError(innerError)) {
        handleFirestoreError(innerError, OperationType.LIST, 'posts');
      }
      try {
        const constraints: QueryConstraint[] = [
          where('isPublic', '==', true),
          limit(pageSize + 1),
        ];
        if (cursor) constraints.push(startAfter(cursor));
        const snap = await getDocs(query(collection(db, 'posts'), ...constraints));
        return buildPagedResult<FeedPost>(snap.docs, pageSize);
      } catch (fallbackError) {
        handleFirestoreError(fallbackError, OperationType.LIST, 'posts');
      }
    }
  }
}

export async function fetchFeedPosts(): Promise<FeedPost[]> {
  return (await fetchFeedPostsPage(40)).items;
}

export async function createFeedPost(input: {
  content: string;
  authorProfile: PublicProfile;
  asOrg?: Organization;
}): Promise<FeedPost> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in to share an update.');
  if (input.asOrg && !input.asOrg.isActive) {
    throw new Error('This organization is currently suspended and cannot publish posts.');
  }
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

export async function fetchUserLikedPostIds(
  uid: string,
  postIds: string[]
): Promise<Set<string>> {
  const liked = new Set<string>();
  const allowedIds = new Set(postIds.filter((id) => Boolean(id)));
  if (allowedIds.size === 0) return liked;

  // Prefer single indexed collectionGroup query over N individual getDoc reads.
  try {
    const snap = await getDocs(
      query(collectionGroup(db, 'likes'), where('likerUid', '==', uid), limit(250))
    );
    for (const d of snap.docs) {
      const postId = String((d.data() as { postId?: string }).postId ?? '');
      if (postId && allowedIds.has(postId)) {
        liked.add(postId);
      }
    }
    return liked;
  } catch (error) {
    if (!isMissingIndexError(error) && import.meta.env.DEV) {
      console.warn('Collection group likes lookup fell back to direct reads:', error);
    }
  }

  // Fallback when collectionGroup index on likes.likerUid is not yet enabled.
  const uniqueIds = Array.from(allowedIds);
  const chunkSize = 20;
  for (let i = 0; i < uniqueIds.length; i += chunkSize) {
    const chunk = uniqueIds.slice(i, i + chunkSize);
    const results = await Promise.all(
      chunk.map(async (postId) => {
        try {
          const snap = await getDoc(doc(db, 'posts', postId, 'likes', uid));
          return snap.exists() ? postId : null;
        } catch {
          return null;
        }
      })
    );
    for (const id of results) {
      if (id) liked.add(id);
    }
  }

  return liked;
}

export async function togglePostLike(
  postId: string,
  postAuthorUid: string,
  actorName: string
): Promise<{ liked: boolean; likesCount: number }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in to like posts.');
  const likeRef = doc(db, 'posts', postId, 'likes', uid);
  const postRef = doc(db, 'posts', postId);

  try {
    const result = await runTransaction(db, async (tx) => {
      const [likeSnap, postSnap] = await Promise.all([tx.get(likeRef), tx.get(postRef)]);
      if (!postSnap.exists()) {
        throw new Error('This post is no longer available.');
      }
      const postData = postSnap.data();
      if (postData.isActive === false) {
        throw new Error('This post is no longer active.');
      }
      const rawCount = Number(postData.likesCount ?? 0);
      const currentCount = Number.isFinite(rawCount) && rawCount >= 0 ? rawCount : 0;

      if (likeSnap.exists()) {
        const nextCount = Math.max(0, currentCount - 1);
        tx.delete(likeRef);
        tx.update(postRef, { likesCount: nextCount, updatedAt: serverTimestamp() });
        return { liked: false, likesCount: nextCount };
      }

      const nextCount = currentCount + 1;
      tx.set(likeRef, { likerUid: uid, postId, createdAt: serverTimestamp() });
      tx.update(postRef, { likesCount: nextCount, updatedAt: serverTimestamp() });
      return { liked: true, likesCount: nextCount };
    });

    if (result.liked && postAuthorUid && postAuthorUid !== uid && !postAuthorUid.startsWith('seed_')) {
      await createNotification({
        recipientUid: postAuthorUid,
        actorName,
        type: 'post_like',
        referenceId: postId,
        referenceType: 'post',
        message: `${actorName} liked your post.`,
      });
    }

    return result;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('no longer available') || error.message.includes('no longer active'))) {
      throw error;
    }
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
  const postRef = doc(db, 'posts', input.postId);
  const commentRef = doc(db, 'posts', input.postId, 'comments', commentId);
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
    await runTransaction(db, async (tx) => {
      const postSnap = await tx.get(postRef);
      if (!postSnap.exists()) {
        throw new Error('This post is no longer available.');
      }
      const postData = postSnap.data();
      if (postData.isActive === false) {
        throw new Error('Comments are closed for this post.');
      }
      const rawCount = Number(postData.commentsCount ?? 0);
      const currentCount = Number.isFinite(rawCount) && rawCount >= 0 ? rawCount : 0;

      tx.set(commentRef, data);
      tx.update(postRef, {
        commentsCount: currentCount + 1,
        lastCommentId: commentId,
        updatedAt: serverTimestamp(),
      });
    });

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
    if (error instanceof Error && (error.message.includes('no longer available') || error.message.includes('Comments are closed'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `posts/${input.postId}/comments/${commentId}`);
  }
}

export async function deletePostComment(
  postId: string,
  commentId: string
): Promise<{ commentsCount: number }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in to delete comments.');
  const postRef = doc(db, 'posts', postId);
  const commentRef = doc(db, 'posts', postId, 'comments', commentId);

  try {
    return await runTransaction(db, async (tx) => {
      const [postSnap, commentSnap] = await Promise.all([tx.get(postRef), tx.get(commentRef)]);
      if (!postSnap.exists()) {
        return { commentsCount: 0 };
      }
      const rawCount = Number(postSnap.data().commentsCount ?? 0);
      const currentCount = Number.isFinite(rawCount) && rawCount >= 0 ? rawCount : 0;
      if (!commentSnap.exists()) {
        return { commentsCount: currentCount };
      }
      const nextCount = Math.max(0, currentCount - 1);
      tx.delete(commentRef);
      tx.update(postRef, {
        commentsCount: nextCount,
        lastCommentId: commentId,
        updatedAt: serverTimestamp(),
      });
      return { commentsCount: nextCount };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `posts/${postId}/comments/${commentId}`);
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
      limit(150)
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
  if (targetUid.startsWith('seed_')) {
    throw new Error('This is a sample preview profile. Connect with registered members instead.');
  }
  enforceClientRateLimit('connection', uid);
  const connectionId = getConnectionId(uid, targetUid);
  const connRef = doc(db, 'connections', connectionId);
  const targetRef = doc(db, 'profiles', targetUid);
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
    await runTransaction(db, async (tx) => {
      const [existingSnap, targetSnap] = await Promise.all([tx.get(connRef), tx.get(targetRef)]);
      if (!targetSnap.exists() || targetSnap.data().isActive === false) {
        throw new Error('This member profile is not currently available for connections.');
      }
      if (existingSnap.exists()) {
        const existingStatus = existingSnap.data().status;
        if (existingStatus === 'accepted') {
          throw new Error('You are already connected with this member.');
        }
        throw new Error('A connection request is already pending.');
      }
      tx.set(connRef, data);
    });
    await createNotification({
      recipientUid: targetUid,
      actorName,
      type: 'connection_request',
      referenceId: connectionId,
      referenceType: 'network',
      message: `${actorName} sent you a connection request.`,
    });
    return { ...data, createdAt: Date.now(), updatedAt: Date.now() };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('already connected') ||
        error.message.includes('already pending') ||
        error.message.includes('not currently available'))
    ) {
      throw error;
    }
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
      limit(150)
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
  isFirestoreOrg: boolean,
  actorName?: string
): Promise<{ following: boolean; followersCount?: number }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in to follow.');
  if (targetType === 'user' && targetId === uid) {
    throw new Error('You cannot follow your own profile.');
  }
  if (targetId.startsWith('seed_')) {
    throw new Error('This is a sample preview item. Follow registered organizations or members instead.');
  }

  const followId = getFollowId(uid, targetType, targetId);
  const followRef = doc(db, 'follows', followId);

  try {
    if (targetType === 'org' && isFirestoreOrg) {
      const orgRef = doc(db, 'organizations', targetId);
      const orgFollowerRef = doc(db, 'organizations', targetId, 'followers', uid);

      const txResult = await runTransaction(db, async (tx) => {
        const [followSnap, followerSnap, orgSnap] = await Promise.all([
          tx.get(followRef),
          tx.get(orgFollowerRef),
          tx.get(orgRef),
        ]);

        const orgExists = orgSnap.exists();
        const orgData = orgExists ? orgSnap.data() : null;
        const rawCount = Number(orgData?.followersCount ?? 0);
        const currentCount = Number.isFinite(rawCount) && rawCount >= 0 ? rawCount : 0;

        if (currentlyFollowing || followerSnap.exists()) {
          if (followSnap.exists()) tx.delete(followRef);
          if (followerSnap.exists()) tx.delete(orgFollowerRef);
          if (orgExists && followerSnap.exists()) {
            const nextCount = Math.max(0, currentCount - 1);
            tx.update(orgRef, {
              followersCount: nextCount,
              updatedAt: serverTimestamp(),
            });
            return { following: false, followersCount: nextCount, ownerUid: null as string | null };
          }
          return { following: false, followersCount: orgExists ? currentCount : undefined, ownerUid: null as string | null };
        }

        if (!orgExists || orgData?.isActive === false) {
          throw new Error('This organization is not currently available to follow.');
        }

        const nextCount = currentCount + 1;
        tx.set(followRef, {
          followId,
          followerUid: uid,
          targetType: 'org',
          targetId,
          createdAt: serverTimestamp(),
        });
        tx.set(orgFollowerRef, {
          followerUid: uid,
          orgId: targetId,
          createdAt: serverTimestamp(),
        });
        tx.update(orgRef, {
          followersCount: nextCount,
          updatedAt: serverTimestamp(),
        });
        return {
          following: true,
          followersCount: nextCount,
          ownerUid: typeof orgData?.ownerUid === 'string' ? orgData.ownerUid : null,
        };
      });

      if (txResult.following && actorName && txResult.ownerUid && txResult.ownerUid !== uid && !txResult.ownerUid.startsWith('seed_')) {
        await createNotification({
          recipientUid: txResult.ownerUid,
          actorName,
          type: 'org_follow',
          referenceId: targetId,
          referenceType: 'org',
          message: `${actorName} started following your organization.`,
        });
      }

      return { following: txResult.following, followersCount: txResult.followersCount };
    }

    const txResult = await runTransaction(db, async (tx) => {
      const followSnap = await tx.get(followRef);
      if (currentlyFollowing || followSnap.exists()) {
        if (followSnap.exists()) tx.delete(followRef);
        return { following: false };
      }
      if (targetType === 'user') {
        const profileSnap = await tx.get(doc(db, 'profiles', targetId));
        if (!profileSnap.exists() || profileSnap.data().isActive === false) {
          throw new Error('This member profile is not currently available to follow.');
        }
      }
      tx.set(followRef, {
        followId,
        followerUid: uid,
        targetType,
        targetId,
        createdAt: serverTimestamp(),
      });
      return { following: true };
    });

    return txResult;
  } catch (error) {
    if (error instanceof Error && error.message.includes('not currently available')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `follows/${followId}`);
  }
}

export async function fetchJobsPage(
  pageSize = 24,
  cursor: PageCursor = null
): Promise<PagedResult<JobListing>> {
  try {
    const constraints: QueryConstraint[] = [
      where('isPublic', '==', true),
      where('isActive', '==', true),
      orderBy(documentId()),
      limit(pageSize + 1),
    ];
    if (cursor) constraints.push(startAfter(cursor));
    const snap = await getDocs(query(collection(db, 'jobs'), ...constraints));
    return buildPagedResult<JobListing>(snap.docs, pageSize);
  } catch (error) {
    if (!isMissingIndexError(error)) {
      handleFirestoreError(error, OperationType.LIST, 'jobs');
    }
    try {
      const constraints: QueryConstraint[] = [
        where('isPublic', '==', true),
        orderBy(documentId()),
        limit(pageSize + 1),
      ];
      if (cursor) constraints.push(startAfter(cursor));
      const snap = await getDocs(query(collection(db, 'jobs'), ...constraints));
      const res = buildPagedResult<JobListing>(snap.docs, pageSize);
      return { ...res, items: res.items.filter((j) => j.isActive !== false) };
    } catch (fallbackError) {
      handleFirestoreError(fallbackError, OperationType.LIST, 'jobs');
    }
  }
}

export async function fetchJobs(): Promise<JobListing[]> {
  return (await fetchJobsPage(100)).items;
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
  if (!input.org.isActive) {
    throw new Error('This organization is currently suspended and cannot post new jobs.');
  }
  const cleanLink = input.applicationLink?.trim();
  if (cleanLink && !isSafeApplicationLink(cleanLink)) {
    throw new Error('Enter a valid https:// link or email address.');
  }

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
  if (cleanLink) data.applicationLink = cleanLink;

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
  if (!uid || !input.recipientUid || input.recipientUid === uid) return;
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

export async function fetchNotificationsPage(
  uid: string,
  pageSize = 25,
  cursor: PageCursor = null
): Promise<PagedResult<AppNotification>> {
  try {
    const constraints: QueryConstraint[] = [
      where('recipientUid', '==', uid),
      orderBy('createdAt', 'desc'),
      orderBy(documentId(), 'desc'),
      limit(pageSize + 1),
    ];
    if (cursor) constraints.push(startAfter(cursor));
    const snap = await getDocs(query(collection(db, 'notifications'), ...constraints));
    return buildPagedResult<AppNotification>(snap.docs, pageSize);
  } catch (error) {
    if (!isMissingIndexError(error)) {
      handleFirestoreError(error, OperationType.LIST, 'notifications');
    }
    try {
      const constraints: QueryConstraint[] = [
        where('recipientUid', '==', uid),
        limit(pageSize + 1),
      ];
      if (cursor) constraints.push(startAfter(cursor));
      const snap = await getDocs(query(collection(db, 'notifications'), ...constraints));
      return buildPagedResult<AppNotification>(snap.docs, pageSize);
    } catch (fallbackError) {
      handleFirestoreError(fallbackError, OperationType.LIST, 'notifications');
    }
  }
}

export async function fetchNotifications(uid: string): Promise<AppNotification[]> {
  return (await fetchNotificationsPage(uid, 50)).items;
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

export async function fetchAdminReportsPage(
  pageSize = 30,
  cursor: PageCursor = null
): Promise<PagedResult<ModerationReport>> {
  try {
    const constraints: QueryConstraint[] = [
      orderBy(documentId()),
      limit(pageSize + 1),
    ];
    if (cursor) constraints.push(startAfter(cursor));
    const snap = await getDocs(query(collection(db, 'reports'), ...constraints));
    return buildPagedResult<ModerationReport>(snap.docs, pageSize);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reports');
  }
}

export async function fetchAdminReports(): Promise<ModerationReport[]> {
  return (await fetchAdminReportsPage(100)).items;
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

export async function toggleOrganizationActiveStatus(orgId: string, isActive: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'organizations', orgId), {
      isActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `organizations/${orgId}`);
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

function isPermissionDeniedError(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code?.toLowerCase() ?? '';
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    code === 'permission-denied' ||
    msg.includes('permission-denied') ||
    msg.includes('missing or insufficient permissions')
  );
}

export async function deleteOwnAccountData(
  uid: string,
  options?: AccountDeletionOptions & { onProgress?: (progress: DeletionProgress) => void }
): Promise<AccountDeletionResult> {
  const user = auth.currentUser;
  if (!user || user.uid !== uid) {
    throw new Error('You can only delete your own account data.');
  }

  // Keep doc references local to each fetched batch so accountDeletion.ts stays pure & memory stays bounded.
  const followRefById = new Map<string, ReturnType<typeof doc>>();
  const likeRefByKey = new Map<string, ReturnType<typeof doc>>();
  const commentRefByKey = new Map<string, ReturnType<typeof doc>>();

  const deps: AccountDeletionDeps = {
    countOwnedOrganizations: async (ownerUid) => {
      const snap = await getDocs(
        query(collection(db, 'organizations'), where('ownerUid', '==', ownerUid), limit(10))
      );
      return snap.size;
    },

    hasAdminRecord: async (targetUid) => {
      const snap = await getDoc(doc(db, 'admins', targetUid));
      return snap.exists();
    },

    fetchFollowsBatch: async (targetUid, batchSize) => {
      followRefById.clear();
      const snap = await getDocs(
        query(collection(db, 'follows'), where('followerUid', '==', targetUid), limit(batchSize))
      );
      return snap.docs.map((d) => {
        const data = d.data() as { targetType?: string; targetId?: string };
        followRefById.set(d.id, d.ref);
        return {
          id: d.id,
          targetType: data.targetType === 'org' ? 'org' : 'user',
          targetId: typeof data.targetId === 'string' && data.targetId.trim() ? data.targetId : undefined,
        } satisfies DeletionFollowItem;
      });
    },

    deleteUserFollowsBatch: async (items) => {
      if (items.length === 0) return;
      const batch = writeBatch(db);
      for (const item of items) {
        const ref = followRefById.get(item.id) ?? doc(db, 'follows', item.id);
        batch.delete(ref);
      }
      await batch.commit();
    },

    deleteOrgFollowTransaction: async (targetUid, item) => {
      const followRef = followRefById.get(item.id) ?? doc(db, 'follows', item.id);
      const orgId = item.targetId ?? '';
      if (!orgId) {
        await deleteDoc(followRef);
        return;
      }

      const orgRef = doc(db, 'organizations', orgId);
      const followerRef = doc(db, 'organizations', orgId, 'followers', targetUid);

      // Pre-read org outside the transaction strictly to distinguish a non-owned org
      // that was later made private (which rules forbid reading/updating) from transient failures.
      let preOrgSnap;
      try {
        preOrgSnap = await getDoc(orgRef);
      } catch (err) {
        if (isPermissionDeniedError(err)) {
          const followerSnap = await getDoc(followerRef);
          const batch = writeBatch(db);
          batch.delete(followRef);
          if (followerSnap.exists()) batch.delete(followerRef);
          await batch.commit();
          return;
        }
        throw err;
      }

      if (!preOrgSnap.exists()) {
        const followerSnap = await getDoc(followerRef);
        const batch = writeBatch(db);
        batch.delete(followRef);
        if (followerSnap.exists()) batch.delete(followerRef);
        await batch.commit();
        return;
      }

      // Never catch transaction failures with a bare deleteDoc — let retries and errors surface.
      await runTransaction(db, async (tx) => {
        const [followSnap, orgSnap, followerSnap] = await Promise.all([
          tx.get(followRef),
          tx.get(orgRef),
          tx.get(followerRef),
        ]);
        if (followSnap.exists()) {
          tx.delete(followRef);
        }
        if (followerSnap.exists()) {
          tx.delete(followerRef);
          if (orgSnap.exists()) {
            const rawCount = Number(orgSnap.data().followersCount ?? 0);
            const currentCount = Number.isFinite(rawCount) && rawCount >= 0 ? rawCount : 0;
            tx.update(orgRef, {
              followersCount: Math.max(0, currentCount - 1),
              updatedAt: serverTimestamp(),
            });
          }
        }
      });
    },

    fetchLikesBatch: async (targetUid, batchSize) => {
      likeRefByKey.clear();
      const snap = await getDocs(
        query(collectionGroup(db, 'likes'), where('likerUid', '==', targetUid), limit(batchSize))
      );
      return snap.docs.map((d) => {
        const data = d.data() as { postId?: string };
        const postId = String(data.postId || d.ref.parent.parent?.id || '');
        const item: DeletionLikeItem = { id: d.id, postId };
        likeRefByKey.set(`${postId}:${d.id}`, d.ref);
        return item;
      });
    },

    deleteLikeTransaction: async (targetUid, item) => {
      const key = `${item.postId}:${item.id}`;
      const likeRef = likeRefByKey.get(key) ?? (item.postId ? doc(db, 'posts', item.postId, 'likes', item.id) : null);
      if (!likeRef) {
        throw new Error(`Unable to resolve document reference for like ${item.id}.`);
      }
      if (!item.postId) {
        await deleteDoc(likeRef);
        return { decremented: false, skippedReason: 'malformed' };
      }

      const postRef = doc(db, 'posts', item.postId);

      let prePostSnap;
      try {
        prePostSnap = await getDoc(postRef);
      } catch (err) {
        if (isPermissionDeniedError(err)) {
          await deleteDoc(likeRef);
          return { decremented: false, skippedReason: 'post_private' };
        }
        throw err;
      }

      if (!prePostSnap.exists()) {
        await deleteDoc(likeRef);
        return { decremented: false, skippedReason: 'post_missing' };
      }
      const preData = prePostSnap.data();
      if (preData.isActive !== true) {
        await deleteDoc(likeRef);
        return { decremented: false, skippedReason: 'post_inactive' };
      }
      if (preData.isPublic !== true && preData.authorUid !== targetUid) {
        await deleteDoc(likeRef);
        return { decremented: false, skippedReason: 'post_private' };
      }

      // Strict atomic delete + likesCount decrement; never fall back to bare deleteDoc.
      return runTransaction(db, async (tx) => {
        const [postSnap, likeSnap] = await Promise.all([tx.get(postRef), tx.get(likeRef)]);
        if (!likeSnap.exists()) {
          return { decremented: false };
        }
        tx.delete(likeRef);
        if (!postSnap.exists()) {
          return { decremented: false, skippedReason: 'post_missing' as const };
        }
        if (postSnap.data().isActive !== true) {
          return { decremented: false, skippedReason: 'post_inactive' as const };
        }
        if (postSnap.data().isPublic !== true && postSnap.data().authorUid !== targetUid) {
          return { decremented: false, skippedReason: 'post_private' as const };
        }
        const rawCount = Number(postSnap.data().likesCount ?? 0);
        const currentCount = Number.isFinite(rawCount) && rawCount >= 0 ? rawCount : 0;
        tx.update(postRef, {
          likesCount: Math.max(0, currentCount - 1),
          updatedAt: serverTimestamp(),
        });
        return { decremented: true };
      });
    },

    fetchCommentsBatch: async (targetUid, batchSize) => {
      commentRefByKey.clear();
      const snap = await getDocs(
        query(collectionGroup(db, 'comments'), where('authorUid', '==', targetUid), limit(batchSize))
      );
      return snap.docs.map((d) => {
        const data = d.data() as { postId?: string; commentId?: string };
        const postId = String(data.postId || d.ref.parent.parent?.id || '');
        const commentId = String(data.commentId || d.id);
        const item: DeletionCommentItem = { id: d.id, postId, commentId };
        commentRefByKey.set(`${postId}:${commentId}`, d.ref);
        return item;
      });
    },

    deleteCommentTransaction: async (targetUid, item) => {
      const key = `${item.postId}:${item.commentId}`;
      const commentRef =
        commentRefByKey.get(key) ??
        (item.postId ? doc(db, 'posts', item.postId, 'comments', item.commentId) : null);
      if (!commentRef) {
        throw new Error(`Unable to resolve document reference for comment ${item.commentId}.`);
      }
      if (!item.postId) {
        await deleteDoc(commentRef);
        return { decremented: false, skippedReason: 'malformed' };
      }

      const postRef = doc(db, 'posts', item.postId);

      let prePostSnap;
      try {
        prePostSnap = await getDoc(postRef);
      } catch (err) {
        if (isPermissionDeniedError(err)) {
          await deleteDoc(commentRef);
          return { decremented: false, skippedReason: 'post_private' };
        }
        throw err;
      }

      if (!prePostSnap.exists()) {
        await deleteDoc(commentRef);
        return { decremented: false, skippedReason: 'post_missing' };
      }
      const preData = prePostSnap.data();
      if (preData.isActive !== true) {
        await deleteDoc(commentRef);
        return { decremented: false, skippedReason: 'post_inactive' };
      }
      if (preData.isPublic !== true && preData.authorUid !== targetUid) {
        await deleteDoc(commentRef);
        return { decremented: false, skippedReason: 'post_private' };
      }

      // Strict atomic delete + commentsCount decrement; never fall back to bare deleteDoc.
      return runTransaction(db, async (tx) => {
        const [postSnap, commentSnap] = await Promise.all([tx.get(postRef), tx.get(commentRef)]);
        if (!commentSnap.exists()) {
          return { decremented: false };
        }
        tx.delete(commentRef);
        if (!postSnap.exists()) {
          return { decremented: false, skippedReason: 'post_missing' as const };
        }
        if (postSnap.data().isActive !== true) {
          return { decremented: false, skippedReason: 'post_inactive' as const };
        }
        if (postSnap.data().isPublic !== true && postSnap.data().authorUid !== targetUid) {
          return { decremented: false, skippedReason: 'post_private' as const };
        }
        const rawCount = Number(postSnap.data().commentsCount ?? 0);
        const currentCount = Number.isFinite(rawCount) && rawCount >= 0 ? rawCount : 0;
        tx.update(postRef, {
          commentsCount: Math.max(0, currentCount - 1),
          lastCommentId: item.commentId,
          updatedAt: serverTimestamp(),
        });
        return { decremented: true };
      });
    },

    fetchPostIdsBatch: async (targetUid, batchSize) => {
      const snap = await getDocs(
        query(collection(db, 'posts'), where('authorUid', '==', targetUid), limit(batchSize))
      );
      return snap.docs.map((d) => d.id);
    },

    deletePostsBatch: async (postIds) => {
      if (postIds.length === 0) return;
      const batch = writeBatch(db);
      for (const postId of postIds) {
        batch.delete(doc(db, 'posts', postId));
      }
      await batch.commit();
    },

    fetchNotificationIdsBatch: async (targetUid, batchSize) => {
      const snap = await getDocs(
        query(collection(db, 'notifications'), where('recipientUid', '==', targetUid), limit(batchSize))
      );
      return snap.docs.map((d) => d.id);
    },

    deleteNotificationsBatch: async (notifIds) => {
      if (notifIds.length === 0) return;
      const batch = writeBatch(db);
      for (const notifId of notifIds) {
        batch.delete(doc(db, 'notifications', notifId));
      }
      await batch.commit();
    },

    fetchConnectionIdsBatch: async (targetUid, batchSize) => {
      const snap = await getDocs(
        query(collection(db, 'connections'), where('participantUids', 'array-contains', targetUid), limit(batchSize))
      );
      return snap.docs.map((d) => d.id);
    },

    deleteConnectionsBatch: async (connectionIds) => {
      if (connectionIds.length === 0) return;
      const batch = writeBatch(db);
      for (const connectionId of connectionIds) {
        batch.delete(doc(db, 'connections', connectionId));
      }
      await batch.commit();
    },

    finalizeProfileAndPrivateDocs: async (targetUid) => {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'profiles', targetUid));
      batch.delete(doc(db, 'usersPrivate', targetUid));
      await batch.commit();
    },

    onProgress: options?.onProgress,
    loadCheckpoint: loadDeletionCheckpointFromStorage,
    saveCheckpoint: saveDeletionCheckpointToStorage,
    clearCheckpoint: clearDeletionCheckpointFromStorage,
  };

  try {
    return await runResumableAccountDeletion(uid, deps, options);
  } catch (error) {
    if (error instanceof AccountDeletionError) {
      throw error;
    }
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

export interface MessageWindowUpdate {
  items: DirectMessage[];
  oldestCursor: PageCursor;
  hasMore: boolean;
}

export function subscribeConversationMessages(
  conversationId: string,
  onUpdate: (update: MessageWindowUpdate) => void,
  onError?: (err: unknown) => void,
  pageSize = 30
): Unsubscribe {
  const q = query(
    collection(db, 'conversations', conversationId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(pageSize + 1)
  );
  return onSnapshot(
    q,
    (snap) => {
      const hasMore = snap.docs.length > pageSize;
      const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
      const items = sortMessagesChronologically(
        pageDocs.map((d) => d.data() as DirectMessage)
      );
      const oldestCursor = pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null;
      onUpdate({ items, oldestCursor, hasMore });
    },
    (error) => {
      if (onError) onError(error);
      else if (import.meta.env.DEV) console.warn('Message subscription error:', error);
    }
  );
}

export async function fetchOlderConversationMessages(
  conversationId: string,
  beforeCursor: PageCursor,
  pageSize = 30
): Promise<MessageWindowUpdate> {
  if (!beforeCursor) {
    return { items: [], oldestCursor: null, hasMore: false };
  }
  try {
    const q = query(
      collection(db, 'conversations', conversationId, 'messages'),
      orderBy('createdAt', 'desc'),
      startAfter(beforeCursor),
      limit(pageSize + 1)
    );
    const snap = await getDocs(q);
    const hasMore = snap.docs.length > pageSize;
    const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    const items = sortMessagesChronologically(
      pageDocs.map((d) => d.data() as DirectMessage)
    );
    const oldestCursor = pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null;
    return { items, oldestCursor, hasMore };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `conversations/${conversationId}/messages`);
  }
}

export async function sendDirectMessage(input: {
  recipientUid: string;
  senderProfile: PublicProfile;
  content: string;
  conversationExists?: boolean;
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

  const connRef = doc(db, 'connections', conversationId);
  const convRef = doc(db, 'conversations', conversationId);
  const msgRef = doc(db, 'conversations', conversationId, 'messages', messageId);

  try {
    await runTransaction(db, async (tx) => {
      const [connSnap, convSnap] = await Promise.all([tx.get(connRef), tx.get(convRef)]);
      if (!connSnap.exists()) {
        throw new Error('You can only message accepted connections. Send a connection request first.');
      }
      if (connSnap.data().status !== 'accepted') {
        throw new Error('Messaging unlocks after the connection request is accepted.');
      }

      if (convSnap.exists()) {
        tx.update(convRef, {
          lastMessage: preview,
          lastSenderUid: uid,
          lastMessageAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(convRef, {
          conversationId,
          participantUids: sortedPair,
          lastMessage: preview,
          lastSenderUid: uid,
          lastMessageAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(msgRef, {
        messageId,
        conversationId,
        senderUid: uid,
        senderName,
        content: check.sanitized,
        createdAt: serverTimestamp(),
      });
    });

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
    if (
      error instanceof Error &&
      (error.message.includes('accepted connections') ||
        error.message.includes('connection request is accepted'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `conversations/${conversationId}/messages/${messageId}`);
  }
}

export type ServerDeletionJobStatus = 'pending' | 'processing' | 'failed' | 'completed';

export interface ServerDeletionJobCounts {
  userFollowsDeleted: number;
  orgFollowsDeleted: number;
  likesDeleted: number;
  commentsDeleted: number;
  postsDeleted: number;
  postSubdocsDeleted: number;
  notificationsReceivedDeleted: number;
  notificationsActorDeleted: number;
  connectionsDeleted: number;
  profileDeleted: boolean;
  privateDocDeleted: boolean;
  tokensRevoked: boolean;
  authUserDeleted: boolean;
}

export interface ServerAccountDeletionJob {
  uid: string;
  status: ServerDeletionJobStatus;
  phase: string;
  completedPhases: string[];
  counts: ServerDeletionJobCounts;
  attemptCount: number;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  orgDecision?: 'none' | 'blocked_has_orgs';
  blockedOrgIds?: string[];
  skippedCounterPostIds?: string[];
  updatedAtMs?: number;
  completedAtMs?: number | null;
}

export interface ServerDeleteAccountResponse {
  jobId: string;
  status: ServerDeletionJobStatus;
  phase: string;
  counts: ServerDeletionJobCounts;
  authUserDeleted: boolean;
  tokensRevoked: boolean;
  hasMoreWork?: boolean;
  blockedOrgIds: string[];
  skippedCounterPostIds: string[];
  completedAtMs: number | null;
  alreadyCompleted: boolean;
}

export async function requestServerAccountDeletion(options: {
  confirmPhrase: string;
  resume?: boolean;
}): Promise<ServerDeleteAccountResponse> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in before deleting your account.');
  }
  const callable = httpsCallable<
    { confirmPhrase: string; resume?: boolean },
    ServerDeleteAccountResponse
  >(functions, 'deleteAccount');
  const result = await callable({
    confirmPhrase: options.confirmPhrase,
    resume: Boolean(options.resume),
  });
  return result.data;
}

export function subscribeAccountDeletionJob(
  uid: string,
  onUpdate: (job: ServerAccountDeletionJob | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'accountDeletionJobs', uid),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(snap.data() as ServerAccountDeletionJob);
    },
    (error) => {
      if (onError) onError(error);
      else if (import.meta.env.DEV) console.warn('Deletion job subscription error:', error);
    }
  );
}

