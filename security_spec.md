# Security Specification & Payload-First TDD (`M2 Schools`)

## 1. Data Invariants
1. **Master Gate Tenant Ownership**: Subcollections under `/schools/{schoolId}/*` require `/schools/{schoolId}` to exist via `get()` and the caller to either own the tenant (`ownerUid == request.auth.uid`), match the subcollection's verified membership (`ownerUid == resource.data.ownerUid`), or be a verified Admin (`isAdmin()`).
2. **Verified Authentication Requirement**: All read and write rules require `request.auth != null` and `request.auth.token.email_verified == true`.
3. **Self-Role Escalation Prevention**: Users creating `/users/{userId}` can only assign non-admin roles (`school_admin`, `head_teacher`, `teacher`, `bursar`, `registrar`, `clerk`, `student`) matching their own verified UID, and cannot modify `uid` or `createdAt` or escalate to admin via `/admins/{userId}`.
4. **PII Isolation**: User emails and phone numbers reside strictly in `/users/{userId}/private/{docId}` and are readable only by `userId == request.auth.uid` or `isAdmin()`.
5. **Strict Key & Size Enforcement**: Every collection strictly enforces required & allowed keys (`hasAll` + `hasOnly` on `create`, `affectedKeys().hasOnly(...)` on `update`), string `.size()` bounds, regex IDs (`^[a-zA-Z0-9_\\-]+$`), and server timestamps (`request.time`).

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. Unauthenticated read or write on `/schools/tenant-aah/students/stu-1`.
2. Verified user spoofing `ownerUid` on create (`ownerUid: "victim-uid"` != `request.auth.uid`).
3. Unverified email spoof (`email: "elmuneervtu@gmail.com"`, `email_verified: false`).
4. Shadow field injection on create (`{ ...validStudent, isVerified: true, extraGhost: "hack" }`).
5. Invalid oversized ID on `/schools/tenant-aah/students/${'a'.repeat(150)}`.
6. Non-regex special characters in document ID (`stu$..1`).
7. Non-admin reading another user's `/users/victim-uid/private/info` PII doc.
8. Client trying to self-grant admin by writing `/admins/{uid}`.
9. Update attempting to mutate immutable `createdAt` or `tenantId` or `ownerUid`.
10. Update bypassing schema types (setting `amountPaid: "1000"` string instead of number on `/fees/{recordId}`).
11. Unscoped collection list query without tenant/owner check (`list` bypassing `ownerUid` when non-admin).
12. Client forging past timestamp on `createdAt` instead of `request.time`.
