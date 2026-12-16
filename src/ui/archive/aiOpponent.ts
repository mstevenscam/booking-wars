/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 4C-1: AI Opponent Full-Card-Pool Strategy Overhaul
 *
 * Implements deterministic single-player opponent decision making:
 * - Pure rule-based execution through LiveGameController methods.
 * - Respects all action rules, shift costs, and combat constraints.
 * - Never directly mutates engine state.
 * - Never inspects private player information (e.g. human player's hand).
 * - Bounded action loop with strict budget safeguards to prevent infinite loops.
 *
 * Stage 4C-1 additions:
 * - Equipment card deployment with host suitability scoring.
 * - Policy card management with strategic value comparison.
 * - Incident card execution with valid target verification.
 * - Booking Queue submission for high-cost cards the AI cannot afford immediately.
 */

import { GameState, CombatTarget, getLegalAttackTargets, MAX_BATTLEFIELD_CAPACITY } from '../../engine/index';
import { calculateQueueCost } from '../../engine/booking_queue';
import { calculateDeployTax } from '../../engine/actions';
import { prevalidateIncidentPlayTargets } from '../../engine/turn_manager';
import { getLegalAbilityTargets, isWorkStudyCard } from '../../engine/abilities';

function parseAISlotIndex(slot: any, fallbackIndex: number): number {
  if (typeof slot?.slotId === 'string' && slot.slotId.startsWith('slot_')) {
    const parsed = parseInt(slot.slotId.replace('slot_', ''), 10);
    if (!Number.isNaN(parsed)) return parsed;
  }
  if (typeof slot?.slotIndex === 'number') return slot.slotIndex;
  return fallbackIndex;
}

function hasAllRequiredOnPlayTargets(card: any, engineState: GameState): boolean {
  const abilities: any[] = Array.isArray(card?.abilities) && card.abilities.length > 0
    ? card.abilities
    : engineState.cardRegistry?.[card?.cardDefId]?.abilities || [];
  const p2 = engineState.players.p2;
  const p2Health = p2.playerHealth ?? p2.morale ?? 0;
  for (const ab of abilities) {
    if (!ab) continue;
    if (ab.abilityId === 'ABILITY_DEADLINE_CRUNCH' || ab.abilityId === 'ABILITY_OVERTIME_DRAW') {
      if (p2Health <= (ab.secondaryValue ?? 2)) {
        return false;
      }
    }
    if (ab.effectType === 'SCRY_DRAW' && (p2.deck?.length || 0) === 0) {
      return false;
    }
    if (ab.trigger === 'ON_PLAY' && ab.requiresManualTarget) {
      if (getLegalAbilityTargets(engineState, 'p2', card.instanceId, ab).length === 0) {
        return false;
      }
    }
  }
  return true;
}

function getEffectiveCardCost(card: any): number {
  return typeof card.currentCost === 'number' ? card.currentCost : card.baseCost;
}

export interface IAIGameController {
  getEngineState(): GameState | null;
  isLiveMatch(): boolean;
  isEngineBacked?(): boolean;
  advancePhase(): { success: boolean; error?: string } | void;
  playCard(cardInstanceId: string, targetSlotIndex: number, targetHostInstanceId?: string): boolean;
  executeAttack(attackerSlot: number, targetSlot: number | 'SUPERVISOR'): boolean;
  resolvePendingDecision?(targetInstanceId: string): boolean;
  resolveTriage?(decision: { type: 'RETIRE_EXISTING' | 'REROUTE_TO_HAND' | 'DISCARD_TO_BREAKROOM'; boardUnitId?: string }): boolean;
  /** Submit a card from hand to the Booking Queue for a Shift-cost discount. */
  queueCard?(cardInstanceId: string, queueDuration: number): boolean;
  /** Execute the once-per-turn 2-Shift Direct Strike against opposing Player Health. */
  directStrike?(): boolean;
  /** Execute the once-per-turn 2-Shift OverTime Draw (5+ Shift capacity, locks Direct Strike). */
  overtimeDraw?(): boolean;
}

export type AIActionStep = 
  | { type: 'ADVANCE_START' }
  | { type: 'RESOLVE_DECISION'; decisionType: string }
  | { type: 'PLAY_CARD'; cardInstanceId: string; cardDefId: string; targetSlot: number }
  | { type: 'PLAY_EQUIPMENT'; cardInstanceId: string; cardDefId: string; hostInstanceId: string; hostSlot: number }
  | { type: 'PLAY_POLICY'; cardInstanceId: string; cardDefId: string }
  | { type: 'PLAY_INCIDENT'; cardInstanceId: string; cardDefId: string }
  | { type: 'QUEUE_CARD'; cardInstanceId: string; cardDefId: string; queueDuration: number }
  | { type: 'ATTACK'; attackerSlot: number; targetSlot: number | 'SUPERVISOR'; isGuardTarget: boolean }
  | { type: 'DIRECT_STRIKE' }
  | { type: 'OVERTIME_DRAW' }
  | { type: 'END_TURN' }
  | { type: 'NOOP' };

function canAIUseOvertimeDraw(p2: GameState['players']['p2']): boolean {
  return (
    p2.baseShiftCapacity >= 5 &&
    p2.currentShift >= 2 &&
    !p2.hasUsedOvertimeDrawThisTurn &&
    !p2.hasUsedDirectStrikeThisTurn &&
    p2.hand.length < 8 &&
    p2.deck.length > 0
  );
}

function shouldAISpendForOvertimeDraw(p2: GameState['players']['p2'], p1Health: number): boolean {
  if (!canAIUseOvertimeDraw(p2) || p1Health <= 2) return false;
  return p2.hand.length <= 3 || (p2.currentShift >= 4 && p2.hand.length <= 5);
}

export interface AITurnResult {
  actionsExecuted: number;
  events: string[];
  endedTurn: boolean;
}

export const MAX_AI_ACTIONS_PER_TURN = 15;

// ============================================================================
// AI DIFFICULTY TIERS & PROFILES
// ============================================================================

export type AIDifficulty = 
  | 'FIRST_YEAR'        // Level 1: Beginner / Forgiving
  | 'WORK_STUDY'         // Level 2: Easy / Casual
  | 'TECHNOLOGIST'       // Level 3: Normal / Standard Baseline
  | 'COORDINATOR'        // Level 4: Hard / Defensive Tactician
  | 'DEPARTMENT_HEAD'    // Level 5: Very Hard / Tempo Specialist
  | 'THESIS_DEFENCE';    // Level 6: Expert / Strategic Master

export interface AIDifficultyProfile {
  id: AIDifficulty;
  name: string;
  level: number;
  subtitle: string;
  badgeColor: string;
  description: string;
  moraleLethalAwareness: boolean;
  tradeEvaluationThreshold: number; // -10 (suicide allowed) to +3 (strict favorable only)
  defensivePriorityWeight: number; // Priority multiplier for deploying Guards when Morale is low
  positionalAwareness: boolean; // Prefers center slot for Broadcast Camera / high efficiency
  sequenceOptimization: boolean; // Plays discounts/policies before deployments
  lookaheadDepth: number; // 0 = greedy, 1 = evaluates opponent next-turn counter-attacks
}

export const AI_DIFFICULTY_PROFILES: Record<AIDifficulty, AIDifficultyProfile> = {
  FIRST_YEAR: {
    id: 'FIRST_YEAR',
    name: 'First Year',
    level: 1,
    subtitle: 'Beginner / Learning Rules',
    badgeColor: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
    description: 'Greedy and forgiving. Attacks without evaluating trades and overlooks lethal opportunities.',
    moraleLethalAwareness: false,
    tradeEvaluationThreshold: -10,
    defensivePriorityWeight: 0.5,
    positionalAwareness: false,
    sequenceOptimization: false,
    lookaheadDepth: 0,
  },
  WORK_STUDY: {
    id: 'WORK_STUDY',
    name: 'Work Study',
    level: 2,
    subtitle: 'Casual / Forgiving',
    badgeColor: 'bg-teal-500/20 text-teal-400 border-teal-500/30',
    description: 'Avoids obvious suicidal attacks and recognizes immediate Player Health lethal, but uses simple deployment.',
    moraleLethalAwareness: true,
    tradeEvaluationThreshold: -2,
    defensivePriorityWeight: 1.0,
    positionalAwareness: false,
    sequenceOptimization: false,
    lookaheadDepth: 0,
  },
  TECHNOLOGIST: {
    id: 'TECHNOLOGIST',
    name: 'Technologist',
    level: 3,
    subtitle: 'Balanced / Normal (Standard Baseline)',
    badgeColor: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
    description: 'The standard tournament baseline. Evaluates trades, targets Guards, and manages queue and equipment.',
    moraleLethalAwareness: true,
    tradeEvaluationThreshold: 0,
    defensivePriorityWeight: 1.5,
    positionalAwareness: true,
    sequenceOptimization: false,
    lookaheadDepth: 0,
  },
  COORDINATOR: {
    id: 'COORDINATOR',
    name: 'Coordinator',
    level: 4,
    subtitle: 'Experienced / Defensive Tactician',
    badgeColor: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
    description: 'Defensive awareness. Prioritizes Guards when Player Health is threatened, guards center desk, and trades selectively.',
    moraleLethalAwareness: true,
    tradeEvaluationThreshold: 1,
    defensivePriorityWeight: 2.5,
    positionalAwareness: true,
    sequenceOptimization: true,
    lookaheadDepth: 0,
  },
  DEPARTMENT_HEAD: {
    id: 'DEPARTMENT_HEAD',
    name: 'Department Head',
    level: 5,
    subtitle: 'Competitive / Tempo Specialist',
    badgeColor: 'bg-rose-500/20 text-rose-400 border-rose-500/30',
    description: 'Tempo and sequencing master. Plays discounts and policies first, holds removal for high threats, and exploits board lanes.',
    moraleLethalAwareness: true,
    tradeEvaluationThreshold: 2,
    defensivePriorityWeight: 3.0,
    positionalAwareness: true,
    sequenceOptimization: true,
    lookaheadDepth: 1,
  },
  THESIS_DEFENCE: {
    id: 'THESIS_DEFENCE',
    name: 'THESIS Defence',
    level: 6,
    subtitle: 'Master / Strategic Architect',
    badgeColor: 'bg-red-600/30 text-red-300 border-red-500/50',
    description: 'Full lookahead and trade optimization. Predicts counter-attacks, coordinates queue drops, and punishes mistakes ruthlessly.',
    moraleLethalAwareness: true,
    tradeEvaluationThreshold: 3,
    defensivePriorityWeight: 4.0,
    positionalAwareness: true,
    sequenceOptimization: true,
    lookaheadDepth: 1,
  },
};

// ============================================================================
// INTERNAL HELPER: RESOLVE PENDING DECISION AFTER A CARD PLAY
// ============================================================================

/**
 * After playing a card that may trigger ABILITY_TARGET_SELECTION or
 * EQUIPMENT_ATTACHMENT_SELECTION, resolve the pending decision using the
 * best-available strategy. Called inline within the action loop.
 */
export function resolvePendingDecisionIfNeeded(
  controller: IAIGameController,
  engineState: GameState,
  events: string[]
): boolean {
  if (!engineState.pendingDecision || engineState.pendingDecision.playerId !== 'p2') return false;
  if (typeof controller.resolvePendingDecision !== 'function') return false;

  const dec = engineState.pendingDecision;
  let chosenTargetId: string | undefined;

  if (dec.type === 'ABILITY_TARGET_SELECTION') {
    let rawTargets = dec.allowedTargets || [];
    if (rawTargets.length === 0 && Array.isArray((dec as any).eligibleTargets)) {
      rawTargets = (dec as any).eligibleTargets.map((et: any) => ({
        target: {
          type: 'CHARACTER' as const,
          characterInstanceId: et.instanceId || et.characterInstanceId,
        },
        label: et.name || 'Target',
        isFriendly: et.side === 'OPPONENT',
      }));
    }

    // 1. Check for QUEUE_TICKET targets (e.g. Overdue Equipment Red Notice / ABILITY_RESERVATION_HOLD)
    const queueTargets = rawTargets.filter(
      t => t.target.type === 'QUEUE_TICKET' && (t.target as any).ticketId
    );

    if (queueTargets.length > 0) {
      const p1Queue = engineState.players.p1.queue || [];
      // Prefer enemy (non-friendly) tickets with the fewest remainingTurns
      const nonFriendly = queueTargets.filter(t => !t.isFriendly);
      const pool = nonFriendly.length > 0 ? nonFriendly : queueTargets;
      const sorted = [...pool].sort((a, b) => {
        const idA = (a.target as any).ticketId;
        const idB = (b.target as any).ticketId;
        const tA = p1Queue.find(q => q.id === idA);
        const tB = p1Queue.find(q => q.id === idB);
        return (tA?.remainingTurns ?? 99) - (tB?.remainingTurns ?? 99);
      });
      chosenTargetId = (sorted[0].target as any).ticketId;
    } else if (
      dec.effectType === 'HEAL_STAMINA' ||
      dec.effectType === 'HEAL_HEALTH' ||
      dec.effectType === 'HEAL_PLAYER_HEALTH' ||
      dec.effectType === 'HEAL_MORALE' ||
      (dec.targetFilter as string) === 'FRIENDLY_CHARACTER' ||
      dec.targetFilter === 'ANY_FRIENDLY_CHARACTER' ||
      dec.targetFilter === 'FRIENDLY_SUPERVISOR' ||
      dec.abilityId === 'ABILITY_GAFFER_TAPE_PATCH' ||
      dec.abilityId === 'ABILITY_SUPERVISOR_COUNSEL' ||
      dec.abilityId === 'ABILITY_COFFEE_BREAK' ||
      dec.abilityId === 'ABILITY_VAC_TIME'
    ) {
      // 2. Healing target selection (e.g. Dave Maestro arriving from queue)
      const p2Battlefield = engineState.players.p2.battlefield || [];
      const friendlyChars = rawTargets.filter(
        t => (t.isFriendly || (dec.targetFilter as string) === 'FRIENDLY_CHARACTER' || dec.targetFilter === 'ANY_FRIENDLY_CHARACTER') && t.target.type === 'CHARACTER' && (t.target as any).characterInstanceId
      );

      // Find friendly character with the greatest stamina deficit
      let bestDeficit = 0;
      let mostDamagedUnitId: string | undefined;
      for (const fc of friendlyChars) {
        const unitId = (fc.target as any).characterInstanceId;
        const slot = p2Battlefield.find(s => s.card?.instanceId === unitId);
        if (slot?.card) {
          const deficit = (slot.card.maxStamina || 0) - (slot.card.stamina || 0);
          if (deficit > bestDeficit) {
            bestDeficit = deficit;
            mostDamagedUnitId = unitId;
          }
        }
      }

      if (mostDamagedUnitId) {
        chosenTargetId = mostDamagedUnitId;
      } else {
        // Check if supervisor heal is available
        const supervisorTarget = rawTargets.find(
          t => t.target.type === 'SUPERVISOR' && (t.target as any).playerId === 'p2'
        );
        if (supervisorTarget) {
          chosenTargetId = 'p2';
        } else if (friendlyChars.length > 0) {
          chosenTargetId = (friendlyChars[0].target as any).characterInstanceId;
        }
      }
    } else if (
      dec.effectType === 'SILENCE_CHARACTER' ||
      dec.effectType === 'DAMAGE' ||
      dec.effectType === 'DESTROY_CHARACTER' ||
      dec.effectType === 'RETURN_TO_HAND' ||
      dec.effectType === 'EXHAUST_CHARACTER' ||
      (dec.targetFilter as string) === 'ENEMY_CHARACTER' ||
      dec.targetFilter === 'ANY_ENEMY_CHARACTER' ||
      dec.abilityId === 'ABILITY_FADER_CORRODER' ||
      dec.abilityId === 'ABILITY_ROOT_CAUSE_ANALYSIS' ||
      dec.abilityId === 'ABILITY_DISCIPLINARY_DISMISSAL' ||
      dec.abilityId === 'ABILITY_MANDATORY_REVIEW'
    ) {
      // 3. Silence target selection (e.g. Marcus Audio arriving from queue)
      const enemyChars = rawTargets.filter(
        t => (!t.isFriendly || (dec.targetFilter as string) === 'ENEMY_CHARACTER' || dec.targetFilter === 'ANY_ENEMY_CHARACTER') && t.target.type === 'CHARACTER' && (t.target as any).characterInstanceId
      );
      if (enemyChars.length > 0) {
        const p1Battlefield = engineState.players.p1.battlefield || [];
        // Sort enemies by efficiency descending, then stamina descending
        const sorted = [...enemyChars].sort((a, b) => {
          const idA = (a.target as any).characterInstanceId;
          const idB = (b.target as any).characterInstanceId;
          const cardA = p1Battlefield.find(s => s.card?.instanceId === idA)?.card;
          const cardB = p1Battlefield.find(s => s.card?.instanceId === idB)?.card;
          const effDiff = (cardB?.efficiency || 0) - (cardA?.efficiency || 0);
          if (effDiff !== 0) return effDiff;
          return (cardB?.stamina || 0) - (cardA?.stamina || 0);
        });
        chosenTargetId = (sorted[0].target as any).characterInstanceId;
      }
    } else {
      // 4. General damage, destruction, or fallback targets
      const enemies = rawTargets.filter(
        t => t.target.type === 'CHARACTER' && (t.target as any).characterInstanceId
      );
      if (enemies.length > 0) {
        chosenTargetId = enemies[0].target.type === 'CHARACTER'
          ? (enemies[0].target as any).characterInstanceId
          : undefined;
      } else if (rawTargets.length > 0) {
        const first = rawTargets[0].target;
        if (first.type === 'CHARACTER') chosenTargetId = (first as any).characterInstanceId;
        else if (first.type === 'QUEUE_TICKET') chosenTargetId = (first as any).ticketId;
        else if (first.type === 'SUPERVISOR') chosenTargetId = (first as any).playerId;
        else if (first.type === 'EQUIPMENT') chosenTargetId = (first as any).equipmentInstanceId;
      }
    }
  } else if (dec.type === 'DECK_CARD_SELECTION') {
    const candidates = (dec as any).candidateCards || [];
    if (candidates.length > 0) {
      const p2Shift = engineState.players.p2.currentShift || 0;
      const scored = candidates.map((c: any) => {
        const atk = c.attack ?? c.efficiency ?? 0;
        const hp = c.health ?? c.stamina ?? 0;
        const cost = c.currentCost ?? c.baseCost ?? 0;
        const affordableBonus = cost <= p2Shift ? 3 : 0;
        return { id: c.instanceId, score: atk + hp + affordableBonus + (c.abilities?.length || 0) * 2 };
      });
      scored.sort((a: any, b: any) => b.score - a.score);
      chosenTargetId = scored[0].id;
    }
  } else if (dec.type === 'EQUIPMENT_ATTACHMENT_SELECTION') {
    // Select friendly character with the highest current stamina
    const eligibleIds = dec.eligibleHostInstanceIds || [];
    if (eligibleIds.length > 0) {
      const p2Battlefield = engineState.players.p2.battlefield || [];
      const eligibleSlots = p2Battlefield.filter(s => s.card && eligibleIds.includes(s.card.instanceId));
      if (eligibleSlots.length > 0) {
        eligibleSlots.sort((a, b) => (b.card.stamina || 0) - (a.card.stamina || 0));
        chosenTargetId = eligibleSlots[0].card.instanceId;
      } else {
        chosenTargetId = eligibleIds[0];
      }
    }
  } else if (dec.type === 'CAPACITY_TRIAGE') {
    // Evaluate allowed options: prefer retiring a 1/1 token when available, else REROUTE_TO_HAND, then RETIRE_EXISTING lowest unit, then DISCARD
    const rawOptions = (dec as any).allowedOptions || (dec as any).options || [];
    const canReroute = rawOptions.some((o: any) =>
      typeof o === 'string' ? o === 'REROUTE_TO_HAND' : o.type === 'REROUTE_TO_HAND' && o.isAvailable !== false
    );
    const canRetire = rawOptions.some((o: any) =>
      typeof o === 'string' ? o === 'RETIRE_EXISTING' : o.type === 'RETIRE_EXISTING' && o.isAvailable !== false
    );

    const p2Battlefield = engineState.players.p2.battlefield || [];
    const sacrificialToken = canRetire
      ? p2Battlefield.find(s => s.card?.isToken === true && ((s.card.efficiency || 0) + (s.card.stamina || 0)) <= 2)
      : undefined;

    if (sacrificialToken?.card?.instanceId) {
      chosenTargetId = sacrificialToken.card.instanceId;
    } else if (canReroute) {
      chosenTargetId = 'REROUTE_TO_HAND';
    } else if (canRetire) {
      if (p2Battlefield.length > 0) {
        // Find friendly character with lowest efficiency + stamina
        const sorted = [...p2Battlefield].sort((a, b) => {
          const valA = (a.card?.efficiency || 0) + (a.card?.stamina || 0);
          const valB = (b.card?.efficiency || 0) + (b.card?.stamina || 0);
          return valA - valB;
        });
        chosenTargetId = sorted[0].card?.instanceId;
      } else {
        chosenTargetId = 'DISCARD_TO_BREAKROOM';
      }
    } else {
      chosenTargetId = 'DISCARD_TO_BREAKROOM';
    }
  }

  if (chosenTargetId) {
    const resolved = controller.resolvePendingDecision(chosenTargetId);
    if (resolved) {
      events.push(`AI resolved pending decision (${dec.type}) with target ${chosenTargetId}.`);
      return true;
    }
  }

  events.push(`AI could not resolve pending decision (${dec.type}).`);
  return false;
}

// ============================================================================
// INTERNAL HELPER: SCORE INCIDENT PLAY BENEFIT
// ============================================================================

/**
 * Returns a numeric benefit score for playing an Incident card, based on:
 * - Number of valid targets available.
 * - Whether enemy targets exist (offensive incidents are preferred).
 * - Distinguishes between character-targeting and queue-ticket-targeting incidents.
 * Returns 0 if the incident should not be played (no valid targets when required).
 */
export function scoreIncidentBenefit(
  card: any,
  engineState: GameState
): { score: number; bestEnemyTargetId: string | undefined } {
  const p1 = engineState.players.p1;
  const p2 = engineState.players.p2;
  const cardAbilities: any[] =
    (Array.isArray(card.abilities) && card.abilities.length > 0
      ? card.abilities
      : engineState.cardRegistry?.[card.cardDefId]?.abilities) || [];

  // Check if incident resolves a ticket in the owner's (AI's) own Booking Queue (e.g. Executive Exemption)
  const isFriendlyQueueResolution = cardAbilities.some(
    (a: any) =>
      a.abilityId === 'ABILITY_EXECUTIVE_EXEMPTION' ||
      (a.effectType === 'DISRUPT_QUEUE' &&
        (a.targetFilter === 'SELF' || a.targetFilter === 'ALL_FRIENDLY_QUEUE'))
  );

  if (isFriendlyQueueResolution) {
    const friendlyQueue = p2.queue || [];
    if (friendlyQueue.length === 0) {
      return { score: 0, bestEnemyTargetId: undefined };
    }
    const frontTicket = friendlyQueue[0];
    const turnsSaved = Math.max(0, frontTicket?.remainingTurns ?? 1);
    const costValue = Math.min(3, Math.floor((frontTicket?.baseCost ?? 0) / 2));
    return { score: 4 + turnsSaved + costValue, bestEnemyTargetId: frontTicket?.id };
  }

  // Check if incident targets opposing Booking Queue tickets (ability-driven, no legacy card IDs)
  const isQueueTargeting = cardAbilities.some(
    (a: any) =>
      a.targetFilter === 'PENDING_QUEUE_TICKET' ||
      a.targetFilter === 'ALL_QUEUE' ||
      (a.effectType === 'DISRUPT_QUEUE' &&
        a.targetFilter !== 'SELF' &&
        a.targetFilter !== 'ALL_FRIENDLY_QUEUE')
  );

  if (isQueueTargeting) {
    const enemyQueue = p1.queue || [];
    if (enemyQueue.length === 0) {
      // No opposing tickets in queue: queue disruption would be wasteful
      return { score: 0, bestEnemyTargetId: undefined };
    }
    // Target ticket closest to completion (fewest remaining turns) for maximum tempo disruption
    const sortedQueue = [...enemyQueue].sort((a: any, b: any) => a.remainingTurns - b.remainingTurns);
    const bestTicketId = sortedQueue[0]?.id;
    const score = 3 + enemyQueue.length;
    return { score, bestEnemyTargetId: bestTicketId };
  }

  // Support / Friendly-targeting Incidents (ability-driven, no legacy card IDs)
  const isFriendlyCharTargeting = cardAbilities.some(
    (a: any) =>
      a.targetFilter === 'ANY_FRIENDLY_CHARACTER' ||
      a.targetFilter === 'FRIENDLY_WORK_STUDY' ||
      a.targetFilter === 'ALL_FRIENDLY_CHARACTERS' ||
      a.targetFilter === 'RANDOM_FRIENDLY_CHARACTER' ||
      (a.targetFilter === 'SELF' &&
        (a.abilityId === 'ABILITY_COFFEE_BREAK' ||
          a.effectType === 'HEAL_STAMINA' ||
          a.effectType === 'HEAL_HEALTH'))
  );

  if (isFriendlyCharTargeting) {
    const requiresWorkStudy = cardAbilities.some((a: any) => a.targetFilter === 'FRIENDLY_WORK_STUDY');
    const friendlyTargets = p2.battlefield
      .filter((slot: any) => slot.card && slot.card.stamina > 0 && (!requiresWorkStudy || slot.card.isWorkStudy || slot.card.subtype === 'WORK_STUDY'))
      .map((slot: any) => slot.card);

    if (friendlyTargets.length === 0) {
      return { score: 0, bestEnemyTargetId: undefined };
    }

    const isHeal = cardAbilities.some((a: any) => a.effectType === 'HEAL_STAMINA' || a.effectType === 'HEAL_HEALTH');
    if (isHeal) {
      // Prefer most injured friendly character; skip healing if everyone is already at full health
      const injured = friendlyTargets
        .filter((c: any) => (c.health ?? c.stamina) < (c.maxHealth ?? c.maxStamina))
        .sort((a: any, b: any) => ((b.maxHealth ?? b.maxStamina) - (b.health ?? b.stamina)) - ((a.maxHealth ?? a.maxStamina) - (a.health ?? a.stamina)));
      if (injured.length === 0) {
        return { score: 0, bestEnemyTargetId: undefined };
      }
      return { score: 3 + injured.length, bestEnemyTargetId: injured[0].instanceId };
    }

    // Friendly buff: pick highest-attack friendly target
    const sortedFriendly = [...friendlyTargets].sort((a: any, b: any) => (b.attack ?? b.efficiency ?? 0) - (a.attack ?? a.efficiency ?? 0));
    return { score: 3 + friendlyTargets.length, bestEnemyTargetId: sortedFriendly[0]?.instanceId };
  }

  // Self-damage health guard (#4 Deadline Crunch & #11 Overtime Draw)
  const selfCostAbility = cardAbilities.find(
    (a: any) => a.abilityId === 'ABILITY_DEADLINE_CRUNCH' || a.abilityId === 'ABILITY_OVERTIME_DRAW'
  );
  if (selfCostAbility) {
    const p2Health = p2.playerHealth ?? p2.morale ?? 0;
    const requiredCost = selfCostAbility.secondaryValue ?? 2;
    if (p2Health <= requiredCost) {
      return { score: 0, bestEnemyTargetId: undefined };
    }
    if (selfCostAbility.abilityId === 'ABILITY_OVERTIME_DRAW') {
      if ((p2.hand?.length || 0) >= 7 || (p2.deck?.length || 0) === 0 || p2Health <= 4) {
        return { score: 0, bestEnemyTargetId: undefined };
      }
      return { score: 4, bestEnemyTargetId: undefined };
    }
  }

  // Check the Schedule (#10 SCRY_DRAW): requires non-empty deck and hand space
  if (cardAbilities.some((a: any) => a.effectType === 'SCRY_DRAW')) {
    if ((p2.deck?.length || 0) === 0 || (p2.hand?.length || 0) >= 8) {
      return { score: 0, bestEnemyTargetId: undefined };
    }
    return { score: 3, bestEnemyTargetId: undefined };
  }

  // Engine prevalidation parity: never propose an Incident that validateAction will reject
  if (!prevalidateIncidentPlayTargets(engineState, 'p2', card).valid) {
    return { score: 0, bestEnemyTargetId: undefined };
  }

  // Non-board-dependent utility / supervisor Incidents (draw cards, shift gain, supervisor heal/damage)
  const isDrawIncident = cardAbilities.some((a: any) => a.effectType === 'DRAW_CARDS');
  if (isDrawIncident) {
    if ((p2.deck?.length || 0) === 0 || (p2.hand?.length || 0) >= 8) {
      return { score: 0, bestEnemyTargetId: undefined };
    }
    return { score: 2, bestEnemyTargetId: undefined };
  }

  const isHealSupervisor = cardAbilities.some(
    (a: any) => a.effectType === 'HEAL_PLAYER_HEALTH' || a.effectType === 'HEAL_MORALE'
  );
  if (isHealSupervisor) {
    const p2Hp = p2.playerHealth ?? p2.morale ?? 30;
    const p2Max = p2.maxPlayerHealth ?? p2.maxMorale ?? 30;
    if (p2Hp >= p2Max) {
      return { score: 0, bestEnemyTargetId: undefined };
    }
    return { score: 2, bestEnemyTargetId: undefined };
  }

  const isUntargetedOrSupervisor = cardAbilities.some((a: any) =>
    a.targetFilter === 'NONE' ||
    a.targetFilter === 'FRIENDLY_SUPERVISOR' ||
    a.targetFilter === 'ENEMY_SUPERVISOR' ||
    a.targetFilter === 'BOTH_SUPERVISORS' ||
    a.effectType === 'MODIFY_SHIFT'
  );
  if (isUntargetedOrSupervisor) {
    return { score: 2, bestEnemyTargetId: undefined };
  }

  // Enemy Equipment Incidents (Gear Return / DESTROY_EQUIPMENT & Gear Requisition / STEAL_EQUIPMENT)
  const isEquipmentTargeting = cardAbilities.some(
    (a: any) => a.targetFilter === 'ENEMY_EQUIPMENT' || a.effectType === 'DESTROY_EQUIPMENT' || a.effectType === 'STEAL_EQUIPMENT'
  );
  if (isEquipmentTargeting) {
    const isStealEquipment = cardAbilities.some((a: any) => a.effectType === 'STEAL_EQUIPMENT');
    if (isStealEquipment) {
      const hasEligibleFriendlyHost = p2.battlefield.some(
        (s: any) => s.card && s.card.stamina > 0 && (s.card.attachments?.length || 0) < 2
      );
      if (!hasEligibleFriendlyHost) {
        return { score: 0, bestEnemyTargetId: undefined };
      }
    }
    for (const slot of p1.battlefield) {
      if (slot.card && Array.isArray(slot.card.attachments) && slot.card.attachments.length > 0) {
        return { score: isStealEquipment ? 6 : 4, bestEnemyTargetId: slot.card.attachments[0].instanceId };
      }
    }
    return { score: 0, bestEnemyTargetId: undefined };
  }

  // Character-targeting offensive incidents require at least one valid enemy character target
  const enemyTargets = p1.battlefield
    .filter((slot: any) => slot.card && slot.card.stamina > 0)
    .map((slot: any) => slot.card);

  if (enemyTargets.length === 0) {
    return { score: 0, bestEnemyTargetId: undefined };
  }

  // Work-Study-specific symmetrical AoE damage (e.g. Spicy Wing Night)
  const isWorkStudyAoE = cardAbilities.some((a: any) => a.targetFilter === 'ALL_WORK_STUDY');
  if (isWorkStudyAoE) {
    const dmg = cardAbilities[0]?.primaryValue ?? 2;
    const enemyWs = enemyTargets.filter((c: any) => isWorkStudyCard(c));
    if (enemyWs.length === 0) {
      return { score: 0, bestEnemyTargetId: undefined };
    }
    const friendlyWs = p2.battlefield
      .filter((s: any) => s.card && (s.card.stamina ?? 0) > 0 && isWorkStudyCard(s.card))
      .map((s: any) => s.card);
    const enemyWsKills = enemyWs.filter((c: any) => (c.health ?? c.stamina ?? 0) <= dmg && !c.hasFirstDamageShield).length;
    const friendlyWsKills = friendlyWs.filter((c: any) => (c.health ?? c.stamina ?? 0) <= dmg && !c.hasFirstDamageShield).length;
    if (friendlyWs.length >= enemyWs.length && friendlyWsKills > enemyWsKills) {
      return { score: 0, bestEnemyTargetId: undefined };
    }
    let score = enemyWs.length;
    if (enemyWs.some((e: any) => e.isFrontDeskGuard)) score += 2;
    return { score, bestEnemyTargetId: enemyWs[0]?.instanceId };
  }

  // Pick the highest-stamina enemy as the best target (most disruption)
  const sortedEnemies = [...enemyTargets].sort((a: any, b: any) => b.stamina - a.stamina);
  const bestEnemyTargetId = sortedEnemies[0]?.instanceId;

  // Avoid wiping a stronger friendly board with symmetrical ALL_CHARACTERS damage
  const isSymmetricalAoE = cardAbilities.some((a: any) => a.targetFilter === 'ALL_CHARACTERS');
  if (isSymmetricalAoE) {
    const dmg = cardAbilities[0]?.primaryValue ?? 2;
    const enemyKills = enemyTargets.filter((c: any) => (c.health ?? c.stamina ?? 0) <= dmg).length;
    const friendlyKills = p2.battlefield.filter((s: any) => s.card && (s.card.health ?? s.card.stamina ?? 0) <= dmg && !s.card.hasFirstDamageShield).length;
    if (p2.battlefield.length > enemyTargets.length && friendlyKills > enemyKills) {
      return { score: 0, bestEnemyTargetId };
    }
  }

  // Score: 1 base point per enemy target, bonus +2 if any Guard is present
  let score = enemyTargets.length;
  const hasGuard = enemyTargets.some((e: any) => e.isFrontDeskGuard);
  if (hasGuard) score += 2;

  return { score, bestEnemyTargetId };
}

// ============================================================================
// INTERNAL HELPER: COMBAT TRADE & LETHAL EVALUATION (WORKSTREAMS A & B)
// ============================================================================

export interface AttackEvaluationResult {
  targetSlot: number | 'SUPERVISOR';
  isGuardTarget: boolean;
  score: number;
  reason: string;
}

/**
 * Evaluates the best legal attack declaration for a ready friendly unit on P2's battlefield.
 * Implements:
 * 1. Workstream A: Immediate direct Morale lethal prioritization.
 * 2. Workstream B: Basic combat trade evaluation to prevent clearly suicidal attacks.
 * 3. Fallback to direct Morale attack when character attacks are disadvantageous.
 * Returns null if no legal or tactically worthwhile attack exists (holds attacker on defense).
 */
export function evaluateAttackForUnit(
  attackerSlot: any,
  attackerSlotIdx: number,
  engineState: GameState,
  difficultyOrProfile: AIDifficulty | AIDifficultyProfile = 'TECHNOLOGIST'
): AttackEvaluationResult | null {
  const profile = typeof difficultyOrProfile === 'string'
    ? (AI_DIFFICULTY_PROFILES[difficultyOrProfile] || AI_DIFFICULTY_PROFILES.TECHNOLOGIST)
    : difficultyOrProfile;

  const attacker = attackerSlot.card || attackerSlot;
  const canAttack = attackerSlot.canAttack !== undefined ? attackerSlot.canAttack : !attacker.isExhausted;
  if (!attacker || !canAttack || attacker.stamina <= 0) {
    return null;
  }

  const legalTargets = getLegalAttackTargets(engineState, attacker.instanceId);
  if (!legalTargets) {
    return null;
  }

  const p1 = engineState.players.p1;
  const attackerEfficiency = attacker.efficiency || 0;

  // Heavy Rigging damage reduction check for attacker (ability-driven)
  const attackerAbilities =
    Array.isArray(attacker.abilities) && attacker.abilities.length > 0
      ? attacker.abilities
      : engineState.cardRegistry?.[attacker.cardDefId]?.abilities || [];
  const isAttackerHeavyRigging =
    attackerAbilities.some((a: any) => a.abilityId === 'ABILITY_HEAVY_RIGGING') &&
    !attacker.isSilenced;
  const attackerReduction = isAttackerHeavyRigging ? 1 : 0;

  // -------------------------------------------------------------------------
  // WORKSTREAM A: IMMEDIATE DIRECT MORALE LETHAL PRIORITIZATION
  // If we can legally attack Morale directly and our damage will win the match,
  // take the win immediately regardless of enemy characters on board.
  // (Enabled for Level 2+ Work Study through Level 6 THESIS Defence)
  // -------------------------------------------------------------------------
  const p1Health = p1.playerHealth ?? p1.morale;
  const canAttackPlayer = Boolean(legalTargets.canAttackMorale || legalTargets.canAttackPlayerHealth);
  if (profile.moraleLethalAwareness && canAttackPlayer && attackerEfficiency >= p1Health) {
    return {
      targetSlot: 'SUPERVISOR',
      isGuardTarget: false,
      score: 1000,
      reason: `Direct Player Health lethal (${attackerEfficiency} damage >= ${p1Health} Player Health).`,
    };
  }

  // -------------------------------------------------------------------------
  // LEVEL 1 FIRST YEAR: GREEDY ATTACK (Ignores counter-damage, hits lowest stamina)
  // -------------------------------------------------------------------------
  if (profile.id === 'FIRST_YEAR') {
    if (legalTargets.legalCharacterTargets.length > 0) {
      let lowestStaminaUnit = legalTargets.legalCharacterTargets[0];
      for (const tu of legalTargets.legalCharacterTargets) {
        if ((tu.card?.stamina || 99) < (lowestStaminaUnit.card?.stamina || 99)) {
          lowestStaminaUnit = tu;
        }
      }
      let targetSlotIdx = p1.battlefield.indexOf(lowestStaminaUnit);
      if (typeof lowestStaminaUnit.slotId === 'string' && lowestStaminaUnit.slotId.startsWith('slot_')) {
        const parsed = parseInt(lowestStaminaUnit.slotId.replace('slot_', ''), 10);
        if (!isNaN(parsed)) targetSlotIdx = parsed;
      }
      return {
        targetSlot: targetSlotIdx,
        isGuardTarget: legalTargets.isRestrictedByGuard || Boolean(lowestStaminaUnit.card?.isFrontDeskGuard),
        score: 10,
        reason: 'First Year greedy attack against lowest-stamina character.',
      };
    } else if (legalTargets.canAttackMorale) {
      return {
        targetSlot: 'SUPERVISOR',
        isGuardTarget: false,
        score: 5,
        reason: 'First Year fallback Player Health attack (no characters on board).',
      };
    }
    return null;
  }

  // -------------------------------------------------------------------------
  // WORKSTREAM B: COMBAT TRADE EVALUATION ACROSS LEGAL CHARACTER TARGETS
  // -------------------------------------------------------------------------
  let bestCharOption: AttackEvaluationResult | null = null;

  for (const targetUnit of legalTargets.legalCharacterTargets) {
    const defender = targetUnit.card;
    if (!defender || defender.stamina <= 0) continue;

    let targetSlotIdx = p1.battlefield.indexOf(targetUnit);
    if (typeof targetUnit.slotId === 'string' && targetUnit.slotId.startsWith('slot_')) {
      const parsed = parseInt(targetUnit.slotId.replace('slot_', ''), 10);
      if (!isNaN(parsed)) targetSlotIdx = parsed;
    }

    const defenderAbilities =
      Array.isArray(defender.abilities) && defender.abilities.length > 0
        ? defender.abilities
        : engineState.cardRegistry?.[defender.cardDefId]?.abilities || [];
    const isDefenderHeavyRigging =
      defenderAbilities.some((a: any) => a.abilityId === 'ABILITY_HEAVY_RIGGING') &&
      !defender.isSilenced;
    const defenderReduction = isDefenderHeavyRigging ? 1 : 0;

    const rawDamageDealt = Math.max(0, attackerEfficiency - defenderReduction);
    const defenderShielded = Boolean(defender.hasFirstDamageShield && rawDamageDealt > 0);
    const damageDealt = defenderShielded ? 0 : rawDamageDealt;

    const rawCounterDamage = Math.max(0, (defender.efficiency || 0) - attackerReduction);
    const defenderThorns = !defender.isSilenced && (
      defenderAbilities.some((a: any) => a.abilityId === 'ABILITY_HEAVY_FLIGHT_CASE') ||
      (defender.attachments || []).some((eq: any) => !eq.isSilenced && eq.abilities?.some((a: any) => a.abilityId === 'ABILITY_HEAVY_FLIGHT_CASE'))
    ) && damageDealt > 0 ? 1 : 0;
    const attackerShielded = Boolean(attacker.hasFirstDamageShield && (rawCounterDamage > 0 || defenderThorns > 0));
    const counterDamage = attackerShielded ? 0 : rawCounterDamage + (rawCounterDamage > 0 ? defenderThorns : 0);

    const defenderDies = !defenderShielded && defender.stamina <= damageDealt;
    const attackerDies = attacker.stamina <= counterDamage;
    const isGuard = legalTargets.isRestrictedByGuard || defender.isFrontDeskGuard;

    let tradeScore = 0;
    let reason = '';

    if (defenderDies && !attackerDies) {
      // Favorable trade: Destroys enemy, attacker survives
      tradeScore = 15 + (isGuard ? 5 : 0) + (defender.efficiency || 0);
      reason = `Favorable trade: destroys enemy ${isGuard ? 'Guard' : 'unit'} and survives.`;
    } else if (defenderDies && attackerDies) {
      // Mutual kill (1-for-1 trade)
      if (isGuard) {
        // Breaking an enemy Front Desk Guard is almost always tactically worthwhile
        tradeScore = 10;
        reason = 'Mutual trade: destroys enemy Front Desk Guard.';
      } else {
        // Compare costs and efficiency: only trade if equal or trading up
        const defenderValue = (defender.baseCost || 2) + (defender.efficiency || 0);
        const attackerValue = (attacker.baseCost || 2) + (attacker.efficiency || 0);
        if (defenderValue >= attackerValue) {
          tradeScore = 6 + (defenderValue - attackerValue);
          reason = 'Mutual trade: trades evenly or up in value.';
        } else {
          // Trading down (e.g. 5-cost into 1-cost) is unfavorable
          tradeScore = -4;
          reason = 'Unfavorable mutual trade: trades down in value.';
        }
      }
    } else if (!defenderDies && !attackerDies) {
      // Neither unit dies (attrition / harassment)
      if (defenderShielded) {
        tradeScore = attackerEfficiency <= 2 ? 4 : 2;
        reason = 'Pops enemy First-Damage Shield safely.';
      } else if (isGuard) {
        // Chipping Guard helps future attacks break through
        tradeScore = 4 + damageDealt;
        reason = `Chips enemy Guard for ${damageDealt} damage while surviving.`;
      } else {
        // Against non-guard, only attack if damage dealt exceeds counter-damage taken
        if (damageDealt > counterDamage) {
          tradeScore = 2 + (damageDealt - counterDamage);
          reason = `Favorable exchange against non-guard (${damageDealt} dealt vs ${counterDamage} taken).`;
        } else {
          tradeScore = -2;
          reason = 'Unfavorable non-guard trade (counter-damage >= damage dealt).';
        }
      }
    } else {
      // Attacker dies and defender survives
      if (!isGuard) {
        // Pure suicidal attack against non-guard: strictly rejected
        tradeScore = -10;
        reason = 'Suicidal attack: attacker dies and non-guard defender survives.';
      } else {
        // Against a Front Desk Guard: chipping the defensive shield is tactically worthwhile if dealing damage
        if (damageDealt > 0 || defenderShielded) {
          tradeScore = Math.max(2, 1 + damageDealt);
          reason = defenderShielded
            ? 'Shatters Guard First-Damage Shield.'
            : `Chipping enemy Front Desk Guard for ${damageDealt} damage.`;
        } else {
          tradeScore = -8;
          reason = 'Suicidal attack into Guard with 0 damage dealt.';
        }
      }
    }

    // #1 Double-Booked Rush (Trample excess overflow to enemy Supervisor) & #2 Cable Whip (Cleave splash)
    const attackerHasTrample = !attacker.isSilenced && (
      attackerAbilities.some((a: any) => a.abilityId === 'ABILITY_DOUBLE_BOOKED_RUSH') ||
      (attacker.attachments || []).some((eq: any) => !eq.isSilenced && eq.abilities?.some((a: any) => a.abilityId === 'ABILITY_DOUBLE_BOOKED_RUSH'))
    );
    if (attackerHasTrample && !defenderShielded && damageDealt > defender.stamina) {
      tradeScore += (damageDealt - defender.stamina) * 2;
    }
    const attackerHasCleave = !attacker.isSilenced && (
      attackerAbilities.some((a: any) => a.abilityId === 'ABILITY_CABLE_WHIP') ||
      (attacker.attachments || []).some((eq: any) => !eq.isSilenced && eq.abilities?.some((a: any) => a.abilityId === 'ABILITY_CABLE_WHIP'))
    );
    if (attackerHasCleave) {
      tradeScore += 2;
    }

    // #5 Coffee Run (Lifesteal): boost favorable attacks when AI Supervisor is damaged; prioritize removing enemy Coffee Run
    const attackerHasCoffeeRun =
      !attacker.isSilenced &&
      (attackerAbilities.some((a: any) => a.abilityId === 'ABILITY_COFFEE_RUN') ||
        (attacker.attachments || []).some((eq: any) => !eq.isSilenced && eq.abilities?.some((a: any) => a.abilityId === 'ABILITY_COFFEE_RUN')));
    const defenderHasCoffeeRun =
      !defender.isSilenced &&
      (defenderAbilities.some((a: any) => a.abilityId === 'ABILITY_COFFEE_RUN') ||
        (defender.attachments || []).some((eq: any) => !eq.isSilenced && eq.abilities?.some((a: any) => a.abilityId === 'ABILITY_COFFEE_RUN')));
    if (attackerHasCoffeeRun && damageDealt > 0) {
      const aiPlayer = engineState.players.p2;
      const p2CurHp = aiPlayer.playerHealth ?? aiPlayer.morale ?? 30;
      const p2MaxHp = aiPlayer.maxPlayerHealth ?? aiPlayer.maxMorale ?? 30;
      const missingHp = Math.max(0, p2MaxHp - p2CurHp);
      if (missingHp > 0) {
        tradeScore += Math.min(damageDealt, missingHp) * 1.5;
      }
    }
    if (defenderHasCoffeeRun && defenderDies) {
      tradeScore += 3;
    }

    if (!bestCharOption || tradeScore > bestCharOption.score) {
      bestCharOption = {
        targetSlot: targetSlotIdx,
        isGuardTarget: isGuard,
        score: tradeScore,
        reason,
      };
    }
  }

  // -------------------------------------------------------------------------
  // STEP 3: COMPARE BEST CHARACTER TARGET VS DIRECT MORALE ATTACK
  // -------------------------------------------------------------------------
  if (legalTargets.canAttackMorale) {
    // If all character attacks are unfavorable or suicidal (score <= 0):
    // Prioritize direct Morale attack instead of suicidal combat or passing!
    if (!bestCharOption || bestCharOption.score <= 0) {
      return {
        targetSlot: 'SUPERVISOR',
        isGuardTarget: false,
        score: 8 + attackerEfficiency,
        reason: `Direct Player Health attack chosen over unfavorable character trades (${attackerEfficiency} uncountered damage).`,
      };
    }

    // If opponent Player Health is low (<= 10), pressure Player Health unless character attack is an outright free kill
    const p1Hp = p1.playerHealth ?? p1.morale;
    if (p1Hp <= 10 && bestCharOption.score < 15) {
      return {
        targetSlot: 'SUPERVISOR',
        isGuardTarget: false,
        score: 12 + attackerEfficiency,
        reason: `Pressuring low opponent Player Health (${p1Hp} Player Health remaining).`,
      };
    }
  }

  // If best character option meets the difficulty trade evaluation threshold, choose it
  if (bestCharOption && bestCharOption.score >= profile.tradeEvaluationThreshold) {
    return bestCharOption;
  }

  // If direct Player Health attack is available, fallback to Player Health attack
  if (legalTargets.canAttackMorale || legalTargets.canAttackPlayerHealth) {
    return {
      targetSlot: 'SUPERVISOR',
      isGuardTarget: false,
      score: 5 + attackerEfficiency,
      reason: `Direct Player Health attack (${attackerEfficiency} damage).`,
    };
  }

  // No favorable attack and cannot attack Morale: hold the attacker!
  return null;
}

// ============================================================================
// INTERNAL HELPER: SCORE POLICY STRATEGIC VALUE
// ============================================================================

/**
 * Returns a numeric strategic value for a policy card based on its registered
 * abilities and current match context (board presence, spell opportunities,
 * opponent deployment room, and friendly Booking Queue state).
 * Higher = more valuable to AI (p2).
 */
export function scorePolicyValue(
  cardOrDefId: any,
  engineState?: GameState
): number {
  const cardDefId = typeof cardOrDefId === 'string' ? cardOrDefId : (cardOrDefId?.cardDefId || '');
  const cardAbilities: any[] =
    (typeof cardOrDefId === 'object' && Array.isArray(cardOrDefId?.abilities) && cardOrDefId.abilities.length > 0
      ? cardOrDefId.abilities
      : engineState?.cardRegistry?.[cardDefId]?.abilities) || [];

  const p1 = engineState?.players?.p1;
  const p2 = engineState?.players?.p2;
  const friendlyCount = Array.isArray(p2?.battlefield)
    ? p2.battlefield.filter((s: any) => s?.card && (s.card.stamina ?? s.card.health ?? 0) > 0).length
    : 0;
  const enemyCount = Array.isArray(p1?.battlefield)
    ? p1.battlefield.filter((s: any) => s?.card && (s.card.stamina ?? s.card.health ?? 0) > 0).length
    : 0;
  const friendlySpellsInHand = Array.isArray(p2?.hand)
    ? p2.hand.filter((c: any) => (c.cardType === 'INCIDENT' || c.cardType === 'POLICY') && c.cardDefId !== cardDefId).length
    : 0;

  if (cardAbilities.length === 0) {
    return 2;
  }

  let bestScore = -1;

  for (const ability of cardAbilities) {
    // 1. Strict Audit Checklist (opposing character deployment tax — never a Shift bonus for owner)
    if (
      ability.abilityId === 'ABILITY_STRICT_AUDIT' ||
      (ability.effectType === 'MODIFY_SHIFT' && ability.targetFilter === 'ALL_ENEMY_CHARACTERS')
    ) {
      // Higher value when opponent has open board slots to deploy into; lower if opponent board is nearly full
      const strictAuditScore = enemyCount >= 8 ? 2 : enemyCount <= 4 ? 5 : 4;
      bestScore = Math.max(bestScore, strictAuditScore);
      continue;
    }

    // 2. Executive Exemption (resolves front ticket in owner's Booking Queue)
    if (
      ability.abilityId === 'ABILITY_EXECUTIVE_EXEMPTION' ||
      (ability.effectType === 'DISRUPT_QUEUE' &&
        (ability.targetFilter === 'SELF' || ability.targetFilter === 'ALL_FRIENDLY_QUEUE'))
    ) {
      const queueLen = Array.isArray(p2?.queue) ? p2.queue.length : 0;
      const execScore = queueLen > 0 ? Math.min(5, 4 + (p2!.queue[0]?.remainingTurns ? 1 : 0)) : 1;
      bestScore = Math.max(bestScore, execScore);
      continue;
    }

    // 3. Rabbit in a Hat (ON_SPELL_CAST +1 Attack to friendly battlefield characters)
    if (
      ability.abilityId === 'ABILITY_RABBIT_IN_A_HAT' ||
      (ability.trigger === 'ON_SPELL_CAST' &&
        ability.effectType === 'BUFF_STAT' &&
        (ability.targetFilter === 'ALL_FRIENDLY_CHARACTERS' || ability.targetFilter === 'ANY_FRIENDLY_CHARACTER'))
    ) {
      const rabbitScore = 1 + Math.min(2, friendlyCount) + Math.min(2, friendlySpellsInHand);
      bestScore = Math.max(bestScore, rabbitScore);
      continue;
    }

    // 4. Generic ability-driven policy evaluation for imported & future cards
    if (ability.effectType === 'BUFF_STAT') {
      if (ability.targetFilter === 'ALL_CHARACTERS') {
        bestScore = Math.max(bestScore, friendlyCount > enemyCount ? 3 : 1);
      } else {
        bestScore = Math.max(bestScore, friendlyCount >= 2 ? 4 : 3);
      }
    } else if (ability.effectType === 'MODIFY_SHIFT' && ability.targetFilter === 'SELF') {
      bestScore = Math.max(bestScore, 4);
    } else if (
      ability.effectType === 'HEAL_PLAYER_HEALTH' ||
      ability.effectType === 'HEAL_MORALE'
    ) {
      const p2CurHp = p2?.playerHealth ?? p2?.morale ?? 30;
      const p2MaxHp = p2?.maxPlayerHealth ?? p2?.maxMorale ?? 30;
      bestScore = Math.max(bestScore, p2CurHp < p2MaxHp ? 3 : 1);
    } else if (
      ability.effectType === 'DRAW_CARDS' ||
      ability.effectType === 'HEAL_HEALTH' ||
      ability.effectType === 'HEAL_STAMINA'
    ) {
      bestScore = Math.max(bestScore, 3);
    } else if (
      ability.effectType === 'DAMAGE' ||
      ability.effectType === 'SILENCE_CHARACTER' ||
      ability.effectType === 'DESTROY_CHARACTER' ||
      ability.effectType === 'EXHAUST_CHARACTER' ||
      ability.effectType === 'RETURN_TO_HAND'
    ) {
      if (ability.targetFilter === 'ALL_WORK_STUDY') {
        const enemyWsCount = Array.isArray(p1?.battlefield)
          ? p1.battlefield.filter((s: any) => s?.card && (s.card.stamina ?? s.card.health ?? 0) > 0 && isWorkStudyCard(s.card)).length
          : 0;
        bestScore = Math.max(bestScore, enemyWsCount > 0 ? 4 : 0);
      } else {
        bestScore = Math.max(bestScore, enemyCount > 0 ? 4 : 2);
      }
    }
  }

  return bestScore >= 0 ? bestScore : 2;
}

// ============================================================================
// GETNE­XT AI ACTION (SINGLE PEEK — used by bridge for display)
// ============================================================================

/**
 * Determines the next prioritized action for the computer opponent (single peek):
 * 1. Advance through SHIFT_START to OPERATIONAL_ACTION if needed.
 * 2. In OPERATIONAL_ACTION:
 *    a. Deploy affordable character cards into open battlefield slots.
 *    b. Deploy equipment to valid friendly hosts.
 *    c. Enact policy cards when strategically worthwhile.
 *    d. Play incident cards against valid enemy targets.
 *    e. Declare legal attacks against enemy Guards or directly against Player 1 Morale.
 *    f. Submit high-cost unaffordable cards to Booking Queue.
 *    g. When no actions remain, conclude turn with END_TURN.
 */
export function getNextAIAction(
  controllerOrState: IAIGameController | GameState,
  difficultyOrProfile: AIDifficulty | AIDifficultyProfile = 'TECHNOLOGIST'
): AIActionStep {
  const profile = typeof difficultyOrProfile === 'string'
    ? (AI_DIFFICULTY_PROFILES[difficultyOrProfile] || AI_DIFFICULTY_PROFILES.TECHNOLOGIST)
    : difficultyOrProfile;

  let engineState: GameState | null = null;
  if ('players' in controllerOrState && 'currentTurn' in controllerOrState) {
    engineState = controllerOrState as GameState;
  } else {
    const controller = controllerOrState as IAIGameController;
    const isEngine = controller.isEngineBacked ? controller.isEngineBacked() : controller.isLiveMatch();
    if (!isEngine) {
      return { type: 'NOOP' };
    }
    engineState = controller.getEngineState();
  }

  if (!engineState || engineState.status !== 'ACTIVE' || engineState.activePlayerId !== 'p2') {
    return { type: 'NOOP' };
  }

  if (engineState.pendingDecision && engineState.pendingDecision.playerId === 'p2') {
    return { type: 'RESOLVE_DECISION', decisionType: engineState.pendingDecision.type };
  }

  if (engineState.currentPhase !== 'OPERATIONAL_ACTION') {
    return { type: 'ADVANCE_START' };
  }

  const p2 = engineState.players.p2;
  const p1 = engineState.players.p1;
  const p2DeployTax = calculateDeployTax(engineState, 'p2');

  // Immediate lethal check: once-per-turn Direct Strike (2 Shift -> 2 damage)
  const p1Health = p1.playerHealth ?? p1.morale;
  if (!p2.hasUsedDirectStrikeThisTurn && !p2.hasUsedOvertimeDrawThisTurn && p2.currentShift >= 2 && p1Health <= 2) {
    return { type: 'DIRECT_STRIKE' };
  }

  // -------------------------------------------------------------------------
  // SEQUENCE OPTIMIZATION (Levels 4-6 Coordinator, Dept Head, THESIS Defence)
  // Check high-value Policies or removal Incidents before deploying characters
  // -------------------------------------------------------------------------
  if (profile.sequenceOptimization && Array.isArray(p2.hand)) {
    // Check policy deployments first
    const affordablePolicies = p2.hand.filter(c =>
      c.cardType === 'POLICY' &&
      getEffectiveCardCost(c) <= p2.currentShift &&
      hasAllRequiredOnPlayTargets(c, engineState)
    );

    if (affordablePolicies.length > 0) {
      const currentPolicyScore = p2.activePolicy
        ? scorePolicyValue(p2.activePolicy, engineState)
        : -1;
      const bestPolicy = affordablePolicies
        .sort((a, b) => scorePolicyValue(b, engineState) - scorePolicyValue(a, engineState))[0];
      const bestPolicyScore = scorePolicyValue(bestPolicy, engineState);
      if (bestPolicyScore >= 4 && bestPolicyScore > currentPolicyScore) {
        return {
          type: 'PLAY_POLICY',
          cardInstanceId: bestPolicy.instanceId,
          cardDefId: bestPolicy.cardDefId,
        };
      }
    }

    // Check incident deployments before characters
    const affordableIncidents = p2.hand.filter(c =>
      c.cardType === 'INCIDENT' && getEffectiveCardCost(c) <= p2.currentShift
    );

    for (const incCard of affordableIncidents) {
      const { score } = scoreIncidentBenefit(incCard, engineState);
      if (score > 0) {
        return {
          type: 'PLAY_INCIDENT',
          cardInstanceId: incCard.instanceId,
          cardDefId: incCard.cardDefId,
        };
      }
    }
  }

  // 1. Check character deployments
  const occupiedSlots = new Set<number>();
  for (let i = 0; i < p2.battlefield.length; i++) {
    occupiedSlots.add(parseAISlotIndex(p2.battlefield[i], i));
  }

  const openSlots: number[] = [];
  for (let s = 0; s < MAX_BATTLEFIELD_CAPACITY; s++) {
    if (!occupiedSlots.has(s)) {
      openSlots.push(s);
    }
  }

  if (openSlots.length > 0 && Array.isArray(p2.hand)) {
    const affordableCharacters = p2.hand
      .filter(c =>
        c.cardType === 'CHARACTER' &&
        (getEffectiveCardCost(c) + p2DeployTax) <= p2.currentShift &&
        hasAllRequiredOnPlayTargets(c, engineState)
      )
      .sort((a, b) => {
        let scoreA = (a.efficiency || 0);
        let scoreB = (b.efficiency || 0);

        // Defensive weighting for Guard units when Morale is low or opponent is aggressive
        if (profile.defensivePriorityWeight > 1.0 && (p2.morale <= 15 || p1.battlefield.length >= 2)) {
          const isGuardA = a.isFrontDeskGuard || (a as any).keywords?.some((k: string) => k.toLowerCase().includes('guard'));
          const isGuardB = b.isFrontDeskGuard || (b as any).keywords?.some((k: string) => k.toLowerCase().includes('guard'));
          if (isGuardA) scoreA += 8 * profile.defensivePriorityWeight;
          if (isGuardB) scoreB += 8 * profile.defensivePriorityWeight;
        }

        return scoreB - scoreA;
      });

    if (affordableCharacters.length > 0) {
      const chosenChar = affordableCharacters[0];
      let targetSlot = openSlots[0];

      // Positional awareness: prioritize center desk (slot 2) for high-efficiency, Supervisor, or center/support units
      if (profile.positionalAwareness && openSlots.includes(2)) {
        const chosenAbilities =
          Array.isArray((chosenChar as any).abilities) && (chosenChar as any).abilities.length > 0
            ? (chosenChar as any).abilities
            : engineState.cardRegistry?.[chosenChar.cardDefId]?.abilities || [];
        const hasCenterOrSupportAbility = chosenAbilities.some(
          (a: any) =>
            a.abilityId === 'ABILITY_TELEPHOTO_ZOOM' ||
            a.effectType === 'HEAL_STAMINA' ||
            a.effectType === 'HEAL_HEALTH'
        );
        const isSupervisorUnit =
          Boolean((chosenChar as any).isSupervisor) ||
          (chosenChar as any).subtype === 'SUPERVISOR';
        if (chosenChar.efficiency >= 3 || isSupervisorUnit || hasCenterOrSupportAbility) {
          targetSlot = 2;
        }
      }

      return {
        type: 'PLAY_CARD',
        cardInstanceId: chosenChar.instanceId,
        cardDefId: chosenChar.cardDefId,
        targetSlot,
      };
    }
  }

  // 2. Check equipment deployments
  if (Array.isArray(p2.hand)) {
    const affordableEquipment = p2.hand.filter(c =>
      c.cardType === 'EQUIPMENT' &&
      getEffectiveCardCost(c) <= p2.currentShift &&
      hasAllRequiredOnPlayTargets(c, engineState)
    );

    for (const eqCard of affordableEquipment) {
      const validHosts = p2.battlefield.filter(
        (slot: any) => slot.card && slot.card.stamina > 0 &&
          (!Array.isArray(slot.card.attachments) || slot.card.attachments.length < 2)
      );
      if (validHosts.length > 0) {
        const bestHost = [...validHosts].sort(
          (a: any, b: any) => (b.card.stamina || 0) - (a.card.stamina || 0)
        )[0];
        const bestHostSlot = parseAISlotIndex(bestHost, p2.battlefield.indexOf(bestHost));
        return {
          type: 'PLAY_EQUIPMENT',
          cardInstanceId: eqCard.instanceId,
          cardDefId: eqCard.cardDefId,
          hostInstanceId: bestHost.card.instanceId,
          hostSlot: bestHostSlot >= 0 ? bestHostSlot : 0,
        };
      }
    }
  }

  // 3. Check policy deployments (skip low-utility 1-score policies such as empty-queue Executive Exemption or full-HP Vac Time)
  if (Array.isArray(p2.hand)) {
    const affordablePolicies = p2.hand.filter(c =>
      c.cardType === 'POLICY' &&
      getEffectiveCardCost(c) <= p2.currentShift &&
      hasAllRequiredOnPlayTargets(c, engineState)
    );

    if (affordablePolicies.length > 0) {
      const currentPolicyScore = p2.activePolicy
        ? scorePolicyValue(p2.activePolicy, engineState)
        : -1;
      const bestPolicy = affordablePolicies
        .sort((a, b) => scorePolicyValue(b, engineState) - scorePolicyValue(a, engineState))[0];
      const bestPolicyScore = scorePolicyValue(bestPolicy, engineState);
      if (bestPolicyScore >= 2 && bestPolicyScore > currentPolicyScore) {
        return {
          type: 'PLAY_POLICY',
          cardInstanceId: bestPolicy.instanceId,
          cardDefId: bestPolicy.cardDefId,
        };
      }
    }
  }

  // 4. Check incident deployments
  if (Array.isArray(p2.hand)) {
    const affordableIncidents = p2.hand.filter(c =>
      c.cardType === 'INCIDENT' && getEffectiveCardCost(c) <= p2.currentShift
    );

    for (const incCard of affordableIncidents) {
      const { score } = scoreIncidentBenefit(incCard, engineState);
      if (score > 0) {
        return {
          type: 'PLAY_INCIDENT',
          cardInstanceId: incCard.instanceId,
          cardDefId: incCard.cardDefId,
        };
      }
    }
  }

  // 5. Check legal attacks across all ready attackers on P2 battlefield using trade evaluation
  for (const readyAttacker of p2.battlefield) {
    const attackerSlotIdx = parseAISlotIndex(readyAttacker, p2.battlefield.indexOf(readyAttacker));

    const evalResult = evaluateAttackForUnit(readyAttacker, attackerSlotIdx, engineState, profile);
    if (evalResult && evalResult.score > 0) {
      return {
        type: 'ATTACK',
        attackerSlot: attackerSlotIdx,
        targetSlot: evalResult.targetSlot,
        isGuardTarget: evalResult.isGuardTarget,
      };
    }
  }

  // 6. Check Booking Queue submission for high-cost cards
  if (Array.isArray(p2.hand) && (p2.queue?.length ?? 0) < 3) {
    const p2CurHp = p2.playerHealth ?? p2.morale ?? 0;
    for (const card of p2.hand) {
      if ((card as any).canQueueDiscount === false) continue;
      if ((card as any).isToken === true) continue;
      const cardAbilities: any[] =
        Array.isArray(card.abilities) && card.abilities.length > 0
          ? card.abilities
          : engineState.cardRegistry?.[card.cardDefId]?.abilities || [];
      const selfCostAbility = cardAbilities.find(
        (a: any) => a.abilityId === 'ABILITY_DEADLINE_CRUNCH' || a.abilityId === 'ABILITY_OVERTIME_DRAW'
      );
      if (selfCostAbility && p2CurHp <= (selfCostAbility.secondaryValue ?? 2)) continue;
      const baseCost = card.baseCost;
      if (baseCost >= 3) {
        for (const d of [1, 2, 3]) {
          const qCost = calculateQueueCost(baseCost, d);
          const currentDeployCost = typeof card.currentCost === 'number' ? card.currentCost : baseCost;
          if (qCost <= p2.currentShift && (currentDeployCost > p2.currentShift || qCost < currentDeployCost)) {
            return {
              type: 'QUEUE_CARD',
              cardInstanceId: card.instanceId,
              cardDefId: card.cardDefId,
              queueDuration: d,
            };
          }
        }
      }
    }
  }

  // 6.4. OverTime Draw (5+ Shift capacity, 2 Shift -> 1 card, locks Direct Strike for turn)
  if (shouldAISpendForOvertimeDraw(p2, p1Health)) {
    return { type: 'OVERTIME_DRAW' };
  }

  // 6.5. Strategic non-lethal Direct Strike: use remaining 2+ Shift when no higher-priority play/queue remains
  if (!p2.hasUsedDirectStrikeThisTurn && !p2.hasUsedOvertimeDrawThisTurn && p2.currentShift >= 2) {
    return { type: 'DIRECT_STRIKE' };
  }

  // 7. No deployment, attack, or queue remaining: end turn
  return { type: 'END_TURN' };
}

/**
 * Executes a full computer opponent turn using deterministic decision hierarchy:
 * 1. Advance through SHIFT_START to OPERATIONAL_ACTION if needed.
 * 2. In OPERATIONAL_ACTION (priority order per iteration):
 *    A. Resolve any pending ABILITY_TARGET_SELECTION or EQUIPMENT_ATTACHMENT_SELECTION decisions.
 *    B. Deploy affordable CHARACTER cards into open battlefield slots.
 *    C. Deploy affordable EQUIPMENT cards to valid friendly hosts.
 *    D. Enact POLICY cards when strategically superior to current active policy.
 *    E. Play INCIDENT cards when valid enemy targets exist.
 *    F. Declare legal ATTACKS against enemy Guards or directly against Player 1 Morale.
 *    G. Submit high-cost cards to Booking Queue when affordable and beneficial.
 * 3. Advance phase through CLOCK_OUT to hand control back to Player 1.
 */
export function executeAIOpponentTurn(
  controller: IAIGameController,
  difficultyOrProfile: AIDifficulty | AIDifficultyProfile = 'TECHNOLOGIST'
): AITurnResult {
  const profile: AIDifficultyProfile =
    typeof difficultyOrProfile === 'string'
      ? (AI_DIFFICULTY_PROFILES[difficultyOrProfile] ?? AI_DIFFICULTY_PROFILES.TECHNOLOGIST)
      : difficultyOrProfile;

  const events: string[] = [];
  let actionsExecuted = 0;

  const isEngine = controller.isEngineBacked ? controller.isEngineBacked() : controller.isLiveMatch();
  if (!isEngine) {
    return { actionsExecuted: 0, events: ['Cannot run AI: No live match active.'], endedTurn: false };
  }

  const engineState = controller.getEngineState();
  if (!engineState) {
    return { actionsExecuted: 0, events: ['Cannot run AI: Engine state is null.'], endedTurn: false };
  }

  if (engineState.status !== 'ACTIVE') {
    return { actionsExecuted: 0, events: ['Cannot run AI: Match is not active.'], endedTurn: false };
  }

  if (engineState.activePlayerId !== 'p2') {
    return { actionsExecuted: 0, events: ['Cannot run AI: It is not Player 2 (Computer) turn.'], endedTurn: false };
  }

  // 1 & 2. Advance through SHIFT_START to OPERATIONAL_ACTION, resolving any arrival decisions
  let shiftStartCycles = 0;
  while (
    engineState.status === 'ACTIVE' &&
    engineState.activePlayerId === 'p2' &&
    engineState.currentPhase === 'SHIFT_START' &&
    shiftStartCycles++ < 15
  ) {
    // If a pending decision exists for AI, resolve it immediately
    if (engineState.pendingDecision && engineState.pendingDecision.playerId === 'p2') {
      const resolved = resolvePendingDecisionIfNeeded(controller, engineState, events);
      if (resolved) {
        actionsExecuted++;
        continue;
      }
      events.push(`AI cannot advance: Pending decision (${engineState.pendingDecision.type}) could not be resolved.`);
      return { actionsExecuted, events, endedTurn: false };
    }

    // If a decision exists for another player or is blocked, cannot advance
    if ((controller.getEngineState()?.pendingDecision ?? null) !== null) {
      const unres = controller.getEngineState()?.pendingDecision;
      events.push(`AI cannot advance: Pending decision (${unres?.type}) remains unresolved.`);
      return { actionsExecuted, events, endedTurn: false };
    }

    // Advance phase (this decrements the queue, triggers arrivals, and moves towards OPERATIONAL_ACTION)
    const advRes = controller.advancePhase();
    if (advRes && typeof advRes === 'object' && (advRes as any).success === false) {
      events.push(`AI failed to advance phase from SHIFT_START: ${(advRes as any).error}`);
      return { actionsExecuted, events, endedTurn: false };
    }
  }

  // Check if state changed or match ended
  if (engineState.status !== 'ACTIVE' || engineState.activePlayerId !== 'p2') {
    return { actionsExecuted, events, endedTurn: true };
  }

  // If still in SHIFT_START after loop, report failure
  if (engineState.currentPhase === 'SHIFT_START') {
    events.push('AI failed to transition from SHIFT_START to OPERATIONAL_ACTION within cycle budget.');
    return { actionsExecuted, events, endedTurn: false };
  }

  if (shiftStartCycles > 0 && engineState.currentPhase === 'OPERATIONAL_ACTION') {
    events.push('AI advanced from SHIFT_START to OPERATIONAL_ACTION.');
  }

  // 3. OPERATIONAL_ACTION Decision Loop
  if (engineState.currentPhase === 'OPERATIONAL_ACTION') {
    let loopCount = 0;

    while (loopCount < MAX_AI_ACTIONS_PER_TURN) {
      loopCount++;

      // Stop if match finished during actions
      if (engineState.status !== 'ACTIVE') {
        break;
      }

      // -----------------------------------------------------------------
      // Sub-Decision 0: Resolve any pending decisions for AI
      // -----------------------------------------------------------------
      if (engineState.pendingDecision && engineState.pendingDecision.playerId === 'p2') {
        const resolved = resolvePendingDecisionIfNeeded(controller, engineState, events);
        if (resolved) {
          actionsExecuted++;
          continue;
        }
        // Cannot resolve pending decision — break to avoid infinite loop
        events.push(`AI could not resolve pending decision (type: ${engineState.pendingDecision.type}). Skipping.`);
        break;
      }

      const p2 = engineState.players.p2;
      const p1 = engineState.players.p1;
      const p2DeployTax = calculateDeployTax(engineState, 'p2');
      let actionTakenInIteration = false;

      // -----------------------------------------------------------------
      // Sub-Decision A: Deploy Affordable Character Cards
      // -----------------------------------------------------------------
      const occupiedSlots = new Set<number>();
      for (let i = 0; i < p2.battlefield.length; i++) {
        occupiedSlots.add(parseAISlotIndex(p2.battlefield[i], i));
      }

      const openSlots: number[] = [];
      for (let s = 0; s < MAX_BATTLEFIELD_CAPACITY; s++) {
        if (!occupiedSlots.has(s)) {
          openSlots.push(s);
        }
      }

      if (openSlots.length > 0 && Array.isArray(p2.hand)) {
        const affordableCharacters = p2.hand
          .filter(c =>
            c.cardType === 'CHARACTER' &&
            (getEffectiveCardCost(c) + p2DeployTax) <= p2.currentShift &&
            hasAllRequiredOnPlayTargets(c, engineState)
          )
          .sort((a, b) => (b.efficiency || 0) - (a.efficiency || 0));

        if (affordableCharacters.length > 0) {
          const cardToPlay = affordableCharacters[0];
          const targetSlot = openSlots[0];

          const playSuccess = controller.playCard(cardToPlay.instanceId, targetSlot);
          if (playSuccess) {
            actionsExecuted++;
            actionTakenInIteration = true;
            events.push(`AI played character ${cardToPlay.cardDefId} to slot ${targetSlot}.`);

            // Resolve any pending decision triggered by this deployment
            if (engineState.pendingDecision && engineState.pendingDecision.playerId === 'p2') {
              resolvePendingDecisionIfNeeded(controller, engineState, events);
            }

            continue;
          }
        }
      }

      // -----------------------------------------------------------------
      // Sub-Decision B: Deploy Affordable Equipment Cards
      // -----------------------------------------------------------------
      if (!actionTakenInIteration && Array.isArray(p2.hand)) {
        const affordableEquipment = p2.hand.filter(c => {
          const cost = typeof c.currentCost === 'number' ? c.currentCost : c.baseCost;
          return c.cardType === 'EQUIPMENT' && cost <= p2.currentShift && hasAllRequiredOnPlayTargets(c, engineState);
        });

        for (const eqCard of affordableEquipment) {
          // Find friendly battlefield characters that can receive equipment
          const validHosts = p2.battlefield.filter(
            (slot: any) => slot.card && slot.card.stamina > 0 &&
              (!Array.isArray(slot.card.attachments) || slot.card.attachments.length < 2)
          );

          if (validHosts.length === 0) continue;

          // Prefer highest-stamina host (frontliner with most durability)
          const bestHost = [...validHosts].sort(
            (a: any, b: any) => (b.card.stamina || 0) - (a.card.stamina || 0)
          )[0];

          // Find host slot index
          let hostSlotIdx = p2.battlefield.indexOf(bestHost);
          if (typeof bestHost.slotId === 'string' && bestHost.slotId.startsWith('slot_')) {
            const parsed = parseInt(bestHost.slotId.replace('slot_', ''), 10);
            if (!isNaN(parsed)) hostSlotIdx = parsed;
          }

          const playSuccess = controller.playCard(eqCard.instanceId, hostSlotIdx, bestHost.card.instanceId);
          if (playSuccess) {
            actionsExecuted++;
            actionTakenInIteration = true;
            events.push(`AI equipped ${eqCard.cardDefId} to ${bestHost.card.instanceId} in slot ${hostSlotIdx}.`);

            // Resolve any pending attachment selection decision
            if (engineState.pendingDecision && engineState.pendingDecision.playerId === 'p2') {
              resolvePendingDecisionIfNeeded(controller, engineState, events);
            }
            break;
          }
        }

        if (actionTakenInIteration) continue;
      }

      // -----------------------------------------------------------------
      // Sub-Decision C: Enact Policy Cards
      // -----------------------------------------------------------------
      if (!actionTakenInIteration && Array.isArray(p2.hand)) {
        const affordablePolicies = p2.hand.filter(c =>
          c.cardType === 'POLICY' &&
          getEffectiveCardCost(c) <= p2.currentShift &&
          hasAllRequiredOnPlayTargets(c, engineState)
        );

        if (affordablePolicies.length > 0) {
          const currentPolicyScore = p2.activePolicy
            ? scorePolicyValue(p2.activePolicy, engineState)
            : -1;

          const bestPolicy = affordablePolicies.sort(
            (a, b) => scorePolicyValue(b, engineState) - scorePolicyValue(a, engineState)
          )[0];

          const bestPolicyScore = scorePolicyValue(bestPolicy, engineState);
          if (bestPolicyScore >= 2 && bestPolicyScore > currentPolicyScore) {
            const playSuccess = controller.playCard(bestPolicy.instanceId, 0);
            if (playSuccess) {
              actionsExecuted++;
              actionTakenInIteration = true;
              events.push(`AI enacted policy ${bestPolicy.cardDefId} (score: ${bestPolicyScore}).`);

              // Handle any pending decision triggered by policy ability
              if (engineState.pendingDecision && engineState.pendingDecision.playerId === 'p2') {
                resolvePendingDecisionIfNeeded(controller, engineState, events);
              }

              continue;
            }
          }
        }
      }

      // -----------------------------------------------------------------
      // Sub-Decision D: Play Incident Cards
      // -----------------------------------------------------------------
      if (!actionTakenInIteration && Array.isArray(p2.hand)) {
        const affordableIncidents = p2.hand.filter(c => {
          const cost = typeof c.currentCost === 'number' ? c.currentCost : c.baseCost;
          return c.cardType === 'INCIDENT' && cost <= p2.currentShift;
        });

        for (const incCard of affordableIncidents) {
          const { score, bestEnemyTargetId } = scoreIncidentBenefit(incCard, engineState);
          if (score === 0) continue; // No valid targets; skip

          const playSuccess = controller.playCard(incCard.instanceId, 0);
          if (playSuccess) {
            actionsExecuted++;
            actionTakenInIteration = true;
            events.push(`AI played incident ${incCard.cardDefId} (target benefit score: ${score}).`);

            // Resolve the ability target selection triggered by the incident
            if (engineState.pendingDecision && engineState.pendingDecision.playerId === 'p2') {
              const dec = engineState.pendingDecision;
              if (dec.type === 'ABILITY_TARGET_SELECTION') {
                // Try the pre-computed best enemy target first
                let resolved = false;
                if (bestEnemyTargetId && typeof controller.resolvePendingDecision === 'function') {
                  resolved = controller.resolvePendingDecision(bestEnemyTargetId);
                  if (resolved) {
                    events.push(`AI resolved incident target with enemy ${bestEnemyTargetId}.`);
                  }
                }
                // Fallback: pick first allowed target
                if (!resolved) {
                  resolvePendingDecisionIfNeeded(controller, engineState, events);
                }
              } else {
                resolvePendingDecisionIfNeeded(controller, engineState, events);
              }
            }
            break;
          }
        }

        if (actionTakenInIteration) continue;
      }

      // -----------------------------------------------------------------
      // Sub-Decision E: Declare Legal Attacks (Trade & Lethal Evaluated)
      // -----------------------------------------------------------------
      for (const readyAttacker of p2.battlefield) {
        let attackerSlotIdx = p2.battlefield.indexOf(readyAttacker);
        if (typeof readyAttacker.slotId === 'string' && readyAttacker.slotId.startsWith('slot_')) {
          const parsed = parseInt(readyAttacker.slotId.replace('slot_', ''), 10);
          if (!isNaN(parsed)) attackerSlotIdx = parsed;
        }

        const evalResult = evaluateAttackForUnit(readyAttacker, attackerSlotIdx, engineState, profile);
        if (evalResult && evalResult.score > 0) {
          const attackSuccess = controller.executeAttack(attackerSlotIdx, evalResult.targetSlot);
          if (attackSuccess) {
            actionsExecuted++;
            actionTakenInIteration = true;
            if (evalResult.targetSlot === 'SUPERVISOR') {
              events.push(`AI slot ${attackerSlotIdx} attacked Player 1's Player Health directly (${evalResult.reason}).`);
            } else {
              events.push(`AI slot ${attackerSlotIdx} attacked enemy ${evalResult.isGuardTarget ? 'Guard' : 'unit'} in slot ${evalResult.targetSlot} (${evalResult.reason}).`);
            }
            break; // Re-evaluate state after attacking
          }
        }
      }

      if (actionTakenInIteration) continue;

      // -----------------------------------------------------------------
      // Sub-Decision F: Submit Cards to Booking Queue
      // -----------------------------------------------------------------
      if (!actionTakenInIteration && Array.isArray(p2.hand) && typeof controller.queueCard === 'function') {
        const queueCapacityAvailable = (p2.queue?.length ?? 0) < 3;

        if (queueCapacityAvailable) {
          const p2CurHp = p2.playerHealth ?? p2.morale ?? 0;
          // Find candidates: baseCost >= 3 (and queue-eligible) that AI cannot afford to deploy now or where queueing is beneficial
          for (const card of p2.hand) {
            if ((card as any).canQueueDiscount === false) continue;
            if ((card as any).isToken === true) continue;
            const cardAbilities: any[] =
              Array.isArray(card.abilities) && card.abilities.length > 0
                ? card.abilities
                : engineState.cardRegistry?.[card.cardDefId]?.abilities || [];
            const selfCostAbility = cardAbilities.find(
              (a: any) => a.abilityId === 'ABILITY_DEADLINE_CRUNCH' || a.abilityId === 'ABILITY_OVERTIME_DRAW'
            );
            if (selfCostAbility && p2CurHp <= (selfCostAbility.secondaryValue ?? 2)) continue;
            const baseCost = card.baseCost;
            if (baseCost < 3) continue;

            const currentDeployCost = typeof card.currentCost === 'number' ? card.currentCost : baseCost;

            // Find shortest affordable queue duration (1 to 3 turns)
            let chosenDuration: number | null = null;
            for (const d of [1, 2, 3]) {
              const qCost = calculateQueueCost(baseCost, d);
              if (qCost <= p2.currentShift) {
                // If we cannot afford to deploy directly, or if queued cost saves shift
                if (currentDeployCost > p2.currentShift || qCost < currentDeployCost) {
                  chosenDuration = d;
                  break;
                }
              }
            }

            if (chosenDuration !== null) {
              const queued = controller.queueCard(card.instanceId, chosenDuration);
              if (queued) {
                actionsExecuted++;
                actionTakenInIteration = true;
                events.push(`AI submitted ${card.cardDefId} to Booking Queue for ${chosenDuration} turn(s).`);
                break;
              }
            }
          }
        }
      }

      // If no action taken in this full iteration, consider OverTime Draw or strategic Direct Strike before ending turn
      if (!actionTakenInIteration) {
        const p1CurHealth = engineState.players.p1.playerHealth ?? engineState.players.p1.morale;
        if (
          typeof controller.overtimeDraw === 'function' &&
          shouldAISpendForOvertimeDraw(p2, p1CurHealth) &&
          engineState.status === 'ACTIVE'
        ) {
          if (controller.overtimeDraw()) {
            actionsExecuted++;
            actionTakenInIteration = true;
            events.push('AI used OverTime Draw (-2 Shift -> +1 card).');
            continue;
          }
        }
        if (
          typeof controller.directStrike === 'function' &&
          !p2.hasUsedDirectStrikeThisTurn &&
          !p2.hasUsedOvertimeDrawThisTurn &&
          p2.currentShift >= 2 &&
          engineState.status === 'ACTIVE'
        ) {
          if (controller.directStrike()) {
            actionsExecuted++;
            actionTakenInIteration = true;
            events.push('AI executed Direct Strike (-2 Player Health).');
            continue;
          }
        }
        break;
      }
    }

    // 3. Conclude Operational Action Phase & End Turn
    if (engineState.status !== 'ACTIVE') {
      return { actionsExecuted, events, endedTurn: true };
    }

    if (engineState.status === 'ACTIVE' && engineState.activePlayerId === 'p2' && engineState.currentPhase === 'OPERATIONAL_ACTION') {
      controller.advancePhase();
      events.push('AI ended turn and passed to Player 1.');
      return { actionsExecuted, events, endedTurn: true };
    }
  }

  return { actionsExecuted, events, endedTurn: engineState.status !== 'ACTIVE' || (engineState.activePlayerId as string) === 'p1' };
}
