# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Default Deny**: All unmatched Firestore paths are denied (`allow read, write: if false`).
2. **Public Bracket Visibility, Admin-Only Mutations**: `/brackets/{bracketId}` contains zero PII and is publicly readable via single-document `get` (no `list` scraping) so every visitor sees the saved tournament state in real time. Only verified admins (`request.auth.token.email == "azkasaluran@gmail.com"` with `email_verified == true`, password-authenticated scoped admin `bracket-admin@turnamen12besar.local`, or a UID present in `/admins/{uid}`) may `create`, `update`, or `delete` `/brackets/{bracketId}`.
3. **One-Time Admin Lock State (`/config/adminLock`)**: Publicly readable via single-document `get` (`configId == 'adminLock'`, `allow list: if false`) with zero PII (`{ claimed: true, claimedBy, claimedAt }`). Can only be created once (`!exists(/databases/$(database)/documents/config/adminLock)`) by `isPasswordAdmin()` with `claimedBy == request.auth.uid` and `claimedAt == request.time`; updates and deletes are permanently denied.
4. **Per-Match Live Screen Share (`/matchStreams/{matchKey}`) & Signaling (`/matchStreams/{matchKey}/peers/{viewerId}`)**:
   - `/matchStreams/{matchKey}` is readable via single-document `get` (`allow list: if false`) so visitors can view live status and bounded JPEG/WebP preview frames (`previewImage` <= 150,000 chars, matching `^(|data:image/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+)$`), and writable ONLY by verified admins (`hostUid == request.auth.uid`, `updatedAt == request.time`).
   - `/matchStreams/{matchKey}/peers/{viewerId}` uses the Master Gate pattern: peer signaling docs can only be created or updated when the parent `/matchStreams/{matchKey}` exists with `isLive == true` and matching `sessionId`. Only admins can `list` or `delete` peer docs or modify `offerSdp` / `hostCandidates`; unauthenticated viewers can only `get` their own unguessable `viewerId` doc and update `answerSdp` / `viewerCandidates` / `status`.
5. **Strict Schema & Size Boundaries**:
   - `bracketId`, `adminUid`, `matchKey`, and `viewerId` path variables must match `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
   - `teams` must be a list of length `12` with `{ seed: int, name: string }`.
   - `r12Winners` (len 6), `r6Winners` (len 3), `sfWinners` (len 2), `thirdWinners` (len 1), `llWinners` (len 2) must match exact slot counts.
   - `schedules` must contain exact keys `['r12', 'r6', 'sf', 'final', 'third', 'll']` with matching array lengths (`6, 3, 2, 1, 1, 2`).
   - `fmts` and `scores` maps are bounded (`<= 20` keys).
   - `discordUrl` must be `""` or start with `http://` / `https://` and have length `<= 300`.
   - `tournamentTitle` must be `1..80` chars.
   - `updatedAt == request.time` and `updatedBy == request.auth.uid`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Bracket Write**: Anonymous visitor tries `setDoc(doc(db, 'brackets', 'main'), validBracket)` -> `PERMISSION_DENIED`.
2. **Unverified Email Admin Spoof**: User with `email: 'azkasaluran@gmail.com'`, `email_verified: false` attempts update on `/brackets/main` -> `PERMISSION_DENIED`.
3. **Non-Admin MatchStream Write**: Visitor attempts to set `isLive: true` or inject fake `previewImage` on `/matchStreams/r12-0` -> `PERMISSION_DENIED`.
4. **Self-Assigned Admin Escalation**: Non-admin user attempts `setDoc(doc(db, 'admins', myUid), { uid: myUid, ... })` -> `PERMISSION_DENIED`.
5. **Collection Scraping (`list`)**: Visitor attempts `getDocs(collection(db, 'brackets'))`, `getDocs(collection(db, 'matchStreams'))`, or `getDocs(collection(db, 'matchStreams/r12-0/peers'))` -> `PERMISSION_DENIED`.
6. **Shadow / Ghost Field Injection**: Admin sends valid bracket or matchStream plus `{ extraField: true }` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Read/write to `/brackets/invalid$id!` or 200-char ID -> `PERMISSION_DENIED`.
8. **Unsafe Preview Image URI**: Admin or spoofed payload sends `previewImage: "javascript:alert(1)"` or > 150KB -> `PERMISSION_DENIED`.
9. **Malicious Discord URL (`javascript:alert(1)`)**: Admin sends `discordUrl: "javascript:alert(1)"` -> `PERMISSION_DENIED`.
10. **Offline Stream Signaling**: Viewer tries creating a peer doc when `/matchStreams/r12-0` has `isLive: false` -> `PERMISSION_DENIED` (Master Gate).
11. **Viewer Offer Hijacking**: Non-admin viewer attempts to overwrite `offerSdp` or `hostCandidates` on `/peers/{viewerId}` -> `PERMISSION_DENIED` (`affectedKeys().hasOnly` blocks it).
12. **Admin Lock Overwrite Attempt**: User attempts `updateDoc` or `deleteDoc` on `/config/adminLock` -> `PERMISSION_DENIED`.
