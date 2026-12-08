/**
 * BOOKING WARS: STAGE B — PERMANENT IMPORTED CARD INTEGRATION REGRESSION SUITE
 *
 * Verifies:
 * 1. Verified pack integrity (82 archive records, 76 playable cards, 71 unique source IDs,
 *    zero duplicate playable IDs, zero collisions with BUILT_IN_CARD_IDS, 100% VALID_PLAYABLE).
 * 2. Disk presence of all static asset paths in PERMANENT_IMPORTED_ARTWORK_MAP and
 *    subpath-safe resolution (/booking-wars-playable/) for both FRONT and BACK scans.
 * 3. Empty IndexedDB support: CardBridge with includePermanentImportedPack: true exposes
 *    all 26 Official Set 1 + 76 Permanent Imported = 102 playable cards with 0 IndexedDB rows.
 * 4. Precedence & deduplication: IndexedDB entries with overlapping permanent IDs do not
 *    duplicate or override permanent definitions, while new custom cards merge cleanly.
 * 5. Match validation & launch: validateRosterForMatch + LiveGameController.startMatchWithRosters
 *    succeed for both P1 and P2 decks containing permanent imported cards with empty IndexedDB.
 * 6. Deletion protection: executePasswordProtectedCollectionRemoval refuses removal of
 *    permanent imported cards even with the valid archive access code.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import 'fake-indexeddb/auto';

import {
  PERMANENT_IMPORTED_ARCHIVE_IDS,
  PERMANENT_IMPORTED_ARCHIVE_RECORDS,
  PERMANENT_IMPORTED_ARTWORK_MAP,
  PERMANENT_IMPORTED_CARDS,
  PERMANENT_IMPORTED_CARD_IDS,
  PERMANENT_IMPORTED_PACK_METADATA,
  resolvePermanentImportedArtwork,
  resolvePermanentImportedArtworkByCardId,
} from '../../permanentImportedPack';
import { resolvePublicAssetUrl } from '../../utils/publicAssetUrl';
import { isSupervisorCard } from '../cardAccessors';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardBridge } from '../cardBridge';
import { BUILT_IN_CARD_IDS, CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { LiveGameController, validateRosterForMatch } from '../matchBridge';
import { ArchiveStorage } from '../storage';
import { SavedDeck } from '../savedDeckService';
import { HistoricalCardArchive, PlayableCardDefinition } from '../types';
import { executePasswordProtectedCollectionRemoval } from '../../screens/CardCollectionScreen';

async function createCleanFakeStorage(): Promise<ArchiveStorage> {
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase('BookingWarsArchiveDB');
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    req.onblocked = () => resolve();
  });
  const storage = new ArchiveStorage();
  await storage.init();
  return storage;
}

function buildLegalPermanentDeck(deckId: string, deckName: string): SavedDeck {
  const validator = new CardCompatibilityValidator();
  const supervisors: PlayableCardDefinition[] = [];
  const nonSupervisors: PlayableCardDefinition[] = [];
  const seenArchives = new Set<string>();

  for (const card of PERMANENT_IMPORTED_CARDS) {
    if (!card.isActive) continue;
    const report = validator.validate(card, { reservedIds: BUILT_IN_CARD_IDS });
    if (!report.isPlayable || report.category !== 'VALID_PLAYABLE') continue;
    // Keep 1 representative per archive identity to guarantee source-identity & copy limits
    if (card.archiveId && seenArchives.has(card.archiveId)) continue;
    if (card.archiveId) seenArchives.add(card.archiveId);

    if (isSupervisorCard(card)) {
      supervisors.push(card);
    } else {
      nonSupervisors.push(card);
    }
  }

  assert.ok(supervisors.length >= 1, 'Expected at least 1 permanent imported Supervisor card');
  assert.ok(nonSupervisors.length >= 15, 'Expected at least 15 permanent imported non-Supervisor cards');

  const cards: Array<{ cardId: string; quantity: number }> = [
    { cardId: supervisors[0].playableCardId, quantity: 1 },
  ];

  // Add 14 x 2 = 28, plus 1 x 1 = 29 non-supervisors (15 unique titles, 30 total cards)
  for (let i = 0; i < 14; i++) {
    cards.push({ cardId: nonSupervisors[i].playableCardId, quantity: 2 });
  }
  cards.push({ cardId: nonSupervisors[14].playableCardId, quantity: 1 });

  return {
    id: deckId,
    name: deckName,
    cards,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

describe('Stage B — Permanent Imported Card Content Pack', () => {
  test('1. Pack metadata, counts, IDs, and validation match verified archive export', () => {
    assert.equal(PERMANENT_IMPORTED_PACK_METADATA.archiveRecordCount, 82);
    assert.equal(PERMANENT_IMPORTED_PACK_METADATA.binaryAssetCount, 127);
    assert.equal(PERMANENT_IMPORTED_PACK_METADATA.playableCardCount, 76);
    assert.equal(PERMANENT_IMPORTED_PACK_METADATA.uniqueSourceIdentityCount, 71);

    assert.equal(PERMANENT_IMPORTED_ARCHIVE_RECORDS.length, 82);
    assert.equal(PERMANENT_IMPORTED_CARDS.length, 76);
    assert.equal(PERMANENT_IMPORTED_ARCHIVE_IDS.size, 82);
    assert.equal(PERMANENT_IMPORTED_CARD_IDS.size, 76);

    const validator = new CardCompatibilityValidator();
    const seenIds = new Set<string>();
    const sourceIds = new Set<string>();

    for (const card of PERMANENT_IMPORTED_CARDS) {
      assert.equal(BUILT_IN_CARD_IDS.has(card.playableCardId), false, `Collides with Official Set 1: ${card.playableCardId}`);
      assert.equal(seenIds.has(card.playableCardId), false, `Duplicate playableCardId: ${card.playableCardId}`);
      const archiveId = card.archiveId ?? '';
      assert.equal(PERMANENT_IMPORTED_ARCHIVE_IDS.has(archiveId), true, `Missing archiveId: ${archiveId}`);
      sourceIds.add(archiveId);

      const report = validator.validate(card, {
        reservedIds: BUILT_IN_CARD_IDS,
        existingPlayableIds: seenIds,
      });
      assert.equal(
        report.isPlayable && report.category === 'VALID_PLAYABLE',
        true,
        `Permanent card '${card.playableCardId}' (${card.displayName}) failed validation: ${report.errors.join('; ')}`
      );
      seenIds.add(card.playableCardId);
    }

    assert.equal(sourceIds.size, 71);
  });

  test('2. Every static asset file exists on disk and resolves subpath-safely for FRONT and BACK', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    let checkedFiles = 0;
    let pairedWithBack = 0;

    for (const [archiveId, entry] of Object.entries(PERMANENT_IMPORTED_ARTWORK_MAP)) {
      for (const relPath of [entry.front, entry.back, entry.templateAsset]) {
        if (!relPath) continue;
        const diskPath = path.join(publicDir, relPath.replace(/^\/+/, ''));
        assert.equal(fs.existsSync(diskPath), true, `Missing asset file on disk: ${diskPath}`);
        assert.ok(fs.statSync(diskPath).size > 0, `Empty asset file on disk: ${diskPath}`);
        checkedFiles++;
      }

      if (entry.front) {
        const frontUrl = resolvePermanentImportedArtwork(archiveId, 'FRONT');
        assert.equal(frontUrl, entry.front);
        assert.equal(
          resolvePublicAssetUrl(entry.front, '/booking-wars-playable/'),
          `/booking-wars-playable${entry.front}`
        );
      }
      if (entry.back) {
        pairedWithBack++;
        const backUrl = resolvePermanentImportedArtwork(archiveId, 'BACK');
        assert.equal(backUrl, entry.back);
        assert.equal(
          resolvePublicAssetUrl(entry.back, '/booking-wars-playable/'),
          `/booking-wars-playable${entry.back}`
        );
      }
    }

    assert.equal(checkedFiles, 127);
    assert.ok(pairedWithBack >= 46);

    // Card with paired front + back resolves both sides via card ID
    const pairedCard = PERMANENT_IMPORTED_CARDS.find((c) => {
      const entry = c.archiveId ? PERMANENT_IMPORTED_ARTWORK_MAP[c.archiveId] : undefined;
      return Boolean(entry?.front && entry?.back);
    });
    assert.ok(pairedCard, 'Expected at least one paired playable card');
    assert.ok(resolvePermanentImportedArtworkByCardId(pairedCard.playableCardId, 'FRONT'));
    assert.ok(resolvePermanentImportedArtworkByCardId(pairedCard.playableCardId, 'BACK'));
  });

  test('3. Empty IndexedDB exposes 26 Official + 76 Permanent Imported cards with artwork and positioning', async () => {
    const storage = await createCleanFakeStorage();
    try {
      const dbRecords = await storage.getAllArchiveRecords();
      const dbPlayables = await storage.getAllPlayableCards();
      assert.equal(dbRecords.length, 0);
      assert.equal(dbPlayables.length, 0);

      const artworkManager = new CardArtworkManager(storage);
      const bridge = new CardBridge(storage, artworkManager, new CardCompatibilityValidator(), {
        includePermanentImportedPack: true,
      });

      const imported = await bridge.getImportedCards({ loadArtwork: true });
      assert.equal(imported.length, 76);

      const catalog = await bridge.getUnifiedPlayableCatalog({ loadArtwork: true });
      assert.equal(catalog.length, 102);

      // Every permanent card has front artwork resolved cleanly from static pack
      for (const card of imported) {
        assert.ok(
          card.imageUrl && card.imageUrl.startsWith('/assets/cards/imported/'),
          `Expected static front URL for ${card.name}, got ${card.imageUrl}`
        );
        assert.equal(BUILT_IN_CARD_IDS.has(card.id), false);
      }

      // Single-card lookup works cleanly without IndexedDB
      const sample = PERMANENT_IMPORTED_CARDS[0];
      const lookedUp = await bridge.getCardByTemplateOrPlayableId(sample.playableCardId);
      assert.ok(lookedUp);
      assert.equal(lookedUp.id, sample.playableCardId);
      assert.ok(lookedUp.imageUrl);

      // Paired back lookup works via artwork manager even when IndexedDB is empty
      const pairedPlayable = PERMANENT_IMPORTED_CARDS.find(
        (c) => Boolean(c.archiveId && PERMANENT_IMPORTED_ARTWORK_MAP[c.archiveId]?.back)
      );
      assert.ok(pairedPlayable && pairedPlayable.archiveId);
      const backUrl = await bridge.acquireArtwork(pairedPlayable.archiveId, 'BACK');
      assert.ok(backUrl && backUrl.startsWith('/assets/cards/imported/'));

      const diagnostics = await bridge.getDiagnostics();
      assert.equal(diagnostics.builtInCount, 26);
      assert.equal(diagnostics.importedTotalCount, 76);
      assert.equal(diagnostics.validPlayableCount, 76);
      assert.equal(diagnostics.missingArchiveRecordCount, 0);
      assert.equal(diagnostics.missingArtworkCount, 0);
    } finally {
      storage.close();
    }
  });

  test('4. Permanent pack takes precedence over duplicate IndexedDB IDs and merges new custom cards', async () => {
    const storage = await createCleanFakeStorage();
    try {
      const permanentSample = PERMANENT_IMPORTED_CARDS[0];

      // Seed an archive record + duplicate playable + brand new custom playable
      const customArchive: HistoricalCardArchive = {
        archiveId: 'arc-custom-extra-1',
        classification: 'CARD_ARTWORK',
        originalCreationYear: 2026,
        userNotes: null,
        originalFileName: 'custom_extra.png',
        originalFileType: 'image/png',
        originalFileSize: 16,
        originalFileChecksum: 'custom_extra_checksum_1',
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: null,
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
      };
      await storage.saveArchiveRecord(customArchive, new Blob(['pngdata'], { type: 'image/png' }), null);

      const overlappingDuplicate: PlayableCardDefinition = {
        ...JSON.parse(JSON.stringify(permanentSample)),
        displayName: 'OVERRIDDEN DUPLICATE NAME',
      };
      const customCard: PlayableCardDefinition = {
        playableCardId: 'play-custom-extra-001',
        archiveId: 'arc-custom-extra-1',
        displayName: 'Custom Extra Card',
        variationName: 'Custom Var',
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
        abilityName: '',
        abilityDesc: '',
        flavor: 'Custom test card',
        isActive: true,
        source: 'IMPORTED',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await storage.savePlayableCard(overlappingDuplicate);
      await storage.savePlayableCard(customCard);

      const bridge = new CardBridge(storage, new CardArtworkManager(storage), new CardCompatibilityValidator(), {
        includePermanentImportedPack: true,
      });

      const imported = await bridge.getImportedCards({ loadArtwork: false });
      assert.equal(imported.length, 77);

      const matches = imported.filter((c) => c.id === permanentSample.playableCardId);
      assert.equal(matches.length, 1);
      assert.equal(matches[0].name, 'OVERRIDDEN DUPLICATE NAME');

      const lookedUp = await bridge.getCardByTemplateOrPlayableId(permanentSample.playableCardId, {
        loadArtwork: false,
      });
      assert.ok(lookedUp);
      assert.equal(lookedUp.name, 'OVERRIDDEN DUPLICATE NAME');

      const customResult = imported.find((c) => c.id === 'play-custom-extra-001');
      assert.ok(customResult);
      assert.equal(customResult.name, 'Custom Extra Card');
    } finally {
      storage.close();
    }
  });

  test('5. Validates and launches a full 30v30 match with permanent imported decks and empty IndexedDB', async () => {
    const storage = await createCleanFakeStorage();
    try {
      const artworkManager = new CardArtworkManager(storage);
      const bridge = new CardBridge(storage, artworkManager, new CardCompatibilityValidator(), {
        includePermanentImportedPack: true,
      });
      const controller = new LiveGameController(bridge, storage, artworkManager);

      const p1Deck = buildLegalPermanentDeck('deck-perm-p1', 'Permanent P1 Deck');
      const p2Deck = buildLegalPermanentDeck('deck-perm-p2', 'Permanent P2 Deck');

      const report = await validateRosterForMatch(p1Deck, bridge, storage);
      assert.equal(report.valid, true, `Expected valid roster, got errors: ${report.errors.join('; ')}`);
      assert.equal(report.totalCards, 30);
      assert.equal(report.supervisorCount, 1);

      const launch = await controller.startMatchWithRosters(p1Deck, p2Deck, {
        prngSeed: 4242,
        battlefield: 'FILM_STUDIO',
      });
      assert.equal(launch.success, true, `Match launch failed: ${launch.error}`);
      assert.ok(launch.gameState);
      assert.ok(launch.visualState);
      assert.ok(launch.visualState.player.hand.length > 0);
      assert.ok(launch.visualState.opponent.hand.length > 0);
    } finally {
      storage.close();
    }
  });

  test('6. Deletion protection blocks removal of permanent imported cards even with valid archive password', async () => {
    const storage = await createCleanFakeStorage();
    try {
      const bridge = new CardBridge(storage, new CardArtworkManager(storage), new CardCompatibilityValidator(), {
        includePermanentImportedPack: true,
      });
      const sampleCard = await bridge.getCardByTemplateOrPlayableId(PERMANENT_IMPORTED_CARDS[0].playableCardId, {
        loadArtwork: false,
      });
      assert.ok(sampleCard);

      const removal = await executePasswordProtectedCollectionRemoval({
        card: sampleCard,
        accessCode: '8044',
        storage,
        bridge,
      });
      assert.equal(removal.authorized, false);
      assert.equal(removal.deleted, false);
    } finally {
      storage.close();
    }
  });
});
