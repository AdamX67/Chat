# Relay Security Specification

## 1. Data Invariants
1. **Identity & Email Verification**: All read and write operations require an authenticated, email-verified user (`request.auth != null && request.auth.token.email_verified == true`).
2. **No PII in Firestore**: `/users/{userId}` stores only `uid`, `displayName`, `photoURL`, `createdAt`, and `updatedAt`. No email, phone, or address fields are persisted.
3. **Master Gate Membership**: Access to `/rooms/{roomId}/messages/{messageId}`, `/rooms/{roomId}/members/{memberId}`, and `/rooms/{roomId}/devices/{deviceId}` requires `exists(/databases/$(database)/documents/rooms/$(roomId)/members/$(request.auth.uid))`.
4. **Atomic Creation & Join**:
   - Creating a `/rooms/{roomId}` document requires atomic creation of `/rooms/{roomId}/members/$(request.auth.uid)` (`existsAfter`).
   - Creating a `/roomCodes/{code}` lookup requires the target `/rooms/{roomId}` document to exist (`existsAfter`).
   - Creating a `/users/{userId}/joinedRooms/{roomId}` entry requires the user's `/rooms/{roomId}/members/{userId}` membership to exist (`existsAfter`).
5. **Immutable Ownership & Timestamps**: `ownerId`, `senderId`, `roomId`, `id`, and `createdAt` cannot be modified after creation. All `createdAt` and `updatedAt` fields must equal `request.time`.
6. **Zero Unbounded Lists or Blanket `allow list`**: `/rooms`, `/roomCodes`, and `/users` never allow `list` queries. Only `/users/{userId}/joinedRooms` (owner-only) and room subcollections gated by `isRoomMember(roomId)` permit `list`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unverified Email Spoof**: Write `/rooms/r1` with `email_verified: false`. Expected: `PERMISSION_DENIED`.
2. **Identity Spoofing on Message**: Create `/rooms/r1/messages/m1` as `userA` with `senderId: "userB"`. Expected: `PERMISSION_DENIED`.
3. **Non-Member Message Read/List**: User `outsider` lists `/rooms/r1/messages` without `/rooms/r1/members/outsider`. Expected: `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Create `/rooms/r1/messages/m1` with extra `isAdmin: true` ghost field. Expected: `PERMISSION_DENIED`.
5. **Self-Assigned Owner Role on Join**: Non-owner `userB` joins `/rooms/r1/members/userB` with `role: "owner"`. Expected: `PERMISSION_DENIED`.
6. **Path ID Poisoning**: Create `/rooms/invalid$$id` or a 200-char room ID. Expected: `PERMISSION_DENIED`.
7. **Orphaned Room Without Member**: Create `/rooms/r2` without batch-creating `/rooms/r2/members/$(uid)`. Expected: `PERMISSION_DENIED`.
8. **Fake Client Timestamp**: Create `/rooms/r1/messages/m1` with client-forged `createdAt` in the past. Expected: `PERMISSION_DENIED`.
9. **Unauthorized Message Edit**: `userB` updates `userA`'s message text in `/rooms/r1/messages/m1`. Expected: `PERMISSION_DENIED`.
10. **Immutable Field Tampering**: Owner updates `/rooms/r1` changing `ownerId` or `joinCode`. Expected: `PERMISSION_DENIED`.
11. **Oversized Message Payload (Denial of Wallet)**: Create `/rooms/r1/messages/m1` with `text` > 2000 chars. Expected: `PERMISSION_DENIED`.
12. **Cross-User JoinedRooms Scraping**: `userB` lists `/users/userA/joinedRooms`. Expected: `PERMISSION_DENIED`.
