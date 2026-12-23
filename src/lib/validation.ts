export const BLUEPRINT_LIMITS = {
  uidMaxLength: 128,
  shortIdMaxLength: 64,
  displayNameMin: 1,
  displayNameMax: 80,
  photoURLMax: 500,
  roomNameMin: 1,
  roomNameMax: 60,
  roomDescriptionMax: 200,
  joinCodeMin: 6,
  joinCodeMax: 12,
  deviceLabelMin: 1,
  deviceLabelMax: 60,
  messageTextMin: 1,
  messageTextMax: 2000,
  replyToAuthorMax: 80,
  replyToExcerptMax: 120,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const OPTIONAL_ID_PATTERN = /^[a-zA-Z0-9_\-]*$/;
export const JOIN_CODE_PATTERN = /^[A-Z0-9]+$/;

export function sanitizeString(value: string | null | undefined, maxLength: number): string {
  return (value ?? '').trim().slice(0, maxLength);
}

export function sanitizeDisplayName(value: string | null | undefined): string {
  const cleaned = sanitizeString(value, BLUEPRINT_LIMITS.displayNameMax);
  return cleaned.length >= 1 ? cleaned : 'Relay User';
}

export function sanitizePhotoURL(value: string | null | undefined): string {
  return (value ?? '').trim().slice(0, BLUEPRINT_LIMITS.photoURLMax);
}

export function sanitizeDeviceLabel(value: string | null | undefined): string {
  const cleaned = sanitizeString(value, BLUEPRINT_LIMITS.deviceLabelMax);
  return cleaned.length >= 1 ? cleaned : 'Web Browser';
}

export function normalizeJoinCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, BLUEPRINT_LIMITS.joinCodeMax);
}

export function isValidJoinCodeInput(code: string): boolean {
  return (
    code.length >= BLUEPRINT_LIMITS.joinCodeMin &&
    code.length <= BLUEPRINT_LIMITS.joinCodeMax &&
    JOIN_CODE_PATTERN.test(code)
  );
}

export function isValidShortId(id: string): boolean {
  return id.length >= 1 && id.length <= BLUEPRINT_LIMITS.shortIdMaxLength && ID_PATTERN.test(id);
}

export function generateRandomId(prefix: string, length = 10): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = `${prefix}_`;
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export function generateJoinCode(length = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}
