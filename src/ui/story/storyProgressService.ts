/**
 * BOOKING WARS — Isolated Story Mode Progress Persistence Service (Stage 1.1 Hardened)
 *
 * Strictly isolated storage keys:
 * - Primary:  booking_wars_story_progress_v1
 * - Recovery: booking_wars_story_progress_recovery_v1
 *
 * Documented Progress Semantics:
 * 1. Recovery Retention Policy (FIFO, Bounded):
 *    Up to `STORY_PROGRESS_MAX_RECOVERY_ENTRIES` (5) snapshots are retained in
 *    `booking_wars_story_progress_recovery_v1`. When the limit is exceeded, the
 *    oldest entry is evicted (`.slice(-5)`). If existing recovery data is itself
 *    malformed JSON or non-array data, that raw malformed recovery payload is
 *    preserved as an evidence entry before the repaired recovery array is saved.
 * 2. Flag Overwrite Semantics:
 *    `recordEncounterVictory` and `recordEncounterDefeat` merge `params.setFlags`
 *    via `Object.assign(record.flags, params.setFlags)`. Supplying an existing
 *    flag key intentionally overwrites its prior value while preserving other keys.
 * 3. Explicit Reset Semantics:
 *    `resetCampaignProgress(campaignId)` removes only that campaign's record
 *    and clears `activeCampaignId` if it matches, leaving other campaigns intact.
 *
 * Guarantees zero interaction with booking_wars_saved_decks_v1,
 * booking_wars_client_settings_v1, or IndexedDB (BookingWarsArchiveDB).
 */

export const STORY_PROGRESS_STORAGE_KEY = 'booking_wars_story_progress_v1' as const;
export const STORY_PROGRESS_RECOVERY_KEY = 'booking_wars_story_progress_recovery_v1' as const;
export const STORY_STORAGE_PROBE_KEY = '__bw_story_probe__' as const;
export const STORY_PROGRESS_SCHEMA_VERSION = 1 as const;
export const STORY_RANDOM_PROGRESSION_VERSION = 1 as const;
export const STORY_REWARD_CARDS_PER_VICTORY = 8 as const;
export const STORY_PROGRESS_MAX_RECOVERY_ENTRIES = 5 as const;
export const STORY_PLAYER_NAME_MAX_LENGTH = 32 as const;

export function normalizeStoryPlayerName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const collapsed = raw.trim().replace(/\s+/g, ' ');
  if (collapsed.length === 0 || collapsed.length > STORY_PLAYER_NAME_MAX_LENGTH) {
    return null;
  }
  return collapsed;
}

export interface StoryKeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class MemoryStoryStore implements StoryKeyValueStore {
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

export interface EncounterProgressStats {
  attempts: number;
  wins: number;
  bestTurnCount?: number;
  lastPlayedAt: string;
}

export interface StoryCustomDeckRecord {
  name: string;
  cards: Array<{ cardId: string; quantity: number }>;
  updatedAt: string;
}

export interface StoryRandomProgressionState {
  unlockSystemVersion: typeof STORY_RANDOM_PROGRESSION_VERSION;
  rewardBatchSize?: number;
  seed: number;
  startingDeck: StoryCustomDeckRecord;
  initialUnlockedCardIds: string[];
  eligibleCardIds: string[];
  encounterRewardBatches: Record<string, string[]>;
  claimedRewardEncounterIds: string[];
  collectionCompleted: boolean;
  initializedAt: string;
}

export interface CampaignProgressRecord {
  campaignId: string;
  lastPlayedContentVersion: string;
  startedAt: string;
  updatedAt: string;
  playerName?: string | null;
  playerNameLockedAt?: string | null;
  completedStageIds: string[];
  completedEncounterIds: string[];
  unlockedRewardIds: string[];
  unlockedCardIds?: string[];
  revealedCardIds?: string[];
  storyCampaignDeck?: StoryCustomDeckRecord | null;
  randomProgression?: StoryRandomProgressionState | null;
  flags: Record<string, string | boolean | number>;
  encounterStats: Record<string, EncounterProgressStats>;
  preferredPlayerDeckId?: string | null;
}

export interface StoryProgressPayloadV1 {
  version: typeof STORY_PROGRESS_SCHEMA_VERSION;
  savedAt: string;
  activeCampaignId: string | null;
  campaigns: Record<string, CampaignProgressRecord>;
}

export interface StoryRecoveryEntry {
  recoveredAt: string;
  reason: string;
  rawPayload: string;
}

export interface StorySaveResult {
  success: boolean;
  isPersistent: boolean;
  recoveredFromCorruption?: boolean;
  recoveryPreserved?: boolean;
  error?: string;
}

export interface StoryCampaignProfileInitResult extends StorySaveResult {
  playerName: string | null;
  playerNameLockedAt: string | null;
  alreadyLocked?: boolean;
  validationError?: string;
}

export interface StoryRecoveryEvent {
  recoveredAt: string;
  reason: string;
  recoveryPreserved: boolean;
  preservedMalformedRecovery?: boolean;
  recoveryError?: string;
}

export interface StoryLoadResult {
  payload: StoryProgressPayloadV1;
  recovered: boolean;
  recoveryPreserved?: boolean;
  preservedMalformedRecovery?: boolean;
  recoveryError?: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function sanitizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item.length > 0 && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function isValidFlagsRecord(value: unknown): value is Record<string, string | boolean | number> {
  if (!isPlainObject(value)) return false;
  return Object.values(value).every(
    (entry) =>
      typeof entry === 'string' ||
      typeof entry === 'boolean' ||
      (typeof entry === 'number' && Number.isFinite(entry))
  );
}

function sanitizeFlagsRecord(value: unknown): Record<string, string | boolean | number> {
  if (!isPlainObject(value)) return {};
  const out: Record<string, string | boolean | number> = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) {
      out[k] = v;
    }
  }
  return out;
}

function isValidEncounterStatsEntry(value: unknown): value is EncounterProgressStats {
  if (!isPlainObject(value)) return false;
  if (typeof value.attempts !== 'number' || !Number.isFinite(value.attempts) || value.attempts < 0) return false;
  if (typeof value.wins !== 'number' || !Number.isFinite(value.wins) || value.wins < 0) return false;
  if (
    value.bestTurnCount !== undefined &&
    (typeof value.bestTurnCount !== 'number' || !Number.isFinite(value.bestTurnCount) || value.bestTurnCount < 0)
  ) {
    return false;
  }
  if (typeof value.lastPlayedAt !== 'string') return false;
  return true;
}

function sanitizeEncounterStats(value: unknown, nowIso: string): Record<string, EncounterProgressStats> {
  if (!isPlainObject(value)) return {};
  const out: Record<string, EncounterProgressStats> = {};
  for (const [encId, rawStats] of Object.entries(value)) {
    if (!isPlainObject(rawStats)) continue;
    const attempts =
      typeof rawStats.attempts === 'number' && Number.isFinite(rawStats.attempts) && rawStats.attempts >= 0
        ? Math.floor(rawStats.attempts)
        : 0;
    const wins =
      typeof rawStats.wins === 'number' && Number.isFinite(rawStats.wins) && rawStats.wins >= 0
        ? Math.floor(rawStats.wins)
        : 0;
    const bestTurnCount =
      typeof rawStats.bestTurnCount === 'number' &&
      Number.isFinite(rawStats.bestTurnCount) &&
      rawStats.bestTurnCount >= 0
        ? rawStats.bestTurnCount
        : undefined;
    const lastPlayedAt = typeof rawStats.lastPlayedAt === 'string' ? rawStats.lastPlayedAt : nowIso;
    out[encId] = { attempts, wins, bestTurnCount, lastPlayedAt };
  }
  return out;
}

function sanitizeStoryCustomDeckRecord(
  raw: unknown,
  fallbackName: string,
  nowIso: string
): StoryCustomDeckRecord | null {
  if (!isPlainObject(raw) || !Array.isArray(raw.cards)) return null;
  const validCards: Array<{ cardId: string; quantity: number }> = [];
  for (const c of raw.cards) {
    if (isPlainObject(c) && typeof c.cardId === 'string' && c.cardId.trim().length > 0) {
      const qty = Math.max(1, Math.min(2, Math.floor(Number(c.quantity) || 1)));
      validCards.push({ cardId: c.cardId.trim(), quantity: qty });
    }
  }
  if (validCards.length === 0) return null;
  return {
    name:
      typeof raw.name === 'string' && raw.name.trim().length > 0
        ? raw.name.trim()
        : fallbackName,
    cards: validCards,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : nowIso,
  };
}

function isValidStoryCustomDeckShape(value: unknown): boolean {
  return (
    isPlainObject(value) &&
    typeof value.name === 'string' &&
    Array.isArray(value.cards) &&
    value.cards.every(
      (c) =>
        isPlainObject(c) &&
        typeof c.cardId === 'string' &&
        c.cardId.trim().length > 0 &&
        typeof c.quantity === 'number' &&
        Number.isInteger(c.quantity) &&
        c.quantity >= 1 &&
        c.quantity <= 2
    )
  );
}

function validateAndSanitizeRandomProgression(
  raw: unknown,
  nowIso: string
): { valid: boolean; value: StoryRandomProgressionState | null | undefined } {
  if (raw === undefined) return { valid: true, value: undefined };
  if (raw === null) return { valid: true, value: null };
  if (!isPlainObject(raw)) return { valid: false, value: null };

  const versionOk = raw.unlockSystemVersion === STORY_RANDOM_PROGRESSION_VERSION;
  const rewardBatchSizeOk =
    raw.rewardBatchSize === undefined ||
    (typeof raw.rewardBatchSize === 'number' &&
      Number.isInteger(raw.rewardBatchSize) &&
      raw.rewardBatchSize > 0);
  const seedOk = typeof raw.seed === 'number' && Number.isFinite(raw.seed);
  const deckOk = isValidStoryCustomDeckShape(raw.startingDeck);
  const initOk = isValidStringArray(raw.initialUnlockedCardIds);
  const eligibleOk = isValidStringArray(raw.eligibleCardIds);
  const batchesOk =
    isPlainObject(raw.encounterRewardBatches) &&
    Object.values(raw.encounterRewardBatches).every((list) => isValidStringArray(list));
  const claimedOk = isValidStringArray(raw.claimedRewardEncounterIds);
  const completedOk = typeof raw.collectionCompleted === 'boolean';
  const initAtOk = typeof raw.initializedAt === 'string';

  const valid =
    versionOk &&
    rewardBatchSizeOk &&
    seedOk &&
    deckOk &&
    initOk &&
    eligibleOk &&
    batchesOk &&
    claimedOk &&
    completedOk &&
    initAtOk;

  const sanitizedDeck = sanitizeStoryCustomDeckRecord(raw.startingDeck, 'Campaign Starting Roster', nowIso);
  if (!sanitizedDeck) {
    return { valid: false, value: null };
  }

  const sanitizedBatches: Record<string, string[]> = {};
  if (isPlainObject(raw.encounterRewardBatches)) {
    for (const [encId, list] of Object.entries(raw.encounterRewardBatches)) {
      if (encId && Array.isArray(list)) {
        sanitizedBatches[encId] = sanitizeStringArray(list);
      }
    }
  }

  const validRewardBatchSize =
    typeof raw.rewardBatchSize === 'number' &&
    Number.isInteger(raw.rewardBatchSize) &&
    raw.rewardBatchSize > 0
      ? raw.rewardBatchSize
      : undefined;

  return {
    valid,
    value: {
      unlockSystemVersion: STORY_RANDOM_PROGRESSION_VERSION,
      ...(validRewardBatchSize !== undefined ? { rewardBatchSize: validRewardBatchSize } : {}),
      seed: seedOk ? (raw.seed as number) : 0,
      startingDeck: sanitizedDeck,
      initialUnlockedCardIds: sanitizeStringArray(raw.initialUnlockedCardIds),
      eligibleCardIds: sanitizeStringArray(raw.eligibleCardIds),
      encounterRewardBatches: sanitizedBatches,
      claimedRewardEncounterIds: sanitizeStringArray(raw.claimedRewardEncounterIds),
      collectionCompleted: Boolean(raw.collectionCompleted),
      initializedAt: initAtOk ? (raw.initializedAt as string) : nowIso,
    },
  };
}

/**
 * Safely and deterministically migrates an existing pre-8-card random progression save
 * so future unclaimed encounter rewards use batches of `targetBatchSize` (default 8),
 * while preserving all starting unlocks, unlockedCardIds, revealedCardIds, completed
 * encounters, and already-claimed reward batches untouched without rerolling.
 */
export function migrateRandomProgressionToBatchSize(
  record: CampaignProgressRecord,
  targetBatchSize = STORY_REWARD_CARDS_PER_VICTORY
): boolean {
  const rp = record.randomProgression;
  if (!rp || rp.unlockSystemVersion !== STORY_RANDOM_PROGRESSION_VERSION) {
    return false;
  }

  const safeBatchSize = Math.max(1, Math.floor(targetBatchSize));
  if (rp.rewardBatchSize === safeBatchSize) {
    return false;
  }

  const claimedOrCompletedSet = new Set<string>([
    ...rp.claimedRewardEncounterIds,
    ...record.completedEncounterIds,
  ]);
  const orderedEncounterIds = Object.keys(rp.encounterRewardBatches);

  const alreadyUnlockedSet = new Set<string>([
    ...rp.initialUnlockedCardIds,
    ...(record.unlockedCardIds ?? []),
  ]);
  for (const claimedEncId of claimedOrCompletedSet) {
    for (const cid of rp.encounterRewardBatches[claimedEncId] ?? []) {
      alreadyUnlockedSet.add(cid);
    }
  }

  const unclaimedEncounterIds = orderedEncounterIds.filter(
    (encId) => !claimedOrCompletedSet.has(encId)
  );

  const futureCards: string[] = [];
  const seenFuture = new Set<string>();
  for (const encId of unclaimedEncounterIds) {
    for (const cid of rp.encounterRewardBatches[encId] ?? []) {
      if (!alreadyUnlockedSet.has(cid) && !seenFuture.has(cid)) {
        seenFuture.add(cid);
        futureCards.push(cid);
      }
    }
  }
  for (const cid of rp.eligibleCardIds) {
    if (!alreadyUnlockedSet.has(cid) && !seenFuture.has(cid)) {
      seenFuture.add(cid);
      futureCards.push(cid);
    }
  }

  const nextBatches: Record<string, string[]> = {};
  let cursor = 0;
  for (const encId of orderedEncounterIds) {
    if (claimedOrCompletedSet.has(encId)) {
      nextBatches[encId] = [...(rp.encounterRewardBatches[encId] ?? [])];
    } else {
      const chunk = futureCards.slice(cursor, cursor + safeBatchSize);
      nextBatches[encId] = chunk;
      cursor += chunk.length;
    }
  }

  rp.encounterRewardBatches = nextBatches;
  rp.rewardBatchSize = safeBatchSize;
  if (futureCards.length === 0 && rp.eligibleCardIds.every((id) => alreadyUnlockedSet.has(id))) {
    rp.collectionCompleted = true;
  }

  return true;
}

function normalizePayloadV1(
  rawPayload: StoryProgressPayloadV1,
  nowIso: string
): { payload: StoryProgressPayloadV1; hadMalformedNestedFields: boolean } {
  let hadMalformedNestedFields = false;

  if (typeof rawPayload.savedAt !== 'string') {
    hadMalformedNestedFields = true;
  }
  if (rawPayload.activeCampaignId !== null && typeof rawPayload.activeCampaignId !== 'string') {
    hadMalformedNestedFields = true;
  }

  const normalizedCampaigns: Record<string, CampaignProgressRecord> = {};

  for (const [key, rawRecord] of Object.entries(rawPayload.campaigns)) {
    if (!isPlainObject(rawRecord)) {
      hadMalformedNestedFields = true;
      continue;
    }

    const r = rawRecord as Record<string, unknown>;
    const campaignIdValid = typeof r.campaignId === 'string' && r.campaignId.length > 0;
    const versionValid = typeof r.lastPlayedContentVersion === 'string';
    const startedAtValid = typeof r.startedAt === 'string';
    const updatedAtValid = typeof r.updatedAt === 'string';
    const stagesValid = isValidStringArray(r.completedStageIds);
    const encountersValid = isValidStringArray(r.completedEncounterIds);
    const rewardsValid = isValidStringArray(r.unlockedRewardIds);
    const flagsValid = isValidFlagsRecord(r.flags);
    const statsMapValid =
      isPlainObject(r.encounterStats) &&
      Object.values(r.encounterStats).every((entry) => isValidEncounterStatsEntry(entry));
    const prefDeckValid =
      r.preferredPlayerDeckId === undefined ||
      r.preferredPlayerDeckId === null ||
      typeof r.preferredPlayerDeckId === 'string';
    const normalizedPlayerName =
      r.playerName === undefined || r.playerName === null
        ? r.playerName
        : normalizeStoryPlayerName(r.playerName);
    const playerNameValid =
      r.playerName === undefined ||
      r.playerName === null ||
      normalizedPlayerName !== null;
    const playerNameLockedAtValid =
      r.playerNameLockedAt === undefined ||
      r.playerNameLockedAt === null ||
      (typeof r.playerNameLockedAt === 'string' && r.playerNameLockedAt.trim().length > 0);
    const unlockedCardsValid =
      r.unlockedCardIds === undefined || isValidStringArray(r.unlockedCardIds);
    const revealedCardsValid =
      r.revealedCardIds === undefined || isValidStringArray(r.revealedCardIds);
    const storyDeckValid =
      r.storyCampaignDeck === undefined ||
      r.storyCampaignDeck === null ||
      isValidStoryCustomDeckShape(r.storyCampaignDeck);
    const randomProgCheck = validateAndSanitizeRandomProgression(r.randomProgression, nowIso);

    if (
      !campaignIdValid ||
      !versionValid ||
      !startedAtValid ||
      !updatedAtValid ||
      !stagesValid ||
      !encountersValid ||
      !rewardsValid ||
      !flagsValid ||
      !statsMapValid ||
      !prefDeckValid ||
      !playerNameValid ||
      !playerNameLockedAtValid ||
      !unlockedCardsValid ||
      !revealedCardsValid ||
      !storyDeckValid ||
      !randomProgCheck.valid
    ) {
      hadMalformedNestedFields = true;
    }

    const normalizedId = campaignIdValid ? (r.campaignId as string) : key;
    if (!normalizedId) continue;

    let sanitizedStoryDeck: StoryCustomDeckRecord | null | undefined = undefined;
    if (r.storyCampaignDeck === null) {
      sanitizedStoryDeck = null;
    } else if (r.storyCampaignDeck !== undefined) {
      sanitizedStoryDeck = sanitizeStoryCustomDeckRecord(r.storyCampaignDeck, 'Campaign Roster', nowIso);
    }

    const resolvedStartedAt = startedAtValid ? (r.startedAt as string) : nowIso;
    let playerIdentityFields: {
      playerName?: string | null;
      playerNameLockedAt?: string | null;
    } = {};
    if (typeof normalizedPlayerName === 'string') {
      playerIdentityFields = {
        playerName: normalizedPlayerName,
        playerNameLockedAt:
          typeof r.playerNameLockedAt === 'string' && r.playerNameLockedAt.trim().length > 0
            ? r.playerNameLockedAt
            : resolvedStartedAt,
      };
    } else if (r.playerName === null || r.playerName !== undefined) {
      playerIdentityFields = {
        playerName: null,
        playerNameLockedAt: null,
      };
    }

    normalizedCampaigns[normalizedId] = {
      campaignId: normalizedId,
      lastPlayedContentVersion: versionValid ? (r.lastPlayedContentVersion as string) : '1.0.0',
      startedAt: resolvedStartedAt,
      updatedAt: updatedAtValid ? (r.updatedAt as string) : nowIso,
      ...playerIdentityFields,
      completedStageIds: sanitizeStringArray(r.completedStageIds),
      completedEncounterIds: sanitizeStringArray(r.completedEncounterIds),
      unlockedRewardIds: sanitizeStringArray(r.unlockedRewardIds),
      ...(r.unlockedCardIds !== undefined ? { unlockedCardIds: sanitizeStringArray(r.unlockedCardIds) } : {}),
      ...(r.revealedCardIds !== undefined ? { revealedCardIds: sanitizeStringArray(r.revealedCardIds) } : {}),
      ...(sanitizedStoryDeck !== undefined ? { storyCampaignDeck: sanitizedStoryDeck } : {}),
      ...(randomProgCheck.value !== undefined ? { randomProgression: randomProgCheck.value } : {}),
      flags: sanitizeFlagsRecord(r.flags),
      encounterStats: sanitizeEncounterStats(r.encounterStats, nowIso),
      preferredPlayerDeckId:
        typeof r.preferredPlayerDeckId === 'string' && r.preferredPlayerDeckId.trim().length > 0
          ? r.preferredPlayerDeckId
          : null,
    };
  }

  const normalizedActive =
    typeof rawPayload.activeCampaignId === 'string' && rawPayload.activeCampaignId.length > 0
      ? rawPayload.activeCampaignId
      : null;

  return {
    payload: {
      version: STORY_PROGRESS_SCHEMA_VERSION,
      savedAt: typeof rawPayload.savedAt === 'string' ? rawPayload.savedAt : nowIso,
      activeCampaignId: normalizedActive,
      campaigns: normalizedCampaigns,
    },
    hadMalformedNestedFields,
  };
}

function createEmptyPayload(nowIso: string): StoryProgressPayloadV1 {
  return {
    version: STORY_PROGRESS_SCHEMA_VERSION,
    savedAt: nowIso,
    activeCampaignId: null,
    campaigns: {},
  };
}

/**
 * Safely probes browser storage write + remove capability using `try/finally`
 * so the temporary `__bw_story_probe__` key is cleaned up even when operations
 * throw, falling back to an isolated in-memory store if either step fails.
 */
export function probeBrowserStorage(
  storage?: StoryKeyValueStore | null
): { store: StoryKeyValueStore; isPersistent: boolean; probeError?: string } {
  if (!storage) {
    return { store: new MemoryStoryStore(), isPersistent: false };
  }

  let wroteProbe = false;
  let removeFailed = false;
  let probeError: string | undefined;

  try {
    storage.setItem(STORY_STORAGE_PROBE_KEY, '1');
    wroteProbe = true;
  } catch (err) {
    probeError = err instanceof Error ? err.message : 'Storage write probe failed.';
  } finally {
    if (wroteProbe) {
      try {
        storage.removeItem(STORY_STORAGE_PROBE_KEY);
      } catch (err) {
        removeFailed = true;
        probeError = err instanceof Error ? err.message : 'Storage probe cleanup failed.';
      }
    }
  }

  if (!wroteProbe || removeFailed) {
    return { store: new MemoryStoryStore(), isPersistent: false, probeError };
  }
  return { store: storage, isPersistent: true };
}

function createBrowserStoreOrMemory(): { store: StoryKeyValueStore; isPersistent: boolean } {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return probeBrowserStorage(window.localStorage);
    }
  } catch {
    // Accessing window.localStorage getter can throw in sandboxed/private origins
  }
  return { store: new MemoryStoryStore(), isPersistent: false };
}

function isValidPayloadV1(value: unknown): value is StoryProgressPayloadV1 {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  if (v.version !== STORY_PROGRESS_SCHEMA_VERSION) return false;
  if (typeof v.campaigns !== 'object' || v.campaigns === null || Array.isArray(v.campaigns)) return false;
  return true;
}

export class StoryProgressService {
  private store: StoryKeyValueStore;
  private isPersistent: boolean;
  private nowFn: () => string;
  private pendingRecoveryEvent: StoryRecoveryEvent | null = null;
  private listeners: Array<() => void> = [];

  constructor(options: { store?: StoryKeyValueStore; isPersistent?: boolean; nowFn?: () => string } = {}) {
    if (options.store) {
      this.store = options.store;
      this.isPersistent = options.isPersistent ?? true;
    } else {
      const detected = createBrowserStoreOrMemory();
      this.store = detected.store;
      this.isPersistent = detected.isPersistent;
    }
    this.nowFn = options.nowFn ?? (() => new Date().toISOString());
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
        // Ignore subscriber callback errors
      }
    }
    try {
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('bw-story-progress-updated'));
      }
    } catch {
      // Ignore environments without CustomEvent/window
    }
  }

  public getPendingRecoveryEvent(): StoryRecoveryEvent | null {
    return this.pendingRecoveryEvent ? { ...this.pendingRecoveryEvent } : null;
  }

  public consumePendingRecoveryEvent(): StoryRecoveryEvent | null {
    const evt = this.getPendingRecoveryEvent();
    this.pendingRecoveryEvent = null;
    return evt;
  }

  private recordRecoveryEvent(
    reason: string,
    archiveRes: { preserved: boolean; preservedMalformedRecovery: boolean; error?: string }
  ): void {
    this.pendingRecoveryEvent = {
      recoveredAt: this.nowFn(),
      reason,
      recoveryPreserved: archiveRes.preserved,
      preservedMalformedRecovery: archiveRes.preservedMalformedRecovery,
      recoveryError: archiveRes.error,
    };
  }

  private archiveCorruptPayload(
    raw: string,
    reason: string
  ): { preserved: boolean; preservedMalformedRecovery: boolean; error?: string } {
    let entries: StoryRecoveryEntry[] = [];
    let preservedMalformedRecovery = false;

    try {
      const existingRaw = this.store.getItem(STORY_PROGRESS_RECOVERY_KEY);
      if (existingRaw) {
        try {
          const parsed: unknown = JSON.parse(existingRaw);
          if (Array.isArray(parsed)) {
            entries = parsed as StoryRecoveryEntry[];
          } else {
            // Preserve non-array recovery payload as evidence before repairing the recovery list
            preservedMalformedRecovery = true;
            entries = [
              {
                recoveredAt: this.nowFn(),
                reason: 'Preserved non-array booking_wars_story_progress_recovery_v1 payload prior to repair',
                rawPayload: existingRaw,
              },
            ];
          }
        } catch {
          // Preserve malformed JSON recovery payload as evidence before repairing the recovery list
          preservedMalformedRecovery = true;
          entries = [
            {
              recoveredAt: this.nowFn(),
              reason: 'Preserved malformed JSON booking_wars_story_progress_recovery_v1 payload prior to repair',
              rawPayload: existingRaw,
            },
          ];
        }
      }

      entries.push({
        recoveredAt: this.nowFn(),
        reason,
        rawPayload: raw,
      });

      const bounded = entries.slice(-STORY_PROGRESS_MAX_RECOVERY_ENTRIES);
      this.store.setItem(STORY_PROGRESS_RECOVERY_KEY, JSON.stringify(bounded));
      return { preserved: true, preservedMalformedRecovery };
    } catch (err) {
      return {
        preserved: false,
        preservedMalformedRecovery,
        error: err instanceof Error ? err.message : 'Failed to write Story Mode recovery snapshot.',
      };
    }
  }

  public loadAll(): StoryLoadResult {
    let raw: string | null = null;
    try {
      raw = this.store.getItem(STORY_PROGRESS_STORAGE_KEY);
    } catch (err) {
      return {
        payload: createEmptyPayload(this.nowFn()),
        recovered: false,
        recoveryPreserved: false,
        recoveryError: err instanceof Error ? err.message : 'Failed to read Story Mode storage.',
      };
    }

    if (!raw) {
      return { payload: createEmptyPayload(this.nowFn()), recovered: false };
    }

    try {
      const parsed: unknown = JSON.parse(raw);
      if (!isValidPayloadV1(parsed)) {
        const reason = 'Unsupported version or malformed StoryProgressPayloadV1 structure';
        const archiveRes = this.archiveCorruptPayload(raw, reason);
        const fresh = createEmptyPayload(this.nowFn());
        this.savePayload(fresh);
        this.recordRecoveryEvent(reason, archiveRes);
        return {
          payload: fresh,
          recovered: true,
          recoveryPreserved: archiveRes.preserved,
          preservedMalformedRecovery: archiveRes.preservedMalformedRecovery,
          recoveryError: archiveRes.error,
        };
      }
      const { payload: normalized, hadMalformedNestedFields } = normalizePayloadV1(parsed, this.nowFn());
      let migrated = false;
      for (const record of Object.values(normalized.campaigns)) {
        if (migrateRandomProgressionToBatchSize(record, STORY_REWARD_CARDS_PER_VICTORY)) {
          migrated = true;
        }
      }
      if (hadMalformedNestedFields) {
        const reason = 'Malformed nested CampaignProgressRecord fields in booking_wars_story_progress_v1';
        const archiveRes = this.archiveCorruptPayload(raw, reason);
        this.savePayload(normalized);
        this.recordRecoveryEvent(reason, archiveRes);
        return {
          payload: normalized,
          recovered: true,
          recoveryPreserved: archiveRes.preserved,
          preservedMalformedRecovery: archiveRes.preservedMalformedRecovery,
          recoveryError: archiveRes.error,
        };
      }
      if (migrated) {
        try {
          normalized.savedAt = this.nowFn();
          this.store.setItem(STORY_PROGRESS_STORAGE_KEY, JSON.stringify(normalized));
        } catch {
          // Ignore read-time migration write errors and still serve migrated in-memory state
        }
      }
      return { payload: normalized, recovered: false };
    } catch {
      const reason = 'Malformed JSON in booking_wars_story_progress_v1';
      const archiveRes = this.archiveCorruptPayload(raw, reason);
      const fresh = createEmptyPayload(this.nowFn());
      this.savePayload(fresh);
      this.recordRecoveryEvent(reason, archiveRes);
      return {
        payload: fresh,
        recovered: true,
        recoveryPreserved: archiveRes.preserved,
        preservedMalformedRecovery: archiveRes.preservedMalformedRecovery,
        recoveryError: archiveRes.error,
      };
    }
  }

  private savePayload(payload: StoryProgressPayloadV1): StorySaveResult {
    try {
      payload.savedAt = this.nowFn();
      this.store.setItem(STORY_PROGRESS_STORAGE_KEY, JSON.stringify(payload));
      this.notifyListeners();
      return { success: true, isPersistent: this.isPersistent };
    } catch (err) {
      return {
        success: false,
        isPersistent: false,
        error: err instanceof Error ? err.message : 'Failed to persist Story Mode progress.',
      };
    }
  }

  public getCampaignProgress(campaignId: string): CampaignProgressRecord | null {
    const { payload } = this.loadAll();
    return payload.campaigns[campaignId] ?? null;
  }

  public getCampaignPlayerName(campaignId: string): string | null {
    const record = this.getCampaignProgress(campaignId);
    return record ? normalizeStoryPlayerName(record.playerName) : null;
  }

  /**
   * Registers and locks the player's campaign name for an active Story Mode run.
   * - Validates name (1..32 non-whitespace characters).
   * - Refuses overwrite once locked until the campaign is explicitly reset.
   * - Preserves 100% of prior progress when registering a name on a legacy V1 save.
   */
  public initializeCampaignProfile(params: {
    campaignId: string;
    contentVersion: string;
    playerName: string;
    randomProgression?: StoryRandomProgressionState;
    preferredPlayerDeckId?: string | null;
  }): StoryCampaignProfileInitResult {
    const normalized = normalizeStoryPlayerName(params.playerName);
    if (!normalized) {
      return {
        success: false,
        isPersistent: this.isPersistent,
        playerName: null,
        playerNameLockedAt: null,
        validationError: 'Player name is required (1–32 characters).',
      };
    }

    const { payload, recovered, recoveryPreserved } = this.loadAll();
    const existing = payload.campaigns[params.campaignId];
    const existingName = existing ? normalizeStoryPlayerName(existing.playerName) : null;
    if (existing && existingName) {
      return {
        success: false,
        isPersistent: this.isPersistent,
        recoveredFromCorruption: recovered,
        recoveryPreserved,
        playerName: existingName,
        playerNameLockedAt: existing.playerNameLockedAt ?? existing.startedAt,
        alreadyLocked: true,
        error:
          'Player name is locked for this active campaign. Start a new campaign to choose a different name.',
      };
    }

    const isBrandNewCampaign = !existing;
    const record = this.ensureCampaignRecord(payload, params.campaignId, params.contentVersion);
    payload.activeCampaignId = params.campaignId;
    const lockedAt = this.nowFn();
    record.playerName = normalized;
    record.playerNameLockedAt = lockedAt;

    // Only apply random progression setup to genuinely new campaigns; preserve legacy saves untouched
    if (isBrandNewCampaign && params.randomProgression) {
      const rp = params.randomProgression;
      const clonedBatches: Record<string, string[]> = {};
      for (const [encId, list] of Object.entries(rp.encounterRewardBatches)) {
        clonedBatches[encId] = [...list];
      }
      record.randomProgression = {
        unlockSystemVersion: rp.unlockSystemVersion,
        ...(rp.rewardBatchSize !== undefined ? { rewardBatchSize: rp.rewardBatchSize } : {}),
        seed: rp.seed,
        startingDeck: {
          name: rp.startingDeck.name,
          cards: rp.startingDeck.cards.map((c) => ({ cardId: c.cardId, quantity: c.quantity })),
          updatedAt: rp.startingDeck.updatedAt,
        },
        initialUnlockedCardIds: [...rp.initialUnlockedCardIds],
        eligibleCardIds: [...rp.eligibleCardIds],
        encounterRewardBatches: clonedBatches,
        claimedRewardEncounterIds: [...rp.claimedRewardEncounterIds],
        collectionCompleted: rp.collectionCompleted,
        initializedAt: rp.initializedAt,
      };
      record.unlockedCardIds = [...rp.initialUnlockedCardIds];
      record.storyCampaignDeck = {
        name: rp.startingDeck.name,
        cards: rp.startingDeck.cards.map((c) => ({ cardId: c.cardId, quantity: c.quantity })),
        updatedAt: rp.startingDeck.updatedAt,
      };
      record.preferredPlayerDeckId =
        params.preferredPlayerDeckId ?? `story_custom_${params.campaignId}`;
    }

    const res = this.savePayload(payload);
    return {
      ...res,
      recoveredFromCorruption: recovered,
      recoveryPreserved,
      playerName: res.success ? normalized : null,
      playerNameLockedAt: res.success ? lockedAt : null,
    };
  }

  private ensureCampaignRecord(
    payload: StoryProgressPayloadV1,
    campaignId: string,
    contentVersion: string
  ): CampaignProgressRecord {
    const existing = payload.campaigns[campaignId];
    const now = this.nowFn();
    if (existing) {
      existing.lastPlayedContentVersion = contentVersion;
      existing.updatedAt = now;
      return existing;
    }
    const created: CampaignProgressRecord = {
      campaignId,
      lastPlayedContentVersion: contentVersion,
      startedAt: now,
      updatedAt: now,
      completedStageIds: [],
      completedEncounterIds: [],
      unlockedRewardIds: [],
      flags: {},
      encounterStats: {},
      preferredPlayerDeckId: null,
    };
    payload.campaigns[campaignId] = created;
    return created;
  }

  /**
   * Monotonically records an encounter victory.
   * Passing an existing key in `setFlags` overwrites that key via `Object.assign`
   * while preserving all unrelated flags, clears, and rewards.
   */
  public recordEncounterVictory(params: {
    campaignId: string;
    contentVersion: string;
    encounterId: string;
    completedStageId?: string;
    rewardIds?: string[];
    unlockedCardIds?: string[];
    claimRandomRewardEncounterId?: string;
    markCollectionCompleted?: boolean;
    setFlags?: Record<string, string | boolean | number>;
    turnCount?: number;
  }): StorySaveResult & { newlyClaimedRewardIds: string[]; newlyUnlockedCardIds: string[] } {
    const { payload, recovered, recoveryPreserved } = this.loadAll();
    const record = this.ensureCampaignRecord(payload, params.campaignId, params.contentVersion);
    payload.activeCampaignId = params.campaignId;

    if (!record.completedEncounterIds.includes(params.encounterId)) {
      record.completedEncounterIds.push(params.encounterId);
    }
    if (params.completedStageId && !record.completedStageIds.includes(params.completedStageId)) {
      record.completedStageIds.push(params.completedStageId);
    }

    const newlyClaimedRewardIds: string[] = [];
    for (const rewardId of params.rewardIds ?? []) {
      if (!record.unlockedRewardIds.includes(rewardId)) {
        record.unlockedRewardIds.push(rewardId);
        newlyClaimedRewardIds.push(rewardId);
      }
    }

    const newlyUnlockedCardIds: string[] = [];
    if (params.unlockedCardIds && params.unlockedCardIds.length > 0) {
      if (!Array.isArray(record.unlockedCardIds)) {
        record.unlockedCardIds = [];
      }
      for (const cardId of params.unlockedCardIds) {
        if (typeof cardId === 'string' && cardId.length > 0 && !record.unlockedCardIds.includes(cardId)) {
          record.unlockedCardIds.push(cardId);
          newlyUnlockedCardIds.push(cardId);
        }
      }
    }

    if (record.randomProgression) {
      if (
        params.claimRandomRewardEncounterId &&
        !record.randomProgression.claimedRewardEncounterIds.includes(params.claimRandomRewardEncounterId)
      ) {
        record.randomProgression.claimedRewardEncounterIds.push(params.claimRandomRewardEncounterId);
      }
      if (params.markCollectionCompleted) {
        record.randomProgression.collectionCompleted = true;
      }
    }

    if (params.setFlags) {
      Object.assign(record.flags, params.setFlags);
    }

    const prevStats = record.encounterStats[params.encounterId];
    const bestTurnCount =
      typeof params.turnCount === 'number'
        ? prevStats?.bestTurnCount !== undefined
          ? Math.min(prevStats.bestTurnCount, params.turnCount)
          : params.turnCount
        : prevStats?.bestTurnCount;

    record.encounterStats[params.encounterId] = {
      attempts: (prevStats?.attempts ?? 0) + 1,
      wins: (prevStats?.wins ?? 0) + 1,
      bestTurnCount,
      lastPlayedAt: this.nowFn(),
    };

    const res = this.savePayload(payload);
    return {
      ...res,
      recoveredFromCorruption: recovered,
      recoveryPreserved,
      newlyClaimedRewardIds: res.success ? newlyClaimedRewardIds : [],
      newlyUnlockedCardIds: res.success ? newlyUnlockedCardIds : [],
    };
  }

  /**
   * Saves the player's Story-scoped custom campaign deck exclusively inside
   * `booking_wars_story_progress_v1` without touching global `booking_wars_saved_decks_v1`.
   */
  public saveStoryCampaignDeck(params: {
    campaignId: string;
    contentVersion: string;
    deckName: string;
    cards: Array<{ cardId: string; quantity: number }>;
    preferredDeckId?: string;
  }): StorySaveResult {
    const { payload, recovered, recoveryPreserved } = this.loadAll();
    const record = this.ensureCampaignRecord(payload, params.campaignId, params.contentVersion);
    payload.activeCampaignId = params.campaignId;
    record.storyCampaignDeck = {
      name: params.deckName.trim() || 'Campaign Roster',
      cards: params.cards.map((c) => ({ cardId: c.cardId, quantity: c.quantity })),
      updatedAt: this.nowFn(),
    };
    if (params.preferredDeckId) {
      record.preferredPlayerDeckId = params.preferredDeckId;
    }
    const res = this.savePayload(payload);
    return {
      ...res,
      recoveredFromCorruption: recovered,
      recoveryPreserved,
    };
  }

  /**
   * Idempotently persists retroactively reconciled card unlocks and reward IDs
   * for pre-Stage-4 saves. Performs zero writes if already up to date.
   */
  public reconcileCampaignCardUnlocks(params: {
    campaignId: string;
    contentVersion: string;
    unlockedCardIds: string[];
    rewardIds?: string[];
  }): StorySaveResult & { changed: boolean } {
    const { payload, recovered, recoveryPreserved } = this.loadAll();
    const existing = payload.campaigns[params.campaignId];
    const currentCards = new Set(existing?.unlockedCardIds ?? []);
    const currentRewards = new Set(existing?.unlockedRewardIds ?? []);
    const needsCardUpdate = params.unlockedCardIds.some((id) => !currentCards.has(id));
    const needsRewardUpdate = (params.rewardIds ?? []).some((id) => !currentRewards.has(id));
    if (!needsCardUpdate && !needsRewardUpdate) {
      return {
        success: true,
        isPersistent: this.isPersistent,
        recoveredFromCorruption: recovered,
        recoveryPreserved,
        changed: false,
      };
    }

    const record = this.ensureCampaignRecord(payload, params.campaignId, params.contentVersion);
    if (!Array.isArray(record.unlockedCardIds)) {
      record.unlockedCardIds = [];
    }
    for (const id of params.unlockedCardIds) {
      if (!record.unlockedCardIds.includes(id)) {
        record.unlockedCardIds.push(id);
      }
    }
    for (const rid of params.rewardIds ?? []) {
      if (!record.unlockedRewardIds.includes(rid)) {
        record.unlockedRewardIds.push(rid);
      }
    }
    const res = this.savePayload(payload);
    return {
      ...res,
      recoveredFromCorruption: recovered,
      recoveryPreserved,
      changed: res.success,
    };
  }

  /**
   * Records a defeat without altering any unlocked stages, cleared encounters, or rewards.
   * Passing an existing key in `setFlags` overwrites that key via `Object.assign`.
   */
  public recordEncounterDefeat(params: {
    campaignId: string;
    contentVersion: string;
    encounterId: string;
    setFlags?: Record<string, string | boolean | number>;
  }): StorySaveResult {
    const { payload, recovered, recoveryPreserved } = this.loadAll();
    const record = this.ensureCampaignRecord(payload, params.campaignId, params.contentVersion);
    payload.activeCampaignId = params.campaignId;

    if (params.setFlags) {
      Object.assign(record.flags, params.setFlags);
    }

    const prevStats = record.encounterStats[params.encounterId];
    record.encounterStats[params.encounterId] = {
      attempts: (prevStats?.attempts ?? 0) + 1,
      wins: prevStats?.wins ?? 0,
      bestTurnCount: prevStats?.bestTurnCount,
      lastPlayedAt: this.nowFn(),
    };

    const res = this.savePayload(payload);
    return {
      ...res,
      recoveredFromCorruption: recovered,
      recoveryPreserved,
    };
  }

  /**
   * Persists or clears the player's preferred deck ID exclusively inside the isolated
   * Story Mode progress record. Never mutates booking_wars_saved_decks_v1 or activeDeckId.
   */
  public setPreferredPlayerDeckId(params: {
    campaignId: string;
    contentVersion: string;
    deckId: string | null;
  }): StorySaveResult {
    const { payload, recovered, recoveryPreserved } = this.loadAll();
    const record = this.ensureCampaignRecord(payload, params.campaignId, params.contentVersion);
    payload.activeCampaignId = params.campaignId;
    const trimmed = typeof params.deckId === 'string' ? params.deckId.trim() : '';
    record.preferredPlayerDeckId = trimmed.length > 0 ? trimmed : null;

    const res = this.savePayload(payload);
    return {
      ...res,
      recoveredFromCorruption: recovered,
      recoveryPreserved,
    };
  }

  /**
   * Presentation-only persistence for which newly unlocked cards have played their gift reveal.
   * Never creates a new campaign and never grants, revokes, or modifies card unlock availability.
   */
  public markStoryCardsRevealed(params: {
    campaignId: string;
    cardIds: readonly string[];
  }): StorySaveResult {
    const { payload, recovered, recoveryPreserved } = this.loadAll();
    const record = payload.campaigns[params.campaignId];
    if (!record) {
      return {
        success: false,
        isPersistent: this.isPersistent,
        recoveredFromCorruption: recovered,
        recoveryPreserved,
      };
    }
    if (!Array.isArray(record.revealedCardIds)) {
      record.revealedCardIds = [];
    }
    let changed = false;
    for (const cardId of params.cardIds) {
      if (typeof cardId === 'string' && cardId.length > 0 && !record.revealedCardIds.includes(cardId)) {
        record.revealedCardIds.push(cardId);
        changed = true;
      }
    }
    if (!changed) {
      return {
        success: true,
        isPersistent: this.isPersistent,
        recoveredFromCorruption: recovered,
        recoveryPreserved,
      };
    }
    const res = this.savePayload(payload);
    return {
      ...res,
      recoveredFromCorruption: recovered,
      recoveryPreserved,
    };
  }

  /**
   * Unlocks all eligible Story Mode card identities for a campaign without resetting
   * existing campaign progress, playerName, completed encounters, or saved decks.
   */
  public unlockAllCardsForCampaign(params: {
    campaignId: string;
    contentVersion: string;
    eligibleCardIds: readonly string[];
  }): StorySaveResult {
    const { payload, recovered, recoveryPreserved } = this.loadAll();
    const record = this.ensureCampaignRecord(payload, params.campaignId, params.contentVersion);
    payload.activeCampaignId = params.campaignId;

    if (!Array.isArray(record.unlockedCardIds)) {
      record.unlockedCardIds = [];
    }
    const seen = new Set(record.unlockedCardIds);
    for (const cid of params.eligibleCardIds) {
      if (typeof cid === 'string' && cid.length > 0 && !seen.has(cid)) {
        seen.add(cid);
        record.unlockedCardIds.push(cid);
      }
    }
    if (record.randomProgression) {
      record.randomProgression.collectionCompleted = true;
    }

    const res = this.savePayload(payload);
    return {
      ...res,
      recoveredFromCorruption: recovered,
      recoveryPreserved,
    };
  }

  /**
   * Explicitly deletes progress for a single campaign (and clears `activeCampaignId`
   * if it pointed to that campaign), leaving all other campaigns untouched.
   */
  public resetCampaignProgress(campaignId: string): StorySaveResult {
    const { payload } = this.loadAll();
    delete payload.campaigns[campaignId];
    if (payload.activeCampaignId === campaignId) {
      payload.activeCampaignId = null;
    }
    return this.savePayload(payload);
  }

  public getRecoveryEntries(): StoryRecoveryEntry[] {
    try {
      const raw = this.store.getItem(STORY_PROGRESS_RECOVERY_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
}

export const storyProgressService = new StoryProgressService();
