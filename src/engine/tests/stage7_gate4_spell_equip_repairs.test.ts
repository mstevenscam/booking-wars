import { MockGameController } from "../../ui/mock_controller.js";
/**
 * BOOKING WARS — Stage 7 Gate 4 Behavioral Regression Suite
 * Verifies real engine, bridge, AI, mock-controller, and UI state transitions
 * for repaired Workstream E (E-1..E-30) Spell, Equipment, Policy, and Queue defects.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  CardDefinition,
  CardInstance,
  createInitialGameState,
  instantiateCard,
  recalculateCharacterStats,
  recalculateKeywords
} from '../state';
import { executeAction } from '../actions';
import {
  CANONICAL_ABILITY_CATALOG,
  resolveAbilityEffect
} from '../abilities';
import {
  completeClockOutCleanup,
  resolveQueueResolution
} from '../turn_manager';
import { cardBridge as __officialBridge } from "../../ui/archive/cardBridge.js";
const CARD_LIBRARY = __officialBridge.getBuiltInCards();
import { convertEngineToVisualState, LiveGameController } from '../../ui/archive/matchBridge';
import { executeAIOpponentTurn } from '../../ui/archive/aiOpponent';
import { HandFan } from '../../ui/components/HandFan';
import { QueueConveyor } from '../../ui/components/QueueConveyor';

function makeBasicCharDef(id: string, name: string, attack = 2, health = 4, cost = 1): CardDefinition {
  return {
    id,
    name,
    cardType: 'CHARACTER',
    baseCost: cost,
    attack,
    health,
    efficiency: attack,
    stamina: health,
    isWorkStudy: true,
    subtype: 'WORK_STUDY',
    abilities: []
  };
}

function makeTestState(extraDefs: CardDefinition[] = []) {
  const baseDefs = Array.from({ length: 15 }, (_, i) =>
    makeBasicCharDef(`filler_ws_${i}`, `Filler Work Study ${i}`, 2, 4, 1)
  );
  const deck = baseDefs.flatMap(d => [d, d]);
  const registry: Record<string, CardDefinition> = {};
  for (const d of baseDefs) registry[d.id] = d;
  for (const d of extraDefs) registry[d.id] = d;
  const state = createInitialGameState({
    matchId: 'stage7-g4-test',
    p1Deck: deck,
    p2Deck: deck
  });
  state.cardRegistry = registry;
  state.currentPhase = 'OPERATIONAL_ACTION';
  state.activePlayerId = 'p1';
  state.players.p1.currentShift = 10;
  state.players.p1.baseShiftCapacity = 10;
  state.players.p2.currentShift = 10;
  state.players.p2.baseShiftCapacity = 10;
  return state;
}

describe('Stage 7 Gate 4: Spell, Equipment, Policy & Queue Repairs (E-1..E-30)', () => {
  test('E-1 & E-20: HandFan dims unplayable cards with 0 legal targets & QueueConveyor renders human Reserve control', () => {
    const sampleCard = { ...CARD_LIBRARY[4], id: 'inst-bulb-1' };
    const dimmedHtml = renderToStaticMarkup(
      React.createElement(HandFan, {
        hand: [sampleCard],
        shiftAvailable: 10,
        selectedCardId: null,
        viewMode: '2D',
        unplayableCardIds: new Set(['inst-bulb-1']),
        onSelectCard: () => {},
        onInspectCard: () => {}
      })
    );
    assert.ok(dimmedHtml.includes('opacity-65'), 'Unplayable hand card should be visually dimmed');
    assert.ok(dimmedHtml.includes('No legal targets currently available'), 'Unplayable hand card should expose tooltip reason');

    const queueHtml = renderToStaticMarkup(
      React.createElement(QueueConveyor, {
        queue: [],
        canQueueSelectedCard: true,
        selectedCardName: 'Sarah, Cable Wrangler',
        selectedCardQueueCost: 1,
        onQueueSelectedCard: () => {},
        onDropCardToQueue: () => {}
      })
    );
    assert.ok(queueHtml.includes('queue-selected-card-button'), 'Human Booking Queue Reserve button must render when eligible');
    assert.ok(queueHtml.includes('RESERVE (1 SH)'), 'Human Booking Queue Reserve button must show discounted Shift cost');
  });

  test('E-12: MockGameController resolves non-AoE Incidents according to their own effect instead of AoE 2 damage', () => {
    const mock = new MockGameController();
    const state = mock.getState();
    const friendlyUnit = state.player.battlefield.find(s => s.character)?.character;
    const oppUnit = state.opponent.battlefield.find(s => s.character)?.character;
    assert.ok(friendlyUnit && oppUnit, 'Demo board should have both friendly and enemy characters');

    // Inject Emergency Coffee Stash (heal +3) into hand and injure friendly unit
    friendlyUnit.health = 1;
    friendlyUnit.stamina = 1;
    const oppHpBefore = oppUnit.health ?? oppUnit.stamina;

    const coffeeStash = {
      ...CARD_LIBRARY.find(c => c.templateId === 'red_bull_stash')!,
      id: 'mock-red-bull-1'
    };
    state.player.hand.push(coffeeStash);
    state.player.shiftAvailable = 10;

    const ok = mock.playCard('mock-red-bull-1', 0, friendlyUnit.id);
    assert.strictEqual(ok, true, 'Emergency Coffee Stash should play cleanly in MockGameController');

    const after = mock.getState();
    const healedFriendly = after.player.battlefield.find(s => s.character?.id === friendlyUnit.id)?.character;
    const untouchedOpp = after.opponent.battlefield.find(s => s.character?.id === oppUnit.id)?.character;
    assert.ok(healedFriendly, 'Friendly unit must remain alive');
    assert.strictEqual(healedFriendly.stamina, Math.min(healedFriendly.maxStamina, 4), 'Friendly unit should be healed by +3');
    assert.strictEqual(untouchedOpp?.stamina, oppHpBefore, 'Opponent unit must NOT take false 2 AoE damage');
  });

  test('E-13: ENEMY_EQUIPMENT target selection maps into VisualGameState.pendingDecision and resolves without soft-lock', () => {
    const gearReturnDef: CardDefinition = {
      id: 'inc_gear_return',
      name: 'Gear Return',
      cardType: 'INCIDENT',
      baseCost: 1,
      abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_WORKAROUND']]
    };
    const equipDef: CardDefinition = {
      id: 'eq_test_fob',
      name: 'Test Key Fob',
      cardType: 'EQUIPMENT',
      baseCost: 1,
      equipmentBonus: { efficiency: 1, maxStamina: 2, stamina: 2, grantedKeywords: ['Infiltration'] }
    };
    const state = makeTestState([gearReturnDef, equipDef]);

    const enemyHost = instantiateCard(makeBasicCharDef('opp_host', 'Opp Host', 2, 4), 'p2', 'BATTLEFIELD');
    const enemyEq = instantiateCard(equipDef, 'p2', 'BATTLEFIELD');
    enemyHost.attachments = [enemyEq];
    recalculateCharacterStats(enemyHost);
    recalculateKeywords(enemyHost);
    state.players.p2.battlefield.push({ slotId: 'slot_0', card: enemyHost, canAttack: false, enteredTurn: 1 });

    const spell = instantiateCard(gearReturnDef, 'p1', 'HAND');
    state.players.p1.hand.push(spell);

    const playRes = executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: spell.instanceId });
    assert.strictEqual(playRes.success, true);
    assert.strictEqual(state.pendingDecision?.type, 'ABILITY_TARGET_SELECTION');

    const visual = convertEngineToVisualState(state);
    assert.ok(visual.pendingDecision, 'Visual state must expose pending decision');
    assert.strictEqual(visual.pendingDecision.eligibleSlots?.length, 1, 'ENEMY_EQUIPMENT must map to host slot');
    assert.strictEqual(visual.pendingDecision.eligibleSlots![0].side, 'OPPONENT');
    assert.strictEqual(visual.pendingDecision.eligibleSlots![0].slotIndex, 0);

    // Resolve via LiveGameController using EITHER equipmentInstanceId OR hostInstanceId
    const ctrl = Object.create(LiveGameController.prototype) as LiveGameController;
    (ctrl as any).engineState = state;
    (ctrl as any).syncVisualState = () => {};
    const resolved = ctrl.resolvePendingDecision(enemyHost.instanceId);
    assert.strictEqual(resolved, true, 'Resolving ENEMY_EQUIPMENT via host slot ID must succeed');
    assert.strictEqual(state.pendingDecision, null, 'Pending decision must clear (no soft-lock)');
    assert.strictEqual(enemyHost.attachments.length, 0, 'Enemy equipment must be destroyed');
    assert.strictEqual(enemyHost.maxStamina, 4, 'Host max health must recalculate after equipment removal');
  });

  test('E-15 & E-16: ON_SPELL_CAST fires AFTER target selection (not prematurely) and fires for queued Incidents', () => {
    const rabbitDef: CardDefinition = {
      id: 'char_rabbit',
      name: 'Stage Magician',
      cardType: 'CHARACTER',
      baseCost: 2,
      attack: 2,
      health: 3,
      efficiency: 2,
      stamina: 3,
      abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_RABBIT_IN_A_HAT']]
    };
    const targetedSpellDef: CardDefinition = {
      id: 'inc_spotify',
      name: 'Spotify Takeover',
      cardType: 'INCIDENT',
      baseCost: 1,
      abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_SHORT_CIRCUIT']]
    };
    const aoeSpellDef: CardDefinition = {
      id: 'inc_aoe',
      name: 'Hot Lights',
      cardType: 'INCIDENT',
      baseCost: 2,
      abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_HOT_LIGHTS']]
    };
    const state = makeTestState([rabbitDef, targetedSpellDef, aoeSpellDef]);

    const rabbit = instantiateCard(rabbitDef, 'p1', 'BATTLEFIELD');
    state.players.p1.battlefield.push({ slotId: 'slot_0', card: rabbit, canAttack: true, enteredTurn: 1 });

    const enemy = instantiateCard(makeBasicCharDef('opp_ws', 'Opp WS', 2, 5), 'p2', 'BATTLEFIELD');
    state.players.p2.battlefield.push({ slotId: 'slot_0', card: enemy, canAttack: false, enteredTurn: 1 });

    // E-15: Hand-cast targeted Incident suspends BEFORE ON_SPELL_CAST fires
    const spell = instantiateCard(targetedSpellDef, 'p1', 'HAND');
    state.players.p1.hand.push(spell);
    const playRes = executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: spell.instanceId });
    assert.strictEqual(playRes.success, true);
    assert.strictEqual(state.pendingDecision?.type, 'ABILITY_TARGET_SELECTION');
    assert.strictEqual(rabbit.efficiency, 2, 'E-15: Rabbit in a Hat must NOT trigger before target is chosen');

    // Resolve target -> finalizeIncidentResolution dispatches ON_SPELL_CAST once
    const targetRes = executeAction(state, {
      type: 'RESOLVE_ABILITY_TARGET',
      playerId: 'p1',
      target: { type: 'CHARACTER', characterInstanceId: enemy.instanceId }
    });
    assert.strictEqual(targetRes.success, true);
    assert.strictEqual(rabbit.efficiency, 3, 'E-15: Rabbit in a Hat must gain +1 Attack once upon Incident completion');

    // E-16: Queued Incident expiring from Booking Queue must also dispatch ON_SPELL_CAST
    const queuedSpell = instantiateCard(aoeSpellDef, 'p1', 'BOOKING_QUEUE');
    state.players.p1.queue.push({
      id: 'ticket_inc_1',
      ownerId: 'p1',
      cardId: aoeSpellDef.id,
      cardName: aoeSpellDef.name,
      cardType: 'INCIDENT',
      baseCost: 2,
      effectiveCost: 1,
      queuedTurn: 1,
      queueDuration: 1,
      remainingTurns: 0,
      fifoIndex: 0,
      cardInstance: queuedSpell,
      abilities: aoeSpellDef.abilities
    });
    resolveQueueResolution(state, [], true, undefined, 'ACTIVE_ONLY');
    assert.strictEqual(rabbit.efficiency, 4, 'E-16: Queued Incident completion must trigger ON_SPELL_CAST (+1 Attack)');
  });

  test('E-17: Equipment ON_PLAY and ON_DEPLOY triggers dispatch upon attachment', () => {
    const drawEquipDef: CardDefinition = {
      id: 'eq_on_play_draw',
      name: 'Smart Walkie',
      cardType: 'EQUIPMENT',
      baseCost: 1,
      equipmentBonus: { efficiency: 1, maxStamina: 1, stamina: 1 },
      abilities: [{
        abilityId: 'ABILITY_EXPRESS_CHECKOUT',
        name: 'Express Checkout',
        trigger: 'ON_DEPLOY',
        targetFilter: 'SELF',
        effectType: 'DRAW_CARDS',
        primaryValue: 1,
        customDescription: 'Draw 1 card.'
      }]
    };
    const state = makeTestState([drawEquipDef]);
    const host = instantiateCard(makeBasicCharDef('host_ws', 'Host WS', 2, 3), 'p1', 'BATTLEFIELD');
    state.players.p1.battlefield.push({ slotId: 'slot_0', card: host, canAttack: false, enteredTurn: 1 });

    const eq = instantiateCard(drawEquipDef, 'p1', 'HAND');
    state.players.p1.hand.push(eq);
    const handBefore = state.players.p1.hand.length;

    const res = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: eq.instanceId,
      targetHostInstanceId: host.instanceId
    });
    assert.strictEqual(res.success, true);
    // Played 1 card from hand (-1), drew 1 card from ON_DEPLOY (+1) -> hand count unchanged
    assert.strictEqual(state.players.p1.hand.length, handBefore, 'Equipment ON_DEPLOY draw trigger must fire on attachment');
  });

  test('E-19: Queued POLICY resolves into activePolicy slot and NEVER deploys as a Character minion', () => {
    const policyDef: CardDefinition = {
      id: 'c_stand_forest',
      name: 'Forest of Century Stands',
      cardType: 'POLICY',
      baseCost: 2,
      abilities: []
    };
    const state = makeTestState([policyDef]);
    const policyInst = instantiateCard(policyDef, 'p1', 'BOOKING_QUEUE');
    state.players.p1.queue.push({
      id: 'ticket_pol_1',
      ownerId: 'p1',
      cardId: policyDef.id,
      cardName: policyDef.name,
      cardType: 'POLICY',
      baseCost: 2,
      effectiveCost: 1,
      queuedTurn: 1,
      queueDuration: 1,
      remainingTurns: 0,
      fifoIndex: 0,
      cardInstance: policyInst
    });

    resolveQueueResolution(state, [], true, undefined, 'ACTIVE_ONLY');
    assert.strictEqual(state.players.p1.queue.length, 0, 'Queued policy ticket must be removed');
    assert.strictEqual(state.players.p1.battlefield.length, 0, 'Queued policy must NOT deploy as a Character minion');
    assert.strictEqual(state.players.p1.activePolicy?.cardDefId, 'c_stand_forest', 'Queued policy must enact into activePolicy');
  });

  test('E-21: completeClockOutCleanup recalculates stats cleanly via recalculateCharacterStats', () => {
    const state = makeTestState();
    const unit = instantiateCard(makeBasicCharDef('unit_a', 'Unit A', 2, 4), 'p1', 'BATTLEFIELD');
    unit.temporaryStaminaBuffer = 2;
    unit.temporaryEfficiencyBuffer = 1;
    recalculateCharacterStats(unit);
    assert.strictEqual(unit.efficiency, 3);
    assert.strictEqual(unit.maxStamina, 6);

    state.players.p1.battlefield.push({ slotId: 'slot_0', card: unit, canAttack: true, enteredTurn: 1 });
    completeClockOutCleanup(state, []);

    assert.strictEqual(unit.temporaryStaminaBuffer, 0);
    assert.strictEqual(unit.temporaryEfficiencyBuffer, 0);
    assert.strictEqual(unit.efficiency, 2, 'Attack must cleanly recalculate back to base 2');
    assert.strictEqual(unit.maxStamina, 4, 'Max health must cleanly recalculate back to base 4');
  });

  test('E-22: AI casts friendly support Incidents even when player battlefield is empty', () => {
    const healIncDef: CardDefinition = {
      id: 'red_bull_stash',
      name: 'Emergency Coffee Stash',
      cardType: 'INCIDENT',
      baseCost: 1,
      abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_GAFFER_TAPE_PATCH']]
    };
    const state = makeTestState([healIncDef]);
    state.activePlayerId = 'p2';
    state.currentPhase = 'OPERATIONAL_ACTION';
    state.players.p1.battlefield = []; // Empty player battlefield

    const aiUnit = instantiateCard(makeBasicCharDef('ai_ws', 'AI Work Study', 3, 5), 'p2', 'BATTLEFIELD');
    aiUnit.stamina = 2; // Injured 2/5
    aiUnit.health = 2;
    state.players.p2.battlefield.push({ slotId: 'slot_0', card: aiUnit, canAttack: false, enteredTurn: 1 });

    const healCard = instantiateCard(healIncDef, 'p2', 'HAND');
    state.players.p2.hand.push(healCard);

    const ctrl = Object.create(LiveGameController.prototype) as LiveGameController;
    (ctrl as any).engineState = state;
    (ctrl as any).syncVisualState = () => {};
    (ctrl as any).getEngineState = () => state;

    const result = executeAIOpponentTurn(ctrl);
    assert.ok(result.actionsExecuted > 0, 'AI must execute friendly support Incident on empty enemy board');
    assert.strictEqual(aiUnit.stamina, 5, 'AI friendly unit must be healed from 2 to 5');
  });

  test('E-24 & E-26: Silence suppresses attached equipment & DESTROY_EQUIPMENT triggers ON_CLOCK_OUT and cleans up stats', () => {
    const deathrattleEquipDef: CardDefinition = {
      id: 'eq_clockout',
      name: 'Volatile Mic Pack',
      cardType: 'EQUIPMENT',
      baseCost: 1,
      equipmentBonus: { efficiency: 2, maxStamina: 2, stamina: 2, grantedKeywords: ['Front Desk Guard'] },
      abilities: [{
        abilityId: 'ABILITY_UNATTENDED_RODENT',
        name: 'NO shift coverage',
        trigger: 'ON_CLOCK_OUT',
        targetFilter: 'RANDOM_ENEMY_CHARACTER',
        effectType: 'DAMAGE',
        primaryValue: 2,
        customDescription: 'Deal 2 damage to a random enemy character.'
      }]
    };
    const state = makeTestState([deathrattleEquipDef]);

    const p1Unit = instantiateCard(makeBasicCharDef('p1_u', 'P1 Unit', 2, 5), 'p1', 'BATTLEFIELD');
    const p2Host = instantiateCard(makeBasicCharDef('p2_u', 'P2 Host', 2, 4), 'p2', 'BATTLEFIELD');
    const eq = instantiateCard(deathrattleEquipDef, 'p2', 'BATTLEFIELD');
    p2Host.attachments = [eq];
    recalculateCharacterStats(p2Host);
    recalculateKeywords(p2Host);
    assert.strictEqual(p2Host.efficiency, 4);
    assert.strictEqual(p2Host.isFrontDeskGuard, true);

    state.players.p1.battlefield.push({ slotId: 'slot_0', card: p1Unit, canAttack: true, enteredTurn: 1 });
    state.players.p2.battlefield.push({ slotId: 'slot_0', card: p2Host, canAttack: true, enteredTurn: 1 });

    // E-26: Destroy enemy equipment -> recalculates host stats/keywords AND fires equipment ON_CLOCK_OUT
    const destroyRes = resolveAbilityEffect(
      state,
      'p1',
      'spell_src',
      CANONICAL_ABILITY_CATALOG['ABILITY_WORKAROUND'],
      { type: 'EQUIPMENT', hostInstanceId: p2Host.instanceId, equipmentInstanceId: eq.instanceId }
    );
    assert.strictEqual(destroyRes.success, true);
    assert.strictEqual(p2Host.attachments.length, 0);
    assert.strictEqual(p2Host.efficiency, 2, 'Host attack reverts to 2 after equipment destruction');
    assert.strictEqual(p2Host.isFrontDeskGuard, false, 'Host loses equipment keyword after destruction');
    assert.strictEqual(p1Unit.stamina, 3, 'E-26: Destroyed equipment ON_CLOCK_OUT must deal 2 damage to p1Unit (5 -> 3)');
  });

  test('E-29: DRAW_CARDS fatigue damage keeps playerHealth and morale synchronized', () => {
    const state = makeTestState();
    state.players.p1.deck = [];
    state.players.p1.playerHealth = 30;
    state.players.p1.morale = 30;
    state.players.p1.fatigueCount = 0;

    resolveAbilityEffect(state, 'p1', 'src_draw', {
      abilityId: 'ABILITY_TEST_DRAW_2',
      name: 'Test Draw 2',
      trigger: 'ON_PLAY',
      targetFilter: 'SELF',
      effectType: 'DRAW_CARDS',
      primaryValue: 2,
      customDescription: 'Draw 2 cards.'
    }, { type: 'NONE' });
    assert.strictEqual(state.players.p1.fatigueCount, 2);
    assert.strictEqual(state.players.p1.morale, 27, 'Morale should drop by 1 + 2 = 3');
    assert.strictEqual(state.players.p1.playerHealth, 27, 'E-29: playerHealth must stay synchronized with morale (27)');
  });

  test('E-30: Emergency Equipment Override executes Executive Exemption once (no duplicate log) and resolves front ticket', () => {
    const overrideDef: CardDefinition = {
      id: 'emergency_override',
      name: 'Emergency Equipment Override',
      cardType: 'POLICY',
      baseCost: 3,
      abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_EXECUTIVE_EXEMPTION']]
    };
    const state = makeTestState([overrideDef]);
    const queuedMinion = instantiateCard(makeBasicCharDef('q_ws', 'Queued WS', 3, 4), 'p1', 'BOOKING_QUEUE');
    state.players.p1.queue.push({
      id: 'ticket_q_1',
      ownerId: 'p1',
      cardId: 'q_ws',
      cardName: 'Queued WS',
      cardType: 'CHARACTER',
      baseCost: 2,
      effectiveCost: 1,
      queuedTurn: 1,
      queueDuration: 2,
      remainingTurns: 2,
      fifoIndex: 0,
      cardInstance: queuedMinion
    });

    const policyCard = instantiateCard(overrideDef, 'p1', 'HAND');
    state.players.p1.hand.push(policyCard);

    const res = executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: policyCard.instanceId });
    assert.strictEqual(res.success, true);
    assert.strictEqual(state.players.p1.queue.length, 0, 'Front ticket must resolve immediately');
    assert.strictEqual(state.players.p1.battlefield.length, 1, 'Front ticket minion must deploy');
    const bypassLogs = res.events.filter(e => e.includes('bypassed wait turns') || e.includes('Bypassed wait turns'));
    assert.strictEqual(bypassLogs.length, 1, 'E-30: Executive Exemption must log exactly once (no duplicate execution)');
  });
});
