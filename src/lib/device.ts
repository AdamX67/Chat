import { generateRandomId, isValidShortId, sanitizeDeviceLabel } from './validation';

const DEVICE_ID_KEY = 'relay_device_id';
const DEVICE_LABEL_KEY = 'relay_device_label';

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent;

  let os = 'Desktop';
  if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'Mac';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  return sanitizeDeviceLabel(`${os} · ${browser}`);
}

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && isValidShortId(existing)) {
      return existing;
    }
    const created = generateRandomId('dev', 12);
    localStorage.setItem(DEVICE_ID_KEY, created);
    return created;
  } catch {
    return generateRandomId('dev', 12);
  }
}

export function getSavedDeviceLabel(): string {
  try {
    const saved = localStorage.getItem(DEVICE_LABEL_KEY);
    if (saved && saved.trim().length > 0) {
      return sanitizeDeviceLabel(saved);
    }
  } catch {
    // ignore storage errors
  }
  return detectDeviceLabel();
}

export function saveDeviceLabel(label: string): string {
  const sanitized = sanitizeDeviceLabel(label);
  try {
    localStorage.setItem(DEVICE_LABEL_KEY, sanitized);
  } catch {
    // ignore storage errors
  }
  return sanitized;
}
