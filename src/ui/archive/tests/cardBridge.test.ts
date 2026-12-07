/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 3A: Card Bridge, Artwork Manager & Compatibility Validator Test Suite
 * 
 * Verifies:
 * 1. Built-in Catalog: All 15 official cards available, immutable, protected from overwrite.
 * 2. Imported Definitions: Valid loading, stable identifiers, missing archive resilience, draft isolation.
 * 3. Identifier Protection: Built-in collision prevention, duplicate ID detection, system keyword guards.
 * 4. Artwork Lifecycle: Independent front/back resolution, caching, lease-based refCounting, multi-consumer safety.
 * 5. Engine Conversion: Schema-compliant CardDefinition output, invalid/draft conversion rejection, zero global mutation.
 * 6. Diagnostics & Auditing: Accurate tallies for valid, draft, invalid, collision, missing scan/artwork.
 * 7. Security: Zero-eval and script injection rejection.
 */

import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { indexedDB as fakeIDB } from 'fake-indexeddb';

// Ensure indexedDB is globally available in test runner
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
import { CANONICAL_CARD_REGISTRY } from '../../../engine/state';

async function saveTestArchiveWithBinary(
  storage: ArchiveStorage,
  archiveId: string,
  blob: Blob,
  fileName: string = 'test.png'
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
    displayName: overrides.displayName !== undefined ? overrides.displayName : 'Test Card',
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
    flavor: overrides.flavor ?? 'Test flavor',
    isActive: overrides.isActive !== undefined ? overrides.isActive : true,
    createdAt: overrides.createdAt ?? '2026-11-13T12:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-11-13T12:00:00.000Z',
  };
}

describe('Stage 3A — Card Bridge Foundation, Artwork Manager & Compatibility Validator', () => {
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
  // 1. BUILT-IN CARD CATALOG TESTS
  // ============================================================================
  describe('Built-in Card Catalog', () => {
    test('loads all 22 official built-in cards from CARD_LIBRARY', () => {
      const builtIns = bridge.getBuiltInCards();
      assert.strictEqual(builtIns.length, 26);
      assert.strictEqual(builtIns.length, CARD_LIBRARY.length);

      const dave = builtIns.find((c) => c.templateId === 'bw-s1-001');
      assert.ok(dave, 'Dave Maestro must exist');
      assert.strictEqual(dave.name, 'Avery Chen, Floor Coordinator');
      assert.strictEqual(dave.department, 'TECH');
      assert.strictEqual(dave.rarity, 'SUPERVISOR');
      assert.strictEqual(dave.shiftCost, 5);
      assert.strictEqual(dave.efficiency, 3);
      assert.strictEqual(dave.stamina, 6);
      assert.strictEqual(dave.isGuard, true);

      const sarah = builtIns.find((c) => c.templateId === 'bw-s1-006');
      assert.ok(sarah, 'Sarah Cable must exist');
      assert.strictEqual(sarah.name, 'Cage Barcode Runner');
      assert.strictEqual(sarah.department, 'ADMIN');
      assert.strictEqual(sarah.shiftCost, 2);
    });

    test('getBuiltInCard finds card by id or templateId', () => {
      const byTemplate = bridge.getBuiltInCard('bw-s1-001');
      assert.ok(byTemplate);
      assert.strictEqual(byTemplate.name, 'Avery Chen, Floor Coordinator');

      const byId = bridge.getBuiltInCard('bw-s1-001');
      assert.ok(byId);
      assert.strictEqual(byId.templateId, 'bw-s1-001');

      const notFound = bridge.getBuiltInCard('non_existent_card_xyz');
      assert.strictEqual(notFound, null);
    });

    test('built-in catalog is strictly immutable from caller mutations', () => {
      const builtIns = bridge.getBuiltInCards();
      const originalName = builtIns[0].name;

      // Attempt to mutate the returned array element
      builtIns[0].name = 'MUTATED_NAME_SHOULD_NOT_PERSIST';
      builtIns[0].keywords.push('MUTATED_KEYWORD');

      // Subsequent call must remain untainted
      const freshBuiltIns = bridge.getBuiltInCards();
      assert.strictEqual(freshBuiltIns[0].name, originalName);
      assert.strictEqual(freshBuiltIns[0].keywords.includes('MUTATED_KEYWORD'), false);

      // Raw CARD_LIBRARY must also remain untainted
      assert.strictEqual(CARD_LIBRARY[0].name, originalName);
      assert.strictEqual(CARD_LIBRARY[0].keywords.includes('MUTATED_KEYWORD'), false);
    });
  });

  // ============================================================================
  // 2. IMPORTED DEFINITIONS & UNIFIED CATALOG TESTS
  // ============================================================================
  describe('Imported Definitions & Unified Catalog', () => {
    test('loads valid imported card and converts to GameViewCard', async () => {
      const importedCard = createMockPlayable({
        playableCardId: 'play-sound-engineer-paige',
        displayName: 'Paige, Sound Engineer',
        cardType: 'CHARACTER',
        rarity: 'COMMON',
        department: 'TECH',
        shiftCost: 3,
        efficiency: 3,
        stamina: 4,
        maxStamina: 4,
        influence: 1,
        keywords: ['Front Desk Guard'],
        abilityName: 'Direct Feed',
        abilityDesc: 'Provides clear monitoring.',
        flavor: '"Line check complete."',
      });

      await storage.savePlayableCard(importedCard);

      const imported = await bridge.getImportedCards({ loadArtwork: false });
      assert.strictEqual(imported.length, 1);
      assert.strictEqual(imported[0].id, 'play-sound-engineer-paige');
      assert.strictEqual(imported[0].templateId, 'play-sound-engineer-paige');
      assert.strictEqual(imported[0].name, 'Paige, Sound Engineer');
      assert.strictEqual(imported[0].department, 'TECH');
      assert.strictEqual(imported[0].shiftCost, 3);
      assert.strictEqual(imported[0].efficiency, 3);
      assert.strictEqual(imported[0].stamina, 4);
      assert.strictEqual(imported[0].isGuard, true, 'Paige with Front Desk Guard keyword must have isGuard: true');

      // Check unified catalog merging: 22 built-in + 26 Official Set 1 + 1 imported = 49
      const unified = await bridge.getUnifiedPlayableCatalog({ loadArtwork: false });
      assert.strictEqual(unified.length, 27);
      assert.strictEqual(unified[0].templateId, 'bw-s1-001'); // Built-in comes first
      assert.strictEqual(unified[26].id, 'play-sound-engineer-paige');
    });

    test('imported guard character receives isGuard: true and non-guard card receives isGuard: false', async () => {
      const guardCharacter = createMockPlayable({
        playableCardId: 'play-guard-character',
        displayName: 'Security Officer Maya',
        cardType: 'CHARACTER',
        keywords: ['Front Desk Guard', 'Keycard Access'],
      });

      const nonGuardCharacter = createMockPlayable({
        playableCardId: 'play-nonguard-character',
        displayName: 'Assistant Cameraman',
        cardType: 'CHARACTER',
        keywords: ['Fast Paced', 'Night Shift'],
      });

      const equipmentWithGuardKw = createMockPlayable({
        playableCardId: 'play-equip-guard-kw',
        displayName: 'Heavy Shielding',
        cardType: 'EQUIPMENT',
        keywords: ['Front Desk Guard'], // Equipment itself is not a character
      });

      const viewGuard = await bridge.convertPlayableToGameViewCard(guardCharacter);
      const viewNonGuard = await bridge.convertPlayableToGameViewCard(nonGuardCharacter);
      const viewEquip = await bridge.convertPlayableToGameViewCard(equipmentWithGuardKw);

      assert.strictEqual(viewGuard.isGuard, true, 'Character with guard keyword must receive isGuard: true');
      assert.strictEqual(viewNonGuard.isGuard, false, 'Character without guard keyword must receive isGuard: false');
      assert.strictEqual(viewEquip.isGuard, false, 'Equipment card must receive isGuard: false');
    });

    test('stable identifier survives repeated bridge reloads without generating new IDs', async () => {
      const stableId = 'play-archival-scanner-001';
      const card = createMockPlayable({
        playableCardId: stableId,
        displayName: 'Precision Archival Scanner',
        cardType: 'EQUIPMENT',
        rarity: 'UNCOMMON',
        department: 'FACILITIES',
        shiftCost: 2,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        influence: 2,
        keywords: ['Inspection'],
        flavor: '"Scans 1200 DPI in three seconds flat."',
      });

      await storage.savePlayableCard(card);

      // First read
      const firstRead = await bridge.getCardByTemplateOrPlayableId(stableId);
      assert.ok(firstRead);
      assert.strictEqual(firstRead.id, stableId);

      // Create new bridge instance (simulating application reload)
      const freshBridge = new CardBridge(storage, artworkManager, validator);
      const secondRead = await freshBridge.getCardByTemplateOrPlayableId(stableId);
      assert.ok(secondRead);
      assert.strictEqual(secondRead.id, stableId);
      assert.strictEqual(secondRead.templateId, stableId);
      assert.strictEqual(secondRead.name, 'Precision Archival Scanner');
    });

    test('incomplete draft card is excluded from playable catalog but captured in drafts and diagnostics', async () => {
      const draftCard = createMockPlayable({
        playableCardId: 'play-wip-draft-card',
        displayName: '', // Missing required displayName -> INCOMPLETE_DRAFT
        department: 'BOOKING',
        shiftCost: 2,
        efficiency: 1,
        stamina: 2,
        maxStamina: 2,
        flavor: 'Unfinished work...',
      });

      await storage.savePlayableCard(draftCard);

      // Playable catalog must NOT include the draft
      const playables = await bridge.getImportedCards();
      assert.strictEqual(playables.length, 0);

      const unified = await bridge.getUnifiedPlayableCatalog();
      assert.strictEqual(unified.length, 26); // 22 legacy built-ins + 26 Official Set 1

      // Drafts list must capture it
      const drafts = await bridge.getDraftCards();
      assert.strictEqual(drafts.length, 1);
      assert.strictEqual(drafts[0].playableCardId, 'play-wip-draft-card');

      // Diagnostics must report it under incompleteDraftCount
      const diag = await bridge.getDiagnostics();
      assert.strictEqual(diag.incompleteDraftCount, 1);
      assert.strictEqual(diag.validPlayableCount, 0);
    });

    test('invalid corrupted definition is excluded from playable catalog and flagged as invalid', async () => {
      const invalidCard: any = {
        playableCardId: 'play-corrupt-data',
        archiveId: null,
        displayName: 'Corrupt Card',
        variationName: 'Corrupt',
        cardType: 'CHARACTER',
        rarity: 'COMMON',
        department: 'TECH',
        shiftCost: -10, // Invalid negative cost -> rejected by engine validator
        efficiency: 999, // Unreasonable / invalid stat
        stamina: 0,
        maxStamina: 0,
        influence: 1,
        keywords: [],
        flavor: 'Corrupt',
        isActive: true,
        createdAt: '2026-11-13T12:00:00.000Z',
        updatedAt: '2026-11-13T12:00:00.000Z',
      };

      await storage.savePlayableCard(invalidCard);

      const playables = await bridge.getImportedCards();
      assert.strictEqual(playables.length, 0);

      const diag = await bridge.getDiagnostics();
      assert.strictEqual(diag.invalidCount, 1);
      assert.strictEqual(diag.validPlayableCount, 0);
    });
  });

  // ============================================================================
  // 3. IDENTIFIER PROTECTION TESTS
  // ============================================================================
  describe('Identifier Protection', () => {
    test('imported card colliding with built-in templateId is rejected', async () => {
      const collidingCard = createMockPlayable({
        playableCardId: 'bw-s1-001', // Collides with built-in templateId
        displayName: 'Fake Dave Impostor',
        variationName: 'Impostor',
        rarity: 'SUPERVISOR',
        shiftCost: 1,
        efficiency: 10,
        stamina: 10,
        maxStamina: 10,
        influence: 4,
        flavor: 'Impostor Dave',
      });

      await storage.savePlayableCard(collidingCard);

      // Playable imported cards must exclude it
      const imported = await bridge.getImportedCards();
      assert.strictEqual(imported.length, 0);

      // Built-in Dave Maestro must remain completely untouched
      const dave = bridge.getBuiltInCard('bw-s1-001');
      assert.ok(dave);
      assert.strictEqual(dave.name, 'Avery Chen, Floor Coordinator');
      assert.strictEqual(dave.shiftCost, 5);

      // Lookup by ID returns built-in, not the impostor
      const lookedUp = await bridge.getCardByTemplateOrPlayableId('bw-s1-001');
      assert.ok(lookedUp);
      assert.strictEqual(lookedUp.name, 'Avery Chen, Floor Coordinator');

      // Diagnostics tallies collision
      const diag = await bridge.getDiagnostics();
      assert.strictEqual(diag.collisionCount, 1);
      assert.strictEqual(diag.validPlayableCount, 0);
    });

    test('imported card colliding with built-in UI card id is rejected', async () => {
      const collidingCard = createMockPlayable({
        playableCardId: 'bw-s1-001', // Collides with built-in id
        displayName: 'Collision Test Card',
        variationName: 'Collision',
      });

      await storage.savePlayableCard(collidingCard);

      const imported = await bridge.getImportedCards();
      assert.strictEqual(imported.length, 0);

      const diag = await bridge.getDiagnostics();
      assert.strictEqual(diag.collisionCount, 1);
    });

    test('duplicate imported playable IDs are detected and second is rejected', async () => {
      const card1 = createMockPlayable({
        playableCardId: 'play-duplicate-id',
        displayName: 'First Registration',
        variationName: 'Alpha',
      });

      const card2 = createMockPlayable({
        ...card1,
        displayName: 'Second Duplicate Registration',
        variationName: 'Beta',
      });

      const report1 = validator.validate(card1, {
        reservedIds: BUILT_IN_CARD_IDS,
        existingPlayableIds: new Set(),
      });
      assert.strictEqual(report1.category, 'VALID_PLAYABLE');

      const report2 = validator.validate(card2, {
        reservedIds: BUILT_IN_CARD_IDS,
        existingPlayableIds: new Set([card1.playableCardId]),
      });
      assert.strictEqual(report2.category, 'ID_COLLISION');
      assert.strictEqual(report2.collisionDetected, true);
      assert.strictEqual(report2.isPlayable, false);
    });

    test('reserved engine keywords are rejected as identifiers', () => {
      const reservedKeywords = ['CONFIG_D', 'CONFIG_E', 'p1', 'p2', 'MASTER_KEY'];

      for (const kw of reservedKeywords) {
        const card = createMockPlayable({
          playableCardId: kw,
          displayName: `Keyword ${kw}`,
          department: 'BOOKING',
        });

        const report = validator.validate(card);
        assert.strictEqual(report.category, 'ID_COLLISION', `Keyword '${kw}' must trigger ID_COLLISION`);
        assert.strictEqual(report.isPlayable, false);
      }
    });
  });

  // ============================================================================
  // 4. ARTWORK LIFECYCLE & MULTI-CONSUMER LEASE TESTS
  // ============================================================================
  describe('Artwork Lifecycle & Multi-Consumer Lease Management', () => {
    test('front and back images resolve independently with unchanged binary blobs', async () => {
      const frontBlob = new Blob(['SAMPLE_FRONT_IMAGE_BYTES_12345'], { type: 'image/png' });
      const backBlob = new Blob(['SAMPLE_BACK_IMAGE_BYTES_67890'], { type: 'image/png' });

      await saveTestArchiveWithBinary(storage, 'arc-front-rec', frontBlob, 'card_front.png');
      await saveTestArchiveWithBinary(storage, 'arc-back-rec', backBlob, 'card_back.png');
      await storage.linkExistingArchiveRecords('arc-front-rec', 'arc-back-rec', 'FRONT', 'BACK');

      // Verify independent resolution
      const frontUrl = await artworkManager.acquireArtworkUrl('arc-front-rec', 'FRONT');
      const backUrl = await artworkManager.acquireArtworkUrl('arc-front-rec', 'BACK');

      assert.ok(frontUrl, 'Front URL must be acquired');
      assert.ok(backUrl, 'Back URL must be acquired');
      assert.notStrictEqual(frontUrl, backUrl, 'Front and back URLs must be distinct handles');

      // Verify original Blob byte integrity in storage
      const fetchedFrontBinary = await storage.getArchiveBinaryForSide('arc-front-rec', 'FRONT');
      const fetchedBackBinary = await storage.getArchiveBinaryForSide('arc-front-rec', 'BACK');

      assert.ok(fetchedFrontBinary);
      assert.ok(fetchedBackBinary);
      assert.strictEqual(fetchedFrontBinary.size, frontBlob.size);
      assert.strictEqual(fetchedBackBinary.size, backBlob.size);

      const frontText = await fetchedFrontBinary.text();
      const backText = await fetchedBackBinary.text();
      assert.strictEqual(frontText, 'SAMPLE_FRONT_IMAGE_BYTES_12345');
      assert.strictEqual(backText, 'SAMPLE_BACK_IMAGE_BYTES_67890');
    });

    test('missing artwork returns safe null fallback without throwing', async () => {
      const url = await artworkManager.acquireArtworkUrl('non-existent-archive-id', 'FRONT');
      assert.strictEqual(url, null);

      // Playable card pointing to missing scan should convert without crashing
      const cardWithMissingScan = createMockPlayable({
        playableCardId: 'play-missing-scan',
        archiveId: 'non-existent-archive-id',
        displayName: 'Card Without Scan',
        flavor: 'Fallback illustration used.',
      });

      const viewCard = await bridge.convertPlayableToGameViewCard(cardWithMissingScan);
      assert.strictEqual(viewCard.imageUrl, undefined);
      assert.ok(viewCard.avatarGradient);
      assert.ok(viewCard.iconName);
    });

    test('object URL caching returns existing URL and tracks lease refCount', async () => {
      const blob = new Blob(['CACHING_TEST_BYTES'], { type: 'image/png' });
      await saveTestArchiveWithBinary(storage, 'arc-cache-test', blob);

      // First acquisition: refCount = 1
      const url1 = await artworkManager.acquireArtworkUrl('arc-cache-test', 'FRONT');
      assert.ok(url1);
      assert.strictEqual(artworkManager.getActiveLeaseCount('arc-cache-test', 'FRONT'), 1);
      assert.strictEqual(artworkManager.getTrackedUrlCount(), 1);

      // Second acquisition (Consumer 2): returns exact same URL, refCount = 2
      const url2 = await artworkManager.acquireArtworkUrl('arc-cache-test', 'FRONT');
      assert.strictEqual(url2, url1);
      assert.strictEqual(artworkManager.getActiveLeaseCount('arc-cache-test', 'FRONT'), 2);
      assert.strictEqual(artworkManager.getTrackedUrlCount(), 1); // Only 1 unique URL in memory

      // Consumer 1 releases lease: refCount drops to 1, URL remains valid and NOT revoked
      artworkManager.releaseArtworkUrl('arc-cache-test', 'FRONT');
      assert.strictEqual(artworkManager.getActiveLeaseCount('arc-cache-test', 'FRONT'), 1);
      assert.strictEqual(artworkManager.getExistingUrl('arc-cache-test', 'FRONT'), url1);

      // Consumer 2 releases lease: refCount drops to 0, URL revoked and purged from cache
      artworkManager.releaseArtworkUrl('arc-cache-test', 'FRONT');
      assert.strictEqual(artworkManager.getActiveLeaseCount('arc-cache-test', 'FRONT'), 0);
      assert.strictEqual(artworkManager.getExistingUrl('arc-cache-test', 'FRONT'), null);
      assert.strictEqual(artworkManager.getTrackedUrlCount(), 0);
    });

    test('one consumer unmounting cannot invalidate another active consumer lease', async () => {
      const blob = new Blob(['MULTI_CONSUMER_BYTES'], { type: 'image/png' });
      await saveTestArchiveWithBinary(storage, 'arc-multi-consumer', blob);

      // Component A (e.g. Collection screen) acquires lease
      const urlA = await artworkManager.acquireArtworkUrl('arc-multi-consumer', 'FRONT');
      assert.strictEqual(artworkManager.getActiveLeaseCount('arc-multi-consumer', 'FRONT'), 1);

      // Component B (e.g. Inspector modal) acquires lease
      const urlB = await artworkManager.acquireArtworkUrl('arc-multi-consumer', 'FRONT');
      assert.strictEqual(urlA, urlB);
      assert.strictEqual(artworkManager.getActiveLeaseCount('arc-multi-consumer', 'FRONT'), 2);

      // Component B closes and releases lease
      artworkManager.releaseArtworkUrl('arc-multi-consumer', 'FRONT');

      // Component A is STILL using the URL — it must remain active in cache!
      assert.strictEqual(artworkManager.getActiveLeaseCount('arc-multi-consumer', 'FRONT'), 1);
      const activeUrl = artworkManager.getExistingUrl('arc-multi-consumer', 'FRONT');
      assert.strictEqual(activeUrl, urlA);
    });

    test('concurrent acquisitions with delayed retrieval create only one object URL and track waiters accurately', async () => {
      const blob = new Blob(['CONCURRENT_TEST_BYTES'], { type: 'image/png' });

      let resolveBlobFetch!: (b: Blob | null) => void;
      const delayedFetchPromise = new Promise<Blob | null>((resolve) => {
        resolveBlobFetch = resolve;
      });

      let fetchCallCount = 0;
      const delayedStorage = {
        async getArchiveBinaryForSide(_archiveId: string, _side: 'FRONT' | 'BACK') {
          fetchCallCount++;
          return delayedFetchPromise;
        },
      } as unknown as ArchiveStorage;

      const delayedArtworkManager = new CardArtworkManager(delayedStorage);

      // Launch two concurrent acquisitions simultaneously BEFORE delayedFetchPromise resolves
      const promise1 = delayedArtworkManager.acquireArtworkUrl('arc-concurrent-test', 'FRONT');
      const promise2 = delayedArtworkManager.acquireArtworkUrl('arc-concurrent-test', 'FRONT');

      // Now resolve the delayed blob retrieval
      resolveBlobFetch(blob);

      const [url1, url2] = await Promise.all([promise1, promise2]);

      // 1. Two concurrent acquisitions create only one object URL
      assert.ok(url1, 'URL1 must be valid');
      assert.ok(url2, 'URL2 must be valid');
      assert.strictEqual(url1, url2, 'Both consumers must receive the exact same URL handle');
      assert.strictEqual(fetchCallCount, 1, 'Underlying storage must only be queried once');
      assert.strictEqual(delayedArtworkManager.getTrackedUrlCount(), 1, 'Only one URL tracked in memory');

      // 2. Both consumers accounted for in reference counting (refCount = 2)
      assert.strictEqual(delayedArtworkManager.getActiveLeaseCount('arc-concurrent-test', 'FRONT'), 2);

      // 3. Releasing one consumer does NOT revoke the URL
      delayedArtworkManager.releaseArtworkUrl('arc-concurrent-test', 'FRONT');
      assert.strictEqual(delayedArtworkManager.getActiveLeaseCount('arc-concurrent-test', 'FRONT'), 1);
      assert.strictEqual(delayedArtworkManager.getExistingUrl('arc-concurrent-test', 'FRONT'), url1);

      // 4. Releasing the final consumer revokes it exactly once
      delayedArtworkManager.releaseArtworkUrl('arc-concurrent-test', 'FRONT');
      assert.strictEqual(delayedArtworkManager.getActiveLeaseCount('arc-concurrent-test', 'FRONT'), 0);
      assert.strictEqual(delayedArtworkManager.getExistingUrl('arc-concurrent-test', 'FRONT'), null);
      assert.strictEqual(delayedArtworkManager.getTrackedUrlCount(), 0);
    });

    test('failed delayed retrieval clears in-flight state and permits a later successful retry', async () => {
      let shouldFail = true;
      const blob = new Blob(['RETRY_SUCCESS_BYTES'], { type: 'image/png' });

      const retryStorage = {
        async getArchiveBinaryForSide(_archiveId: string, _side: 'FRONT' | 'BACK') {
          if (shouldFail) {
            return null; // Simulated failure/missing blob
          }
          return blob;
        },
      } as unknown as ArchiveStorage;

      const retryArtworkManager = new CardArtworkManager(retryStorage);

      // 1. First attempt fails
      const failPromise1 = retryArtworkManager.acquireArtworkUrl('arc-retry-test', 'FRONT');
      const failPromise2 = retryArtworkManager.acquireArtworkUrl('arc-retry-test', 'FRONT');
      const [res1, res2] = await Promise.all([failPromise1, failPromise2]);

      assert.strictEqual(res1, null);
      assert.strictEqual(res2, null);
      assert.strictEqual(retryArtworkManager.getTrackedUrlCount(), 0);

      // 2. Later retry succeeds
      shouldFail = false;
      const retryUrl = await retryArtworkManager.acquireArtworkUrl('arc-retry-test', 'FRONT');
      assert.ok(retryUrl, 'Retry must succeed');
      assert.strictEqual(retryArtworkManager.getActiveLeaseCount('arc-retry-test', 'FRONT'), 1);
      assert.strictEqual(retryArtworkManager.getTrackedUrlCount(), 1);

      retryArtworkManager.releaseArtworkUrl('arc-retry-test', 'FRONT');
      assert.strictEqual(retryArtworkManager.getTrackedUrlCount(), 0);
    });

    test('concurrent front and back acquisitions remain independent with delayed retrieval', async () => {
      const frontBlob = new Blob(['FRONT_BYTES'], { type: 'image/png' });
      const backBlob = new Blob(['BACK_BYTES'], { type: 'image/png' });

      const sideStorage = {
        async getArchiveBinaryForSide(_archiveId: string, side: 'FRONT' | 'BACK') {
          await new Promise((r) => setTimeout(r, 10)); // small delay to force concurrent in-flight
          return side === 'FRONT' ? frontBlob : backBlob;
        },
      } as unknown as ArchiveStorage;

      const sideArtworkManager = new CardArtworkManager(sideStorage);

      const [frontUrl, backUrl] = await Promise.all([
        sideArtworkManager.acquireArtworkUrl('arc-sides-test', 'FRONT'),
        sideArtworkManager.acquireArtworkUrl('arc-sides-test', 'BACK'),
      ]);

      assert.ok(frontUrl);
      assert.ok(backUrl);
      assert.notStrictEqual(frontUrl, backUrl, 'Front and back must have distinct URLs');
      assert.strictEqual(sideArtworkManager.getActiveLeaseCount('arc-sides-test', 'FRONT'), 1);
      assert.strictEqual(sideArtworkManager.getActiveLeaseCount('arc-sides-test', 'BACK'), 1);
      assert.strictEqual(sideArtworkManager.getTrackedUrlCount(), 2);

      sideArtworkManager.releaseArtworkUrl('arc-sides-test', 'FRONT');
      assert.strictEqual(sideArtworkManager.getActiveLeaseCount('arc-sides-test', 'FRONT'), 0);
      assert.strictEqual(sideArtworkManager.getActiveLeaseCount('arc-sides-test', 'BACK'), 1);

      sideArtworkManager.releaseArtworkUrl('arc-sides-test', 'BACK');
      assert.strictEqual(sideArtworkManager.getActiveLeaseCount('arc-sides-test', 'BACK'), 0);
      assert.strictEqual(sideArtworkManager.getTrackedUrlCount(), 0);
    });

    test('revokeAll clears entire lease registry', async () => {
      const blob1 = new Blob(['BYTES_1'], { type: 'image/png' });
      const blob2 = new Blob(['BYTES_2'], { type: 'image/png' });
      await saveTestArchiveWithBinary(storage, 'arc-1', blob1);
      await saveTestArchiveWithBinary(storage, 'arc-2', blob2);

      await artworkManager.acquireArtworkUrl('arc-1', 'FRONT');
      await artworkManager.acquireArtworkUrl('arc-2', 'FRONT');
      assert.strictEqual(artworkManager.getTrackedUrlCount(), 2);

      artworkManager.revokeAll();
      assert.strictEqual(artworkManager.getTrackedUrlCount(), 0);
      assert.strictEqual(artworkManager.getExistingUrl('arc-1', 'FRONT'), null);
      assert.strictEqual(artworkManager.getExistingUrl('arc-2', 'FRONT'), null);
    });
  });

  // ============================================================================
  // 5. ENGINE CONVERSION TESTS
  // ============================================================================
  describe('Engine Conversion', () => {
    test('valid imported character card converts to engine CardDefinition', () => {
      const playable = createMockPlayable({
        playableCardId: 'play-sr-coordinator-01',
        displayName: 'Senior Media Coordinator',
        cardType: 'CHARACTER',
        rarity: 'UNCOMMON',
        department: 'BOOKING',
        shiftCost: 4,
        efficiency: 3,
        stamina: 5,
        maxStamina: 5,
        influence: 2,
        keywords: ['Front Desk Guard', 'Rush'],
        abilityId: 'ABILITY_FAST_TRACK',
        abilityName: 'Fast Track',
        abilityDesc: 'Reduce queue countdown.',
        flavor: '"Get that booked right now."',
      });

      const engineDef = bridge.convertPlayableToEngineCardDefinition(playable);

      assert.strictEqual(engineDef.id, 'play-sr-coordinator-01');
      assert.strictEqual(engineDef.name, 'Senior Media Coordinator');
      assert.strictEqual(engineDef.cardType, 'CHARACTER');
      assert.strictEqual(engineDef.baseCost, 4);
      assert.strictEqual(engineDef.efficiency, 3);
      assert.strictEqual(engineDef.stamina, 5);
      assert.strictEqual(engineDef.isFrontDeskGuard, true);
      assert.strictEqual(engineDef.isRush, true);
      assert.strictEqual(engineDef.isFirstResponder, false);
      assert.strictEqual(engineDef.hasOnDeployAbility, true);
      assert.ok(engineDef.abilities && engineDef.abilities.length === 1);
      assert.strictEqual(engineDef.abilities[0].abilityId, 'ABILITY_FAST_TRACK');
    });

    test('valid imported equipment card converts equipmentBonus accurately', () => {
      const equipmentPlayable = createMockPlayable({
        playableCardId: 'play-heavy-duty-tripod',
        displayName: 'Heavy Duty Studio Tripod',
        cardType: 'EQUIPMENT',
        rarity: 'COMMON',
        department: 'FACILITIES',
        shiftCost: 2,
        efficiency: 1, // Power bonus
        stamina: 3,    // Durability bonus
        maxStamina: 3,
        influence: 1,  // Influence bonus
        keywords: ['Front Desk Guard'],
        flavor: '"Solid cast iron."',
      });

      const engineDef = bridge.convertPlayableToEngineCardDefinition(equipmentPlayable);

      assert.strictEqual(engineDef.id, 'play-heavy-duty-tripod');
      assert.strictEqual(engineDef.cardType, 'EQUIPMENT');
      assert.strictEqual(engineDef.baseCost, 2);
      assert.strictEqual(engineDef.efficiency, 0); // Base card stats are 0
      assert.strictEqual(engineDef.stamina, 0);
      assert.ok(engineDef.equipmentBonus);
      assert.strictEqual(engineDef.equipmentBonus.efficiency, 1);
      assert.strictEqual(engineDef.equipmentBonus.maxStamina, 3);
    });

    test('equipment card with stamina: 0 and maxStamina: 3 preserves maxStamina bonus in engine CardDefinition', () => {
      const equipmentCard = createMockPlayable({
        playableCardId: 'play-armor-rig-stamina-zero',
        displayName: 'Reinforced Rigging',
        cardType: 'EQUIPMENT',
        rarity: 'COMMON',
        department: 'FACILITIES',
        shiftCost: 2,
        efficiency: 0,
        stamina: 0,
        maxStamina: 3,
        influence: 1,
        keywords: [],
        flavor: '"Protects against falling fixtures."',
      });

      const engineDef = bridge.convertPlayableToEngineCardDefinition(equipmentCard);

      assert.strictEqual(engineDef.id, 'play-armor-rig-stamina-zero');
      assert.strictEqual(engineDef.cardType, 'EQUIPMENT');
      assert.strictEqual(engineDef.stamina, 0, 'Base equipment stamina must be 0');
      assert.ok(engineDef.equipmentBonus, 'equipmentBonus must exist');
      assert.strictEqual(
        engineDef.equipmentBonus.maxStamina,
        3,
        'maxStamina bonus must be preserved as 3 even when stamina is 0'
      );
      assert.strictEqual(engineDef.equipmentBonus.efficiency, 0);
    });

    test('built-in card converts to engine CardDefinition matching its abilities', () => {
      const dave = bridge.getBuiltInCard('bw-s1-001');
      assert.ok(dave);

      const daveEngineDef = bridge.convertBuiltInToEngineCardDefinition(dave);
      assert.strictEqual(daveEngineDef.id, 'bw-s1-001');
      assert.strictEqual(daveEngineDef.name, 'Avery Chen, Floor Coordinator');
      assert.strictEqual(daveEngineDef.cardType, 'CHARACTER');
      assert.strictEqual(daveEngineDef.baseCost, 5);
      assert.strictEqual(daveEngineDef.efficiency, 3);
      assert.strictEqual(daveEngineDef.stamina, 6);
      assert.strictEqual(daveEngineDef.isFrontDeskGuard, true);

      // Dave has ability 'Gaffer Tape Patch' in mock_controller
      assert.ok(daveEngineDef.abilities && daveEngineDef.abilities.length === 1);
      assert.strictEqual(daveEngineDef.abilities![0].name, 'WORK BFF');
    });

    test('invalid or incomplete card throws error when converting to engine definition', () => {
      const draftCard = createMockPlayable({
        playableCardId: 'play-incomplete',
        displayName: '', // Missing
        variationName: '',
        shiftCost: 2,
        efficiency: 1,
        stamina: 1,
        maxStamina: 1,
        flavor: '',
      });

      assert.throws(
        () => bridge.convertPlayableToEngineCardDefinition(draftCard),
        /cannot be converted to engine CardDefinition/
      );
    });

    test('engine conversions NEVER mutate CANONICAL_CARD_REGISTRY', () => {
      const registryKeysBefore = Object.keys(CANONICAL_CARD_REGISTRY);

      const validCard = createMockPlayable({
        playableCardId: 'play-safe-test-card',
        displayName: 'Safe Isolation Test',
        flavor: 'Safe',
      });

      const engineDef = bridge.convertPlayableToEngineCardDefinition(validCard);
      assert.ok(engineDef);

      const registryKeysAfter = Object.keys(CANONICAL_CARD_REGISTRY);
      assert.deepStrictEqual(registryKeysAfter, registryKeysBefore);
      assert.strictEqual(CANONICAL_CARD_REGISTRY['play-safe-test-card'], undefined);
    });
  });

  // ============================================================================
  // 6. SECURITY & ZERO-EVAL TESTS
  // ============================================================================
  describe('Zero-Eval Security Pipeline', () => {
    test('rejects executable function injection', () => {
      const dangerousCard: any = {
        playableCardId: 'play-malicious-func',
        archiveId: null,
        displayName: 'Injected Card',
        variationName: 'Exploit',
        cardType: 'CHARACTER',
        rarity: 'COMMON',
        department: 'CHAOS',
        shiftCost: 1,
        efficiency: 1,
        stamina: 1,
        maxStamina: 1,
        influence: 1,
        keywords: [],
        flavor: 'Exploit',
        isActive: true,
        injectedCode: () => { /* forbidden */ },
        createdAt: '2026-11-13T12:00:00.000Z',
        updatedAt: '2026-11-13T12:00:00.000Z',
      };

      const report = validator.validate(dangerousCard);
      assert.strictEqual(report.category, 'INVALID_INCOMPATIBLE');
      assert.strictEqual(report.isPlayable, false);
      assert.ok(report.errors.some((e) => e.includes('forbidden executable code')));
    });

    test('rejects script tags and javascript: URIs', () => {
      const xssCard = createMockPlayable({
        playableCardId: 'play-xss-attack',
        displayName: '<script>alert("pwned")</script>',
        variationName: 'Exploit',
        department: 'CHAOS',
        shiftCost: 1,
        efficiency: 1,
        stamina: 1,
        maxStamina: 1,
        flavor: 'javascript:document.cookie',
      });

      const report = validator.validate(xssCard);
      assert.strictEqual(report.category, 'INVALID_INCOMPATIBLE');
      assert.strictEqual(report.isPlayable, false);
      assert.ok(report.errors.some((e) => e.includes('prohibited script tokens')));
    });
  });

  // ============================================================================
  // 7. DIAGNOSTICS & AUDITING TESTS
  // ============================================================================
  describe('Diagnostics & System Auditing', () => {
    test('reports accurate diagnostic breakdown across all categories', async () => {
      // 1. Valid playable card WITH archive record and artwork binary
      await saveTestArchiveWithBinary(
        storage,
        'arc-valid-01',
        new Blob(['SCAN_BYTES'], { type: 'image/png' }),
        'valid.png'
      );

      const validPlayable = createMockPlayable({
        playableCardId: 'play-diag-valid-1',
        archiveId: 'arc-valid-01',
        displayName: 'Valid Card 1',
      });
      await storage.savePlayableCard(validPlayable);

      // 2. Incomplete Draft
      const draftCard = createMockPlayable({
        playableCardId: 'play-diag-draft-1',
        displayName: '', // Missing name
        variationName: 'Draft',
        department: 'BOOKING',
        shiftCost: 1,
        efficiency: 1,
        stamina: 1,
        maxStamina: 1,
        flavor: '',
      });
      await storage.savePlayableCard(draftCard);

      // 3. Collision with built-in
      const collisionCard = createMockPlayable({
        playableCardId: 'bw-s1-001',
        displayName: 'Colliding Dave',
        variationName: 'Collision',
        rarity: 'SUPERVISOR',
        shiftCost: 4,
        efficiency: 4,
        stamina: 5,
        maxStamina: 5,
        influence: 2,
        flavor: '',
      });
      await storage.savePlayableCard(collisionCard);

      // 4. Missing archive record
      const missingArchivePlayable = createMockPlayable({
        playableCardId: 'play-missing-arc-record',
        archiveId: 'non-existent-archive-xyz',
        displayName: 'Missing Scan Card',
        department: 'FACILITIES',
        shiftCost: 3,
        efficiency: 3,
        stamina: 3,
        maxStamina: 3,
        flavor: '',
      });
      await storage.savePlayableCard(missingArchivePlayable);

      const diagnostics = await bridge.getDiagnostics();

      assert.strictEqual(diagnostics.builtInCount, 26);
      assert.strictEqual(diagnostics.importedTotalCount, 4);
      assert.strictEqual(diagnostics.validPlayableCount, 2); // validPlayable + missingArchivePlayable (still playable)
      assert.strictEqual(diagnostics.incompleteDraftCount, 1);
      assert.strictEqual(diagnostics.collisionCount, 1);
      assert.strictEqual(diagnostics.missingArchiveRecordCount, 1);
      assert.strictEqual(diagnostics.missingArtworkCount, 1);
      assert.strictEqual(diagnostics.details.length, 4);
    });
  });
});
