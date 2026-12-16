/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Card Bridge Foundation (Stage 3A: Unified Card Bridge, Diagnostics & Engine Adapter)
 * 
 * Strict Architectural Guarantees:
 * 1. Unified Application-Level Catalog:
 *    - Unifies 15 built-in cards (CARD_LIBRARY) and valid imported cards from IndexedDB.
 *    - Built-in definitions are completely immutable (callers cannot mutate CARD_LIBRARY).
 * 2. Strict Identifier Protection:
 *    - Imported IDs colliding with built-in templateIds, IDs, or reserved keywords are rejected.
 *    - Duplicate imported playable IDs are detected and prevented from collision.
 *    - Stable identifiers survive repeated loads without generating arbitrary IDs.
 * 3. Engine Conversion Safety:
 *    - Converts valid playable definitions to engine CardDefinition objects without touching CANONICAL_CARD_REGISTRY.
 *    - Invalid or incomplete cards cannot be converted into playable engine definitions.
 * 4. Artwork Lifecycle & Graceful Fallback:
 *    - Resolves artwork via CardArtworkManager with lease-based refCounting.
 *    - Missing scans or missing binaries degrade safely to fallback visual presentation without breaking gameplay.
 * 5. Comprehensive Diagnostics:
 *    - Categorizes all cards (VALID_PLAYABLE, INCOMPLETE_DRAFT, INVALID_INCOMPATIBLE, ID_COLLISION)
 *    - Tracks missing archive records and missing artwork scans.
 */

import { GameViewCard, Department, CardRarity, CardType as UICardType } from '../types';
import { OFFICIAL_SET_1_CARDS } from '../officialSet1';
import { PlayableCardDefinition, CardArtworkPositioning } from './types';
import { normalizeCardRarity, isSupervisorCard } from './cardAccessors';
import { archiveStorage, ArchiveStorage } from './storage';
import { cardArtworkManager, CardArtworkManager } from './cardArtworkManager';
import { 
  cardCompatibilityValidator, 
  CardCompatibilityValidator, 
  CardCompatibilityReport, 
  CardValidationCategory,
  BUILT_IN_CARD_IDS
} from './cardCompatibilityValidator';
import { CardDefinition, CardType as EngineCardType } from '../../engine/state';
import { CANONICAL_ABILITY_CATALOG, AbilityDefinition } from '../../engine/abilities';
import {
  resolveCardArtwork,
  registerLiveCardArtwork,
  clearLiveCardArtworkRegistry,
  resolveLiveCardBackArtwork,
} from './cardArtworkRegistry';
import { formatPlayableCardDisplayName } from './cardDisplayName';
import {
  PERMANENT_IMPORTED_ARCHIVE_IDS,
  PERMANENT_IMPORTED_CARDS,
  getPermanentImportedCardById,
  resolvePermanentImportedArtwork,
} from '../permanentImportedPack';
import {
  SECRET_CARDS,
  getSecretCardPlayableDefinition as getNativeSecretPlayableDef,
} from '../secretCards';
import { secretCardUnlockService } from '../secretCardUnlockService';
import type { LiveCardRecord } from '../../../worker/src/protocol';
import { isBuiltInMultiplayerCardId } from '../../../worker/src/catalog';

export interface BridgeDiagnostics {
  builtInCount: number;
  importedTotalCount: number;
  validPlayableCount: number;
  incompleteDraftCount: number;
  invalidCount: number;
  collisionCount: number;
  missingArchiveRecordCount: number;
  missingArtworkCount: number;
  details: Array<{
    cardId: string;
    displayName: string;
    category: CardValidationCategory;
    isPlayable: boolean;
    errors: string[];
    warnings: string[];
    archiveId: string | null;
    hasArchiveRecord: boolean;
    hasArtwork: boolean;
  }>;
}

export interface ConvertViewOptions {
  loadArtwork?: boolean;
  side?: 'FRONT' | 'BACK';
}

export class CardBridge {
  private storage: ArchiveStorage;
  private artworkManager: CardArtworkManager;
  private validator: CardCompatibilityValidator;
  private readonly includePermanentImportedPack: boolean;
  private cardArchiveMap = new Map<string, string>();
  private cardPositioningMap = new Map<string, CardArtworkPositioning>();
  private livePublishedCards: PlayableCardDefinition[] = [];
  private livePublishedArtUrls = new Map<string, { frontArtUrl: string | null; backArtUrl: string | null }>();

  constructor(
    customStorage?: ArchiveStorage,
    customArtworkManager?: CardArtworkManager,
    customValidator?: CardCompatibilityValidator,
    options?: { includePermanentImportedPack?: boolean }
  ) {
    this.storage = customStorage || archiveStorage;
    this.artworkManager = customArtworkManager || cardArtworkManager;
    this.validator = customValidator || cardCompatibilityValidator;
    this.includePermanentImportedPack =
      options?.includePermanentImportedPack ?? (!customStorage || customStorage === archiveStorage);
  }

  public includesPermanentImportedPack(): boolean {
    return this.includePermanentImportedPack;
  }

  public getPermanentImportedPlayableDefinitions(): PlayableCardDefinition[] {
    const base = PERMANENT_IMPORTED_CARDS.map((p) => JSON.parse(JSON.stringify(p)) as PlayableCardDefinition);
    const seen = new Set(base.map((p) => p.playableCardId));
    for (const live of this.livePublishedCards) {
      if (!seen.has(live.playableCardId)) {
        seen.add(live.playableCardId);
        base.push(JSON.parse(JSON.stringify(live)) as PlayableCardDefinition);
      }
    }
    return base;
  }

  public getPermanentImportedPlayableDefinition(id: string): PlayableCardDefinition | null {
    const found = getPermanentImportedCardById(id) ?? this.getLivePublishedPlayableDefinition(id);
    return found ? JSON.parse(JSON.stringify(found)) : null;
  }

  public getLivePublishedPlayableDefinitions(): PlayableCardDefinition[] {
    return this.livePublishedCards.map((p) => JSON.parse(JSON.stringify(p)) as PlayableCardDefinition);
  }

  public getLivePublishedPlayableDefinition(id: string): PlayableCardDefinition | null {
    if (!id || typeof id !== 'string') return null;
    const trimmed = id.trim();
    if (!trimmed) return null;
    const found = this.livePublishedCards.find((p) => p.playableCardId === trimmed);
    return found ? (JSON.parse(JSON.stringify(found)) as PlayableCardDefinition) : null;
  }

  public getPlayableDefinitionById(id: string): PlayableCardDefinition | null {
    if (!id || typeof id !== 'string') return null;
    return (
      this.getOfficialSet1PlayableDefinition(id) ??
      this.getSecretCardPlayableDefinition(id) ??
      this.getPermanentImportedPlayableDefinition(id) ??
      this.getLivePublishedPlayableDefinition(id)
    );
  }

  public clearLivePublishedCards(): void {
    this.livePublishedCards = [];
    this.livePublishedArtUrls.clear();
    clearLiveCardArtworkRegistry();
  }

  public setLivePublishedCards(records: ReadonlyArray<LiveCardRecord>): void {
    clearLiveCardArtworkRegistry();
    this.livePublishedCards = [];
    this.livePublishedArtUrls.clear();
    if (!Array.isArray(records)) return;

    const seenIds = new Set<string>();
    for (const rec of records) {
      if (!rec || !rec.definition || rec.status === 'DRAFT') continue;
      const rawId = String(rec.playableCardId || rec.definition.playableCardId || '').trim();
      if (!rawId || seenIds.has(rawId)) continue;
      if (isBuiltInMultiplayerCardId(rawId) || BUILT_IN_CARD_IDS.has(rawId)) continue;

      const candidate = {
        ...(JSON.parse(JSON.stringify(rec.definition)) as PlayableCardDefinition),
        playableCardId: rawId,
      };
      if (candidate.isActive === false) continue;

      const report = this.validator.validate(candidate, {
        reservedIds: BUILT_IN_CARD_IDS,
        existingPlayableIds: seenIds,
      });
      if (!report.isPlayable || report.category !== 'VALID_PLAYABLE') {
        continue;
      }

      seenIds.add(rawId);
      this.livePublishedCards.push(candidate);
      this.livePublishedArtUrls.set(rawId, {
        frontArtUrl: rec.frontArtUrl ?? null,
        backArtUrl: rec.backArtUrl ?? null,
      });
      registerLiveCardArtwork(rawId, rec.frontArtUrl ?? null, rec.backArtUrl ?? null);
    }
  }

  public getLivePublishedCardsSync(): GameViewCard[] {
    const result: GameViewCard[] = [];
    const seenIds = new Set<string>();
    for (const playable of this.livePublishedCards) {
      if (playable.isActive === false || seenIds.has(playable.playableCardId)) continue;
      seenIds.add(playable.playableCardId);
      const art = this.livePublishedArtUrls.get(playable.playableCardId);
      const imageUrl = art?.frontArtUrl || resolveCardArtwork(playable.playableCardId) || undefined;
      result.push(this.buildGameViewCardFromPlayable(playable, imageUrl));
    }
    return result;
  }

  public registerCardPositioning(cardId: string, positioning: CardArtworkPositioning): void {
    this.cardPositioningMap.set(cardId, { ...positioning });
  }

  public getCardPositioning(cardId: string): CardArtworkPositioning | undefined {
    return this.cardPositioningMap.get(cardId);
  }

  // ============================================================================
  // 1. BUILT-IN CARD CATALOG
  // ============================================================================

  /**
   * Returns a clean, deep copy of all active official built-in cards (Official Set 1: 26 cards).
   * Retired legacy CARD_LIBRARY cards are excluded from the active catalog.
   */
  public getBuiltInCards(): GameViewCard[] {
    return this.getOfficialSet1Cards();
  }

  /**
   * Synchronously converts all active permanent imported cards into UI GameViewCard
   * objects using bundled public artwork URLs (zero IndexedDB reads).
   */
  public getPermanentImportedCardsSync(): GameViewCard[] {
    if (!this.includePermanentImportedPack) return [];
    const valid: GameViewCard[] = [];
    const seenIds = new Set<string>();
    for (const playable of PERMANENT_IMPORTED_CARDS) {
      if (playable.isActive === false) continue;
      const report = this.validator.validate(playable, {
        reservedIds: BUILT_IN_CARD_IDS,
        existingPlayableIds: seenIds,
      });
      if (!report.isPlayable || report.category !== 'VALID_PLAYABLE') {
        continue;
      }
      seenIds.add(playable.playableCardId);
      if (playable.archiveId) {
        this.cardArchiveMap.set(playable.playableCardId, playable.archiveId);
      }
      const permanentUrl = playable.archiveId
        ? resolvePermanentImportedArtwork(playable.archiveId, 'FRONT')
        : null;
      const imageUrl = permanentUrl || resolveCardArtwork(playable.playableCardId) || undefined;
      valid.push(this.buildGameViewCardFromPlayable(playable, imageUrl));
    }
    return valid;
  }

  /**
   * Returns only the built-in Story-tracked catalog (Official Set 1 + Permanent Imported Pack),
   * excluding live server drops / Slot Machine prize cards.
   */
  public getBaseStoryCatalogSync(): GameViewCard[] {
    const base = [...this.getOfficialSet1Cards(), ...this.getPermanentImportedCardsSync()];
    const seenIds = new Set<string>();
    const deduped: GameViewCard[] = [];
    for (const c of base) {
      const cid = c.templateId || c.id;
      if (!cid || seenIds.has(cid)) continue;
      seenIds.add(cid);
      deduped.push(c);
    }
    return deduped;
  }

  /**
   * Returns the set of IDs belonging to server-published / Slot-Machine-unlocked live cards.
   */
  public getLivePublishedCardIdSet(): ReadonlySet<string> {
    const ids = new Set<string>();
    for (const c of this.getLivePublishedCardsSync()) {
      const cid = c.templateId || c.id;
      if (cid) ids.add(cid);
    }
    return ids;
  }

  /**
   * Returns all static built-in playable cards (Official Set 1 + Permanent Imported Pack)
   * plus any published live cards synchronously without requiring IndexedDB access.
   */
  public getStaticPlayableCatalogSync(): GameViewCard[] {
    const base = [...this.getOfficialSet1Cards(), ...this.getPermanentImportedCardsSync()];
    const seenIds = new Set(base.map((c) => c.templateId || c.id));
    const live = this.getLivePublishedCardsSync().filter((c) => {
      const cid = c.templateId || c.id;
      if (!cid || seenIds.has(cid)) return false;
      seenIds.add(cid);
      return true;
    });
    return [...base, ...live];
  }

  /**
   * Returns an active official built-in or native secret card by its id or templateId, or null if not found.
   */
  public getBuiltInCard(idOrTemplateId: string): GameViewCard | null {
    if (!idOrTemplateId) return null;
    const official = this.getOfficialSet1Cards().find(
      (c) => c.id === idOrTemplateId || c.templateId === idOrTemplateId
    );
    if (official) return official;
    return this.getSecretCard(idOrTemplateId);
  }

  /**
   * Returns all validated permanent native secret card PlayableCardDefinition records.
   */
  public getSecretCardPlayableDefinitions(): PlayableCardDefinition[] {
    return SECRET_CARDS.map((p) => JSON.parse(JSON.stringify(p)));
  }

  /**
   * Finds a native secret PlayableCardDefinition by playableCardId.
   */
  public getSecretCardPlayableDefinition(id: string): PlayableCardDefinition | null {
    return getNativeSecretPlayableDef(id);
  }

  /**
   * Converts a native secret card definition into a validated UI GameViewCard object.
   */
  public getSecretCard(idOrTemplateId: string): GameViewCard | null {
    const playable = getNativeSecretPlayableDef(idOrTemplateId);
    if (!playable) return null;
    const report = this.validator.validate(playable, { allowOfficialPlayable: true });
    if (!report.isPlayable || report.category !== 'VALID_PLAYABLE') {
      return null;
    }
    const artworkUrl = resolveCardArtwork(playable.playableCardId);
    return this.buildGameViewCardFromPlayable(playable, artworkUrl || undefined);
  }

  /**
   * Returns only the native secret cards currently unlocked in persistent storage
   * (or specified override set), keeping undiscovered secret cards completely absent.
   */
  public getUnlockedSecretCards(unlockedIdsOverride?: ReadonlySet<string>): GameViewCard[] {
    const unlockedSet =
      unlockedIdsOverride ?? new Set<string>(secretCardUnlockService.getUnlockedCardIds());
    const result: GameViewCard[] = [];
    for (const playable of SECRET_CARDS) {
      if (!unlockedSet.has(playable.playableCardId)) continue;
      const converted = this.getSecretCard(playable.playableCardId);
      if (converted) result.push(converted);
    }
    return result;
  }

  /**
   * Returns all validated Official Set 1 PlayableCardDefinition records.
   */
  public getOfficialSet1PlayableDefinitions(): PlayableCardDefinition[] {
    return OFFICIAL_SET_1_CARDS.map((p) => JSON.parse(JSON.stringify(p)));
  }

  /**
   * Finds an Official Set 1 PlayableCardDefinition by playableCardId.
   */
  public getOfficialSet1PlayableDefinition(id: string): PlayableCardDefinition | null {
    if (!id) return null;
    const found = OFFICIAL_SET_1_CARDS.find((p) => p.playableCardId === id);
    return found ? JSON.parse(JSON.stringify(found)) : null;
  }

  /**
   * Returns all valid Official Set 1 cards as UI GameViewCard objects.
   */
  public getOfficialSet1Cards(): GameViewCard[] {
    const valid: GameViewCard[] = [];
    for (const playable of OFFICIAL_SET_1_CARDS) {
      const report = this.validator.validate(playable, { allowOfficialPlayable: true });
      if (!report.isPlayable || report.category !== 'VALID_PLAYABLE') {
        continue;
      }
      const keywords = Array.isArray(playable.keywords) ? [...playable.keywords] : [];
      const isGuard = Boolean(
        playable.cardType === 'CHARACTER' &&
          keywords.some((k) => typeof k === 'string' && k.toLowerCase().includes('guard'))
      );
      const normalizedRarity = (normalizeCardRarity(playable.rarity) || 'UNASSIGNED') as CardRarity;
      const rawSubtype = typeof (playable as any).subtype === 'string' ? (playable as any).subtype.trim() : undefined;
      const isSupervisor = isSupervisorCard({
        rarity: normalizedRarity,
        subtype: rawSubtype,
        isSupervisor: (playable as any).isSupervisor,
      });
      const isUnique = Boolean((playable as any).isUnique === true);
      const artworkUrl = resolveCardArtwork(playable.playableCardId);
      valid.push({
        id: playable.playableCardId,
        templateId: playable.playableCardId,
        name: formatPlayableCardDisplayName(playable.playableCardId, playable.displayName),
        cardType: playable.cardType,
        rarity: normalizedRarity,
        department: playable.department,
        shiftCost: Number(playable.shiftCost) || 0,
        attack: Number(playable.attack ?? playable.efficiency) || 0,
        health: Number(playable.health ?? playable.stamina) || 0,
        maxHealth: Number(playable.maxHealth ?? playable.maxStamina ?? playable.health ?? playable.stamina) || 0,
        efficiency: Number(playable.efficiency ?? playable.attack) || 0,
        stamina: Number(playable.stamina ?? playable.health) || 0,
        maxStamina: Number(playable.maxStamina ?? playable.maxHealth ?? playable.stamina ?? playable.health) || 0,
        keywords,
        isGuard,
        isWorkStudy: (playable as any).isWorkStudy,
        isSupervisor: isSupervisor || undefined,
        isUnique: isUnique || undefined,
        subtype: rawSubtype,
        abilityName: playable.abilityName || undefined,
        abilityDesc: playable.abilityDesc || undefined,
        flavor: playable.flavor || '',
        avatarGradient: playable.avatarGradient || this.getDefaultGradient(playable.department),
        iconName: playable.iconName || this.getDefaultIcon(playable.cardType, playable.department),
        imageUrl: artworkUrl || undefined,
      });
    }
    return valid;
  }

  // ============================================================================
  // 2. IMPORTED CARD CATALOG
  // ============================================================================

  /**
   * Loads all imported playable definitions from IndexedDB, validates them,
   * excludes drafts/invalids/collisions, and returns them as GameViewCard array.
   */
  public async getImportedCards(options?: ConvertViewOptions): Promise<GameViewCard[]> {
    const validCards: GameViewCard[] = [];
    const seenIds = new Set<string>();

    // 1. User-imported / edited playable definitions from IndexedDB take precedence
    let playables: PlayableCardDefinition[] = [];
    if (this.includePermanentImportedPack) {
      try {
        playables = await this.storage.getAllPlayableCards();
      } catch {
        playables = [];
      }
    } else {
      playables = await this.storage.getAllPlayableCards();
    }

    for (const playable of playables) {
      if (playable.isActive === false || seenIds.has(playable.playableCardId)) {
        continue;
      }
      const report = this.validator.validate(playable, {
        reservedIds: BUILT_IN_CARD_IDS,
        existingPlayableIds: seenIds,
      });

      if (report.isPlayable && report.category === 'VALID_PLAYABLE') {
        seenIds.add(playable.playableCardId);
        const viewCard = await this.convertPlayableToGameViewCard(playable, options);
        validCards.push(viewCard);
      }
    }

    // 2. Permanent built-in imported content pack fills in any unedited cards
    if (this.includePermanentImportedPack) {
      for (const playable of PERMANENT_IMPORTED_CARDS) {
        if (playable.isActive === false || seenIds.has(playable.playableCardId)) {
          continue;
        }
        const report = this.validator.validate(playable, {
          reservedIds: BUILT_IN_CARD_IDS,
          existingPlayableIds: seenIds,
        });
        if (report.isPlayable && report.category === 'VALID_PLAYABLE') {
          seenIds.add(playable.playableCardId);
          const viewCard = await this.convertPlayableToGameViewCard(playable, options);
          validCards.push(viewCard);
        }
      }
    }

    return validCards;
  }

  /**
   * Loads draft (incomplete) cards from IndexedDB that require further editing
   * before becoming playable in matches.
   */
  public async getDraftCards(): Promise<PlayableCardDefinition[]> {
    const playables = await this.storage.getAllPlayableCards();
    return playables.filter((p) => {
      const report = this.validator.validate(p);
      return report.category === 'INCOMPLETE_DRAFT';
    });
  }

  public getCompatibilityValidator(): CardCompatibilityValidator {
    return this.validator;
  }

  // ============================================================================
  // 3. UNIFIED CATALOG & CARD LOOKUP
  // ============================================================================

  /**
   * Returns the complete unified catalog of playable cards (both built-in and valid imported).
   * Built-in cards are guaranteed to remain first and protected from modification.
   */
  public async getUnifiedPlayableCatalog(options?: ConvertViewOptions): Promise<GameViewCard[]> {
    const builtIn = this.getBuiltInCards();
    const unlockedSecrets = this.getUnlockedSecretCards();
    const imported = await this.getImportedCards(options);
    const base = [...builtIn, ...unlockedSecrets, ...imported];
    const seenIds = new Set(base.map((c) => c.templateId || c.id));
    const live = this.getLivePublishedCardsSync().filter((c) => {
      const cid = c.templateId || c.id;
      if (!cid || seenIds.has(cid)) return false;
      seenIds.add(cid);
      return true;
    });
    return [...base, ...live];
  }

  /**
   * Alias for getUnifiedPlayableCatalog, representing the playable collection.
   */
  public async getCollectionCards(options?: ConvertViewOptions): Promise<GameViewCard[]> {
    return this.getUnifiedPlayableCatalog(options);
  }

  /**
   * Finds any card (built-in or imported) by its templateId, playableCardId, or id.
   * Returns a GameViewCard if valid and found, or null otherwise.
   */
  public async getCardByTemplateOrPlayableId(
    id: string,
    options?: ConvertViewOptions
  ): Promise<GameViewCard | null> {
    if (!id || typeof id !== 'string') return null;

    // 1. Active Official Set 1 search
    const builtIn = this.getBuiltInCard(id);
    if (builtIn) return builtIn;

    // 2. User-imported / edited playable in IndexedDB (takes precedence over permanent pack defaults)
    let playable: PlayableCardDefinition | null = null;
    if (this.includePermanentImportedPack) {
      try {
        playable = await this.storage.getPlayableCard(id);
      } catch {
        playable = null;
      }
    } else {
      playable = await this.storage.getPlayableCard(id);
    }
    if (playable && playable.isActive !== false) {
      const report = this.validator.validate(playable);
      if (report.isPlayable && report.category === 'VALID_PLAYABLE') {
        return this.convertPlayableToGameViewCard(playable, options);
      }
    }

    // 3. Permanent built-in imported pack fallback
    if (this.includePermanentImportedPack) {
      const permanentRaw = getPermanentImportedCardById(id);
      const permanent = permanentRaw
        ? (JSON.parse(JSON.stringify(permanentRaw)) as PlayableCardDefinition)
        : null;
      if (permanent && permanent.isActive !== false) {
        const permReport = this.validator.validate(permanent);
        if (permReport.isPlayable && permReport.category === 'VALID_PLAYABLE') {
          return this.convertPlayableToGameViewCard(permanent, options);
        }
      }
    }

    // 4. Live published cards fallback
    const livePlayable = this.getLivePublishedPlayableDefinition(id);
    if (livePlayable && livePlayable.isActive !== false) {
      const liveReport = this.validator.validate(livePlayable, {
        reservedIds: BUILT_IN_CARD_IDS,
      });
      if (liveReport.isPlayable && liveReport.category === 'VALID_PLAYABLE') {
        const art = this.livePublishedArtUrls.get(livePlayable.playableCardId);
        const side = options?.side || 'FRONT';
        const imageUrl =
          options?.loadArtwork === false
            ? undefined
            : side === 'BACK'
              ? art?.backArtUrl || resolveLiveCardBackArtwork(livePlayable.playableCardId) || undefined
              : art?.frontArtUrl || resolveCardArtwork(livePlayable.playableCardId) || undefined;
        return this.buildGameViewCardFromPlayable(livePlayable, imageUrl);
      }
    }

    return null;
  }

  // ============================================================================
  // 4. CARD CONVERSIONS
  // ============================================================================

  /**
   * Converts a PlayableCardDefinition into a UI GameViewCard representation.
   * Resolves artwork object URL via CardArtworkManager if requested and available.
   */
  public async convertPlayableToGameViewCard(
    playable: PlayableCardDefinition,
    options?: ConvertViewOptions
  ): Promise<GameViewCard> {
    const shouldLoadArtwork = options?.loadArtwork !== false;
    const side = options?.side || 'FRONT';

    let imageUrl: string | undefined = undefined;
    if (playable.archiveId) {
      this.cardArchiveMap.set(playable.playableCardId, playable.archiveId);
    }
    if (shouldLoadArtwork && playable.archiveId) {
      const acquiredUrl = await this.artworkManager.acquireArtworkUrl(playable.archiveId, side);
      if (acquiredUrl) {
        imageUrl = acquiredUrl;
      } else {
        const permanentUrl = resolvePermanentImportedArtwork(playable.archiveId, side);
        if (permanentUrl) {
          imageUrl = permanentUrl;
        }
      }
    }

    if (!imageUrl && side === 'FRONT') {
      const registeredArt = resolveCardArtwork(playable.playableCardId);
      if (registeredArt) {
        imageUrl = registeredArt;
      }
    } else if (!imageUrl && side === 'BACK') {
      const liveBackArt = resolveLiveCardBackArtwork(playable.playableCardId);
      if (liveBackArt) {
        imageUrl = liveBackArt;
      }
    }

    return this.buildGameViewCardFromPlayable(playable, imageUrl);
  }

  private buildGameViewCardFromPlayable(
    playable: PlayableCardDefinition,
    imageUrl?: string
  ): GameViewCard {
    const keywords = Array.isArray(playable.keywords) ? [...playable.keywords] : [];
    const isGuard = Boolean(
      playable.cardType === 'CHARACTER' &&
        keywords.some((k) => typeof k === 'string' && k.toLowerCase().includes('guard'))
    );

    if (playable.artworkPositioning) {
      this.registerCardPositioning(playable.playableCardId, playable.artworkPositioning);
    }

    const normalizedRarity = (normalizeCardRarity(playable.rarity) || 'UNASSIGNED') as CardRarity;
    const rawSubtype = typeof (playable as any).subtype === 'string' ? (playable as any).subtype.trim() : undefined;
    const isSupervisor =
      isSupervisorCard({
        rarity: normalizedRarity,
        subtype: rawSubtype,
        isSupervisor: (playable as any).isSupervisor,
      }) ||
      (playable.source !== 'OFFICIAL' &&
        (playable as any).isSupervisor === undefined &&
        !rawSubtype &&
        String(playable.rarity || '').trim().toUpperCase() === 'SUPERVISOR');
    const isUnique = Boolean((playable as any).isUnique === true);

    return {
      id: playable.playableCardId,
      templateId: playable.playableCardId,
      archiveId: playable.archiveId || undefined,
      sourceCardId: playable.archiveId || playable.playableCardId,
      name: formatPlayableCardDisplayName(playable.playableCardId, playable.displayName),
      cardType: playable.cardType,
      rarity: normalizedRarity,
      department: playable.department,
      shiftCost: Number(playable.shiftCost) || 0,
      attack: Number(playable.attack !== undefined ? playable.attack : playable.efficiency) || 0,
      health: Number(playable.health !== undefined ? playable.health : playable.stamina) || 0,
      maxHealth: Number(playable.maxHealth !== undefined ? playable.maxHealth : (playable.maxStamina || playable.health || playable.stamina)) || 0,
      efficiency: Number(playable.efficiency !== undefined ? playable.efficiency : playable.attack) || 0,
      stamina: Number(playable.stamina !== undefined ? playable.stamina : playable.health) || 0,
      maxStamina: Number(playable.maxStamina || playable.maxHealth || playable.stamina || playable.health) || 0,
      influence: playable.influence !== undefined ? Number(playable.influence) : undefined,
      keywords,
      isGuard,
      isWorkStudy: (playable as any).isWorkStudy,
      isSupervisor: isSupervisor || undefined,
      isUnique: isUnique || undefined,
      subtype: isSupervisor && !rawSubtype ? 'SUPERVISOR' : rawSubtype,
      abilityName: playable.abilityName || undefined,
      abilityDesc: playable.abilityDesc || undefined,
      flavor: playable.flavor || '',
      avatarGradient: playable.avatarGradient || this.getDefaultGradient(playable.department),
      iconName: playable.iconName || this.getDefaultIcon(playable.cardType, playable.department),
      imageUrl,
      artworkPositioning: playable.artworkPositioning ? { ...playable.artworkPositioning } : undefined,
    };
  }

  /**
   * Converts a PlayableCardDefinition into an authoritative engine CardDefinition.
   * Validates the card against engine rules and schemas first.
   * Throws an Error if the card is incomplete, invalid, or collides with reserved IDs.
   * Guaranteed ZERO modification to CANONICAL_CARD_REGISTRY.
   */
  public convertPlayableToEngineCardDefinition(
    playable: PlayableCardDefinition
  ): CardDefinition {
    const report = this.validator.validate(
      playable,
      playable.source === 'OFFICIAL' ? { allowOfficialPlayable: true } : undefined
    );
    if (!report.isPlayable || !report.engineCardDefinition) {
      throw new Error(
        `Card '${playable.playableCardId}' cannot be converted to engine CardDefinition: ${report.errors.join('; ')}`
      );
    }
    report.engineCardDefinition.name = formatPlayableCardDisplayName(
      playable.playableCardId,
      report.engineCardDefinition.name
    );

    // Return a decoupled clone
    return JSON.parse(JSON.stringify(report.engineCardDefinition));
  }

  /**
   * Converts a built-in GameViewCard (from CARD_LIBRARY) to an engine CardDefinition.
   * Maps abilities against CANONICAL_ABILITY_CATALOG and keywords to engine flags.
   */
  public convertBuiltInToEngineCardDefinition(builtIn: GameViewCard): CardDefinition {
    if (!builtIn || !builtIn.templateId) {
      throw new Error('Built-in card must have a valid templateId.');
    }

    const keywords = Array.isArray(builtIn.keywords) ? builtIn.keywords : [];
    const isFrontDeskGuard = Boolean(
      builtIn.isGuard || keywords.some((k) => k.toLowerCase().includes('guard'))
    );
    const isRush = keywords.some((k) => k.toLowerCase().includes('rush'));
    const isFirstResponder = keywords.some((k) => k.toLowerCase().includes('first responder'));
    const isInfiltration = keywords.some((k) => k.toLowerCase().includes('infiltration'));

    // Prefer explicit abilityId lookup over name matching to avoid ambiguous names
    let matchedAbility: AbilityDefinition | undefined = undefined;
    const explicitAbilityId = (builtIn as any).abilityId;
    if (explicitAbilityId && CANONICAL_ABILITY_CATALOG[explicitAbilityId]) {
      matchedAbility = CANONICAL_ABILITY_CATALOG[explicitAbilityId];
    } else if (builtIn.abilityName) {
      const normName = builtIn.abilityName.trim().toLowerCase();
      matchedAbility = Object.values(CANONICAL_ABILITY_CATALOG).find(
        (a) => a.name.trim().toLowerCase() === normName
      );
    }

    let finalAbility: AbilityDefinition | undefined = undefined;
    if (matchedAbility) {
      finalAbility = { ...matchedAbility };
      if (builtIn.abilityPrimaryValue !== undefined) {
        finalAbility.primaryValue = builtIn.abilityPrimaryValue;
      }
    }

    const equipKeywords = [...keywords];
    if (builtIn.abilityName && !equipKeywords.some(k => k.toLowerCase() === builtIn.abilityName!.toLowerCase())) {
      equipKeywords.push(builtIn.abilityName);
    }
    if (builtIn.isGuard && !equipKeywords.some(k => k.toLowerCase().includes('guard'))) {
      equipKeywords.push('Front Desk Guard');
    }

    const normalizedBuiltInRarity = (normalizeCardRarity(builtIn.rarity) || builtIn.rarity) as CardRarity;
    const isSupervisor = isSupervisorCard({
      rarity: normalizedBuiltInRarity,
      subtype: builtIn.subtype,
      isSupervisor: builtIn.isSupervisor,
    });
    const isFaculty = builtIn.subtype === 'FACULTY' || (builtIn.keywords && builtIn.keywords.includes('Tenured Immunity'));
    const isWorkStudy = builtIn.cardType === 'CHARACTER' && !isSupervisor && !isFaculty && (builtIn.isWorkStudy === true || builtIn.subtype === 'WORK_STUDY');
    const subtype = builtIn.cardType === 'CHARACTER'
      ? (isSupervisor ? 'SUPERVISOR' : (isFaculty ? 'FACULTY' : (isWorkStudy ? 'WORK_STUDY' : undefined)))
      : undefined;

    const cardDef: CardDefinition = {
      id: builtIn.templateId,
      name: builtIn.name,
      cardType: builtIn.cardType as EngineCardType,
      rarity: normalizedBuiltInRarity,
      isWorkStudy,
      ...(isSupervisor ? { isSupervisor: true } : {}),
      ...(builtIn.isUnique === true ? { isUnique: true } : {}),
      subtype,
      baseCost: builtIn.shiftCost,
      attack: builtIn.cardType === 'CHARACTER' ? (builtIn.attack ?? builtIn.efficiency) : 0,
      health: builtIn.cardType === 'CHARACTER' ? (builtIn.health ?? builtIn.stamina) : 0,
      maxHealth: builtIn.cardType === 'CHARACTER' ? (builtIn.maxHealth ?? builtIn.maxStamina ?? builtIn.health ?? builtIn.stamina) : 0,
      efficiency: builtIn.cardType === 'CHARACTER' ? (builtIn.efficiency ?? builtIn.attack ?? 0) : 0,
      stamina: builtIn.cardType === 'CHARACTER' ? (builtIn.stamina ?? builtIn.health ?? 0) : 0,
      maxStamina: builtIn.cardType === 'CHARACTER' ? (builtIn.maxStamina ?? builtIn.maxHealth ?? builtIn.stamina ?? builtIn.health ?? 0) : 0,
      staminaBuffer: builtIn.cardType === 'CHARACTER' ? (builtIn.staminaBuffer ?? 0) : 0,
      isBuffered: builtIn.cardType === 'CHARACTER' ? Boolean(builtIn.isBuffered || (builtIn.staminaBuffer && builtIn.staminaBuffer > 0)) : false,
      isFrontDeskGuard,
      isRush,
      isFirstResponder,
      isInfiltration,
      hasOnDeployAbility: finalAbility
        ? finalAbility.trigger === 'ON_DEPLOY' || finalAbility.trigger === 'ON_PLAY'
        : false,
      abilities: finalAbility ? [finalAbility] : [],
      equipmentBonus:
        builtIn.cardType === 'EQUIPMENT'
          ? {
              efficiency: builtIn.efficiency,
              maxStamina: builtIn.maxStamina,
              stamina: builtIn.stamina,
              grantedKeywords: equipKeywords,
            }
          : undefined,
    };

    return cardDef;
  }

  // ============================================================================
  // 5. DIAGNOSTICS & AUDITING
  // ============================================================================

  /**
   * Computes a full diagnostic summary of all cards in the system:
   * tallies built-ins, valid imported cards, drafts, invalids, collisions,
   * missing archive records, and missing scans.
   */
  public async getDiagnostics(): Promise<BridgeDiagnostics> {
    const builtInCards = this.getBuiltInCards();
    let storagePlayables: PlayableCardDefinition[] = [];
    if (this.includePermanentImportedPack) {
      try {
        storagePlayables = await this.storage.getAllPlayableCards();
      } catch {
        storagePlayables = [];
      }
    } else {
      storagePlayables = await this.storage.getAllPlayableCards();
    }

    const playables: PlayableCardDefinition[] = [];
    const permanentIds = new Set<string>();
    if (this.includePermanentImportedPack) {
      for (const perm of PERMANENT_IMPORTED_CARDS) {
        playables.push(perm);
        permanentIds.add(perm.playableCardId);
      }
    }
    for (const sp of storagePlayables) {
      if (!permanentIds.has(sp.playableCardId)) {
        playables.push(sp);
      }
    }

    let validPlayableCount = 0;
    let incompleteDraftCount = 0;
    let invalidCount = 0;
    let collisionCount = 0;
    let missingArchiveRecordCount = 0;
    let missingArtworkCount = 0;

    const seenIds = new Set<string>();
    const details: BridgeDiagnostics['details'] = [];

    for (const playable of playables) {
      const isPermanent = permanentIds.has(playable.playableCardId);
      const report = isPermanent
        ? this.validator.validate(playable, {
            reservedIds: BUILT_IN_CARD_IDS,
            existingPlayableIds: seenIds,
          })
        : await this.validator.validateWithStorage(playable, {
            reservedIds: BUILT_IN_CARD_IDS,
            existingPlayableIds: seenIds,
          });

      const archiveId = playable.archiveId || '';
      const hasPermanentArchive =
        isPermanent && Boolean(archiveId) && PERMANENT_IMPORTED_ARCHIVE_IDS.has(archiveId);
      const hasPermanentArt =
        isPermanent && Boolean(archiveId) && Boolean(resolvePermanentImportedArtwork(archiveId, 'FRONT'));
      const hasArchiveRecord = isPermanent ? hasPermanentArchive : (report as any).hasArchiveRecord;
      const hasArtwork = isPermanent ? hasPermanentArt : (report as any).hasArtwork;

      if (report.collisionDetected) {
        collisionCount++;
      } else {
        seenIds.add(playable.playableCardId);
      }

      switch (report.category) {
        case 'VALID_PLAYABLE':
          validPlayableCount++;
          break;
        case 'INCOMPLETE_DRAFT':
          incompleteDraftCount++;
          break;
        case 'ID_COLLISION':
          // Collision already counted
          break;
        case 'INVALID_INCOMPATIBLE':
        default:
          invalidCount++;
          break;
      }

      if (playable.archiveId && !hasArchiveRecord) {
        missingArchiveRecordCount++;
      }
      if (playable.archiveId && !hasArtwork) {
        missingArtworkCount++;
      }

      details.push({
        cardId: playable.playableCardId,
        displayName: formatPlayableCardDisplayName(playable.playableCardId, playable.displayName),
        category: report.category,
        isPlayable: report.isPlayable,
        errors: report.errors,
        warnings: report.warnings,
        archiveId: playable.archiveId,
        hasArchiveRecord,
        hasArtwork,
      });
    }

    return {
      builtInCount: builtInCards.length,
      importedTotalCount: playables.length,
      validPlayableCount,
      incompleteDraftCount,
      invalidCount,
      collisionCount,
      missingArchiveRecordCount,
      missingArtworkCount,
      details,
    };
  }

  // ============================================================================
  // 6. ARTWORK LEASE DELEGATION
  // ============================================================================

  /**
   * Explicitly acquires an artwork lease for an archive scan.
   */
  public async acquireArtwork(archiveId: string, side: 'FRONT' | 'BACK' = 'FRONT'): Promise<string | null> {
    return this.artworkManager.acquireArtworkUrl(archiveId, side);
  }

  /**
   * Retrieves the archive ID associated with a playable card ID, if known.
   */
  public getArchiveIdForCard(cardId: string): string | null {
    return this.cardArchiveMap.get(cardId) || null;
  }

  /**
   * Explicitly registers a stable mapping between a cardDefId / playableCardId and an archiveId.
   * Ensures physical artwork leases resolve correctly during match execution.
   */
  public registerCardArchiveMapping(cardId: string, archiveId: string): void {
    if (cardId && archiveId) {
      this.cardArchiveMap.set(cardId, archiveId);
    }
  }

  /**
   * Explicitly releases an artwork lease for an archive scan.
   */
  public releaseArtwork(archiveId: string, side: 'FRONT' | 'BACK' = 'FRONT'): void {
    this.artworkManager.releaseArtworkUrl(archiveId, side);
  }

  /**
   * Revokes all active artwork object URLs in memory.
   */
  public releaseAllArtwork(): void {
    this.artworkManager.revokeAll();
  }

  // ============================================================================
  // 7. INTERNAL UTILITIES
  // ============================================================================

  private cloneGameViewCard(card: GameViewCard): GameViewCard {
    const artworkUrl = resolveCardArtwork(card.templateId || card.id, card.imageUrl);
    const normalizedRarity = (normalizeCardRarity(card.rarity) || 'UNASSIGNED') as CardRarity;
    return {
      ...card,
      rarity: normalizedRarity,
      isUnique: card.isUnique === true ? true : undefined,
      imageUrl: artworkUrl || card.imageUrl,
      artworkPositioning: card.artworkPositioning ? { ...card.artworkPositioning } : undefined,
      keywords: [...card.keywords],
      attachments: card.attachments ? [...card.attachments] : undefined,
    };
  }

  private getDefaultGradient(dept: Department): string {
    switch (dept) {
      case 'TECH':
        return 'from-amber-600 to-amber-900';
      case 'BOOKING':
        return 'from-blue-600 to-cyan-900';
      case 'FACILITIES':
        return 'from-stone-600 to-slate-900';
      case 'ADMIN':
        return 'from-rose-700 to-red-950';
      case 'CHAOS':
        return 'from-red-600 to-orange-950';
      default:
        return 'from-slate-600 to-slate-900';
    }
  }

  private getDefaultIcon(cardType: UICardType, dept: Department): string {
    if (cardType === 'INCIDENT') return 'Flame';
    if (cardType === 'EQUIPMENT') return 'Shield';
    if (cardType === 'POLICY') return 'ScrollText';
    switch (dept) {
      case 'TECH':
        return 'Wrench';
      case 'BOOKING':
        return 'Calendar';
      case 'FACILITIES':
        return 'Hammer';
      case 'ADMIN':
        return 'Clipboard';
      case 'CHAOS':
        return 'AlertTriangle';
      default:
        return 'User';
    }
  }
}

// Global card bridge singleton instance
export const cardBridge = new CardBridge();
