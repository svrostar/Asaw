# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Default Deny**: All unmatched Firestore paths are denied (`allow read, write: if false`).
2. **Public Bracket Visibility, Admin-Only Mutations**: `/brackets/{bracketId}` contains zero PII and is publicly readable via single-document `get` (no `list` scraping) so every visitor sees the saved tournament state in real time. Only verified admins (`request.auth.token.email == "azkasaluran@gmail.com"` with `email_verified == true`, password-authenticated scoped admin `bracket-admin@turnamen12besar.local`, or a UID present in `/admins/{uid}`) may `create`, `update`, or `delete` `/brackets/{bracketId}`.
3. **One-Time Admin Lock State (`/config/adminLock`)**: Publicly readable via single-document `get` (`configId == 'adminLock'`, `allow list: if false`) with zero PII (`{ claimed: true, claimedBy, claimedAt }`). Can only be created once (`!exists(/databases/$(database)/documents/config/adminLock)`) by `isPasswordAdmin()` with `claimedBy == request.auth.uid` and `claimedAt == request.time`; updates and deletes are permanently denied.
4. **Strict Schema & Size Boundaries**:
   - `bracketId` and `adminUid` path variables must match `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
   - `teams` must be a list of length `12` with `{ seed: int, name: string }`.
   - `r12Winners` (len 6), `r6Winners` (len 3), `sfWinners` (len 2), `thirdWinners` (len 1), `llWinners` (len 2) must match exact slot counts.
   - `schedules` must contain exact keys `['r12', 'r6', 'sf', 'final', 'third', 'll']` with matching array lengths (`6, 3, 2, 1, 1, 2`).
   - `fmts` and `scores` maps are bounded (`<= 20` keys).
   - `discordUrl` must be `""` or start with `http://` / `https://` and have length `<= 300`.
   - `tournamentTitle` must be `1..80` chars.
   - `updatedAt == request.time` and `updatedBy == request.auth.uid`.
5. **PII Isolation & Privilege Escalation Prevention**:
   - Non-primary users cannot create, update, or delete `/admins/{adminUid}` or list `/admins`.
   - Regular visitors cannot inject shadow keys or overwrite `updatedBy`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Anonymous visitor tries `setDoc(doc(db, 'brackets', 'main'), validBracket)` -> `PERMISSION_DENIED`.
2. **Unverified Email Admin Spoof**: User with `email: 'azkasaluran@gmail.com'`, `email_verified: false` attempts update on `/brackets/main` -> `PERMISSION_DENIED`.
3. **Non-Admin Authenticated Write**: Signed-in non-admin user (`other@gmail.com`) attempts update on `/brackets/main` -> `PERMISSION_DENIED`.
4. **Self-Assigned Admin Escalation**: Non-admin user attempts `setDoc(doc(db, 'admins', myUid), { uid: myUid, ... })` -> `PERMISSION_DENIED`.
5. **Collection Scraping (`list`)**: Visitor or signed-in user attempts `getDocs(collection(db, 'brackets'))` or `getDocs(collection(db, 'config'))` -> `PERMISSION_DENIED`.
6. **Shadow / Ghost Field Injection**: Admin sends valid bracket plus `{ isOfficialOverride: true }` -> `PERMISSION_DENIED` (blocked by `keys().hasOnly(...)`).
7. **ID Poisoning**: Read/write to `/brackets/invalid$id!` or 200-char ID -> `PERMISSION_DENIED` (`isValidId` rejects).
8. **Resource Exhaustion (Oversized Title / URL)**: Admin sends `tournamentTitle` > 80 chars or `discordUrl` > 300 chars -> `PERMISSION_DENIED`.
9. **Malicious Discord URL (`javascript:alert(1)`)**: Admin sends `discordUrl: "javascript:alert(1)"` -> `PERMISSION_DENIED` (regex requires `^$|^https?://.+`).
10. **Array Length Tampering**: Admin sends `llWinners` of length 1 or 3 instead of 2 -> `PERMISSION_DENIED`.
11. **Identity Spoofing on `updatedBy`**: Admin sends `updatedBy: "someone-else"` != `request.auth.uid` -> `PERMISSION_DENIED`.
12. **Admin Lock Overwrite Attempt**: User attempts `updateDoc` or `deleteDoc` on `/config/adminLock` -> `PERMISSION_DENIED`.
