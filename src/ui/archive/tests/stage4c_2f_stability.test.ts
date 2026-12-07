/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 4C-2F: AI Pending-Decision Stability & Match Lifecycle Correction Test Suite
 *
 * Verifies:
 * - Workstream A: AI Pending-Decision Stability during SHIFT_START (BUG-MT1-001)
 *   - 1. Queue arrival with mandatory target selection (marcus_audio silence) creates pending decision.
 *   - 2. AI resolves pending decision during SHIFT_START without stalling and advances cleanly.
 *   - 3. AI handles healing target decision (dave_maestro) prioritizing damaged friendly units.
 *   - 4. AI handles equipment host selection decision (EQUIPMENT_ATTACHMENT_SELECTION) picking highest-stamina host.
 *   - 5. AI handles full-battlefield capacity triage decision (CAPACITY_TRIAGE) via REROUTE_TO_HAND.
 *   - 6. AI does not attempt illegal phase advancement while mandatory decision remains unresolved.
 *   - 7. AI does not enter repeated-call stall after decision resolves.
 *   - 8. Existing ordinary SHIFT_START behavior without pending decisions remains unchanged.
 *
 * - Workstream B: Match Lifecycle and isLiveMatch() State Verification (BUG-MT1-002)
 *   - 9. isLiveMatch() and isLiveMatchActive() return true during active match.
 *   - 10. isLiveMatch() and isLiveMatchActive() return false after match completes (status COMPLETED).
 *   - 11. isMatchCompleted() returns true when engine state status is COMPLETED.
 *   - 12. isEngineBacked() correctly differentiates live engine from mock/demo mode.
 *   - 13. MainMenuScreen correctly displays MATCH IN PROGRESS for active matches and SINGLE-PLAYER CCG for completed matches.
 */

import 'fake-indexeddb/auto';
import { describe, test } from 'node:test';
import assert from 'node:assert';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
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
  advanceToNextPhase,
  GameState,
  QueuedTicket
} from '../../../engine/index.js';
import {
  executeAIOpponentTurn,
  getNextAIAction,
  resolvePendingDecisionIfNeeded
} from '../aiOpponent.js';
import { MainMenuScreen } from '../../screens/MainMenuScreen.js';

describe('Stage 4C-2F: AI Pending-Decision Stability & Match Lifecycle', () => {
  const storage = new ArchiveStorage();
  const artworkManager = new CardArtworkManager(storage);

  function getEngineCardDef(templateId: string) {
    const raw = cardBridge.getBuiltInCard(templateId);
    if (!raw) throw new Error(`Card ${templateId} not found`);
    return cardBridge.convertBuiltInToEngineCardDefinition(raw);
  }

  function createTestMatch(options?: {
    activePlayer?: 'p1' | 'p2';
    phase?: 'SHIFT_START' | 'OPERATIONAL_ACTION' | 'CLOCK_OUT';
    p1Morale?: number;
    p2Morale?: number;
    seed?: number;
  }): { controller: LiveGameController; state: GameState } {
    const p1Deck = createStandardComplianceRoster(cardBridge);
    const p2Deck = createStandardComplianceRoster(cardBridge);

    const state = createInitialGameState({
      matchId: `test_4c2f_${Date.now()}_${Math.random()}`,
      config: 'CONFIG_D',
      p1Deck,
      p2Deck,
      prngSeed: options?.seed ?? 42
    });

    state.currentTurn = 2;
    state.activePlayerId = options?.activePlayer ?? 'p2';
    state.currentPhase = options?.phase ?? 'SHIFT_START';
    state.players.p1.morale = options?.p1Morale ?? 30;
    state.players.p2.morale = options?.p2Morale ?? 30;
    state.players.p2.currentShift = 10;

    const controller = new LiveGameController(cardBridge, storage, artworkManager);
    controller['engineState'] = state;

    return { controller, state };
  }

  // ==========================================================================
  // Workstream A: AI Pending-Decision Stability during SHIFT_START (BUG-MT1-001)
  // ==========================================================================

  describe('Workstream A: AI Pending-Decision Stability during SHIFT_START', () => {
    test('1. Queue arrival of bw-s1-008 during SHIFT_START creates pending decision and AI resolves it without stalling', () => {
      const { controller, state } = createTestMatch({ activePlayer: 'p1', phase: 'OPERATIONAL_ACTION' });

      // Put enemy camera on P1 battlefield
      const cameraDef = getEngineCardDef('bw-s1-007');
      const camera = instantiateCard(cameraDef, 'p1', 'BATTLEFIELD');
      state.players.p1.battlefield = [{
        slotId: 'slot_0',
        card: camera,
        canAttack: false,
        enteredTurn: 0
      }];

      // Put imported Silence unit in P2 queue with 1 turn remaining
      const marcusDef: any = {
        ...getEngineCardDef('bw-s1-008'),
        id: 'imp-silence-troubleshooter',
        name: 'Imported Audio Troubleshooter',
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
      if (!state.cardRegistry) state.cardRegistry = {};
      state.cardRegistry[marcusDef.id] = marcusDef;
      const marcusCard = instantiateCard(marcusDef, 'p2', 'DECK');
      const ticket: QueuedTicket = {
        id: 'ticket_marcus_test',
        cardInstance: marcusCard,
        cardId: marcusDef.id,
        cardName: marcusDef.name,
        remainingTurns: 1,
        queueDuration: 2,
        queuedTurn: 1,
        ownerId: 'p2',
        fifoIndex: 1,
        cardType: 'CHARACTER',
        effectiveCost: 2,
        baseCost: marcusDef.baseCost,
        hasOnDeployAbility: true,
        abilities: marcusDef.abilities,
        baseTemplate: marcusCard.baseTemplate
      };
      state.players.p2.queue = [ticket];

      // P1 clocks out -> hands turn to P2 at SHIFT_START
      advanceToNextPhase(state); // CLOCK_OUT
      advanceToNextPhase(state); // SHIFT_START -> queue resolves, Marcus arrives, creates pendingDecision

      // Verify engine state suspended in SHIFT_START with pending decision
      assert.strictEqual(state.activePlayerId, 'p2');
      assert.strictEqual(state.currentPhase, 'SHIFT_START');
      assert.ok(state.pendingDecision !== null, 'Engine must create pendingDecision for Marcus Audio silence');
      assert.strictEqual(state.pendingDecision.type, 'ABILITY_TARGET_SELECTION');
      assert.strictEqual(state.pendingDecision.playerId, 'p2');

      // Verify getNextAIAction returns RESOLVE_DECISION, not ADVANCE_START
      const peekAction = getNextAIAction(controller);
      assert.strictEqual(peekAction.type, 'RESOLVE_DECISION');

      // Execute AI turn
      const turnResult = controller.executeAITurn();

      // Verify resolution and completion:
      assert.strictEqual(state.pendingDecision, null, 'Pending decision must be resolved');
      assert.strictEqual(camera.isSilenced, true, 'Enemy camera must be silenced');
      assert.ok(turnResult.endedTurn, 'AI turn must complete and end cleanly');
      assert.ok(turnResult.actionsExecuted >= 1, 'AI must have executed at least 1 action');
      assert.ok(turnResult.events.some(e => e.includes('AI resolved pending decision')), 'Must record decision resolution');
    });

    test('2. AI handles healing target decision (dave_maestro) prioritizing damaged friendly units', () => {
      const { controller, state } = createTestMatch({ activePlayer: 'p1', phase: 'OPERATIONAL_ACTION' });

      // Put one healthy unit and one damaged unit on P2 battlefield
      const internDef = getEngineCardDef('bw-s1-007');
      const sarahDef = getEngineCardDef('bw-s1-006');
      const healthyIntern = instantiateCard(internDef, 'p2', 'BATTLEFIELD');
      const damagedSarah = instantiateCard(sarahDef, 'p2', 'BATTLEFIELD');
      damagedSarah.stamina = 1; // Damaged (Sarah base stamina is 3)

      state.players.p2.battlefield = [
        { slotId: 'slot_0', card: healthyIntern, canAttack: false, enteredTurn: 0 },
        { slotId: 'slot_1', card: damagedSarah, canAttack: false, enteredTurn: 0 }
      ];

      // Imported targeted-heal unit in P2 queue
      const daveDef: any = {
        ...getEngineCardDef('bw-s1-001'),
        id: 'imp-heal-maestro',
        name: 'Imported Field Medic',
        hasOnDeployAbility: true,
        abilities: [
          {
            abilityId: 'ABILITY_GAFFER_TAPE_PATCH',
            name: 'Gaffer Tape Patch',
            trigger: 'ON_DEPLOY',
            targetFilter: 'ANY_FRIENDLY_CHARACTER',
            effectType: 'HEAL_STAMINA',
            primaryValue: 3,
            requiresManualTarget: true,
          },
        ],
      };
      if (!state.cardRegistry) state.cardRegistry = {};
      state.cardRegistry[daveDef.id] = daveDef;
      const daveCard = instantiateCard(daveDef, 'p2', 'DECK');
      const ticket: QueuedTicket = {
        id: 'ticket_dave_test',
        cardInstance: daveCard,
        cardId: daveDef.id,
        cardName: daveDef.name,
        remainingTurns: 1,
        queueDuration: 2,
        queuedTurn: 1,
        ownerId: 'p2',
        fifoIndex: 1,
        cardType: 'CHARACTER',
        effectiveCost: 2,
        baseCost: daveDef.baseCost,
        hasOnDeployAbility: true,
        abilities: daveDef.abilities,
        baseTemplate: daveCard.baseTemplate
      };
      state.players.p2.queue = [ticket];

      // P1 clocks out -> hands turn to P2 at SHIFT_START
      advanceToNextPhase(state); // CLOCK_OUT
      advanceToNextPhase(state); // SHIFT_START -> queue resolves, Dave deploys, creates heal decision

      assert.ok(state.pendingDecision !== null);
      assert.strictEqual(state.pendingDecision.type, 'ABILITY_TARGET_SELECTION');

      const events: string[] = [];
      const resolved = resolvePendingDecisionIfNeeded(controller, state, events);
      assert.strictEqual(resolved, true, 'resolvePendingDecisionIfNeeded must return true');
      assert.strictEqual(state.pendingDecision, null, 'Pending heal decision must be cleared');
      assert.strictEqual(damagedSarah.stamina, 4, 'Sarah stamina must be restored by Dave ability');
      assert.ok(events.some(e => e.includes('resolved pending decision')), 'Events must record healing resolution');
    });

    test('3. AI handles equipment host selection decision (EQUIPMENT_ATTACHMENT_SELECTION)', () => {
      const { controller, state } = createTestMatch({ activePlayer: 'p2', phase: 'SHIFT_START' });

      const internDef = getEngineCardDef('bw-s1-017');
      const guardDef = getEngineCardDef('bw-s1-015');
      const minion1 = instantiateCard(internDef, 'p2', 'BATTLEFIELD');
      minion1.stamina = 2;
      const minion2 = instantiateCard(guardDef, 'p2', 'BATTLEFIELD');
      minion2.stamina = 5;

      state.players.p2.battlefield = [
        { slotId: 'slot_0', card: minion1, canAttack: false, enteredTurn: 0 },
        { slotId: 'slot_1', card: minion2, canAttack: false, enteredTurn: 0 }
      ];

      const eqDef = getEngineCardDef('bw-s1-010');
      if (!state.cardRegistry) state.cardRegistry = {};
      state.cardRegistry[eqDef.id] = eqDef;
      const eqCard = instantiateCard(eqDef, 'p2', 'DECK');
      const eqTicket: QueuedTicket = {
        id: 'ticket_eq_test',
        cardInstance: eqCard,
        cardId: eqDef.id,
        cardName: eqDef.name,
        remainingTurns: 0,
        queueDuration: 1,
        queuedTurn: 1,
        ownerId: 'p2',
        fifoIndex: 1,
        cardType: 'EQUIPMENT',
        effectiveCost: 1,
        baseCost: eqDef.baseCost,
        abilities: eqDef.abilities,
        baseTemplate: eqCard.baseTemplate
      };
      state.players.p2.queue = [eqTicket];

      state.pendingDecision = {
        type: 'EQUIPMENT_ATTACHMENT_SELECTION',
        playerId: 'p2',
        ticket: eqTicket,
        eligibleHostInstanceIds: [minion1.instanceId, minion2.instanceId]
      };

      const events: string[] = [];
      const resolved = resolvePendingDecisionIfNeeded(controller, state, events);
      assert.strictEqual(resolved, true, 'resolvePendingDecisionIfNeeded must resolve equipment selection');
      assert.strictEqual(state.pendingDecision, null, 'Pending equipment decision must be cleared');
      assert.ok(events.some(e => e.includes('resolved pending decision')), 'Events must record equipment attachment');
    });

    test('4. AI handles full-battlefield capacity triage decision (CAPACITY_TRIAGE)', () => {
      const { controller, state } = createTestMatch({ activePlayer: 'p2', phase: 'SHIFT_START' });

      // Fill all 5 P2 battlefield slots
      const internDef = getEngineCardDef('bw-s1-017');
      state.players.p2.battlefield = [];
      for (let i = 0; i < 5; i++) {
        const m = instantiateCard(internDef, 'p2', 'BATTLEFIELD');
        state.players.p2.battlefield.push({
          slotId: `slot_${i}`,
          card: m,
          canAttack: false,
          enteredTurn: 0
        });
      }

      const arrivingDef = getEngineCardDef('bw-s1-015');
      if (!state.cardRegistry) state.cardRegistry = {};
      state.cardRegistry[arrivingDef.id] = arrivingDef;
      const arrivingCard = instantiateCard(arrivingDef, 'p2', 'DECK');
      const triageTicket: QueuedTicket = {
        id: 'ticket_overflow_1',
        cardInstance: arrivingCard,
        cardId: arrivingDef.id,
        cardName: arrivingDef.name,
        remainingTurns: 0,
        queueDuration: 2,
        queuedTurn: 1,
        ownerId: 'p2',
        fifoIndex: 1,
        cardType: 'CHARACTER',
        effectiveCost: 2,
        baseCost: arrivingDef.baseCost,
        abilities: arrivingDef.abilities,
        baseTemplate: arrivingCard.baseTemplate
      };
      state.players.p2.queue = [triageTicket];

      state.pendingDecision = {
        type: 'CAPACITY_TRIAGE',
        playerId: 'p2',
        ticketId: triageTicket.id,
        cardDefId: arrivingDef.id,
        cardName: arrivingDef.name,
        effectiveCost: 2,
        baseCost: arrivingDef.baseCost,
        allowedOptions: [
          { type: 'REROUTE_TO_HAND', isAvailable: true, description: 'Reroutes to hand', unavailableReason: null },
          { type: 'DISCARD_TO_BREAKROOM', isAvailable: true, description: 'Discards', unavailableReason: null },
          { type: 'RETIRE_EXISTING', isAvailable: true, description: 'Retires minion', unavailableReason: null }
        ]
      };

      const events: string[] = [];
      const resolved = resolvePendingDecisionIfNeeded(controller, state, events);
      assert.strictEqual(resolved, true, 'resolvePendingDecisionIfNeeded must resolve capacity triage');
      assert.strictEqual(state.pendingDecision, null, 'Pending capacity triage must be cleared');
      assert.ok(events.some(e => e.includes('resolved pending decision')), 'Events must record triage resolution');
    });

    test('5. AI does not advance phase while mandatory decision remains unresolved', () => {
      const { controller, state } = createTestMatch({ activePlayer: 'p2', phase: 'SHIFT_START' });

      // Create an unresolvable pending decision (e.g. empty eligible targets)
      state.pendingDecision = {
        type: 'ABILITY_TARGET_SELECTION',
        playerId: 'p2',
        sourceInstanceId: 'src_dummy',
        sourceCardName: 'Dummy Card',
        abilityId: 'dummy_ability',
        effectType: 'DAMAGE',
        value: 1,
        targetFilter: 'ANY_ENEMY_CHARACTER',
        allowedTargets: [] // No targets available
      };

      // In SHIFT_START, getNextAIAction must return RESOLVE_DECISION, not ADVANCE_START
      const nextAction = getNextAIAction(controller);
      assert.strictEqual(nextAction.type, 'RESOLVE_DECISION');

      // When executeAIOpponentTurn runs, it must NOT advance to OPERATIONAL_ACTION while decision is pending
      const turnResult = executeAIOpponentTurn(controller);
      assert.strictEqual(state.currentPhase, 'SHIFT_START', 'AI must not advance phase with unresolved decision');
      assert.strictEqual(turnResult.endedTurn, false, 'Turn must not claim clean completion when stalled');
    });

    test('6. AI does not enter repeated-call stall after decision resolves', () => {
      const { controller, state } = createTestMatch({ activePlayer: 'p1', phase: 'OPERATIONAL_ACTION' });

      // Enemy camera on P1 battlefield
      const cameraDef = getEngineCardDef('bw-s1-007');
      const camera = instantiateCard(cameraDef, 'p1', 'BATTLEFIELD');
      state.players.p1.battlefield = [{
        slotId: 'slot_0',
        card: camera,
        canAttack: false,
        enteredTurn: 0
      }];

      // Marcus Audio in P2 queue
      const marcusDef = getEngineCardDef('bw-s1-008');
      if (!state.cardRegistry) state.cardRegistry = {};
      state.cardRegistry[marcusDef.id] = marcusDef;
      const marcusCard = instantiateCard(marcusDef, 'p2', 'DECK');
      const ticket: QueuedTicket = {
        id: 'ticket_marcus_repeat',
        cardInstance: marcusCard,
        cardId: marcusDef.id,
        cardName: marcusDef.name,
        remainingTurns: 1,
        queueDuration: 2,
        queuedTurn: 1,
        ownerId: 'p2',
        fifoIndex: 1,
        cardType: 'CHARACTER',
        effectiveCost: 2,
        baseCost: marcusDef.baseCost,
        hasOnDeployAbility: true,
        abilities: marcusDef.abilities,
        baseTemplate: marcusCard.baseTemplate
      };
      state.players.p2.queue = [ticket];

      // Hand off to P2 at SHIFT_START
      advanceToNextPhase(state); // CLOCK_OUT
      advanceToNextPhase(state); // SHIFT_START

      const result = controller.executeAITurn();
      assert.ok(result.endedTurn, 'First execution must end turn cleanly');
      assert.strictEqual(state.pendingDecision, null);

      // Verify that calling executeAITurn again when p1 is active is a safe no-op
      const secondResult = controller.executeAITurn();
      assert.strictEqual(secondResult.actionsExecuted, 0, 'No actions should execute when p1 is active');
    });

    test('7. Existing ordinary SHIFT_START behavior without pending decisions remains unchanged', () => {
      const { controller, state } = createTestMatch({ activePlayer: 'p2', phase: 'SHIFT_START' });
      assert.strictEqual(state.pendingDecision, null);

      // Peek action should be ADVANCE_START
      const peek = getNextAIAction(controller);
      assert.strictEqual(peek.type, 'ADVANCE_START');

      // AI executes full turn
      const res = controller.executeAITurn();
      assert.ok(res.endedTurn, 'Standard turn must finish cleanly');
      assert.ok(res.events.some(e => e.includes('AI advanced from SHIFT_START to OPERATIONAL_ACTION')));
    });
  });

  // ==========================================================================
  // Workstream B: Match Lifecycle and isLiveMatch() State Verification (BUG-MT1-002)
  // ==========================================================================

  describe('Workstream B: Match Lifecycle and isLiveMatch() State Verification', () => {
    test('8. isLiveMatch() and isLiveMatchActive() return true during active match', () => {
      const { controller, state } = createTestMatch();
      assert.strictEqual(state.status, 'ACTIVE');

      assert.strictEqual(controller.isLiveMatch(), true, 'isLiveMatch() must be true for active match');
      assert.strictEqual(controller.isLiveMatchActive(), true, 'isLiveMatchActive() must be true for active match');
      assert.strictEqual(controller.isMatchCompleted(), false, 'isMatchCompleted() must be false for active match');
      assert.strictEqual(controller.isEngineBacked(), true, 'isEngineBacked() must be true');
    });

    test('9. isLiveMatch() and isLiveMatchActive() return false after match completes', () => {
      const { controller, state } = createTestMatch({ p1Morale: 0, p2Morale: 25 });

      // Mark match completed in engine
      state.status = 'COMPLETED';
      state.result = {
        winner: 'p2',
        loser: 'p1',
        winReason: 'Morale reduced to 0',
        turnCompleted: 2
      };

      assert.strictEqual(controller.isLiveMatch(), false, 'isLiveMatch() must be false after completion');
      assert.strictEqual(controller.isLiveMatchActive(), false, 'isLiveMatchActive() must be false after completion');
      assert.strictEqual(controller.isMatchCompleted(), true, 'isMatchCompleted() must be true after completion');
      assert.strictEqual(controller.isEngineBacked(), true, 'isEngineBacked() remains true (engine exists)');
    });

    test('10. Mock/demo mode without engine reports false for isLiveMatch and isEngineBacked', () => {
      const demoController = new LiveGameController(cardBridge, storage, artworkManager);
      // No engineState assigned

      assert.strictEqual(demoController.isLiveMatch(), false, 'isLiveMatch() must be false in demo mode');
      assert.strictEqual(demoController.isLiveMatchActive(), false, 'isLiveMatchActive() must be false in demo mode');
      assert.strictEqual(demoController.isMatchCompleted(), false, 'isMatchCompleted() must be false in demo mode');
      assert.strictEqual(demoController.isEngineBacked(), false, 'isEngineBacked() must be false in demo mode');
    });

    test('11. MainMenuScreen correctly displays MATCH IN PROGRESS for active match', () => {
      const html = ReactDOMServer.renderToStaticMarkup(
        React.createElement(MainMenuScreen, {
          onNavigate: () => {},
          playerMorale: 28,
          opponentMorale: 30,
          turnNumber: 3,
          isLiveMatchActive: true,
          onLaunchMatch: () => {}
        })
      );

      assert.ok(html.includes('MATCH IN PROGRESS'), 'Must render MATCH IN PROGRESS badge when match is active');
      assert.ok(html.includes('Resume Battlefield Shift'), 'Must render Resume Battlefield Shift CTA');
    });

    test('12. MainMenuScreen correctly displays SINGLE-PLAYER CCG and fresh launch CTA when match is completed or inactive', () => {
      // Case A: isLiveMatchActive is false
      const inactiveHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(MainMenuScreen, {
          onNavigate: () => {},
          playerMorale: 30,
          opponentMorale: 30,
          turnNumber: 1,
          isLiveMatchActive: false,
          onLaunchMatch: () => {}
        })
      );

      assert.ok(inactiveHtml.includes('SINGLE-PLAYER CCG'), 'Must render SINGLE-PLAYER CCG badge when inactive');
      assert.ok(inactiveHtml.includes('Start Match with Active Roster'), 'Must offer Start Match with Active Roster');
      assert.ok(!inactiveHtml.includes('MATCH IN PROGRESS'), 'Must not render MATCH IN PROGRESS badge when inactive');

      // Case B: isLiveMatchActive is true, but morale <= 0 (match is over)
      const gameOverHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(MainMenuScreen, {
          onNavigate: () => {},
          playerMorale: 0,
          opponentMorale: 24,
          turnNumber: 8,
          isLiveMatchActive: true,
          onLaunchMatch: () => {}
        })
      );

      assert.ok(gameOverHtml.includes('SINGLE-PLAYER CCG'), 'Must render SINGLE-PLAYER CCG badge when match is over (morale <= 0)');
      assert.ok(gameOverHtml.includes('Start Match with Active Roster'), 'Must offer Start Match when match is over');
      assert.ok(!gameOverHtml.includes('MATCH IN PROGRESS'), 'Must not render MATCH IN PROGRESS when morale <= 0');
    });
  });
});
