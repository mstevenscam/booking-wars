/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 3E: Single-Player Gameplay, Computer Opponent & Interface Usability Test Suite
 * 
 * Verifies all Stage 3E requirements:
 * 1. Match Initialization:
 *    - Starting a fresh human-versus-computer match from Main Menu.
 *    - Valid human roster deployment.
 *    - Valid computer opponent roster (Standard Compliance with Maya Warden).
 *    - Invalid roster rejection with clear error feedback.
 *    - Match state isolation from previous match state.
 * 2. Computer Opponent (AI Foundation):
 *    - Computer automatically takes its turn.
 *    - Computer plays legal cards (affordable characters deployed to open slots).
 *    - Computer deploys characters into open battlefield slots.
 *    - Computer attacks legally (attacks Guard first if enemy has Guard; attacks direct Morale if no Guard).
 *    - Computer uses appropriate available resources.
 *    - Computer ends its turn and returns control to Player 1.
 *    - AI cannot execute illegal actions (all actions pass engine validation).
 *    - AI cannot execute actions for the wrong player (rejects when active player is p1).
 *    - AI cannot become stuck in an infinite action loop (bounded by MAX_AI_ACTIONS_PER_TURN = 15).
 *    - Human controls remain disabled during AI processing (activePlayerSide === 'OPPONENT').
 * 3. Match Completion:
 *    - Win condition: Player 2 Morale <= 0 -> isMatchFinished true, winner PLAYER, SHIFT VICTORY rendered.
 *    - Loss condition: Player 1 Morale <= 0 -> isMatchFinished true, winner OPPONENT, SHIFT CONCLUDED rendered.
 *    - Return to Main Menu and starting subsequent fresh match.
 * 4. Regressions & Usability:
 *    - Existing demonstration battlefield restored via loadDemoBattlefield.
 *    - Tactical slot mapping from slotId to slotIndex for non-sequential deployments.
 *    - Minion attack readiness correctly sets isExhausted: false.
 *    - Guard badge and Buffer badge cleanly separated without collision.
 */

import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { indexedDB as fakeIDB } from 'fake-indexeddb';

// Ensure indexedDB is globally available in Node.js test environment
(globalThis as any).indexedDB = fakeIDB;

import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import { SavedDeck, MemoryKeyValueStore, SavedDeckService } from '../savedDeckService';
import { HistoricalCardArchive, PlayableCardDefinition } from '../types';
import { 
  createStandardComplianceRoster,
  convertEngineToVisualState,
  LiveGameController,
  executeAppLaunchMatch
} from '../matchBridge';
import { 
  createInitialGameState,
  executeAction
} from '../../../engine/index';
import { executeAIOpponentTurn, MAX_AI_ACTIONS_PER_TURN } from '../aiOpponent';
import { MainMenuScreen } from '../../screens/MainMenuScreen';
import { BattlefieldScreen } from '../../screens/BattlefieldScreen';
import { BoardMinionTile } from '../../components/BoardMinionTile';
import { EndTurnButton } from '../../components/EndTurnButton';
import { VisualGameState, GameViewCard } from '../../types';

async function saveArchiveRecordWithBlob(
  storage: ArchiveStorage,
  archiveId: string,
  blob: Blob,
  fileName: string = 'scan.png'
): Promise<HistoricalCardArchive> {
  const record: HistoricalCardArchive = {
    archiveId,
    classification: 'CARD_ARTWORK',
    originalCreationYear: 2024,
    userNotes: null,
    originalFileName: fileName,
    originalFileType: blob.type || 'image/png',
    originalFileSize: blob.size,
    originalFileChecksum: `fixed_hash_${archiveId}`,
    sourceProvider: 'LOCAL_UPLOAD',
    sourceFolderPath: null,
    sourceDriveFileId: null,
    importedAt: new Date().toISOString(),
  };
  await storage.saveArchiveRecord(record, blob, null);
  return record;
}

function createMockPlayable(
  overrides: Partial<PlayableCardDefinition> & { playableCardId: string }
): PlayableCardDefinition {
  return {
    playableCardId: overrides.playableCardId,
    archiveId: overrides.archiveId !== undefined ? overrides.archiveId : null,
    displayName: overrides.displayName !== undefined ? overrides.displayName : 'Custom Operator',
    variationName: overrides.variationName ?? 'Standard',
    cardType: overrides.cardType ?? 'CHARACTER',
    rarity: overrides.rarity ?? 'COMMON',
    department: overrides.department ?? 'TECH',
    shiftCost: overrides.shiftCost !== undefined ? overrides.shiftCost : 2,
    efficiency: overrides.efficiency !== undefined ? overrides.efficiency : 2,
    stamina: overrides.stamina !== undefined ? overrides.stamina : 3,
    maxStamina: overrides.maxStamina !== undefined ? overrides.maxStamina : 3,
    influence: overrides.influence !== undefined ? overrides.influence : 1,
    keywords: overrides.keywords ? [...overrides.keywords] : [],
    abilityId: overrides.abilityId ?? null,
    abilityName: overrides.abilityName !== undefined ? overrides.abilityName : null,
    abilityDesc: overrides.abilityDesc !== undefined ? overrides.abilityDesc : null,
    flavor: overrides.flavor ?? 'Standard issue personnel record.',
    isActive: overrides.isActive !== undefined ? overrides.isActive : true,
    createdAt: overrides.createdAt ?? '2026-11-13T12:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-11-13T12:00:00.000Z',
  };
}

function buildValid30CardRoster(
  deckId: string,
  deckName: string,
  importedCards: { cardId: string; quantity: number }[] = []
): SavedDeck {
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
  ];

  const cards: { cardId: string; quantity: number }[] = [
    { cardId: 'dave_maestro', quantity: 1 },
  ];

  let importedTotal = 0;
  for (const imp of importedCards) {
    cards.push(imp);
    importedTotal += imp.quantity;
  }

  let remainingNeeded = 29 - importedTotal;
  for (const id of standardIds) {
    if (remainingNeeded <= 0) break;
    const qty = Math.min(2, remainingNeeded);
    cards.push({ cardId: id, quantity: qty });
    remainingNeeded -= qty;
  }

  return {
    id: deckId,
    name: deckName,
    cards,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

describe('Stage 3E — Single-Player Gameplay & Computer Opponent AI Test Suite', () => {
  let memoryStore: MemoryKeyValueStore;
  let deckService: SavedDeckService;
  let storage: ArchiveStorage;
  let artworkManager: CardArtworkManager;
  let bridge: CardBridge;
  let validRoster: SavedDeck;

  beforeEach(async () => {
    storage = new ArchiveStorage();
    await storage.init();
    await storage.clearAll();

    artworkManager = new CardArtworkManager(storage);
    const validator = new CardCompatibilityValidator(storage);
    bridge = new CardBridge(storage, artworkManager, validator);

    memoryStore = new MemoryKeyValueStore();
    deckService = new SavedDeckService(memoryStore, true);

    // Setup 2 valid imported physical cards to satisfy 30-card roster requirements
    const blob1 = new Blob(['art_data_1'], { type: 'image/png' });
    await saveArchiveRecordWithBlob(storage, 'arch_physical_3e_1', blob1);
    const blob2 = new Blob(['art_data_2'], { type: 'image/png' });
    await saveArchiveRecordWithBlob(storage, 'arch_physical_3e_2', blob2);

    const imported1 = createMockPlayable({
      playableCardId: 'imported_lens_cleaner',
      archiveId: 'arch_physical_3e_1',
      displayName: 'Specialist Lens Cleaning Kit',
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      department: 'TECH',
      shiftCost: 1,
      efficiency: 2,
      stamina: 2,
      influence: 1,
    });
    await storage.savePlayableCard(imported1);

    const imported2 = createMockPlayable({
      playableCardId: 'imported_cable_ties',
      archiveId: 'arch_physical_3e_2',
      displayName: 'Heavy Duty Zip Ties',
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      department: 'TECH',
      shiftCost: 1,
      efficiency: 1,
      stamina: 1,
      influence: 1,
    });
    await storage.savePlayableCard(imported2);

    validRoster = buildValid30CardRoster('p1_deck', 'Tournament Legal Roster', [
      { cardId: 'imported_lens_cleaner', quantity: 2 },
      { cardId: 'imported_cable_ties', quantity: 1 },
    ]);
    deckService.saveDeck(validRoster);
    deckService.setActiveDeckId(validRoster.id);
  });

  afterEach(() => {
    artworkManager.revokeAll();
  });

  // ============================================================================
  // 1. FRESH SINGLE-PLAYER MATCH INITIALIZATION & ISOLATION
  // ============================================================================

  describe('1. Match Initialization & State Isolation', () => {
    test('MainMenuScreen renders primary action buttons for fresh single-player launch, resume, and demo', () => {
      let freshLaunchCalled = false;
      let resumeCalled = false;
      let demoCalled = false;

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(MainMenuScreen, {
          onNavigate: (screen) => {
            if (screen === 'BATTLEFIELD') resumeCalled = true;
          },
          playerMorale: 30,
          opponentMorale: 30,
          turnNumber: 1,
          isLiveMatchActive: true,
          onLaunchMatch: () => { freshLaunchCalled = true; },
          onStartFreshMatch: () => { freshLaunchCalled = true; },
          onLoadDemoBattlefield: () => { demoCalled = true; },
        })
      );

      // Verify actions are rendered in markup
      assert.ok(markup.includes('Deploy Active Roster to Battlefield'));
      assert.ok(markup.includes('Resume Battlefield Shift'));
      assert.ok(markup.includes('Load Demonstration Battlefield'));
      assert.ok(markup.includes('SINGLE-PLAYER CCG') || markup.includes('MATCH IN PROGRESS'));
    });

    test('starting a fresh single-player match initializes Turn 1, starting hands, and empty battlefield', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      const launchResult = await controller.startMatchWithRosters(validRoster);
      assert.equal(launchResult.success, true);
      assert.ok(launchResult.gameState);

      const engine = launchResult.gameState;
      assert.equal(engine.currentTurn, 1);
      assert.equal(engine.activePlayerId, 'p1');
      assert.equal(engine.status, 'ACTIVE');

      // Human (P1) opening hand is 4 cards; Computer (P2) opening hand is 5 cards
      assert.equal(engine.players.p1.hand.length, 4);
      assert.equal(engine.players.p2.hand.length, 5);

      // Both battlefields start completely empty
      assert.equal(engine.players.p1.battlefield.length, 0);
      assert.equal(engine.players.p2.battlefield.length, 0);

      // Both players start with full 30 Morale
      assert.equal(engine.players.p1.morale, 30);
      assert.equal(engine.players.p2.morale, 30);

      // Visual state reflects human player at bottom and computer opponent at top
      const visual = controller.getState();
      assert.equal(visual.turnNumber, 1);
      assert.equal(visual.player.id, 'p1');
      assert.equal(visual.player.name, 'Dave (Lead Technician)');
      assert.equal(visual.opponent.id, 'p2');
      assert.equal(visual.opponent.name, 'Maya (Equipment Warden)');
      assert.equal(visual.activePlayerSide, 'PLAYER');
      assert.equal(visual.player.morale, 30);
      assert.equal(visual.opponent.morale, 30);
      assert.equal(visual.player.hand.length, 4);
      assert.equal(visual.player.battlefield.every(s => s.character === null), true);

      controller.dispose();
    });

    test('match state isolation: subsequent fresh match initializes brand new state without reusing prior match state', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      
      // Match 1
      const launch1 = await controller.startMatchWithRosters(validRoster, undefined, { matchId: 'match_alpha_1' });
      assert.equal(launch1.success, true);
      const engine1 = controller.getEngineState()!;
      // Simulate progress in match 1: damage P2 morale
      engine1.players.p2.morale = 15;
      assert.equal(engine1.players.p2.morale, 15);

      // Match 2 (Fresh match launch)
      const launch2 = await controller.startMatchWithRosters(validRoster, undefined, { matchId: 'match_beta_2' });
      assert.equal(launch2.success, true);
      const engine2 = controller.getEngineState()!;
      assert.equal(engine2.matchId, 'match_beta_2');
      assert.notEqual(engine1, engine2);
      // New match must have pristine 30 Morale
      assert.equal(engine2.players.p2.morale, 30);
      assert.equal(controller.getState().opponent.morale, 30);
      assert.equal(engine2.currentTurn, 1);

      controller.dispose();
    });

    test('invalid human roster rejection preserves active match without corruption', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);

      // 1. Successfully launch match
      await controller.startMatchWithRosters(validRoster);
      const initialMatchId = controller.getState().matchId;
      assert.ok(controller.isLiveMatch());

      // 2. Attempt invalid launch with incomplete roster (< 30 cards)
      const invalidDeck: SavedDeck = {
        id: 'invalid_deck',
        name: 'Incomplete Deck',
        cards: [{ cardId: 'sarah_cable', quantity: 1 }],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const isDeployingRef = { current: false };
      let errorReported = false;

      const result = await executeAppLaunchMatch({
        isDeployingRef,
        deckOrId: invalidDeck,
        deckService,
        controller,
        onError: () => { errorReported = true; },
      });

      assert.equal(result.success, false);
      assert.equal(errorReported, true);

      // Active match must remain pristine
      assert.equal(controller.isLiveMatch(), true);
      assert.equal(controller.getState().matchId, initialMatchId);

      controller.dispose();
    });
  });

  // ============================================================================
  // 2. COMPUTER OPPONENT AI FOUNDATION
  // ============================================================================

  describe('2. Computer Opponent (AI Foundation)', () => {
    test('computer opponent executes turn automatically and returns control to Player 1', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      await controller.startMatchWithRosters(validRoster);

      // Player 1 advances their turn to pass to Computer
      assert.equal(controller.getEngineState()!.activePlayerId, 'p1');
      controller.advancePhase(); // To OPERATIONAL_ACTION
      controller.advancePhase(); // To CLOCK_OUT -> advances to p2 SHIFT_START

      const p2Engine = controller.getEngineState()!;
      assert.equal(p2Engine.activePlayerId, 'p2');
      assert.equal(controller.getState().activePlayerSide, 'OPPONENT');

      // Execute AI turn
      const aiResult = controller.executeAITurn();
      assert.equal(aiResult.endedTurn, true);
      assert.ok(aiResult.actionsExecuted >= 0);

      // After AI concludes its turn, active player must be Player 1 again!
      const afterAIEngine = controller.getEngineState()!;
      assert.equal(afterAIEngine.activePlayerId, 'p1');
      assert.equal(controller.getState().activePlayerSide, 'PLAYER');
      assert.equal(controller.getState().turnNumber, 2);

      controller.dispose();
    });

    test('computer plays legal character cards into open battlefield slots', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      await controller.startMatchWithRosters(validRoster);

      // Advance to Computer (P2)
      controller.advancePhase(); // P1 action
      controller.advancePhase(); // P1 end -> P2 start

      const engine = controller.getEngineState()!;
      assert.equal(engine.activePlayerId, 'p2');

      // Grant P2 sufficient Shift points and ensure playable character in hand
      engine.players.p2.currentShift = 6;
      const initialHandCount = engine.players.p2.hand.length;
      assert.ok(initialHandCount > 0);

      // Run AI turn
      const aiResult = controller.executeAITurn();
      assert.ok(aiResult.actionsExecuted > 0, 'AI must execute deployments with available Shift');
      assert.ok(aiResult.events.some(e => e.includes('AI played character') || e.includes('AI deployed')));

      // P2 must have at least one character deployed on battlefield
      assert.ok(engine.players.p2.battlefield.length > 0);
      assert.ok(engine.players.p2.battlefield[0].card !== null);

      controller.dispose();
    });

    test('computer attacks enemy Guard character first when present', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      await controller.startMatchWithRosters(validRoster);

      const engine = controller.getEngineState()!;

      // Deploy a Guard minion on Player 1's side (slot 0)
      const p1GuardCard = engine.players.p1.deck[0];
      p1GuardCard.isFrontDeskGuard = true;
      p1GuardCard.stamina = 4;
      p1GuardCard.maxStamina = 4;
      engine.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: p1GuardCard,
        canAttack: false,
        enteredTurn: 0,
      });

      // Deploy a ready attacker on P2's side (slot 0)
      const p2AttackerCard = engine.players.p2.deck[0];
      p2AttackerCard.efficiency = 2;
      engine.players.p2.battlefield.push({
        slotId: 'slot_0',
        card: p2AttackerCard,
        canAttack: true,
        enteredTurn: 0,
      });

      // Advance to P2's turn
      controller.advancePhase(); // P1 action
      controller.advancePhase(); // P1 end -> P2 start
      assert.equal(engine.activePlayerId, 'p2');

      const initialP1Morale = engine.players.p1.morale;
      const initialGuardStamina = p1GuardCard.stamina;

      // Run AI turn
      const aiResult = controller.executeAITurn();
      assert.ok(aiResult.actionsExecuted > 0);
      assert.ok(aiResult.events.some(e => e.includes('attacked enemy Guard')));

      // Guard must have absorbed the damage, Player 1 Morale must remain untouched
      assert.equal(p1GuardCard.stamina, initialGuardStamina - p2AttackerCard.efficiency);
      assert.equal(engine.players.p1.morale, initialP1Morale);

      controller.dispose();
    });

    test('computer attacks Player 1 Morale directly when no Guards are present', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      await controller.startMatchWithRosters(validRoster);

      const engine = controller.getEngineState()!;

      // Ensure P1 battlefield has NO Guard units
      engine.players.p1.battlefield = [];

      // Deploy a ready attacker on P2's side (slot 0)
      const p2AttackerCard = engine.players.p2.deck[0];
      p2AttackerCard.efficiency = 3;
      engine.players.p2.battlefield.push({
        slotId: 'slot_0',
        card: p2AttackerCard,
        canAttack: true,
        enteredTurn: 0,
      });

      // Advance to P2
      controller.advancePhase(); // P1 action
      controller.advancePhase(); // P1 end -> P2 start
      assert.equal(engine.activePlayerId, 'p2');

      const initialP1Morale = engine.players.p1.morale;

      // Run AI turn
      const aiResult = controller.executeAITurn();
      assert.ok(aiResult.actionsExecuted > 0);
      assert.ok(aiResult.events.some(e => e.includes("attacked Player 1's Player Health directly")));

      // Player 1 Morale must have taken 3 damage
      assert.equal(engine.players.p1.morale, initialP1Morale - 3);

      controller.dispose();
    });

    test('AI execution rejects when active player is not Player 2', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      await controller.startMatchWithRosters(validRoster);

      // Turn 1: Active player is Player 1 (Dave / Human)
      assert.equal(controller.getEngineState()!.activePlayerId, 'p1');

      const aiResult = controller.executeAITurn();
      assert.equal(aiResult.actionsExecuted, 0);
      assert.equal(aiResult.endedTurn, false);
      assert.ok(aiResult.events.some(e => e.includes('not Player 2')));

      controller.dispose();
    });

    test('AI cannot become stuck in an infinite action loop', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      await controller.startMatchWithRosters(validRoster);

      // Advance to P2
      controller.advancePhase();
      controller.advancePhase();

      // Mock boundless Shift points
      const engine = controller.getEngineState()!;
      engine.players.p2.currentShift = 999;

      const aiResult = controller.executeAITurn();
      assert.ok(aiResult.actionsExecuted <= MAX_AI_ACTIONS_PER_TURN);
      assert.equal(aiResult.endedTurn, true);

      controller.dispose();
    });

    test('EndTurnButton renders ENEMY SHIFT and is disabled during opponent turn', () => {
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(EndTurnButton, {
          isPlayerTurn: false,
          activePhase: 'OPERATIONAL_ACTION',
          onAdvancePhase: () => {},
        })
      );

      assert.ok(markup.includes('ENEMY SHIFT'));
      assert.ok(markup.includes('disabled=""') || markup.includes('disabled'));
    });
  });

  // ============================================================================
  // 3. WIN / LOSS & MATCH COMPLETION
  // ============================================================================

  describe('3. Win, Loss & Match Completion', () => {
    test('reducing opponent morale to 0 triggers PLAYER victory condition and completion modal', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      await controller.startMatchWithRosters(validRoster);

      const engine = controller.getEngineState()!;
      controller.advancePhase(); // P1 to OPERATIONAL_ACTION

      // Deploy ready P1 unit with sufficient attack to deplete Maya's remaining morale
      engine.players.p2.morale = 2;
      const p1Attacker = engine.players.p1.deck[0];
      p1Attacker.efficiency = 3;
      engine.players.p1.battlefield.push({
        slotId: 'slot_0',
        card: p1Attacker,
        canAttack: true,
        enteredTurn: 0,
      });

      // P1 attacks Opponent Morale directly
      const success = controller.executeAttack(0, 'SUPERVISOR');
      assert.equal(success, true);

      // Verify engine and visual state match completion
      assert.equal(engine.status, 'COMPLETED');
      assert.equal(engine.result?.winner, 'p1');

      const visual = controller.getState();
      assert.equal(visual.isMatchFinished, true);
      assert.equal(visual.winner, 'PLAYER');

      // Verify BattlefieldScreen renders SHIFT VICTORY modal
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: visual,
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
          onNavigateMainMenu: () => {},
        })
      );

      assert.ok(markup.includes('SHIFT VICTORY'));
      assert.ok(markup.includes('Return to Main Menu'));

      controller.dispose();
    });

    test('reducing player morale to 0 triggers OPPONENT victory condition and defeat modal', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);
      await controller.startMatchWithRosters(validRoster);

      const engine = controller.getEngineState()!;
      
      // Advance to P2
      controller.advancePhase(); // P1 action
      controller.advancePhase(); // P1 end -> P2 start
      controller.advancePhase(); // P2 to OPERATIONAL_ACTION

      // P1 Morale at 2, P2 attacks with efficiency 3
      engine.players.p1.morale = 2;
      const p2Attacker = engine.players.p2.deck[0];
      p2Attacker.efficiency = 3;
      engine.players.p2.battlefield.push({
        slotId: 'slot_0',
        card: p2Attacker,
        canAttack: true,
        enteredTurn: 0,
      });

      // P2 attacks Player 1 Morale directly
      const success = controller.executeAttack(0, 'SUPERVISOR');
      assert.equal(success, true);

      assert.equal(engine.status, 'COMPLETED');
      assert.equal(engine.result?.winner, 'p2');

      const visual = controller.getState();
      assert.equal(visual.isMatchFinished, true);
      assert.equal(visual.winner, 'OPPONENT');

      // Verify BattlefieldScreen renders SHIFT CONCLUDED modal
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: visual,
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
          onNavigateMainMenu: () => {},
        })
      );

      assert.ok(markup.includes('SHIFT CONCLUDED'));
      assert.ok(markup.includes('prevailed in the Booking Centre'));

      controller.dispose();
    });
  });

  // ============================================================================
  // 4. USABILITY REMEDIATION & REGRESSIONS
  // ============================================================================

  describe('4. Usability Remediation & Regressions', () => {
    test('loadDemoBattlefield restores preconfigured Turn 4 demo scenario', async () => {
      const controller = new LiveGameController(bridge, storage, artworkManager);

      // Launch live engine match
      await controller.startMatchWithRosters(validRoster);
      assert.equal(controller.isLiveMatch(), true);

      // Restore demo battlefield
      controller.loadDemoBattlefield();
      assert.equal(controller.isLiveMatch(), false);

      const demoState = controller.getState();
      assert.equal(demoState.turnNumber, 4);
      assert.equal(demoState.player.name, 'Dave (Lead Technician)');
      assert.ok(demoState.player.battlefield.some(s => s.character !== null));

      controller.dispose();
    });

    test('tactical slot mapping correctly converts engine slotId to slotIndex for non-sequential deployments', () => {
      const mockEngineState: any = {
        matchId: 'slot_test',
        currentTurn: 1,
        currentPhase: 'OPERATIONAL_ACTION',
        activePlayerId: 'p1',
        status: 'ACTIVE',
        result: null,
        historyLog: [],
        players: {
          p1: {
            id: 'p1',
            morale: 30,
            maxMorale: 30,
            currentShift: 5,
            baseShiftCapacity: 5,
            hand: [],
            deck: [],
            breakroom: [],
            queue: [],
            battlefield: [
              {
                slotId: 'slot_3',
                card: { instanceId: 'inst_3', cardDefId: 'sarah_cable', stamina: 3, efficiency: 2 },
                canAttack: true,
              },
            ],
          },
          p2: {
            id: 'p2',
            morale: 30,
            maxMorale: 30,
            currentShift: 5,
            baseShiftCapacity: 5,
            hand: [],
            deck: [],
            breakroom: [],
            queue: [],
            battlefield: [],
          },
        },
      };

      const visual = convertEngineToVisualState(mockEngineState, artworkManager, bridge);
      const slot3 = visual.player.battlefield.find(s => s.slotIndex === 3);
      assert.ok(slot3?.character, 'Slot index 3 must contain the character deployed to slot_3');
      assert.equal(slot3?.character?.isExhausted, false);

      const slot0 = visual.player.battlefield.find(s => s.slotIndex === 0);
      assert.equal(slot0?.character, null, 'Slot 0 must be empty');
    });

    test('minion readiness: ready character has isExhausted false, exhausted character has isExhausted true', () => {
      const mockEngineState: any = {
        matchId: 'exhaust_test',
        currentTurn: 1,
        currentPhase: 'OPERATIONAL_ACTION',
        activePlayerId: 'p1',
        status: 'ACTIVE',
        result: null,
        historyLog: [],
        players: {
          p1: {
            id: 'p1',
            morale: 30,
            maxMorale: 30,
            currentShift: 5,
            baseShiftCapacity: 5,
            hand: [],
            deck: [],
            breakroom: [],
            queue: [],
            battlefield: [
              {
                slotId: 'slot_0',
                card: { instanceId: 'inst_ready', cardDefId: 'sarah_cable', stamina: 3, efficiency: 2 },
                canAttack: true,
              },
              {
                slotId: 'slot_1',
                card: { instanceId: 'inst_tired', cardDefId: 'marcus_audio', stamina: 2, efficiency: 1 },
                canAttack: false,
              },
            ],
          },
          p2: {
            id: 'p2',
            morale: 30,
            maxMorale: 30,
            currentShift: 5,
            baseShiftCapacity: 5,
            hand: [],
            deck: [],
            breakroom: [],
            queue: [],
            battlefield: [],
          },
        },
      };

      const visual = convertEngineToVisualState(mockEngineState, artworkManager, bridge);
      const readySlot = visual.player.battlefield.find(s => s.slotIndex === 0);
      const tiredSlot = visual.player.battlefield.find(s => s.slotIndex === 1);

      assert.equal(readySlot?.character?.isExhausted, false, 'Ready unit must have isExhausted: false');
      assert.equal(tiredSlot?.character?.isExhausted, true, 'Exhausted unit must have isExhausted: true');
    });

    test('BoardMinionTile separates Guard badge and Buffer badge cleanly without collision', () => {
      const mockCard: GameViewCard = {
        id: 'test_card_badges',
        templateId: 'chief_security_warden',
        name: 'Chief Security Warden',
        cardType: 'CHARACTER',
        rarity: 'RARE',
        department: 'ADMIN',
        shiftCost: 4,
        efficiency: 3,
        stamina: 5,
        maxStamina: 5,
        influence: 2,
        isGuard: true,
        staminaBuffer: 3,
        isExhausted: false,
        keywords: ['GUARD'],
        flavor: 'No unauthorized access permitted past this line.',
        avatarGradient: 'from-slate-700 to-slate-900',
        iconName: 'Shield',
      };

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BoardMinionTile, { card: mockCard })
      );

      // Verify both badges render with distinct layout classes
      assert.ok(markup.includes('GUARD'));
      assert.ok(markup.includes('+3 BUF'));
      assert.ok(markup.includes('left-1'));
      assert.ok(markup.includes('right-1'));
    });
  });
});
