/**
 * Security Rules Specification & Red-Team Test Suite for Relay.
 * Verifies all "Dirty Dozen" attack vectors against Firestore security invariants.
 *
 * Note: To execute against a local Firestore emulator, install `@firebase/rules-unit-testing`
 * and run `firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"`.
 */

export interface DirtyDozenCase {
  id: string;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
  reason: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    name: 'Unverified Email Spoof',
    collectionPath: '/rooms/room1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      id: 'room1',
      name: 'General',
      description: 'Test',
      joinCode: 'ABC123',
      ownerId: 'userA',
    },
    reason: 'request.auth.token.email_verified must be true for all writes.',
  },
  {
    id: 'DD-02',
    name: 'Identity Spoofing on Message',
    collectionPath: '/rooms/room1/messages/msg1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      id: 'msg1',
      roomId: 'room1',
      senderId: 'userB',
      senderName: 'Impostor',
      senderPhoto: '',
      senderDevice: 'Laptop',
      text: 'Hello',
      replyToId: '',
      replyToAuthor: '',
      replyToExcerpt: '',
      edited: false,
    },
    reason: 'incoming().senderId must equal request.auth.uid.',
  },
  {
    id: 'DD-03',
    name: 'Non-Member Message List',
    collectionPath: '/rooms/room1/messages',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    reason: 'isRoomMember(roomId) blocks list queries by non-members.',
  },
  {
    id: 'DD-04',
    name: 'Shadow Field Injection',
    collectionPath: '/rooms/room1/messages/msg2',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      id: 'msg2',
      roomId: 'room1',
      senderId: 'userA',
      senderName: 'User A',
      senderPhoto: '',
      senderDevice: 'Phone',
      text: 'Shadow test',
      replyToId: '',
      replyToAuthor: '',
      replyToExcerpt: '',
      edited: false,
      isAdmin: true,
    },
    reason: 'data.keys().hasOnly(...) rejects unexpected ghost fields.',
  },
  {
    id: 'DD-05',
    name: 'Self-Assigned Owner Role on Join',
    collectionPath: '/rooms/room1/members/userB',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      uid: 'userB',
      displayName: 'User B',
      photoURL: '',
      role: 'owner',
    },
    reason: 'Non-owners can only join with role == "member".',
  },
  {
    id: 'DD-06',
    name: 'Path ID Poisoning',
    collectionPath: '/rooms/invalid$$id',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      id: 'invalid$$id',
      name: 'Bad Room',
      description: '',
      joinCode: 'BAD123',
      ownerId: 'userA',
    },
    reason: 'isValidShortId rejects non-alphanumeric IDs and IDs > 64 chars.',
  },
  {
    id: 'DD-07',
    name: 'Orphaned Room Without Member',
    collectionPath: '/rooms/room2',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      id: 'room2',
      name: 'Orphan',
      description: '',
      joinCode: 'ORP123',
      ownerId: 'userA',
    },
    reason: 'existsAfter(/rooms/{roomId}/members/{uid}) enforces atomic member creation.',
  },
  {
    id: 'DD-08',
    name: 'Fake Client Timestamp',
    collectionPath: '/rooms/room1/messages/msg3',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      id: 'msg3',
      roomId: 'room1',
      senderId: 'userA',
      senderName: 'User A',
      senderPhoto: '',
      senderDevice: 'Laptop',
      text: 'Backdated',
      replyToId: '',
      replyToAuthor: '',
      replyToExcerpt: '',
      edited: false,
      createdAt: '2020-01-01T00:00:00Z',
    },
    reason: 'incoming().createdAt == request.time blocks forged timestamps.',
  },
  {
    id: 'DD-09',
    name: 'Unauthorized Message Edit',
    collectionPath: '/rooms/room1/messages/msg1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {
      text: 'Tampered text',
      edited: true,
    },
    reason: 'existing().senderId == request.auth.uid blocks edits by other users.',
  },
  {
    id: 'DD-10',
    name: 'Immutable Field Tampering',
    collectionPath: '/rooms/room1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {
      ownerId: 'userB',
      joinCode: 'HACKED',
    },
    reason: 'affectedKeys().hasOnly(["name", "description", "updatedAt"]) blocks ownerId/joinCode changes.',
  },
  {
    id: 'DD-11',
    name: 'Oversized Message Payload',
    collectionPath: '/rooms/room1/messages/msg4',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      text: 'x'.repeat(2500),
    },
    reason: 'data.text.size() <= 2000 prevents oversized document writes.',
  },
  {
    id: 'DD-12',
    name: 'Cross-User JoinedRooms Scraping',
    collectionPath: '/users/userA/joinedRooms',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    reason: 'isOwner(userId) blocks listing another user joinedRooms.',
  },
];
