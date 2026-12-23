"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ServerDeletionError = void 0;
exports.createEmptyCounts = createEmptyCounts;
exports.createInitialJobRecord = createInitialJobRecord;
exports.sanitizeErrorMessage = sanitizeErrorMessage;
exports.validateDeleteAccountCaller = validateDeleteAccountCaller;
exports.executeServerAccountDeletion = executeServerAccountDeletion;
class ServerDeletionError extends Error {
    code;
    details;
    constructor(code, message, details) {
        super(message);
        this.name = 'ServerDeletionError';
        this.code = code;
        this.details = details;
    }
}
exports.ServerDeletionError = ServerDeletionError;
const VALID_UID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
function createEmptyCounts() {
    return {
        userFollowsDeleted: 0,
        orgFollowsDeleted: 0,
        likesDeleted: 0,
        commentsDeleted: 0,
        postsDeleted: 0,
        postSubdocsDeleted: 0,
        notificationsReceivedDeleted: 0,
        notificationsActorDeleted: 0,
        connectionsDeleted: 0,
        profileDeleted: false,
        privateDocDeleted: false,
        tokensRevoked: false,
        authUserDeleted: false,
    };
}
function createInitialJobRecord(uid, requestedByUid, authTimeSeconds, nowMs) {
    return {
        uid,
        status: 'pending',
        phase: 'preflight',
        completedPhases: [],
        counts: createEmptyCounts(),
        attemptCount: 0,
        lockToken: null,
        lockExpiresAtMs: null,
        requestedByUid,
        authTimeSeconds,
        lastErrorCode: null,
        lastErrorMessage: null,
        orgDecision: 'none',
        blockedOrgIds: [],
        skippedCounterPostIds: [],
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
        completedAtMs: null,
    };
}
function isRetryableError(error) {
    const raw = error instanceof Error
        ? `${error.code ?? ''} ${error.message}`
        : String(error);
    const lower = raw.toLowerCase();
    if (lower.includes('permission-denied') ||
        lower.includes('requires an index') ||
        lower.includes('failed-precondition') ||
        lower.includes('invalid-argument') ||
        lower.includes('unauthenticated')) {
        return false;
    }
    return (lower.includes('aborted') ||
        lower.includes('contention') ||
        lower.includes('unavailable') ||
        lower.includes('deadline-exceeded') ||
        lower.includes('resource-exhausted') ||
        lower.includes('internal') ||
        lower.includes('network'));
}
const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function retry(fn, maxRetries, baseDelayMs, sleep) {
    let attempt = 0;
    while (true) {
        try {
            return await fn();
        }
        catch (err) {
            if (attempt >= maxRetries || !isRetryableError(err)) {
                throw err;
            }
            await sleep(baseDelayMs * Math.pow(2, attempt));
            attempt += 1;
        }
    }
}
function sanitizeErrorMessage(err) {
    const msg = err instanceof Error ? err.message : String(err);
    const redacted = msg
        .replace(/[\r\n]+/g, ' ')
        .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[redacted-email]')
        .replace(/projects\/[a-zA-Z0-9_-]+(\/databases\/[a-zA-Z0-9_()\-]+)?/g, '[redacted-resource]')
        .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [redacted]')
        .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[redacted-token]')
        .trim();
    return redacted.slice(0, 240) || 'Unexpected error during account deletion.';
}
function signature(ids) {
    return [...ids].sort().join('|');
}
function recordSkippedPost(job, postId) {
    if (!postId)
        return;
    if (!job.skippedCounterPostIds.includes(postId) && job.skippedCounterPostIds.length < 500) {
        job.skippedCounterPostIds.push(postId);
    }
}
function toResponse(job, alreadyCompleted = false, hasMoreWork = false) {
    return {
        jobId: job.uid,
        status: job.status,
        phase: job.phase,
        counts: { ...job.counts },
        authUserDeleted: job.counts.authUserDeleted,
        tokensRevoked: job.counts.tokensRevoked,
        hasMoreWork,
        blockedOrgIds: [...job.blockedOrgIds],
        skippedCounterPostIds: [...job.skippedCounterPostIds],
        completedAtMs: job.completedAtMs,
        alreadyCompleted,
    };
}
/**
 * Validates authentication, authorization, confirmation phrase, and recency.
 * Rejects any attempt to delete another user's account.
 */
function validateDeleteAccountCaller(auth, input, nowMs, maxAuthAgeSeconds) {
    if (!auth || !auth.uid || !VALID_UID_PATTERN.test(auth.uid)) {
        throw new ServerDeletionError('unauthenticated', 'Authentication is required to delete your account.');
    }
    if (!auth.emailVerified) {
        throw new ServerDeletionError('permission-denied', 'Your email address must be verified before deleting your account.');
    }
    const safeInput = input && typeof input === 'object' ? input : {};
    if (safeInput.targetUid !== undefined && safeInput.targetUid !== null) {
        if (typeof safeInput.targetUid !== 'string' || safeInput.targetUid !== auth.uid) {
            throw new ServerDeletionError('permission-denied', 'You can only delete your own account.');
        }
    }
    if (safeInput.confirmPhrase !== 'DELETE') {
        throw new ServerDeletionError('invalid-argument', 'Type DELETE to confirm permanent account deletion.', { reason: 'confirmation_required' });
    }
    const nowSeconds = Math.floor(nowMs / 1000);
    if (typeof auth.authTimeSeconds !== 'number' ||
        !Number.isFinite(auth.authTimeSeconds) ||
        auth.authTimeSeconds <= 0 ||
        nowSeconds - auth.authTimeSeconds > maxAuthAgeSeconds) {
        throw new ServerDeletionError('failed-precondition', 'Recent sign-in is required before deleting your account. Please re-authenticate and try again.', { reason: 'auth_too_old', maxAuthAgeSeconds });
    }
    return auth;
}
/**
 * Core server-side account deletion orchestrator.
 * Strictly idempotent, lock-guarded against concurrent execution, and never swallows errors.
 */
async function executeServerAccountDeletion(auth, input, store, options = {}) {
    const nowMs = store.nowMs ?? Date.now;
    const sleep = store.sleep ?? defaultSleep;
    const generateLockToken = store.generateLockToken ?? (() => `lock_${nowMs()}_${Math.random().toString(36).slice(2, 12)}`);
    const batchSize = Math.max(1, Math.min(400, options.batchSize ?? 200));
    const txBatchSize = Math.max(1, Math.min(200, options.txBatchSize ?? 100));
    const maxAuthAgeSeconds = options.maxAuthAgeSeconds ?? 300;
    const lockLeaseMs = options.lockLeaseMs ?? 5 * 60 * 1000;
    const maxRetries = options.maxRetries ?? 3;
    const baseRetryDelayMs = options.baseRetryDelayMs ?? 150;
    const maxStagnantPasses = options.maxStagnantPasses ?? 2;
    const maxOperationsPerRun = options.maxOperationsPerRun ?? Number.POSITIVE_INFINITY;
    const maxExecutionMs = options.maxExecutionMs ?? Number.POSITIVE_INFINITY;
    const startedAtMs = nowMs();
    const verifiedAuth = validateDeleteAccountCaller(auth, input, startedAtMs, maxAuthAgeSeconds);
    const uid = verifiedAuth.uid;
    const lockToken = generateLockToken();
    // Atomically acquire job lock to prevent concurrent deletion requests.
    const lockResult = await store.acquireJobLock({
        uid,
        requestedByUid: uid,
        authTimeSeconds: verifiedAuth.authTimeSeconds,
        lockToken,
        nowMs: startedAtMs,
        lockLeaseMs,
    });
    if (lockResult.outcome === 'completed') {
        return toResponse(lockResult.job, true, false);
    }
    if (lockResult.outcome === 'locked') {
        throw new ServerDeletionError('aborted', 'An account deletion request is already in progress. Please wait for it to finish.', { jobId: uid, status: lockResult.job.status, phase: lockResult.job.phase });
    }
    const job = {
        ...lockResult.job,
        completedPhases: [...lockResult.job.completedPhases],
        counts: { ...lockResult.job.counts },
        blockedOrgIds: [...lockResult.job.blockedOrgIds],
        skippedCounterPostIds: [...lockResult.job.skippedCounterPostIds],
        status: 'processing',
        lastErrorCode: null,
        lastErrorMessage: null,
        updatedAtMs: nowMs(),
    };
    let opsThisRun = 0;
    const persistProgress = async (phase, markDone = false) => {
        job.phase = phase;
        if (markDone && !job.completedPhases.includes(phase)) {
            job.completedPhases.push(phase);
        }
        job.updatedAtMs = nowMs();
        job.lockExpiresAtMs = nowMs() + lockLeaseMs;
        await store.saveJobProgress(job, lockToken);
    };
    const pauseAndPersist = async (phase) => {
        job.status = 'pending';
        job.phase = phase;
        job.lockToken = null;
        job.lockExpiresAtMs = null;
        job.lastErrorCode = null;
        job.lastErrorMessage = null;
        job.updatedAtMs = nowMs();
        await store.saveJobProgress(job, lockToken);
        return toResponse(job, false, true);
    };
    const failAndPersist = async (code, phase, clientMessage, extraDetails, rawErrorForAudit) => {
        job.status = 'failed';
        job.phase = phase;
        job.lastErrorCode = code;
        job.lastErrorMessage = sanitizeErrorMessage(rawErrorForAudit ?? clientMessage);
        job.lockToken = null;
        job.lockExpiresAtMs = null;
        job.updatedAtMs = nowMs();
        await store.saveJobProgress(job, lockToken);
        throw new ServerDeletionError(code, clientMessage, {
            jobId: uid,
            status: 'failed',
            phase,
            ...extraDetails,
        });
    };
    const shouldPauseNow = () => opsThisRun >= maxOperationsPerRun || nowMs() - startedAtMs >= maxExecutionMs;
    // Phase 1: Preflight authorization & dependency checks (NO mutations before passing).
    await persistProgress('preflight');
    try {
        const isProfileActive = await retry(() => store.getProfileIsActive(uid), maxRetries, baseRetryDelayMs, sleep);
        if (isProfileActive === false) {
            await failAndPersist('permission-denied', 'preflight', 'Suspended accounts cannot self-delete. Contact support.');
        }
        const isAdmin = await retry(() => store.hasAdminRecord(uid), maxRetries, baseRetryDelayMs, sleep);
        if (isAdmin) {
            await failAndPersist('permission-denied', 'preflight', 'Administrator accounts cannot be self-deleted. An authorized server-side admin workflow must revoke privileges first.', { reason: 'admin_account' });
        }
        const ownedOrgs = await retry(() => store.listOwnedOrganizations(uid), maxRetries, baseRetryDelayMs, sleep);
        if (ownedOrgs.length > 0) {
            job.orgDecision = 'blocked_has_orgs';
            job.blockedOrgIds = ownedOrgs.slice(0, 50).map((o) => o.orgId);
            const hasDependents = ownedOrgs.some((o) => o.otherAdminCount > 0 || o.followersCount > 0 || o.activeJobsCount > 0);
            const msg = hasDependents
                ? `You own ${ownedOrgs.length} organization${ownedOrgs.length === 1 ? '' : 's'} with active admins, followers, or job listings. Transfer ownership or remove them before deleting your account.`
                : `You own ${ownedOrgs.length} organization${ownedOrgs.length === 1 ? '' : 's'}. Delete or transfer ownership before deleting your account.`;
            await failAndPersist('failed-precondition', 'preflight', msg, {
                reason: 'owns_organizations',
                blockedOrgIds: job.blockedOrgIds,
                ownedOrganizations: ownedOrgs.slice(0, 10),
            });
        }
        job.orgDecision = 'none';
        job.blockedOrgIds = [];
        await persistProgress('preflight', true);
    }
    catch (err) {
        if (err instanceof ServerDeletionError)
            throw err;
        await failAndPersist('internal', 'preflight', 'Preflight verification failed due to a temporary error. Retry to resume.', undefined, err);
    }
    // Phase 2: Follows (user follows in batches, org follows strictly transactional).
    await persistProgress('follows');
    try {
        let prevSig = '';
        let stagnant = 0;
        while (true) {
            if (shouldPauseNow())
                return await pauseAndPersist('follows');
            const items = await retry(() => store.fetchFollowsBatch(uid, batchSize), maxRetries, baseRetryDelayMs, sleep);
            if (items.length === 0)
                break;
            const sig = signature(items.map((i) => i.id));
            if (sig === prevSig) {
                stagnant += 1;
                if (stagnant >= maxStagnantPasses) {
                    await failAndPersist('aborted', 'follows', 'Follow cleanup stopped advancing. Retry to resume.');
                }
            }
            else {
                stagnant = 0;
                prevSig = sig;
            }
            const userFollows = items.filter((f) => !(f.targetType === 'org' && f.targetId));
            const orgFollows = items.filter((f) => f.targetType === 'org' && Boolean(f.targetId));
            if (userFollows.length > 0) {
                await retry(() => store.deleteUserFollowsBatch(userFollows.map((f) => f.id)), maxRetries, baseRetryDelayMs, sleep);
                job.counts.userFollowsDeleted += userFollows.length;
                opsThisRun += userFollows.length;
                await persistProgress('follows');
            }
            for (const orgFollow of orgFollows) {
                if (shouldPauseNow())
                    return await pauseAndPersist('follows');
                await retry(() => store.deleteOrgFollowTransaction(uid, orgFollow), maxRetries, baseRetryDelayMs, sleep);
                job.counts.orgFollowsDeleted += 1;
                opsThisRun += 1;
            }
            await persistProgress('follows');
        }
        await persistProgress('follows', true);
    }
    catch (err) {
        if (err instanceof ServerDeletionError)
            throw err;
        await failAndPersist('internal', 'follows', 'Failed cleaning up follows. Retry to resume safely.', undefined, err);
    }
    // Phase 3: Likes (strictly transactional; decrements likesCount even on private posts).
    await persistProgress('likes');
    try {
        let prevSig = '';
        let stagnant = 0;
        while (true) {
            if (shouldPauseNow())
                return await pauseAndPersist('likes');
            const items = await retry(() => store.fetchLikesBatch(uid, txBatchSize), maxRetries, baseRetryDelayMs, sleep);
            if (items.length === 0)
                break;
            const sig = signature(items.map((i) => i.path));
            if (sig === prevSig) {
                stagnant += 1;
                if (stagnant >= maxStagnantPasses) {
                    await failAndPersist('aborted', 'likes', 'Like cleanup stopped advancing. Retry to resume.');
                }
            }
            else {
                stagnant = 0;
                prevSig = sig;
            }
            for (const item of items) {
                if (shouldPauseNow())
                    return await pauseAndPersist('likes');
                const res = await retry(() => store.deleteLikeTransaction(item), maxRetries, baseRetryDelayMs, sleep);
                job.counts.likesDeleted += 1;
                opsThisRun += 1;
                if (!res.decremented && (res.skippedReason === 'post_missing' || res.skippedReason === 'post_inactive')) {
                    recordSkippedPost(job, item.postId);
                }
            }
            await persistProgress('likes');
        }
        await persistProgress('likes', true);
    }
    catch (err) {
        if (err instanceof ServerDeletionError)
            throw err;
        await failAndPersist('internal', 'likes', 'Failed cleaning up likes. Retry to resume safely.', undefined, err);
    }
    // Phase 4: Comments (strictly transactional; decrements commentsCount even on private posts).
    await persistProgress('comments');
    try {
        let prevSig = '';
        let stagnant = 0;
        while (true) {
            if (shouldPauseNow())
                return await pauseAndPersist('comments');
            const items = await retry(() => store.fetchCommentsBatch(uid, txBatchSize), maxRetries, baseRetryDelayMs, sleep);
            if (items.length === 0)
                break;
            const sig = signature(items.map((i) => i.path));
            if (sig === prevSig) {
                stagnant += 1;
                if (stagnant >= maxStagnantPasses) {
                    await failAndPersist('aborted', 'comments', 'Comment cleanup stopped advancing. Retry to resume.');
                }
            }
            else {
                stagnant = 0;
                prevSig = sig;
            }
            for (const item of items) {
                if (shouldPauseNow())
                    return await pauseAndPersist('comments');
                const res = await retry(() => store.deleteCommentTransaction(item), maxRetries, baseRetryDelayMs, sleep);
                job.counts.commentsDeleted += 1;
                opsThisRun += 1;
                if (!res.decremented && (res.skippedReason === 'post_missing' || res.skippedReason === 'post_inactive')) {
                    recordSkippedPost(job, item.postId);
                }
            }
            await persistProgress('comments');
        }
        await persistProgress('comments', true);
    }
    catch (err) {
        if (err instanceof ServerDeletionError)
            throw err;
        await failAndPersist('internal', 'comments', 'Failed cleaning up comments. Retry to resume safely.', undefined, err);
    }
    // Phase 5: Authored posts + recursive cleanup of ALL subcollections (other users' likes & comments).
    await persistProgress('posts');
    try {
        let prevSig = '';
        let stagnant = 0;
        while (true) {
            if (shouldPauseNow())
                return await pauseAndPersist('posts');
            const postIds = await retry(() => store.fetchPostIdsBatch(uid, batchSize), maxRetries, baseRetryDelayMs, sleep);
            if (postIds.length === 0)
                break;
            const sig = signature(postIds);
            if (sig === prevSig) {
                stagnant += 1;
                if (stagnant >= maxStagnantPasses) {
                    await failAndPersist('aborted', 'posts', 'Post cleanup stopped advancing. Retry to resume.');
                }
            }
            else {
                stagnant = 0;
                prevSig = sig;
            }
            for (const postId of postIds) {
                if (shouldPauseNow())
                    return await pauseAndPersist('posts');
                const res = await retry(() => store.deletePostWithSubcollections(postId, batchSize), maxRetries, baseRetryDelayMs, sleep);
                job.counts.postSubdocsDeleted += res.subdocsDeleted;
                if (res.postDeleted) {
                    job.counts.postsDeleted += 1;
                }
                opsThisRun += 1 + res.subdocsDeleted;
            }
            await persistProgress('posts');
        }
        await persistProgress('posts', true);
    }
    catch (err) {
        if (err instanceof ServerDeletionError)
            throw err;
        await failAndPersist('internal', 'posts', 'Failed cleaning up authored posts and nested records. Retry to resume safely.', undefined, err);
    }
    // Phase 6: Notifications received by user.
    await persistProgress('notifications_received');
    try {
        let prevSig = '';
        let stagnant = 0;
        while (true) {
            if (shouldPauseNow())
                return await pauseAndPersist('notifications_received');
            const ids = await retry(() => store.fetchReceivedNotificationIdsBatch(uid, batchSize), maxRetries, baseRetryDelayMs, sleep);
            if (ids.length === 0)
                break;
            const sig = signature(ids);
            if (sig === prevSig) {
                stagnant += 1;
                if (stagnant >= maxStagnantPasses) {
                    await failAndPersist('aborted', 'notifications_received', 'Received notification cleanup stopped advancing.');
                }
            }
            else {
                stagnant = 0;
                prevSig = sig;
            }
            await retry(() => store.deleteNotificationsBatch(ids), maxRetries, baseRetryDelayMs, sleep);
            job.counts.notificationsReceivedDeleted += ids.length;
            opsThisRun += ids.length;
            await persistProgress('notifications_received');
        }
        await persistProgress('notifications_received', true);
    }
    catch (err) {
        if (err instanceof ServerDeletionError)
            throw err;
        await failAndPersist('internal', 'notifications_received', 'Failed cleaning up received notifications. Retry to resume safely.', undefined, err);
    }
    // Phase 7: Notifications where user is the actor (including across other recipients' inboxes).
    await persistProgress('notifications_actor');
    try {
        let prevSig = '';
        let stagnant = 0;
        while (true) {
            if (shouldPauseNow())
                return await pauseAndPersist('notifications_actor');
            const ids = await retry(() => store.fetchActorNotificationIdsBatch(uid, batchSize), maxRetries, baseRetryDelayMs, sleep);
            if (ids.length === 0)
                break;
            const sig = signature(ids);
            if (sig === prevSig) {
                stagnant += 1;
                if (stagnant >= maxStagnantPasses) {
                    await failAndPersist('aborted', 'notifications_actor', 'Actor notification cleanup stopped advancing.');
                }
            }
            else {
                stagnant = 0;
                prevSig = sig;
            }
            await retry(() => store.deleteNotificationsBatch(ids), maxRetries, baseRetryDelayMs, sleep);
            job.counts.notificationsActorDeleted += ids.length;
            opsThisRun += ids.length;
            await persistProgress('notifications_actor');
        }
        await persistProgress('notifications_actor', true);
    }
    catch (err) {
        if (err instanceof ServerDeletionError)
            throw err;
        await failAndPersist('internal', 'notifications_actor', 'Failed cleaning up notifications referencing this user. Retry to resume safely.', undefined, err);
    }
    // Phase 8: Mutual connections.
    // Shared conversations and direct messages are intentionally preserved per product requirements.
    await persistProgress('connections');
    try {
        let prevSig = '';
        let stagnant = 0;
        while (true) {
            if (shouldPauseNow())
                return await pauseAndPersist('connections');
            const ids = await retry(() => store.fetchConnectionIdsBatch(uid, batchSize), maxRetries, baseRetryDelayMs, sleep);
            if (ids.length === 0)
                break;
            const sig = signature(ids);
            if (sig === prevSig) {
                stagnant += 1;
                if (stagnant >= maxStagnantPasses) {
                    await failAndPersist('aborted', 'connections', 'Connection cleanup stopped advancing.');
                }
            }
            else {
                stagnant = 0;
                prevSig = sig;
            }
            await retry(() => store.deleteConnectionsBatch(ids), maxRetries, baseRetryDelayMs, sleep);
            job.counts.connectionsDeleted += ids.length;
            opsThisRun += ids.length;
            await persistProgress('connections');
        }
        await persistProgress('connections', true);
    }
    catch (err) {
        if (err instanceof ServerDeletionError)
            throw err;
        await failAndPersist('internal', 'connections', 'Failed cleaning up connections. Retry to resume safely.', undefined, err);
    }
    // Phase 9: Remove public profile and private account metadata docs.
    await persistProgress('profile');
    try {
        const res = await retry(() => store.deleteProfileAndPrivateDocs(uid), maxRetries, baseRetryDelayMs, sleep);
        job.counts.profileDeleted = job.counts.profileDeleted || res.profileDeleted;
        job.counts.privateDocDeleted = job.counts.privateDocDeleted || res.privateDocDeleted;
        await persistProgress('profile', true);
    }
    catch (err) {
        if (err instanceof ServerDeletionError)
            throw err;
        await failAndPersist('internal', 'profile', 'Failed removing profile documents. Retry to resume safely.', undefined, err);
    }
    // Phase 10: Verify EVERY required collection and profile doc is empty BEFORE revoking tokens / deleting Auth user.
    await persistProgress('verify');
    try {
        const checks = [
            { key: 'follows', label: 'follows' },
            { key: 'likes', label: 'likes' },
            { key: 'comments', label: 'comments' },
            { key: 'posts', label: 'posts' },
            { key: 'notifications_received', label: 'received notifications' },
            { key: 'notifications_actor', label: 'actor notifications' },
            { key: 'connections', label: 'connections' },
            { key: 'profile', label: 'public profile' },
            { key: 'usersPrivate', label: 'private account document' },
        ];
        const results = await Promise.all(checks.map((c) => retry(() => store.hasRemainingDocs(c.key, uid), maxRetries, baseRetryDelayMs, sleep)));
        const leftovers = checks.filter((_, idx) => results[idx]).map((c) => c.label);
        if (leftovers.length > 0) {
            await failAndPersist('aborted', 'verify', `Cleanup verification found remaining records (${leftovers.join(', ')}). Auth user was NOT deleted. Retry to finish.`);
        }
        await persistProgress('verify', true);
    }
    catch (err) {
        if (err instanceof ServerDeletionError)
            throw err;
        await failAndPersist('internal', 'verify', 'Cleanup verification failed due to a temporary error. Retry to resume.', undefined, err);
    }
    // Phase 11: Revoke all Firebase Auth refresh tokens across all devices.
    await persistProgress('revoke_tokens');
    try {
        await retry(() => store.revokeRefreshTokens(uid), maxRetries, baseRetryDelayMs, sleep);
        job.counts.tokensRevoked = true;
        await persistProgress('revoke_tokens', true);
    }
    catch (err) {
        if (err instanceof ServerDeletionError)
            throw err;
        await failAndPersist('internal', 'revoke_tokens', 'Data was cleaned up, but refresh-token revocation failed. Retry to finish.', undefined, err);
    }
    // Phase 12: Delete Firebase Authentication user ONLY after cleanup, verification, and revocation succeeded.
    await persistProgress('delete_auth');
    try {
        await retry(() => store.deleteAuthUser(uid), maxRetries, baseRetryDelayMs, sleep);
        job.counts.authUserDeleted = true;
        await persistProgress('delete_auth', true);
    }
    catch (err) {
        if (err instanceof ServerDeletionError)
            throw err;
        await failAndPersist('internal', 'delete_auth', 'Data was cleaned up and tokens revoked, but deleting the sign-in account failed. Retry to finish.', undefined, err);
    }
    // Phase 13: Mark auditable job completed and release lock.
    job.status = 'completed';
    job.phase = 'completed';
    job.lockToken = null;
    job.lockExpiresAtMs = null;
    job.lastErrorCode = null;
    job.lastErrorMessage = null;
    job.completedAtMs = nowMs();
    job.updatedAtMs = nowMs();
    await store.saveJobProgress(job, lockToken);
    return toResponse(job, false, false);
}
//# sourceMappingURL=deleteAccountCore.js.map