# WhatsApp Marketing Studio — Security Specification

## 1. Data Invariants
1. Every document in `users`, `whatsappSettings`, `templates`, `contacts`, `campaigns`, `campaign recipients`, and `messageLogs` is strictly owned by a single verified authenticated user (`ownerId == request.auth.uid` or `uid == request.auth.uid`).
2. `users` and `contacts` contain PII (emails, phone numbers); no cross-user `get` or `list` is ever allowed.
3. Permanent WhatsApp Access Tokens are NEVER stored in Firestore; `whatsappSettings` stores only non-secret connection metadata (`tokenConfigured`, `tokenLastFour`, `wabaId`, `phoneNumberId`).
4. Every `CampaignRecipient` must belong to an existing parent `Campaign` owned by the caller (Master Gate via `get()`).
5. Immutable ownership and creation fields (`ownerId`, `uid`, `campaignId`, `createdAt`) cannot be modified on update.
6. All timestamp fields (`createdAt`, `updatedAt`) must match `request.time`.
7. Completed terminal campaigns (`completed`, `demo_completed`) cannot be reverted to `draft` or `queued` through arbitrary status edits.
8. Every `list` rule evaluates `resource.data.ownerId == request.auth.uid` directly rather than delegating filtering to the client.

## 2. The "Dirty Dozen" Attack Payloads
1. **Identity Spoofing on Template Create**: `{ ownerId: "victim-uid", name: "Fake", ... }` -> `PERMISSION_DENIED`
2. **Shadow Field Injection on Contact Create**: `{ ownerId: "caller", name: "Ada", phone: "+919876543210", isAdmin: true, ... }` -> `PERMISSION_DENIED`
3. **Oversized Document ID Poisoning**: `templates/${"a".repeat(200)}` -> `PERMISSION_DENIED`
4. **Unverified Email Write**: Signed in with `email_verified: false` creating a contact -> `PERMISSION_DENIED`
5. **Cross-Tenant Read of Contacts (PII Leak)**: User B calling `get` on User A's contact doc -> `PERMISSION_DENIED`
6. **Blanket List Query Scraping**: User B calling `list` on `templates` without `where('ownerId', '==', uid)` -> `PERMISSION_DENIED`
7. **Orphaned Campaign Recipient**: Creating `/campaigns/nonexistent/recipients/r1` -> `PERMISSION_DENIED`
8. **Cross-Tenant Recipient Write**: User B writing to User A's `/campaigns/{aCamp}/recipients/r2` -> `PERMISSION_DENIED`
9. **Immutable Timestamp Forgery**: Creating a template with `createdAt: new Date('2020-01-01')` -> `PERMISSION_DENIED`
10. **Secret Token Injection into Firestore**: Updating `whatsappSettings/{uid}` with `accessToken: "EAAG..."` -> `PERMISSION_DENIED`
11. **Value Poisoning on Campaign Update**: Setting `sentCount: "100"` (string instead of integer) or `bodyText` > 1024 chars -> `PERMISSION_DENIED`
12. **Terminal Campaign Tampering**: Changing campaign `status` from `"completed"` back to `"draft"` -> `PERMISSION_DENIED`
