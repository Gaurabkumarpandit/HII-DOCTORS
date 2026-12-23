import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createInitialJobRecord,
  executeServerAccountDeletion,
  ServerDeletionError,
  type AccountDeletionJobRecord,
  type DeleteAccountCallerAuth,
  type DeleteAccountStore,
  type FollowBatchItem,
  type OwnedOrgDependencySummary,
} from './deleteAccountCore';

interface FakePost {
  authorUid: string;
  isPublic: boolean;
  isActive: boolean;
  likesCount: number;
  commentsCount: number;
  likes: Map<string, { likerUid: string; postId: string }>;
  comments: Map<string, { commentId: string; authorUid: string; postId: string }>;
}

interface FakeNotification {
  notifId: string;
  recipientUid: string;
  actorUid: string;
}

interface FakeConversation {
  conversationId: string;
  participantUids: string[];
  messages: Array<{ messageId: string; senderUid: string; content: string }>;
}

interface FakeBackendState {
  nowMs: number;
  profiles: Map<string, { isActive: boolean }>;
  usersPrivate: Set<string>;
  admins: Set<string>;
  ownedOrgs: Map<string, OwnedOrgDependencySummary[]>;
  orgs: Map<string, { followersCount: number; isPublic: boolean; isActive: boolean; followers: Set<string> }>;
  follows: FollowBatchItem[];
  posts: Map<string, FakePost>;
  notifications: FakeNotification[];
  connections: Map<string, string[]>;
  conversations: Map<string, FakeConversation>;
  jobs: Map<string, AccountDeletionJobRecord>;
  revokedTokensFor: string[];
  deletedAuthUsers: string[];
  callOrder: string[];
}

function createState(overrides: Partial<FakeBackendState> = {}): FakeBackendState {
  return {
    nowMs: 1_700_000_000_000,
    profiles: new Map([['u1', { isActive: true }]]),
    usersPrivate: new Set(['u1']),
    admins: new Set(),
    ownedOrgs: new Map(),
    orgs: new Map(),
    follows: [],
    posts: new Map(),
    notifications: [],
    connections: new Map(),
    conversations: new Map(),
    jobs: new Map(),
    revokedTokensFor: [],
    deletedAuthUsers: [],
    callOrder: [],
    ...overrides,
  };
}

function freshAuth(uid = 'u1', nowMs = 1_700_000_000_000): DeleteAccountCallerAuth {
  return {
    uid,
    emailVerified: true,
    authTimeSeconds: Math.floor(nowMs / 1000) - 30,
  };
}

function createStore(
  state: FakeBackendState,
  hooks: Partial<DeleteAccountStore> = {}
): DeleteAccountStore {
  return {
    nowMs: () => state.nowMs,
    sleep: async () => {},
    generateLockToken: () => `lock_${Math.random().toString(36).slice(2, 10)}`,

    getProfileIsActive: async (uid) => {
      const p = state.profiles.get(uid);
      return p ? p.isActive : null;
    },

    hasAdminRecord: async (uid) => state.admins.has(uid),

    listOwnedOrganizations: async (uid) => state.ownedOrgs.get(uid) ?? [],

    acquireJobLock: async ({ uid, requestedByUid, authTimeSeconds, lockToken, nowMs, lockLeaseMs }) => {
      const existing = state.jobs.get(uid);
      if (existing?.status === 'completed') {
        return { outcome: 'completed', job: structuredClone(existing) };
      }
      if (existing?.status === 'processing' && (existing.lockExpiresAtMs ?? 0) > nowMs) {
        return { outcome: 'locked', job: structuredClone(existing) };
      }
      const base = existing ? structuredClone(existing) : createInitialJobRecord(uid, requestedByUid, authTimeSeconds, nowMs);
      const acquired: AccountDeletionJobRecord = {
        ...base,
        status: 'processing',
        requestedByUid,
        authTimeSeconds,
        attemptCount: base.attemptCount + 1,
        lockToken,
        lockExpiresAtMs: nowMs + lockLeaseMs,
        lastErrorCode: null,
        lastErrorMessage: null,
        updatedAtMs: nowMs,
      };
      state.jobs.set(uid, structuredClone(acquired));
      return { outcome: 'acquired', job: acquired };
    },

    saveJobProgress: async (job) => {
      state.jobs.set(job.uid, structuredClone(job));
    },

    fetchFollowsBatch: async (_uid, batchSize) => state.follows.slice(0, batchSize),

    deleteUserFollowsBatch: async (ids) => {
      const set = new Set(ids);
      state.follows = state.follows.filter((f) => !set.has(f.id));
    },

    deleteOrgFollowTransaction: async (uid, item) => {
      const idx = state.follows.findIndex((f) => f.id === item.id);
      if (idx !== -1) state.follows.splice(idx, 1);
      if (item.targetId) {
        const org = state.orgs.get(item.targetId);
        if (org && org.followers.has(uid)) {
          org.followers.delete(uid);
          org.followersCount = Math.max(0, org.followersCount - 1);
        }
      }
    },

    fetchLikesBatch: async (uid, batchSize) => {
      const found: Array<{ path: string; postId: string; likerUid: string }> = [];
      for (const [postId, post] of state.posts.entries()) {
        for (const [likerUid, like] of post.likes.entries()) {
          if (like.likerUid === uid) {
            found.push({ path: `posts/${postId}/likes/${likerUid}`, postId, likerUid });
            if (found.length >= batchSize) return found;
          }
        }
      }
      return found;
    },

    deleteLikeTransaction: async (item) => {
      const post = state.posts.get(item.postId);
      if (!post) return { decremented: false, skippedReason: 'post_missing' };
      if (!post.likes.has(item.likerUid)) return { decremented: false, skippedReason: 'already_deleted' };
      post.likes.delete(item.likerUid);
      if (!post.isActive) return { decremented: false, skippedReason: 'post_inactive' };
      post.likesCount = Math.max(0, post.likesCount - 1);
      return { decremented: true };
    },

    fetchCommentsBatch: async (uid, batchSize) => {
      const found: Array<{ path: string; postId: string; commentId: string; authorUid: string }> = [];
      for (const [postId, post] of state.posts.entries()) {
        for (const [commentId, comment] of post.comments.entries()) {
          if (comment.authorUid === uid) {
            found.push({ path: `posts/${postId}/comments/${commentId}`, postId, commentId, authorUid: uid });
            if (found.length >= batchSize) return found;
          }
        }
      }
      return found;
    },

    deleteCommentTransaction: async (item) => {
      const post = state.posts.get(item.postId);
      if (!post) return { decremented: false, skippedReason: 'post_missing' };
      if (!post.comments.has(item.commentId)) return { decremented: false, skippedReason: 'already_deleted' };
      post.comments.delete(item.commentId);
      if (!post.isActive) return { decremented: false, skippedReason: 'post_inactive' };
      post.commentsCount = Math.max(0, post.commentsCount - 1);
      return { decremented: true };
    },

    fetchPostIdsBatch: async (uid, batchSize) => {
      const ids: string[] = [];
      for (const [postId, post] of state.posts.entries()) {
        if (post.authorUid === uid) {
          ids.push(postId);
          if (ids.length >= batchSize) break;
        }
      }
      return ids;
    },

    deletePostWithSubcollections: async (postId) => {
      const post = state.posts.get(postId);
      if (!post) return { subdocsDeleted: 0, postDeleted: false };
      const subdocsDeleted = post.likes.size + post.comments.size;
      post.likes.clear();
      post.comments.clear();
      state.posts.delete(postId);
      return { subdocsDeleted, postDeleted: true };
    },

    fetchReceivedNotificationIdsBatch: async (uid, batchSize) =>
      state.notifications.filter((n) => n.recipientUid === uid).slice(0, batchSize).map((n) => n.notifId),

    fetchActorNotificationIdsBatch: async (uid, batchSize) =>
      state.notifications.filter((n) => n.actorUid === uid).slice(0, batchSize).map((n) => n.notifId),

    deleteNotificationsBatch: async (ids) => {
      const set = new Set(ids);
      state.notifications = state.notifications.filter((n) => !set.has(n.notifId));
    },

    fetchConnectionIdsBatch: async (uid, batchSize) => {
      const ids: string[] = [];
      for (const [connId, participants] of state.connections.entries()) {
        if (participants.includes(uid)) {
          ids.push(connId);
          if (ids.length >= batchSize) break;
        }
      }
      return ids;
    },

    deleteConnectionsBatch: async (ids) => {
      for (const id of ids) state.connections.delete(id);
    },

    deleteProfileAndPrivateDocs: async (uid) => {
      const profileDeleted = state.profiles.delete(uid);
      const privateDocDeleted = state.usersPrivate.delete(uid);
      return { profileDeleted, privateDocDeleted };
    },

    hasRemainingDocs: async (name, uid) => {
      state.callOrder.push(`verify:${name}`);
      switch (name) {
        case 'follows':
          return state.follows.length > 0;
        case 'likes':
          for (const p of state.posts.values()) {
            for (const l of p.likes.values()) if (l.likerUid === uid) return true;
          }
          return false;
        case 'comments':
          for (const p of state.posts.values()) {
            for (const c of p.comments.values()) if (c.authorUid === uid) return true;
          }
          return false;
        case 'posts':
          for (const p of state.posts.values()) if (p.authorUid === uid) return true;
          return false;
        case 'notifications_received':
          return state.notifications.some((n) => n.recipientUid === uid);
        case 'notifications_actor':
          return state.notifications.some((n) => n.actorUid === uid);
        case 'connections':
          for (const parts of state.connections.values()) if (parts.includes(uid)) return true;
          return false;
        case 'profile':
          return state.profiles.has(uid);
        case 'usersPrivate':
          return state.usersPrivate.has(uid);
      }
    },

    revokeRefreshTokens: async (uid) => {
      state.callOrder.push('revokeRefreshTokens');
      state.revokedTokensFor.push(uid);
    },

    deleteAuthUser: async (uid) => {
      state.callOrder.push('deleteAuthUser');
      state.deletedAuthUsers.push(uid);
    },

    ...hooks,
  };
}

describe('deleteAccountCore server-side deletion workflow', () => {
  it('performs complete normal deletion with accurate counters, recursive cleanup, actor notification cleanup, conversation preservation, revocation, and Auth deletion', async () => {
    const state = createState({
      orgs: new Map([
        ['org1', { followersCount: 4, isPublic: false, isActive: true, followers: new Set(['u1', 'u2']) }],
      ]),
      follows: [
        { id: 'u1_user_u2', targetType: 'user', targetId: 'u2' },
        { id: 'u1_org_org1', targetType: 'org', targetId: 'org1' },
      ],
      posts: new Map([
        [
          'ext_post_private',
          {
            authorUid: 'u2',
            isPublic: false,
            isActive: true,
            likesCount: 3,
            commentsCount: 2,
            likes: new Map([
              ['u1', { likerUid: 'u1', postId: 'ext_post_private' }],
              ['u2', { likerUid: 'u2', postId: 'ext_post_private' }],
            ]),
            comments: new Map([
              ['c1', { commentId: 'c1', authorUid: 'u1', postId: 'ext_post_private' }],
              ['c2', { commentId: 'c2', authorUid: 'u2', postId: 'ext_post_private' }],
            ]),
          },
        ],
        [
          'my_post',
          {
            authorUid: 'u1',
            isPublic: true,
            isActive: true,
            likesCount: 2,
            commentsCount: 1,
            likes: new Map([
              ['u2', { likerUid: 'u2', postId: 'my_post' }],
              ['u3', { likerUid: 'u3', postId: 'my_post' }],
            ]),
            comments: new Map([
              ['c_other', { commentId: 'c_other', authorUid: 'u2', postId: 'my_post' }],
            ]),
          },
        ],
      ]),
      notifications: [
        { notifId: 'n_in', recipientUid: 'u1', actorUid: 'u2' },
        { notifId: 'n_out_u2', recipientUid: 'u2', actorUid: 'u1' },
        { notifId: 'n_out_u3', recipientUid: 'u3', actorUid: 'u1' },
        { notifId: 'n_unrelated', recipientUid: 'u2', actorUid: 'u3' },
      ],
      connections: new Map([['u1_u2', ['u1', 'u2']]]),
      conversations: new Map([
        [
          'u1_u2',
          {
            conversationId: 'u1_u2',
            participantUids: ['u1', 'u2'],
            messages: [{ messageId: 'm1', senderUid: 'u1', content: 'Clinical handoff note' }],
          },
        ],
      ]),
    });

    const res = await executeServerAccountDeletion(
      freshAuth('u1', state.nowMs),
      { confirmPhrase: 'DELETE' },
      createStore(state)
    );

    assert.equal(res.status, 'completed');
    assert.equal(res.phase, 'completed');
    assert.equal(res.authUserDeleted, true);
    assert.equal(res.tokensRevoked, true);
    assert.equal(res.alreadyCompleted, false);

    // Counters decremented atomically even on private org & private post!
    assert.equal(state.orgs.get('org1')?.followersCount, 3);
    assert.equal(state.orgs.get('org1')?.followers.has('u1'), false);
    assert.equal(state.posts.get('ext_post_private')?.likesCount, 2);
    assert.equal(state.posts.get('ext_post_private')?.commentsCount, 1);

    // Authored post + ALL other users' nested likes/comments recursively removed!
    assert.equal(state.posts.has('my_post'), false);
    assert.equal(res.counts.postsDeleted, 1);
    assert.equal(res.counts.postSubdocsDeleted, 3);

    // Received & actor notifications deleted across ALL recipients; unrelated kept!
    assert.deepEqual(
      state.notifications.map((n) => n.notifId),
      ['n_unrelated']
    );
    assert.equal(res.counts.notificationsReceivedDeleted, 1);
    assert.equal(res.counts.notificationsActorDeleted, 2);

    // Shared conversation history preserved intact!
    assert.equal(state.conversations.get('u1_u2')?.messages.length, 1);

    // Profile, private doc, connections removed!
    assert.equal(state.profiles.has('u1'), false);
    assert.equal(state.usersPrivate.has('u1'), false);
    assert.equal(state.connections.size, 0);

    // Refresh tokens revoked strictly after verification, Auth user deleted strictly after revocation!
    const verifyIdx = state.callOrder.lastIndexOf('verify:usersPrivate');
    const revokeIdx = state.callOrder.indexOf('revokeRefreshTokens');
    const deleteAuthIdx = state.callOrder.indexOf('deleteAuthUser');
    assert.ok(verifyIdx >= 0 && revokeIdx > verifyIdx && deleteAuthIdx > revokeIdx);
    assert.deepEqual(state.revokedTokensFor, ['u1']);
    assert.deepEqual(state.deletedAuthUsers, ['u1']);

    // Auditable job record saved as completed with released lock.
    const job = state.jobs.get('u1');
    assert.equal(job?.status, 'completed');
    assert.equal(job?.lockToken, null);
    assert.ok(job?.completedAtMs);
  });

  it('rejects stale authentication timestamps without mutating any data', async () => {
    const state = createState({
      follows: [{ id: 'f1', targetType: 'user', targetId: 'u2' }],
    });
    const staleAuth: DeleteAccountCallerAuth = {
      uid: 'u1',
      emailVerified: true,
      authTimeSeconds: Math.floor(state.nowMs / 1000) - 600, // 10 minutes old
    };

    await assert.rejects(
      () => executeServerAccountDeletion(staleAuth, { confirmPhrase: 'DELETE' }, createStore(state)),
      (err: unknown) =>
        err instanceof ServerDeletionError &&
        err.code === 'failed-precondition' &&
        err.details?.reason === 'auth_too_old'
    );

    assert.equal(state.follows.length, 1);
    assert.equal(state.jobs.size, 0);
    assert.equal(state.deletedAuthUsers.length, 0);
  });

  it('rejects unauthenticated, unverified, wrong-targetUid, and unconfirmed requests', async () => {
    const state = createState();
    const store = createStore(state);

    await assert.rejects(
      () => executeServerAccountDeletion(null, { confirmPhrase: 'DELETE' }, store),
      (err: unknown) => err instanceof ServerDeletionError && err.code === 'unauthenticated'
    );
    await assert.rejects(
      () =>
        executeServerAccountDeletion(
          { ...freshAuth('u1', state.nowMs), emailVerified: false },
          { confirmPhrase: 'DELETE' },
          store
        ),
      (err: unknown) => err instanceof ServerDeletionError && err.code === 'permission-denied'
    );
    await assert.rejects(
      () =>
        executeServerAccountDeletion(
          freshAuth('u1', state.nowMs),
          { targetUid: 'victim_uid', confirmPhrase: 'DELETE' },
          store
        ),
      (err: unknown) => err instanceof ServerDeletionError && err.code === 'permission-denied'
    );
    await assert.rejects(
      () =>
        executeServerAccountDeletion(
          freshAuth('u1', state.nowMs),
          { confirmPhrase: 'wrong' },
          store
        ),
      (err: unknown) => err instanceof ServerDeletionError && err.code === 'invalid-argument'
    );
  });

  it('blocks deletion of platform administrator accounts and suspended accounts', async () => {
    const adminState = createState({
      profiles: new Map([['admin1', { isActive: true }]]),
      usersPrivate: new Set(['admin1']),
      admins: new Set(['admin1']),
      follows: [{ id: 'f1', targetType: 'user', targetId: 'u2' }],
    });

    await assert.rejects(
      () =>
        executeServerAccountDeletion(
          freshAuth('admin1', adminState.nowMs),
          { confirmPhrase: 'DELETE' },
          createStore(adminState)
        ),
      (err: unknown) =>
        err instanceof ServerDeletionError &&
        err.code === 'permission-denied' &&
        err.details?.reason === 'admin_account'
    );
    assert.equal(adminState.follows.length, 1);
    assert.equal(adminState.deletedAuthUsers.length, 0);
    assert.equal(adminState.jobs.get('admin1')?.status, 'failed');

    const suspendedState = createState({
      profiles: new Map([['u_susp', { isActive: false }]]),
      usersPrivate: new Set(['u_susp']),
    });
    await assert.rejects(
      () =>
        executeServerAccountDeletion(
          freshAuth('u_susp', suspendedState.nowMs),
          { confirmPhrase: 'DELETE' },
          createStore(suspendedState)
        ),
      (err: unknown) => err instanceof ServerDeletionError && err.code === 'permission-denied'
    );
    assert.equal(suspendedState.profiles.has('u_susp'), true);
    assert.equal(suspendedState.deletedAuthUsers.length, 0);
  });

  it('protects owned organizations with dependents and never silently deletes any org', async () => {
    const state = createState({
      ownedOrgs: new Map([
        ['u1', [{ orgId: 'hosp_1', otherAdminCount: 2, followersCount: 45, activeJobsCount: 3 }]],
      ]),
      orgs: new Map([
        ['hosp_1', { followersCount: 45, isPublic: true, isActive: true, followers: new Set(['u2']) }],
      ]),
      follows: [{ id: 'f1', targetType: 'user', targetId: 'u2' }],
    });

    await assert.rejects(
      () =>
        executeServerAccountDeletion(
          freshAuth('u1', state.nowMs),
          { confirmPhrase: 'DELETE' },
          createStore(state)
        ),
      (err: unknown) =>
        err instanceof ServerDeletionError &&
        err.code === 'failed-precondition' &&
        err.details?.reason === 'owns_organizations'
    );

    assert.equal(state.orgs.has('hosp_1'), true);
    assert.equal(state.follows.length, 1);
    assert.equal(state.deletedAuthUsers.length, 0);
    assert.equal(state.jobs.get('u1')?.orgDecision, 'blocked_has_orgs');
    assert.deepEqual(state.jobs.get('u1')?.blockedOrgIds, ['hosp_1']);
  });

  it('rejects concurrent deletion requests while lock is active and returns completed idempotently', async () => {
    const state = createState();
    const existing = createInitialJobRecord('u1', 'u1', Math.floor(state.nowMs / 1000), state.nowMs);
    existing.status = 'processing';
    existing.lockToken = 'active_lock';
    existing.lockExpiresAtMs = state.nowMs + 60_000;
    state.jobs.set('u1', existing);

    await assert.rejects(
      () =>
        executeServerAccountDeletion(
          freshAuth('u1', state.nowMs),
          { confirmPhrase: 'DELETE' },
          createStore(state)
        ),
      (err: unknown) => err instanceof ServerDeletionError && err.code === 'aborted'
    );

    // Mark completed and verify subsequent call is an idempotent no-op returning alreadyCompleted: true
    existing.status = 'completed';
    existing.phase = 'completed';
    existing.lockToken = null;
    existing.lockExpiresAtMs = null;
    existing.counts.authUserDeleted = true;
    existing.counts.tokensRevoked = true;
    state.jobs.set('u1', existing);

    const replay = await executeServerAccountDeletion(
      freshAuth('u1', state.nowMs),
      { confirmPhrase: 'DELETE' },
      createStore(state)
    );
    assert.equal(replay.status, 'completed');
    assert.equal(replay.alreadyCompleted, true);
    assert.equal(state.deletedAuthUsers.length, 0);
  });

  it('handles partial failure, persists failed status, never deletes Auth early, and resumes cleanly', async () => {
    const state = createState({
      follows: [{ id: 'f1', targetType: 'user', targetId: 'u2' }],
      notifications: [
        { notifId: 'n1', recipientUid: 'u1', actorUid: 'u2' },
        { notifId: 'n2', recipientUid: 'u2', actorUid: 'u1' },
      ],
    });

    let failActorNotifsOnce = true;
    const baseStore = createStore(state);
    const flakyStore = createStore(state, {
      fetchActorNotificationIdsBatch: async (uid, size) => {
        if (failActorNotifsOnce) {
          failActorNotifsOnce = false;
          throw new Error('simulated transient outage');
        }
        return baseStore.fetchActorNotificationIdsBatch(uid, size);
      },
    });

    await assert.rejects(
      () =>
        executeServerAccountDeletion(freshAuth('u1', state.nowMs), { confirmPhrase: 'DELETE' }, flakyStore, {
          maxRetries: 0,
          baseRetryDelayMs: 1,
        }),
      (err: unknown) => err instanceof ServerDeletionError && err.details?.phase === 'notifications_actor'
    );

    assert.equal(state.jobs.get('u1')?.status, 'failed');
    assert.equal(state.jobs.get('u1')?.lockToken, null);
    assert.equal(state.revokedTokensFor.length, 0);
    assert.equal(state.deletedAuthUsers.length, 0);
    assert.equal(state.profiles.has('u1'), true);

    // Retry from failed job completes cleanly!
    const resumed = await executeServerAccountDeletion(
      freshAuth('u1', state.nowMs),
      { confirmPhrase: 'DELETE', resume: true },
      flakyStore,
      { maxRetries: 0, baseRetryDelayMs: 1 }
    );
    assert.equal(resumed.status, 'completed');
    assert.equal(resumed.authUserDeleted, true);
    assert.equal(state.jobs.get('u1')?.attemptCount, 2);
    assert.equal(state.notifications.length, 0);
    assert.deepEqual(state.revokedTokensFor, ['u1']);
    assert.deepEqual(state.deletedAuthUsers, ['u1']);
  });

  it('does not delete Auth user when refresh-token revocation fails', async () => {
    const state = createState();
    const store = createStore(state, {
      revokeRefreshTokens: async () => {
        throw new Error('auth backend unavailable');
      },
    });

    await assert.rejects(
      () =>
        executeServerAccountDeletion(freshAuth('u1', state.nowMs), { confirmPhrase: 'DELETE' }, store, {
          maxRetries: 1,
          baseRetryDelayMs: 1,
        }),
      (err: unknown) => err instanceof ServerDeletionError && err.details?.phase === 'revoke_tokens'
    );

    assert.equal(state.jobs.get('u1')?.status, 'failed');
    assert.equal(state.deletedAuthUsers.length, 0);
  });

  it('handles deleteAuthUser failure honestly and allows clean idempotent retry', async () => {
    const state = createState();
    let failDeleteOnce = true;
    const baseStore = createStore(state);
    const store = createStore(state, {
      deleteAuthUser: async (uid) => {
        if (failDeleteOnce) {
          failDeleteOnce = false;
          throw new Error('auth/internal-error');
        }
        return baseStore.deleteAuthUser(uid);
      },
    });

    await assert.rejects(
      () =>
        executeServerAccountDeletion(freshAuth('u1', state.nowMs), { confirmPhrase: 'DELETE' }, store, {
          maxRetries: 0,
          baseRetryDelayMs: 1,
        }),
      (err: unknown) => err instanceof ServerDeletionError && err.details?.phase === 'delete_auth'
    );

    assert.equal(state.jobs.get('u1')?.status, 'failed');
    assert.equal(state.jobs.get('u1')?.counts.tokensRevoked, true);
    assert.equal(state.jobs.get('u1')?.counts.authUserDeleted, false);

    const retryRes = await executeServerAccountDeletion(
      freshAuth('u1', state.nowMs),
      { confirmPhrase: 'DELETE', resume: true },
      store,
      { maxRetries: 0, baseRetryDelayMs: 1 }
    );
    assert.equal(retryRes.status, 'completed');
    assert.equal(retryRes.authUserDeleted, true);
  });

  it('handles large accounts (>4,000 records) across many batches with no silent cap', async () => {
    const follows: FollowBatchItem[] = Array.from({ length: 1500 }, (_, i) => ({
      id: `f_${i}`,
      targetType: 'user',
      targetId: `u_${i}`,
    }));
    const posts = new Map<string, FakePost>();
    for (let i = 0; i < 1200; i++) {
      posts.set(`p_${i}`, {
        authorUid: 'u1',
        isPublic: true,
        isActive: true,
        likesCount: 1,
        commentsCount: 1,
        likes: new Map([[`liker_${i}`, { likerUid: `liker_${i}`, postId: `p_${i}` }]]),
        comments: new Map([[`c_${i}`, { commentId: `c_${i}`, authorUid: `other_${i}`, postId: `p_${i}` }]]),
      });
    }
    const notifications: FakeNotification[] = Array.from({ length: 500 }, (_, i) => ({
      notifId: `n_${i}`,
      recipientUid: `other_${i}`,
      actorUid: 'u1',
    }));

    const state = createState({ follows, posts, notifications });
    const res = await executeServerAccountDeletion(
      freshAuth('u1', state.nowMs),
      { confirmPhrase: 'DELETE' },
      createStore(state),
      { batchSize: 50, txBatchSize: 50 }
    );

    assert.equal(res.status, 'completed');
    assert.equal(res.counts.userFollowsDeleted, 1500);
    assert.equal(res.counts.postsDeleted, 1200);
    assert.equal(res.counts.postSubdocsDeleted, 2400);
    assert.equal(res.counts.notificationsActorDeleted, 500);
    assert.equal(state.follows.length, 0);
    assert.equal(state.posts.size, 0);
    assert.equal(state.notifications.length, 0);
    assert.deepEqual(state.deletedAuthUsers, ['u1']);
  });

  it('recovers cleanly from injected failures at every major deletion phase without corrupting counters or deleting Auth early', async () => {
    const scenarios: Array<{
      name: string;
      expectedPhase: string;
      makeHook: (flag: { failed: boolean }, base: DeleteAccountStore) => Partial<DeleteAccountStore>;
    }> = [
      {
        name: 'follows',
        expectedPhase: 'follows',
        makeHook: (flag, base) => ({
          deleteOrgFollowTransaction: async (uid, item) => {
            if (!flag.failed) {
              flag.failed = true;
              throw new Error('org tx failure');
            }
            return base.deleteOrgFollowTransaction(uid, item);
          },
        }),
      },
      {
        name: 'likes',
        expectedPhase: 'likes',
        makeHook: (flag, base) => ({
          deleteLikeTransaction: async (item) => {
            if (!flag.failed) {
              flag.failed = true;
              throw new Error('like tx failure');
            }
            return base.deleteLikeTransaction(item);
          },
        }),
      },
      {
        name: 'comments',
        expectedPhase: 'comments',
        makeHook: (flag, base) => ({
          deleteCommentTransaction: async (item) => {
            if (!flag.failed) {
              flag.failed = true;
              throw new Error('comment tx failure');
            }
            return base.deleteCommentTransaction(item);
          },
        }),
      },
      {
        name: 'posts',
        expectedPhase: 'posts',
        makeHook: (flag, base) => ({
          deletePostWithSubcollections: async (postId, batchSize) => {
            if (!flag.failed) {
              flag.failed = true;
              throw new Error('post subcollection failure');
            }
            return base.deletePostWithSubcollections(postId, batchSize);
          },
        }),
      },
      {
        name: 'notifications_received',
        expectedPhase: 'notifications_received',
        makeHook: (flag, base) => ({
          fetchReceivedNotificationIdsBatch: async (uid, size) => {
            if (!flag.failed) {
              flag.failed = true;
              throw new Error('received notif failure');
            }
            return base.fetchReceivedNotificationIdsBatch(uid, size);
          },
        }),
      },
      {
        name: 'notifications_actor',
        expectedPhase: 'notifications_actor',
        makeHook: (flag, base) => ({
          fetchActorNotificationIdsBatch: async (uid, size) => {
            if (!flag.failed) {
              flag.failed = true;
              throw new Error('actor notif failure');
            }
            return base.fetchActorNotificationIdsBatch(uid, size);
          },
        }),
      },
      {
        name: 'connections',
        expectedPhase: 'connections',
        makeHook: (flag, base) => ({
          deleteConnectionsBatch: async (ids) => {
            if (!flag.failed) {
              flag.failed = true;
              throw new Error('connection failure');
            }
            return base.deleteConnectionsBatch(ids);
          },
        }),
      },
      {
        name: 'profile',
        expectedPhase: 'profile',
        makeHook: (flag, base) => ({
          deleteProfileAndPrivateDocs: async (uid) => {
            if (!flag.failed) {
              flag.failed = true;
              throw new Error('profile failure');
            }
            return base.deleteProfileAndPrivateDocs(uid);
          },
        }),
      },
      {
        name: 'revoke_tokens',
        expectedPhase: 'revoke_tokens',
        makeHook: (flag, base) => ({
          revokeRefreshTokens: async (uid) => {
            if (!flag.failed) {
              flag.failed = true;
              throw new Error('revoke failure');
            }
            return base.revokeRefreshTokens(uid);
          },
        }),
      },
      {
        name: 'delete_auth',
        expectedPhase: 'delete_auth',
        makeHook: (flag, base) => ({
          deleteAuthUser: async (uid) => {
            if (!flag.failed) {
              flag.failed = true;
              throw new Error('auth delete failure');
            }
            return base.deleteAuthUser(uid);
          },
        }),
      },
    ];

    for (const s of scenarios) {
      const state = createState({
        orgs: new Map([
          ['org1', { followersCount: 2, isPublic: true, isActive: true, followers: new Set(['u1', 'u2']) }],
        ]),
        follows: [{ id: 'u1_org_org1', targetType: 'org', targetId: 'org1' }],
        posts: new Map([
          [
            'ext_p',
            {
              authorUid: 'u2',
              isPublic: true,
              isActive: true,
              likesCount: 2,
              commentsCount: 2,
              likes: new Map([['u1', { likerUid: 'u1', postId: 'ext_p' }]]),
              comments: new Map([['c1', { commentId: 'c1', authorUid: 'u1', postId: 'ext_p' }]]),
            },
          ],
          [
            'own_p',
            {
              authorUid: 'u1',
              isPublic: true,
              isActive: true,
              likesCount: 1,
              commentsCount: 0,
              likes: new Map([['u2', { likerUid: 'u2', postId: 'own_p' }]]),
              comments: new Map(),
            },
          ],
        ]),
        notifications: [
          { notifId: 'in1', recipientUid: 'u1', actorUid: 'u2' },
          { notifId: 'out1', recipientUid: 'u2', actorUid: 'u1' },
        ],
        connections: new Map([['u1_u2', ['u1', 'u2']]]),
      });

      const base = createStore(state);
      const flag = { failed: false };
      const store = createStore(state, s.makeHook(flag, base));

      await assert.rejects(
        () =>
          executeServerAccountDeletion(freshAuth('u1', state.nowMs), { confirmPhrase: 'DELETE' }, store, {
            maxRetries: 0,
            baseRetryDelayMs: 1,
          }),
        (err: unknown) => {
          assert.ok(err instanceof ServerDeletionError, `Expected ServerDeletionError for ${s.name}`);
          assert.equal(err.details?.phase, s.expectedPhase, `Wrong phase for ${s.name}`);
          return true;
        }
      );

      // Lock must be released and Auth user must NEVER be deleted on failed run.
      const failedJob = state.jobs.get('u1');
      assert.equal(failedJob?.status, 'failed', `Expected failed status for ${s.name}`);
      assert.equal(failedJob?.lockToken, null, `Lock leaked on failure for ${s.name}`);
      assert.equal(state.deletedAuthUsers.length, 0, `Auth user deleted prematurely for ${s.name}`);

      // Retry must succeed cleanly with exact final counters.
      const resumed = await executeServerAccountDeletion(
        freshAuth('u1', state.nowMs),
        { confirmPhrase: 'DELETE', resume: true },
        store,
        { maxRetries: 0, baseRetryDelayMs: 1 }
      );
      assert.equal(resumed.status, 'completed', `Retry failed for ${s.name}`);
      assert.equal(resumed.authUserDeleted, true, `Auth user not deleted after retry for ${s.name}`);
      assert.equal(state.orgs.get('org1')?.followersCount, 1, `org followersCount drifted for ${s.name}`);
      assert.equal(state.posts.get('ext_p')?.likesCount, 1, `likesCount drifted for ${s.name}`);
      assert.equal(state.posts.get('ext_p')?.commentsCount, 1, `commentsCount drifted for ${s.name}`);
      assert.equal(state.posts.has('own_p'), false, `own_p leftover for ${s.name}`);
      assert.equal(state.notifications.length, 0, `notifications leftover for ${s.name}`);
      assert.equal(state.connections.size, 0, `connections leftover for ${s.name}`);
      assert.equal(state.profiles.has('u1'), false, `profile leftover for ${s.name}`);
      assert.equal(state.usersPrivate.has('u1'), false, `usersPrivate leftover for ${s.name}`);
    }
  });

  it('checkpoints large accounts cleanly across multiple invocations using operation & time budgets without skipping or duplicating records', async () => {
    const follows: FollowBatchItem[] = Array.from({ length: 5 }, (_, i) => ({
      id: `f_${i}`,
      targetType: 'user',
      targetId: `u_${i}`,
    }));
    const posts = new Map<string, FakePost>();
    for (let i = 0; i < 4; i++) {
      posts.set(`p_${i}`, {
        authorUid: 'u1',
        isPublic: true,
        isActive: true,
        likesCount: 1,
        commentsCount: 0,
        likes: new Map([['u2', { likerUid: 'u2', postId: `p_${i}` }]]),
        comments: new Map(),
      });
    }
    const state = createState({ follows, posts });
    const store = createStore(state);

    let invocations = 0;
    let lastRes;
    do {
      invocations += 1;
      assert.ok(invocations <= 15, 'Should terminate cleanly without infinite loop');
      lastRes = await executeServerAccountDeletion(
        freshAuth('u1', state.nowMs),
        { confirmPhrase: 'DELETE', resume: invocations > 1 },
        store,
        { batchSize: 2, txBatchSize: 2, maxOperationsPerRun: 3 }
      );
      if (lastRes.status === 'pending') {
        assert.equal(lastRes.hasMoreWork, true);
        assert.equal(lastRes.authUserDeleted, false);
        assert.equal(state.jobs.get('u1')?.lockToken, null);
      }
    } while (lastRes.status === 'pending');

    assert.ok(invocations >= 3, `Expected multi-invocation execution, got ${invocations}`);
    assert.equal(lastRes.status, 'completed');
    assert.equal(lastRes.hasMoreWork, false);
    assert.equal(lastRes.authUserDeleted, true);
    assert.equal(lastRes.counts.userFollowsDeleted, 5);
    assert.equal(lastRes.counts.postsDeleted, 4);
    assert.equal(lastRes.counts.postSubdocsDeleted, 4);
    assert.equal(state.follows.length, 0);
    assert.equal(state.posts.size, 0);
  });

  it('pauses cleanly when wall-clock maxExecutionMs budget is reached and resumes safely', async () => {
    let clock = 1_700_000_000_000;
    const state = createState({
      nowMs: clock,
      follows: [
        { id: 'f1', targetType: 'user', targetId: 'u2' },
        { id: 'f2', targetType: 'user', targetId: 'u3' },
      ],
    });
    const base = createStore(state);
    const store = createStore(state, {
      nowMs: () => clock,
      deleteUserFollowsBatch: async (ids) => {
        clock += 500_000; // Simulate exceeding execution budget after first batch.
        return base.deleteUserFollowsBatch(ids);
      },
    });

    const first = await executeServerAccountDeletion(
      freshAuth('u1', clock),
      { confirmPhrase: 'DELETE' },
      store,
      { batchSize: 1, maxExecutionMs: 420_000 }
    );
    assert.equal(first.status, 'pending');
    assert.equal(first.hasMoreWork, true);
    assert.equal(state.follows.length, 1);
    assert.equal(state.deletedAuthUsers.length, 0);

    const second = await executeServerAccountDeletion(
      freshAuth('u1', clock),
      { confirmPhrase: 'DELETE', resume: true },
      store,
      { batchSize: 1, maxExecutionMs: 1_000_000 }
    );
    assert.equal(second.status, 'completed');
    assert.equal(second.authUserDeleted, true);
    assert.equal(state.follows.length, 0);
  });

  it('redacts emails, tokens, and resource paths from audited error messages', async () => {
    const state = createState();
    const store = createStore(state, {
      hasAdminRecord: async () => {
        throw new Error(
          'Failed for user doctor@example.com on projects/charged-weaver-66t0w/databases/ai-studio-123 with Bearer secret12345'
        );
      },
    });

    await assert.rejects(
      () =>
        executeServerAccountDeletion(freshAuth('u1', state.nowMs), { confirmPhrase: 'DELETE' }, store, {
          maxRetries: 0,
        }),
      (err: unknown) => {
        assert.ok(err instanceof ServerDeletionError);
        assert.equal(err.code, 'internal');
        assert.ok(!err.message.includes('doctor@example.com'));
        assert.ok(!err.message.includes('charged-weaver'));
        assert.ok(!err.message.includes('secret12345'));
        return true;
      }
    );

    const audited = state.jobs.get('u1')?.lastErrorMessage ?? '';
    assert.ok(audited.includes('[redacted-email]'));
    assert.ok(audited.includes('[redacted-resource]'));
    assert.ok(audited.includes('Bearer [redacted]'));
  });
});
