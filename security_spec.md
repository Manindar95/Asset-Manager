# Nidhi Kanakku Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every `users/{userId}` document and every child document in `holdings` and `watchlist` can only be read, listed, created, updated, or deleted by the verified authenticated user whose `request.auth.uid == userId` and `resource.data.ownerId == request.auth.uid`.
2. **Master Gate Parent Integrity**: No document in `users/{userId}/holdings/{holdingId}` or `users/{userId}/watchlist/{watchId}` may be created or updated unless the parent `/users/{userId}` document exists and belongs to `request.auth.uid`.
3. **Zero Shadow Fields & Strict Schema**: Every write validates required fields (`hasAll`), allowed fields (`hasOnly`), exact types, numeric positivity (`quantity > 0`, `buyPrice > 0`, `targetBuyPrice > 0`), enum membership, regex patterns, and bounded string sizes.
4. **Temporal & Identity Immutability**: `ownerId` and `createdAt` are immutable after creation; `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.
5. **Verified Account Enforcement**: All write operations require `request.auth.token.email_verified == true`.
6. **Path Variable Hardening**: Single-document operations validate `{userId}`, `{holdingId}`, and `{watchId}` against `isValidId()`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: Read `/users/alice/holdings/h1` with `auth == null`.
2. **Cross-User Read (PII/Portfolio Leak)**: Authenticated `bob` attempts `get` on `/users/alice` or `/users/alice/holdings/h1`.
3. **Cross-User List Scraping**: Authenticated `bob` attempts `list` on `/users/alice/holdings`.
4. **Unverified Email Write**: Authenticated `alice` with `email_verified: false` attempts to create `/users/alice`.
5. **Identity Spoofing on Create**: `alice` creates `/users/alice/holdings/h1` with `ownerId: "bob"`.
6. **Shadow Field Injection on Create**: `alice` creates `/users/alice/holdings/h1` with extra ghost field `isAdmin: true`.
7. **Shadow Field Injection on Update**: `alice` updates `/users/alice/holdings/h1` adding `verified: true`.
8. **Orphaned Subcollection Write**: `alice` creates `/users/alice/holdings/h1` before `/users/alice` parent document exists.
9. **Immutable Field Tampering**: `alice` updates `/users/alice/holdings/h1` modifying `ownerId` or `createdAt`.
10. **Client Timestamp Forgery**: `alice` creates `/users/alice/holdings/h1` with backdated `createdAt` not equal to `request.time`.
11. **Value & Resource Poisoning**: `alice` updates `/users/alice/holdings/h1` with `quantity: -50` or a 500-char `notes` string exceeding `maxLength: 300`.
12. **ID Poisoning**: `alice` creates `/users/alice/holdings/invalid$id%with@spaces` failing `isValidId()`.
