import React, { useState } from 'react';
import { Check, Copy, Globe, Lock, QrCode, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { BLUEPRINT_LIMITS, normalizeJoinCode } from '../lib/validation';
import type { Room, RoomVisibility } from '../types/chat';

interface ModalShellProps {
  title: string;
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
}

function ModalShell({ title, description, onClose, children }: ModalShellProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5 shadow-lg">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2
              id="modal-title"
              className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100"
            >
              {title}
            </h2>
            {description && (
              <p className="text-sm text-slate-600 dark:text-slate-400">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function VisibilitySelector({
  value,
  onChange,
}: {
  value: RoomVisibility;
  onChange: (next: RoomVisibility) => void;
}) {
  return (
    <div className="space-y-1.5">
      <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
        Room visibility
      </span>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onChange('public')}
          className={`p-3 rounded-lg border text-left transition-colors ${
            value === 'public'
              ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10 text-slate-900 dark:text-slate-100'
              : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Public</span>
          </div>
          <p className="mt-1 text-[11px] opacity-80 leading-snug">
            Listed in Public directory; anyone can join.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onChange('private')}
          className={`p-3 rounded-lg border text-left transition-colors ${
            value === 'private'
              ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10 text-slate-900 dark:text-slate-100'
              : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Lock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Private</span>
          </div>
          <p className="mt-1 text-[11px] opacity-80 leading-snug">
            Hidden; requires room code or QR invite.
          </p>
        </button>
      </div>
    </div>
  );
}

export function CreateRoomModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (name: string, description: string, visibility: RoomVisibility) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<RoomVisibility>('public');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter a room name.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onCreate(name, description, visibility);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create room.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title="Create chat room"
      description="Choose whether this room is open in the Public directory or Private by invite."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <VisibilitySelector value={visibility} onChange={setVisibility} />

        <div className="space-y-1.5">
          <label
            htmlFor="room-name"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Room name
          </label>
          <input
            id="room-name"
            type="text"
            autoFocus
            maxLength={BLUEPRINT_LIMITS.roomNameMax}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., General Lounge, Design Sync, Phone Handoff"
            className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="room-desc"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Topic (optional)
          </label>
          <input
            id="room-desc"
            type="text"
            maxLength={BLUEPRINT_LIMITS.roomDescriptionMax}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is this room for?"
            className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
          />
        </div>

        {error && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            {submitting ? 'Creating...' : 'Create Room'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function JoinByCodeModal({
  onClose,
  onJoin,
}: {
  onClose: () => void;
  onJoin: (code: string) => Promise<void>;
}) {
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeJoinCode(code);
    if (clean.length < 6) {
      setError('Enter a 6-character room code.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onJoin(clean);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join room.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title="Join with room code"
      description="Enter the 6-character code for any public or private room."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="join-code-input"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Room code
          </label>
          <input
            id="join-code-input"
            type="text"
            autoFocus
            maxLength={12}
            value={code}
            onChange={(e) => setCode(normalizeJoinCode(e.target.value))}
            placeholder="e.g., K7M9P2"
            className="w-full px-3.5 py-2.5 text-base font-mono tracking-widest uppercase bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
          />
        </div>

        {error && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            {submitting ? 'Joining...' : 'Join Room'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function ShareRoomModal({
  room,
  onClose,
}: {
  room: Room;
  onClose: () => void;
}) {
  const [copiedType, setCopiedType] = useState<'link' | 'code' | null>(null);
  const isPrivate = (room.visibility ?? 'private') === 'private';
  const shareUrl = isPrivate
    ? `${window.location.origin}/?code=${encodeURIComponent(room.joinCode)}`
    : `${window.location.origin}/?room=${encodeURIComponent(room.id)}`;

  const handleCopy = async (text: string, type: 'link' | 'code') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <ModalShell
      title="Connect another device"
      description={`Scan with a phone camera or open the invite link to join "${room.name}" (${
        isPrivate ? 'Private room' : 'Public room'
      }).`}
      onClose={onClose}
    >
      <div className="space-y-5">
        <div className="flex flex-col items-center justify-center p-5 bg-white rounded-xl border border-slate-200">
          <QRCodeSVG value={shareUrl} size={176} level="M" includeMargin />
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="min-w-0">
              <p className="text-xs text-slate-500 dark:text-slate-400">Room code</p>
              <p className="font-mono text-lg font-semibold tracking-wider text-slate-900 dark:text-slate-100 tabular-nums">
                {room.joinCode}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(room.joinCode, 'code')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {copiedType === 'code' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Code
                </>
              )}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isPrivate ? 'Private invite link' : 'Direct room link'}
              </p>
              <p className="text-xs font-mono text-slate-700 dark:text-slate-300 truncate">
                {shareUrl}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(shareUrl, 'link')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {copiedType === 'link' ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Copied
                </>
              ) : (
                <>
                  <QrCode className="w-3.5 h-3.5" />
                  Copy Link
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}

export function DeviceNameModal({
  currentLabel,
  onClose,
  onSave,
}: {
  currentLabel: string;
  onClose: () => void;
  onSave: (label: string) => void;
}) {
  const [label, setLabel] = useState(currentLabel);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    onSave(label);
    onClose();
  };

  return (
    <ModalShell
      title="Name this device"
      description="Identify this browser or device when chatting across multiple screens."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="device-label-input"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Device label
          </label>
          <input
            id="device-label-input"
            type="text"
            autoFocus
            maxLength={BLUEPRINT_LIMITS.deviceLabelMax}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g., Work Laptop, Pixel 9, Studio iPad"
            className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
          />
        </div>
        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
          >
            Save Label
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function EditRoomModal({
  room,
  onClose,
  onSave,
}: {
  room: Room;
  onClose: () => void;
  onSave: (name: string, description: string, visibility: RoomVisibility) => Promise<void>;
}) {
  const [name, setName] = useState(room.name);
  const [description, setDescription] = useState(room.description);
  const [visibility, setVisibility] = useState<RoomVisibility>(room.visibility ?? 'public');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Room name cannot be empty.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await onSave(name, description, visibility);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save room details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title="Edit room details" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <VisibilitySelector value={visibility} onChange={setVisibility} />

        <div className="space-y-1.5">
          <label
            htmlFor="edit-room-name"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Room name
          </label>
          <input
            id="edit-room-name"
            type="text"
            autoFocus
            maxLength={BLUEPRINT_LIMITS.roomNameMax}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
          />
        </div>
        <div className="space-y-1.5">
          <label
            htmlFor="edit-room-desc"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Topic
          </label>
          <input
            id="edit-room-desc"
            type="text"
            maxLength={BLUEPRINT_LIMITS.roomDescriptionMax}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
          />
        </div>
        {error && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        <div className="flex items-center justify-end gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
