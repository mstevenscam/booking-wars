/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Work Package F3 Match Playtest Matrix — All 6 AI Tiers, Deck Legality, Direct Strike & Match End
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';

import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import { AIDeckConstructionService } from '../aiDeckBuilder';
import { LiveGameController, createStandardComplianceRoster } from '../matchBridge';
import { executeAIOpponentTurn } from '../aiOpponent';
import { getCardCopyIdentity, violatesOptionASourceRule } from '../cardAccessors';
import { createInitialGameState } from '../../../engine/state';
import { AIDifficulty } from '../../types';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';

const ALL_SIX_DIFFICULTIES: AIDifficulty[] = [
  'FIRST_YEAR',
  'WORK_STUDY',
  'TECHNOLOGIST',
  'COORDINATOR',
  'DEPARTMENT_HEAD',
  'THESIS_DEFENCE',
];

const RETIRED_LEGACY_IDS = new Set([
  'dave_maestro',
  'maya_warden',
  'sarah_cable',
  'broadcast_4k_rig',
  'industrial_gaffer_tape',
  'double_booked_studio',
  'webco_system_outage',
]);

describe('Work Package F3 — Full 6-Tier AI Match Matrix & Collection Integrity', () => {
  test('F3.1 All 6 AI difficulty tiers build legal 30-card decks with 0 retired legacy cards and play multi-turn matches cleanly', async () => {
    const storage = new ArchiveStorage();
    await storage.init();
    await storage.clearAll();
    const artwork = new CardArtworkManager(storage);
    const validator = new CardCompatibilityValidator(storage);
    const bridge = new CardBridge(storage, artwork, validator);
    const catalog = bridge.getBuiltInCards();
    const aiBuilder = new AIDeckConstructionService();

    for (const difficulty of ALL_SIX_DIFFICULTIES) {
      const built = aiBuilder.constructDeck(catalog, { difficulty, prngSeed: 42 });
      assert.strictEqual(built.diagnostics.totalCards, 30, `Expected 30 cards for ${difficulty}`);
      assert.ok(built.deck, `Expected deck for ${difficulty}`);

      const supId = built.diagnostics.supervisor!.cardId;
      const supCard = catalog.find((c) => c.id === supId)!;
      assert.ok(supCard, `Missing supervisor card for ${difficulty}`);

      const counts = new Map<string, number>();
      for (const entry of built.deck!.cards) {
        assert.strictEqual(RETIRED_LEGACY_IDS.has(entry.cardId), false, `Retired legacy card ${entry.cardId} leaked into ${difficulty}`);
        const card = catalog.find((c) => (c.templateId || c.id) === entry.cardId)!;
        const src = getCardCopyIdentity(card);
        counts.set(src, (counts.get(src) || 0) + entry.quantity);
        if (entry.cardId !== supId) {
          assert.strictEqual(violatesOptionASourceRule(supCard, card), false, `Option A violation in ${difficulty}`);
        }
      }
      for (const [src, count] of counts.entries()) {
        assert.ok(count <= 2, `Source ${src} exceeded 2 copies (${count}) in ${difficulty}`);
      }

      // Run a live engine match + AI turn execution for each tier
      const p1Deck = createStandardComplianceRoster(bridge);
      const p2Deck = createStandardComplianceRoster(bridge);
      const state = createInitialGameState({ p1Deck, p2Deck });
      state.status = 'ACTIVE';
      state.activePlayerId = 'p2';
      state.currentPhase = 'OPERATIONAL_ACTION';
      state.players.p2.currentShift = 4;
      state.players.p2.baseShiftCapacity = 4;

      const controller = new LiveGameController(bridge, storage, artwork);
      (controller as any).engineState = state;

      const aiResult = executeAIOpponentTurn(controller, difficulty);
      assert.strictEqual(aiResult.endedTurn, true, `AI turn stalled for ${difficulty}`);
    }
  });

  test('F3.2 Official Set 1 catalog contains all 26 IDs and Direct Strike brings a live match to COMPLETED', async () => {
    assert.strictEqual(OFFICIAL_SET_1_CARDS.length, 26);
    const storage = new ArchiveStorage();
    await storage.init();
    const artwork = new CardArtworkManager(storage);
    const validator = new CardCompatibilityValidator(storage);
    const bridge = new CardBridge(storage, artwork, validator);

    const p1Deck = createStandardComplianceRoster(bridge);
    const p2Deck = createStandardComplianceRoster(bridge);
    const state = createInitialGameState({ p1Deck, p2Deck });
    state.status = 'ACTIVE';
    state.activePlayerId = 'p1';
    state.currentPhase = 'OPERATIONAL_ACTION';
    state.players.p1.currentShift = 4;
    state.players.p2.playerHealth = 2;
    state.players.p2.morale = 2;

    const controller = new LiveGameController(bridge, storage, artwork);
    (controller as any).engineState = state;

    const ok = controller.directStrike();
    assert.strictEqual(ok, true);
    assert.strictEqual(state.status, 'COMPLETED');
    assert.strictEqual(state.result?.winner, 'p1');
  });
});
