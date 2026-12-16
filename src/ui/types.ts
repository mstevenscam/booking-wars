/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Visual Development Phase V1 — Stable UI / Engine Contract
 * 
 * Strict boundary: Defines UI-side game state view models and action dispatch
 * interfaces without touching or importing engine execution internals.
 */

export type CanonicalCardRarity = 'COMMON' | 'UNCOMMON' | 'RARE';

/**
 * Approved Canonical Rarity Values are COMMON, UNCOMMON, and RARE.
 * UNASSIGNED represents unresolved Supervisor/legacy rarities without guessing.
 * SUPERVISOR (classification) and UNIQUE (special designation) remain separate from rarity;
 * 'UNIQUE' and 'SUPERVISOR' stay in the union strictly as deserialization tolerances.
 */
export type CardRarity = CanonicalCardRarity | 'UNASSIGNED' | 'UNIQUE' | 'SUPERVISOR' | '';

export const CANONICAL_CARD_RARITIES: readonly CanonicalCardRarity[] = [
  'COMMON',
  'UNCOMMON',
  'RARE',
];

export type CardType = 'CHARACTER' | 'INCIDENT' | 'EQUIPMENT' | 'POLICY';

export type Department = 'TECH' | 'BOOKING' | 'FACILITIES' | 'ADMIN' | 'CHAOS';

export interface CardArtworkPositioning {
  panX: number; // Horizontal offset percentage (-100 to 100, 0 is centered)
  panY: number; // Vertical offset percentage (-100 to 100, 0 is centered)
  zoom: number; // Scale multiplier (1.0 to 3.0, default 1.0)
}

export interface GameViewCard {
  id: string;
  templateId: string;
  archiveId?: string;
  sourceCardId?: string;
  name: string;
  cardType: CardType;
  rarity: CardRarity;
  department: Department;
  shiftCost: number;
  deployTax?: number;
  attack?: number;            // Canonical: Combat Power (Attack)
  baseAttack?: number;        // Canonical: Printed base Attack before buffs/debuffs
  health?: number;            // Canonical: Current Health
  maxHealth?: number;         // Canonical: Maximum Health
  healthBuffer?: number;      // Canonical: Ablative Health Buffer
  efficiency: number;         // Legacy alias: Combat Power
  stamina: number;            // Legacy alias: Current Stamina
  maxStamina: number;         // Legacy alias: Maximum Stamina
  staminaBuffer?: number;     // Legacy alias: Option A Ablative Shield
  influence?: number;         // Deprecated attribute (removed in Stage 4C)
  keywords: string[];
  abilityId?: string;
  abilityEffectType?: string;
  abilityTargetFilter?: string;
  abilityName?: string;
  abilityDesc?: string;
  abilityPrimaryValue?: number;
  flavor: string;
  avatarGradient: string;
  iconName: string;
  imageUrl?: string;          // Support for original scanned card artwork
  backImageUrl?: string;      // Optional resolved back artwork when a card has a paired back image
  artworkPositioning?: CardArtworkPositioning | null; // Support for interactive pan/zoom/crop
  isExhausted?: boolean;
  canAttackHero?: boolean;
  isGuard?: boolean;
  isSilenced?: boolean;
  isBuffered?: boolean;
  hasFirstDamageShield?: boolean;
  isWorkStudy?: boolean;
  isSupervisor?: boolean;
  isUnique?: boolean;
  subtype?: string;
  attachments?: string[];
  equipmentItems?: AttachedEquipmentView[];
}

export interface AttachedEquipmentView {
  id: string;
  name: string;
  imageUrl?: string;
  attackBonus?: number;
  healthBonus?: number;
  grantedKeywords?: string[];
  abilityText?: string;
}

export interface BattlefieldSlotView {
  slotIndex: number;          // 0 to 4 (5-slot tactical board)
  character: GameViewCard | null;
}

export interface QueueTicketView {
  id: string;
  ticketNumber: string;
  card: GameViewCard;
  turnsRemaining: number;
  owner: 'PLAYER' | 'OPPONENT';
  priorityLevel: 'STANDARD' | 'EXPEDITED' | 'OVERDUE';
}

export type TurnPhase = 
  | 'SHIFT_START' 
  | 'SHIFT_BUDGETING' 
  | 'ADMINISTRATIVE_DRAW' 
  | 'OPERATIONAL_ACTION' 
  | 'CLOCK_OUT';

export interface PlayerStateView {
  id: string;
  name: string;
  title: string;
  department: Department;
  avatarGradient: string;
  portraitUrl?: string;
  supervisorCardId?: string;
  playerHealth?: number;      // Canonical: Current Player Health
  maxPlayerHealth?: number;   // Canonical: Maximum Player Health
  morale: number;             // Legacy alias: Morale
  maxMorale: number;          // Legacy alias: Max Morale
  shiftAvailable: number;
  shiftCap: number;
  hasUsedDirectStrikeThisTurn?: boolean;
  hasUsedOvertimeDrawThisTurn?: boolean;
  hand: GameViewCard[];
  deckCount: number;
  discardCount: number;
  battlefield: BattlefieldSlotView[];
  activePolicy?: GameViewCard | null;
}

export interface PendingDecisionView {
  id: string;
  ownerSide?: 'PLAYER' | 'OPPONENT';
  decisionType?: 'ABILITY_TARGET_SELECTION' | 'EQUIPMENT_ATTACHMENT_SELECTION' | 'CAPACITY_TRIAGE' | 'DECK_CARD_SELECTION';
  triageOptions?: ('RETIRE_EXISTING' | 'REROUTE_TO_HAND' | 'DISCARD_TO_BREAKROOM')[];
  candidateCards?: GameViewCard[];
  title: string;
  description: string;
  sourceCard: GameViewCard;
  sourceCardName?: string;
  targetFilter: 'FRIENDLY_CHARACTER' | 'ENEMY_CHARACTER' | 'ANY_CHARACTER' | 'SUPERVISOR';
  eligibleTargets?: ('FRIENDLY_CHARACTER' | 'OPPONENT_CHARACTER' | 'OPPONENT_MORALE' | 'PLAYER_MORALE')[];
  eligibleSlots: { side: 'PLAYER' | 'OPPONENT'; slotIndex: number; instanceId?: string }[];
  eligibleTicketIds?: string[];
  canCancel?: boolean;
}

export interface CombatEventLog {
  id: string;
  turn: number;
  timestamp: string;
  attackerName: string;
  attackerPlayer: 'PLAYER' | 'OPPONENT';
  targetName: string;
  damage: number;
  counterDamage?: number;
  isDirectAttack: boolean;
}

export type AbilityCueCategory =
  | 'DAMAGE'
  | 'HEAL'
  | 'BUFF'
  | 'DEBUFF'
  | 'DRAW'
  | 'SHIELD'
  | 'QUEUE'
  | 'RESOURCE'
  | 'GENERAL';

export interface AbilityTriggerCueView {
  id: string;
  abilityName: string;
  eventText: string;
  ownerSide: 'PLAYER' | 'OPPONENT' | 'NEUTRAL';
  slotIndex?: number;
  instanceId?: string;
  turn: number;
  abilityId?: string;
  effectType?: string;
  summaryText?: string;
  category?: AbilityCueCategory;
}

export type AIDifficulty =
  | 'FIRST_YEAR'
  | 'WORK_STUDY'
  | 'TECHNOLOGIST'
  | 'COORDINATOR'
  | 'DEPARTMENT_HEAD'
  | 'THESIS_DEFENCE';

export type BattlefieldTheme =
  | 'FILM_STUDIO'
  | 'RENTAL_CENTRE'
  | 'CHRISTMAS_FANTASY';

export type BattlefieldSelection = BattlefieldTheme | 'RANDOM';

import type { PostMatchRatingSummary } from '../../worker/src/protocol';

export interface MultiplayerVisualMeta {
  mode: 'ONLINE';
  localPlayerId: 'p1' | 'p2';
  localPlayerName: string;
  opponentPlayerName: string;
  localTopBadge?: string | null;
  opponentTopBadge?: string | null;
  postMatchSummary?: PostMatchRatingSummary | null;
  turnDeadlineAt: number | null;
  opponentConnected: boolean;
  opponentReconnectDeadlineAt: number | null;
  rematchRequestedBySelf: boolean;
  rematchRequestedByOpponent: boolean;
  finishReason?: string | null;
}

export interface VisualGameState {
  matchId: string;
  turnNumber: number;
  activePhase: TurnPhase;
  activePlayerSide: 'PLAYER' | 'OPPONENT';
  player: PlayerStateView;
  opponent: PlayerStateView;
  queue: QueueTicketView[];
  pendingDecision: PendingDecisionView | null;
  recentCombatLog: CombatEventLog[];
  recentAbilityTriggers?: AbilityTriggerCueView[];
  unplayableHandCardIds?: string[];
  isMatchFinished: boolean;
  winner: 'PLAYER' | 'OPPONENT' | null;
  difficulty?: AIDifficulty;
  battlefieldTheme?: BattlefieldTheme;
  multiplayer?: MultiplayerVisualMeta;
}

export type VisualScreenType = 
  | 'BATTLEFIELD'
  | 'MAIN_MENU'
  | 'STORY_MODE'
  | 'MULTIPLAYER_LOBBY'
  | 'DECK_BUILDER'
  | 'COLLECTION'
  | 'ARCHIVE'
  | 'SETTINGS'
  | 'COMMAND_CENTER';
