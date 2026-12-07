import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CardDefinition,
  CardInstance,
  GameState,
  createInitialGameState,
  deserializeGameState,
  instantiateCard,
  moveCardZone,
  resolveAbilitySource,
  serializeGameState
} from '../state.js';
import {
  AbilityDefinition,
  getLegalAbilityTargets,
  isTargetLegal,
  resolveAbilityEffect
} from '../abilities.js';
import { executeAction } from '../actions.js';
import { validateImportedCard } from '../card_importer.js';
import {
  beginIncidentResolution,
  evaluateStateBasedActions,
  executeShiftStart,
  resolveQueueResolution
} from '../turn_manager.js';

function makeEquipDef(id: string, eff = 1, sta = 1): CardDefinition {
  return {
    id,
    name: id,
    cardType: 'EQUIPMENT',
    baseCost: 2,
    influence: 1,
    efficiency: 0,
    stamina: 0,
    equipmentBonus: { efficiency: eff, maxStamina: sta, influence: 0, grantedKeywords: [] }
  };
}

function makeCharDef(id: string, eff = 2, sta = 3, inf = 1, abilities: AbilityDefinition[] = []): CardDefinition {
  return {
    id,
    name: id,
    cardType: 'CHARACTER',
    baseCost: 2,
    influence: inf,
    efficiency: eff,
    stamina: sta,
    hasOnDeployAbility: abilities.some(a => a.trigger === 'ON_DEPLOY'),
    abilities
  };
}

function makeIncidentDef(id: string, cost = 1, abilities: AbilityDefinition[] = []): CardDefinition {
  return {
    id,
    name: id,
    cardType: 'INCIDENT',
    baseCost: cost,
    influence: 1,
    efficiency: 0,
    stamina: 0,
    abilities
  };
}

function makeDeck(prefix: string): CardDefinition[] {
  const deck: CardDefinition[] = [];
  for (let i = 0; i < 15; i++) {
    const c1 = makeCharDef(`${prefix}_a_${i}`);
    deck.push(c1, { ...c1 });
  }
  return deck;
}

function setupBasicMatch(): GameState {
  const state = createInitialGameState({
    matchId: 'test_stage1',
    p1Deck: makeDeck('p1'),
    p2Deck: makeDeck('p2'),
    prngSeed: 42
  });
  state.currentPhase = 'OPERATIONAL_ACTION';
  state.players.p1.currentShift = 10;
  state.players.p2.currentShift = 10;
  return state;
}

function placeOnBoard(state: GameState, playerId: 'p1' | 'p2', def: CardDefinition, canAttack = true): CardInstance {
  const card = instantiateCard(def, playerId, 'BATTLEFIELD');
  state.players[playerId].battlefield.push({
    slotId: `slot_${state.players[playerId].battlefield.length}`,
    card,
    canAttack,
    enteredTurn: state.currentTurn
  });
  return card;
}

describe('Phase 2C-B Stage 1 — Core Schema, Source Resolution & Atomic Effects', () => {
  it('supports RESOLVING zone movement and recursive CONTINUE_INCIDENT source resolution', () => {
    const state = setupBasicMatch();
    const incDef = makeIncidentDef('inc_trace');
    const incCard = instantiateCard(incDef, 'p1', 'HAND');
    state.players.p1.hand.push(incCard);

    const moved = moveCardZone(state, incCard.instanceId, 'RESOLVING');
    assert.equal(moved.success, true);
    assert.equal(incCard.currentZone, 'RESOLVING');

    state.pendingContinuation = {
      type: 'CONTINUE_QUEUE_RESOLUTION',
      playerId: 'p1',
      stage: 'RESOLVING_TICKETS',
      countdownDecremented: true,
      parentContinuation: {
        type: 'CONTINUE_INCIDENT',
        playerId: 'p1',
        incidentCard: incCard,
        stage: 'RESOLVING_EFFECTS',
        nextEffectIndex: 1
      }
    };

    const resolved = resolveAbilitySource(state, incCard.instanceId);
    assert.equal(resolved.status, 'RESOLVED');
    if (resolved.status === 'RESOLVED') {
      assert.equal(resolved.card.instanceId, incCard.instanceId);
      assert.equal(resolved.location.type, 'ZONE_RESIDENT');
      if (resolved.location.type === 'ZONE_RESIDENT') {
        assert.equal(resolved.location.zone, 'RESOLVING');
      }
    }
  });

  it('executes EXHAUST_CHARACTER and fizzles safely if target leaves battlefield', () => {
    const state = setupBasicMatch();
    const enemy = placeOnBoard(state, 'p2', makeCharDef('enemy_ready', 3, 4), true);
    const inc = instantiateCard(makeIncidentDef('inc_exhaust'), 'p1', 'RESOLVING');

    const ab: AbilityDefinition = {
      abilityId: 'AB_EXHAUST',
      name: 'Exhaust Test',
      trigger: 'ON_PLAY',
      targetFilter: 'ANY_ENEMY_CHARACTER',
      effectType: 'EXHAUST_CHARACTER',
      primaryValue: 0,
      requiresManualTarget: true,
      customDescription: 'Exhaust target enemy.'
    };

    const res = resolveAbilityEffect(state, 'p1', inc.instanceId, ab, {
      type: 'CHARACTER',
      characterInstanceId: enemy.instanceId
    });
    assert.equal(res.success, true);
    assert.equal(res.fizzled, undefined);
    assert.equal(state.players.p2.battlefield[0].canAttack, false);

    // Fizzle if defeated/removed
    enemy.stamina = 0;
    evaluateStateBasedActions(state);
    const fizzleRes = resolveAbilityEffect(state, 'p1', inc.instanceId, ab, {
      type: 'CHARACTER',
      characterInstanceId: enemy.instanceId
    });
    assert.equal(fizzleRes.success, true);
    assert.equal(fizzleRes.fizzled, true);
  });

  it('executes CANCEL_QUEUE_TICKET and archives cancelled card to opponent Breakroom', () => {
    const state = setupBasicMatch();
    const queuedDef = makeCharDef('queued_unit', 3, 3, 2);
    const queuedInst = instantiateCard(queuedDef, 'p2', 'BOOKING_QUEUE');
    state.players.p2.queue.push({
      id: 'ticket_p2_1',
      cardId: queuedDef.id,
      cardName: queuedDef.name,
      baseCost: 2,
      effectiveCost: 1,
      queuedTurn: 1,
      queueDuration: 2,
      remainingTurns: 2,
      influence: 2,
      ownerId: 'p2',
      fifoIndex: 1,
      cardType: 'CHARACTER',
      cardInstance: queuedInst
    });

    const inc = instantiateCard(makeIncidentDef('inc_cancel'), 'p1', 'RESOLVING');
    const ab: AbilityDefinition = {
      abilityId: 'AB_CANCEL',
      name: 'Cancel Ticket',
      trigger: 'ON_PLAY',
      targetFilter: 'PENDING_QUEUE_TICKET',
      effectType: 'CANCEL_QUEUE_TICKET',
      primaryValue: 0,
      requiresManualTarget: true,
      customDescription: 'Cancel opposing queue ticket.'
    };

    const res = resolveAbilityEffect(state, 'p1', inc.instanceId, ab, {
      type: 'QUEUE_TICKET',
      ticketId: 'ticket_p2_1',
      ownerId: 'p2'
    });
    assert.equal(res.success, true);
    assert.equal(state.players.p2.queue.length, 0);
    assert.equal(state.players.p2.breakroom.some(c => c.instanceId === queuedInst.instanceId), true);
    assert.equal(queuedInst.currentZone, 'BREAKROOM');
  });

  it('executes ADVANCE_ALL_QUEUES countdown across both players and signals BOTH_APNAP without resolving inline', () => {
    const state = setupBasicMatch();
    const p1Card = instantiateCard(makeCharDef('p1_q'), 'p1', 'BOOKING_QUEUE');
    const p2Card = instantiateCard(makeCharDef('p2_q'), 'p2', 'BOOKING_QUEUE');
    state.players.p1.queue.push({
      id: 't1',
      cardId: p1Card.cardDefId,
      cardName: 'p1_q',
      baseCost: 2,
      effectiveCost: 1,
      queuedTurn: 1,
      queueDuration: 1,
      remainingTurns: 1,
      influence: 1,
      ownerId: 'p1',
      fifoIndex: 1,
      cardType: 'CHARACTER',
      cardInstance: p1Card
    });
    state.players.p2.queue.push({
      id: 't2',
      cardId: p2Card.cardDefId,
      cardName: 'p2_q',
      baseCost: 2,
      effectiveCost: 1,
      queuedTurn: 1,
      queueDuration: 2,
      remainingTurns: 2,
      influence: 1,
      ownerId: 'p2',
      fifoIndex: 1,
      cardType: 'CHARACTER',
      cardInstance: p2Card
    });

    const inc = instantiateCard(makeIncidentDef('inc_adv'), 'p1', 'RESOLVING');
    const ab: AbilityDefinition = {
      abilityId: 'AB_ADV',
      name: 'Advance Queues',
      trigger: 'ON_PLAY',
      targetFilter: 'ALL_QUEUES',
      effectType: 'ADVANCE_ALL_QUEUES',
      primaryValue: 1,
      customDescription: 'Advance all queues by 1.'
    };

    assert.deepEqual(getLegalAbilityTargets(state, 'p1', inc.instanceId, ab), [{ type: 'ALL_QUEUES' }]);
    assert.equal(isTargetLegal(state, 'p1', 'ALL_QUEUES', { type: 'ALL_QUEUES' }, inc.instanceId), true);

    const res = resolveAbilityEffect(state, 'p1', inc.instanceId, ab, { type: 'ALL_QUEUES' });
    assert.equal(res.success, true);
    assert.equal(res.pendingQueueResolutionScope, 'BOTH_APNAP');
    assert.equal(state.players.p1.queue[0].remainingTurns, 0);
    assert.equal(state.players.p2.queue[0].remainingTurns, 1);
    // Atomic effect does NOT prematurely deploy queued cards inline
    assert.equal(state.players.p1.battlefield.length, 0);
  });

  it('handles Incident SELF legality accurately and rejects character-targeting SELF on Incidents', () => {
    const state = setupBasicMatch();
    const inc = instantiateCard(makeIncidentDef('inc_self'), 'p1', 'RESOLVING');
    state.pendingContinuation = {
      type: 'CONTINUE_INCIDENT',
      playerId: 'p1',
      incidentCard: inc,
      stage: 'RESOLVING_EFFECTS',
      nextEffectIndex: 0
    };

    const drawAb: AbilityDefinition = {
      abilityId: 'ABILITY_EXPRESS_CHECKOUT',
      name: 'Express Checkout',
      trigger: 'ON_PLAY',
      targetFilter: 'SELF',
      effectType: 'DRAW_CARDS',
      primaryValue: 1,
      customDescription: 'Draw 1.'
    };

    const dmgAb: AbilityDefinition = {
      abilityId: 'BAD_SELF_DMG',
      name: 'Bad Self Dmg',
      trigger: 'ON_PLAY',
      targetFilter: 'SELF',
      effectType: 'DAMAGE',
      primaryValue: 2,
      customDescription: 'Invalid self damage on incident.'
    };

    assert.deepEqual(getLegalAbilityTargets(state, 'p1', inc.instanceId, drawAb), [{ type: 'NONE' }]);
    assert.equal(isTargetLegal(state, 'p1', 'SELF', { type: 'NONE' }, inc.instanceId, undefined, 'DRAW_CARDS'), true);
    assert.equal(isTargetLegal(state, 'p1', 'SELF', { type: 'SELF' }, inc.instanceId, undefined, 'DRAW_CARDS'), true);
    assert.deepEqual(getLegalAbilityTargets(state, 'p1', inc.instanceId, dmgAb), []);
    assert.equal(isTargetLegal(state, 'p1', 'SELF', { type: 'NONE' }, inc.instanceId, undefined, 'DAMAGE'), false);
    assert.equal(isTargetLegal(state, 'p1', 'SELF', { type: 'SELF' }, inc.instanceId, undefined, 'DAMAGE'), false);
  });

  it('validates new Stage 1 effects and ALL_QUEUES filter in card importer without executing DISCARD_CARDS', () => {
    const importRes = validateImportedCard({
      cardId: 'inc_importer_test',
      name: 'Importer Incident',
      cardType: 'INCIDENT',
      rarity: 'SHIFT_LEAD',
      shiftCost: 2,
      abilities: [
        {
          abilityId: 'AB_1',
          name: 'Adv',
          trigger: 'ON_PLAY',
          targetFilter: 'ALL_QUEUES',
          effectType: 'ADVANCE_ALL_QUEUES',
          primaryValue: 1,
          customDescription: 'Advance.'
        },
        {
          abilityId: 'AB_2',
          name: 'Exh',
          trigger: 'ON_PLAY',
          targetFilter: 'ANY_ENEMY_CHARACTER',
          effectType: 'EXHAUST_CHARACTER',
          primaryValue: 0,
          requiresManualTarget: true,
          customDescription: 'Exhaust.'
        },
        {
          abilityId: 'AB_3',
          name: 'Can',
          trigger: 'ON_PLAY',
          targetFilter: 'PENDING_QUEUE_TICKET',
          effectType: 'CANCEL_QUEUE_TICKET',
          primaryValue: 0,
          requiresManualTarget: true,
          customDescription: 'Cancel.'
        },
        {
          abilityId: 'AB_DISC',
          name: 'Deferred Discard',
          trigger: 'ON_PLAY',
          targetFilter: 'SELF',
          effectType: 'DISCARD_CARDS',
          primaryValue: 1,
          customDescription: 'Deferred discard compatibility.'
        }
      ]
    });
    assert.equal(importRes.valid, true, `Unexpected importer errors: ${importRes.errors.join(', ')}`);
  });

  it('enforces 7-step simultaneous AoE damage and queues ON_DAMAGE_TAKEN ahead of ON_CLOCK_OUT', () => {
    const state = setupBasicMatch();
    const executionOrder: string[] = [];

    const onDamageUnitA = makeCharDef('unit_a', 1, 2, 1, [
      {
        abilityId: 'MANUAL_PING_A',
        name: 'Ping On Damage A',
        trigger: 'ON_DAMAGE_TAKEN',
        targetFilter: 'ENEMY_SUPERVISOR',
        effectType: 'DAMAGE',
        primaryValue: 1,
        requiresManualTarget: true,
        customDescription: 'Deal 1 to enemy supervisor on damage.'
      },
      {
        abilityId: 'CLOCK_OUT_A',
        name: 'Clock Out A',
        trigger: 'ON_CLOCK_OUT',
        targetFilter: 'ENEMY_SUPERVISOR',
        effectType: 'DAMAGE',
        primaryValue: 3,
        customDescription: 'Deal 3 on clock out.'
      }
    ]);

    const onDamageUnitB = makeCharDef('unit_b', 1, 2, 1, [
      {
        abilityId: 'AUTO_PING_B',
        name: 'Ping On Damage B',
        trigger: 'ON_DAMAGE_TAKEN',
        targetFilter: 'ENEMY_SUPERVISOR',
        effectType: 'DAMAGE',
        primaryValue: 1,
        customDescription: 'Auto ping 1 on damage.'
      },
      {
        abilityId: 'CLOCK_OUT_B',
        name: 'Clock Out B',
        trigger: 'ON_CLOCK_OUT',
        targetFilter: 'ENEMY_SUPERVISOR',
        effectType: 'DAMAGE',
        primaryValue: 4,
        customDescription: 'Auto ping 4 on clock out.'
      }
    ]);

    const cardA = placeOnBoard(state, 'p2', onDamageUnitA);
    const cardB = placeOnBoard(state, 'p2', onDamageUnitB);
    const inc = instantiateCard(makeIncidentDef('inc_aoe'), 'p1', 'RESOLVING');

    const aoeAb: AbilityDefinition = {
      abilityId: 'ABILITY_HOT_LIGHTS',
      name: 'Cap Stone Order',
      trigger: 'ON_PLAY',
      targetFilter: 'ALL_ENEMY_CHARACTERS',
      effectType: 'DAMAGE',
      primaryValue: 2,
      customDescription: 'Deal 2 damage to all enemy characters.'
    };

    const res = resolveAbilityEffect(state, 'p1', inc.instanceId, aoeAb, { type: 'ALL_ENEMY' });
    assert.equal(res.success, true);

    // Step 2 & 4 happened simultaneously: BOTH enemies died & went to Breakroom BEFORE triggers resolved
    assert.equal(state.players.p2.battlefield.length, 0);
    assert.equal(state.players.p2.breakroom.some(c => c.instanceId === cardA.instanceId), true);
    assert.equal(state.players.p2.breakroom.some(c => c.instanceId === cardB.instanceId), true);

    // First ON_DAMAGE_TAKEN (manual) opened pendingDecision, halting drain cleanly with FIFO remainder preserved
    assert.equal(state.pendingDecision?.type, 'ABILITY_TARGET_SELECTION');
    if (state.pendingDecision?.type === 'ABILITY_TARGET_SELECTION') {
      executionOrder.push(state.pendingDecision.abilityId);
    }
    const remainingIds = (state.pendingTriggerQueue || []).map(q => q.ability.abilityId);
    assert.deepEqual(executionOrder.concat(remainingIds), [
      'MANUAL_PING_A',
      'AUTO_PING_B',
      'CLOCK_OUT_A',
      'CLOCK_OUT_B'
    ]);
  });
});

describe('Phase 2C-B Stage 2 — Incident Runner, Hand Casting & Nested Continuations', () => {
  it('rejects targeted hand-cast Incident with zero legal targets before Shift payment or hand removal', () => {
    const state = setupBasicMatch();
    state.players.p1.currentShift = 5;
    const incDef = makeIncidentDef('inc_no_target', 2, [
      {
        abilityId: 'AB_NEED_ENEMY',
        name: 'Exhaust Enemy',
        trigger: 'ON_PLAY',
        targetFilter: 'ANY_ENEMY_CHARACTER',
        effectType: 'EXHAUST_CHARACTER',
        primaryValue: 0,
        requiresManualTarget: true,
        customDescription: 'Exhaust target enemy character.'
      }
    ]);
    const incCard = instantiateCard(incDef, 'p1', 'HAND');
    state.players.p1.hand.push(incCard);

    // Opponent has empty battlefield -> 0 legal targets
    const res = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: incCard.instanceId
    });

    assert.equal(res.success, false);
    assert.equal(res.code, 'INVALID_TARGET');
    assert.equal(state.players.p1.currentShift, 5);
    assert.equal(state.players.p1.hand.some(c => c.instanceId === incCard.instanceId), true);
    assert.equal(state.players.p1.breakroom.length, 0);
    assert.equal(state.pendingDecision, null);
    assert.equal(state.pendingContinuation ?? null, null);
  });

  it('bypasses 5-unit battlefield cap, runs ON_PLAY payload strictly once without ON_DEPLOY, and archives to Breakroom', () => {
    const state = setupBasicMatch();
    for (let i = 0; i < 5; i++) {
      placeOnBoard(state, 'p1', makeCharDef(`full_${i}`, 2, 3));
    }
    assert.equal(state.players.p1.battlefield.length, 5);
    state.players.p1.currentShift = 4;

    const initialDeckCount = state.players.p1.deck.length;
    const incDef = makeIncidentDef('inc_express', 2, [
      {
        abilityId: 'AB_DRAW_1',
        name: 'Express Checkout',
        trigger: 'ON_PLAY',
        targetFilter: 'SELF',
        effectType: 'DRAW_CARDS',
        primaryValue: 1,
        customDescription: 'Draw 1 card.'
      }
    ]);
    const incCard = instantiateCard(incDef, 'p1', 'HAND');
    incCard.hasOnDeployAbility = true; // Guard test: must still never trigger ON_DEPLOY
    state.players.p1.hand.push(incCard);

    const initialHandCount = state.players.p1.hand.length;
    const res = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: incCard.instanceId
    });

    assert.equal(res.success, true);
    assert.equal(state.players.p1.currentShift, 2);
    assert.equal(state.players.p1.battlefield.length, 5);
    // Removed 1 Incident from hand, drew strictly 1 card (not 2x!)
    assert.equal(state.players.p1.deck.length, initialDeckCount - 1);
    assert.equal(state.players.p1.hand.length, initialHandCount);
    assert.equal(state.players.p1.breakroom.some(c => c.instanceId === incCard.instanceId), true);
    assert.equal(incCard.currentZone, 'BREAKROOM');
    assert.equal(state.pendingContinuation ?? null, null);
  });

  it('resolves composite shared-target Silence + Exhaust Incident across one prompt', () => {
    const state = setupBasicMatch();
    const enemy = placeOnBoard(
      state,
      'p2',
      makeCharDef('enemy_guard', 3, 4, 2, [
        {
          abilityId: 'AB_PASSIVE_PING',
          name: 'Passive Ping',
          trigger: 'ON_DAMAGE_TAKEN',
          targetFilter: 'ENEMY_SUPERVISOR',
          effectType: 'DAMAGE',
          primaryValue: 1,
          customDescription: 'Deal 1.'
        }
      ]),
      true
    );

    const darkRoastDef = makeIncidentDef('inc_dark_roast', 2, [
      {
        abilityId: 'AB_SILENCE_ENEMY',
        name: 'Silence Enemy',
        trigger: 'ON_PLAY',
        targetFilter: 'ANY_ENEMY_CHARACTER',
        effectType: 'SILENCE_CHARACTER',
        primaryValue: 0,
        requiresManualTarget: true,
        customDescription: 'Silence target enemy character.'
      },
      {
        abilityId: 'AB_EXHAUST_ENEMY',
        name: 'Exhaust Enemy',
        trigger: 'ON_PLAY',
        targetFilter: 'ANY_ENEMY_CHARACTER',
        effectType: 'EXHAUST_CHARACTER',
        primaryValue: 0,
        requiresManualTarget: true,
        customDescription: 'Exhaust that enemy character.'
      }
    ]);
    const incCard = instantiateCard(darkRoastDef, 'p1', 'HAND');
    state.players.p1.hand.push(incCard);

    const playRes = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: incCard.instanceId
    });
    assert.equal(playRes.success, true);
    assert.equal(state.pendingDecision?.type, 'ABILITY_TARGET_SELECTION');
    assert.equal(state.pendingContinuation?.type, 'CONTINUE_INCIDENT');
    assert.equal(incCard.currentZone, 'RESOLVING');

    const resolveRes = executeAction(state, {
      type: 'RESOLVE_ABILITY_TARGET',
      playerId: 'p1',
      target: { type: 'CHARACTER', characterInstanceId: enemy.instanceId }
    });
    assert.equal(resolveRes.success, true);
    assert.equal(state.pendingDecision, null);
    assert.equal(state.pendingContinuation ?? null, null);
    assert.equal(enemy.isSilenced, true);
    assert.equal(state.players.p2.battlefield[0].canAttack, false);
    assert.equal(state.players.p1.breakroom.some(c => c.instanceId === incCard.instanceId), true);
  });

  it('safely fizzles shared second step if Step 0 kills the chosen target before Step 1', () => {
    const state = setupBasicMatch();
    const fragileEnemy = placeOnBoard(state, 'p2', makeCharDef('fragile', 2, 2), true);
    const survivorEnemy = placeOnBoard(state, 'p2', makeCharDef('survivor', 2, 5), true);

    const comboIncDef = makeIncidentDef('inc_kill_then_exhaust', 2, [
      {
        abilityId: 'AB_SNIPE',
        name: 'Snipe 3',
        trigger: 'ON_PLAY',
        targetFilter: 'ANY_ENEMY_CHARACTER',
        effectType: 'DAMAGE',
        primaryValue: 3,
        requiresManualTarget: true,
        customDescription: 'Deal 3 damage to an enemy character.'
      },
      {
        abilityId: 'AB_FOLLOWUP_EXHAUST',
        name: 'Follow-up Exhaust',
        trigger: 'ON_PLAY',
        targetFilter: 'ANY_ENEMY_CHARACTER',
        effectType: 'EXHAUST_CHARACTER',
        primaryValue: 0,
        requiresManualTarget: true,
        customDescription: 'Exhaust that character.'
      }
    ]);
    const incCard = instantiateCard(comboIncDef, 'p1', 'HAND');
    state.players.p1.hand.push(incCard);

    executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: incCard.instanceId });
    assert.equal(state.pendingDecision?.type, 'ABILITY_TARGET_SELECTION');

    const res = executeAction(state, {
      type: 'RESOLVE_ABILITY_TARGET',
      playerId: 'p1',
      target: { type: 'CHARACTER', characterInstanceId: fragileEnemy.instanceId }
    });
    assert.equal(res.success, true);
    // Fragile died & went to Breakroom; Survivor remained ready (Step 1 did NOT re-prompt for survivor)
    assert.equal(state.players.p2.breakroom.some(c => c.instanceId === fragileEnemy.instanceId), true);
    assert.equal(state.players.p2.battlefield.length, 1);
    assert.equal(state.players.p2.battlefield[0].card.instanceId, survivorEnemy.instanceId);
    assert.equal(state.players.p2.battlefield[0].canAttack, true);
    assert.equal(state.pendingDecision, null);
    assert.equal(state.pendingContinuation ?? null, null);
    assert.equal(state.players.p1.breakroom.some(c => c.instanceId === incCard.instanceId), true);
  });

  it('pauses cleanly on nested ON_DAMAGE_TAKEN trigger decisions and resumes subsequent Incident steps', () => {
    const state = setupBasicMatch();
    const reactiveEnemy = placeOnBoard(
      state,
      'p2',
      makeCharDef('reactive', 1, 5, 1, [
        {
          abilityId: 'AB_MANUAL_RETALIATE',
          name: 'Manual Retaliate',
          trigger: 'ON_DAMAGE_TAKEN',
          targetFilter: 'ENEMY_SUPERVISOR',
          effectType: 'DAMAGE',
          primaryValue: 2,
          requiresManualTarget: true,
          customDescription: 'Deal 2 damage to enemy supervisor.'
        }
      ])
    );

    const initialP2Morale = state.players.p2.morale;
    const initialP1Morale = state.players.p1.morale;

    const multiStepInc = makeIncidentDef('inc_nested', 2, [
      {
        abilityId: 'AB_AOE_PING',
        name: 'Hot Sparks',
        trigger: 'ON_PLAY',
        targetFilter: 'ALL_ENEMY_CHARACTERS',
        effectType: 'DAMAGE',
        primaryValue: 1,
        customDescription: 'Deal 1 damage to all enemy characters.'
      },
      {
        abilityId: 'AB_SUPERVISOR_PING',
        name: 'Supervisor Burn',
        trigger: 'ON_PLAY',
        targetFilter: 'ENEMY_SUPERVISOR',
        effectType: 'DAMAGE',
        primaryValue: 3,
        customDescription: 'Deal 3 damage to enemy supervisor.'
      }
    ]);
    const incCard = instantiateCard(multiStepInc, 'p1', 'HAND');
    state.players.p1.hand.push(incCard);

    const playRes = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: incCard.instanceId
    });
    assert.equal(playRes.success, true);
    // Step 0 triggered ON_DAMAGE_TAKEN on reactiveEnemy -> paused before Step 1
    assert.equal(reactiveEnemy.stamina, 4);
    assert.equal(state.players.p2.morale, initialP2Morale);
    assert.equal(state.pendingDecision?.type, 'ABILITY_TARGET_SELECTION');
    assert.equal(state.pendingDecision?.playerId, 'p2');
    assert.equal(state.pendingContinuation?.type, 'CONTINUE_INCIDENT');
    if (state.pendingContinuation?.type === 'CONTINUE_INCIDENT') {
      assert.equal(state.pendingContinuation.nextEffectIndex, 1);
    }

    // Resolve nested trigger decision (by P2)
    const resumeRes = executeAction(state, {
      type: 'RESOLVE_ABILITY_TARGET',
      playerId: 'p2',
      target: { type: 'SUPERVISOR', playerId: 'p1' }
    });
    assert.equal(resumeRes.success, true);
    assert.equal(state.players.p1.morale, initialP1Morale - 2);
    // Step 1 of the Incident resumed and completed automatically!
    assert.equal(state.players.p2.morale, initialP2Morale - 3);
    assert.equal(state.pendingDecision, null);
    assert.equal(state.pendingContinuation ?? null, null);
    assert.equal(state.players.p1.breakroom.some(c => c.instanceId === incCard.instanceId), true);
  });

  it('survives JSON serialize/deserialize while suspended in CONTINUE_INCIDENT and resumes to completion', () => {
    const state = setupBasicMatch();
    const enemy = placeOnBoard(state, 'p2', makeCharDef('target_dummy', 2, 6));
    const initialP1DeckCount = state.players.p1.deck.length;

    const incDef = makeIncidentDef('inc_roundtrip', 2, [
      {
        abilityId: 'CUSTOM_BOLT_5',
        name: 'Custom Bolt',
        trigger: 'ON_PLAY',
        targetFilter: 'ANY_ENEMY_CHARACTER',
        effectType: 'DAMAGE',
        primaryValue: 5,
        requiresManualTarget: true,
        customDescription: 'Deal 5 damage to target enemy character.'
      },
      {
        abilityId: 'AB_AFTER_DRAW',
        name: 'Aftermath Draw',
        trigger: 'ON_PLAY',
        targetFilter: 'SELF',
        effectType: 'DRAW_CARDS',
        primaryValue: 1,
        customDescription: 'Draw 1 card.'
      }
    ]);
    const incCard = instantiateCard(incDef, 'p1', 'HAND');
    state.players.p1.hand.push(incCard);

    executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: incCard.instanceId });
    assert.equal(state.pendingContinuation?.type, 'CONTINUE_INCIDENT');

    const json = serializeGameState(state);
    const restored = deserializeGameState(json);

    const resolveRes = executeAction(restored, {
      type: 'RESOLVE_ABILITY_TARGET',
      playerId: 'p1',
      target: { type: 'CHARACTER', characterInstanceId: enemy.instanceId }
    });
    assert.equal(resolveRes.success, true);
    assert.equal(restored.players.p2.battlefield[0].card.stamina, 1);
    assert.equal(restored.players.p1.deck.length, initialP1DeckCount - 1);
    assert.equal(restored.pendingDecision, null);
    assert.equal(restored.pendingContinuation ?? null, null);
    assert.equal(restored.players.p1.breakroom.some(c => c.instanceId === incCard.instanceId), true);
  });

  it('returns parentContinuation cleanly without mutating state.pendingContinuation when finishing synchronously', () => {
    const state = setupBasicMatch();
    const p1Inc = instantiateCard(
      makeIncidentDef('inc_parent_check', 1, [
        {
          abilityId: 'AB_HEAL_1',
          name: 'Quick Heal',
          trigger: 'ON_PLAY',
          targetFilter: 'FRIENDLY_SUPERVISOR',
          effectType: 'HEAL_MORALE',
          primaryValue: 2,
          customDescription: 'Gain 2 Morale.'
        }
      ]),
      'p1',
      'HAND'
    );
    state.players.p1.morale = 20;

    const fakeParent = {
      type: 'CONTINUE_QUEUE_RESOLUTION' as const,
      playerId: 'p1' as const,
      stage: 'RESOLVING_TICKETS' as const,
      countdownDecremented: true
    };
    const res = beginIncidentResolution(
      state,
      [],
      'p1',
      p1Inc,
      { depth: 0, budgetCount: 0 },
      fakeParent
    );

    assert.equal(res.suspended, false);
    assert.deepEqual(res.parentContinuation, fakeParent);
    assert.equal(state.pendingContinuation ?? null, null);
    assert.equal(state.players.p1.morale, 22);
    assert.equal(state.players.p1.breakroom.some(c => c.instanceId === p1Inc.instanceId), true);
  });
});

describe('Phase 2C-B Stage 3 — Booking Queue Integration, APNAP, Triage & Scenario A/B', () => {
  it('resolves a QUEUE_CARD Incident on SHIFT_START strictly once without ON_DEPLOY and archives to Breakroom', () => {
    const state = setupBasicMatch();
    state.players.p1.currentShift = 5;
    state.players.p1.morale = 20;

    const incDef = makeIncidentDef('inc_queued_heal', 3, [
      {
        abilityId: 'AB_QUEUED_HEAL',
        name: 'Queued Morale',
        trigger: 'ON_PLAY',
        targetFilter: 'FRIENDLY_SUPERVISOR',
        effectType: 'HEAL_MORALE',
        primaryValue: 4,
        customDescription: 'Heal 4 Morale.'
      }
    ]);
    incDef.hasOnDeployAbility = true;
    const incCard = instantiateCard(incDef, 'p1', 'HAND');
    state.players.p1.hand.push(incCard);

    const queueRes = executeAction(state, {
      type: 'QUEUE_CARD',
      playerId: 'p1',
      cardInstanceId: incCard.instanceId,
      queueDuration: 1
    });
    assert.equal(queueRes.success, true);
    assert.equal(state.players.p1.queue.length, 1);
    assert.equal(state.players.p1.queue[0].cardType, 'INCIDENT');

    state.currentPhase = 'SHIFT_START';
    state.activePlayerId = 'p1';
    executeShiftStart(state);

    assert.equal(state.players.p1.queue.length, 0);
    assert.equal(state.players.p1.battlefield.length, 0);
    assert.equal(state.players.p1.morale, 24);
    assert.equal(state.players.p1.breakroom.some(c => c.instanceId === incCard.instanceId), true);
    assert.equal(incCard.currentZone, 'BREAKROOM');
    assert.equal(state.pendingContinuation ?? null, null);
  });

  it('bypasses Capacity Triage for a queued Incident on a 10/10 full board while still triaging following Characters', () => {
    const state = setupBasicMatch();
    for (let i = 0; i < 10; i++) {
      placeOnBoard(state, 'p1', makeCharDef(`full_${i}`, 2, 3));
    }

    const initialDeckCount = state.players.p1.deck.length;
    const incDef = makeIncidentDef('inc_queue_full_board', 2, [
      {
        abilityId: 'AB_DRAW_QUEUE',
        name: 'Shift Report',
        trigger: 'ON_PLAY',
        targetFilter: 'SELF',
        effectType: 'DRAW_CARDS',
        primaryValue: 1,
        customDescription: 'Draw 1.'
      }
    ]);
    incDef.influence = 4; // Higher influence -> resolves BEFORE the queued Character
    const incCard = instantiateCard(incDef, 'p1', 'HAND');
    state.players.p1.hand.push(incCard);

    const charDef = makeCharDef('char_behind_inc', 3, 3, 1);
    const charCard = instantiateCard(charDef, 'p1', 'HAND');
    state.players.p1.hand.push(charCard);

    executeAction(state, { type: 'QUEUE_CARD', playerId: 'p1', cardInstanceId: incCard.instanceId, queueDuration: 1 });
    executeAction(state, { type: 'QUEUE_CARD', playerId: 'p1', cardInstanceId: charCard.instanceId, queueDuration: 1 });

    state.currentPhase = 'SHIFT_START';
    executeShiftStart(state);

    // Incident resolved cleanly without Capacity Triage; Character behind it opened CAPACITY_TRIAGE!
    assert.equal(state.players.p1.deck.length, initialDeckCount - 1);
    assert.equal(state.players.p1.breakroom.some(c => c.instanceId === incCard.instanceId), true);
    assert.equal(state.pendingDecision?.type, 'CAPACITY_TRIAGE');
    assert.equal(state.pendingContinuation?.type, 'CONTINUE_QUEUE_RESOLUTION');
    if (state.pendingDecision?.type === 'CAPACITY_TRIAGE') {
      assert.equal(state.pendingDecision.cardDefId, 'char_behind_inc');
    }
  });

  it('Scenario A: pauses queued targeted Incident for target selection and resumes remaining ready queue tickets', () => {
    const state = setupBasicMatch();
    const enemy = placeOnBoard(state, 'p2', makeCharDef('p2_unit', 2, 5));

    const targetedIncDef = makeIncidentDef('inc_q_snipe', 2, [
      {
        abilityId: 'AB_Q_SNIPE',
        name: 'Queued Snipe',
        trigger: 'ON_PLAY',
        targetFilter: 'ANY_ENEMY_CHARACTER',
        effectType: 'DAMAGE',
        primaryValue: 3,
        requiresManualTarget: true,
        customDescription: 'Deal 3 damage to target enemy character.'
      }
    ]);
    targetedIncDef.influence = 4; // Resolves first
    const incCard = instantiateCard(targetedIncDef, 'p1', 'HAND');
    state.players.p1.hand.push(incCard);

    const followUpCharDef = makeCharDef('char_followup', 3, 4, 1);
    const followUpChar = instantiateCard(followUpCharDef, 'p1', 'HAND');
    state.players.p1.hand.push(followUpChar);

    executeAction(state, { type: 'QUEUE_CARD', playerId: 'p1', cardInstanceId: incCard.instanceId, queueDuration: 1 });
    executeAction(state, { type: 'QUEUE_CARD', playerId: 'p1', cardInstanceId: followUpChar.instanceId, queueDuration: 1 });

    state.currentPhase = 'SHIFT_START';
    executeShiftStart(state);

    assert.equal(state.pendingDecision?.type, 'ABILITY_TARGET_SELECTION');
    assert.equal(state.pendingContinuation?.type, 'CONTINUE_INCIDENT');
    if (state.pendingContinuation?.type === 'CONTINUE_INCIDENT') {
      assert.equal(state.pendingContinuation.parentContinuation?.type, 'CONTINUE_QUEUE_RESOLUTION');
    }
    // Follow-up character still waiting in queue
    assert.equal(state.players.p1.queue.length, 1);
    assert.equal(state.players.p1.battlefield.length, 0);

    const res = executeAction(state, {
      type: 'RESOLVE_ABILITY_TARGET',
      playerId: 'p1',
      target: { type: 'CHARACTER', characterInstanceId: enemy.instanceId }
    });
    assert.equal(res.success, true);
    assert.equal(enemy.stamina, 2);
    assert.equal(state.players.p1.breakroom.some(c => c.instanceId === incCard.instanceId), true);
    assert.equal(state.players.p1.queue.length, 0);
    assert.equal(state.players.p1.battlefield.length, 1);
    assert.equal(state.players.p1.battlefield[0].card.cardDefId, 'char_followup');
    assert.equal(state.pendingDecision, null);
    assert.equal(state.pendingContinuation ?? null, null);
  });

  it('ADVANCE_ALL_QUEUES decrements strictly once by step value across both players and resolves in Tier 1-4 APNAP order', () => {
    const state = setupBasicMatch();
    state.activePlayerId = 'p1';
    state.players.p1.currentShift = 10;

    // P1 high influence (3) expiring at step 1, plus slow ticket at step 2 -> should land on remainingTurns === 1
    const p1HighDef = makeCharDef('p1_high', 2, 2, 3);
    const p1SlowDef = makeCharDef('p1_slow', 2, 2, 2);
    // P2 even higher influence (4) expiring at step 1 -> resolves BEFORE p1_high!
    const p2TopDef = makeCharDef('p2_top', 2, 2, 4);
    // P2 tied influence (3) expiring at step 1 -> APNAP puts p1_high BEFORE p2_tied (or FIFO)
    const p2TiedDef = makeCharDef('p2_tied', 2, 2, 3);

    const p1High = instantiateCard(p1HighDef, 'p1', 'BOOKING_QUEUE');
    const p1Slow = instantiateCard(p1SlowDef, 'p1', 'BOOKING_QUEUE');
    const p2Top = instantiateCard(p2TopDef, 'p2', 'BOOKING_QUEUE');
    const p2Tied = instantiateCard(p2TiedDef, 'p2', 'BOOKING_QUEUE');

    state.players.p1.queue.push(
      {
        id: 't_p1_high',
        cardId: p1HighDef.id,
        cardName: p1HighDef.name,
        baseCost: 2,
        effectiveCost: 1,
        queuedTurn: 1,
        queueDuration: 1,
        remainingTurns: 1,
        influence: 3,
        ownerId: 'p1',
        fifoIndex: 2,
        cardType: 'CHARACTER',
        cardInstance: p1High
      },
      {
        id: 't_p1_slow',
        cardId: p1SlowDef.id,
        cardName: p1SlowDef.name,
        baseCost: 2,
        effectiveCost: 1,
        queuedTurn: 1,
        queueDuration: 2,
        remainingTurns: 2,
        influence: 2,
        ownerId: 'p1',
        fifoIndex: 3,
        cardType: 'CHARACTER',
        cardInstance: p1Slow
      }
    );

    state.players.p2.queue.push(
      {
        id: 't_p2_top',
        cardId: p2TopDef.id,
        cardName: p2TopDef.name,
        baseCost: 2,
        effectiveCost: 1,
        queuedTurn: 1,
        queueDuration: 1,
        remainingTurns: 1,
        influence: 4,
        ownerId: 'p2',
        fifoIndex: 1,
        cardType: 'CHARACTER',
        cardInstance: p2Top
      },
      {
        id: 't_p2_tied',
        cardId: p2TiedDef.id,
        cardName: p2TiedDef.name,
        baseCost: 2,
        effectiveCost: 1,
        queuedTurn: 1,
        queueDuration: 1,
        remainingTurns: 1,
        influence: 3,
        ownerId: 'p2',
        fifoIndex: 2, // Tied turn 1, fifoIndex 2 with p1_high -> Tier 4 APNAP puts p1 before p2!
        cardType: 'CHARACTER',
        cardInstance: p2Tied
      }
    );

    const advIncDef = makeIncidentDef('inc_advance_all', 2, [
      {
        abilityId: 'AB_ADVANCE_1',
        name: 'Queue Accelerator',
        trigger: 'ON_PLAY',
        targetFilter: 'ALL_QUEUES',
        effectType: 'ADVANCE_ALL_QUEUES',
        primaryValue: 1,
        customDescription: 'Advance all Booking Queues by 1 turn.'
      }
    ]);
    const incCard = instantiateCard(advIncDef, 'p1', 'HAND');
    state.players.p1.hand.push(incCard);

    const res = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: incCard.instanceId
    });
    assert.equal(res.success, true);

    // No duplicate decrement! t_p1_slow started at 2, decremented by 1 -> strictly 1 remainingTurn
    assert.equal(state.players.p1.queue.length, 1);
    assert.equal(state.players.p1.queue[0].id, 't_p1_slow');
    assert.equal(state.players.p1.queue[0].remainingTurns, 1);

    // Ready tickets for both players resolved cleanly onto their respective battlefields
    assert.equal(state.players.p1.battlefield.length, 1);
    assert.equal(state.players.p1.battlefield[0].card.cardDefId, 'p1_high');
    assert.equal(state.players.p2.queue.length, 0);
    assert.equal(state.players.p2.battlefield.length, 2);

    // APNAP order verification in event logs: p2_top (Inf 4) -> p1_high (Inf 3, APNAP) -> p2_tied (Inf 3)
    const resolveEvents = res.events.filter(e => e.includes('resolved directly onto battlefield'));
    assert.equal(resolveEvents.length, 3);
    assert.ok(resolveEvents[0].includes('p2_top'));
    assert.ok(resolveEvents[1].includes('p1_high'));
    assert.ok(resolveEvents[2].includes('p2_tied'));
  });

  it('Scenario B1: handles off-turn P2 CAPACITY_TRIAGE inside ADVANCE_ALL_QUEUES Incident and unwinds back to Incident Step 1', () => {
    const state = setupBasicMatch();
    state.activePlayerId = 'p1';
    for (let i = 0; i < 10; i++) {
      placeOnBoard(state, 'p2', makeCharDef(`p2_b_${i}`, 2, 3));
    }

    const p2QueuedChar = instantiateCard(makeCharDef('p2_overflow', 3, 4, 2), 'p2', 'BOOKING_QUEUE');
    state.players.p2.queue.push({
      id: 'ticket_p2_triage',
      cardId: 'p2_overflow',
      cardName: 'p2_overflow',
      baseCost: 3,
      effectiveCost: 2,
      queuedTurn: 1,
      queueDuration: 1,
      remainingTurns: 1,
      influence: 2,
      ownerId: 'p2',
      fifoIndex: 1,
      cardType: 'CHARACTER',
      cardInstance: p2QueuedChar
    });

    const initialP1Morale = state.players.p1.morale;
    const advThenHeal = makeIncidentDef('inc_adv_then_heal', 2, [
      {
        abilityId: 'AB_ADV_STEP0',
        name: 'Advance All',
        trigger: 'ON_PLAY',
        targetFilter: 'ALL_QUEUES',
        effectType: 'ADVANCE_ALL_QUEUES',
        primaryValue: 1,
        customDescription: 'Advance all queues by 1.'
      },
      {
        abilityId: 'AB_HEAL_STEP1',
        name: 'Post Advance Morale',
        trigger: 'ON_PLAY',
        targetFilter: 'FRIENDLY_SUPERVISOR',
        effectType: 'HEAL_MORALE',
        primaryValue: 3,
        customDescription: 'Gain 3 Morale after queue advances.'
      }
    ]);
    state.players.p1.morale = 20;
    const incCard = instantiateCard(advThenHeal, 'p1', 'HAND');
    state.players.p1.hand.push(incCard);

    const playRes = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: incCard.instanceId
    });
    assert.equal(playRes.success, true);
    // Suspended on P2 CAPACITY_TRIAGE before Incident Step 1 ran!
    assert.equal(state.pendingDecision?.type, 'CAPACITY_TRIAGE');
    assert.equal(state.pendingDecision?.playerId, 'p2');
    assert.equal(state.players.p1.morale, 20);
    assert.equal(state.pendingContinuation?.type, 'CONTINUE_QUEUE_RESOLUTION');
    if (state.pendingContinuation?.type === 'CONTINUE_QUEUE_RESOLUTION') {
      assert.equal(state.pendingContinuation.parentContinuation?.type, 'CONTINUE_INCIDENT');
    }

    // P2 resolves triage off-turn by retiring p2_b_0
    const retiredId = state.players.p2.battlefield[0].card.instanceId;
    const triageRes = executeAction(state, {
      type: 'RESOLVE_TRIAGE',
      playerId: 'p2',
      ticketId: 'ticket_p2_triage',
      decision: { type: 'RETIRE_EXISTING', boardUnitId: retiredId }
    });
    assert.equal(triageRes.success, true);
    assert.equal(state.players.p2.battlefield.length, 10);
    assert.equal(state.players.p2.battlefield.some(s => s.card.cardDefId === 'p2_overflow'), true);
    assert.equal(state.players.p2.breakroom.some(c => c.instanceId === retiredId), true);
    // Unwound back into Step 1 of P1's Incident and archived Incident!
    assert.equal(state.players.p1.morale, 23);
    assert.equal(state.players.p1.breakroom.some(c => c.instanceId === incCard.instanceId), true);
    assert.equal(state.pendingDecision, null);
    assert.equal(state.pendingContinuation ?? null, null);
    assert.equal(initialP1Morale > 0, true);
  });

  it('Scenario B2: suspends on EQUIPMENT_ATTACHMENT_SELECTION inside ADVANCE_ALL_QUEUES and unwinds back to Incident Step 1', () => {
    const state = setupBasicMatch();
    state.activePlayerId = 'p1';
    const hostA = placeOnBoard(state, 'p1', makeCharDef('host_a', 2, 3));
    placeOnBoard(state, 'p1', makeCharDef('host_b', 2, 3));

    const eqCard = instantiateCard(makeEquipDef('eq_visor', 2, 1), 'p1', 'BOOKING_QUEUE');
    state.players.p1.queue.push({
      id: 'ticket_eq_1',
      cardId: 'eq_visor',
      cardName: 'eq_visor',
      baseCost: 2,
      effectiveCost: 1,
      queuedTurn: 1,
      queueDuration: 1,
      remainingTurns: 1,
      influence: 2,
      ownerId: 'p1',
      fifoIndex: 1,
      cardType: 'EQUIPMENT',
      cardInstance: eqCard
    });

    const p2Before = state.players.p2.morale;
    const advThenPing = makeIncidentDef('inc_adv_then_ping', 2, [
      {
        abilityId: 'AB_ADV_EQ',
        name: 'Advance',
        trigger: 'ON_PLAY',
        targetFilter: 'ALL_QUEUES',
        effectType: 'ADVANCE_ALL_QUEUES',
        primaryValue: 1,
        customDescription: 'Advance all queues.'
      },
      {
        abilityId: 'AB_PING_AFTER_EQ',
        name: 'Post Equip Ping',
        trigger: 'ON_PLAY',
        targetFilter: 'ENEMY_SUPERVISOR',
        effectType: 'DAMAGE',
        primaryValue: 2,
        customDescription: 'Deal 2 damage to enemy supervisor.'
      }
    ]);
    const incCard = instantiateCard(advThenPing, 'p1', 'HAND');
    state.players.p1.hand.push(incCard);

    executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: incCard.instanceId });
    assert.equal(state.pendingDecision?.type, 'EQUIPMENT_ATTACHMENT_SELECTION');
    assert.equal(state.players.p2.morale, p2Before);

    const selRes = executeAction(state, {
      type: 'SELECT_EQUIPMENT_HOST',
      playerId: 'p1',
      hostInstanceId: hostA.instanceId
    });
    assert.equal(selRes.success, true);
    assert.equal(hostA.attachments?.some(e => e.instanceId === eqCard.instanceId), true);
    assert.equal(hostA.efficiency, 4); // 2 + 2
    assert.equal(state.players.p2.morale, p2Before - 2);
    assert.equal(state.players.p1.breakroom.some(c => c.instanceId === incCard.instanceId), true);
    assert.equal(state.pendingDecision, null);
    assert.equal(state.pendingContinuation ?? null, null);
  });

  it('Scenario B3: suspends on queued ON_DEPLOY manual target inside ADVANCE_ALL_QUEUES and unwinds back to Incident Step 1', () => {
    const state = setupBasicMatch();
    const enemy = placeOnBoard(state, 'p2', makeCharDef('p2_target', 2, 5));

    const deployCharDef = makeCharDef('char_on_deploy_ping', 2, 3, 2, [
      {
        abilityId: 'AB_DEPLOY_STRIKE',
        name: 'Deploy Strike',
        trigger: 'ON_DEPLOY',
        targetFilter: 'ANY_ENEMY_CHARACTER',
        effectType: 'DAMAGE',
        primaryValue: 2,
        requiresManualTarget: true,
        customDescription: 'Deal 2 damage to target enemy.'
      }
    ]);
    const queuedChar = instantiateCard(deployCharDef, 'p1', 'BOOKING_QUEUE');
    state.players.p1.queue.push({
      id: 'ticket_deploy_1',
      cardId: deployCharDef.id,
      cardName: deployCharDef.name,
      baseCost: 2,
      effectiveCost: 1,
      queuedTurn: 1,
      queueDuration: 1,
      remainingTurns: 1,
      influence: 2,
      ownerId: 'p1',
      fifoIndex: 1,
      hasOnDeployAbility: true,
      abilities: deployCharDef.abilities,
      baseTemplate: {
        baseCost: 2,
        efficiency: 2,
        stamina: 3,
        influence: 2,
        abilities: deployCharDef.abilities!,
        isFrontDeskGuard: false,
        isRush: false,
        isFirstResponder: false,
        isInfiltration: false,
        hasOnDeployAbility: true
      },
      cardType: 'CHARACTER',
      cardInstance: queuedChar
    });

    const p2Before = state.players.p2.morale;
    const advThenSupervisor = makeIncidentDef('inc_adv_then_sup', 2, [
      {
        abilityId: 'AB_ADV_DEP',
        name: 'Advance',
        trigger: 'ON_PLAY',
        targetFilter: 'ALL_QUEUES',
        effectType: 'ADVANCE_ALL_QUEUES',
        primaryValue: 1,
        customDescription: 'Advance all queues.'
      },
      {
        abilityId: 'AB_FINAL_SUP',
        name: 'Final Morale Hit',
        trigger: 'ON_PLAY',
        targetFilter: 'ENEMY_SUPERVISOR',
        effectType: 'DAMAGE',
        primaryValue: 3,
        customDescription: 'Deal 3 damage to enemy supervisor.'
      }
    ]);
    const incCard = instantiateCard(advThenSupervisor, 'p1', 'HAND');
    state.players.p1.hand.push(incCard);

    executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: incCard.instanceId });
    assert.equal(state.pendingDecision?.type, 'ABILITY_TARGET_SELECTION');
    assert.equal(state.players.p2.morale, p2Before);

    const targetRes = executeAction(state, {
      type: 'RESOLVE_ABILITY_TARGET',
      playerId: 'p1',
      target: { type: 'CHARACTER', characterInstanceId: enemy.instanceId }
    });
    assert.equal(targetRes.success, true);
    assert.equal(enemy.stamina, 3);
    assert.equal(state.players.p2.morale, p2Before - 3);
    assert.equal(state.players.p1.breakroom.some(c => c.instanceId === incCard.instanceId), true);
    assert.equal(state.pendingDecision, null);
    assert.equal(state.pendingContinuation ?? null, null);
  });

  it('cleans up attached Equipment to each Equipment owner Breakroom when host dies to an AoE Incident', () => {
    const state = setupBasicMatch();
    const p2Host = placeOnBoard(state, 'p2', makeCharDef('host_unit', 2, 2));
    const p1OwnedEq = instantiateCard(makeEquipDef('stolen_gear', 1, 0), 'p1', 'BATTLEFIELD');
    const p2OwnedEq = instantiateCard(makeEquipDef('own_gear', 1, 0), 'p2', 'BATTLEFIELD');
    p2Host.attachments = [p1OwnedEq, p2OwnedEq];

    const sweepInc = makeIncidentDef('inc_sweep', 2, [
      {
        abilityId: 'AB_SWEEP_5',
        name: 'Clean Sweep',
        trigger: 'ON_PLAY',
        targetFilter: 'ALL_ENEMY_CHARACTERS',
        effectType: 'DAMAGE',
        primaryValue: 5,
        customDescription: 'Deal 5 damage to all enemy characters.'
      }
    ]);
    const incCard = instantiateCard(sweepInc, 'p1', 'HAND');
    state.players.p1.hand.push(incCard);

    const res = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: incCard.instanceId
    });
    assert.equal(res.success, true);
    assert.equal(state.players.p2.battlefield.length, 0);
    assert.equal(state.players.p2.breakroom.some(c => c.instanceId === p2Host.instanceId), true);
    assert.equal(state.players.p2.breakroom.some(c => c.instanceId === p2OwnedEq.instanceId), true);
    assert.equal(state.players.p1.breakroom.some(c => c.instanceId === p1OwnedEq.instanceId), true);
    // Strict no-cross-contamination & no duplication
    assert.equal(state.players.p2.breakroom.some(c => c.instanceId === p1OwnedEq.instanceId), false);
    assert.equal(state.players.p1.breakroom.filter(c => c.instanceId === p1OwnedEq.instanceId).length, 1);
  });

  it('enforces Rule 1.4 mutual supervisor defeat when an Incident drops both players to <= 0 Morale', () => {
    const state = setupBasicMatch();
    state.activePlayerId = 'p1';
    state.players.p1.morale = 2;
    state.players.p2.morale = 2;

    const burnBothDef = makeIncidentDef('inc_mutual_burn', 1, [
      {
        abilityId: 'AB_BURN_BOTH',
        name: 'Burn Both Supervisors',
        trigger: 'ON_PLAY',
        targetFilter: 'BOTH_SUPERVISORS',
        effectType: 'DAMAGE',
        primaryValue: 3,
        customDescription: 'Deal 3 damage to both supervisors.'
      }
    ]);
    const incCard = instantiateCard(burnBothDef, 'p1', 'HAND');
    state.players.p1.hand.push(incCard);

    const res = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: incCard.instanceId
    });
    assert.equal(res.success, true);
    assert.equal(state.status, 'COMPLETED');
    // Per Rule 1.4: active turn player (p1) loses mutual defeat -> p2 wins
    assert.equal(state.result?.loser, 'p1');
    assert.equal(state.result?.winner, 'p2');
  });
});


