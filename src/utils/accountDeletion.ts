export type DeletionPhase =
  | 'preflight'
  | 'follows'
  | 'likes'
  | 'comments'
  | 'posts'
  | 'notifications'
  | 'connections'
  | 'verify'
  | 'finalize'
  | 'completed';

export interface DeletionProgress {
  phase: DeletionPhase;
  completedPhases: DeletionPhase[];
  counts: {
    userFollowsDeleted: number;
    orgFollowsDeleted: number;
    likesDeleted: number;
    commentsDeleted: number;
    postsDeleted: number;
    notificationsDeleted: number;
    connectionsDeleted: number;
  };
  skippedCounterPostIds: string[];
  failedAtPhase?: DeletionPhase;
  lastError?: string;
  updatedAt: number;
}

export interface DeletionFollowItem {
  id: string;
  targetType: 'user' | 'org' | string;
  targetId?: string;
}

export interface DeletionLikeItem {
  id: string;
  postId: string;
}

export interface DeletionCommentItem {
  id: string;
  postId: string;
  commentId: string;
}

export interface AccountDeletionDeps {
  countOwnedOrganizations: (uid: string) => Promise<number>;
  hasAdminRecord: (uid: string) => Promise<boolean>;

  fetchFollowsBatch: (uid: string, batchSize: number) => Promise<DeletionFollowItem[]>;
  deleteUserFollowsBatch: (items: DeletionFollowItem[]) => Promise<void>;
  deleteOrgFollowTransaction: (uid: string, item: DeletionFollowItem) => Promise<void>;

  fetchLikesBatch: (uid: string, batchSize: number) => Promise<DeletionLikeItem[]>;
  deleteLikeTransaction: (
    uid: string,
    item: DeletionLikeItem
  ) => Promise<{ decremented: boolean; skippedReason?: 'post_missing' | 'post_inactive' | 'post_private' | 'malformed' }>;

  fetchCommentsBatch: (uid: string, batchSize: number) => Promise<DeletionCommentItem[]>;
  deleteCommentTransaction: (
    uid: string,
    item: DeletionCommentItem
  ) => Promise<{ decremented: boolean; skippedReason?: 'post_missing' | 'post_inactive' | 'post_private' | 'malformed' }>;

  fetchPostIdsBatch: (uid: string, batchSize: number) => Promise<string[]>;
  deletePostsBatch: (postIds: string[]) => Promise<void>;

  fetchNotificationIdsBatch: (uid: string, batchSize: number) => Promise<string[]>;
  deleteNotificationsBatch: (notifIds: string[]) => Promise<void>;

  fetchConnectionIdsBatch: (uid: string, batchSize: number) => Promise<string[]>;
  deleteConnectionsBatch: (connectionIds: string[]) => Promise<void>;

  finalizeProfileAndPrivateDocs: (uid: string) => Promise<void>;

  onProgress?: (progress: DeletionProgress) => void;
  sleep?: (ms: number) => Promise<void>;
  saveCheckpoint?: (uid: string, progress: DeletionProgress) => void;
  loadCheckpoint?: (uid: string) => DeletionProgress | null;
  clearCheckpoint?: (uid: string) => void;
}

export interface AccountDeletionOptions {
  batchSize?: number;
  txBatchSize?: number;
  maxRetries?: number;
  baseRetryDelayMs?: number;
  /** Optional safety budget per run; returns status: 'paused' without deleting profile if reached. */
  maxOperationsPerRun?: number;
  /** Guard against infinite loops if a backend query repeatedly returns the exact same doc IDs. */
  maxStagnantPasses?: number;
  resume?: boolean;
}

export interface AccountDeletionResult {
  status: 'completed' | 'paused';
  progress: DeletionProgress;
  profileDeleted: boolean;
}

export class AccountDeletionError extends Error {
  readonly code:
    | 'OWNS_ORGANIZATIONS'
    | 'ADMIN_ACCOUNT'
    | 'PHASE_FAILED'
    | 'VERIFICATION_FAILED'
    | 'STAGNANT_PROGRESS';
  readonly phase: DeletionPhase;
  readonly progress: DeletionProgress;
  readonly retryable: boolean;

  constructor(
    code: AccountDeletionError['code'],
    phase: DeletionPhase,
    message: string,
    progress: DeletionProgress,
    retryable = true,
    cause?: unknown
  ) {
    super(message);
    this.name = 'AccountDeletionError';
    this.code = code;
    this.phase = phase;
    this.progress = progress;
    this.retryable = retryable;
    if (cause !== undefined) {
      (this as { cause?: unknown }).cause = cause;
    }
  }
}

export function createInitialDeletionProgress(): DeletionProgress {
  return {
    phase: 'preflight',
    completedPhases: [],
    counts: {
      userFollowsDeleted: 0,
      orgFollowsDeleted: 0,
      likesDeleted: 0,
      commentsDeleted: 0,
      postsDeleted: 0,
      notificationsDeleted: 0,
      connectionsDeleted: 0,
    },
    skippedCounterPostIds: [],
    updatedAt: Date.now(),
  };
}

export function isRetryableFirestoreError(error: unknown): boolean {
  const raw =
    error instanceof Error
      ? `${(error as { code?: string }).code ?? ''} ${error.message}`
      : String(error);
  const lower = raw.toLowerCase();
  if (
    lower.includes('permission-denied') ||
    lower.includes('missing or insufficient permissions') ||
    lower.includes('requires an index') ||
    lower.includes('failed-precondition') ||
    lower.includes('invalid-argument') ||
    lower.includes('unauthenticated')
  ) {
    return false;
  }
  return (
    lower.includes('aborted') ||
    lower.includes('contention') ||
    lower.includes('unavailable') ||
    lower.includes('deadline-exceeded') ||
    lower.includes('resource-exhausted') ||
    lower.includes('internal') ||
    lower.includes('network')
  );
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function retryWithBackoff<T>(
  operation: () => Promise<T>,
  options: {
    maxRetries?: number;
    baseDelayMs?: number;
    sleep?: (ms: number) => Promise<void>;
    shouldRetry?: (error: unknown) => boolean;
  } = {}
): Promise<T> {
  const maxRetries = options.maxRetries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 150;
  const sleep = options.sleep ?? defaultSleep;
  const shouldRetry = options.shouldRetry ?? isRetryableFirestoreError;

  let attempt = 0;
  while (true) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= maxRetries || !shouldRetry(error)) {
        throw error;
      }
      const delay = baseDelayMs * Math.pow(2, attempt);
      attempt += 1;
      await sleep(delay);
    }
  }
}

function recordSkippedPost(progress: DeletionProgress, postId: string): void {
  if (!postId) return;
  if (!progress.skippedCounterPostIds.includes(postId) && progress.skippedCounterPostIds.length < 500) {
    progress.skippedCounterPostIds.push(postId);
  }
}

function signatureOf(ids: string[]): string {
  return [...ids].sort().join('|');
}

function errorMessageOf(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message;
  return String(error);
}

/**
 * Orchestrates safe, idempotent, resumable account deletion.
 *
 * Guarantees:
 * - Refuses to start if the user still owns an organization or holds an /admins/{uid} record.
 * - Never swallows transaction failures or falls back to bare deletes that desync counters.
 * - Has no silent MAX_PASSES early exit; supports arbitrarily large accounts.
 * - Verifies every dependent collection is empty before deleting profiles/{uid} and usersPrivate/{uid}.
 */
export async function runResumableAccountDeletion(
  uid: string,
  deps: AccountDeletionDeps,
  options: AccountDeletionOptions = {}
): Promise<AccountDeletionResult> {
  if (!uid || !uid.trim()) {
    throw new Error('Valid user ID is required for account deletion.');
  }

  const batchSize = Math.max(1, Math.min(400, options.batchSize ?? 150));
  const txBatchSize = Math.max(1, Math.min(200, options.txBatchSize ?? 100));
  const maxRetries = options.maxRetries ?? 3;
  const baseRetryDelayMs = options.baseRetryDelayMs ?? 150;
  const maxOperationsPerRun = options.maxOperationsPerRun ?? Number.POSITIVE_INFINITY;
  const maxStagnantPasses = options.maxStagnantPasses ?? 2;
  const sleep = deps.sleep ?? defaultSleep;

  const existingCheckpoint = options.resume ? deps.loadCheckpoint?.(uid) ?? null : null;
  const progress: DeletionProgress = existingCheckpoint
    ? {
        ...existingCheckpoint,
        completedPhases: [...existingCheckpoint.completedPhases],
        counts: { ...existingCheckpoint.counts },
        skippedCounterPostIds: [...existingCheckpoint.skippedCounterPostIds],
        failedAtPhase: undefined,
        lastError: undefined,
        updatedAt: Date.now(),
      }
    : createInitialDeletionProgress();

  const emitProgress = (phase: DeletionPhase, persistCheckpoint = true) => {
    progress.phase = phase;
    progress.updatedAt = Date.now();
    if (persistCheckpoint) {
      deps.saveCheckpoint?.(uid, progress);
    }
    deps.onProgress?.({
      ...progress,
      completedPhases: [...progress.completedPhases],
      counts: { ...progress.counts },
      skippedCounterPostIds: [...progress.skippedCounterPostIds],
    });
  };

  const markPhaseComplete = (phase: DeletionPhase) => {
    if (!progress.completedPhases.includes(phase)) {
      progress.completedPhases.push(phase);
    }
    emitProgress(phase);
  };

  const failPhase = (
    code: AccountDeletionError['code'],
    phase: DeletionPhase,
    message: string,
    retryable: boolean,
    cause?: unknown
  ): never => {
    progress.failedAtPhase = phase;
    progress.lastError = message;
    progress.updatedAt = Date.now();
    deps.saveCheckpoint?.(uid, progress);
    deps.onProgress?.({
      ...progress,
      completedPhases: [...progress.completedPhases],
      counts: { ...progress.counts },
      skippedCounterPostIds: [...progress.skippedCounterPostIds],
    });
    throw new AccountDeletionError(code, phase, message, progress, retryable, cause);
  };

  const retryOpts = { maxRetries, baseDelayMs: baseRetryDelayMs, sleep };
  let opsThisRun = 0;

  const pauseIfBudgetReached = (currentPhase: DeletionPhase): AccountDeletionResult | null => {
    if (opsThisRun >= maxOperationsPerRun) {
      emitProgress(currentPhase);
      return {
        status: 'paused',
        progress: {
          ...progress,
          completedPhases: [...progress.completedPhases],
          counts: { ...progress.counts },
          skippedCounterPostIds: [...progress.skippedCounterPostIds],
        },
        profileDeleted: false,
      };
    }
    return null;
  };

  // Phase 1: Preflight checks (MUST pass before mutating any Firestore doc).
  emitProgress('preflight');
  try {
    const ownedOrgCount = await retryWithBackoff(() => deps.countOwnedOrganizations(uid), retryOpts);
    if (ownedOrgCount > 0) {
      failPhase(
        'OWNS_ORGANIZATIONS',
        'preflight',
        `You own ${ownedOrgCount} organization${ownedOrgCount === 1 ? '' : 's'}. Delete ${ownedOrgCount === 1 ? 'it' : 'them'} or transfer ownership before deleting your account.`,
        false
      );
    }
    const isAdminAccount = await retryWithBackoff(() => deps.hasAdminRecord(uid), retryOpts);
    if (isAdminAccount) {
      failPhase(
        'ADMIN_ACCOUNT',
        'preflight',
        'Admin accounts cannot be self-deleted from the browser because admin privileges must be revoked server-side. Contact a Super Admin.',
        false
      );
    }
    markPhaseComplete('preflight');
  } catch (err) {
    if (err instanceof AccountDeletionError) throw err;
    failPhase(
      'PHASE_FAILED',
      'preflight',
      `Unable to verify organization and admin status before deletion: ${errorMessageOf(err)}`,
      isRetryableFirestoreError(err),
      err
    );
  }

  // Phase 2: Follows (user follows in batches, org follows strictly transactional).
  emitProgress('follows');
  let prevSig = '';
  let stagnant = 0;
  try {
    while (true) {
      const paused = pauseIfBudgetReached('follows');
      if (paused) return paused;

      const items = await retryWithBackoff(() => deps.fetchFollowsBatch(uid, batchSize), retryOpts);
      if (items.length === 0) break;

      const sig = signatureOf(items.map((i) => i.id));
      if (sig === prevSig) {
        stagnant += 1;
        if (stagnant >= maxStagnantPasses) {
          failPhase(
            'STAGNANT_PROGRESS',
            'follows',
            'Deletion paused because follow records stopped advancing. Please retry.',
            true
          );
        }
      } else {
        stagnant = 0;
        prevSig = sig;
      }

      const userFollows = items.filter((f) => !(f.targetType === 'org' && f.targetId));
      const orgFollows = items.filter((f) => f.targetType === 'org' && Boolean(f.targetId));

      if (userFollows.length > 0) {
        await retryWithBackoff(() => deps.deleteUserFollowsBatch(userFollows), retryOpts);
        progress.counts.userFollowsDeleted += userFollows.length;
        opsThisRun += userFollows.length;
        emitProgress('follows');
      }

      for (const orgFollow of orgFollows) {
        await retryWithBackoff(() => deps.deleteOrgFollowTransaction(uid, orgFollow), retryOpts);
        progress.counts.orgFollowsDeleted += 1;
        opsThisRun += 1;
        const pausedInner = pauseIfBudgetReached('follows');
        if (pausedInner) return pausedInner;
      }
      emitProgress('follows');
    }
    markPhaseComplete('follows');
  } catch (err) {
    if (err instanceof AccountDeletionError) throw err;
    failPhase(
      'PHASE_FAILED',
      'follows',
      `Failed while cleaning up follows and organization follower counts: ${errorMessageOf(err)}`,
      isRetryableFirestoreError(err),
      err
    );
  }

  // Phase 3: Likes (strictly transactional; never falls back to bare deleteDoc).
  emitProgress('likes');
  prevSig = '';
  stagnant = 0;
  try {
    while (true) {
      const paused = pauseIfBudgetReached('likes');
      if (paused) return paused;

      const items = await retryWithBackoff(() => deps.fetchLikesBatch(uid, txBatchSize), retryOpts);
      if (items.length === 0) break;

      const sig = signatureOf(items.map((i) => `${i.postId}:${i.id}`));
      if (sig === prevSig) {
        stagnant += 1;
        if (stagnant >= maxStagnantPasses) {
          failPhase(
            'STAGNANT_PROGRESS',
            'likes',
            'Deletion paused because like records stopped advancing. Please retry.',
            true
          );
        }
      } else {
        stagnant = 0;
        prevSig = sig;
      }

      for (const item of items) {
        const res = await retryWithBackoff(() => deps.deleteLikeTransaction(uid, item), retryOpts);
        progress.counts.likesDeleted += 1;
        opsThisRun += 1;
        if (!res.decremented && res.skippedReason && res.skippedReason !== 'malformed') {
          recordSkippedPost(progress, item.postId);
        }
        const pausedInner = pauseIfBudgetReached('likes');
        if (pausedInner) return pausedInner;
      }
      emitProgress('likes');
    }
    markPhaseComplete('likes');
  } catch (err) {
    if (err instanceof AccountDeletionError) throw err;
    failPhase(
      'PHASE_FAILED',
      'likes',
      `Failed while cleaning up likes and post counters: ${errorMessageOf(err)}`,
      isRetryableFirestoreError(err),
      err
    );
  }

  // Phase 4: Comments (strictly transactional; never falls back to bare deleteDoc).
  emitProgress('comments');
  prevSig = '';
  stagnant = 0;
  try {
    while (true) {
      const paused = pauseIfBudgetReached('comments');
      if (paused) return paused;

      const items = await retryWithBackoff(() => deps.fetchCommentsBatch(uid, txBatchSize), retryOpts);
      if (items.length === 0) break;

      const sig = signatureOf(items.map((i) => `${i.postId}:${i.commentId}`));
      if (sig === prevSig) {
        stagnant += 1;
        if (stagnant >= maxStagnantPasses) {
          failPhase(
            'STAGNANT_PROGRESS',
            'comments',
            'Deletion paused because comment records stopped advancing. Please retry.',
            true
          );
        }
      } else {
        stagnant = 0;
        prevSig = sig;
      }

      for (const item of items) {
        const res = await retryWithBackoff(() => deps.deleteCommentTransaction(uid, item), retryOpts);
        progress.counts.commentsDeleted += 1;
        opsThisRun += 1;
        if (!res.decremented && res.skippedReason && res.skippedReason !== 'malformed') {
          recordSkippedPost(progress, item.postId);
        }
        const pausedInner = pauseIfBudgetReached('comments');
        if (pausedInner) return pausedInner;
      }
      emitProgress('comments');
    }
    markPhaseComplete('comments');
  } catch (err) {
    if (err instanceof AccountDeletionError) throw err;
    failPhase(
      'PHASE_FAILED',
      'comments',
      `Failed while cleaning up comments and post counters: ${errorMessageOf(err)}`,
      isRetryableFirestoreError(err),
      err
    );
  }

  // Helper for simple batched collections (posts, notifications, connections).
  const runBatchedCollectionPhase = async (
    phase: 'posts' | 'notifications' | 'connections',
    fetchBatch: (uid: string, size: number) => Promise<string[]>,
    deleteBatch: (ids: string[]) => Promise<void>,
    countKey: 'postsDeleted' | 'notificationsDeleted' | 'connectionsDeleted',
    label: string
  ): Promise<AccountDeletionResult | null> => {
    emitProgress(phase);
    let localPrevSig = '';
    let localStagnant = 0;
    try {
      while (true) {
        const paused = pauseIfBudgetReached(phase);
        if (paused) return paused;

        const ids = await retryWithBackoff(() => fetchBatch(uid, batchSize), retryOpts);
        if (ids.length === 0) break;

        const sig = signatureOf(ids);
        if (sig === localPrevSig) {
          localStagnant += 1;
          if (localStagnant >= maxStagnantPasses) {
            failPhase(
              'STAGNANT_PROGRESS',
              phase,
              `Deletion paused because ${label} stopped advancing. Please retry.`,
              true
            );
          }
        } else {
          localStagnant = 0;
          localPrevSig = sig;
        }

        await retryWithBackoff(() => deleteBatch(ids), retryOpts);
        progress.counts[countKey] += ids.length;
        opsThisRun += ids.length;
        emitProgress(phase);
      }
      markPhaseComplete(phase);
      return null;
    } catch (err) {
      if (err instanceof AccountDeletionError) throw err;
      failPhase(
        'PHASE_FAILED',
        phase,
        `Failed while cleaning up ${label}: ${errorMessageOf(err)}`,
        isRetryableFirestoreError(err),
        err
      );
      return null;
    }
  };

  // Phase 5–7: Authored posts, received notifications, connections.
  // Shared conversations and direct messages are intentionally preserved for other participants.
  const postsPaused = await runBatchedCollectionPhase(
    'posts',
    deps.fetchPostIdsBatch,
    deps.deletePostsBatch,
    'postsDeleted',
    'authored posts'
  );
  if (postsPaused) return postsPaused;

  const notifsPaused = await runBatchedCollectionPhase(
    'notifications',
    deps.fetchNotificationIdsBatch,
    deps.deleteNotificationsBatch,
    'notificationsDeleted',
    'notifications'
  );
  if (notifsPaused) return notifsPaused;

  const connsPaused = await runBatchedCollectionPhase(
    'connections',
    deps.fetchConnectionIdsBatch,
    deps.deleteConnectionsBatch,
    'connectionsDeleted',
    'connections'
  );
  if (connsPaused) return connsPaused;

  // Phase 8: Verify every dependent collection is truly empty BEFORE deleting profile/private docs.
  emitProgress('verify');
  try {
    const [
      remainingOrgs,
      remainingFollows,
      remainingLikes,
      remainingComments,
      remainingPosts,
      remainingNotifications,
      remainingConnections,
    ] = await Promise.all([
      retryWithBackoff(() => deps.countOwnedOrganizations(uid), retryOpts),
      retryWithBackoff(() => deps.fetchFollowsBatch(uid, 1), retryOpts),
      retryWithBackoff(() => deps.fetchLikesBatch(uid, 1), retryOpts),
      retryWithBackoff(() => deps.fetchCommentsBatch(uid, 1), retryOpts),
      retryWithBackoff(() => deps.fetchPostIdsBatch(uid, 1), retryOpts),
      retryWithBackoff(() => deps.fetchNotificationIdsBatch(uid, 1), retryOpts),
      retryWithBackoff(() => deps.fetchConnectionIdsBatch(uid, 1), retryOpts),
    ]);

    const leftovers: string[] = [];
    if (remainingOrgs > 0) leftovers.push('owned organizations');
    if (remainingFollows.length > 0) leftovers.push('follows');
    if (remainingLikes.length > 0) leftovers.push('likes');
    if (remainingComments.length > 0) leftovers.push('comments');
    if (remainingPosts.length > 0) leftovers.push('posts');
    if (remainingNotifications.length > 0) leftovers.push('notifications');
    if (remainingConnections.length > 0) leftovers.push('connections');

    if (leftovers.length > 0) {
      failPhase(
        'VERIFICATION_FAILED',
        'verify',
        `Cleanup verification found remaining records (${leftovers.join(', ')}). Profile was kept intact — click Resume Deletion to finish.`,
        true
      );
    }
    markPhaseComplete('verify');
  } catch (err) {
    if (err instanceof AccountDeletionError) throw err;
    failPhase(
      'VERIFICATION_FAILED',
      'verify',
      `Could not verify cleanup completion before removing profile: ${errorMessageOf(err)}`,
      isRetryableFirestoreError(err),
      err
    );
  }

  // Phase 9: Finalize profile and private user docs LAST.
  emitProgress('finalize');
  try {
    await retryWithBackoff(() => deps.finalizeProfileAndPrivateDocs(uid), retryOpts);
    markPhaseComplete('finalize');
    deps.clearCheckpoint?.(uid);
  } catch (err) {
    if (err instanceof AccountDeletionError) throw err;
    failPhase(
      'PHASE_FAILED',
      'finalize',
      `Dependent records were cleaned up, but profile removal failed: ${errorMessageOf(err)}`,
      isRetryableFirestoreError(err),
      err
    );
  }

  emitProgress('completed', false);
  return {
    status: 'completed',
    progress: {
      ...progress,
      completedPhases: [...progress.completedPhases],
      counts: { ...progress.counts },
      skippedCounterPostIds: [...progress.skippedCounterPostIds],
    },
    profileDeleted: true,
  };
}

export function getDeletionCheckpointStorageKey(uid: string): string {
  return `hiidoctors_account_deletion_${uid}`;
}

export function loadDeletionCheckpointFromStorage(uid: string): DeletionProgress | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(getDeletionCheckpointStorageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DeletionProgress;
    if (!parsed || typeof parsed !== 'object' || !parsed.counts || !Array.isArray(parsed.completedPhases)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveDeletionCheckpointToStorage(uid: string, progress: DeletionProgress): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(getDeletionCheckpointStorageKey(uid), JSON.stringify(progress));
  } catch {
    // Storage quota or privacy mode should never interrupt deletion integrity.
  }
}

export function clearDeletionCheckpointFromStorage(uid: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(getDeletionCheckpointStorageKey(uid));
  } catch {
    // Safe no-op.
  }
}
