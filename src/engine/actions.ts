/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 2A: Centralized Action Validation & Execution Subsystem
 * 
 * Enforces strict mechanical validation rules:
 * - Rejects unauthorized player actions.
 * - Rejects actions outside permitted phase windows (e.g. Master Key locked to Phase 4).
 * - Enforces resource requirements (insufficient Shift).
 * - Enforces zone capacity limits (Hand 8, Battlefield 5, Queue 3).
 * - Rejects actions after match completion.
 * - Returns structured error payloads: { valid: false, code: ErrorCode, message: string }.
 * 
 * Pure TypeScript — Deterministic and UI-Independent
 */

import {
  GameState,
  PlayerId,
  CombatTarget,
  PendingAbilityTargetDecision,
  PendingEquipmentAttachmentDecision,
  PendingDeckChoiceDecision,
  QueuedTriggerState,
  QueueResolutionScope,
  isOperationSuspended,
  recalculateCharacterStats,
  recalculateKeywords,
  MAX_BATTLEFIELD_CAPACITY,
  grantFirstDamageShield
} from './state.js';
import { calculateQueueCost, QueuedTicket, TriageDecision } from './booking_queue.js';
import {
  advanceToNextPhase,
  executeClockOut,
  evaluateStateBasedActions,
  completeShiftStartAfterTriggers,
  completeClockOutCleanup,
  resolveQueueResolution,
  beginIncidentResolution,
  continueIncidentResolution,
  normalizeIncidentSteps,
  prevalidateIncidentPlayTargets
} from './turn_manager.js';
import { validateAttack, executeAttack, initiateAttack, resolveCombatTarget, completeSuspendedCombat } from './combat.js';
import {
  AbilityDefinition,
  AbilityTarget,
  CANONICAL_ABILITY_CATALOG,
  dispatchTriggers,
  drainPendingTriggerQueue,
  isTargetLegal,
  getLegalAbilityTargets,
  resetAbilityExecutionBudget,
  resolveAbilityEffect,
  ExecutionContext,
  MAX_TRIGGER_DEPTH
} from './abilities.js';

export type ActionErrorCode =
  | 'MATCH_NOT_ACTIVE'
  | 'NOT_ACTIVE_PLAYER'
  | 'INVALID_PHASE'
  | 'CARD_NOT_IN_HAND'
  | 'INVALID_OWNERSHIP'
  | 'INSUFFICIENT_SHIFT'
  | 'BATTLEFIELD_FULL'
  | 'QUEUE_FULL'
  | 'INVALID_QUEUE_DURATION'
  | 'SECOND_QUEUE_DISCOUNT_PROHIBITED'
  | 'MASTER_KEY_INVALID_PHASE'
  | 'NO_MASTER_KEYS_REMAINING'
  | 'PENDING_DECISION_REQUIRED'
  | 'NO_PENDING_DECISION'
  | 'HAND_FULL'
  | 'INVALID_TARGET'
  | 'INSUFFICIENT_LEGAL_TARGETS'
  | 'TARGET_NOT_FOUND'
  | 'ATTACKER_NOT_READY'
  | 'ATTACKER_CANNOT_ATTACK_MORALE'
  | 'TARGET_PROTECTED_BY_GUARD'
  | 'INVALID_EQUIPMENT_HOST'
  | 'MAX_EQUIPMENT_REACHED'
  | 'SLOT_OCCUPIED'
  | 'DIRECT_STRIKE_ALREADY_USED'
  | 'DIRECT_STRIKE_BLOCKED_BY_OVERTIME_DRAW'
  | 'OVERTIME_DRAW_LOCKED'
  | 'OVERTIME_DRAW_ALREADY_USED'
  | 'OVERTIME_DRAW_BLOCKED_BY_DIRECT_STRIKE'
  | 'OVERTIME_DRAW_HAND_FULL'
  | 'OVERTIME_DRAW_DECK_EMPTY'
  | 'ILLEGAL_ACTION';

export type GameEngineAction =
  | {
      type: 'PLAY_CARD' | 'DEPLOY_CARD';
      playerId: PlayerId;
      cardInstanceId: string;
      targetSlotIndex?: number;
      targetHostInstanceId?: string;
      target?: AbilityTarget;
    }
  | {
      type: 'QUEUE_CARD';
      playerId: PlayerId;
      cardInstanceId: string;
      queueDuration: number;
    }
  | {
      type: 'USE_MASTER_KEY';
      playerId: PlayerId;
    }
  | {
      type: 'DECLARE_ATTACK';
      playerId: PlayerId;
      attackerInstanceId: string;
      target: CombatTarget;
    }
  | {
      type: 'INITIATE_ATTACK';
      playerId: PlayerId;
      attackerInstanceId: string;
    }
  | {
      type: 'RESOLVE_COMBAT_TARGET';
      playerId: PlayerId;
      target: CombatTarget;
    }
  | {
      type: 'RESOLVE_TRIAGE';
      playerId: PlayerId;
      ticketId: string;
      decision: TriageDecision;
    }
  | {
      type: 'RESOLVE_ABILITY_TARGET';
      playerId: PlayerId;
      target: AbilityTarget;
    }
  | {
      type: 'SELECT_EQUIPMENT_HOST';
      playerId: PlayerId;
      hostInstanceId: string;
    }
  | {
      type: 'RESOLVE_DECK_SELECTION';
      playerId: PlayerId;
      chosenInstanceId: string;
    }
  | {
      type: 'DIRECT_STRIKE';
      playerId: PlayerId;
    }
  | {
      type: 'OVERTIME_DRAW';
      playerId: PlayerId;
    }
  | {
      type: 'END_PHASE';
      playerId: PlayerId;
    }
  | {
      type: 'CONCEDE';
      playerId: PlayerId;
    };

export interface ActionValidationResult {
  valid: boolean;
  code?: ActionErrorCode;
  message?: string;
}

export interface ActionExecutionResult {
  success: boolean;
  code?: ActionErrorCode;
  error?: string;
  state: GameState;
  events: string[];
}

export function calculateDeployTax(state: GameState, actingPlayerId: PlayerId): number {
  const opponentId: PlayerId = actingPlayerId === 'p1' ? 'p2' : 'p1';
  const opponent = state.players[opponentId];
  if (!opponent) return 0;
  let tax = 0;

  // 1. Living, unsilenced opposing character with Asset Tag Interrogation
  const hasAssetTagTax = opponent.battlefield.some(
    s => s.card.stamina > 0 &&
         !s.card.isSilenced &&
         s.card.abilities?.some(a => a.name === 'Asset Tag Interrogation' || a.abilityId === 'ABILITY_ASSET_TAG_INTERROGATION')
  );
  if (hasAssetTagTax) {
    tax += 1;
  }

  // 2. Opposing Active Policy: Strict Audit Checklist
  const activePolicy = opponent.activePolicy;
  if (activePolicy &&
      (activePolicy.abilities?.some(a => a.name === 'Strict Audit Checklist' || a.abilityId === 'ABILITY_STRICT_AUDIT') ||
       activePolicy.cardDefId.toLowerCase().includes('strict_audit'))) {
    tax += 1;
  }

  return tax;
}

/**
 * Pure Validation Function:
 * Asserts whether an action is strictly legal given the current GameState.
 */
export function validateAction(state: GameState, action: GameEngineAction): ActionValidationResult {
  // 1. Check match status
  if (state.status !== 'ACTIVE') {
    return {
      valid: false,
      code: 'MATCH_NOT_ACTIVE',
      message: 'Action rejected: Match is not active.'
    };
  }

  // 2. Concede is valid at any time by either player
  if (action.type === 'CONCEDE') {
    return { valid: true };
  }

  // 3. Pending decision check: Must resolve mandatory decisions before performing other actions
  // 3. Mandatory pending decision locks:
  // If a pending decision exists, reject any action that does not resolve that specific decision
  if (
    state.pendingDecision !== null &&
    action.type !== 'RESOLVE_TRIAGE' &&
    action.type !== 'RESOLVE_COMBAT_TARGET' &&
    action.type !== 'RESOLVE_ABILITY_TARGET' &&
    action.type !== 'SELECT_EQUIPMENT_HOST' &&
    action.type !== 'RESOLVE_DECK_SELECTION'
  ) {
    return {
      valid: false,
      code: 'PENDING_DECISION_REQUIRED',
      message: `Action rejected: Must resolve pending ${state.pendingDecision.type} decision first.`
    };
  }

  // If operation is suspended (pending trigger queue or continuation) even without a visible manual decision, reject new actions
  if (
    state.pendingDecision === null &&
    isOperationSuspended(state)
  ) {
    return {
      valid: false,
      code: 'PENDING_DECISION_REQUIRED',
      message: 'Action rejected: Current game operation is suspended and must complete before performing new actions.'
    };
  }

  // 4. Priority check: Only active player may perform turn actions, except when resolving an off-turn pending decision or conceding
  const isResolvingPendingDecision = state.pendingDecision &&
    (action.type === 'RESOLVE_TRIAGE' || action.type === 'RESOLVE_COMBAT_TARGET' || action.type === 'RESOLVE_ABILITY_TARGET' || action.type === 'SELECT_EQUIPMENT_HOST' || action.type === 'RESOLVE_DECK_SELECTION') &&
    action.playerId === state.pendingDecision.playerId;

  if (!isResolvingPendingDecision && action.playerId !== state.activePlayerId) {
    return {
      valid: false,
      code: 'NOT_ACTIVE_PLAYER',
      message: `Action rejected: It is currently Player ${state.activePlayerId.toUpperCase()}'s turn.`
    };
  }

  const activePlayer = state.players[state.activePlayerId];

  switch (action.type) {
    case 'DIRECT_STRIKE': {
      if (state.currentPhase !== 'OPERATIONAL_ACTION') {
        return {
          valid: false,
          code: 'INVALID_PHASE',
          message: `Direct Strike can only be used during OPERATIONAL_ACTION (current phase: ${state.currentPhase}).`,
        };
      }
      if (activePlayer.hasUsedDirectStrikeThisTurn) {
        return {
          valid: false,
          code: 'DIRECT_STRIKE_ALREADY_USED',
          message: 'Direct Strike has already been used this turn.',
        };
      }
      if (activePlayer.hasUsedOvertimeDrawThisTurn) {
        return {
          valid: false,
          code: 'DIRECT_STRIKE_BLOCKED_BY_OVERTIME_DRAW',
          message: 'Direct Strike cannot be used after OverTime Draw this turn.',
        };
      }
      if (activePlayer.currentShift < 2) {
        return {
          valid: false,
          code: 'INSUFFICIENT_SHIFT',
          message: `Direct Strike requires 2 Shift Points (available: ${activePlayer.currentShift}).`,
        };
      }
      return { valid: true };
    }

    case 'OVERTIME_DRAW': {
      if (state.currentPhase !== 'OPERATIONAL_ACTION') {
        return {
          valid: false,
          code: 'INVALID_PHASE',
          message: `OverTime Draw can only be used during OPERATIONAL_ACTION (current phase: ${state.currentPhase}).`,
        };
      }
      if (activePlayer.baseShiftCapacity < 5) {
        return {
          valid: false,
          code: 'OVERTIME_DRAW_LOCKED',
          message: `OverTime Draw unlocks at 5 Shift capacity (current capacity: ${activePlayer.baseShiftCapacity}).`,
        };
      }
      if (activePlayer.hasUsedOvertimeDrawThisTurn) {
        return {
          valid: false,
          code: 'OVERTIME_DRAW_ALREADY_USED',
          message: 'OverTime Draw has already been used this turn.',
        };
      }
      if (activePlayer.hasUsedDirectStrikeThisTurn) {
        return {
          valid: false,
          code: 'OVERTIME_DRAW_BLOCKED_BY_DIRECT_STRIKE',
          message: 'OverTime Draw cannot be used after Direct Strike this turn.',
        };
      }
      if (activePlayer.currentShift < 2) {
        return {
          valid: false,
          code: 'INSUFFICIENT_SHIFT',
          message: `OverTime Draw requires 2 Shift Points (available: ${activePlayer.currentShift}).`,
        };
      }
      if (activePlayer.hand.length >= 8) {
        return {
          valid: false,
          code: 'OVERTIME_DRAW_HAND_FULL',
          message: 'OverTime Draw unavailable: hand is full (8/8 cards).',
        };
      }
      if (activePlayer.deck.length === 0) {
        return {
          valid: false,
          code: 'OVERTIME_DRAW_DECK_EMPTY',
          message: 'OverTime Draw unavailable: deck is empty.',
        };
      }
      return { valid: true };
    }

    case 'PLAY_CARD':
    case 'DEPLOY_CARD': {
      // Must be in Phase 4 (Operational Action Phase)
      if (state.currentPhase !== 'OPERATIONAL_ACTION') {
        return {
          valid: false,
          code: 'INVALID_PHASE',
          message: `Cards can only be played during OPERATIONAL_ACTION (current phase: ${state.currentPhase}).`
        };
      }

      // Card must exist in active player's hand
      const card = activePlayer.hand.find(c => c.instanceId === action.cardInstanceId);
      if (!card) {
        return {
          valid: false,
          code: 'CARD_NOT_IN_HAND',
          message: `Card instance ${action.cardInstanceId} is not in Player ${action.playerId}'s hand.`
        };
      }

      // Ownership check
      if (card.ownerId !== action.playerId) {
        return {
          valid: false,
          code: 'INVALID_OWNERSHIP',
          message: `Cannot play card owned by opponent.`
        };
      }

      // Shift cost check
      const deployTax = card.cardType === 'CHARACTER' ? calculateDeployTax(state, action.playerId) : 0;
      const effectiveCost = card.currentCost + deployTax;
      if (activePlayer.currentShift < effectiveCost) {
        return {
          valid: false,
          code: 'INSUFFICIENT_SHIFT',
          message: `Insufficient Shift hours (${activePlayer.currentShift} available, ${effectiveCost} required${deployTax > 0 ? ` including +${deployTax} deployment tax` : ''}).`
        };
      }

      // Slot collision check for CHARACTER cards
      if (card.cardType === 'CHARACTER' && action.targetSlotIndex !== undefined) {
        const occupied = activePlayer.battlefield.find(
          s => s.slotId === `slot_${action.targetSlotIndex}`
        );
        if (occupied && occupied.card && occupied.card.stamina > 0) {
          return {
            valid: false,
            code: 'SLOT_OCCUPIED',
            message: `Position ${action.targetSlotIndex} is already occupied by ${occupied.card.cardDefId}.`
          };
        }
      }

      // Equipment host validation: must specify a valid living friendly character
      if (card.cardType === 'EQUIPMENT') {
        const hostId = action.targetHostInstanceId;
        const hostSlot = hostId
          ? activePlayer.battlefield.find(s => s.card.instanceId === hostId)
          : (action.targetSlotIndex !== undefined ? activePlayer.battlefield.find(s => s.slotId === `slot_${action.targetSlotIndex}`) : undefined);
        if (!hostSlot || !hostSlot.card || hostSlot.card.stamina <= 0) {
          return {
            valid: false,
            code: 'INVALID_EQUIPMENT_HOST',
            message: 'Equipment requires an active friendly character target.'
          };
        }
        if ((hostSlot.card.attachments?.length || 0) >= 2) {
          return {
            valid: false,
            code: 'MAX_EQUIPMENT_REACHED',
            message: `Character ${hostSlot.card.cardDefId} already has maximum allowed equipment (2).`
          };
        }
      }

      // Battlefield capacity check (max 10) — only for Characters
      if (card.cardType === 'CHARACTER' && activePlayer.battlefield.length >= MAX_BATTLEFIELD_CAPACITY) {
        return {
          valid: false,
          code: 'BATTLEFIELD_FULL',
          message: `Battlefield is at maximum capacity (${MAX_BATTLEFIELD_CAPACITY} characters).`
        };
      }

      // Tokens can never be played from hand
      if (card.isToken) {
        return {
          valid: false,
          code: 'ILLEGAL_ACTION',
          message: 'Action rejected: Temporary tokens cannot be played from hand.'
        };
      }

      // Self-damage health guard (#4 Deadline Crunch & #11 Overtime Draw): block casting at <= 2 Supervisor Health
      const selfCostAbility = card.abilities?.find(
        (a) => a.abilityId === 'ABILITY_DEADLINE_CRUNCH' || a.abilityId === 'ABILITY_OVERTIME_DRAW'
      );
      if (selfCostAbility) {
        const curSupHealth = activePlayer.playerHealth ?? activePlayer.morale;
        const requiredCost = selfCostAbility.secondaryValue ?? 2;
        if (curSupHealth <= requiredCost) {
          return {
            valid: false,
            code: 'ILLEGAL_ACTION',
            message: `Action rejected: ${selfCostAbility.name} requires more than ${requiredCost} Supervisor Health (current: ${curSupHealth}).`
          };
        }
      }

      // Targeted Incident target pre-validation before Shift payment or card removal
      if (card.cardType === 'INCIDENT') {
        const prevalidation = prevalidateIncidentPlayTargets(state, action.playerId, card);
        if (!prevalidation.valid) {
          return {
            valid: false,
            code: 'INVALID_TARGET',
            message: prevalidation.message
          };
        }
      }

      // Pre-validate targeted ON_PLAY abilities on non-incident cards (e.g. Helping Hand, Redbull Chug)
      if (card.cardType !== 'INCIDENT' && card.abilities?.some(a => a.trigger === 'ON_PLAY' && a.requiresManualTarget)) {
        for (const ability of card.abilities.filter(a => a.trigger === 'ON_PLAY' && a.requiresManualTarget)) {
          const legalTargets = getLegalAbilityTargets(state, action.playerId, card.instanceId, ability);
          if (legalTargets.length === 0) {
            return {
              valid: false,
              code: 'INSUFFICIENT_LEGAL_TARGETS',
              message: `Action rejected: ${card.cardDefId} requires an eligible target for ${ability.name}.`
            };
          }
          if (action.target && !isTargetLegal(state, action.playerId, ability.targetFilter, action.target, card.instanceId, undefined, ability.effectType)) {
            return {
              valid: false,
              code: 'INVALID_TARGET',
              message: `Action rejected: selected target is invalid for ${ability.name}.`
            };
          }
        }
      }

      return { valid: true };
    }

    case 'QUEUE_CARD': {
      // Must be in Phase 4
      if (state.currentPhase !== 'OPERATIONAL_ACTION') {
        return {
          valid: false,
          code: 'INVALID_PHASE',
          message: `Cards can only be queued during OPERATIONAL_ACTION (current phase: ${state.currentPhase}).`
        };
      }

      // Duration limits: 1 to 4 turns
      if (action.queueDuration < 1 || action.queueDuration > 4) {
        return {
          valid: false,
          code: 'INVALID_QUEUE_DURATION',
          message: `Queue duration must be between 1 and 4 turns (requested ${action.queueDuration}).`
        };
      }

      // Queue capacity limit: max 3 tickets
      if (activePlayer.queue.length >= 3) {
        return {
          valid: false,
          code: 'QUEUE_FULL',
          message: 'Booking Queue is at maximum capacity (3 tickets).'
        };
      }

      const card = activePlayer.hand.find(c => c.instanceId === action.cardInstanceId);
      if (!card) {
        return {
          valid: false,
          code: 'CARD_NOT_IN_HAND',
          message: `Card ${action.cardInstanceId} is not in hand to queue.`
        };
      }

      if (card.isToken) {
        return {
          valid: false,
          code: 'ILLEGAL_ACTION',
          message: 'Action rejected: Temporary tokens cannot be queued.'
        };
      }

      const queuedSelfCostAbility = card.abilities?.find(
        (a) => a.abilityId === 'ABILITY_DEADLINE_CRUNCH' || a.abilityId === 'ABILITY_OVERTIME_DRAW'
      );
      if (queuedSelfCostAbility) {
        const curSupHealth = activePlayer.playerHealth ?? activePlayer.morale;
        const requiredCost = queuedSelfCostAbility.secondaryValue ?? 2;
        if (curSupHealth <= requiredCost) {
          return {
            valid: false,
            code: 'ILLEGAL_ACTION',
            message: `Action rejected: ${queuedSelfCostAbility.name} requires more than ${requiredCost} Supervisor Health to queue (current: ${curSupHealth}).`
          };
        }
      }

      // Exploit prevention: rerouted cards cannot receive a second queue discount
      if (card.canQueueDiscount === false) {
        return {
          valid: false,
          code: 'SECOND_QUEUE_DISCOUNT_PROHIBITED',
          message: 'A rerouted card cannot receive a second Booking Queue discount.'
        };
      }

      const effectiveCost = calculateQueueCost(card.baseCost, action.queueDuration);
      if (activePlayer.currentShift < effectiveCost) {
        return {
          valid: false,
          code: 'INSUFFICIENT_SHIFT',
          message: `Insufficient Shift to queue (${activePlayer.currentShift} available, ${effectiveCost} required).`
        };
      }

      return { valid: true };
    }

    case 'USE_MASTER_KEY': {
      // MASTER KEY TIMING RESTRICTION: Phase 4 ONLY
      if (state.currentPhase !== 'OPERATIONAL_ACTION') {
        return {
          valid: false,
          code: 'MASTER_KEY_INVALID_PHASE',
          message: `The Master Key may ONLY be activated during OPERATIONAL_ACTION (Phase 4). Current phase: ${state.currentPhase}.`
        };
      }

      if (activePlayer.masterKeyCount <= 0) {
        return {
          valid: false,
          code: 'NO_MASTER_KEYS_REMAINING',
          message: `Player ${action.playerId} has no Master Keys available.`
        };
      }

      return { valid: true };
    }

    case 'END_PHASE': {
      // Valid if in OPERATIONAL_ACTION or advancing manual phase
      return { valid: true };
    }

    case 'RESOLVE_TRIAGE': {
      if (!state.pendingDecision || state.pendingDecision.type !== 'CAPACITY_TRIAGE') {
        return {
          valid: false,
          code: 'ILLEGAL_ACTION',
          message: 'Action rejected: No pending Capacity Triage decision to resolve.'
        };
      }
      if (action.playerId !== state.pendingDecision.playerId) {
        return {
          valid: false,
          code: 'NOT_ACTIVE_PLAYER',
          message: `Decision must be resolved by Player ${state.pendingDecision.playerId.toUpperCase()}.`
        };
      }
      if (action.ticketId !== state.pendingDecision.ticketId) {
        return {
          valid: false,
          code: 'ILLEGAL_ACTION',
          message: `Action rejected: Ticket ${action.ticketId} does not match pending triage ticket ${state.pendingDecision.ticketId}.`
        };
      }
      const decidingPlayer = state.players[action.playerId];
      const decision = action.decision;
      if (decision.type === 'RETIRE_EXISTING') {
        if (!decision.boardUnitId) {
          return {
            valid: false,
            code: 'INVALID_TARGET',
            message: 'Must specify a friendly board unit to retire.'
          };
        }
        const unit = decidingPlayer.battlefield.find(s => s.card.instanceId === decision.boardUnitId);
        if (!unit) {
          return {
            valid: false,
            code: 'INVALID_TARGET',
            message: 'Specified board unit not found on friendly battlefield to retire.'
          };
        }
      } else if (decision.type === 'REROUTE_TO_HAND') {
        if (decidingPlayer.hand.length >= 8) {
          return {
            valid: false,
            code: 'HAND_FULL',
            message: 'Hand is at maximum capacity (8 cards). Arriving card cannot be rerouted to hand.'
          };
        }
      }
      return { valid: true };
    }

    case 'DECLARE_ATTACK': {
      return validateAttack(state, action.attackerInstanceId, action.target);
    }

    case 'INITIATE_ATTACK': {
      if (state.currentPhase !== 'OPERATIONAL_ACTION') {
        return {
          valid: false,
          code: 'INVALID_PHASE',
          message: `Attacks can only be initiated during OPERATIONAL_ACTION (current phase: ${state.currentPhase}).`
        };
      }
      const attackerSlot = activePlayer.battlefield.find(s => s.card.instanceId === action.attackerInstanceId);
      if (!attackerSlot) {
        return {
          valid: false,
          code: 'INVALID_TARGET',
          message: 'Attacking character is not on active player\'s battlefield.'
        };
      }
      if (!attackerSlot.canAttack) {
        return {
          valid: false,
          code: 'ATTACKER_NOT_READY',
          message: `Character ${attackerSlot.card.cardDefId} is not ready to attack.`
        };
      }
      return { valid: true };
    }

    case 'RESOLVE_COMBAT_TARGET': {
      if (!state.pendingDecision || state.pendingDecision.type !== 'COMBAT_TARGET_SELECTION') {
        return {
          valid: false,
          code: 'NO_PENDING_DECISION',
          message: 'Action rejected: No pending combat target selection to resolve.'
        };
      }
      const isAllowed = state.pendingDecision.allowedTargets.some(t => {
        if (t.target.type !== action.target.type) return false;
        if (t.target.type === 'MORALE' && action.target.type === 'MORALE') {
          return t.target.targetPlayerId === action.target.targetPlayerId;
        }
        if (t.target.type === 'CHARACTER' && action.target.type === 'CHARACTER') {
          return t.target.characterInstanceId === action.target.characterInstanceId;
        }
        return false;
      });
      if (!isAllowed) {
        return {
          valid: false,
          code: 'INVALID_TARGET',
          message: 'Target is not in the list of legally allowed targets.'
        };
      }
      return { valid: true };
    }

    case 'RESOLVE_ABILITY_TARGET': {
      if (!state.pendingDecision || state.pendingDecision.type !== 'ABILITY_TARGET_SELECTION') {
        return {
          valid: false,
          code: 'NO_PENDING_DECISION',
          message: 'No pending ability target selection to resolve.'
        };
      }
      if (action.playerId !== state.pendingDecision.playerId) {
        return {
          valid: false,
          code: 'NOT_ACTIVE_PLAYER',
          message: `Decision must be resolved by Player ${state.pendingDecision.playerId.toUpperCase()}.`
        };
      }
      const isAllowed = isTargetLegal(
        state,
        action.playerId,
        state.pendingDecision.targetFilter,
        action.target,
        state.pendingDecision.sourceInstanceId,
        state.pendingDecision.triggerContext,
        state.pendingDecision.effectType
      );
      if (!isAllowed) {
        return {
          valid: false,
          code: 'INVALID_TARGET',
          message: 'Target is not legally valid for this ability in the current game state.'
        };
      }
      return { valid: true };
    }

    case 'RESOLVE_DECK_SELECTION': {
      if (!state.pendingDecision || state.pendingDecision.type !== 'DECK_CARD_SELECTION') {
        return {
          valid: false,
          code: 'NO_PENDING_DECISION',
          message: 'No pending deck card selection decision to resolve.'
        };
      }
      if (action.playerId !== state.pendingDecision.playerId) {
        return {
          valid: false,
          code: 'NOT_ACTIVE_PLAYER',
          message: `Decision must be resolved by Player ${state.pendingDecision.playerId.toUpperCase()}.`
        };
      }
      const decision = state.pendingDecision as PendingDeckChoiceDecision;
      const isCandidate = decision.candidateCards.some(c => c.instanceId === action.chosenInstanceId);
      if (!isCandidate) {
        return {
          valid: false,
          code: 'INVALID_TARGET',
          message: 'Chosen card is not among the revealed deck candidates.'
        };
      }
      return { valid: true };
    }

    case 'SELECT_EQUIPMENT_HOST': {
      if (!state.pendingDecision || state.pendingDecision.type !== 'EQUIPMENT_ATTACHMENT_SELECTION') {
        return {
          valid: false,
          code: 'NO_PENDING_DECISION',
          message: 'No pending equipment attachment decision to resolve.'
        };
      }
      if (action.playerId !== state.pendingDecision.playerId) {
        return {
          valid: false,
          code: 'NOT_ACTIVE_PLAYER',
          message: `Decision must be resolved by Player ${state.pendingDecision.playerId.toUpperCase()}.`
        };
      }
      const decision = state.pendingDecision as PendingEquipmentAttachmentDecision;
      const decisionPlayer = state.players[decision.playerId];
      const hostSlot = decisionPlayer.battlefield.find(s => s.card.instanceId === action.hostInstanceId);
      const isSubmittedHostValid = Boolean(
        hostSlot &&
        hostSlot.card &&
        hostSlot.card.stamina > 0 &&
        (hostSlot.card.attachments?.length || 0) < 2 &&
        hostSlot.card.ownerId === decision.playerId &&
        decision.eligibleHostInstanceIds.includes(action.hostInstanceId)
      );
      if (isSubmittedHostValid) {
        return { valid: true };
      }

      // Allow executeAction recovery if 0 hosts remain on battlefield OR submitted host was in the prompt list but became invalid
      const remainingHosts = decisionPlayer.battlefield.filter(
        s => s.card.stamina > 0 && (s.card.attachments?.length || 0) < 2 && s.card.ownerId === decision.playerId
      );
      if (remainingHosts.length === 0 || decision.eligibleHostInstanceIds.includes(action.hostInstanceId)) {
        return { valid: true };
      }

      return {
        valid: false,
        code: 'INVALID_EQUIPMENT_HOST',
        message: 'Submitted host instance ID is invalid or ineligible.'
      };
    }

    default:
      return {
        valid: false,
        code: 'ILLEGAL_ACTION',
        message: 'Unknown action type.'
      };
  }
}

/**
 * State Transition Reducer:
 * Validates and executes an action against the game state.
 */
export function executeAction(state: GameState, action: GameEngineAction): ActionExecutionResult {
  const validation = validateAction(state, action);
  if (!validation.valid) {
    return {
      success: false,
      code: validation.code,
      error: validation.message,
      state,
      events: []
    };
  }

  const events: string[] = [];

  switch (action.type) {
    case 'DIRECT_STRIKE': {
      const active = state.players[action.playerId];
      const opponentId: PlayerId = action.playerId === 'p1' ? 'p2' : 'p1';
      const opponent = state.players[opponentId];

      active.currentShift -= 2;
      active.hasUsedDirectStrikeThisTurn = true;

      const prevHealth = opponent.playerHealth ?? opponent.morale;
      opponent.playerHealth = Math.max(0, prevHealth - 2);
      opponent.morale = opponent.playerHealth;

      events.push(
        `Direct Strike: ${action.playerId.toUpperCase()} spent 2 Shift to deal 2 direct damage to ${opponentId.toUpperCase()} (Player Health: ${opponent.playerHealth}).`
      );
      state.historyLog.push(...events);
      evaluateStateBasedActions(state);
      return { success: true, state, events };
    }

    case 'OVERTIME_DRAW': {
      const active = state.players[action.playerId];
      active.currentShift -= 2;
      active.hasUsedOvertimeDrawThisTurn = true;

      const drawn = active.deck.shift()!;
      drawn.currentZone = 'HAND';
      active.hand.push(drawn);

      events.push(
        `OverTime Draw: ${action.playerId.toUpperCase()} spent 2 Shift to draw 1 card (Hand: ${active.hand.length}, Deck: ${active.deck.length}).`
      );
      state.historyLog.push(...events);
      evaluateStateBasedActions(state);
      return { success: true, state, events };
    }

    case 'CONCEDE': {
      const opponentId: PlayerId = action.playerId === 'p1' ? 'p2' : 'p1';
      state.status = 'COMPLETED';
      state.result = {
        winner: opponentId,
        loser: action.playerId,
        winReason: `Player ${action.playerId.toUpperCase()} conceded.`,
        turnCompleted: state.currentTurn
      };
      events.push(`Player ${action.playerId.toUpperCase()} conceded. Player ${opponentId.toUpperCase()} wins!`);
      state.historyLog.push(...events);
      return { success: true, state, events };
    }

    case 'PLAY_CARD':
    case 'DEPLOY_CARD': {
      const active = state.players[action.playerId];
      const cardIdx = active.hand.findIndex(c => c.instanceId === action.cardInstanceId);
      const card = active.hand.splice(cardIdx, 1)[0];

      // Deduct Shift
      const deployTax = card.cardType === 'CHARACTER' ? calculateDeployTax(state, action.playerId) : 0;
      const totalCost = card.currentCost + deployTax;
      active.currentShift -= totalCost;
      if (deployTax > 0) {
        events.push(`Player ${action.playerId.toUpperCase()} paid +${deployTax} Shift deployment tax (Total paid: ${totalCost} Shift).`);
      }

      if (card.cardType === 'INCIDENT') {
        card.currentZone = 'RESOLVING';
        events.push(`Player ${action.playerId.toUpperCase()} played Incident ${card.cardDefId} for ${card.currentCost} Shift.`);
        resetAbilityExecutionBudget();
        const incExec: ExecutionContext = { depth: 0, budgetCount: 0 };
        beginIncidentResolution(state, events, action.playerId, card, incExec, null);
        if (!isOperationSuspended(state) && state.pendingContinuation) {
          resumePendingContinuation(state, events, incExec);
        }

        state.historyLog.push(...events);
        return { success: true, state, events };
      }

      if (card.cardType === 'POLICY') {
        if (active.activePolicy) {
          active.activePolicy.currentZone = 'BREAKROOM';
          active.breakroom.push(active.activePolicy);
          events.push(`Previous Policy ${active.activePolicy.cardDefId} repealed and moved to Breakroom.`);
        }
        card.currentZone = 'BATTLEFIELD';
        active.activePolicy = card;
        events.push(`Player ${action.playerId.toUpperCase()} enacted Policy ${card.cardDefId} for ${card.currentCost} Shift.`);
        resetAbilityExecutionBudget();
        const onPlayResult = dispatchTriggers(state, 'ON_PLAY', {
          trigger: 'ON_PLAY',
          sourceInstanceId: card.instanceId,
          sourcePlayerId: action.playerId,
          sourceCardType: 'POLICY'
        });
        events.push(...onPlayResult.events);
        if (onPlayResult.pendingQueueResolutionScope) {
          resolveQueueResolution(state, events, true, undefined, onPlayResult.pendingQueueResolutionScope);
        }
        if (!isOperationSuspended(state) && card.abilities?.some((a: any) => a.trigger === 'ON_DEPLOY')) {
          const onDeployResult = dispatchTriggers(state, 'ON_DEPLOY', {
            trigger: 'ON_DEPLOY',
            sourceInstanceId: card.instanceId,
            sourcePlayerId: action.playerId,
            sourceCardType: 'POLICY'
          });
          events.push(...onDeployResult.events);
          if (onDeployResult.pendingQueueResolutionScope) {
            resolveQueueResolution(state, events, true, undefined, onDeployResult.pendingQueueResolutionScope);
          }
        }
        state.historyLog.push(...events);
        return { success: true, state, events };
      }

      if (card.cardType === 'EQUIPMENT') {
        const hostId = action.targetHostInstanceId;
        const hostSlot = hostId
          ? active.battlefield.find(s => s.card.instanceId === hostId)
          : (action.targetSlotIndex !== undefined ? active.battlefield.find(s => s.slotId === `slot_${action.targetSlotIndex}`) : undefined);
        if (hostSlot && hostSlot.card && hostSlot.card.stamina > 0) {
          card.currentZone = 'BATTLEFIELD';
          hostSlot.card.attachments = hostSlot.card.attachments || [];
          hostSlot.card.attachments.push(card);
          recalculateCharacterStats(hostSlot.card);
          if (card.abilities?.some((a: any) => a.abilityId === 'ABILITY_DIVINE_LANYARD') || card.cardDefId === 'c_griffin' || card.cardDefId === 'divine_lanyard' || card.cardDefId === 'hockeycard_GRIFF') {
            grantFirstDamageShield(hostSlot.card, card.instanceId);
          }
          recalculateKeywords(hostSlot.card);

          // First Responder Equipment-Readiness Safeguard (Stage 4C-2C):
          // A newly deployed Work Study that has NOT attacked this turn may attack immediately
          // after receiving First Responder through Equipment, provided no opposing Trip Hazard exists.
          const opposingPlayerId = action.playerId === 'p1' ? 'p2' : 'p1';
          const opposingPlayer = state.players[opposingPlayerId];
          const hasTripHazard = Boolean(
            opposingPlayer?.activePolicy?.abilities?.some(a => a.name === 'Trip Hazard Zone') ||
            opposingPlayer?.activePolicy?.activeKeywords?.includes('Obstruction')
          );

          if (
            hostSlot.enteredTurn === state.currentTurn &&
            !hostSlot.hasAttackedThisTurn &&
            !hasTripHazard &&
            hostSlot.card.isFirstResponder
          ) {
            hostSlot.canAttack = true;
            events.push(`${hostSlot.card.cardDefId} gained immediate attack readiness via First Responder equipment.`);
          }

          events.push(`Player ${action.playerId.toUpperCase()} equipped ${card.cardDefId} onto ${hostSlot.card.cardDefId} for ${card.currentCost} Shift.`);

          // E-17: Dispatch Equipment ON_PLAY and ON_DEPLOY triggers upon attachment
          resetAbilityExecutionBudget();
          const eqExec: ExecutionContext = { depth: 0, budgetCount: 0 };
          if (card.abilities?.some(a => a.trigger === 'ON_PLAY')) {
            const onPlayRes = dispatchTriggers(state, 'ON_PLAY', {
              trigger: 'ON_PLAY',
              sourceInstanceId: card.instanceId,
              sourcePlayerId: action.playerId,
              sourceCardType: 'EQUIPMENT',
              hostInstanceId: hostSlot.card.instanceId
            }, eqExec);
            events.push(...onPlayRes.events);
            if (onPlayRes.pendingQueueResolutionScope && !isOperationSuspended(state)) {
              resolveQueueResolution(state, events, true, undefined, onPlayRes.pendingQueueResolutionScope, eqExec);
            }
          }
          if (!isOperationSuspended(state) && card.abilities?.some(a => a.trigger === 'ON_DEPLOY')) {
            const onDeployRes = dispatchTriggers(state, 'ON_DEPLOY', {
              trigger: 'ON_DEPLOY',
              sourceInstanceId: card.instanceId,
              sourcePlayerId: action.playerId,
              sourceCardType: 'EQUIPMENT',
              hostInstanceId: hostSlot.card.instanceId
            }, eqExec);
            events.push(...onDeployRes.events);
            if (onDeployRes.pendingQueueResolutionScope && !isOperationSuspended(state)) {
              resolveQueueResolution(state, events, true, undefined, onDeployRes.pendingQueueResolutionScope, eqExec);
            }
          }

          state.historyLog.push(...events);
          return { success: true, state, events };
        } else {
          // Refund Shift and restore card to hand if host resolution fails
          active.hand.splice(cardIdx, 0, card);
          active.currentShift += card.currentCost;
          return {
            success: false,
            code: 'INVALID_EQUIPMENT_HOST',
            error: 'Cannot equip: No eligible character target found.',
            state,
            events: []
          };
        }
      }

      card.currentZone = 'BATTLEFIELD';

      const slotId = `slot_${action.targetSlotIndex !== undefined ? action.targetSlotIndex : active.battlefield.length}`;
      const opposingPlayerId = action.playerId === 'p1' ? 'p2' : 'p1';
      const opposingPlayer = state.players[opposingPlayerId];
      const hasTripHazard = Boolean(
        opposingPlayer?.activePolicy?.abilities?.some(a => a.name === 'Trip Hazard Zone') ||
        opposingPlayer?.activePolicy?.activeKeywords?.includes('Obstruction')
      );
      const canAttackImmediately = !hasTripHazard && !!(card.isRush || card.isFirstResponder);
      active.battlefield.push({
        slotId,
        card,
        canAttack: canAttackImmediately,
        enteredTurn: state.currentTurn,
        hasAttackedThisTurn: false
      });

      events.push(`Player ${action.playerId.toUpperCase()} deployed ${card.cardDefId} for ${card.currentCost} Shift.`);
      if (card.hasOnDeployAbility) {
        events.push(`On Deploy ability triggered for ${card.cardDefId}.`);
      }

      resetAbilityExecutionBudget();

      state.pendingContinuation = {
        type: 'CONTINUE_DEPLOY',
        playerId: action.playerId,
        cardInstanceId: card.instanceId,
        stage: 'AWAITING_ON_PLAY'
      };

      // Dispatch ON_PLAY triggers (only for manually played cards)
      const onPlayResult = dispatchTriggers(state, 'ON_PLAY', {
        trigger: 'ON_PLAY',
        sourceInstanceId: card.instanceId,
        sourcePlayerId: action.playerId
      });
      events.push(...onPlayResult.events);

      if (onPlayResult.pendingDecisionCreated || state.pendingDecision !== null || (state.pendingTriggerQueue && state.pendingTriggerQueue.length > 0)) {
        state.historyLog.push(...events);
        return { success: true, state, events };
      }

      // No pending decision on ON_PLAY: advance to ON_DEPLOY
      state.pendingContinuation.stage = 'AWAITING_ON_DEPLOY';
      const onDeployResult = dispatchTriggers(state, 'ON_DEPLOY', {
        trigger: 'ON_DEPLOY',
        sourceInstanceId: card.instanceId,
        sourcePlayerId: action.playerId
      });
      events.push(...onDeployResult.events);

      if (onDeployResult.pendingDecisionCreated || state.pendingDecision !== null || (state.pendingTriggerQueue && state.pendingTriggerQueue.length > 0)) {
        state.historyLog.push(...events);
        return { success: true, state, events };
      }

      // Both trigger phases completed without pending decisions or queued triggers
      state.pendingContinuation = null;
      evaluateStateBasedActions(state);
      state.historyLog.push(...events);
      return { success: true, state, events };
    }

    case 'DECLARE_ATTACK': {
      const result = executeAttack(state, action.attackerInstanceId, action.target);
      if (!result.success) {
        return {
          success: false,
          code: result.code,
          error: result.error,
          state,
          events: []
        };
      }
      return { success: true, state, events: result.events };
    }

    case 'INITIATE_ATTACK': {
      const result = initiateAttack(state, action.attackerInstanceId);
      if (!result.success) {
        return {
          success: false,
          code: result.code,
          error: result.error,
          state,
          events: []
        };
      }
      events.push(`Player ${action.playerId.toUpperCase()} initiated attack target selection.`);
      return { success: true, state, events };
    }

    case 'RESOLVE_COMBAT_TARGET': {
      const result = resolveCombatTarget(state, action.target);
      if (!result.success) {
        return {
          success: false,
          code: result.code,
          error: result.error,
          state,
          events: []
        };
      }
      return { success: true, state, events: result.events };
    }

    case 'RESOLVE_ABILITY_TARGET': {
      const pending = state.pendingDecision as PendingAbilityTargetDecision;
      let resolvedStepAbility: AbilityDefinition | undefined;
      if (
        state.pendingContinuation?.type === 'CONTINUE_INCIDENT' &&
        state.pendingContinuation.incidentCard.instanceId === pending.sourceInstanceId
      ) {
        const steps = normalizeIncidentSteps(state.pendingContinuation.incidentCard);
        resolvedStepAbility = steps.find(
          s => s.abilityId === pending.abilityId && s.effectType === pending.effectType
        );
      }

      const ability = resolvedStepAbility || CANONICAL_ABILITY_CATALOG[pending.abilityId] || {
        abilityId: pending.abilityId,
        name: pending.sourceCardName,
        trigger: 'ON_PLAY',
        targetFilter: pending.targetFilter,
        effectType: pending.effectType,
        primaryValue: pending.value,
        secondaryValue: pending.secondaryValue,
        customDescription: ''
      };

      const execContext: ExecutionContext = pending.executionContext
        ? { depth: pending.executionContext.depth, budgetCount: pending.executionContext.budgetCount }
        : { depth: 0, budgetCount: 0 };

      const triggerCtx = pending.triggerContext;
      const pendingTriggerState: Partial<QueuedTriggerState> = {
        trigger: triggerCtx?.trigger,
        departingCard: triggerCtx?.departingCard,
        sourceCardType: pending.sourceCardType ?? triggerCtx?.sourceCardType,
        hostInstanceId: pending.hostInstanceId ?? triggerCtx?.hostInstanceId,
        isSuppressedAtCreation: pending.isSuppressedAtCreation,
        triggerContext: triggerCtx
      };
      state.pendingDecision = null;

      // Persist chosen target for subsequent composite Incident steps sharing the same filter
      if (
        state.pendingContinuation?.type === 'CONTINUE_INCIDENT' &&
        state.pendingContinuation.incidentCard.instanceId === pending.sourceInstanceId &&
        state.pendingContinuation.stage === 'RESOLVING_EFFECTS'
      ) {
        state.pendingContinuation.selectedTarget = action.target;
        state.pendingContinuation.selectedTargetFilter = pending.targetFilter;
      }

      const result = resolveAbilityEffect(
        state,
        action.playerId,
        pending.sourceInstanceId,
        ability,
        action.target,
        execContext,
        triggerCtx,
        pendingTriggerState
      );
      events.push(...result.events);

      if (execContext.depth >= MAX_TRIGGER_DEPTH) {
        events.push(`Trigger cascade limit reached (MAX_TRIGGER_DEPTH = ${MAX_TRIGGER_DEPTH}). Halting further cascades.`);
      }

      // If a manually targeted step returned BOTH_APNAP queue resolution scope, run/nest queue resolution before unwinding
      if (result.pendingQueueResolutionScope === 'BOTH_APNAP') {
        const innerParent = state.pendingContinuation ?? null;
        if (state.pendingDecision === null && (!state.pendingTriggerQueue || state.pendingTriggerQueue.length === 0)) {
          state.pendingContinuation = null;
          const qLog = resolveQueueResolution(
            state,
            events,
            true,
            undefined,
            'BOTH_APNAP',
            execContext,
            innerParent
          );
          if (!isOperationSuspended(state)) {
            state.pendingContinuation = qLog.parentContinuation ?? innerParent;
          }
        }
      }

      // Resume queued triggers from state.pendingTriggerQueue if any exist
      if (state.pendingDecision === null) {
        drainPendingTriggerQueue(state, events, execContext);
      }

      // Iteratively resume suspended parent game operations
      resumePendingContinuation(state, events, execContext);

      state.historyLog.push(...events);
      return { success: true, state, events };
    }

    case 'QUEUE_CARD': {
      const active = state.players[action.playerId];
      const cardIdx = active.hand.findIndex(c => c.instanceId === action.cardInstanceId);
      const card = active.hand.splice(cardIdx, 1)[0];

      const effectiveCost = calculateQueueCost(card.baseCost, action.queueDuration);
      active.currentShift -= effectiveCost;
      active.ticketCounter += 1;

      card.currentZone = 'BOOKING_QUEUE';

      const ticket: QueuedTicket = {
        id: `ticket_${active.id}_${active.ticketCounter}`,
        cardId: card.cardDefId,
        cardName: card.cardDefId,
        baseCost: card.baseCost,
        effectiveCost,
        queuedTurn: state.currentTurn,
        queueDuration: action.queueDuration,
        remainingTurns: action.queueDuration,
        ownerId: active.id,
        fifoIndex: active.ticketCounter,
        hasOnDeployAbility: card.hasOnDeployAbility,
        abilities: card.abilities ? JSON.parse(JSON.stringify(card.abilities)) : [],
        baseTemplate: card.baseTemplate ? JSON.parse(JSON.stringify(card.baseTemplate)) : undefined,
        cardType: card.cardType,
        cardInstance: card
      };

      active.queue.push(ticket);
      events.push(`Player ${action.playerId.toUpperCase()} submitted ${card.cardDefId} to Booking Queue for ${action.queueDuration} turns (Paid ${effectiveCost} Shift).`);

      state.historyLog.push(...events);
      return { success: true, state, events };
    }

    case 'USE_MASTER_KEY': {
      const active = state.players[action.playerId];
      active.masterKeyCount -= 1;
      active.temporaryShift += 1;
      active.currentShift += 1;

      events.push(`Player ${action.playerId.toUpperCase()} activated The Master Key (+1 Temporary Shift).`);
      state.historyLog.push(...events);
      return { success: true, state, events };
    }

    case 'END_PHASE': {
      if (state.currentPhase === 'OPERATIONAL_ACTION') {
        state.currentPhase = 'CLOCK_OUT';
        const clockOutLog = executeClockOut(state);
        events.push(...clockOutLog.events);
      } else {
        advanceToNextPhase(state);
      }
      return { success: true, state, events };
    }

    case 'RESOLVE_TRIAGE': {
      const decidingPlayer = state.players[action.playerId];
      const queueIdx = decidingPlayer.queue.findIndex(t => t.id === action.ticketId);
      if (queueIdx === -1) {
        return { success: false, code: 'ILLEGAL_ACTION', error: 'Ticket not found in player queue.', state, events: [] };
      }
      state.pendingDecision = null;

      const savedCont = state.pendingContinuation?.type === 'CONTINUE_QUEUE_RESOLUTION' ? state.pendingContinuation : null;
      state.pendingContinuation = null;

      const triageMap = new Map<string, TriageDecision>(savedCont?.triageDecisions || []);
      triageMap.set(action.ticketId, action.decision);

      const resolutionScope: QueueResolutionScope = savedCont?.resolutionScope ?? 'ACTIVE_ONLY';
      const parentCont = savedCont?.parentContinuation ?? null;
      const execContext: ExecutionContext = savedCont?.executionContext
        ? { depth: savedCont.executionContext.depth, budgetCount: savedCont.executionContext.budgetCount }
        : { depth: 0, budgetCount: 0 };

      // Safely drain any pre-existing queued triggers before resuming queue resolution
      if (state.pendingTriggerQueue && state.pendingTriggerQueue.length > 0) {
        drainPendingTriggerQueue(state, events, execContext);
        if (state.pendingDecision !== null || (state.pendingTriggerQueue && state.pendingTriggerQueue.length > 0)) {
          state.pendingContinuation = {
            type: 'CONTINUE_QUEUE_RESOLUTION',
            playerId: decidingPlayer.id,
            stage: 'RESOLVING_TICKETS',
            countdownDecremented: true,
            resolutionScope,
            triageDecisions: Array.from(triageMap.entries()),
            executionContext: { depth: execContext.depth, budgetCount: execContext.budgetCount },
            parentContinuation: parentCont
          };
          state.historyLog.push(...events);
          return { success: true, state, events };
        }
      }

      const res = resolveQueueResolution(
        state,
        events,
        true,
        triageMap,
        resolutionScope,
        execContext,
        parentCont
      );

      // Drain any newly queued triggers if queue resolution completed without opening a decision or continuation
      if (
        state.pendingDecision === null &&
        !state.pendingContinuation &&
        state.pendingTriggerQueue &&
        state.pendingTriggerQueue.length > 0
      ) {
        drainPendingTriggerQueue(state, res.events, execContext);
      }

      if (!isOperationSuspended(state) && res.parentContinuation) {
        state.pendingContinuation = res.parentContinuation;
      }
      resumePendingContinuation(state, res.events, execContext);

      return { success: true, state, events: res.events };
    }

    case 'RESOLVE_DECK_SELECTION': {
      const decision = state.pendingDecision as PendingDeckChoiceDecision;
      if (!decision || decision.type !== 'DECK_CARD_SELECTION') {
        return { success: false, code: 'NO_PENDING_DECISION', error: 'No pending deck card selection decision.', state, events: [] };
      }
      if (action.playerId !== decision.playerId) {
        return { success: false, code: 'NOT_ACTIVE_PLAYER', error: 'Action player does not match decision player.', state, events: [] };
      }
      const chosenIdx = decision.candidateCards.findIndex(c => c.instanceId === action.chosenInstanceId);
      if (chosenIdx < 0) {
        return { success: false, code: 'INVALID_TARGET', error: 'Chosen card is not among candidates.', state, events: [] };
      }
      const active = state.players[decision.playerId];
      const [chosen] = decision.candidateCards.splice(chosenIdx, 1);
      if (active.hand.length < 8) {
        chosen.currentZone = 'HAND';
        active.hand.push(chosen);
        events.push(`Ability [${decision.sourceCardName}] added ${chosen.cardDefId} to Player ${decision.playerId.toUpperCase()}'s hand.`);
      } else {
        chosen.currentZone = 'BREAKROOM';
        active.breakroom.push(chosen);
        events.push(`Ability [${decision.sourceCardName}] chose ${chosen.cardDefId}, but hand was full (8); sent to Breakroom.`);
      }
      for (const rest of decision.candidateCards) {
        rest.currentZone = 'DECK';
        active.deck.push(rest);
        events.push(`Ability [${decision.sourceCardName}] placed ${rest.cardDefId} on the bottom of Player ${decision.playerId.toUpperCase()}'s deck.`);
      }
      state.pendingDecision = null;
      const deckExecCtx: ExecutionContext = { depth: 0, budgetCount: 0 };
      drainPendingTriggerQueue(state, events, deckExecCtx);
      if (state.pendingDecision === null && (!state.pendingTriggerQueue || state.pendingTriggerQueue.length === 0)) {
        resumePendingContinuation(state, events, deckExecCtx);
      }
      if (state.pendingDecision === null && (!state.pendingTriggerQueue || state.pendingTriggerQueue.length === 0)) {
        evaluateStateBasedActions(state);
      }
      state.historyLog.push(...events);
      return { success: true, state, events };
    }

    case 'SELECT_EQUIPMENT_HOST': {
      const decision = state.pendingDecision as PendingEquipmentAttachmentDecision;
      if (!decision || decision.type !== 'EQUIPMENT_ATTACHMENT_SELECTION') {
        return { success: false, code: 'ILLEGAL_ACTION', error: 'No equipment attachment decision pending.', state, events: [] };
      }

      if (action.playerId !== decision.playerId) {
        return { success: false, code: 'NOT_ACTIVE_PLAYER', error: 'Action player does not match decision player.', state, events: [] };
      }

      const active = state.players[decision.playerId];
      const hostSlot = active.battlefield.find(s => s.card.instanceId === action.hostInstanceId);

      // Validate host existence, alive, capacity, ownership, and membership
      if (
        !hostSlot ||
        !hostSlot.card ||
        hostSlot.card.stamina <= 0 ||
        (hostSlot.card.attachments?.length || 0) >= 2 ||
        hostSlot.card.ownerId !== decision.playerId ||
        !decision.eligibleHostInstanceIds.includes(action.hostInstanceId)
      ) {
        // Invalid target: re-scan battlefield
        const remainingHosts = active.battlefield.filter(
          s => s.card.stamina > 0 && (s.card.attachments?.length || 0) < 2 && s.card.ownerId === decision.playerId
        );
        if (remainingHosts.length === 0) {
          // Fallback reroute preserving original ownerId
          const eqCard = decision.ticket.cardInstance!;
          if (decision.isRequisition) {
            const origOwnerId: PlayerId = (eqCard.originalOwnerId || eqCard.ownerId) as PlayerId;
            eqCard.ownerId = origOwnerId;
            eqCard.originalOwnerId = undefined;
            eqCard.currentZone = 'BREAKROOM';
            const origOwner = state.players[origOwnerId];
            if (origOwner && !origOwner.breakroom.some(c => c.instanceId === eqCard.instanceId)) {
              origOwner.breakroom.push(eqCard);
            }
            events.push(`Requisitioned Equipment ${decision.ticket.cardName} could not attach (no eligible hosts) and was sent to Breakroom.`);
            state.pendingDecision = null;
          } else {
            const eqOwnerId: PlayerId = (eqCard.ownerId || decision.ticket.ownerId || active.id) as PlayerId;
            const eqOwner = state.players[eqOwnerId] || active;
            eqCard.ownerId = eqOwnerId;
            if (eqOwner.hand.length < 8) {
              eqCard.currentZone = 'HAND';
              eqOwner.hand.push(eqCard);
              events.push(`Equipment ${decision.ticket.cardName} could not attach (no eligible hosts). Rerouted to Hand.`);
            } else {
              eqCard.currentZone = 'BREAKROOM';
              eqOwner.breakroom.push(eqCard);
              events.push(`Equipment ${decision.ticket.cardName} could not attach and Hand was full. Discarded to Breakroom.`);
            }
            eqOwner.pendingEscrowRefund = (eqOwner.pendingEscrowRefund || 0) + decision.ticket.effectiveCost;
            events.push(`Player ${eqOwnerId.toUpperCase()} received ${decision.ticket.effectiveCost} Shift escrow refund for unattached equipment.`);
            state.pendingDecision = null;
          }
        } else {
          decision.eligibleHostInstanceIds = remainingHosts.map(s => s.card.instanceId);
          return {
            success: false,
            code: 'INVALID_EQUIPMENT_HOST',
            error: 'Illegal host: Submitted host instance ID is invalid or ineligible.',
            state,
            events: []
          };
        }
      } else {
        // Valid host: attach
        const eqCard = decision.ticket.cardInstance!;
        eqCard.currentZone = 'BATTLEFIELD';
        if (decision.isRequisition) {
          eqCard.shieldConsumed = !decision.reapplyShield;
        }
        hostSlot.card.attachments = hostSlot.card.attachments || [];
        hostSlot.card.attachments.push(eqCard);
        recalculateCharacterStats(hostSlot.card);
        recalculateKeywords(hostSlot.card);
        if (decision.isRequisition) {
          if (decision.reapplyShield) {
            grantFirstDamageShield(hostSlot.card, eqCard.instanceId);
          }
          events.push(`Requisitioned Equipment ${decision.ticket.cardName} attached to ${hostSlot.card.cardDefId}.`);
          state.pendingDecision = null;
        } else {
          if (eqCard.abilities?.some((a: any) => a.abilityId === 'ABILITY_DIVINE_LANYARD') || eqCard.cardDefId === 'c_griffin' || eqCard.cardDefId === 'divine_lanyard' || eqCard.cardDefId === 'hockeycard_GRIFF') {
            grantFirstDamageShield(hostSlot.card, eqCard.instanceId);
          }
          events.push(`Equipment ${decision.ticket.cardName} attached to ${hostSlot.card.cardDefId}.`);
          state.pendingDecision = null;
          if (eqCard.abilities?.some((a: any) => a.trigger === 'ON_DEPLOY')) {
            const onDeployRes = dispatchTriggers(state, 'ON_DEPLOY', {
              trigger: 'ON_DEPLOY',
              sourceInstanceId: eqCard.instanceId,
              sourcePlayerId: decision.playerId,
              sourceCardType: 'EQUIPMENT',
              hostInstanceId: hostSlot.card.instanceId
            });
            events.push(...onDeployRes.events);
          }
        }
      }

      const savedCont = state.pendingContinuation?.type === 'CONTINUE_QUEUE_RESOLUTION' ? state.pendingContinuation : null;
      const resolutionScope: QueueResolutionScope = savedCont?.resolutionScope ?? 'ACTIVE_ONLY';
      const parentCont = savedCont?.parentContinuation ?? null;
      const execContext: ExecutionContext = savedCont?.executionContext
        ? { depth: savedCont.executionContext.depth, budgetCount: savedCont.executionContext.budgetCount }
        : { depth: 0, budgetCount: 0 };

      // Safely drain any queued triggers before resuming parent queue continuation
      drainPendingTriggerQueue(state, events, execContext);

      // Resume queue or incident/play continuation only when no decision or queued triggers remain pending
      if (
        state.pendingDecision === null &&
        (!state.pendingTriggerQueue || state.pendingTriggerQueue.length === 0)
      ) {
        if (savedCont) {
          state.pendingContinuation = null;
          const restoredTriage = savedCont.triageDecisions ? new Map<string, TriageDecision>(savedCont.triageDecisions) : undefined;
          const qRes = resolveQueueResolution(
            state,
            events,
            savedCont.countdownDecremented,
            restoredTriage,
            resolutionScope,
            execContext,
            parentCont
          );
          if (!isOperationSuspended(state) && qRes.parentContinuation) {
            state.pendingContinuation = qRes.parentContinuation;
          }
          resumePendingContinuation(state, events, execContext);
        } else {
          resumePendingContinuation(state, events, execContext);
          if (state.pendingDecision === null && (!state.pendingTriggerQueue || state.pendingTriggerQueue.length === 0)) {
            evaluateStateBasedActions(state, execContext);
          }
        }
      }

      state.historyLog.push(...events);
      return { success: true, state, events };
    }

    default:
      return { success: false, code: 'ILLEGAL_ACTION', error: 'Unsupported action.', state, events: [] };
  }
}

/**
 * Iteratively unwinds and resumes suspended parent game operations once
 * pendingDecision is cleared and pendingTriggerQueue has drained.
 */
function resumePendingContinuation(
  state: GameState,
  events: string[],
  execContext: ExecutionContext
): void {
  while (
    state.status !== 'COMPLETED' &&
    state.pendingDecision === null &&
    (!state.pendingTriggerQueue || state.pendingTriggerQueue.length === 0) &&
    state.pendingContinuation
  ) {
    const cont = state.pendingContinuation;
    state.pendingContinuation = null;

    if (cont.type === 'CONTINUE_DEPLOY') {
      if (cont.stage === 'AWAITING_ON_PLAY') {
        cont.stage = 'AWAITING_ON_DEPLOY';
        state.pendingContinuation = cont;
        const onDeployResult = dispatchTriggers(state, 'ON_DEPLOY', {
          trigger: 'ON_DEPLOY',
          sourceInstanceId: cont.cardInstanceId,
          sourcePlayerId: cont.playerId
        }, execContext);
        events.push(...onDeployResult.events);
        if (state.pendingDecision === null && (!state.pendingTriggerQueue || state.pendingTriggerQueue.length === 0)) {
          state.pendingContinuation = cont.parentContinuation ?? null;
          evaluateStateBasedActions(state, execContext);
        } else {
          break;
        }
      } else if (cont.stage === 'AWAITING_ON_DEPLOY') {
        evaluateStateBasedActions(state, execContext);
        if (state.pendingDecision === null && (!state.pendingTriggerQueue || state.pendingTriggerQueue.length === 0)) {
          state.pendingContinuation = cont.parentContinuation ?? null;
        } else {
          state.pendingContinuation = cont.parentContinuation ?? null;
          break;
        }
      }
    } else if (cont.type === 'CONTINUE_COMBAT') {
      completeSuspendedCombat(
        state,
        cont.attackerInstanceId,
        cont.target,
        events
      );
      if (state.pendingDecision === null && (!state.pendingTriggerQueue || state.pendingTriggerQueue.length === 0)) {
        state.pendingContinuation = cont.parentContinuation ?? null;
      } else {
        if (!state.pendingContinuation && cont.parentContinuation) {
          state.pendingContinuation = cont.parentContinuation;
        }
        break;
      }
    } else if (cont.type === 'CONTINUE_CLOCK_OUT') {
      completeClockOutCleanup(state, events);
      if (state.pendingDecision === null && (!state.pendingTriggerQueue || state.pendingTriggerQueue.length === 0)) {
        state.pendingContinuation = cont.parentContinuation ?? null;
      } else {
        break;
      }
    } else if (cont.type === 'CONTINUE_SHIFT_START') {
      const restoredTriage: Map<string, TriageDecision> | undefined = cont.triageDecisions
        ? new Map<string, TriageDecision>(cont.triageDecisions)
        : undefined;
      completeShiftStartAfterTriggers(state, events, restoredTriage);
      if (isOperationSuspended(state)) {
        break;
      }
      if (cont.parentContinuation) {
        state.pendingContinuation = cont.parentContinuation;
      }
    } else if (cont.type === 'CONTINUE_QUEUE_RESOLUTION') {
      const restoredTriage: Map<string, TriageDecision> | undefined = cont.triageDecisions
        ? new Map<string, TriageDecision>(cont.triageDecisions)
        : undefined;
      const qExec = cont.executionContext
        ? { depth: cont.executionContext.depth, budgetCount: cont.executionContext.budgetCount }
        : execContext;
      const qLog = resolveQueueResolution(
        state,
        events,
        cont.countdownDecremented,
        restoredTriage,
        cont.resolutionScope ?? 'ACTIVE_ONLY',
        qExec,
        cont.parentContinuation ?? null
      );
      if (isOperationSuspended(state)) {
        break;
      }
      if (qLog.parentContinuation) {
        state.pendingContinuation = qLog.parentContinuation;
      } else if (cont.parentContinuation) {
        state.pendingContinuation = cont.parentContinuation;
      }
    } else if (cont.type === 'CONTINUE_INCIDENT') {
      const incExec = cont.executionContext
        ? { depth: cont.executionContext.depth, budgetCount: cont.executionContext.budgetCount }
        : execContext;
      const incRes = continueIncidentResolution(state, events, cont, incExec);
      if (incRes.suspended || isOperationSuspended(state)) {
        break;
      }
      if (incRes.parentContinuation) {
        state.pendingContinuation = incRes.parentContinuation;
      }
    } else {
      break;
    }
  }
}
