# CopyBook Security Specification

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document under `/users/{userId}`, `/users/{userId}/notebooks/{notebookId}`, `/pages/{pageId}`, and `/attachments/{attachmentId}` belongs strictly to `userId`. No user can read, list, create, modify, or delete another user's profile, notebooks, pages, or attachments.
2. **Verified Identity**: Write operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Identifiers & Timestamps**: `ownerId`, `id`, `notebookId`, and `createdAt` cannot be modified after creation. `createdAt` on create and `updatedAt` on update must equal `request.time`.
4. **Master Gate Relational Check**: Pages and attachments can only be created or modified when the parent notebook document exists and is owned by `request.auth.uid`.
5. **Strict Schema & Volumetric Bounds**: All writes validate required keys (`hasAll`), forbid unknown shadow keys (`hasOnly`), enforce `isValidId` regex on path IDs and ID fields, validate enum values, hex color formats, font size range (`12..28`), page number range (`1..500`), and strict string lengths.
6. **Zero PII Exposure**: No email address is stored in any Firestore collection, and `/users` has no `list` rule.

## 2. The "Dirty Dozen" Malicious Payloads (All Must Fail with PERMISSION_DENIED)
1. **Cross-User Notebook Read**: User B executes `get(/users/userA/notebooks/nb1)`.
2. **Cross-User Notebook List**: User B executes `list(/users/userA/notebooks)`.
3. **Identity Spoofing on Create**: User A writes a notebook with `ownerId: "userB"`.
4. **Shadow Field Injection on Create**: User A creates a notebook containing `"isAdmin": true` or `"plan": "pro"`.
5. **Shadow Update Injection**: User A updates a notebook adding `"verified": true` outside `affectedKeys().hasOnly(...)`.
6. **ID Poisoning**: User A creates a notebook with path ID `"a".repeat(200)` or `"nb/../other"`.
7. **Unverified Email Write**: Authenticated user with `email_verified: false` tries to create a page.
8. **Type / Value Poisoning on Update**: User A updates `fontSize` to `999` or `"large"`, or `coverColor` to `"javascript:alert(1)"`.
9. **Owner Transfer on Update**: User A updates `ownerId` from `"userA"` to `"userB"`.
10. **Client Timestamp Forgery**: User A creates a page with `createdAt` set to a past timestamp instead of `request.time`.
11. **Orphan Page Creation**: User A creates `/users/userA/notebooks/nonexistent/pages/p1` without an existing parent notebook.
12. **Blanket User Enumeration**: User A executes `list(/users)`.
