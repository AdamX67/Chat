import type { Timestamp } from 'firebase/firestore';

export type RoomVisibility = 'public' | 'private';

export interface JoinedRoom {
  roomId: string;
  roomName: string;
  joinCode: string;
  visibility?: RoomVisibility;
  role: 'owner' | 'member';
  joinedAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Room {
  id: string;
  name: string;
  description: string;
  joinCode: string;
  visibility?: RoomVisibility;
  ownerId: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface RoomMember {
  uid: string;
  displayName: string;
  photoURL: string;
  joinCode?: string;
  role: 'owner' | 'member';
  joinedAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface RoomDevice {
  deviceId: string;
  uid: string;
  displayName: string;
  deviceLabel: string;
  isTyping: boolean;
  lastSeenAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderPhoto: string;
  senderDevice: string;
  text: string;
  replyToId: string;
  replyToAuthor: string;
  replyToExcerpt: string;
  edited: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}
