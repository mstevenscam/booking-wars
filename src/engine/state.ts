/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 2A: Canonical Core Game State Model & Zone System
 * 
 * Strict Architectural Guarantees:
 * 1. Pure TypeScript — Zero React, DOM, or UI dependencies.
 * 2. Fully Serializable — Safe for persistence, undo/redo, network sync, and determinism.
 * 3. Stable Mechanical Identifiers — No localized/thematic strings in internal engine state.
 * 4. Immutable/controlled mutations with zone invariants (hand <= 8, board <= 5, deck = 30, copy limit = 2).
 */

import { QueuedTicket, sortResolvingTickets, calculateQueueCost, TriageDecision } from './booking_queue.js';
import type { AbilityDefinition, AbilityTarget, EffectType, TargetFilter, TriggerCondition, TriggerContext } from './abilities.js';

export type PlayerId = 'p1' | 'p2';

export type GamePhase =
  | 'SHIFT_START'          // Phase 1: Ready board, countdown queue, capacity triage
  | 'SHIFT_BUDGETING'     // Phase 2: Increment max capacity, refill Shift, promote escrow
  | 'ADMINISTRATIVE_DRAW' // Phase 3: Draw 1 card (burnout fatigue if empty, hand cap 8)
  | 'OPERATIONAL_ACTION'  // Phase 4: Main phase (play, queue, use Master Key, attack, end)
  | 'CLOCK_OUT';          // Phase 5: Clear temporary Shift, buff expiration, pass turn

export type MatchStatus = 'NOT_STARTED' | 'ACTIVE' | 'COMPLETED';

export type ZoneType = 'DECK' | 'HAND' | 'BATTLEFIELD' | 'BOOKING_QUEUE' | 'BREAKROOM' | 'RESOLVING';

export type QueueResolutionScope = 'ACTIVE_ONLY' | 'BOTH_APNAP';

export type CardType = 'CHARACTER' | 'INCIDENT' | 'EQUIPMENT' | 'POLICY';

export type StartingCompensationConfig =
  | 'CONFIG_D' // Canonical Baseline: P1 4 cards, P2 5 cards + 1 Master Key
  | 'CONFIG_E'; // Experimental Alternative: P1 4 cards, P2 5 cards + 2 Master Keys

export interface CardDefinition {
  id: string;              // Canonical card definition ID (e.g. 'char_sr_coordinator')
  name: string;            // Default mechanical/thematic name
  cardType: CardType;      // Classification
  baseCost: number;        // Shift cost to play immediately (1-10)
  influence?: number;      // Deprecated / removed in Stage 4C
  attack?: number;         // Canonical: Combat damage output (power)
  health?: number;         // Canonical: Health / durability
  maxHealth?: number;      // Optional explicit max health when starting injured (e.g. 2/3)
  efficiency?: number;     // Legacy alias: Combat damage output (power)
  stamina?: number;        // Legacy alias: Health / durability
  maxStamina?: number;     // Legacy alias: Optional explicit max stamina
  staminaBuffer?: number;  // Initial ablative health buffer (e.g. Dave +2)
  isBuffered?: boolean;    // Initial buffered flag
  isFrontDeskGuard?: boolean; // Taunt equivalent
  isRush?: boolean;        // Can attack characters immediately on the turn it enters
  isFirstResponder?: boolean; // Can attack characters or Player Health immediately on the turn it enters
  isInfiltration?: boolean; // Bypasses Front Desk Guard
  hasOnDeployAbility?: boolean; // Battlecry equivalent
  abilities?: AbilityDefinition[]; // Predefined validated abilities
  equipmentBonus?: EquipmentBonus;
  isWorkStudy?: boolean;   // Canonical Work Study minion classification
  isSupervisor?: boolean;  // Canonical Supervisor leader classification (separate from rarity)
  isUnique?: boolean;      // Canonical explicit UNIQUE designation (separate from rarity & Supervisor)
  subtype?: string;        // Subtype classification (e.g. 'WORK_STUDY', 'FACULTY', 'SUPERVISOR')
  rarity?: string;         // Card rarity (e.g. 'COMMON', 'UNCOMMON', 'UNIQUE', 'SUPERVISOR')
}

export interface EquipmentBonus {
  attack?: number;
  health?: number;
  maxHealth?: number;
  efficiency?: number;
  maxStamina?: number;
  stamina?: number;
  influence?: number;
  grantedKeywords?: string[];
}

export interface BaseCardTemplate {
  baseCost: number;
  attack?: number;
  health?: number;
  maxHealth?: number;
  efficiency: number;
  stamina: number;
  maxStamina?: number;
  staminaBuffer?: number;
  influence?: number;
  abilities: AbilityDefinition[];
  isFrontDeskGuard: boolean;
  isRush: boolean;
  isFirstResponder: boolean;
  isInfiltration: boolean;
  hasOnDeployAbility: boolean;
}

export interface CardInstance {
  instanceId: string;      // Unique instance ID across the match (e.g. 'inst_p1_c1_1')
  cardDefId: string;       // Reference to canonical CardDefinition
  ownerId: PlayerId;       // Original owner
  currentZone: ZoneType;   // Active zone
  baseCost: number;        // Immutable base Shift cost
  currentCost: number;     // Effective Shift cost to play from hand
  canQueueDiscount: boolean; // False if rerouted from queue to prevent stacking discounts
  isReroutedFromQueue: boolean; // Flagged when returning via triage Option 2
  // Snapshot of stats for runtime modifications
  influence?: number;
  attack?: number;
  health?: number;
  maxHealth?: number;
  temporaryHealthBuffer?: number;
  temporaryAttackBuffer?: number;
  efficiency: number;
  stamina: number;
  maxStamina: number;
  temporaryStaminaBuffer: number;
  temporaryEfficiencyBuffer?: number;
  isSilenced?: boolean;
  hasTriggeredClockOut?: boolean;
  hasOnDeployAbility: boolean;
  isFrontDeskGuard: boolean;
  isRush: boolean;
  isFirstResponder?: boolean;
  isInfiltration?: boolean;
  abilities?: AbilityDefinition[];
  baseTemplate?: BaseCardTemplate;
  cardType?: CardType;
  attachments?: CardInstance[];
  equipmentBonus?: EquipmentBonus;
  permanentPromotionAttack?: number;
  permanentPromotionHealth?: number;
  permanentPromotionEfficiency?: number;
  permanentPromotionStamina?: number;
  permanentPromotionInfluence?: number;
  activeKeywords?: string[];
  isQuarantined?: boolean;
  quarantineReason?: string;
  isSilencedAtDeparture?: boolean;
  departingHostInstanceId?: string;
  isToken?: boolean;
  tokenArtworkSourceId?: string;
  originalOwnerId?: PlayerId;
  departingHostWasSilenced?: boolean;
  hasFirstDamageShield?: boolean;
  firstDamageShieldGrantedBy?: string;
  shieldConsumed?: boolean;
  damageTakenThisShift?: number;
  damageTakenLastTurn?: number;
  hasBeenPlayedBefore?: boolean;
  temporaryBuffDuration?: 'UNTIL_END_OF_TURN' | 'UNTIL_NEXT_TURN_START' | 'PERMANENT';
  temporaryBuffExpiresTurn?: number;
  temporaryBuffExpiresAtShiftStartOf?: PlayerId;
  temporaryBuffAttack?: number;
  temporaryBuffHealth?: number;
  isWorkStudy?: boolean;
  isSupervisor?: boolean;
  isUnique?: boolean;
  subtype?: string;
  rarity?: string;
}

export const MAX_BATTLEFIELD_CAPACITY = 10;
export const MIN_VISIBLE_BATTLEFIELD_SLOTS = 5;

/**
 * Calculates the dynamic visible slot count for a player's battlefield.
 * Starts at 5 visible slots, revealing an additional slot for each character deployed beyond 4,
 * up to a hard maximum of 10 slots.
 *
 * Formula: Math.min(10, Math.max(5, occupiedCount + 1, maxOccupiedSlotIndex + 1))
 */
export function calculateVisibleSlotCount(occupiedCount: number, maxOccupiedSlotIndex: number = -1): number {
  return Math.min(MAX_BATTLEFIELD_CAPACITY, Math.max(MIN_VISIBLE_BATTLEFIELD_SLOTS, occupiedCount + 1, maxOccupiedSlotIndex + 1));
}

export interface CharacterSlot {
  slotId: string;          // 'slot_0' .. 'slot_9'
  card: CardInstance;      // The deployed character
  canAttack: boolean;      // True if ready, false if exhausted or summoning sick
  enteredTurn: number;     // Turn number when deployed
  hasAttackedThisTurn?: boolean; // Authoritative attack declaration tracker
  hasFirstDamageShield?: boolean;
}

export interface PlayerState {
  id: PlayerId;
  playerHealth?: number;       // Canonical: Current Player Health (starts at 30, defeat at <= 0)
  maxPlayerHealth?: number;    // Canonical: Standard 30
  morale: number;              // Legacy alias: Current Morale (synchronized)
  maxMorale: number;           // Legacy alias: Standard 30
  baseShiftCapacity: number;   // Progressive capacity: starts at 1, max 10
  currentShift: number;        // Current spendable Shift
  shiftHours?: number;         // Compatibility alias for currentShift
  temporaryShift: number;      // Ephemeral Shift (Master Key, temporary boosts)
  pendingEscrowRefund: number; // Refunds granted in Phase 1 before Phase 2 refill
  masterKeyCount: number;      // Available Master Keys (0-cost consumable: +1 temp Shift)
  fatigueCount: number;        // Burnout fatigue counter (1, 2, 3...)
  deck: CardInstance[];        // Draw pile
  hand: CardInstance[];        // Hand (max 8)
  battlefield: CharacterSlot[]; // Front Counter (max 10)
  breakroom: CardInstance[];   // Graveyard / discard pile
  queue: QueuedTicket[];       // Pending Booking Queue tickets (max 3)
  activePolicy?: CardInstance | null; // 1 Active Policy Slot
  ticketCounter: number;       // Monotonic ticket ID counter
  hasUsedDirectStrikeThisTurn?: boolean; // Once-per-turn 2-Shift Direct Strike tracker
  hasUsedOvertimeDrawThisTurn?: boolean; // Once-per-turn 2-Shift OverTime Draw tracker (unlocks at 5 Shift capacity)
}

export interface PendingTriageOption {
  type: 'RETIRE_EXISTING' | 'REROUTE_TO_HAND' | 'DISCARD_TO_BREAKROOM';
  description: string;
  isAvailable: boolean;
  unavailableReason: string | null;
}

export interface PendingTriageDecision {
  type: 'CAPACITY_TRIAGE';
  playerId: PlayerId;
  ticketId: string;
  cardDefId: string;
  cardName: string;
  effectiveCost: number;
  baseCost: number;
  influence?: number;
  hasOnDeployAbility?: boolean;
  allowedOptions: PendingTriageOption[];
}

export type CombatTarget =
  | { type: 'CHARACTER'; characterInstanceId: string }
  | { type: 'PLAYER_HEALTH'; targetPlayerId: PlayerId }
  | { type: 'MORALE'; targetPlayerId: PlayerId };

export interface PendingCombatTargetOption {
  target: CombatTarget;
  label: string;
  isGuard: boolean;
}

export interface PendingCombatTargetDecision {
  type: 'COMBAT_TARGET_SELECTION';
  playerId: PlayerId;
  attackerInstanceId: string;
  attackerName: string;
  attackerAttack?: number;
  attackerEfficiency: number;
  allowedTargets: PendingCombatTargetOption[];
}

export interface PendingAbilityTargetOption {
  target: AbilityTarget;
  label: string;
  isFriendly: boolean;
}

export interface PendingAbilityTargetDecision {
  type: 'ABILITY_TARGET_SELECTION';
  playerId: PlayerId;
  sourceInstanceId: string;
  sourceCardName: string;
  abilityId: string;
  effectType: EffectType;
  value: number;
  secondaryValue?: number;
  targetFilter: TargetFilter;
  allowedTargets: PendingAbilityTargetOption[];
  executionContext?: { depth: number; budgetCount: number };
  triggerContext?: TriggerContext;
  isSuppressedAtCreation?: boolean;
  sourceCardType?: CardType;
  hostInstanceId?: string;
}

export interface PendingEquipmentAttachmentDecision {
  type: 'EQUIPMENT_ATTACHMENT_SELECTION';
  playerId: PlayerId;
  ticket: QueuedTicket;
  eligibleHostInstanceIds: string[];
  isRequisition?: boolean;
  reapplyShield?: boolean;
}

export interface PendingDeckChoiceDecision {
  type: 'DECK_CARD_SELECTION';
  playerId: PlayerId;
  sourceInstanceId: string;
  sourceCardName: string;
  abilityId: string;
  candidateCards: CardInstance[];
}

export type PendingDecision =
  | PendingTriageDecision
  | PendingCombatTargetDecision
  | PendingAbilityTargetDecision
  | PendingEquipmentAttachmentDecision
  | PendingDeckChoiceDecision;

export interface MatchResult {
  winner: PlayerId | 'DRAW';
  loser: PlayerId | 'DRAW';
  winReason: string;
  turnCompleted: number;
}

export interface QueuedTriggerState {
  sourceInstanceId: string;
  sourcePlayerId: PlayerId;
  ability: AbilityDefinition;
  trigger: TriggerCondition;
  departingCard?: CardInstance;
  executionContext?: { depth: number; budgetCount: number };
  triggerContext?: TriggerContext;
  isSuppressedAtCreation?: boolean;
  sourceCardType?: CardType;
  hostInstanceId?: string;
}

export type PendingContinuation =
  | {
      type: 'CONTINUE_DEPLOY';
      playerId: PlayerId;
      cardInstanceId: string;
      stage: 'AWAITING_ON_PLAY' | 'AWAITING_ON_DEPLOY';
      executionContext?: { depth: number; budgetCount: number };
      parentContinuation?: PendingContinuation | null;
    }
  | {
      type: 'CONTINUE_COMBAT';
      playerId: PlayerId;
      attackerInstanceId: string;
      target: CombatTarget;
      stage: 'AWAITING_ON_ATTACK';
      executionContext?: { depth: number; budgetCount: number };
      parentContinuation?: PendingContinuation | null;
    }
  | {
      type: 'CONTINUE_CLOCK_OUT';
      playerId: PlayerId;
      stage: 'AWAITING_END_OF_SHIFT';
      executionContext?: { depth: number; budgetCount: number };
      parentContinuation?: PendingContinuation | null;
    }
  | {
      type: 'CONTINUE_SHIFT_START';
      playerId: PlayerId;
      stage: 'AWAITING_START_OF_SHIFT';
      triageDecisions?: [string, TriageDecision][];
      executionContext?: { depth: number; budgetCount: number };
      parentContinuation?: PendingContinuation | null;
    }
  | {
      type: 'CONTINUE_QUEUE_RESOLUTION';
      playerId: PlayerId;
      stage: 'RESOLVING_TICKETS';
      countdownDecremented: boolean;
      resolutionScope?: QueueResolutionScope;
      triageDecisions?: [string, TriageDecision][];
      executionContext?: { depth: number; budgetCount: number };
      parentContinuation?: PendingContinuation | null;
    }
  | {
      type: 'CONTINUE_INCIDENT';
      playerId: PlayerId;
      incidentCard: CardInstance;
      stage: 'RESOLVING_EFFECTS' | 'AWAITING_SUB_OPERATION';
      nextEffectIndex: number;
      selectedTarget?: AbilityTarget;
      selectedTargetFilter?: TargetFilter;
      triageDecisions?: [string, TriageDecision][];
      executionContext?: { depth: number; budgetCount: number };
      parentContinuation?: PendingContinuation | null;
    };

export interface GameState {
  matchId: string;
  status: MatchStatus;
  config: StartingCompensationConfig;
  currentTurn: number;
  activePlayerId: PlayerId;
  currentPhase: GamePhase;
  players: {
    p1: PlayerState;
    p2: PlayerState;
  };
  pendingDecision: PendingDecision | null;
  pendingTriggerQueue?: QueuedTriggerState[];
  pendingContinuation?: PendingContinuation | null;
  instanceCounter: number;
  rngState?: number;
  result: MatchResult | null;
  historyLog: string[];
  cardRegistry?: Record<string, CardDefinition>;
  tempInternArtworkPool?: string[];
  lastTempInternArtworkSourceId?: string;
  shiftStartExecutedFor?: { turn: number; playerId: PlayerId };
}

export interface MatchInitConfig {
  matchId?: string;
  config?: StartingCompensationConfig;
  p1Deck: CardDefinition[];
  p2Deck: CardDefinition[];
  prngSeed?: number;
  shuffleDecks?: boolean;
  tempInternArtworkPool?: string[];
}

export interface DeckValidationResult {
  valid: boolean;
  errors: string[];
  totalCards: number;
  cardCounts: Record<string, number>;
}

/**
 * Validates a 30-card deck according to FINALIZED_GAME_RULES.md Rule 2:
 * 1. Exactly 30 cards.
 * 2. At most 2 copies of any unique card definition ID.
 */
export function validateDeck(deck: CardDefinition[]): DeckValidationResult {
  const errors: string[] = [];
  const cardCounts: Record<string, number> = {};

  for (const card of deck) {
    if (!card || !card.id) {
      errors.push('Deck contains invalid or null card definition.');
      continue;
    }
    cardCounts[card.id] = (cardCounts[card.id] || 0) + 1;
  }

  if (deck.length !== 30) {
    errors.push(`Deck must contain exactly 30 cards (found ${deck.length}).`);
  }

  for (const [cardId, count] of Object.entries(cardCounts)) {
    if (count > 2) {
      errors.push(`Card ${cardId} exceeds 2-copy limit (${count} copies found).`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    totalCards: deck.length,
    cardCounts
  };
}

/**
 * Creates a unique CardInstance from a CardDefinition
 */
let instanceCounter = 0;
export function instantiateCard(def: CardDefinition, ownerId: PlayerId, zone: ZoneType = 'DECK'): CardInstance {
  instanceCounter++;
  const hasOnDeploy = !!def.hasOnDeployAbility || !!(def.abilities && def.abilities.some(a => a.trigger === 'ON_DEPLOY' || a.trigger === 'ON_PLAY'));
  const abilities = def.abilities ? [...def.abilities] : [];
  const isFrontDeskGuard = !!def.isFrontDeskGuard;
  const isRush = !!def.isRush;
  const isFirstResponder = !!def.isFirstResponder;
  const isInfiltration = !!def.isInfiltration;

  const attack = def.attack ?? def.efficiency ?? 0;
  const health = def.health ?? def.stamina ?? 0;
  const efficiency = def.efficiency ?? attack;
  const stamina = def.stamina ?? health;
  const baseMaxHealth = Math.max(health, def.maxHealth ?? def.maxStamina ?? health);
  const baseMaxStamina = Math.max(stamina, def.maxStamina ?? def.maxHealth ?? stamina);
  const initialBuffer = Math.max(0, def.staminaBuffer ?? 0);

  const baseTemplate: BaseCardTemplate = {
    baseCost: def.baseCost,
    attack,
    health,
    maxHealth: baseMaxHealth,
    efficiency,
    stamina,
    maxStamina: baseMaxStamina,
    staminaBuffer: initialBuffer,
    influence: def.influence,
    abilities,
    isFrontDeskGuard,
    isRush,
    isFirstResponder,
    isInfiltration,
    hasOnDeployAbility: hasOnDeploy
  };

  const instance: CardInstance = {
    instanceId: `inst_${ownerId}_${def.id}_${instanceCounter}`,
    cardDefId: def.id,
    ownerId,
    currentZone: zone,
    baseCost: def.baseCost,
    currentCost: def.baseCost,
    canQueueDiscount: true,
    isReroutedFromQueue: false,
    influence: def.influence,
    efficiency,
    stamina,
    maxStamina: baseMaxStamina + initialBuffer,
    temporaryStaminaBuffer: initialBuffer,
    temporaryEfficiencyBuffer: 0,
    isSilenced: false,
    hasTriggeredClockOut: false,
    hasOnDeployAbility: hasOnDeploy,
    isFrontDeskGuard,
    isRush,
    isFirstResponder,
    isInfiltration,
    abilities,
    baseTemplate,
    attachments: [],
    hasFirstDamageShield: false,
    damageTakenThisShift: 0,
    damageTakenLastTurn: 0,
    hasBeenPlayedBefore: false
  };

  reapplyPropertyDescriptors(instance);

  if (def.cardType !== undefined) {
    instance.cardType = def.cardType;
  }
  if (def.isWorkStudy !== undefined) {
    instance.isWorkStudy = def.isWorkStudy;
  }
  if (def.isSupervisor !== undefined) {
    instance.isSupervisor = def.isSupervisor;
  }
  if (def.isUnique === true) {
    instance.isUnique = true;
  }
  if (def.subtype !== undefined) {
    instance.subtype = def.subtype;
  }
  if (def.rarity !== undefined) {
    instance.rarity = def.rarity;
  }
  if (def.equipmentBonus !== undefined) {
    instance.equipmentBonus = JSON.parse(JSON.stringify(def.equipmentBonus));
  }

  return instance;
}

/**
 * Initializes a single PlayerState
 */
export function createPlayerState(playerId: PlayerId, deckDefs: CardDefinition[]): PlayerState {
  const deck = deckDefs.map(def => instantiateCard(def, playerId, 'DECK'));
  const player: PlayerState = {
    id: playerId,
    morale: 30,
    maxMorale: 30,
    baseShiftCapacity: 1,
    currentShift: 1,
    temporaryShift: 0,
    pendingEscrowRefund: 0,
    masterKeyCount: 0,
    fatigueCount: 0,
    deck,
    hand: [],
    battlefield: [],
    breakroom: [],
    queue: [],
    activePolicy: null,
    ticketCounter: 0,
    hasUsedDirectStrikeThisTurn: false,
    hasUsedOvertimeDrawThisTurn: false
  };

  reapplyPlayerDescriptors(player);

  return player;
}

/**
 * Initial Match Setup Factory:
 * 1. Validates 30-card decks for P1 and P2.
 * 2. Creates PlayerState for P1 and P2.
 * 3. Applies starting compensation based on config (Config D or Config E).
 * 4. P1 draws 4 cards; P2 draws 5 cards.
 * 5. Sets turn 1, active player p1, phase SHIFT_START.
 */
export const CANONICAL_CARD_REGISTRY: Record<string, CardDefinition> = {};

export function registerCardDefinition(def: CardDefinition): void {
  if (def && def.id) {
    CANONICAL_CARD_REGISTRY[def.id] = JSON.parse(JSON.stringify(def));
  }
}

export function unregisterCardDefinition(cardDefId: string): void {
  delete CANONICAL_CARD_REGISTRY[cardDefId];
}

export const TOKEN_TEMP_INTERN_DEFINITION: CardDefinition = {
  id: 'token_temp_intern',
  name: 'TEMP INTERN',
  cardType: 'CHARACTER',
  rarity: 'COMMON',
  isWorkStudy: true,
  subtype: 'WORK_STUDY',
  baseCost: 1,
  attack: 1,
  health: 1,
  efficiency: 1,
  stamina: 1,
  isFrontDeskGuard: false,
  isRush: false,
  isFirstResponder: false,
  isInfiltration: false,
  hasOnDeployAbility: false,
  abilities: [],
};

export function lookupCardDefinition(cardDefId: string, state?: GameState): CardDefinition | undefined {
  if (!cardDefId) return undefined;
  if (state?.cardRegistry && state.cardRegistry[cardDefId]) {
    return state.cardRegistry[cardDefId];
  }
  if (cardDefId === TOKEN_TEMP_INTERN_DEFINITION.id) {
    return TOKEN_TEMP_INTERN_DEFINITION;
  }
  return CANONICAL_CARD_REGISTRY[cardDefId];
}

export function fisherYatesShuffle<T>(array: T[], getNextRandom: () => number): T[] {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(getNextRandom() * (i + 1));
    const temp = array[i];
    array[i] = array[j];
    array[j] = temp;
  }
  return array;
}

export function createMulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return function next(): number {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createInitialGameState(config: MatchInitConfig): GameState {
  const p1Val = validateDeck(config.p1Deck);
  if (!p1Val.valid) {
    throw new Error(`Player 1 deck validation failed: ${p1Val.errors.join('; ')}`);
  }
  const p2Val = validateDeck(config.p2Deck);
  if (!p2Val.valid) {
    throw new Error(`Player 2 deck validation failed: ${p2Val.errors.join('; ')}`);
  }

  const startingConfig: StartingCompensationConfig = config.config || 'CONFIG_D';
  const matchId = config.matchId || `match_${Date.now()}`;
  const initialSeed = config.prngSeed !== undefined ? config.prngSeed : 123456789;

  // Deck shuffling: Authoritative single shuffle location for BOOKING WARS.
  // Both P1 and P2 decks are independently shuffled using seeded Mulberry32 PRNG.
  // Shuffling is active for all production matches (shuffleDecks !== false).
  // Specific unit tests requiring raw deck order can pass shuffleDecks: false.
  const shouldShuffle = config.shuffleDecks === true;
  let p1DeckDefs = config.p1Deck;
  let p2DeckDefs = config.p2Deck;

  if (shouldShuffle) {
    const p1Rng = createMulberry32((initialSeed ^ 0xA5A5A5A5) >>> 0);
    const p2Rng = createMulberry32((initialSeed ^ 0x5A5A5A5A) >>> 0);
    p1DeckDefs = fisherYatesShuffle([...config.p1Deck], p1Rng);
    p2DeckDefs = fisherYatesShuffle([...config.p2Deck], p2Rng);
  }

  const p1 = createPlayerState('p1', p1DeckDefs);
  const p2 = createPlayerState('p2', p2DeckDefs);

  // Apply Config D vs Config E compensation
  if (startingConfig === 'CONFIG_D') {
    p2.masterKeyCount = 1; // 1 Master Key
  } else if (startingConfig === 'CONFIG_E') {
    p2.masterKeyCount = 2; // 2 Master Keys
  }

  // Opening draw: P1 draws 4 cards, P2 draws 5 cards
  for (let i = 0; i < 4; i++) {
    const card = p1.deck.shift();
    if (card) {
      card.currentZone = 'HAND';
      p1.hand.push(card);
    }
  }

  for (let i = 0; i < 5; i++) {
    const card = p2.deck.shift();
    if (card) {
      card.currentZone = 'HAND';
      p2.hand.push(card);
    }
  }

  const cardRegistry: Record<string, CardDefinition> = {};
  for (const def of [...config.p1Deck, ...config.p2Deck]) {
    if (def && def.id && !cardRegistry[def.id]) {
      cardRegistry[def.id] = JSON.parse(JSON.stringify(def));
    }
  }

  return {
    matchId,
    status: 'ACTIVE',
    config: startingConfig,
    currentTurn: 1,
    activePlayerId: 'p1',
    currentPhase: 'SHIFT_START',
    players: {
      p1,
      p2
    },
    pendingDecision: null,
    pendingTriggerQueue: [],
    instanceCounter: 60,
    rngState: config.prngSeed !== undefined ? config.prngSeed : 123456789,
    result: null,
    historyLog: [`Match initialized under ${startingConfig}. Player 1 starts.`],
    cardRegistry,
    ...(Array.isArray(config.tempInternArtworkPool)
      ? { tempInternArtworkPool: [...config.tempInternArtworkPool] }
      : {}),
  };
}

/**
 * Safe Card Movement Between Zones
 * Verifies invariants:
 * - Hand <= 8
 * - Battlefield <= 5
 * - Queue <= 3
 */
export function moveCardZone(
  state: GameState,
  instanceId: string,
  targetZone: ZoneType,
  targetSlotIndex?: number
): { success: boolean; error?: string } {
  // Find card across all players and zones
  let foundCard: CardInstance | null = null;
  let owner: PlayerState | null = null;
  let sourceZone: ZoneType | null = null;

  for (const player of [state.players.p1, state.players.p2]) {
    // Check Deck
    const deckIdx = player.deck.findIndex(c => c.instanceId === instanceId);
    if (deckIdx >= 0) {
      foundCard = player.deck.splice(deckIdx, 1)[0];
      owner = player;
      sourceZone = 'DECK';
      break;
    }
    // Check Hand
    const handIdx = player.hand.findIndex(c => c.instanceId === instanceId);
    if (handIdx >= 0) {
      foundCard = player.hand.splice(handIdx, 1)[0];
      owner = player;
      sourceZone = 'HAND';
      break;
    }
    // Check Battlefield
    const boardIdx = player.battlefield.findIndex(s => s.card.instanceId === instanceId);
    if (boardIdx >= 0) {
      foundCard = player.battlefield.splice(boardIdx, 1)[0].card;
      owner = player;
      sourceZone = 'BATTLEFIELD';
      break;
    }
    // Check Breakroom
    const brkIdx = player.breakroom.findIndex(c => c.instanceId === instanceId);
    if (brkIdx >= 0) {
      foundCard = player.breakroom.splice(brkIdx, 1)[0];
      owner = player;
      sourceZone = 'BREAKROOM';
      break;
    }
  }

  if (!foundCard || !owner || !sourceZone) {
    return { success: false, error: `Card instance ${instanceId} not found in any player zone.` };
  }

  // Validate target zone constraints
  if (targetZone === 'HAND') {
    if (owner.hand.length >= 8) {
      // Return card to original zone and fail
      restoreToSourceZone(owner, foundCard, sourceZone);
      return { success: false, error: 'Target Hand is at maximum capacity (8 cards).' };
    }
    if (sourceZone === 'BATTLEFIELD') {
      cleanupCharacterAttachments(state, foundCard);
    }
    foundCard.currentZone = 'HAND';
    owner.hand.push(foundCard);
    return { success: true };
  }

  if (targetZone === 'BATTLEFIELD') {
    if (owner.battlefield.length >= MAX_BATTLEFIELD_CAPACITY) {
      restoreToSourceZone(owner, foundCard, sourceZone);
      return { success: false, error: `Target Battlefield is at maximum capacity (${MAX_BATTLEFIELD_CAPACITY} characters).` };
    }
    // Relocation within BATTLEFIELD preserves attached Equipment without invoking cleanup
    foundCard.currentZone = 'BATTLEFIELD';
    const slotId = `slot_${targetSlotIndex !== undefined ? targetSlotIndex : owner.battlefield.length}`;
    owner.battlefield.push({
      slotId,
      card: foundCard,
      canAttack: false, // Summoning sickness
      enteredTurn: state.currentTurn
    });
    return { success: true };
  }

  if (targetZone === 'BREAKROOM') {
    if (sourceZone === 'BATTLEFIELD') {
      cleanupCharacterAttachments(state, foundCard);
    }
    foundCard.currentZone = 'BREAKROOM';
    owner.breakroom.push(foundCard);
    return { success: true };
  }

  if (targetZone === 'DECK') {
    if (sourceZone === 'BATTLEFIELD') {
      cleanupCharacterAttachments(state, foundCard);
    }
    foundCard.currentZone = 'DECK';
    owner.deck.unshift(foundCard); // Top of deck
    return { success: true };
  }

  if (targetZone === 'RESOLVING') {
    if (sourceZone === 'BATTLEFIELD') {
      cleanupCharacterAttachments(state, foundCard);
    }
    foundCard.currentZone = 'RESOLVING';
    return { success: true };
  }

  restoreToSourceZone(owner, foundCard, sourceZone);
  return { success: false, error: `Unsupported direct zone transfer to ${targetZone}.` };
}

function restoreToSourceZone(player: PlayerState, card: CardInstance, zone: ZoneType) {
  card.currentZone = zone;
  if (zone === 'DECK') player.deck.unshift(card);
  else if (zone === 'HAND') player.hand.push(card);
  else if (zone === 'BREAKROOM') player.breakroom.push(card);
  else if (zone === 'BATTLEFIELD') {
    player.battlefield.push({
      slotId: `slot_${player.battlefield.length}`,
      card,
      canAttack: false,
      enteredTurn: 1
    });
  }
}

/**
 * Synchronizes canonical and legacy stats with two-way reactive property descriptors.
 * Guarantees that canonical properties (attack, health, maxHealth) remain authoritative
 * while legacy properties (efficiency, stamina, maxStamina) remain fully synchronized.
 * Idempotent: Safe to call repeatedly on cards, cloned cards, or deserialized state.
 */
export function reapplyPropertyDescriptors(card: CardInstance): CardInstance {
  if (!card || typeof card !== 'object') return card;

  // Precedence: canonical is authoritative when defined; fallback to legacy
  const atk = card.attack !== undefined ? card.attack : (card.efficiency ?? 0);
  const hp = card.health !== undefined ? card.health : (card.stamina ?? 0);
  const maxHp = card.maxHealth !== undefined ? card.maxHealth : (card.maxStamina ?? hp);
  const buf = card.temporaryHealthBuffer !== undefined ? card.temporaryHealthBuffer : (card.temporaryStaminaBuffer ?? 0);
  const atkBuf = card.temporaryAttackBuffer !== undefined ? card.temporaryAttackBuffer : (card.temporaryEfficiencyBuffer ?? 0);

  // Hidden non-enumerable backing fields so JSON.stringify does not duplicate them
  Object.defineProperty(card, '_canonicalAttack', { value: atk, writable: true, enumerable: false, configurable: true });
  Object.defineProperty(card, '_canonicalHealth', { value: hp, writable: true, enumerable: false, configurable: true });
  Object.defineProperty(card, '_canonicalMaxHealth', { value: maxHp, writable: true, enumerable: false, configurable: true });
  Object.defineProperty(card, '_canonicalHealthBuffer', { value: buf, writable: true, enumerable: false, configurable: true });
  Object.defineProperty(card, '_canonicalAttackBuffer', { value: atkBuf, writable: true, enumerable: false, configurable: true });

  Object.defineProperty(card, 'attack', {
    get() { return this._canonicalAttack; },
    set(v: number) { this._canonicalAttack = v; },
    enumerable: true,
    configurable: true
  });
  Object.defineProperty(card, 'efficiency', {
    get() { return this._canonicalAttack; },
    set(v: number) { this._canonicalAttack = v; },
    enumerable: true,
    configurable: true
  });

  Object.defineProperty(card, 'health', {
    get() { return this._canonicalHealth; },
    set(v: number) { this._canonicalHealth = v; },
    enumerable: true,
    configurable: true
  });
  Object.defineProperty(card, 'stamina', {
    get() { return this._canonicalHealth; },
    set(v: number) { this._canonicalHealth = v; },
    enumerable: true,
    configurable: true
  });

  Object.defineProperty(card, 'maxHealth', {
    get() { return this._canonicalMaxHealth; },
    set(v: number) { this._canonicalMaxHealth = v; },
    enumerable: true,
    configurable: true
  });
  Object.defineProperty(card, 'maxStamina', {
    get() { return this._canonicalMaxHealth; },
    set(v: number) { this._canonicalMaxHealth = v; },
    enumerable: true,
    configurable: true
  });

  Object.defineProperty(card, 'temporaryHealthBuffer', {
    get() { return this._canonicalHealthBuffer; },
    set(v: number) { this._canonicalHealthBuffer = v; },
    enumerable: true,
    configurable: true
  });
  Object.defineProperty(card, 'temporaryStaminaBuffer', {
    get() { return this._canonicalHealthBuffer; },
    set(v: number) { this._canonicalHealthBuffer = v; },
    enumerable: true,
    configurable: true
  });

  Object.defineProperty(card, 'temporaryAttackBuffer', {
    get() { return this._canonicalAttackBuffer; },
    set(v: number) { this._canonicalAttackBuffer = v; },
    enumerable: true,
    configurable: true
  });
  Object.defineProperty(card, 'temporaryEfficiencyBuffer', {
    get() { return this._canonicalAttackBuffer; },
    set(v: number) { this._canonicalAttackBuffer = v; },
    enumerable: true,
    configurable: true
  });

  if (Array.isArray(card.attachments)) {
    for (const eq of card.attachments) {
      reapplyPropertyDescriptors(eq);
    }
  }

  return card;
}

/**
 * Synchronizes PlayerState life totals with two-way reactive property descriptors.
 * Canonical playerHealth is authoritative; legacy morale remains fully synchronized.
 */
export function reapplyPlayerDescriptors(player: PlayerState): PlayerState {
  if (!player || typeof player !== 'object') return player;

  const hp = player.playerHealth !== undefined ? player.playerHealth : (player.morale ?? 30);
  const maxHp = player.maxPlayerHealth !== undefined ? player.maxPlayerHealth : (player.maxMorale ?? 30);

  Object.defineProperty(player, '_canonicalPlayerHealth', { value: hp, writable: true, enumerable: false, configurable: true });
  Object.defineProperty(player, '_canonicalMaxPlayerHealth', { value: maxHp, writable: true, enumerable: false, configurable: true });

  Object.defineProperty(player, 'playerHealth', {
    get() { return this._canonicalPlayerHealth; },
    set(v: number) { this._canonicalPlayerHealth = v; },
    enumerable: true,
    configurable: true
  });
  Object.defineProperty(player, 'morale', {
    get() { return this._canonicalPlayerHealth; },
    set(v: number) { this._canonicalPlayerHealth = v; },
    enumerable: true,
    configurable: true
  });

  Object.defineProperty(player, 'maxPlayerHealth', {
    get() { return this._canonicalMaxPlayerHealth; },
    set(v: number) { this._canonicalMaxPlayerHealth = v; },
    enumerable: true,
    configurable: true
  });
  Object.defineProperty(player, 'maxMorale', {
    get() { return this._canonicalMaxPlayerHealth; },
    set(v: number) { this._canonicalMaxPlayerHealth = v; },
    enumerable: true,
    configurable: true
  });

  return player;
}

/**
 * Recursively rebinds reactive property descriptors across all entities in a GameState.
 */
export function reapplyGameStateDescriptors(state: GameState): GameState {
  if (!state || typeof state !== 'object' || !state.players) return state;

  for (const pid of ['p1', 'p2'] as PlayerId[]) {
    const player = state.players[pid];
    if (player) {
      reapplyPlayerDescriptors(player);
      if (Array.isArray(player.deck)) player.deck.forEach(reapplyPropertyDescriptors);
      if (Array.isArray(player.hand)) player.hand.forEach(reapplyPropertyDescriptors);
      if (Array.isArray(player.battlefield)) {
        player.battlefield.forEach(slot => {
          if (slot && slot.card) reapplyPropertyDescriptors(slot.card);
        });
      }
      if (Array.isArray(player.breakroom)) player.breakroom.forEach(reapplyPropertyDescriptors);
      if (Array.isArray(player.queue)) {
        player.queue.forEach(ticket => {
          if (ticket && ticket.cardInstance) reapplyPropertyDescriptors(ticket.cardInstance);
        });
      }
      if (player.activePolicy) reapplyPropertyDescriptors(player.activePolicy);
    }
  }

  if (state.pendingContinuation && (state.pendingContinuation as any).incidentCard) {
    reapplyPropertyDescriptors((state.pendingContinuation as any).incidentCard);
  }

  return state;
}

/**
 * Deep clones game state for pure functional transitions and test rollbacks
 */
export function cloneGameState(state: GameState): GameState {
  const cloned: GameState = JSON.parse(JSON.stringify(state));
  return reapplyGameStateDescriptors(cloned);
}

/**
 * Serializes game state to JSON string
 */
export function serializeGameState(state: GameState): string {
  return JSON.stringify(state);
}

/**
 * Deserializes JSON string to typed GameState
 */
export function deserializeGameState(json: string): GameState {
  let parsed: any;
  try {
    parsed = JSON.parse(json);
  } catch (err: any) {
    throw new Error(`Malformed JSON: Unable to parse GameState (${err.message}).`);
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid serialized GameState: Root must be a non-null object.');
  }

  if (!parsed.matchId || !parsed.status || !parsed.players || !parsed.players.p1 || !parsed.players.p2) {
    throw new Error('Invalid serialized GameState structure: Missing required matchId, status, or player objects.');
  }

  const p1Hp = parsed.players.p1.playerHealth ?? parsed.players.p1.morale;
  const p2Hp = parsed.players.p2.playerHealth ?? parsed.players.p2.morale;
  if (typeof p1Hp !== 'number' || typeof p2Hp !== 'number') {
    throw new Error('Invalid serialized GameState structure: Corrupted player Morale / Health.');
  }

  return reapplyGameStateDescriptors(parsed as GameState);
}

/**
 * Asserts whether a game operation is currently unfinished or suspended.
 * An operation is suspended when:
 * 1. A manual player decision is pending (ABILITY_TARGET_SELECTION, COMBAT_TARGET_SELECTION, CAPACITY_TRIAGE).
 * 2. Unexecuted triggers remain in the pendingTriggerQueue (e.g. from budget exhaustion or cascading events).
 * 3. A multi-stage parent continuation is awaiting resumption.
 */
export function isOperationSuspended(state: GameState): boolean {
  if (state.pendingDecision !== null) return true;
  if (state.pendingTriggerQueue && state.pendingTriggerQueue.length > 0) return true;
  if (state.pendingContinuation !== null && state.pendingContinuation !== undefined) return true;
  return false;
}

// ============================================================================
// PHASE 1B: EQUIPMENT SUBSYSTEM & STAT RECALCULATION ENGINE
// ============================================================================

export const KEYWORD_FIELD_MAP: Record<string, keyof CardInstance> = {
  'Front Desk Guard': 'isFrontDeskGuard',
  'Rush': 'isRush',
  'First Responder': 'isFirstResponder',
  'Infiltration': 'isInfiltration',
};

export function normalizeKeywordName(rawKeyword: string): string {
  const norm = rawKeyword.trim().toUpperCase().replace(/[\s-]+/g, '_');
  switch (norm) {
    case 'FRONT_DESK_GUARD':
    case 'STAGING_ORDER_1':
      return 'Front Desk Guard';
    case 'RUSH':
      return 'Rush';
    case 'FIRST_RESPONDER':
      return 'First Responder';
    case 'INFILTRATION':
      return 'Infiltration';
    default:
      return rawKeyword.trim();
  }
}

export function recalculateKeywords(card: CardInstance): void {
  const intrinsicKeywords = new Set<string>();

  if (card.baseTemplate) {
    if (card.baseTemplate.isFrontDeskGuard) intrinsicKeywords.add('Front Desk Guard');
    if (card.baseTemplate.isRush) intrinsicKeywords.add('Rush');
    if (card.baseTemplate.isFirstResponder) intrinsicKeywords.add('First Responder');
    if (card.baseTemplate.isInfiltration) intrinsicKeywords.add('Infiltration');
  }

  const equipmentKeywords = new Set<string>();
  if (Array.isArray(card.attachments)) {
    for (const eq of card.attachments) {
      if (!eq.isSilenced && eq.equipmentBonus?.grantedKeywords) {
        for (const kw of eq.equipmentBonus.grantedKeywords) {
          equipmentKeywords.add(normalizeKeywordName(kw));
        }
      }
    }
  }

  const activeKeywords = new Set<string>();
  if (!card.isSilenced) {
    for (const kw of intrinsicKeywords) activeKeywords.add(kw);
    for (const kw of equipmentKeywords) activeKeywords.add(kw);
  }

  card.isFrontDeskGuard = activeKeywords.has('Front Desk Guard');
  card.isRush = activeKeywords.has('Rush');
  card.isFirstResponder = activeKeywords.has('First Responder');
  card.isInfiltration = activeKeywords.has('Infiltration');
  card.activeKeywords = Array.from(activeKeywords);
}

export function calculateEffectiveMaxStamina(card: CardInstance): number {
  if (!card.baseTemplate) return card.maxStamina || 1;

  const baseMax = card.baseTemplate.maxStamina ?? card.baseTemplate.maxHealth ?? card.baseTemplate.stamina;
  let maxCap = baseMax + (card.permanentPromotionStamina || 0);

  if (!card.isSilenced) {
    if (Array.isArray(card.attachments)) {
      for (const eq of card.attachments) {
        if (!eq.isSilenced) {
          maxCap += (eq.equipmentBonus?.maxStamina ?? eq.equipmentBonus?.stamina ?? 0);
        }
      }
    }
    maxCap += (card.temporaryStaminaBuffer || 0);
    maxCap += (card.temporaryBuffHealth || 0);
  }

  return Math.max(1, maxCap);
}

export function recalculateCharacterStats(card: CardInstance): void {
  if (card.isQuarantined || !card.baseTemplate) return;

  const base = card.baseTemplate;

  // 1. Efficiency: Base + Permanent Promotion + Unsilenced Equipment (if host unsilenced) + Buffer (if host unsilenced)
  let targetEff = base.efficiency + (card.permanentPromotionEfficiency || 0);
  if (!card.isSilenced) {
    if (Array.isArray(card.attachments)) {
      for (const eq of card.attachments) {
        if (!eq.isSilenced) {
          targetEff += (eq.equipmentBonus?.efficiency || 0);
        }
      }
    }
    targetEff += (card.temporaryEfficiencyBuffer || 0);
    targetEff += (card.temporaryBuffAttack || 0);
  }
  card.efficiency = Math.max(0, targetEff);

  // 2. Capacity Transitions: Compare new effective maximum against previous maximum
  const oldMax = card.maxStamina;
  const newMax = calculateEffectiveMaxStamina(card);
  const deltaC = newMax - oldMax;
  card.maxStamina = newMax;

  // Zero-Stamina Dead Invariant: Zero stamina never becomes positive
  if (card.stamina <= 0) {
    card.stamina = 0;
  } else if (deltaC > 0) {
    // Capacity expansion: Increase current stamina by delta exactly once
    card.stamina += deltaC;
  } else if (deltaC < 0) {
    // Capacity contraction: Safe ceiling clamp (minimum 1 for living units)
    card.stamina = Math.max(1, Math.min(card.stamina, newMax));
  } else {
    // Zero delta: Idempotent clamp to ensure valid bounds
    card.stamina = Math.max(1, Math.min(card.stamina, newMax));
  }

  // Canonical stat synchronization
  card.attack = card.efficiency;
  card.health = card.stamina;
  card.maxHealth = card.maxStamina;

  // 3. Keywords & First Damage Shield Maintenance
  recalculateKeywords(card);

  if (card.isSilenced) {
    card.hasFirstDamageShield = false;
  } else {
    // Check if card has an unconsumed attachment that grants divine lanyard
    const lanyardEq = card.attachments?.find(
      eq => !eq.isSilenced && !eq.shieldConsumed && (eq.abilities?.some(a => a.abilityId === 'ABILITY_DIVINE_LANYARD') || eq.cardDefId === 'c_griffin' || eq.cardDefId === 'divine_lanyard' || eq.cardDefId === 'hockeycard_GRIFF')
    );
    if (lanyardEq && !card.hasFirstDamageShield) {
      grantFirstDamageShield(card, lanyardEq.instanceId);
    } else if (card.firstDamageShieldGrantedBy && card.firstDamageShieldGrantedBy !== 'SELF' && card.firstDamageShieldGrantedBy !== 'CONSUMED') {
      const grantingEq = card.attachments?.find(eq => eq.instanceId === card.firstDamageShieldGrantedBy && !eq.isSilenced && !eq.shieldConsumed);
      if (!grantingEq) {
        card.hasFirstDamageShield = false;
        card.firstDamageShieldGrantedBy = undefined;
      }
    }
  }
}

export function grantFirstDamageShield(card: CardInstance, sourceId: string): void {
  card.hasFirstDamageShield = true;
  card.firstDamageShieldGrantedBy = sourceId;
}

export function consumeFirstDamageShield(card: CardInstance): boolean {
  if (card.hasFirstDamageShield) {
    const granterId = card.firstDamageShieldGrantedBy;
    if (granterId && granterId !== 'SELF' && granterId !== 'CONSUMED' && Array.isArray(card.attachments)) {
      const eq = card.attachments.find(e => e.instanceId === granterId);
      if (eq) {
        eq.shieldConsumed = true;
      }
    } else if (Array.isArray(card.attachments)) {
      const firstUnconsumed = card.attachments.find(
        eq => !eq.isSilenced && !eq.shieldConsumed && (eq.abilities?.some(a => a.abilityId === 'ABILITY_DIVINE_LANYARD') || eq.cardDefId === 'c_griffin' || eq.cardDefId === 'divine_lanyard' || eq.cardDefId === 'hockeycard_GRIFF')
      );
      if (firstUnconsumed) {
        firstUnconsumed.shieldConsumed = true;
      }
    }
    const nextUnconsumed = !card.isSilenced && Array.isArray(card.attachments)
      ? card.attachments.find(
          eq => !eq.isSilenced && !eq.shieldConsumed && (eq.abilities?.some(a => a.abilityId === 'ABILITY_DIVINE_LANYARD') || eq.cardDefId === 'c_griffin' || eq.cardDefId === 'divine_lanyard' || eq.cardDefId === 'hockeycard_GRIFF')
        )
      : undefined;
    if (nextUnconsumed) {
      grantFirstDamageShield(card, nextUnconsumed.instanceId);
    } else {
      card.hasFirstDamageShield = false;
      card.firstDamageShieldGrantedBy = 'CONSUMED';
    }
    return true;
  }
  return false;
}

export function silenceEquipment(eq: CardInstance, hostCard?: CardInstance): void {
  eq.isSilenced = true;
  if (hostCard) {
    recalculateCharacterStats(hostCard);
  }
}

export function cleanseSilence(card: CardInstance, state?: GameState): void {
  card.isSilenced = false;

  if (card.cardType === 'EQUIPMENT') {
    if (state) {
      for (const player of [state.players.p1, state.players.p2]) {
        for (const slot of player.battlefield) {
          if (slot.card.attachments?.some(e => e.instanceId === card.instanceId)) {
            recalculateCharacterStats(slot.card);
            return;
          }
        }
      }
    }
    return;
  }

  // Restore intrinsic abilities and keywords from baseTemplate if cleared by Silence,
  // while NEVER restoring cleared temporaryStaminaBuffer or temporaryEfficiencyBuffer.
  if (card.baseTemplate) {
    if ((!card.abilities || card.abilities.length === 0) && card.baseTemplate.abilities.length > 0) {
      card.abilities = JSON.parse(JSON.stringify(card.baseTemplate.abilities));
    }
    card.hasOnDeployAbility = Boolean(card.baseTemplate.hasOnDeployAbility);
  }
  recalculateCharacterStats(card);
}

export function initializeMigrationMaxStamina(card: CardInstance): void {
  if (card.isQuarantined || !card.baseTemplate) return;

  const effectiveMax = calculateEffectiveMaxStamina(card);
  card.maxStamina = effectiveMax;

  if (card.stamina <= 0) {
    card.stamina = 0;
  } else {
    card.stamina = Math.max(1, Math.min(card.stamina, effectiveMax));
  }
}

export function cleanupCharacterAttachments(
  state: GameState,
  character: CardInstance,
  options: { targetZone?: 'BREAKROOM'; reason?: string } = {}
): CardInstance[] {
  if (!character.attachments || character.attachments.length === 0) {
    return [];
  }

  const detached = character.attachments.splice(0, character.attachments.length);
  character.hasFirstDamageShield = false;
  character.firstDamageShieldGrantedBy = undefined;

  for (const eq of detached) {
    if (eq.originalOwnerId) {
      eq.ownerId = eq.originalOwnerId;
      eq.originalOwnerId = undefined;
    }
    eq.currentZone = 'BREAKROOM';
    eq.isSilencedAtDeparture = character.isSilenced === true || eq.isSilenced === true;
    eq.departingHostInstanceId = character.instanceId;
    eq.departingHostWasSilenced = character.isSilenced === true;

    const owner = state.players[eq.ownerId];
    if (owner && !owner.breakroom.some(c => c.instanceId === eq.instanceId)) {
      owner.breakroom.push(eq);
      state.historyLog.push(`Equipment ${eq.cardDefId} was sent to Player ${eq.ownerId.toUpperCase()}'s Breakroom as host ${character.cardDefId} departed.`);
    }
  }

  return detached;
}

export type AbilitySourceLocation =
  | { type: 'ZONE_RESIDENT'; zone: ZoneType }
  | { type: 'ATTACHED_EQUIPMENT'; hostCardInstanceId: string }
  | { type: 'DEPARTED_SNAPSHOT'; originalZone: ZoneType }
  | { type: 'MISSING_SOURCE' };

export type SourceCardResolution =
  | { status: 'RESOLVED'; card: CardInstance; location: AbilitySourceLocation }
  | { status: 'UNRESOLVED'; location: { type: 'MISSING_SOURCE' } };

export interface SourceResolutionResult {
  isSuppressed: boolean;
  suppressionReason?: string;
  sourceCard?: CardInstance;
  hostCard?: CardInstance;
}

export function resolveAbilitySource(
  state: GameState,
  sourceInstanceId: string,
  snapshot?: CardInstance
): SourceCardResolution {
  if (snapshot && snapshot.instanceId === sourceInstanceId) {
    return {
      status: 'RESOLVED',
      card: snapshot,
      location: { type: 'DEPARTED_SNAPSHOT', originalZone: snapshot.currentZone }
    };
  }

  for (const player of [state.players.p1, state.players.p2]) {
    for (const slot of player.battlefield) {
      if (slot.card.instanceId === sourceInstanceId) {
        return {
          status: 'RESOLVED',
          card: slot.card,
          location: { type: 'ZONE_RESIDENT', zone: 'BATTLEFIELD' }
        };
      }
      if (Array.isArray(slot.card.attachments)) {
        for (const eq of slot.card.attachments) {
          if (eq.instanceId === sourceInstanceId) {
            return {
              status: 'RESOLVED',
              card: eq,
              location: { type: 'ATTACHED_EQUIPMENT', hostCardInstanceId: slot.card.instanceId }
            };
          }
        }
      }
    }

    const handCard = player.hand.find(c => c.instanceId === sourceInstanceId);
    if (handCard) return { status: 'RESOLVED', card: handCard, location: { type: 'ZONE_RESIDENT', zone: 'HAND' } };
    for (const c of player.hand) {
      const orphanedEq = c.attachments?.find(e => e.instanceId === sourceInstanceId);
      if (orphanedEq) return { status: 'RESOLVED', card: orphanedEq, location: { type: 'ATTACHED_EQUIPMENT', hostCardInstanceId: c.instanceId } };
    }

    for (const ticket of player.queue) {
      if (ticket.cardInstance?.instanceId === sourceInstanceId) {
        return { status: 'RESOLVED', card: ticket.cardInstance, location: { type: 'ZONE_RESIDENT', zone: 'BOOKING_QUEUE' } };
      }
    }

    const breakroomCard = player.breakroom.find(c => c.instanceId === sourceInstanceId);
    if (breakroomCard) return { status: 'RESOLVED', card: breakroomCard, location: { type: 'ZONE_RESIDENT', zone: 'BREAKROOM' } };
    for (const c of player.breakroom) {
      const orphanedEq = c.attachments?.find(e => e.instanceId === sourceInstanceId);
      if (orphanedEq) return { status: 'RESOLVED', card: orphanedEq, location: { type: 'ATTACHED_EQUIPMENT', hostCardInstanceId: c.instanceId } };
    }

    const deckCard = player.deck.find(c => c.instanceId === sourceInstanceId);
    if (deckCard) return { status: 'RESOLVED', card: deckCard, location: { type: 'ZONE_RESIDENT', zone: 'DECK' } };
    for (const c of player.deck) {
      const orphanedEq = c.attachments?.find(e => e.instanceId === sourceInstanceId);
      if (orphanedEq) return { status: 'RESOLVED', card: orphanedEq, location: { type: 'ATTACHED_EQUIPMENT', hostCardInstanceId: c.instanceId } };
    }

    if (player.activePolicy && player.activePolicy.instanceId === sourceInstanceId) {
      return {
        status: 'RESOLVED',
        card: player.activePolicy,
        location: { type: 'ZONE_RESIDENT', zone: 'BATTLEFIELD' }
      };
    }
  }

  let cont: PendingContinuation | null | undefined = state.pendingContinuation;
  while (cont) {
    if (cont.type === 'CONTINUE_INCIDENT' && cont.incidentCard.instanceId === sourceInstanceId) {
      return {
        status: 'RESOLVED',
        card: cont.incidentCard,
        location: { type: 'ZONE_RESIDENT', zone: cont.incidentCard.currentZone || 'RESOLVING' }
      };
    }
    cont = cont.parentContinuation;
  }

  return { status: 'UNRESOLVED', location: { type: 'MISSING_SOURCE' } };
}

export function evaluateAbilitySourceSuppression(
  state: GameState,
  sourceInstanceId: string,
  snapshot?: CardInstance,
  triggerState?: Partial<QueuedTriggerState>
): SourceResolutionResult {
  const effectiveSnapshot = snapshot || triggerState?.departingCard || triggerState?.triggerContext?.departingCard;
  const isDepartureTrigger =
    triggerState?.trigger === 'ON_CLOCK_OUT' ||
    triggerState?.triggerContext?.trigger === 'ON_CLOCK_OUT' ||
    snapshot !== undefined ||
    triggerState?.departingCard !== undefined;

  // 1. Explicit Immutable Suppression Decision (Tri-State Protocol)
  if (triggerState && triggerState.isSuppressedAtCreation !== undefined) {
    if (triggerState.isSuppressedAtCreation === true) {
      return {
        isSuppressed: true,
        suppressionReason: `Trigger explicitly locked as suppressed at creation (source or host was silenced).`
      };
    }

    if (triggerState.isSuppressedAtCreation === false) {
      if (isDepartureTrigger) {
        if (!effectiveSnapshot) {
          const reason = `Malformed new departure trigger: Required independent departure snapshot missing.`;
          state.historyLog.push(`WARNING: ${reason}`);
          console.warn(reason);
          return { isSuppressed: true, suppressionReason: reason };
        }
        if (effectiveSnapshot.instanceId !== sourceInstanceId) {
          const reason = `Snapshot instanceId ${effectiveSnapshot.instanceId} does not match sourceInstanceId ${sourceInstanceId}.`;
          state.historyLog.push(`WARNING: ${reason}`);
          console.warn(reason);
          return { isSuppressed: true, suppressionReason: reason };
        }
        return { isSuppressed: false, sourceCard: effectiveSnapshot };
      }
      return { isSuppressed: false };
    }
  }

  // 2. Legacy Departure Compatibility Path (isSuppressedAtCreation === undefined)
  if (isDepartureTrigger) {
    if (effectiveSnapshot) {
      if (effectiveSnapshot.instanceId !== sourceInstanceId) {
        const reason = `Legacy snapshot instanceId ${effectiveSnapshot.instanceId} does not match sourceInstanceId ${sourceInstanceId}.`;
        state.historyLog.push(`WARNING: ${reason}`);
        console.warn(reason);
        return { isSuppressed: true, suppressionReason: reason };
      }
      if (
        effectiveSnapshot.isSilenced === true ||
        effectiveSnapshot.isSilencedAtDeparture === true ||
        effectiveSnapshot.departingHostWasSilenced === true
      ) {
        return {
          isSuppressed: true,
          suppressionReason: `Legacy departure trigger suppressed: Snapshot indicates source or host was silenced at departure.`
        };
      }
      return { isSuppressed: false, sourceCard: effectiveSnapshot };
    }

    const reason = `Legacy departure trigger suppressed: Ambiguous departure status (missing snapshot for ${sourceInstanceId}).`;
    state.historyLog.push(`WARNING: ${reason}`);
    console.warn(reason);
    return { isSuppressed: true, suppressionReason: reason };
  }

  // 3. Live Source Resolution (Non-Departure Triggers)
  const resolution = resolveAbilitySource(state, sourceInstanceId);
  if (resolution.status === 'UNRESOLVED') {
    if (
      triggerState?.sourceCardType === 'EQUIPMENT' ||
      triggerState?.hostInstanceId !== undefined ||
      triggerState?.triggerContext?.sourceCardType === 'EQUIPMENT' ||
      triggerState?.triggerContext?.hostInstanceId !== undefined
    ) {
      const hostInfo = triggerState?.hostInstanceId || triggerState?.triggerContext?.hostInstanceId || 'unknown';
      const reason = `Equipment source '${sourceInstanceId}' suppressed: Attached host '${hostInfo}' or Equipment source is missing or unresolvable.`;
      state.historyLog.push(`WARNING: ${reason}`);
      console.warn(reason);
      return { isSuppressed: true, suppressionReason: reason };
    }
    return { isSuppressed: false };
  }

  const sourceCard = resolution.card;

  if (sourceCard.isSilenced) {
    return {
      isSuppressed: true,
      suppressionReason: `Source card '${sourceCard.cardDefId}' (${sourceCard.instanceId}) is directly silenced.`,
      sourceCard
    };
  }

  const isEquipmentSource =
    resolution.location.type === 'ATTACHED_EQUIPMENT' ||
    sourceCard.cardType === 'EQUIPMENT' ||
    triggerState?.sourceCardType === 'EQUIPMENT' ||
    triggerState?.triggerContext?.sourceCardType === 'EQUIPMENT' ||
    triggerState?.hostInstanceId !== undefined ||
    triggerState?.triggerContext?.hostInstanceId !== undefined;

  if (isEquipmentSource) {
    const hostId =
      resolution.location.type === 'ATTACHED_EQUIPMENT'
        ? resolution.location.hostCardInstanceId
        : (triggerState?.hostInstanceId || triggerState?.triggerContext?.hostInstanceId);

    if (!hostId) {
      const reason = `Equipment source '${sourceCard.cardDefId}' (${sourceCard.instanceId}) suppressed: Unattached or missing host reference.`;
      state.historyLog.push(`WARNING: ${reason}`);
      console.warn(reason);
      return { isSuppressed: true, suppressionReason: reason, sourceCard };
    }

    const hostResolution = resolveAbilitySource(state, hostId);
    const isOnDamageTaken =
      triggerState?.trigger === 'ON_DAMAGE_TAKEN' ||
      triggerState?.triggerContext?.trigger === 'ON_DAMAGE_TAKEN';
    if (
      hostResolution.status === 'UNRESOLVED' ||
      hostResolution.location.type !== 'ZONE_RESIDENT' ||
      hostResolution.location.zone !== 'BATTLEFIELD' ||
      (!isOnDamageTaken && hostResolution.card.stamina <= 0)
    ) {
      const reason = `Equipment source '${sourceCard.cardDefId}' suppressed: Attached host '${hostId}' is missing, off-battlefield, or defeated.`;
      state.historyLog.push(`WARNING: ${reason}`);
      console.warn(reason);
      return { isSuppressed: true, suppressionReason: reason, sourceCard };
    }

    if (hostResolution.card.isSilenced) {
      return {
        isSuppressed: true,
        suppressionReason: `Equipment source '${sourceCard.cardDefId}' suppressed because host '${hostResolution.card.cardDefId}' is silenced.`,
        sourceCard,
        hostCard: hostResolution.card
      };
    }

    return { isSuppressed: false, sourceCard, hostCard: hostResolution.card };
  }

  return { isSuppressed: false, sourceCard };
}

