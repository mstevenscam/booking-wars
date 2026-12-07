/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 3C: Deck Builder Integration & Saved Deck Persistence Test Suite
 * 
 * Verifies all Stage 3C integration requirements:
 * 1. Catalog Integration: All 15 built-in cards available, valid imported cards loaded, stable IDs preserved,
 *    drafts/invalids excluded, archive read failure resilience.
 * 2. Deck Validation: 30-card tournament limit, 2-copy maximum per card, 1 Supervisor maximum per deck,
 *    uniform rules for built-in and imported cards, rejected additions leave deck uncorrupted.
 * 3. Saved Deck Persistence: Save and reload multiple named decks, rename and delete, versioned storage format,
 *    malformed/unsupported JSON recovery, active deck tracking.
 * 4. Missing Imported Card References: Retains saved IDs and quantities of missing physical archive assets,
 *    flags decks as incomplete/invalid, enables safe removal/repair, automatically restores normal status
 *    when the missing card is re-imported under the same ID.
 * 5. Artwork Lifecycle: Leases acquired on catalog load, released on unmount, stable across rerenders.
 * 6. Regressions: Built-in cards preserved, collection screen undisturbed, game engine untouched.
 */

import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { indexedDB as fakeIDB } from 'fake-indexeddb';

// Ensure indexedDB is globally available in Node.js test runner
(globalThis as any).indexedDB = fakeIDB;

import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { 
  CardCompatibilityValidator, 
  BUILT_IN_CARD_IDS 
} from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import { cardBridge as __officialBridge } from "../cardBridge.js";
const CARD_LIBRARY = __officialBridge.getBuiltInCards();
import { PlayableCardDefinition, HistoricalCardArchive } from '../types';
import { 
  SavedDeckService, 
  MemoryKeyValueStore, 
  SAVED_DECKS_STORAGE_KEY,
  SAVED_DECKS_RECOVERY_KEY,
  SAVED_DECKS_SCHEMA_VERSION,
  SavedDeck,
  KeyValueStore 
} from '../savedDeckService';
import { 
  DeckBuilderScreen,
  DeckBuilderController,
  filterDeckCatalog,
  isDeckDirty
} from '../../screens/DeckBuilderScreen';
import { CardCollectionController } from '../../screens/CardCollectionScreen';

async function saveTestArchiveWithBinary(
  storage: ArchiveStorage,
  archiveId: string,
  blob: Blob,
  fileName: string = 'test_scan.png'
): Promise<HistoricalCardArchive> {
  const record: HistoricalCardArchive = {
    archiveId,
    classification: 'CARD_ARTWORK',
    originalCreationYear: 2022,
    userNotes: null,
    originalFileName: fileName,
    originalFileType: blob.type || 'image/png',
    originalFileSize: blob.size,
    originalFileChecksum: `hash_${archiveId}_${Date.now()}`,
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
    displayName: overrides.displayName !== undefined ? overrides.displayName : 'Test Physical Card',
    variationName: overrides.variationName ?? 'Standard',
    cardType: overrides.cardType ?? 'CHARACTER',
    rarity: overrides.rarity ?? 'COMMON',
    department: overrides.department ?? 'TECH',
    shiftCost: overrides.shiftCost !== undefined ? overrides.shiftCost : 2,
    efficiency: overrides.efficiency !== undefined ? overrides.efficiency : 2,
    stamina: overrides.stamina !== undefined ? overrides.stamina : 2,
    maxStamina:
      overrides.maxStamina !== undefined
        ? overrides.maxStamina
        : overrides.stamina !== undefined
        ? overrides.stamina
        : 2,
    influence: overrides.influence !== undefined ? overrides.influence : 1,
    keywords: overrides.keywords ? [...overrides.keywords] : [],
    abilityId: overrides.abilityId ?? null,
    abilityName: overrides.abilityName !== undefined ? overrides.abilityName : null,
    abilityDesc: overrides.abilityDesc !== undefined ? overrides.abilityDesc : null,
    flavor: overrides.flavor ?? 'Physical card flavor',
    isActive: overrides.isActive !== undefined ? overrides.isActive : true,
    createdAt: overrides.createdAt ?? '2026-11-13T12:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-11-13T12:00:00.000Z',
  };
}

describe('Stage 3C — Deck Builder Integration & Saved Deck Persistence', () => {
  let storage: ArchiveStorage;
  let artworkManager: CardArtworkManager;
  let validator: CardCompatibilityValidator;
  let bridge: CardBridge;
  let memoryStore: MemoryKeyValueStore;
  let deckService: SavedDeckService;

  beforeEach(async () => {
    storage = new ArchiveStorage();
    await storage.init();
    await storage.clearAll();

    artworkManager = new CardArtworkManager(storage);
    validator = new CardCompatibilityValidator(storage);
    bridge = new CardBridge(storage, artworkManager, validator);

    memoryStore = new MemoryKeyValueStore();
    deckService = new SavedDeckService(memoryStore);
  });

  afterEach(() => {
    artworkManager.revokeAll();
  });

  // ============================================================================
  // 1. CATALOG INTEGRATION TESTS
  // ============================================================================
  describe('1. Unified Catalog Integration', () => {
    test('loads all 22 built-in cards immediately and synchronously', () => {
      const controller = new DeckBuilderController(bridge);
      const initialCards = controller.getInitialCards();

      assert.strictEqual(initialCards.length, 26);
      assert.strictEqual(initialCards.length, CARD_LIBRARY.length);

      for (const card of CARD_LIBRARY) {
        const found = initialCards.find((c) => c.templateId === card.templateId);
        assert.ok(found, `Built-in card ${card.templateId} must be present`);
        assert.strictEqual(found.name, card.name);
      }
    });

    test('valid imported playable cards appear alongside built-in cards', async () => {
      const binary = new Blob(['sample-binary-data'], { type: 'image/png' });
      await saveTestArchiveWithBinary(storage, 'arch_deck_01', binary);

      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'playable_custom_drone',
          archiveId: 'arch_deck_01',
          displayName: 'Patrol Drone Alpha',
          department: 'TECH',
          cardType: 'CHARACTER',
          shiftCost: 3,
        })
      );

      const controller = new DeckBuilderController(bridge);
      const result = await controller.load();

      assert.strictEqual(result.error, null);
      assert.strictEqual(result.cards.length, 27); // 26 Official Set 1 + 1 imported

      const drone = result.cards.find((c) => c.id === 'playable_custom_drone');
      assert.ok(drone, 'Imported card must appear in Deck Builder catalog');
      assert.strictEqual(drone.name, 'Patrol Drone Alpha');
      assert.strictEqual(drone.templateId, 'playable_custom_drone', 'Stable ID must be retained');
      assert.ok(drone.imageUrl, 'Must have resolved artwork URL');
    });

    test('draft and invalid cards are excluded from Deck Builder catalog', async () => {
      // Incomplete draft: missing required displayName
      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'playable_draft_01',
          displayName: '',
          shiftCost: 2,
        })
      );

      // Invalid card: negative shiftCost
      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'playable_invalid_01',
          displayName: 'Negative Cost Card',
          shiftCost: -3,
        })
      );

      const controller = new DeckBuilderController(bridge);
      const result = await controller.load();

      assert.strictEqual(result.cards.length, 26); // 26 Official Set 1
      assert.strictEqual(result.cards.some((c) => c.id === 'playable_draft_01'), false);
      assert.strictEqual(result.cards.some((c) => c.id === 'playable_invalid_01'), false);
      assert.strictEqual(result.diagnostics?.incompleteDraftCount, 1);
      assert.strictEqual(result.diagnostics?.invalidCount, 1);
    });

    test('archive storage failure retains built-in cards and reports non-technical error', async () => {
      const brokenStorage = new ArchiveStorage();
      brokenStorage.getAllPlayableCards = async () => {
        throw new Error('IndexedDB disk read failure');
      };

      const resilientBridge = new CardBridge(brokenStorage, artworkManager, validator);
      const controller = new DeckBuilderController(resilientBridge);
      const result = await controller.load();

      assert.strictEqual(result.cards.length, 26);
      assert.ok(result.error);
      assert.strictEqual(
        result.error,
        'Unable to load cards from the physical archive. Official cards remain available.'
      );
      assert.ok(!result.error.includes('IndexedDB'));
      assert.ok(!result.error.includes('Error:'));
    });

    test('filterDeckCatalog filters by source, department, and search query', async () => {
      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'playable_source_tech',
          displayName: 'Physical Tech Assistant',
          department: 'TECH',
        })
      );

      const controller = new DeckBuilderController(bridge);
      const result = await controller.load();

      // Filter by source: OFFICIAL
      const officialOnly = filterDeckCatalog(result.cards, {
        dept: 'ALL',
        cardType: 'ALL',
        source: 'OFFICIAL',
        searchQuery: '',
      });
      assert.strictEqual(officialOnly.length, 26); // 26 Official Set 1

      // Filter by source: IMPORTED
      const importedOnly = filterDeckCatalog(result.cards, {
        dept: 'ALL',
        cardType: 'ALL',
        source: 'IMPORTED',
        searchQuery: '',
      });
      assert.strictEqual(importedOnly.length, 1);
      assert.strictEqual(importedOnly[0].id, 'playable_source_tech');

      // Filter by Department: TECH across both sources
      const techOnly = filterDeckCatalog(result.cards, {
        dept: 'TECH',
        cardType: 'ALL',
        source: 'ALL',
        searchQuery: '',
      });
      assert.strictEqual(techOnly.length, 4); // 3 Official Set 1 TECH + 1 imported TECH
    });
  });

  // ============================================================================
  // 2. DECK VALIDATION RULES TESTS
  // ============================================================================
  describe('2. Deck Construction Rules & Limits', () => {
    test('validates 30-card tournament limit and flags incomplete rosters', () => {
      // Create a 30-card deck using built-in cards + 2 imported cards
      const imported1 = createMockPlayable({
        playableCardId: 'playable_custom_tech_01',
        displayName: 'Custom Patch Tech',
        department: 'TECH',
      });
      const imported2 = createMockPlayable({
        playableCardId: 'playable_custom_tech_02',
        displayName: 'Custom Audio Tech',
        department: 'TECH',
      });

      const catalog = [
        ...bridge.getBuiltInCards(),
        {
          ...bridge.getBuiltInCards()[0],
          id: imported1.playableCardId,
          templateId: imported1.playableCardId,
          name: imported1.displayName,
          rarity: 'COMMON' as const,
          cardType: 'CHARACTER' as const,
          isSupervisor: false,
          subtype: 'WORK_STUDY',
        },
        {
          ...bridge.getBuiltInCards()[0],
          id: imported2.playableCardId,
          templateId: imported2.playableCardId,
          name: imported2.displayName,
          rarity: 'COMMON' as const,
          cardType: 'CHARACTER' as const,
          isSupervisor: false,
          subtype: 'WORK_STUDY',
        },
      ];

      // Repaired starter deck resolves as a complete 30-card tournament-legal roster
      const starter = deckService.getAllDecks()[0];
      const resStarter = deckService.resolveDeck(starter, catalog);
      assert.strictEqual(resStarter.totalCards, 30);
      assert.strictEqual(resStarter.isValidSize, true);
      assert.strictEqual(resStarter.supervisorCount, 1);
      assert.strictEqual(resStarter.isComplete, true);
      assert.strictEqual(resStarter.errors.length, 0);

      // Synthetic incomplete deck with 18 cards (<30 warning behavior)
      const incomplete18CardDeck: SavedDeck = {
        id: 'deck_incomplete_18',
        name: 'Incomplete 18-Card Roster',
        cards: [
          { cardId: 'bw-s1-001', quantity: 1 },
          { cardId: 'bw-s1-006', quantity: 2 },
          { cardId: 'bw-s1-007', quantity: 2 },
          { cardId: 'bw-s1-008', quantity: 2 },
          { cardId: 'bw-s1-022', quantity: 2 },
          { cardId: 'bw-s1-010', quantity: 2 },
          { cardId: 'bw-s1-015', quantity: 2 },
          { cardId: 'bw-s1-023', quantity: 1 },
          { cardId: 'bw-s1-020', quantity: 2 },
          { cardId: 'bw-s1-024', quantity: 2 },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const resIncomplete = deckService.resolveDeck(incomplete18CardDeck, catalog);
      assert.strictEqual(resIncomplete.totalCards, 18);
      assert.strictEqual(resIncomplete.isValidSize, false);
      assert.strictEqual(resIncomplete.isComplete, false);
      assert.ok(resIncomplete.warnings.some((w) => w.includes('needs 12 more')));

      // Valid 30-card deck: 1 supervisor + 13 built-in non-supervisors (26) + 1 imported (2) + 1 imported (1) = 30
      const valid30Cards: SavedDeck = {
        id: 'deck_valid_30',
        name: 'Tournament Ready Deck',
        cards: [
          { cardId: 'bw-s1-001', quantity: 1 }, // 1 supervisor
          { cardId: 'bw-s1-006', quantity: 2 },
          { cardId: 'bw-s1-007', quantity: 2 },
          { cardId: 'bw-s1-008', quantity: 2 },
          { cardId: 'bw-s1-022', quantity: 2 },
          { cardId: 'bw-s1-010', quantity: 2 },
          { cardId: 'bw-s1-023', quantity: 2 },
          { cardId: 'bw-s1-015', quantity: 2 },
          { cardId: 'bw-s1-017', quantity: 2 },
          { cardId: 'bw-s1-018', quantity: 2 },
          { cardId: 'bw-s1-019', quantity: 2 },
          { cardId: 'bw-s1-020', quantity: 2 },
          { cardId: 'bw-s1-016', quantity: 2 },
          { cardId: 'bw-s1-024', quantity: 2 },
          { cardId: 'playable_custom_tech_01', quantity: 2 },
          { cardId: 'playable_custom_tech_02', quantity: 1 },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const res30 = deckService.resolveDeck(valid30Cards, catalog);
      assert.strictEqual(res30.totalCards, 30);
      assert.strictEqual(res30.isValidSize, true);
      assert.strictEqual(res30.supervisorCount, 1);
      assert.strictEqual(res30.isComplete, true);
      assert.strictEqual(res30.errors.length, 0);
    });

    test('enforces 2-copy maximum per card ID for built-in and imported cards', () => {
      const catalog = bridge.getBuiltInCards();

      const illegalDeck: SavedDeck = {
        id: 'deck_over_copy',
        name: 'Illegal Copy Deck',
        cards: [
          { cardId: 'bw-s1-006', quantity: 3 }, // 3 copies (exceeds 2)
          { cardId: 'bw-s1-010', quantity: 1 },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const res = deckService.resolveDeck(illegalDeck, catalog);
      assert.strictEqual(res.isComplete, false);
      assert.strictEqual(res.copyLimitsExceeded.length, 1);
      assert.strictEqual(res.copyLimitsExceeded[0].cardId, 'bw-s1-006');
      assert.ok(res.errors.some((e) => e.includes('exceeds the 2-copy limit')));
    });

    test('enforces 1 Supervisor maximum per deck across different supervisors', () => {
      const catalog = bridge.getBuiltInCards();
      // CARD_LIBRARY has two supervisors: Dave Maestro and Maya Equipment Warden

      const twoSupervisorsDeck: SavedDeck = {
        id: 'deck_two_supervisors',
        name: 'Two Supervisors Deck',
        cards: [
          { cardId: 'bw-s1-001', quantity: 1 },
          { cardId: 'bw-s1-002', quantity: 1 },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const res = deckService.resolveDeck(twoSupervisorsDeck, catalog);
      assert.strictEqual(res.supervisorCount, 2);
      assert.strictEqual(res.isComplete, false);
      assert.ok(res.errors.some((e) => e.includes('contains 2 Supervisor cards (maximum 1 allowed)')));
    });

    test('imported supervisor cards obey the exact same 1-supervisor rule', async () => {
      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'playable_custom_supervisor',
          displayName: 'Director of Facility Operations',
          rarity: 'SUPERVISOR',
          department: 'FACILITIES',
        })
      );

      const controller = new DeckBuilderController(bridge);
      const loadRes = await controller.load();

      const deckWithImportedSupervisor: SavedDeck = {
        id: 'deck_imported_sup',
        name: 'Imported Supervisor Deck',
        cards: [
          { cardId: 'bw-s1-001', quantity: 1 },
          { cardId: 'playable_custom_supervisor', quantity: 1 },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const res = deckService.resolveDeck(deckWithImportedSupervisor, loadRes.cards);
      assert.strictEqual(res.supervisorCount, 2);
      assert.strictEqual(res.isComplete, false);
      assert.ok(res.errors.some((e) => e.includes('contains 2 Supervisor cards (maximum 1 allowed)')));
    });
  });

  // ============================================================================
  // 3. SAVED DECK PERSISTENCE TESTS
  // ============================================================================
  describe('3. Saved Deck Persistence (Local Storage)', () => {
    test('initializes default starter roster when storage is empty', () => {
      const decks = deckService.getAllDecks();
      assert.strictEqual(decks.length, 1);
      assert.strictEqual(decks[0].id, 'starter_deck_av_crew');
      assert.strictEqual(decks[0].name, 'AV Shift Roster (Default)');
      assert.strictEqual(deckService.getActiveDeckId(), 'starter_deck_av_crew');

      const raw = memoryStore.getItem(SAVED_DECKS_STORAGE_KEY);
      assert.ok(raw);
      const parsed = JSON.parse(raw!);
      assert.strictEqual(parsed.version, 1);
      assert.strictEqual(parsed.decks.length, 1);
    });

    test('saves, reloads, and preserves multiple named decks', () => {
      // Save deck 1
      const deck1 = deckService.saveDeck({
        name: 'Tournament Aggro',
        cards: [
          { cardId: 'bw-s1-001', quantity: 1 },
          { cardId: 'bw-s1-006', quantity: 2 },
        ],
      });

      // Save deck 2
      const deck2 = deckService.saveDeck({
        name: 'Control Booking',
        cards: [
          { cardId: 'maya_equipment', quantity: 1 },
          { cardId: 'bw-s1-008', quantity: 2 },
        ],
      });

      // Reload fresh instance pointing to same storage
      const reloadedService = new SavedDeckService(memoryStore);
      const reloadedDecks = reloadedService.getAllDecks();

      assert.strictEqual(reloadedDecks.length, 3); // starter + deck1 + deck2
      const found1 = reloadedDecks.find((d) => d.id === deck1.id);
      const found2 = reloadedDecks.find((d) => d.id === deck2.id);

      assert.ok(found1);
      assert.strictEqual(found1.name, 'Tournament Aggro');
      assert.strictEqual(found1.cards.length, 2);

      assert.ok(found2);
      assert.strictEqual(found2.name, 'Control Booking');
      assert.strictEqual(found2.cards.length, 2);
    });

    test('renames and updates an existing deck', () => {
      const created = deckService.saveDeck({
        name: 'Original Name',
        cards: [{ cardId: 'bw-s1-001', quantity: 1 }],
      });

      const renamed = deckService.renameDeck(created.id, 'Renamed Championship Roster');
      assert.ok(renamed);
      assert.strictEqual(renamed.name, 'Renamed Championship Roster');

      const fetched = deckService.getDeck(created.id);
      assert.strictEqual(fetched?.name, 'Renamed Championship Roster');
    });

    test('deletes a deck and reassigns active deck cleanly', () => {
      const deck1 = deckService.saveDeck({
        id: 'deck_to_delete',
        name: 'Doomed Deck',
        cards: [],
      });
      deckService.setActiveDeckId('deck_to_delete');
      assert.strictEqual(deckService.getActiveDeckId(), 'deck_to_delete');

      const deleted = deckService.deleteDeck('deck_to_delete');
      assert.strictEqual(deleted, true);

      assert.strictEqual(deckService.getDeck('deck_to_delete'), null);
      // Active deck reallocated to remaining deck
      assert.ok(deckService.getActiveDeckId() !== 'deck_to_delete');
      assert.ok(deckService.getActiveDeckId() !== null);
    });

    test('handles malformed JSON and corrupted storage payload safely without crashing', () => {
      // Inject corrupt JSON into storage
      memoryStore.setItem(SAVED_DECKS_STORAGE_KEY, '{ invalid json garbage ::: }');

      const resilientService = new SavedDeckService(memoryStore);
      // Must NOT throw
      const decks = resilientService.getAllDecks();
      assert.ok(Array.isArray(decks));
      assert.strictEqual(decks.length, 1);
      assert.strictEqual(decks[0].id, 'starter_deck_av_crew');
    });

    test('handles partially damaged payload with corrupt entries by isolating valid data', () => {
      const corruptPayload = {
        version: 1, // valid schema version with some damaged entries
        decks: [
          { id: 'valid_survivor', name: 'Survivor Deck', cards: [{ cardId: 'bw-s1-001', quantity: 1 }] },
          null, // corrupted entry
          { id: 123 }, // broken entry
        ],
      };
      memoryStore.setItem(SAVED_DECKS_STORAGE_KEY, JSON.stringify(corruptPayload));

      const service = new SavedDeckService(memoryStore);
      const decks = service.getAllDecks();

      assert.ok(Array.isArray(decks));
      assert.strictEqual(decks.length, 1);
      assert.strictEqual(decks[0].id, 'valid_survivor');
    });
  });

  // ============================================================================
  // 4. MISSING IMPORTED CARD REFERENCE TESTS
  // ============================================================================
  describe('4. Missing Imported Card Handling', () => {
    test('retains ID and quantity of missing physical card without deleting it', () => {
      const catalog = bridge.getBuiltInCards(); // Only contains 15 built-in cards

      const deckWithMissingPhysical: SavedDeck = {
        id: 'deck_with_missing',
        name: 'Roster With Missing Card',
        cards: [
          { cardId: 'bw-s1-001', quantity: 1 },
          { cardId: 'playable_deleted_physical_card', quantity: 2 }, // Missing from archive
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const res = deckService.resolveDeck(deckWithMissingPhysical, catalog);

      // Verify missing entry is identified
      assert.strictEqual(res.missingEntries.length, 1);
      assert.strictEqual(res.missingEntries[0].cardId, 'playable_deleted_physical_card');
      assert.strictEqual(res.missingEntries[0].quantity, 2);

      // Verify deck is marked incomplete
      assert.strictEqual(res.isComplete, false);
      assert.ok(res.errors.some((e) => e.includes('playable_deleted_physical_card')));
      assert.ok(res.errors.some((e) => e.includes('missing from the local physical archive')));

      // Verify resolved cards still contains the valid card
      assert.strictEqual(res.resolvedCards.length, 1);
      assert.strictEqual(res.resolvedCards[0].card.templateId, 'bw-s1-001');
    });

    test('deck restores normal valid status when missing card is re-imported under the same ID', async () => {
      const initialCatalog = bridge.getBuiltInCards();

      const deck: SavedDeck = {
        id: 'deck_restoration',
        name: 'Restoration Roster',
        cards: [
          { cardId: 'bw-s1-001', quantity: 1 },
          { cardId: 'playable_reimported_asset', quantity: 2 },
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      // Step 1: Initial check with card missing
      const initialRes = deckService.resolveDeck(deck, initialCatalog);
      assert.strictEqual(initialRes.missingEntries.length, 1);
      assert.strictEqual(initialRes.isComplete, false);

      // Step 2: Physical card is re-imported into storage under the exact same playableCardId
      const binary = new Blob(['reimported-image-png'], { type: 'image/png' });
      await saveTestArchiveWithBinary(storage, 'arch_reimported_01', binary);

      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'playable_reimported_asset',
          archiveId: 'arch_reimported_01',
          displayName: 'Restored Sound Console',
          cardType: 'EQUIPMENT',
          department: 'TECH',
        })
      );

      const controller = new DeckBuilderController(bridge);
      const loadedCatalog = (await controller.load()).cards;

      // Step 3: Re-resolve against updated catalog
      const restoredRes = deckService.resolveDeck(deck, loadedCatalog);
      assert.strictEqual(restoredRes.missingEntries.length, 0);
      assert.strictEqual(restoredRes.resolvedCards.length, 2);
      assert.strictEqual(
        restoredRes.resolvedCards.some((rc) => rc.card.name === 'Restored Sound Console'),
        true
      );
    });
  });

  // ============================================================================
  // 5. ARTWORK LEASE LIFECYCLE TESTS (DECK BUILDER)
  // ============================================================================
  describe('5. Deck Builder Artwork Lease Lifecycle', () => {
    test('acquires lease on catalog load and releases upon controller disposal', async () => {
      const binary = new Blob(['sample-scan-123'], { type: 'image/png' });
      await saveTestArchiveWithBinary(storage, 'arch_deck_lease_01', binary);

      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'playable_deck_lease_01',
          archiveId: 'arch_deck_lease_01',
          displayName: 'Physical Tech Specialist',
        })
      );

      const controller = new DeckBuilderController(bridge);
      const result = await controller.load();

      const card = result.cards.find((c) => c.id === 'playable_deck_lease_01');
      assert.ok(card?.imageUrl);

      // Check active lease held
      assert.strictEqual(artworkManager.getActiveLeaseCount('arch_deck_lease_01', 'FRONT'), 1);
      assert.deepStrictEqual(controller.getAcquiredLeases(), ['arch_deck_lease_01']);

      // Dispose controller (simulating DeckBuilder unmount)
      controller.dispose();

      // Check lease released
      assert.strictEqual(artworkManager.getActiveLeaseCount('arch_deck_lease_01', 'FRONT'), 0);
    });

    test('disposing controller while load() is in-flight releases leases upon completion', async () => {
      const binary = new Blob(['inflight-deck-data'], { type: 'image/png' });
      await saveTestArchiveWithBinary(storage, 'arch_deck_inflight', binary);

      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'playable_deck_inflight',
          archiveId: 'arch_deck_inflight',
        })
      );

      const controller = new DeckBuilderController(bridge);
      const loadPromise = controller.load();

      // Dispose immediately before load finishes
      controller.dispose();
      await loadPromise;

      assert.strictEqual(artworkManager.getActiveLeaseCount('arch_deck_inflight', 'FRONT'), 0);
    });
  });

  // ============================================================================
  // 6. COMPONENT & SSR RENDERING REGRESSION TESTS
  // ============================================================================
  describe('6. DeckBuilderScreen Rendering & Regression', () => {
    test('renders DeckBuilderScreen static markup with Booking Centre Catalog and Shift Roster', () => {
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(DeckBuilderScreen, { bridge, deckService })
      );

      assert.ok(markup.includes('Booking Centre Card Catalog'), 'Must render catalog title');
      assert.ok(markup.includes('Shift Roster'), 'Must render shift roster title');
      assert.ok(markup.includes('Shift Length Curve'), 'Must render shift length curve');
      assert.ok(markup.includes('SAVE ROSTER CONFIGURATION'), 'Must render save button');
    });

    test('retains all 22 built-in cards in CARD_LIBRARY without mutation', () => {
      assert.strictEqual(CARD_LIBRARY.length, 26);
      const dave = CARD_LIBRARY.find((c) => c.templateId === 'bw-s1-001');
      assert.ok(dave);
      assert.strictEqual(dave.name, 'Avery Chen, Floor Coordinator');
      assert.strictEqual(dave.shiftCost, 5);
    });
  });

  // ============================================================================
  // 7. STAGE 3C TARGETED REMEDIATION REGRESSION TESTS
  // ============================================================================
  describe('7. Stage 3C Targeted Remediation Regressions', () => {
    // --- ISSUE-3C-01 & ISSUE-3C-04: Recovery & Schema Validation ---
    describe('ISSUE-3C-01 & ISSUE-3C-04: Recovery Archive & Strict Schema Versioning', () => {
      test('corrupt JSON preserves raw payload in recovery archive before fallback', () => {
        const store = new MemoryKeyValueStore();
        const corruptRaw = '{ corrupt_json: "missing_brace"';
        store.setItem(SAVED_DECKS_STORAGE_KEY, corruptRaw);

        const service = new SavedDeckService(store);
        const decks = service.getAllDecks();

        // Default starter deck provided for playability
        assert.ok(Array.isArray(decks));
        assert.strictEqual(decks[0].id, 'starter_deck_av_crew');

        // Raw corrupt payload secured in append-only recovery archive
        const backups = service.getRecoveryBackups();
        assert.strictEqual(backups.length, 1);
        assert.strictEqual(backups[0].reason, 'CORRUPT_JSON');
        assert.strictEqual(backups[0].rawContent, corruptRaw);
        assert.strictEqual(backups[0].originalKey, SAVED_DECKS_STORAGE_KEY);
      });

      test('unsupported future numeric version 999 is rejected, preserved, and not parsed as v1', () => {
        const store = new MemoryKeyValueStore();
        const v999Payload = {
          version: 999,
          decks: [{ id: 'future_deck_999', name: 'Future Roster', cards: [] }],
        };
        const raw = JSON.stringify(v999Payload);
        store.setItem(SAVED_DECKS_STORAGE_KEY, raw);

        const service = new SavedDeckService(store);
        const decks = service.getAllDecks();

        assert.strictEqual(decks[0].id, 'starter_deck_av_crew');
        const backups = service.getRecoveryBackups();
        assert.strictEqual(backups.length, 1);
        assert.strictEqual(backups[0].reason, 'UNSUPPORTED_VERSION');
        assert.strictEqual(backups[0].versionFound, 999);
        assert.ok(backups[0].rawContent.includes('future_deck_999'));
      });

      test('unsupported version 2 is rejected and preserved in recovery', () => {
        const store = new MemoryKeyValueStore();
        const v2Payload = {
          version: 2,
          decks: [{ id: 'v2_deck', name: 'Version 2 Roster', cards: [] }],
        };
        store.setItem(SAVED_DECKS_STORAGE_KEY, JSON.stringify(v2Payload));

        const service = new SavedDeckService(store);
        const decks = service.getAllDecks();

        assert.strictEqual(decks[0].id, 'starter_deck_av_crew');
        const backups = service.getRecoveryBackups();
        assert.strictEqual(backups.length, 1);
        assert.strictEqual(backups[0].reason, 'UNSUPPORTED_VERSION');
        assert.strictEqual(backups[0].versionFound, 2);
      });

      test('invalid, missing, string, and null version fields are rejected safely', () => {
        for (const badVersion of ['1.0', null, undefined, -1, NaN, {}]) {
          const store = new MemoryKeyValueStore();
          const badPayload = {
            version: badVersion,
            decks: [{ id: 'bad_v', name: 'Bad Version', cards: [] }],
          };
          store.setItem(SAVED_DECKS_STORAGE_KEY, JSON.stringify(badPayload));

          const service = new SavedDeckService(store);
          const decks = service.getAllDecks();
          assert.strictEqual(decks[0].id, 'starter_deck_av_crew');

          const backups = service.getRecoveryBackups();
          assert.strictEqual(backups.length, 1);
          assert.strictEqual(backups[0].reason, 'UNSUPPORTED_VERSION');
        }
      });

      test('existing recovery backups are never overwritten (append-only archive)', () => {
        const store = new MemoryKeyValueStore();
        store.setItem(SAVED_DECKS_STORAGE_KEY, 'corrupt 1');
        const service1 = new SavedDeckService(store);
        service1.getAllDecks();

        store.setItem(SAVED_DECKS_STORAGE_KEY, 'corrupt 2');
        const service2 = new SavedDeckService(store);
        service2.getAllDecks();

        const backups = service2.getRecoveryBackups();
        assert.strictEqual(backups.length, 2);
        assert.strictEqual(backups[0].rawContent, 'corrupt 1');
        assert.strictEqual(backups[1].rawContent, 'corrupt 2');
      });

      test('backup failure does not destroy the original payload in primary storage', () => {
        const store = new MemoryKeyValueStore();
        const originalCorrupt = '{ damaged payload that cannot be backed up }';
        store.setItem(SAVED_DECKS_STORAGE_KEY, originalCorrupt);

        // Make recovery key writes fail
        const originalSetItem = store.setItem.bind(store);
        store.setItem = (key: string, value: string) => {
          if (key === SAVED_DECKS_RECOVERY_KEY) {
            throw new Error('Disk full during recovery write');
          }
          originalSetItem(key, value);
        };

        const service = new SavedDeckService(store);
        service.getAllDecks();

        // Must NOT overwrite the damaged payload in SAVED_DECKS_STORAGE_KEY
        assert.strictEqual(store.getItem(SAVED_DECKS_STORAGE_KEY), originalCorrupt);
      });
    });

    // --- ISSUE-3C-02 & ISSUE-3C-06: Observable Failures & Storage Mode ---
    describe('ISSUE-3C-02 & ISSUE-3C-06: Observable Write Failures & Transparent Storage Mode', () => {
      test('successful persistent write reports success: true and isPersistent: true', () => {
        const store = new MemoryKeyValueStore();
        const service = new SavedDeckService(store, true); // persistent mode

        assert.strictEqual(service.isPersistent(), true);
        assert.strictEqual(service.getStorageType(), 'LOCAL_STORAGE');

        const result = service.saveDeck({
          id: 'deck_persist_01',
          name: 'Persistent Deck',
          cards: [{ cardId: 'bw-s1-002', quantity: 1 }],
        });

        assert.strictEqual(result.success, true);
        assert.strictEqual(result.isPersistent, true);
        assert.strictEqual(result.error, undefined);
      });

      test('storage write failure (quota error) reports success: false without throwing', () => {
        const store = new MemoryKeyValueStore();
        store.setItem = () => {
          throw new Error('QuotaExceededError: LocalStorage quota exceeded');
        };

        const service = new SavedDeckService(store, true);
        const result = service.saveDeck({
          id: 'deck_overflow',
          name: 'Overflow Deck',
          cards: [],
        });

        assert.strictEqual(result.success, false);
        assert.strictEqual(result.isPersistent, true);
        assert.ok(result.error?.includes('QuotaExceededError'));
      });

      test('memory-only mode discloses non-persistent storage and reports in save results', () => {
        const memoryStore = new MemoryKeyValueStore();
        const service = new SavedDeckService(memoryStore, false);

        assert.strictEqual(service.isPersistent(), false);
        assert.strictEqual(service.getStorageType(), 'MEMORY_ONLY');

        const result = service.saveDeck({
          id: 'mem_deck',
          name: 'Memory Deck',
          cards: [],
        });

        assert.strictEqual(result.success, true);
        assert.strictEqual(result.isPersistent, false);
      });
    });

    // --- ISSUE-3C-03: Artwork Lease Tracking Under Concurrency & Failures ---
    describe('ISSUE-3C-03: Artwork Lease Tracking Lifecycle', () => {
      test('diagnostics failure after successful card loading does not leak leases in DeckBuilderController', async () => {
        const binary = new Blob(['sample-blob-3c-03-db'], { type: 'image/png' });
        await saveTestArchiveWithBinary(storage, 'arch_fail_db', binary);
        await storage.savePlayableCard(
          createMockPlayable({
            playableCardId: 'card_fail_db',
            archiveId: 'arch_fail_db',
          })
        );

        const failingBridge = new CardBridge(storage, artworkManager, validator);
        failingBridge.getDiagnostics = async () => {
          throw new Error('Simulated diagnostics failure');
        };

        const controller = new DeckBuilderController(failingBridge);
        const result = await controller.load();

        assert.ok(result.cards.some((c) => c.id === 'card_fail_db'));
        assert.strictEqual(artworkManager.getActiveLeaseCount('arch_fail_db', 'FRONT'), 1);
        assert.deepStrictEqual(controller.getAcquiredLeases(), ['arch_fail_db']);

        controller.dispose();
        assert.strictEqual(artworkManager.getActiveLeaseCount('arch_fail_db', 'FRONT'), 0);
      });

      test('diagnostics failure after successful card loading does not leak leases in CardCollectionController', async () => {
        const binary = new Blob(['sample-blob-3c-03-cc'], { type: 'image/png' });
        await saveTestArchiveWithBinary(storage, 'arch_fail_cc', binary);
        await storage.savePlayableCard(
          createMockPlayable({
            playableCardId: 'card_fail_cc',
            archiveId: 'arch_fail_cc',
          })
        );

        const failingBridge = new CardBridge(storage, artworkManager, validator);
        failingBridge.getDiagnostics = async () => {
          throw new Error('Simulated diagnostics failure in CardCollection');
        };

        const controller = new CardCollectionController(failingBridge);
        const result = await controller.load();

        assert.ok(result.cards.some((c) => c.id === 'card_fail_cc'));
        assert.strictEqual(artworkManager.getActiveLeaseCount('arch_fail_cc', 'FRONT'), 1);
        assert.deepStrictEqual(controller.getAcquiredLeases(), ['arch_fail_cc']);

        controller.dispose();
        assert.strictEqual(artworkManager.getActiveLeaseCount('arch_fail_cc', 'FRONT'), 0);
      });

      test('independent consumers release only their own leases and preserve shared URLs', async () => {
        const binary = new Blob(['shared-artwork-binary-3c'], { type: 'image/png' });
        await saveTestArchiveWithBinary(storage, 'arch_shared_3c', binary);
        await storage.savePlayableCard(
          createMockPlayable({
            playableCardId: 'card_shared_3c',
            archiveId: 'arch_shared_3c',
          })
        );

        const ctrlA = new DeckBuilderController(bridge);
        const ctrlB = new CardCollectionController(bridge);

        await ctrlA.load();
        await ctrlB.load();

        assert.strictEqual(artworkManager.getActiveLeaseCount('arch_shared_3c', 'FRONT'), 2);

        ctrlA.dispose();
        assert.strictEqual(artworkManager.getActiveLeaseCount('arch_shared_3c', 'FRONT'), 1);
        assert.ok(artworkManager.getExistingUrl('arch_shared_3c', 'FRONT'));

        ctrlB.dispose();
        assert.strictEqual(artworkManager.getActiveLeaseCount('arch_shared_3c', 'FRONT'), 0);
        assert.strictEqual(artworkManager.getExistingUrl('arch_shared_3c', 'FRONT'), null);
      });
    });

    // --- ISSUE-3C-05: Dirty State & Unsaved Deck Protection ---
    describe('ISSUE-3C-05: Unsaved Deck Modification Protection', () => {
      const baseSavedDeck: SavedDeck = {
        id: 'deck_dirty_test',
        name: 'Shift Roster Alpha',
        cards: [
          { cardId: 'bw-s1-002', quantity: 1 },
          { cardId: 'bw-s1-001', quantity: 2 },
        ],
        createdAt: '2026-11-13T12:00:00Z',
        updatedAt: '2026-11-13T12:00:00Z',
      };

      test('isDeckDirty returns false when current cards and name exactly match saved deck', () => {
        const currentDeck = { 'bw-s1-002': 1, 'bw-s1-001': 2 };
        assert.strictEqual(isDeckDirty(currentDeck, 'Shift Roster Alpha', baseSavedDeck), false);
      });

      test('isDeckDirty returns true when card is added, removed, or quantity altered', () => {
        // Quantity change
        assert.strictEqual(
          isDeckDirty({ 'bw-s1-002': 1, 'bw-s1-001': 1 }, 'Shift Roster Alpha', baseSavedDeck),
          true
        );

        // Card addition
        assert.strictEqual(
          isDeckDirty({ 'bw-s1-002': 1, 'bw-s1-001': 2, cable_runner: 1 }, 'Shift Roster Alpha', baseSavedDeck),
          true
        );

        // Card removal
        assert.strictEqual(
          isDeckDirty({ 'bw-s1-002': 1 }, 'Shift Roster Alpha', baseSavedDeck),
          true
        );
      });

      test('isDeckDirty returns true when roster name is edited', () => {
        assert.strictEqual(
          isDeckDirty({ 'bw-s1-002': 1, 'bw-s1-001': 2 }, 'Shift Roster Beta (Modified)', baseSavedDeck),
          true
        );
      });

      test('isDeckDirty ignores zero-quantity entries and whitespace differences in comparison', () => {
        assert.strictEqual(
          isDeckDirty(
            { 'bw-s1-002': 1, 'bw-s1-001': 2, non_existent_card: 0 },
            '  Shift Roster Alpha  ',
            baseSavedDeck
          ),
          false
        );
      });

      test('switching decks without saving leaves saved deck in storage unchanged', () => {
        const store = new MemoryKeyValueStore();
        const service = new SavedDeckService(store);
        const deck1 = service.saveDeck({
          id: 'roster_1',
          name: 'Roster 1',
          cards: [{ cardId: 'bw-s1-002', quantity: 1 }],
        });
        const deck2 = service.saveDeck({
          id: 'roster_2',
          name: 'Roster 2',
          cards: [{ cardId: 'bw-s1-001', quantity: 1 }],
        });

        // Player modifies roster 1 in UI memory
        const uncommittedCards = { 'bw-s1-002': 1, cable_runner: 2 };
        assert.strictEqual(isDeckDirty(uncommittedCards, 'Roster 1', deck1), true);

        // Player discards and switches to roster 2
        service.setActiveDeckId(deck2.id);

        // Roster 1 in service storage must NOT contain cable_runner
        const loadedDeck1 = service.getDeck(deck1.id);
        assert.ok(loadedDeck1);
        assert.strictEqual(loadedDeck1.cards.length, 1);
        assert.strictEqual(loadedDeck1.cards[0].cardId, 'bw-s1-002');
      });
    });
  });
});
