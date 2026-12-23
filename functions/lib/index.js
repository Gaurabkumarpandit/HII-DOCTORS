"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteAccount = exports.DEFAULT_FIRESTORE_DATABASE_ID = void 0;
exports.resolveFirestoreDatabaseId = resolveFirestoreDatabaseId;
const crypto = __importStar(require("node:crypto"));
const app_1 = require("firebase-admin/app");
const auth_1 = require("firebase-admin/auth");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const deleteAccountCore_1 = require("./deleteAccountCore");
const app = (0, app_1.getApps)().length ? (0, app_1.getApp)() : (0, app_1.initializeApp)();
/**
 * HIIDOCTORS uses a named Firestore database by default.
 * Never silently fall back to '(default)' when FIRESTORE_DATABASE_ID is omitted.
 */
exports.DEFAULT_FIRESTORE_DATABASE_ID = 'ai-studio-e7505b78-be02-436b-9e9f-6b57d1322333';
const VALID_DATABASE_ID_PATTERN = /^[a-zA-Z0-9_()\-]{1,128}$/;
function resolveFirestoreDatabaseId(rawEnvValue) {
    const trimmed = rawEnvValue?.trim();
    const resolved = trimmed || exports.DEFAULT_FIRESTORE_DATABASE_ID;
    if (!VALID_DATABASE_ID_PATTERN.test(resolved)) {
        throw new Error('Invalid FIRESTORE_DATABASE_ID configuration.');
    }
    return resolved;
}
const resolvedDatabaseId = resolveFirestoreDatabaseId(process.env.FIRESTORE_DATABASE_ID);
const db = resolvedDatabaseId === '(default)'
    ? (0, firestore_1.getFirestore)(app)
    : (0, firestore_1.getFirestore)(app, resolvedDatabaseId);
const authAdmin = (0, auth_1.getAuth)(app);
const JOBS_COLLECTION = 'accountDeletionJobs';
const REGION = process.env.FUNCTIONS_REGION?.trim() || 'us-central1';
const ALLOWED_CORS_ORIGINS = [
    'https://hii-doctors-two.vercel.app',
    /^https:\/\/.*\.run\.app$/,
    /^http:\/\/localhost(:\d+)?$/,
];
function isUserNotFoundError(err) {
    const code = err?.code?.toLowerCase() ?? '';
    return code === 'auth/user-not-found';
}
function mapToHttpsError(err) {
    return new https_1.HttpsError(err.code, err.message, err.details);
}
function createFirestoreAdminStore() {
    const likeRefByPath = new Map();
    const commentRefByPath = new Map();
    const deleteSubcollection = async (parentRef, subcollectionName, batchSize) => {
        let total = 0;
        while (true) {
            const snap = await parentRef.collection(subcollectionName).limit(batchSize).get();
            if (snap.empty)
                break;
            const batch = db.batch();
            for (const docSnap of snap.docs) {
                batch.delete(docSnap.ref);
            }
            await batch.commit();
            total += snap.size;
        }
        return total;
    };
    return {
        generateLockToken: () => crypto.randomUUID(),
        getProfileIsActive: async (uid) => {
            const snap = await db.collection('profiles').doc(uid).get();
            if (!snap.exists)
                return null;
            return snap.data()?.isActive !== false;
        },
        hasAdminRecord: async (uid) => {
            const snap = await db.collection('admins').doc(uid).get();
            return snap.exists;
        },
        listOwnedOrganizations: async (uid) => {
            const orgsSnap = await db.collection('organizations').where('ownerUid', '==', uid).limit(25).get();
            const summaries = [];
            for (const orgDoc of orgsSnap.docs) {
                const data = orgDoc.data();
                const adminsSnap = await orgDoc.ref.collection('admins').limit(20).get();
                const otherAdminCount = adminsSnap.docs.filter((a) => a.id !== uid).length;
                const rawFollowers = Number(data.followersCount ?? 0);
                const followersCount = Number.isFinite(rawFollowers) && rawFollowers >= 0 ? rawFollowers : 0;
                const jobsSnap = await db
                    .collection('jobs')
                    .where('orgId', '==', orgDoc.id)
                    .where('isActive', '==', true)
                    .limit(5)
                    .get();
                summaries.push({
                    orgId: orgDoc.id,
                    otherAdminCount,
                    followersCount,
                    activeJobsCount: jobsSnap.size,
                });
            }
            return summaries;
        },
        acquireJobLock: async ({ uid, requestedByUid, authTimeSeconds, lockToken, nowMs, lockLeaseMs }) => {
            const jobRef = db.collection(JOBS_COLLECTION).doc(uid);
            return db.runTransaction(async (tx) => {
                const snap = await tx.get(jobRef);
                const existing = snap.exists ? snap.data() : null;
                if (existing?.status === 'completed') {
                    const completedJob = {
                        ...(0, deleteAccountCore_1.createInitialJobRecord)(uid, requestedByUid, authTimeSeconds, nowMs),
                        ...existing,
                    };
                    return { outcome: 'completed', job: completedJob };
                }
                const existingLease = Number(existing?.lockExpiresAtMs ?? 0);
                if (existing?.status === 'processing' && existingLease > nowMs) {
                    const lockedJob = {
                        ...(0, deleteAccountCore_1.createInitialJobRecord)(uid, requestedByUid, authTimeSeconds, nowMs),
                        ...existing,
                    };
                    return { outcome: 'locked', job: lockedJob };
                }
                const base = existing
                    ? { ...(0, deleteAccountCore_1.createInitialJobRecord)(uid, requestedByUid, authTimeSeconds, existing.createdAtMs ?? nowMs), ...existing }
                    : (0, deleteAccountCore_1.createInitialJobRecord)(uid, requestedByUid, authTimeSeconds, nowMs);
                const acquired = {
                    ...base,
                    uid,
                    status: 'processing',
                    requestedByUid,
                    authTimeSeconds,
                    attemptCount: (base.attemptCount ?? 0) + 1,
                    lockToken,
                    lockExpiresAtMs: nowMs + lockLeaseMs,
                    lastErrorCode: null,
                    lastErrorMessage: null,
                    updatedAtMs: nowMs,
                };
                tx.set(jobRef, {
                    ...acquired,
                    updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    createdAt: snap.exists ? (snap.data()?.createdAt ?? firestore_1.FieldValue.serverTimestamp()) : firestore_1.FieldValue.serverTimestamp(),
                });
                return { outcome: 'acquired', job: acquired };
            });
        },
        saveJobProgress: async (job, expectedLockToken) => {
            const jobRef = db.collection(JOBS_COLLECTION).doc(job.uid);
            await db.runTransaction(async (tx) => {
                const snap = await tx.get(jobRef);
                const current = snap.exists ? snap.data() : null;
                const callerToken = expectedLockToken ?? job.lockToken;
                // Guard against a slow zombie worker overwriting a newer attempt's lock/state.
                if (current?.status === 'processing' &&
                    current.lockToken &&
                    callerToken &&
                    current.lockToken !== callerToken) {
                    throw new deleteAccountCore_1.ServerDeletionError('aborted', 'Deletion lock was superseded by a newer retry attempt.');
                }
                tx.set(jobRef, {
                    ...job,
                    updatedAt: firestore_1.FieldValue.serverTimestamp(),
                    ...(job.status === 'completed' ? { completedAt: firestore_1.FieldValue.serverTimestamp() } : {}),
                }, { merge: true });
            });
        },
        fetchFollowsBatch: async (uid, batchSize) => {
            const snap = await db.collection('follows').where('followerUid', '==', uid).limit(batchSize).get();
            return snap.docs.map((d) => {
                const data = d.data();
                return {
                    id: d.id,
                    targetType: data.targetType === 'org' ? 'org' : 'user',
                    targetId: typeof data.targetId === 'string' && data.targetId.trim() ? data.targetId : undefined,
                };
            });
        },
        deleteUserFollowsBatch: async (ids) => {
            if (ids.length === 0)
                return;
            const batch = db.batch();
            for (const id of ids) {
                batch.delete(db.collection('follows').doc(id));
            }
            await batch.commit();
        },
        deleteOrgFollowTransaction: async (uid, item) => {
            const followRef = db.collection('follows').doc(item.id);
            if (!item.targetId) {
                await followRef.delete();
                return;
            }
            const orgRef = db.collection('organizations').doc(item.targetId);
            const followerRef = orgRef.collection('followers').doc(uid);
            await db.runTransaction(async (tx) => {
                const [followSnap, orgSnap, followerSnap] = await Promise.all([
                    tx.get(followRef),
                    tx.get(orgRef),
                    tx.get(followerRef),
                ]);
                if (followSnap.exists) {
                    tx.delete(followRef);
                }
                if (followerSnap.exists) {
                    tx.delete(followerRef);
                    if (orgSnap.exists) {
                        const rawCount = Number(orgSnap.data()?.followersCount ?? 0);
                        const currentCount = Number.isFinite(rawCount) && rawCount >= 0 ? rawCount : 0;
                        tx.update(orgRef, {
                            followersCount: Math.max(0, currentCount - 1),
                            updatedAt: firestore_1.FieldValue.serverTimestamp(),
                        });
                    }
                }
            });
        },
        fetchLikesBatch: async (uid, batchSize) => {
            likeRefByPath.clear();
            const snap = await db.collectionGroup('likes').where('likerUid', '==', uid).limit(batchSize).get();
            return snap.docs.map((d) => {
                likeRefByPath.set(d.ref.path, d.ref);
                const data = d.data();
                return {
                    path: d.ref.path,
                    postId: String(data.postId || d.ref.parent.parent?.id || ''),
                    likerUid: String(data.likerUid || uid),
                };
            });
        },
        deleteLikeTransaction: async (item) => {
            const likeRef = likeRefByPath.get(item.path) ?? db.doc(item.path);
            if (!item.postId) {
                await likeRef.delete();
                return { decremented: false, skippedReason: 'malformed' };
            }
            const postRef = db.collection('posts').doc(item.postId);
            return db.runTransaction(async (tx) => {
                const [likeSnap, postSnap] = await Promise.all([tx.get(likeRef), tx.get(postRef)]);
                if (!likeSnap.exists) {
                    return { decremented: false, skippedReason: 'already_deleted' };
                }
                tx.delete(likeRef);
                if (!postSnap.exists) {
                    return { decremented: false, skippedReason: 'post_missing' };
                }
                if (postSnap.data()?.isActive !== true) {
                    return { decremented: false, skippedReason: 'post_inactive' };
                }
                const rawCount = Number(postSnap.data()?.likesCount ?? 0);
                const currentCount = Number.isFinite(rawCount) && rawCount >= 0 ? rawCount : 0;
                tx.update(postRef, {
                    likesCount: Math.max(0, currentCount - 1),
                    updatedAt: firestore_1.FieldValue.serverTimestamp(),
                });
                return { decremented: true };
            });
        },
        fetchCommentsBatch: async (uid, batchSize) => {
            commentRefByPath.clear();
            const snap = await db.collectionGroup('comments').where('authorUid', '==', uid).limit(batchSize).get();
            return snap.docs.map((d) => {
                commentRefByPath.set(d.ref.path, d.ref);
                const data = d.data();
                return {
                    path: d.ref.path,
                    postId: String(data.postId || d.ref.parent.parent?.id || ''),
                    commentId: String(data.commentId || d.id),
                    authorUid: String(data.authorUid || uid),
                };
            });
        },
        deleteCommentTransaction: async (item) => {
            const commentRef = commentRefByPath.get(item.path) ?? db.doc(item.path);
            if (!item.postId) {
                await commentRef.delete();
                return { decremented: false, skippedReason: 'malformed' };
            }
            const postRef = db.collection('posts').doc(item.postId);
            return db.runTransaction(async (tx) => {
                const [commentSnap, postSnap] = await Promise.all([tx.get(commentRef), tx.get(postRef)]);
                if (!commentSnap.exists) {
                    return { decremented: false, skippedReason: 'already_deleted' };
                }
                tx.delete(commentRef);
                if (!postSnap.exists) {
                    return { decremented: false, skippedReason: 'post_missing' };
                }
                if (postSnap.data()?.isActive !== true) {
                    return { decremented: false, skippedReason: 'post_inactive' };
                }
                const rawCount = Number(postSnap.data()?.commentsCount ?? 0);
                const currentCount = Number.isFinite(rawCount) && rawCount >= 0 ? rawCount : 0;
                tx.update(postRef, {
                    commentsCount: Math.max(0, currentCount - 1),
                    lastCommentId: item.commentId,
                    updatedAt: firestore_1.FieldValue.serverTimestamp(),
                });
                return { decremented: true };
            });
        },
        fetchPostIdsBatch: async (uid, batchSize) => {
            const snap = await db.collection('posts').where('authorUid', '==', uid).limit(batchSize).get();
            return snap.docs.map((d) => d.id);
        },
        deletePostWithSubcollections: async (postId, batchSize) => {
            const postRef = db.collection('posts').doc(postId);
            const [likesDeleted, commentsDeleted] = await Promise.all([
                deleteSubcollection(postRef, 'likes', batchSize),
                deleteSubcollection(postRef, 'comments', batchSize),
            ]);
            const snap = await postRef.get();
            if (snap.exists) {
                await postRef.delete();
                return { subdocsDeleted: likesDeleted + commentsDeleted, postDeleted: true };
            }
            return { subdocsDeleted: likesDeleted + commentsDeleted, postDeleted: false };
        },
        fetchReceivedNotificationIdsBatch: async (uid, batchSize) => {
            const snap = await db.collection('notifications').where('recipientUid', '==', uid).limit(batchSize).get();
            return snap.docs.map((d) => d.id);
        },
        fetchActorNotificationIdsBatch: async (uid, batchSize) => {
            const snap = await db.collection('notifications').where('actorUid', '==', uid).limit(batchSize).get();
            return snap.docs.map((d) => d.id);
        },
        deleteNotificationsBatch: async (ids) => {
            if (ids.length === 0)
                return;
            const batch = db.batch();
            for (const id of ids) {
                batch.delete(db.collection('notifications').doc(id));
            }
            await batch.commit();
        },
        fetchConnectionIdsBatch: async (uid, batchSize) => {
            const snap = await db
                .collection('connections')
                .where('participantUids', 'array-contains', uid)
                .limit(batchSize)
                .get();
            return snap.docs.map((d) => d.id);
        },
        deleteConnectionsBatch: async (ids) => {
            if (ids.length === 0)
                return;
            const batch = db.batch();
            for (const id of ids) {
                batch.delete(db.collection('connections').doc(id));
            }
            await batch.commit();
        },
        deleteProfileAndPrivateDocs: async (uid) => {
            const profileRef = db.collection('profiles').doc(uid);
            const privateRef = db.collection('usersPrivate').doc(uid);
            const [profileSnap, privateSnap] = await Promise.all([profileRef.get(), privateRef.get()]);
            const batch = db.batch();
            if (profileSnap.exists)
                batch.delete(profileRef);
            if (privateSnap.exists)
                batch.delete(privateRef);
            if (profileSnap.exists || privateSnap.exists) {
                await batch.commit();
            }
            return { profileDeleted: profileSnap.exists, privateDocDeleted: privateSnap.exists };
        },
        hasRemainingDocs: async (collectionName, uid) => {
            switch (collectionName) {
                case 'follows':
                    return !(await db.collection('follows').where('followerUid', '==', uid).limit(1).get()).empty;
                case 'likes':
                    return !(await db.collectionGroup('likes').where('likerUid', '==', uid).limit(1).get()).empty;
                case 'comments':
                    return !(await db.collectionGroup('comments').where('authorUid', '==', uid).limit(1).get()).empty;
                case 'posts':
                    return !(await db.collection('posts').where('authorUid', '==', uid).limit(1).get()).empty;
                case 'notifications_received':
                    return !(await db.collection('notifications').where('recipientUid', '==', uid).limit(1).get()).empty;
                case 'notifications_actor':
                    return !(await db.collection('notifications').where('actorUid', '==', uid).limit(1).get()).empty;
                case 'connections':
                    return !(await db.collection('connections').where('participantUids', 'array-contains', uid).limit(1).get()).empty;
                case 'profile':
                    return (await db.collection('profiles').doc(uid).get()).exists;
                case 'usersPrivate':
                    return (await db.collection('usersPrivate').doc(uid).get()).exists;
            }
        },
        revokeRefreshTokens: async (uid) => {
            try {
                await authAdmin.revokeRefreshTokens(uid);
            }
            catch (err) {
                if (isUserNotFoundError(err))
                    return;
                throw err;
            }
        },
        deleteAuthUser: async (uid) => {
            try {
                await authAdmin.deleteUser(uid);
            }
            catch (err) {
                if (isUserNotFoundError(err))
                    return;
                throw err;
            }
        },
    };
}
/**
 * Callable HTTPS Cloud Function: deleteAccount
 *
 * Performs authenticated, recent-login-verified, lock-guarded, idempotent server-side
 * account deletion including recursive post subcollection cleanup, cross-recipient
 * actor notification removal, refresh-token revocation, and Auth user deletion.
 *
 * NOTE: Requires Firebase Blaze plan to deploy Cloud Functions.
 */
exports.deleteAccount = (0, https_1.onCall)({
    region: REGION,
    timeoutSeconds: 540,
    memory: '512MiB',
    maxInstances: 10,
    cors: ALLOWED_CORS_ORIGINS,
}, async (request) => {
    const callerAuth = request.auth
        ? {
            uid: request.auth.uid,
            emailVerified: request.auth.token.email_verified === true,
            authTimeSeconds: Number(request.auth.token.auth_time ?? 0),
        }
        : null;
    try {
        const store = createFirestoreAdminStore();
        return await (0, deleteAccountCore_1.executeServerAccountDeletion)(callerAuth, (request.data ?? {}), store, {
            // Safely pause & checkpoint before Cloud Functions' 540s hard kill.
            maxOperationsPerRun: 5_000,
            maxExecutionMs: 420_000,
        });
    }
    catch (err) {
        if (err instanceof deleteAccountCore_1.ServerDeletionError) {
            throw mapToHttpsError(err);
        }
        throw new https_1.HttpsError('internal', 'Account deletion failed unexpectedly. Please retry.');
    }
});
//# sourceMappingURL=index.js.map