/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 2B: Centralized Combat & Damage Resolution Engine
 * 
 * Implements authoritative combat rules from FINALIZED_COMBAT_RULES.md:
 * 1. Attack Declaration & Targeting laws.
 * 2. Front Desk Guard mandatory targeting & priority enforcement.
 * 3. Infiltration keyword (ignores Front Desk Guard).
 * 4. Rush vs First Responder turn-1 targeting restrictions.
 * 5. Simultaneous damage calculation and assignment.
 * 6. Persistent damage and ablative Stamina Buffer integration.
 * 7. State-Based Action sweep (clocking out to Breakroom at <= 0 Stamina).
 * 8. Direct Morale damage & Rule 1.4 mutual defeat resolution.
 * 9. Interactive pending decision targeting pipeline.
 * 
 * Pure TypeScript — Deterministic and UI-Independent
 */

import {
  GameState,
  PlayerId,
  CharacterSlot,
  CardInstance,
  CombatTarget,
  PendingCombatTargetDecision,
  PendingCombatTargetOption,
  isOperationSuspended,
  consumeFirstDamageShield
} from './state.js';
import { evaluateStateBasedActions } from './turn_manager.js';
import { ActionErrorCode } from './actions.js';
import { dispatchTriggers, resetAbilityExecutionBudget } from './abilities.js';

export interface LegalAttackTargets {
  attacker: CharacterSlot;
  canAttackPlayerHealth?: boolean;
  canAttackMorale: boolean;
  legalCharacterTargets: CharacterSlot[];
  isRestrictedByGuard: boolean;
}

export interface AttackValidationResult {
  valid: boolean;
  code?: ActionErrorCode;
  message?: string;
}

export interface CombatExecutionResult {
  success: boolean;
  code?: ActionErrorCode;
  error?: string;
  attackerDamageDealt: number;
  defenderDamageDealt: number;
  attackerDied: boolean;
  defenderDied: boolean;
  moraleDamageDealt: number;
  events: string[];
}

/**
 * Calculates all legal attack targets for a ready character slot.
 * Enforces Front Desk Guard priority, Infiltration, Rush, and First Responder rules.
 */
export function getLegalAttackTargets(state: GameState, attackerInstanceId: string): LegalAttackTargets | null {
  const activePlayer = state.players[state.activePlayerId];
  const opponentId: PlayerId = state.activePlayerId === 'p1' ? 'p2' : 'p1';
  const opponent = state.players[opponentId];

  const attackerSlot = activePlayer.battlefield.find(s => s.card.instanceId === attackerInstanceId);
  if (!attackerSlot || !attackerSlot.canAttack) {
    return null;
  }

  // Active Front Desk Guards on defending board
  const activeGuards = opponent.battlefield.filter(
    s => s.card.isFrontDeskGuard && s.card.stamina > 0
  );

  const hasInfiltration = !!attackerSlot.card.isInfiltration;
  const isDeployTurn = attackerSlot.enteredTurn === state.currentTurn;

  // Turn 1 deploy attack laws:
  // - First Responder can attack anything (characters or Morale)
  // - Rush can attack characters only (cannot attack Morale)
  // - Others cannot attack on deploy turn (summoning sickness)
  let eligibleForMorale = true;
  if (isDeployTurn) {
    if (attackerSlot.card.isFirstResponder) {
      eligibleForMorale = true;
    } else if (attackerSlot.card.isRush) {
      eligibleForMorale = false; // Rush cannot attack Morale on deploy turn
    } else {
      return null; // Cannot attack at all
    }
  }

  if (activeGuards.length > 0 && !hasInfiltration) {
    // Guards present: attacker without Infiltration MUST target one of the guards
    return {
      attacker: attackerSlot,
      canAttackPlayerHealth: false,
      canAttackMorale: false,
      legalCharacterTargets: activeGuards,
      isRestrictedByGuard: true
    };
  }

  // No guards OR attacker has Infiltration
  return {
    attacker: attackerSlot,
    canAttackPlayerHealth: eligibleForMorale,
    canAttackMorale: eligibleForMorale,
    legalCharacterTargets: opponent.battlefield.filter(s => (s.card.health ?? s.card.stamina) > 0),
    isRestrictedByGuard: false
  };
}

/**
 * Validates whether a declared attack against a specific target is strictly legal.
 */
export function validateAttack(
  state: GameState,
  attackerInstanceId: string,
  target: CombatTarget
): AttackValidationResult {
  if (state.status !== 'ACTIVE') {
    return {
      valid: false,
      code: 'MATCH_NOT_ACTIVE',
      message: 'Attack rejected: Match is not active.'
    };
  }

  if (state.currentPhase !== 'OPERATIONAL_ACTION') {
    return {
      valid: false,
      code: 'INVALID_PHASE',
      message: `Attack rejected: Attacks may only be declared during OPERATIONAL_ACTION (current: ${state.currentPhase}).`
    };
  }

  if (state.pendingDecision !== null) {
    return {
      valid: false,
      code: 'PENDING_DECISION_REQUIRED',
      message: `Attack rejected: Must resolve pending decision (${state.pendingDecision.type}) first.`
    };
  }

  if (isOperationSuspended(state)) {
    return {
      valid: false,
      code: 'PENDING_DECISION_REQUIRED',
      message: 'Attack rejected: Current game operation is suspended and must complete before performing new actions.'
    };
  }

  const activePlayer = state.players[state.activePlayerId];
  const attackerSlot = activePlayer.battlefield.find(s => s.card.instanceId === attackerInstanceId);

  if (!attackerSlot) {
    return {
      valid: false,
      code: 'INVALID_TARGET',
      message: 'Attacking character is not on the active player\'s battlefield.'
    };
  }

  if (!attackerSlot.canAttack) {
    return {
      valid: false,
      code: 'ATTACKER_NOT_READY',
      message: `Attacking character ${attackerSlot.card.cardDefId} is exhausted or has summoning sickness.`
    };
  }

  const legalTargets = getLegalAttackTargets(state, attackerInstanceId);
  if (!legalTargets) {
    return {
      valid: false,
      code: 'ATTACKER_NOT_READY',
      message: `Attacking character ${attackerSlot.card.cardDefId} cannot attack this turn.`
    };
  }

  const opponentId: PlayerId = state.activePlayerId === 'p1' ? 'p2' : 'p1';

  if (target.type === 'MORALE' || target.type === 'PLAYER_HEALTH') {
    if (target.targetPlayerId !== opponentId) {
      return {
        valid: false,
        code: 'INVALID_TARGET',
        message: 'Cannot attack friendly Player Health.'
      };
    }

    if (legalTargets.isRestrictedByGuard) {
      return {
        valid: false,
        code: 'TARGET_PROTECTED_BY_GUARD',
        message: 'Cannot attack Player Health directly: Opponent controls active Front Desk Guard(s).'
      };
    }

    if (!legalTargets.canAttackMorale && !legalTargets.canAttackPlayerHealth) {
      return {
        valid: false,
        code: 'ATTACKER_CANNOT_ATTACK_MORALE',
        message: `Character ${attackerSlot.card.cardDefId} (Rush) cannot attack Player Health on the turn it enters the battlefield.`
      };
    }

    return { valid: true };
  }

  if (target.type === 'CHARACTER') {
    const opponent = state.players[opponentId];
    const targetSlot = opponent.battlefield.find(s => s.card.instanceId === target.characterInstanceId);

    if (!targetSlot || (targetSlot.card.health ?? targetSlot.card.stamina) <= 0) {
      return {
        valid: false,
        code: 'TARGET_NOT_FOUND',
        message: 'Target character does not exist or has already clocked out.'
      };
    }

    const isLegalTarget = legalTargets.legalCharacterTargets.some(
      s => s.card.instanceId === target.characterInstanceId
    );

    if (!isLegalTarget) {
      if (legalTargets.isRestrictedByGuard) {
        return {
          valid: false,
          code: 'TARGET_PROTECTED_BY_GUARD',
          message: `Cannot target ${targetSlot.card.cardDefId}: Opponent controls Front Desk Guard(s) that must be targeted first.`
        };
      }
      return {
        valid: false,
        code: 'INVALID_TARGET',
        message: `Target character ${targetSlot.card.cardDefId} is not a legal combat target.`
      };
    }

    return { valid: true };
  }

  return {
    valid: false,
    code: 'ILLEGAL_ACTION',
    message: 'Unknown attack target format.'
  };
}

/**
 * Executes an attack atomically:
 * - Calculates simultaneous combat damage.
 * - Applies persistent damage to characters or opponent Morale.
 * - Exhausts the attacking character (`canAttack = false`).
 * - Executes State-Based Actions sweep (clocking out 0-stamina units).
 * - Checks victory/loss conditions.
 */
export function executeAttack(
  state: GameState,
  attackerInstanceId: string,
  target: CombatTarget
): CombatExecutionResult {
  const validation = validateAttack(state, attackerInstanceId, target);
  if (!validation.valid) {
    return {
      success: false,
      code: validation.code,
      error: validation.message,
      attackerDamageDealt: 0,
      defenderDamageDealt: 0,
      attackerDied: false,
      defenderDied: false,
      moraleDamageDealt: 0,
      events: []
    };
  }

  const events: string[] = [];
  const activePlayer = state.players[state.activePlayerId];
  const opponentId: PlayerId = state.activePlayerId === 'p1' ? 'p2' : 'p1';
  const opponent = state.players[opponentId];

  const attackerSlot = activePlayer.battlefield.find(s => s.card.instanceId === attackerInstanceId)!;
  const attackerCard = attackerSlot.card;

  // Exhaust attacker and record attack declaration
  attackerSlot.canAttack = false;
  attackerSlot.hasAttackedThisTurn = true;

  resetAbilityExecutionBudget();

  // Dispatch START_OF_COMBAT triggers (e.g. Acting Student)
  const startCombatRes = dispatchTriggers(state, 'START_OF_COMBAT', {
    trigger: 'START_OF_COMBAT',
    sourceInstanceId: attackerCard.instanceId,
    sourcePlayerId: activePlayer.id,
    attackerSlot
  });
  events.push(...startCombatRes.events);

  const attackTriggerRes = dispatchTriggers(state, 'ON_ATTACK', {
    trigger: 'ON_ATTACK',
    sourceInstanceId: attackerCard.instanceId,
    sourcePlayerId: activePlayer.id,
    attackerSlot
  });
  events.push(...attackTriggerRes.events);

  if (attackTriggerRes.pendingDecisionCreated || state.pendingDecision !== null || (state.pendingTriggerQueue && state.pendingTriggerQueue.length > 0)) {
    state.pendingContinuation = {
      type: 'CONTINUE_COMBAT',
      playerId: activePlayer.id,
      attackerInstanceId,
      target,
      stage: 'AWAITING_ON_ATTACK'
    };
    state.historyLog.push(...events);
    return {
      success: true,
      attackerDamageDealt: 0,
      defenderDamageDealt: 0,
      attackerDied: false,
      defenderDied: false,
      moraleDamageDealt: 0,
      events
    };
  }

  return completeSuspendedCombat(state, attackerInstanceId, target, events);
}

export function hasActiveCombatAbility(card: CardInstance, abilityId: string): boolean {
  if (card.isSilenced) return false;
  if (card.abilities?.some((a: any) => a.abilityId === abilityId)) {
    return true;
  }
  if (card.attachments?.some((eq) => !eq.isSilenced && eq.abilities?.some((a: any) => a.abilityId === abilityId))) {
    return true;
  }
  return false;
}

export function getIncomingDamageReduction(card: CardInstance): number {
  if (card.isSilenced) return 0;
  if (
    card.abilities?.some((a: any) => a.name === 'Heavy Rigging' || a.abilityId === 'ABILITY_HEAVY_RIGGING') ||
    card.activeKeywords?.includes('Sandbag Mastery')
  ) {
    return 1;
  }
  return 0;
}

/**
 * Completes suspended or immediate combat damage application and State-Based Actions sweep.
 */
export function completeSuspendedCombat(
  state: GameState,
  attackerInstanceId: string,
  target: CombatTarget,
  accumulatedEvents: string[] = []
): CombatExecutionResult {
  state.pendingContinuation = null;
  const events: string[] = accumulatedEvents;
  const activePlayer = state.players[state.activePlayerId];
  const opponentId: PlayerId = state.activePlayerId === 'p1' ? 'p2' : 'p1';
  const opponent = state.players[opponentId];

  const attackerSlot = activePlayer.battlefield.find(s => s.card.instanceId === attackerInstanceId);
  if (!attackerSlot || attackerSlot.card.stamina <= 0) {
    events.push(`Attacker (${attackerInstanceId}) is no longer able to complete combat.`);
    state.historyLog.push(...events);
    return {
      success: true,
      attackerDamageDealt: 0,
      defenderDamageDealt: 0,
      attackerDied: true,
      defenderDied: false,
      moraleDamageDealt: 0,
      events
    };
  }

  const attackerCard = attackerSlot.card;
  let attackerDamageDealt = 0;
  let defenderDamageDealt = 0;
  let attackerDied = false;
  let defenderDied = false;
  let moraleDamageDealt = 0;

  if (target.type === 'MORALE' || target.type === 'PLAYER_HEALTH') {
    moraleDamageDealt = Math.max(0, attackerCard.attack ?? attackerCard.efficiency);
    const prevHealth = opponent.playerHealth ?? opponent.morale;
    opponent.playerHealth = Math.max(0, prevHealth - moraleDamageDealt);
    opponent.morale = opponent.playerHealth;

    events.push(
      `${attackerCard.cardDefId} (${attackerCard.instanceId}) attacked Player ${opponentId.toUpperCase()}'s Player Health directly for ${moraleDamageDealt} damage. (Player Health: ${opponent.playerHealth})`
    );

    // #5 Coffee Run (Lifesteal on direct Supervisor attack)
    if (moraleDamageDealt > 0 && hasActiveCombatAbility(attackerCard, 'ABILITY_COFFEE_RUN')) {
      const curOwnerHp = activePlayer.playerHealth ?? activePlayer.morale;
      const maxOwnerHp = activePlayer.maxPlayerHealth ?? activePlayer.maxMorale ?? 30;
      const nextOwnerHp = Math.min(maxOwnerHp, curOwnerHp + moraleDamageDealt);
      const healed = nextOwnerHp - curOwnerHp;
      activePlayer.playerHealth = nextOwnerHp;
      activePlayer.morale = nextOwnerHp;
      if (healed > 0) {
        events.push(`Ability [Coffee Run] restored ${healed} Player Health to Player ${activePlayer.id.toUpperCase()} (Player Health: ${nextOwnerHp}).`);
      }
    }
  } else {
    // Character-versus-character combat
    const defenderIdx = opponent.battlefield.findIndex(s => s.card.instanceId === target.characterInstanceId);
    const defenderSlot = defenderIdx >= 0 ? opponent.battlefield[defenderIdx] : undefined;
    if (!defenderSlot || (defenderSlot.card.health ?? defenderSlot.card.stamina) <= 0) {
      events.push(`Target character (${target.characterInstanceId}) is no longer on battlefield.`);
    } else {
      const defenderCard = defenderSlot.card;

      attackerDamageDealt = Math.max(0, attackerCard.attack ?? attackerCard.efficiency);
      defenderDamageDealt = Math.max(0, defenderCard.attack ?? defenderCard.efficiency);

      const defenderReduction = getIncomingDamageReduction(defenderCard);
      const attackerReduction = getIncomingDamageReduction(attackerCard);

      let effectiveDamageToDefender = Math.max(0, attackerDamageDealt - defenderReduction);
      let effectiveDamageToAttacker = Math.max(0, defenderDamageDealt - attackerReduction);

      if (defenderCard.hasFirstDamageShield && effectiveDamageToDefender > 0) {
        consumeFirstDamageShield(defenderCard);
        effectiveDamageToDefender = 0;
        events.push(`Successful scan (Divine Lanyard) absorbed all incoming combat damage to ${defenderCard.cardDefId}!`);
      }

      if (attackerCard.hasFirstDamageShield && effectiveDamageToAttacker > 0) {
        consumeFirstDamageShield(attackerCard);
        effectiveDamageToAttacker = 0;
        events.push(`Successful scan (Divine Lanyard) absorbed all incoming combat damage to ${attackerCard.cardDefId}!`);
      }

      if (effectiveDamageToDefender > 0) {
        defenderCard.damageTakenThisShift = (defenderCard.damageTakenThisShift || 0) + effectiveDamageToDefender;
      }
      if (effectiveDamageToAttacker > 0) {
        attackerCard.damageTakenThisShift = (attackerCard.damageTakenThisShift || 0) + effectiveDamageToAttacker;
      }

      events.push(
        `${attackerCard.cardDefId} (Atk ${attackerDamageDealt}/HP ${attackerCard.health ?? attackerCard.stamina}) engaged ${defenderCard.cardDefId} (Atk ${defenderDamageDealt}/HP ${defenderCard.health ?? defenderCard.stamina}) in combat.`
      );

      // Simultaneous damage calculation and application
      const defCur = defenderCard.health ?? defenderCard.stamina;
      defenderCard.health = Math.max(0, defCur - effectiveDamageToDefender);
      defenderCard.stamina = defenderCard.health;

      const atkCur = attackerCard.health ?? attackerCard.stamina;
      attackerCard.health = Math.max(0, atkCur - effectiveDamageToAttacker);
      attackerCard.stamina = attackerCard.health;

      events.push(
        `Combat damage assigned simultaneously: ${defenderCard.cardDefId} took ${effectiveDamageToDefender} damage${defenderReduction > 0 ? ` (${defenderReduction} absorbed by Heavy Rigging)` : ''} (Remaining Health: ${defenderCard.health}); ${attackerCard.cardDefId} took ${effectiveDamageToAttacker} damage${attackerReduction > 0 ? ` (${attackerReduction} absorbed by Heavy Rigging)` : ''} (Remaining Health: ${attackerCard.health}).`
      );

      // #1 Double-Booked Rush (Trample / Overwhelm excess damage to enemy Supervisor)
      if (effectiveDamageToDefender > defCur && hasActiveCombatAbility(attackerCard, 'ABILITY_DOUBLE_BOOKED_RUSH')) {
        const overflowDmg = effectiveDamageToDefender - defCur;
        const prevOppHp = opponent.playerHealth ?? opponent.morale;
        opponent.playerHealth = Math.max(0, prevOppHp - overflowDmg);
        opponent.morale = opponent.playerHealth;
        moraleDamageDealt += overflowDmg;
        events.push(`Ability [Double-Booked Rush] dealt ${overflowDmg} excess overflow damage to Player ${opponentId.toUpperCase()}'s Player Health (Remaining: ${opponent.playerHealth}).`);
      }

      // #5 Coffee Run (Lifesteal — both attacking and defending)
      if (effectiveDamageToDefender > 0 && hasActiveCombatAbility(attackerCard, 'ABILITY_COFFEE_RUN')) {
        const curOwnerHp = activePlayer.playerHealth ?? activePlayer.morale;
        const maxOwnerHp = activePlayer.maxPlayerHealth ?? activePlayer.maxMorale ?? 30;
        const nextOwnerHp = Math.min(maxOwnerHp, curOwnerHp + effectiveDamageToDefender);
        const healed = nextOwnerHp - curOwnerHp;
        activePlayer.playerHealth = nextOwnerHp;
        activePlayer.morale = nextOwnerHp;
        if (healed > 0) {
          events.push(`Ability [Coffee Run] restored ${healed} Player Health to Player ${activePlayer.id.toUpperCase()} (Player Health: ${nextOwnerHp}).`);
        }
      }
      if (effectiveDamageToAttacker > 0 && hasActiveCombatAbility(defenderCard, 'ABILITY_COFFEE_RUN')) {
        const curDefOwnerHp = opponent.playerHealth ?? opponent.morale;
        const maxDefOwnerHp = opponent.maxPlayerHealth ?? opponent.maxMorale ?? 30;
        const nextDefOwnerHp = Math.min(maxDefOwnerHp, curDefOwnerHp + effectiveDamageToAttacker);
        const healed = nextDefOwnerHp - curDefOwnerHp;
        opponent.playerHealth = nextDefOwnerHp;
        opponent.morale = nextDefOwnerHp;
        if (healed > 0) {
          events.push(`Ability [Coffee Run] restored ${healed} Player Health to Player ${opponentId.toUpperCase()} (Player Health: ${nextDefOwnerHp}).`);
        }
      }

      // #2 Cable Whip (Cleave — 1 splash damage to nearest occupied left/right neighbors by visual slot order)
      if (hasActiveCombatAbility(attackerCard, 'ABILITY_CABLE_WHIP')) {
        const parseSlotOrder = (slot: CharacterSlot, fallbackIdx: number): number => {
          const m = typeof slot.slotId === 'string' ? /^slot_(\d+)$/.exec(slot.slotId) : null;
          return m ? Number(m[1]) : fallbackIdx;
        };
        const orderedLivingSlots = opponent.battlefield
          .map((slot, idx) => ({ slot, order: parseSlotOrder(slot, idx) }))
          .filter(({ slot }) => slot.card.instanceId === defenderCard.instanceId || (slot.card.health ?? slot.card.stamina) > 0)
          .sort((a, b) => a.order - b.order);
        const sortedDefIdx = orderedLivingSlots.findIndex(({ slot }) => slot.card.instanceId === defenderCard.instanceId);
        const neighborSlots: CharacterSlot[] = [];
        if (sortedDefIdx > 0) neighborSlots.push(orderedLivingSlots[sortedDefIdx - 1].slot);
        if (sortedDefIdx >= 0 && sortedDefIdx + 1 < orderedLivingSlots.length) {
          neighborSlots.push(orderedLivingSlots[sortedDefIdx + 1].slot);
        }
        for (const neighborSlot of neighborSlots) {
          const nCard = neighborSlot.card;
          const nCur = nCard.health ?? nCard.stamina;
          if (nCur <= 0) continue;
          const nReduction = getIncomingDamageReduction(nCard);
          let effectiveSplash = Math.max(0, 1 - nReduction);
          if (nCard.hasFirstDamageShield && effectiveSplash > 0) {
            consumeFirstDamageShield(nCard);
            effectiveSplash = 0;
            events.push(`Successful scan (Divine Lanyard) absorbed Cable Whip splash damage to ${nCard.cardDefId}!`);
          }
          if (effectiveSplash > 0) {
            nCard.damageTakenThisShift = (nCard.damageTakenThisShift || 0) + effectiveSplash;
            nCard.health = Math.max(0, nCur - effectiveSplash);
            nCard.stamina = nCard.health;
            events.push(`Ability [Cable Whip] dealt ${effectiveSplash} splash damage to adjacent ${nCard.cardDefId} (Remaining Health: ${nCard.health}).`);
            const splashDmgRes = dispatchTriggers(state, 'ON_DAMAGE_TAKEN', {
              trigger: 'ON_DAMAGE_TAKEN',
              sourceInstanceId: nCard.instanceId,
              sourcePlayerId: opponentId,
              attackerSlot,
              damageAmount: effectiveSplash
            });
            events.push(...splashDmgRes.events);
          }
        }
      }

      if (effectiveDamageToDefender > 0) {
        const dmgRes = dispatchTriggers(state, 'ON_DAMAGE_TAKEN', {
          trigger: 'ON_DAMAGE_TAKEN',
          sourceInstanceId: defenderCard.instanceId,
          sourcePlayerId: opponentId,
          attackerSlot,
          damageAmount: effectiveDamageToDefender
        });
        events.push(...dmgRes.events);
      }

      if (effectiveDamageToAttacker > 0) {
        const dmgRes = dispatchTriggers(state, 'ON_DAMAGE_TAKEN', {
          trigger: 'ON_DAMAGE_TAKEN',
          sourceInstanceId: attackerCard.instanceId,
          sourcePlayerId: activePlayer.id,
          attackerSlot: defenderSlot,
          damageAmount: effectiveDamageToAttacker
        });
        events.push(...dmgRes.events);
      }

      if ((defenderCard.health ?? defenderCard.stamina) <= 0) defenderDied = true;
      if ((attackerCard.health ?? attackerCard.stamina) <= 0) attackerDied = true;
    }
  }

  // State-based actions sweep
  evaluateStateBasedActions(state);

  state.historyLog.push(...events);

  return {
    success: true,
    attackerDamageDealt,
    defenderDamageDealt,
    attackerDied,
    defenderDied,
    moraleDamageDealt,
    events
  };
}

/**
 * Initiates an interactive combat target selection, creating a PendingCombatTargetDecision.
 * Pauses game engine progression until the active player submits a RESOLVE_COMBAT_TARGET action.
 */
export function initiateAttack(
  state: GameState,
  attackerInstanceId: string
): { success: boolean; code?: ActionErrorCode; error?: string } {
  const activePlayer = state.players[state.activePlayerId];
  const attackerSlot = activePlayer.battlefield.find(s => s.card.instanceId === attackerInstanceId);

  if (!attackerSlot) {
    return {
      success: false,
      code: 'INVALID_TARGET',
      error: 'Attacker not found on friendly battlefield.'
    };
  }

  if (!attackerSlot.canAttack) {
    return {
      success: false,
      code: 'ATTACKER_NOT_READY',
      error: `Character ${attackerSlot.card.cardDefId} is not ready to attack.`
    };
  }

  const legalTargets = getLegalAttackTargets(state, attackerInstanceId);
  if (!legalTargets) {
    return {
      success: false,
      code: 'ATTACKER_NOT_READY',
      error: `Character ${attackerSlot.card.cardDefId} has no legal attack options this turn.`
    };
  }

  const allowedTargets: PendingCombatTargetOption[] = [];
  const opponentId: PlayerId = state.activePlayerId === 'p1' ? 'p2' : 'p1';

  if (legalTargets.canAttackMorale || legalTargets.canAttackPlayerHealth) {
    allowedTargets.push({
      target: { type: 'MORALE', targetPlayerId: opponentId },
      label: `Opposing Player Health (${state.players[opponentId].playerHealth ?? state.players[opponentId].morale} Health)`,
      isGuard: false
    });
  }

  for (const slot of legalTargets.legalCharacterTargets) {
    const cardAtk = slot.card.attack ?? slot.card.efficiency;
    const cardHp = slot.card.health ?? slot.card.stamina;
    allowedTargets.push({
      target: { type: 'CHARACTER', characterInstanceId: slot.card.instanceId },
      label: `${slot.card.cardDefId} (Atk ${cardAtk}/HP ${cardHp})${slot.card.isFrontDeskGuard ? ' [GUARD]' : ''}`,
      isGuard: !!slot.card.isFrontDeskGuard
    });
  }

  if (allowedTargets.length === 0) {
    return {
      success: false,
      code: 'INVALID_TARGET',
      error: 'No valid attack targets available for this character.'
    };
  }

  const pending: PendingCombatTargetDecision = {
    type: 'COMBAT_TARGET_SELECTION',
    playerId: state.activePlayerId,
    attackerInstanceId,
    attackerName: attackerSlot.card.cardDefId,
    attackerAttack: attackerSlot.card.attack ?? attackerSlot.card.efficiency,
    attackerEfficiency: attackerSlot.card.efficiency ?? attackerSlot.card.attack ?? 0,
    allowedTargets
  };

  state.pendingDecision = pending;
  state.historyLog.push(
    `Player ${state.activePlayerId.toUpperCase()} declared attack with ${attackerSlot.card.cardDefId}. Awaiting target selection.`
  );

  return { success: true };
}

/**
 * Resolves a pending combat target decision and executes the combat action.
 */
export function resolveCombatTarget(
  state: GameState,
  target: CombatTarget
): CombatExecutionResult {
  if (!state.pendingDecision || state.pendingDecision.type !== 'COMBAT_TARGET_SELECTION') {
    return {
      success: false,
      code: 'NO_PENDING_DECISION',
      error: 'No pending combat target selection to resolve.',
      attackerDamageDealt: 0,
      defenderDamageDealt: 0,
      attackerDied: false,
      defenderDied: false,
      moraleDamageDealt: 0,
      events: []
    };
  }

  const attackerId = state.pendingDecision.attackerInstanceId;

  // Clear pending decision before execution
  state.pendingDecision = null;

  return executeAttack(state, attackerId, target);
}
