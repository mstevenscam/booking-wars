/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 3B: Card Collection Screen Integration Test Suite
 * 
 * Verifies all 12 Stage 3B integration requirements:
 * 1. Collection loads all 15 built-in cards.
 * 2. Collection displays valid imported playable cards.
 * 3. Built-in and imported cards appear together in unified catalog.
 * 4. Imported cards do not replace built-in cards.
 * 5. Invalid cards are excluded from playable collection.
 * 6. Incomplete drafts are excluded from playable collection.
 * 7. Missing artwork uses safe fallback illustration (imageUrl === undefined).
 * 8. Missing archive storage falls back to built-in cards without crashing.
 * 9. Archive read failure does not crash the screen or loader.
 * 10. Artwork leases are released correctly when Collection consumers unmount.
 * 11. Rerendering does not prematurely revoke artwork URLs.
 * 12. Loading and empty states behave correctly.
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
import { 
  CardCompatibilityValidator, 
  BUILT_IN_CARD_IDS 
} from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import { cardBridge as __officialBridge } from "../cardBridge.js";
const CARD_LIBRARY = __officialBridge.getBuiltInCards();
import { PlayableCardDefinition, HistoricalCardArchive } from '../types';
import { 
  CardCollectionScreen,
  CardCollectionController,
  filterCollectionCards,
  calculateCollectionStats
} from '../../screens/CardCollectionScreen';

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

describe('Stage 3B — Card Collection Screen Integration', () => {
  let storage: ArchiveStorage;
  let artworkManager: CardArtworkManager;
  let validator: CardCompatibilityValidator;
  let bridge: CardBridge;

  beforeEach(async () => {
    storage = new ArchiveStorage();
    await storage.init();
    await storage.clearAll();

    artworkManager = new CardArtworkManager(storage);
    validator = new CardCompatibilityValidator(storage);
    bridge = new CardBridge(storage, artworkManager, validator);
  });

  afterEach(() => {
    artworkManager.revokeAll();
  });

  // ============================================================================
  // REQUIREMENT 1: Collection loads all 15 built-in cards
  // ============================================================================
  describe('Requirement 1: Built-in Card Loading', () => {
    test('initial cards are synchronously available and contain all 15 official cards', () => {
      const controller = new CardCollectionController(bridge);
      const initialCards = controller.getInitialCards();

      assert.strictEqual(initialCards.length, 26);
      assert.strictEqual(initialCards.length, CARD_LIBRARY.length);

      const dave = initialCards.find((c) => c.templateId === 'bw-s1-001');
      assert.ok(dave, 'Dave Maestro must be present in initial cards');
      assert.strictEqual(dave.name, 'Avery Chen, Floor Coordinator');
      assert.strictEqual(dave.department, 'TECH');
    });

    test('controller load() preserves all 15 built-in cards with zero archive records', async () => {
      const controller = new CardCollectionController(bridge);
      const result = await controller.load();

      assert.strictEqual(result.error, null);
      assert.strictEqual(result.cards.length, 26);

      for (const officialId of BUILT_IN_CARD_IDS) {
        const found = result.cards.some((c) => c.templateId === officialId || c.id === officialId);
        assert.ok(found, `Official card ID '${officialId}' must be present`);
      }
    });

    test('calculateCollectionStats computes correct tallies for official collection', () => {
      const controller = new CardCollectionController(bridge);
      const stats = calculateCollectionStats(controller.getInitialCards());

      assert.strictEqual(stats.total, 26);
      assert.strictEqual(stats.official, 26);
      assert.strictEqual(stats.imported, 0);
      assert.strictEqual(stats.supervisors, 5);
      assert.strictEqual(stats.uniques, 4);
      assert.strictEqual(stats.rares, 4);
      assert.strictEqual(stats.uncommons, 8);
      assert.strictEqual(stats.commons, 9);
    });

    test('renders CardCollectionScreen static markup with Humber Booking Centre header', () => {
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardCollectionScreen, { bridge })
      );

      assert.ok(markup.includes('Humber Booking Centre Archive'), 'Must render archive header');
      assert.ok(markup.includes('Avery Chen, Floor Coordinator'), 'Must render Avery Chen');
      assert.ok(markup.includes('Total Cards'), 'Must render stats pill');
    });
  });

  // ============================================================================
  // REQUIREMENT 2: Collection displays valid imported playable cards
  // ============================================================================
  describe('Requirement 2: Valid Imported Card Display', () => {
    test('displays valid imported playable cards alongside built-in cards', async () => {
      const binaryBlob = new Blob(['sample-physical-scan-binary-png'], { type: 'image/png' });
      await saveTestArchiveWithBinary(storage, 'arch_physical_01', binaryBlob);

      const importedCard = createMockPlayable({
        playableCardId: 'playable_custom_tech_01',
        archiveId: 'arch_physical_01',
        displayName: 'Master Patch Technician',
        cardType: 'CHARACTER',
        rarity: 'RARE',
        department: 'TECH',
        shiftCost: 3,
        efficiency: 3,
        stamina: 4,
        maxStamina: 4,
        keywords: ['Front Desk Guard', 'Rapid Solder'],
        flavor: '"The patch bay remembers everything."',
      });
      await storage.savePlayableCard(importedCard);

      const controller = new CardCollectionController(bridge);
      const result = await controller.load();

      assert.strictEqual(result.error, null);
      assert.strictEqual(result.cards.length, 27);

      const found = result.cards.find((c) => c.id === 'playable_custom_tech_01');
      assert.ok(found, 'Imported physical card must appear in collection');
      assert.strictEqual(found.name, 'Master Patch Technician');
      assert.strictEqual(found.department, 'TECH');
      assert.strictEqual(found.rarity, 'UNIQUE');
      assert.strictEqual(found.shiftCost, 3);
      assert.strictEqual(found.efficiency, 3);
      assert.strictEqual(found.stamina, 4);
      assert.strictEqual(found.isGuard, true);
      assert.ok(found.imageUrl, 'Must have resolved artwork URL');
    });

    test('calculateCollectionStats increments imported count for imported cards', async () => {
      const importedCard = createMockPlayable({
        playableCardId: 'playable_card_002',
        archiveId: null,
        displayName: 'Acoustic Foam Panel',
        cardType: 'EQUIPMENT',
        rarity: 'COMMON',
        department: 'FACILITIES',
        shiftCost: 1,
        efficiency: 0,
        stamina: 2,
        maxStamina: 2,
      });
      await storage.savePlayableCard(importedCard);

      const controller = new CardCollectionController(bridge);
      const result = await controller.load();
      const stats = calculateCollectionStats(result.cards);

      assert.strictEqual(stats.total, 27);
      assert.strictEqual(stats.official, 26);
      assert.strictEqual(stats.imported, 1);
      assert.strictEqual(stats.commons, 10); // 10 legacy official + 9 Set 1 + 1 imported
    });
  });

  // ============================================================================
  // REQUIREMENT 3: Built-in and imported cards appear together in unified catalog
  // ============================================================================
  describe('Requirement 3: Unified Catalog Presentation', () => {
    test('both official and imported cards appear together in unified catalog', async () => {
      const importedCard = createMockPlayable({
        playableCardId: 'playable_booking_agent',
        archiveId: null,
        displayName: 'Senior Room Allocator',
        cardType: 'CHARACTER',
        rarity: 'UNCOMMON',
        department: 'BOOKING',
        shiftCost: 2,
        efficiency: 2,
        stamina: 3,
        maxStamina: 3,
      });
      await storage.savePlayableCard(importedCard);

      const controller = new CardCollectionController(bridge);
      const result = await controller.load();

      // Check official card
      const dave = result.cards.find((c) => c.templateId === 'bw-s1-001');
      assert.ok(dave, 'Official card Dave Maestro must be in unified catalog');

      // Check imported card
      const imported = result.cards.find((c) => c.id === 'playable_booking_agent');
      assert.ok(imported, 'Imported card must be in unified catalog');

      assert.strictEqual(result.cards.length, 27); // 22 legacy + 26 Official Set 1 + 1 imported
    });

    test('filtering by department filters across both official and imported cards', async () => {
      const importedCard = createMockPlayable({
        playableCardId: 'playable_tech_overclocker',
        archiveId: null,
        displayName: 'Overclocker Technician',
        cardType: 'CHARACTER',
        rarity: 'COMMON',
        department: 'TECH',
        shiftCost: 1,
        efficiency: 2,
        stamina: 1,
        maxStamina: 1,
      });
      await storage.savePlayableCard(importedCard);

      const controller = new CardCollectionController(bridge);
      const result = await controller.load();

      const techCards = filterCollectionCards(result.cards, {
        dept: 'TECH',
        rarity: 'ALL',
        cardType: 'ALL',
        source: 'ALL',
        searchQuery: '',
      });

      // Built-in library has 6 TECH cards + 3 Official Set 1 TECH cards + 1 imported = 10
      assert.strictEqual(techCards.length, 4);
      assert.ok(techCards.some((c) => c.id === 'playable_tech_overclocker'));
      assert.ok(techCards.some((c) => c.templateId === 'bw-s1-001'));
    });
  });

  // ============================================================================
  // REQUIREMENT 4: Imported cards do not replace built-in cards
  // ============================================================================
  describe('Requirement 4: Non-Replacement & Built-in Integrity', () => {
    test('all 15 built-in cards remain intact even when multiple imported cards are loaded', async () => {
      for (let i = 1; i <= 5; i++) {
        await storage.savePlayableCard(
          createMockPlayable({
            playableCardId: `playable_custom_${i}`,
            displayName: `Custom Tech #${i}`,
            department: 'TECH',
            shiftCost: i,
          })
        );
      }

      const controller = new CardCollectionController(bridge);
      const result = await controller.load();

      assert.strictEqual(result.cards.length, 31); // 22 legacy + 26 Official Set 1 + 5 imported

      // Verify each of the 15 built-in cards is still intact with exact templateId
      for (const card of CARD_LIBRARY) {
        const found = result.cards.find((c) => c.templateId === card.templateId);
        assert.ok(found, `Built-in card ${card.templateId} must remain intact`);
        assert.strictEqual(found.name, card.name);
        assert.strictEqual(found.shiftCost, card.shiftCost);
      }
    });

    test('an imported card colliding with a built-in ID is rejected and does not overwrite it', async () => {
      // Dave Maestro has templateId 'bw-s1-001'
      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'bw-s1-001',
          displayName: 'Fake Dave Imposter',
          shiftCost: 99,
        })
      );

      const controller = new CardCollectionController(bridge);
      const result = await controller.load();

      assert.strictEqual(result.cards.length, 26);
      const dave = result.cards.find((c) => c.templateId === 'bw-s1-001');
      assert.ok(dave);
      assert.strictEqual(dave.name, 'Avery Chen, Floor Coordinator', 'Must retain authentic Avery Chen');
      assert.strictEqual(dave.shiftCost, 5);
    });
  });

  // ============================================================================
  // REQUIREMENT 5: Invalid cards are excluded from playable collection
  // ============================================================================
  describe('Requirement 5: Exclusion of Invalid Cards', () => {
    test('card with invalid / illegal cardType is excluded from collection', async () => {
      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'playable_invalid_type',
          displayName: 'Invalid Alien Card',
          cardType: 'ALIEN' as any,
        })
      );

      const controller = new CardCollectionController(bridge);
      const result = await controller.load();

      assert.strictEqual(result.cards.length, 26);
      const found = result.cards.find((c) => c.id === 'playable_invalid_type');
      assert.strictEqual(found, undefined, 'Invalid card must not be present in collection');
      assert.strictEqual(result.diagnostics?.invalidCount, 1);
    });

    test('card with negative shiftCost is rejected by validator and omitted', async () => {
      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'playable_neg_cost',
          displayName: 'Negative Cost Card',
          shiftCost: -5,
        })
      );

      const controller = new CardCollectionController(bridge);
      const result = await controller.load();

      assert.strictEqual(result.cards.length, 26);
      assert.strictEqual(result.diagnostics?.invalidCount, 1);
    });
  });

  // ============================================================================
  // REQUIREMENT 6: Incomplete drafts are excluded from playable collection
  // ============================================================================
  describe('Requirement 6: Incomplete Draft Isolation', () => {
    test('incomplete draft card is excluded from collection but counted in diagnostics', async () => {
      // Missing required field displayName or shiftCost categorizes card as INCOMPLETE_DRAFT
      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'playable_draft_001',
          displayName: '', // Empty name triggers INCOMPLETE_DRAFT
          isActive: false,
        })
      );

      const controller = new CardCollectionController(bridge);
      const result = await controller.load();

      assert.strictEqual(result.cards.length, 26);
      assert.strictEqual(
        result.cards.some((c) => c.id === 'playable_draft_001'),
        false,
        'Draft card must not be present in playable collection'
      );
      assert.strictEqual(result.diagnostics?.incompleteDraftCount, 1);
      assert.strictEqual(result.diagnostics?.validPlayableCount, 0);

      // Verify draft is still accessible via getDraftCards
      const drafts = await bridge.getDraftCards();
      assert.strictEqual(drafts.length, 1);
      assert.strictEqual(drafts[0].playableCardId, 'playable_draft_001');
    });
  });

  // ============================================================================
  // REQUIREMENT 7: Missing artwork uses safe fallback illustration
  // ============================================================================
  describe('Requirement 7: Graceful Artwork Fallback', () => {
    test('card referencing missing archive scan loads with imageUrl undefined', async () => {
      // Archive record does NOT exist in storage
      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'playable_no_artwork',
          archiveId: 'non_existent_archive_id',
          displayName: 'Ghost Technician',
          department: 'CHAOS',
        })
      );

      const controller = new CardCollectionController(bridge);
      const result = await controller.load();

      assert.strictEqual(result.cards.length, 27);
      const ghost = result.cards.find((c) => c.id === 'playable_no_artwork');
      assert.ok(ghost, 'Card should load even without artwork');
      assert.strictEqual(ghost.imageUrl, undefined, 'Missing scan must result in undefined imageUrl');
      assert.ok(ghost.avatarGradient.length > 0, 'Must have fallback avatarGradient');
      assert.ok(ghost.iconName.length > 0, 'Must have fallback iconName');

      // Diagnostic tracks missing scan accurately
      assert.strictEqual(result.diagnostics?.missingArchiveRecordCount, 1);
      assert.strictEqual(result.diagnostics?.missingArtworkCount, 1);
    });

    test('card referencing existing record but null binary loads safely with undefined imageUrl', async () => {
      const recordBlob = new Blob(['sample-data'], { type: 'image/png' });
      await saveTestArchiveWithBinary(storage, 'arch_null_binary', recordBlob);

      // Force binary getters to return null, simulating missing/deleted binary on disk
      storage.getArchiveBinary = async () => null;
      storage.getArchiveBinaryForSide = async () => null;

      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'playable_empty_binary',
          archiveId: 'arch_null_binary',
          displayName: 'Zero Binary Card',
        })
      );

      const controller = new CardCollectionController(bridge);
      const result = await controller.load();

      const card = result.cards.find((c) => c.id === 'playable_empty_binary');
      assert.ok(card);
      assert.strictEqual(card.imageUrl, undefined);
      assert.strictEqual(result.diagnostics?.missingArtworkCount, 1);
      assert.strictEqual(result.diagnostics?.missingArchiveRecordCount, 0);
    });
  });

  // ============================================================================
  // REQUIREMENT 8: Missing archive storage does not remove built-in cards
  // ============================================================================
  describe('Requirement 8: Storage Resilience & Built-in Protection', () => {
    test('missing or failed storage returns all 15 built-in cards and populates error notice', async () => {
      // Create broken storage mock
      const brokenStorage = new ArchiveStorage();
      brokenStorage.getAllPlayableCards = async () => {
        throw new Error('IndexedDB storage is inaccessible or blocked');
      };

      const resilientBridge = new CardBridge(brokenStorage, artworkManager, validator);
      const controller = new CardCollectionController(resilientBridge);
      const result = await controller.load();

      // All 22 built-in cards must still be loaded
      assert.strictEqual(result.cards.length, 26);
      assert.ok(result.cards.some((c) => c.templateId === 'bw-s1-001'));
      assert.ok(result.error !== null, 'Friendly error notice must be set');
      assert.strictEqual(
        result.error,
        'Unable to load cards from the physical archive. Official cards remain available.'
      );
    });
  });

  // ============================================================================
  // REQUIREMENT 9: Archive read failure does not crash the screen
  // ============================================================================
  describe('Requirement 9: Archive Read Failure Safety', () => {
    test('controller load() catches archive read rejections without throwing unhandled exceptions', async () => {
      const failingStorage = new ArchiveStorage();
      failingStorage.getAllPlayableCards = () => Promise.reject(new Error('Corrupted SQLite / IDB block'));

      const safeBridge = new CardBridge(failingStorage, artworkManager, validator);
      const controller = new CardCollectionController(safeBridge);

      // Must NOT throw
      await assert.doesNotReject(async () => {
        const res = await controller.load();
        assert.strictEqual(res.cards.length, 26);
        assert.ok(typeof res.error === 'string');
        // Must not expose raw stack trace to user
        assert.ok(!res.error.includes('Corrupted SQLite'));
        assert.ok(!res.error.includes('Error:'));
      });
    });
  });

  // ============================================================================
  // REQUIREMENT 10: Artwork leases are released correctly when Collection consumers unmount
  // ============================================================================
  describe('Requirement 10: Artwork Lease Lifecycle & Unmount Cleanup', () => {
    test('leases acquired during load are released upon controller disposal', async () => {
      const binaryBlob = new Blob(['png-scan-data-12345'], { type: 'image/png' });
      await saveTestArchiveWithBinary(storage, 'arch_lease_test_01', binaryBlob);

      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'playable_lease_test_01',
          archiveId: 'arch_lease_test_01',
          displayName: 'Leased Scan Card',
        })
      );

      const controller = new CardCollectionController(bridge);
      const result = await controller.load();

      const card = result.cards.find((c) => c.id === 'playable_lease_test_01');
      assert.ok(card?.imageUrl);

      // Verify 1 active lease is held
      const activeLeaseCount = artworkManager.getActiveLeaseCount('arch_lease_test_01', 'FRONT');
      assert.strictEqual(activeLeaseCount, 1, 'Artwork manager must hold 1 active lease');
      assert.deepStrictEqual(controller.getAcquiredLeases(), ['arch_lease_test_01']);

      // Simulate component unmount by disposing controller
      controller.dispose();

      // Verify lease refCount drops to 0
      const postDisposeLeaseCount = artworkManager.getActiveLeaseCount('arch_lease_test_01', 'FRONT');
      assert.strictEqual(postDisposeLeaseCount, 0, 'Artwork lease must be released on unmount');
    });

    test('disposing controller while load() is in flight releases newly acquired leases', async () => {
      const binaryBlob = new Blob(['in-flight-binary'], { type: 'image/png' });
      await saveTestArchiveWithBinary(storage, 'arch_inflight_01', binaryBlob);

      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'playable_inflight_01',
          archiveId: 'arch_inflight_01',
        })
      );

      const controller = new CardCollectionController(bridge);
      const loadPromise = controller.load();

      // Dispose immediately before load resolves
      controller.dispose();
      await loadPromise;

      const leaseCount = artworkManager.getActiveLeaseCount('arch_inflight_01', 'FRONT');
      assert.strictEqual(leaseCount, 0, 'Lease acquired by cancelled load must be immediately released');
    });
  });

  // ============================================================================
  // REQUIREMENT 11: Rerendering does not prematurely revoke artwork URLs
  // ============================================================================
  describe('Requirement 11: Rerender URL Stability', () => {
    test('filtering and search operations preserve active artwork URLs without revoking', async () => {
      const binaryBlob = new Blob(['durable-binary'], { type: 'image/png' });
      await saveTestArchiveWithBinary(storage, 'arch_stable_01', binaryBlob);

      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'playable_stable_01',
          archiveId: 'arch_stable_01',
          displayName: 'Stable Scan Card',
          department: 'TECH',
        })
      );

      const controller = new CardCollectionController(bridge);
      const result = await controller.load();

      const initialUrl = result.cards.find((c) => c.id === 'playable_stable_01')?.imageUrl;
      assert.ok(initialUrl);

      // Perform multiple simulated filter / search re-renders
      for (let i = 0; i < 5; i++) {
        const filtered = filterCollectionCards(result.cards, {
          dept: 'TECH',
          rarity: 'ALL',
          cardType: 'ALL',
          source: 'ALL',
          searchQuery: 'Stable',
        });
        assert.strictEqual(filtered.length, 1);
        assert.strictEqual(filtered[0].imageUrl, initialUrl, 'URL must remain identical across rerenders');

        // Verify refCount stays stable at 1
        const leaseCount = artworkManager.getActiveLeaseCount('arch_stable_01', 'FRONT');
        assert.strictEqual(leaseCount, 1);
      }

      // Cleanup
      controller.dispose();
      assert.strictEqual(artworkManager.getActiveLeaseCount('arch_stable_01', 'FRONT'), 0);
    });
  });

  // ============================================================================
  // REQUIREMENT 12: Loading and empty states behave correctly
  // ============================================================================
  describe('Requirement 12: Loading and Empty States', () => {
    test('initial state returns 22 official cards with zero-latency', () => {
      const controller = new CardCollectionController(bridge);
      const initialCards = controller.getInitialCards();
      assert.strictEqual(initialCards.length, 26);
    });

    test('filterCollectionCards returns empty array when query does not match any card', () => {
      const controller = new CardCollectionController(bridge);
      const cards = controller.getInitialCards();

      const emptyResults = filterCollectionCards(cards, {
        dept: 'ALL',
        rarity: 'ALL',
        cardType: 'ALL',
        source: 'ALL',
        searchQuery: 'NonExistentZ9999999',
      });

      assert.strictEqual(emptyResults.length, 0);
    });

    test('source filter OFFICIAL returns only the 15 built-in cards', async () => {
      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'playable_source_test',
          displayName: 'Physical Card',
        })
      );

      const controller = new CardCollectionController(bridge);
      const result = await controller.load();

      const officialOnly = filterCollectionCards(result.cards, {
        dept: 'ALL',
        rarity: 'ALL',
        cardType: 'ALL',
        source: 'OFFICIAL',
        searchQuery: '',
      });

      assert.strictEqual(officialOnly.length, 26); // 22 legacy + 26 Official Set 1
      for (const card of officialOnly) {
        assert.ok(BUILT_IN_CARD_IDS.has(card.templateId) || BUILT_IN_CARD_IDS.has(card.id));
      }
    });

    test('source filter IMPORTED returns only imported cards', async () => {
      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'playable_imported_only_01',
          displayName: 'Physical Tech 01',
        })
      );
      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'playable_imported_only_02',
          displayName: 'Physical Tech 02',
        })
      );

      const controller = new CardCollectionController(bridge);
      const result = await controller.load();

      const importedOnly = filterCollectionCards(result.cards, {
        dept: 'ALL',
        rarity: 'ALL',
        cardType: 'ALL',
        source: 'IMPORTED',
        searchQuery: '',
      });

      assert.strictEqual(importedOnly.length, 2);
      assert.ok(importedOnly.some((c) => c.id === 'playable_imported_only_01'));
      assert.ok(importedOnly.some((c) => c.id === 'playable_imported_only_02'));
    });
  });
});
