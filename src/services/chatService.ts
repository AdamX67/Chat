import type { User } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BLUEPRINT_LIMITS,
  generateJoinCode,
  generateRandomId,
  isValidJoinCodeInput,
  isValidShortId,
  normalizeJoinCode,
  sanitizeDeviceLabel,
  sanitizeDisplayName,
  sanitizePhotoURL,
  sanitizeString,
} from '../lib/validation';
import type { Room, RoomVisibility } from '../types/chat';

export class RoomLookupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RoomLookupError';
  }
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const displayName = sanitizeDisplayName(user.displayName);
  const photoURL = sanitizePhotoURL(user.photoURL);

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      if (existing.displayName !== displayName || existing.photoURL !== photoURL) {
        await updateDoc(userRef, {
          displayName,
          photoURL,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createRoom(params: {
  user: User;
  name: string;
  description: string;
  visibility: RoomVisibility;
}): Promise<{ roomId: string; joinCode: string }> {
  const { user, name, description, visibility } = params;
  const cleanName = sanitizeString(name, BLUEPRINT_LIMITS.roomNameMax);
  if (!cleanName) {
    throw new RoomLookupError('Room name cannot be empty.');
  }
  const cleanDescription = sanitizeString(description, BLUEPRINT_LIMITS.roomDescriptionMax);
  const displayName = sanitizeDisplayName(user.displayName);
  const photoURL = sanitizePhotoURL(user.photoURL);

  const roomId = generateRandomId('room', 10);
  const joinCode = generateJoinCode(6);

  const batch = writeBatch(db);
  batch.set(doc(db, 'rooms', roomId), {
    id: roomId,
    name: cleanName,
    description: cleanDescription,
    joinCode,
    visibility,
    ownerId: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'roomCodes', joinCode), {
    code: joinCode,
    roomId,
    roomName: cleanName,
    visibility,
    ownerId: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'rooms', roomId, 'members', user.uid), {
    uid: user.uid,
    displayName,
    photoURL,
    joinCode,
    role: 'owner',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', user.uid, 'joinedRooms', roomId), {
    roomId,
    roomName: cleanName,
    joinCode,
    visibility,
    role: 'owner',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { roomId, joinCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}`);
  }
}

export async function joinPublicRoom(params: { user: User; room: Room }): Promise<string> {
  const { user, room } = params;
  const joinedRef = doc(db, 'users', user.uid, 'joinedRooms', room.id);

  let joinedSnap;
  try {
    joinedSnap = await getDoc(joinedRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${user.uid}/joinedRooms/${room.id}`);
  }

  if (joinedSnap.exists()) {
    return room.id;
  }

  const displayName = sanitizeDisplayName(user.displayName);
  const photoURL = sanitizePhotoURL(user.photoURL);
  const role = room.ownerId === user.uid ? 'owner' : 'member';
  const visibility: RoomVisibility = room.visibility ?? 'public';

  const batch = writeBatch(db);
  batch.set(doc(db, 'rooms', room.id, 'members', user.uid), {
    uid: user.uid,
    displayName,
    photoURL,
    joinCode: room.joinCode,
    role,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(joinedRef, {
    roomId: room.id,
    roomName: sanitizeString(room.name, BLUEPRINT_LIMITS.roomNameMax) || 'Chat Room',
    joinCode: room.joinCode,
    visibility,
    role,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return room.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${room.id}/members/${user.uid}`);
  }
}

export async function joinRoomById(params: { user: User; roomId: string }): Promise<string> {
  const { user, roomId } = params;
  if (!isValidShortId(roomId)) {
    throw new RoomLookupError('Invalid room link.');
  }

  const joinedRef = doc(db, 'users', user.uid, 'joinedRooms', roomId);
  let joinedSnap;
  try {
    joinedSnap = await getDoc(joinedRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${user.uid}/joinedRooms/${roomId}`);
  }

  if (joinedSnap.exists()) {
    return roomId;
  }

  let roomSnap;
  try {
    roomSnap = await getDoc(doc(db, 'rooms', roomId));
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
      throw new RoomLookupError(
        'This room is private. Ask the room owner for the 6-character code or QR link.'
      );
    }
    handleFirestoreError(error, OperationType.GET, `rooms/${roomId}`);
  }

  if (!roomSnap.exists()) {
    throw new RoomLookupError('That room was not found or may have been deleted.');
  }

  const room = roomSnap.data() as Room;
  return joinPublicRoom({ user, room });
}

export async function joinRoomByCode(params: { user: User; code: string }): Promise<string> {
  const { user } = params;
  const normalized = normalizeJoinCode(params.code);
  if (!isValidJoinCodeInput(normalized)) {
    throw new RoomLookupError('Enter a 6-character room code (letters and numbers).');
  }

  let codeSnap;
  try {
    codeSnap = await getDoc(doc(db, 'roomCodes', normalized));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `roomCodes/${normalized}`);
  }

  if (!codeSnap.exists()) {
    throw new RoomLookupError(`No room matched code "${normalized}".`);
  }

  const codeData = codeSnap.data() as {
    roomId: string;
    roomName?: string;
    visibility?: RoomVisibility;
    ownerId: string;
  };
  const roomId = codeData.roomId;

  const joinedRef = doc(db, 'users', user.uid, 'joinedRooms', roomId);
  let joinedSnap;
  try {
    joinedSnap = await getDoc(joinedRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${user.uid}/joinedRooms/${roomId}`);
  }

  if (joinedSnap.exists()) {
    return roomId;
  }

  const displayName = sanitizeDisplayName(user.displayName);
  const photoURL = sanitizePhotoURL(user.photoURL);
  const role = codeData.ownerId === user.uid ? 'owner' : 'member';
  const roomName =
    sanitizeString(codeData.roomName, BLUEPRINT_LIMITS.roomNameMax) || 'Chat Room';
  const visibility: RoomVisibility = codeData.visibility ?? 'private';

  const batch = writeBatch(db);
  batch.set(doc(db, 'rooms', roomId, 'members', user.uid), {
    uid: user.uid,
    displayName,
    photoURL,
    joinCode: normalized,
    role,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(joinedRef, {
    roomId,
    roomName,
    joinCode: normalized,
    visibility,
    role,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return roomId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${roomId}/members/${user.uid}`);
  }
}

export async function leaveRoom(params: {
  userId: string;
  roomId: string;
  deviceId: string;
  hasDeviceDoc: boolean;
}): Promise<void> {
  const { userId, roomId, deviceId, hasDeviceDoc } = params;
  const batch = writeBatch(db);
  if (hasDeviceDoc) {
    batch.delete(doc(db, 'rooms', roomId, 'devices', deviceId));
  }
  batch.delete(doc(db, 'rooms', roomId, 'members', userId));
  batch.delete(doc(db, 'users', userId, 'joinedRooms', roomId));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${userId}/joinedRooms/${roomId}`);
  }
}

export async function updateRoomDetails(params: {
  userId: string;
  room: Room;
  name: string;
  description: string;
  visibility: RoomVisibility;
}): Promise<void> {
  const { userId, room, visibility } = params;
  const cleanName = sanitizeString(params.name, BLUEPRINT_LIMITS.roomNameMax);
  if (!cleanName) {
    throw new RoomLookupError('Room name cannot be empty.');
  }
  const cleanDescription = sanitizeString(params.description, BLUEPRINT_LIMITS.roomDescriptionMax);

  const batch = writeBatch(db);
  batch.update(doc(db, 'rooms', room.id), {
    name: cleanName,
    description: cleanDescription,
    visibility,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'roomCodes', room.joinCode), {
    roomName: cleanName,
    visibility,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', userId, 'joinedRooms', room.id), {
    roomName: cleanName,
    visibility,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${room.id}`);
  }
}

export async function syncDevicePresence(params: {
  roomId: string;
  deviceId: string;
  user: User;
  deviceLabel: string;
  isTyping: boolean;
}): Promise<void> {
  const { roomId, deviceId, user, deviceLabel, isTyping } = params;
  const path = `rooms/${roomId}/devices/${deviceId}`;
  try {
    await setDoc(doc(db, 'rooms', roomId, 'devices', deviceId), {
      deviceId,
      uid: user.uid,
      displayName: sanitizeDisplayName(user.displayName),
      deviceLabel: sanitizeDeviceLabel(deviceLabel),
      isTyping,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeDevicePresence(roomId: string, deviceId: string): Promise<void> {
  const path = `rooms/${roomId}/devices/${deviceId}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'devices', deviceId));
  } catch {
    // Ignore cleanup failures during disconnect/leave
  }
}

export async function sendMessage(params: {
  roomId: string;
  user: User;
  deviceLabel: string;
  text: string;
  replyTo?: { id: string; author: string; excerpt: string } | null;
}): Promise<void> {
  const { roomId, user, deviceLabel, text, replyTo } = params;
  const cleanText = sanitizeString(text, BLUEPRINT_LIMITS.messageTextMax);
  if (!cleanText) return;

  const messageId = generateRandomId('msg', 12);
  const path = `rooms/${roomId}/messages/${messageId}`;

  const hasValidReply = Boolean(replyTo && isValidShortId(replyTo.id));
  const replyToId = hasValidReply && replyTo ? replyTo.id : '';
  const replyToAuthor =
    hasValidReply && replyTo
      ? sanitizeString(replyTo.author, BLUEPRINT_LIMITS.replyToAuthorMax)
      : '';
  const replyToExcerpt =
    hasValidReply && replyTo
      ? sanitizeString(replyTo.excerpt, BLUEPRINT_LIMITS.replyToExcerptMax)
      : '';

  try {
    await setDoc(doc(db, 'rooms', roomId, 'messages', messageId), {
      id: messageId,
      roomId,
      senderId: user.uid,
      senderName: sanitizeDisplayName(user.displayName),
      senderPhoto: sanitizePhotoURL(user.photoURL),
      senderDevice: sanitizeDeviceLabel(deviceLabel),
      text: cleanText,
      replyToId,
      replyToAuthor,
      replyToExcerpt,
      edited: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function editMessage(params: {
  roomId: string;
  messageId: string;
  text: string;
}): Promise<void> {
  const cleanText = sanitizeString(params.text, BLUEPRINT_LIMITS.messageTextMax);
  if (!cleanText) return;

  const path = `rooms/${params.roomId}/messages/${params.messageId}`;
  try {
    await updateDoc(doc(db, 'rooms', params.roomId, 'messages', params.messageId), {
      text: cleanText,
      edited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMessage(params: { roomId: string; messageId: string }): Promise<void> {
  const path = `rooms/${params.roomId}/messages/${params.messageId}`;
  try {
    await deleteDoc(doc(db, 'rooms', params.roomId, 'messages', params.messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
