# Security Specification (Golden Hour's Café Order Manager)

## Data Invariants
1. **Default Deny**: All Firestore paths not explicitly matched deny read and write access (`allow read, write: if false`).
2. **Owner-Only PII Isolation**: `/users/{userId}` holds private customer PII (`email`, `displayName`, `photoURL`) and may ONLY be read (`get`), created, updated, or deleted by the authenticated owner whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
3. **No Unauthorized Enumeration**: `allow list` on `/users` and `/admins` is explicitly denied (`false`). `allow list`, `create`, `update`, and `delete` on `/staff` are restricted strictly to verified admins.
4. **Admin Isolation**: `/admins/{adminId}` is strictly read-only for the owning verified user (`allow write: if false`). Admin checks require `email_verified == true` and either the bootstrapped owner email (`dhaanshovat.ishaan@gmail.com`) or existence of `/admins/{uid}`.
5. **Staff Allowlist & Instant Revocation**: `/staff/{staffEmail}` documents are keyed by lowercased email. `isStaff()` requires `email_verified == true`, the document exists at `/staff/$(request.auth.token.email.lower())`, and `data.active == true`. Staff may only `get` their own document; deactivating or deleting the doc synchronously revokes all order access.
6. **Order Ownership & Tiered RBAC**:
   - **Customer**: Creates own `'pending'` order (`userId == request.auth.uid`), reads/lists own orders only, may cancel own `'pending'` order only.
   - **Staff**: Reads/lists **active orders only** (`status in ['pending', 'confirmed', 'preparing', 'ready']`). May update ONLY `['status', 'note', 'updatedAt']` on active orders, and may ONLY leave `status` unchanged or set it to `'confirmed'` or `'delivered'`. Cannot delete orders, cannot touch terminal (`'delivered'`, `'cancelled'`) orders, cannot modify items/prices/customer details, and cannot manage `/staff`.
   - **Admin**: Full read/list/create/update (`status`, `note`, `updatedAt`)/delete control over all orders and full CRUD over `/staff`.
7. **Pass Desk Private PII Isolation (`/orders/{orderId}/private/contact`)**:
   - Enforces the Master Gate by inspecting the parent order via `get()` (or `getAfter()` on atomic batch `create`).
   - `allow list` is explicitly denied (`false`).
   - Only `docId == 'contact'` is permitted.
   - `get`: order owner, verified admin, or active staff when the parent order has an active status.
   - `create`: verified owner matching `parent.userId` (or admin), strict schema validation, server timestamps.
   - `update`/`delete`: verified admin only; staff cannot modify or delete customer PII.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated `get` on `/users/alice`, `/orders/GH100001`, or `/orders/GH100001/private/contact` -> DENIED
2. Authenticated `bob` `get` on `/users/alice`, `/orders/GH100001`, or `/orders/GH100001/private/contact` belonging to `alice` -> DENIED
3. Authenticated `alice` `list` on `/users`, `/staff`, or `/orders/GH100001/private` -> DENIED
4. Unverified email (`email_verified: false`) matching admin or staff email attempting any access -> DENIED
5. Staff member adding themselves to `/staff/me@gmail.com` or updating `active: true` -> DENIED
6. Staff member reading a `'delivered'` or `'cancelled'` order or its `/private/contact` doc -> DENIED
7. Staff member updating an active order status to `'cancelled'` or `'pending'` or `'preparing'` -> DENIED
8. Staff member updating an active order's `total`, `items`, `phone`, or `customerName`, or editing `/private/contact` -> DENIED
9. Staff member updating a `'delivered'` order's `note` (terminal state lock) -> DENIED
10. Staff member attempting `delete` on `/orders/GH100001` or `/orders/GH100001/private/contact` -> DENIED
11. Deactivated staff member (`active: false`) attempting `list` or `update` on `/orders` or reading `/private/contact` -> DENIED
12. Creating `/orders/GH100001` or `/orders/GH100001/private/contact` with shadow fields (`isStaff: true`), mismatched `orderId`/`userId`, or client-forged timestamps -> DENIED
