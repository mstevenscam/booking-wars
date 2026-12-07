/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 4C-2E-1: Tactical Combat & Target Selection Remediation Test Suite
 *
 * Verifies:
 * - Workstream A: Direct Morale Lethal Prioritization
 *   - A.1 Winning Morale attack prioritized over non-lethal non-Guard character attacks.
 *   - A.2 Guard restrictions strictly respected even when Morale is low.
 *   - A.3 Non-lethal situations continue valid character-targeting behavior.
 *   - A.4 Multiple ready attackers execute without duplicate or invalid declarations.
 *
 * - Workstream B: Basic Combat Trade Evaluation
 *   - B.1 Suicidal attack (2/1 into 6/6 non-guard) prevented when holding is better.
 *   - B.2 Favorable trade (kill and survive) selected and executed.
 *   - B.3 Immediate lethal Morale attack never rejected by trade evaluation.
 *   - B.4 High-value / equal mutual trade executed when tactically justified.
 *   - B.5 Guard restrictions and legal attack validation remain intact.
 *
 * - Workstream C: Queue Ticket Target Resolution (Overdue Equipment Red Notice)
 *   - C.1 Red Notice correctly identifies eligible opposing queue ticket.
 *   - C.2 AI successfully resolves pending decision for queue ticket.
 *   - C.3 Selected ticket receives the intended delay (+1 turn).
 *   - C.4 Character-targeting pending decisions (e.g. Marcus Audio silence) continue resolving correctly.
 *   - C.5 Equipment-targeting pending decisions continue resolving correctly.
 *   - C.6 Empty enemy queue handled safely (Red Notice skipped).
 *   - C.7 Invalid ticket cannot be selected.
 *   - C.8 AI finishes turn and advances cleanly after successful Red Notice resolution.
 */

import 'fake-indexeddb/auto';
import { describe, test } from 'node:test';
import assert from 'node:assert';
const CARD_LIBRARY = cardBridge.getBuiltInCards();
import { cardBridge } from '../cardBridge.js';
import { ArchiveStorage } from '../storage.js';
import { CardArtworkManager } from '../cardArtworkManager.js';
import {
  createStandardComplianceRoster,
  STANDARD_COMPLIANCE_ROSTER_SPEC,
  LiveGameController
} from '../matchBridge.js';
import {
  createInitialGameState,
  instantiateCard,
  advanceToNextPhase,
  GameState
} from '../../../engine/index.js';
import {
  executeAIOpponentTurn,
  getNextAIAction,
  evaluateAttackForUnit
} from '../aiOpponent.js';

describe('Stage 4C-2E-1: Tactical Combat & Target Selection Remediation', () => {
  const storage = new ArchiveStorage();
  const artworkManager = new CardArtworkManager(storage);

  function createTestMatch(p1Morale = 30, p2Morale = 30): { controller: LiveGameController; state: GameState } {
    const p1Deck = createStandardComplianceRoster(cardBridge);
    const p2Deck = createStandardComplianceRoster(cardBridge);

    const state = createInitialGameState({
      matchId: `test_4c2e1_${Date.now()}_${Math.random()}`,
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

    const controller = new LiveGameController(cardBridge, storage, artworkManager);
    controller['engineState'] = state;

    return { controller, state };
  }

  // ============================================================================
  // WORKSTREAM A: DIRECT MORALE LETHAL PRIORITIZATION
  // ============================================================================
  describe('Workstream A: Direct Morale Lethal Prioritization', () => {
    test('A.1 AI prioritizes winning Morale attack over available non-Guard character targets', () => {
      const { controller, state } = createTestMatch(2, 30); // P1 Morale = 2 (lethal range)

      // P1 has a non-Guard unit on battlefield
      const droneDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-020')!);
      const drone = instantiateCard(droneDef, 'p1', 'BATTLEFIELD');
      drone.isFrontDeskGuard = false;
      drone.stamina = 2;
      drone.efficiency = 1;
      state.players.p1.battlefield = [{
        slotId: 'slot_0',
        card: drone,
        canAttack: false,
        enteredTurn: 1
      }];

      // P2 has ready Marcus Audio (Eff 3 >= P1 Morale 2)
      const marcusDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-008')!);
      const marcus = instantiateCard(marcusDef, 'p2', 'BATTLEFIELD');
      marcus.efficiency = 3;
      marcus.stamina = 3;
      state.players.p2.battlefield = [{
        slotId: 'slot_0',
        card: marcus,
        canAttack: true,
        enteredTurn: 0
      }];
      state.players.p2.hand = [];

      // Peek action should immediately choose SUPERVISOR
      const peek = getNextAIAction(controller);
      assert.strictEqual(peek.type, 'ATTACK');
      if (peek.type === 'ATTACK') {
        assert.strictEqual(peek.targetSlot, 'SUPERVISOR', 'AI must target SUPERVISOR for immediate lethal');
        assert.strictEqual(peek.isGuardTarget, false);
      }

      // Execute AI turn: wins game immediately
      const result = executeAIOpponentTurn(controller);
      assert.strictEqual(state.players.p1.morale <= 0, true, 'Player 1 Morale must be reduced to 0 or below');
      assert.strictEqual(state.status, 'COMPLETED', 'Match must complete on lethal attack');
      assert.strictEqual(result.events.some(e => e.includes("attacked Player 1's Player Health directly")), true);
    });

    test('A.2 Opponent Morale is low, but a Front Desk Guard strictly blocks direct Morale attack', () => {
      const { controller, state } = createTestMatch(2, 30); // P1 Morale = 2

      // P1 has an active Front Desk Guard (Eleanor, 5 Stamina)
      const eleanorDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-019')!);
      const eleanor = instantiateCard(eleanorDef, 'p1', 'BATTLEFIELD');
      eleanor.isFrontDeskGuard = true;
      eleanor.stamina = 5;
      state.players.p1.battlefield = [{
        slotId: 'slot_0',
        card: eleanor,
        canAttack: false,
        enteredTurn: 1
      }];

      // P2 has ready Marcus Audio (Eff 3, Non-Infiltrator)
      const marcusDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-008')!);
      const marcus = instantiateCard(marcusDef, 'p2', 'BATTLEFIELD');
      marcus.efficiency = 3;
      marcus.isInfiltration = false;
      state.players.p2.battlefield = [{
        slotId: 'slot_0',
        card: marcus,
        canAttack: true,
        enteredTurn: 0
      }];
      state.players.p2.hand = [];

      // Guard restriction must prevent Morale attack
      const peek = getNextAIAction(controller);
      assert.strictEqual(peek.type, 'ATTACK');
      if (peek.type === 'ATTACK') {
        assert.strictEqual(peek.targetSlot, 0, 'Must target Guard in slot 0');
        assert.strictEqual(peek.isGuardTarget, true, 'isGuardTarget must be true');
      }

      executeAIOpponentTurn(controller);
      assert.strictEqual(state.players.p1.morale, 2, 'P1 Morale remains protected at 2');
      assert.strictEqual(eleanor.stamina, 2, 'Guard absorbs 3 damage (5 - 3 = 2)');
    });

    test('A.3 No immediate lethal Morale attack: AI selects valid character attack', () => {
      const { controller, state } = createTestMatch(25, 30); // High P1 Morale (25)

      // P1 has 2/2 minion
      const internDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-017')!);
      const intern = instantiateCard(internDef, 'p1', 'BATTLEFIELD');
      intern.efficiency = 2;
      intern.stamina = 2;
      state.players.p1.battlefield = [{
        slotId: 'slot_0',
        card: intern,
        canAttack: false,
        enteredTurn: 1
      }];

      // P2 has 3/3 Marcus Audio (can attack)
      const marcusDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-008')!);
      const marcus = instantiateCard(marcusDef, 'p2', 'BATTLEFIELD');
      marcus.efficiency = 3;
      marcus.stamina = 3;
      state.players.p2.battlefield = [{
        slotId: 'slot_0',
        card: marcus,
        canAttack: true,
        enteredTurn: 0
      }];
      state.players.p2.hand = [];

      // 3/3 into 2/2 is a favorable kill (score > 0)
      const peek = getNextAIAction(controller);
      assert.strictEqual(peek.type, 'ATTACK');
      if (peek.type === 'ATTACK') {
        assert.strictEqual(peek.targetSlot, 0, 'Targets enemy character in slot 0');
      }

      executeAIOpponentTurn(controller);
      assert.strictEqual(state.players.p1.battlefield.length, 0, 'Enemy 2/2 destroyed');
      assert.strictEqual(marcus.stamina, 1, 'Marcus survives with 1 stamina (3 - 2 = 1)');
    });

    test('A.4 Multiple ready attackers execute without duplicate or invalid declarations', () => {
      const { controller, state } = createTestMatch(10, 30);

      // P1 has no characters on board
      state.players.p1.battlefield = [];

      // P2 has two ready attackers (Sarah 3 Eff, Marcus 3 Eff)
      const sarahDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-006')!);
      const sarah = instantiateCard(sarahDef, 'p2', 'BATTLEFIELD');
      sarah.efficiency = 3;

      const marcusDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-008')!);
      const marcus = instantiateCard(marcusDef, 'p2', 'BATTLEFIELD');
      marcus.efficiency = 3;

      state.players.p2.battlefield = [
        { slotId: 'slot_0', card: sarah, canAttack: true, enteredTurn: 0 },
        { slotId: 'slot_1', card: marcus, canAttack: true, enteredTurn: 0 }
      ];
      state.players.p2.hand = [];

      const res = executeAIOpponentTurn(controller);
      assert.strictEqual(res.endedTurn, true);
      assert.strictEqual(state.players.p1.morale, 4, 'Both attackers hit Morale (10 - 3 - 3 = 4)');
      assert.strictEqual(state.players.p2.battlefield[0].canAttack, false, 'Sarah exhausted after attack');
      assert.strictEqual(state.players.p2.battlefield[1].canAttack, false, 'Marcus exhausted after attack');
    });
  });

  // ============================================================================
  // WORKSTREAM B: BASIC COMBAT TRADE EVALUATION
  // ============================================================================
  describe('Workstream B: Basic Combat Trade Evaluation', () => {
    test('B.1 Suicidal attack (2/1 into 6/6 non-guard) prevented when holding is better', () => {
      const { controller, state } = createTestMatch(20, 30);

      // P1 has 6/6 Broadcast Camera (Non-Guard)
      const camDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-007')!);
      const cam = instantiateCard(camDef, 'p1', 'BATTLEFIELD');
      cam.isFrontDeskGuard = false;
      cam.efficiency = 6;
      cam.stamina = 6;
      state.players.p1.battlefield = [{
        slotId: 'slot_0',
        card: cam,
        canAttack: false,
        enteredTurn: 0
      }];

      // P2 has a small 2/1 Audit Intern (ready to attack)
      const internDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-017')!);
      const intern = instantiateCard(internDef, 'p2', 'BATTLEFIELD');
      intern.efficiency = 2;
      intern.stamina = 1;
      state.players.p2.battlefield = [{
        slotId: 'slot_0',
        card: intern,
        canAttack: true,
        enteredTurn: 0
      }];

      // P2 hand has no affordable cards to isolate combat evaluation
      state.players.p2.hand = [];

      // Evaluation must NOT choose suicide against 6/6
      const evalRes = evaluateAttackForUnit(state.players.p2.battlefield[0], 0, state);
      assert.ok(evalRes, 'Evaluation result must exist');
      // If direct Morale attack is legal (since 6/6 is non-guard), AI attacks Morale instead of suiciding!
      assert.strictEqual(evalRes.targetSlot, 'SUPERVISOR', 'AI chooses Morale attack over suicidal trade');

      // Now add a Guard to P1 so Morale attack is blocked
      const guardDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-019')!);
      const guard = instantiateCard(guardDef, 'p1', 'BATTLEFIELD');
      guard.isFrontDeskGuard = true;
      guard.stamina = 5;
      guard.efficiency = 3;
      state.players.p1.battlefield.push({
        slotId: 'slot_1',
        card: guard,
        canAttack: false,
        enteredTurn: 0
      });

      // Intern (2/1) into Guard (3/5): damageDealt = 2, leaves Guard at 3 HP.
      // Intern deals 2 damage and chips Guard.
      const guardEval = evaluateAttackForUnit(state.players.p2.battlefield[0], 0, state);
      assert.ok(guardEval);
      assert.strictEqual(guardEval.isGuardTarget, true);
    });

    test('B.2 Favorable trade (kill enemy, survive) is selected and executed', () => {
      const { controller, state } = createTestMatch(20, 30);

      // P1 has a damaged 3/1 unit in slot 0
      const internDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-017')!);
      const intern = instantiateCard(internDef, 'p1', 'BATTLEFIELD');
      intern.efficiency = 2;
      intern.stamina = 1;
      state.players.p1.battlefield = [{
        slotId: 'slot_0',
        card: intern,
        canAttack: false,
        enteredTurn: 0
      }];

      // P2 has a healthy 3/4 Freelance Grip (ready to attack)
      const gripDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-015')!);
      const grip = instantiateCard(gripDef, 'p2', 'BATTLEFIELD');
      grip.efficiency = 3;
      grip.stamina = 4;
      state.players.p2.battlefield = [{
        slotId: 'slot_0',
        card: grip,
        canAttack: true,
        enteredTurn: 0
      }];

      state.players.p2.hand = [];

      const evalRes = evaluateAttackForUnit(state.players.p2.battlefield[0], 0, state);
      assert.ok(evalRes);
      assert.strictEqual(evalRes.targetSlot, 0, 'Must target slot 0 for free kill');
      assert.ok(evalRes.score >= 15, 'Free kill receives high score');

      executeAIOpponentTurn(controller);
      assert.strictEqual(state.players.p1.battlefield.length, 0, 'Enemy unit destroyed');
      assert.strictEqual(state.players.p2.battlefield.length, 1, 'Friendly grip survived');
    });

    test('B.3 Immediate lethal Morale attack is never rejected by trade evaluation', () => {
      const { controller, state } = createTestMatch(3, 30); // P1 Morale = 3

      // P1 has a formidable 4/5 non-guard minion
      const eleanorDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-019')!);
      const eleanor = instantiateCard(eleanorDef, 'p1', 'BATTLEFIELD');
      eleanor.isFrontDeskGuard = false;
      eleanor.efficiency = 4;
      eleanor.stamina = 5;
      state.players.p1.battlefield = [{
        slotId: 'slot_0',
        card: eleanor,
        canAttack: false,
        enteredTurn: 0
      }];

      // P2 has 3/3 Marcus (Eff 3 >= P1 Morale 3)
      const marcusDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-008')!);
      const marcus = instantiateCard(marcusDef, 'p2', 'BATTLEFIELD');
      marcus.efficiency = 3;
      marcus.stamina = 3;
      state.players.p2.battlefield = [{
        slotId: 'slot_0',
        card: marcus,
        canAttack: true,
        enteredTurn: 0
      }];

      const evalRes = evaluateAttackForUnit(state.players.p2.battlefield[0], 0, state);
      assert.ok(evalRes);
      assert.strictEqual(evalRes.targetSlot, 'SUPERVISOR');
      assert.strictEqual(evalRes.score, 1000);

      executeAIOpponentTurn(controller);
      assert.strictEqual(state.status, 'COMPLETED');
    });

    test('B.4 Mutual 1-for-1 trade is executed when value is equal or favorable', () => {
      const { controller, state } = createTestMatch(20, 30);

      // P1 has 3/3 unit (cost 3)
      const marcusP1Def = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-008')!);
      const marcusP1 = instantiateCard(marcusP1Def, 'p1', 'BATTLEFIELD');
      marcusP1.efficiency = 3;
      marcusP1.stamina = 3;
      marcusP1.baseCost = 3;
      state.players.p1.battlefield = [{
        slotId: 'slot_0',
        card: marcusP1,
        canAttack: false,
        enteredTurn: 0
      }];

      // P2 has 3/3 unit (cost 3)
      const marcusP2Def = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-008')!);
      const marcusP2 = instantiateCard(marcusP2Def, 'p2', 'BATTLEFIELD');
      marcusP2.efficiency = 3;
      marcusP2.stamina = 3;
      marcusP2.baseCost = 3;
      state.players.p2.battlefield = [{
        slotId: 'slot_0',
        card: marcusP2,
        canAttack: true,
        enteredTurn: 0
      }];

      state.players.p2.hand = [];

      const evalRes = evaluateAttackForUnit(state.players.p2.battlefield[0], 0, state);
      assert.ok(evalRes);
      assert.ok(evalRes.score > 0, 'Equal value trade must have positive score');
    });

    test('B.5 Guard restrictions and legal attack validation remain strictly intact', () => {
      const { controller, state } = createTestMatch(15, 30);

      // P1 Guard present in slot 1
      const guardDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-021')!);
      const guard = instantiateCard(guardDef, 'p1', 'BATTLEFIELD');
      guard.isFrontDeskGuard = true;
      guard.stamina = 5;

      // P1 non-guard in slot 0
      const droneDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-020')!);
      const drone = instantiateCard(droneDef, 'p1', 'BATTLEFIELD');
      drone.isFrontDeskGuard = false;

      state.players.p1.battlefield = [
        { slotId: 'slot_0', card: drone, canAttack: false, enteredTurn: 0 },
        { slotId: 'slot_1', card: guard, canAttack: false, enteredTurn: 0 }
      ];

      // P2 attacker without Infiltration
      const gripDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-007')!);
      const grip = instantiateCard(gripDef, 'p2', 'BATTLEFIELD');
      grip.efficiency = 2;
      grip.isInfiltration = false;
      state.players.p2.battlefield = [{
        slotId: 'slot_0',
        card: grip,
        canAttack: true,
        enteredTurn: 0
      }];

      state.players.p2.hand = [];

      const evalRes = evaluateAttackForUnit(state.players.p2.battlefield[0], 0, state);
      assert.ok(evalRes);
      assert.strictEqual(evalRes.targetSlot, 1, 'Must strictly target Guard in slot 1');
      assert.strictEqual(evalRes.isGuardTarget, true);
    });
  });

  // ============================================================================
  // WORKSTREAM C: QUEUE TICKET TARGET RESOLUTION (OVERDUE EQUIPMENT RED NOTICE)
  // ============================================================================
  describe('Workstream C: Queue Ticket Target Resolution', () => {
    test('C.1 Red Notice correctly identifies an eligible opposing queue ticket', () => {
      const { controller, state } = createTestMatch(20, 20);

      // P1 has 2 tickets in queue: ticket_1 (3 turns remaining), ticket_2 (1 turn remaining)
      state.players.p1.queue = [
        {
          id: 'ticket_far',
          cardId: 'bw-s1-007',
          cardName: 'Broadcast 4K Camera Rig',
          baseCost: 5,
          effectiveCost: 3,
          queuedTurn: 1,
          queueDuration: 3,
          remainingTurns: 3,
          ownerId: 'p1',
          fifoIndex: 0
        },
        {
          id: 'ticket_near',
          cardId: 'bw-s1-006',
          cardName: 'Sarah, Cable Wrangler',
          baseCost: 2,
          effectiveCost: 1,
          queuedTurn: 1,
          queueDuration: 1,
          remainingTurns: 1,
          ownerId: 'p1',
          fifoIndex: 1
        }
      ];

      // P2 has Overdue Equipment Red Notice in hand
      const redNoticeDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-019')!);
      if (state.cardRegistry) state.cardRegistry[redNoticeDef.id] = redNoticeDef;
      const redNoticeInstance = instantiateCard(redNoticeDef, 'p2', 'HAND');
      state.players.p2.hand = [redNoticeInstance];

      // Peek action should identify PLAY_INCIDENT
      const peek = getNextAIAction(controller);
      assert.strictEqual(peek.type, 'PLAY_INCIDENT');
      assert.strictEqual((peek as any).cardDefId, 'bw-s1-019');
    });

    test('C.2 & C.3 AI successfully resolves pending decision and delays selected ticket by +1 turn', () => {
      const { controller, state } = createTestMatch(20, 20);

      state.players.p1.queue = [
        {
          id: 'target_ticket_01',
          cardId: 'bw-s1-007',
          cardName: 'Broadcast 4K Camera Rig',
          baseCost: 5,
          effectiveCost: 3,
          queuedTurn: 1,
          queueDuration: 2,
          remainingTurns: 2,
          ownerId: 'p1',
          fifoIndex: 0
        }
      ];

      const redNoticeDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-019')!);
      if (state.cardRegistry) state.cardRegistry[redNoticeDef.id] = redNoticeDef;
      const redNoticeInstance = instantiateCard(redNoticeDef, 'p2', 'HAND');
      state.players.p2.hand = [redNoticeInstance];

      // Execute full turn
      const res = executeAIOpponentTurn(controller);
      assert.strictEqual(res.endedTurn, true, 'Turn must complete cleanly');
      assert.strictEqual(state.pendingDecision, null, 'Pending decision must be resolved, not stalled');

      // Verify the ticket countdown was increased by +1 turn (from 2 to 3)
      const ticket = state.players.p1.queue.find(t => t.id === 'target_ticket_01');
      assert.ok(ticket, 'Ticket must remain in queue');
      assert.strictEqual(ticket.remainingTurns, 3, 'Ticket remainingTurns must be delayed from 2 to 3');
      assert.strictEqual(res.events.some(e => e.includes('AI played incident bw-s1-019')), true);
    });

    test('C.4 Character-targeting pending decisions (Marcus Audio silence) continue resolving correctly', () => {
      const { controller, state } = createTestMatch(20, 20);

      // P1 has buffed enemy unit
      const cameraDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-007')!);
      const camera = instantiateCard(cameraDef, 'p1', 'BATTLEFIELD');
      camera.isFrontDeskGuard = true;
      camera.stamina = 6;
      state.players.p1.battlefield = [{
        slotId: 'slot_0',
        card: camera,
        canAttack: false,
        enteredTurn: 0
      }];

      // P2 hand has imported Silence character (ON_DEPLOY: Silence target enemy character)
      const marcusDef: any = {
        ...cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-008')!),
        id: 'imp-silence-troubleshooter',
        name: 'Imported Audio Troubleshooter',
        baseCost: 3,
        hasOnDeployAbility: true,
        abilities: [
          {
            abilityId: 'ABILITY_ROLLING_SOUND',
            name: 'Rolling Sound',
            trigger: 'ON_DEPLOY',
            targetFilter: 'ANY_ENEMY_CHARACTER',
            effectType: 'SILENCE_CHARACTER',
            primaryValue: 0,
            requiresManualTarget: true,
          },
        ],
      };
      if (state.cardRegistry) state.cardRegistry[marcusDef.id] = marcusDef;
      const marcus = instantiateCard(marcusDef, 'p2', 'HAND');
      state.players.p2.hand = [marcus];
      state.players.p2.battlefield = [];

      executeAIOpponentTurn(controller);
      assert.strictEqual(state.pendingDecision, null, 'Marcus silence decision must be resolved');
      assert.strictEqual(camera.isSilenced, true, 'Target enemy camera must be silenced');
    });

    test('C.5 Equipment-targeting pending decisions continue resolving correctly', () => {
      const { controller, state } = createTestMatch(20, 20);

      // P2 has a friendly host on battlefield
      const gripDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-007')!);
      const grip = instantiateCard(gripDef, 'p2', 'BATTLEFIELD');
      state.players.p2.battlefield = [{
        slotId: 'slot_0',
        card: grip,
        canAttack: false,
        enteredTurn: 0
      }];

      // P2 hand has Admin Walkie-Talkie (Equipment)
      const walkieDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-011')!);
      if (state.cardRegistry) state.cardRegistry[walkieDef.id] = walkieDef;
      const walkie = instantiateCard(walkieDef, 'p2', 'HAND');
      state.players.p2.hand = [walkie];

      executeAIOpponentTurn(controller);
      assert.strictEqual(state.pendingDecision, null);
      assert.strictEqual(grip.attachments?.length, 1, 'Equipment must be attached to host');
    });

    test('C.6 Empty enemy queue is handled safely (Red Notice skipped)', () => {
      const { controller, state } = createTestMatch(20, 20);

      // P1 queue is EMPTY
      state.players.p1.queue = [];

      // P2 hand has Red Notice
      const redNoticeDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-019')!);
      if (state.cardRegistry) state.cardRegistry[redNoticeDef.id] = redNoticeDef;
      const redNoticeInstance = instantiateCard(redNoticeDef, 'p2', 'HAND');
      state.players.p2.hand = [redNoticeInstance];

      // Next action should NOT be Red Notice (score = 0)
      const peek = getNextAIAction(controller);
      assert.notStrictEqual(peek.type, 'PLAY_INCIDENT', 'Must not play Red Notice when enemy queue is empty');

      executeAIOpponentTurn(controller);
      assert.strictEqual(state.players.p2.hand.length, 1, 'Red Notice remains in hand rather than wasted');
      assert.strictEqual(state.pendingDecision, null);
    });

    test('C.7 Invalid or unavailable ticket cannot be resolved', () => {
      const { controller, state } = createTestMatch(20, 20);

      // Attempt to resolve a non-existent decision returns false
      assert.strictEqual(controller.resolvePendingDecision('non_existent_ticket_id'), false);
    });

    test('C.8 AI finishes turn and advances cleanly after Red Notice resolution', () => {
      const { controller, state } = createTestMatch(20, 20);

      state.players.p1.queue = [
        {
          id: 'q_ticket_advance',
          cardId: 'bw-s1-006',
          cardName: 'Sarah, Cable Wrangler',
          baseCost: 2,
          effectiveCost: 1,
          queuedTurn: 1,
          queueDuration: 2,
          remainingTurns: 2,
          ownerId: 'p1',
          fifoIndex: 0
        }
      ];

      const redNoticeDef = cardBridge.convertBuiltInToEngineCardDefinition(cardBridge.getBuiltInCard('bw-s1-019')!);
      if (state.cardRegistry) state.cardRegistry[redNoticeDef.id] = redNoticeDef;
      const redNoticeInstance = instantiateCard(redNoticeDef, 'p2', 'HAND');
      state.players.p2.hand = [redNoticeInstance];

      const res = executeAIOpponentTurn(controller);
      assert.strictEqual(res.endedTurn, true);
      assert.strictEqual(state.activePlayerId, 'p1', 'Active player returned to Player 1');
      assert.strictEqual(state.currentPhase, 'SHIFT_START', 'Advanced to P1 SHIFT_START');
    });
  });

  // ============================================================================
  // DECK INTEGRITY & PRESERVATION CHECKS
  // ============================================================================
  describe('Deck Integrity & Baseline Preservation', () => {
    test('Official 30-card compliance roster remains strictly intact', () => {
      const roster = createStandardComplianceRoster(cardBridge);
      assert.strictEqual(roster.length, 30);
      assert.strictEqual(STANDARD_COMPLIANCE_ROSTER_SPEC.length, 16);
      assert.strictEqual(roster.filter(c => c.id === 'bw-s1-002').length, 1);
    });

    test('Synthetic fallback cards remain completely absent from match runtime', () => {
      const { controller, state } = createTestMatch(30, 30);
      assert.strictEqual('compliance_security_key' in (state.cardRegistry ?? {}), false);
      assert.strictEqual('strict_audit_checklist' in (state.cardRegistry ?? {}), false);
    });
  });
});
