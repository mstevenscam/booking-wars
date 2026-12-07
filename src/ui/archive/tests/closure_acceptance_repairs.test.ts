/**
 * BOOKING WARS: STAGE 3 (PRIORITY 4) & STAGE 4 CLOSURE ACCEPTANCE REPAIRS
 * Behavioral Regression Test Suite
 *
 * Executes real production code paths across:
 * (a) Policy Lifecycle & Forest of Century Stands (persistence across turns, replacement to Breakroom,
 *     First Responder/Rush suppression on deploy turn, and 3D Arena Active Policy HUD badges)
 * (b) Overdue Equipment Red Notice Queue Ticket targeting & resolution (+1 turnsRemaining)
 * (c) Supervisor target routing: FRIENDLY_SUPERVISOR (PLAYER_MORALE -> p1) vs ENEMY_SUPERVISOR (OPPONENT_MORALE -> p2)
 * (d) CAPACITY_TRIAGE 10/10 full-board decisionType, triageOptions, and REROUTE_TO_HAND / DISCARD_TO_BREAKROOM resolution
 * (e) Victory & Defeat Post-Game Lockout (p2.morale=0 Victory, p1.morale=0 Defeat, subsequent action rejection)
 * (f) Imported Card Full Lifecycle (validateRosterForMatch -> startMatchWithRosters -> deploy -> combat -> positioning/metadata survival)
 */

import { describe, test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { indexedDB as fakeIDB } from 'fake-indexeddb';

(globalThis as any).indexedDB = fakeIDB;

import {
  createInitialGameState,
  instantiateCard,
  GameState,
  CardDefinition,
  CANONICAL_CARD_REGISTRY,
} from '../../../engine/state';
import { executeShiftStart } from '../../../engine/turn_manager';
import { cardBridge as __officialBridge } from "../cardBridge.js";
const CARD_LIBRARY = __officialBridge.getBuiltInCards();
import { CardBridge } from '../cardBridge';
import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import {
  convertEngineToVisualState,
  LiveGameController,
  validateRosterForMatch,
} from '../matchBridge';
import { PlayableCardDefinition, HistoricalCardArchive } from '../types';
import { SavedDeck } from '../savedDeckService';
import { BattlefieldScreen } from '../../screens/BattlefieldScreen';

function makeBasicCharDef(id: string, atk = 2, hp = 3, cost = 1): CardDefinition {
  return {
    id,
    name: `Operator ${id}`,
    cardType: 'CHARACTER',
    baseCost: cost,
    attack: atk,
    health: hp,
    efficiency: atk,
    stamina: hp,
    influence: 1,
    abilities: [],
  };
}

function createActiveMatchState(): { controller: LiveGameController; state: GameState; bridge: CardBridge } {
  const storage = new ArchiveStorage();
  const artworkManager = new CardArtworkManager(storage);
  const validator = new CardCompatibilityValidator(storage);
  const bridge = new CardBridge(storage, artworkManager, validator);
  const controller = new LiveGameController(bridge, storage, artworkManager);

  const p1Deck = Array.from({ length: 30 }, (_, i) => makeBasicCharDef(`p1_unit_${i}`, 2, 3, 1));
  const p2Deck = Array.from({ length: 30 }, (_, i) => makeBasicCharDef(`p2_unit_${i}`, 2, 3, 1));

  // Ensure built-in cards needed by tests are registered in state.cardRegistry
  const state = createInitialGameState({
    matchId: 'closure-test-match',
    config: 'CONFIG_D',
    p1Deck,
    p2Deck,
    prngSeed: 42,
    shuffleDecks: false,
  });

  state.cardRegistry = state.cardRegistry || {};
  for (const builtIn of CARD_LIBRARY) {
    const def = bridge.convertBuiltInToEngineCardDefinition(builtIn);
    state.cardRegistry[def.id] = def;
  }

  state.currentPhase = 'OPERATIONAL_ACTION';
  state.activePlayerId = 'p1';
  state.players.p1.currentShift = 10;
  state.players.p1.baseShiftCapacity = 10;
  state.players.p2.currentShift = 10;
  state.players.p2.baseShiftCapacity = 10;

  (controller as any).engineState = state;
  (controller as any).syncVisualState();

  return { controller, state, bridge };
}

describe('Stage 3 & 4 Closure Acceptance Repairs — Behavioral Regression Suite', () => {
  // ==========================================================================
  // (a) Policy Lifecycle & Forest of Century Stands + 3D Active Policy HUD
  // ==========================================================================
  describe('(a) Policy Lifecycle & Forest of Century Stands', () => {
    test('authorizes Forest of Century Stands, persists across turns, replaces cleanly to Breakroom, suppresses opposing First Responder on deploy turn, and renders 3D HUD badges', () => {
      const { controller, state, bridge } = createActiveMatchState();

      const forestBuiltIn = CARD_LIBRARY.find((c) => c.templateId === 'c_stand_forest')!;
      const overrideBuiltIn = CARD_LIBRARY.find((c) => c.templateId === 'emergency_override')!;
      assert.ok(forestBuiltIn, 'Forest of Century Stands must exist in CARD_LIBRARY');
      assert.ok(overrideBuiltIn, 'Emergency Equipment Override must exist in CARD_LIBRARY');

      const forestDef = bridge.convertBuiltInToEngineCardDefinition(forestBuiltIn);
      const overrideDef = bridge.convertBuiltInToEngineCardDefinition(overrideBuiltIn);

      const forestInst = instantiateCard(forestDef, 'p1', 'HAND');
      const overrideInst = instantiateCard(overrideDef, 'p1', 'HAND');
      state.players.p1.hand.push(forestInst, overrideInst);
      (controller as any).syncVisualState();

      // 1. Authorize Forest of Century Stands via LiveGameController.playCard
      const playedForest = controller.playCard(forestInst.instanceId, 0);
      assert.strictEqual(playedForest, true, 'Playing Forest of Century Stands must succeed');
      assert.strictEqual(state.players.p1.activePolicy?.cardDefId, 'c_stand_forest');
      assert.strictEqual(
        controller.getState().player.activePolicy?.templateId,
        'c_stand_forest',
        'Visual state must expose activePolicy on player'
      );

      // Verify 3D Arena renders persistent Active Policy HUD pill
      const markup3D = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: controller.getState(),
          initialViewMode: '3D',
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onAdvancePhase: () => {},
          onExpediteTicket: () => {},
          onResetDemo: () => {},
        })
      );
      assert.ok(
        markup3D.includes('data-testid="policy-badge-3d-player"'),
        '3D Arena must render player active policy badge when activePolicy is present'
      );
      assert.ok(
        markup3D.includes('Policy: Forest of Century Stands'),
        '3D Arena badge must show Policy: Forest of Century Stands'
      );

      // 2. Advance through P1 CLOCK_OUT into P2 Turn (OPERATIONAL_ACTION) and verify policy persists
      const advClockOut = controller.advancePhase(); // OPERATIONAL_ACTION -> CLOCK_OUT
      assert.strictEqual(advClockOut.success, true);
      const advP2Turn = controller.advancePhase(); // CLOCK_OUT -> P2 OPERATIONAL_ACTION (auto-runs P2 start phases)
      assert.strictEqual(advP2Turn.success, true);
      assert.strictEqual(state.activePlayerId, 'p2');
      assert.strictEqual(state.currentPhase, 'OPERATIONAL_ACTION');
      assert.strictEqual(
        state.players.p1.activePolicy?.cardDefId,
        'c_stand_forest',
        'Forest of Century Stands must persist as activePolicy into opponent turn'
      );

      // 3. Verify Forest of Century Stands prevents an opposing First Responder / Rush unit from attacking immediately on deploy turn
      const rushDef: CardDefinition = {
        id: 'test_first_responder',
        name: 'Rapid First Responder',
        cardType: 'CHARACTER',
        baseCost: 2,
        attack: 3,
        health: 3,
        efficiency: 3,
        stamina: 3,
        influence: 1,
        isFirstResponder: true,
        isRush: true,
        abilities: [],
      };
      state.cardRegistry![rushDef.id] = rushDef;
      const rushInst = instantiateCard(rushDef, 'p2', 'HAND');
      assert.strictEqual(rushInst.isFirstResponder, true);
      state.players.p2.hand.push(rushInst);
      state.players.p2.currentShift = 10;

      const deployedRush = controller.playCard(rushInst.instanceId, 0);
      assert.strictEqual(deployedRush, true, 'Opponent deploying First Responder unit must succeed');
      const p2Slot0 = state.players.p2.battlefield.find((s) => s.slotId === 'slot_0');
      assert.ok(p2Slot0, 'Opponent unit must occupy slot_0');
      assert.strictEqual(
        p2Slot0!.canAttack,
        false,
        'Forest of Century Stands must prevent opposing First Responder/Rush unit from attacking on deploy turn'
      );
      const attackAttempt = controller.executeAttack(0, 'SUPERVISOR');
      assert.strictEqual(
        attackAttempt,
        false,
        'Immediate attack by opposing First Responder must be rejected while Forest of Century Stands is active'
      );

      // 4. Advance back to P1 Turn 2 and verify activePolicy still persists, then replace with Emergency Equipment Override
      controller.advancePhase(); // P2 OPERATIONAL_ACTION -> P2 CLOCK_OUT
      controller.advancePhase(); // P2 CLOCK_OUT -> P1 Turn 2 OPERATIONAL_ACTION
      assert.strictEqual(state.activePlayerId, 'p1');
      assert.strictEqual(state.currentTurn, 2);
      assert.strictEqual(
        state.players.p1.activePolicy?.cardDefId,
        'c_stand_forest',
        'Forest of Century Stands must persist into Turn 2'
      );

      state.players.p1.currentShift = 10;
      const breakroomBefore = state.players.p1.breakroom.length;
      const playedOverride = controller.playCard(overrideInst.instanceId, 0);
      assert.strictEqual(playedOverride, true, 'Replacing active Policy with Emergency Equipment Override must succeed');
      assert.strictEqual(state.players.p1.activePolicy?.cardDefId, 'emergency_override');
      assert.strictEqual(
        state.players.p1.breakroom.length,
        breakroomBefore + 1,
        'Old active Policy must be sent to Breakroom/Discard when replaced'
      );
      assert.ok(
        state.players.p1.breakroom.some((c) => c.cardDefId === 'c_stand_forest'),
        'Breakroom must contain the replaced Forest of Century Stands card'
      );
    });
  });

  // ==========================================================================
  // (b) Overdue Equipment Red Notice Queue Ticket Flow
  // ==========================================================================
  describe('(b) Overdue Equipment Red Notice Queue Ticket Flow', () => {
    test('playing Overdue Equipment Red Notice targets opponent queue ticket and resolving increases turnsRemaining by +1', () => {
      const { controller, state, bridge } = createActiveMatchState();

      // Place an opponent ticket in p2.queue
      const queuedCharDef = makeBasicCharDef('p2_queued_unit', 3, 4, 3);
      const queuedCharInst = instantiateCard(queuedCharDef, 'p2', 'BOOKING_QUEUE');
      state.players.p2.queue.push({
        id: 'ticket_p2_red_notice',
        cardId: queuedCharDef.id,
        cardName: queuedCharDef.name,
        baseCost: 3,
        effectiveCost: 2,
        queuedTurn: 1,
        queueDuration: 2,
        remainingTurns: 1,
        influence: 1,
        ownerId: 'p2',
        fifoIndex: 1,
        cardInstance: queuedCharInst,
      });

      const redNoticeBuiltIn = CARD_LIBRARY.find((c) => c.templateId === 'overdue_red_notice')!;
      assert.ok(redNoticeBuiltIn, 'Overdue Equipment Red Notice must exist in CARD_LIBRARY');
      const redNoticeDef = bridge.convertBuiltInToEngineCardDefinition(redNoticeBuiltIn);
      const redNoticeInst = instantiateCard(redNoticeDef, 'p1', 'HAND');
      state.players.p1.hand.push(redNoticeInst);
      (controller as any).syncVisualState();

      const played = controller.playCard(redNoticeInst.instanceId, 0);
      assert.strictEqual(played, true, 'Playing Overdue Equipment Red Notice must succeed');

      const visualDuringDecision = controller.getState();
      assert.ok(visualDuringDecision.pendingDecision, 'pendingDecision must be active after playing Overdue Equipment Red Notice');
      assert.ok(
        visualDuringDecision.pendingDecision!.eligibleTicketIds?.includes('ticket_p2_red_notice'),
        'pendingDecision.eligibleTicketIds must include the opponent queue ticket ID'
      );

      const resolved = controller.resolvePendingDecision('ticket_p2_red_notice');
      assert.strictEqual(resolved, true, 'resolvePendingDecision(ticketId) must return true');

      const visualAfter = controller.getState();
      assert.strictEqual(visualAfter.pendingDecision, null, 'pendingDecision must clear after ticket selection');
      const updatedTicket = visualAfter.queue.find((t) => t.id === 'ticket_p2_red_notice');
      assert.ok(updatedTicket, 'Updated opponent ticket must remain in queue');
      assert.strictEqual(updatedTicket!.turnsRemaining, 2, 'Opponent ticket turnsRemaining must increase by +1 (1 -> 2)');
    });
  });

  // ==========================================================================
  // (c) Supervisor FRIENDLY_SUPERVISOR (PLAYER_MORALE) vs ENEMY_SUPERVISOR (OPPONENT_MORALE)
  // ==========================================================================
  describe('(c) Supervisor Target Routing: PLAYER_MORALE vs OPPONENT_MORALE', () => {
    test('maps p1 supervisor allowance to PLAYER_MORALE (not OPPONENT_MORALE) and resolves p1; maps p2 supervisor allowance to OPPONENT_MORALE and resolves p2', () => {
      const { controller, state } = createActiveMatchState();

      const src = instantiateCard(makeBasicCharDef('healer_src', 2, 2, 1), 'p1', 'BATTLEFIELD');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: src, canAttack: true, enteredTurn: 1 });
      state.players.p1.morale = 20;

      // 1. Friendly Supervisor heal decision (only p1 allowed)
      (state as any).pendingDecision = {
        type: 'ABILITY_TARGET_SELECTION',
        playerId: 'p1',
        sourceCardInstanceId: src.instanceId,
        sourceCardName: 'Field Medic',
        abilityId: 'ABILITY_SUPERVISOR_COUNSEL',
        trigger: 'ON_DEPLOY',
        targetFilter: 'FRIENDLY_SUPERVISOR',
        allowedTargets: [{ target: { type: 'SUPERVISOR', playerId: 'p1' }, label: 'Player 1 Supervisor' }],
        executionContext: { executionCount: 0, visitedKeys: [], queuedCandidates: [] },
        triggerDepth: 0,
      };
      (controller as any).syncVisualState();

      const friendlyView = controller.getState();
      assert.ok(friendlyView.pendingDecision, 'pendingDecision must exist');
      assert.ok(
        friendlyView.pendingDecision!.eligibleTargets?.includes('PLAYER_MORALE'),
        'eligibleTargets must include PLAYER_MORALE when p1 supervisor is allowed'
      );
      assert.strictEqual(
        friendlyView.pendingDecision!.eligibleTargets?.includes('OPPONENT_MORALE'),
        false,
        'eligibleTargets must NOT include OPPONENT_MORALE when only p1 supervisor is allowed'
      );

      const resolvedFriendly = controller.resolvePendingDecision('p1');
      assert.strictEqual(resolvedFriendly, true, 'resolvePendingDecision("p1") must resolve friendly supervisor decision');
      assert.strictEqual(state.pendingDecision, null, 'pendingDecision must clear');
      assert.strictEqual(state.players.p1.morale, 24, 'Player 1 supervisor morale must heal by +4 (20 -> 24)');

      // 2. Enemy Supervisor damage decision (only p2 allowed)
      const initialP2Morale = state.players.p2.morale;
      (state as any).pendingDecision = {
        type: 'ABILITY_TARGET_SELECTION',
        playerId: 'p1',
        sourceCardInstanceId: src.instanceId,
        sourceCardName: 'Audit Striker',
        abilityId: 'ABILITY_EXPOSÉ_REPORT',
        trigger: 'ON_DEPLOY',
        targetFilter: 'ENEMY_SUPERVISOR',
        allowedTargets: [{ target: { type: 'SUPERVISOR', playerId: 'p2' }, label: 'Player 2 Supervisor' }],
        executionContext: { executionCount: 0, visitedKeys: [], queuedCandidates: [] },
        triggerDepth: 0,
      };
      (controller as any).syncVisualState();

      const enemyView = controller.getState();
      assert.ok(
        enemyView.pendingDecision!.eligibleTargets?.includes('OPPONENT_MORALE'),
        'eligibleTargets must include OPPONENT_MORALE when p2 supervisor is allowed'
      );
      assert.strictEqual(
        enemyView.pendingDecision!.eligibleTargets?.includes('PLAYER_MORALE'),
        false,
        'eligibleTargets must NOT include PLAYER_MORALE when only p2 supervisor is allowed'
      );

      const resolvedEnemy = controller.resolvePendingDecision('p2');
      assert.strictEqual(resolvedEnemy, true, 'resolvePendingDecision("p2") must resolve enemy supervisor decision');
      assert.strictEqual(state.pendingDecision, null, 'pendingDecision must clear');
      assert.strictEqual(state.players.p2.morale, initialP2Morale - 2, 'Opponent supervisor morale must take 2 damage');
    });
  });

  // ==========================================================================
  // (d) CAPACITY_TRIAGE Reroute / Discard / Retire Options
  // ==========================================================================
  describe('(d) CAPACITY_TRIAGE Reroute, Discard, and Retire Options', () => {
    test('triggers 10/10 full-board CAPACITY_TRIAGE, exposes decisionType & triageOptions, and resolves REROUTE_TO_HAND to hand', () => {
      const { controller, state } = createActiveMatchState();
      const p1 = state.players.p1;
      p1.hand = [];
      p1.battlefield = [];

      // Fill all 10 battlefield slots for P1
      for (let i = 0; i < 10; i++) {
        const unitDef = makeBasicCharDef(`full_board_unit_${i}`, 2, 2, 1);
        state.cardRegistry![unitDef.id] = unitDef;
        p1.battlefield.push({
          slotId: `slot_${i}`,
          card: instantiateCard(unitDef, 'p1', 'BATTLEFIELD'),
          canAttack: false,
          enteredTurn: 1,
        });
      }

      // Queue an arriving character ticket with remainingTurns: 1 so executeShiftStart triggers CAPACITY_TRIAGE
      const arrivingDef = makeBasicCharDef('arriving_triage_unit', 4, 5, 3);
      state.cardRegistry![arrivingDef.id] = arrivingDef;
      const arrivingInst = instantiateCard(arrivingDef, 'p1', 'BOOKING_QUEUE');
      p1.queue.push({
        id: 'ticket_overflow_10',
        cardId: arrivingDef.id,
        cardName: arrivingDef.name,
        baseCost: 3,
        effectiveCost: 2,
        queuedTurn: 1,
        queueDuration: 1,
        remainingTurns: 0,
        influence: 1,
        ownerId: 'p1',
        fifoIndex: 1,
        cardInstance: arrivingInst,
      });

      state.currentPhase = 'SHIFT_START';
      executeShiftStart(state);
      (controller as any).syncVisualState();

      const view = controller.getState();
      assert.ok(view.pendingDecision, 'pendingDecision must be present when 10/10 battlefield overflows from queue');
      assert.strictEqual(view.pendingDecision!.decisionType, 'CAPACITY_TRIAGE');
      assert.ok(
        view.pendingDecision!.triageOptions?.includes('REROUTE_TO_HAND'),
        'triageOptions must include REROUTE_TO_HAND when hand has space'
      );
      assert.ok(
        view.pendingDecision!.triageOptions?.includes('DISCARD_TO_BREAKROOM'),
        'triageOptions must include DISCARD_TO_BREAKROOM'
      );
      assert.ok(
        view.pendingDecision!.triageOptions?.includes('RETIRE_EXISTING'),
        'triageOptions must include RETIRE_EXISTING'
      );

      // Verify BattlefieldScreen renders the Reroute to Hand and Send to Breakroom buttons
      const triageMarkup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: view,
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onAdvancePhase: () => {},
          onResolvePendingDecision: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
        })
      );
      assert.ok(
        triageMarkup.includes('data-testid="triage-reroute-to-hand-button"'),
        'BattlefieldScreen must render Reroute to Hand button during CAPACITY_TRIAGE'
      );
      assert.ok(
        triageMarkup.includes('data-testid="triage-discard-to-breakroom-button"'),
        'BattlefieldScreen must render Send to Breakroom button during CAPACITY_TRIAGE'
      );

      // Resolve via REROUTE_TO_HAND
      const handCountBefore = p1.hand.length;
      const resolved = controller.resolvePendingDecision('REROUTE_TO_HAND');
      assert.strictEqual(resolved, true, 'resolvePendingDecision("REROUTE_TO_HAND") must succeed');

      const afterView = controller.getState();
      assert.strictEqual(afterView.pendingDecision, null, 'CAPACITY_TRIAGE pendingDecision must clear after resolution');
      assert.strictEqual(p1.hand.length, handCountBefore + 1, 'Rerouted ticket card must be added to player hand');
      assert.ok(
        p1.hand.some((c) => c.cardDefId === 'arriving_triage_unit'),
        'Player hand must contain the rerouted unit'
      );
    });
  });

  // ==========================================================================
  // (e) Victory & Defeat Post-Game Lockout
  // ==========================================================================
  describe('(e) Victory & Defeat Post-Game Lockout', () => {
    test('driving p2.morale to 0 triggers PLAYER Victory and locks out subsequent playCard, executeAttack, and advancePhase', () => {
      const { controller, state } = createActiveMatchState();

      state.currentTurn = 2;
      const striker = instantiateCard(makeBasicCharDef('p1_striker', 5, 5, 1), 'p1', 'BATTLEFIELD');
      const spareHandCard = instantiateCard(makeBasicCharDef('p1_hand_spare', 2, 2, 1), 'p1', 'HAND');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: striker, canAttack: true, enteredTurn: 1 });
      state.players.p1.hand.push(spareHandCard);
      state.players.p2.morale = 4;
      (controller as any).syncVisualState();

      // Strike opponent supervisor for 5 damage -> p2.morale becomes 0
      const attackOk = controller.executeAttack(0, 'SUPERVISOR');
      assert.strictEqual(attackOk, true, 'Lethal direct attack must succeed');

      const victoryView = controller.getState();
      assert.strictEqual(victoryView.isMatchFinished, true, 'isMatchFinished must be true on Victory');
      assert.strictEqual(victoryView.winner, 'PLAYER', 'winner must be PLAYER when p2.morale reaches 0');

      const turnAtEnd = state.currentTurn;
      const phaseAtEnd = state.currentPhase;
      const boardCountAtEnd = state.players.p1.battlefield.length;

      // Subsequent actions must all be rejected without mutating state
      assert.strictEqual(
        controller.playCard(spareHandCard.instanceId, 1),
        false,
        'playCard must return false after match completion'
      );
      assert.strictEqual(
        controller.executeAttack(0, 'SUPERVISOR'),
        false,
        'executeAttack must return false after match completion'
      );
      const advAfterWin = controller.advancePhase();
      assert.strictEqual(advAfterWin.success, false, 'advancePhase must return { success: false } after match completion');
      assert.strictEqual(state.currentTurn, turnAtEnd, 'Turn must not mutate after match completion');
      assert.strictEqual(state.currentPhase, phaseAtEnd, 'Phase must not mutate after match completion');
      assert.strictEqual(
        state.players.p1.battlefield.length,
        boardCountAtEnd,
        'Battlefield must not mutate after match completion'
      );
    });

    test('driving p1.morale to 0 triggers OPPONENT Victory (Player Defeat) and locks out subsequent actions', () => {
      const { controller, state } = createActiveMatchState();

      state.currentTurn = 2;
      state.activePlayerId = 'p2';
      const oppStriker = instantiateCard(makeBasicCharDef('p2_striker', 6, 5, 1), 'p2', 'BATTLEFIELD');
      const oppHandCard = instantiateCard(makeBasicCharDef('p2_hand_spare', 2, 2, 1), 'p2', 'HAND');
      state.players.p2.battlefield.push({ slotId: 'slot_0', card: oppStriker, canAttack: true, enteredTurn: 1 });
      state.players.p2.hand.push(oppHandCard);
      state.players.p1.morale = 5;
      (controller as any).syncVisualState();

      const attackOk = controller.executeAttack(0, 'SUPERVISOR');
      assert.strictEqual(attackOk, true, 'Opponent lethal direct attack must succeed');

      const defeatView = controller.getState();
      assert.strictEqual(defeatView.isMatchFinished, true, 'isMatchFinished must be true on Defeat');
      assert.strictEqual(defeatView.winner, 'OPPONENT', 'winner must be OPPONENT when p1.morale reaches 0');

      assert.strictEqual(controller.playCard(oppHandCard.instanceId, 1), false);
      assert.strictEqual(controller.executeAttack(0, 'SUPERVISOR'), false);
      assert.strictEqual(controller.advancePhase().success, false);
    });
  });

  // ==========================================================================
  // (f) Imported Card Full Lifecycle
  // ==========================================================================
  describe('(f) Imported Card Full Lifecycle', () => {
    let storage: ArchiveStorage;
    let artworkManager: CardArtworkManager;
    let validator: CardCompatibilityValidator;
    let bridge: CardBridge;
    let initialCanonicalKeys: string[];

    beforeEach(async () => {
      storage = new ArchiveStorage();
      await storage.init();
      await storage.clearAll();
      artworkManager = new CardArtworkManager(storage);
      validator = new CardCompatibilityValidator(storage);
      bridge = new CardBridge(storage, artworkManager, validator);
      initialCanonicalKeys = Object.keys(CANONICAL_CARD_REGISTRY).sort();
    });

    afterEach(() => {
      artworkManager.revokeAll();
      assert.deepEqual(
        Object.keys(CANONICAL_CARD_REGISTRY).sort(),
        initialCanonicalKeys,
        'CANONICAL_CARD_REGISTRY must never be polluted by imported cards'
      );
    });

    test('validates, launches match, deploys imported card with custom artworkPositioning, executes combat, and preserves metadata', async () => {
      const archiveId = 'arch_closure_custom_01';
      const blob = new Blob(['custom_card_artwork_binary'], { type: 'image/png' });
      const archiveRecord: HistoricalCardArchive = {
        archiveId,
        classification: 'CARD_ARTWORK',
        originalCreationYear: 2025,
        userNotes: 'Closure acceptance test asset',
        originalFileName: 'closure_operator.png',
        originalFileType: 'image/png',
        originalFileSize: blob.size,
        originalFileChecksum: `sha256_closure_${Date.now()}`,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: null,
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
      };
      await storage.saveArchiveRecord(archiveRecord, blob, null);

      const importedPlayable: PlayableCardDefinition = {
        playableCardId: 'imported_closure_specialist',
        archiveId,
        displayName: 'Master Patchbay Specialist',
        variationName: 'Foil Edition',
        cardType: 'CHARACTER',
        rarity: 'RARE',
        department: 'TECH',
        shiftCost: 2,
        attack: 4,
        health: 5,
        maxHealth: 5,
        efficiency: 4,
        stamina: 5,
        maxStamina: 5,
        influence: 1,
        keywords: ['Front Desk Guard'],
        abilityId: null,
        abilityName: null,
        abilityDesc: null,
        flavor: 'Calibrated to 0.01 dB tolerance.',
        artworkPositioning: { panX: 15, panY: -10, zoom: 1.35 },
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await storage.savePlayableCard(importedPlayable);

      // Build 30-card tournament roster containing 2 copies of the imported card
      const standardIds = [
        'sarah_cable',
        'broadcast_camera',
        'marcus_audio',
        'bulb_catastrophe',
        'gaffer_tape',
        'emergency_override',
        'freelance_grip',
        'audit_intern',
        'prof_hendershot',
        'senior_archivist',
        'asset_tag_drone',
        'coffee_spill',
        'c_stand_forest',
        'admin_walkie_talkie',
      ];
      const cards: { cardId: string; quantity: number }[] = [
        { cardId: 'dave_maestro', quantity: 1 },
        { cardId: 'imported_closure_specialist', quantity: 2 },
      ];
      let remaining = 27;
      for (const id of standardIds) {
        if (remaining <= 0) break;
        const qty = Math.min(2, remaining);
        cards.push({ cardId: id, quantity: qty });
        remaining -= qty;
      }
      const roster: SavedDeck = {
        id: 'closure_hybrid_roster',
        name: 'Closure Hybrid Roster',
        cards,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const validation = await validateRosterForMatch(roster, bridge, storage);
      assert.strictEqual(validation.valid, true, `Hybrid roster must validate cleanly: ${validation.errors.join('; ')}`);

      const controller = new LiveGameController(bridge, storage, artworkManager);
      const launchRes = await controller.startMatchWithRosters(roster, undefined, {
        shuffleDecks: false,
        prngSeed: 999,
      });
      assert.strictEqual(launchRes.success, true, `Match launch must succeed: ${launchRes.error}`);
      assert.ok(
        launchRes.leasedArchiveIds.includes(archiveId),
        'Artwork lease must be acquired for the imported card archiveId'
      );

      const engineState = controller.getEngineState()!;
      assert.ok(engineState, 'Engine state must be initialized');

      // Advance to OPERATIONAL_ACTION and ensure imported card is in hand with enough Shift
      engineState.currentPhase = 'OPERATIONAL_ACTION';
      engineState.activePlayerId = 'p1';
      engineState.players.p1.currentShift = 10;

      let importedHandInst = engineState.players.p1.hand.find(
        (c) => c.cardDefId === 'imported_closure_specialist'
      );
      if (!importedHandInst) {
        const deckIdx = engineState.players.p1.deck.findIndex(
          (c) => c.cardDefId === 'imported_closure_specialist'
        );
        assert.ok(deckIdx >= 0, 'Imported card must exist in P1 deck or hand');
        importedHandInst = engineState.players.p1.deck.splice(deckIdx, 1)[0];
        importedHandInst.currentZone = 'HAND';
        engineState.players.p1.hand.push(importedHandInst);
      }
      (controller as any).syncVisualState();

      // Deploy imported card to slot 0
      const deployed = controller.playCard(importedHandInst.instanceId, 0);
      assert.strictEqual(deployed, true, 'Deploying imported card from hand to slot 0 must succeed');

      // Verify visual metadata and artworkPositioning survive deployment
      const deployedSlot = controller.getState().player.battlefield[0];
      assert.ok(deployedSlot.character, 'Slot 0 must contain the deployed imported character');
      assert.strictEqual(deployedSlot.character!.name, 'Master Patchbay Specialist');
      assert.strictEqual(deployedSlot.character!.attack, 4);
      assert.strictEqual(deployedSlot.character!.health, 5);
      assert.strictEqual(deployedSlot.character!.isGuard, true);
      assert.deepStrictEqual(
        deployedSlot.character!.artworkPositioning,
        { panX: 15, panY: -10, zoom: 1.35 },
        'Custom artworkPositioning must survive into active battlefield GameViewCard'
      );
      assert.ok(
        deployedSlot.character!.imageUrl,
        'Active leased artwork URL must be attached to deployed imported card'
      );

      // Ready the deployed unit and execute combat against an opposing character
      const p1EngineSlot = engineState.players.p1.battlefield.find((s) => s.slotId === 'slot_0')!;
      p1EngineSlot.canAttack = true;
      p1EngineSlot.enteredTurn = 0;
      const enemyUnit = instantiateCard(makeBasicCharDef('enemy_target', 2, 3, 1), 'p2', 'BATTLEFIELD');
      engineState.players.p2.battlefield = [
        { slotId: 'slot_0', card: enemyUnit, canAttack: false, enteredTurn: 1 },
      ];
      (controller as any).syncVisualState();

      const combatOk = controller.executeAttack(0, 0);
      assert.strictEqual(combatOk, true, 'Imported character combat attack must succeed');

      const postCombatSlot = controller.getState().player.battlefield[0];
      assert.ok(postCombatSlot.character, 'Imported character must survive combat (5 - 2 = 3 Health)');
      assert.strictEqual(postCombatSlot.character!.health, 3);
      assert.strictEqual(
        controller.getState().opponent.battlefield[0].character,
        null,
        'Opposing 3-Health character must be defeated by 4-Attack imported character'
      );
      assert.deepStrictEqual(
        postCombatSlot.character!.artworkPositioning,
        { panX: 15, panY: -10, zoom: 1.35 },
        'Custom artworkPositioning must survive post-combat state recalculation'
      );

      controller.dispose();
    });
  });
});
