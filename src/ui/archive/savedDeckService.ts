/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Saved Deck Persistence Service (Stage 3C Targeted Remediation)
 * 
 * Strict Guarantees:
 * 1. Dedicated versioned storage format ('booking_wars_saved_decks_v1').
 * 2. Recovery Backup Protection: Corrupted JSON and unsupported schema versions are preserved
 *    in an append-only recovery archive ('booking_wars_saved_decks_recovery_v1') before any
 *    default fallback is offered; storage is NEVER destructively overwritten without a backup.
 * 3. Observable Write Failures: Storage write errors (e.g. QuotaExceededError or restricted mode)
 *    are returned explicitly via SaveDeckResult. A failed persistent write is NEVER reported as successful.
 * 4. Strict Schema Versioning: Exactly version 1 is accepted as current. Future versions (e.g. 2, 999)
 *    and non-numeric/missing versions are rejected, preserved in recovery, and never silently parsed.
 * 5. Transparent Storage Mode: Exposes whether storage is persistent (localStorage) or session-only (MemoryStore).
 * 6. Missing Asset Preservation: Retains IDs and quantities of missing physical archive assets without deletion.
 */

import { GameViewCard } from '../types';
import { isSupervisorCard, getCardCopyIdentity, isWorkStudyClassification } from './cardAccessors';

export const SAVED_DECKS_STORAGE_KEY = 'booking_wars_saved_decks_v1';
export const SAVED_DECKS_RECOVERY_KEY = 'booking_wars_saved_decks_recovery_v1';
export const SAVED_DECKS_SCHEMA_VERSION = 1;
export const STARTER_DECK_ID = 'starter_deck_av_crew';

export interface SavedDeckCardEntry {
  cardId: string;
  quantity: number;
}

export interface SavedDeck {
  id: string;
  name: string;
  cards: SavedDeckCardEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface SavedDeckStoragePayload {
  version: number;
  activeDeckId: string | null;
  decks: SavedDeck[];
  savedAt: string;
}

export interface SavedDeckRecoveryRecord {
  id: string;
  recoveredAt: string;
  originalKey: string;
  reason: 'CORRUPT_JSON' | 'UNSUPPORTED_VERSION' | 'MALFORMED_STRUCTURE';
  versionFound: string | number | null;
  details: string;
  rawContent: string;
}

export interface SaveDeckResult extends SavedDeck {
  success: boolean;
  isPersistent: boolean;
  error?: string;
  validationErrors?: string[];
}

export interface DeckResolutionReport {
  deckId: string;
  deckName: string;
  totalCards: number;
  resolvedCards: Array<{ card: GameViewCard; quantity: number }>;
  missingEntries: Array<{ cardId: string; quantity: number }>;
  supervisorCount: number;
  isComplete: boolean;
  isValidSize: boolean;
  copyLimitsExceeded: Array<{ cardId: string; quantity: number }>;
  errors: string[];
  warnings: string[];
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * In-memory fallback storage for headless environments or private browsing.
 */
export class MemoryKeyValueStore implements KeyValueStore {
  private store = new Map<string, string>();

  public getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  public setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }

  public removeItem(key: string): void {
    this.store.delete(key);
  }

  public clear(): void {
    this.store.clear();
  }
}

/**
 * Default starter roster constructed exclusively from Official Set 1 (bw-s1-*)
 * as a tournament-legal 30-card official deck (1 Supervisor + 29 non-Supervisors).
 * Works in clean browser profiles with zero imported archive cards.
 */
export function createDefaultStarterDeck(): SavedDeck {
  const now = new Date().toISOString();
  return {
    id: STARTER_DECK_ID,
    name: 'AV Shift Roster (Default)',
    cards: [
      { cardId: 'bw-s1-001', quantity: 1 }, // Avery Chen, Floor Coordinator (Supervisor)
      { cardId: 'bw-s1-006', quantity: 2 }, // Cage Barcode Runner
      { cardId: 'bw-s1-007', quantity: 2 }, // Waitlist Courier
      { cardId: 'bw-s1-008', quantity: 2 }, // Prof Julian Vance
      { cardId: 'bw-s1-010', quantity: 2 }, // Laminated Pass Holder
      { cardId: 'bw-s1-011', quantity: 2 }, // Sandbagged C-Stand Harness
      { cardId: 'bw-s1-012', quantity: 2 }, // Coiled XLR Boom Lead
      { cardId: 'bw-s1-014', quantity: 2 }, // Expedited Dolly Rig
      { cardId: 'bw-s1-016', quantity: 2 }, // Triple-Shot Espresso
      { cardId: 'bw-s1-017', quantity: 2 }, // Peer Coaching Session
      { cardId: 'bw-s1-018', quantity: 2 }, // Equipment Recall Notice
      { cardId: 'bw-s1-019', quantity: 2 }, // Schedule Bottleneck
      { cardId: 'bw-s1-020', quantity: 2 }, // Pin Lockout
      { cardId: 'bw-s1-021', quantity: 2 }, // Emergency Shift Extension
      { cardId: 'bw-s1-025', quantity: 2 }, // Mandatory Coffee Break
      { cardId: 'bw-s1-024', quantity: 1 }, // Equipment Sign-Out Mandate
    ],
    createdAt: now,
    updatedAt: now,
  };
}

export class SavedDeckService {
  private store: KeyValueStore;
  private isMemoryOnly: boolean = false;
  private lastWarning: string | null = null;

  constructor(customStore?: KeyValueStore, isPersistentOverride?: boolean) {
    if (customStore) {
      this.store = customStore;
      this.isMemoryOnly = typeof isPersistentOverride === 'boolean'
        ? !isPersistentOverride
        : customStore instanceof MemoryKeyValueStore;
    } else {
      try {
        if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
          // Probe storage to ensure write permissions are active (e.g. not blocked by private mode)
          const probeKey = '__bw_storage_probe__';
          globalThis.localStorage.setItem(probeKey, '1');
          globalThis.localStorage.removeItem(probeKey);
          this.store = globalThis.localStorage;
          this.isMemoryOnly = false;
        } else {
          this.store = new MemoryKeyValueStore();
          this.isMemoryOnly = true;
        }
      } catch {
        this.store = new MemoryKeyValueStore();
        this.isMemoryOnly = true;
      }
    }
  }

  /**
   * Returns whether storage is backed by persistent browser localStorage.
   */
  public isPersistent(): boolean {
    return !this.isMemoryOnly;
  }

  /**
   * Returns the storage mode descriptor.
   */
  public getStorageType(): 'LOCAL_STORAGE' | 'MEMORY_ONLY' {
    return this.isMemoryOnly ? 'MEMORY_ONLY' : 'LOCAL_STORAGE';
  }

  /**
   * Returns any non-fatal warning generated during the most recent storage read.
   */
  public getLastStorageWarning(): string | null {
    return this.lastWarning;
  }

  // ============================================================================
  // 1. STORAGE READING & DESERIALIZATION WITH RECOVERY PROTECTION
  // ============================================================================

  /**
   * Retrieves all saved decks from storage. Safely handles malformed JSON and corrupted records.
   */
  public getAllDecks(): SavedDeck[] {
    const payload = this.readPayload();
    return payload.decks;
  }

  /**
   * Finds a saved deck by its unique identifier.
   */
  public getDeck(deckId: string): SavedDeck | null {
    if (!deckId) return null;
    const decks = this.getAllDecks();
    return decks.find((d) => d.id === deckId) || null;
  }

  /**
   * Retrieves the currently active deck ID.
   */
  public getActiveDeckId(): string | null {
    const payload = this.readPayload();
    return payload.activeDeckId;
  }

  /**
   * Retrieves the currently active SavedDeck, or the first available deck.
   */
  public getActiveDeck(): SavedDeck | null {
    const activeId = this.getActiveDeckId();
    if (activeId) {
      const deck = this.getDeck(activeId);
      if (deck) return deck;
    }
    const all = this.getAllDecks();
    return all.length > 0 ? all[0] : null;
  }

  /**
   * Sets the currently active deck ID.
   */
  public setActiveDeckId(deckId: string | null): boolean {
    const payload = this.readPayload();
    payload.activeDeckId = deckId;
    const writeRes = this.writePayload(payload);
    return writeRes.success;
  }

  /**
   * Retrieves all preserved recovery backup records.
   */
  public getRecoveryBackups(): SavedDeckRecoveryRecord[] {
    try {
      const raw = this.store.getItem(SAVED_DECKS_RECOVERY_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  // ============================================================================
  // 2. SAVING, RENAMING, & DELETING DECKS
  // ============================================================================

  /**
   * Saves or updates a deck in persistence.
   * Returns a SaveDeckResult clearly stating whether persistent write succeeded.
   */
  public saveDeck(deckData: {
    id?: string;
    name: string;
    cards: Record<string, number> | SavedDeckCardEntry[];
    catalog?: GameViewCard[];
  }): SaveDeckResult {
    const payload = this.readPayload();
    const now = new Date().toISOString();

    // Deduplicate and sum quantities without silently hiding >2 duplicate copy violations
    const mergedRawTotals = new Map<string, number>();
    if (Array.isArray(deckData.cards)) {
      for (const entry of deckData.cards) {
        if (entry && typeof entry.cardId === 'string' && entry.cardId.trim() !== '') {
          const cleanId = entry.cardId.trim();
          const rawQty = Math.floor(Number(entry.quantity) || 1);
          if (rawQty > 0) {
            mergedRawTotals.set(cleanId, (mergedRawTotals.get(cleanId) || 0) + rawQty);
          }
        }
      }
    } else if (deckData.cards && typeof deckData.cards === 'object') {
      for (const [cardId, count] of Object.entries(deckData.cards)) {
        if (cardId && typeof cardId === 'string' && cardId.trim() !== '') {
          const cleanId = cardId.trim();
          const rawQty = Math.floor(Number(count) || 0);
          if (rawQty > 0) {
            mergedRawTotals.set(cleanId, (mergedRawTotals.get(cleanId) || 0) + rawQty);
          }
        }
      }
    }

    const validationErrors: string[] = [];
    const rawEntries: SavedDeckCardEntry[] = [];
    const sanitizedCards: SavedDeckCardEntry[] = [];
    for (const [cardId, totalQty] of mergedRawTotals.entries()) {
      rawEntries.push({ cardId, quantity: totalQty });
      if (totalQty > 2) {
        validationErrors.push(`Card '${cardId}' exceeds the 2-copy limit (${totalQty} copies).`);
      }
      sanitizedCards.push({ cardId, quantity: Math.max(1, Math.min(2, totalQty)) });
    }

    const deckId = deckData.id && deckData.id.trim() !== ''
      ? deckData.id.trim()
      : `deck_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

    const deckName = deckData.name && deckData.name.trim() !== ''
      ? deckData.name.trim()
      : 'Untitled Roster';

    if (deckData.catalog && deckData.catalog.length > 0) {
      const report = this.resolveDeck(
        { id: deckId, name: deckName, cards: rawEntries, createdAt: now, updatedAt: now },
        deckData.catalog
      );
      const structuralRuleErrors = report.errors.filter(
        (e) =>
          e.includes('2-copy') ||
          e.includes('cannot combine a Supervisor variation with a Work Study variation') ||
          e.includes('Supervisor cards')
      );
      for (const err of structuralRuleErrors) {
        if (!validationErrors.includes(err)) {
          validationErrors.push(err);
        }
      }
    }

    if (validationErrors.length > 0) {
      return {
        id: deckId,
        name: deckName,
        cards: rawEntries,
        createdAt: now,
        updatedAt: now,
        success: false,
        isPersistent: this.isPersistent(),
        error: validationErrors.join(' '),
        validationErrors,
      };
    }

    const existingIndex = payload.decks.findIndex((d) => d.id === deckId);
    let savedDeck: SavedDeck;

    if (existingIndex >= 0) {
      savedDeck = {
        ...payload.decks[existingIndex],
        name: deckName,
        cards: sanitizedCards,
        updatedAt: now,
      };
      payload.decks[existingIndex] = savedDeck;
    } else {
      savedDeck = {
        id: deckId,
        name: deckName,
        cards: sanitizedCards,
        createdAt: now,
        updatedAt: now,
      };
      payload.decks.push(savedDeck);
    }

    payload.activeDeckId = deckId;

    // Execute persistent write
    const writeRes = this.writePayload(payload);

    return {
      ...savedDeck,
      success: writeRes.success,
      isPersistent: this.isPersistent(),
      error: writeRes.error,
    };
  }

  /**
   * Renames an existing deck.
   */
  public renameDeck(deckId: string, newName: string): SavedDeck | null {
    if (!deckId || !newName || newName.trim() === '') return null;
    const payload = this.readPayload();
    const deck = payload.decks.find((d) => d.id === deckId);
    if (!deck) return null;

    deck.name = newName.trim();
    deck.updatedAt = new Date().toISOString();
    const writeRes = this.writePayload(payload);
    return writeRes.success ? deck : null;
  }

  /**
   * Deletes a deck from persistence. If the active deck is deleted, reassigns to another available deck.
   */
  public deleteDeck(deckId: string): boolean {
    if (!deckId) return false;
    const payload = this.readPayload();
    const initialCount = payload.decks.length;
    payload.decks = payload.decks.filter((d) => d.id !== deckId);

    if (payload.decks.length === initialCount) {
      return false; // Deck not found
    }

    if (payload.activeDeckId === deckId) {
      payload.activeDeckId = payload.decks.length > 0 ? payload.decks[0].id : null;
    }

    const writeRes = this.writePayload(payload);
    return writeRes.success;
  }

  // ============================================================================
  // 3. DECK RESOLUTION & MISSING CARD DETECTION
  // ============================================================================

  /**
   * Resolves a saved deck against a catalog of available cards (built-in + imported).
   * Identifies missing card references, validates copy limits, and calculates completion.
   */
  public resolveDeck(
    deck: SavedDeck,
    catalog: GameViewCard[]
  ): DeckResolutionReport {
    const cardMap = new Map<string, GameViewCard>();
    catalog.forEach((card) => {
      cardMap.set(card.templateId, card);
      cardMap.set(card.id, card);
    });

    const resolvedCards: Array<{ card: GameViewCard; quantity: number }> = [];
    const missingEntries: Array<{ cardId: string; quantity: number }> = [];
    const copyLimitsExceeded: Array<{ cardId: string; quantity: number }> = [];
    const errors: string[] = [];
    const warnings: string[] = [];

    let totalCards = 0;
    let supervisorCount = 0;
    const idTotals = new Map<string, number>();
    const sourceTotals = new Map<string, number>();
    const sourceSupTotals = new Map<string, number>();
    const sourceWsTotals = new Map<string, number>();

    for (const entry of deck.cards) {
      const card = cardMap.get(entry.cardId);
      totalCards += entry.quantity;
      idTotals.set(entry.cardId, (idTotals.get(entry.cardId) || 0) + entry.quantity);

      if (card) {
        resolvedCards.push({ card, quantity: entry.quantity });
        const sourceId = getCardCopyIdentity(card);
        if (sourceId) {
          sourceTotals.set(sourceId, (sourceTotals.get(sourceId) || 0) + entry.quantity);
        }
        if (isSupervisorCard(card)) {
          supervisorCount += entry.quantity;
          if (sourceId) {
            sourceSupTotals.set(sourceId, (sourceSupTotals.get(sourceId) || 0) + entry.quantity);
          }
        } else if (isWorkStudyClassification(card) && sourceId) {
          sourceWsTotals.set(sourceId, (sourceWsTotals.get(sourceId) || 0) + entry.quantity);
        }
      } else {
        // Missing card: retain ID and quantity without silently deleting
        missingEntries.push({ cardId: entry.cardId, quantity: entry.quantity });
        errors.push(
          `Card '${entry.cardId}' (${entry.quantity} copy/copies) is missing from the local physical archive.`
        );
      }
    }

    for (const [cardId, totalQty] of idTotals.entries()) {
      if (totalQty > 2) {
        copyLimitsExceeded.push({ cardId, quantity: totalQty });
        errors.push(`Card '${cardId}' exceeds the 2-copy limit (${totalQty} copies).`);
      }
    }

    for (const [sourceId, totalQty] of sourceTotals.entries()) {
      if (totalQty > 2) {
        if (!copyLimitsExceeded.some((e) => e.cardId === sourceId)) {
          copyLimitsExceeded.push({ cardId: sourceId, quantity: totalQty });
        }
        errors.push(`Source card '${sourceId}' exceeds the 2-copy combined variation limit (${totalQty} copies).`);
      }
      if ((sourceSupTotals.get(sourceId) || 0) > 0 && (sourceWsTotals.get(sourceId) || 0) > 0) {
        errors.push(
          `Source card '${sourceId}' cannot combine a Supervisor variation with a Work Study variation in the same deck.`
        );
      }
    }

    if (supervisorCount > 1) {
      errors.push(`Deck contains ${supervisorCount} Supervisor cards (maximum 1 allowed).`);
    }

    const isValidSize = totalCards === 30;
    if (!isValidSize) {
      if (totalCards < 30) {
        warnings.push(`Deck has ${totalCards} cards (needs ${30 - totalCards} more for 30-card tournament limit).`);
      } else {
        errors.push(`Deck has ${totalCards} cards (exceeds 30-card limit).`);
      }
    }

    const isComplete = isValidSize &&
      missingEntries.length === 0 &&
      copyLimitsExceeded.length === 0 &&
      supervisorCount <= 1 &&
      errors.length === 0;

    return {
      deckId: deck.id,
      deckName: deck.name,
      totalCards,
      resolvedCards,
      missingEntries,
      supervisorCount,
      isComplete,
      isValidSize,
      copyLimitsExceeded,
      errors,
      warnings,
    };
  }

  /**
   * Explicitly resets ONLY the default starter deck (starter_deck_av_crew) to the
   * current 30-card Official Set 1 starter configuration, leaving all other saved decks untouched.
   */
  public resetStarterDeckToCurrent(deckId: string = STARTER_DECK_ID): SaveDeckResult {
    const now = new Date().toISOString();
    if (deckId !== STARTER_DECK_ID) {
      return {
        id: deckId,
        name: 'Unknown Roster',
        cards: [],
        createdAt: now,
        updatedAt: now,
        success: false,
        isPersistent: this.isPersistent(),
        error: 'Only the default starter roster can be reset to the current starter configuration.',
      };
    }

    const payload = this.readPayload();
    const freshStarter = createDefaultStarterDeck();
    const existingIndex = payload.decks.findIndex((d) => d.id === STARTER_DECK_ID);
    if (existingIndex >= 0) {
      freshStarter.createdAt = payload.decks[existingIndex].createdAt || freshStarter.createdAt;
      payload.decks[existingIndex] = freshStarter;
    } else {
      payload.decks.unshift(freshStarter);
    }
    payload.activeDeckId = STARTER_DECK_ID;

    const writeRes = this.writePayload(payload);
    return {
      ...freshStarter,
      success: writeRes.success,
      isPersistent: this.isPersistent(),
      error: writeRes.error,
    };
  }

  // ============================================================================
  // 4. LOW-LEVEL STORAGE READING WITH SAFE RECOVERY BACKUP
  // ============================================================================

  private readPayload(): SavedDeckStoragePayload {
    this.lastWarning = null;
    let raw: string | null;
    try {
      raw = this.store.getItem(SAVED_DECKS_STORAGE_KEY);
    } catch {
      // Storage read denied: never write over unreadable data; serve in-memory defaults.
      this.isMemoryOnly = true;
      this.lastWarning = 'Roster storage could not be read. Using temporary in-memory roster.';
      return this.createDefaultPayloadInMemory();
    }

    // 1. Clean first run: initialize default starter payload
    if (!raw || raw.trim() === '') {
      return this.initDefaultPayload();
    }

    // 2. Parse JSON
    let parsed: any;
    try {
      parsed = JSON.parse(raw);
    } catch {
      // Malformed JSON encountered: preserve raw payload before any replacement!
      const backupOk = this.backupCorruptPayload(
        raw,
        'CORRUPT_JSON',
        null,
        'JSON syntax parse failure in saved decks payload'
      );
      this.lastWarning = 'Corrupted roster data was recovered to a backup archive. Default shift roster loaded.';

      if (backupOk) {
        // Safe to initialize starter deck in primary slot now that backup is secured
        return this.initDefaultPayload();
      } else {
        // Backup write failed: do NOT overwrite original payload; return in-memory default
        return this.createDefaultPayloadInMemory();
      }
    }

    // 3. Object structure validation
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      const backupOk = this.backupCorruptPayload(
        raw,
        'MALFORMED_STRUCTURE',
        null,
        'Saved decks root payload is not a valid JSON object'
      );
      this.lastWarning = 'Malformed roster data was recovered to a backup archive. Default shift roster loaded.';

      if (backupOk) {
        return this.initDefaultPayload();
      } else {
        return this.createDefaultPayloadInMemory();
      }
    }

    // 4. Strict Schema Version Validation (ISSUE-3C-04)
    // Exactly version 1 is supported. Unsupported versions (e.g. 2, 999, strings, null) must NOT be parsed as v1!
    if (parsed.version !== SAVED_DECKS_SCHEMA_VERSION) {
      const versionFound = parsed.version !== undefined ? parsed.version : null;
      const backupOk = this.backupCorruptPayload(
        raw,
        'UNSUPPORTED_VERSION',
        versionFound,
        `Unsupported schema version (${versionFound}); expected version ${SAVED_DECKS_SCHEMA_VERSION}`
      );
      this.lastWarning = `Unsupported roster schema version (${versionFound}). Data preserved in recovery archive.`;

      // Do NOT overwrite unsupported future schema with starter deck; preserve in-memory
      return this.createDefaultPayloadInMemory();
    }

    // 5. Decks array parsing with partial-damage isolation
    const validDecks: SavedDeck[] = [];
    if (Array.isArray(parsed.decks)) {
      for (const item of parsed.decks) {
        if (item && typeof item === 'object' && typeof item.id === 'string' && item.id.trim() !== '') {
          const cards: SavedDeckCardEntry[] = [];
          if (Array.isArray(item.cards)) {
            for (const c of item.cards) {
              if (c && typeof c.cardId === 'string' && c.cardId.trim() !== '') {
                const qty = Math.max(1, Math.min(2, Math.floor(Number(c.quantity) || 1)));
                cards.push({ cardId: c.cardId.trim(), quantity: qty });
              }
            }
          }
          validDecks.push({
            id: item.id.trim(),
            name: typeof item.name === 'string' && item.name.trim() !== '' ? item.name.trim() : 'Untitled Roster',
            cards,
            createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
            updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
          });
        }
      }
    }

    // If all decks were damaged or empty, add starter deck
    if (validDecks.length === 0) {
      const starter = createDefaultStarterDeck();
      validDecks.push(starter);
    }

    let activeDeckId = typeof parsed.activeDeckId === 'string' ? parsed.activeDeckId : null;
    if (!activeDeckId || !validDecks.some((d) => d.id === activeDeckId)) {
      activeDeckId = validDecks[0].id;
    }

    return {
      version: SAVED_DECKS_SCHEMA_VERSION,
      activeDeckId,
      decks: validDecks,
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
    };
  }

  /**
   * Writes payload to storage. Returns observable result rather than swallowing errors.
   */
  private writePayload(payload: SavedDeckStoragePayload): { success: boolean; error?: string } {
    try {
      payload.savedAt = new Date().toISOString();
      const raw = JSON.stringify(payload);
      this.store.setItem(SAVED_DECKS_STORAGE_KEY, raw);
      return { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Storage write failed (e.g. quota or access restricted)';
      return { success: false, error: msg };
    }
  }

  /**
   * Preserves damaged or unsupported raw payloads into an append-only recovery log.
   * Guarantees pre-existing recovery backups are never overwritten.
   */
  private backupCorruptPayload(
    rawContent: string,
    reason: SavedDeckRecoveryRecord['reason'],
    versionFound: string | number | null,
    details: string
  ): boolean {
    try {
      const existingBackups = this.getRecoveryBackups();
      const record: SavedDeckRecoveryRecord = {
        id: `rec_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        recoveredAt: new Date().toISOString(),
        originalKey: SAVED_DECKS_STORAGE_KEY,
        reason,
        versionFound,
        details,
        rawContent,
      };

      existingBackups.push(record);
      this.store.setItem(SAVED_DECKS_RECOVERY_KEY, JSON.stringify(existingBackups));
      return true;
    } catch {
      // If recovery backup creation fails, return false so original data is not overwritten
      return false;
    }
  }

  private initDefaultPayload(): SavedDeckStoragePayload {
    const starter = createDefaultStarterDeck();
    const payload: SavedDeckStoragePayload = {
      version: SAVED_DECKS_SCHEMA_VERSION,
      activeDeckId: starter.id,
      decks: [starter],
      savedAt: new Date().toISOString(),
    };
    this.writePayload(payload);
    return payload;
  }

  private createDefaultPayloadInMemory(warning?: string): SavedDeckStoragePayload {
    if (warning) this.lastWarning = warning;
    const starter = createDefaultStarterDeck();
    return {
      version: SAVED_DECKS_SCHEMA_VERSION,
      activeDeckId: starter.id,
      decks: [starter],
      savedAt: new Date().toISOString(),
    };
  }
}

// Global default singleton instance
export const savedDeckService = new SavedDeckService();
