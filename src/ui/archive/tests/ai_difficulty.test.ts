/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * AI Difficulty System Verification Test Suite
 *
 * Verifies all 6 AI difficulty tiers:
 * - FIRST_YEAR: Greedy lowest-stamina attacks, ignores lethal morale checks, trade threshold -10
 * - WORK_STUDY: Basic combat, calculates lethal attacks on Morale
 * - TECHNOLOGIST: Standard balanced profile, evaluates trades with threshold 0
 * - COORDINATOR: Defensive guard weighting when Morale <= 15, sequence optimization
 * - DEPARTMENT_HEAD: Lookahead depth 1, sequence optimization, strict trade threshold +2
 * - THESIS_DEFENCE: Lookahead depth 1, defensive weighting 4.0x, positional awareness for slot 2
 *
 * Also tests LiveGameController difficulty/battlefield configuration and execution.
 */

import 'fake-indexeddb/auto';
import { describe, test } from 'node:test';
import assert from 'node:assert';
import { cardBridge } from '../cardBridge.js';
import { ArchiveStorage } from '../storage.js';
import { CardArtworkManager } from '../cardArtworkManager.js';
import {
  createStandardComplianceRoster,
  LiveGameController
} from '../matchBridge.js';
import {
  createInitialGameState,
  instantiateCard,
  GameState,
  CardInstance
} from '../../../engine/index.js';
import {
  executeAIOpponentTurn,
  getNextAIAction,
  evaluateAttackForUnit,
  AI_DIFFICULTY_PROFILES,
  AIDifficulty
} from '../aiOpponent.js';

describe('AI Difficulty Levels Implementation Suite', () => {
  const storage = new ArchiveStorage();
  const artworkManager = new CardArtworkManager(storage);

  function createTestCard(templateId: string, owner: 'p1' | 'p2'): CardInstance {
    const builtIn = cardBridge.getBuiltInCard(templateId);
    if (builtIn) {
      const def = cardBridge.convertBuiltInToEngineCardDefinition(builtIn);
      return instantiateCard(def, owner, 'HAND');
    }
    const fallbackDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-006')!);
    const card = instantiateCard(fallbackDef, owner, 'HAND');
    card.cardDefId = templateId;
    return card;
  }

  function createTestMatch(p1Morale = 30, p2Morale = 30): { controller: LiveGameController; state: GameState } {
    const p1Deck = createStandardComplianceRoster(cardBridge);
    const p2Deck = createStandardComplianceRoster(cardBridge);

    const state = createInitialGameState({
      matchId: `test_diff_${Date.now()}_${Math.random()}`,
      config: 'CONFIG_D',
      p1Deck,
      p2Deck,
      prngSeed: 42
    });

    state.currentTurn = 2;
    state.activePlayerId = 'p2';
    state.currentPhase = 'OPERATIONAL_ACTION';
    state.players.p1.morale = p1Morale;
    state.players.p2.morale = p2Morale;
    state.players.p2.currentShift = 10;
    state.players.p1.battlefield = [];
    state.players.p2.battlefield = [];

    const controller = new LiveGameController(cardBridge, storage, artworkManager);
    (controller as any).engineState = state;
    (controller as any).syncVisualState();

    return { controller, state };
  }

  test('All 6 difficulty profiles are defined with distinct behavioral traits', () => {
    const tiers: AIDifficulty[] = [
      'FIRST_YEAR',
      'WORK_STUDY',
      'TECHNOLOGIST',
      'COORDINATOR',
      'DEPARTMENT_HEAD',
      'THESIS_DEFENCE'
    ];

    for (const tier of tiers) {
      const profile = AI_DIFFICULTY_PROFILES[tier];
      assert.ok(profile, `Profile for ${tier} must exist`);
      assert.strictEqual(profile.id, tier);
      assert.ok(profile.name.length > 0);
      assert.ok(profile.description.length > 0);
    }

    // Verify progression in lookahead and trade thresholds
    assert.strictEqual(AI_DIFFICULTY_PROFILES.FIRST_YEAR.moraleLethalAwareness, false);
    assert.strictEqual(AI_DIFFICULTY_PROFILES.WORK_STUDY.moraleLethalAwareness, true);
    assert.strictEqual(AI_DIFFICULTY_PROFILES.FIRST_YEAR.tradeEvaluationThreshold, -10);
    assert.strictEqual(AI_DIFFICULTY_PROFILES.THESIS_DEFENCE.tradeEvaluationThreshold, 3);
    assert.strictEqual(AI_DIFFICULTY_PROFILES.THESIS_DEFENCE.positionalAwareness, true);
  });

  test('FIRST_YEAR attacks lowest stamina enemy greedily, ignoring lethal Morale', () => {
    const { state } = createTestMatch(3, 30); // P1 morale is 3 (lethal for power 5)

    // Attacker on P2: 5 power, 5 stamina
    const attacker = createTestCard('bw-s1-007', 'p2');
    attacker.efficiency = 5;
    attacker.stamina = 5;
    const attackerSlot = { slotId: 'slot_0', card: attacker, canAttack: true, enteredTurn: 1 };
    state.players.p2.battlefield = [attackerSlot];

    // Enemy 1: 1 stamina, 1 power
    const enemyLow = createTestCard('bw-s1-006', 'p1');
    enemyLow.efficiency = 1;
    enemyLow.stamina = 1;
    const enemySlot = { slotId: 'slot_0', card: enemyLow, canAttack: false, enteredTurn: 1 };
    state.players.p1.battlefield = [enemySlot];

    // Under FIRST_YEAR: greedy target lowest stamina unit instead of lethal Morale
    const evalFY = evaluateAttackForUnit(attackerSlot, 0, state, AI_DIFFICULTY_PROFILES.FIRST_YEAR);
    assert.ok(evalFY);
    assert.strictEqual(evalFY.targetSlot, 0, 'FIRST_YEAR should target lowest stamina unit');

    // Under WORK_STUDY or TECHNOLOGIST: lethal Morale is prioritized
    const evalTech = evaluateAttackForUnit(attackerSlot, 0, state, AI_DIFFICULTY_PROFILES.TECHNOLOGIST);
    assert.ok(evalTech);
    assert.strictEqual(evalTech.targetSlot, 'SUPERVISOR', 'TECHNOLOGIST should prioritize lethal attack');
  });

  test('FIRST_YEAR takes unfavorable trades that THESIS_DEFENCE rejects', () => {
    const { state } = createTestMatch(30, 30);

    // Attacker on P2: 2 power, 1 stamina
    const attacker = createTestCard('bw-s1-006', 'p2');
    attacker.efficiency = 2;
    attacker.stamina = 1;
    const attackerSlot = { slotId: 'slot_0', card: attacker, canAttack: true, enteredTurn: 1 };
    state.players.p2.battlefield = [attackerSlot];

    // Enemy on P1: 5 power, 5 stamina (non-guard)
    const enemyBig = createTestCard('bw-s1-007', 'p1');
    enemyBig.efficiency = 5;
    enemyBig.stamina = 5;
    const enemySlot = { slotId: 'slot_0', card: enemyBig, canAttack: false, enteredTurn: 1 };
    state.players.p1.battlefield = [enemySlot];

    // FIRST_YEAR has threshold -10 -> attacks anyway
    const evalFY = evaluateAttackForUnit(attackerSlot, 0, state, AI_DIFFICULTY_PROFILES.FIRST_YEAR);
    assert.ok(evalFY && evalFY.score > 0, 'FIRST_YEAR accepts suicidal or poor trade');

    // THESIS_DEFENCE has threshold +3 -> rejects suicidal trade and attacks Morale or passes
    const evalTD = evaluateAttackForUnit(attackerSlot, 0, state, AI_DIFFICULTY_PROFILES.THESIS_DEFENCE);
    // Non-guard allows direct Morale attack instead of suicidal combat
    assert.ok(evalTD);
    assert.strictEqual(evalTD.targetSlot, 'SUPERVISOR', 'THESIS_DEFENCE targets Morale directly instead of dying to 5/5 unit');
  });

  test('THESIS_DEFENCE positions key high-power units in center slot (desk 2)', () => {
    const { state } = createTestMatch(30, 30);

    // Hand has high efficiency unit
    const rig = createTestCard('bw-s1-007', 'p2');
    rig.efficiency = 5;
    rig.baseCost = 4;
    (rig as any).cardType = 'CHARACTER';
    state.players.p2.hand = [rig];
    state.players.p2.currentShift = 10;
    state.players.p2.battlefield = []; // all slots 0-4 open

    const actionTD = getNextAIAction(state, 'THESIS_DEFENCE');
    assert.strictEqual(actionTD.type, 'PLAY_CARD');
    assert.strictEqual((actionTD as any).targetSlot, 2, 'THESIS_DEFENCE should place key unit in center slot 2');

    const actionFY = getNextAIAction(state, 'FIRST_YEAR');
    assert.strictEqual(actionFY.type, 'PLAY_CARD');
    assert.strictEqual((actionFY as any).targetSlot, 0, 'FIRST_YEAR should place unit in first open slot (0)');
  });

  test('COORDINATOR and above optimize sequencing: policy/incidents before character deployment', () => {
    const { state } = createTestMatch(30, 30);

    // Give AI both a character and a high-priority incident
    const charDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-006')!);
    const charCard = instantiateCard(charDef, 'p2', 'HAND');
    (charCard as any).cardType = 'CHARACTER';

    const redNoticeBuiltIn = cardBridge.getBuiltInCard('bw-s1-019')!;
    const redNoticeDef = cardBridge.convertBuiltInToEngineCardDefinition(redNoticeBuiltIn);
    const incCard = instantiateCard(redNoticeDef, 'p2', 'HAND');
    (incCard as any).cardType = 'INCIDENT';

    // Put enemy on P1 so incident has valid target
    const enemyDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-007')!);
    const enemy = instantiateCard(enemyDef, 'p1', 'HAND');
    state.players.p1.battlefield = [{ slotId: 'slot_0', card: enemy, canAttack: false, enteredTurn: 1 }];
    state.players.p1.queue = [{
      id: 'q1',
      cardId: 'inst_q1',
      cardName: 'Broadcast Camera',
      baseCost: 4,
      effectiveCost: 3,
      queuedTurn: 1,
      queueDuration: 2,
      remainingTurns: 2,
      fifoIndex: 0,
      ownerId: 'p1',
    }];

    state.players.p2.hand = [charCard, incCard];
    state.players.p2.currentShift = 10;

    // COORDINATOR has sequenceOptimization = true -> evaluates incident/policy first
    const actionCoord = getNextAIAction(state, 'COORDINATOR');
    assert.strictEqual(actionCoord.type, 'PLAY_INCIDENT', 'COORDINATOR should sequence incident before character');

    // FIRST_YEAR has sequenceOptimization = false -> plays character first
    const actionFY = getNextAIAction(state, 'FIRST_YEAR');
    assert.strictEqual(actionFY.type, 'PLAY_CARD', 'FIRST_YEAR plays character first without sequence optimization');
  });

  test('LiveGameController supports getting and setting difficulty and battlefield', () => {
    const { controller } = createTestMatch(30, 30);

    assert.strictEqual(controller.getDifficulty(), 'TECHNOLOGIST');
    assert.strictEqual(controller.getBattlefield(), 'FILM_STUDIO');

    controller.setDifficulty('DEPARTMENT_HEAD');
    assert.strictEqual(controller.getDifficulty(), 'DEPARTMENT_HEAD');
    assert.strictEqual(controller.getState().difficulty, 'DEPARTMENT_HEAD');

    controller.setBattlefield('CHRISTMAS_FANTASY');
    assert.strictEqual(controller.getBattlefield(), 'CHRISTMAS_FANTASY');
    assert.strictEqual(controller.getState().battlefieldTheme, 'CHRISTMAS_FANTASY');
  });

  test('LiveGameController.executeAITurn() respects the difficulty setting', () => {
    const { controller, state } = createTestMatch(3, 30);

    // Setup lethal opportunity for P2: 5 power ready attacker, P1 morale is 3
    const attacker = createTestCard('bw-s1-007', 'p2');
    attacker.efficiency = 5;
    attacker.stamina = 5;
    state.players.p2.battlefield = [{ slotId: 'slot_0', card: attacker, canAttack: true, enteredTurn: 1 }];

    // Enemy 1 stamina non-guard
    const enemyLow = createTestCard('bw-s1-006', 'p1');
    enemyLow.efficiency = 1;
    enemyLow.stamina = 1;
    state.players.p1.battlefield = [{ slotId: 'slot_0', card: enemyLow, canAttack: false, enteredTurn: 1 }];

    // Clear hand to test attack execution cleanly without extra deployment
    state.players.p2.hand = [];

    // If set to FIRST_YEAR: AI attacks enemy character in slot 0 greedily
    controller.setDifficulty('FIRST_YEAR');
    const resultFY = controller.executeAITurn();
    assert.ok(resultFY.actionsExecuted > 0);
    assert.ok(resultFY.events.some(e => e.includes('attacked enemy unit in slot 0')));
  });
});
