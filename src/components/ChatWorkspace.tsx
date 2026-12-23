import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  limit,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowDown,
  Check,
  Globe,
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  PanelRight,
  Pencil,
  Plus,
  QrCode,
  Reply,
  Search,
  Send,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../contexts/AuthContext';
import {
  getOrCreateDeviceId,
  getSavedDeviceLabel,
  saveDeviceLabel,
} from '../lib/device';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { BLUEPRINT_LIMITS } from '../lib/validation';
import {
  createRoom,
  deleteMessage,
  editMessage,
  joinPublicRoom,
  joinRoomByCode,
  joinRoomById,
  leaveRoom,
  removeDevicePresence,
  sendMessage,
  syncDevicePresence,
  updateRoomDetails,
} from '../services/chatService';
import type {
  ChatMessage,
  JoinedRoom,
  Room,
  RoomDevice,
  RoomMember,
  RoomVisibility,
} from '../types/chat';
import { Avatar } from './Avatar';
import { RoomDetailsPanel } from './RoomDetailsPanel';
import {
  CreateRoomModal,
  DeviceNameModal,
  EditRoomModal,
  JoinByCodeModal,
  ShareRoomModal,
} from './RoomModals';

interface ChatWorkspaceProps {
  pendingRoomId: string | null;
  pendingJoinCode: string | null;
  onClearPendingInvite: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

function formatMessageTime(ts: ChatMessage['createdAt']): string {
  if (!ts) return 'Sending...';
  return ts.toDate().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatDateDivider(ts: ChatMessage['createdAt']): string {
  if (!ts) return 'Today';
  const date = ts.toDate();
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const msgDayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((todayStart - msgDayStart) / 86400000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

export function ChatWorkspace({
  pendingRoomId,
  pendingJoinCode,
  onClearPendingInvite,
  darkMode,
  onToggleDarkMode,
}: ChatWorkspaceProps) {
  const { user, authReady, logout } = useAuth();
  const uid = user?.uid ?? null;

  const [deviceId] = useState(() => getOrCreateDeviceId());
  const [deviceLabel, setDeviceLabel] = useState(() => getSavedDeviceLabel());

  const [joinedRooms, setJoinedRooms] = useState<JoinedRoom[]>([]);
  const [publicRooms, setPublicRooms] = useState<Room[]>([]);
  const [publicRoomsLoading, setPublicRoomsLoading] = useState(true);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<'joined' | 'public'>('joined');
  const [joiningPublicId, setJoiningPublicId] = useState<string | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<Room | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [devices, setDevices] = useState<RoomDevice[]>([]);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [modal, setModal] = useState<
    'create' | 'join' | 'share' | 'device' | 'editRoom' | null
  >(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const [composerText, setComposerText] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTarget, setReplyTarget] = useState<{
    id: string;
    author: string;
    excerpt: string;
  } | null>(null);

  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingMsgText, setEditingMsgText] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [leavingRoom, setLeavingRoom] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const isTypingRef = useRef(false);
  const typingTimeoutRef = useRef<number | null>(null);
  const shouldAutoScrollRef = useRef(true);

  // 1. Live subscription to user's joined rooms across all devices
  useEffect(() => {
    if (!authReady || !uid) return;
    setRoomsLoading(true);
    const path = `users/${uid}/joinedRooms`;
    const q = query(collection(db, path), orderBy('joinedAt', 'desc'), limit(50));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as JoinedRoom);
        setJoinedRooms(list);
        setRoomsLoading(false);
        setActiveRoomId((prev) => {
          if (prev && list.some((r) => r.roomId === prev)) return prev;
          return list[0]?.roomId ?? null;
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsubscribe;
  }, [authReady, uid]);

  // 1b. Live subscription to Public Rooms directory
  useEffect(() => {
    if (!authReady || !uid) return;
    setPublicRoomsLoading(true);
    const path = 'rooms';
    const q = query(collection(db, path), where('visibility', '==', 'public'), limit(50));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Room);
        list.sort((a, b) => {
          const at = a.updatedAt ? a.updatedAt.toMillis() : 0;
          const bt = b.updatedAt ? b.updatedAt.toMillis() : 0;
          return bt - at;
        });
        setPublicRooms(list);
        setPublicRoomsLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsubscribe;
  }, [authReady, uid]);

  // 2. Process incoming ?room=... or ?code=... invite links on sign-in
  useEffect(() => {
    if (!authReady || !user) return;
    if (!pendingRoomId && !pendingJoinCode) return;

    let cancelled = false;
    (async () => {
      setInviteError(null);
      try {
        const joinedRoomId = pendingRoomId
          ? await joinRoomById({ user, roomId: pendingRoomId })
          : await joinRoomByCode({ user, code: pendingJoinCode! });
        if (!cancelled) {
          setActiveRoomId(joinedRoomId);
          onClearPendingInvite();
        }
      } catch (err) {
        if (!cancelled) {
          setInviteError(err instanceof Error ? err.message : 'Unable to join invited room.');
          onClearPendingInvite();
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, pendingRoomId, pendingJoinCode, onClearPendingInvite]);

  // 3. Live subscription to active room, messages, members, and connected devices
  useEffect(() => {
    if (!authReady || !uid || !activeRoomId) {
      setActiveRoom(null);
      setMessages([]);
      setMembers([]);
      setDevices([]);
      return;
    }

    setMessagesLoading(true);
    shouldAutoScrollRef.current = true;
    setReplyTarget(null);
    setEditingMsgId(null);
    setConfirmDeleteId(null);

    const roomPath = `rooms/${activeRoomId}`;
    const unsubRoom = onSnapshot(
      doc(db, 'rooms', activeRoomId),
      (snap) => {
        setActiveRoom(snap.exists() ? (snap.data() as Room) : null);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, roomPath);
      }
    );

    const msgPath = `rooms/${activeRoomId}/messages`;
    const msgQuery = query(
      collection(db, msgPath),
      orderBy('createdAt', 'asc'),
      limitToLast(150)
    );
    const unsubMessages = onSnapshot(
      msgQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ChatMessage);
        setMessages(list);
        setMessagesLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, msgPath);
      }
    );

    const membersPath = `rooms/${activeRoomId}/members`;
    const unsubMembers = onSnapshot(
      query(collection(db, membersPath), limit(50)),
      (snap) => {
        setMembers(snap.docs.map((d) => d.data() as RoomMember));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, membersPath);
      }
    );

    const devicesPath = `rooms/${activeRoomId}/devices`;
    const unsubDevices = onSnapshot(
      query(collection(db, devicesPath), limit(50)),
      (snap) => {
        setDevices(snap.docs.map((d) => d.data() as RoomDevice));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, devicesPath);
      }
    );

    return () => {
      unsubRoom();
      unsubMessages();
      unsubMembers();
      unsubDevices();
    };
  }, [authReady, uid, activeRoomId]);

  // 4. Register current device presence when entering a room & keep heartbeat every 60s
  useEffect(() => {
    if (!authReady || !user || !activeRoomId) return;

    isTypingRef.current = false;
    void syncDevicePresence({
      roomId: activeRoomId,
      deviceId,
      user,
      deviceLabel,
      isTyping: false,
    });

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncDevicePresence({
          roomId: activeRoomId,
          deviceId,
          user,
          deviceLabel,
          isTyping: isTypingRef.current,
        });
      }
    }, 60_000);

    return () => {
      window.clearInterval(intervalId);
      if (typingTimeoutRef.current) {
        window.clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      void removeDevicePresence(activeRoomId, deviceId);
    };
  }, [authReady, user, activeRoomId, deviceId, deviceLabel]);

  // Auto-scroll on incoming messages when at bottom
  useEffect(() => {
    if (shouldAutoScrollRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, activeRoomId]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 120;
    shouldAutoScrollRef.current = nearBottom;
    setShowScrollBottom(!nearBottom && messages.length > 0);
  };

  const setTypingState = (nextTyping: boolean) => {
    if (!user || !activeRoomId) return;
    if (isTypingRef.current === nextTyping) return;
    isTypingRef.current = nextTyping;
    void syncDevicePresence({
      roomId: activeRoomId,
      deviceId,
      user,
      deviceLabel,
      isTyping: nextTyping,
    });
  };

  const handleComposerChange = (value: string) => {
    setComposerText(value);
    if (!user || !activeRoomId) return;
    if (value.trim().length > 0) {
      setTypingState(true);
      if (typingTimeoutRef.current) {
        window.clearTimeout(typingTimeoutRef.current);
      }
      typingTimeoutRef.current = window.setTimeout(() => {
        setTypingState(false);
      }, 3000);
    } else {
      setTypingState(false);
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!user || !activeRoomId || sending) return;
    const trimmed = composerText.trim();
    if (!trimmed) return;

    setSending(true);
    setComposerText('');
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    setTypingState(false);
    shouldAutoScrollRef.current = true;

    const currentReply = replyTarget;
    setReplyTarget(null);

    try {
      await sendMessage({
        roomId: activeRoomId,
        user,
        deviceLabel,
        text: trimmed,
        replyTo: currentReply,
      });
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendMessage();
    }
  };

  const handleCreateRoom = async (
    name: string,
    description: string,
    visibility: RoomVisibility
  ) => {
    if (!user) return;
    const { roomId } = await createRoom({ user, name, description, visibility });
    setActiveRoomId(roomId);
    setSidebarTab('joined');
    setSidebarOpen(false);
  };

  const handleJoinByCode = async (code: string) => {
    if (!user) return;
    const roomId = await joinRoomByCode({ user, code });
    setActiveRoomId(roomId);
    setSidebarTab('joined');
    setSidebarOpen(false);
  };

  const handleJoinPublicRoom = async (room: Room) => {
    if (!user || joiningPublicId) return;
    setJoiningPublicId(room.id);
    try {
      const roomId = await joinPublicRoom({ user, room });
      setActiveRoomId(roomId);
      setSidebarTab('joined');
      setSidebarOpen(false);
    } finally {
      setJoiningPublicId(null);
    }
  };

  const handleSaveDeviceLabel = (label: string) => {
    const saved = saveDeviceLabel(label);
    setDeviceLabel(saved);
  };

  const handleSaveRoomEdit = async (
    name: string,
    description: string,
    visibility: RoomVisibility
  ) => {
    if (!user || !activeRoom) return;
    await updateRoomDetails({
      userId: user.uid,
      room: activeRoom,
      name,
      description,
      visibility,
    });
  };

  const handleLeaveRoom = async () => {
    if (!user || !activeRoomId || leavingRoom) return;
    setLeavingRoom(true);
    try {
      const hasDeviceDoc = devices.some((d) => d.deviceId === deviceId);
      await leaveRoom({
        userId: user.uid,
        roomId: activeRoomId,
        deviceId,
        hasDeviceDoc,
      });
      setDetailsOpen(false);
      setActiveRoomId(null);
    } finally {
      setLeavingRoom(false);
    }
  };

  const handleSaveEditMessage = async (msg: ChatMessage) => {
    if (!activeRoomId) return;
    const trimmed = editingMsgText.trim();
    if (!trimmed || trimmed === msg.text) {
      setEditingMsgId(null);
      return;
    }
    await editMessage({
      roomId: activeRoomId,
      messageId: msg.id,
      text: trimmed,
    });
    setEditingMsgId(null);
  };

  const handleDeleteMessage = async (msgId: string) => {
    if (!activeRoomId) return;
    await deleteMessage({ roomId: activeRoomId, messageId: msgId });
    setConfirmDeleteId(null);
  };

  const activeDevicesCount = useMemo(() => {
    return devices.filter((d) => {
      if (d.deviceId === deviceId) return true;
      if (!d.lastSeenAt) return true;
      return Date.now() - d.lastSeenAt.toMillis() < 3 * 60 * 1000;
    }).length;
  }, [devices, deviceId]);

  const typingDevices = useMemo(() => {
    return devices.filter((d) => {
      if (d.deviceId === deviceId || !d.isTyping) return false;
      if (!d.lastSeenAt) return true;
      return Date.now() - d.lastSeenAt.toMillis() < 20_000;
    });
  }, [devices, deviceId]);

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) =>
        m.text.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q) ||
        m.senderDevice.toLowerCase().includes(q)
    );
  }, [messages, searchQuery]);

  const isActiveRoomPrivate = (activeRoom?.visibility ?? 'private') === 'private';

  const shareUrl = activeRoom
    ? isActiveRoomPrivate
      ? `${window.location.origin}/?code=${encodeURIComponent(activeRoom.joinCode)}`
      : `${window.location.origin}/?room=${encodeURIComponent(activeRoom.id)}`
    : '';

  const joinedRoomIds = useMemo(
    () => new Set(joinedRooms.map((r) => r.roomId)),
    [joinedRooms]
  );

  if (!user) return null;

  return (
    <div className="h-screen w-full flex overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-72 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
            Relay
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors lg:hidden"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3 grid grid-cols-2 gap-2 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setModal('create')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Room
          </button>
          <button
            type="button"
            onClick={() => setModal('join')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Join Code
          </button>
        </div>

        <div className="px-3 pt-2.5 pb-2 border-b border-slate-200 dark:border-slate-800">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setSidebarTab('joined')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                sidebarTab === 'joined'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              My Rooms ({joinedRooms.length})
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('public')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                sidebarTab === 'public'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Public ({publicRooms.length})
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {sidebarTab === 'joined' ? (
            roomsLoading ? (
              <div className="space-y-2 px-1 pt-1">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse"
                  />
                ))}
              </div>
            ) : joinedRooms.length === 0 ? (
              <p className="px-2 py-4 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                No joined rooms yet. Create a room, enter a code, or browse Public rooms.
              </p>
            ) : (
              <ul className="space-y-1">
                {joinedRooms.map((item) => {
                  const isActive = item.roomId === activeRoomId;
                  const isPrivate = (item.visibility ?? 'private') === 'private';
                  return (
                    <li key={item.roomId}>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveRoomId(item.roomId);
                          setSidebarOpen(false);
                        }}
                        className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left transition-colors ${
                          isActive
                            ? 'bg-blue-600/10 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300 font-medium'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        {isPrivate ? (
                          <Lock className="w-3.5 h-3.5 shrink-0 opacity-75" />
                        ) : (
                          <Globe className="w-3.5 h-3.5 shrink-0 opacity-75" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-sm truncate">{item.roomName}</p>
                          <p className="text-[11px] opacity-70 truncate">
                            <span>{isPrivate ? 'Private' : 'Public'}</span>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono">{item.joinCode}</span>
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )
          ) : publicRoomsLoading ? (
            <div className="space-y-2 px-1 pt-1">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse"
                />
              ))}
            </div>
          ) : publicRooms.length === 0 ? (
            <p className="px-2 py-4 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              No public rooms yet. Create a public room so anyone on Relay can discover and join it.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {publicRooms.map((room) => {
                const alreadyJoined = joinedRoomIds.has(room.id);
                const isJoining = joiningPublicId === room.id;
                return (
                  <li
                    key={room.id}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {room.name}
                        </p>
                      </div>
                      {room.description ? (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {room.description}
                        </p>
                      ) : (
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                          {room.joinCode}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={isJoining}
                      onClick={() => {
                        if (alreadyJoined) {
                          setActiveRoomId(room.id);
                          setSidebarTab('joined');
                          setSidebarOpen(false);
                        } else {
                          void handleJoinPublicRoom(room);
                        }
                      }}
                      className={`px-2.5 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        alreadyJoined
                          ? 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700'
                          : 'bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50'
                      }`}
                    >
                      {isJoining ? 'Joining...' : alreadyJoined ? 'Open' : 'Join'}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Bottom User & Device Bar */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5 bg-slate-50/70 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setModal('device')}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
            title="Rename this device"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <Laptop className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">{deviceLabel}</span>
            </span>
            <Pencil className="w-3 h-3 text-slate-400 shrink-0" />
          </button>

          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar src={user.photoURL} name={user.displayName ?? 'User'} size="sm" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                  {user.displayName || 'Relay User'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Synced
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              aria-label="Sign out"
              title="Sign out"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {inviteError && (
          <div
            role="alert"
            className="px-4 py-2.5 bg-red-50 dark:bg-red-950/40 border-b border-red-200 dark:border-red-900 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300"
          >
            <span>{inviteError}</span>
            <button
              type="button"
              onClick={() => setInviteError(null)}
              aria-label="Dismiss alert"
              className="p-1 hover:bg-red-100 dark:hover:bg-red-900/50 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {!activeRoomId || !activeRoom ? (
          /* Empty State when no room is selected */
          <div className="flex-1 flex flex-col">
            <header className="px-4 lg:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Open rooms sidebar"
                  className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Workspace
                </span>
              </div>
            </header>

            <div className="flex-1 flex items-center justify-center p-6">
              <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-5">
                <div className="mx-auto w-11 h-11 rounded-xl bg-blue-600/10 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <div className="space-y-2">
                  <h1 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                    Start a public or private room
                  </h1>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Create a public room anyone can browse, start an invite-only private room, or
                    join with a 6-character code from another device.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setModal('create')}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    Create Room
                  </button>
                  <button
                    type="button"
                    onClick={() => setModal('join')}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <KeyRound className="w-4 h-4" />
                    Join with Code
                  </button>
                </div>

                {publicRooms.length > 0 && (
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-left space-y-2.5">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Available public rooms
                    </p>
                    <ul className="space-y-2">
                      {publicRooms.slice(0, 4).map((room) => (
                        <li
                          key={room.id}
                          className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {room.name}
                            </p>
                            {room.description && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {room.description}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={joiningPublicId === room.id}
                            onClick={() => void handleJoinPublicRoom(room)}
                            className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                          >
                            {joiningPublicId === room.id ? 'Joining...' : 'Join'}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* Active Chat Room Viewport */
          <div className="flex-1 flex min-h-0">
            <div className="flex-1 flex flex-col min-w-0">
              {/* Top Room Header */}
              <header className="px-4 lg:px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSidebarOpen(true)}
                    aria-label="Open rooms sidebar"
                    className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden shrink-0"
                  >
                    <Menu className="w-5 h-5" />
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      {isActiveRoomPrivate ? (
                        <Lock className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                      ) : (
                        <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                      )}
                      <h1 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {activeRoom.name}
                      </h1>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      <span>{isActiveRoomPrivate ? 'Private' : 'Public'}</span>
                      <span aria-hidden="true"> · </span>
                      <span>Code </span>
                      <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                        {activeRoom.joinCode}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span className="tabular-nums">
                        {activeDevicesCount} {activeDevicesCount === 1 ? 'device' : 'devices'}
                      </span>
                      {activeRoom.description ? (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>{activeRoom.description}</span>
                        </>
                      ) : null}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen((v) => !v);
                      if (searchOpen) setSearchQuery('');
                    }}
                    aria-label="Search messages"
                    className={`p-2 rounded-lg border transition-colors ${
                      searchOpen
                        ? 'bg-blue-600/10 border-blue-600/20 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Search className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setModal('share')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Connect Device</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDetailsOpen((v) => !v)}
                    aria-label="Toggle room details"
                    className={`p-2 rounded-lg border transition-colors ${
                      detailsOpen
                        ? 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <PanelRight className="w-4 h-4" />
                  </button>
                </div>
              </header>

              {/* Optional Search Bar */}
              {searchOpen && (
                <div className="px-4 lg:px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center gap-2">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter messages by text, sender, or device..."
                    className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 px-2 py-1"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}

              {/* Message Feed */}
              <div
                ref={scrollContainerRef}
                onScroll={handleScroll}
                className="relative flex-1 overflow-y-auto px-4 lg:px-8 py-6 space-y-5"
              >
                {messagesLoading ? (
                  <div className="max-w-3xl mx-auto space-y-4">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse shrink-0" />
                        <div className="flex-1 space-y-2">
                          <div className="h-3.5 w-32 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                          <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filteredMessages.length === 0 ? (
                  <div className="h-full flex items-center justify-center">
                    <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center space-y-4">
                      {searchQuery ? (
                        <>
                          <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                            No matching messages
                          </p>
                          <p className="text-sm text-slate-600 dark:text-slate-400">
                            Try clearing the search filter to see the full conversation.
                          </p>
                        </>
                      ) : (
                        <>
                          <div className="mx-auto inline-flex p-3 bg-white rounded-xl border border-slate-200">
                            <QRCodeSVG value={shareUrl} size={132} level="M" />
                          </div>
                          <div className="space-y-1.5">
                            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                              Ready for cross-device chatting
                            </h2>
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                              Scan this QR code on another device or enter code{' '}
                              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                                {activeRoom.joinCode}
                              </span>{' '}
                              to chat between screens in real time.
                            </p>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="max-w-3xl mx-auto space-y-4">
                    {filteredMessages.map((msg, idx) => {
                      const prev = filteredMessages[idx - 1];
                      const currentDay = formatDateDivider(msg.createdAt);
                      const prevDay = prev ? formatDateDivider(prev.createdAt) : null;
                      const showDayDivider = idx === 0 || currentDay !== prevDay;
                      const isOwnMessage = msg.senderId === user.uid;
                      const canDelete = isOwnMessage || activeRoom.ownerId === user.uid;
                      const isEditing = editingMsgId === msg.id;

                      return (
                        <div key={msg.id} className="space-y-3">
                          {showDayDivider && (
                            <div className="flex items-center gap-3 py-1">
                              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                {currentDay}
                              </span>
                              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                            </div>
                          )}

                          <div className="group flex items-start gap-3 rounded-xl px-2.5 py-2 -mx-2.5 hover:bg-white dark:hover:bg-slate-900/70 transition-colors">
                            <Avatar
                              src={msg.senderPhoto}
                              name={msg.senderName}
                              size="md"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-baseline justify-between gap-2">
                                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                    {msg.senderName}
                                  </span>
                                  <span className="text-xs text-slate-500 dark:text-slate-400">
                                    {msg.senderDevice}
                                    <span aria-hidden="true"> · </span>
                                    <span className="tabular-nums">
                                      {formatMessageTime(msg.createdAt)}
                                    </span>
                                    {msg.edited && (
                                      <>
                                        <span aria-hidden="true"> · </span>
                                        <span>Edited</span>
                                      </>
                                    )}
                                  </span>
                                </div>

                                {/* Message Actions */}
                                {!isEditing && (
                                  <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setReplyTarget({
                                          id: msg.id,
                                          author: msg.senderName,
                                          excerpt: msg.text.slice(0, 100),
                                        })
                                      }
                                      aria-label="Reply to message"
                                      title="Reply"
                                      className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                                    >
                                      <Reply className="w-3.5 h-3.5" />
                                    </button>
                                    {isOwnMessage && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingMsgId(msg.id);
                                          setEditingMsgText(msg.text);
                                          setConfirmDeleteId(null);
                                        }}
                                        aria-label="Edit message"
                                        title="Edit"
                                        className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    {canDelete &&
                                      (confirmDeleteId === msg.id ? (
                                        <div className="flex items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteMessage(msg.id)}
                                            className="px-2 py-1 text-[11px] font-medium text-white bg-red-600 hover:bg-red-700 rounded-md whitespace-nowrap"
                                          >
                                            Delete
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteId(null)}
                                            className="px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md whitespace-nowrap"
                                          >
                                            Cancel
                                          </button>
                                        </div>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteId(msg.id)}
                                          aria-label="Delete message"
                                          title="Delete"
                                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      ))}
                                  </div>
                                )}
                              </div>

                              {msg.replyToId && (
                                <div className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/70 text-xs text-slate-600 dark:text-slate-300">
                                  <span className="font-medium text-slate-800 dark:text-slate-200">
                                    Replying to {msg.replyToAuthor}:{' '}
                                  </span>
                                  <span className="opacity-85">{msg.replyToExcerpt}</span>
                                </div>
                              )}

                              {isEditing ? (
                                <div className="space-y-2 pt-1">
                                  <textarea
                                    rows={2}
                                    autoFocus
                                    maxLength={BLUEPRINT_LIMITS.messageTextMax}
                                    value={editingMsgText}
                                    onChange={(e) => setEditingMsgText(e.target.value)}
                                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-blue-500 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none"
                                  />
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => handleSaveEditMessage(msg)}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingMsgId(null)}
                                      className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg whitespace-nowrap"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <p className="text-[15px] leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words">
                                  {msg.text}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </div>
                )}

                {showScrollBottom && (
                  <button
                    type="button"
                    onClick={() => {
                      shouldAutoScrollRef.current = true;
                      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="sticky bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-md rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                    Latest messages
                  </button>
                )}
              </div>

              {/* Typing Status & Composer */}
              <div className="px-4 lg:px-8 pb-4 pt-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <div className="max-w-3xl mx-auto space-y-2">
                  <div className="h-4 flex items-center text-xs text-slate-500 dark:text-slate-400">
                    {typingDevices.length > 0 && (
                      <span>
                        {typingDevices
                          .slice(0, 2)
                          .map((d) => `${d.displayName} (${d.deviceLabel})`)
                          .join(', ')}{' '}
                        {typingDevices.length === 1 ? 'is' : 'are'} typing...
                      </span>
                    )}
                  </div>

                  {replyTarget && (
                    <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs">
                      <div className="min-w-0 truncate text-slate-700 dark:text-slate-300">
                        <span className="font-medium">Replying to {replyTarget.author}: </span>
                        <span className="opacity-80">{replyTarget.excerpt}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyTarget(null)}
                        aria-label="Cancel reply"
                        className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <form
                    onSubmit={handleSendMessage}
                    className="flex items-end gap-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/15 transition-all"
                  >
                    <textarea
                      rows={1}
                      maxLength={BLUEPRINT_LIMITS.messageTextMax}
                      value={composerText}
                      onChange={(e) => handleComposerChange(e.target.value)}
                      onKeyDown={handleKeyDown}
                      onBlur={() => setTypingState(false)}
                      placeholder={`Message #${activeRoom.name} from ${deviceLabel}...`}
                      className="flex-1 max-h-36 min-h-[38px] resize-none bg-transparent px-2 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!composerText.trim() || sending}
                      aria-label="Send message"
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Send className="w-4 h-4" />
                      <span className="hidden sm:inline">Send</span>
                    </button>
                  </form>
                </div>
              </div>
            </div>

            {detailsOpen && (
              <div className="hidden md:block">
                <RoomDetailsPanel
                  room={activeRoom}
                  currentUserId={user.uid}
                  currentDeviceId={deviceId}
                  members={members}
                  devices={devices}
                  onClose={() => setDetailsOpen(false)}
                  onShare={() => setModal('share')}
                  onEditRoom={() => setModal('editRoom')}
                  onLeaveRoom={handleLeaveRoom}
                  leaving={leavingRoom}
                />
              </div>
            )}

            {detailsOpen && (
              <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/40 md:hidden">
                <RoomDetailsPanel
                  room={activeRoom}
                  currentUserId={user.uid}
                  currentDeviceId={deviceId}
                  members={members}
                  devices={devices}
                  onClose={() => setDetailsOpen(false)}
                  onShare={() => setModal('share')}
                  onEditRoom={() => setModal('editRoom')}
                  onLeaveRoom={handleLeaveRoom}
                  leaving={leavingRoom}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modals */}
      {modal === 'create' && (
        <CreateRoomModal onClose={() => setModal(null)} onCreate={handleCreateRoom} />
      )}
      {modal === 'join' && (
        <JoinByCodeModal onClose={() => setModal(null)} onJoin={handleJoinByCode} />
      )}
      {modal === 'share' && activeRoom && (
        <ShareRoomModal room={activeRoom} onClose={() => setModal(null)} />
      )}
      {modal === 'device' && (
        <DeviceNameModal
          currentLabel={deviceLabel}
          onClose={() => setModal(null)}
          onSave={handleSaveDeviceLabel}
        />
      )}
      {modal === 'editRoom' && activeRoom && (
        <EditRoomModal
          room={activeRoom}
          onClose={() => setModal(null)}
          onSave={handleSaveRoomEdit}
        />
      )}
    </div>
  );
}
