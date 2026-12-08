/**
 * BOOKING WARS — Permanent Secret Card Unlock Persistence Service
 *
 * Isolated key: `booking_wars_secret_cards_v1`
 * Guarantees:
 * - Survives reloads, new Story Mode campaigns, and Story campaign resets.
 * - Strictly separate from Story Mode 8-card reward pools, Story reveal state,
 *   saved decks, and IndexedDB archive stores.
 * - Idempotent unlocks with reactive listener notification + reveal queue events.
 */

import { SECRET_CARD_IDS, SecretCardId, isSecretCardId } from './secretCards';

export const SECRET_CARDS_STORAGE_KEY = 'booking_wars_secret_cards_v1' as const;
export const SECRET_CARDS_PROBE_KEY = '__bw_secret_probe__' as const;
export const SECRET_CARDS_SCHEMA_VERSION = 1 as const;

export interface SecretKeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class MemorySecretStore implements SecretKeyValueStore {
  private map = new Map<string, string>();
  public getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  public setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  public removeItem(key: string): void {
    this.map.delete(key);
  }
}

export interface SecretCardUnlockPayloadV1 {
  version: typeof SECRET_CARDS_SCHEMA_VERSION;
  unlockedCardIds: SecretCardId[];
  unlockedAtById: Record<string, string>;
  updatedAt: string;
}

export interface SecretUnlockMutationResult {
  cardId: SecretCardId;
  newlyUnlocked: boolean;
  alreadyUnlocked: boolean;
  persisted: boolean;
  error?: string;
}

function probeSecretStorage(
  storage?: SecretKeyValueStore | null
): { store: SecretKeyValueStore; isPersistent: boolean } {
  if (!storage) {
    return { store: new MemorySecretStore(), isPersistent: false };
  }
  let wrote = false;
  let removed = true;
  try {
    storage.setItem(SECRET_CARDS_PROBE_KEY, '1');
    wrote = true;
  } catch {
    wrote = false;
  } finally {
    if (wrote) {
      try {
        storage.removeItem(SECRET_CARDS_PROBE_KEY);
      } catch {
        removed = false;
      }
    }
  }
  if (!wrote || !removed) {
    return { store: new MemorySecretStore(), isPersistent: false };
  }
  return { store: storage, isPersistent: true };
}

function createDefaultStore(): { store: SecretKeyValueStore; isPersistent: boolean } {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return probeSecretStorage(window.localStorage);
    }
  } catch {
    // Restricted storage environment
  }
  return { store: new MemorySecretStore(), isPersistent: false };
}

function createEmptyPayload(nowIso: string): SecretCardUnlockPayloadV1 {
  return {
    version: SECRET_CARDS_SCHEMA_VERSION,
    unlockedCardIds: [],
    unlockedAtById: {},
    updatedAt: nowIso,
  };
}

function sanitizePayload(raw: unknown, nowIso: string): SecretCardUnlockPayloadV1 {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createEmptyPayload(nowIso);
  }
  const rec = raw as Record<string, unknown>;
  const seen = new Set<SecretCardId>();
  const unlockedCardIds: SecretCardId[] = [];
  if (Array.isArray(rec.unlockedCardIds)) {
    for (const item of rec.unlockedCardIds) {
      if (isSecretCardId(item) && !seen.has(item)) {
        seen.add(item);
        unlockedCardIds.push(item);
      }
    }
  }
  const unlockedAtById: Record<string, string> = {};
  if (rec.unlockedAtById && typeof rec.unlockedAtById === 'object' && !Array.isArray(rec.unlockedAtById)) {
    for (const [k, v] of Object.entries(rec.unlockedAtById as Record<string, unknown>)) {
      if (SECRET_CARD_IDS.has(k) && typeof v === 'string' && v.length > 0 && seen.has(k as SecretCardId)) {
        unlockedAtById[k] = v;
      }
    }
  }
  return {
    version: SECRET_CARDS_SCHEMA_VERSION,
    unlockedCardIds,
    unlockedAtById,
    updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : nowIso,
  };
}

export class SecretCardUnlockService {
  private store: SecretKeyValueStore;
  private isPersistent: boolean;
  private nowFn: () => string;
  private listeners: Array<() => void> = [];

  constructor(options?: {
    store?: SecretKeyValueStore;
    isPersistent?: boolean;
    nowFn?: () => string;
  }) {
    if (options?.store) {
      this.store = options.store;
      this.isPersistent = options.isPersistent ?? true;
    } else {
      const detected = createDefaultStore();
      this.store = detected.store;
      this.isPersistent = detected.isPersistent;
    }
    this.nowFn = options?.nowFn ?? (() => new Date().toISOString());
  }

  public isPersistentStore(): boolean {
    return this.isPersistent;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notifyListeners(): void {
    for (const listener of [...this.listeners]) {
      try {
        listener();
      } catch {
        // Ignore subscriber error
      }
    }
    try {
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('bw-secret-cards-updated'));
      }
    } catch {
      // Ignore environments without CustomEvent/window
    }
  }

  public load(): SecretCardUnlockPayloadV1 {
    const nowIso = this.nowFn();
    try {
      const raw = this.store.getItem(SECRET_CARDS_STORAGE_KEY);
      if (!raw) return createEmptyPayload(nowIso);
      const parsed = JSON.parse(raw);
      return sanitizePayload(parsed, nowIso);
    } catch {
      return createEmptyPayload(nowIso);
    }
  }

  public getUnlockedCardIds(): SecretCardId[] {
    return [...this.load().unlockedCardIds];
  }

  public isUnlocked(cardId: string): boolean {
    if (!isSecretCardId(cardId)) return false;
    return this.load().unlockedCardIds.includes(cardId);
  }

  public unlockSecretCard(cardId: SecretCardId): SecretUnlockMutationResult {
    const payload = this.load();
    if (payload.unlockedCardIds.includes(cardId)) {
      return {
        cardId,
        newlyUnlocked: false,
        alreadyUnlocked: true,
        persisted: this.isPersistent,
      };
    }

    const nowIso = this.nowFn();
    payload.unlockedCardIds.push(cardId);
    payload.unlockedAtById[cardId] = nowIso;
    payload.updatedAt = nowIso;

    try {
      this.store.setItem(SECRET_CARDS_STORAGE_KEY, JSON.stringify(payload));
      this.notifyListeners();
      return {
        cardId,
        newlyUnlocked: true,
        alreadyUnlocked: false,
        persisted: this.isPersistent,
      };
    } catch (err) {
      return {
        cardId,
        newlyUnlocked: false,
        alreadyUnlocked: false,
        persisted: false,
        error: err instanceof Error ? err.message : 'Failed to persist secret unlock.',
      };
    }
  }
}

export const secretCardUnlockService = new SecretCardUnlockService();

type SecretRevealListener = (cardId: SecretCardId) => void;
const revealListeners = new Set<SecretRevealListener>();

export function subscribeSecretCardReveal(listener: SecretRevealListener): () => void {
  revealListeners.add(listener);
  return () => {
    revealListeners.delete(listener);
  };
}

export function emitSecretCardReveal(cardId: SecretCardId): void {
  for (const listener of [...revealListeners]) {
    try {
      listener(cardId);
    } catch {
      // Ignore listener errors
    }
  }
}
