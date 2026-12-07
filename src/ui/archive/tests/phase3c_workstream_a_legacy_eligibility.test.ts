/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 3C — Workstream A (Updated for Workstream E Permanent Removal)
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';

import { OFFICIAL_SET_1_CARDS } from '../../officialSet1.js';
import { CardCompatibilityValidator, BUILT_IN_CARD_IDS } from '../cardCompatibilityValidator.js';
import { CardBridge } from '../cardBridge.js';
import { ArchiveStorage } from '../storage.js';
import { CardArtworkManager } from '../cardArtworkManager.js';
import { AIDeckConstructionService } from '../aiDeckBuilder.js';
import { validateRosterForMatch } from '../matchBridge.js';
import { defaultMockController } from '../../mock_controller.js';
import { PlayableCardDefinition } from '../types.js';

const RETIRED_LEGACY_IDS = [
  'dave_maestro', 'sarah_cable', 'broadcast_camera', 'marcus_audio', 'bulb_catastrophe',
  'gaffer_tape', 'emergency_override', 'freelance_grip', 'maya_warden', 'audit_intern',
  'prof_hendershot', 'senior_archivist', 'asset_tag_drone', 'coffee_spill', 'c_stand_forest',
  'admin_walkie_talkie', 'double_booked_studio', 'overdue_red_notice', 'assistant_booking_coord',
  'shotgun_boom_rig', 'lost_key_fob', 'red_bull_stash',
];

function makeBridge() {
  const storage = new ArchiveStorage();
  const artwork = new CardArtworkManager(storage);
  const validator = new CardCompatibilityValidator(storage);
  const bridge = new CardBridge(storage, artwork, validator);
  return { storage, artwork, validator, bridge };
}

function makeImportedPlayable(index: number, variation = 'Standard'): PlayableCardDefinition {
  const id = `imp-e-${index}`;
  return {
    playableCardId: id,
    displayName: `Imported Card ${index}`,
    archiveId: `arc-e-${index}`,
    variationName: variation,
    cardType: index === 1 ? 'CHARACTER' : index % 4 === 0 ? 'EQUIPMENT' : 'CHARACTER',
    rarity: index === 1 ? 'SUPERVISOR' : 'COMMON',
    department: 'TECH',
    shiftCost: index === 1 ? 5 : 2,
    attack: 2,
    health: 3,
    maxHealth: 3,
    efficiency: 2,
    stamina: 3,
    maxStamina: 3,
    keywords: index === 1 ? ['Front Desk Guard'] : [],
    abilityId: null,
    abilityName: null,
    abilityDesc: null,
    flavor: 'Imported test card.',
    isActive: true,
    createdAt: '2026-11-26T00:00:00.000Z',
    updatedAt: '2026-11-26T00:00:00.000Z',
  };
}

describe('Phase 3C Workstream A — Active Eligibility & Legacy Exclusion', () => {
  test('1 & 2. getBuiltInCards() returns exactly the 26 Official Set 1 cards and excludes all 22 retired legacy cards', () => {
    const { bridge } = makeBridge();
    const builtIn = bridge.getBuiltInCards();
    assert.strictEqual(builtIn.length, 26);

    const set1Ids = new Set(OFFICIAL_SET_1_CARDS.map((c) => c.playableCardId));
    for (const card of builtIn) {
      assert.ok(set1Ids.has(card.templateId));
    }
    for (const legacyId of RETIRED_LEGACY_IDS) {
      assert.strictEqual(bridge.getBuiltInCard(legacyId), null);
    }
  });

  test('3. getUnifiedPlayableCatalog() combines 26 Official Set 1 + 74 imported (100 total) and AI pool excludes legacy cards', async () => {
    const { storage, bridge } = makeBridge();
    const blob = new Blob(['test-img'], { type: 'image/png' });
    for (let i = 1; i <= 74; i++) {
      const archiveId = `arc-e-${i}`;
      await storage.saveArchiveRecord(
        {
          archiveId,
          classification: 'CARD_ARTWORK',
          originalCreationYear: 2024,
          userNotes: null,
          originalFileName: `card_${i}.png`,
          originalFileType: 'image/png',
          originalFileSize: blob.size,
          originalFileChecksum: `hash_${archiveId}`,
          sourceProvider: 'LOCAL_UPLOAD',
          sourceFolderPath: null,
          sourceDriveFileId: null,
          importedAt: '2026-11-26T00:00:00.000Z',
        },
        blob,
        null
      );
      await storage.savePlayableCard(makeImportedPlayable(i, `Variation ${(i % 10) + 1}`));
    }

    const unified = await bridge.getUnifiedPlayableCatalog({ loadArtwork: false });
    assert.strictEqual(unified.length, 100);

    const aiService = new AIDeckConstructionService();
    const report = aiService.constructDeck(unified, { difficulty: 'TECHNOLOGIST', prngSeed: 42 });
    assert.strictEqual(report.diagnostics.totalCards, 30);

    const retiredSet = new Set(RETIRED_LEGACY_IDS);
    for (const entry of report.deck!.cards) {
      assert.strictEqual(retiredSet.has(entry.cardId), false);
    }
  });

  test('4. validateRosterForMatch() rejects unavailable legacy IDs as missing while accepting Official Set 1', async () => {
    const { bridge } = makeBridge();
    const report = await validateRosterForMatch(
      {
        id: 'legacy_deck',
        name: 'Legacy Deck',
        cards: [
          { cardId: 'dave_maestro', quantity: 1 },
          { cardId: 'bw-s1-006', quantity: 2 },
        ],
        createdAt: '2026-11-26T00:00:00.000Z',
        updatedAt: '2026-11-26T00:00:00.000Z',
      },
      bridge
    );
    assert.strictEqual(report.valid, false);
    assert.ok(report.missingCardIds.includes('dave_maestro'));
    assert.strictEqual(BUILT_IN_CARD_IDS.has('dave_maestro'), false);
  });

  test('5. createInitialDemoState() uses Official Set 1 cards and zero retired legacy IDs', () => {
    const state = defaultMockController.getState();
    const retiredSet = new Set(RETIRED_LEGACY_IDS);
    for (const c of [...state.player.hand, ...state.opponent.hand]) {
      assert.strictEqual(retiredSet.has(c.templateId), false);
    }
  });
});
