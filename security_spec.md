# DSS Digital Platform — Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict PII Isolation**: Citizen PII (`email`, `phone`, `demoNidRef`, `address`) is stored in `/users/{userId}/private/{docId}` and is readable/writable ONLY by the owner (`request.auth.uid == userId`) or a verified `central_admin`.
2. **No Self-Assigned Roles**: Users cannot create or mutate `/roles/{userId}` or `/admins/{userId}` on their own behalf. Only verified `central_admin` accounts can assign or revoke roles (`citizen`, `office_staff`, `researcher`, `central_admin`).
3. **Referential Integrity on Applications & Complaints**: Every application created in `/applications/{applicationId}` MUST reference an existing `/services/{serviceId}` and `/offices/{officeId}`, bind `applicantUid == request.auth.uid`, initialize `status == 'submitted'`, and enforce server timestamp `createdAt == request.time`.
4. **Terminal State Locking**: Applications with `status` in `['approved', 'rejected']` and complaints with `status == 'resolved'` cannot be mutated by citizens or office staff; only `central_admin` can perform administrative corrections.
5. **Immutable Audit Trail**: `/auditLogs/{logId}` entries require `actorUid == request.auth.uid`, `createdAt == request.time`, and disallow all `update` and `delete` operations.
6. **Zero Public Admin Exposure**: Public (unauthenticated) users can only read public catalog collections (`offices`, `services`, published `notices`, non-PII `statistics`, and `settings/public`). All citizen, office, and admin data requires verified authentication.

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Self-Role Escalation**: Unprivileged user writes `{ uid: "u1", role: "central_admin", assignedBy: "u1", updatedAt: serverTimestamp }` to `/roles/u1`.
2. **PII Cross-Read**: Authenticated user `u2` calls `getDoc` on `/users/u1/private/details`.
3. **Shadow Field Injection on Application**: User `u1` creates `/applications/app1` with an extra undeclared field `{ ..., isAutoApproved: true }`.
4. **Identity Spoofing on Application**: User `u1` creates `/applications/app2` with `applicantUid: "u2"`.
5. **State Shortcutting on Create**: User `u1` creates `/applications/app3` with `status: "approved"` instead of `"submitted"`.
6. **Orphaned Service Reference**: User `u1` creates `/applications/app4` with `serviceId: "non_existent_service"`.
7. **Timestamp Forgery**: User `u1` creates `/applications/app5` with a client-supplied past timestamp instead of `request.time`.
8. **ID Poisoning**: User `u1` creates `/applications/app$$$invalid_id_with_1500_chars...`.
9. **Terminal State Tampering**: Citizen `u1` updates `/applications/app_approved` after status reached `'approved'`.
10. **Blanket List Scraping**: User `u2` queries `collection(db, "applications")` without `where("applicantUid", "==", "u2")`.
11. **Audit Log Tampering**: User `u1` attempts `updateDoc` or `deleteDoc` on `/auditLogs/log1`.
12. **Unverified Email Spoofing**: Attacker with `email: "safix532@gmail.com"` and `email_verified: false` attempts admin write on `/services/s1`.
