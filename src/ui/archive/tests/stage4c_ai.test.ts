/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 4C-1: Single-Player AI Opponent Overhaul Test Suite
 * 
 * Verifies comprehensive single-player AI decision making across:
 * 1. Equipment Cards: Host suitability scoring, 2-gear attachment cap, host selection.
 * 2. Policy Cards: Strategic value evaluation, replacement rules, shift deduction.
 * 3. Incident Cards: Targeted & non-targeted play, enemy prioritization, legal target checks.
 * 4. Booking Queue: Unaffordable card escrow, 3-ticket capacity limit, immediate play preference.
 * 5. Safety & Regression: Character deployment, action budget bounds, attack sequencing, no loops.
 * 6. Extended Simulation: 50+ deterministic AI decision cycles across varied board configurations.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { indexedDB as fakeIDB } from 'fake-indexeddb';

// Ensure indexedDB is globally available for storage singletons
(globalThis as any).indexedDB = fakeIDB;

import {
  createInitialGameState,
  instantiateCard,
  CardDefinition,
  GameState
} from '../../../engine/state';
import { calculateDeployTax } from '../../../engine/actions';
import { calculateQueueCost, QueuedTicket } from '../../../engine/booking_queue';
import { CANONICAL_ABILITY_CATALOG } from '../../../engine/abilities';
import { LiveGameController, createStandardComplianceRoster } from '../matchBridge';
import {
  executeAIOpponentTurn,
  getNextAIAction,
  MAX_AI_ACTIONS_PER_TURN
} from '../aiOpponent';

// ============================================================================
// TEST FIXTURES & HELPERS
// ============================================================================

function makeTestDeck(prefix: string): CardDefinition[] {
  const cards: CardDefinition[] = [];
  for (let i = 0; i < 15; i++) {
    cards.push({
      id: `${prefix}_unit_${i}_a`,
      name: `Technician ${i} A`,
      cardType: 'CHARACTER',
      baseCost: 2,
      influence: 1,
      efficiency: 2,
      stamina: 3,
      isFrontDeskGuard: false,
      isRush: false,
    });
    cards.push({
      id: `${prefix}_unit_${i}_b`,
      name: `Technician ${i} B`,
      cardType: 'CHARACTER',
      baseCost: 2,
      influence: 1,
      efficiency: 2,
      stamina: 3,
      isFrontDeskGuard: false,
      isRush: false,
    });
  }
  return cards;
}

function makeReadyMatch(): { controller: LiveGameController; state: GameState } {
  const standardDeck = createStandardComplianceRoster();
  const state = createInitialGameState({
    matchId: `test-4c1-${Date.now()}-${Math.random()}`,
    config: 'CONFIG_D',
    p1Deck: makeTestDeck('p1'),
    p2Deck: standardDeck,
  });

  if (!state.cardRegistry) {
    state.cardRegistry = {};
  }

  state.currentTurn = 2;
  state.activePlayerId = 'p2';
  state.currentPhase = 'OPERATIONAL_ACTION';
  state.players.p2.currentShift = 10;
  state.players.p1.currentShift = 10;

  const controller = new LiveGameController();
  controller['engineState'] = state;

  return { controller, state };
}

function registerTestCard(state: GameState, def: CardDefinition): void {
  if (!state.cardRegistry) state.cardRegistry = {};
  state.cardRegistry[def.id] = def;
}

// Sample card definitions for equipment, policies, and incidents
const GAFFER_TAPE_DEF: CardDefinition = {
  id: 'gaffer_tape',
  name: 'Industrial Gaffer Tape',
  cardType: 'EQUIPMENT',
  baseCost: 1,
  influence: 0,
  efficiency: 0,
  stamina: 0,
  equipmentBonus: {
    stamina: 2,
    efficiency: 1,
    grantedKeywords: ['Heavy Duty'],
  },
  abilities: [],
};

const STRICT_AUDIT_DEF: CardDefinition = {
  id: 'c_strict_audit',
  name: 'Strict Audit Checklist',
  cardType: 'POLICY',
  baseCost: 2,
  influence: 1,
  efficiency: 0,
  stamina: 0,
  abilities: [],
};

const STAND_FOREST_DEF: CardDefinition = {
  id: 'c_stand_forest',
  name: 'Forest of Century Stands',
  cardType: 'POLICY',
  baseCost: 1,
  influence: 0,
  efficiency: 0,
  stamina: 0,
  abilities: [],
};

const COFFEE_SPILL_DEF: CardDefinition = {
  id: 'coffee_spill',
  name: 'Dark Roast on the Soundcraft',
  cardType: 'INCIDENT',
  baseCost: 1,
  influence: 0,
  efficiency: 0,
  stamina: 0,
  abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_FADER_CORRODER']],
};

const HEAVY_CAM_DEF: CardDefinition = {
  id: 'broadcast_4k_rig',
  name: 'Broadcast 4K Camera Rig',
  cardType: 'CHARACTER',
  baseCost: 5,
  influence: 3,
  efficiency: 2,
  stamina: 6,
  isFrontDeskGuard: false,
  isRush: false,
};

describe('Stage 4C-1: AI Opponent Full Card Pool & Strategy Overhaul', () => {

  // ==========================================================================
  // 1. EQUIPMENT STRATEGY TESTS
  // ==========================================================================
  describe('1. Equipment Card Strategy', () => {
    test('1.1 AI deploys affordable equipment to a friendly character on the battlefield', () => {
      const { controller, state } = makeReadyMatch();
      const p2 = state.players.p2;

      registerTestCard(state, GAFFER_TAPE_DEF);

      // Deploy a friendly character on P2 battlefield
      const hostUnit = instantiateCard({
        id: 'p2_host_1',
        name: 'Sound Tech',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 1,
        efficiency: 2,
        stamina: 4,
      }, 'p2', 'BATTLEFIELD');
      p2.battlefield.push({
        slotId: 'slot_0',
        card: hostUnit,
        canAttack: false,
        enteredTurn: 1,
      });

      // Add Gaffer Tape to P2 hand
      const gafferCard = instantiateCard(GAFFER_TAPE_DEF, 'p2', 'HAND');
      p2.hand = [gafferCard];
      p2.currentShift = 5;

      const result = executeAIOpponentTurn(controller);

      assert.strictEqual(result.endedTurn, true, 'AI must complete turn');
      assert.strictEqual(p2.hand.length, 0, 'Equipment card must have been played from hand');
      assert.ok(hostUnit.attachments && hostUnit.attachments.length === 1, 'Host unit must have 1 attachment');
      assert.strictEqual(hostUnit.attachments[0].cardDefId, 'gaffer_tape', 'Attached card must be gaffer_tape');
      assert.ok(result.events.some(e => e.includes('equipped gaffer_tape')), 'Event log must record equipment action');
    });

    test('1.2 AI respects 2-gear attachment cap and targets a character with available capacity', () => {
      const { controller, state } = makeReadyMatch();
      const p2 = state.players.p2;
      registerTestCard(state, GAFFER_TAPE_DEF);

      // Host 1: already has 2 attachments (FULL)
      const hostFull = instantiateCard({
        id: 'p2_host_full',
        name: 'Loaded Tech',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 1,
        efficiency: 2,
        stamina: 8,
      }, 'p2', 'BATTLEFIELD');
      hostFull.attachments = [
        instantiateCard(GAFFER_TAPE_DEF, 'p2', 'BATTLEFIELD'),
        instantiateCard(GAFFER_TAPE_DEF, 'p2', 'BATTLEFIELD'),
      ];
      p2.battlefield.push({
        slotId: 'slot_0',
        card: hostFull,
        canAttack: false,
        enteredTurn: 1,
      });

      // Host 2: has 0 attachments (AVAILABLE)
      const hostAvailable = instantiateCard({
        id: 'p2_host_avail',
        name: 'Fresh Tech',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 1,
        efficiency: 2,
        stamina: 4,
      }, 'p2', 'BATTLEFIELD');
      p2.battlefield.push({
        slotId: 'slot_1',
        card: hostAvailable,
        canAttack: false,
        enteredTurn: 1,
      });

      const gafferCard = instantiateCard(GAFFER_TAPE_DEF, 'p2', 'HAND');
      p2.hand = [gafferCard];
      p2.currentShift = 5;

      const result = executeAIOpponentTurn(controller);

      assert.strictEqual(result.endedTurn, true);
      assert.strictEqual(hostFull.attachments!.length, 2, 'Host with 2 attachments must NOT receive another');
      assert.strictEqual(hostAvailable.attachments?.length, 1, 'Available host must receive the equipment');
      assert.strictEqual(hostAvailable.attachments![0].cardDefId, 'gaffer_tape');
    });

    test('1.3 AI prioritizes the highest-stamina friendly host for equipment deployment', () => {
      const { controller, state } = makeReadyMatch();
      const p2 = state.players.p2;
      registerTestCard(state, GAFFER_TAPE_DEF);

      // Host Low: stamina 2
      const hostLow = instantiateCard({
        id: 'p2_host_low',
        name: 'Fragile Tech',
        cardType: 'CHARACTER',
        baseCost: 1,
        influence: 1,
        efficiency: 1,
        stamina: 2,
      }, 'p2', 'BATTLEFIELD');
      p2.battlefield.push({ slotId: 'slot_0', card: hostLow, canAttack: false, enteredTurn: 1 });

      // Host High: stamina 6 (durable frontliner)
      const hostHigh = instantiateCard({
        id: 'p2_host_high',
        name: 'Tanky Tech',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 2,
        stamina: 6,
      }, 'p2', 'BATTLEFIELD');
      p2.battlefield.push({ slotId: 'slot_1', card: hostHigh, canAttack: false, enteredTurn: 1 });

      const gafferCard = instantiateCard(GAFFER_TAPE_DEF, 'p2', 'HAND');
      p2.hand = [gafferCard];
      p2.currentShift = 5;

      executeAIOpponentTurn(controller);

      assert.strictEqual(hostHigh.attachments?.length, 1, 'Highest-stamina host must be prioritized');
      assert.strictEqual(hostLow.attachments?.length || 0, 0, 'Lower-stamina host should not receive equipment when superior host is present');
    });

    test('1.4 AI does not deploy equipment if no friendly host is on the battlefield', () => {
      const { controller, state } = makeReadyMatch();
      const p2 = state.players.p2;
      registerTestCard(state, GAFFER_TAPE_DEF);

      // Battlefield is empty (no friendly characters)
      p2.battlefield = [];

      const gafferCard = instantiateCard(GAFFER_TAPE_DEF, 'p2', 'HAND');
      p2.hand = [gafferCard];
      p2.currentShift = 5;

      const result = executeAIOpponentTurn(controller);

      assert.strictEqual(result.endedTurn, true);
      assert.strictEqual(p2.hand.length, 1, 'Equipment card must remain in hand');
      assert.strictEqual(result.actionsExecuted, 0, 'Zero actions executed when no host is available');
      assert.ok(!result.events.some(e => e.includes('equipped')), 'No equipment events emitted');
    });

    test('1.5 AI peek action getNextAIAction returns PLAY_EQUIPMENT when affordable and valid host exists', () => {
      const { controller, state } = makeReadyMatch();
      const p2 = state.players.p2;
      registerTestCard(state, GAFFER_TAPE_DEF);

      // Occupy all 5 slots so no CHARACTER can be played
      for (let i = 0; i < 5; i++) {
        const u = instantiateCard({
          id: `p2_u_${i}`,
          name: `Unit ${i}`,
          cardType: 'CHARACTER',
          baseCost: 2,
          influence: 1,
          efficiency: 1,
          stamina: 3,
        }, 'p2', 'BATTLEFIELD');
        p2.battlefield.push({ slotId: `slot_${i}`, card: u, canAttack: false, enteredTurn: 1 });
      }

      const gafferCard = instantiateCard(GAFFER_TAPE_DEF, 'p2', 'HAND');
      p2.hand = [gafferCard];
      p2.currentShift = 5;

      const nextAction = getNextAIAction(controller);
      assert.strictEqual(nextAction.type, 'PLAY_EQUIPMENT', 'Next action must be PLAY_EQUIPMENT');
      if (nextAction.type === 'PLAY_EQUIPMENT') {
        assert.strictEqual(nextAction.cardDefId, 'gaffer_tape');
        assert.ok(nextAction.hostInstanceId.length > 0, 'Must have selected a host');
      }
    });
  });

  // ==========================================================================
  // 2. POLICY STRATEGY TESTS
  // ==========================================================================
  describe('2. Policy Card Strategy', () => {
    test('2.1 AI enacts an affordable policy when no active policy is in place', () => {
      const { controller, state } = makeReadyMatch();
      const p2 = state.players.p2;
      registerTestCard(state, STRICT_AUDIT_DEF);

      p2.activePolicy = null as any;
      const policyCard = instantiateCard(STRICT_AUDIT_DEF, 'p2', 'HAND');
      p2.hand = [policyCard];
      p2.currentShift = 6;

      const result = executeAIOpponentTurn(controller);

      assert.strictEqual(result.endedTurn, true);
      assert.ok(p2.activePolicy, 'Active policy must now be set');
      assert.strictEqual((p2.activePolicy as any)?.cardDefId, 'c_strict_audit', 'Active policy must be c_strict_audit');
      assert.strictEqual(p2.hand.length, 0, 'Policy card must be removed from hand');
      assert.ok(result.events.some(e => e.includes('enacted policy c_strict_audit')), 'Event log must confirm policy enactment');
    });

    test('2.2 AI replaces an inferior active policy with a higher-value policy', () => {
      const { controller, state } = makeReadyMatch();
      const p2 = state.players.p2;
      registerTestCard(state, STAND_FOREST_DEF);
      registerTestCard(state, STRICT_AUDIT_DEF);

      // P2 currently has low-value Century Stands policy active (score: 1)
      const currentPolicy = instantiateCard(STAND_FOREST_DEF, 'p2', 'HAND');
      p2.activePolicy = currentPolicy;

      // P2 has high-value Strict Audit in hand (score: 4)
      const auditCard = instantiateCard(STRICT_AUDIT_DEF, 'p2', 'HAND');
      p2.hand = [auditCard];
      p2.currentShift = 6;

      const result = executeAIOpponentTurn(controller);

      assert.strictEqual(result.endedTurn, true);
      assert.strictEqual((p2.activePolicy as any)?.cardDefId, 'c_strict_audit', 'High-value policy must replace inferior policy');
      assert.ok(p2.breakroom.some(c => c.cardDefId === 'c_stand_forest'), 'Old policy must be repealed to breakroom');
    });

    test('2.3 AI avoids replacing a superior active policy with an inferior policy', () => {
      const { controller, state } = makeReadyMatch();
      const p2 = state.players.p2;
      registerTestCard(state, STAND_FOREST_DEF);
      registerTestCard(state, STRICT_AUDIT_DEF);

      // P2 already has high-value Strict Audit active (score: 4)
      const currentPolicy = instantiateCard(STRICT_AUDIT_DEF, 'p2', 'HAND');
      p2.activePolicy = currentPolicy;

      // P2 has low-value Century Stands in hand (score: 1)
      const forestCard = instantiateCard(STAND_FOREST_DEF, 'p2', 'HAND');
      p2.hand = [forestCard];
      p2.currentShift = 6;

      const result = executeAIOpponentTurn(controller);

      assert.strictEqual(result.endedTurn, true);
      assert.strictEqual((p2.activePolicy as any)?.cardDefId, 'c_strict_audit', 'Superior policy must be retained');
      assert.strictEqual(p2.hand.length, 1, 'Inferior policy must remain in hand');
      assert.strictEqual(result.actionsExecuted, 0, 'No action should be taken for inferior policy');
    });

    test('2.4 Strict Audit Checklist enacted by AI immediately taxes Player 1 deployment in subsequent turns', () => {
      const { controller, state } = makeReadyMatch();
      const p2 = state.players.p2;
      registerTestCard(state, STRICT_AUDIT_DEF);

      p2.activePolicy = null as any;
      const policyCard = instantiateCard(STRICT_AUDIT_DEF, 'p2', 'HAND');
      p2.hand = [policyCard];
      p2.currentShift = 4;

      executeAIOpponentTurn(controller);

      // Verify that calculateDeployTax now returns 1 for Player 1
      const taxOnP1 = calculateDeployTax(state, 'p1');
      assert.strictEqual(taxOnP1, 1, 'Opponent deployment tax must be exactly 1 Shift when Strict Audit is active');
    });
  });

  // ==========================================================================
  // 3. INCIDENT STRATEGY TESTS
  // ==========================================================================
  describe('3. Incident Card Strategy', () => {
    test('3.1 AI plays an Incident card against a valid enemy target and resolves ability target', () => {
      const { controller, state } = makeReadyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;
      registerTestCard(state, COFFEE_SPILL_DEF);

      // P1 has a character on the battlefield
      const enemyUnit = instantiateCard({
        id: 'p1_guard_unit',
        name: 'Desk Guard',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 2,
        stamina: 4,
        isFrontDeskGuard: true,
      }, 'p1', 'BATTLEFIELD');
      p1.battlefield.push({
        slotId: 'slot_0',
        card: enemyUnit,
        canAttack: true,
        enteredTurn: 1,
      });

      // P2 has Dark Roast in hand
      const incidentCard = instantiateCard(COFFEE_SPILL_DEF, 'p2', 'HAND');
      p2.hand = [incidentCard];
      p2.currentShift = 5;

      const result = executeAIOpponentTurn(controller);

      assert.strictEqual(result.endedTurn, true);
      assert.strictEqual(p2.hand.length, 0, 'Incident must be played from hand');
      assert.strictEqual(enemyUnit.isSilenced, true, 'Target unit must be silenced by Dark Roast (Fader Corroder)');
      assert.strictEqual(enemyUnit.isFrontDeskGuard, false, 'Guard keyword must be stripped by silence');
      assert.strictEqual(p1.battlefield[0].canAttack, false, 'Target unit must be exhausted');
      assert.ok(p2.breakroom.some(c => c.cardDefId === 'coffee_spill'), 'Incident must move to breakroom');
    });

    test('3.2 AI skips playing a targeted Incident when no enemy targets exist', () => {
      const { controller, state } = makeReadyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;
      registerTestCard(state, COFFEE_SPILL_DEF);

      // P1 battlefield is empty
      p1.battlefield = [];

      const incidentCard = instantiateCard(COFFEE_SPILL_DEF, 'p2', 'HAND');
      p2.hand = [incidentCard];
      p2.currentShift = 5;

      const result = executeAIOpponentTurn(controller);

      assert.strictEqual(result.endedTurn, true);
      assert.strictEqual(p2.hand.length, 1, 'Incident must NOT be played without valid targets');
      assert.strictEqual(result.actionsExecuted, 0, 'No actions should be taken');
      assert.ok(!result.events.some(e => e.includes('played incident')), 'No incident played event');
    });

    test('3.3 AI prioritizes the highest-stamina enemy unit when targeting an Incident', () => {
      const { controller, state } = makeReadyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;
      registerTestCard(state, COFFEE_SPILL_DEF);

      // P1 Unit 1: stamina 2
      const weakUnit = instantiateCard({
        id: 'p1_weak',
        name: 'Weak Unit',
        cardType: 'CHARACTER',
        baseCost: 1,
        influence: 1,
        efficiency: 1,
        stamina: 2,
      }, 'p1', 'BATTLEFIELD');
      p1.battlefield.push({ slotId: 'slot_0', card: weakUnit, canAttack: true, enteredTurn: 1 });

      // P1 Unit 2: stamina 6 (high-threat enemy)
      const strongUnit = instantiateCard({
        id: 'p1_strong',
        name: 'Strong Unit',
        cardType: 'CHARACTER',
        baseCost: 4,
        influence: 2,
        efficiency: 3,
        stamina: 6,
      }, 'p1', 'BATTLEFIELD');
      p1.battlefield.push({ slotId: 'slot_1', card: strongUnit, canAttack: true, enteredTurn: 1 });

      const incidentCard = instantiateCard(COFFEE_SPILL_DEF, 'p2', 'HAND');
      p2.hand = [incidentCard];
      p2.currentShift = 5;

      executeAIOpponentTurn(controller);

      assert.strictEqual(strongUnit.isSilenced, true, 'Stronger enemy unit must be targeted for silence');
      assert.strictEqual(weakUnit.isSilenced, false, 'Weaker enemy unit should not have been targeted');
    });

    test('3.4 getNextAIAction returns PLAY_INCIDENT when enemy targets exist and incident is affordable', () => {
      const { controller, state } = makeReadyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;
      registerTestCard(state, COFFEE_SPILL_DEF);

      // Fill P2 battlefield so no characters can deploy
      for (let i = 0; i < 5; i++) {
        const u = instantiateCard({
          id: `p2_unit_${i}`,
          name: `Unit ${i}`,
          cardType: 'CHARACTER',
          baseCost: 2,
          influence: 1,
          efficiency: 1,
          stamina: 3,
        }, 'p2', 'BATTLEFIELD');
        p2.battlefield.push({ slotId: `slot_${i}`, card: u, canAttack: false, enteredTurn: 1 });
      }

      // P1 has 1 unit
      const enemy = instantiateCard({
        id: 'p1_enemy',
        name: 'Enemy Unit',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 1,
        efficiency: 1,
        stamina: 3,
      }, 'p1', 'BATTLEFIELD');
      p1.battlefield.push({ slotId: 'slot_0', card: enemy, canAttack: false, enteredTurn: 1 });

      const incidentCard = instantiateCard(COFFEE_SPILL_DEF, 'p2', 'HAND');
      p2.hand = [incidentCard];
      p2.currentShift = 5;

      const nextAction = getNextAIAction(controller);
      assert.strictEqual(nextAction.type, 'PLAY_INCIDENT');
    });
  });

  // ==========================================================================
  // 4. BOOKING QUEUE STRATEGY TESTS
  // ==========================================================================
  describe('4. Booking Queue Strategy', () => {
    test('4.1 AI queues a high-cost card when it cannot afford immediate deployment but can afford queue escrow', () => {
      const { controller, state } = makeReadyMatch();
      const p2 = state.players.p2;
      registerTestCard(state, HEAVY_CAM_DEF);

      // Broadcast camera base cost = 5
      // 1-turn queue cost: calculateQueueCost(5, 1) = 4
      // Give P2 exactly 4 Shift: cannot deploy directly (needs 5), but CAN queue for 4
      p2.currentShift = 4;
      p2.battlefield = []; // Open slots

      const cameraCard = instantiateCard(HEAVY_CAM_DEF, 'p2', 'HAND');
      p2.hand = [cameraCard];

      const result = executeAIOpponentTurn(controller);

      assert.strictEqual(result.endedTurn, true);
      assert.strictEqual(p2.queue.length, 1, 'Card must be submitted to Booking Queue');
      assert.strictEqual(p2.queue[0].cardId, 'broadcast_4k_rig');
      assert.strictEqual(p2.queue[0].remainingTurns, 1, 'Queue duration must be 1 turn');
      assert.strictEqual(p2.hand.length, 0, 'Card must be removed from hand into queue');
      assert.ok(result.events.some(e => e.includes('submitted broadcast_4k_rig to Booking Queue')), 'Queue event recorded');
    });

    test('4.2 AI respects 3-ticket Booking Queue capacity limit and does not queue a 4th ticket', () => {
      const { controller, state } = makeReadyMatch();
      const p2 = state.players.p2;
      registerTestCard(state, HEAVY_CAM_DEF);

      // Pre-fill queue with 3 tickets (MAXIMUM CAPACITY)
      for (let i = 0; i < 3; i++) {
        const ticket: QueuedTicket = {
          id: `ticket_${i}`,
          cardId: HEAVY_CAM_DEF.id,
          cardName: HEAVY_CAM_DEF.name,
          baseCost: HEAVY_CAM_DEF.baseCost,
          effectiveCost: 4,
          queueDuration: 1,
          remainingTurns: 1,
          queuedTurn: 1,
          fifoIndex: i,
          influence: 1,
          ownerId: 'p2',
        };
        p2.queue.push(ticket);
      }

      p2.currentShift = 4;
      const cameraCard = instantiateCard(HEAVY_CAM_DEF, 'p2', 'HAND');
      p2.hand = [cameraCard];

      const result = executeAIOpponentTurn(controller);

      assert.strictEqual(result.endedTurn, true);
      assert.strictEqual(p2.queue.length, 3, 'Queue capacity must remain at 3; cannot add 4th ticket');
      assert.strictEqual(p2.hand.length, 1, 'Card must remain in hand');
      assert.strictEqual(result.actionsExecuted, 0, 'No action should be executed');
    });

    test('4.3 AI prefers immediate deployment over queuing when a card is immediately affordable', () => {
      const { controller, state } = makeReadyMatch();
      const p2 = state.players.p2;
      registerTestCard(state, HEAVY_CAM_DEF);

      // P2 has 8 Shift: can easily afford 5 Shift direct deployment
      p2.currentShift = 8;
      p2.battlefield = []; // Open slots

      const cameraCard = instantiateCard(HEAVY_CAM_DEF, 'p2', 'HAND');
      p2.hand = [cameraCard];

      const result = executeAIOpponentTurn(controller);

      assert.strictEqual(result.endedTurn, true);
      assert.strictEqual(p2.battlefield.length, 1, 'Card must be deployed immediately to battlefield');
      assert.strictEqual(p2.battlefield[0].card.cardDefId, 'broadcast_4k_rig');
      assert.strictEqual(p2.queue.length, 0, 'Queue must remain empty when immediate deploy is possible');
      assert.ok(result.events.some(e => e.includes('played character broadcast_4k_rig')), 'Direct play event logged');
    });

    test('4.4 queueCard method on LiveGameController returns false in demo mode or when action is invalid', () => {
      const controller = new LiveGameController();
      // Without live engine state (demo mode), queueCard should safely return false
      const result = controller.queueCard('dummy-card-id', 1);
      assert.strictEqual(result, false, 'queueCard must return false when no live match is active');
    });
  });

  // ==========================================================================
  // 5. SAFETY & REGRESSION TESTS
  // ==========================================================================
  describe('5. Safety, Budget & Regression Invariants', () => {
    test('5.1 AI character deployment works normally (deploys highest efficiency character first)', () => {
      const { controller, state } = makeReadyMatch();
      const p2 = state.players.p2;

      const charLowEff = instantiateCard({
        id: 'char_low_eff',
        name: 'Low Eff Unit',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 1,
        efficiency: 1,
        stamina: 3,
      }, 'p2', 'HAND');

      const charHighEff = instantiateCard({
        id: 'char_high_eff',
        name: 'High Eff Unit',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 1,
        efficiency: 4,
        stamina: 3,
      }, 'p2', 'HAND');

      p2.hand = [charLowEff, charHighEff];
      p2.currentShift = 2; // Can only afford ONE

      executeAIOpponentTurn(controller);

      assert.strictEqual(p2.battlefield.length, 1, 'Exactly one character deployed');
      assert.strictEqual(p2.battlefield[0].card.cardDefId, 'char_high_eff', 'Highest efficiency character must be chosen');
    });

    test('5.2 Bounded action loop strictly enforces MAX_AI_ACTIONS_PER_TURN budget limit', () => {
      const { controller, state } = makeReadyMatch();
      const p2 = state.players.p2;

      // Give P2 unlimited shift and 30 cheap cards
      p2.currentShift = 100;
      p2.hand = [];
      for (let i = 0; i < 20; i++) {
        p2.hand.push(instantiateCard({
          id: `cheap_unit_${i}`,
          name: `Cheap Unit ${i}`,
          cardType: 'CHARACTER',
          baseCost: 0,
          influence: 1,
          efficiency: 1,
          stamina: 2,
        }, 'p2', 'HAND'));
      }

      const result = executeAIOpponentTurn(controller);

      assert.ok(result.actionsExecuted <= MAX_AI_ACTIONS_PER_TURN, `Actions executed (${result.actionsExecuted}) must not exceed MAX_AI_ACTIONS_PER_TURN (${MAX_AI_ACTIONS_PER_TURN})`);
      assert.strictEqual(result.endedTurn, true, 'AI must conclude turn cleanly');
    });

    test('5.3 AI terminates turn cleanly when no valid actions can be taken (no infinite loop)', () => {
      const { controller, state } = makeReadyMatch();
      const p2 = state.players.p2;

      // P2 has 0 shift, empty hand, empty battlefield
      p2.currentShift = 0;
      p2.hand = [];
      p2.battlefield = [];

      const result = executeAIOpponentTurn(controller);

      assert.strictEqual(result.actionsExecuted, 0, 'Zero actions should be executed');
      assert.strictEqual(result.endedTurn, true, 'Turn must end cleanly');
      assert.strictEqual(state.activePlayerId, 'p1', 'Active player must now be Player 1');
    });

    test('5.4 AI prioritizes attacking enemy Front Desk Guards before attacking unprotected units or Morale', () => {
      const { controller, state } = makeReadyMatch();
      const p1 = state.players.p1;
      const p2 = state.players.p2;

      // P1 has:
      // Slot 0: Regular unit (stamina: 2)
      // Slot 1: Front Desk Guard (stamina: 4)
      const regularUnit = instantiateCard({
        id: 'p1_regular',
        name: 'Regular Tech',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 1,
        efficiency: 1,
        stamina: 2,
        isFrontDeskGuard: false,
      }, 'p1', 'BATTLEFIELD');
      p1.battlefield.push({ slotId: 'slot_0', card: regularUnit, canAttack: false, enteredTurn: 1 });

      const guardUnit = instantiateCard({
        id: 'p1_guard',
        name: 'Front Desk Guard',
        cardType: 'CHARACTER',
        baseCost: 3,
        influence: 1,
        efficiency: 2,
        stamina: 4,
        isFrontDeskGuard: true,
      }, 'p1', 'BATTLEFIELD');
      p1.battlefield.push({ slotId: 'slot_1', card: guardUnit, canAttack: false, enteredTurn: 1 });

      // P2 has a ready attacker
      const p2Attacker = instantiateCard({
        id: 'p2_attacker',
        name: 'P2 Attacker',
        cardType: 'CHARACTER',
        baseCost: 2,
        influence: 1,
        efficiency: 2,
        stamina: 5,
      }, 'p2', 'BATTLEFIELD');
      p2.battlefield.push({ slotId: 'slot_0', card: p2Attacker, canAttack: true, enteredTurn: 1 });

      p2.hand = []; // No cards to deploy
      p2.currentShift = 0;

      const action = getNextAIAction(controller);
      assert.strictEqual(action.type, 'ATTACK');
      if (action.type === 'ATTACK') {
        assert.strictEqual(action.targetSlot, 1, 'AI must attack Guard unit in slot 1 first');
        assert.strictEqual(action.isGuardTarget, true, 'Attack must be flagged as Guard target');
      }

      executeAIOpponentTurn(controller);
      assert.ok(guardUnit.stamina < 4, 'Guard unit must have taken damage');
      assert.strictEqual(regularUnit.stamina, 2, 'Unprotected regular unit must NOT take damage when Guard is present');
    });

    test('5.5 getNextAIAction returns ADVANCE_START if current phase is SHIFT_START', () => {
      const { controller, state } = makeReadyMatch();
      state.currentPhase = 'SHIFT_START';

      const action = getNextAIAction(controller);
      assert.strictEqual(action.type, 'ADVANCE_START', 'Must advance phase from SHIFT_START');
    });
  });

  // ==========================================================================
  // 6. EXTENDED SIMULATION (50+ AI DECISION CYCLES)
  // ==========================================================================
  describe('6. Extended Deterministic Simulation (50+ Decision Cycles)', () => {
    test('6.1 50+ diverse AI turn cycles execute with 100% completion rate, zero crashes, and strict bounds', () => {
      let totalCyclesCompleted = 0;
      let totalActionsExecuted = 0;
      let equipmentPlays = 0;
      let policyPlays = 0;
      let incidentPlays = 0;
      let characterPlays = 0;
      let queuePlays = 0;
      let attackPlays = 0;

      // Run 60 simulated turns with varied procedural initial conditions
      for (let seed = 1; seed <= 60; seed++) {
        const { controller, state } = makeReadyMatch();
        const p1 = state.players.p1;
        const p2 = state.players.p2;

        // Register card definitions
        registerTestCard(state, GAFFER_TAPE_DEF);
        registerTestCard(state, STRICT_AUDIT_DEF);
        registerTestCard(state, COFFEE_SPILL_DEF);
        registerTestCard(state, HEAVY_CAM_DEF);

        // Deterministic pseudo-random values based on seed
        const shiftAmount = (seed % 7) + 2; // 2 to 8 Shift
        p2.currentShift = shiftAmount;

        // Procedural friendly board
        const friendlyMinionCount = seed % 4; // 0 to 3 friendly minions
        p2.battlefield = [];
        for (let f = 0; f < friendlyMinionCount; f++) {
          const u = instantiateCard({
            id: `p2_sim_unit_${seed}_${f}`,
            name: `Unit ${f}`,
            cardType: 'CHARACTER',
            baseCost: 2,
            influence: 1,
            efficiency: (seed % 3) + 1,
            stamina: (f * 2) + 2,
          }, 'p2', 'BATTLEFIELD');
          p2.battlefield.push({
            slotId: `slot_${f}`,
            card: u,
            canAttack: (seed + f) % 2 === 0,
            enteredTurn: 1,
          });
        }

        // Procedural enemy board
        const enemyMinionCount = (seed + 1) % 4; // 0 to 3 enemy minions
        p1.battlefield = [];
        for (let e = 0; e < enemyMinionCount; e++) {
          const u = instantiateCard({
            id: `p1_sim_unit_${seed}_${e}`,
            name: `Enemy ${e}`,
            cardType: 'CHARACTER',
            baseCost: 2,
            influence: 1,
            efficiency: 2,
            stamina: 3,
            isFrontDeskGuard: e === 0 && seed % 2 === 0,
          }, 'p1', 'BATTLEFIELD');
          p1.battlefield.push({
            slotId: `slot_${e}`,
            card: u,
            canAttack: false,
            enteredTurn: 1,
          });
        }

        // Procedural hand with mixed card types
        p2.hand = [];
        // Character card
        p2.hand.push(instantiateCard({
          id: `p2_c_${seed}`,
          name: 'Tech',
          cardType: 'CHARACTER',
          baseCost: 2,
          influence: 1,
          efficiency: 3,
          stamina: 3,
        }, 'p2', 'HAND'));

        // Equipment card
        if (seed % 2 === 0) {
          p2.hand.push(instantiateCard(GAFFER_TAPE_DEF, 'p2', 'HAND'));
        }
        // Policy card
        if (seed % 3 === 0) {
          p2.hand.push(instantiateCard(STRICT_AUDIT_DEF, 'p2', 'HAND'));
        }
        // Incident card
        if (seed % 4 === 0) {
          p2.hand.push(instantiateCard(COFFEE_SPILL_DEF, 'p2', 'HAND'));
        }
        // High-cost queue candidate (baseCost 5)
        if (seed % 3 === 1) {
          p2.hand.push(instantiateCard(HEAVY_CAM_DEF, 'p2', 'HAND'));
        }

        // Execute AI turn
        const result = executeAIOpponentTurn(controller);

        assert.strictEqual(result.endedTurn, true, `Cycle ${seed}: AI must conclude turn cleanly`);
        assert.ok(result.actionsExecuted <= MAX_AI_ACTIONS_PER_TURN, `Cycle ${seed}: Must respect action budget`);

        totalCyclesCompleted++;
        totalActionsExecuted += result.actionsExecuted;

        // Track action diversity across events
        for (const evt of result.events) {
          if (evt.includes('played character')) characterPlays++;
          if (evt.includes('equipped')) equipmentPlays++;
          if (evt.includes('enacted policy')) policyPlays++;
          if (evt.includes('played incident')) incidentPlays++;
          if (evt.includes('Booking Queue')) queuePlays++;
          if (evt.includes('attacked')) attackPlays++;
        }
      }

      assert.strictEqual(totalCyclesCompleted, 60, 'All 60 simulated cycles must complete');
      assert.ok(totalActionsExecuted > 0, 'Actions must have been taken across simulation');
      assert.ok(characterPlays > 0, 'Character plays must be represented in simulation');
      assert.ok(equipmentPlays > 0, 'Equipment plays must be represented in simulation');
      assert.ok(policyPlays > 0, 'Policy plays must be represented in simulation');
      assert.ok(incidentPlays > 0, 'Incident plays must be represented in simulation');
      assert.ok(queuePlays > 0, 'Queue submissions must be represented in simulation');
      assert.ok(attackPlays > 0, 'Attacks must be represented in simulation');
    });
  });
});
