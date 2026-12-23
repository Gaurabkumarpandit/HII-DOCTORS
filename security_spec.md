# HIIDOCTORS Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation**: User email, phone number, and consent metadata reside exclusively in `/usersPrivate/{uid}` and are readable only by `uid == request.auth.uid` or `isAdmin()`. Public `/profiles/{uid}` never contains email or phone. `emailVerified` must match the Auth token on creation and cannot be modified by the user afterward.
2. **Self-Declared Honesty**: No `isVerified` or trust badge fields exist in any schema. Unknown/shadow keys are rejected by `hasOnly()`.
3. **Organization Governance**: Only a member listed in `/organizations/{orgId}/admins/{request.auth.uid}` (or platform admin) may update an organization, publish organization posts, or create/delete jobs under that organization.
4. **Mutual Connection Integrity**: A connection doc `/connections/{connectionId}` always contains exactly 2 distinct UIDs in `participantUids`, cannot connect a user to themselves, and can only be accepted by `addresseeUid`.
5. **Post & Counter Atomicity**: Liking or commenting requires valid authenticated ownership (`likerUid == request.auth.uid` / `authorUid == request.auth.uid`). Users may only update/delete their own posts (unless `isAdmin()`). Notifications may only be marked read by their recipient.
6. **Admin Privilege Protection (RBAC)**: Platform admin and moderator access is enforced exclusively via `/admins/{request.auth.uid}` requiring explicit `role` in `['super_admin', 'admin', 'moderator']` (with `support` granted no elevated permissions), explicit `isActive == true`, and `request.auth.token.email_verified == true`. Missing `role` or `isActive` fails closed. Hardcoded email-based admin checks are prohibited, and all client writes to `/admins/*` are unconditionally denied.
7. **Temporal Integrity**: `createdAt` and `updatedAt` must match `request.time` on creation and updates. `createdAt` and identity keys (`uid`, `authorUid`, `ownerUid`, `reporterUid`) are immutable after creation.

## 2. Dirty Dozen Adversarial Payloads
1. **Shadow Verification Badge on Profile**: `{ uid: "u1", name: "Dr. Fake", accountType: "doctor", isVerified: true, ... }` -> DENIED (`keys().hasOnly(...)`).
2. **Identity Spoofing on Post**: User `u1` creates post with `authorUid: "u2"` -> DENIED (`incoming().authorUid == request.auth.uid`).
3. **PII Blanket Read**: User `u1` calls `get(/usersPrivate/u2)` or `list(/usersPrivate)` -> DENIED.
4. **Self-Promoted Admin Write / Deactivated Admin**: Ordinary user or admin calls `setDoc(/admins/u1, { role: "super_admin", isActive: true })`, or deactivated admin (`isActive: false`) tries to resolve a report -> DENIED.
5. **Self-Connection**: User `u1` creates `/connections/u1_u1` with `requesterUid: "u1", addresseeUid: "u1"` -> DENIED.
6. **Requester Self-Accept**: User `u1` sends request to `u2` and tries to update `status: "accepted"` -> DENIED (`existing().addresseeUid == request.auth.uid`).
7. **Rogue Org Job Creation**: Non-admin `u1` creates `/jobs/j1` referencing `orgId: "org_sunrise"` -> DENIED (master gate checks `/organizations/org_sunrise/admins/u1`).
8. **Shadow Role Escalation on Profile**: User `u1` updates profile with `{ role: "admin" }` -> DENIED.
9. **Resource Poisoning ID**: Creating `/posts/` with 1.5KB ID or invalid chars (`../bad`) -> DENIED (`isValidId`).
10. **Oversized Content**: Creating a post with `content.size() == 5000` -> DENIED (`size() <= 3000`).
11. **Timestamp Forgery**: Creating a profile with client-backdated `createdAt` -> DENIED (`createdAt == request.time`).
12. **Terminal Report Tampering**: Non-admin resolves their own or another user's `/reports/{reportId}` -> DENIED.
