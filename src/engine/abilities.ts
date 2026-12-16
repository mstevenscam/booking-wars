/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 2C-A: Centralized Card Ability Engine & Effect Taxonomy
 * 
 * Implements authoritative ability resolution from:
 * - CARD_ABILITY_LIBRARY.md
 * - CARD_DATA_SCHEMA.md
 * - FINALIZED_COMBAT_RULES.md (Option A Stamina Buffer)
 * - RULE_DECISION_LOG.md
 * 
 * Architectural Guarantees:
 * 1. Data-Driven: Abilities are purely declarative definitions (no executable code on cards).
 * 2. Deterministic & Atomic: State mutations resolve in strict FIFO order with fizzle protection.
 * 3. Infinite Cascade Guard: MAX_TRIGGER_DEPTH = 10, MAX_EXECUTION_BUDGET = 50.
 * 4. Interactive Target Flow: Non-atomic targeting pauses via PendingAbilityTargetDecision.
 * 5. Complete Zone & State Invariant Safety.
 */

import {
  GameState,
  PlayerId,
  CharacterSlot,
  CardInstance,
  CardDefinition,
  CardType,
  ZoneType,
  QueueResolutionScope,
  QueuedTriggerState,
  recalculateCharacterStats,
  recalculateKeywords,
  cleanupCharacterAttachments,
  evaluateAbilitySourceSuppression,
  resolveAbilitySource,
  lookupCardDefinition,
  instantiateCard,
  grantFirstDamageShield,
  consumeFirstDamageShield,
  createMulberry32,
  MAX_BATTLEFIELD_CAPACITY,
  TOKEN_TEMP_INTERN_DEFINITION
} from './state.js';
import { evaluateStateBasedActions } from './turn_manager.js';

// ============================================================================
// 1. CANONICAL TAXONOMY & TYPES
// ============================================================================

export type TriggerCondition =
  | 'ON_PLAY'            // Triggers only when manually played from hand during Phase 4
  | 'ON_DEPLOY'          // Triggers whenever physically entering battlefield (hand, queue, resummon)
  | 'ON_CLOCK_OUT'       // Triggers when Stamina reaches 0 and character clocks out to Breakroom
  | 'ON_ATTACK'          // Triggers when character declares an attack
  | 'ON_DAMAGE_TAKEN'    // Triggers when character's Stamina is reduced
  | 'START_OF_SHIFT'     // Triggers at start of player turn (Phase 1)
  | 'END_OF_SHIFT'       // Triggers at conclusion of player turn (Phase 5)
  | 'START_OF_COMBAT'    // Triggers at beginning of combat declaration (Phase 4)
  | 'ON_SPELL_CAST';     // Triggers when an Incident card is successfully played

export type EffectType =
  | 'DAMAGE'
  | 'HEAL_HEALTH'
  | 'HEAL_STAMINA'
  | 'HEAL_PLAYER_HEALTH'
  | 'HEAL_MORALE'
  | 'BUFF_STAT'
  | 'DRAW_CARDS'
  | 'DISCARD_CARDS'
  | 'MODIFY_SHIFT'
  | 'DISRUPT_QUEUE'
  | 'SILENCE_CHARACTER'
  | 'RETURN_TO_HAND'
  | 'DESTROY_CHARACTER'
  | 'DESTROY_EQUIPMENT'
  | 'EXHAUST_CHARACTER'
  | 'CANCEL_QUEUE_TICKET'
  | 'ADVANCE_ALL_QUEUES'
  | 'SUMMON_TOKEN'
  | 'SCRY_DRAW'
  | 'STEAL_EQUIPMENT';

export type AbilityEffectType = EffectType;

export type TargetFilter =
  | 'SELF'
  | 'ANY_FRIENDLY_CHARACTER'
  | 'ANY_ENEMY_CHARACTER'
  | 'ALL_FRIENDLY_CHARACTERS'
  | 'ALL_ENEMY_CHARACTERS'
  | 'ALL_CHARACTERS'
  | 'ALL_WORK_STUDY'
  | 'ENEMY_SUPERVISOR'
  | 'FRIENDLY_SUPERVISOR'
  | 'BOTH_SUPERVISORS'
  | 'ANY_TARGET'
  | 'PENDING_QUEUE_TICKET'
  | 'ALL_FRIENDLY_QUEUE'
  | 'ALL_QUEUES'
  | 'RANDOM_ENEMY_CHARACTER'
  | 'RANDOM_FRIENDLY_CHARACTER'
  | 'ANOTHER_RANDOM_FRIENDLY_CHARACTER'
  | 'RANDOM_FRIENDLY_WORK_STUDY'
  | 'FRIENDLY_WORK_STUDY'
  | 'ATTACKER'
  | 'ENEMY_EQUIPMENT';

export interface AbilityDefinition {
  abilityId: string;
  name: string;
  trigger: TriggerCondition;
  targetFilter: TargetFilter;
  effectType: EffectType;
  primaryValue: number;          // e.g. 3 damage, 2 cards, +1 Power
  secondaryValue?: number;        // e.g. secondary stat buff, duration in turns
  duration?: 'PERMANENT' | 'UNTIL_END_OF_TURN' | 'UNTIL_NEXT_TURN_START';
  customDescription: string;      // Canonical card text
  requiresManualTarget?: boolean; // True if player must manually choose target
}

export type AbilityTarget =
  | { type: 'CHARACTER'; characterInstanceId: string }
  | { type: 'SUPERVISOR'; playerId: PlayerId }
  | { type: 'BOTH_SUPERVISORS' }
  | { type: 'QUEUE_TICKET'; ticketId: string; ownerId: PlayerId }
  | { type: 'EQUIPMENT'; hostInstanceId: string; equipmentInstanceId: string }
  | { type: 'ALL_FRIENDLY' }
  | { type: 'ALL_ENEMY' }
  | { type: 'ALL_CHARACTERS' }
  | { type: 'ALL_WORK_STUDY' }
  | { type: 'ALL_QUEUE' }
  | { type: 'ALL_QUEUES' }
  | { type: 'SELF' }
  | { type: 'NONE' };

export interface AbilityExecutionResult {
  success: boolean;
  code?: string;
  error?: string;
  fizzled?: boolean;
  events: string[];
  pendingQueueResolutionScope?: QueueResolutionScope;
}

export interface TriggerContext {
  trigger: TriggerCondition;
  sourceInstanceId: string;
  sourcePlayerId: PlayerId;
  attackerSlot?: CharacterSlot;
  damageAmount?: number;
  departingCard?: CardInstance;
  sourceCardType?: CardType;
  hostInstanceId?: string;
}

export interface ExecutionContext {
  depth: number;
  budgetCount: number;
}

// Global safety constraints from CARD_ABILITY_LIBRARY.md §2
export const MAX_TRIGGER_DEPTH = 10;
export const MAX_EXECUTION_BUDGET = 50;

/**
 * Deterministic seeded Pseudo-Random Number Generator (standard Mulberry32).
 * State is stored in GameState.rngState (32-bit unsigned integer) ensuring
 * full serializability, save/load preservation, and deterministic replays.
 * Completely avoids Math.random().
 * 
 * In standard Mulberry32, state progression strictly advances the 32-bit seed
 * by +0x6D2B79F5 modulo 2^32. The intermediate mixing calculations generate the
 * [0, 1) float return value without mutating or overwriting the seed sequence.
 */
export function nextRandom(state: GameState): number {
  if (state.rngState === undefined) {
    state.rngState = 123456789;
  }
  state.rngState = (state.rngState + 0x6D2B79F5) >>> 0;
  let t = state.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function nextRandomInt(state: GameState, min: number, maxInclusive: number): number {
  const r = nextRandom(state);
  return min + Math.floor(r * (maxInclusive - min + 1));
}

export function pickRandom<T>(state: GameState, array: T[]): T | undefined {
  if (array.length === 0) return undefined;
  const idx = Math.floor(nextRandom(state) * array.length);
  return array[idx];
}

// ============================================================================
// 2. STANDARDIZED CANONICAL ABILITIES REGISTRY
// ============================================================================

export const CANONICAL_ABILITY_CATALOG: Record<string, AbilityDefinition> = {
  // Booking Specialist Department
  ABILITY_FAST_TRACK: {
    abilityId: 'ABILITY_FAST_TRACK',
    name: 'Fast Track',
    trigger: 'ON_DEPLOY',
    targetFilter: 'ALL_FRIENDLY_QUEUE',
    effectType: 'DISRUPT_QUEUE',
    primaryValue: -1, // Reduce countdown by 1 turn
    customDescription: 'Reduce the countdown of all tickets currently in your Booking Queue by 1 turn.'
  },
  ABILITY_RESERVATION_HOLD: {
    abilityId: 'ABILITY_RESERVATION_HOLD',
    name: 'Pending Approval',
    trigger: 'ON_PLAY',
    targetFilter: 'PENDING_QUEUE_TICKET',
    effectType: 'DISRUPT_QUEUE',
    primaryValue: 1, // Delay target opposing queue ticket by +1 turn
    requiresManualTarget: true,
    customDescription: 'Delay target opposing queue ticket by +1 turn.'
  },
  ABILITY_EXPRESS_CHECKOUT: {
    abilityId: 'ABILITY_EXPRESS_CHECKOUT',
    name: 'Express Checkout',
    trigger: 'ON_DEPLOY',
    targetFilter: 'SELF',
    effectType: 'DRAW_CARDS',
    primaryValue: 1,
    customDescription: 'Draw 1 card.'
  },

  // Technician Department
  ABILITY_GAFFER_TAPE_PATCH: {
    abilityId: 'ABILITY_GAFFER_TAPE_PATCH',
    name: 'Gaffer Tape Patch',
    trigger: 'ON_DEPLOY',
    targetFilter: 'ANY_FRIENDLY_CHARACTER',
    effectType: 'HEAL_STAMINA',
    primaryValue: 3,
    requiresManualTarget: true,
    customDescription: 'Restore 3 Health to target friendly character.'
  },
  ABILITY_BENCH_TEST: {
    abilityId: 'ABILITY_BENCH_TEST',
    name: 'Troubleshooting',
    trigger: 'START_OF_SHIFT',
    targetFilter: 'RANDOM_FRIENDLY_CHARACTER',
    effectType: 'BUFF_STAT',
    primaryValue: 1, // +1 Efficiency
    secondaryValue: 1, // +1 Stamina
    duration: 'PERMANENT',
    customDescription: 'Give a random friendly character +1/+1 at the start of your shift.'
  },
  ABILITY_SHORT_CIRCUIT: {
    abilityId: 'ABILITY_SHORT_CIRCUIT',
    name: 'Spotify Take over',
    trigger: 'ON_PLAY',
    targetFilter: 'ANY_ENEMY_CHARACTER',
    effectType: 'DAMAGE',
    primaryValue: 3,
    requiresManualTarget: true,
    customDescription: 'Deal 3 damage to an opposing character.'
  },

  // Administration Department
  ABILITY_MANDATORY_REVIEW: {
    abilityId: 'ABILITY_MANDATORY_REVIEW',
    name: 'Snow Day',
    trigger: 'ON_PLAY',
    targetFilter: 'ANY_ENEMY_CHARACTER',
    effectType: 'RETURN_TO_HAND',
    primaryValue: 0,
    requiresManualTarget: true,
    customDescription: 'Return an opposing character to its owner\'s hand.'
  },
  ABILITY_BUDGET_REALLOCATION: {
    abilityId: 'ABILITY_BUDGET_REALLOCATION',
    name: 'Shift Help',
    trigger: 'ON_PLAY',
    targetFilter: 'SELF',
    effectType: 'MODIFY_SHIFT',
    primaryValue: 2,
    customDescription: 'Gain +2 temporary Shift this turn.'
  },
  ABILITY_BUREAUCRATIC_RED_TAPE: {
    abilityId: 'ABILITY_BUREAUCRATIC_RED_TAPE',
    name: 'Late Fines',
    trigger: 'START_OF_SHIFT',
    targetFilter: 'SELF',
    effectType: 'MODIFY_SHIFT',
    primaryValue: 0,
    customDescription: 'Make selected opposing actions more expensive.'
  },

  // Equipment Specialist Department
  ABILITY_HEAVY_FLIGHT_CASE: {
    abilityId: 'ABILITY_HEAVY_FLIGHT_CASE',
    name: 'Rapid Return',
    trigger: 'ON_DAMAGE_TAKEN',
    targetFilter: 'ATTACKER',
    effectType: 'DAMAGE',
    primaryValue: 1,
    customDescription: 'Whenever this character takes damage, deal 1 damage to the attacker.'
  },
  ABILITY_CAGE_LOCKDOWN: {
    abilityId: 'ABILITY_CAGE_LOCKDOWN',
    name: 'Timmy Run',
    trigger: 'ON_DEPLOY',
    targetFilter: 'ALL_FRIENDLY_CHARACTERS',
    effectType: 'BUFF_STAT',
    primaryValue: 0, // 0 Efficiency
    secondaryValue: 2, // +2 Health (Option A temporary buffer)
    duration: 'UNTIL_END_OF_TURN',
    customDescription: 'Give all friendly characters +2 Health this turn.'
  },

  // Journalism Department
  ABILITY_EXPOSÉ_REPORT: {
    abilityId: 'ABILITY_EXPOSÉ_REPORT',
    name: 'Boss Dirt',
    trigger: 'ON_DEPLOY',
    targetFilter: 'ENEMY_SUPERVISOR',
    effectType: 'DAMAGE',
    primaryValue: 2,
    customDescription: 'Deal 2 damage to enemy Supervisor.'
  },

  // Production Department
  ABILITY_ROLLING_SOUND: {
    abilityId: 'ABILITY_ROLLING_SOUND',
    name: 'Pin Over ride',
    trigger: 'ON_ATTACK',
    targetFilter: 'ALL_FRIENDLY_CHARACTERS',
    effectType: 'BUFF_STAT',
    primaryValue: 1, // +1 Efficiency
    secondaryValue: 0,
    duration: 'UNTIL_END_OF_TURN',
    customDescription: 'Whenever this character attacks, friendly characters gain +1 Power this turn.'
  },
  ABILITY_HOT_LIGHTS: {
    abilityId: 'ABILITY_HOT_LIGHTS',
    name: 'Cap Stone Order',
    trigger: 'ON_PLAY',
    targetFilter: 'ALL_CHARACTERS',
    effectType: 'DAMAGE',
    primaryValue: 2,
    customDescription: 'Deal 2 damage to all characters on the battlefield.'
  },

  // Problem Solver Department
  ABILITY_ROOT_CAUSE_ANALYSIS: {
    abilityId: 'ABILITY_ROOT_CAUSE_ANALYSIS',
    name: 'Pin Access Removed',
    trigger: 'ON_DEPLOY',
    targetFilter: 'ANY_ENEMY_CHARACTER',
    effectType: 'SILENCE_CHARACTER',
    primaryValue: 0,
    requiresManualTarget: true,
    customDescription: 'Silence target enemy character (removes all abilities and keyword buffs).'
  },
  ABILITY_WORKAROUND: {
    abilityId: 'ABILITY_WORKAROUND',
    name: 'Gear Return',
    trigger: 'ON_PLAY',
    targetFilter: 'ENEMY_EQUIPMENT',
    effectType: 'DESTROY_EQUIPMENT',
    primaryValue: 0,
    requiresManualTarget: true,
    customDescription: 'Destroy or disable an opposing Gear or Equipment card.'
  },

  // Chaos Agent Department
  ABILITY_UNATTENDED_RODENT: {
    abilityId: 'ABILITY_UNATTENDED_RODENT',
    name: 'NO shift coverage',
    trigger: 'ON_CLOCK_OUT',
    targetFilter: 'RANDOM_ENEMY_CHARACTER',
    effectType: 'DAMAGE',
    primaryValue: 2,
    customDescription: 'When this character clocks out, deal 2 damage to a random enemy character.'
  },
  ABILITY_MYSTERY_USB_DRIVE: {
    abilityId: 'ABILITY_MYSTERY_USB_DRIVE',
    name: 'Random Spotify Playlist',
    trigger: 'ON_DEPLOY',
    targetFilter: 'SELF',
    effectType: 'DRAW_CARDS',
    primaryValue: 1,
    customDescription: 'Trigger a random beneficial or harmful outcome.'
  },

  // Defensive Keywords as Canonical Abilities
  ABILITY_FRONT_DESK_GUARD: {
    abilityId: 'ABILITY_FRONT_DESK_GUARD',
    name: 'Staging Order 1',
    trigger: 'START_OF_SHIFT',
    targetFilter: 'SELF',
    effectType: 'BUFF_STAT',
    primaryValue: 0,
    customDescription: 'Opponents must deal with this character before attacking protected teammates.'
  },
  ABILITY_DIVINE_LANYARD: {
    abilityId: 'ABILITY_DIVINE_LANYARD',
    name: 'Successful scan',
    trigger: 'ON_DEPLOY',
    targetFilter: 'SELF',
    effectType: 'BUFF_STAT',
    primaryValue: 0,
    customDescription: 'Block the first incoming damage.'
  },
  ABILITY_AUDIT_IMMUNITY: {
    abilityId: 'ABILITY_AUDIT_IMMUNITY',
    name: 'Inventory Check',
    trigger: 'ON_DEPLOY',
    targetFilter: 'SELF',
    effectType: 'BUFF_STAT',
    primaryValue: 0,
    customDescription: 'Protect a character from targeted opposing abilities.'
  },
  ABILITY_COFFEE_BREAK: {
    abilityId: 'ABILITY_COFFEE_BREAK',
    name: 'Red bull',
    trigger: 'START_OF_SHIFT',
    targetFilter: 'SELF',
    effectType: 'HEAL_STAMINA',
    primaryValue: 2,
    customDescription: 'Recover Health at the beginning of a Shift if undamaged.'
  },

  // Core Generic Baseline Abilities
  ABILITY_DIRECT_REPAIR: {
    abilityId: 'ABILITY_DIRECT_REPAIR',
    name: 'Gaffer Tape Patch',
    trigger: 'ON_DEPLOY',
    targetFilter: 'ANY_FRIENDLY_CHARACTER',
    effectType: 'HEAL_STAMINA',
    primaryValue: 2,
    requiresManualTarget: true,
    customDescription: 'Restore 2 Health to target friendly character.'
  },
  ABILITY_FIELD_PROMOTION: {
    abilityId: 'ABILITY_FIELD_PROMOTION',
    name: 'Extra Pin',
    trigger: 'ON_DEPLOY',
    targetFilter: 'ANY_FRIENDLY_CHARACTER',
    effectType: 'BUFF_STAT',
    primaryValue: 1, // +1 Power
    secondaryValue: 1, // +1 Stamina
    duration: 'PERMANENT',
    requiresManualTarget: true,
    customDescription: 'Give a friendly character +1/+1.'
  },
  ABILITY_EMERGENCY_FUNDING: {
    abilityId: 'ABILITY_EMERGENCY_FUNDING',
    name: 'Shift Help',
    trigger: 'ON_PLAY',
    targetFilter: 'SELF',
    effectType: 'MODIFY_SHIFT',
    primaryValue: 1, // +1 temporary Shift
    customDescription: 'Gain 1 temporary Shift Hour this turn.'
  },
  ABILITY_SUPERVISOR_COUNSEL: {
    abilityId: 'ABILITY_SUPERVISOR_COUNSEL',
    name: 'Happy Vicky',
    trigger: 'ON_DEPLOY',
    targetFilter: 'FRIENDLY_SUPERVISOR',
    effectType: 'HEAL_MORALE',
    primaryValue: 4,
    customDescription: 'Restore 4 Player Health to your Supervisor.'
  },
  ABILITY_DISCIPLINARY_DISMISSAL: {
    abilityId: 'ABILITY_DISCIPLINARY_DISMISSAL',
    name: 'Shift Exchange',
    trigger: 'ON_PLAY',
    targetFilter: 'ANY_ENEMY_CHARACTER',
    effectType: 'DESTROY_CHARACTER',
    primaryValue: 0,
    requiresManualTarget: true,
    customDescription: 'Remove an opposing character from the battlefield.'
  },
  ABILITY_FADER_CORRODER: {
    abilityId: 'ABILITY_FADER_CORRODER',
    name: 'Fader Corroder',
    trigger: 'ON_PLAY',
    targetFilter: 'ANY_ENEMY_CHARACTER',
    effectType: 'SILENCE_CHARACTER',
    primaryValue: 0,
    secondaryValue: 1,
    requiresManualTarget: true,
    customDescription: 'Silence target character and exhaust them.'
  },
  ABILITY_EXECUTIVE_EXEMPTION: {
    abilityId: 'ABILITY_EXECUTIVE_EXEMPTION',
    name: 'Executive Exemption',
    trigger: 'ON_PLAY',
    targetFilter: 'SELF',
    effectType: 'DISRUPT_QUEUE',
    primaryValue: 0,
    customDescription: 'Immediately resolve the front ticket in your Booking Queue, bypassing wait turns.'
  },
  ABILITY_TELEPHOTO_ZOOM: {
    abilityId: 'ABILITY_TELEPHOTO_ZOOM',
    name: 'Telephoto Zoom',
    trigger: 'END_OF_SHIFT',
    targetFilter: 'SELF',
    effectType: 'BUFF_STAT',
    primaryValue: 0,
    customDescription: 'End of Shift: Gains +1 Attack if occupying the centre slot.'
  },
  ABILITY_HEAVY_RIGGING: {
    abilityId: 'ABILITY_HEAVY_RIGGING',
    name: 'Heavy Rigging',
    trigger: 'ON_DAMAGE_TAKEN',
    targetFilter: 'SELF',
    effectType: 'BUFF_STAT',
    primaryValue: 0,
    customDescription: 'Takes 1 less damage from all attacks.'
  },
  ABILITY_ASSET_TAG_INTERROGATION: {
    abilityId: 'ABILITY_ASSET_TAG_INTERROGATION',
    name: 'Asset Tag Interrogation',
    trigger: 'ON_DEPLOY',
    targetFilter: 'ALL_ENEMY_CHARACTERS',
    effectType: 'MODIFY_SHIFT',
    primaryValue: 1,
    customDescription: 'Whenever an opponent deploys a character, they must pay +1 Shift.'
  },
  ABILITY_STRICT_AUDIT: {
    abilityId: 'ABILITY_STRICT_AUDIT',
    name: 'Strict Audit Checklist',
    trigger: 'ON_DEPLOY',
    targetFilter: 'ALL_ENEMY_CHARACTERS',
    effectType: 'MODIFY_SHIFT',
    primaryValue: 1,
    customDescription: 'Opponents must pay +1 Shift to deploy characters.'
  },

  // Eight New Official Canonical Abilities
  ABILITY_HELPING_HAND: {
    abilityId: 'ABILITY_HELPING_HAND',
    name: 'Helping Hand',
    trigger: 'ON_PLAY',
    targetFilter: 'FRIENDLY_WORK_STUDY',
    effectType: 'BUFF_STAT',
    primaryValue: 2,
    secondaryValue: 2,
    duration: 'PERMANENT',
    requiresManualTarget: true,
    customDescription: 'Give a Work Study card +2/+2.'
  },
  ABILITY_GRADUATING: {
    abilityId: 'ABILITY_GRADUATING',
    name: 'Graduating',
    trigger: 'ON_CLOCK_OUT',
    targetFilter: 'RANDOM_FRIENDLY_CHARACTER',
    effectType: 'BUFF_STAT',
    primaryValue: 1,
    secondaryValue: 2,
    duration: 'PERMANENT',
    customDescription: 'When this card dies, give a friendly card on the battlefield +1/+2.'
  },
  ABILITY_ACTING_STUDENT: {
    abilityId: 'ABILITY_ACTING_STUDENT',
    name: 'Acting Student',
    trigger: 'START_OF_COMBAT',
    targetFilter: 'ANOTHER_RANDOM_FRIENDLY_CHARACTER',
    effectType: 'BUFF_STAT',
    primaryValue: 2,
    secondaryValue: 2,
    duration: 'PERMANENT',
    customDescription: 'Start of Combat: Give another random card on the battlefield +2/+2.'
  },
  ABILITY_WORK_BFF: {
    abilityId: 'ABILITY_WORK_BFF',
    name: 'WORK BFF',
    trigger: 'ON_PLAY',
    targetFilter: 'ALL_FRIENDLY_CHARACTERS',
    effectType: 'BUFF_STAT',
    primaryValue: 1,
    secondaryValue: 1,
    duration: 'UNTIL_END_OF_TURN',
    customDescription: 'When played for the first time, give all friendly cards +1/+1 for this turn.'
  },
  ABILITY_TIMBITS: {
    abilityId: 'ABILITY_TIMBITS',
    name: 'Timbits',
    trigger: 'END_OF_SHIFT',
    targetFilter: 'RANDOM_FRIENDLY_WORK_STUDY',
    effectType: 'BUFF_STAT',
    primaryValue: 1,
    secondaryValue: 0,
    duration: 'PERMANENT',
    customDescription: 'At the end of your turn, give one Work Study card +1 Attack.'
  },
  ABILITY_REDBULL_CHUG: {
    abilityId: 'ABILITY_REDBULL_CHUG',
    name: 'Redbull Chug',
    trigger: 'ON_PLAY',
    targetFilter: 'ANY_FRIENDLY_CHARACTER',
    effectType: 'BUFF_STAT',
    primaryValue: 2,
    secondaryValue: 3,
    duration: 'UNTIL_NEXT_TURN_START',
    requiresManualTarget: true,
    customDescription: 'Give a friendly card +2/+3 until next turn.'
  },
  ABILITY_RABBIT_IN_A_HAT: {
    abilityId: 'ABILITY_RABBIT_IN_A_HAT',
    name: 'Rabbit in a Hat',
    trigger: 'ON_SPELL_CAST',
    targetFilter: 'ALL_FRIENDLY_CHARACTERS',
    effectType: 'BUFF_STAT',
    primaryValue: 1,
    secondaryValue: 0,
    duration: 'PERMANENT',
    customDescription: 'Whenever you cast a spell, give your cards on the battlefield +1 Attack.'
  },
  ABILITY_VAC_TIME: {
    abilityId: 'ABILITY_VAC_TIME',
    name: 'Vac Time',
    trigger: 'END_OF_SHIFT',
    targetFilter: 'FRIENDLY_SUPERVISOR',
    effectType: 'HEAL_PLAYER_HEALTH',
    primaryValue: 1,
    customDescription: 'At the end of your turn, gain +1 Player Health.'
  },

  // Eight New Tactical Expansion Abilities
  ABILITY_DOUBLE_BOOKED_RUSH: {
    abilityId: 'ABILITY_DOUBLE_BOOKED_RUSH',
    name: 'Double-Booked Rush',
    trigger: 'ON_ATTACK',
    targetFilter: 'SELF',
    effectType: 'BUFF_STAT',
    primaryValue: 0,
    customDescription: 'Excess combat damage dealt to an opposing character carries over to the enemy Supervisor.'
  },
  ABILITY_CABLE_WHIP: {
    abilityId: 'ABILITY_CABLE_WHIP',
    name: 'Cable Whip',
    trigger: 'ON_ATTACK',
    targetFilter: 'SELF',
    effectType: 'DAMAGE',
    primaryValue: 1,
    customDescription: 'Whenever this character attacks a character, also deal 1 damage to adjacent opposing characters.'
  },
  ABILITY_DEADLINE_CRUNCH: {
    abilityId: 'ABILITY_DEADLINE_CRUNCH',
    name: 'Deadline Crunch',
    trigger: 'ON_PLAY',
    targetFilter: 'ANY_ENEMY_CHARACTER',
    effectType: 'DAMAGE',
    primaryValue: 4,
    secondaryValue: 2,
    requiresManualTarget: true,
    customDescription: 'Deal 4 damage to target enemy character and 2 damage to your own Supervisor. (Requires > 2 Health.)'
  },
  ABILITY_COFFEE_RUN: {
    abilityId: 'ABILITY_COFFEE_RUN',
    name: 'Coffee Run',
    trigger: 'ON_ATTACK',
    targetFilter: 'SELF',
    effectType: 'HEAL_PLAYER_HEALTH',
    primaryValue: 0,
    customDescription: 'Whenever this character deals combat damage (attacking or defending), restore that much Player Health to your Supervisor.'
  },
  ABILITY_STAND_IN_CREW: {
    abilityId: 'ABILITY_STAND_IN_CREW',
    name: 'Stand-In Crew',
    trigger: 'ON_CLOCK_OUT',
    targetFilter: 'SELF',
    effectType: 'SUMMON_TOKEN',
    primaryValue: 1,
    customDescription: 'When this character clocks out, summon a 1/1 Temp Intern (Work Study) token.'
  },
  ABILITY_CHECK_THE_SCHEDULE: {
    abilityId: 'ABILITY_CHECK_THE_SCHEDULE',
    name: 'Check the Schedule',
    trigger: 'ON_PLAY',
    targetFilter: 'SELF',
    effectType: 'SCRY_DRAW',
    primaryValue: 2,
    customDescription: 'Look at the top 2 cards of your deck; put 1 into your hand and the other on the bottom of your deck.'
  },
  ABILITY_OVERTIME_DRAW: {
    abilityId: 'ABILITY_OVERTIME_DRAW',
    name: 'Overtime Draw',
    trigger: 'ON_PLAY',
    targetFilter: 'SELF',
    effectType: 'DRAW_CARDS',
    primaryValue: 2,
    secondaryValue: 2,
    customDescription: 'Pay 2 Supervisor Player Health: Draw 2 cards. (Requires > 2 Health.)'
  },
  ABILITY_GEAR_REQUISITION: {
    abilityId: 'ABILITY_GEAR_REQUISITION',
    name: 'Gear Requisition',
    trigger: 'ON_PLAY',
    targetFilter: 'ENEMY_EQUIPMENT',
    effectType: 'STEAL_EQUIPMENT',
    primaryValue: 0,
    requiresManualTarget: true,
    customDescription: 'Detach target opposing Equipment and attach it to a chosen friendly character.'
  },
  ABILITY_SPICY_WING_NIGHT: {
    abilityId: 'ABILITY_SPICY_WING_NIGHT',
    name: 'Spicy Wing Night',
    trigger: 'ON_PLAY',
    targetFilter: 'ALL_WORK_STUDY',
    effectType: 'DAMAGE',
    primaryValue: 2,
    customDescription: 'Deal 2 damage to all Work Study characters on the battlefield.'
  }
};

// ============================================================================
// 2B. OFFICIAL ABILITY PRESETS & BACKWARD COMPATIBILITY
// ============================================================================

export interface OfficialAbilityPreset {
  id: string;
  name: string;
  category: 'OFFENSIVE' | 'DEFENSIVE' | 'SUPPORT' | 'DISRUPTION';
  action: string;
  description: string;
  trigger: TriggerCondition;
  effectType: EffectType;
}

export const OFFICIAL_ABILITIES_CATALOG: OfficialAbilityPreset[] = [
  // OFFENSIVE ABILITIES
  {
    id: 'ABILITY_SHORT_CIRCUIT',
    name: 'Spotify Take over',
    category: 'OFFENSIVE',
    action: 'Deal damage to an opposing character.',
    description: 'Deal 3 damage to an opposing character.',
    trigger: 'ON_PLAY',
    effectType: 'DAMAGE'
  },
  {
    id: 'ABILITY_WORKAROUND',
    name: 'Gear Return',
    category: 'OFFENSIVE',
    action: 'Destroy or disable an opposing Gear or Equipment card.',
    description: 'Destroy or disable an opposing Gear or Equipment card.',
    trigger: 'ON_PLAY',
    effectType: 'DESTROY_EQUIPMENT'
  },
  {
    id: 'ABILITY_ROLLING_SOUND',
    name: 'Pin Over ride',
    category: 'OFFENSIVE',
    action: 'Gain additional offensive strength for one turn.',
    description: 'Whenever this character attacks, friendly characters gain +1 Power this turn.',
    trigger: 'ON_ATTACK',
    effectType: 'BUFF_STAT'
  },
  {
    id: 'ABILITY_HOT_LIGHTS',
    name: 'Cap Stone Order',
    category: 'OFFENSIVE',
    action: 'Deal damage to multiple characters.',
    description: 'Deal 2 damage to all characters on the battlefield.',
    trigger: 'ON_PLAY',
    effectType: 'DAMAGE'
  },
  {
    id: 'ABILITY_DISCIPLINARY_DISMISSAL',
    name: 'Shift Exchange',
    category: 'OFFENSIVE',
    action: 'Remove an opposing character from the battlefield.',
    description: 'Remove an opposing character from the battlefield.',
    trigger: 'ON_PLAY',
    effectType: 'DESTROY_CHARACTER'
  },
  {
    id: 'ABILITY_UNATTENDED_RODENT',
    name: 'NO shift coverage',
    category: 'OFFENSIVE',
    action: 'When this character clocks out, damage a random opponent.',
    description: 'When this character clocks out, deal 2 damage to a random enemy character.',
    trigger: 'ON_CLOCK_OUT',
    effectType: 'DAMAGE'
  },

  // DEFENSIVE ABILITIES
  {
    id: 'ABILITY_FRONT_DESK_GUARD',
    name: 'Staging Order 1',
    category: 'DEFENSIVE',
    action: 'Opponents must deal with this character before attacking protected teammates.',
    description: 'Opponents must deal with this character before attacking protected teammates.',
    trigger: 'START_OF_SHIFT',
    effectType: 'BUFF_STAT'
  },
  {
    id: 'ABILITY_DIVINE_LANYARD',
    name: 'Successful scan',
    category: 'DEFENSIVE',
    action: 'Block the first incoming damage.',
    description: 'Block the first incoming damage.',
    trigger: 'ON_DEPLOY',
    effectType: 'BUFF_STAT'
  },
  {
    id: 'ABILITY_HEAVY_FLIGHT_CASE',
    name: 'Rapid Return',
    category: 'DEFENSIVE',
    action: 'Return damage to an attacker.',
    description: 'Whenever this character takes damage, deal 1 damage to the attacker.',
    trigger: 'ON_DAMAGE_TAKEN',
    effectType: 'DAMAGE'
  },
  {
    id: 'ABILITY_CAGE_LOCKDOWN',
    name: 'Timmy Run',
    category: 'DEFENSIVE',
    action: 'Temporarily increase friendly characters\' Health.',
    description: 'Give all friendly characters +2 Health this turn.',
    trigger: 'ON_DEPLOY',
    effectType: 'BUFF_STAT'
  },
  {
    id: 'ABILITY_AUDIT_IMMUNITY',
    name: 'Inventory Check',
    category: 'DEFENSIVE',
    action: 'Protect a character from targeted opposing abilities.',
    description: 'Protect a character from targeted opposing abilities.',
    trigger: 'ON_DEPLOY',
    effectType: 'BUFF_STAT'
  },
  {
    id: 'ABILITY_COFFEE_BREAK',
    name: 'Red bull',
    category: 'DEFENSIVE',
    action: 'Recover Health at the beginning of a Shift if undamaged.',
    description: 'Recover Health at the beginning of a Shift if undamaged.',
    trigger: 'START_OF_SHIFT',
    effectType: 'HEAL_STAMINA'
  },

  // SUPPORT ABILITIES
  {
    id: 'ABILITY_GAFFER_TAPE_PATCH',
    name: 'Gaffer Tape Patch',
    category: 'SUPPORT',
    action: 'Restore Health to a friendly character.',
    description: 'Restore 3 Health to target friendly character.',
    trigger: 'ON_DEPLOY',
    effectType: 'HEAL_STAMINA'
  },
  {
    id: 'ABILITY_FIELD_PROMOTION',
    name: 'Extra Pin',
    category: 'SUPPORT',
    action: 'Permanently improve a friendly character\'s attributes.',
    description: 'Give a friendly character +1/+1.',
    trigger: 'ON_DEPLOY',
    effectType: 'BUFF_STAT'
  },
  {
    id: 'ABILITY_BENCH_TEST',
    name: 'Troubleshooting',
    category: 'SUPPORT',
    action: 'Improve a random friendly character.',
    description: 'Give a random friendly character +1/+1 at the start of your shift.',
    trigger: 'START_OF_SHIFT',
    effectType: 'BUFF_STAT'
  },
  {
    id: 'ABILITY_SUPERVISOR_COUNSEL',
    name: 'Happy Vicky',
    category: 'SUPPORT',
    action: 'Restore your Supervisor\'s Player Health.',
    description: 'Restore 4 Player Health to your Supervisor.',
    trigger: 'ON_DEPLOY',
    effectType: 'HEAL_MORALE'
  },
  {
    id: 'ABILITY_EXPRESS_CHECKOUT',
    name: 'Express Checkout',
    category: 'SUPPORT',
    action: 'Draw an additional card.',
    description: 'Draw 1 card.',
    trigger: 'ON_DEPLOY',
    effectType: 'DRAW_CARDS'
  },
  {
    id: 'ABILITY_FAST_TRACK',
    name: 'Fast Track',
    category: 'SUPPORT',
    action: 'Reduce the remaining time of your own Booking Queue tickets.',
    description: 'Reduce the countdown of all tickets currently in your Booking Queue by 1 turn.',
    trigger: 'ON_DEPLOY',
    effectType: 'DISRUPT_QUEUE'
  },
  {
    id: 'ABILITY_EMERGENCY_FUNDING',
    name: 'Shift Help',
    category: 'SUPPORT',
    action: 'Gain temporary Shift resources.',
    description: 'Gain 1 temporary Shift Hour this turn.',
    trigger: 'ON_PLAY',
    effectType: 'MODIFY_SHIFT'
  },

  // DISRUPTION ABILITIES
  {
    id: 'ABILITY_RESERVATION_HOLD',
    name: 'Pending Approval',
    category: 'DISRUPTION',
    action: 'Delay an opposing Booking Queue ticket.',
    description: 'Delay target opposing queue ticket by +1 turn.',
    trigger: 'ON_PLAY',
    effectType: 'DISRUPT_QUEUE'
  },
  {
    id: 'ABILITY_MANDATORY_REVIEW',
    name: 'Snow Day',
    category: 'DISRUPTION',
    action: 'Return an opposing character to its owner\'s hand.',
    description: 'Return an opposing character to its owner\'s hand.',
    trigger: 'ON_PLAY',
    effectType: 'RETURN_TO_HAND'
  },
  {
    id: 'ABILITY_ROOT_CAUSE_ANALYSIS',
    name: 'Pin Access Removed',
    category: 'DISRUPTION',
    action: 'Remove an opposing character\'s abilities and bonuses.',
    description: 'Silence target enemy character (removes all abilities and keyword buffs).',
    trigger: 'ON_DEPLOY',
    effectType: 'SILENCE_CHARACTER'
  },
  {
    id: 'ABILITY_BUREAUCRATIC_RED_TAPE',
    name: 'Late Fines',
    category: 'DISRUPTION',
    action: 'Make selected opposing actions more expensive.',
    description: 'Make selected opposing actions more expensive.',
    trigger: 'START_OF_SHIFT',
    effectType: 'MODIFY_SHIFT'
  },
  {
    id: 'ABILITY_EXPOSÉ_REPORT',
    name: 'Boss Dirt',
    category: 'DISRUPTION',
    action: 'Reveal opposing information and potentially damage their Supervisor.',
    description: 'Deal 2 damage to enemy Supervisor.',
    trigger: 'ON_DEPLOY',
    effectType: 'DAMAGE'
  },
  {
    id: 'ABILITY_MYSTERY_USB_DRIVE',
    name: 'Random Spotify Playlist',
    category: 'DISRUPTION',
    action: 'Trigger a random beneficial or harmful outcome.',
    description: 'Trigger a random beneficial or harmful outcome.',
    trigger: 'ON_DEPLOY',
    effectType: 'DRAW_CARDS'
  }
];

export const NEW_OFFICIAL_ABILITIES_CATALOG: OfficialAbilityPreset[] = [
  {
    id: 'ABILITY_HELPING_HAND',
    name: 'Helping Hand',
    category: 'SUPPORT',
    action: 'Give a Work Study card +2/+2.',
    description: 'Give a Work Study card +2/+2.',
    trigger: 'ON_PLAY',
    effectType: 'BUFF_STAT'
  },
  {
    id: 'ABILITY_GRADUATING',
    name: 'Graduating',
    category: 'SUPPORT',
    action: 'When this card dies, give a friendly card on the battlefield +1/+2.',
    description: 'When this card dies, give a friendly card on the battlefield +1/+2.',
    trigger: 'ON_CLOCK_OUT',
    effectType: 'BUFF_STAT'
  },
  {
    id: 'ABILITY_ACTING_STUDENT',
    name: 'Acting Student',
    category: 'SUPPORT',
    action: 'Start of Combat: Give another random card on the battlefield +2/+2.',
    description: 'Start of Combat: Give another random card on the battlefield +2/+2.',
    trigger: 'START_OF_COMBAT',
    effectType: 'BUFF_STAT'
  },
  {
    id: 'ABILITY_WORK_BFF',
    name: 'WORK BFF',
    category: 'SUPPORT',
    action: 'When played for the first time, give all friendly cards +1/+1 for this turn.',
    description: 'When played for the first time, give all friendly cards +1/+1 for this turn.',
    trigger: 'ON_PLAY',
    effectType: 'BUFF_STAT'
  },
  {
    id: 'ABILITY_TIMBITS',
    name: 'Timbits',
    category: 'SUPPORT',
    action: 'At the end of your turn, give one Work Study card +1 Attack.',
    description: 'At the end of your turn, give one Work Study card +1 Attack.',
    trigger: 'END_OF_SHIFT',
    effectType: 'BUFF_STAT'
  },
  {
    id: 'ABILITY_REDBULL_CHUG',
    name: 'Redbull Chug',
    category: 'SUPPORT',
    action: 'Give a friendly card +2/+3 until next turn.',
    description: 'Give a friendly card +2/+3 until next turn.',
    trigger: 'ON_PLAY',
    effectType: 'BUFF_STAT'
  },
  {
    id: 'ABILITY_RABBIT_IN_A_HAT',
    name: 'Rabbit in a Hat',
    category: 'OFFENSIVE',
    action: 'Whenever you cast a spell, give your cards on the battlefield +1 Attack.',
    description: 'Whenever you cast a spell, give your cards on the battlefield +1 Attack.',
    trigger: 'ON_SPELL_CAST',
    effectType: 'BUFF_STAT'
  },
  {
    id: 'ABILITY_VAC_TIME',
    name: 'Vac Time',
    category: 'SUPPORT',
    action: 'At the end of your turn, gain +1 Player Health.',
    description: 'At the end of your turn, gain +1 Player Health.',
    trigger: 'END_OF_SHIFT',
    effectType: 'HEAL_PLAYER_HEALTH'
  }
];

export const ALL_OFFICIAL_ABILITIES_CATALOG: OfficialAbilityPreset[] = [
  ...OFFICIAL_ABILITIES_CATALOG,
  ...NEW_OFFICIAL_ABILITIES_CATALOG
];

/**
 * Unimplemented / passive-noop presets excluded from player-facing Card Creation dropdowns
 * so players are never offered misleading no-op abilities. Retained in CANONICAL_ABILITY_CATALOG
 * and OFFICIAL_ABILITIES_CATALOG for frozen HOLD/historical record compatibility.
 */
export const EXCLUDED_CREATION_ABILITY_IDS: ReadonlySet<string> = new Set([
  'ABILITY_AUDIT_IMMUNITY',
  'ABILITY_BUREAUCRATIC_RED_TAPE',
  'ABILITY_MYSTERY_USB_DRIVE',
  'ABILITY_FRONT_DESK_GUARD',
  'ABILITY_TELEPHOTO_ZOOM',
  'ABILITY_HEAVY_RIGGING',
]);

/**
 * Player-facing creation catalog: excludes unimplemented no-ops, distinguishes
 * ABILITY_EMERGENCY_FUNDING (+1 Shift) vs ABILITY_BUDGET_REALLOCATION (+2 Shift),
 * and includes every functional ability assigned to an active Official card.
 */
export const CREATION_OFFICIAL_ABILITIES_CATALOG: OfficialAbilityPreset[] = [
  ...ALL_OFFICIAL_ABILITIES_CATALOG
    .filter((a) => !EXCLUDED_CREATION_ABILITY_IDS.has(a.id))
    .map((a) =>
      a.id === 'ABILITY_EMERGENCY_FUNDING'
        ? { ...a, name: 'Shift Help (+1)', action: 'Gain +1 temporary Shift Hour this turn.' }
        : a
    ),
  {
    id: 'ABILITY_BUDGET_REALLOCATION',
    name: 'Shift Extension (+2)',
    category: 'SUPPORT',
    action: 'Gain +2 temporary Shift Hours this turn.',
    description: 'Gain +2 temporary Shift this turn.',
    trigger: 'ON_PLAY',
    effectType: 'MODIFY_SHIFT',
  },
  {
    id: 'ABILITY_FADER_CORRODER',
    name: CANONICAL_ABILITY_CATALOG.ABILITY_FADER_CORRODER.name,
    category: 'DISRUPTION',
    action: 'Silence target character and exhaust them.',
    description: CANONICAL_ABILITY_CATALOG.ABILITY_FADER_CORRODER.customDescription,
    trigger: CANONICAL_ABILITY_CATALOG.ABILITY_FADER_CORRODER.trigger,
    effectType: CANONICAL_ABILITY_CATALOG.ABILITY_FADER_CORRODER.effectType,
  },
  {
    id: 'ABILITY_EXECUTIVE_EXEMPTION',
    name: CANONICAL_ABILITY_CATALOG.ABILITY_EXECUTIVE_EXEMPTION.name,
    category: 'SUPPORT',
    action: 'Immediately resolve the front ticket in your Booking Queue, bypassing wait turns.',
    description: CANONICAL_ABILITY_CATALOG.ABILITY_EXECUTIVE_EXEMPTION.customDescription,
    trigger: CANONICAL_ABILITY_CATALOG.ABILITY_EXECUTIVE_EXEMPTION.trigger,
    effectType: CANONICAL_ABILITY_CATALOG.ABILITY_EXECUTIVE_EXEMPTION.effectType,
  },
  {
    id: 'ABILITY_STRICT_AUDIT',
    name: CANONICAL_ABILITY_CATALOG.ABILITY_STRICT_AUDIT.name,
    category: 'DISRUPTION',
    action: 'Opponents must pay +1 Shift to deploy characters.',
    description: CANONICAL_ABILITY_CATALOG.ABILITY_STRICT_AUDIT.customDescription,
    trigger: CANONICAL_ABILITY_CATALOG.ABILITY_STRICT_AUDIT.trigger,
    effectType: CANONICAL_ABILITY_CATALOG.ABILITY_STRICT_AUDIT.effectType,
  },
  {
    id: 'ABILITY_DOUBLE_BOOKED_RUSH',
    name: CANONICAL_ABILITY_CATALOG.ABILITY_DOUBLE_BOOKED_RUSH.name,
    category: 'OFFENSIVE',
    action: 'Excess combat damage carries over to the enemy Supervisor.',
    description: CANONICAL_ABILITY_CATALOG.ABILITY_DOUBLE_BOOKED_RUSH.customDescription,
    trigger: CANONICAL_ABILITY_CATALOG.ABILITY_DOUBLE_BOOKED_RUSH.trigger,
    effectType: CANONICAL_ABILITY_CATALOG.ABILITY_DOUBLE_BOOKED_RUSH.effectType,
  },
  {
    id: 'ABILITY_CABLE_WHIP',
    name: CANONICAL_ABILITY_CATALOG.ABILITY_CABLE_WHIP.name,
    category: 'OFFENSIVE',
    action: 'When attacking a character, deal 1 splash damage to adjacent enemies.',
    description: CANONICAL_ABILITY_CATALOG.ABILITY_CABLE_WHIP.customDescription,
    trigger: CANONICAL_ABILITY_CATALOG.ABILITY_CABLE_WHIP.trigger,
    effectType: CANONICAL_ABILITY_CATALOG.ABILITY_CABLE_WHIP.effectType,
  },
  {
    id: 'ABILITY_DEADLINE_CRUNCH',
    name: CANONICAL_ABILITY_CATALOG.ABILITY_DEADLINE_CRUNCH.name,
    category: 'OFFENSIVE',
    action: 'Deal 4 damage to an enemy character and 2 damage to your Supervisor.',
    description: CANONICAL_ABILITY_CATALOG.ABILITY_DEADLINE_CRUNCH.customDescription,
    trigger: CANONICAL_ABILITY_CATALOG.ABILITY_DEADLINE_CRUNCH.trigger,
    effectType: CANONICAL_ABILITY_CATALOG.ABILITY_DEADLINE_CRUNCH.effectType,
  },
  {
    id: 'ABILITY_COFFEE_RUN',
    name: CANONICAL_ABILITY_CATALOG.ABILITY_COFFEE_RUN.name,
    category: 'DEFENSIVE',
    action: 'Combat damage dealt restores that much Player Health to your Supervisor.',
    description: CANONICAL_ABILITY_CATALOG.ABILITY_COFFEE_RUN.customDescription,
    trigger: CANONICAL_ABILITY_CATALOG.ABILITY_COFFEE_RUN.trigger,
    effectType: CANONICAL_ABILITY_CATALOG.ABILITY_COFFEE_RUN.effectType,
  },
  {
    id: 'ABILITY_STAND_IN_CREW',
    name: CANONICAL_ABILITY_CATALOG.ABILITY_STAND_IN_CREW.name,
    category: 'DEFENSIVE',
    action: 'On Clock Out: Summon a 1/1 Temp Intern (Work Study) token.',
    description: CANONICAL_ABILITY_CATALOG.ABILITY_STAND_IN_CREW.customDescription,
    trigger: CANONICAL_ABILITY_CATALOG.ABILITY_STAND_IN_CREW.trigger,
    effectType: CANONICAL_ABILITY_CATALOG.ABILITY_STAND_IN_CREW.effectType,
  },
  {
    id: 'ABILITY_CHECK_THE_SCHEDULE',
    name: CANONICAL_ABILITY_CATALOG.ABILITY_CHECK_THE_SCHEDULE.name,
    category: 'SUPPORT',
    action: 'Look at top 2 deck cards; add 1 to hand and put the other on bottom.',
    description: CANONICAL_ABILITY_CATALOG.ABILITY_CHECK_THE_SCHEDULE.customDescription,
    trigger: CANONICAL_ABILITY_CATALOG.ABILITY_CHECK_THE_SCHEDULE.trigger,
    effectType: CANONICAL_ABILITY_CATALOG.ABILITY_CHECK_THE_SCHEDULE.effectType,
  },
  {
    id: 'ABILITY_OVERTIME_DRAW',
    name: CANONICAL_ABILITY_CATALOG.ABILITY_OVERTIME_DRAW.name,
    category: 'SUPPORT',
    action: 'Pay 2 Supervisor Player Health: Draw 2 cards.',
    description: CANONICAL_ABILITY_CATALOG.ABILITY_OVERTIME_DRAW.customDescription,
    trigger: CANONICAL_ABILITY_CATALOG.ABILITY_OVERTIME_DRAW.trigger,
    effectType: CANONICAL_ABILITY_CATALOG.ABILITY_OVERTIME_DRAW.effectType,
  },
  {
    id: 'ABILITY_GEAR_REQUISITION',
    name: CANONICAL_ABILITY_CATALOG.ABILITY_GEAR_REQUISITION.name,
    category: 'DISRUPTION',
    action: 'Steal target opposing Equipment and attach it to a friendly character.',
    description: CANONICAL_ABILITY_CATALOG.ABILITY_GEAR_REQUISITION.customDescription,
    trigger: CANONICAL_ABILITY_CATALOG.ABILITY_GEAR_REQUISITION.trigger,
    effectType: CANONICAL_ABILITY_CATALOG.ABILITY_GEAR_REQUISITION.effectType,
  },
  {
    id: 'ABILITY_SPICY_WING_NIGHT',
    name: CANONICAL_ABILITY_CATALOG.ABILITY_SPICY_WING_NIGHT.name,
    category: 'OFFENSIVE',
    action: 'Deal 2 damage to all Work Study characters on the battlefield.',
    description: CANONICAL_ABILITY_CATALOG.ABILITY_SPICY_WING_NIGHT.customDescription,
    trigger: CANONICAL_ABILITY_CATALOG.ABILITY_SPICY_WING_NIGHT.trigger,
    effectType: CANONICAL_ABILITY_CATALOG.ABILITY_SPICY_WING_NIGHT.effectType,
  },
];

export const OFFICIAL_ABILITY_NAMES = ALL_OFFICIAL_ABILITIES_CATALOG.map(a => a.name);

export const LEGACY_TO_OFFICIAL_ABILITY_NAME_MAP: Record<string, string> = {
  // Eight new ability mappings
  'ABILITY_HELPING_HAND': 'Helping Hand',
  'ABILITY_GRADUATING': 'Graduating',
  'ABILITY_ACTING_STUDENT': 'Acting Student',
  'ABILITY_WORK_BFF': 'WORK BFF',
  'ABILITY_TIMBITS': 'Timbits',
  'ABILITY_REDBULL_CHUG': 'Redbull Chug',
  'ABILITY_RABBIT_IN_A_HAT': 'Rabbit in a Hat',
  'ABILITY_VAC_TIME': 'Vac Time',
  'Helping Hand': 'Helping Hand',
  'Graduating': 'Graduating',
  'Acting Student': 'Acting Student',
  'WORK BFF': 'WORK BFF',
  'Timbits': 'Timbits',
  'Redbull Chug': 'Redbull Chug',
  'Rabbit in a Hat': 'Rabbit in a Hat',
  'Vac Time': 'Vac Time',
  // Legacy internal IDs to official names
  'ABILITY_SHORT_CIRCUIT': 'Spotify Take over',
  'ABILITY_WORKAROUND': 'Gear Return',
  'ABILITY_ROLLING_SOUND': 'Pin Over ride',
  'ABILITY_HOT_LIGHTS': 'Cap Stone Order',
  'ABILITY_DISCIPLINARY_DISMISSAL': 'Shift Exchange',
  'ABILITY_UNATTENDED_RODENT': 'NO shift coverage',
  'ABILITY_FRONT_DESK_GUARD': 'Staging Order 1',
  'ABILITY_DIVINE_LANYARD': 'Successful scan',
  'ABILITY_HEAVY_FLIGHT_CASE': 'Rapid Return',
  'ABILITY_CAGE_LOCKDOWN': 'Timmy Run',
  'ABILITY_AUDIT_IMMUNITY': 'Inventory Check',
  'ABILITY_COFFEE_BREAK': 'Red bull',
  'ABILITY_GAFFER_TAPE_PATCH': 'Gaffer Tape Patch',
  'ABILITY_DIRECT_REPAIR': 'Gaffer Tape Patch',
  'ABILITY_FIELD_PROMOTION': 'Extra Pin',
  'ABILITY_BENCH_TEST': 'Troubleshooting',
  'ABILITY_SUPERVISOR_COUNSEL': 'Happy Vicky',
  'ABILITY_EXPRESS_CHECKOUT': 'Express Checkout',
  'ABILITY_FAST_TRACK': 'Fast Track',
  'ABILITY_EMERGENCY_FUNDING': 'Shift Help',
  'ABILITY_BUDGET_REALLOCATION': 'Shift Help',
  'ABILITY_RESERVATION_HOLD': 'Pending Approval',
  'ABILITY_MANDATORY_REVIEW': 'Snow Day',
  'ABILITY_ROOT_CAUSE_ANALYSIS': 'Pin Access Removed',
  'ABILITY_BUREAUCRATIC_RED_TAPE': 'Late Fines',
  'ABILITY_EXPOSÉ_REPORT': 'Boss Dirt',
  'ABILITY_MYSTERY_USB_DRIVE': 'Random Spotify Playlist',
  'ABILITY_FADER_CORRODER': 'Fader Corroder',
  'ABILITY_EXECUTIVE_EXEMPTION': 'Executive Exemption',
  'ABILITY_TELEPHOTO_ZOOM': 'Telephoto Zoom',
  'ABILITY_HEAVY_RIGGING': 'Heavy Rigging',
  'ABILITY_ASSET_TAG_INTERROGATION': 'Asset Tag Interrogation',
  'ABILITY_STRICT_AUDIT': 'Strict Audit Checklist',

  // Legacy display names to official names
  'Short Circuit': 'Spotify Take over',
  'Workaround': 'Gear Return',
  'Rolling Sound': 'Pin Over ride',
  'Hot Lights': 'Cap Stone Order',
  'Disciplinary Dismissal': 'Shift Exchange',
  'Unattended Rodent': 'NO shift coverage',
  'Front Desk Guard': 'Staging Order 1',
  'Divine Lanyard': 'Successful scan',
  'Heavy Flight Case': 'Rapid Return',
  'Cage Lockdown': 'Timmy Run',
  'Audit Immunity': 'Inventory Check',
  'Coffee Break': 'Red bull',
  'Direct Repair': 'Gaffer Tape Patch',
  'Emergency Patch': 'Gaffer Tape Patch',
  'Emergency Solder': 'Gaffer Tape Patch',
  'Field Promotion': 'Extra Pin',
  'Bench Test': 'Troubleshooting',
  'Supervisor Counsel': 'Happy Vicky',
  'Emergency Funding': 'Shift Help',
  'Budget Reallocation': 'Shift Help',
  'Reservation Hold': 'Pending Approval',
  'Mandatory Review': 'Snow Day',
  'Root Cause Analysis': 'Pin Access Removed',
  'Phantom Power 48V': 'Pin Access Removed',
  'Bureaucratic Red Tape': 'Late Fines',
  'Late Fee Sentence': 'Late Fines',
  'Strict Check-In Policy': 'Late Fines',
  'Exposé Report': 'Boss Dirt',
  'Mystery USB Drive': 'Random Spotify Playlist',
  'Over-Under Coil': 'Fast Track',
  'Thermal Shutdown': 'Cap Stone Order',
  'Auditorium Blackout': 'Cap Stone Order',
  'Emergency Binding': 'Staging Order 1',
  'Triple Reinforced': 'Staging Order 1',
  'Syllabus Revision': 'Rapid Return',
  'Fader Corroder': 'Fader Corroder',
  'Executive Exemption': 'Executive Exemption',
  'Telephoto Zoom': 'Telephoto Zoom',
  'Heavy Rigging': 'Heavy Rigging',
  'Asset Tag Interrogation': 'Asset Tag Interrogation',
  'Strict Audit Checklist': 'Strict Audit Checklist',
  'ABILITY_SPICY_WING_NIGHT': 'Spicy Wing Night'
};

/**
 * Resolves any legacy ability name or abilityId into its new official canonical player-facing name.
 */
export function getOfficialAbilityName(nameOrId: string): string {
  if (!nameOrId) return '';
  const trimmed = nameOrId.trim();

  // If already an official name
  if (OFFICIAL_ABILITY_NAMES.includes(trimmed)) {
    return trimmed;
  }

  // Exact match in map
  if (LEGACY_TO_OFFICIAL_ABILITY_NAME_MAP[trimmed]) {
    return LEGACY_TO_OFFICIAL_ABILITY_NAME_MAP[trimmed];
  }

  // Check catalog definition
  if (CANONICAL_ABILITY_CATALOG[trimmed]) {
    return CANONICAL_ABILITY_CATALOG[trimmed].name;
  }

  // Case-insensitive match in map
  const lower = trimmed.toLowerCase();
  for (const [key, val] of Object.entries(LEGACY_TO_OFFICIAL_ABILITY_NAME_MAP)) {
    if (key.toLowerCase() === lower) {
      return val;
    }
  }

  // Case-insensitive match in official names
  for (const off of OFFICIAL_ABILITY_NAMES) {
    if (off.toLowerCase() === lower) {
      return off;
    }
  }

  return trimmed;
}

// ============================================================================
// 3. TARGETING & VALIDATION PIPELINE
// ============================================================================

/**
 * Canonical Work Study classification evaluator.
 * Determines whether a card instance or definition is a valid Work Study minion.
 * A card qualifies as a Work Study ONLY when its classification is positively established
 * through an authoritative project classification mechanism:
 * - isWorkStudy === true
 * - subtype === 'WORK_STUDY'
 * 
 * Rejects:
 * - isWorkStudy === false
 * - Faculty or other non-Work-Study subtypes (subtype !== 'WORK_STUDY')
 * - Supervisors (rarity === 'SUPERVISOR' or isSupervisor === true)
 * - Equipment, Incidents, Policies, and non-character cards (cardType !== 'CHARACTER')
 * - Characters with no positive Work Study classification
 * - Characters whose classification is unknown or ambiguous
 */
export function isWorkStudyCard(card: CardInstance | CardDefinition | undefined): boolean {
  if (!card) return false;

  // 1. Strict Negative Rejections:
  // Must be a CHARACTER cardType (if cardType is defined, reject non-CHARACTER)
  if (card.cardType !== undefined && card.cardType !== 'CHARACTER') return false;
  // Explicit non-work-study flag
  if (card.isWorkStudy === false) return false;
  // Explicit non-WORK_STUDY subtype (e.g. 'FACULTY', 'SUPERVISOR', 'GUEST_LECTURER')
  if (card.subtype && card.subtype !== 'WORK_STUDY') return false;
  // Supervisors are never Work Study (classification-only, independent of rarity)
  if ((card as any).isSupervisor === true) return false;

  // 2. Strict Positive Classification Requirement:
  // A card qualifies as a Work Study ONLY when its classification is positively established:
  if (card.isWorkStudy === true) return true;
  if (card.subtype === 'WORK_STUDY') return true;

  // 3. Characters with no positive Work Study classification or ambiguous classification are strictly rejected
  return false;
}

/**
 * Evaluates whether an AbilityTarget is valid for a given TargetFilter in the current state.
 * Validates target type, character existence, battlefield location, ownership,
 * queue-ticket existence and ownership, supervisor identity, and attacker identity.
 */
export function isTargetLegal(
  state: GameState,
  actingPlayerId: PlayerId,
  filter: TargetFilter,
  target: AbilityTarget,
  sourceInstanceId?: string,
  context?: TriggerContext,
  effectType?: AbilityEffectType
): boolean {
  if (!target || typeof target !== 'object') return false;

  const opponentId: PlayerId = actingPlayerId === 'p1' ? 'p2' : 'p1';
  const friendly = state.players[actingPlayerId];
  const opponent = state.players[opponentId];

  switch (filter) {
    case 'SELF': {
      const characterTargetingEffects: EffectType[] = [
        'DAMAGE',
        'HEAL_HEALTH',
        'HEAL_STAMINA',
        'BUFF_STAT',
        'SILENCE_CHARACTER',
        'RETURN_TO_HAND',
        'DESTROY_CHARACTER',
        'EXHAUST_CHARACTER'
      ];
      const isCharacterTargetingEffect = Boolean(effectType && characterTargetingEffects.includes(effectType));

      // Permit NONE only if the effect genuinely does not require a character target (e.g. DRAW_CARDS, MODIFY_SHIFT, ADVANCE_ALL_QUEUES)
      if (target.type === 'NONE') {
        if (isCharacterTargetingEffect) {
          return false;
        }
        return true;
      }

      if (!sourceInstanceId) return false;

      // Support Incident, Policy, and Equipment non-character-targeting SELF resolution
      if ((target.type === 'SELF' || target.type === 'CHARACTER') && !isCharacterTargetingEffect) {
        const sourceRes = resolveAbilitySource(state, sourceInstanceId, context?.departingCard);
        if (
          (sourceRes.status === 'RESOLVED' &&
            (sourceRes.card.cardType === 'INCIDENT' || sourceRes.card.cardType === 'POLICY' || sourceRes.card.cardType === 'EQUIPMENT') &&
            sourceRes.card.ownerId === actingPlayerId) ||
          ((context?.sourceCardType === 'INCIDENT' || context?.sourceCardType === 'POLICY' || context?.sourceCardType === 'EQUIPMENT') &&
            (!context.sourcePlayerId || context.sourcePlayerId === actingPlayerId))
        ) {
          return true;
        }
      }

      if (
        context?.sourceCardType === 'EQUIPMENT' &&
        context.hostInstanceId &&
        target.type === 'CHARACTER' &&
        target.characterInstanceId === context.hostInstanceId
      ) {
        const livingHostSlot = friendly.battlefield.find(
          s => s.card.instanceId === context.hostInstanceId && s.card.ownerId === actingPlayerId && s.card.stamina > 0
        );
        if (livingHostSlot) {
          return true;
        }
      }

      if (target.type !== 'SELF' && target.type !== 'CHARACTER') return false;
      if (target.type === 'CHARACTER' && target.characterInstanceId !== sourceInstanceId) return false;

      // 1. ON_CLOCK_OUT abilities strictly require a legitimate captured departing-card snapshot.
      //    Living characters remaining on the battlefield cannot fire or target ON_CLOCK_OUT.
      if (context && context.trigger === 'ON_CLOCK_OUT') {
        if (
          context.departingCard &&
          context.departingCard.instanceId === sourceInstanceId &&
          context.departingCard.ownerId === actingPlayerId &&
          (!context.sourcePlayerId || context.sourcePlayerId === actingPlayerId)
        ) {
          return true;
        }
        return false;
      }

      // 2. Normal living SELF abilities must reference a valid living source character on friendly battlefield belonging to the acting player.
      const livingFriendlySlot = friendly.battlefield.find(
        s => s.card.instanceId === sourceInstanceId && s.card.ownerId === actingPlayerId && s.card.stamina > 0
      );
      if (livingFriendlySlot) {
        return true;
      }

      // Reject stale, missing, or mismatched source identities.
      return false;
    }

    case 'ANY_FRIENDLY_CHARACTER': {
      if (target.type !== 'CHARACTER' || !target.characterInstanceId) return false;
      return friendly.battlefield.some(s => s.card.instanceId === target.characterInstanceId && s.card.stamina > 0);
    }

    case 'ANY_ENEMY_CHARACTER': {
      if (target.type !== 'CHARACTER' || !target.characterInstanceId) return false;
      return opponent.battlefield.some(s => s.card.instanceId === target.characterInstanceId && s.card.stamina > 0);
    }

    case 'ANY_TARGET': {
      if (target.type === 'SUPERVISOR') {
        return target.playerId === 'p1' || target.playerId === 'p2';
      }
      if (target.type === 'CHARACTER') {
        if (!target.characterInstanceId) return false;
        const inFriendly = friendly.battlefield.some(s => s.card.instanceId === target.characterInstanceId && s.card.stamina > 0);
        const inOpponent = opponent.battlefield.some(s => s.card.instanceId === target.characterInstanceId && s.card.stamina > 0);
        return inFriendly || inOpponent;
      }
      return false;
    }

    case 'FRIENDLY_SUPERVISOR': {
      return target.type === 'SUPERVISOR' && target.playerId === actingPlayerId;
    }

    case 'ENEMY_SUPERVISOR': {
      return target.type === 'SUPERVISOR' && target.playerId === opponentId;
    }

    case 'BOTH_SUPERVISORS': {
      return target.type === 'BOTH_SUPERVISORS';
    }

    case 'PENDING_QUEUE_TICKET': {
      if (target.type !== 'QUEUE_TICKET' || !target.ticketId) return false;
      if (target.ownerId && target.ownerId !== opponentId) return false;
      return opponent.queue.some(t => t.id === target.ticketId);
    }

    case 'ALL_FRIENDLY_CHARACTERS': {
      return target.type === 'ALL_FRIENDLY';
    }

    case 'ALL_ENEMY_CHARACTERS': {
      return target.type === 'ALL_ENEMY';
    }

    case 'ALL_CHARACTERS': {
      return target.type === 'ALL_CHARACTERS';
    }

    case 'ALL_WORK_STUDY': {
      return target.type === 'ALL_WORK_STUDY';
    }

    case 'ALL_FRIENDLY_QUEUE': {
      return target.type === 'ALL_QUEUE';
    }

    case 'ALL_QUEUES': {
      return target.type === 'ALL_QUEUES' || target.type === 'NONE';
    }

    case 'RANDOM_ENEMY_CHARACTER': {
      if (target.type === 'NONE') return true;
      if (target.type === 'CHARACTER') {
        if (!target.characterInstanceId) return false;
        return opponent.battlefield.some(s => s.card.instanceId === target.characterInstanceId && s.card.stamina > 0);
      }
      return false;
    }

    case 'RANDOM_FRIENDLY_CHARACTER': {
      if (target.type === 'NONE') return true;
      if (target.type === 'CHARACTER') {
        if (!target.characterInstanceId) return false;
        return friendly.battlefield.some(s => s.card.instanceId === target.characterInstanceId && s.card.stamina > 0);
      }
      return false;
    }

    case 'ANOTHER_RANDOM_FRIENDLY_CHARACTER': {
      if (target.type === 'NONE') return true;
      if (target.type === 'CHARACTER') {
        if (!target.characterInstanceId || target.characterInstanceId === sourceInstanceId) return false;
        return friendly.battlefield.some(s => s.card.instanceId === target.characterInstanceId && s.card.stamina > 0);
      }
      return false;
    }

    case 'RANDOM_FRIENDLY_WORK_STUDY': {
      if (target.type === 'NONE') return true;
      if (target.type === 'CHARACTER') {
        if (!target.characterInstanceId) return false;
        return friendly.battlefield.some(
          s => s.card.instanceId === target.characterInstanceId &&
               (s.card.health ?? s.card.stamina) > 0 &&
               isWorkStudyCard(s.card)
        );
      }
      return false;
    }

    case 'FRIENDLY_WORK_STUDY': {
      if (target.type !== 'CHARACTER' || !target.characterInstanceId) return false;
      return friendly.battlefield.some(
        s => s.card.instanceId === target.characterInstanceId &&
             (s.card.health ?? s.card.stamina) > 0 &&
             isWorkStudyCard(s.card)
      );
    }

    case 'ATTACKER': {
      // 5. Permit NONE only where the corresponding effect genuinely requires no explicit character target.
      if (target.type === 'NONE') {
        if (effectType) {
          const characterTargetingEffects: EffectType[] = [
            'DAMAGE',
            'HEAL_STAMINA',
            'BUFF_STAT',
            'SILENCE_CHARACTER',
            'RETURN_TO_HAND',
            'DESTROY_CHARACTER',
            'EXHAUST_CHARACTER'
          ];
          if (characterTargetingEffects.includes(effectType)) {
            return false;
          }
        }
        return true;
      }

      if (target.type === 'CHARACTER') {
        if (!target.characterInstanceId) return false;
        // 1. If an attacker identity is available, the selected target must match that exact attacker.
        // 2. If attacker identity is unavailable, reject a CHARACTER target.
        if (!context || !context.attackerSlot || !context.attackerSlot.card) {
          return false;
        }
        if (target.characterInstanceId !== context.attackerSlot.card.instanceId) {
          return false;
        }
        // 3. Never substitute the opposing battlefield as a fallback attacker list.
        // 4. Validate that the attacker identity is consistent with the actual combat event (alive on opponent's battlefield).
        return opponent.battlefield.some(
          s => s.card.instanceId === target.characterInstanceId && s.card.stamina > 0
        );
      }

      return false;
    }

    case 'ENEMY_EQUIPMENT': {
      if (target.type === 'EQUIPMENT') {
        const hostSlot = opponent.battlefield.find(s => s.card.instanceId === target.hostInstanceId);
        if (!hostSlot || hostSlot.card.stamina <= 0) return false;
        return Array.isArray(hostSlot.card.attachments) && hostSlot.card.attachments.some(e => e.instanceId === target.equipmentInstanceId);
      }
      return false;
    }

    default:
      return false;
  }
}

/**
 * Returns all legal targets for a given ability definition and acting player.
 */
export function getLegalAbilityTargets(
  state: GameState,
  actingPlayerId: PlayerId,
  sourceInstanceId: string,
  ability: AbilityDefinition
): AbilityTarget[] {
  const opponentId: PlayerId = actingPlayerId === 'p1' ? 'p2' : 'p1';
  const friendly = state.players[actingPlayerId];
  const opponent = state.players[opponentId];
  const targets: AbilityTarget[] = [];

  switch (ability.targetFilter) {
    case 'ENEMY_EQUIPMENT': {
      if (ability.effectType === 'STEAL_EQUIPMENT') {
        const hasFriendlyHost = friendly.battlefield.some(
          s => s.card.stamina > 0 && (s.card.attachments?.length || 0) < 2
        );
        if (!hasFriendlyHost) break;
      }
      for (const slot of opponent.battlefield) {
        if (slot.card.stamina > 0 && Array.isArray(slot.card.attachments)) {
          for (const eq of slot.card.attachments) {
            targets.push({
              type: 'EQUIPMENT',
              hostInstanceId: slot.card.instanceId,
              equipmentInstanceId: eq.instanceId
            });
          }
        }
      }
      break;
    }

    case 'SELF': {
      const characterTargetingEffects: EffectType[] = [
        'DAMAGE',
        'HEAL_HEALTH',
        'HEAL_STAMINA',
        'BUFF_STAT',
        'SILENCE_CHARACTER',
        'RETURN_TO_HAND',
        'DESTROY_CHARACTER',
        'EXHAUST_CHARACTER'
      ];
      const sourceRes = resolveAbilitySource(state, sourceInstanceId);
      const onFriendlyBoard = friendly.battlefield.some(
        s => s.card.instanceId === sourceInstanceId && s.card.stamina > 0
      );
      if (sourceRes.status === 'RESOLVED' && sourceRes.card.cardType === 'INCIDENT') {
        if (!characterTargetingEffects.includes(ability.effectType)) {
          targets.push({ type: 'NONE' });
        }
      } else if (!onFriendlyBoard && !characterTargetingEffects.includes(ability.effectType)) {
        targets.push({ type: 'NONE' });
      } else {
        targets.push({ type: 'CHARACTER', characterInstanceId: sourceInstanceId });
      }
      break;
    }

    case 'ANY_FRIENDLY_CHARACTER':
      for (const slot of friendly.battlefield) {
        if (slot.card.stamina > 0) {
          targets.push({ type: 'CHARACTER', characterInstanceId: slot.card.instanceId });
        }
      }
      break;

    case 'FRIENDLY_WORK_STUDY':
      for (const slot of friendly.battlefield) {
        if ((slot.card.health ?? slot.card.stamina) > 0 && isWorkStudyCard(slot.card)) {
          targets.push({ type: 'CHARACTER', characterInstanceId: slot.card.instanceId });
        }
      }
      break;

    case 'ANY_ENEMY_CHARACTER':
      for (const slot of opponent.battlefield) {
        if (slot.card.stamina > 0) {
          targets.push({ type: 'CHARACTER', characterInstanceId: slot.card.instanceId });
        }
      }
      break;

    case 'ANY_TARGET':
      for (const slot of friendly.battlefield) {
        if (slot.card.stamina > 0) targets.push({ type: 'CHARACTER', characterInstanceId: slot.card.instanceId });
      }
      for (const slot of opponent.battlefield) {
        if (slot.card.stamina > 0) targets.push({ type: 'CHARACTER', characterInstanceId: slot.card.instanceId });
      }
      targets.push({ type: 'SUPERVISOR', playerId: actingPlayerId });
      targets.push({ type: 'SUPERVISOR', playerId: opponentId });
      break;

    case 'FRIENDLY_SUPERVISOR':
      targets.push({ type: 'SUPERVISOR', playerId: actingPlayerId });
      break;

    case 'ENEMY_SUPERVISOR':
      targets.push({ type: 'SUPERVISOR', playerId: opponentId });
      break;

    case 'BOTH_SUPERVISORS':
      targets.push({ type: 'BOTH_SUPERVISORS' });
      break;

    case 'PENDING_QUEUE_TICKET':
      for (const ticket of opponent.queue) {
        targets.push({ type: 'QUEUE_TICKET', ticketId: ticket.id, ownerId: opponentId });
      }
      break;

    case 'ALL_FRIENDLY_CHARACTERS':
      targets.push({ type: 'ALL_FRIENDLY' });
      break;

    case 'ALL_ENEMY_CHARACTERS':
      targets.push({ type: 'ALL_ENEMY' });
      break;

    case 'ALL_CHARACTERS':
      targets.push({ type: 'ALL_CHARACTERS' });
      break;

    case 'ALL_WORK_STUDY':
      targets.push({ type: 'ALL_WORK_STUDY' });
      break;

    case 'ALL_FRIENDLY_QUEUE':
      targets.push({ type: 'ALL_QUEUE' });
      break;

    case 'ALL_QUEUES':
      targets.push({ type: 'ALL_QUEUES' });
      break;

    case 'RANDOM_ENEMY_CHARACTER':
    case 'RANDOM_FRIENDLY_CHARACTER':
    case 'ANOTHER_RANDOM_FRIENDLY_CHARACTER':
    case 'RANDOM_FRIENDLY_WORK_STUDY':
    case 'ATTACKER':
      targets.push({ type: 'NONE' });
      break;
  }

  return targets;
}

// ============================================================================
// 4. ATOMIC EFFECT EXECUTION ENGINE
// ============================================================================

/**
 * Resolves an individual ability effect atomically.
 * Includes Fizzle Guard: if a designated target is no longer in play, resolves safely without error.
 */
export function resolveAbilityEffect(
  state: GameState,
  actingPlayerId: PlayerId,
  sourceInstanceId: string,
  ability: AbilityDefinition,
  target: AbilityTarget,
  execContext?: ExecutionContext,
  triggerContext?: TriggerContext,
  triggerState?: Partial<QueuedTriggerState>
): AbilityExecutionResult {
  const events: string[] = [];
  const opponentId: PlayerId = actingPlayerId === 'p1' ? 'p2' : 'p1';
  const friendly = state.players[actingPlayerId];
  const opponent = state.players[opponentId];

  if (state.status === 'COMPLETED') {
    return { success: false, code: 'MATCH_COMPLETED', error: 'Match is already completed.', events: [] };
  }

  // Source Suppression Gate (honors tri-state isSuppressedAtCreation & source metadata)
  const effectiveTriggerState: Partial<QueuedTriggerState> | undefined =
    triggerState ??
    (triggerContext
      ? {
          trigger: triggerContext.trigger,
          departingCard: triggerContext.departingCard,
          sourceCardType: triggerContext.sourceCardType,
          hostInstanceId: triggerContext.hostInstanceId,
          triggerContext
        }
      : undefined);
  const suppCheck = evaluateAbilitySourceSuppression(
    state,
    sourceInstanceId,
    triggerContext?.departingCard ?? triggerState?.departingCard,
    effectiveTriggerState
  );
  if (suppCheck.isSuppressed) {
    events.push(`Ability [${ability.name}] suppressed: ${suppCheck.suppressionReason || 'Source is silenced.'}`);
    return { success: true, fizzled: true, events };
  }

  // Revalidate target legality immediately before effect resolution (Task 1 requirement 6)
  if (!isTargetLegal(state, actingPlayerId, ability.targetFilter, target, sourceInstanceId, triggerContext, ability.effectType)) {
    events.push(`Ability [${ability.name}] fizzled: target is no longer legal.`);
    return { success: true, fizzled: true, events };
  }

  switch (ability.effectType) {
    case 'DAMAGE': {
      // Combat-driven Cable Whip resolves its adjacent splash inside completeSuspendedCombat()
      if (ability.abilityId === 'ABILITY_CABLE_WHIP') {
        events.push(`Ability [${ability.name}] ready for adjacent combat splash.`);
        break;
      }
      const dmg = Math.max(0, ability.primaryValue);
      const isAoEDamage =
        target.type === 'ALL_FRIENDLY' ||
        target.type === 'ALL_ENEMY' ||
        target.type === 'ALL_CHARACTERS' ||
        target.type === 'ALL_WORK_STUDY' ||
        ability.targetFilter === 'ALL_FRIENDLY_CHARACTERS' ||
        ability.targetFilter === 'ALL_ENEMY_CHARACTERS' ||
        ability.targetFilter === 'ALL_CHARACTERS' ||
        ability.targetFilter === 'ALL_WORK_STUDY';

      if (target.type === 'SUPERVISOR') {
        const sup = state.players[target.playerId];
        const curHealth = sup.playerHealth ?? sup.morale;
        sup.playerHealth = Math.max(0, curHealth - dmg);
        sup.morale = sup.playerHealth;
        events.push(`Ability [${ability.name}] dealt ${dmg} damage to Player ${target.playerId.toUpperCase()}'s Player Health (Remaining: ${sup.playerHealth}).`);
      } else if (target.type === 'BOTH_SUPERVISORS' || ability.targetFilter === 'BOTH_SUPERVISORS') {
        const p1Cur = state.players.p1.playerHealth ?? state.players.p1.morale;
        const p2Cur = state.players.p2.playerHealth ?? state.players.p2.morale;
        state.players.p1.playerHealth = Math.max(0, p1Cur - dmg);
        state.players.p1.morale = state.players.p1.playerHealth;
        state.players.p2.playerHealth = Math.max(0, p2Cur - dmg);
        state.players.p2.morale = state.players.p2.playerHealth;
        events.push(`Ability [${ability.name}] dealt ${dmg} damage to Both Supervisors (P1: ${state.players.p1.playerHealth}, P2: ${state.players.p2.playerHealth}).`);
      } else if (isAoEDamage) {
        const localExecContext: ExecutionContext = execContext || { depth: 0, budgetCount: 0 };

        // Step 1: Capture all surviving targets in deterministic APNAP order before mutating
        const affectedTargets: { slot: CharacterSlot; ownerId: PlayerId }[] = [];
        const activeOrder: PlayerId[] = state.activePlayerId === 'p1' ? ['p1', 'p2'] : ['p2', 'p1'];

        if (target.type === 'ALL_FRIENDLY' || ability.targetFilter === 'ALL_FRIENDLY_CHARACTERS') {
          for (const slot of friendly.battlefield) {
            if (slot.card.stamina > 0) affectedTargets.push({ slot, ownerId: actingPlayerId });
          }
        } else if (target.type === 'ALL_ENEMY' || ability.targetFilter === 'ALL_ENEMY_CHARACTERS') {
          for (const slot of opponent.battlefield) {
            if (slot.card.stamina > 0) affectedTargets.push({ slot, ownerId: opponentId });
          }
        } else if (target.type === 'ALL_WORK_STUDY' || ability.targetFilter === 'ALL_WORK_STUDY') {
          for (const pid of activeOrder) {
            for (const slot of state.players[pid].battlefield) {
              if (slot.card.stamina > 0 && isWorkStudyCard(slot.card)) {
                affectedTargets.push({ slot, ownerId: pid });
              }
            }
          }
        } else {
          for (const pid of activeOrder) {
            for (const slot of state.players[pid].battlefield) {
              if (slot.card.stamina > 0) affectedTargets.push({ slot, ownerId: pid });
            }
          }
        }

        // Step 2: Apply damage simultaneously to all captured targets
        const sourceSlot =
          friendly.battlefield.find(s => s.card.instanceId === sourceInstanceId) ||
          opponent.battlefield.find(s => s.card.instanceId === sourceInstanceId);

        const actuallyDamagedTargets: { slot: CharacterSlot; ownerId: PlayerId; effectiveDmg: number }[] = [];

        for (const { slot, ownerId } of affectedTargets) {
          // #4 Deadline Crunch: runtime health safety guard (e.g. if queued when healthy and resolved at <= 2 HP)
        if (ability.abilityId === 'ABILITY_DEADLINE_CRUNCH') {
          const selfDmg = ability.secondaryValue ?? 2;
          const curSelfHp = friendly.playerHealth ?? friendly.morale;
          if (curSelfHp <= selfDmg) {
            events.push(`Ability [${ability.name}] fizzled: Supervisor Health (${curSelfHp}) is too low to pay ${selfDmg} recoil.`);
            return { success: true, fizzled: true, events };
          }
        }
        let effectiveDmg = dmg;
          if (slot.card.hasFirstDamageShield && effectiveDmg > 0) {
            consumeFirstDamageShield(slot.card);
            effectiveDmg = 0;
            events.push(`Successful scan (Divine Lanyard) absorbed all incoming AoE damage to ${slot.card.cardDefId}!`);
          }
          if (effectiveDmg > 0) {
            slot.card.damageTakenThisShift = (slot.card.damageTakenThisShift || 0) + effectiveDmg;
            actuallyDamagedTargets.push({ slot, ownerId, effectiveDmg });
          }
          const curHp = slot.card.health ?? slot.card.stamina;
          slot.card.health = Math.max(0, curHp - effectiveDmg);
          slot.card.stamina = slot.card.health;
          events.push(`Ability [${ability.name}] dealt ${effectiveDmg} AoE damage to ${slot.card.cardDefId} (Remaining Health: ${slot.card.health}).`);
        }

        if (affectedTargets.length === 0) {
          events.push(`Ability [${ability.name}] AoE hit 0 characters.`);
        }

        // Step 3: Enqueue all ON_DAMAGE_TAKEN triggers without executing yet
        for (const { slot, ownerId, effectiveDmg } of actuallyDamagedTargets) {
          const attackerSlot = (sourceSlot && sourceSlot.card.instanceId !== slot.card.instanceId) ? sourceSlot : undefined;
          const enqDmg = enqueueTriggers(state, 'ON_DAMAGE_TAKEN', {
            trigger: 'ON_DAMAGE_TAKEN',
            sourceInstanceId: slot.card.instanceId,
            sourcePlayerId: ownerId,
            attackerSlot,
            damageAmount: effectiveDmg
          }, localExecContext);
          events.push(...enqDmg.events);
        }

        // Steps 4 & 5: Batch SBA sweep + enqueue ON_CLOCK_OUT behind ON_DAMAGE_TAKEN
        evaluateStateBasedActions(state, localExecContext, { queueTriggersOnly: true });

        // Step 6: Drain pendingTriggerQueue in strict FIFO order (halts if pendingDecision opens)
        drainPendingTriggerQueue(state, events, localExecContext);

        // Step 7: Final SBA / Rule 1.4 sweep only when queue drain finishes without suspending
        if (
          (state.status as string) !== 'COMPLETED' &&
          state.pendingDecision === null &&
          (!state.pendingTriggerQueue || state.pendingTriggerQueue.length === 0)
        ) {
          evaluateStateBasedActions(state, localExecContext);
        }

        state.historyLog.push(...events);
        return { success: true, events };
      } else if (target.type === 'CHARACTER' || target.type === 'SELF') {
        const targetId = target.type === 'CHARACTER' ? target.characterInstanceId : sourceInstanceId;
        const allSlots = [...friendly.battlefield, ...opponent.battlefield];
        const slot = allSlots.find(s => s.card.instanceId === targetId);
        const slotHp = slot ? (slot.card.health ?? slot.card.stamina) : 0;
        if (!slot || slotHp <= 0) {
          events.push(`Ability [${ability.name}] fizzled: target character no longer on battlefield.`);
          return { success: true, fizzled: true, events };
        }
        // #4 Deadline Crunch: runtime health safety guard (e.g. if queued when healthy and resolved at <= 2 HP)
        if (ability.abilityId === 'ABILITY_DEADLINE_CRUNCH') {
          const selfDmg = ability.secondaryValue ?? 2;
          const curSelfHp = friendly.playerHealth ?? friendly.morale;
          if (curSelfHp <= selfDmg) {
            events.push(`Ability [${ability.name}] fizzled: Supervisor Health (${curSelfHp}) is too low to pay ${selfDmg} recoil.`);
            return { success: true, fizzled: true, events };
          }
        }
        let effectiveDmg = dmg;
        if (slot.card.hasFirstDamageShield && effectiveDmg > 0) {
          consumeFirstDamageShield(slot.card);
          effectiveDmg = 0;
          events.push(`Successful scan (Divine Lanyard) absorbed all incoming damage to ${slot.card.cardDefId}!`);
        }
        if (effectiveDmg > 0) {
          slot.card.damageTakenThisShift = (slot.card.damageTakenThisShift || 0) + effectiveDmg;
        }
        slot.card.health = Math.max(0, slotHp - effectiveDmg);
        slot.card.stamina = slot.card.health;
        events.push(`Ability [${ability.name}] dealt ${effectiveDmg} damage to ${slot.card.cardDefId} (Remaining Health: ${slot.card.health}).`);

        // #4 Deadline Crunch: deal secondaryValue self-damage to friendly Supervisor after valid target hit
        if (ability.abilityId === 'ABILITY_DEADLINE_CRUNCH' && (ability.secondaryValue ?? 0) > 0) {
          const selfDmg = ability.secondaryValue!;
          const curSelfHp = friendly.playerHealth ?? friendly.morale;
          friendly.playerHealth = Math.max(0, curSelfHp - selfDmg);
          friendly.morale = friendly.playerHealth;
          events.push(`Ability [${ability.name}] dealt ${selfDmg} recoil damage to Player ${actingPlayerId.toUpperCase()}'s Player Health (Remaining: ${friendly.playerHealth}).`);
        }
        
        // Dispatch ON_DAMAGE_TAKEN whenever damage reduces stamina, INCLUDING lethal damage
        if (effectiveDmg > 0) {
          const ownerId: PlayerId = friendly.battlefield.some(s => s.card.instanceId === slot.card.instanceId) ? actingPlayerId : opponentId;
          const sourceSlot = friendly.battlefield.find(s => s.card.instanceId === sourceInstanceId) || opponent.battlefield.find(s => s.card.instanceId === sourceInstanceId);
          // Never identify the damaged character as its own attacker
          const attackerSlot = (sourceSlot && sourceSlot.card.instanceId !== slot.card.instanceId) ? sourceSlot : undefined;
          const dmgRes = dispatchTriggers(state, 'ON_DAMAGE_TAKEN', {
            trigger: 'ON_DAMAGE_TAKEN',
            sourceInstanceId: slot.card.instanceId,
            sourcePlayerId: ownerId,
            attackerSlot,
            damageAmount: effectiveDmg
          }, execContext);
          events.push(...dmgRes.events);
        }
      } else if (ability.targetFilter === 'RANDOM_ENEMY_CHARACTER') {
        const validOpponents = opponent.battlefield.filter(s => (s.card.health ?? s.card.stamina) > 0);
        if (validOpponents.length === 0) {
          const oppHp = opponent.playerHealth ?? opponent.morale;
          opponent.playerHealth = Math.max(0, oppHp - dmg);
          opponent.morale = opponent.playerHealth;
          events.push(`Ability [${ability.name}] found no enemy units; dealt ${dmg} splash damage to Player ${opponentId.toUpperCase()}'s Player Health.`);
        } else {
          // Deterministic pseudo-random selection using PRNG
          const idx = Math.floor(nextRandom(state) * validOpponents.length);
          const chosen = validOpponents[idx];
          // #4 Deadline Crunch: runtime health safety guard (e.g. if queued when healthy and resolved at <= 2 HP)
        if (ability.abilityId === 'ABILITY_DEADLINE_CRUNCH') {
          const selfDmg = ability.secondaryValue ?? 2;
          const curSelfHp = friendly.playerHealth ?? friendly.morale;
          if (curSelfHp <= selfDmg) {
            events.push(`Ability [${ability.name}] fizzled: Supervisor Health (${curSelfHp}) is too low to pay ${selfDmg} recoil.`);
            return { success: true, fizzled: true, events };
          }
        }
        let effectiveDmg = dmg;
          if (chosen.card.hasFirstDamageShield && effectiveDmg > 0) {
            consumeFirstDamageShield(chosen.card);
            effectiveDmg = 0;
            events.push(`Successful scan (Divine Lanyard) absorbed all incoming damage to ${chosen.card.cardDefId}!`);
          }
          if (effectiveDmg > 0) {
            chosen.card.damageTakenThisShift = (chosen.card.damageTakenThisShift || 0) + effectiveDmg;
          }
          const chosenHp = chosen.card.health ?? chosen.card.stamina;
          chosen.card.health = Math.max(0, chosenHp - effectiveDmg);
          chosen.card.stamina = chosen.card.health;
          events.push(`Ability [${ability.name}] struck ${chosen.card.cardDefId} for ${effectiveDmg} damage.`);
          if (effectiveDmg > 0) {
            const sourceSlot = friendly.battlefield.find(s => s.card.instanceId === sourceInstanceId) || opponent.battlefield.find(s => s.card.instanceId === sourceInstanceId);
            // Never identify the damaged character as its own attacker
            const attackerSlot = (sourceSlot && sourceSlot.card.instanceId !== chosen.card.instanceId) ? sourceSlot : undefined;
            const dmgRes = dispatchTriggers(state, 'ON_DAMAGE_TAKEN', {
              trigger: 'ON_DAMAGE_TAKEN',
              sourceInstanceId: chosen.card.instanceId,
              sourcePlayerId: opponentId,
              attackerSlot,
              damageAmount: effectiveDmg
            }, execContext);
            events.push(...dmgRes.events);
          }
        }
      }
      break;
    }

    case 'HEAL_HEALTH':
    case 'HEAL_STAMINA': {
      const heal = Math.max(0, ability.primaryValue);
      if (target.type === 'CHARACTER' || target.type === 'SELF') {
        const targetId = target.type === 'CHARACTER' ? target.characterInstanceId : sourceInstanceId;
        const slot = friendly.battlefield.find(s => s.card.instanceId === targetId);
        if (!slot) {
          events.push(`Ability [${ability.name}] fizzled: target character not found.`);
          return { success: true, fizzled: true, events };
        }

        // Option 2 (Turn-Over-Turn Character Regeneration) applies to START_OF_SHIFT character passives, NOT Incident spell casts
        const isStartOfShiftPassive =
          ability.trigger === 'START_OF_SHIFT' &&
          effectiveTriggerState?.sourceCardType !== 'INCIDENT';
        if (
          isStartOfShiftPassive &&
          (ability.abilityId === 'ABILITY_COFFEE_BREAK' || ability.name === 'Red bull' || ability.name === 'Coffee Break')
        ) {
          if ((slot.card.damageTakenLastTurn || 0) > 0) {
            events.push(`Ability [${ability.name}] skipped: ${slot.card.cardDefId} took damage last turn.`);
            return { success: true, events };
          }
        }

        const effectiveMax = slot.card.maxHealth ?? slot.card.maxStamina;
        const prev = slot.card.health ?? slot.card.stamina;
        slot.card.health = Math.min(effectiveMax, prev + heal);
        slot.card.stamina = slot.card.health;
        slot.card.maxHealth = effectiveMax;
        slot.card.maxStamina = effectiveMax;
        const restored = slot.card.health - prev;
        if (restored > 0) {
          events.push(`Ability [${ability.name}] restored ${restored} Health to ${slot.card.cardDefId} (${slot.card.health}/${effectiveMax}).`);
        }
      }
      break;
    }

    case 'HEAL_PLAYER_HEALTH':
    case 'HEAL_MORALE': {
      // Combat-driven Coffee Run heals inside completeSuspendedCombat()
      if (ability.abilityId === 'ABILITY_COFFEE_RUN') {
        events.push(`Ability [${ability.name}] combat lifesteal active.`);
        break;
      }
      const heal = Math.max(0, ability.primaryValue);
      if (target.type === 'BOTH_SUPERVISORS' || ability.targetFilter === 'BOTH_SUPERVISORS') {
        const prev1 = state.players.p1.playerHealth ?? state.players.p1.morale;
        const max1 = state.players.p1.maxPlayerHealth ?? state.players.p1.maxMorale;
        state.players.p1.playerHealth = Math.min(max1, prev1 + heal);
        state.players.p1.morale = state.players.p1.playerHealth;
        state.players.p1.maxPlayerHealth = max1;
        state.players.p1.maxMorale = max1;
        const restored1 = state.players.p1.playerHealth - prev1;

        const prev2 = state.players.p2.playerHealth ?? state.players.p2.morale;
        const max2 = state.players.p2.maxPlayerHealth ?? state.players.p2.maxMorale;
        state.players.p2.playerHealth = Math.min(max2, prev2 + heal);
        state.players.p2.morale = state.players.p2.playerHealth;
        state.players.p2.maxPlayerHealth = max2;
        state.players.p2.maxMorale = max2;
        const restored2 = state.players.p2.playerHealth - prev2;

        events.push(`Ability [${ability.name}] restored Player Health to Both Supervisors (P1: +${restored1} to ${state.players.p1.playerHealth}/${max1}, P2: +${restored2} to ${state.players.p2.playerHealth}/${max2}).`);
      } else if (target.type === 'SUPERVISOR') {
        const targetPlayer = state.players[target.playerId];
        const prev = targetPlayer.playerHealth ?? targetPlayer.morale;
        const maxH = targetPlayer.maxPlayerHealth ?? targetPlayer.maxMorale;
        targetPlayer.playerHealth = Math.min(maxH, prev + heal);
        targetPlayer.morale = targetPlayer.playerHealth;
        targetPlayer.maxPlayerHealth = maxH;
        targetPlayer.maxMorale = maxH;
        const restored = targetPlayer.playerHealth - prev;
        events.push(`Ability [${ability.name}] restored ${restored} Player Health to Player ${target.playerId.toUpperCase()} (${targetPlayer.playerHealth}/${maxH}).`);
      } else {
        const prev = friendly.playerHealth ?? friendly.morale;
        const maxH = friendly.maxPlayerHealth ?? friendly.maxMorale;
        friendly.playerHealth = Math.min(maxH, prev + heal);
        friendly.morale = friendly.playerHealth;
        friendly.maxPlayerHealth = maxH;
        friendly.maxMorale = maxH;
        const restored = friendly.playerHealth - prev;
        events.push(`Ability [${ability.name}] restored ${restored} Player Health to Player ${actingPlayerId.toUpperCase()} (${friendly.playerHealth}/${maxH}).`);
      }
      break;
    }

    case 'BUFF_STAT': {
      // Combat-driven Double-Booked Rush resolves overflow damage inside completeSuspendedCombat()
      if (ability.abilityId === 'ABILITY_DOUBLE_BOOKED_RUSH') {
        break;
      }
      const effBuff = ability.primaryValue;
      const staBuff = ability.secondaryValue || 0;
      const isTemporary = ability.duration === 'UNTIL_END_OF_TURN' ||
        (ability.duration === undefined && ability.customDescription.toLowerCase().includes('this turn'));
      const isUntilNextTurnStart = ability.duration === 'UNTIL_NEXT_TURN_START';

      const applyBuffToSlot = (slot: CharacterSlot) => {
        if (effBuff > 0) {
          slot.card.efficiency = Math.max(0, slot.card.efficiency + effBuff);
          slot.card.attack = slot.card.efficiency;
          if (isUntilNextTurnStart) {
            slot.card.temporaryBuffDuration = 'UNTIL_NEXT_TURN_START';
            slot.card.temporaryBuffExpiresTurn = state.currentTurn + 1;
            slot.card.temporaryBuffExpiresAtShiftStartOf = actingPlayerId;
            slot.card.temporaryBuffAttack = (slot.card.temporaryBuffAttack || 0) + effBuff;
          } else if (isTemporary) {
            slot.card.temporaryEfficiencyBuffer = (slot.card.temporaryEfficiencyBuffer || 0) + effBuff;
            slot.card.temporaryAttackBuffer = slot.card.temporaryEfficiencyBuffer;
          } else {
            slot.card.permanentPromotionEfficiency = (slot.card.permanentPromotionEfficiency || 0) + effBuff;
            slot.card.permanentPromotionAttack = slot.card.permanentPromotionEfficiency;
          }
        }
        if (staBuff > 0) {
          slot.card.stamina += staBuff;
          slot.card.maxStamina += staBuff;
          slot.card.health = slot.card.stamina;
          slot.card.maxHealth = slot.card.maxStamina;
          if (isUntilNextTurnStart) {
            slot.card.temporaryBuffDuration = 'UNTIL_NEXT_TURN_START';
            slot.card.temporaryBuffExpiresTurn = state.currentTurn + 1;
            slot.card.temporaryBuffExpiresAtShiftStartOf = actingPlayerId;
            slot.card.temporaryBuffHealth = (slot.card.temporaryBuffHealth || 0) + staBuff;
          } else if (isTemporary) {
            slot.card.temporaryStaminaBuffer = (slot.card.temporaryStaminaBuffer || 0) + staBuff;
            slot.card.temporaryHealthBuffer = slot.card.temporaryStaminaBuffer;
          } else {
            slot.card.permanentPromotionStamina = (slot.card.permanentPromotionStamina || 0) + staBuff;
            slot.card.permanentPromotionHealth = slot.card.permanentPromotionStamina;
          }
        }

        // Griffin Divine Lanyard / Successful scan special handling (idempotent across attachment + ON_DEPLOY)
        if (ability.abilityId === 'ABILITY_DIVINE_LANYARD' || ability.name === 'Successful scan' || ability.name === 'Divine Lanyard') {
          const shieldSource =
            !sourceInstanceId || sourceInstanceId === slot.card.instanceId
              ? 'SELF'
              : sourceInstanceId;
          if (!slot.card.hasFirstDamageShield || slot.card.firstDamageShieldGrantedBy !== shieldSource) {
            grantFirstDamageShield(slot.card, shieldSource);
            events.push(`Ability [${ability.name}] granted first-damage shield to ${slot.card.cardDefId}.`);
          }
        }
      };

      if (ability.targetFilter === 'ALL_FRIENDLY_CHARACTERS' || target.type === 'ALL_FRIENDLY') {
        if (ability.abilityId === 'ABILITY_WORK_BFF' || ability.name === 'WORK BFF') {
          const sourceRes = resolveAbilitySource(state, sourceInstanceId);
          if (sourceRes.status === 'RESOLVED') {
            if (sourceRes.card.hasBeenPlayedBefore) {
              events.push(`Ability [${ability.name}] bypassed: card was already played previously.`);
              return { success: true, events };
            }
            sourceRes.card.hasBeenPlayedBefore = true;
          }
        }
        for (const slot of friendly.battlefield) {
          applyBuffToSlot(slot);
        }
        events.push(`Ability [${ability.name}] buffed all friendly characters (+${effBuff} Attack / +${staBuff} Health${isUntilNextTurnStart ? ' until next turn' : isTemporary ? ' this turn' : ' permanent'}).`);
      } else if (ability.targetFilter === 'ANOTHER_RANDOM_FRIENDLY_CHARACTER') {
        const eligible = friendly.battlefield.filter(s => s.card.instanceId !== sourceInstanceId && (s.card.health ?? s.card.stamina) > 0);
        if (eligible.length > 0) {
          const idx = Math.floor(nextRandom(state) * eligible.length);
          const slot = eligible[idx];
          applyBuffToSlot(slot);
          events.push(`Ability [${ability.name}] buffed teammate ${slot.card.cardDefId} (+${effBuff} Attack / +${staBuff} Health).`);
        } else {
          events.push(`Ability [${ability.name}] had no other friendly characters to buff.`);
        }
      } else if (ability.targetFilter === 'RANDOM_FRIENDLY_WORK_STUDY') {
        const eligible = friendly.battlefield.filter(s => (s.card.health ?? s.card.stamina) > 0 && isWorkStudyCard(s.card));
        if (eligible.length > 0) {
          const idx = Math.floor(nextRandom(state) * eligible.length);
          const slot = eligible[idx];
          applyBuffToSlot(slot);
          events.push(`Ability [${ability.name}] buffed ${slot.card.cardDefId} (+${effBuff} Attack / +${staBuff} Health).`);
        } else {
          events.push(`Ability [${ability.name}] had no friendly Work Study characters to buff.`);
        }
      } else if (ability.targetFilter === 'RANDOM_FRIENDLY_CHARACTER') {
        const eligible = friendly.battlefield.filter(s => (s.card.health ?? s.card.stamina) > 0);
        if (eligible.length > 0) {
          const idx = Math.floor(nextRandom(state) * eligible.length);
          const slot = eligible[idx];
          applyBuffToSlot(slot);
          events.push(`Ability [${ability.name}] buffed ${slot.card.cardDefId} (+${effBuff} Attack / +${staBuff} Health${isUntilNextTurnStart ? ' until next turn' : isTemporary ? ' this turn' : ' permanent'}).`);
        } else {
          events.push(`Ability [${ability.name}] had no friendly characters to buff.`);
        }
      } else if (target.type === 'CHARACTER') {
        const slot = friendly.battlefield.find(s => s.card.instanceId === target.characterInstanceId);
        if (slot) {
          applyBuffToSlot(slot);
          events.push(`Ability [${ability.name}] buffed ${slot.card.cardDefId} (+${effBuff} Attack / +${staBuff} Health${isUntilNextTurnStart ? ' until next turn' : isTemporary ? ' this turn' : ' permanent'}).`);
        } else {
          events.push(`Ability [${ability.name}] fizzled: target character no longer on battlefield.`);
        }
      }
      break;
    }

    case 'DRAW_CARDS': {
      // #11 Overtime Draw: pay secondaryValue Supervisor Player Health before drawing (fizzle safely if <= cost)
      if (ability.abilityId === 'ABILITY_OVERTIME_DRAW') {
        const selfCost = ability.secondaryValue ?? 2;
        const curSelfHp = friendly.playerHealth ?? friendly.morale;
        if (curSelfHp <= selfCost) {
          events.push(`Ability [${ability.name}] fizzled: Supervisor Health (${curSelfHp}) is too low to pay ${selfCost} Health.`);
          return { success: true, fizzled: true, events };
        }
        friendly.playerHealth = Math.max(0, curSelfHp - selfCost);
        friendly.morale = friendly.playerHealth;
        events.push(`Ability [${ability.name}] cost Player ${actingPlayerId.toUpperCase()} ${selfCost} Player Health (Remaining: ${friendly.playerHealth}).`);
      }
      const count = Math.max(0, ability.primaryValue);
      for (let i = 0; i < count; i++) {
        if (friendly.deck.length === 0) {
          friendly.fatigueCount += 1;
          const prevHp = friendly.playerHealth ?? friendly.morale;
          const nextHp = prevHp - friendly.fatigueCount;
          friendly.playerHealth = nextHp;
          friendly.morale = nextHp;
          events.push(`Fatigue Burnout! Deck empty. Player ${actingPlayerId.toUpperCase()} took ${friendly.fatigueCount} fatigue damage.`);
        } else {
          const drawn = friendly.deck.shift()!;
          if (friendly.hand.length < 8) {
            drawn.currentZone = 'HAND';
            friendly.hand.push(drawn);
            events.push(`Player ${actingPlayerId.toUpperCase()} drew ${drawn.cardDefId} via [${ability.name}].`);
          } else {
            drawn.currentZone = 'BREAKROOM';
            friendly.breakroom.push(drawn);
            events.push(`Hand full (8 cards). Card ${drawn.cardDefId} burned to Breakroom via [${ability.name}].`);
          }
        }
      }
      break;
    }

    case 'MODIFY_SHIFT': {
      // Passive Policy/Character deploy tax (Strict Audit Checklist & Asset Tag Interrogation)
      // is enforced by calculateDeployTax(). Their ON_DEPLOY triggers must never grant temporary Shift to the owner.
      if (
        ability.abilityId === 'ABILITY_STRICT_AUDIT' ||
        ability.name === 'Strict Audit Checklist' ||
        ability.abilityId === 'ABILITY_ASSET_TAG_INTERROGATION' ||
        ability.name === 'Asset Tag Interrogation'
      ) {
        events.push(`Ability [${ability.name}] passive deployment tax active via calculateDeployTax().`);
        break;
      }
      const amount = ability.primaryValue;
      if (amount > 0) {
        friendly.temporaryShift += amount;
        friendly.currentShift += amount;
        events.push(`Ability [${ability.name}] granted +${amount} temporary Shift Hour(s).`);
      } else if (amount < 0) {
        friendly.currentShift = Math.max(0, friendly.currentShift + amount);
        events.push(`Ability [${ability.name}] reduced current Shift by ${Math.abs(amount)}.`);
      }
      break;
    }

    case 'DISRUPT_QUEUE': {
      if (ability.name === 'Executive Exemption' || ability.abilityId === 'ABILITY_EXECUTIVE_EXEMPTION') {
        if (friendly.queue.length > 0) {
          const frontTicket = friendly.queue[0];
          frontTicket.remainingTurns = 0;
          events.push(`Ability [${ability.name}] bypassed wait turns for front ticket ${frontTicket.id} (${frontTicket.cardName || frontTicket.cardId}).`);
          evaluateStateBasedActions(state, execContext);
          state.historyLog.push(...events);
          return {
            success: true,
            events,
            pendingQueueResolutionScope: 'ACTIVE_ONLY'
          };
        } else {
          events.push(`Ability [${ability.name}] resolved with no tickets in friendly Booking Queue.`);
        }
        break;
      }
      const delta = ability.primaryValue; // e.g. -1 (fast track) or +1 (delay)
      if (target.type === 'ALL_QUEUE' || ability.targetFilter === 'ALL_FRIENDLY_QUEUE') {
        for (const ticket of friendly.queue) {
          ticket.remainingTurns = Math.max(0, ticket.remainingTurns + delta);
        }
        events.push(`Ability [${ability.name}] modified all friendly queue tickets by ${delta > 0 ? `+${delta}` : delta} turn(s).`);
      } else if (target.type === 'QUEUE_TICKET') {
        const ticket = opponent.queue.find(t => t.id === target.ticketId);
        if (ticket) {
          ticket.remainingTurns = Math.max(0, ticket.remainingTurns + delta);
          events.push(`Ability [${ability.name}] modified ticket ${ticket.id} (${ticket.cardName}) by ${delta > 0 ? `+${delta}` : delta} turn(s).`);
        } else {
          events.push(`Ability [${ability.name}] fizzled: queue ticket not found.`);
          return { success: true, fizzled: true, events };
        }
      }
      break;
    }

    case 'SILENCE_CHARACTER': {
      if (target.type === 'CHARACTER') {
        const allSlots = [...friendly.battlefield, ...opponent.battlefield];
        const slot = allSlots.find(s => s.card.instanceId === target.characterInstanceId);
        if (!slot || slot.card.stamina <= 0) {
          events.push(`Ability [${ability.name}] fizzled: target character no longer on battlefield.`);
          return { success: true, fizzled: true, events };
        }
        slot.card.abilities = [];
        slot.card.hasOnDeployAbility = false;
        slot.card.isFrontDeskGuard = false;
        slot.card.isRush = false;
        slot.card.isFirstResponder = false;
        slot.card.isInfiltration = false;
        slot.card.isSilenced = true;
        slot.card.temporaryEfficiencyBuffer = 0;
        slot.card.temporaryAttackBuffer = 0;
        slot.card.temporaryStaminaBuffer = 0;
        slot.card.temporaryHealthBuffer = 0;
        slot.card.temporaryBuffAttack = 0;
        slot.card.temporaryBuffHealth = 0;
        slot.card.temporaryBuffDuration = undefined;
        slot.card.temporaryBuffExpiresTurn = undefined;
        slot.card.temporaryBuffExpiresAtShiftStartOf = undefined;

        const shouldExhaust = ability.abilityId === 'ABILITY_FADER_CORRODER' ||
                              ability.name === 'Fader Corroder' ||
                              ability.secondaryValue === 1;
        if (shouldExhaust) {
          slot.canAttack = false;
        }

        // Recompute stats: suppresses equipment and temporary buffers, retains permanent promotions
        recalculateCharacterStats(slot.card);
        const curAtk = slot.card.attack ?? slot.card.efficiency;
        const curHp = slot.card.health ?? slot.card.stamina;
        const maxHp = slot.card.maxHealth ?? slot.card.maxStamina;
        events.push(`Ability [${ability.name}] silenced ${slot.card.cardDefId} (Keywords and abilities stripped, temporary buffers cleared, stats updated: Attack ${curAtk}, Health ${curHp}/${maxHp}).${shouldExhaust ? ' Target character exhausted.' : ''}`);
      }
      break;
    }

    case 'DESTROY_EQUIPMENT': {
      if (target.type === 'EQUIPMENT') {
        const hostSlot = opponent.battlefield.find(s => s.card.instanceId === target.hostInstanceId);
        if (hostSlot && Array.isArray(hostSlot.card.attachments)) {
          const eqIdx = hostSlot.card.attachments.findIndex(e => e.instanceId === target.equipmentInstanceId);
          if (eqIdx >= 0) {
            const hostWasSilenced = hostSlot.card.isSilenced === true;
            const [destroyedEq] = hostSlot.card.attachments.splice(eqIdx, 1);
            if (destroyedEq.originalOwnerId) {
              destroyedEq.ownerId = destroyedEq.originalOwnerId;
              destroyedEq.originalOwnerId = undefined;
            }
            destroyedEq.currentZone = 'BREAKROOM';
            const eqOwner = state.players[destroyedEq.ownerId];
            if (eqOwner && !eqOwner.breakroom.some(c => c.instanceId === destroyedEq.instanceId)) {
              eqOwner.breakroom.push(destroyedEq);
            }
            recalculateCharacterStats(hostSlot.card);
            recalculateKeywords(hostSlot.card);
            events.push(`Ability [${ability.name}] destroyed ${destroyedEq.cardDefId} attached to ${hostSlot.card.cardDefId}.`);
            if (!destroyedEq.hasTriggeredClockOut && destroyedEq.abilities?.some(a => a.trigger === 'ON_CLOCK_OUT')) {
              const departingEqSnapshot: CardInstance = JSON.parse(JSON.stringify(destroyedEq));
              departingEqSnapshot.departingHostWasSilenced = hostWasSilenced;
              destroyedEq.hasTriggeredClockOut = true;
              const clockOutRes = dispatchTriggers(state, 'ON_CLOCK_OUT', {
                trigger: 'ON_CLOCK_OUT',
                sourceInstanceId: destroyedEq.instanceId,
                sourcePlayerId: destroyedEq.ownerId,
                departingCard: departingEqSnapshot,
                sourceCardType: 'EQUIPMENT',
                hostInstanceId: hostSlot.card.instanceId
              }, execContext);
              events.push(...clockOutRes.events);
            }
          } else {
            events.push(`Ability [${ability.name}] fizzled: Equipment target is no longer attached.`);
            return { success: true, fizzled: true, events };
          }
        } else {
          events.push(`Ability [${ability.name}] fizzled: Host character is no longer on the battlefield.`);
          return { success: true, fizzled: true, events };
        }
      }
      break;
    }

    case 'RETURN_TO_HAND': {
      if (target.type === 'CHARACTER') {
        const allPlayers = [friendly, opponent];
        for (const player of allPlayers) {
          const idx = player.battlefield.findIndex(s => s.card.instanceId === target.characterInstanceId);
          if (idx >= 0) {
            const slot = player.battlefield.splice(idx, 1)[0];
            const card = slot.card;

            // Clean up attached equipment before returning to hand
            cleanupCharacterAttachments(state, card);

            // Temporary tokens are permanently exiled when bounced (never enter hand or Breakroom)
            if (card.isToken) {
              card.currentZone = 'BREAKROOM';
              events.push(`Ability [${ability.name}] exiled temporary token ${card.cardDefId} (tokens cannot return to hand).`);
              break;
            }

            // Restore card-template statistics completely
            if (card.baseTemplate) {
              card.efficiency = card.baseTemplate.efficiency;
              card.attack = card.baseTemplate.efficiency;
              card.stamina = card.baseTemplate.stamina;
              card.health = card.baseTemplate.stamina;
              card.maxStamina = card.baseTemplate.stamina;
              card.maxHealth = card.baseTemplate.stamina;
              card.baseCost = card.baseTemplate.baseCost;
              card.currentCost = card.baseTemplate.baseCost;
              card.abilities = card.baseTemplate.abilities ? JSON.parse(JSON.stringify(card.baseTemplate.abilities)) : [];
              card.isFrontDeskGuard = Boolean(card.baseTemplate.isFrontDeskGuard);
              card.isRush = Boolean(card.baseTemplate.isRush);
              card.isFirstResponder = Boolean(card.baseTemplate.isFirstResponder);
              card.isInfiltration = Boolean(card.baseTemplate.isInfiltration);
              card.hasOnDeployAbility = Boolean(card.baseTemplate.hasOnDeployAbility);
            } else {
              card.stamina = card.maxStamina;
              card.health = card.maxHealth ?? card.maxStamina;
            }
            card.temporaryStaminaBuffer = 0;
            card.temporaryHealthBuffer = 0;
            card.temporaryEfficiencyBuffer = 0;
            card.temporaryAttackBuffer = 0;
            card.temporaryBuffAttack = 0;
            card.temporaryBuffHealth = 0;
            card.temporaryBuffDuration = undefined;
            card.temporaryBuffExpiresTurn = undefined;
            card.temporaryBuffExpiresAtShiftStartOf = undefined;
            card.permanentPromotionEfficiency = 0;
            card.permanentPromotionAttack = 0;
            card.permanentPromotionStamina = 0;
            card.permanentPromotionHealth = 0;
            card.permanentPromotionInfluence = 0;
            card.damageTakenLastTurn = 0;
            card.hasFirstDamageShield = false;
            card.firstDamageShieldGrantedBy = undefined;
            card.isSilenced = false;
            card.hasTriggeredClockOut = false;
            card.activeKeywords = [];
            recalculateKeywords(card);

            // Return to owner's hand (or Breakroom if full: max 8 cards)
            const targetOwner = state.players[card.ownerId];
            if (targetOwner.hand.length < 8) {
              card.currentZone = 'HAND';
              targetOwner.hand.push(card);
              events.push(`Ability [${ability.name}] returned ${card.cardDefId} to Player ${targetOwner.id.toUpperCase()}'s hand.`);
            } else {
              card.currentZone = 'BREAKROOM';
              targetOwner.breakroom.push(card);
              events.push(`Hand full (8 cards). Returned card ${card.cardDefId} burned to Breakroom.`);
            }
            // Note: RETURN_TO_HAND is an administrative recall and does NOT trigger ON_CLOCK_OUT
            break;
          }
        }
      }
      break;
    }

    case 'DESTROY_CHARACTER': {
      if (target.type === 'CHARACTER') {
        const allPlayers = [friendly, opponent];
        for (const player of allPlayers) {
          const idx = player.battlefield.findIndex(s => s.card.instanceId === target.characterInstanceId);
          if (idx >= 0) {
            const slot = player.battlefield.splice(idx, 1)[0];
            const departingCard = slot.card;
            const detached = cleanupCharacterAttachments(state, departingCard);
            const targetOwner = state.players[departingCard.ownerId] || player;
            departingCard.currentZone = 'BREAKROOM';
            if (departingCard.isToken) {
              events.push(`Ability [${ability.name}] destroyed temporary token ${departingCard.cardDefId}; token vanished/exiled.`);
            } else {
              targetOwner.breakroom.push(departingCard);
              events.push(`Ability [${ability.name}] retired ${departingCard.cardDefId} directly to Breakroom.`);
            }

            // Departure event: Trigger ON_CLOCK_OUT if not already triggered
            if (!departingCard.hasTriggeredClockOut) {
              const departingHostSnapshot: CardInstance = JSON.parse(JSON.stringify(departingCard));
              departingCard.hasTriggeredClockOut = true;
              const clockOutRes = dispatchTriggers(state, 'ON_CLOCK_OUT', {
                trigger: 'ON_CLOCK_OUT',
                sourceInstanceId: departingCard.instanceId,
                sourcePlayerId: targetOwner.id,
                departingCard: departingHostSnapshot
              }, execContext);
              events.push(...clockOutRes.events);
            }

            // Departure event: Trigger ON_CLOCK_OUT for any departing attached Equipment
            for (const eq of detached) {
              if (!eq.hasTriggeredClockOut && eq.abilities && eq.abilities.some(a => a.trigger === 'ON_CLOCK_OUT')) {
                const departingEqSnapshot: CardInstance = JSON.parse(JSON.stringify(eq));
                eq.hasTriggeredClockOut = true;
                const eqClockOutRes = dispatchTriggers(state, 'ON_CLOCK_OUT', {
                  trigger: 'ON_CLOCK_OUT',
                  sourceInstanceId: eq.instanceId,
                  sourcePlayerId: eq.ownerId,
                  departingCard: departingEqSnapshot,
                  sourceCardType: 'EQUIPMENT',
                  hostInstanceId: departingCard.instanceId
                }, execContext);
                events.push(...eqClockOutRes.events);
              }
            }
            break;
          }
        }
      }
      break;
    }

    case 'EXHAUST_CHARACTER': {
      if (target.type === 'CHARACTER' || target.type === 'SELF') {
        const targetId = target.type === 'CHARACTER' ? target.characterInstanceId : sourceInstanceId;
        const allSlots = [...friendly.battlefield, ...opponent.battlefield];
        const slot = allSlots.find(s => s.card.instanceId === targetId);
        if (!slot || slot.card.stamina <= 0) {
          events.push(`Ability [${ability.name}] fizzled: target character no longer on battlefield.`);
          return { success: true, fizzled: true, events };
        }
        slot.canAttack = false;
        events.push(`Ability [${ability.name}] exhausted ${slot.card.cardDefId}.`);
      } else if (target.type === 'ALL_ENEMY') {
        for (const slot of opponent.battlefield) {
          if (slot.card.stamina > 0) slot.canAttack = false;
        }
        events.push(`Ability [${ability.name}] exhausted all opposing characters.`);
      } else if (target.type === 'ALL_FRIENDLY') {
        for (const slot of friendly.battlefield) {
          if (slot.card.stamina > 0) slot.canAttack = false;
        }
        events.push(`Ability [${ability.name}] exhausted all friendly characters.`);
      } else if (target.type === 'ALL_CHARACTERS') {
        for (const slot of [...friendly.battlefield, ...opponent.battlefield]) {
          if (slot.card.stamina > 0) slot.canAttack = false;
        }
        events.push(`Ability [${ability.name}] exhausted all characters on the battlefield.`);
      }
      break;
    }

    case 'CANCEL_QUEUE_TICKET': {
      if (target.type !== 'QUEUE_TICKET') {
        events.push(`Ability [${ability.name}] fizzled: invalid queue ticket target.`);
        return { success: true, fizzled: true, events };
      }
      const targetPlayer = state.players[target.ownerId || opponentId];
      const idx = targetPlayer ? targetPlayer.queue.findIndex(t => t.id === target.ticketId) : -1;
      if (!targetPlayer || idx === -1) {
        events.push(`Ability [${ability.name}] fizzled: queue ticket ${target.ticketId} not found.`);
        return { success: true, fizzled: true, events };
      }
      const [cancelled] = targetPlayer.queue.splice(idx, 1);
      let archivedCard = cancelled.cardInstance;
      if (!archivedCard) {
        const def = lookupCardDefinition(cancelled.cardId, state);
        if (def) {
          archivedCard = instantiateCard(def, targetPlayer.id, 'BREAKROOM');
        } else {
          state.instanceCounter = (state.instanceCounter || 0) + 1;
          archivedCard = {
            instanceId: `inst_${targetPlayer.id}_${cancelled.cardId}_${state.instanceCounter}`,
            cardDefId: cancelled.cardId,
            ownerId: targetPlayer.id,
            currentZone: 'BREAKROOM',
            baseCost: cancelled.baseCost,
            currentCost: cancelled.baseCost,
            canQueueDiscount: true,
            isReroutedFromQueue: false,
            efficiency: cancelled.baseTemplate?.efficiency ?? cancelled.efficiency ?? 0,
            stamina: cancelled.baseTemplate?.stamina ?? cancelled.stamina ?? 0,
            maxStamina: cancelled.baseTemplate?.stamina ?? cancelled.maxStamina ?? 0,
            temporaryStaminaBuffer: 0,
            hasOnDeployAbility: Boolean(cancelled.hasOnDeployAbility),
            isFrontDeskGuard: Boolean(cancelled.baseTemplate?.isFrontDeskGuard),
            isRush: Boolean(cancelled.baseTemplate?.isRush),
            isFirstResponder: Boolean(cancelled.baseTemplate?.isFirstResponder),
            isInfiltration: Boolean(cancelled.baseTemplate?.isInfiltration),
            abilities: cancelled.abilities ? JSON.parse(JSON.stringify(cancelled.abilities)) : [],
            baseTemplate: cancelled.baseTemplate ? JSON.parse(JSON.stringify(cancelled.baseTemplate)) : undefined,
            cardType: cancelled.cardType
          };
        }
      }
      archivedCard.currentZone = 'BREAKROOM';
      if (!targetPlayer.breakroom.some(c => c.instanceId === archivedCard!.instanceId)) {
        targetPlayer.breakroom.push(archivedCard);
      }
      events.push(`Ability [${ability.name}] cancelled ticket ${cancelled.id} (${cancelled.cardName}) to Player ${targetPlayer.id.toUpperCase()}'s Breakroom.`);
      break;
    }

    case 'ADVANCE_ALL_QUEUES': {
      const step = Math.max(1, ability.primaryValue || 1);
      let advancedCount = 0;
      for (const pid of ['p1', 'p2'] as PlayerId[]) {
        for (const ticket of state.players[pid].queue) {
          ticket.remainingTurns = Math.max(0, ticket.remainingTurns - step);
          advancedCount += 1;
        }
      }
      const hasReadyTickets =
        state.players.p1.queue.some(t => t.remainingTurns === 0) ||
        state.players.p2.queue.some(t => t.remainingTurns === 0);

      events.push(`Ability [${ability.name}] advanced ${advancedCount} queued ticket(s) across both Booking Queues by ${step} turn(s).`);
      evaluateStateBasedActions(state, execContext);
      state.historyLog.push(...events);
      return {
        success: true,
        events,
        pendingQueueResolutionScope: hasReadyTickets ? 'BOTH_APNAP' : undefined
      };
    }

    case 'SUMMON_TOKEN': {
      // #7 Stand-In Crew: Summon a 1/1 TEMP INTERN (Work Study) token with random eligible Work Study artwork
      if (friendly.battlefield.length >= MAX_BATTLEFIELD_CAPACITY) {
        events.push(`Ability [${ability.name}] fizzled: battlefield at maximum capacity (${MAX_BATTLEFIELD_CAPACITY}).`);
        return { success: true, fizzled: true, events };
      }
      if (!state.cardRegistry) state.cardRegistry = {};
      if (!state.cardRegistry[TOKEN_TEMP_INTERN_DEFINITION.id]) {
        state.cardRegistry[TOKEN_TEMP_INTERN_DEFINITION.id] = { ...TOKEN_TEMP_INTERN_DEFINITION };
      }

      // Select artwork source deterministically from eligible Work Study pool (avoiding immediate repeat when pool > 1)
      let artworkPool: string[] = Array.isArray(state.tempInternArtworkPool)
        ? state.tempInternArtworkPool.filter((id) => typeof id === 'string' && id.trim().length > 0 && id !== TOKEN_TEMP_INTERN_DEFINITION.id)
        : [];
      if (artworkPool.length === 0 && state.cardRegistry) {
        artworkPool = Object.values(state.cardRegistry)
          .filter((def) => def && def.id !== TOKEN_TEMP_INTERN_DEFINITION.id && isWorkStudyCard(def))
          .map((def) => def.id);
      }
      let chosenArtworkSourceId: string | undefined = undefined;
      if (artworkPool.length > 0) {
        const nonRepeatCandidates =
          artworkPool.length > 1 && state.lastTempInternArtworkSourceId
            ? artworkPool.filter((id) => id !== state.lastTempInternArtworkSourceId)
            : artworkPool;
        const poolToPick = nonRepeatCandidates.length > 0 ? nonRepeatCandidates : artworkPool;
        const pickIdx = Math.floor(nextRandom(state) * poolToPick.length);
        chosenArtworkSourceId = poolToPick[pickIdx];
        state.lastTempInternArtworkSourceId = chosenArtworkSourceId;
      }

      const tokenInstance = instantiateCard(
        TOKEN_TEMP_INTERN_DEFINITION,
        actingPlayerId,
        'BATTLEFIELD'
      );
      tokenInstance.instanceId = `token_intern_${actingPlayerId}_t${state.currentTurn}_${Math.floor(nextRandom(state) * 1000000)}`;
      tokenInstance.isToken = true;
      tokenInstance.tokenArtworkSourceId = chosenArtworkSourceId;
      tokenInstance.currentZone = 'BATTLEFIELD';
      // Explicitly strip any inherited abilities, keywords, or non-1/1 stats
      tokenInstance.attack = 1;
      tokenInstance.efficiency = 1;
      tokenInstance.health = 1;
      tokenInstance.maxHealth = 1;
      tokenInstance.stamina = 1;
      tokenInstance.maxStamina = 1;
      tokenInstance.abilities = [];
      tokenInstance.activeKeywords = [];
      tokenInstance.isFrontDeskGuard = false;
      tokenInstance.isRush = false;
      tokenInstance.isFirstResponder = false;
      tokenInstance.isInfiltration = false;
      tokenInstance.hasOnDeployAbility = false;

      const usedSlotIndices = new Set(
        friendly.battlefield.map(s => {
          const m = /^slot_(\d+)$/.exec(s.slotId);
          return m ? Number(m[1]) : -1;
        })
      );
      let nextSlotIdx = 0;
      while (usedSlotIndices.has(nextSlotIdx) && nextSlotIdx < MAX_BATTLEFIELD_CAPACITY) {
        nextSlotIdx += 1;
      }
      friendly.battlefield.push({
        slotId: `slot_${nextSlotIdx}`,
        card: tokenInstance,
        canAttack: false,
        enteredTurn: state.currentTurn,
        hasAttackedThisTurn: false,
      });
      events.push(`Ability [${ability.name}] summoned a 1/1 TEMP INTERN (Work Study) token into slot_${nextSlotIdx}${chosenArtworkSourceId ? ` (art: ${chosenArtworkSourceId})` : ''}.`);
      break;
    }

    case 'SCRY_DRAW': {
      // #10 Check the Schedule: Look at top 2 cards of deck; pick 1 to hand, other to bottom
      if (friendly.deck.length === 0) {
        events.push(`Ability [${ability.name}] fizzled: deck is empty.`);
        return { success: true, fizzled: true, events };
      }
      if (friendly.deck.length === 1) {
        const onlyCard = friendly.deck.shift()!;
        if (friendly.hand.length < 8) {
          onlyCard.currentZone = 'HAND';
          friendly.hand.push(onlyCard);
          events.push(`Ability [${ability.name}] added the last card (${onlyCard.cardDefId}) from deck to hand.`);
        } else {
          onlyCard.currentZone = 'BREAKROOM';
          friendly.breakroom.push(onlyCard);
          events.push(`Ability [${ability.name}] drew ${onlyCard.cardDefId} but hand was full (8); sent to Breakroom.`);
        }
        break;
      }
      const lookCount = Math.min(Math.max(2, ability.primaryValue || 2), friendly.deck.length);
      const candidates = friendly.deck.splice(0, lookCount);
      state.pendingDecision = {
        type: 'DECK_CARD_SELECTION',
        playerId: actingPlayerId,
        sourceInstanceId,
        sourceCardName: ability.name,
        abilityId: ability.abilityId,
        candidateCards: candidates,
      };
      events.push(`Ability [${ability.name}] revealed top ${candidates.length} cards of Player ${actingPlayerId.toUpperCase()}'s deck for selection.`);
      break;
    }

    case 'STEAL_EQUIPMENT': {
      // #15 Gear Requisition: Detach opposing Equipment and prompt to attach to a chosen friendly character
      if (target.type !== 'EQUIPMENT') {
        events.push(`Ability [${ability.name}] fizzled: invalid equipment target.`);
        return { success: true, fizzled: true, events };
      }
      const eligibleHosts = friendly.battlefield.filter(
        s => s.card.stamina > 0 && (s.card.attachments?.length || 0) < 2
      );
      if (eligibleHosts.length === 0) {
        events.push(`Ability [${ability.name}] fizzled: no eligible friendly character host available.`);
        return { success: true, fizzled: true, events };
      }
      const enemyHostSlot = opponent.battlefield.find(s => s.card.instanceId === target.hostInstanceId);
      if (!enemyHostSlot || !Array.isArray(enemyHostSlot.card.attachments)) {
        events.push(`Ability [${ability.name}] fizzled: opposing host is no longer on the battlefield.`);
        return { success: true, fizzled: true, events };
      }
      const eqIdx = enemyHostSlot.card.attachments.findIndex(e => e.instanceId === target.equipmentInstanceId);
      if (eqIdx < 0) {
        events.push(`Ability [${ability.name}] fizzled: opposing equipment is no longer attached.`);
        return { success: true, fizzled: true, events };
      }
      const [stolenEq] = enemyHostSlot.card.attachments.splice(eqIdx, 1);
      const isLanyardGear =
        stolenEq.abilities?.some(a => a.abilityId === 'ABILITY_DIVINE_LANYARD') ||
        stolenEq.cardDefId === 'c_griffin' ||
        stolenEq.cardDefId === 'divine_lanyard' ||
        stolenEq.cardDefId === 'hockeycard_GRIFF';
      const grantedCurrentHostShield =
        enemyHostSlot.card.hasFirstDamageShield === true &&
        enemyHostSlot.card.firstDamageShieldGrantedBy === stolenEq.instanceId;
      if (grantedCurrentHostShield) {
        enemyHostSlot.card.hasFirstDamageShield = false;
        enemyHostSlot.card.firstDamageShieldGrantedBy = undefined;
      } else if (
        isLanyardGear &&
        stolenEq.shieldConsumed === undefined &&
        enemyHostSlot.card.firstDamageShieldGrantedBy === 'CONSUMED' &&
        !enemyHostSlot.card.hasFirstDamageShield
      ) {
        // Fallback when shield was consumed before shieldConsumed was stamped directly on stolenEq
        stolenEq.shieldConsumed = true;
      }
      const hadUnconsumedShield =
        isLanyardGear &&
        stolenEq.shieldConsumed !== true &&
        stolenEq.isSilenced !== true;
      recalculateCharacterStats(enemyHostSlot.card);
      recalculateKeywords(enemyHostSlot.card);

      // Transfer controller ownership while preserving originalOwnerId for Breakroom return
      if (!stolenEq.originalOwnerId) {
        stolenEq.originalOwnerId = stolenEq.ownerId;
      }
      stolenEq.ownerId = actingPlayerId;
      const eqDef = lookupCardDefinition(stolenEq.cardDefId, state);
      const eqName = eqDef?.name || stolenEq.cardDefId;

      state.pendingDecision = {
        type: 'EQUIPMENT_ATTACHMENT_SELECTION',
        playerId: actingPlayerId,
        ticket: {
          id: `req_${stolenEq.instanceId}`,
          cardId: stolenEq.cardDefId,
          cardName: eqName,
          baseCost: stolenEq.baseCost,
          effectiveCost: 0,
          queuedTurn: state.currentTurn,
          queueDuration: 0,
          remainingTurns: 0,
          influence: 0,
          ownerId: actingPlayerId,
          fifoIndex: 0,
          cardInstance: stolenEq,
        },
        eligibleHostInstanceIds: eligibleHosts.map(s => s.card.instanceId),
        isRequisition: true,
        reapplyShield: hadUnconsumedShield,
      };
      events.push(`Ability [${ability.name}] requisitioned ${eqName} from ${enemyHostSlot.card.cardDefId}; awaiting friendly host selection.`);
      break;
    }

    default:
      events.push(`Ability [${ability.name}] effect ${ability.effectType} not recognized.`);
  }

  // Evaluate State-Based Actions following atomic effect resolution
  evaluateStateBasedActions(state, execContext);

  state.historyLog.push(...events);
  return { success: true, events };
}

// ============================================================================
// 5. TRIGGER DISPATCHER & CASCADE SAFEGUARD
// ============================================================================

/**
 * Resets execution budgets between top-level user actions.
 * Maintained as backward-compatible no-op; execution contexts are now isolated per invocation.
 */
export function resetAbilityExecutionBudget(): void {
  // No-op: execution context is now passed down deterministically without module globals.
}

interface TriggerCandidate {
  slot?: CharacterSlot;
  departingCard?: CardInstance;
  sourceCard?: CardInstance;
  hostCard?: CardInstance;
  ownerId: PlayerId;
  ability: AbilityDefinition;
}

const CHARACTER_TARGETING_EFFECTS: EffectType[] = [
  'DAMAGE',
  'HEAL_HEALTH',
  'HEAL_STAMINA',
  'BUFF_STAT',
  'SILENCE_CHARACTER',
  'RETURN_TO_HAND',
  'DESTROY_CHARACTER',
  'EXHAUST_CHARACTER'
];

export function buildPendingAbilityTargetOptions(
  state: GameState,
  actingPlayerId: PlayerId,
  legalTargets: AbilityTarget[]
) {
  const allSlots = [...state.players.p1.battlefield, ...state.players.p2.battlefield];
  return legalTargets.map(t => {
    let label = '';
    let isFriendly = true;
    if (t.type === 'CHARACTER') {
      const s = allSlots.find(slot => slot.card.instanceId === t.characterInstanceId);
      const cardAtk = s ? (s.card.attack ?? s.card.efficiency) : 0;
      const cardHp = s ? (s.card.health ?? s.card.stamina) : 0;
      label = s ? `${s.card.cardDefId} (Attack ${cardAtk} / Health ${cardHp})` : t.characterInstanceId;
      isFriendly = state.players[actingPlayerId].battlefield.some(slot => slot.card.instanceId === t.characterInstanceId);
    } else if (t.type === 'EQUIPMENT') {
      const hostSlot = allSlots.find(slot => slot.card.instanceId === t.hostInstanceId);
      const eq = hostSlot?.card.attachments?.find(e => e.instanceId === t.equipmentInstanceId);
      label = eq ? `${eq.cardDefId} attached to ${hostSlot!.card.cardDefId}` : t.equipmentInstanceId;
      isFriendly = state.players[actingPlayerId].battlefield.some(slot => slot.card.instanceId === t.hostInstanceId);
    } else if (t.type === 'SUPERVISOR') {
      const targetHp = state.players[t.playerId].playerHealth ?? state.players[t.playerId].morale;
      label = `Player ${t.playerId.toUpperCase()} Player Health (${targetHp})`;
      isFriendly = t.playerId === actingPlayerId;
    } else if (t.type === 'BOTH_SUPERVISORS') {
      const p1Hp = state.players.p1.playerHealth ?? state.players.p1.morale;
      const p2Hp = state.players.p2.playerHealth ?? state.players.p2.morale;
      label = `Both Supervisors Player Health (P1: ${p1Hp}, P2: ${p2Hp})`;
      isFriendly = true;
    } else if (t.type === 'QUEUE_TICKET') {
      label = `Ticket ${t.ticketId}`;
      isFriendly = false;
    }
    return { target: t, label, isFriendly };
  });
}

export function resolveAutoTargetForAbility(
  state: GameState,
  ownerId: PlayerId,
  sourceInstanceId: string,
  ability: AbilityDefinition,
  context?: Partial<TriggerContext>
): AbilityTarget {
  const opponentId: PlayerId = ownerId === 'p1' ? 'p2' : 'p1';
  if (ability.targetFilter === 'SELF') {
    if (
      context?.sourceCardType === 'EQUIPMENT' &&
      context.hostInstanceId &&
      CHARACTER_TARGETING_EFFECTS.includes(ability.effectType)
    ) {
      return { type: 'CHARACTER', characterInstanceId: context.hostInstanceId };
    }
    const isIncidentNonChar =
      !CHARACTER_TARGETING_EFFECTS.includes(ability.effectType) &&
      (context?.sourceCardType === 'INCIDENT' ||
        resolveAbilitySource(state, sourceInstanceId, context?.departingCard).status === 'RESOLVED' &&
        resolveAbilitySource(state, sourceInstanceId, context?.departingCard).location.type === 'ZONE_RESIDENT' &&
        (resolveAbilitySource(state, sourceInstanceId, context?.departingCard) as { status: 'RESOLVED'; card: CardInstance }).card.cardType === 'INCIDENT');
    return isIncidentNonChar ? { type: 'NONE' } : { type: 'CHARACTER', characterInstanceId: sourceInstanceId };
  }
  if (ability.targetFilter === 'ALL_FRIENDLY_CHARACTERS') return { type: 'ALL_FRIENDLY' };
  if (ability.targetFilter === 'ALL_ENEMY_CHARACTERS') return { type: 'ALL_ENEMY' };
  if (ability.targetFilter === 'ALL_CHARACTERS') return { type: 'ALL_CHARACTERS' };
  if (ability.targetFilter === 'ALL_WORK_STUDY') return { type: 'ALL_WORK_STUDY' };
  if (ability.targetFilter === 'ALL_FRIENDLY_QUEUE') return { type: 'ALL_QUEUE' };
  if (ability.targetFilter === 'ALL_QUEUES') return { type: 'ALL_QUEUES' };
  if (ability.targetFilter === 'ENEMY_SUPERVISOR') return { type: 'SUPERVISOR', playerId: opponentId };
  if (ability.targetFilter === 'FRIENDLY_SUPERVISOR') return { type: 'SUPERVISOR', playerId: ownerId };
  if (ability.targetFilter === 'BOTH_SUPERVISORS') return { type: 'BOTH_SUPERVISORS' };
  if (ability.targetFilter === 'ATTACKER') {
    if (context?.attackerSlot?.card) {
      const oppBattlefield = state.players[opponentId].battlefield;
      const attackerStillAlive = oppBattlefield.some(
        s => s.card.instanceId === context.attackerSlot!.card.instanceId && s.card.stamina > 0
      );
      return attackerStillAlive
        ? { type: 'CHARACTER', characterInstanceId: context.attackerSlot.card.instanceId }
        : { type: 'NONE' };
    }
    return { type: 'NONE' };
  }
  return { type: 'NONE' };
}

function collectTriggerCandidates(
  state: GameState,
  trigger: TriggerCondition,
  context: TriggerContext,
  events: string[]
): { ok: boolean; candidates: TriggerCandidate[] } {
  const activePlayer = state.players[context.sourcePlayerId];
  const opponentId: PlayerId = context.sourcePlayerId === 'p1' ? 'p2' : 'p1';
  const opponent = state.players[opponentId];
  const candidates: TriggerCandidate[] = [];

  if (trigger === 'ON_CLOCK_OUT') {
    const departing = context.departingCard;
    if (!departing) {
      events.push('ON_CLOCK_OUT rejected: Missing departing card snapshot.');
      return { ok: false, candidates: [] };
    }
    if (departing.instanceId !== context.sourceInstanceId) {
      events.push(`ON_CLOCK_OUT rejected: Snapshot instanceId ${departing.instanceId} does not match sourceInstanceId ${context.sourceInstanceId}.`);
      return { ok: false, candidates: [] };
    }
    if (departing.ownerId !== context.sourcePlayerId) {
      events.push(`ON_CLOCK_OUT rejected: Snapshot ownerId ${departing.ownerId} does not match sourcePlayerId ${context.sourcePlayerId}.`);
      return { ok: false, candidates: [] };
    }
    const onBoard = [...activePlayer.battlefield, ...opponent.battlefield].some(
      s => s.card.instanceId === departing.instanceId ||
           (Array.isArray(s.card.attachments) && s.card.attachments.some(eq => eq.instanceId === departing.instanceId))
    );
    if (onBoard) {
      events.push(`ON_CLOCK_OUT rejected: Card ${departing.instanceId} is still present on battlefield.`);
      return { ok: false, candidates: [] };
    }
    if (departing.hasTriggeredClockOut) {
      events.push(`ON_CLOCK_OUT rejected: Card ${departing.instanceId} has already triggered ON_CLOCK_OUT.`);
      return { ok: false, candidates: [] };
    }
    departing.hasTriggeredClockOut = true;

    if (departing.abilities) {
      for (const ab of departing.abilities) {
        if (ab && ab.trigger === 'ON_CLOCK_OUT') {
          candidates.push({ departingCard: departing, sourceCard: departing, ownerId: context.sourcePlayerId, ability: ab });
        }
      }
    }
  } else {
    const isSpecificTrigger =
      trigger === 'ON_PLAY' ||
      trigger === 'ON_DEPLOY' ||
      trigger === 'ON_ATTACK' ||
      trigger === 'ON_DAMAGE_TAKEN';

    for (const slot of activePlayer.battlefield) {
      if (slot.card.abilities && slot.card.abilities.length > 0) {
        for (const ab of slot.card.abilities) {
          if (ab && ab.trigger === trigger) {
            if (!isSpecificTrigger || slot.card.instanceId === context.sourceInstanceId) {
              candidates.push({ slot, sourceCard: slot.card, ownerId: activePlayer.id, ability: ab });
            }
          }
        }
      }
      if (Array.isArray(slot.card.attachments)) {
        for (const eq of slot.card.attachments) {
          if (eq.abilities && eq.abilities.length > 0) {
            for (const ab of eq.abilities) {
              if (ab && ab.trigger === trigger) {
                if (!isSpecificTrigger || slot.card.instanceId === context.sourceInstanceId || eq.instanceId === context.sourceInstanceId) {
                  candidates.push({ slot, sourceCard: eq, hostCard: slot.card, ownerId: activePlayer.id, ability: ab });
                }
              }
            }
          }
        }
      }
    }

    for (const slot of opponent.battlefield) {
      if (slot.card.abilities && slot.card.abilities.length > 0) {
        for (const ab of slot.card.abilities) {
          if (ab && ab.trigger === trigger && slot.card.instanceId === context.sourceInstanceId) {
            candidates.push({ slot, sourceCard: slot.card, ownerId: opponent.id, ability: ab });
          }
        }
      }
      if (Array.isArray(slot.card.attachments)) {
        for (const eq of slot.card.attachments) {
          if (eq.abilities && eq.abilities.length > 0) {
            for (const ab of eq.abilities) {
              if (ab && ab.trigger === trigger && (slot.card.instanceId === context.sourceInstanceId || eq.instanceId === context.sourceInstanceId)) {
                candidates.push({ slot, sourceCard: eq, hostCard: slot.card, ownerId: opponent.id, ability: ab });
              }
            }
          }
        }
      }
    }

    // Active Policy Trigger Inspection
    if (activePlayer.activePolicy && activePlayer.activePolicy.abilities && activePlayer.activePolicy.abilities.length > 0) {
      for (const ab of activePlayer.activePolicy.abilities) {
        if (ab && ab.trigger === trigger) {
          if (!isSpecificTrigger || activePlayer.activePolicy.instanceId === context.sourceInstanceId) {
            candidates.push({ sourceCard: activePlayer.activePolicy, ownerId: activePlayer.id, ability: ab });
          }
        }
      }
    }

    // Inactive player's activePolicy only fires for explicit policy-targeted specific triggers (never on active player's turn/spell triggers)
    if (opponent.activePolicy && opponent.activePolicy.abilities && opponent.activePolicy.abilities.length > 0 && isSpecificTrigger) {
      for (const ab of opponent.activePolicy.abilities) {
        if (ab && ab.trigger === trigger && opponent.activePolicy.instanceId === context.sourceInstanceId) {
          candidates.push({ sourceCard: opponent.activePolicy, ownerId: opponent.id, ability: ab });
        }
      }
    }
  }

  return { ok: true, candidates };
}

function buildQueuedTrigger(
  state: GameState,
  cand: TriggerCandidate,
  trigger: TriggerCondition,
  context: TriggerContext,
  depth: number,
  budgetCount: number
): QueuedTriggerState {
  const sourceCard = cand.sourceCard || cand.departingCard || cand.slot!.card;
  const sourceCardId = sourceCard.instanceId;
  const sourceCardType = context.sourceCardType || sourceCard.cardType;
  const hostInstanceId = cand.hostCard?.instanceId ?? context.hostInstanceId;
  const clonedDeparting = cand.departingCard ? JSON.parse(JSON.stringify(cand.departingCard)) : undefined;
  const clonedContextDeparting = context.departingCard ? JSON.parse(JSON.stringify(context.departingCard)) : undefined;
  const suppCheck = evaluateAbilitySourceSuppression(state, sourceCardId, clonedDeparting, {
    trigger,
    departingCard: clonedDeparting,
    sourceCardType,
    hostInstanceId
  });
  return {
    sourceInstanceId: sourceCardId,
    sourcePlayerId: cand.ownerId,
    ability: cand.ability,
    trigger,
    departingCard: clonedDeparting,
    sourceCardType,
    hostInstanceId,
    isSuppressedAtCreation: suppCheck.isSuppressed,
    executionContext: { depth, budgetCount },
    triggerContext: {
      trigger: context.trigger,
      sourceInstanceId: context.sourceInstanceId,
      sourcePlayerId: context.sourcePlayerId,
      attackerSlot: context.attackerSlot,
      damageAmount: context.damageAmount,
      departingCard: clonedContextDeparting,
      sourceCardType,
      hostInstanceId
    }
  };
}

/**
 * Enqueues matching trigger candidates onto state.pendingTriggerQueue in FIFO order
 * without executing any trigger effects or creating a manual decision yet.
 */
export function enqueueTriggers(
  state: GameState,
  trigger: TriggerCondition,
  context: TriggerContext,
  execContext?: ExecutionContext
): { success: boolean; events: string[]; queuedCount: number } {
  const events: string[] = [];

  if (state.status === 'COMPLETED') {
    return { success: true, events: [], queuedCount: 0 };
  }

  const localExecContext: ExecutionContext = execContext || { depth: 0, budgetCount: 0 };
  if (localExecContext.depth >= MAX_TRIGGER_DEPTH) {
    events.push(`Trigger cascade limit reached (MAX_TRIGGER_DEPTH = ${MAX_TRIGGER_DEPTH}). Halting further cascades.`);
    state.historyLog.push(...events);
    return { success: false, events, queuedCount: 0 };
  }

  localExecContext.depth += 1;
  try {
    const collected = collectTriggerCandidates(state, trigger, context, events);
    if (!collected.ok) {
      return { success: false, events, queuedCount: 0 };
    }

    if (collected.candidates.length > 0) {
      if (!state.pendingTriggerQueue) {
        state.pendingTriggerQueue = [];
      }
      for (const cand of collected.candidates) {
        state.pendingTriggerQueue.push(
          buildQueuedTrigger(state, cand, trigger, context, localExecContext.depth, localExecContext.budgetCount)
        );
      }
    }

    return { success: true, events, queuedCount: collected.candidates.length };
  } finally {
    localExecContext.depth -= 1;
  }
}

/**
 * Drains queued triggers from state.pendingTriggerQueue in strict FIFO order
 * while no manual decision is pending and execution limits hold.
 */
export function drainPendingTriggerQueue(
  state: GameState,
  events: string[],
  execContext: ExecutionContext
): void {
  while (
    (state.status as string) !== 'COMPLETED' &&
    state.pendingTriggerQueue &&
    state.pendingTriggerQueue.length > 0 &&
    state.pendingDecision === null
  ) {
    const nextCandidate = state.pendingTriggerQueue[0];
    const currentExec: ExecutionContext = nextCandidate.executionContext
      ? {
          depth: nextCandidate.executionContext.depth,
          budgetCount: Math.max(nextCandidate.executionContext.budgetCount, execContext.budgetCount)
        }
      : execContext;

    if (currentExec.depth >= MAX_TRIGGER_DEPTH) {
      events.push(`Trigger cascade limit reached (MAX_TRIGGER_DEPTH = ${MAX_TRIGGER_DEPTH}). Halting further cascades.`);
      break;
    }

    if (currentExec.budgetCount >= MAX_EXECUTION_BUDGET) {
      events.push(`Execution budget exceeded (MAX_EXECUTION_BUDGET = ${MAX_EXECUTION_BUDGET}). Halting ability execution.`);
      break;
    }

    const nextTrigger = state.pendingTriggerQueue.shift()!;
    const effectiveDeparting = nextTrigger.departingCard ?? nextTrigger.triggerContext?.departingCard;

    // Evaluate tri-state suppression BEFORE opening a manual target decision or resolving an effect
    const suppCheck = evaluateAbilitySourceSuppression(
      state,
      nextTrigger.sourceInstanceId,
      effectiveDeparting,
      nextTrigger
    );
    if (suppCheck.isSuppressed) {
      events.push(`Ability [${nextTrigger.ability.name}] suppressed: ${suppCheck.suppressionReason || 'Source is silenced.'}`);
      continue;
    }

    currentExec.budgetCount += 1;
    execContext.budgetCount = currentExec.budgetCount;

    if (nextTrigger.ability.requiresManualTarget) {
      const legalTargets = getLegalAbilityTargets(
        state,
        nextTrigger.sourcePlayerId,
        nextTrigger.sourceInstanceId,
        nextTrigger.ability
      );
      if (legalTargets.length > 0) {
        state.pendingDecision = {
          type: 'ABILITY_TARGET_SELECTION',
          playerId: nextTrigger.sourcePlayerId,
          sourceInstanceId: nextTrigger.sourceInstanceId,
          sourceCardName: nextTrigger.departingCard ? nextTrigger.departingCard.cardDefId : nextTrigger.ability.name,
          abilityId: nextTrigger.ability.abilityId,
          effectType: nextTrigger.ability.effectType,
          value: nextTrigger.ability.primaryValue,
          secondaryValue: nextTrigger.ability.secondaryValue,
          targetFilter: nextTrigger.ability.targetFilter,
          isSuppressedAtCreation: nextTrigger.isSuppressedAtCreation ?? suppCheck.isSuppressed,
          sourceCardType: nextTrigger.sourceCardType ?? nextTrigger.triggerContext?.sourceCardType,
          hostInstanceId: nextTrigger.hostInstanceId ?? nextTrigger.triggerContext?.hostInstanceId,
          allowedTargets: buildPendingAbilityTargetOptions(state, nextTrigger.sourcePlayerId, legalTargets),
          executionContext: { depth: currentExec.depth, budgetCount: currentExec.budgetCount },
          triggerContext: nextTrigger.triggerContext
        };
        events.push(`Ability [${nextTrigger.ability.name}] triggered from queue. Awaiting target selection from Player ${nextTrigger.sourcePlayerId.toUpperCase()}.`);
        break;
      } else {
        events.push(`Ability [${nextTrigger.ability.name}] triggered from queue, but no legal targets were available (Fizzled).`);
      }
    } else {
      const autoTarget = resolveAutoTargetForAbility(
        state,
        nextTrigger.sourcePlayerId,
        nextTrigger.sourceInstanceId,
        nextTrigger.ability,
        nextTrigger.triggerContext
      );
      const qRes = resolveAbilityEffect(
        state,
        nextTrigger.sourcePlayerId,
        nextTrigger.sourceInstanceId,
        nextTrigger.ability,
        autoTarget,
        currentExec,
        nextTrigger.triggerContext,
        nextTrigger
      );
      events.push(...qRes.events);
      execContext.budgetCount = currentExec.budgetCount;
    }
  }
}

/**
 * Dispatches a lifecycle trigger to eligible characters or cards in play.
 * Prevents recursive trigger cascades beyond MAX_TRIGGER_DEPTH = 10 and MAX_EXECUTION_BUDGET = 50.
 * Isolated to invocation ExecutionContext (no module-level global state).
 */
export function dispatchTriggers(
  state: GameState,
  trigger: TriggerCondition,
  context: TriggerContext,
  execContext?: ExecutionContext
): { success: boolean; events: string[]; pendingDecisionCreated: boolean; pendingQueueResolutionScope?: QueueResolutionScope } {
  const events: string[] = [];

  if (state.status === 'COMPLETED') {
    return { success: true, events: [], pendingDecisionCreated: false };
  }

  const localExecContext: ExecutionContext = execContext || { depth: 0, budgetCount: 0 };

  // Infinite cascade protection
  if (localExecContext.depth >= MAX_TRIGGER_DEPTH) {
    events.push(`Trigger cascade limit reached (MAX_TRIGGER_DEPTH = ${MAX_TRIGGER_DEPTH}). Halting further cascades.`);
    state.historyLog.push(...events);
    return { success: false, events, pendingDecisionCreated: false };
  }

  localExecContext.depth += 1;

  try {
    const collected = collectTriggerCandidates(state, trigger, context, events);
    if (!collected.ok) {
      return { success: false, events, pendingDecisionCreated: false };
    }
    const candidates = collected.candidates;

    let pendingDecisionCreated = false;
    let pendingQueueResolutionScope: QueueResolutionScope | undefined;

    // If an existing decision is already pending, preserve all incoming candidates in FIFO queue
    if (state.pendingDecision !== null) {
      if (!state.pendingTriggerQueue) {
        state.pendingTriggerQueue = [];
      }
      for (const cand of candidates) {
        state.pendingTriggerQueue.push(
          buildQueuedTrigger(state, cand, trigger, context, localExecContext.depth, localExecContext.budgetCount)
        );
      }
      return { success: true, events, pendingDecisionCreated: false };
    }

    // Resolve candidates deterministically in FIFO order
    for (let i = 0; i < candidates.length; i++) {
      if ((state.status as string) === 'COMPLETED') break;

      const candidate = candidates[i];
      const sourceCard = candidate.sourceCard || candidate.departingCard || candidate.slot!.card;
      const sourceCardId = sourceCard.instanceId;
      const sourceCardName = sourceCard.cardDefId;
      const sourceCardType = context.sourceCardType || sourceCard.cardType;
      const hostInstanceId = candidate.hostCard?.instanceId ?? context.hostInstanceId;

      // Evaluate Source Suppression Gate
      const suppResult = evaluateAbilitySourceSuppression(state, sourceCardId, candidate.departingCard, {
        trigger,
        departingCard: candidate.departingCard,
        sourceCardType,
        hostInstanceId
      });
      if (suppResult.isSuppressed) {
        events.push(`Ability [${candidate.ability.name}] suppressed: ${suppResult.suppressionReason || 'Source is silenced.'}`);
        continue;
      }

      if (localExecContext.budgetCount >= MAX_EXECUTION_BUDGET) {
        events.push(`Execution budget exceeded (MAX_EXECUTION_BUDGET = ${MAX_EXECUTION_BUDGET}). Halting ability execution.`);
        if (!state.pendingTriggerQueue) {
          state.pendingTriggerQueue = [];
        }
        for (let j = i; j < candidates.length; j++) {
          state.pendingTriggerQueue.push(
            buildQueuedTrigger(state, candidates[j], trigger, context, localExecContext.depth, localExecContext.budgetCount)
          );
        }
        break;
      }

      localExecContext.budgetCount += 1;
      const ability = candidate.ability;

      // Check if manual target selection is required
      if (ability.requiresManualTarget) {
        const legalTargets = getLegalAbilityTargets(state, candidate.ownerId, sourceCardId, ability);
        if (legalTargets.length > 0) {
          const clonedContextDeparting = context.departingCard ? JSON.parse(JSON.stringify(context.departingCard)) : undefined;
          state.pendingDecision = {
            type: 'ABILITY_TARGET_SELECTION',
            playerId: candidate.ownerId,
            sourceInstanceId: sourceCardId,
            sourceCardName: sourceCardName,
            abilityId: ability.abilityId,
            effectType: ability.effectType,
            value: ability.primaryValue,
            secondaryValue: ability.secondaryValue,
            targetFilter: ability.targetFilter,
            isSuppressedAtCreation: suppResult.isSuppressed,
            sourceCardType,
            hostInstanceId,
            allowedTargets: buildPendingAbilityTargetOptions(state, candidate.ownerId, legalTargets),
            executionContext: { depth: localExecContext.depth, budgetCount: localExecContext.budgetCount },
            triggerContext: {
              trigger: context.trigger,
              sourceInstanceId: context.sourceInstanceId,
              sourcePlayerId: context.sourcePlayerId,
              attackerSlot: context.attackerSlot,
              damageAmount: context.damageAmount,
              departingCard: clonedContextDeparting,
              sourceCardType,
              hostInstanceId
            }
          };
          events.push(`Ability [${ability.name}] triggered. Awaiting target selection from Player ${candidate.ownerId.toUpperCase()}.`);
          pendingDecisionCreated = true;

          // Queue remaining candidates in state.pendingTriggerQueue so they resume after decision resolution
          if (!state.pendingTriggerQueue) {
            state.pendingTriggerQueue = [];
          }
          for (let j = i + 1; j < candidates.length; j++) {
            state.pendingTriggerQueue.push(
              buildQueuedTrigger(state, candidates[j], trigger, context, localExecContext.depth, localExecContext.budgetCount)
            );
          }

          break; // Stop loop and await player resolution
        } else {
          events.push(`Ability [${ability.name}] triggered, but no legal targets were available (Fizzled).`);
        }
      } else {
        const effectiveCtx: TriggerContext = {
          ...context,
          sourceCardType,
          hostInstanceId
        };
        const autoTarget = resolveAutoTargetForAbility(state, candidate.ownerId, sourceCardId, ability, effectiveCtx);
        const res = resolveAbilityEffect(
          state,
          candidate.ownerId,
          sourceCardId,
          ability,
          autoTarget,
          localExecContext,
          effectiveCtx,
          {
            trigger,
            departingCard: candidate.departingCard,
            sourceCardType,
            hostInstanceId,
            isSuppressedAtCreation: suppResult.isSuppressed,
            triggerContext: effectiveCtx
          }
        );
        events.push(...res.events);
        if (res.pendingQueueResolutionScope) {
          pendingQueueResolutionScope = res.pendingQueueResolutionScope;
        }
      }
    }

    return { success: true, events, pendingDecisionCreated, pendingQueueResolutionScope };
  } finally {
    localExecContext.depth -= 1;
  }
}
