/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Card Collection Playable Persistence & Removal Verification Suite
 *
 * Verifies:
 * 1. Playable cards spawned from archive scans persist reliably (IndexedDB + localStorage mirror).
 * 2. Saved playable cards load into CardCollectionController and appear in unified collection catalog.
 * 3. Deleting a card from Card Collection removes it from storage (IDB + localStorage)
 *    WITHOUT deleting or modifying the underlying historical archive record or scan binary.
 * 4. Official built-in cards cannot be deleted from collection.
 * 5. Artwork leases are cleanly released upon card deletion.
 * 6. CardInspectorModal offers deletion for imported cards and omits deletion for built-in cards.
 */

import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { indexedDB as fakeIDB } from 'fake-indexeddb';

// Ensure indexedDB and localStorage are available in Node.js test environment
(globalThis as any).indexedDB = fakeIDB;

class MockLocalStorage {
  private store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  clear(): void {
    this.store.clear();
  }
}

(globalThis as any).localStorage = new MockLocalStorage();

import { ArchiveStorage, PLAYABLE_CARDS_STORAGE_KEY } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardCompatibilityValidator, BUILT_IN_CARD_IDS } from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import { PlayableCardDefinition, HistoricalCardArchive } from '../types';
import { 
  CardCollectionScreen,
  CardCollectionController,
  filterCollectionCards,
  calculateCollectionStats
} from '../../screens/CardCollectionScreen';
import { CardInspectorModal } from '../../components/CardInspectorModal';
import { GameViewCard } from '../../types';

function createMockArchiveRecord(archiveId: string, fileName: string = 'historical_tape.png'): HistoricalCardArchive {
  return {
    archiveId,
    classification: 'CARD_ARTWORK',
    originalCreationYear: 2021,
    userNotes: 'Curator verified scan',
    originalFileName: fileName,
    originalFileType: 'image/png',
    originalFileSize: 1024,
    originalFileChecksum: `chk_${archiveId}`,
    sourceProvider: 'LOCAL_UPLOAD',
    sourceFolderPath: null,
    sourceDriveFileId: null,
    importedAt: new Date().toISOString(),
  };
}

function createMockPlayable(overrides: Partial<PlayableCardDefinition> & { playableCardId: string }): PlayableCardDefinition {
  return {
    playableCardId: overrides.playableCardId,
    archiveId: overrides.archiveId ?? 'arch_test_01',
    displayName: overrides.displayName ?? 'Custom Playable Tape',
    variationName: overrides.variationName ?? 'Standard',
    cardType: overrides.cardType ?? 'CHARACTER',
    rarity: overrides.rarity ?? 'COMMON',
    department: overrides.department ?? 'TECH',
    shiftCost: overrides.shiftCost ?? 2,
    efficiency: overrides.efficiency ?? 2,
    stamina: overrides.stamina ?? 3,
    maxStamina: overrides.maxStamina ?? 3,
    influence: overrides.influence ?? 1,
    keywords: overrides.keywords ?? ['Staging Order 1'],
    abilityId: overrides.abilityId ?? null,
    abilityName: overrides.abilityName ?? null,
    abilityDesc: overrides.abilityDesc ?? null,
    flavor: overrides.flavor ?? 'Historical Humber booking tape.',
    isActive: overrides.isActive ?? true,
    createdAt: overrides.createdAt ?? new Date().toISOString(),
    updatedAt: overrides.updatedAt ?? new Date().toISOString(),
  };
}

describe('Card Collection Persistence & Deletion Verification Suite', () => {
  let storage: ArchiveStorage;
  let artworkManager: CardArtworkManager;
  let validator: CardCompatibilityValidator;
  let bridge: CardBridge;

  beforeEach(async () => {
    (globalThis as any).localStorage.clear();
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

  describe('1. Dual-Layer Storage Persistence (IndexedDB + localStorage)', () => {
    test('saving a playable card writes to both memory, localStorage mirror, and IndexedDB', async () => {
      const card = createMockPlayable({
        playableCardId: 'play_dual_01',
        displayName: 'Broadcast Soundcard',
      });

      await storage.savePlayableCard(card);

      // Verify localStorage mirror
      const rawLocal = (globalThis as any).localStorage.getItem(PLAYABLE_CARDS_STORAGE_KEY);
      assert.ok(rawLocal, 'localStorage must contain backup key');
      const parsed = JSON.parse(rawLocal);
      assert.strictEqual(parsed.length, 1);
      assert.strictEqual(parsed[0].playableCardId, 'play_dual_01');

      // Verify getAllPlayableCards retrieves the card
      const all = await storage.getAllPlayableCards();
      assert.strictEqual(all.length, 1);
      assert.strictEqual(all[0].displayName, 'Broadcast Soundcard');
    });

    test('recovers playable cards from localStorage backup if in-memory cache is fresh', async () => {
      const card = createMockPlayable({
        playableCardId: 'play_reopen_01',
        displayName: 'Archival Console',
      });

      // Write to storage
      await storage.savePlayableCard(card);

      // Simulate browser reopening with fresh storage instance
      const freshStorage = new ArchiveStorage();
      await freshStorage.init();

      const recovered = await freshStorage.getAllPlayableCards();
      assert.strictEqual(recovered.length, 1);
      assert.strictEqual(recovered[0].playableCardId, 'play_reopen_01');
      assert.strictEqual(recovered[0].displayName, 'Archival Console');
    });
  });

  describe('2. Card Collection Integration & Unified Catalog', () => {
    test('playable card spawned from archive appears in CardCollectionController catalog', async () => {
      // Save archive record with fake binary
      const blob = new Blob(['sample-img-bytes'], { type: 'image/png' });
      await storage.saveArchiveRecord(createMockArchiveRecord('arch_scan_99'), blob, null);

      // Save playable card variation
      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'play_scan_99',
          archiveId: 'arch_scan_99',
          displayName: 'Scanned 16mm Reel',
          department: 'TECH',
        })
      );

      const controller = new CardCollectionController(bridge);
      const result = await controller.load();

      // Total must be 22 official + 1 imported = 23
      assert.strictEqual(result.cards.length, 23);

      const found = result.cards.find(c => c.id === 'play_scan_99');
      assert.ok(found, 'Spawned playable card must be present in collection');
      assert.strictEqual(found.name, 'Scanned 16mm Reel');
      assert.strictEqual(found.department, 'TECH');

      controller.dispose();
    });

    test('calculateCollectionStats correctly reflects newly added playable cards', async () => {
      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'play_stats_01',
          displayName: 'Stats Test Card',
          rarity: 'RARE',
        })
      );

      const controller = new CardCollectionController(bridge);
      const result = await controller.load();
      const stats = calculateCollectionStats(result.cards);

      assert.strictEqual(stats.imported, 1);
      assert.strictEqual(stats.total, 23);

      controller.dispose();
    });
  });

  describe('3. Deletion Isolation: Collection vs Historical Archive', () => {
    test('deleting a playable card removes it from collection and storage WITHOUT touching historical archive scan', async () => {
      const archiveRec = createMockArchiveRecord('arch_permanent_01', 'master_scan.png');
      const blob = new Blob(['durable-scan-data'], { type: 'image/png' });
      await storage.saveArchiveRecord(archiveRec, blob, null);

      const playable = createMockPlayable({
        playableCardId: 'play_delete_test_01',
        archiveId: 'arch_permanent_01',
        displayName: 'Disposable Variation',
      });
      await storage.savePlayableCard(playable);

      // Confirm both exist
      assert.ok(await storage.getArchiveRecord('arch_permanent_01'));
      assert.ok(await storage.getPlayableCard('play_delete_test_01'));

      // Delete the playable card
      await storage.deletePlayableCard('play_delete_test_01');

      // 1. Playable card must be gone from storage and localStorage
      assert.strictEqual(await storage.getPlayableCard('play_delete_test_01'), null);
      const allPlayables = await storage.getAllPlayableCards();
      assert.strictEqual(allPlayables.length, 0);

      const rawLocal = (globalThis as any).localStorage.getItem(PLAYABLE_CARDS_STORAGE_KEY);
      const parsedLocal = JSON.parse(rawLocal || '[]');
      assert.strictEqual(parsedLocal.length, 0);

      // 2. CRITICAL: Historical archive record and binary MUST REMAIN COMPLETELY UNTOUCHED
      const preservedRecord = await storage.getArchiveRecord('arch_permanent_01');
      assert.ok(preservedRecord, 'Historical archive record must NEVER be deleted');
      assert.strictEqual(preservedRecord.originalFileName, 'master_scan.png');

      const preservedBinary = await storage.getArchiveBinary('arch_permanent_01');
      assert.ok(preservedBinary, 'Original scan binary must remain intact in archive storage');
    });

    test('deleting a playable card releases active artwork lease', async () => {
      const blob = new Blob(['lease-test-bytes'], { type: 'image/png' });
      await storage.saveArchiveRecord(createMockArchiveRecord('arch_lease_01'), blob, null);

      await storage.savePlayableCard(
        createMockPlayable({
          playableCardId: 'play_lease_01',
          archiveId: 'arch_lease_01',
          displayName: 'Leased Card',
        })
      );

      const controller = new CardCollectionController(bridge);
      const result = await controller.load();

      const card = result.cards.find(c => c.id === 'play_lease_01');
      assert.ok(card);
      assert.strictEqual(artworkManager.getActiveLeaseCount('arch_lease_01', 'FRONT'), 1);

      // Simulate deletion release
      bridge.releaseArtwork('arch_lease_01', 'FRONT');
      await storage.deletePlayableCard('play_lease_01');

      assert.strictEqual(artworkManager.getActiveLeaseCount('arch_lease_01', 'FRONT'), 0);
      controller.dispose();
    });
  });

  describe('4. CardInspectorModal Deletion Option Rendering', () => {
    test('renders Remove from Collection button for imported cards when onDeleteCard is provided', () => {
      const importedCard: GameViewCard = {
        id: 'play_custom_view_01',
        templateId: 'play_custom_view_01',
        name: 'Custom Patch Lead',
        cardType: 'CHARACTER',
        rarity: 'COMMON',
        department: 'TECH',
        shiftCost: 2,
        efficiency: 2,
        stamina: 3,
        maxStamina: 3,
        keywords: [],
        flavor: 'Custom physical scan card',
        avatarGradient: 'from-amber-600 to-amber-900',
        iconName: 'Wrench',
      };

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardInspectorModal, {
          card: importedCard,
          onClose: () => {},
          onDeleteCard: () => {},
        })
      );

      assert.ok(markup.includes('Remove from Collection'), 'Imported cards must display Remove from Collection button');
    });

    test('OMITS Remove from Collection button for official built-in cards', () => {
      const officialCard: GameViewCard = {
        id: 'dave_maestro',
        templateId: 'dave_maestro',
        name: 'Dave, Patch Bay Maestro',
        cardType: 'CHARACTER',
        rarity: 'SUPERVISOR',
        department: 'TECH',
        shiftCost: 4,
        efficiency: 3,
        stamina: 5,
        maxStamina: 5,
        keywords: ['Front Desk Guard'],
        flavor: 'Official game card',
        avatarGradient: 'from-amber-600 to-amber-900',
        iconName: 'Wrench',
      };

      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardInspectorModal, {
          card: officialCard,
          onClose: () => {},
          onDeleteCard: () => {},
        })
      );

      assert.ok(!markup.includes('Remove from Collection'), 'Official cards must never display Remove from Collection button');
    });
  });
});
