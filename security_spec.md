# Security Specification & Invariants

## 1. Data Invariants
1. **Dynamic Category Integrity**: Every `articles/{articleId}` document must reference an existing `categories/{categoryId}` document via `exists()` during creation and update.
2. **Draft Confidentiality**: Unauthenticated visitors and non-admin users can NEVER `get` or `list` articles with `status == 'draft'`. Public reads are strictly scoped to `resource.data.status == 'published'`.
3. **Admin & Author Isolation**: Only verified editorial admins (`email_verified == true` and bootstrapped owner OR present in `/admins/{uid}`) can create, edit, or delete categories, articles, site settings, or media items.
4. **PII Isolation**: `/admins/{uid}` documents (containing staff email addresses) are strictly readable only by the matching user (`request.auth.uid == uid`) or verified admins; never readable publicly.
5. **Temporal & Identity Integrity**: `createdAt` and `updatedAt` must match `request.time`. `authorId` / `uploadedBy` / `updatedBy` must match `request.auth.uid` on creation and remain immutable on updates.
6. **Volumetric & Key Constraints**: Every write passes `hasAll` + `hasOnly` (or `affectedKeys().hasOnly(...)` on update) and explicit `.size()` limits on all strings and lists (`blocks.size() <= 40`).

## 2. Adversarial "Dirty Dozen" Payloads
1. Unauthenticated article creation (`authorId: "spoof"`).
2. Unverified email trying to bypass owner check (`email: "scottino2019@gmail.com", email_verified: false`).
3. Visitor querying `articles` without `status == 'published'` filter (must be rejected on draft docs).
4. Ghost field injection (`isAdmin: true` or `extraField: 123`) on `articles` create or update.
5. Article referencing non-existent `categoryId: "fake_cat_999"`.
6. Client forging `createdAt` or `updatedAt` timestamp in the past/future (`createdAt != request.time`).
7. Non-admin reading `/admins` collection to scrape editor emails.
8. Self-escalation: signed-in non-admin writing `/admins/{uid}` with `role: "owner"`.
9. Oversized ID poisoning (`1500`-char document ID or invalid characters like `../bad`).
10. Oversized `blocks` array (`41` blocks) or oversized string payload (`> maxLength`).
11. Mutating immutable `authorId` or `createdAt` on an article update.
12. Unauthenticated write to `/settings/site` to deface the newspaper masthead.
