import { Globe, Laptop, Lock, LogOut, Pencil, QrCode, Smartphone, Users, X } from 'lucide-react';
import { Avatar } from './Avatar';
import type { Room, RoomDevice, RoomMember } from '../types/chat';

interface RoomDetailsPanelProps {
  room: Room;
  currentUserId: string;
  currentDeviceId: string;
  members: RoomMember[];
  devices: RoomDevice[];
  onClose: () => void;
  onShare: () => void;
  onEditRoom: () => void;
  onLeaveRoom: () => void;
  leaving: boolean;
}

function isDeviceActive(device: RoomDevice, currentDeviceId: string): boolean {
  if (device.deviceId === currentDeviceId) return true;
  if (!device.lastSeenAt) return true;
  const ageMs = Date.now() - device.lastSeenAt.toMillis();
  return ageMs < 3 * 60 * 1000;
}

function isMobileLabel(label: string): boolean {
  return /iPhone|iPad|Android|Mobile/i.test(label);
}

export function RoomDetailsPanel({
  room,
  currentUserId,
  currentDeviceId,
  members,
  devices,
  onClose,
  onShare,
  onEditRoom,
  onLeaveRoom,
  leaving,
}: RoomDetailsPanelProps) {
  const isOwner = room.ownerId === currentUserId;
  const isPrivate = (room.visibility ?? 'private') === 'private';
  const activeDevices = devices.filter((d) => isDeviceActive(d, currentDeviceId));

  return (
    <aside className="w-72 shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col h-full">
      <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          Room Info
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close room info"
          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 break-words">
              {room.name}
            </h3>
            {isOwner && (
              <button
                type="button"
                onClick={onEditRoom}
                aria-label="Edit room settings"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {room.description && (
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {room.description}
            </p>
          )}
          <div className="pt-1 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              {isPrivate ? (
                <Lock className="w-3.5 h-3.5 text-slate-400" />
              ) : (
                <Globe className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>{isPrivate ? 'Private' : 'Public'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                {room.joinCode}
              </span>
            </span>
            <button
              type="button"
              onClick={onShare}
              className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-medium whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5" />
              QR &amp; Link
            </button>
          </div>
        </div>

        <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
            <span>Connected Devices</span>
            <span className="tabular-nums text-slate-500 dark:text-slate-400">
              {activeDevices.length}
            </span>
          </div>
          <ul className="space-y-2.5">
            {activeDevices.map((device) => {
              const isThisDevice = device.deviceId === currentDeviceId;
              const MobileIcon = isMobileLabel(device.deviceLabel) ? Smartphone : Laptop;
              return (
                <li
                  key={device.deviceId}
                  className="flex items-start gap-2.5 text-xs"
                >
                  <div className="p-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0 mt-0.5">
                    <MobileIcon className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {device.deviceLabel}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 truncate">
                      {device.displayName}
                      {isThisDevice ? ' · This device' : ''}
                      {device.isTyping ? ' · Typing' : ''}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-slate-400" />
              Members
            </span>
            <span className="tabular-nums text-slate-500 dark:text-slate-400">
              {members.length}
            </span>
          </div>
          <ul className="space-y-2.5">
            {members.map((member) => (
              <li key={member.uid} className="flex items-center gap-2.5">
                <Avatar src={member.photoURL} name={member.displayName} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                    {member.displayName}
                    {member.uid === currentUserId ? ' (You)' : ''}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                    {member.role}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="p-4 border-t border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={onLeaveRoom}
          disabled={leaving}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-lg transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          {leaving ? 'Leaving...' : 'Leave Room'}
        </button>
      </div>
    </aside>
  );
}
