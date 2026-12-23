# CyberAura Academy — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict PII Isolation**: `/users/{userId}` contains `email` PII; only the owning authenticated user (`userId == request.auth.uid`) or a verified Founder Admin (`isAdmin()`) may `get` a user profile. Only `isAdmin()` may `list` users.
2. **Zero Self-Promotion**: New user profiles MUST be created with `plan == 'free'`, `planCycle == 'none'`, and `redeemedCode == ''`. A regular user can NEVER update their own `plan` to `'pro'` directly.
3. **Atomic Pro Code Claim**: Upgrading `plan` from `'free'` to `'pro'` as a non-admin MUST occur in a single atomic `writeBatch` that simultaneously transitions an `active` `/redeem_codes/{codeId}` document to `status == 'redeemed'` with `redeemedByUid == request.auth.uid`, verified on both sides via `get()` and `getAfter()`.
4. **Terminal State Locking**: Once a redeem code's `status` is `'redeemed'` or `'revoked'`, non-admins can NEVER transition it again.
5. **Temporal Integrity & Immutability**: `createdAt == request.time` on create; `updatedAt == request.time` on every write; `uid`, `email`, `provider`, `createdAt` on users and `code`, `createdByUid`, `createdAt` on codes are immutable.
6. **Strict Bounds & Anti-Shadow Fields**: Every string has an explicit `.size()` ceiling, every array has a bounded `.size()` + first-element type check, and every `create`/`update` enforces `hasOnly(...)`.

## 2. The "Dirty Dozen" Attack Payloads (All MUST Return PERMISSION_DENIED)
1. **Self-Promote on Create**: `POST /users/{uid}` with `{ plan: "pro", planCycle: "lifetime", ... }` -> DENIED (`plan == 'free'` enforced).
2. **Direct Plan Escalation on Update**: `PATCH /users/{uid}` updating `{ plan: "pro", updatedAt: serverTimestamp() }` without an atomic active redeem code -> DENIED.
3. **Shadow Field Injection**: `PATCH /users/{uid}` adding `{ isAdmin: true, displayName: "Alice", updatedAt: serverTimestamp() }` -> DENIED (`hasOnly` & `isValidUserProfile`).
4. **Cross-User PII Read**: Authenticated User B performs `GET /users/{userA_uid}` -> DENIED (`userId == request.auth.uid || isAdmin()`).
5. **Unverified Admin Email Spoof**: Token with `email: "ttouheedahmed@gmail.com"` and `email_verified: false` attempts `LIST /users` -> DENIED (`email_verified == true` enforced).
6. **Code Enumeration / Scraping**: Regular user attempts `LIST /redeem_codes` -> DENIED (`allow list: if isAdmin()`).
7. **Reuse Already-Redeemed Code**: User B attempts to claim `/redeem_codes/CYBER-1234` where `existing().status == 'redeemed'` -> DENIED (terminal state lock).
8. **Claim Code Without Matching Atomic User Upgrade**: User updates `/redeem_codes/CYBER-1234` to `redeemed` in isolation without atomically updating `/users/{uid}` -> DENIED (`getAfter` check fails).
9. **Spoofed Redeemer UID**: User B sets `redeemedByUid: userA_uid` when claiming a code -> DENIED (`redeemedByUid == request.auth.uid`).
10. **Client Timestamp Tampering**: User sends `createdAt: Timestamp(2020-01-01)` or omits `serverTimestamp()` -> DENIED (`createdAt == request.time`).
11. **Array / Value Poisoning**: User writes `completedLessons: [12345]` (non-string) or 60 items (`size() > 50`) or `redRating: 9999` -> DENIED (`isValidUserProfile`).
12. **Path ID Poisoning**: User writes `/users/../../evil_id_1500_chars` -> DENIED (`isValidId(userId)` regex + max 128 chars).
