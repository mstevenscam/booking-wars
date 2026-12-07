/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 3C — Workstream E: Permanent Legacy Removal Verification Suite
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';

import { ArchiveStorage } from '../storage.js';
import { CardArtworkManager } from '../cardArtworkManager.js';
import { CardCompatibilityValidator, BUILT_IN_CARD_IDS } from '../cardCompatibilityValidator.js';
import { CardBridge } from '../cardBridge.js';
import {
  SavedDeckService,
  MemoryKeyValueStore,
  STARTER_DECK_ID,
  createDefaultStarterDeck,
} from '../savedDeckService.js';
import { createStandardComplianceRoster, validateRosterForMatch } from '../matchBridge.js';
import { AIDeckConstructionService } from '../aiDeckBuilder.js';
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

function makeImportedPlayable(index: number): PlayableCardDefinition {
  const id = `play-imported-e-${index}`;
  return {
    playableCardId: id,
    displayName: `Imported Card ${index}`,
    archiveId: `arc-e-${index}`,
    variationName: index % 2 === 0 ? 'Standard' : 'Promo Foil',
    cardType: 'CHARACTER',
    rarity: 'COMMON',
    department: 'TECH',
    shiftCost: 2,
    attack: 2,
    health: 3,
    maxHealth: 3,
    efficiency: 2,
    stamina: 3,
    maxStamina: 3,
    keywords: [],
    abilityId: null,
    abilityName: null,
    abilityDesc: null,
    flavor: 'Imported test card.',
    isActive: true,
    createdAt: '2026-11-26T00:00:00.000Z',
    updatedAt: '2026-11-26T00:00:00.000Z',
  };
}

describe('Phase 3C Workstream E — Permanent Legacy Removal', () => {
  test('1. Active built-in catalog is strictly 26 Official Set 1 cards and getLegacyBuiltInCard is permanently removed', () => {
    const { bridge } = makeBridge();
    const builtIn = bridge.getBuiltInCards();
    assert.strictEqual(builtIn.length, 26);

    for (const card of builtIn) {
      assert.ok(card.templateId.startsWith('bw-s1-'), `Unexpected built-in ID: ${card.templateId}`);
    }
    for (const legacyId of RETIRED_LEGACY_IDS) {
      assert.strictEqual(bridge.getBuiltInCard(legacyId), null, `Retired card ${legacyId} must not resolve`);
    }
    assert.strictEqual((bridge as any).getLegacyBuiltInCard, undefined, 'getLegacyBuiltInCard must be removed');
    assert.strictEqual(BUILT_IN_CARD_IDS.size, 26);
    assert.strictEqual(BUILT_IN_CARD_IDS.has('dave_maestro'), false);
    assert.strictEqual(BUILT_IN_CARD_IDS.has('bw-c-001'), false);
    assert.strictEqual(BUILT_IN_CARD_IDS.has('bw-s1-001'), true);
  });

  test('2. Unified catalog with 74 imported playable definitions equals exactly 100 active cards', async () => {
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
      await storage.savePlayableCard(makeImportedPlayable(i));
    }

    const unified = await bridge.getUnifiedPlayableCatalog({ loadArtwork: false });
    assert.strictEqual(unified.length, 100, 'Unified catalog must contain 26 Official + 74 Imported = 100');
  });

  test('3. SavedDeckService.resolveDeck treats unavailable/retired/play-* IDs as missingEntries without LEGACY_CARD_LIBRARY fallback', async () => {
    const { bridge } = makeBridge();
    const store = new MemoryKeyValueStore();
    const service = new SavedDeckService(store, true);

    const deck = service.saveDeck({
      id: 'deck_old_mixed',
      name: 'Old Mixed Deck',
      cards: [
        { cardId: 'dave_maestro', quantity: 1 },
        { cardId: 'play-1794936333201-6c73d', quantity: 2 },
        { cardId: 'bw-s1-006', quantity: 2 },
      ],
    });

    const resolution = service.resolveDeck(deck, bridge.getBuiltInCards());
    assert.strictEqual((resolution as any).retiredEntries, undefined, 'retiredEntries must be removed');
    assert.strictEqual(resolution.missingEntries.length, 2);
    assert.deepStrictEqual(
      resolution.missingEntries.map((m) => m.cardId),
      ['dave_maestro', 'play-1794936333201-6c73d']
    );
    assert.strictEqual(resolution.resolvedCards.length, 1);
    assert.strictEqual(resolution.isComplete, false);

    // Starter reset still restores starter_deck_av_crew cleanly
    const resetRes = service.resetStarterDeckToCurrent(STARTER_DECK_ID);
    assert.strictEqual(resetRes.success, true);
    assert.deepStrictEqual(service.getDeck(STARTER_DECK_ID)!.cards, createDefaultStarterDeck().cards);

    // validateRosterForMatch rejects unavailable IDs via missingCardIds
    const report = await validateRosterForMatch(deck, bridge);
    assert.strictEqual(report.valid, false);
    assert.ok(report.missingCardIds.includes('dave_maestro'));
    assert.ok(report.missingCardIds.includes('play-1794936333201-6c73d'));
  });

  test('4. Standard match roster and AI deck construction contain zero retired legacy IDs', async () => {
    const { bridge } = makeBridge();
    const retiredSet = new Set(RETIRED_LEGACY_IDS);

    const complianceRoster = createStandardComplianceRoster(bridge);
    assert.strictEqual(complianceRoster.length, 30);
    for (const def of complianceRoster) {
      assert.strictEqual(retiredSet.has(def.id), false);
    }

    const aiService = new AIDeckConstructionService();
    const aiReport = aiService.constructDeck(bridge.getBuiltInCards(), {
      difficulty: 'TECHNOLOGIST',
      prngSeed: 20261126,
    });
    assert.strictEqual(aiReport.diagnostics.totalCards, 30);
    for (const entry of aiReport.deck!.cards) {
      assert.strictEqual(retiredSet.has(entry.cardId), false);
    }
  });
});
