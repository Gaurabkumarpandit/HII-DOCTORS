import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AccountDeletionError,
  isRetryableFirestoreError,
  retryWithBackoff,
  runResumableAccountDeletion,
  type AccountDeletionDeps,
  type DeletionCommentItem,
  type DeletionFollowItem,
  type DeletionLikeItem,
  type DeletionProgress,
} from './accountDeletion';

interface FakeStore {
  ownedOrgCount: number;
  isAdmin: boolean;
  follows: DeletionFollowItem[];
  orgFollowerCounts: Map<string, number>;
  likes: DeletionLikeItem[];
  postLikeCounts: Map<string, number>;
  comments: DeletionCommentItem[];
  postCommentCounts: Map<string, number>;
  posts: string[];
  notifications: string[];
  connections: string[];
  profileDeleted: boolean;
  privateDeleted: boolean;
  checkpoint: DeletionProgress | null;
}

function createFakeStore(overrides: Partial<FakeStore> = {}): FakeStore {
  return {
    ownedOrgCount: 0,
    isAdmin: false,
    follows: [],
    orgFollowerCounts: new Map(),
    likes: [],
    postLikeCounts: new Map(),
    comments: [],
    postCommentCounts: new Map(),
    posts: [],
    notifications: [],
    connections: [],
    profileDeleted: false,
    privateDeleted: false,
    checkpoint: null,
    ...overrides,
  };
}

function makeDeps(
  store: FakeStore,
  hooks: Partial<AccountDeletionDeps> = {}
): AccountDeletionDeps {
  return {
    countOwnedOrganizations: async () => store.ownedOrgCount,
    hasAdminRecord: async () => store.isAdmin,

    fetchFollowsBatch: async (_uid, batchSize) => store.follows.slice(0, batchSize),
    deleteUserFollowsBatch: async (items) => {
      const ids = new Set(items.map((i) => i.id));
      store.follows = store.follows.filter((f) => !ids.has(f.id));
    },
    deleteOrgFollowTransaction: async (_uid, item) => {
      const exists = store.follows.some((f) => f.id === item.id);
      if (!exists) return;
      store.follows = store.follows.filter((f) => f.id !== item.id);
      if (item.targetId && store.orgFollowerCounts.has(item.targetId)) {
        const cur = store.orgFollowerCounts.get(item.targetId) ?? 0;
        store.orgFollowerCounts.set(item.targetId, Math.max(0, cur - 1));
      }
    },

    fetchLikesBatch: async (_uid, batchSize) => store.likes.slice(0, batchSize),
    deleteLikeTransaction: async (_uid, item) => {
      const idx = store.likes.findIndex((l) => l.id === item.id && l.postId === item.postId);
      if (idx === -1) return { decremented: false };
      store.likes.splice(idx, 1);
      if (store.postLikeCounts.has(item.postId)) {
        const cur = store.postLikeCounts.get(item.postId) ?? 0;
        store.postLikeCounts.set(item.postId, Math.max(0, cur - 1));
        return { decremented: true };
      }
      return { decremented: false, skippedReason: 'post_missing' };
    },

    fetchCommentsBatch: async (_uid, batchSize) => store.comments.slice(0, batchSize),
    deleteCommentTransaction: async (_uid, item) => {
      const idx = store.comments.findIndex(
        (c) => c.commentId === item.commentId && c.postId === item.postId
      );
      if (idx === -1) return { decremented: false };
      store.comments.splice(idx, 1);
      if (store.postCommentCounts.has(item.postId)) {
        const cur = store.postCommentCounts.get(item.postId) ?? 0;
        store.postCommentCounts.set(item.postId, Math.max(0, cur - 1));
        return { decremented: true };
      }
      return { decremented: false, skippedReason: 'post_missing' };
    },

    fetchPostIdsBatch: async (_uid, batchSize) => store.posts.slice(0, batchSize),
    deletePostsBatch: async (ids) => {
      const set = new Set(ids);
      store.posts = store.posts.filter((p) => !set.has(p));
    },

    fetchNotificationIdsBatch: async (_uid, batchSize) => store.notifications.slice(0, batchSize),
    deleteNotificationsBatch: async (ids) => {
      const set = new Set(ids);
      store.notifications = store.notifications.filter((n) => !set.has(n));
    },

    fetchConnectionIdsBatch: async (_uid, batchSize) => store.connections.slice(0, batchSize),
    deleteConnectionsBatch: async (ids) => {
      const set = new Set(ids);
      store.connections = store.connections.filter((c) => !set.has(c));
    },

    finalizeProfileAndPrivateDocs: async () => {
      store.profileDeleted = true;
      store.privateDeleted = true;
    },

    sleep: async () => {},
    saveCheckpoint: (_uid, progress) => {
      store.checkpoint = structuredClone(progress);
    },
    loadCheckpoint: () => (store.checkpoint ? structuredClone(store.checkpoint) : null),
    clearCheckpoint: () => {
      store.checkpoint = null;
    },
    ...hooks,
  };
}

describe('isRetryableFirestoreError & retryWithBackoff', () => {
  it('classifies transient vs non-retryable errors correctly', () => {
    assert.equal(isRetryableFirestoreError(Object.assign(new Error('tx conflict'), { code: 'aborted' })), true);
    assert.equal(isRetryableFirestoreError(new Error('service unavailable')), true);
    assert.equal(isRetryableFirestoreError(new Error('deadline-exceeded')), true);
    assert.equal(isRetryableFirestoreError(new Error('permission-denied')), false);
    assert.equal(isRetryableFirestoreError(new Error('The query requires an index')), false);
    assert.equal(isRetryableFirestoreError(new Error('failed-precondition')), false);
  });

  it('retries transient errors with exponential backoff and succeeds', async () => {
    const delays: number[] = [];
    let attempts = 0;
    const value = await retryWithBackoff(
      async () => {
        attempts += 1;
        if (attempts < 3) throw Object.assign(new Error('aborted'), { code: 'aborted' });
        return 'ok';
      },
      { maxRetries: 3, baseDelayMs: 100, sleep: async (ms) => { delays.push(ms); } }
    );
    assert.equal(value, 'ok');
    assert.equal(attempts, 3);
    assert.deepEqual(delays, [100, 200]);
  });

  it('fails fast on non-retryable errors without sleeping', async () => {
    let attempts = 0;
    let slept = 0;
    await assert.rejects(
      () =>
        retryWithBackoff(
          async () => {
            attempts += 1;
            throw Object.assign(new Error('permission-denied'), { code: 'permission-denied' });
          },
          { maxRetries: 3, baseDelayMs: 50, sleep: async () => { slept += 1; } }
        ),
      /permission-denied/
    );
    assert.equal(attempts, 1);
    assert.equal(slept, 0);
  });
});

describe('runResumableAccountDeletion', () => {
  it('blocks deletion when user owns organizations without touching any record', async () => {
    const store = createFakeStore({
      ownedOrgCount: 2,
      follows: [{ id: 'f1', targetType: 'user', targetId: 'u2' }],
      posts: ['p1'],
    });
    const deps = makeDeps(store);

    await assert.rejects(
      () => runResumableAccountDeletion('u1', deps),
      (err: unknown) => {
        assert.ok(err instanceof AccountDeletionError);
        assert.equal(err.code, 'OWNS_ORGANIZATIONS');
        assert.equal(err.phase, 'preflight');
        assert.equal(err.retryable, false);
        return true;
      }
    );

    assert.equal(store.follows.length, 1);
    assert.equal(store.posts.length, 1);
    assert.equal(store.profileDeleted, false);
    assert.equal(store.privateDeleted, false);
  });

  it('blocks deletion when user holds an /admins/{uid} record', async () => {
    const store = createFakeStore({ isAdmin: true, posts: ['p1'] });
    const deps = makeDeps(store);

    await assert.rejects(
      () => runResumableAccountDeletion('admin1', deps),
      (err: unknown) => {
        assert.ok(err instanceof AccountDeletionError);
        assert.equal(err.code, 'ADMIN_ACCOUNT');
        assert.equal(err.retryable, false);
        return true;
      }
    );

    assert.equal(store.posts.length, 1);
    assert.equal(store.profileDeleted, false);
  });

  it('aborts and preserves profile/counters when org-follow transaction fails after retries', async () => {
    const store = createFakeStore({
      follows: [{ id: 'u1_org_org1', targetType: 'org', targetId: 'org1' }],
      orgFollowerCounts: new Map([['org1', 5]]),
    });
    let attempts = 0;
    const deps = makeDeps(store, {
      deleteOrgFollowTransaction: async () => {
        attempts += 1;
        throw Object.assign(new Error('contention'), { code: 'aborted' });
      },
    });

    await assert.rejects(
      () => runResumableAccountDeletion('u1', deps, { maxRetries: 2, baseRetryDelayMs: 1 }),
      (err: unknown) => {
        assert.ok(err instanceof AccountDeletionError);
        assert.equal(err.code, 'PHASE_FAILED');
        assert.equal(err.phase, 'follows');
        assert.equal(err.retryable, true);
        return true;
      }
    );

    assert.equal(attempts, 3);
    assert.equal(store.follows.length, 1);
    assert.equal(store.orgFollowerCounts.get('org1'), 5);
    assert.equal(store.profileDeleted, false);
    assert.equal(store.checkpoint?.failedAtPhase, 'follows');
  });

  it('aborts and preserves profile/counters when like or comment transaction fails persistently', async () => {
    const likeStore = createFakeStore({
      likes: [{ id: 'u1', postId: 'post1' }],
      postLikeCounts: new Map([['post1', 10]]),
    });
    const likeDeps = makeDeps(likeStore, {
      deleteLikeTransaction: async () => {
        throw new Error('unavailable');
      },
    });
    await assert.rejects(
      () => runResumableAccountDeletion('u1', likeDeps, { maxRetries: 1, baseRetryDelayMs: 1 }),
      (err: unknown) => err instanceof AccountDeletionError && err.phase === 'likes'
    );
    assert.equal(likeStore.likes.length, 1);
    assert.equal(likeStore.postLikeCounts.get('post1'), 10);
    assert.equal(likeStore.profileDeleted, false);

    const commentStore = createFakeStore({
      comments: [{ id: 'c1', postId: 'post1', commentId: 'c1' }],
      postCommentCounts: new Map([['post1', 4]]),
    });
    const commentDeps = makeDeps(commentStore, {
      deleteCommentTransaction: async () => {
        throw new Error('permission-denied');
      },
    });
    await assert.rejects(
      () => runResumableAccountDeletion('u1', commentDeps, { maxRetries: 2, baseRetryDelayMs: 1 }),
      (err: unknown) => err instanceof AccountDeletionError && err.phase === 'comments' && !err.retryable
    );
    assert.equal(commentStore.comments.length, 1);
    assert.equal(commentStore.postCommentCounts.get('post1'), 4);
    assert.equal(commentStore.profileDeleted, false);
  });

  it('recovers from transient transaction contention and decrements counters accurately', async () => {
    const store = createFakeStore({
      follows: [{ id: 'u1_org_org1', targetType: 'org', targetId: 'org1' }],
      orgFollowerCounts: new Map([['org1', 3]]),
      likes: [{ id: 'u1', postId: 'p1' }],
      postLikeCounts: new Map([['p1', 7]]),
      comments: [{ id: 'c1', postId: 'p1', commentId: 'c1' }],
      postCommentCounts: new Map([['p1', 2]]),
    });
    let likeAttempt = 0;
    const baseDeps = makeDeps(store);
    const deps = makeDeps(store, {
      deleteLikeTransaction: async (uid, item) => {
        likeAttempt += 1;
        if (likeAttempt === 1) throw Object.assign(new Error('aborted'), { code: 'aborted' });
        return baseDeps.deleteLikeTransaction(uid, item);
      },
    });

    const result = await runResumableAccountDeletion('u1', deps, { maxRetries: 2, baseRetryDelayMs: 1 });
    assert.equal(result.status, 'completed');
    assert.equal(result.profileDeleted, true);
    assert.equal(store.orgFollowerCounts.get('org1'), 2);
    assert.equal(store.postLikeCounts.get('p1'), 6);
    assert.equal(store.postCommentCounts.get('p1'), 1);
    assert.equal(store.checkpoint, null);
  });

  it('supports partial deletion failure and clean idempotent resume from checkpoint', async () => {
    const store = createFakeStore({
      follows: [{ id: 'f1', targetType: 'user', targetId: 'u2' }],
      likes: [
        { id: 'u1', postId: 'p1' },
        { id: 'u1', postId: 'p2' },
        { id: 'u1', postId: 'p3' },
      ],
      postLikeCounts: new Map([
        ['p1', 1],
        ['p2', 2],
        ['p3', 3],
      ]),
      posts: ['my1'],
      notifications: ['n1'],
      connections: ['u1_u2'],
    });

    let failOnce = true;
    const baseDeps = makeDeps(store);
    const flakyDeps = makeDeps(store, {
      deleteLikeTransaction: async (uid, item) => {
        if (failOnce && item.postId === 'p2') {
          failOnce = false;
          throw new Error('network error');
        }
        return baseDeps.deleteLikeTransaction(uid, item);
      },
    });

    await assert.rejects(
      () => runResumableAccountDeletion('u1', flakyDeps, { maxRetries: 0, baseRetryDelayMs: 1 }),
      (err: unknown) => err instanceof AccountDeletionError && err.phase === 'likes'
    );

    assert.equal(store.profileDeleted, false);
    assert.equal(store.follows.length, 0);
    assert.equal(store.postLikeCounts.get('p1'), 0);
    assert.equal(store.postLikeCounts.get('p2'), 2);
    assert.ok(store.checkpoint);

    const resumed = await runResumableAccountDeletion('u1', flakyDeps, {
      resume: true,
      maxRetries: 0,
      baseRetryDelayMs: 1,
    });

    assert.equal(resumed.status, 'completed');
    assert.equal(resumed.profileDeleted, true);
    assert.equal(store.postLikeCounts.get('p1'), 0);
    assert.equal(store.postLikeCounts.get('p2'), 1);
    assert.equal(store.postLikeCounts.get('p3'), 2);
    assert.equal(resumed.progress.counts.userFollowsDeleted, 1);
    assert.equal(resumed.progress.counts.likesDeleted, 3);
    assert.equal(store.checkpoint, null);
  });

  it('handles large accounts (>4,200 records) with no silent MAX_PASSES truncation', async () => {
    const follows: DeletionFollowItem[] = Array.from({ length: 1500 }, (_, i) => ({
      id: `f_${i}`,
      targetType: 'user',
      targetId: `u_${i}`,
    }));
    const posts = Array.from({ length: 3000 }, (_, i) => `p_${i}`);
    const likes: DeletionLikeItem[] = Array.from({ length: 300 }, (_, i) => ({
      id: 'big_user',
      postId: `ext_${i}`,
    }));
    const postLikeCounts = new Map(likes.map((l) => [l.postId, 1]));

    const store = createFakeStore({ follows, posts, likes, postLikeCounts });
    const deps = makeDeps(store);

    // Use small batchSize (50) so this takes >90 passes, far exceeding the old MAX_PASSES = 25.
    const result = await runResumableAccountDeletion('big_user', deps, { batchSize: 50, txBatchSize: 50 });

    assert.equal(result.status, 'completed');
    assert.equal(result.profileDeleted, true);
    assert.equal(store.follows.length, 0);
    assert.equal(store.posts.length, 0);
    assert.equal(store.likes.length, 0);
    assert.equal(result.progress.counts.userFollowsDeleted, 1500);
    assert.equal(result.progress.counts.postsDeleted, 3000);
    assert.equal(result.progress.counts.likesDeleted, 300);
  });

  it('pauses cleanly when maxOperationsPerRun is reached and resumes to completion', async () => {
    const store = createFakeStore({
      posts: ['p1', 'p2', 'p3', 'p4', 'p5'],
    });
    const deps = makeDeps(store);

    const first = await runResumableAccountDeletion('u1', deps, {
      batchSize: 2,
      maxOperationsPerRun: 2,
    });
    assert.equal(first.status, 'paused');
    assert.equal(first.profileDeleted, false);
    assert.equal(store.posts.length, 3);
    assert.ok(store.checkpoint);

    const second = await runResumableAccountDeletion('u1', deps, {
      batchSize: 2,
      maxOperationsPerRun: 10,
      resume: true,
    });
    assert.equal(second.status, 'completed');
    assert.equal(second.profileDeleted, true);
    assert.equal(store.posts.length, 0);
    assert.equal(store.checkpoint, null);
  });

  it('fails verify phase if a dependent record reappears before finalization', async () => {
    const store = createFakeStore({ posts: ['p1'] });
    let fetchCount = 0;
    const baseDeps = makeDeps(store);
    const deps = makeDeps(store, {
      fetchPostIdsBatch: async (uid, size) => {
        fetchCount += 1;
        // Inject a concurrent write specifically when verify runs (size === 1 after loop emptied).
        if (size === 1 && fetchCount >= 3) {
          return ['concurrent_post'];
        }
        return baseDeps.fetchPostIdsBatch(uid, size);
      },
    });

    await assert.rejects(
      () => runResumableAccountDeletion('u1', deps),
      (err: unknown) => {
        assert.ok(err instanceof AccountDeletionError);
        assert.equal(err.code, 'VERIFICATION_FAILED');
        assert.equal(err.phase, 'verify');
        return true;
      }
    );

    assert.equal(store.profileDeleted, false);
    assert.equal(store.privateDeleted, false);
  });

  it('records skippedCounterPostIds when parent post is missing/private/inactive without swallowing errors', async () => {
    const store = createFakeStore({
      likes: [
        { id: 'u1', postId: 'missing_post' },
        { id: 'u1', postId: 'private_post' },
      ],
      postLikeCounts: new Map(), // missing_post absent -> post_missing
    });
    const baseDeps = makeDeps(store);
    const deps = makeDeps(store, {
      deleteLikeTransaction: async (uid, item) => {
        if (item.postId === 'private_post') {
          store.likes = store.likes.filter((l) => l.postId !== 'private_post');
          return { decremented: false, skippedReason: 'post_private' };
        }
        return baseDeps.deleteLikeTransaction(uid, item);
      },
    });

    const result = await runResumableAccountDeletion('u1', deps);
    assert.equal(result.status, 'completed');
    assert.equal(result.profileDeleted, true);
    assert.deepEqual(
      result.progress.skippedCounterPostIds.sort(),
      ['missing_post', 'private_post']
    );
  });

  it('detects stagnant progress if backend query keeps returning identical doc IDs', async () => {
    const store = createFakeStore({
      posts: ['stuck_1', 'stuck_2'],
    });
    const deps = makeDeps(store, {
      deletePostsBatch: async () => {
        // Deliberately no-op to simulate stuck backend query.
      },
    });

    await assert.rejects(
      () => runResumableAccountDeletion('u1', deps, { maxStagnantPasses: 2 }),
      (err: unknown) => {
        assert.ok(err instanceof AccountDeletionError);
        assert.equal(err.code, 'STAGNANT_PROGRESS');
        assert.equal(err.phase, 'posts');
        return true;
      }
    );

    assert.equal(store.profileDeleted, false);
  });
});
