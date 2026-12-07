/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Full-Game QA Behavioral Regression Suite (2026-12-03)
 *
 * Verifies confirmed P0-P3 engine, AI, deck-builder, bridge, and UI fixes
 * by executing real production modules without mock-only bypasses.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import {
  createInitialGameState,
  instantiateCard,
  validateAction,
  executeAction,
  advanceToNextPhase,
  executeAttack,
  consumeFirstDamageShield,
  MAX_BATTLEFIELD_CAPACITY,
  CardDefinition,
} from '../../../engine/index.js';
import { CANONICAL_ABILITY_CATALOG } from '../../../engine/abilities.js';
import { prevalidateIncidentPlayTargets } from '../../../engine/turn_manager.js';

import { cardBridge } from '../cardBridge.js';
import { ArchiveStorage } from '../storage.js';
import { CardArtworkManager } from '../cardArtworkManager.js';
import {
  createStandardComplianceRoster,
  convertEngineToVisualState,
} from '../matchBridge.js';
import {
  scoreIncidentBenefit,
  getNextAIAction,
  evaluateAttackForUnit,
} from '../aiOpponent.js';
import { AIDeckConstructionService } from '../aiDeckBuilder.js';
import { CardInspectorModal } from '../../components/CardInspectorModal.js';
import { CardCollectionController } from '../../screens/CardCollectionScreen.js';

function createBaseTestMatch() {
  const p1Deck = createStandardComplianceRoster(cardBridge);
  const p2Deck = createStandardComplianceRoster(cardBridge);
  const state = createInitialGameState({
    matchId: 'qa_regression_20261203',
    config: 'CONFIG_D',
    p1Deck,
    p2Deck,
    prngSeed: 20261203,
    shuffleDecks: false,
  });
  state.status = 'ACTIVE';
  state.currentTurn = 2;
  state.activePlayerId = 'p1';
  state.currentPhase = 'OPERATIONAL_ACTION';
  state.players.p1.currentShift = 10;
  state.players.p2.currentShift = 10;
  return state;
}

describe('Full-Game QA Behavioral Regressions (2026-12-03)', () => {
  test('QA-BUG-01: SHIFT_START executes START_OF_SHIFT and queue countdown strictly once across pending-decision suspension', () => {
    const state = createBaseTestMatch();
    state.currentPhase = 'SHIFT_START';
    state.players.p1.queue = [];
    state.players.p1.hand = [];

    const marcusDef = cardBridge.convertBuiltInToEngineCardDefinition(
      cardBridge.getBuiltInCard('bw-s1-002')!
    );
    const marcus = instantiateCard(marcusDef, 'p1', 'BATTLEFIELD');
    state.players.p1.battlefield = [
      { slotId: 'slot_0', card: marcus, canAttack: false, enteredTurn: 1 },
    ];
    const baseAtk = marcus.attack ?? marcus.efficiency;
    const baseHp = marcus.health ?? marcus.stamina;

    // Ticket 1: queued Check the Schedule (1 turn remaining -> opens DECK_CARD_SELECTION)
    const scryCardDef: CardDefinition = {
      id: 'qa_scry_ticket',
      name: 'Queued Schedule Check',
      cardType: 'INCIDENT',
      baseCost: 2,
      efficiency: 0,
      stamina: 0,
      hasOnDeployAbility: true,
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_CHECK_THE_SCHEDULE],
    };
    const scryInst = instantiateCard(scryCardDef, 'p1', 'BOOKING_QUEUE');
    // Ticket 2: another unit queued for 3 turns (should tick 3 -> 2 once, never 3 -> 1)
    const waitDef = cardBridge.convertBuiltInToEngineCardDefinition(
      cardBridge.getBuiltInCard('bw-s1-007')!
    );
    const waitInst = instantiateCard(waitDef, 'p1', 'BOOKING_QUEUE');

    state.players.p1.queue = [
      {
        id: 't_scry',
        cardId: scryCardDef.id,
        cardName: scryCardDef.name,
        baseCost: 2,
        effectiveCost: 1,
        queuedTurn: 1,
        queueDuration: 1,
        remainingTurns: 1,
        fifoIndex: 1,
        ownerId: 'p1',
        cardType: 'INCIDENT',
        abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_CHECK_THE_SCHEDULE],
        cardInstance: scryInst,
      },
      {
        id: 't_wait',
        cardId: waitDef.id,
        cardName: waitDef.name,
        baseCost: 2,
        effectiveCost: 1,
        queuedTurn: 1,
        queueDuration: 3,
        remainingTurns: 3,
        fifoIndex: 2,
        ownerId: 'p1',
        cardType: 'CHARACTER',
        cardInstance: waitInst,
      },
    ];

    const adv1 = advanceToNextPhase(state);
    assert.strictEqual(adv1.newPhase, 'SHIFT_START');
    assert.strictEqual(state.pendingDecision?.type, 'DECK_CARD_SELECTION');
    assert.strictEqual(marcus.attack ?? marcus.efficiency, baseAtk + 1);
    assert.strictEqual(state.players.p1.queue[0]?.remainingTurns, 2);

    const pickId = (state.pendingDecision as any).candidateCards[0].instanceId;
    const resPick = executeAction(state, {
      type: 'RESOLVE_DECK_SELECTION',
      playerId: 'p1',
      chosenInstanceId: pickId,
    });
    assert.strictEqual(resPick.success, true);
    assert.strictEqual(state.pendingDecision, null);

    const adv2 = advanceToNextPhase(state);
    assert.strictEqual(adv2.newPhase, 'OPERATIONAL_ACTION');
    assert.strictEqual(
      marcus.attack ?? marcus.efficiency,
      baseAtk + 1,
      'Marcus Vance START_OF_SHIFT must not trigger twice in the same turn'
    );
    assert.strictEqual(
      marcus.health ?? marcus.stamina,
      baseHp + 1,
      'Marcus Vance stamina buff must apply strictly once per SHIFT_START'
    );
    assert.strictEqual(
      state.players.p1.queue[0]?.remainingTurns,
      2,
      'Remaining queue ticket countdown must decrement strictly once per SHIFT_START'
    );
  });

  test('QA-BUG-02: Gear Requisition stealing consumed Laminated Pass Holder never re-grants shield', () => {
    const state = createBaseTestMatch();
    const guardDef = cardBridge.convertBuiltInToEngineCardDefinition(
      cardBridge.getBuiltInCard('bw-s1-007')!
    );
    const friendlyHost = instantiateCard(guardDef, 'p1', 'BATTLEFIELD');
    const enemyHost = instantiateCard(guardDef, 'p2', 'BATTLEFIELD');
    state.players.p1.battlefield = [
      { slotId: 'slot_0', card: friendlyHost, canAttack: false, enteredTurn: 1 },
    ];
    state.players.p2.battlefield = [
      { slotId: 'slot_0', card: enemyHost, canAttack: false, enteredTurn: 1 },
    ];

    const lanyardDef = cardBridge.convertBuiltInToEngineCardDefinition(
      cardBridge.getBuiltInCard('bw-s1-010')!
    );
    const lanyardInst = instantiateCard(lanyardDef, 'p2', 'HAND');
    state.players.p2.hand.push(lanyardInst);
    state.activePlayerId = 'p2';
    const eqRes = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p2',
      cardInstanceId: lanyardInst.instanceId,
      targetHostInstanceId: enemyHost.instanceId,
    });
    assert.strictEqual(eqRes.success, true);
    assert.strictEqual(enemyHost.hasFirstDamageShield, true);

    // Pop the shield on enemy host
    assert.strictEqual(consumeFirstDamageShield(enemyHost), true);
    assert.strictEqual(enemyHost.hasFirstDamageShield, false);
    assert.strictEqual(lanyardInst.shieldConsumed, true);

    // Now P1 plays Gear Requisition to steal consumed lanyard
    state.activePlayerId = 'p1';
    const reqDef: CardDefinition = {
      id: 'qa_gear_req',
      name: 'Gear Requisition',
      cardType: 'INCIDENT',
      baseCost: 2,
      efficiency: 0,
      stamina: 0,
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_GEAR_REQUISITION],
    };
    const reqCard = instantiateCard(reqDef, 'p1', 'HAND');
    state.players.p1.hand.push(reqCard);
    const playReq = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: reqCard.instanceId,
    });
    assert.strictEqual(playReq.success, true);
    assert.strictEqual(state.pendingDecision?.type, 'ABILITY_TARGET_SELECTION');

    const resTarget = executeAction(state, {
      type: 'RESOLVE_ABILITY_TARGET',
      playerId: 'p1',
      target: {
        type: 'EQUIPMENT',
        hostInstanceId: enemyHost.instanceId,
        equipmentInstanceId: lanyardInst.instanceId,
      },
    });
    assert.strictEqual(resTarget.success, true);
    assert.strictEqual(state.pendingDecision?.type, 'EQUIPMENT_ATTACHMENT_SELECTION');
    assert.strictEqual((state.pendingDecision as any).reapplyShield, false);

    const resHost = executeAction(state, {
      type: 'SELECT_EQUIPMENT_HOST',
      playerId: 'p1',
      hostInstanceId: friendlyHost.instanceId,
    });
    assert.strictEqual(resHost.success, true);
    assert.strictEqual(
      friendlyHost.hasFirstDamageShield,
      false,
      'Stolen consumed Laminated Pass Holder must NOT re-grant First Damage Shield'
    );

    // DEFECT-QA-H-01: Stealing unconsumed Laminated Pass Holder from multi-lanyard or silenced host must preserve shield
    const enemyHost2 = instantiateCard(guardDef, 'p2', 'BATTLEFIELD');
    const friendlyHost2 = instantiateCard(guardDef, 'p1', 'BATTLEFIELD');
    state.players.p2.battlefield.push({ slotId: 'slot_1', card: enemyHost2, canAttack: false, enteredTurn: 1 });
    state.players.p1.battlefield.push({ slotId: 'slot_1', card: friendlyHost2, canAttack: false, enteredTurn: 1 });
    const lanyardA = instantiateCard(lanyardDef, 'p2', 'HAND');
    const lanyardB = instantiateCard(lanyardDef, 'p2', 'HAND');
    state.players.p2.hand.push(lanyardA, lanyardB);
    state.activePlayerId = 'p2';
    state.players.p2.currentShift = 10;
    executeAction(state, { type: 'PLAY_CARD', playerId: 'p2', cardInstanceId: lanyardA.instanceId, targetHostInstanceId: enemyHost2.instanceId });
    executeAction(state, { type: 'PLAY_CARD', playerId: 'p2', cardInstanceId: lanyardB.instanceId, targetHostInstanceId: enemyHost2.instanceId });
    assert.strictEqual(enemyHost2.hasFirstDamageShield, true);

    state.activePlayerId = 'p1';
    state.players.p1.currentShift = 10;
    const reqCard2 = instantiateCard(reqDef, 'p1', 'HAND');
    state.players.p1.hand.push(reqCard2);
    executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: reqCard2.instanceId });
    executeAction(state, {
      type: 'RESOLVE_ABILITY_TARGET',
      playerId: 'p1',
      target: { type: 'EQUIPMENT', hostInstanceId: enemyHost2.instanceId, equipmentInstanceId: lanyardA.instanceId },
    });
    assert.strictEqual((state.pendingDecision as any).reapplyShield, true, 'Unconsumed lanyardA from multi-lanyard host must keep shield');
    executeAction(state, { type: 'SELECT_EQUIPMENT_HOST', playerId: 'p1', hostInstanceId: friendlyHost2.instanceId });
    assert.strictEqual(friendlyHost2.hasFirstDamageShield, true, 'Host receiving stolen unconsumed lanyardA must gain First Damage Shield');
    assert.strictEqual(enemyHost2.hasFirstDamageShield, true, 'Enemy host retaining lanyardB must keep First Damage Shield');
  });

  test('QA-BUG-03 & QA-BUG-04: Capacity Triage RETIRE_EXISTING reuses vacated slotId & REROUTE_TO_HAND preserves cardType/isWorkStudy', () => {
    const state = createBaseTestMatch();
    state.currentPhase = 'SHIFT_START';
    const courierDef = cardBridge.convertBuiltInToEngineCardDefinition(
      cardBridge.getBuiltInCard('bw-s1-007')!
    );
    const runnerDef = cardBridge.convertBuiltInToEngineCardDefinition(
      cardBridge.getBuiltInCard('bw-s1-006')!
    );
    state.players.p1.battlefield = [];
    for (let i = 0; i < MAX_BATTLEFIELD_CAPACITY; i++) {
      state.players.p1.battlefield.push({
        slotId: `slot_${i}`,
        card: instantiateCard(courierDef, 'p1', 'BATTLEFIELD'),
        canAttack: true,
        enteredTurn: 1,
      });
    }

    const arriving1 = instantiateCard(runnerDef, 'p1', 'BOOKING_QUEUE');
    const arriving2 = instantiateCard(runnerDef, 'p1', 'BOOKING_QUEUE');
    state.players.p1.queue = [
      {
        id: 't_retire',
        cardId: runnerDef.id,
        cardName: runnerDef.name,
        baseCost: runnerDef.baseCost,
        effectiveCost: 1,
        queuedTurn: 1,
        queueDuration: 1,
        remainingTurns: 1,
        fifoIndex: 1,
        ownerId: 'p1',
        cardType: 'CHARACTER',
        abilities: runnerDef.abilities,
        baseTemplate: arriving1.baseTemplate,
        cardInstance: arriving1,
      },
      {
        id: 't_reroute',
        cardId: runnerDef.id,
        cardName: runnerDef.name,
        baseCost: runnerDef.baseCost,
        effectiveCost: 1,
        queuedTurn: 1,
        queueDuration: 1,
        remainingTurns: 1,
        fifoIndex: 2,
        ownerId: 'p1',
        cardType: 'CHARACTER',
        abilities: runnerDef.abilities,
        baseTemplate: arriving2.baseTemplate,
        cardInstance: arriving2,
      },
    ];
    state.players.p1.hand = [];

    const retiredTargetId = state.players.p1.battlefield[0].card.instanceId;
    advanceToNextPhase(state);
    assert.strictEqual(state.pendingDecision?.type, 'CAPACITY_TRIAGE');

    // Ticket 1: RETIRE_EXISTING slot_0
    const r1 = executeAction(state, {
      type: 'RESOLVE_TRIAGE',
      playerId: 'p1',
      ticketId: 't_retire',
      decision: { type: 'RETIRE_EXISTING', boardUnitId: retiredTargetId },
    });
    assert.strictEqual(r1.success, true);

    const slotIds = state.players.p1.battlefield.map(s => s.slotId);
    assert.strictEqual(new Set(slotIds).size, MAX_BATTLEFIELD_CAPACITY, 'All 10 slots must have unique slotIds');
    const newlyDeployed = state.players.p1.battlefield.find(s => s.slotId === 'slot_0')?.card;
    assert.ok(newlyDeployed, 'Vacated slot_0 must be reused by RETIRE_EXISTING');
    assert.strictEqual(newlyDeployed.cardType, 'CHARACTER');
    assert.strictEqual(newlyDeployed.isWorkStudy, true);

    // Ticket 2: REROUTE_TO_HAND
    assert.strictEqual(state.pendingDecision?.type, 'CAPACITY_TRIAGE');
    const r2 = executeAction(state, {
      type: 'RESOLVE_TRIAGE',
      playerId: 'p1',
      ticketId: 't_reroute',
      decision: { type: 'REROUTE_TO_HAND' },
    });
    assert.strictEqual(r2.success, true);
    advanceToNextPhase(state);

    const rerouted = state.players.p1.hand.find(c => c.cardDefId === runnerDef.id);
    assert.ok(rerouted, 'Rerouted ticket must land in hand');
    assert.strictEqual(rerouted.cardType, 'CHARACTER');
    assert.strictEqual(rerouted.isWorkStudy, true);

    const playOverflow = validateAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: rerouted.instanceId,
    });
    assert.strictEqual(playOverflow.valid, false);
    assert.strictEqual(playOverflow.code, 'BATTLEFIELD_FULL');
  });

  test('QA-BUG-05: Shockproof Flight Case (bw-s1-015) retaliates on lethal combat damage', () => {
    const state = createBaseTestMatch();
    const attackerDef: CardDefinition = {
      id: 'qa_big_atk',
      name: 'Heavy Attacker',
      cardType: 'CHARACTER',
      baseCost: 4,
      attack: 5,
      health: 5,
      efficiency: 5,
      stamina: 5,
    };
    const defenderDef = cardBridge.convertBuiltInToEngineCardDefinition(
      cardBridge.getBuiltInCard('bw-s1-007')!
    );
    const attacker = instantiateCard(attackerDef, 'p1', 'BATTLEFIELD');
    const defender = instantiateCard(defenderDef, 'p2', 'BATTLEFIELD');
    state.players.p1.battlefield = [
      { slotId: 'slot_0', card: attacker, canAttack: true, enteredTurn: 1 },
    ];
    state.players.p2.battlefield = [
      { slotId: 'slot_0', card: defender, canAttack: false, enteredTurn: 1 },
    ];

    const flightDef = cardBridge.convertBuiltInToEngineCardDefinition(
      cardBridge.getBuiltInCard('bw-s1-015')!
    );
    const flightInst = instantiateCard(flightDef, 'p2', 'HAND');
    state.players.p2.hand.push(flightInst);
    state.activePlayerId = 'p2';
    const eqOk = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p2',
      cardInstanceId: flightInst.instanceId,
      targetHostInstanceId: defender.instanceId,
    });
    assert.strictEqual(eqOk.success, true);

    // Defender is 2/5 (2 + 3 from Shockproof Flight Case). Attacker 5/5 deals lethal 5 damage!
    state.activePlayerId = 'p1';
    const combatRes = executeAttack(state, attacker.instanceId, {
      type: 'CHARACTER',
      characterInstanceId: defender.instanceId,
    });
    assert.strictEqual(combatRes.success, true);
    assert.strictEqual(combatRes.defenderDied, true);
    // Attacker took 2 counter-combat damage + 1 Rapid Return thorns = 3 total -> 2 HP left
    assert.strictEqual(
      attacker.health ?? attacker.stamina,
      2,
      'Shockproof Flight Case must deal 1 retaliation damage even when defender takes lethal combat damage'
    );
  });

  test('QA-BUG-06 & QA-BUG-07: SILENCE_CHARACTER clears temporaryBuffAttack/Health & DESTROY_EQUIPMENT suppresses silenced host ON_CLOCK_OUT', () => {
    const state = createBaseTestMatch();
    const minionDef = cardBridge.convertBuiltInToEngineCardDefinition(
      cardBridge.getBuiltInCard('bw-s1-007')!
    );
    const host = instantiateCard(minionDef, 'p2', 'BATTLEFIELD');
    state.players.p2.battlefield = [
      { slotId: 'slot_0', card: host, canAttack: false, enteredTurn: 1 },
    ];

    // Give P2 host Stand-In Crew equipment
    const internGearDef: CardDefinition = {
      id: 'qa_intern_gear',
      name: 'Intern Rig',
      cardType: 'EQUIPMENT',
      baseCost: 2,
      efficiency: 0,
      stamina: 0,
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_STAND_IN_CREW],
      equipmentBonus: { efficiency: 0, maxStamina: 0 },
    };
    const internGear = instantiateCard(internGearDef, 'p2', 'BATTLEFIELD');
    host.attachments = [internGear];

    // Buff P2 host with Triple-Shot Espresso (+2/+3 UNTIL_NEXT_TURN_START)
    const espressoDef = cardBridge.convertBuiltInToEngineCardDefinition(
      cardBridge.getBuiltInCard('bw-s1-016')!
    );
    const espresso = instantiateCard(espressoDef, 'p2', 'HAND');
    state.activePlayerId = 'p2';
    state.players.p2.hand.push(espresso);
    executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p2',
      cardInstanceId: espresso.instanceId,
    });
    executeAction(state, {
      type: 'RESOLVE_ABILITY_TARGET',
      playerId: 'p2',
      target: { type: 'CHARACTER', characterInstanceId: host.instanceId },
    });
    assert.strictEqual(host.attack ?? host.efficiency, 4);
    assert.strictEqual(host.health ?? host.stamina, 5);

    // P1 casts Pin Lockout (SILENCE_CHARACTER) on P2 host
    state.activePlayerId = 'p1';
    const lockoutDef = cardBridge.convertBuiltInToEngineCardDefinition(
      cardBridge.getBuiltInCard('bw-s1-020')!
    );
    const lockout = instantiateCard(lockoutDef, 'p1', 'HAND');
    state.players.p1.hand.push(lockout);
    executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: lockout.instanceId,
    });
    executeAction(state, {
      type: 'RESOLVE_ABILITY_TARGET',
      playerId: 'p1',
      target: { type: 'CHARACTER', characterInstanceId: host.instanceId },
    });

    assert.strictEqual(host.isSilenced, true);
    assert.strictEqual(host.attack ?? host.efficiency, 2, 'Silence must clear Redbull Chug attack buff');
    assert.strictEqual(host.health ?? host.stamina, 2, 'Silence must clamp Redbull Chug health buff back to base');

    // P1 destroys Intern Rig on silenced host -> must NOT summon Temp Intern
    const recallDef = cardBridge.convertBuiltInToEngineCardDefinition(
      cardBridge.getBuiltInCard('bw-s1-018')!
    );
    const recall = instantiateCard(recallDef, 'p1', 'HAND');
    state.players.p1.hand.push(recall);
    executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: recall.instanceId,
    });
    executeAction(state, {
      type: 'RESOLVE_ABILITY_TARGET',
      playerId: 'p1',
      target: {
        type: 'EQUIPMENT',
        hostInstanceId: host.instanceId,
        equipmentInstanceId: internGear.instanceId,
      },
    });
    assert.strictEqual(
      state.players.p2.battlefield.length,
      1,
      'DESTROY_EQUIPMENT on silenced host must suppress ON_CLOCK_OUT token summon'
    );
  });

  test('QA-BUG-08: Equipment carrying ABILITY_EXECUTIVE_EXEMPTION resolves front queue ticket immediately', () => {
    const state = createBaseTestMatch();
    const courierDef = cardBridge.convertBuiltInToEngineCardDefinition(
      cardBridge.getBuiltInCard('bw-s1-007')!
    );
    const host = instantiateCard(courierDef, 'p1', 'BATTLEFIELD');
    state.players.p1.battlefield = [
      { slotId: 'slot_0', card: host, canAttack: false, enteredTurn: 1 },
    ];
    const queuedCard = instantiateCard(courierDef, 'p1', 'BOOKING_QUEUE');
    state.players.p1.queue = [
      {
        id: 't_front',
        cardId: courierDef.id,
        cardName: courierDef.name,
        baseCost: 2,
        effectiveCost: 1,
        queuedTurn: 1,
        queueDuration: 3,
        remainingTurns: 3,
        fifoIndex: 1,
        ownerId: 'p1',
        cardType: 'CHARACTER',
        baseTemplate: queuedCard.baseTemplate,
        cardInstance: queuedCard,
      },
    ];

    const execGearDef: CardDefinition = {
      id: 'qa_exec_gear',
      name: 'Priority Headset',
      cardType: 'EQUIPMENT',
      baseCost: 2,
      efficiency: 1,
      stamina: 1,
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_EXECUTIVE_EXEMPTION],
      equipmentBonus: { efficiency: 1, maxStamina: 1 },
    };
    const execGear = instantiateCard(execGearDef, 'p1', 'HAND');
    state.players.p1.hand.push(execGear);

    const res = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: execGear.instanceId,
      targetHostInstanceId: host.instanceId,
    });
    assert.strictEqual(res.success, true);
    assert.strictEqual(state.players.p1.queue.length, 0, 'Front ticket must resolve immediately');
    assert.strictEqual(state.players.p1.battlefield.length, 2, 'Resolved ticket must deploy to battlefield');
  });

  test('QA-BUG-09 & QA-BUG-10: matchBridge & prevalidation block Deadline Crunch / Overtime Draw at <=2 HP & map FRIENDLY_WORK_STUDY', () => {
    const state = createBaseTestMatch();
    state.players.p1.playerHealth = 2;
    state.players.p1.morale = 2;

    const crunchDef: CardDefinition = {
      id: 'qa_crunch',
      name: 'Deadline Crunch',
      cardType: 'INCIDENT',
      baseCost: 2,
      efficiency: 0,
      stamina: 0,
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_DEADLINE_CRUNCH],
    };
    const overtimeDef: CardDefinition = {
      id: 'qa_overtime',
      name: 'Overtime Draw',
      cardType: 'INCIDENT',
      baseCost: 2,
      efficiency: 0,
      stamina: 0,
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_OVERTIME_DRAW],
    };
    const crunch = instantiateCard(crunchDef, 'p1', 'HAND');
    const overtime = instantiateCard(overtimeDef, 'p1', 'HAND');
    state.players.p1.hand = [crunch, overtime];

    assert.strictEqual(prevalidateIncidentPlayTargets(state, 'p1', crunch).valid, false);
    assert.strictEqual(prevalidateIncidentPlayTargets(state, 'p1', overtime).valid, false);

    const visual = convertEngineToVisualState(state);
    assert.ok(visual.unplayableHandCardIds?.includes(crunch.instanceId));
    assert.ok(visual.unplayableHandCardIds?.includes(overtime.instanceId));

    // FRIENDLY_WORK_STUDY decision maps to targetFilter FRIENDLY_CHARACTER
    const runnerDef = cardBridge.convertBuiltInToEngineCardDefinition(
      cardBridge.getBuiltInCard('bw-s1-006')!
    );
    const runner = instantiateCard(runnerDef, 'p1', 'BATTLEFIELD');
    state.players.p1.battlefield = [
      { slotId: 'slot_0', card: runner, canAttack: false, enteredTurn: 1 },
    ];
    const coachDef = cardBridge.convertBuiltInToEngineCardDefinition(
      cardBridge.getBuiltInCard('bw-s1-017')!
    );
    const coach = instantiateCard(coachDef, 'p1', 'HAND');
    state.players.p1.hand.push(coach);
    executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: coach.instanceId,
    });
    const visualPending = convertEngineToVisualState(state);
    assert.strictEqual(visualPending.pendingDecision?.targetFilter, 'FRIENDLY_CHARACTER');
  });

  test('AI Regressions: empty-deck draw guard, equipment manual-target check, THESIS Guard attack & token triage', () => {
    const state = createBaseTestMatch();
    state.activePlayerId = 'p2';
    state.players.p2.deck = [];

    // 1. Empty-deck DRAW_CARDS Incident scores 0 (no fatigue suicide)
    const runnerDrawIncident: CardDefinition = {
      id: 'qa_draw_inc',
      name: 'Emergency Draw',
      cardType: 'INCIDENT',
      baseCost: 1,
      efficiency: 0,
      stamina: 0,
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_EXPRESS_CHECKOUT],
    };
    const drawIncInst = instantiateCard(runnerDrawIncident, 'p2', 'HAND');
    assert.strictEqual(scoreIncidentBenefit(drawIncInst, state).score, 0);

    // 2. Targeted ON_PLAY Equipment with zero legal enemy targets is skipped instead of stalling
    const host = instantiateCard(
      cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-007')!),
      'p2',
      'BATTLEFIELD'
    );
    state.players.p2.battlefield = [
      { slotId: 'slot_0', card: host, canAttack: false, enteredTurn: 1 },
    ];
    state.players.p1.battlefield = [];
    const badGearDef: CardDefinition = {
      id: 'qa_bad_gear',
      name: 'Targeted Gear',
      cardType: 'EQUIPMENT',
      baseCost: 1,
      efficiency: 1,
      stamina: 1,
      abilities: [{ ...CANONICAL_ABILITY_CATALOG.ABILITY_SHORT_CIRCUIT, requiresManualTarget: true }],
    };
    const badGear = instantiateCard(badGearDef, 'p2', 'HAND');
    state.players.p2.hand = [badGear];
    const nextAct = getNextAIAction(state, 'TECHNOLOGIST');
    assert.notStrictEqual(nextAct.type, 'PLAY_EQUIPMENT');

    // 3. THESIS_DEFENCE attacks enemy Guard when chipping/breaking it instead of holding at score === 3
    const p1Guard = instantiateCard(
      cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-001')!),
      'p1',
      'BATTLEFIELD'
    );
    p1Guard.efficiency = 3;
    p1Guard.stamina = 6;
    p1Guard.isFrontDeskGuard = true;
    const p2Atk = instantiateCard(
      cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-007')!),
      'p2',
      'BATTLEFIELD'
    );
    p2Atk.efficiency = 2;
    p2Atk.stamina = 2;
    state.players.p1.battlefield = [
      { slotId: 'slot_0', card: p1Guard, canAttack: false, enteredTurn: 1 },
    ];
    state.players.p2.battlefield = [
      { slotId: 'slot_0', card: p2Atk, canAttack: true, enteredTurn: 1 },
    ];
    const atkEval = evaluateAttackForUnit(state.players.p2.battlefield[0], 0, state, 'THESIS_DEFENCE');
    assert.ok(atkEval !== null && atkEval.score >= 3, 'THESIS_DEFENCE must chip Guard rather than stalling');

    // 4. Coordinator deck builder caps defensive gear to keep all available Characters (and >=14 when pool allows)
    const deckService = new AIDeckConstructionService();
    const builtInPool = cardBridge.getBuiltInCards();
    const coordBuiltIn = deckService.constructDeck(builtInPool, { difficulty: 'COORDINATOR', prngSeed: 42 });
    assert.strictEqual(coordBuiltIn.success, true);
    const maxBuiltInChars = 1 + builtInPool.filter(c => c.cardType === 'CHARACTER' && !c.isSupervisor).length * 2;
    assert.strictEqual(
      coordBuiltIn.diagnostics.typeDistribution.CHARACTER,
      maxBuiltInChars,
      'COORDINATOR must include every eligible Character copy from Official Set 1'
    );

    const expandedPool = [
      ...builtInPool,
      ...Array.from({ length: 8 }, (_, idx) => ({
        ...builtInPool.find(c => c.templateId === 'bw-s1-007')!,
        id: `qa_imp_char_${idx}`,
        templateId: `qa_imp_char_${idx}`,
        name: `Imported Tech ${idx}`,
        source: 'IMPORTED' as const,
      })),
    ];
    const coordExpanded = deckService.constructDeck(expandedPool, { difficulty: 'COORDINATOR', prngSeed: 42 });
    assert.strictEqual(coordExpanded.success, true);
    assert.ok(
      coordExpanded.diagnostics.typeDistribution.EQUIPMENT <= 8,
      `COORDINATOR equipment should stay controlled (got ${coordExpanded.diagnostics.typeDistribution.EQUIPMENT})`
    );
    assert.ok(
      coordExpanded.diagnostics.typeDistribution.CHARACTER >= 14,
      `COORDINATOR character count should be >= 14 with expanded pool (got ${coordExpanded.diagnostics.typeDistribution.CHARACTER})`
    );
  });

  test('UI & Collection Regressions: CardInspectorModal shows SUPERVISOR & CardCollectionController avoids double-release', async () => {
    const avery = cardBridge.getBuiltInCard('bw-s1-001')!;
    const markup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CardInspectorModal, {
        card: avery,
        onClose: () => {},
      })
    );
    assert.ok(markup.includes('Supervisor'), 'Supervisor badge must show Supervisor in CardInspectorModal');
    assert.ok(!markup.includes('Work Study'), 'Supervisor card must not display Work Study in CardInspectorModal');

    // CardCollectionController lease cleanup check
    const storage = new ArchiveStorage();
    await storage.init();
    const artwork = new CardArtworkManager(storage);
    let releasedCount = 0;
    const fakeBridge: any = {
      getBuiltInCards: () => [],
      getCollectionCards: async () => [{ id: 'imp_1', templateId: 'imp_1', imageUrl: 'blob:test' }],
      getLastDiagnostics: () => ({ cards: [], skippedCount: 0, builtInCount: 0, importedCount: 1, leasedArchiveIds: ['arc_1'] }),
      getArchiveIdForCard: () => 'arc_1',
      releaseArtwork: () => {
        releasedCount += 1;
      },
    };
    const ctrl = new CardCollectionController(fakeBridge);
    await ctrl.load();
    ctrl.releaseLeasedArtwork('arc_1');
    ctrl.dispose();
    assert.strictEqual(releasedCount, 1, 'Deleting a card then disposing must release artwork exactly once');
  });
});
