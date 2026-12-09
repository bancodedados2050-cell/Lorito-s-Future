# Security Specification & Threat Model — Lorito's Future

## 1. Data Invariants
1. **Admin Authority Isolation**: Only users with an active record in `/admins/{uid}` (`active == true`) and verified email (`request.auth.token.email_verified == true`) can access administrative collections, financial transactions, merchant/courier rosters, and admin logs.
2. **Safe First-Admin Bootstrap**: Once `/platform_config/admin_bootstrap` exists, no regular user can self-register into `/admins/{uid}`; only a `super_admin` can create or modify admin accounts.
3. **No Client-Side Payment Self-Confirmation**: Customers may create `/orders/{orderId}` with `status == 'pending_payment'` and `/pix_payments/{paymentId}` with `status == 'awaiting_payment'`, and may attach a receipt reference (`status == 'pending_validation'`), but **cannot** set `status: 'confirmed'` or `status: 'paid_verified'` or modify `unlockedPaidWorlds` directly. Only verified Admins can confirm payments and grant paid phases.
4. **PII Isolation**: Customers can only read/list their own `/customers/{uid}`, `/orders`, `/pix_payments`, and `/support_tickets` documents (`customerUid == request.auth.uid`). Blanket reads across customer PII are strictly forbidden.
5. **Immutable Audit Trail**: `/admin_logs/{logId}` entries are append-only by verified admins (`allow update, delete: if false`).
6. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps on Firestore writes are strictly validated against `request.time`.

## 2. Adversarial ("Dirty Dozen") Payloads Blocked by Rules
1. Unauthenticated read on `/admins`, `/customers`, `/orders`, `/pix_payments`, `/financial_transactions`.
2. Spoofed `email_verified: false` attempting admin bootstrap or writes.
3. Customer attempting `status: 'confirmed'` when creating a `/pix_payments` doc.
4. Customer attempting to update `/pix_payments` `status` from `'pending_validation'` to `'confirmed'`.
5. Customer attempting to add `'neon_city'` into `/customers/{uid}.unlockedPaidWorlds` directly.
6. Customer attempting to alter `amount` or `platformFee` on an existing `/orders` doc.
7. Non-super-admin attempting to insert themselves into `/admins/{uid}` after bootstrap.
8. Injecting a ghost field (`isVerified: true` or `role: 'super_admin'`) on `/customers/{uid}` create/update.
9. Injecting an oversized `>128` char path variable ID (`id.matches('^[a-zA-Z0-9_\\-]+$')`).
10. Customer listing `/orders` or `/pix_payments` without scoping to `resource.data.customerUid == request.auth.uid`.
11. Admin attempting to delete or tamper with `/admin_logs/{logId}`.
12. Client forging past/future `createdAt` timestamp instead of `request.time`.
