# Security Specification (Golden Hour's Café)

## Data Invariants
1. **Default Deny**: All Firestore paths not explicitly matched deny read and write access (`allow read, write: if false`).
2. **Owner-Only PII Isolation**: `/users/{userId}` holds private customer PII (`email`, `displayName`, `photoURL`) and may ONLY be read (`get`), created, updated, or deleted by the authenticated owner whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
3. **No Collection Enumeration**: `allow list` on `/users` and `/admins` is explicitly denied (`false`).
4. **Admin Isolation**: `/admins/{adminId}` is strictly read-only for the owning verified user (`allow write: if false`). Admin checks require `email_verified == true` and either the bootstrapped owner email (`dhaanshovat.ishaan@gmail.com`) or existence of `/admins/{uid}`.
5. **Order Ownership & Integrity**: `/orders/{orderId}` may only be created by a verified signed-in user matching `userId == request.auth.uid` with `status == 'pending'`, `orderId == documentId`, strict numeric bounds, bounded `items` list (`1..30`), and `request.time` timestamps.
6. **Order PII & Terminal State Protection**: `/orders/{orderId}` `get`/`list` are restricted strictly to the owning customer (`resource.data.userId == request.auth.uid`) or a verified admin. Customers may only transition their own `'pending'` order to `'cancelled'`; terminal states (`'delivered'`, `'cancelled'`) are locked against non-admin updates. Immutable fields (`orderId`, `userId`, `items`, `subtotal`, `gst`, `fee`, `total`, `createdAt`) cannot be changed after creation.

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
10. `alice` creating `/orders/GH100001` with `status: "confirmed"` (state shortcutting) -> DENIED
11. `bob` reading or listing `/orders` belonging to `alice` -> DENIED
12. `alice` updating `/orders/GH100001` to modify `total` or `userId`, or re-open a `'cancelled'` order -> DENIED
