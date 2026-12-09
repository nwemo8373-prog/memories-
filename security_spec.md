# NEGM NEWS Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Article Integrity**: Only editors or admins may create, modify, publish, schedule, or retract articles; public readers can only list/read `status == 'published'` documents.
2. **Comment Ownership & Anti-Abuse**: Comments require a signed-in, verified user (`email_verified == true`) who is not banned; `userId` must strictly match `request.auth.uid`, initial `status` must be `'active'`, and `likesCount` must start at `0`.
3. **PII Isolation**: User email, FCM tokens, and quiet-hour settings live in `/users/{userId}/private/info` and are readable/writable only by `isOwner(userId)` or `isAdmin()`.
4. **Role Escalation Prevention**: Users creating `/users/{userId}` can only assign `role: 'reader'` and `isBanned: false`; only `isAdmin()` may modify `role` or `isBanned`.
5. **Temporal Integrity**: `createdAt`, `updatedAt`, `savedAt`, and `readAt` must match `request.time`.
6. **Admin Audit Immutability**: `/auditLogs/{logId}` records are append-only by `isAdmin()` and cannot be edited or deleted.

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated create on `/articles/art1`.
2. Reader attempting to create `/users/u1` with `role: "admin"`.
3. Reader attempting to update `/users/u1` with `isBanned: false` after being banned, or adding ghost key `isVerified: true`.
4. User `u1` attempting to read `/users/u2/private/info` (PII leak attempt).
5. User `u1` attempting to create `/articles/a1/comments/c1` with `userId: "u2"` (identity spoofing).
6. User `u1` attempting to create `/articles/a1/comments/c1` with `likesCount: 999` or `status: "hidden"`.
7. Unverified email (`email_verified: false`) pretending to match admin email `tiknegm@gmail.com`.
8. Oversized 1.5KB document ID on `/articles/{articleId}` (`isValidId` check).
9. List query on `/reports` by non-admin without `reporterId == request.auth.uid`.
10. Client attempting to update `/articles/a1/comments/c1` changing `body` AND `userId` or `createdAt`.
11. Non-admin attempting to write `/sources/s1` or `/systemConfig/settings`.
12. Non-admin attempting to delete `/auditLogs/log1`.
