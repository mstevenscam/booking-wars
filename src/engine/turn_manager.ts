/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 2A: Turn and Phase Management Subsystem
 * 
 * Implements the 5 canonical phases in strict sequence:
 * Phase 1: Shift Start (Ready board, decrement queue countdown, Capacity Triage)
 * Phase 2: Shift Budgeting (Increment base capacity to min(10, t), promote escrow refund, refill current Shift)
 * Phase 3: Administrative Draw (Draw 1 card, burnout fatigue progression, hand cap 8)
 * Phase 4: Operational Action Phase (Main Phase: card plays, queueing, Master Key, attacks)
 * Phase 5: Clock Out (End Phase: clear temporary Shift, expire buffs, state-based death checks, turn advance)
 * 
 * Pure TypeScript — Deterministic and UI-Independent
 */

import {
  GameState,
  PlayerState,
  PlayerId,
  GamePhase,
  MatchStatus,
  CardInstance,
  CharacterSlot,
  PendingContinuation,
  QueueResolutionScope,
  isOperationSuspended,
  cleanupCharacterAttachments,
  recalculateCharacterStats,
  recalculateKeywords,
  calculateEffectiveMaxStamina,
  lookupCardDefinition,
  instantiateCard,
  reapplyPropertyDescriptors,
  MAX_BATTLEFIELD_CAPACITY,
  grantFirstDamageShield
} from './state.js';
import { QueuedTicket, TriageDecision, sortResolvingTickets } from './booking_queue.js';
import {
  AbilityDefinition,
  AbilityTarget,
  TriggerContext,
  buildPendingAbilityTargetOptions,
  dispatchTriggers,
  drainPendingTriggerQueue,
  enqueueTriggers,
  getLegalAbilityTargets,
  resetAbilityExecutionBudget,
  resolveAbilityEffect,
  resolveAutoTargetForAbility,
  ExecutionContext
} from './abilities.js';

export interface TurnExecutionLog {
  phase: GamePhase;
  playerId: PlayerId;
  turn: number;
  events: string[];
  parentContinuation?: PendingContinuation | null;
}

/**
 * State-Based Actions Evaluator:
 * 1. Checks if any supervisor Morale <= 0 -> Match is completed.
 * 2. Checks mutual defeat: if both <= 0 simultaneously, active player loses.
 * 3. Removes battlefield characters whose Stamina <= 0 to the Breakroom.
 */
export interface EvaluateSbaOptions {
  queueTriggersOnly?: boolean;
}

export function evaluateStateBasedActions(
  state: GameState,
  execContext?: ExecutionContext,
  options?: EvaluateSbaOptions
): boolean {
  if (state.status === 'COMPLETED') return true;

  const p1 = state.players.p1;
  const p2 = state.players.p2;

  // 1. Victory / Defeat verification
  const p1Morale = p1.playerHealth ?? p1.morale;
  const p2Morale = p2.playerHealth ?? p2.morale;
  if (p1Morale <= 0 && p2Morale <= 0) {
    state.status = 'COMPLETED';
    const loser: PlayerId = state.activePlayerId;
    const winner: PlayerId = loser === 'p1' ? 'p2' : 'p1';
    state.result = {
      winner,
      loser,
      winReason: `Mutual Player Health depletion: active turn player (${loser.toUpperCase()}) loses per Rule 1.4.`,
      turnCompleted: state.currentTurn
    };
    state.historyLog.push(`Mutual Player Health depletion on turn ${state.currentTurn}: Active player ${loser.toUpperCase()} loses. Player ${winner.toUpperCase()} wins!`);
    return true;
  }

  if (p1Morale <= 0) {
    state.status = 'COMPLETED';
    state.result = {
      winner: 'p2',
      loser: 'p1',
      winReason: "Player 1's Player Health was reduced to 0 or lower.",
      turnCompleted: state.currentTurn
    };
    state.historyLog.push(`Player 2 wins on turn ${state.currentTurn} (Player 1's Player Health <= 0).`);
    return true;
  }

  if (p2Morale <= 0) {
    state.status = 'COMPLETED';
    state.result = {
      winner: 'p1',
      loser: 'p2',
      winReason: "Player 2's Player Health was reduced to 0 or lower.",
      turnCompleted: state.currentTurn
    };
    state.historyLog.push(`Player 1 wins on turn ${state.currentTurn} (Player 2's Player Health <= 0).`);
    return true;
  }

  // 2. Unit Clock Out verification (Health <= 0)
  for (const player of [p1, p2]) {
    const survivingUnits: CharacterSlot[] = [];
    const deadUnits: { slot: CharacterSlot; owner: PlayerState }[] = [];
    for (const slot of player.battlefield) {
      const unitHp = slot.card.health ?? slot.card.stamina;
      if (unitHp <= 0) {
        deadUnits.push({ slot, owner: player });
      } else {
        survivingUnits.push(slot);
      }
    }
    // Update battlefield BEFORE dispatching ON_CLOCK_OUT so dead units are off the battlefield
    player.battlefield = survivingUnits;

    for (const { slot, owner } of deadUnits) {
      const detached = cleanupCharacterAttachments(state, slot.card);
      slot.card.currentZone = 'BREAKROOM';
      if (slot.card.isToken) {
        state.historyLog.push(`${slot.card.cardDefId} vanished from the battlefield (token).`);
      } else {
        owner.breakroom.push(slot.card);
        state.historyLog.push(`${slot.card.cardDefId} clocked out to Breakroom (0 Health).`);
      }

      // Departure event: Trigger ON_CLOCK_OUT strictly once using independent snapshot
      if (!slot.card.hasTriggeredClockOut) {
        const departingHostSnapshot: CardInstance = reapplyPropertyDescriptors(JSON.parse(JSON.stringify(slot.card)));
        slot.card.hasTriggeredClockOut = true;
        const clockOutCtx = {
          trigger: 'ON_CLOCK_OUT' as const,
          sourceInstanceId: slot.card.instanceId,
          sourcePlayerId: owner.id,
          departingCard: departingHostSnapshot
        };
        if (options?.queueTriggersOnly) {
          enqueueTriggers(state, 'ON_CLOCK_OUT', clockOutCtx, execContext);
        } else {
          dispatchTriggers(state, 'ON_CLOCK_OUT', clockOutCtx, execContext);
        }
      }

      // Departure event: Trigger ON_CLOCK_OUT for any departing attached Equipment
      for (const eq of detached) {
        if (!eq.hasTriggeredClockOut && eq.abilities && eq.abilities.some(a => a.trigger === 'ON_CLOCK_OUT')) {
          const departingEqSnapshot: CardInstance = reapplyPropertyDescriptors(JSON.parse(JSON.stringify(eq)));
          eq.hasTriggeredClockOut = true;
          const eqClockOutCtx = {
            trigger: 'ON_CLOCK_OUT' as const,
            sourceInstanceId: eq.instanceId,
            sourcePlayerId: eq.ownerId,
            departingCard: departingEqSnapshot,
            sourceCardType: 'EQUIPMENT' as const,
            hostInstanceId: slot.card.instanceId
          };
          if (options?.queueTriggersOnly) {
            enqueueTriggers(state, 'ON_CLOCK_OUT', eqClockOutCtx, execContext);
          } else {
            dispatchTriggers(state, 'ON_CLOCK_OUT', eqClockOutCtx, execContext);
          }
        }
      }
    }
  }

  return false;
}

export interface IncidentResolutionResult {
  suspended: boolean;
  events: string[];
  parentContinuation?: PendingContinuation | null;
}

/**
 * Normalizes an Incident's declared abilities into an ordered array of effect steps.
 * Preserves legacy ON_PLAY-tagged abilities as the Incident's own payload without
 * dispatching ON_DEPLOY or triggering a second ON_PLAY cascade.
 */
export function normalizeIncidentSteps(card: CardInstance): AbilityDefinition[] {
  const raw =
    card.abilities && card.abilities.length > 0
      ? card.abilities
      : card.baseTemplate?.abilities || [];
  return raw
    .filter((ab): ab is AbilityDefinition => Boolean(ab))
    .map(ab => {
      const cloned: AbilityDefinition = JSON.parse(JSON.stringify(ab));
      // Decision B (Stage 7 Gate 5): DOODLE FRONT (ABILITY_COFFEE_BREAK) is an Incident
      // whose template carries targetFilter: 'SELF'. Normalize SELF -> ANY_FRIENDLY_CHARACTER
      // with manual target selection so it cannot fizzle on RESOLVING zone.
      if (
        cloned.targetFilter === 'SELF' &&
        (cloned.abilityId === 'ABILITY_COFFEE_BREAK' ||
          cloned.name === 'Red bull' ||
          cloned.effectType === 'HEAL_STAMINA' ||
          cloned.effectType === 'HEAL_HEALTH')
      ) {
        cloned.targetFilter = 'ANY_FRIENDLY_CHARACTER';
        cloned.requiresManualTarget = true;
      }
      return cloned;
    });
}

/**
 * Pre-validates hand-cast Incident play before Shift payment or card removal.
 * Targeted Incidents with zero legal targets are rejected up front.
 */
export function prevalidateIncidentPlayTargets(
  state: GameState,
  playerId: PlayerId,
  card: CardInstance
): { valid: boolean; message?: string } {
  const steps = normalizeIncidentSteps(card);
  const actingPlayer = state.players[playerId];
  for (const step of steps) {
    if (step.effectType === 'SCRY_DRAW' && (!actingPlayer || actingPlayer.deck.length === 0)) {
      return {
        valid: false,
        message: `Action rejected: ${step.name} requires at least 1 card in your deck.`
      };
    }
    if (step.abilityId === 'ABILITY_DEADLINE_CRUNCH' || step.abilityId === 'ABILITY_OVERTIME_DRAW') {
      const selfCost = step.secondaryValue ?? 2;
      const curHealth = actingPlayer?.playerHealth ?? actingPlayer?.morale ?? 0;
      if (curHealth <= selfCost) {
        return {
          valid: false,
          message: `Action rejected: ${step.name} requires more than ${selfCost} Player Health (Current: ${curHealth}).`
        };
      }
    }
    if (step.requiresManualTarget) {
      const legalTargets = getLegalAbilityTargets(state, playerId, card.instanceId, step);
      if (legalTargets.length === 0) {
        return {
          valid: false,
          message: `Action rejected: Targeted Incident ${card.cardDefId} has no legal targets.`
        };
      }
    }
  }
  return { valid: true };
}

/**
 * Archives a finished Incident into its owner's Breakroom and performs final SBA sweep.
 */
export function finalizeIncidentResolution(
  state: GameState,
  events: string[],
  incidentCard: CardInstance,
  execContext?: ExecutionContext
): void {
  const owner = state.players[incidentCard.ownerId];
  incidentCard.currentZone = 'BREAKROOM';
  if (owner && !owner.breakroom.some(c => c.instanceId === incidentCard.instanceId)) {
    owner.breakroom.push(incidentCard);
  }
  events.push(`Incident ${incidentCard.cardDefId} resolved and moved to Player ${incidentCard.ownerId.toUpperCase()}'s Breakroom.`);

  // E-15 / E-16: Dispatch ON_SPELL_CAST exactly once upon Incident completion (covers both hand-cast and queued Incidents)
  const spellCastRes = dispatchTriggers(state, 'ON_SPELL_CAST', {
    trigger: 'ON_SPELL_CAST',
    sourceInstanceId: incidentCard.instanceId,
    sourcePlayerId: incidentCard.ownerId,
    sourceCardType: 'INCIDENT'
  }, execContext);
  events.push(...spellCastRes.events);

  evaluateStateBasedActions(state, execContext);
}

/**
 * Begins Incident execution with an in-memory step frame.
 * Maintains the ownership rule: state.pendingContinuation stays null unless paused.
 */
export function beginIncidentResolution(
  state: GameState,
  accumulatedEvents: string[],
  playerId: PlayerId,
  incidentCard: CardInstance,
  execContext?: ExecutionContext,
  parentContinuation?: PendingContinuation | null,
  triageDecisions?: Map<string, TriageDecision>
): IncidentResolutionResult {
  incidentCard.currentZone = 'RESOLVING';
  const frame: Extract<PendingContinuation, { type: 'CONTINUE_INCIDENT' }> = {
    type: 'CONTINUE_INCIDENT',
    playerId,
    incidentCard,
    stage: 'RESOLVING_EFFECTS',
    nextEffectIndex: 0,
    executionContext: execContext ? { depth: execContext.depth, budgetCount: execContext.budgetCount } : { depth: 0, budgetCount: 0 },
    parentContinuation: parentContinuation ?? null
  };
  if (triageDecisions && triageDecisions.size > 0) {
    frame.triageDecisions = Array.from(triageDecisions.entries());
  }
  return continueIncidentResolution(state, accumulatedEvents, frame, execContext);
}

/**
 * Advances Incident effect steps from frame.nextEffectIndex.
 * Writes state.pendingContinuation ONLY if execution suspends.
 */
export function continueIncidentResolution(
  state: GameState,
  events: string[],
  frame: Extract<PendingContinuation, { type: 'CONTINUE_INCIDENT' }>,
  execContext?: ExecutionContext
): IncidentResolutionResult {
  const steps = normalizeIncidentSteps(frame.incidentCard);
  const localExec: ExecutionContext = execContext || (frame.executionContext ? { ...frame.executionContext } : { depth: 0, budgetCount: 0 });
  const selectedTarget = frame.selectedTarget;
  const selectedTargetFilter = frame.selectedTargetFilter;

  for (let i = frame.nextEffectIndex; i < steps.length; i++) {
    if ((state.status as string) === 'COMPLETED') {
      break;
    }

    const step = steps[i];

    let canReuseStepTarget = false;
    if (step.requiresManualTarget) {
      const canReuseSelectedTarget = Boolean(
        selectedTarget !== undefined &&
        selectedTargetFilter !== undefined &&
        selectedTargetFilter === step.targetFilter
      );
      canReuseStepTarget = canReuseSelectedTarget;

      if (!canReuseSelectedTarget) {
        const legalTargets = getLegalAbilityTargets(
          state,
          frame.playerId,
          frame.incidentCard.instanceId,
          step
        );
        if (legalTargets.length > 0) {
          const abilityDecision: any = {
            type: 'ABILITY_TARGET_SELECTION',
            playerId: frame.playerId,
            sourceInstanceId: frame.incidentCard.instanceId,
            sourceCardName: frame.incidentCard.cardDefId,
            abilityId: step.abilityId,
            effectType: step.effectType,
            value: step.primaryValue,
            targetFilter: step.targetFilter,
            isSuppressedAtCreation: false,
            sourceCardType: 'INCIDENT',
            allowedTargets: buildPendingAbilityTargetOptions(state, frame.playerId, legalTargets),
            executionContext: { depth: localExec.depth, budgetCount: localExec.budgetCount },
            triggerContext: {
              trigger: step.trigger || 'ON_PLAY',
              sourceInstanceId: frame.incidentCard.instanceId,
              sourcePlayerId: frame.playerId,
              sourceCardType: 'INCIDENT'
            }
          };
          if (step.secondaryValue !== undefined) {
            abilityDecision.secondaryValue = step.secondaryValue;
          }
          state.pendingDecision = abilityDecision;

          const nextCont: Extract<PendingContinuation, { type: 'CONTINUE_INCIDENT' }> = {
            type: 'CONTINUE_INCIDENT',
            playerId: frame.playerId,
            incidentCard: frame.incidentCard,
            stage: 'RESOLVING_EFFECTS',
            nextEffectIndex: i + 1,
            selectedTargetFilter: step.targetFilter,
            executionContext: { depth: localExec.depth, budgetCount: localExec.budgetCount },
            parentContinuation: frame.parentContinuation ?? null
          };
          if (selectedTarget !== undefined) nextCont.selectedTarget = selectedTarget;
          if (frame.triageDecisions && frame.triageDecisions.length > 0) nextCont.triageDecisions = frame.triageDecisions;
          state.pendingContinuation = nextCont;
          events.push(`Incident ${frame.incidentCard.cardDefId} [${step.name}] awaiting target selection from Player ${frame.playerId.toUpperCase()}.`);
          return { suspended: true, events };
        } else {
          events.push(`Incident ${frame.incidentCard.cardDefId} [${step.name}] fizzled: no legal targets available.`);
          continue;
        }
      }
    } else if (
      selectedTarget !== undefined &&
      selectedTargetFilter !== undefined &&
      selectedTargetFilter === step.targetFilter
    ) {
      canReuseStepTarget = true;
    }

    const stepTarget: AbilityTarget =
      canReuseStepTarget && selectedTarget !== undefined
        ? selectedTarget
        : resolveAutoTargetForAbility(
            state,
            frame.playerId,
            frame.incidentCard.instanceId,
            step,
            {
              trigger: step.trigger || 'ON_PLAY',
              sourceCardType: 'INCIDENT',
              sourcePlayerId: frame.playerId,
              sourceInstanceId: frame.incidentCard.instanceId
            }
          );

    const triggerCtx: TriggerContext = {
      trigger: step.trigger || 'ON_PLAY',
      sourceInstanceId: frame.incidentCard.instanceId,
      sourcePlayerId: frame.playerId,
      sourceCardType: 'INCIDENT'
    };

    const stepRes = resolveAbilityEffect(
      state,
      frame.playerId,
      frame.incidentCard.instanceId,
      step,
      stepTarget,
      localExec,
      triggerCtx,
      {
        trigger: triggerCtx.trigger,
        sourceCardType: 'INCIDENT',
        isSuppressedAtCreation: false,
        triggerContext: triggerCtx
      }
    );
    events.push(...stepRes.events);

    if (state.pendingDecision === null) {
      drainPendingTriggerQueue(state, events, localExec);
    }

    if (state.pendingDecision !== null || (state.pendingTriggerQueue && state.pendingTriggerQueue.length > 0)) {
      const nextCont: Extract<PendingContinuation, { type: 'CONTINUE_INCIDENT' }> = {
        type: 'CONTINUE_INCIDENT',
        playerId: frame.playerId,
        incidentCard: frame.incidentCard,
        stage: 'RESOLVING_EFFECTS',
        nextEffectIndex: i + 1,
        executionContext: { depth: localExec.depth, budgetCount: localExec.budgetCount },
        parentContinuation: frame.parentContinuation ?? null
      };
      if (selectedTarget !== undefined) nextCont.selectedTarget = selectedTarget;
      if (selectedTargetFilter !== undefined) nextCont.selectedTargetFilter = selectedTargetFilter;
      if (frame.triageDecisions && frame.triageDecisions.length > 0) nextCont.triageDecisions = frame.triageDecisions;
      state.pendingContinuation = nextCont;
      return { suspended: true, events };
    }

    if (stepRes.pendingQueueResolutionScope === 'BOTH_APNAP' || stepRes.pendingQueueResolutionScope === 'ACTIVE_ONLY') {
      const nextIncidentFrame: Extract<PendingContinuation, { type: 'CONTINUE_INCIDENT' }> = {
        type: 'CONTINUE_INCIDENT',
        playerId: frame.playerId,
        incidentCard: frame.incidentCard,
        stage: 'AWAITING_SUB_OPERATION',
        nextEffectIndex: i + 1,
        executionContext: { depth: localExec.depth, budgetCount: localExec.budgetCount },
        parentContinuation: frame.parentContinuation ?? null
      };
      if (selectedTarget !== undefined) nextIncidentFrame.selectedTarget = selectedTarget;
      if (selectedTargetFilter !== undefined) nextIncidentFrame.selectedTargetFilter = selectedTargetFilter;
      if (frame.triageDecisions && frame.triageDecisions.length > 0) nextIncidentFrame.triageDecisions = frame.triageDecisions;
      const restoredTriage = frame.triageDecisions ? new Map<string, TriageDecision>(frame.triageDecisions) : undefined;
      resolveQueueResolution(
        state,
        events,
        true,
        restoredTriage,
        stepRes.pendingQueueResolutionScope,
        localExec,
        nextIncidentFrame
      );
      if (isOperationSuspended(state)) {
        return { suspended: true, events };
      }
    }
  }

  finalizeIncidentResolution(state, events, frame.incidentCard, localExec);

  if (state.pendingDecision !== null || (state.pendingTriggerQueue && state.pendingTriggerQueue.length > 0)) {
    state.pendingContinuation = frame.parentContinuation ?? null;
    return { suspended: true, events };
  }

  return {
    suspended: false,
    events,
    parentContinuation: frame.parentContinuation ?? null
  };
}

/**
 * Executes Phase 1: Shift Start
 */
export function executeShiftStart(
  state: GameState,
  triageDecisions?: Map<string, TriageDecision>
): TurnExecutionLog {
  if (
    state.shiftStartExecutedFor?.turn === state.currentTurn &&
    state.shiftStartExecutedFor?.playerId === state.activePlayerId
  ) {
    return {
      phase: 'SHIFT_START',
      playerId: state.activePlayerId,
      turn: state.currentTurn,
      events: []
    };
  }
  state.shiftStartExecutedFor = { turn: state.currentTurn, playerId: state.activePlayerId };

  const active = state.players[state.activePlayerId];
  const events: string[] = [];

  // Step 1: Ready friendly board units and reset per-turn attack, Direct Strike & OverTime Draw trackers
  active.hasUsedDirectStrikeThisTurn = false;
  active.hasUsedOvertimeDrawThisTurn = false;
  for (const slot of active.battlefield) {
    slot.canAttack = true;
    slot.hasAttackedThisTurn = false;
  }
  events.push(`All friendly battlefield units set to Ready.`);

  // Expire UNTIL_NEXT_TURN_START temporary buffs that have reached expiration turn
  for (const player of [state.players.p1, state.players.p2]) {
    for (const slot of player.battlefield) {
      const isControllerShiftStart = slot.card.temporaryBuffExpiresAtShiftStartOf === active.id;
      const isFallbackTurnExpiry = slot.card.temporaryBuffExpiresAtShiftStartOf === undefined &&
        slot.card.temporaryBuffExpiresTurn !== undefined &&
        state.currentTurn >= slot.card.temporaryBuffExpiresTurn;

      if (
        slot.card.temporaryBuffDuration === 'UNTIL_NEXT_TURN_START' &&
        (isControllerShiftStart || isFallbackTurnExpiry)
      ) {
        const atkBuf = slot.card.temporaryBuffAttack || 0;
        const hpBuf = slot.card.temporaryBuffHealth || 0;
        if (atkBuf > 0) {
          slot.card.efficiency = Math.max(0, slot.card.efficiency - atkBuf);
          slot.card.attack = slot.card.efficiency;
          slot.card.temporaryBuffAttack = 0;
          events.push(`Temporary Attack buff (+${atkBuf}) expired on ${slot.card.cardDefId}. Attack reset to ${slot.card.attack}.`);
        }
        if (hpBuf > 0) {
          const curMax = slot.card.maxHealth ?? slot.card.maxStamina;
          const newMax = Math.max(1, curMax - hpBuf);
          slot.card.maxHealth = newMax;
          slot.card.maxStamina = newMax;
          const curHp = slot.card.health ?? slot.card.stamina;
          // Safe clamp: expiration must not independently kill a character
          const newHp = Math.max(1, Math.min(curHp, newMax));
          slot.card.health = newHp;
          slot.card.stamina = newHp;
          slot.card.temporaryBuffHealth = 0;
          events.push(`Temporary Health buff (+${hpBuf}) expired on ${slot.card.cardDefId}. Clamped to ${slot.card.health}/${slot.card.maxHealth}.`);
        }
        slot.card.temporaryBuffDuration = undefined;
        slot.card.temporaryBuffExpiresTurn = undefined;
        slot.card.temporaryBuffExpiresAtShiftStartOf = undefined;
        recalculateCharacterStats(slot.card);
      }
    }
  }

  resetAbilityExecutionBudget();
  const startRes = dispatchTriggers(state, 'START_OF_SHIFT', {
    trigger: 'START_OF_SHIFT',
    sourceInstanceId: '',
    sourcePlayerId: active.id
  });
  events.push(...startRes.events);

  if (startRes.pendingDecisionCreated || state.pendingDecision !== null || (state.pendingTriggerQueue && state.pendingTriggerQueue.length > 0)) {
    state.pendingContinuation = {
      type: 'CONTINUE_SHIFT_START',
      playerId: active.id,
      stage: 'AWAITING_START_OF_SHIFT'
    };
    if (triageDecisions && triageDecisions.size > 0) {
      state.pendingContinuation.triageDecisions = Array.from(triageDecisions.entries());
    }
    state.historyLog.push(...events);
    return {
      phase: 'SHIFT_START',
      playerId: state.activePlayerId,
      turn: state.currentTurn,
      events
    };
  }

  return completeShiftStartAfterTriggers(state, events, triageDecisions);
}

/**
 * Completes Phase 1 queue decrement, capacity triage, and State-Based Actions sweep after START_OF_SHIFT triggers finish.
 */
export function completeShiftStartAfterTriggers(
  state: GameState,
  accumulatedEvents: string[] = [],
  triageDecisions?: Map<string, TriageDecision>
): TurnExecutionLog {
  return resolveQueueResolution(state, accumulatedEvents, false, triageDecisions);
}

/**
 * Resolves the Booking Queue resolution pipeline iteratively.
 * Supports resumption across manual target decisions and execution limits.
 */
export function resolveQueueResolution(
  state: GameState,
  accumulatedEvents: string[] = [],
  countdownDecremented: boolean = false,
  triageDecisions?: Map<string, TriageDecision>,
  resolutionScope: QueueResolutionScope = 'ACTIVE_ONLY',
  execContext?: ExecutionContext,
  parentContinuation: PendingContinuation | null = null
): TurnExecutionLog {
  state.pendingContinuation = null;
  const active = state.players[state.activePlayerId];
  const events: string[] = accumulatedEvents;

  const saveQueueContinuation = (pausedPlayerId: PlayerId): PendingContinuation => {
    const cont: PendingContinuation = {
      type: 'CONTINUE_QUEUE_RESOLUTION',
      playerId: pausedPlayerId,
      stage: 'RESOLVING_TICKETS',
      countdownDecremented: true,
      resolutionScope,
      parentContinuation: parentContinuation ?? null
    };
    if (execContext) {
      cont.executionContext = { depth: execContext.depth, budgetCount: execContext.budgetCount };
    }
    if (triageDecisions && triageDecisions.size > 0) {
      cont.triageDecisions = Array.from(triageDecisions.entries());
    }
    state.pendingContinuation = cont;
    return cont;
  };

  // Step 2: Queue countdown decrement (strictly once per Shift Start; skipped when ADVANCE_ALL_QUEUES already decremented)
  if (!countdownDecremented) {
    const queuesToDecrement = resolutionScope === 'BOTH_APNAP'
      ? [state.players.p1.queue, state.players.p2.queue]
      : [active.queue];
    for (const q of queuesToDecrement) {
      for (const ticket of q) {
        ticket.remainingTurns = Math.max(0, ticket.remainingTurns - 1);
      }
    }
  }

  // Step 3: Process ready tickets one by one in canonical Tier 1-4 / APNAP order
  while (true) {
    if ((state.status as string) === 'COMPLETED') {
      break;
    }

    const candidateTickets: QueuedTicket[] = resolutionScope === 'BOTH_APNAP'
      ? [...state.players.p1.queue, ...state.players.p2.queue].filter(t => t.remainingTurns === 0)
      : active.queue.filter(t => t.remainingTurns === 0);

    if (candidateTickets.length === 0) {
      break;
    }

    const readyTickets = sortResolvingTickets(candidateTickets, state.activePlayerId);
    const ticket = readyTickets[0];
    const ticketOwnerId: PlayerId = (ticket.ownerId || state.activePlayerId) as PlayerId;
    const ticketOwner = state.players[ticketOwnerId] || active;
    const queueIdx = ticketOwner.queue.findIndex(t => t.id === ticket.id);
    if (queueIdx === -1) break;

    // Look up canonical definition for cardType & payload fallback
    const canonicalDef = lookupCardDefinition(ticket.cardId, state);

    // Check if ticket is INCIDENT (bypasses Capacity Triage and battlefield limits)
    const isIncident =
      ticket.cardType === 'INCIDENT' ||
      ticket.cardInstance?.cardType === 'INCIDENT' ||
      canonicalDef?.cardType === 'INCIDENT';

    if (isIncident) {
      ticketOwner.queue.splice(queueIdx, 1);

      let incidentCard: CardInstance;
      if (ticket.cardInstance) {
        incidentCard = reapplyPropertyDescriptors(ticket.cardInstance);
        incidentCard.ownerId = ticketOwnerId;
        incidentCard.cardType = 'INCIDENT';
        if ((!incidentCard.abilities || incidentCard.abilities.length === 0) && ticket.abilities && ticket.abilities.length > 0) {
          incidentCard.abilities = JSON.parse(JSON.stringify(ticket.abilities));
        }
        if ((!incidentCard.abilities || incidentCard.abilities.length === 0) && canonicalDef?.abilities && canonicalDef.abilities.length > 0) {
          incidentCard.abilities = JSON.parse(JSON.stringify(canonicalDef.abilities));
        }
      } else if (canonicalDef) {
        incidentCard = instantiateCard(canonicalDef, ticketOwnerId, 'RESOLVING');
        if ((!incidentCard.abilities || incidentCard.abilities.length === 0) && ticket.abilities && ticket.abilities.length > 0) {
          incidentCard.abilities = JSON.parse(JSON.stringify(ticket.abilities));
        }
      } else {
        state.instanceCounter = (state.instanceCounter || 0) + 1;
        incidentCard = reapplyPropertyDescriptors({
          instanceId: `inst_${ticketOwnerId}_${ticket.cardId || 'incident'}_${state.instanceCounter}`,
          cardDefId: ticket.cardId || 'UNKNOWN_INCIDENT',
          ownerId: ticketOwnerId,
          currentZone: 'RESOLVING',
          baseCost: ticket.baseCost,
          currentCost: ticket.baseCost,
          canQueueDiscount: true,
          isReroutedFromQueue: false,
          influence: ticket.influence,
          efficiency: 0,
          stamina: 0,
          maxStamina: 0,
          temporaryStaminaBuffer: 0,
          hasOnDeployAbility: false,
          isFrontDeskGuard: false,
          isRush: false,
          cardType: 'INCIDENT',
          abilities: ticket.abilities ? JSON.parse(JSON.stringify(ticket.abilities)) : [],
          baseTemplate: ticket.baseTemplate ? JSON.parse(JSON.stringify(ticket.baseTemplate)) : undefined
        });
      }

      incidentCard.currentZone = 'RESOLVING';
      events.push(`Ticket ${ticket.id} (${ticket.cardName}) expired as Incident and began resolution.`);

      const currentQueueFrame: Extract<PendingContinuation, { type: 'CONTINUE_QUEUE_RESOLUTION' }> = {
        type: 'CONTINUE_QUEUE_RESOLUTION',
        playerId: ticketOwner.id,
        stage: 'RESOLVING_TICKETS',
        countdownDecremented: true,
        resolutionScope,
        parentContinuation: parentContinuation ?? null
      };
      if (triageDecisions && triageDecisions.size > 0) {
        currentQueueFrame.triageDecisions = Array.from(triageDecisions.entries());
      }
      if (execContext) {
        currentQueueFrame.executionContext = { depth: execContext.depth, budgetCount: execContext.budgetCount };
      }

      const incExec: ExecutionContext = execContext || { depth: 0, budgetCount: 0 };
      const incRes = beginIncidentResolution(
        state,
        events,
        ticketOwner.id,
        incidentCard,
        incExec,
        currentQueueFrame,
        triageDecisions
      );

      if (incRes.suspended || isOperationSuspended(state)) {
        // BeginIncidentResolution/ContinueIncidentResolution owns state.pendingContinuation while paused
        state.historyLog.push(...events);
        return {
          phase: 'SHIFT_START',
          playerId: state.activePlayerId,
          turn: state.currentTurn,
          events
        };
      }

      continue;
    }

    // Check if ticket is EQUIPMENT (via ticket field, cardInstance, or canonical registry)
    const isEquipment =
      ticket.cardType === 'EQUIPMENT' ||
      ticket.cardInstance?.cardType === 'EQUIPMENT' ||
      canonicalDef?.cardType === 'EQUIPMENT';

    if (isEquipment) {
      // Spliced from queue exactly once
      ticketOwner.queue.splice(queueIdx, 1);

      const eqOwnerId: PlayerId = ticket.cardInstance?.ownerId || ticket.ownerId || ticketOwner.id;
      const eqOwner = state.players[eqOwnerId] || ticketOwner;

      const isMalformedBonus = (bonus: any): boolean => {
        if (bonus === undefined) return false;
        if (typeof bonus !== 'object' || bonus === null) return true;
        const fields = [bonus.efficiency, bonus.stamina, bonus.maxStamina];
        return fields.some(v => v !== undefined && (typeof v !== 'number' || Number.isNaN(v)));
      };

      const quarantineTicket = (cardToQuarantine: CardInstance, reason: string) => {
        cardToQuarantine.isQuarantined = true;
        cardToQuarantine.currentZone = 'BREAKROOM';
        cardToQuarantine.ownerId = eqOwnerId;
        cardToQuarantine.equipmentBonus = { efficiency: 0, maxStamina: 0, grantedKeywords: [] };
        if (!eqOwner.breakroom.some(c => c.instanceId === cardToQuarantine.instanceId)) {
          eqOwner.breakroom.push(cardToQuarantine);
        }
        eqOwner.pendingEscrowRefund = (eqOwner.pendingEscrowRefund || 0) + ticket.effectiveCost;
        const warnMsg = `WARNING: Equipment ticket ${ticket.id} (${ticket.cardId || 'UNKNOWN'}) quarantined to Breakroom: ${reason} Refunded ${ticket.effectiveCost} Shift escrow.`;
        events.push(warnMsg);
        console.warn(warnMsg);
      };

      let eqCard: CardInstance;
      if (!ticket.cardInstance) {
        // Legacy queued ticket lacking cardInstance: hydrate via registry lookup
        if (!canonicalDef || canonicalDef.cardType !== 'EQUIPMENT') {
          state.instanceCounter = (state.instanceCounter || 0) + 1;
          const quarantinedCard: CardInstance = reapplyPropertyDescriptors({
            instanceId: `inst_${eqOwnerId}_${ticket.cardId || 'malformed'}_${state.instanceCounter}`,
            cardDefId: ticket.cardId || 'UNKNOWN_EQUIPMENT',
            ownerId: eqOwnerId,
            currentZone: 'BREAKROOM',
            baseCost: ticket.baseCost,
            currentCost: ticket.baseCost,
            canQueueDiscount: true,
            isReroutedFromQueue: false,
            influence: ticket.influence,
            efficiency: 0,
            stamina: 0,
            maxStamina: 0,
            temporaryStaminaBuffer: 0,
            hasOnDeployAbility: false,
            isFrontDeskGuard: false,
            isRush: false,
            cardType: 'EQUIPMENT',
            isQuarantined: true,
            equipmentBonus: { efficiency: 0, maxStamina: 0, grantedKeywords: [] },
            attachments: []
          });
          quarantineTicket(
            quarantinedCard,
            canonicalDef ? `Canonical definition cardType is '${canonicalDef.cardType}', expected 'EQUIPMENT'.` : 'Unknown or unresolvable legacy Equipment definition.'
          );
          continue;
        }

        eqCard = instantiateCard(canonicalDef, eqOwnerId, 'BOOKING_QUEUE');
        if ((!eqCard.abilities || eqCard.abilities.length === 0) && ticket.abilities && ticket.abilities.length > 0) {
          eqCard.abilities = JSON.parse(JSON.stringify(ticket.abilities));
        }
        if (canonicalDef.equipmentBonus === undefined) {
          eqCard.equipmentBonus = { efficiency: 0, maxStamina: 0, grantedKeywords: [] };
          const warnMsg = `WARNING: Legacy Equipment '${ticket.cardId}' has missing equipmentBonus; defaulting additive bonuses to zero.`;
          events.push(warnMsg);
          console.warn(warnMsg);
        }
        ticket.cardInstance = eqCard;
      } else {
        eqCard = reapplyPropertyDescriptors(ticket.cardInstance);
        if (eqCard.isQuarantined || !eqCard.cardDefId || isMalformedBonus(eqCard.equipmentBonus)) {
          quarantineTicket(
            eqCard,
            eqCard.isQuarantined ? 'Card instance is flagged as quarantined.' : 'Malformed Equipment payload (invalid cardDefId or equipmentBonus).'
          );
          continue;
        }
        eqCard.ownerId = eqOwnerId;
        eqCard.cardType = 'EQUIPMENT';
        if (eqCard.equipmentBonus === undefined) {
          if (canonicalDef?.equipmentBonus) {
            eqCard.equipmentBonus = JSON.parse(JSON.stringify(canonicalDef.equipmentBonus));
          } else {
            eqCard.equipmentBonus = { efficiency: 0, maxStamina: 0, grantedKeywords: [] };
            const warnMsg = `WARNING: Equipment '${eqCard.cardDefId}' missing equipmentBonus; defaulting additive bonuses to zero.`;
            events.push(warnMsg);
            console.warn(warnMsg);
          }
        }
      }

      // Scan owner's battlefield for eligible host characters (stamina > 0 and attachments.length < 2)
      const eligibleHosts = ticketOwner.battlefield.filter(s => s.card.stamina > 0 && (s.card.attachments?.length || 0) < 2);

      if (eligibleHosts.length === 0) {
        // Zero hosts: Fallback reroute to original owner (Hand if < 8, Breakroom if >= 8) and refund escrow
        if (eqOwner.hand.length < 8) {
          eqCard.currentZone = 'HAND';
          eqOwner.hand.push(eqCard);
          events.push(`Equipment ${ticket.cardName} could not attach (no eligible hosts). Rerouted to Hand.`);
        } else {
          eqCard.currentZone = 'BREAKROOM';
          eqOwner.breakroom.push(eqCard);
          events.push(`Equipment ${ticket.cardName} could not attach and Hand was full. Discarded to Breakroom.`);
        }
        eqOwner.pendingEscrowRefund = (eqOwner.pendingEscrowRefund || 0) + ticket.effectiveCost;
        events.push(`Player ${eqOwnerId.toUpperCase()} received ${ticket.effectiveCost} Shift escrow refund for unattached equipment.`);
        continue;
      } else if (eligibleHosts.length === 1) {
        // Exactly one host: Automatically attach
        const targetHost = eligibleHosts[0].card;
        targetHost.attachments = targetHost.attachments || [];
        eqCard.currentZone = 'BATTLEFIELD';
        targetHost.attachments.push(eqCard);
        recalculateCharacterStats(targetHost);
        recalculateKeywords(targetHost);
        if (eqCard.abilities?.some(a => a.abilityId === 'ABILITY_DIVINE_LANYARD') || eqCard.cardDefId === 'c_griffin' || eqCard.cardDefId === 'divine_lanyard' || eqCard.cardDefId === 'hockeycard_GRIFF') {
          grantFirstDamageShield(targetHost, eqCard.instanceId);
        }
        events.push(`Equipment ${ticket.cardName} automatically attached to ${targetHost.cardDefId}.`);
        if (eqCard.abilities?.some(a => a.trigger === 'ON_DEPLOY')) {
          const onDeployRes = dispatchTriggers(state, 'ON_DEPLOY', {
            trigger: 'ON_DEPLOY',
            sourceInstanceId: eqCard.instanceId,
            sourcePlayerId: ticketOwner.id,
            sourceCardType: 'EQUIPMENT',
            hostInstanceId: targetHost.instanceId
          }, execContext);
          events.push(...onDeployRes.events);
          if (isOperationSuspended(state)) {
            saveQueueContinuation(ticketOwner.id);
            state.historyLog.push(...events);
            return {
              phase: 'SHIFT_START',
              playerId: state.activePlayerId,
              turn: state.currentTurn,
              events
            };
          }
        }
        continue;
      } else {
        // Multiple eligible hosts: Open selection prompt and suspend queue resolution
        state.pendingDecision = {
          type: 'EQUIPMENT_ATTACHMENT_SELECTION',
          playerId: ticketOwner.id,
          ticket: ticket,
          eligibleHostInstanceIds: eligibleHosts.map(s => s.card.instanceId)
        };
        saveQueueContinuation(ticketOwner.id);
        events.push(`Equipment ${ticket.cardName} ready. Awaiting host selection from Player ${ticketOwner.id.toUpperCase()}.`);
        state.historyLog.push(...events);
        return {
          phase: 'SHIFT_START',
          playerId: state.activePlayerId,
          turn: state.currentTurn,
          events
        };
      }
    }

    // E-19: Check if ticket is POLICY (enacts into activePolicy slot, never deploys as a Character minion)
    const isPolicy =
      ticket.cardType === 'POLICY' ||
      ticket.cardInstance?.cardType === 'POLICY' ||
      canonicalDef?.cardType === 'POLICY';

    if (isPolicy) {
      ticketOwner.queue.splice(queueIdx, 1);

      let policyCard: CardInstance;
      if (ticket.cardInstance) {
        policyCard = reapplyPropertyDescriptors(ticket.cardInstance);
        policyCard.ownerId = ticketOwnerId;
        policyCard.cardType = 'POLICY';
        if ((!policyCard.abilities || policyCard.abilities.length === 0) && ticket.abilities && ticket.abilities.length > 0) {
          policyCard.abilities = JSON.parse(JSON.stringify(ticket.abilities));
        }
        if ((!policyCard.abilities || policyCard.abilities.length === 0) && canonicalDef?.abilities && canonicalDef.abilities.length > 0) {
          policyCard.abilities = JSON.parse(JSON.stringify(canonicalDef.abilities));
        }
      } else if (canonicalDef) {
        policyCard = instantiateCard(canonicalDef, ticketOwnerId, 'BATTLEFIELD');
      } else {
        state.instanceCounter = (state.instanceCounter || 0) + 1;
        policyCard = reapplyPropertyDescriptors({
          instanceId: `inst_${ticketOwnerId}_${ticket.cardId || 'policy'}_${state.instanceCounter}`,
          cardDefId: ticket.cardId || 'UNKNOWN_POLICY',
          ownerId: ticketOwnerId,
          currentZone: 'BATTLEFIELD',
          baseCost: ticket.baseCost,
          currentCost: ticket.baseCost,
          canQueueDiscount: true,
          isReroutedFromQueue: false,
          influence: ticket.influence,
          efficiency: 0,
          stamina: 0,
          maxStamina: 0,
          temporaryStaminaBuffer: 0,
          hasOnDeployAbility: false,
          isFrontDeskGuard: false,
          isRush: false,
          cardType: 'POLICY',
          abilities: ticket.abilities ? JSON.parse(JSON.stringify(ticket.abilities)) : [],
          baseTemplate: ticket.baseTemplate ? JSON.parse(JSON.stringify(ticket.baseTemplate)) : undefined
        });
      }

      if (ticketOwner.activePolicy) {
        ticketOwner.activePolicy.currentZone = 'BREAKROOM';
        ticketOwner.breakroom.push(ticketOwner.activePolicy);
        events.push(`Previous Policy ${ticketOwner.activePolicy.cardDefId} repealed and moved to Breakroom.`);
      }
      policyCard.currentZone = 'BATTLEFIELD';
      ticketOwner.activePolicy = policyCard;
      events.push(`Ticket ${ticket.id} (${ticket.cardName}) expired and enacted Policy ${policyCard.cardDefId} for Player ${ticketOwnerId.toUpperCase()}.`);

      const policyExec: ExecutionContext = execContext || { depth: 0, budgetCount: 0 };
      if (policyCard.abilities?.some(a => a.trigger === 'ON_DEPLOY')) {
        const onDeployRes = dispatchTriggers(state, 'ON_DEPLOY', {
          trigger: 'ON_DEPLOY',
          sourceInstanceId: policyCard.instanceId,
          sourcePlayerId: ticketOwnerId,
          sourceCardType: 'POLICY'
        }, policyExec);
        events.push(...onDeployRes.events);
        if (isOperationSuspended(state)) {
          saveQueueContinuation(ticketOwner.id);
          state.historyLog.push(...events);
          return {
            phase: 'SHIFT_START',
            playerId: state.activePlayerId,
            turn: state.currentTurn,
            events
          };
        }
      }
      continue;
    }

    // Check board space for Character cards
    if (ticketOwner.battlefield.length < MAX_BATTLEFIELD_CAPACITY) {
      // Standard deployment: remove ticket from queue first
      ticketOwner.queue.splice(queueIdx, 1);
      state.instanceCounter = (state.instanceCounter || 0) + 1;
      const deployedCard: CardInstance = reapplyPropertyDescriptors(ticket.cardInstance ? {
        ...ticket.cardInstance,
        currentZone: 'BATTLEFIELD',
        ownerId: ticketOwner.id
      } : {
        instanceId: `inst_${ticketOwner.id}_${ticket.cardId}_${state.instanceCounter}`,
        cardDefId: ticket.cardId,
        ownerId: ticketOwner.id,
        currentZone: 'BATTLEFIELD',
        baseCost: ticket.baseCost,
        currentCost: ticket.baseCost,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        influence: ticket.influence,
        attack: ticket.baseTemplate ? (ticket.baseTemplate.attack ?? ticket.baseTemplate.efficiency) : (ticket.efficiency ?? 2),
        health: ticket.baseTemplate ? (ticket.baseTemplate.health ?? ticket.baseTemplate.stamina) : (ticket.stamina ?? 3),
        maxHealth: ticket.baseTemplate ? (ticket.baseTemplate.health ?? ticket.baseTemplate.stamina) : (ticket.maxStamina ?? 3),
        temporaryHealthBuffer: 0,
        temporaryAttackBuffer: 0,
        efficiency: ticket.baseTemplate ? ticket.baseTemplate.efficiency : (ticket.efficiency ?? 2),
        stamina: ticket.baseTemplate ? ticket.baseTemplate.stamina : (ticket.stamina ?? 3),
        maxStamina: ticket.baseTemplate ? ticket.baseTemplate.stamina : (ticket.maxStamina ?? 3),
        temporaryStaminaBuffer: 0,
        temporaryEfficiencyBuffer: 0,
        hasOnDeployAbility: !!ticket.hasOnDeployAbility,
        isFrontDeskGuard: ticket.baseTemplate ? ticket.baseTemplate.isFrontDeskGuard : false,
        isRush: ticket.baseTemplate ? ticket.baseTemplate.isRush : false,
        isFirstResponder: ticket.baseTemplate ? ticket.baseTemplate.isFirstResponder : false,
        isInfiltration: ticket.baseTemplate ? ticket.baseTemplate.isInfiltration : false,
        abilities: ticket.abilities ? JSON.parse(JSON.stringify(ticket.abilities)) : [],
        baseTemplate: ticket.baseTemplate ? JSON.parse(JSON.stringify(ticket.baseTemplate)) : undefined
      });

      let freeSlotIdx = 0;
      while (freeSlotIdx < 9 && ticketOwner.battlefield.some(s => s.slotId === `slot_${freeSlotIdx}`)) freeSlotIdx++;
      ticketOwner.battlefield.push({
        slotId: `slot_${freeSlotIdx}`,
        card: deployedCard,
        canAttack: false, // Summoning sickness
        enteredTurn: state.currentTurn
      });

      events.push(`Ticket ${ticket.id} (${ticket.cardName}) resolved directly onto battlefield.`);
      if (ticket.hasOnDeployAbility) {
        events.push(`On Deploy ability triggered for ${ticket.cardName}.`);
      }
      const deployRes = dispatchTriggers(state, 'ON_DEPLOY', {
        trigger: 'ON_DEPLOY',
        sourceInstanceId: deployedCard.instanceId,
        sourcePlayerId: ticketOwner.id
      }, execContext);
      events.push(...deployRes.events);

      if (isOperationSuspended(state)) {
        saveQueueContinuation(ticketOwner.id);
        state.historyLog.push(...events);
        return {
          phase: 'SHIFT_START',
          playerId: state.activePlayerId,
          turn: state.currentTurn,
          events
        };
      }
    } else {
      // Saturated battlefield (10/10) -> Check if decision was provided
      const decision = triageDecisions?.get(ticket.id);
      if (!decision) {
        // Pause in SHIFT_START and prompt ticketOwner for mandatory decision
        state.pendingDecision = {
          type: 'CAPACITY_TRIAGE',
          playerId: ticketOwner.id,
          ticketId: ticket.id,
          cardDefId: ticket.cardId,
          cardName: ticket.cardName,
          effectiveCost: ticket.effectiveCost,
          baseCost: ticket.baseCost,
          influence: ticket.influence,
          hasOnDeployAbility: !!ticket.hasOnDeployAbility,
          allowedOptions: [
            {
              type: 'RETIRE_EXISTING',
              description: 'Retire an existing friendly unit to Breakroom and deploy arriving character.',
              isAvailable: ticketOwner.battlefield.length > 0,
              unavailableReason: ticketOwner.battlefield.length > 0 ? null : 'No friendly characters on the Front Counter to retire.'
            },
            {
              type: 'REROUTE_TO_HAND',
              description: 'Reroute arriving character to hand with full escrow refund at base Shift cost.',
              isAvailable: ticketOwner.hand.length < 8,
              unavailableReason: ticketOwner.hand.length >= 8 ? 'Hand is at maximum capacity (8 cards).' : null
            },
            {
              type: 'DISCARD_TO_BREAKROOM',
              description: 'Discard arriving character directly to Breakroom with zero refund.',
              isAvailable: true,
              unavailableReason: null
            }
          ]
        };
        saveQueueContinuation(ticketOwner.id);
        events.push(`Battlefield full (5/5). Capacity Triage required for ticket ${ticket.id} (${ticket.cardName}). Pausing in SHIFT_START.`);
        state.historyLog.push(...events);
        return {
          phase: 'SHIFT_START',
          playerId: state.activePlayerId,
          turn: state.currentTurn,
          events
        };
      }

/**
 * Reconstructs a CardInstance from an arriving QueuedTicket while preserving
 * card classification metadata (cardType, subtype, isWorkStudy, isSupervisor, isUnique).
 */
function buildCardFromTicket(
  state: GameState,
  ticket: QueuedTicket,
  ownerId: PlayerId,
  currentZone: CardInstance['currentZone'],
  overrides: Partial<CardInstance> = {}
): CardInstance {
  state.instanceCounter = (state.instanceCounter || 0) + 1;
  const canonicalDef = lookupCardDefinition(ticket.cardId, state);
  const src = ticket.cardInstance;
  const baseAttack = ticket.baseTemplate
    ? (ticket.baseTemplate.attack ?? ticket.baseTemplate.efficiency)
    : (src?.attack ?? src?.efficiency ?? canonicalDef?.attack ?? canonicalDef?.efficiency ?? ticket.efficiency ?? 2);
  const baseHealth = ticket.baseTemplate
    ? (ticket.baseTemplate.health ?? ticket.baseTemplate.stamina)
    : (src?.health ?? src?.stamina ?? canonicalDef?.health ?? canonicalDef?.stamina ?? ticket.stamina ?? 3);
  const baseMaxHealth = ticket.baseTemplate
    ? (ticket.baseTemplate.maxHealth ?? ticket.baseTemplate.maxStamina ?? baseHealth)
    : (src?.maxHealth ?? src?.maxStamina ?? canonicalDef?.maxHealth ?? canonicalDef?.maxStamina ?? ticket.maxStamina ?? baseHealth);

  return reapplyPropertyDescriptors({
    ...(src ? JSON.parse(JSON.stringify(src)) : {}),
    instanceId: `inst_${ownerId}_${ticket.cardId}_${state.instanceCounter}`,
    cardDefId: ticket.cardId,
    ownerId,
    currentZone,
    cardType: ticket.cardType ?? src?.cardType ?? canonicalDef?.cardType ?? 'CHARACTER',
    isWorkStudy: src?.isWorkStudy ?? canonicalDef?.isWorkStudy,
    isSupervisor: src?.isSupervisor ?? canonicalDef?.isSupervisor,
    isUnique: src?.isUnique ?? canonicalDef?.isUnique,
    subtype: src?.subtype ?? canonicalDef?.subtype,
    rarity: src?.rarity ?? canonicalDef?.rarity,
    baseCost: ticket.baseCost,
    currentCost: ticket.baseCost,
    canQueueDiscount: true,
    isReroutedFromQueue: false,
    influence: ticket.influence,
    attack: baseAttack,
    health: baseHealth,
    maxHealth: baseMaxHealth,
    temporaryHealthBuffer: 0,
    temporaryAttackBuffer: 0,
    efficiency: ticket.baseTemplate ? ticket.baseTemplate.efficiency : baseAttack,
    stamina: ticket.baseTemplate ? ticket.baseTemplate.stamina : baseHealth,
    maxStamina: ticket.baseTemplate ? ticket.baseTemplate.stamina : baseMaxHealth,
    temporaryStaminaBuffer: 0,
    temporaryEfficiencyBuffer: 0,
    temporaryBuffAttack: 0,
    temporaryBuffHealth: 0,
    temporaryBuffDuration: undefined,
    temporaryBuffExpiresTurn: undefined,
    temporaryBuffExpiresAtShiftStartOf: undefined,
    isSilenced: false,
    hasTriggeredClockOut: false,
    hasOnDeployAbility: !!ticket.hasOnDeployAbility,
    isFrontDeskGuard: ticket.baseTemplate ? ticket.baseTemplate.isFrontDeskGuard : Boolean(src?.isFrontDeskGuard ?? canonicalDef?.isFrontDeskGuard),
    isRush: ticket.baseTemplate ? ticket.baseTemplate.isRush : Boolean(src?.isRush ?? canonicalDef?.isRush),
    isFirstResponder: ticket.baseTemplate ? ticket.baseTemplate.isFirstResponder : Boolean(src?.isFirstResponder ?? canonicalDef?.isFirstResponder),
    isInfiltration: ticket.baseTemplate ? ticket.baseTemplate.isInfiltration : Boolean(src?.isInfiltration ?? canonicalDef?.isInfiltration),
    abilities: ticket.abilities ? JSON.parse(JSON.stringify(ticket.abilities)) : (src?.abilities ? JSON.parse(JSON.stringify(src.abilities)) : []),
    baseTemplate: ticket.baseTemplate ? JSON.parse(JSON.stringify(ticket.baseTemplate)) : (src?.baseTemplate ? JSON.parse(JSON.stringify(src.baseTemplate)) : undefined),
    ...overrides
  });
}

      if (decision.type === 'RETIRE_EXISTING') {
        const boardIdx = ticketOwner.battlefield.findIndex(s => s.card.instanceId === decision.boardUnitId);
        if (boardIdx >= 0) {
          const retiredSlot = ticketOwner.battlefield.splice(boardIdx, 1)[0];
          const retired = retiredSlot.card;
          const retiredSlotId = retiredSlot.slotId;
          cleanupCharacterAttachments(state, retired);
          retired.currentZone = 'BREAKROOM';
          if (retired.isToken) {
            events.push(`${retired.cardDefId} vanished from the battlefield on capacity triage (token).`);
          } else {
            ticketOwner.breakroom.push(retired);
          }

          ticketOwner.queue.splice(queueIdx, 1);
          const deployedCard = buildCardFromTicket(state, ticket, ticketOwner.id, 'BATTLEFIELD');

          ticketOwner.battlefield.push({
            slotId: retiredSlotId,
            card: deployedCard,
            canAttack: false,
            enteredTurn: state.currentTurn
          });
          events.push(`Triage Option 1: Retired ${retired.cardDefId}, deployed arriving ${ticket.cardName}.`);
          if (ticket.hasOnDeployAbility) {
            events.push(`On Deploy ability triggered for ${ticket.cardName}.`);
          }
          const triageDeployRes = dispatchTriggers(state, 'ON_DEPLOY', {
            trigger: 'ON_DEPLOY',
            sourceInstanceId: deployedCard.instanceId,
            sourcePlayerId: ticketOwner.id
          }, execContext);
          events.push(...triageDeployRes.events);

          if (isOperationSuspended(state)) {
            saveQueueContinuation(ticketOwner.id);
            state.historyLog.push(...events);
            return {
              phase: 'SHIFT_START',
              playerId: state.activePlayerId,
              turn: state.currentTurn,
              events
            };
          }
        }
      } else if (decision.type === 'REROUTE_TO_HAND') {
        if (ticketOwner.hand.length < 8) {
          ticketOwner.queue.splice(queueIdx, 1);
          const refund = ticket.effectiveCost;
          ticketOwner.shiftHours = (ticketOwner.shiftHours || 0) + refund; // compatibility
          ticketOwner.pendingEscrowRefund = (ticketOwner.pendingEscrowRefund || 0) + refund;
          ticketOwner.currentShift += refund;

          const reroutedCard = buildCardFromTicket(state, ticket, ticketOwner.id, 'HAND', {
            canQueueDiscount: false,
            isReroutedFromQueue: true
          });
          ticketOwner.hand.push(reroutedCard);
          events.push(`Triage Option 2: Rerouted ${ticket.cardName} to hand at base cost ${ticket.baseCost}. Refunded ${refund} Shift.`);
        } else {
          // Hand cap exceeded: forced discard
          ticketOwner.queue.splice(queueIdx, 1);
          const discardedCard = buildCardFromTicket(state, ticket, ticketOwner.id, 'BREAKROOM');
          ticketOwner.breakroom.push(discardedCard);
          events.push(`Triage Option 2 failed (hand cap 8). Arriving ticket discarded.`);
        }
      } else {
        // Option 3: Discard
        ticketOwner.queue.splice(queueIdx, 1);
        const discardedCard = buildCardFromTicket(state, ticket, ticketOwner.id, 'BREAKROOM');
        ticketOwner.breakroom.push(discardedCard);
        events.push(`Triage Option 3: Ticket ${ticket.cardName} discarded to Breakroom.`);
      }
    }
  }

  evaluateStateBasedActions(state, execContext);
  if (isOperationSuspended(state) && !state.pendingContinuation) {
    saveQueueContinuation(state.activePlayerId);
  }
  state.historyLog.push(...events);

  return {
    phase: 'SHIFT_START',
    playerId: state.activePlayerId,
    turn: state.currentTurn,
    events,
    parentContinuation: !isOperationSuspended(state) ? (parentContinuation ?? null) : undefined
  };
}

/**
 * Executes Phase 2: Shift Budgeting
 */
export function executeShiftBudgeting(state: GameState): TurnExecutionLog {
  const active = state.players[state.activePlayerId];
  const events: string[] = [];

  // Step 1: Increment Maximum Shift Capacity (+1 up to 10)
  active.baseShiftCapacity = Math.min(10, active.baseShiftCapacity + 1);
  events.push(`Base Shift Capacity increased to ${active.baseShiftCapacity}.`);

  // Step 2: Promote Phase 1 escrow refund to active temporary Shift
  const escrowRefund = active.pendingEscrowRefund || 0;
  active.temporaryShift = (active.temporaryShift || 0) + escrowRefund;
  active.pendingEscrowRefund = 0;

  // Step 3: Refill spendable Shift to base capacity + active temporary Shift
  active.currentShift = active.baseShiftCapacity + active.temporaryShift;
  events.push(`Spendable Shift refilled to ${active.currentShift} (${active.baseShiftCapacity} base + ${active.temporaryShift} temporary).`);

  evaluateStateBasedActions(state);
  state.historyLog.push(...events);

  return {
    phase: 'SHIFT_BUDGETING',
    playerId: state.activePlayerId,
    turn: state.currentTurn,
    events
  };
}

/**
 * Executes Phase 3: Administrative Draw
 */
export function executeAdministrativeDraw(state: GameState): TurnExecutionLog {
  const active = state.players[state.activePlayerId];
  const events: string[] = [];

  if (active.deck.length === 0) {
    // Burnout Fatigue Progression: 1, 2, 3, 4...
    active.fatigueCount += 1;
    const curHealth = active.playerHealth ?? active.morale;
    active.playerHealth = curHealth - active.fatigueCount;
    active.morale = active.playerHealth;
    events.push(`Burnout Fatigue! Deck empty. Active player took ${active.fatigueCount} fatigue damage (Player Health: ${active.playerHealth}).`);
  } else {
    const drawn = active.deck.shift()!;
    if (active.hand.length < 8) {
      drawn.currentZone = 'HAND';
      active.hand.push(drawn);
      events.push(`Drew card ${drawn.cardDefId} into hand (Hand size: ${active.hand.length}).`);
    } else {
      // Hand cap exceeded: burned directly to Breakroom
      drawn.currentZone = 'BREAKROOM';
      active.breakroom.push(drawn);
      events.push(`Hand full (8 cards). Card ${drawn.cardDefId} burned to Breakroom.`);
    }
  }

  evaluateStateBasedActions(state);
  state.historyLog.push(...events);

  return {
    phase: 'ADMINISTRATIVE_DRAW',
    playerId: state.activePlayerId,
    turn: state.currentTurn,
    events
  };
}

/**
 * Executes Phase 5: Clock Out (End Phase)
 */
export function executeClockOut(state: GameState): TurnExecutionLog {
  const active = state.players[state.activePlayerId];
  const events: string[] = [];

  // Dispatch END_OF_SHIFT triggers for friendly battlefield units once
  resetAbilityExecutionBudget();
  const endRes = dispatchTriggers(state, 'END_OF_SHIFT', {
    trigger: 'END_OF_SHIFT',
    sourceInstanceId: '',
    sourcePlayerId: active.id
  });
  events.push(...endRes.events);

  // Telephoto Zoom check: Character with Telephoto Zoom occupying centre slot (slot_2) generates +1 Attack at End of Shift
  const centreSlot = active.battlefield.find((s, idx) => s.slotId === 'slot_2' || idx === 2);
  if (centreSlot && centreSlot.card && centreSlot.card.stamina > 0 && !centreSlot.card.isSilenced) {
    if (centreSlot.card.abilities?.some(a => a.name === 'Telephoto Zoom' || a.abilityId === 'ABILITY_TELEPHOTO_ZOOM')) {
      const curAtk = (centreSlot.card.attack ?? centreSlot.card.efficiency ?? 0) + 1;
      centreSlot.card.permanentPromotionEfficiency = (centreSlot.card.permanentPromotionEfficiency || 0) + 1;
      centreSlot.card.permanentPromotionAttack = centreSlot.card.permanentPromotionEfficiency;
      centreSlot.card.attack = curAtk;
      centreSlot.card.efficiency = curAtk;
      events.push(`Telephoto Zoom: ${centreSlot.card.cardDefId} gained +1 Attack for occupying centre slot. (Total Attack: ${centreSlot.card.attack ?? centreSlot.card.efficiency})`);
    }
  }

  if (endRes.pendingDecisionCreated || state.pendingDecision !== null || (state.pendingTriggerQueue && state.pendingTriggerQueue.length > 0)) {
    state.pendingContinuation = {
      type: 'CONTINUE_CLOCK_OUT',
      playerId: active.id,
      stage: 'AWAITING_END_OF_SHIFT'
    };
    state.historyLog.push(...events);
    return {
      phase: 'CLOCK_OUT',
      playerId: active.id,
      turn: state.currentTurn,
      events
    };
  }

  return completeClockOutCleanup(state, events);
}

/**
 * Completes Phase 5 buffer expiration, Shift clearing, SBA sweep, and turn advance after END_OF_SHIFT triggers finish.
 */
export function completeClockOutCleanup(
  state: GameState,
  accumulatedEvents: string[] = []
): TurnExecutionLog {
  state.pendingContinuation = null;
  const active = state.players[state.activePlayerId];
  const events: string[] = accumulatedEvents;

  // Option A Temporary Stamina & Efficiency Buffer turn-end expiration & clamping (E-21: via recalculateCharacterStats)
  for (const player of [state.players.p1, state.players.p2]) {
    for (const slot of player.battlefield) {
      const staBuf = slot.card.temporaryHealthBuffer ?? slot.card.temporaryStaminaBuffer ?? 0;
      const effBuf = slot.card.temporaryAttackBuffer ?? slot.card.temporaryEfficiencyBuffer ?? 0;
      if (staBuf > 0 || effBuf > 0) {
        const curMaxBefore = slot.card.maxHealth ?? slot.card.maxStamina;
        const canUseTemplateRecalc = Boolean(
          slot.card.baseTemplate &&
          calculateEffectiveMaxStamina(slot.card) === curMaxBefore
        );
        if (staBuf > 0) {
          slot.card.temporaryHealthBuffer = 0;
          slot.card.temporaryStaminaBuffer = 0;
        }
        if (effBuf > 0) {
          slot.card.temporaryAttackBuffer = 0;
          slot.card.temporaryEfficiencyBuffer = 0;
        }
        if (canUseTemplateRecalc) {
          recalculateCharacterStats(slot.card);
        } else {
          if (staBuf > 0) {
            const curMax = slot.card.maxHealth ?? slot.card.maxStamina;
            const newMax = Math.max(1, curMax - staBuf);
            slot.card.maxHealth = newMax;
            slot.card.maxStamina = newMax;
            const curHp = slot.card.health ?? slot.card.stamina;
            const newHp = Math.min(curHp, newMax);
            slot.card.health = newHp;
            slot.card.stamina = newHp;
          }
          if (effBuf > 0) {
            const curAtk = slot.card.attack ?? slot.card.efficiency ?? 0;
            const newAtk = Math.max(0, curAtk - effBuf);
            slot.card.attack = newAtk;
            slot.card.efficiency = newAtk;
          }
        }
        if (staBuf > 0) {
          events.push(`Temporary Health buff expired on ${slot.card.cardDefId}. Clamped to ${slot.card.health ?? slot.card.stamina}/${slot.card.maxHealth ?? slot.card.maxStamina}.`);
        }
        if (effBuf > 0) {
          events.push(`Temporary Attack buff expired on ${slot.card.cardDefId}. Attack reset to ${slot.card.attack ?? slot.card.efficiency}.`);
        }
      }
    }
  }

  // Turn handover damage history tracking:
  // Transfer damageTakenThisShift to damageTakenLastTurn and reset damageTakenThisShift to 0
  for (const player of [state.players.p1, state.players.p2]) {
    for (const slot of player.battlefield) {
      slot.card.damageTakenLastTurn = slot.card.damageTakenThisShift || 0;
      slot.card.damageTakenThisShift = 0;
    }
  }

  // Clear unspent temporary Shift
  active.temporaryShift = 0;
  active.pendingEscrowRefund = 0;
  active.currentShift = 0; // Cleared until next turn's Phase 2 refill
  events.push(`Shift concluded. Unspent temporary and regular Shift expired.`);

  // Evaluate state-based actions
  evaluateStateBasedActions(state);

  if (state.status !== 'COMPLETED') {
    // Advance to next player
    if (state.activePlayerId === 'p1') {
      state.activePlayerId = 'p2';
      events.push(`Turn passed to Player 2.`);
    } else {
      state.activePlayerId = 'p1';
      state.currentTurn += 1;
      events.push(`Turn passed to Player 1. Round advanced to turn ${state.currentTurn}.`);
    }
    state.currentPhase = 'SHIFT_START';
    state.shiftStartExecutedFor = undefined;
  }

  state.historyLog.push(...events);

  return {
    phase: 'CLOCK_OUT',
    playerId: active.id,
    turn: state.currentTurn,
    events
  };
}

/**
 * Canonical Phase Progression State Machine:
 * Strictly transitions through:
 * SHIFT_START -> SHIFT_BUDGETING -> ADMINISTRATIVE_DRAW -> OPERATIONAL_ACTION -> CLOCK_OUT -> (Next Player SHIFT_START)
 */
function isMatchCompleted(state: GameState): boolean {
  return (state.status as MatchStatus) === 'COMPLETED';
}

export function advanceToNextPhase(
  state: GameState,
  triageDecisions?: Map<string, TriageDecision>
): { success: boolean; newPhase: GamePhase; error?: string } {
  if (isMatchCompleted(state)) {
    return { success: false, newPhase: state.currentPhase, error: 'Match is already completed.' };
  }

  if (state.pendingDecision !== null) {
    return {
      success: false,
      newPhase: state.currentPhase,
      error: 'Cannot advance phase: Mandatory Capacity Triage decision is pending.'
    };
  }

  if (isOperationSuspended(state)) {
    return {
      success: false,
      newPhase: state.currentPhase,
      error: 'Cannot advance phase: Current operation is suspended.'
    };
  }

  switch (state.currentPhase) {
    case 'SHIFT_START':
      executeShiftStart(state, triageDecisions);
      if (isMatchCompleted(state)) return { success: true, newPhase: 'SHIFT_START' };
      if (isOperationSuspended(state)) {
        return { success: true, newPhase: 'SHIFT_START' };
      }
      state.currentPhase = 'SHIFT_BUDGETING';
      executeShiftBudgeting(state);
      if (isMatchCompleted(state)) return { success: true, newPhase: 'SHIFT_BUDGETING' };
      state.currentPhase = 'ADMINISTRATIVE_DRAW';
      executeAdministrativeDraw(state);
      if (isMatchCompleted(state)) return { success: true, newPhase: 'ADMINISTRATIVE_DRAW' };
      state.currentPhase = 'OPERATIONAL_ACTION';
      return { success: true, newPhase: 'OPERATIONAL_ACTION' };

    case 'SHIFT_BUDGETING':
      state.currentPhase = 'ADMINISTRATIVE_DRAW';
      executeAdministrativeDraw(state);
      if (isMatchCompleted(state)) return { success: true, newPhase: 'ADMINISTRATIVE_DRAW' };
      state.currentPhase = 'OPERATIONAL_ACTION';
      return { success: true, newPhase: 'OPERATIONAL_ACTION' };

    case 'ADMINISTRATIVE_DRAW':
      state.currentPhase = 'OPERATIONAL_ACTION';
      return { success: true, newPhase: 'OPERATIONAL_ACTION' };

    case 'OPERATIONAL_ACTION':
      state.currentPhase = 'CLOCK_OUT';
      executeClockOut(state);
      return { success: true, newPhase: state.currentPhase };

    case 'CLOCK_OUT':
      // From Clock Out, begins the next player's Shift Start
      executeShiftStart(state, triageDecisions);
      if (isMatchCompleted(state)) return { success: true, newPhase: state.currentPhase };
      if (isOperationSuspended(state)) {
        return { success: true, newPhase: 'SHIFT_START' };
      }
      state.currentPhase = 'SHIFT_BUDGETING';
      executeShiftBudgeting(state);
      if (isMatchCompleted(state)) return { success: true, newPhase: 'SHIFT_BUDGETING' };
      state.currentPhase = 'ADMINISTRATIVE_DRAW';
      executeAdministrativeDraw(state);
      if (isMatchCompleted(state)) return { success: true, newPhase: 'ADMINISTRATIVE_DRAW' };
      state.currentPhase = 'OPERATIONAL_ACTION';
      return { success: true, newPhase: 'OPERATIONAL_ACTION' };

    default:
      return { success: false, newPhase: state.currentPhase, error: 'Unknown phase.' };
  }
}
