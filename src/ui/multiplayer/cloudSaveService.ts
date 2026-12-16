/**
 * BOOKING WARS — Client Cloud Save Snapshot & Conflict Resolution Service
 *
 * Reads and restores existing client localStorage persistence keys without
 * renaming, deleting, or modifying IndexedDB (`BookingWarsArchiveDB`) stores.
 */

import type { CloudSaveEnvelope } from '../../../worker/src/protocol';
import { STARTER_DECK_ID, createDefaultStarterDeck } from '../archive/savedDeckService';
import { accountClient } from './accountClient';

export const CLOUD_SAVE_LOCAL_KEYS = {
  storyProgress: 'booking_wars_story_progress_v1',
  savedDecks: 'booking_wars_saved_decks_v1',
  secretCards: 'booking_wars_secret_cards_v1',
  settings: 'booking_wars_client_settings_v1',
  openingIntroSeen: 'booking_wars_opening_intro_seen_v1',
  selectedMpDeckId: 'booking_wars_mp_selected_deck_v1',
} as const;

export interface SaveSummary {
  storyEncountersCompleted: number;
  deckCount: number;
  secretCardCount: number;
  hasProgress: boolean;
}

export type SaveConflictDecision =
  | 'AUTO_UPLOAD_LOCAL'
  | 'AUTO_APPLY_CLOUD'
  | 'PROMPT_USER'
  | 'NOOP';

const CLOUD_SYNC_DEBOUNCE_MS = 2_000;
let cloudSyncTimer: ReturnType<typeof setTimeout> | null = null;

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Restricted storage environment or SSR
  }
  return null;
}

function safeGetItem(storage: Storage | null, key: string): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(storage: Storage | null, key: string, value: string): void {
  if (!storage) return;
  try {
    storage.setItem(key, value);
  } catch {
    // Ignore storage quota or restriction errors
  }
}

function safeRemoveItem(storage: Storage | null, key: string): void {
  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // Ignore storage restriction errors
  }
}

function safeJsonParse(raw: string | null | undefined): Record<string, unknown> | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Ignore malformed JSON
  }
  return null;
}

function isUnmodifiedStarterDeckOnly(decks: unknown[]): boolean {
  if (decks.length !== 1) return false;
  const first = decks[0];
  if (!first || typeof first !== 'object' || Array.isArray(first)) return false;
  const rec = first as Record<string, unknown>;
  if (rec.id !== STARTER_DECK_ID) return false;

  const starter = createDefaultStarterDeck();
  if (typeof rec.name === 'string' && rec.name.trim() !== starter.name) {
    return false;
  }
  if (!Array.isArray(rec.cards)) return false;

  const normalizeCards = (cards: unknown[]): string => {
    const entries: Array<[string, number]> = [];
    for (const c of cards) {
      if (!c || typeof c !== 'object') continue;
      const cardRec = c as Record<string, unknown>;
      if (typeof cardRec.cardId !== 'string') continue;
      const qty = Math.floor(Number(cardRec.quantity) || 0);
      if (qty > 0) entries.push([cardRec.cardId, qty]);
    }
    entries.sort((a, b) => a[0].localeCompare(b[0]));
    return JSON.stringify(entries);
  };

  return normalizeCards(rec.cards) === normalizeCards(starter.cards);
}

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeValue(item));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = canonicalizeValue((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

function normalizeJsonField(
  raw: string | null | undefined,
  stripRootKeys: readonly string[] = []
): string {
  if (raw === null || raw === undefined) return '';
  const parsed = safeJsonParse(raw);
  if (!parsed) return raw;
  const clone: Record<string, unknown> = { ...parsed };
  for (const key of stripRootKeys) {
    delete clone[key];
  }
  return JSON.stringify(canonicalizeValue(clone));
}

function normalizeStoryField(raw: string | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  const parsed = safeJsonParse(raw);
  if (!parsed) return raw;
  const clone: Record<string, unknown> = { ...parsed };
  delete clone.savedAt;
  if (clone.campaigns && typeof clone.campaigns === 'object' && !Array.isArray(clone.campaigns)) {
    const nextCampaigns: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(clone.campaigns as Record<string, unknown>)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        const camp = { ...(v as Record<string, unknown>) };
        delete camp.updatedAt;
        nextCampaigns[k] = camp;
      } else {
        nextCampaigns[k] = v;
      }
    }
    clone.campaigns = nextCampaigns;
  }
  return JSON.stringify(canonicalizeValue(clone));
}

function normalizeDecksField(raw: string | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  const parsed = safeJsonParse(raw);
  if (!parsed) return raw;
  const clone: Record<string, unknown> = { ...parsed };
  delete clone.savedAt;
  if (Array.isArray(clone.decks)) {
    clone.decks = clone.decks.map((deck) => {
      if (deck && typeof deck === 'object' && !Array.isArray(deck)) {
        const d = { ...(deck as Record<string, unknown>) };
        delete d.createdAt;
        delete d.updatedAt;
        return d;
      }
      return deck;
    });
  }
  return JSON.stringify(canonicalizeValue(clone));
}

function areEnvelopesEquivalent(a: CloudSaveEnvelope, b: CloudSaveEnvelope): boolean {
  if (normalizeStoryField(a.storyProgressRaw) !== normalizeStoryField(b.storyProgressRaw)) {
    return false;
  }
  if (normalizeDecksField(a.savedDecksRaw) !== normalizeDecksField(b.savedDecksRaw)) {
    return false;
  }
  if (normalizeJsonField(a.secretCardsRaw, ['updatedAt']) !== normalizeJsonField(b.secretCardsRaw, ['updatedAt'])) {
    return false;
  }
  if (normalizeJsonField(a.settingsRaw) !== normalizeJsonField(b.settingsRaw)) {
    return false;
  }
  if ((a.openingIntroSeenRaw ?? null) !== (b.openingIntroSeenRaw ?? null)) {
    return false;
  }
  if ((a.selectedMpDeckId ?? null) !== (b.selectedMpDeckId ?? null)) {
    return false;
  }
  return true;
}

export function collectLocalSaveSnapshot(): CloudSaveEnvelope {
  const storage = getSafeLocalStorage();
  return {
    schemaVersion: 1,
    updatedAt: Date.now(),
    storyProgressRaw: safeGetItem(storage, CLOUD_SAVE_LOCAL_KEYS.storyProgress),
    savedDecksRaw: safeGetItem(storage, CLOUD_SAVE_LOCAL_KEYS.savedDecks),
    secretCardsRaw: safeGetItem(storage, CLOUD_SAVE_LOCAL_KEYS.secretCards),
    settingsRaw: safeGetItem(storage, CLOUD_SAVE_LOCAL_KEYS.settings),
    openingIntroSeenRaw: safeGetItem(storage, CLOUD_SAVE_LOCAL_KEYS.openingIntroSeen),
    selectedMpDeckId: safeGetItem(storage, CLOUD_SAVE_LOCAL_KEYS.selectedMpDeckId),
  };
}

export function summarizeSaveSnapshot(envelope: CloudSaveEnvelope | null | undefined): SaveSummary {
  if (!envelope) {
    return {
      storyEncountersCompleted: 0,
      deckCount: 0,
      secretCardCount: 0,
      hasProgress: false,
    };
  }

  let storyEncountersCompleted = 0;
  let hasStoryProgress = false;
  const storyObj = safeJsonParse(envelope.storyProgressRaw);
  if (storyObj && storyObj.campaigns && typeof storyObj.campaigns === 'object' && !Array.isArray(storyObj.campaigns)) {
    for (const camp of Object.values(storyObj.campaigns as Record<string, unknown>)) {
      if (!camp || typeof camp !== 'object' || Array.isArray(camp)) continue;
      const c = camp as Record<string, unknown>;
      const completedEncounters = Array.isArray(c.completedEncounterIds) ? c.completedEncounterIds.length : 0;
      const completedStages = Array.isArray(c.completedStageIds) ? c.completedStageIds.length : 0;
      const unlockedCards = Array.isArray(c.unlockedCardIds) ? c.unlockedCardIds.length : 0;
      const hasEncounterStats =
        Boolean(c.encounterStats) &&
        typeof c.encounterStats === 'object' &&
        !Array.isArray(c.encounterStats) &&
        Object.keys(c.encounterStats as Record<string, unknown>).length > 0;
      const hasFlags =
        Boolean(c.flags) &&
        typeof c.flags === 'object' &&
        !Array.isArray(c.flags) &&
        Object.keys(c.flags as Record<string, unknown>).length > 0;

      storyEncountersCompleted += completedEncounters;
      if (
        completedEncounters > 0 ||
        completedStages > 0 ||
        unlockedCards > 0 ||
        hasEncounterStats ||
        hasFlags ||
        Boolean(c.playerName) ||
        Boolean(c.storyCampaignDeck)
      ) {
        hasStoryProgress = true;
      }
    }
  }

  let deckCount = 0;
  let hasDeckProgress = false;
  const decksObj = safeJsonParse(envelope.savedDecksRaw);
  if (decksObj && Array.isArray(decksObj.decks)) {
    deckCount = decksObj.decks.length;
    if (deckCount > 0 && !isUnmodifiedStarterDeckOnly(decksObj.decks)) {
      hasDeckProgress = true;
    }
  }

  let secretCardCount = 0;
  let hasSecretProgress = false;
  const secretsObj = safeJsonParse(envelope.secretCardsRaw);
  if (secretsObj && Array.isArray(secretsObj.unlockedCardIds)) {
    secretCardCount = secretsObj.unlockedCardIds.length;
    hasSecretProgress = secretCardCount > 0;
  }

  return {
    storyEncountersCompleted,
    deckCount,
    secretCardCount,
    hasProgress: hasStoryProgress || hasDeckProgress || hasSecretProgress,
  };
}

export function detectSaveConflict(
  local: CloudSaveEnvelope,
  cloud: CloudSaveEnvelope | null | undefined
): SaveConflictDecision {
  const localSummary = summarizeSaveSnapshot(local);
  const cloudSummary = summarizeSaveSnapshot(cloud);

  if (!cloud || !cloudSummary.hasProgress) {
    return localSummary.hasProgress ? 'AUTO_UPLOAD_LOCAL' : 'NOOP';
  }

  if (!localSummary.hasProgress) {
    return 'AUTO_APPLY_CLOUD';
  }

  if (areEnvelopesEquivalent(local, cloud)) {
    return 'NOOP';
  }

  return 'PROMPT_USER';
}

export function cancelScheduledCloudSync(): void {
  if (cloudSyncTimer) {
    clearTimeout(cloudSyncTimer);
    cloudSyncTimer = null;
  }
}

export function applyCloudSaveSnapshot(envelope: CloudSaveEnvelope): void {
  cancelScheduledCloudSync();
  const storage = getSafeLocalStorage();
  if (!storage || !envelope) return;

  const syncableKeys: Array<[string, string | null | undefined]> = [
    [CLOUD_SAVE_LOCAL_KEYS.storyProgress, envelope.storyProgressRaw],
    [CLOUD_SAVE_LOCAL_KEYS.savedDecks, envelope.savedDecksRaw],
    [CLOUD_SAVE_LOCAL_KEYS.secretCards, envelope.secretCardsRaw],
    [CLOUD_SAVE_LOCAL_KEYS.settings, envelope.settingsRaw],
    [CLOUD_SAVE_LOCAL_KEYS.selectedMpDeckId, envelope.selectedMpDeckId],
  ];

  for (const [key, value] of syncableKeys) {
    if (typeof value === 'string') {
      safeSetItem(storage, key, value);
    } else if (value === null) {
      safeRemoveItem(storage, key);
    }
  }

  if (typeof envelope.openingIntroSeenRaw === 'string') {
    safeSetItem(storage, CLOUD_SAVE_LOCAL_KEYS.openingIntroSeen, envelope.openingIntroSeenRaw);
  }
}

export function scheduleCloudSync(_reason?: string): void {
  cancelScheduledCloudSync();
  cloudSyncTimer = setTimeout(() => {
    cloudSyncTimer = null;
    if (accountClient.getSnapshot().status === 'SIGNED_IN') {
      void accountClient.uploadCloudSave(collectLocalSaveSnapshot());
    }
  }, CLOUD_SYNC_DEBOUNCE_MS);
}

export async function flushCloudSyncNow(): Promise<boolean> {
  cancelScheduledCloudSync();
  if (accountClient.getSnapshot().status !== 'SIGNED_IN') {
    return false;
  }
  return accountClient.uploadCloudSave(collectLocalSaveSnapshot());
}
