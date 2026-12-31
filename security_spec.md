# Himalaya Apex Security Specification

## Data Invariants
1. Private rider documents (`/riders/{userId}`) containing `email` may only be read and written by the matching authenticated user (`userId == request.auth.uid`) with verified email.
2. Public rider cards (`/publicRiders/{userId}`) contain zero PII, must declare `visibility == 'public'`, and may only be created/updated/deleted by the owning `uid`.
3. Leaderboard entries (`/leaderboard/{entryId}`) must be keyed strictly by `uid == request.auth.uid`, contain valid finite bounds (`timeSec > 0 && timeSec < 3600`, `topSpeedKmh >= 0 && topSpeedKmh <= 500`), enforce exact key allowlists (`hasAll` + `hasOnly`), and use server timestamps (`request.time`).
4. Shadow/ghost fields, invalid ID characters, oversized strings, and cross-user overwrites are rejected across all collections.

## Dirty Dozen Payloads (Expected PERMISSION_DENIED)
1. Unauthenticated read of `/riders/{uid}` -> DENIED
2. Cross-user read of `/riders/{otherUid}` -> DENIED
3. Create `/riders/{uid}` with forged `uid != request.auth.uid` -> DENIED
4. Create `/riders/{uid}` with shadow field `isAdmin: true` -> DENIED
5. Create `/riders/{uid}` with client-supplied fake timestamp -> DENIED
6. Update `/riders/{uid}` altering immutable `createdAt` or `email` -> DENIED
7. Create `/publicRiders/{uid}` with `email` PII field injected -> DENIED
8. Create `/publicRiders/{uid}` with invalid hex color `"red"` -> DENIED
9. Create `/leaderboard/{entryId}` with `timeSec: -5` -> DENIED
10. Create `/leaderboard/{entryId}` with `topSpeedKmh: 99999` -> DENIED
11. Update `/leaderboard/{entryId}` owned by another rider -> DENIED
12. Create `/leaderboard/{bad$id}` with illegal path characters -> DENIED
