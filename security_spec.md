# Security Specification — Jurnal Kelas SMA NEGERI 14 KOTA TIDORE KEPULAUAN

## 1. Data Invariants
1. Every document write requires `request.auth != null` and `request.auth.token.email_verified == true`.
2. Bootstrapped admin (`iswanlabanto7@gmail.com` with `email_verified == true`) or a document in `/admins/{uid}` grants `admin` privileges.
3. Non-admin users cannot escalate their own role in `/users/{uid}` or create `/admins/{uid}`.
4. PII (`email`, `phone`) is strictly isolated in `/users/{uid}/private/contact` (owner/admin read-write only).
5. `kepala_sekolah` is strictly read-only on master data, settings, journals, and attendance records.
6. Every document ID passes `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
7. Every string validates explicit `.size()` bounds; every write calls its `isValid[Entity]()` helper.
8. Audit logs (`/audit_logs/{logId}`) are append-only (`allow update, delete: if false`) with `actorUid == request.auth.uid`.
9. Timestamps (`createdAt`, `updatedAt`) strictly enforce `request.time`.
10. Teachers (`guru`, `wali_kelas`) may only update/delete journals and attendance records where `authorUid == request.auth.uid` (unless admin).
11. Creating an attendance record requires the referenced journal to exist (`exists` or `existsAfter` in atomic batch).
12. `SchoolLogos` stores compressed images bounded strictly to `<= 140000` chars per side.

## 2. "Dirty Dozen" Adversarial Payloads (must return `PERMISSION_DENIED`)
1. Unauthenticated read on `/students`
2. Unverified email (`email_verified: false`) pretending to be `iswanlabanto7@gmail.com` writing `/settings/school`
3. Normal `guru` updating own `/users/{uid}` with `role: 'admin'`
4. Normal `guru` creating `/admins/{uid}`
5. Shadow field injection on `/journals/{id}` (`isApproved: true`)
6. Oversized document ID poisoning (`150+` chars) on `/students/{badId}`
7. Spoofing `authorUid` on `/journals/{id}` creation (`authorUid: 'other-teacher'`)
8. `guru` reading another user's `/users/{otherUid}/private/contact`
9. `kepala_sekolah` creating or deleting `/students/{id}`
10. Client-forged timestamp (`createdAt: '2020-01-01'`) on `/journals/{id}`
11. Updating or deleting an `/audit_logs/{id}` entry
12. Creating `/attendance_records/{id}` with invalid status `'X'` or missing/non-existent `journalId`
