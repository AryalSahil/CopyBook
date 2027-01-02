# CopyBook Security Specification & RBAC Audit

## Data Invariants
1. **Strict Private Notebook Content**: `/users/{userId}/notebooks/{notebookId}/pages/{pageId}` and `/attachments/{attachmentId}` are strictly owner-only (`request.auth.uid == userId`). No admin role (`SUPER_ADMIN`, `ADMIN`, or `SUPPORT`) can read student notebook HTML bodies or uploaded document summaries.
2. **Trusted Role Registry**: Admin privileges are resolved solely via `/admins/{uid}` (and the verified bootstrap `SUPER_ADMIN` email `sahil265064@gmail.com` with `email_verified == true`). Client-editable user profiles, email strings without verification, and `localStorage` flags never grant access.
3. **No Self-Promotion**: Only `SUPER_ADMIN` can create, update, or delete `/admins/{uid}` documents.
4. **Account Status Enforcement**: Suspended, disabled, or soft-deleted accounts in `/userSummaries/{uid}` are blocked from writing new notebooks, pages, attachments, or index records by Firestore rules. Students cannot modify their own `status` field.
5. **Immutable Audit Trail**: `/adminLogs/{logId}` is strictly append-only (`update` and `delete` denied for all roles) and requires `adminUid == request.auth.uid` and server timestamp `request.time`.
6. **Least-Privilege Roles**:
   - `SUPER_ADMIN`: full admin panel access, manage roles, global settings, users, announcements, analytics, audit logs.
   - `ADMIN`: analytics, user status actions (suspend/reactivate/disable), announcements, notebook metadata, audit logs. Cannot modify global settings or admin roles.
   - `SUPPORT`: read-only limited user info, notebook metadata, analytics, audit logs. Cannot alter user status, settings, announcements, or admin roles.
7. **Server-Side Token Verification**: Express `/api/admin/*` endpoints verify Firebase ID tokens using `firebase-admin` `verifyIdToken()` initialized strictly with `{ projectId }` (no IAM required). Firebase Auth–level deletion and custom claims require a user-owned upgraded GCP project with `roles/firebaseauth.admin` and `roles/datastore.user`.

## Adversarial Checks Passed (ESLint + Red Team Audit)
- Shadow Update Test: Rejected by `keys().hasAll`/`hasOnly` on `create` and `diff(existing()).affectedKeys().hasOnly(...)` on `update`.
- Email Spoofing Test: Rejected unless `request.auth.token.email_verified == true`.
- Self-Promotion Test: Rejected — `/admins/{uid}` writes require `isSuperAdmin()`.
- Private Notebook Content Read by Admin: Rejected — zero admin branches exist on `/pages` or `/attachments`.
- Status Tampering by Student: Rejected — owner update branch on `/userSummaries/{uid}` forbids `status` changes and requires `incoming().status == existing().status`.
- Audit Log Tampering: Rejected — `update` and `delete` are `false` on `/adminLogs/{logId}`.
- Query Scraping: Rejected — every `allow list` verifies `isAnyAdmin()`, `resource.data.ownerId == request.auth.uid`, or `resource.data.published == true`.
- Maintenance Mode Lockout Prevention: `isSuperAdmin()` / `isAnyAdmin()` routes (`/admin`) bypass maintenance mode completely.
