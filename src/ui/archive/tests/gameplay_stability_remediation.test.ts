/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Targeted Gameplay Stability & Responsive Layout Remediation Test Suite
 * 
 * Verifies fixes for:
 * - Issue A: Playable Card Persistence & Controller Remount Lifecycle
 * - Issue B: Fresh Game Cards in Hand Not Exhausted ("On Break")
 * - Issue C: Multi-Round Phase 5 Clock Out AI Progression Blocker
 * - Issue D: Responsive Layout Container Clamping (No Screen Overflow)
 * - Issue E: Combat Strike Animation Timing Slowdown (~30%)
 */

import { describe, it, test, beforeEach } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { archiveStorage } from '../storage';
import { CardBridge } from '../cardBridge';
import { CardArtworkManager } from '../cardArtworkManager';
import { DeckBuilderController } from '../../screens/DeckBuilderScreen';
import { CardCollectionController } from '../../screens/CardCollectionScreen';
import { liveGameController, LiveGameController } from '../matchBridge';
import { cardBridge } from '../cardBridge';
import { cardArtworkManager } from '../cardArtworkManager';
import { defaultMockController } from '../../mock_controller';
import { getNextAIAction } from '../aiOpponent';
import { PlayableCardDefinition } from '../types';
import { SavedDeck } from '../savedDeckService';

const ensureComplianceCardsAndDeck = async (id: string = 'test-compliance-deck'): Promise<SavedDeck> => {
  archiveStorage.enableDevMemoryMode();
  await archiveStorage.savePlayableCard({
    playableCardId: 'remed_imported_1',
    archiveId: 'arch_rem_1',
    displayName: 'Remediation Unit 1',
    variationName: 'v1',
    cardType: 'CHARACTER',
    rarity: 'COMMON',
    department: 'TECH',
    shiftCost: 2,
    efficiency: 2,
    stamina: 2,
    maxStamina: 2,
    influence: 1,
    keywords: [],
    abilityId: null,
    abilityName: null,
    abilityDesc: null,
    flavor: 'test',
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });

  await archiveStorage.savePlayableCard({
    playableCardId: 'remed_imported_2',
    archiveId: 'arch_rem_2',
    displayName: 'Remediation Unit 2',
    variationName: 'v1',
    cardType: 'CHARACTER',
    rarity: 'COMMON',
    department: 'TECH',
    shiftCost: 2,
    efficiency: 2,
    stamina: 2,
    maxStamina: 2,
    influence: 1,
    keywords: [],
    abilityId: null,
    abilityName: null,
    abilityDesc: null,
    flavor: 'test',
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });

  return {
    id,
    name: 'Compliance Deck',
    cards: [
      { cardId: 'dave_maestro', quantity: 1 },
      { cardId: 'sarah_cable', quantity: 2 },
      { cardId: 'broadcast_camera', quantity: 2 },
      { cardId: 'marcus_audio', quantity: 2 },
      { cardId: 'bulb_catastrophe', quantity: 2 },
      { cardId: 'gaffer_tape', quantity: 2 },
      { cardId: 'emergency_override', quantity: 2 },
      { cardId: 'freelance_grip', quantity: 2 },
      { cardId: 'audit_intern', quantity: 2 },
      { cardId: 'prof_hendershot', quantity: 2 },
      { cardId: 'senior_archivist', quantity: 2 },
      { cardId: 'asset_tag_drone', quantity: 2 },
      { cardId: 'coffee_spill', quantity: 2 },
      { cardId: 'c_stand_forest', quantity: 2 },
      { cardId: 'remed_imported_1', quantity: 2 },
      { cardId: 'remed_imported_2', quantity: 1 },
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
};

describe('Targeted Gameplay Stability & Responsive Layout Remediation', () => {

  // =========================================================================
  // ISSUE A: Playable Card Persistence & Controller Lifecycle
  // =========================================================================
  describe('Issue A — Playable Card Persistence & Controller Lifecycle', () => {
    beforeEach(() => {
      archiveStorage.enableDevMemoryMode();
    });

    test('archiveStorage saves and retrieves playable card definitions reliably', async () => {
      const mockPlayable: PlayableCardDefinition = {
        playableCardId: 'play-test-persistence-01',
        archiveId: 'arch-asset-01',
        displayName: 'Senior Cable Wrangler',
        variationName: 'Historical Edition',
        cardType: 'CHARACTER',
        rarity: 'RARE',
        department: 'TECH',
        shiftCost: 4,
        efficiency: 4,
        stamina: 5,
        maxStamina: 5,
        influence: 2,
        keywords: ['Heavy Cable'],
        abilityId: null,
        abilityName: 'Cable Lash',
        abilityDesc: 'Deals 2 damage on deploy.',
        flavor: 'Preserved in archive.',
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await archiveStorage.savePlayableCard(mockPlayable);
      const retrieved = await archiveStorage.getPlayableCard('play-test-persistence-01');
      assert.ok(retrieved, 'Card must be found in storage');
      assert.strictEqual(retrieved?.displayName, 'Senior Cable Wrangler');
      assert.strictEqual(retrieved?.shiftCost, 4);

      const all = await archiveStorage.getAllPlayableCards();
      const exists = all.some(c => c.playableCardId === 'play-test-persistence-01');
      assert.strictEqual(exists, true, 'Card must appear in getAllPlayableCards list');
    });

    test('DeckBuilderController.load() can be called safely after dispose (remount resilience)', async () => {
      const manager = new CardArtworkManager(archiveStorage);
      const bridge = new CardBridge(archiveStorage, manager);
      const controller = new DeckBuilderController(bridge);

      // Initial load
      const res1 = await controller.load();
      assert.ok(res1.cards.length > 0, 'First load should return cards');

      // Dispose controller (e.g. React unmount)
      controller.dispose();

      // Second load after dispose should succeed without throwing "Cannot load disposed DeckBuilderController"
      const res2 = await controller.load();
      assert.ok(res2.cards.length > 0, 'Subsequent load after dispose must succeed');
      assert.strictEqual(res2.error, null);
    });

    test('CardCollectionController.load() can be called safely after dispose (remount resilience)', async () => {
      const manager = new CardArtworkManager(archiveStorage);
      const bridge = new CardBridge(archiveStorage, manager);
      const controller = new CardCollectionController(bridge);

      // Initial load
      const res1 = await controller.load();
      assert.ok(res1.cards.length > 0, 'First load should return cards');

      // Dispose controller (e.g. React unmount)
      controller.dispose();

      // Second load after dispose should succeed without throwing
      const res2 = await controller.load();
      assert.ok(res2.cards.length > 0, 'Subsequent load after dispose must succeed');
      assert.strictEqual(res2.error, null);
    });
  });

  // =========================================================================
  // ISSUE B: Fresh Game Cards in Hand Not Exhausted ("On Break")
  // =========================================================================
  describe('Issue B — Fresh Game Cards in Hand Not Exhausted', () => {
    test('live match initialization yields cards in hand with isExhausted: false', async () => {
      const p1Deck = await ensureComplianceCardsAndDeck('p1-deck');

      const liveController = new LiveGameController(cardBridge, archiveStorage, cardArtworkManager);
      const res = await liveController.startMatchWithRosters(p1Deck);
      assert.strictEqual(res.success, true, 'Match launch should succeed');

      const visual = liveController.getState();

      assert.ok(visual.player.hand.length > 0, 'Player hand should contain cards');
      for (const card of visual.player.hand) {
        assert.strictEqual(
          card.isExhausted, 
          false, 
          `Card ${card.name} in player hand must NOT be exhausted / On Break`
        );
      }

      for (const card of visual.opponent.hand) {
        assert.strictEqual(
          card.isExhausted, 
          false, 
          `Card ${card.name} in opponent hand must NOT be exhausted / On Break`
        );
      }
      liveController.dispose();
    });

    test('defaultMockController has cards in hand with isExhausted: false or undefined', () => {
      const state = defaultMockController.getState();
      for (const card of state.player.hand) {
        assert.notStrictEqual(
          card.isExhausted, 
          true, 
          `Card in mock player hand must not be isExhausted: true`
        );
      }
    });
  });

  // =========================================================================
  // ISSUE C: Multi-Round Phase 5 Clock Out Progression Blocker
  // =========================================================================
  describe('Issue C — Phase 5 Clock Out and AI Turn Progression', () => {
    test('getNextAIAction returns ADVANCE_START during non-action phases (including CLOCK_OUT)', async () => {
      const p1Deck = await ensureComplianceCardsAndDeck('p1-deck-ai');

      const liveController = new LiveGameController(cardBridge, archiveStorage, cardArtworkManager);
      const res = await liveController.startMatchWithRosters(p1Deck);
      assert.strictEqual(res.success, true);

      const engine = liveController.getEngineState()!;
      assert.ok(engine);

      // Hand off turn to P2
      engine.activePlayerId = 'p2';

      // Test SHIFT_START
      engine.currentPhase = 'SHIFT_START';
      let action = getNextAIAction(liveController);
      assert.strictEqual(action.type, 'ADVANCE_START', 'AI must advance from SHIFT_START');

      // Test SHIFT_BUDGETING
      engine.currentPhase = 'SHIFT_BUDGETING';
      action = getNextAIAction(liveController);
      assert.strictEqual(action.type, 'ADVANCE_START', 'AI must advance from SHIFT_BUDGETING');

      // Test ADMINISTRATIVE_DRAW
      engine.currentPhase = 'ADMINISTRATIVE_DRAW';
      action = getNextAIAction(liveController);
      assert.strictEqual(action.type, 'ADVANCE_START', 'AI must advance from ADMINISTRATIVE_DRAW');

      // Test CLOCK_OUT
      engine.currentPhase = 'CLOCK_OUT';
      action = getNextAIAction(liveController);
      assert.strictEqual(action.type, 'ADVANCE_START', 'AI must advance from CLOCK_OUT without freezing');
      liveController.dispose();
    });

    test('liveGameController.advancePhase() completes full round 1, round 2, and enters round 3', async () => {
      const p1Deck = await ensureComplianceCardsAndDeck('p1-deck-rounds');

      const liveController = new LiveGameController(cardBridge, archiveStorage, cardArtworkManager);
      const res = await liveController.startMatchWithRosters(p1Deck);
      assert.strictEqual(res.success, true);

      let visual = liveController.getState();
      assert.strictEqual(visual.turnNumber, 1, 'Initial turn is 1');
      assert.strictEqual(visual.activePlayerSide, 'PLAYER', 'Initial active side is PLAYER');
      assert.strictEqual(visual.activePhase, 'SHIFT_START');

      // 1. Advance Player from SHIFT_START to OPERATIONAL_ACTION
      liveController.advancePhase();
      visual = liveController.getState();
      assert.strictEqual(visual.activePlayerSide, 'PLAYER');
      assert.strictEqual(visual.activePhase, 'OPERATIONAL_ACTION');

      // 2. Advance Player from OPERATIONAL_ACTION to Clock Out (hands off to OPPONENT SHIFT_START)
      liveController.advancePhase();
      visual = liveController.getState();
      assert.strictEqual(visual.activePlayerSide, 'OPPONENT', 'Turn handed off to OPPONENT');
      assert.strictEqual(visual.activePhase, 'SHIFT_START');

      // 3. Advance Opponent from SHIFT_START to OPERATIONAL_ACTION
      liveController.advancePhase();
      visual = liveController.getState();
      assert.strictEqual(visual.activePlayerSide, 'OPPONENT');
      assert.strictEqual(visual.activePhase, 'OPERATIONAL_ACTION');

      // 4. Advance Opponent through Clock Out (advances round to Turn 2 SHIFT_START for PLAYER)
      liveController.advancePhase();
      visual = liveController.getState();
      assert.strictEqual(visual.turnNumber, 2, 'Round advanced to turn 2');
      assert.strictEqual(visual.activePlayerSide, 'PLAYER', 'Turn returned to PLAYER for round 2');

      // 5. Round 2: Player advances to action and then concludes
      liveController.advancePhase(); // to OPERATIONAL_ACTION
      liveController.advancePhase(); // through Clock Out to Opponent
      visual = liveController.getState();
      assert.strictEqual(visual.activePlayerSide, 'OPPONENT', 'Round 2 handed off to OPPONENT');

      // 6. Round 2 Opponent action and conclude through Phase 5 Clock Out (previously blocked here!)
      liveController.advancePhase(); // to OPERATIONAL_ACTION
      liveController.advancePhase(); // through Clock Out to Round 3
      visual = liveController.getState();
      assert.strictEqual(visual.turnNumber, 3, 'Round successfully advanced to turn 3 without Phase 5 blocker');
      assert.strictEqual(visual.activePlayerSide, 'PLAYER', 'Round 3 returned to PLAYER');
      liveController.dispose();
    });
  });

  // =========================================================================
  // ISSUE D: Responsive Layout Container Clamping (No Screen Overflow)
  // =========================================================================
  describe('Issue D — Responsive Layout Container Clamping', () => {
    test('BattlefieldScreen container enforces fixed viewport height and hides scrollbars', () => {
      const screenPath = path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx');
      const content = fs.readFileSync(screenPath, 'utf8');

      // Confirms viewport height bounds and overflow-hidden
      assert.ok(
        content.includes('h-[calc(100vh-53px)] max-h-[calc(100vh-53px)]') && content.includes('overflow-hidden'),
        'BattlefieldScreen container must clamp to viewport height with overflow-hidden'
      );

      // Confirms responsive min-height classes for minion bays
      assert.ok(
        content.includes('min-h-[96px] sm:min-h-[110px] md:min-h-[125px] lg:min-h-[135px]'),
        'Battlefield minion rows must use compact responsive min-heights'
      );
    });

    test('App shell enforces viewport bounds with overflow-hidden', () => {
      const appPath = path.resolve(process.cwd(), 'src/App.tsx');
      const content = fs.readFileSync(appPath, 'utf8');

      assert.ok(
        content.includes('h-screen max-h-screen') && content.includes('overflow-hidden'),
        'App shell must use h-screen max-h-screen overflow-hidden'
      );
    });

    test('BoardMinionTile uses scaled responsive dimensions', () => {
      const tilePath = path.resolve(process.cwd(), 'src/ui/components/BoardMinionTile.tsx');
      const content = fs.readFileSync(tilePath, 'utf8');

      assert.ok(
        content.includes('w-20 sm:w-24 md:w-28 lg:w-30 h-26 sm:h-30 md:h-34 lg:h-38'),
        'BoardMinionTile must use responsive dimensions scaled down for smaller screens'
      );
    });
  });

  // =========================================================================
  // ISSUE E: Combat Strike Animation Timing Slowdown (~30%)
  // =========================================================================
  describe('Issue E — Combat Strike Animation Timing Slowdown (~30%)', () => {
    test('index.css attack animations are slowed by approximately 30%', () => {
      const cssPath = path.resolve(process.cwd(), 'src/index.css');
      const content = fs.readFileSync(cssPath, 'utf8');

      // anim-attack-strike-player: 0.5s -> 0.65s (30% increase)
      assert.ok(
        content.includes('attackStrikePlayer 0.65s'),
        '.anim-attack-strike-player duration must be 0.65s'
      );

      // anim-attack-strike-opp: 0.5s -> 0.65s (30% increase)
      assert.ok(
        content.includes('attackStrikeOpponent 0.65s'),
        '.anim-attack-strike-opp duration must be 0.65s'
      );

      // anim-attack-anticipate: 0.35s -> 0.455s
      assert.ok(
        content.includes('attackAnticipatePlayer 0.455s'),
        '.anim-attack-anticipate-player duration must be 0.455s'
      );

      // anim-attack-up/down: 0.45s -> 0.585s
      assert.ok(
        content.includes('attackLungeUp 0.585s') && content.includes('attackLungeDown 0.585s'),
        'Lunge animations must be 0.585s'
      );
    });

    test('BattlefieldScreen attack choreography impact timeouts are scaled ~30% slower', () => {
      const screenPath = path.resolve(process.cwd(), 'src/ui/screens/BattlefieldScreen.tsx');
      const content = fs.readFileSync(screenPath, 'utf8');

      // Confirms scaled AI impact contact (~260ms vs original 200ms)
      assert.ok(
        content.includes('260'),
        'AI strike contact impact timeout must be scaled to ~260ms'
      );

      // Confirms release execution lock (~850ms vs original 650ms)
      assert.ok(
        content.includes('850'),
        'AI execution lock release timeout must be scaled to ~850ms'
      );

      // Confirms player attack contact (~240ms vs original 180ms)
      assert.ok(
        content.includes('240'),
        'Player attack contact timeout must be scaled to ~240ms'
      );
    });
  });

});
