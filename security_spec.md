# MiniAppStoreBD Security Specification (Phase 0)

## Data Invariants
1. **Default Deny**: All unspecified Firestore paths reject reads and writes.
2. **PII Isolation**: Developer email and WhatsApp number live exclusively in `developers_private/{uid}`, readable only by the owning UID or a verified admin.
3. **Developer Prerequisite**: A user can only create a submission if their public `developers/{uid}` profile exists and `termsAccepted == true`.
4. **No Self-Approval**: Developers can only create submissions with `status == 'pending'` and `adminNote == ''`. Only a verified admin can transition status to `approved` or `rejected` or write `adminNote`.
5. **Terminal State Locking**: Once a submission is `approved` or `rejected`, non-admin users cannot edit it.
6. **Verified Identity for Reviews**: Anyone may read reviews; creating, editing, or deleting a review requires Google login (`email_verified == true`), deterministic doc ID `<packageName>__<uid>`, integer rating `1..5`, and matching `userId == request.auth.uid`.
7. **Master Gate on Media**: `submissions/{submissionId}/media/{mediaId}` checks the parent submission document for ownership and `pending` status, caps base64 JPEG size (`<= 160000` chars), and allows read only by the owner or admin.
8. **Strict Validation Blueprints & Server Timestamps**: Every create enforces `keys().hasAll(...)` + `keys().hasOnly(...)`; every update validates `isValid[Entity](incoming())`, `affectedKeys().hasOnly(...)`, and `updatedAt == request.time`.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field on Developer Profile**: Create `developers/{uid}` with extra field `isAdmin: true`.
2. **Spoofed Admin Email**: Access `developers_private/{otherUid}` with `email: 'muhammedomor.dev@gmail.com'` and `email_verified: false`.
3. **PII Leak Attempt**: Signed-in non-owner reads `developers_private/{otherUid}` or runs collection list on `developers_private`.
4. **Self-Approved Submission**: Developer creates `submissions/{id}` with `status: 'approved'`.
5. **Orphaned Submission**: Signed-in user without `developers/{uid}` creates `submissions/{id}`.
6. **Unaccepted Terms**: Developer creates `submissions/{id}` with `termsAccepted: false`.
7. **Invalid Package Name**: Developer creates `submissions/{id}` with `packageName: 'INVALID APP!'`.
8. **Developer Overrides Admin Note**: Owner updates pending submission with `adminNote: 'Looks good'`.
9. **Post-Approval Tampering**: Owner updates a submission whose existing `status == 'approved'`.
10. **Oversized Media Bomb**: Developer attaches `media/{id}` with `dataUrl` length `200000` or `mimeType: 'image/svg+xml'`.
11. **Review Spoofing / Duplicate ID**: User creates `reviews/com.test.app__otherUid` with `userId: request.auth.uid` or invalid `rating: 6`.
12. **Blanket Unscoped List**: Non-admin lists all `submissions` without filtering `ownerId == request.auth.uid`.
