# Security Specification (Golden Hour's Café)

## Data Invariants
1. **Default Deny**: All Firestore paths not explicitly matched deny read and write access (`allow read, write: if false`).
2. **Owner-Only PII Isolation**: `/users/{userId}` holds private customer PII (`email`, `displayName`, `photoURL`) and may ONLY be read (`get`), created, updated, or deleted by the authenticated owner whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
3. **No Collection Enumeration**: `allow list` on `/users` is explicitly denied (`false`).
4. **Strict Keys & Size Bounds**: Documents allow only `['uid', 'displayName', 'email', 'photoURL', 'createdAt', 'updatedAt']` with required `['uid', 'email', 'createdAt', 'updatedAt']` and strict length bounds matching `firebase-blueprint.json`.
5. **Immutable Identity & Timestamps**: `uid` and `createdAt` cannot change on update. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated `get` on `/users/alice` -> DENIED
2. Authenticated `bob` `get` on `/users/alice` -> DENIED
3. Authenticated `alice` `list` on `/users` -> DENIED
4. Unverified email `alice` (`email_verified: false`) creating `/users/alice` -> DENIED
5. `alice` creating `/users/bob` with `uid: "alice"` (path mismatch) -> DENIED
6. `alice` creating `/users/alice` with `uid: "bob"` (identity spoofing) -> DENIED
7. `alice` creating `/users/alice` with shadow field `isAdmin: true` -> DENIED
8. `alice` creating `/users/alice` with 200-char `uid` or invalid ID characters -> DENIED
9. `alice` creating `/users/alice` with 10KB `displayName` -> DENIED
10. `alice` creating `/users/alice` with forged client `createdAt` (not `request.time`) -> DENIED
11. `alice` updating `/users/alice` attempting to modify `createdAt` or `uid` -> DENIED
12. `alice` updating `/users/alice` with shadow field `role: "admin"` -> DENIED
