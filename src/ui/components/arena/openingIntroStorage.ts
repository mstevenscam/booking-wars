/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * First-Launch Cinematic Opening Title Preference Storage
 *
 * Uses a single dedicated, non-sensitive localStorage flag with a safe
 * in-memory fallback so storage failures never crash or replay endlessly.
 */

export const OPENING_INTRO_STORAGE_KEY = 'booking_wars_opening_intro_seen_v1';

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
}

let memorySeenFallback = false;

function resolveStorage(explicitStorage?: StorageLike | null): StorageLike | null {
  if (explicitStorage !== undefined) {
    return explicitStorage;
  }
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Storage access denied (private browsing, sandboxed iframe, etc.)
  }
  return null;
}

export function hasSeenOpeningIntro(storage?: StorageLike | null): boolean {
  if (storage === undefined && memorySeenFallback) {
    return true;
  }
  const target = resolveStorage(storage);
  if (!target) {
    return storage === undefined ? memorySeenFallback : false;
  }
  try {
    return target.getItem(OPENING_INTRO_STORAGE_KEY) === '1';
  } catch {
    return storage === undefined ? memorySeenFallback : false;
  }
}

export function markOpeningIntroSeen(storage?: StorageLike | null): void {
  if (storage === undefined) {
    memorySeenFallback = true;
  }
  const target = resolveStorage(storage);
  if (!target) return;
  try {
    target.setItem(OPENING_INTRO_STORAGE_KEY, '1');
  } catch {
    // Graceful no-op when storage quota is full or disabled
  }
}

export function resetOpeningIntroSeen(storage?: StorageLike | null): void {
  if (storage === undefined) {
    memorySeenFallback = false;
  }
  const target = resolveStorage(storage);
  if (!target) return;
  try {
    if (typeof target.removeItem === 'function') {
      target.removeItem(OPENING_INTRO_STORAGE_KEY);
    } else {
      target.setItem(OPENING_INTRO_STORAGE_KEY, '0');
    }
  } catch {
    // Ignore storage removal failures gracefully
  }
}

export function shouldAutoPlayOpeningIntro(params?: {
  isDevAuditionMode?: boolean;
  storage?: StorageLike | null;
}): boolean {
  if (params?.isDevAuditionMode) {
    return false;
  }
  return !hasSeenOpeningIntro(params?.storage);
}
