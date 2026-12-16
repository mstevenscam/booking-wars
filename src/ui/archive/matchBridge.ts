/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 3D: Match Initialization & Gameplay Integration Bridge
 * 
 * Strict Guarantees:
 * 1. Connects validated Stage 3C saved rosters to the pure TypeScript engine.
 * 2. Enforces pre-launch validation: 30 cards, max 2 copies, max 1 supervisor,
 *    and valid physical archive records. Missing, draft, or invalid cards block launch.
 * 3. Match-Specific Registry Boundary: Card definitions are supplied to engine instances
 *    strictly via state.cardRegistry in createInitialGameState. CANONICAL_CARD_REGISTRY is NEVER mutated.
 * 4. Multi-Copy Physical Identity: Distinct instance IDs (e.g. inst_p1_cardId_1) resolve
 *    to identical stable cardDefId definitions without ID replacement.
 * 5. Artwork Lifecycle: Transient object URL leases are acquired on match launch and
 *    released upon match completion or disposal. Reference counting protects other consumers.
 * 6. Pure Engine Isolation: Zero modifications to src/engine/. Zero browser storage in engine.
 */

import { 
  GameState, 
  CardDefinition, 
  createInitialGameState, 
  StartingCompensationConfig,
  lookupCardDefinition,
  CardType as EngineCardType,
  CombatTarget,
  MAX_BATTLEFIELD_CAPACITY,
  calculateVisibleSlotCount
} from '../../engine/state';
import { 
  executeAction, 
  GameEngineAction,
  calculateDeployTax,
} from '../../engine/actions';
import { AbilityTarget, getLegalAbilityTargets } from '../../engine/abilities';
import {
  formatAbilityCueSummary,
  classifyAbilityCueCategory,
} from '../animation/combatPresentation';
import { 
  advanceToNextPhase,
  prevalidateIncidentPlayTargets,
} from '../../engine/turn_manager';
import { 
  VisualGameState, 
  GameViewCard, 
  CardRarity,
  AttachedEquipmentView,
  BattlefieldSlotView, 
  QueueTicketView, 
  CombatEventLog,
  AbilityTriggerCueView,
  PendingDecisionView,
  TurnPhase,
  AIDifficulty,
  BattlefieldTheme,
  BattlefieldSelection
} from '../types';
import { CardBridge, cardBridge } from './cardBridge';
import { ArchiveStorage, archiveStorage } from './storage';
import { CardArtworkManager, cardArtworkManager } from './cardArtworkManager';
import { SavedDeck, SavedDeckCardEntry, SavedDeckService, savedDeckService } from './savedDeckService';
import { PlayableCardDefinition } from './types';
import { resolveCardArtwork } from './cardArtworkRegistry';
import { formatPlayableCardDisplayName } from './cardDisplayName';
import {
  normalizeCardRarity,
  isSupervisorCard,
  getCardCopyIdentity,
  isWorkStudyClassification,
} from './cardAccessors';
import { defaultMockController } from '../mock_controller';
import { executeAIOpponentTurn, getNextAIAction, AITurnResult, AIActionStep, resolvePendingDecisionIfNeeded } from './aiOpponent';
import { aiDeckBuilder, AIDeckDiagnostics } from './aiDeckBuilder';
import { BUILT_IN_CARD_IDS } from './cardCompatibilityValidator';
import {
  resolveGlobalCardAvailability,
  validateDeckAgainstGlobalAvailability,
} from '../story/storyCardAvailability';
import type { StoryProgressService } from '../story/storyProgressService';

export type { AITurnResult, AIActionStep, AIDeckDiagnostics };

export interface MatchDeckManifestEntry {
  cardId: string;
  templateId: string;
  name: string;
  cardType: string;
  rarity: string;
  source: 'OFFICIAL' | 'IMPORTED';
  quantity: number;
  department: string;
  shiftCost: number;
  eligible: boolean;
}

export interface MatchSideManifest {
  owner: 'HUMAN' | 'AI';
  deckId: string;
  deckName: string;
  newlyGenerated: boolean;
  generationPathway: string;
  seed: number | null;
  totalCards: number;
  supervisorCount: number;
  nonSupervisorCount: number;
  uniqueNonSupervisorCount: number;
  maxCopiesFound: number;
  importedCardCount: number;
  officialCardCount: number;
  legalityChecks: {
    exact30Cards: boolean;
    exact1Supervisor: boolean;
    exact29NonSupervisors: boolean;
    max2CopiesPerTitle: boolean;
    min15UniqueNonSupervisors: boolean;
    allPassed: boolean;
  };
  cards: MatchDeckManifestEntry[];
  excludedCards?: Array<{ cardId: string; name: string; reason: string }>;
}

export interface MatchManifestSnapshot {
  matchId: string;
  capturedAt: string;
  prngSeed: number;
  difficulty: AIDifficulty;
  battlefieldTheme: BattlefieldTheme;
  p1: MatchSideManifest;
  p2: MatchSideManifest;
}

// ============================================================================
// 1. MATCH ROSTER VALIDATION TYPES
// ============================================================================

export interface MatchRosterValidationReport {
  valid: boolean;
  deckId: string;
  deckName: string;
  totalCards: number;
  supervisorCount: number;
  errors: string[];
  missingCardIds: string[];
  draftCardIds: string[];
  resolvedDeckDefs?: CardDefinition[];
  playableCards?: Map<string, PlayableCardDefinition>;
}

export interface MatchLaunchResult {
  success: boolean;
  matchId?: string;
  error?: string;
  validationReport?: MatchRosterValidationReport;
  gameState?: GameState;
  visualState?: VisualGameState;
  leasedArchiveIds: string[];
}

function createMatchSessionToken(): string {
  try {
    const cryptoObj = globalThis.crypto;
    if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
      const bytes = cryptoObj.getRandomValues(new Uint32Array(2));
      return `${bytes[0].toString(36)}${bytes[1].toString(36)}`.slice(0, 8);
    }
  } catch {
    // Fallback when globalThis.crypto is unavailable
  }
  return Math.random().toString(36).slice(2, 10).padEnd(8, '0');
}

const MATCH_ID_SESSION_TOKEN = createMatchSessionToken();
let matchIdSequence = 0;

/**
 * Generates a collision-resistant unique match ID combining a per-session token,
 * base36 timestamp, monotonic sequence counter, and per-call random suffix.
 */
export function generateUniqueMatchId(prefix = 'bw-match'): string {
  const cleanPrefix =
    prefix
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'bw-match';
  matchIdSequence += 1;
  const ts = Date.now().toString(36);
  const entropy = Math.floor(Math.random() * 0x10000)
    .toString(36)
    .padStart(3, '0');
  return `${cleanPrefix}-${MATCH_ID_SESSION_TOKEN}-${ts}-${matchIdSequence}-${entropy}`;
}

// ============================================================================
// 2. MATCH ROSTER VALIDATOR
// ============================================================================

/**
 * Validates a saved deck against authoritative tournament and engine requirements:
 * 1. Exactly 30 cards total.
 * 2. At most 2 copies of any unique card ID.
 * 3. At most 1 Supervisor card per deck.
 * 4. Every referenced card definition must exist in the card catalog.
 * 5. Missing imported cards block match launch (retaining original stable IDs).
 * 6. Incomplete draft or incompatible imported cards block match launch.
 * 7. Zero silent substitutions or removals.
 */
export async function validateRosterForMatch(
  savedDeck: SavedDeck,
  bridge: CardBridge = cardBridge,
  storage: ArchiveStorage = archiveStorage
): Promise<MatchRosterValidationReport> {
  const errors: string[] = [];
  const missingCardIds: string[] = [];
  const draftCardIds: string[] = [];
  const playableCards = new Map<string, PlayableCardDefinition>();

  if (!savedDeck || !Array.isArray(savedDeck.cards)) {
    return {
      valid: false,
      deckId: savedDeck?.id || 'unknown',
      deckName: savedDeck?.name || 'Invalid Roster',
      totalCards: 0,
      supervisorCount: 0,
      errors: ['Roster payload is empty or invalid.'],
      missingCardIds: [],
      draftCardIds: [],
    };
  }

  let totalCards = 0;
  let supervisorCount = 0;
  const cardCounts: Record<string, number> = {};
  const sourceCounts: Record<string, number> = {};
  const sourceSupCounts: Record<string, number> = {};
  const sourceWsCounts: Record<string, number> = {};
  const resolvedDefs: CardDefinition[] = [];

  // Pre-load all available imported playables to resolve physical assets
  // Permanent built-in imported cards provide defaults; valid IndexedDB edits take precedence
  const playableMap = new Map<string, PlayableCardDefinition>();
  if (bridge.includesPermanentImportedPack()) {
    for (const p of bridge.getPermanentImportedPlayableDefinitions()) {
      playableMap.set(p.playableCardId, p);
    }
  }
  let allPlayables: PlayableCardDefinition[] = [];
  if (bridge.includesPermanentImportedPack()) {
    try {
      allPlayables = await storage.getAllPlayableCards();
    } catch {
      allPlayables = [];
    }
  } else {
    allPlayables = await storage.getAllPlayableCards();
  }
  for (const p of allPlayables) {
    if (p && p.isActive !== false) {
      playableMap.set(p.playableCardId, p);
    }
  }

  for (const entry of savedDeck.cards) {
    if (!entry || typeof entry.cardId !== 'string' || entry.cardId.trim() === '') {
      errors.push('Roster contains an empty or invalid card reference.');
      continue;
    }

    const cardId = entry.cardId.trim();
    const quantity = Math.floor(Number(entry.quantity) || 0);

    if (quantity <= 0) {
      continue; // Skip zero-quantity records
    }

    totalCards += quantity;
    cardCounts[cardId] = (cardCounts[cardId] || 0) + quantity;

    if (quantity > 2) {
      errors.push(`Card '${cardId}' exceeds the 2-copy tournament limit (${quantity} copies found).`);
    }

    // 1. Check if card is an active Official Set 1 or native Secret PlayableCardDefinition
    const officialPlayable =
      bridge.getOfficialSet1PlayableDefinition(cardId) ??
      bridge.getSecretCardPlayableDefinition(cardId);
    if (officialPlayable) {
      const report = bridge.getCompatibilityValidator().validate(officialPlayable, {
        allowOfficialPlayable: true,
      });
      if (!report.isPlayable || report.category !== 'VALID_PLAYABLE') {
        errors.push(
          `Official card '${cardId}' ('${officialPlayable.displayName}') is incompatible with the game engine: ${report.errors.join('; ')}`
        );
        continue;
      }
      const officialSup = isSupervisorCard({
        rarity: officialPlayable.rarity,
        subtype: (officialPlayable as any).subtype,
        isSupervisor: (officialPlayable as any).isSupervisor,
      });
      if (officialSup) {
        supervisorCount += quantity;
      }
      const officialSourceId = getCardCopyIdentity(officialPlayable);
      if (officialSourceId) {
        sourceCounts[officialSourceId] = (sourceCounts[officialSourceId] || 0) + quantity;
        if (officialSup) {
          sourceSupCounts[officialSourceId] = (sourceSupCounts[officialSourceId] || 0) + quantity;
        } else if (isWorkStudyClassification(officialPlayable)) {
          sourceWsCounts[officialSourceId] = (sourceWsCounts[officialSourceId] || 0) + quantity;
        }
      }
      try {
        const engineDef = bridge.convertPlayableToEngineCardDefinition(officialPlayable);
        if (!(engineDef as any).department && officialPlayable.department) {
          (engineDef as any).department = officialPlayable.department;
        }
        for (let q = 0; q < quantity; q++) {
          resolvedDefs.push(engineDef);
        }
      } catch (err) {
        errors.push(`Failed to convert Official Set 1 card '${cardId}': ${err instanceof Error ? err.message : String(err)}`);
      }
      continue;
    }

    // 2. Check if card is an imported physical card
    const playable = playableMap.get(cardId);
    if (!playable) {
      missingCardIds.push(cardId);
      errors.push(
        `Card '${cardId}' (${quantity} copy/copies) is missing from the local physical archive. Missing cards block match launch.`
      );
      continue;
    }

    // Validate imported card compatibility
    const report = bridge.getCompatibilityValidator().validate(playable);
    if (!playable.isActive || report.category === 'INCOMPLETE_DRAFT') {
      draftCardIds.push(cardId);
      errors.push(
        `Card '${cardId}' ('${playable.displayName || 'Untitled'}') is an incomplete draft or inactive and cannot be deployed to a match.`
      );
      continue;
    }

    if (!report.isPlayable || report.category !== 'VALID_PLAYABLE') {
      errors.push(
        `Card '${cardId}' ('${playable.displayName || 'Untitled'}') is incompatible with the game engine: ${report.errors.join('; ')}`
      );
      continue;
    }

    if (isSupervisorCard({
      rarity: playable.rarity,
      subtype: (playable as any).subtype,
      isSupervisor: (playable as any).isSupervisor,
    })) {
      supervisorCount += quantity;
      const src = getCardCopyIdentity(playable);
      if (src) {
        sourceSupCounts[src] = (sourceSupCounts[src] || 0) + quantity;
      }
    } else if (isWorkStudyClassification(playable)) {
      const src = getCardCopyIdentity(playable);
      if (src) {
        sourceWsCounts[src] = (sourceWsCounts[src] || 0) + quantity;
      }
    }
    const playableSrc = getCardCopyIdentity(playable);
    if (playableSrc) {
      sourceCounts[playableSrc] = (sourceCounts[playableSrc] || 0) + quantity;
    }

    try {
      const engineDef = bridge.convertPlayableToEngineCardDefinition(playable);
      if (!(engineDef as any).department && playable.department) {
        (engineDef as any).department = playable.department;
      }
      playableCards.set(cardId, playable);
      for (let q = 0; q < quantity; q++) {
        resolvedDefs.push(engineDef);
      }
    } catch (err) {
      errors.push(`Failed to convert imported card '${cardId}': ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // Enforce summed 2-copy per-card, 2-copy per-source, and narrow Option A limits
  for (const [cid, count] of Object.entries(cardCounts)) {
    if (count > 2) {
      errors.push(`Card '${cid}' exceeds the 2-copy tournament limit (${count} total copies found).`);
    }
  }
  for (const [src, count] of Object.entries(sourceCounts)) {
    if (count > 2) {
      errors.push(`Source card '${src}' exceeds the 2-copy combined variation limit (${count} total copies found).`);
    }
    if ((sourceSupCounts[src] || 0) > 0 && (sourceWsCounts[src] || 0) > 0) {
      errors.push(
        `Source card '${src}' cannot combine a Supervisor variation with a Work Study variation in the same deck.`
      );
    }
  }

  // Enforce 30-card tournament requirement
  if (totalCards !== 30) {
    errors.push(`Deck must contain exactly 30 cards (found ${totalCards}).`);
  }

  // Enforce maximum 1 Supervisor limit
  if (supervisorCount > 1) {
    errors.push(`Deck contains ${supervisorCount} Supervisor cards (maximum 1 allowed per deck).`);
  }

  const valid = errors.length === 0 && resolvedDefs.length === 30;

  return {
    valid,
    deckId: savedDeck.id,
    deckName: savedDeck.name,
    totalCards,
    supervisorCount,
    errors,
    missingCardIds,
    draftCardIds,
    resolvedDeckDefs: valid ? resolvedDefs : undefined,
    playableCards: valid ? playableCards : undefined,
  };
}

// ============================================================================
// 3. STANDARD TOURNAMENT OPPONENT ROSTER
// ============================================================================

/**
 * Official 30-card composition specification for Maya Warden's Compliance Department Roster.
 * Exactly 1 Supervisor + 14 pairs of non-Supervisors (28 cards) + 1 single non-Supervisor (1 card) = 30 cards.
 * All entries resolve strictly to official definitions in CARD_LIBRARY.
 */
export const STANDARD_COMPLIANCE_ROSTER_SPEC: Array<{ templateId: string; count: number }> = [
  { templateId: 'bw-s1-002', count: 1 }, // Supervisor: Marcus Vance, Systems Architect (Admin)
  { templateId: 'bw-s1-006', count: 2 }, // Work Study: Cage Barcode Runner (Admin)
  { templateId: 'bw-s1-007', count: 2 }, // Work Study: Waitlist Courier (Booking)
  { templateId: 'bw-s1-008', count: 2 }, // Faculty: Prof Julian Vance (Facilities)
  { templateId: 'bw-s1-010', count: 2 }, // Equipment: Laminated Pass Holder (Admin)
  { templateId: 'bw-s1-011', count: 2 }, // Equipment: Sandbagged C-Stand Harness (Facilities)
  { templateId: 'bw-s1-012', count: 2 }, // Equipment: Coiled XLR Boom Lead (Tech)
  { templateId: 'bw-s1-013', count: 2 }, // Equipment: Master Override Keycard (Booking)
  { templateId: 'bw-s1-014', count: 2 }, // Equipment: Expedited Dolly Rig (Admin)
  { templateId: 'bw-s1-015', count: 2 }, // Equipment: Shockproof Flight Case (Chaos)
  { templateId: 'bw-s1-017', count: 2 }, // Incident: Peer Coaching Session (Admin)
  { templateId: 'bw-s1-018', count: 2 }, // Incident: Equipment Recall Notice (Facilities)
  { templateId: 'bw-s1-019', count: 2 }, // Incident: Schedule Bottleneck (Booking)
  { templateId: 'bw-s1-020', count: 2 }, // Incident: Pin Lockout (Admin)
  { templateId: 'bw-s1-024', count: 2 }, // Policy: Equipment Sign-Out Mandate (Facilities)
  { templateId: 'bw-s1-025', count: 1 }, // Policy: Mandatory Coffee Break (Admin)
];

/**
 * Creates a standard 30-card tournament-legal Compliance Department roster
 * headed by Marcus Vance, Systems Architect, composed 100% of Official Set 1 cards.
 */
export function createStandardComplianceRoster(bridge: CardBridge = cardBridge): CardDefinition[] {
  const cards: CardDefinition[] = [];

  for (const entry of STANDARD_COMPLIANCE_ROSTER_SPEC) {
    const playable = bridge.getOfficialSet1PlayableDefinition(entry.templateId);
    if (!playable) {
      throw new Error(`Compliance roster card '${entry.templateId}' not found in Official Set 1.`);
    }
    const def = bridge.convertPlayableToEngineCardDefinition(playable);
    if (!(def as any).department && playable.department) {
      (def as any).department = playable.department;
    }
    for (let i = 0; i < entry.count; i++) {
      cards.push(def);
    }
  }

  return cards;
}

// ============================================================================
// 4. ENGINE STATE TO VISUAL VIEW CONVERTER
// ============================================================================

/**
 * Converts a live engine GameState into the VisualGameState view model consumed
 * by BattlefieldScreen and rendering components.
 */
/**
 * Filters the live Deck Builder card catalog to eligible Work Study character cards
 * that possess valid, resolvable artwork for Stand-In Crew's TEMP INTERN token.
 *
 * Excludes Spells/Incidents, Equipment, Policies, Supervisors, Faculty, non-characters,
 * tokens, and cards with missing/unresolvable artwork. Automatically includes any
 * newly added eligible Work Study cards without hardcoded allowlists.
 */
export function collectEligibleWorkStudyArtworkPool(
  catalog: GameViewCard[]
): { cardIds: string[]; archiveIds: string[] } {
  const seenCardIds = new Set<string>();
  const cardIds: string[] = [];
  const archiveIds: string[] = [];

  for (const card of catalog) {
    if (!card || card.cardType !== 'CHARACTER') continue;
    const cardId = card.templateId || card.id;
    if (!cardId || cardId === 'token_temp_intern' || seenCardIds.has(cardId)) continue;

    if (isSupervisorCard(card)) continue;
    const normSubtype = typeof card.subtype === 'string' ? card.subtype.trim().toUpperCase() : '';
    if (normSubtype === 'FACULTY') continue;

    const isPositiveWorkStudy = card.isWorkStudy === true || normSubtype === 'WORK_STUDY';
    if (!isPositiveWorkStudy) continue;

    const resolvedArt = card.imageUrl || resolveCardArtwork(cardId);
    if (!resolvedArt || typeof resolvedArt !== 'string' || resolvedArt.trim().length === 0) {
      continue;
    }

    seenCardIds.add(cardId);
    cardIds.push(cardId);
    if (card.archiveId && !archiveIds.includes(card.archiveId)) {
      archiveIds.push(card.archiveId);
    }
  }

  return { cardIds, archiveIds };
}

export interface VisualPerspectiveOptions {
  localPlayerId?: 'p1' | 'p2';
  localPlayerName?: string;
  opponentPlayerName?: string;
  localSupervisorCardId?: string;
  opponentSupervisorCardId?: string;
}

export function convertEngineToVisualState(
  engineState: GameState,
  artworkManager: CardArtworkManager = cardArtworkManager,
  bridge: CardBridge = cardBridge,
  difficulty?: AIDifficulty,
  battlefieldTheme?: BattlefieldTheme,
  perspective?: VisualPerspectiveOptions
): VisualGameState {
  const selfId: 'p1' | 'p2' = perspective?.localPlayerId === 'p2' ? 'p2' : 'p1';
  const oppId: 'p1' | 'p2' = selfId === 'p1' ? 'p2' : 'p1';
  const p1 = engineState.players.p1;
  const p2 = engineState.players.p2;

  // Helper to convert an engine CardInstance to a UI GameViewCard
  const convertInstanceToGameView = (inst: any): GameViewCard => {
    if (!inst) {
      return {
        id: 'unknown-card',
        templateId: 'unknown',
        name: 'Unknown Card',
        cardType: 'CHARACTER',
        rarity: 'COMMON',
        department: 'TECH',
        shiftCost: 0,
        attack: 0,
        health: 0,
        maxHealth: 0,
        healthBuffer: 0,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        staminaBuffer: 0,
        influence: 1,
        keywords: [],
        isGuard: false,
        isBuffered: false,
        isExhausted: false,
        isSilenced: false,
        flavor: '',
        avatarGradient: 'from-amber-600 to-amber-900',
        iconName: 'Wrench',
        attachments: [],
      };
    }

    const cardDefId = inst.cardDefId || inst.cardId || inst.id || 'unknown';
    if (cardDefId === 'hidden_card') {
      return {
        id: inst.instanceId || 'hidden-card',
        templateId: 'hidden_card',
        name: 'Hidden Card',
        cardType: 'CHARACTER',
        rarity: 'COMMON',
        department: 'TECH',
        shiftCost: 0,
        attack: 0,
        health: 0,
        maxHealth: 0,
        healthBuffer: 0,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        staminaBuffer: 0,
        keywords: [],
        isGuard: false,
        isBuffered: false,
        isExhausted: false,
        isSilenced: false,
        flavor: '',
        avatarGradient: 'from-slate-800 to-slate-950',
        iconName: 'Shield',
        attachments: [],
      };
    }
    const isTempInternToken = Boolean(inst.isToken && cardDefId === 'token_temp_intern');
    const def = lookupCardDefinition(cardDefId, engineState);
    const artLookupId = isTempInternToken && inst.tokenArtworkSourceId ? inst.tokenArtworkSourceId : cardDefId;
    const archiveId = bridge.getArchiveIdForCard(artLookupId);
    const cardPositioning =
      bridge.getCardPositioning(artLookupId) ??
      bridge.getPermanentImportedPlayableDefinition(artLookupId)?.artworkPositioning;
    let imageUrl: string | undefined = undefined;
    if (archiveId) {
      const url = artworkManager.getExistingUrl(archiveId, 'FRONT');
      if (url) imageUrl = url;
    }
    if (!imageUrl && isTempInternToken && inst.tokenArtworkSourceId) {
      const staticArt = resolveCardArtwork(inst.tokenArtworkSourceId);
      if (staticArt) imageUrl = staticArt;
    }
    if (!imageUrl && artLookupId && artLookupId !== 'unknown') {
      const staticArt = resolveCardArtwork(artLookupId);
      if (staticArt) imageUrl = staticArt;
    }

    const cardType = (def?.cardType as any) || inst.cardType || 'CHARACTER';
    const isSupervisor = isSupervisorCard({
      rarity: inst.rarity || def?.rarity,
      subtype: inst.subtype || def?.subtype,
      isSupervisor: inst.isSupervisor ?? def?.isSupervisor,
    });
    const resolvedRarity = (normalizeCardRarity(
      inst.rarity || def?.rarity || (isSupervisor ? 'SUPERVISOR' : 'COMMON')
    ) || (isSupervisor ? 'SUPERVISOR' : 'COMMON')) as CardRarity;

    const keywordsSet = new Set<string>();
    if (def?.abilities) {
      for (const a of def.abilities) keywordsSet.add(a.name);
    }
    if (Array.isArray(inst.activeKeywords)) {
      for (const kw of inst.activeKeywords) keywordsSet.add(kw);
    }
    if (inst.isFrontDeskGuard) keywordsSet.add('Front Desk Guard');
    if (inst.isRush) keywordsSet.add('Rush');
    if (inst.isFirstResponder) keywordsSet.add('First Responder');
    if (inst.isInfiltration) keywordsSet.add('Infiltration');
    if (Array.isArray(inst.attachments)) {
      for (const att of inst.attachments) {
        if (!att.isSilenced && att.equipmentBonus?.grantedKeywords) {
          for (const kw of att.equipmentBonus.grantedKeywords) keywordsSet.add(kw);
        }
      }
    }

    const attachments: string[] = Array.isArray(inst.attachments)
      ? inst.attachments.map((a: any) => {
          const aDef = lookupCardDefinition(a.cardDefId || a.id, engineState);
          return aDef?.name || a.cardDefId || a.instanceId || 'Gear';
        })
      : [];

    const equipmentItems: AttachedEquipmentView[] = Array.isArray(inst.attachments)
      ? inst.attachments.map((a: any) => {
          const attCardDefId = a.cardDefId || a.id;
          const aDef = lookupCardDefinition(attCardDefId, engineState);
          const name = aDef?.name || a.name || attCardDefId || a.instanceId || 'Gear';
          const attArchiveId = attCardDefId ? bridge.getArchiveIdForCard(attCardDefId) : undefined;
          const attArchiveUrl = attArchiveId ? artworkManager.getExistingUrl(attArchiveId, 'FRONT') : null;
          const cardArt = attArchiveUrl || resolveCardArtwork(attCardDefId, a.imageUrl || (aDef as any)?.imageUrl);
          return {
            id: a.instanceId || a.id || a.cardDefId || name,
            name,
            imageUrl: cardArt || undefined,
            attackBonus: a.equipmentBonus?.efficiency ?? a.equipmentBonus?.attack ?? a.equipmentBonus?.attackBonus ?? a.equipmentBonus?.efficiencyBonus ?? aDef?.attack ?? aDef?.efficiency ?? 0,
            healthBonus: a.equipmentBonus?.maxStamina ?? a.equipmentBonus?.stamina ?? a.equipmentBonus?.health ?? a.equipmentBonus?.healthBonus ?? a.equipmentBonus?.staminaBonus ?? aDef?.health ?? aDef?.stamina ?? 0,
            grantedKeywords: a.equipmentBonus?.grantedKeywords || [],
            abilityText: aDef?.abilities?.[0]?.customDescription || a.abilityDesc || '',
          };
        })
      : [];

    return {
      id: inst.instanceId || inst.id || `card-${Math.random()}`,
      templateId: cardDefId,
      name: isTempInternToken
        ? 'TEMP INTERN'
        : formatPlayableCardDisplayName(cardDefId, def?.name || inst.cardName || cardDefId),
      cardType,
      rarity: isTempInternToken ? 'COMMON' : resolvedRarity,
      department: isTempInternToken ? 'BOOKING' : ((def as any)?.department || 'TECH'),
      shiftCost: isTempInternToken ? 1 : (inst.currentCost !== undefined ? inst.currentCost : (def?.baseCost || 0)),
      attack: inst.attack !== undefined ? inst.attack : (inst.efficiency !== undefined ? inst.efficiency : (def?.attack ?? def?.efficiency ?? 0)),
      baseAttack: isTempInternToken ? 1 : (def?.attack ?? def?.efficiency ?? inst.attack ?? inst.efficiency ?? 0),
      health: inst.health !== undefined ? inst.health : (inst.stamina !== undefined ? inst.stamina : (def?.health ?? def?.stamina ?? 0)),
      maxHealth: inst.maxHealth !== undefined ? inst.maxHealth : (inst.maxStamina !== undefined ? inst.maxStamina : (def?.maxHealth ?? def?.maxStamina ?? def?.health ?? def?.stamina ?? 0)),
      healthBuffer: inst.temporaryHealthBuffer || inst.temporaryStaminaBuffer || 0,
      efficiency: inst.efficiency !== undefined ? inst.efficiency : (def?.efficiency || 0),
      stamina: inst.stamina !== undefined ? inst.stamina : (def?.stamina || 0),
      maxStamina: inst.maxStamina !== undefined ? inst.maxStamina : (def?.maxStamina ?? def?.maxHealth ?? def?.stamina ?? 0),
      staminaBuffer: inst.temporaryStaminaBuffer || 0,
      influence: inst.influence !== undefined ? inst.influence : def?.influence,
      isWorkStudy: isTempInternToken ? true : (inst.isWorkStudy ?? def?.isWorkStudy),
      isSupervisor: isTempInternToken ? undefined : (isSupervisor || undefined),
      isUnique: isTempInternToken ? undefined : (inst.isUnique === true || def?.isUnique === true || undefined),
      subtype: isTempInternToken ? 'WORK_STUDY' : (inst.subtype ?? def?.subtype),
      keywords: Array.from(keywordsSet),
      isGuard: Boolean(inst.isFrontDeskGuard || keywordsSet.has('Front Desk Guard')),
      isBuffered: Boolean(inst.temporaryStaminaBuffer && inst.temporaryStaminaBuffer > 0),
      hasFirstDamageShield: Boolean(inst.hasFirstDamageShield) || undefined,
      isExhausted: typeof inst.canAttack === 'boolean' ? !inst.canAttack : false,
      isSilenced: Boolean(inst.isSilenced),
      abilityId: isTempInternToken ? undefined : (inst.abilities?.[0]?.abilityId || def?.abilities?.[0]?.abilityId),
      abilityEffectType: isTempInternToken ? undefined : (inst.abilities?.[0]?.effectType || def?.abilities?.[0]?.effectType),
      abilityTargetFilter: isTempInternToken ? undefined : (inst.abilities?.[0]?.targetFilter || def?.abilities?.[0]?.targetFilter),
      abilityName: isTempInternToken ? undefined : (inst.abilities?.[0]?.name || def?.abilities?.[0]?.name || (def as any)?.abilityName),
      abilityDesc: isTempInternToken ? undefined : (inst.abilities?.[0]?.customDescription || def?.abilities?.[0]?.customDescription || (def as any)?.abilityDesc),
      flavor: isTempInternToken
        ? 'Temporary 1/1 Work Study stand-in summoned by Stand-In Crew. Vanishes when it leaves play.'
        : ((def as any)?.flavor || ''),
      avatarGradient: 'from-amber-600 to-amber-900',
      iconName: 'Wrench',
      imageUrl,
      artworkPositioning: cardPositioning ? { ...cardPositioning } : undefined,
      attachments,
      equipmentItems,
    };
  };

  // Map dynamic tactical slots (5 to 10) for player and opponent
  const mapBattlefieldSlots = (playerState: any): BattlefieldSlotView[] => {
    let occupiedCount = 0;
    let maxOccupiedSlotIndex = -1;

    if (Array.isArray(playerState.battlefield)) {
      playerState.battlefield.forEach((bfItem: any, idx: number) => {
        let slotIdx = typeof bfItem.slotIndex === 'number' ? bfItem.slotIndex : idx;
        if (typeof bfItem.slotId === 'string' && bfItem.slotId.startsWith('slot_')) {
          const parsed = parseInt(bfItem.slotId.replace('slot_', ''), 10);
          if (!isNaN(parsed)) slotIdx = parsed;
        }
        const cardInstance = bfItem.card || bfItem;
        if (cardInstance && cardInstance.instanceId) {
          occupiedCount++;
          if (slotIdx > maxOccupiedSlotIndex) {
            maxOccupiedSlotIndex = slotIdx;
          }
        }
      });
    }

    const visibleCount = calculateVisibleSlotCount(occupiedCount, maxOccupiedSlotIndex);
    const slots: BattlefieldSlotView[] = Array.from({ length: visibleCount }, (_, i) => ({
      slotIndex: i,
      character: null,
    }));

    if (Array.isArray(playerState.battlefield)) {
      playerState.battlefield.forEach((bfItem: any, idx: number) => {
        let slotIdx = typeof bfItem.slotIndex === 'number' ? bfItem.slotIndex : idx;
        if (typeof bfItem.slotId === 'string' && bfItem.slotId.startsWith('slot_')) {
          const parsed = parseInt(bfItem.slotId.replace('slot_', ''), 10);
          if (!isNaN(parsed)) slotIdx = parsed;
        }
        if (slotIdx >= 0 && slotIdx < visibleCount) {
          const cardInstance = bfItem.card || bfItem;
          if (cardInstance && cardInstance.instanceId) {
            const gameView = convertInstanceToGameView(cardInstance);
            if (typeof bfItem.canAttack === 'boolean') {
              gameView.isExhausted = !bfItem.canAttack;
            } else if (typeof cardInstance.canAttack === 'boolean') {
              gameView.isExhausted = !cardInstance.canAttack;
            }
            gameView.canAttackHero = !(
              typeof bfItem.enteredTurn === 'number' &&
              typeof engineState.currentTurn === 'number' &&
              bfItem.enteredTurn === engineState.currentTurn &&
              cardInstance.isRush &&
              !cardInstance.isFirstResponder
            );
            slots[slotIdx] = {
              slotIndex: slotIdx,
              character: gameView,
            };
          }
        }
      });
    }

    return slots;
  };

  const selfState = engineState.players[selfId];
  const oppState = engineState.players[oppId];

  const resolvePlayerSupervisorMeta = (
    playerState: any,
    fallback: {
      id: string;
      name: string;
      title: string;
      department: 'TECH' | 'ADMIN' | 'FACILITIES' | 'BOOKING' | 'CHAOS';
      avatarGradient: string;
    },
    explicitSupervisorCardId?: string,
    explicitDisplayName?: string
  ): {
    id: string;
    name: string;
    title: string;
    department: 'TECH' | 'ADMIN' | 'FACILITIES' | 'BOOKING' | 'CHAOS';
    avatarGradient: string;
    supervisorCardId?: string;
    portraitUrl?: string;
  } => {
    const allCards: any[] = [
      ...(Array.isArray(playerState.battlefield) ? playerState.battlefield.map((s: any) => s?.card).filter(Boolean) : []),
      ...(Array.isArray(playerState.hand) ? playerState.hand : []),
      ...(Array.isArray(playerState.deck) ? playerState.deck : []),
      ...(Array.isArray(playerState.breakroom) ? playerState.breakroom : []),
      ...(Array.isArray(playerState.queue) ? playerState.queue.map((t: any) => t?.card || t?.cardInstance).filter(Boolean) : []),
    ];
    const supInst = allCards.find((c: any) => {
      const cid = c.cardDefId || c.cardId || c.id;
      if (!cid || cid === 'hidden_card') return false;
      const cDef = cid ? lookupCardDefinition(cid, engineState) : undefined;
      return isSupervisorCard({
        rarity: c.rarity || cDef?.rarity,
        subtype: c.subtype || cDef?.subtype,
        isSupervisor: c.isSupervisor ?? cDef?.isSupervisor,
      });
    });
    const supDefId = explicitSupervisorCardId || (supInst ? (supInst.cardDefId || supInst.cardId || supInst.id) : undefined);
    if (!supDefId) {
      return explicitDisplayName ? { ...fallback, name: explicitDisplayName } : fallback;
    }
    const supPlayable =
      bridge.getOfficialSet1PlayableDefinition(supDefId) ??
      bridge.getPermanentImportedPlayableDefinition(supDefId) ??
      bridge.getSecretCardPlayableDefinition(supDefId);
    const supDef = lookupCardDefinition(supDefId, engineState);
    const supArchiveId = supDefId ? (bridge.getArchiveIdForCard(supDefId) || supPlayable?.archiveId || null) : null;
    const supArt =
      (supArchiveId ? artworkManager.getExistingUrl(supArchiveId, 'FRONT') : null) ||
      (supDefId ? resolveCardArtwork(supDefId, (supDef as any)?.imageUrl) : null) ||
      undefined;
    const supDept = (
      (supDef as any)?.department ||
      supPlayable?.department ||
      (supDefId ? bridge.getBuiltInCard(supDefId)?.department : undefined) ||
      supInst?.department ||
      fallback.department
    ) as typeof fallback.department;
    const resolvedSupName = supDef?.name || supPlayable?.displayName || supInst?.name || fallback.name;
    return {
      ...fallback,
      name: explicitDisplayName ? explicitDisplayName : resolvedSupName,
      title: explicitDisplayName
        ? resolvedSupName
        : (supDef?.abilities?.[0]?.name || supPlayable?.abilityName || 'Shift Supervisor'),
      department: supDept,
      supervisorCardId: supDefId,
      portraitUrl: supArt,
    };
  };

  const selfMeta = resolvePlayerSupervisorMeta(
    selfState,
    {
      id: selfId,
      name: 'Booking Centre Crew',
      title: 'Shift Supervisor',
      department: 'TECH' as const,
      avatarGradient: 'from-amber-600 via-amber-700 to-amber-900',
    },
    perspective?.localSupervisorCardId,
    perspective?.localPlayerName
  );

  const oppMeta = resolvePlayerSupervisorMeta(
    oppState,
    {
      id: oppId,
      name: 'Opposing Shift Roster',
      title: 'Shift Supervisor',
      department: 'ADMIN' as const,
      avatarGradient: 'from-rose-700 via-rose-800 to-red-950',
    },
    perspective?.opponentSupervisorCardId,
    perspective?.opponentPlayerName
  );

  const activePlayerSide: 'PLAYER' | 'OPPONENT' = engineState.activePlayerId === selfId ? 'PLAYER' : 'OPPONENT';

  // Map booking queue tickets (selfId is PLAYER, oppId is OPPONENT)
  const queueTickets: QueueTicketView[] = [];
  for (const player of [selfState, oppState]) {
    const ownerSide = player.id === selfId ? 'PLAYER' : 'OPPONENT';
    if (Array.isArray(player.queue)) {
      player.queue.forEach((ticket: any) => {
        const cardInst = ticket.card || ticket.cardInstance;
        const turnsRemaining = ticket.remainingTurns !== undefined ? ticket.remainingTurns : (ticket.turnsRemaining || 1);
        const ticketId = ticket.id || ticket.ticketId || `q-${cardInst?.instanceId || Math.random()}`;
        queueTickets.push({
          id: ticketId,
          ticketNumber: `#BK-${ticketId.slice(-4)}`,
          card: convertInstanceToGameView(cardInst || ticket),
          turnsRemaining,
          owner: ownerSide,
          priorityLevel: turnsRemaining === 1 ? 'EXPEDITED' : 'STANDARD',
        });
      });
    }
  }

  // Combat event log mapping & Workstream G ability-trigger cues
  const recentCombatLog: CombatEventLog[] = [];
  const recentAbilityTriggers: AbilityTriggerCueView[] = [];
  if (Array.isArray(engineState.historyLog)) {
    const startIdx = Math.max(0, engineState.historyLog.length - 5);
    engineState.historyLog.slice(-5).forEach((entry, idx) => {
      recentCombatLog.push({
        id: `log-${engineState.currentTurn}-${startIdx + idx}`,
        turn: engineState.currentTurn,
        timestamp: new Date().toLocaleTimeString(),
        attackerName: 'Shift Action',
        attackerPlayer: 'PLAYER',
        targetName: entry,
        damage: 0,
        isDirectAttack: false,
      });
    });

    const scanStart = Math.max(0, engineState.historyLog.length - 20);
    const burstCueKeys = new Set<string>();
    for (let i = scanStart; i < engineState.historyLog.length; i++) {
      const entry = engineState.historyLog[i];
      if (!entry || /fizzled|suppressed|skipped|had no |no other |hit 0|restored 0 |bypassed: card was already played|not recognized/i.test(entry)) {
        burstCueKeys.clear();
        continue;
      }
      const abilityMatch = entry.match(/^Ability \[([^\]]+)\]/);
      const drawMatch = entry.match(/^Player (P1|P2) drew .+ via \[([^\]]+)\]/);
      const shieldMatch = entry.match(/^Successful scan \((Divine Lanyard)\) absorbed/);
      const abilityName = abilityMatch?.[1] || drawMatch?.[2] || shieldMatch?.[1];
      if (!abilityName) {
        burstCueKeys.clear();
        continue;
      }

      const hasExplicitP1 = /\bPlayer P1\b|\bp1\b/i.test(entry);
      const hasExplicitP2 = /\bPlayer P2\b|\bp2\b/i.test(entry);
      const hasExplicitSelf = selfId === 'p1' ? hasExplicitP1 : hasExplicitP2;
      const hasExplicitOpp = oppId === 'p1' ? hasExplicitP1 : hasExplicitP2;
      let ownerSide: 'PLAYER' | 'OPPONENT' | 'NEUTRAL' = activePlayerSide;
      if (hasExplicitSelf) ownerSide = 'PLAYER';
      else if (hasExplicitOpp) ownerSide = 'OPPONENT';

      let matchedSlotIndex: number | undefined;
      let matchedInstanceId: string | undefined;
      let matchedAbilityId: string | undefined;
      let matchedEffectType: string | undefined;
      const findMatchingSlot = (slots: any[], side: 'PLAYER' | 'OPPONENT') => {
        for (let idx = 0; idx < slots.length; idx++) {
          const s = slots[idx];
          if (!s?.card) continue;
          const cardDefId = s.card.cardDefId || '';
          const cardName = (s.card.name || '').trim();
          const matchedAb = Array.isArray(s.card.abilities)
            ? s.card.abilities.find((ab: any) => ab?.name === abilityName)
            : undefined;
          if ((cardDefId && entry.includes(cardDefId)) || (cardName && entry.includes(cardName)) || Boolean(matchedAb)) {
            let resolvedSlotIdx = typeof s.slotIndex === 'number' ? s.slotIndex : idx;
            if (typeof s.slotId === 'string' && s.slotId.startsWith('slot_')) {
              const parsed = parseInt(s.slotId.replace('slot_', ''), 10);
              if (!isNaN(parsed)) resolvedSlotIdx = parsed;
            }
            matchedSlotIndex = resolvedSlotIdx;
            matchedInstanceId = s.card.instanceId;
            matchedAbilityId = matchedAb?.abilityId;
            matchedEffectType = matchedAb?.effectType;
            if (!hasExplicitSelf && !hasExplicitOpp) {
              ownerSide = side;
            }
            return true;
          }
        }
        return false;
      };

      // Phase 3: Prefer the owner's/active player's board first to prevent mirror-match misattribution
      const checkOpponentFirst = hasExplicitOpp || (!hasExplicitSelf && activePlayerSide === 'OPPONENT');
      if (checkOpponentFirst) {
        if (!findMatchingSlot(oppState.battlefield || [], 'OPPONENT')) {
          findMatchingSlot(selfState.battlefield || [], 'PLAYER');
        }
      } else {
        if (!findMatchingSlot(selfState.battlefield || [], 'PLAYER')) {
          findMatchingSlot(oppState.battlefield || [], 'OPPONENT');
        }
      }

      const summaryText = formatAbilityCueSummary(entry, abilityName);
      const burstKey = `${ownerSide}|${matchedInstanceId ?? matchedSlotIndex ?? 'global'}|${abilityName}|${summaryText ?? ''}`;
      if (burstCueKeys.has(burstKey)) {
        continue;
      }
      burstCueKeys.add(burstKey);

      recentAbilityTriggers.push({
        id: `trig-${i}`,
        abilityName,
        eventText: entry,
        ownerSide,
        slotIndex: matchedSlotIndex,
        instanceId: matchedInstanceId,
        turn: engineState.currentTurn,
        abilityId: matchedAbilityId,
        effectType: matchedEffectType,
        summaryText,
        category: classifyAbilityCueCategory(entry, abilityName, matchedEffectType),
      });
    }
  }

  // Workstream G: Engine-computed target legality for local player's hand cards
  const unplayableHandCardIds: string[] = [];
  if (Array.isArray(selfState.hand)) {
    const selfBattlefield = Array.isArray(selfState.battlefield) ? selfState.battlefield : [];
    const hasOpenEquipHost = selfBattlefield.some((s: any) => (s?.card?.attachments?.length || 0) < 2);
    for (const card of selfState.hand) {
      if (!card || card.cardDefId === 'hidden_card') continue;
      const selfHp = selfState.playerHealth ?? selfState.morale ?? 0;
      const cardAbilities: any[] = Array.isArray(card.abilities) ? card.abilities : [];
      const blockedBySelfCost = cardAbilities.some(
        (ab: any) =>
          (ab?.abilityId === 'ABILITY_DEADLINE_CRUNCH' || ab?.abilityId === 'ABILITY_OVERTIME_DRAW') &&
          selfHp <= (ab?.secondaryValue ?? 2)
      );
      if (blockedBySelfCost) {
        unplayableHandCardIds.push(card.instanceId);
        continue;
      }
      if (card.cardType === 'EQUIPMENT') {
        const targetedOnPlay = cardAbilities.filter((a: any) => a?.trigger === 'ON_PLAY' && a?.requiresManualTarget);
        const missingTarget = targetedOnPlay.some(
          (a: any) => getLegalAbilityTargets(engineState, selfId, card.instanceId, a).length === 0
        );
        if (!hasOpenEquipHost || missingTarget) {
          unplayableHandCardIds.push(card.instanceId);
        }
      } else if (card.cardType === 'INCIDENT') {
        const prevalidation = prevalidateIncidentPlayTargets(engineState, selfId, card);
        if (!prevalidation.valid) {
          unplayableHandCardIds.push(card.instanceId);
        }
      } else if (Array.isArray(card.abilities)) {
        const targetedOnPlay = card.abilities.filter((a: any) => a?.trigger === 'ON_PLAY' && a?.requiresManualTarget);
        const missingTarget = targetedOnPlay.some(
          (a: any) => getLegalAbilityTargets(engineState, selfId, card.instanceId, a).length === 0
        );
        if (missingTarget) {
          unplayableHandCardIds.push(card.instanceId);
        }
      }
    }
  }

  const isMatchFinished = engineState.status === 'COMPLETED' || engineState.result !== null;
  const winner = engineState.result && (engineState.result.winner === 'p1' || engineState.result.winner === 'p2')
    ? engineState.result.winner === selfId
      ? 'PLAYER'
      : 'OPPONENT'
    : null;

  // Map pending decisions (ABILITY_TARGET_SELECTION, EQUIPMENT_ATTACHMENT_SELECTION, CAPACITY_TRIAGE, DECK_CARD_SELECTION)
  let pendingDecisionView: PendingDecisionView | null = null;
  if (engineState.pendingDecision) {
    const dec: any = engineState.pendingDecision;
    if (dec.type === 'ABILITY_TARGET_SELECTION') {
      let sourceCardInst: any = null;
      for (const p of [p1, p2]) {
        sourceCardInst = p.battlefield.find((s: any) => s.card?.instanceId === dec.sourceInstanceId)?.card
          || p.hand.find((c: any) => c.instanceId === dec.sourceInstanceId)
          || p.breakroom.find((c: any) => c.instanceId === dec.sourceInstanceId);
        if (sourceCardInst) break;
      }
      if (!sourceCardInst) {
        const pc: any = (engineState as any).pendingContinuation?.incidentCard;
        if (pc && pc.instanceId === dec.sourceInstanceId) sourceCardInst = pc;
      }
      const resolvedSourceName: string =
        (sourceCardInst && convertInstanceToGameView(sourceCardInst)?.name)
        || (engineState as any).cardRegistry?.[dec.sourceCardName]?.name
        || (engineState as any).cardRegistry?.[dec.abilityId]?.name
        || bridge.getBuiltInCard(dec.sourceCardName)?.name
        || dec.sourceCardName;
      const sourceCardView = sourceCardInst ? convertInstanceToGameView(sourceCardInst) : {
        id: dec.sourceInstanceId,
        templateId: dec.abilityId,
        name: resolvedSourceName,
        cardType: 'CHARACTER' as const,
        rarity: 'COMMON' as const,
        department: 'TECH' as const,
        shiftCost: 0,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        influence: 1,
        keywords: [],
        avatarGradient: 'from-amber-600 to-amber-900',
        iconName: 'Wrench',
        flavor: '',
      };

      const getVisualSlotIndex = (slot: any, fallbackIdx: number): number => {
        let slotIdx = typeof slot?.slotIndex === 'number' ? slot.slotIndex : fallbackIdx;
        if (typeof slot?.slotId === 'string' && slot.slotId.startsWith('slot_')) {
          const parsed = parseInt(slot.slotId.replace('slot_', ''), 10);
          if (!isNaN(parsed)) slotIdx = parsed;
        }
        return slotIdx;
      };

      const eligibleSlots: { side: 'PLAYER' | 'OPPONENT'; slotIndex: number; instanceId?: string }[] = [];
      const eligibleTicketIds: string[] = [];
      let hasSupervisorOption = false;
      let hasSelfSupervisorOption = false;
      let hasOppSupervisorOption = false;
      if (Array.isArray(dec.allowedTargets)) {
        for (const opt of dec.allowedTargets) {
          if (opt.target && opt.target.type === 'QUEUE_TICKET' && opt.target.ticketId) {
            eligibleTicketIds.push(opt.target.ticketId);
          }
          if (opt.target && opt.target.type === 'SUPERVISOR') {
            hasSupervisorOption = true;
            if (opt.target.playerId === selfId) hasSelfSupervisorOption = true;
            if (opt.target.playerId === oppId) hasOppSupervisorOption = true;
          }
          if (opt.target && opt.target.type === 'CHARACTER') {
            const charId = opt.target.characterInstanceId;
            const selfIdx = selfState.battlefield.findIndex((s: any) => s.card?.instanceId === charId);
            if (selfIdx >= 0) {
              eligibleSlots.push({
                side: 'PLAYER',
                slotIndex: getVisualSlotIndex(selfState.battlefield[selfIdx], selfIdx),
                instanceId: charId,
              });
            }
            const oppIdx = oppState.battlefield.findIndex((s: any) => s.card?.instanceId === charId);
            if (oppIdx >= 0) {
              eligibleSlots.push({
                side: 'OPPONENT',
                slotIndex: getVisualSlotIndex(oppState.battlefield[oppIdx], oppIdx),
                instanceId: charId,
              });
            }
          }
          // E-13: Map ENEMY_EQUIPMENT (DESTROY_EQUIPMENT) targets onto their host battlefield slot
          if (opt.target && opt.target.type === 'EQUIPMENT') {
            const hostId = opt.target.hostInstanceId;
            const eqId = opt.target.equipmentInstanceId;
            const oppIdx = oppState.battlefield.findIndex((s: any) => s.card?.instanceId === hostId);
            if (oppIdx >= 0) {
              const slotIdx = getVisualSlotIndex(oppState.battlefield[oppIdx], oppIdx);
              if (!eligibleSlots.some(es => es.side === 'OPPONENT' && es.slotIndex === slotIdx)) {
                eligibleSlots.push({
                  side: 'OPPONENT',
                  slotIndex: slotIdx,
                  instanceId: eqId,
                });
              }
            }
            const selfIdx = selfState.battlefield.findIndex((s: any) => s.card?.instanceId === hostId);
            if (selfIdx >= 0) {
              const slotIdx = getVisualSlotIndex(selfState.battlefield[selfIdx], selfIdx);
              if (!eligibleSlots.some(es => es.side === 'PLAYER' && es.slotIndex === slotIdx)) {
                eligibleSlots.push({
                  side: 'PLAYER',
                  slotIndex: slotIdx,
                  instanceId: eqId,
                });
              }
            }
          }
        }
      }

      let targetFilterMapped: 'FRIENDLY_CHARACTER' | 'ENEMY_CHARACTER' | 'ANY_CHARACTER' | 'SUPERVISOR' = 'ANY_CHARACTER';
      if (
        dec.targetFilter === 'FRIENDLY_CHARACTER' ||
        dec.targetFilter === 'RANDOM_FRIENDLY_CHARACTER' ||
        dec.targetFilter === 'ANY_FRIENDLY_CHARACTER' ||
        dec.targetFilter === 'FRIENDLY_WORK_STUDY' ||
        dec.targetFilter === 'RANDOM_FRIENDLY_WORK_STUDY'
      ) {
        targetFilterMapped = 'FRIENDLY_CHARACTER';
      } else if (
        dec.targetFilter === 'ENEMY_CHARACTER' ||
        dec.targetFilter === 'RANDOM_ENEMY_CHARACTER' ||
        dec.targetFilter === 'ANY_ENEMY_CHARACTER'
      ) {
        targetFilterMapped = 'ENEMY_CHARACTER';
      } else if (
        dec.targetFilter === 'SUPERVISOR' ||
        dec.targetFilter === 'ENEMY_SUPERVISOR' ||
        dec.targetFilter === 'FRIENDLY_SUPERVISOR'
      ) {
        targetFilterMapped = 'SUPERVISOR';
      } else if (eligibleTicketIds.length > 0 && eligibleSlots.length === 0) {
        targetFilterMapped = 'ANY_CHARACTER';
      }
      if (hasSupervisorOption && eligibleSlots.length === 0 && eligibleTicketIds.length === 0) {
        targetFilterMapped = 'SUPERVISOR';
      }

      const eligibleTargetsList: Array<'FRIENDLY_CHARACTER' | 'OPPONENT_CHARACTER' | 'OPPONENT_MORALE' | 'PLAYER_MORALE'> = [];
      const decPlayerId = dec.playerId || selfId;
      if (
        hasSelfSupervisorOption ||
        (!hasSupervisorOption && (
          (dec.targetFilter === 'FRIENDLY_SUPERVISOR' && decPlayerId === selfId) ||
          ((dec.targetFilter === 'SUPERVISOR' || dec.targetFilter === 'ENEMY_SUPERVISOR') && decPlayerId === oppId)
        ))
      ) {
        eligibleTargetsList.push('PLAYER_MORALE');
      }
      if (
        hasOppSupervisorOption ||
        (!hasSupervisorOption && (
          ((dec.targetFilter === 'SUPERVISOR' || dec.targetFilter === 'ENEMY_SUPERVISOR') && decPlayerId === selfId) ||
          (dec.targetFilter === 'FRIENDLY_SUPERVISOR' && decPlayerId === oppId)
        )) ||
        (hasSupervisorOption && !hasSelfSupervisorOption && !hasOppSupervisorOption)
      ) {
        eligibleTargetsList.push('OPPONENT_MORALE');
      }
      if (eligibleSlots.length > 0 || eligibleTargetsList.length === 0) {
        eligibleTargetsList.push('FRIENDLY_CHARACTER', 'OPPONENT_CHARACTER');
      }

      pendingDecisionView = {
        id: `dec-${Date.now()}`,
        ownerSide: decPlayerId === oppId ? 'OPPONENT' : 'PLAYER',
        decisionType: 'ABILITY_TARGET_SELECTION',
        title: `Select Ability Target: ${resolvedSourceName}`,
        description: `Choose an eligible target for ability (${dec.abilityId})`,
        sourceCard: sourceCardView,
        sourceCardName: resolvedSourceName || sourceCardView.name,
        targetFilter: targetFilterMapped,
        eligibleTargets: eligibleTargetsList,
        eligibleSlots,
        eligibleTicketIds,
        canCancel: false,
      };
    } else if (dec.type === 'CAPACITY_TRIAGE') {
      const owner: any = dec.playerId === oppId ? oppState : selfState;
      const side: 'PLAYER' | 'OPPONENT' = dec.playerId === oppId ? 'OPPONENT' : 'PLAYER';
      const getSlotIdx = (slot: any, fallbackIdx: number): number => {
        let slotIdx = typeof slot?.slotIndex === 'number' ? slot.slotIndex : fallbackIdx;
        if (typeof slot?.slotId === 'string' && slot.slotId.startsWith('slot_')) {
          const parsed = parseInt(slot.slotId.replace('slot_', ''), 10);
          if (!isNaN(parsed)) slotIdx = parsed;
        }
        return slotIdx;
      };
      const eligibleSlots = owner.battlefield.map((s: any, idx: number) => ({
        side,
        slotIndex: getSlotIdx(s, idx),
        instanceId: s.card?.instanceId,
      }));
      const triageOptions: ('RETIRE_EXISTING' | 'REROUTE_TO_HAND' | 'DISCARD_TO_BREAKROOM')[] = Array.isArray(dec.allowedOptions)
        ? dec.allowedOptions.filter((o: any) => o.isAvailable).map((o: any) => o.type)
        : [];
      const optionList = triageOptions.join(', ');
      pendingDecisionView = {
        id: `dec-${Date.now()}`,
        ownerSide: side,
        decisionType: 'CAPACITY_TRIAGE',
        triageOptions,
        title: `Front Counter Full: ${dec.cardName}`,
        description: `Retire a friendly character to make room, or choose another option (${optionList})`,
        sourceCard: {
          id: dec.ticketId,
          templateId: dec.cardDefId,
          name: dec.cardName,
          cardType: 'CHARACTER',
          rarity: 'COMMON',
          department: 'TECH',
          shiftCost: dec.effectiveCost || 0,
          efficiency: 0,
          stamina: 0,
          maxStamina: 0,
          influence: dec.influence || 1,
          keywords: [],
          avatarGradient: 'from-amber-600 to-amber-900',
          iconName: 'Wrench',
          flavor: '',
        },
        sourceCardName: dec.cardName,
        targetFilter: 'FRIENDLY_CHARACTER',
        eligibleTargets: ['FRIENDLY_CHARACTER'],
        eligibleSlots,
        canCancel: false,
      };
    } else if (dec.type === 'EQUIPMENT_ATTACHMENT_SELECTION') {
      const getSlotIdx = (slot: any, fallbackIdx: number): number => {
        let slotIdx = typeof slot?.slotIndex === 'number' ? slot.slotIndex : fallbackIdx;
        if (typeof slot?.slotId === 'string' && slot.slotId.startsWith('slot_')) {
          const parsed = parseInt(slot.slotId.replace('slot_', ''), 10);
          if (!isNaN(parsed)) slotIdx = parsed;
        }
        return slotIdx;
      };
      const eligibleSlots: { side: 'PLAYER' | 'OPPONENT'; slotIndex: number; instanceId?: string }[] = [];
      if (Array.isArray(dec.eligibleHostInstanceIds)) {
        for (const hostId of dec.eligibleHostInstanceIds) {
          const selfIdx = selfState.battlefield.findIndex((s: any) => s.card?.instanceId === hostId);
          if (selfIdx >= 0) {
            eligibleSlots.push({ side: 'PLAYER', slotIndex: getSlotIdx(selfState.battlefield[selfIdx], selfIdx), instanceId: hostId });
          }
          const oppIdx = oppState.battlefield.findIndex((s: any) => s.card?.instanceId === hostId);
          if (oppIdx >= 0) {
            eligibleSlots.push({ side: 'OPPONENT', slotIndex: getSlotIdx(oppState.battlefield[oppIdx], oppIdx), instanceId: hostId });
          }
        }
      }

      pendingDecisionView = {
        id: `dec-${Date.now()}`,
        ownerSide: dec.playerId === oppId ? 'OPPONENT' : 'PLAYER',
        decisionType: 'EQUIPMENT_ATTACHMENT_SELECTION',
        title: `Equip: ${dec.ticket?.cardName || 'Equipment'}`,
        description: 'Choose an active friendly character to attach this gear to',
        sourceCard: {
          id: dec.ticket?.id || 'equipment',
          templateId: dec.ticket?.cardId || 'equipment',
          name: dec.ticket?.cardName || 'Equipment',
          cardType: 'EQUIPMENT',
          rarity: 'COMMON',
          department: 'TECH',
          shiftCost: dec.ticket?.effectiveCost || 0,
          efficiency: 0,
          stamina: 0,
          maxStamina: 0,
          influence: 1,
          keywords: [],
          avatarGradient: 'from-amber-600 to-amber-900',
          iconName: 'Wrench',
          flavor: '',
        },
        sourceCardName: dec.ticket?.cardName || 'Equipment',
        targetFilter: 'FRIENDLY_CHARACTER',
        eligibleSlots,
      };
    } else if (dec.type === 'DECK_CARD_SELECTION') {
      const candidates: GameViewCard[] = Array.isArray(dec.candidateCards)
        ? dec.candidateCards.map((c: any) => convertInstanceToGameView(c))
        : [];
      pendingDecisionView = {
        id: `dec-deck-${Date.now()}`,
        ownerSide: dec.playerId === oppId ? 'OPPONENT' : 'PLAYER',
        decisionType: 'DECK_CARD_SELECTION',
        title: dec.sourceCardName || 'Check the Schedule',
        description: 'Choose 1 card to add to your hand. The other card goes to the bottom of your deck.',
        sourceCard: candidates[0] || {
          id: dec.sourceInstanceId || 'check-schedule',
          templateId: 'check-schedule',
          name: dec.sourceCardName || 'Check the Schedule',
          cardType: 'INCIDENT',
          rarity: 'COMMON',
          department: 'BOOKING',
          shiftCost: 0,
          efficiency: 0,
          stamina: 0,
          maxStamina: 0,
          keywords: [],
          avatarGradient: 'from-amber-600 to-amber-900',
          iconName: 'Calendar',
          flavor: '',
        },
        sourceCardName: dec.sourceCardName || 'Check the Schedule',
        targetFilter: 'FRIENDLY_CHARACTER',
        eligibleSlots: [],
        candidateCards: candidates,
        canCancel: false,
      };
    }
  }

  return {
    matchId: engineState.matchId,
    turnNumber: engineState.currentTurn,
    activePhase: engineState.currentPhase as TurnPhase,
    activePlayerSide,
    player: {
      id: selfMeta.id,
      name: selfMeta.name,
      title: selfMeta.title,
      department: selfMeta.department,
      avatarGradient: selfMeta.avatarGradient,
      portraitUrl: selfMeta.portraitUrl,
      supervisorCardId: selfMeta.supervisorCardId,
      playerHealth: selfState.playerHealth ?? selfState.morale,
      maxPlayerHealth: selfState.maxPlayerHealth ?? selfState.maxMorale,
      morale: selfState.morale,
      maxMorale: selfState.maxMorale,
      shiftAvailable: selfState.currentShift,
      shiftCap: selfState.baseShiftCapacity,
      hasUsedDirectStrikeThisTurn: Boolean(selfState.hasUsedDirectStrikeThisTurn),
      hasUsedOvertimeDrawThisTurn: Boolean(selfState.hasUsedOvertimeDrawThisTurn),
      hand: Array.isArray(selfState.hand)
        ? selfState.hand.map((cardInst: any) => {
            const view = convertInstanceToGameView(cardInst);
            const deployTax = calculateDeployTax(engineState, selfId);
            if (deployTax > 0 && view.cardType === 'CHARACTER') {
              return { ...view, shiftCost: view.shiftCost + deployTax, deployTax };
            }
            return view;
          })
        : [],
      deckCount: Array.isArray(selfState.deck) ? selfState.deck.length : 0,
      discardCount: Array.isArray(selfState.breakroom) ? selfState.breakroom.length : 0,
      battlefield: mapBattlefieldSlots(selfState),
      activePolicy: selfState.activePolicy ? convertInstanceToGameView(selfState.activePolicy) : null,
    },
    opponent: {
      id: oppMeta.id,
      name: oppMeta.name,
      title: oppMeta.title,
      department: oppMeta.department,
      avatarGradient: oppMeta.avatarGradient,
      portraitUrl: oppMeta.portraitUrl,
      supervisorCardId: oppMeta.supervisorCardId,
      playerHealth: oppState.playerHealth ?? oppState.morale,
      maxPlayerHealth: oppState.maxPlayerHealth ?? oppState.maxMorale,
      morale: oppState.morale,
      maxMorale: oppState.maxMorale,
      shiftAvailable: oppState.currentShift,
      shiftCap: oppState.baseShiftCapacity,
      hasUsedDirectStrikeThisTurn: Boolean(oppState.hasUsedDirectStrikeThisTurn),
      hasUsedOvertimeDrawThisTurn: Boolean(oppState.hasUsedOvertimeDrawThisTurn),
      hand: Array.isArray(oppState.hand) ? oppState.hand.map(convertInstanceToGameView) : [],
      deckCount: Array.isArray(oppState.deck) ? oppState.deck.length : 0,
      discardCount: Array.isArray(oppState.breakroom) ? oppState.breakroom.length : 0,
      battlefield: mapBattlefieldSlots(oppState),
      activePolicy: oppState.activePolicy ? convertInstanceToGameView(oppState.activePolicy) : null,
    },
    queue: queueTickets,
    pendingDecision: pendingDecisionView,
    recentCombatLog,
    recentAbilityTriggers: recentAbilityTriggers.slice(-8),
    unplayableHandCardIds,
    isMatchFinished,
    winner,
    difficulty,
    battlefieldTheme,
  };
}

// ============================================================================
// 5. LIVE GAME CONTROLLER & MATCH BRIDGE
// ============================================================================

export class LiveGameController {
  private engineState: GameState | null = null;
  private visualState: VisualGameState;
  private listeners: ((state: VisualGameState) => void)[] = [];
  private leasedArchiveIds: string[] = [];
  private currentDifficulty: AIDifficulty = 'TECHNOLOGIST';
  private currentBattlefield: BattlefieldTheme = 'FILM_STUDIO';
  private lastAIDeckDiagnostics: AIDeckDiagnostics | null = null;
  private lastMatchManifests: MatchManifestSnapshot | null = null;
  private bridge: CardBridge;
  private storage: ArchiveStorage;
  private artworkManager: CardArtworkManager;

  constructor(
    bridge: CardBridge = cardBridge,
    storage: ArchiveStorage = archiveStorage,
    artworkManager: CardArtworkManager = cardArtworkManager
  ) {
    this.bridge = bridge;
    this.storage = storage;
    this.artworkManager = artworkManager;
    // Default initial demonstration visual state
    this.visualState = this.createDefaultVisualState();
  }

  public getDifficulty(): AIDifficulty {
    return this.currentDifficulty;
  }

  public setDifficulty(difficulty: AIDifficulty): void {
    this.currentDifficulty = difficulty;
    if (this.visualState) {
      this.visualState.difficulty = difficulty;
      this.notify();
    }
  }

  public getBattlefield(): BattlefieldTheme {
    return this.currentBattlefield;
  }

  public getAIDeckDiagnostics(): AIDeckDiagnostics | null {
    return this.lastAIDeckDiagnostics;
  }

  public getLastMatchManifests(): MatchManifestSnapshot | null {
    return this.lastMatchManifests;
  }

  private buildSideManifest(
    owner: 'HUMAN' | 'AI',
    roster: SavedDeck,
    resolvedDefs: CardDefinition[],
    playableCards: Map<string, PlayableCardDefinition>,
    newlyGenerated: boolean,
    generationPathway: string,
    seed: number | null,
    aiDiag?: AIDeckDiagnostics | null
  ): MatchSideManifest {
    const entries: MatchDeckManifestEntry[] = [];
    const diagCardMap = new Map<string, { department: string; source: 'OFFICIAL' | 'IMPORTED' }>();
    if (aiDiag) {
      for (const c of aiDiag.cards) {
        diagCardMap.set(c.cardId, { department: c.department, source: c.source });
      }
      if (aiDiag.supervisor) {
        diagCardMap.set(aiDiag.supervisor.cardId, {
          department: aiDiag.supervisor.department,
          source: aiDiag.supervisor.source,
        });
      }
    }

    const defById = new Map<string, CardDefinition>();
    for (const def of resolvedDefs) {
      if (!defById.has(def.id)) {
        defById.set(def.id, def);
      }
    }

    let totalCards = 0;
    let supervisorCount = 0;
    let nonSupervisorCount = 0;
    let maxCopiesFound = 0;
    let importedCardCount = 0;
    let officialCardCount = 0;
    const uniqueNonSupervisorIds = new Set<string>();

    for (const rawEntry of roster.cards) {
      const cardId = rawEntry.cardId.trim();
      const quantity = Math.floor(Number(rawEntry.quantity) || 0);
      if (!cardId || quantity <= 0) continue;

      const builtIn = this.bridge.getBuiltInCard(cardId);
      const playable = playableCards.get(cardId);
      const engineDef = defById.get(cardId);
      const isOfficial = Boolean(builtIn) || BUILT_IN_CARD_IDS.has(cardId);
      const source: 'OFFICIAL' | 'IMPORTED' = isOfficial ? 'OFFICIAL' : 'IMPORTED';
      const rawRarity = builtIn?.rarity || playable?.rarity || engineDef?.rarity || 'COMMON';
      const rarity = (normalizeCardRarity(rawRarity) || rawRarity) as CardRarity;
      const isSupervisor = isSupervisorCard({
        rarity,
        subtype: (playable as any)?.subtype || builtIn?.subtype || engineDef?.subtype,
        isSupervisor: (playable as any)?.isSupervisor || builtIn?.isSupervisor || engineDef?.isSupervisor,
      });
      const name = builtIn?.name || playable?.displayName || engineDef?.name || cardId;
      const cardType = builtIn?.cardType || playable?.cardType || engineDef?.cardType || 'CHARACTER';
      const department =
        builtIn?.department ||
        playable?.department ||
        diagCardMap.get(cardId)?.department ||
        'UNKNOWN';
      const shiftCost =
        builtIn?.shiftCost ?? playable?.shiftCost ?? engineDef?.baseCost ?? 0;

      totalCards += quantity;
      if (quantity > maxCopiesFound) {
        maxCopiesFound = quantity;
      }
      if (source === 'IMPORTED') {
        importedCardCount += quantity;
      } else {
        officialCardCount += quantity;
      }
      if (isSupervisor) {
        supervisorCount += quantity;
      } else {
        nonSupervisorCount += quantity;
        uniqueNonSupervisorIds.add(cardId);
      }

      entries.push({
        cardId,
        templateId: engineDef?.id || cardId,
        name,
        cardType,
        rarity,
        source,
        quantity,
        department,
        shiftCost,
        eligible: true,
      });
    }

    const legalityChecks = {
      exact30Cards: totalCards === 30,
      exact1Supervisor: supervisorCount === 1,
      exact29NonSupervisors: nonSupervisorCount === 29,
      max2CopiesPerTitle: maxCopiesFound <= 2,
      min15UniqueNonSupervisors: uniqueNonSupervisorIds.size >= 15,
      allPassed:
        totalCards === 30 &&
        supervisorCount === 1 &&
        nonSupervisorCount === 29 &&
        maxCopiesFound <= 2 &&
        uniqueNonSupervisorIds.size >= 15,
    };

    return {
      owner,
      deckId: roster.id,
      deckName: roster.name,
      newlyGenerated,
      generationPathway,
      seed,
      totalCards,
      supervisorCount,
      nonSupervisorCount,
      uniqueNonSupervisorCount: uniqueNonSupervisorIds.size,
      maxCopiesFound,
      importedCardCount,
      officialCardCount,
      legalityChecks,
      cards: entries,
      excludedCards: aiDiag?.excludedCards,
    };
  }

  public setBattlefield(battlefield: BattlefieldSelection): void {
    if (battlefield === 'RANDOM') {
      const themes: BattlefieldTheme[] = ['FILM_STUDIO', 'RENTAL_CENTRE', 'CHRISTMAS_FANTASY'];
      this.currentBattlefield = themes[Math.floor(Math.random() * themes.length)];
    } else {
      this.currentBattlefield = battlefield;
    }
    if (this.visualState) {
      this.visualState.battlefieldTheme = this.currentBattlefield;
      this.notify();
    }
  }

  private syncVisualState(): void {
    if (this.engineState) {
      this.visualState = convertEngineToVisualState(
        this.engineState,
        this.artworkManager,
        this.bridge,
        this.currentDifficulty,
        this.currentBattlefield
      );
      this.notify();
    }
  }

  public getState(): VisualGameState {
    return this.visualState;
  }

  public getEngineState(): GameState | null {
    return this.engineState;
  }

  public getLeasedArchiveIds(): string[] {
    return [...this.leasedArchiveIds];
  }

  public subscribe(listener: (state: VisualGameState) => void): () => void {
    this.listeners.push(listener);
    listener(this.visualState);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener(this.visualState);
    }
  }

  /**
   * Initializes and starts a new live match using validated saved rosters.
   * If validation fails, leaves the existing match state completely untouched.
   */
  public async startMatchWithRosters(
    p1Roster: SavedDeck,
    p2Roster?: SavedDeck,
    options?: {
      prngSeed?: number;
      matchId?: string;
      shuffleDecks?: boolean;
      difficulty?: AIDifficulty;
      battlefield?: BattlefieldSelection;
    }
  ): Promise<MatchLaunchResult> {
    // 1. Validate Player 1 roster
    const p1Report = await validateRosterForMatch(p1Roster, this.bridge, this.storage);
    if (!p1Report.valid || !p1Report.resolvedDeckDefs) {
      return {
        success: false,
        error: `Player 1 roster validation failed: ${p1Report.errors.join('; ')}`,
        validationReport: p1Report,
        leasedArchiveIds: [],
      };
    }

    // 2. Validate Player 2 roster (or use dynamic collection-based AI deck)
    let p2DeckDefs: CardDefinition[];
    const p2Playables = new Map<string, PlayableCardDefinition>();
    let resolvedP2Roster: SavedDeck;
    let p2GeneratedSeed: number | null = null;
    let p2NewlyGenerated = false;
    let p2GenerationPathway = 'Explicitly Supplied SavedDeck Roster';
    let nextAIDeckDiagnostics: AIDeckDiagnostics | null = null;

    if (p2Roster) {
      const p2Report = await validateRosterForMatch(p2Roster, this.bridge, this.storage);
      if (!p2Report.valid || !p2Report.resolvedDeckDefs) {
        return {
          success: false,
          error: `Player 2 roster validation failed: ${p2Report.errors.join('; ')}`,
          validationReport: p2Report,
          leasedArchiveIds: [],
        };
      }
      // Explicit fixed roster never inherits AI deck-builder diagnostics from an earlier match
      // (committed atomically with engineState in Step 5 so failed lease acquisition rolls back cleanly)
      nextAIDeckDiagnostics = null;
      resolvedP2Roster = p2Roster;
      p2DeckDefs = p2Report.resolvedDeckDefs;
      if (p2Report.playableCards) {
        p2Report.playableCards.forEach((v, k) => p2Playables.set(k, v));
      }
    } else {
      // Stage D: Dynamically construct legal AI deck from the unified collection pool
      const catalog = await this.bridge.getCollectionCards({ loadArtwork: false });
      const difficulty = options?.difficulty || this.currentDifficulty;
      const seed = options?.prngSeed !== undefined
        ? options.prngSeed
        : Math.floor(Math.random() * 0xFFFFFFFF);

      const construction = aiDeckBuilder.constructDeck(catalog, {
        difficulty,
        prngSeed: seed,
      });

      if (!construction.success || !construction.deck) {
        const errorMsg = construction.errors && construction.errors.length > 0
          ? construction.errors.join('; ')
          : 'Failed to construct legal AI deck from collection.';
        console.warn('[LiveGameController] Collection-based AI deck construction failed:', errorMsg);
        return {
          success: false,
          error: `AI deck construction failed: ${errorMsg}`,
          leasedArchiveIds: [],
        };
      }

      resolvedP2Roster = construction.deck;
      p2GeneratedSeed = seed;
      p2NewlyGenerated = true;
      p2GenerationPathway = 'aiDeckBuilder.constructDeck(unifiedCollectionCatalog)';

      // Authoritative validation of the generated AI deck
      const p2Report = await validateRosterForMatch(construction.deck, this.bridge, this.storage);
      if (!p2Report.valid || !p2Report.resolvedDeckDefs) {
        return {
          success: false,
          error: `Generated AI roster validation failed: ${p2Report.errors.join('; ')}`,
          validationReport: p2Report,
          leasedArchiveIds: [],
        };
      }
      nextAIDeckDiagnostics = construction.diagnostics;
      this.lastAIDeckDiagnostics = construction.diagnostics;
      p2DeckDefs = p2Report.resolvedDeckDefs;
      if (p2Report.playableCards) {
        p2Report.playableCards.forEach((v, k) => p2Playables.set(k, v));
      }
    }

    // 3. Acquire artwork leases for imported cards in both decks
    const newLeases: string[] = [];
    try {
      if (p1Report.playableCards) {
        for (const [cardId, playable] of p1Report.playableCards.entries()) {
          if (playable.artworkPositioning) {
            this.bridge.registerCardPositioning(cardId, playable.artworkPositioning);
            this.bridge.registerCardPositioning(playable.playableCardId, playable.artworkPositioning);
          }
          if (playable.archiveId) {
            this.bridge.registerCardArchiveMapping(cardId, playable.archiveId);
            this.bridge.registerCardArchiveMapping(playable.playableCardId, playable.archiveId);
            if (!newLeases.includes(playable.archiveId)) {
              const url = await this.artworkManager.acquireArtworkUrl(playable.archiveId, 'FRONT');
              if (url) {
                newLeases.push(playable.archiveId);
              }
            }
          }
        }
      }

      for (const [cardId, playable] of p2Playables.entries()) {
        if (playable.artworkPositioning) {
          this.bridge.registerCardPositioning(cardId, playable.artworkPositioning);
          this.bridge.registerCardPositioning(playable.playableCardId, playable.artworkPositioning);
        }
        if (playable.archiveId) {
          this.bridge.registerCardArchiveMapping(cardId, playable.archiveId);
          this.bridge.registerCardArchiveMapping(playable.playableCardId, playable.archiveId);
          if (!newLeases.includes(playable.archiveId)) {
            const url = await this.artworkManager.acquireArtworkUrl(playable.archiveId, 'FRONT');
            if (url) {
              newLeases.push(playable.archiveId);
            }
          }
        }
      }

      if (options?.difficulty) {
        this.currentDifficulty = options.difficulty;
      }
      if (options?.battlefield) {
        if (options.battlefield === 'RANDOM') {
          const themes: BattlefieldTheme[] = ['FILM_STUDIO', 'RENTAL_CENTRE', 'CHRISTMAS_FANTASY'];
          const randIndex = Math.floor(Math.random() * themes.length);
          this.currentBattlefield = themes[randIndex];
        } else {
          this.currentBattlefield = options.battlefield;
        }
      }

      // 3b. Collect eligible Deck Builder Work Study artwork pool for Stand-In Crew (TEMP INTERN token)
      const deckBuilderCatalog = await this.bridge.getUnifiedPlayableCatalog({ loadArtwork: true });
      const workStudyArtPool = collectEligibleWorkStudyArtworkPool(deckBuilderCatalog);
      const keepArchiveIds = new Set(workStudyArtPool.archiveIds);
      for (const card of deckBuilderCatalog) {
        if (!card.archiveId || !card.imageUrl) continue;
        if (keepArchiveIds.has(card.archiveId)) {
          if (newLeases.includes(card.archiveId)) {
            // Already leased by deck rosters — release the extra catalog ref
            this.artworkManager.releaseArtworkUrl(card.archiveId, 'FRONT');
          } else {
            newLeases.push(card.archiveId);
          }
        } else {
          // Non-Work-Study card — release the temporary catalog check ref immediately
          this.artworkManager.releaseArtworkUrl(card.archiveId, 'FRONT');
        }
      }

      // 4. Initialize pure TypeScript engine match
      const explicitMatchId = typeof options?.matchId === 'string' ? options.matchId.trim() : '';
      const matchId = explicitMatchId.length > 0 ? explicitMatchId : generateUniqueMatchId('bw-match');
      const matchPrngSeed = options?.prngSeed !== undefined ? options.prngSeed : 123456789;
      const engineState = createInitialGameState({
        matchId,
        config: 'CONFIG_D',
        p1Deck: p1Report.resolvedDeckDefs,
        p2Deck: p2DeckDefs,
        prngSeed: matchPrngSeed,
        shuffleDecks: Boolean(options?.shuffleDecks),
        tempInternArtworkPool: workStudyArtPool.cardIds,
      });

      const nextVisualState = convertEngineToVisualState(
        engineState,
        this.artworkManager,
        this.bridge,
        this.currentDifficulty,
        this.currentBattlefield
      );

      // 5. Commit state, store exact manifest snapshot, and release previous match leases
      this.releaseCurrentLeases();
      this.leasedArchiveIds = newLeases;
      this.engineState = engineState;
      this.visualState = nextVisualState;
      this.lastAIDeckDiagnostics = nextAIDeckDiagnostics;
      this.lastMatchManifests = {
        matchId,
        capturedAt: new Date().toISOString(),
        prngSeed: matchPrngSeed,
        difficulty: this.currentDifficulty,
        battlefieldTheme: this.currentBattlefield,
        p1: this.buildSideManifest(
          'HUMAN',
          p1Roster,
          p1Report.resolvedDeckDefs,
          p1Report.playableCards || new Map<string, PlayableCardDefinition>(),
          false,
          'SavedDeckService / DeckBuilder UI Roster Selection',
          null,
          null
        ),
        p2: this.buildSideManifest(
          'AI',
          resolvedP2Roster,
          p2DeckDefs,
          p2Playables,
          p2NewlyGenerated,
          p2GenerationPathway,
          p2GeneratedSeed,
          nextAIDeckDiagnostics
        ),
      };
      this.notify();

      return {
        success: true,
        matchId,
        gameState: engineState,
        visualState: this.visualState,
        leasedArchiveIds: newLeases,
      };
    } catch (err) {
      // Roll back newly acquired leases specifically for this attempted match
      for (const archiveId of newLeases) {
        this.artworkManager.releaseArtworkUrl(archiveId, 'FRONT');
      }
      return {
        success: false,
        error: `Match initialization failed: ${err instanceof Error ? err.message : String(err)}`,
        leasedArchiveIds: [],
      };
    }
  }

  /**
   * Advances the match phase in the live engine.
   * Returns observable status payload indicating whether turn advancement succeeded.
   */
  public advancePhase(): { success: boolean; error?: string } {
    if (!this.engineState) {
      defaultMockController.advancePhase();
      this.visualState = defaultMockController.getState();
      this.notify();
      return { success: true };
    }

    const res = advanceToNextPhase(this.engineState);
    this.syncVisualState();
    return { success: res.success, error: res.error };
  }

  /**
   * Plays a card from hand to a tactical battlefield slot or targets an active friendly character for Equipment.
   */
  public playCard(cardInstanceId: string, targetSlotIndex: number, targetHostInstanceId?: string): boolean {
    if (!this.engineState) {
      const res = defaultMockController.playCard(cardInstanceId, targetSlotIndex, targetHostInstanceId);
      this.visualState = defaultMockController.getState();
      this.notify();
      return res;
    }

    const action: GameEngineAction = {
      type: 'PLAY_CARD',
      playerId: this.engineState.activePlayerId,
      cardInstanceId,
      targetSlotIndex,
      targetHostInstanceId,
    };

    const result = executeAction(this.engineState, action);
    if (result.success) {
      this.syncVisualState();
      return true;
    }

    return false;
  }

  /**
   * Resolves a mandatory engine pending decision (ABILITY_TARGET_SELECTION or EQUIPMENT_ATTACHMENT_SELECTION).
   */
  public resolvePendingDecision(targetInstanceId: string): boolean {
    if (!this.engineState || !this.engineState.pendingDecision) {
      return false;
    }

    const decision = this.engineState.pendingDecision;
    if (decision.type === 'ABILITY_TARGET_SELECTION') {
      let target: AbilityTarget | undefined;
      const opponentId = decision.playerId === 'p1' ? 'p2' : 'p1';
      if (targetInstanceId === 'OPPONENT_SUPERVISOR') {
        const hasP2 = Array.isArray(decision.allowedTargets) && decision.allowedTargets.some((opt) => opt.target?.type === 'SUPERVISOR' && opt.target.playerId === 'p2');
        const hasOpp = Array.isArray(decision.allowedTargets) && decision.allowedTargets.some((opt) => opt.target?.type === 'SUPERVISOR' && opt.target.playerId === opponentId);
        targetInstanceId = hasP2 ? 'p2' : (hasOpp ? opponentId : 'p2');
      } else if (targetInstanceId === 'PLAYER_SUPERVISOR') {
        const hasP1 = Array.isArray(decision.allowedTargets) && decision.allowedTargets.some((opt) => opt.target?.type === 'SUPERVISOR' && opt.target.playerId === 'p1');
        const hasSelf = Array.isArray(decision.allowedTargets) && decision.allowedTargets.some((opt) => opt.target?.type === 'SUPERVISOR' && opt.target.playerId === decision.playerId);
        targetInstanceId = hasP1 ? 'p1' : (hasSelf ? decision.playerId : 'p1');
      }
      if (Array.isArray(decision.allowedTargets)) {
        const option = decision.allowedTargets.find((opt) => {
          if (opt.target.type === 'CHARACTER') {
            return opt.target.characterInstanceId === targetInstanceId;
          }
          if (opt.target.type === 'QUEUE_TICKET') {
            return opt.target.ticketId === targetInstanceId;
          }
          if (opt.target.type === 'SUPERVISOR') {
            return opt.target.playerId === targetInstanceId;
          }
          if (opt.target.type === 'EQUIPMENT') {
            return opt.target.equipmentInstanceId === targetInstanceId || opt.target.hostInstanceId === targetInstanceId;
          }
          return false;
        });
        if (option) target = option.target;
      }

      if (!target) {
        if (targetInstanceId === 'p1' || targetInstanceId === 'p2') {
          target = { type: 'SUPERVISOR', playerId: targetInstanceId };
        } else {
          target = { type: 'CHARACTER', characterInstanceId: targetInstanceId };
        }
      }

      const action: GameEngineAction = {
        type: 'RESOLVE_ABILITY_TARGET',
        playerId: decision.playerId,
        target,
      };

      const result = executeAction(this.engineState, action);
      if (result.success) {
        this.syncVisualState();
        return true;
      }
      return false;
    }

    if (decision.type === 'DECK_CARD_SELECTION') {
      const action: GameEngineAction = {
        type: 'RESOLVE_DECK_SELECTION',
        playerId: decision.playerId,
        chosenInstanceId: targetInstanceId,
      };
      const result = executeAction(this.engineState, action);
      if (result.success) {
        this.syncVisualState();
        return true;
      }
      return false;
    }

    if (decision.type === 'EQUIPMENT_ATTACHMENT_SELECTION') {
      const action: GameEngineAction = {
        type: 'SELECT_EQUIPMENT_HOST',
        playerId: decision.playerId,
        hostInstanceId: targetInstanceId,
      };

      const result = executeAction(this.engineState, action);
      if (result.success) {
        this.syncVisualState();
        return true;
      }
      return false;
    }

    if (decision.type === 'CAPACITY_TRIAGE') {
      let triageDecision: any;
      if (targetInstanceId === 'REROUTE_TO_HAND' || targetInstanceId === 'DISCARD_TO_BREAKROOM') {
        triageDecision = { type: targetInstanceId };
      } else {
        triageDecision = { type: 'RETIRE_EXISTING', boardUnitId: targetInstanceId };
      }
      const action: GameEngineAction = {
        type: 'RESOLVE_TRIAGE',
        playerId: decision.playerId,
        ticketId: decision.ticketId,
        decision: triageDecision,
      };

      const result = executeAction(this.engineState, action);
      if (result.success) {
        this.syncVisualState();
        return true;
      }
      return false;
    }

    return false;
  }

  /**
   * Resolves a mandatory engine CAPACITY_TRIAGE decision.
   */
  public resolveTriage(decision: { type: 'RETIRE_EXISTING' | 'REROUTE_TO_HAND' | 'DISCARD_TO_BREAKROOM'; boardUnitId?: string }): boolean {
    if (!this.engineState || !this.engineState.pendingDecision || this.engineState.pendingDecision.type !== 'CAPACITY_TRIAGE') {
      return false;
    }
    const triage = this.engineState.pendingDecision;
    const action: GameEngineAction = {
      type: 'RESOLVE_TRIAGE',
      playerId: triage.playerId,
      ticketId: triage.ticketId,
      decision: decision as any,
    };
    const result = executeAction(this.engineState, action);
    if (result.success) {
      this.syncVisualState();
      return true;
    }
    return false;
  }

  /**
   * Resolves a mandatory engine pending decision for the AI using heuristic target evaluation.
   */
  public resolveAIDecision(): boolean {
    if (!this.engineState || !this.engineState.pendingDecision) {
      return false;
    }
    const resolved = resolvePendingDecisionIfNeeded(this, this.engineState, []);
    if (resolved) {
      this.syncVisualState();
      return true;
    }
    return false;
  }

  /**
   * Executes an attack declaration between characters or against the supervisor.
   */
  public executeAttack(attackerSlot: number, targetSlot: number | 'SUPERVISOR'): boolean {
    if (!this.engineState) {
      const res = defaultMockController.executeAttack(attackerSlot, targetSlot);
      this.visualState = defaultMockController.getState();
      this.notify();
      return res;
    }

    const findSlotByIndex = (slots: any[], idx: number) =>
      slots.find(
        (s) =>
          s.slotId === `slot_${idx}` ||
          (typeof s.slotIndex === 'number' && s.slotIndex === idx)
      );

    const activePlayer = this.engineState.activePlayerId;
    const attackerUnit = findSlotByIndex(this.engineState.players[activePlayer].battlefield, attackerSlot);
    if (!attackerUnit) return false;

    const defenderId = activePlayer === 'p1' ? 'p2' : 'p1';
    let combatTarget: CombatTarget;

    if (targetSlot === 'SUPERVISOR') {
      combatTarget = { type: 'MORALE', targetPlayerId: defenderId };
    } else {
      const defenderUnit = findSlotByIndex(this.engineState.players[defenderId].battlefield, targetSlot);
      if (!defenderUnit) return false;
      combatTarget = {
        type: 'CHARACTER',
        characterInstanceId: defenderUnit.card.instanceId,
      };
    }

    const action: GameEngineAction = {
      type: 'DECLARE_ATTACK',
      playerId: activePlayer,
      attackerInstanceId: attackerUnit.card.instanceId,
      target: combatTarget,
    };

    const result = executeAction(this.engineState, action);
    if (result.success) {
      this.syncVisualState();
      return true;
    }

    return false;
  }

  /**
   * Submits a card from hand to the Booking Queue with the given duration.
   * Used by the AI opponent to queue high-cost cards for a Shift discount.
   * Returns true if the QUEUE_CARD action was accepted by the engine.
   */
  public queueCard(cardInstanceId: string, queueDuration: number): boolean {
    if (!this.engineState) {
      // No live engine — demo mode does not support queue submission from AI
      return false;
    }

    const action: GameEngineAction = {
      type: 'QUEUE_CARD',
      playerId: this.engineState.activePlayerId,
      cardInstanceId,
      queueDuration,
    };

    const result = executeAction(this.engineState, action);
    if (result.success) {
      this.syncVisualState();
      return true;
    }

    return false;
  }

  /**
   * Executes the once-per-turn 2-Shift Direct Strike against the opposing player.
   */
  public directStrike(): boolean {
    if (!this.engineState || this.engineState.status !== 'ACTIVE') {
      return false;
    }

    const action: GameEngineAction = {
      type: 'DIRECT_STRIKE',
      playerId: this.engineState.activePlayerId,
    };

    const result = executeAction(this.engineState, action);
    if (result.success) {
      this.syncVisualState();
      return true;
    }

    return false;
  }

  /**
   * Executes the once-per-turn 2-Shift OverTime Draw (unlocks at 5+ Shift capacity;
   * locks Direct Strike for the remainder of the turn).
   */
  public overtimeDraw(): boolean {
    if (!this.engineState || this.engineState.status !== 'ACTIVE') {
      return false;
    }

    const action: GameEngineAction = {
      type: 'OVERTIME_DRAW',
      playerId: this.engineState.activePlayerId,
    };

    const result = executeAction(this.engineState, action);
    if (result.success) {
      this.syncVisualState();
      return true;
    }

    return false;
  }

  /**
   * Expedites a booking queue ticket using a Master Key.
   */
  public expediteTicket(ticketId: string): void {
    if (!this.engineState) {
      defaultMockController.expediteTicket(ticketId);
      this.visualState = defaultMockController.getState();
      this.notify();
      return;
    }

    const action: GameEngineAction = {
      type: 'USE_MASTER_KEY',
      playerId: this.engineState.activePlayerId,
    };

    const result = executeAction(this.engineState, action);
    if (result.success) {
      this.syncVisualState();
    }
  }

  /**
   * Returns true if an engine-backed live match is currently active (in progress and not completed).
   * Returns false if in demo/mock mode or if the match has concluded.
   */
  public isLiveMatch(): boolean {
    return this.engineState !== null && this.engineState.status === 'ACTIVE';
  }

  /**
   * Explicit query returning true only when an active, in-progress live match exists.
   */
  public isLiveMatchActive(): boolean {
    return this.engineState !== null && this.engineState.status === 'ACTIVE';
  }

  /**
   * Returns true if controller is currently operating with a live TypeScript engine state
   * (regardless of whether the match is active or completed), false if in legacy mock/demo mode.
   */
  public isEngineBacked(): boolean {
    return this.engineState !== null;
  }

  /**
   * Returns true if an engine-backed match has concluded (status === 'COMPLETED').
   */
  public isMatchCompleted(): boolean {
    return this.engineState !== null && this.engineState.status === 'COMPLETED';
  }

  /**
   * Explicitly loads and restores the demonstration battlefield state.
   */
  public loadDemoBattlefield(): void {
    this.releaseCurrentLeases();
    this.engineState = null;
    this.lastMatchManifests = null;
    defaultMockController.reset();
    this.visualState = defaultMockController.getState();
    this.notify();
  }

  /**
   * Returns the next planned action for the computer opponent.
   */
  public getNextAIAction(difficultyOverride?: AIDifficulty): AIActionStep {
    const diff = difficultyOverride || this.currentDifficulty;
    if (!this.engineState) {
      return defaultMockController.getNextAIAction();
    }
    return getNextAIAction(this, diff);
  }

  /**
   * Executes a full computer opponent turn if Player 2 is active.
   */
  public executeAITurn(difficultyOverride?: AIDifficulty): AITurnResult {
    const diff = difficultyOverride || this.currentDifficulty;
    if (!this.engineState) {
      const res = defaultMockController.executeAITurn();
      this.visualState = defaultMockController.getState();
      if (this.visualState) {
        this.visualState.difficulty = diff;
        this.visualState.battlefieldTheme = this.currentBattlefield;
      }
      this.notify();
      return res;
    }
    const res = executeAIOpponentTurn(this, diff);
    if (this.engineState) {
      this.syncVisualState();
      this.notify();
    }
    return res;
  }

  /**
   * Resets the controller and restores initial demonstration state.
   */
  public reset(): void {
    this.releaseCurrentLeases();
    this.engineState = null;
    this.lastMatchManifests = null;
    this.lastAIDeckDiagnostics = null;
    defaultMockController.reset();
    this.visualState = this.createDefaultVisualState();
    this.notify();
  }

  /**
   * Releases all artwork leases when match ends or component unmounts.
   */
  public dispose(): void {
    this.releaseCurrentLeases();
  }

  private releaseCurrentLeases(): void {
    for (const archiveId of this.leasedArchiveIds) {
      this.artworkManager.releaseArtworkUrl(archiveId, 'FRONT');
    }
    this.leasedArchiveIds = [];
  }

  private createDefaultVisualState(): VisualGameState {
    const state = defaultMockController.getState();
    return {
      ...state,
      difficulty: this.currentDifficulty,
      battlefieldTheme: this.currentBattlefield,
    };
  }
}

// Global default singleton instance
export const liveGameController = new LiveGameController();

// ============================================================================
// 6. APP LAUNCH ORCHESTRATION & CONCURRENCY GUARD
// ============================================================================

export interface AppLaunchMatchOptions {
  isDeployingRef: { current: boolean };
  deckOrId?: SavedDeck | string;
  p2DeckOrId?: SavedDeck | string;
  matchId?: string;
  deckService?: SavedDeckService;
  progressService?: Pick<StoryProgressService, 'getCampaignProgress'>;
  skipGlobalUnlockCheck?: boolean;
  controller?: LiveGameController;
  difficulty?: AIDifficulty;
  battlefield?: BattlefieldSelection;
  onSuccess?: () => void;
  onError?: (modalError: { title: string; errors: string[] }) => void;
}

export interface AppLaunchMatchResult {
  executed: boolean;
  success?: boolean;
  matchId?: string;
  error?: string;
}

/**
 * Production orchestration helper for launching matches from App.tsx.
 * Provides a synchronous re-entrancy guard to prevent duplicate or overlapping launches.
 */
export async function executeAppLaunchMatch({
  isDeployingRef,
  deckOrId,
  p2DeckOrId,
  matchId,
  deckService = savedDeckService,
  progressService,
  skipGlobalUnlockCheck = false,
  controller = liveGameController,
  difficulty = 'TECHNOLOGIST',
  battlefield = 'RANDOM',
  onSuccess,
  onError,
}: AppLaunchMatchOptions): Promise<AppLaunchMatchResult> {
  if (isDeployingRef.current) {
    return { executed: false, error: 'Deployment already in progress' };
  }
  isDeployingRef.current = true;
  try {
    let deck: SavedDeck | null = null;
    if (typeof deckOrId === 'object' && deckOrId !== null) {
      deck = deckOrId;
    } else if (typeof deckOrId === 'string') {
      deck = deckService.getDeck(deckOrId);
    } else {
      deck = deckService.getActiveDeck();
    }

    if (!deck) {
      onError?.({
        title: 'No Active Roster Found',
        errors: ['Please select or assemble an operational roster in the Deck Builder before deploying to the battlefield.'],
      });
      return { executed: true, success: false, error: 'No Active Roster Found' };
    }

    if (!skipGlobalUnlockCheck) {
      const availability = resolveGlobalCardAvailability({ progressService });
      const unlockCheck = validateDeckAgainstGlobalAvailability(deck.cards, availability);
      if (!unlockCheck.valid) {
        onError?.({
          title: 'Locked Cards in Roster',
          errors: [
            `This roster contains ${unlockCheck.lockedCardIds.length} card(s) that are not yet unlocked in Story Mode. Progress through Story Mode or select your unlocked Story roster before deploying.`,
            ...unlockCheck.errors.slice(0, 4),
          ],
        });
        return { executed: true, success: false, error: 'Roster contains locked Story Mode cards.' };
      }
    }

    let p2Deck: SavedDeck | undefined = undefined;
    if (typeof p2DeckOrId === 'object' && p2DeckOrId !== null) {
      p2Deck = p2DeckOrId;
    } else if (typeof p2DeckOrId === 'string') {
      p2Deck = deckService.getDeck(p2DeckOrId) || undefined;
    }

    // Generate fresh cryptographic random 32-bit seed for unbiased deck shuffling
    let prngSeed: number;
    try {
      if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
        prngSeed = window.crypto.getRandomValues(new Uint32Array(1))[0];
      } else {
        prngSeed = Math.floor(Math.random() * 0xFFFFFFFF);
      }
    } catch {
      prngSeed = Math.floor(Math.random() * 0xFFFFFFFF);
    }

    const result = await controller.startMatchWithRosters(deck, p2Deck, {
      prngSeed,
      matchId,
      shuffleDecks: true,
      difficulty,
      battlefield,
    });
    if (!result.success) {
      const errorList = result.validationReport?.errors && result.validationReport.errors.length > 0
        ? result.validationReport.errors
        : [result.error || 'Failed to initialize match with the selected roster.'];
      onError?.({
        title: 'Roster Deployment Blocked',
        errors: errorList,
      });
      return { executed: true, success: false, error: result.error || 'Roster Deployment Blocked' };
    }

    onSuccess?.();
    return {
      executed: true,
      success: true,
      matchId: result.matchId ?? result.gameState?.matchId,
    };
  } finally {
    isDeployingRef.current = false;
  }
}
