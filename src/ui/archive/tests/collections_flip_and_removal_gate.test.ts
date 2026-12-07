/**
 * Regression Tests: Collections Menu — Front/Back Card Viewing & Password-Protected Removal (8044)
 *
 * Verifies:
 * 1. Shared password validation (verifyArchiveAccessCode) accepts '8044' and rejects invalid inputs.
 * 2. Password-protected removal blocks invalid passwords, protects Official Set 1 cards,
 *    deletes ONLY the playable card definition on '8044', preserves archive records & binaries,
 *    and enforces single-operation authorization (never persists unlocked state).
 * 3. CollectionRemovalPasswordModal never exposes '8044' and never touches browser storage.
 * 4. Front/Back artwork resolution via CardBridge + CardArtworkManager acquires and releases
 *    'BACK' leases cleanly for paired cards, returns null for single-sided/official cards,
 *    and renders CardInspectorModal flip controls ONLY when a valid back image exists.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { indexedDB as fakeIDB } from 'fake-indexeddb';

// Ensure IndexedDB is globally available in Node.js test environment
(globalThis as any).indexedDB = fakeIDB;

import { verifyArchiveAccessCode } from '../../components/ArchivePasswordGate';
import { CollectionRemovalPasswordModal } from '../../components/CollectionRemovalPasswordModal';
import { CardInspectorModal, resolveCardBackArchiveId } from '../../components/CardInspectorModal';
import { executePasswordProtectedCollectionRemoval } from '../../screens/CardCollectionScreen';
import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardBridge } from '../cardBridge';
import { HistoricalCardArchive, PlayableCardDefinition } from '../types';
import { GameViewCard } from '../../types';

function createSampleBlob(content: string): Blob {
  return new Blob([content], { type: 'image/png' });
}

function makePairedArchiveRecord(archiveId: string, backAssetId: string): HistoricalCardArchive {
  const now = new Date().toISOString();
  return {
    archiveId,
    originalCreationYear: 2024,
    classification: 'CARD_ARTWORK',
    userNotes: null,
    originalFileName: `${archiveId}_front.png`,
    originalFileSize: 128,
    originalFileType: 'image/png',
    originalFileChecksum: `checksum-front-${archiveId}`,
    sourceProvider: 'LOCAL_UPLOAD',
    sourceFolderPath: null,
    sourceDriveFileId: null,
    importedAt: now,
    frontAsset: {
      assetId: archiveId,
      side: 'FRONT',
      fileName: `${archiveId}_front.png`,
      fileSize: 128,
      fileType: 'image/png',
      fileChecksum: `checksum-front-${archiveId}`,
      importedAt: now,
      binaryStorageKey: archiveId,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
    },
    backAsset: {
      assetId: backAssetId,
      side: 'BACK',
      fileName: `${archiveId}_back.png`,
      fileSize: 128,
      fileType: 'image/png',
      fileChecksum: `checksum-back-${archiveId}`,
      importedAt: now,
      binaryStorageKey: backAssetId,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
    },
  };
}

function makeSingleSidedArchiveRecord(archiveId: string): HistoricalCardArchive {
  const now = new Date().toISOString();
  return {
    archiveId,
    originalCreationYear: 2024,
    classification: 'CARD_ARTWORK',
    userNotes: null,
    originalFileName: `${archiveId}_front.png`,
    originalFileSize: 128,
    originalFileType: 'image/png',
    originalFileChecksum: `checksum-front-${archiveId}`,
    sourceProvider: 'LOCAL_UPLOAD',
    sourceFolderPath: null,
    sourceDriveFileId: null,
    importedAt: now,
    frontAsset: {
      assetId: archiveId,
      side: 'FRONT',
      fileName: `${archiveId}_front.png`,
      fileSize: 128,
      fileType: 'image/png',
      fileChecksum: `checksum-front-${archiveId}`,
      importedAt: now,
      binaryStorageKey: archiveId,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
    },
    backAsset: null,
  };
}

function makePlayableDef(playableCardId: string, archiveId: string, name: string): PlayableCardDefinition {
  const now = new Date().toISOString();
  return {
    playableCardId,
    archiveId,
    displayName: name,
    variationName: 'Standard',
    cardType: 'CHARACTER',
    department: 'TECH',
    rarity: 'COMMON',
    shiftCost: 2,
    attack: 2,
    health: 3,
    maxHealth: 3,
    efficiency: 2,
    stamina: 3,
    maxStamina: 3,
    keywords: [],
    abilityName: null,
    abilityDesc: null,
    flavor: 'Test imported card',
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
}

function makeMockGameViewCard(overrides: Partial<GameViewCard> = {}): GameViewCard {
  return {
    id: 'imported-test-card-1',
    templateId: 'imported-test-card-1',
    name: 'Test Imported Tech',
    cardType: 'CHARACTER',
    rarity: 'COMMON',
    department: 'TECH',
    shiftCost: 2,
    attack: 2,
    efficiency: 2,
    health: 3,
    maxHealth: 3,
    stamina: 3,
    maxStamina: 3,
    healthBuffer: 0,
    staminaBuffer: 0,
    keywords: [],
    flavor: 'Always brings spare gaffer tape.',
    avatarGradient: 'from-slate-800 to-slate-900',
    iconName: 'Wrench',
    imageUrl: 'blob:mock-url/front-1',
    ...overrides,
  };
}

describe('Collections Menu — Password-Protected Removal (8044)', () => {
  test('verifyArchiveAccessCode accepts exact 8044 (trimmed) and rejects invalid codes', () => {
    assert.equal(verifyArchiveAccessCode('8044'), true);
    assert.equal(verifyArchiveAccessCode(' 8044 '), true);
    assert.equal(verifyArchiveAccessCode(''), false);
    assert.equal(verifyArchiveAccessCode('0000'), false);
    assert.equal(verifyArchiveAccessCode('1234'), false);
    assert.equal(verifyArchiveAccessCode('8045'), false);
    assert.equal(verifyArchiveAccessCode('80440'), false);
  });

  test('executePasswordProtectedCollectionRemoval blocks wrong passwords, protects built-in cards, deletes playable on 8044 while preserving archive scans, and stays locked for subsequent operations', async () => {
    const storage = new ArchiveStorage();
    await storage.init();

    const archiveId = `arc-removal-paired-${Date.now()}`;
    const backAssetId = `asset-back-removal-${Date.now()}`;
    const playableId1 = `playable-removal-1-${Date.now()}`;
    const playableId2 = `playable-removal-2-${Date.now()}`;

    const record = makePairedArchiveRecord(archiveId, backAssetId);
    const frontBlob = createSampleBlob('FRONT_IMAGE_BYTES');
    const backBlob = createSampleBlob('BACK_IMAGE_BYTES');

    await storage.savePairedArchiveRecord(record, frontBlob, backBlob);
    await storage.savePlayableCard(makePlayableDef(playableId1, archiveId, 'Removable Card 1'));
    await storage.savePlayableCard(makePlayableDef(playableId2, archiveId, 'Removable Card 2'));

    const artworkManager = new CardArtworkManager(storage);
    const bridge = new CardBridge(storage, artworkManager);
    bridge.registerCardArchiveMapping(playableId1, archiveId);
    bridge.registerCardArchiveMapping(playableId2, archiveId);

    const card1 = makeMockGameViewCard({ id: playableId1, templateId: playableId1, name: 'Removable Card 1' });
    const card2 = makeMockGameViewCard({ id: playableId2, templateId: playableId2, name: 'Removable Card 2' });
    const officialCard = makeMockGameViewCard({ id: 'bw-s1-001', templateId: 'bw-s1-001', name: 'Official Card' });

    // 1. Invalid password blocks removal
    const wrongResult = await executePasswordProtectedCollectionRemoval({
      card: card1,
      accessCode: '1234',
      storage,
      bridge,
    });
    assert.deepEqual(wrongResult, { authorized: false, deleted: false, releasedArchiveId: null });
    assert.ok(await storage.getPlayableCard(playableId1), 'Playable card must remain intact after wrong password');

    // 2. Empty password blocks removal
    const emptyResult = await executePasswordProtectedCollectionRemoval({
      card: card1,
      accessCode: '',
      storage,
      bridge,
    });
    assert.deepEqual(emptyResult, { authorized: false, deleted: false, releasedArchiveId: null });
    assert.ok(await storage.getPlayableCard(playableId1));

    // 3. Official built-in card cannot be removed even with valid 8044
    const officialResult = await executePasswordProtectedCollectionRemoval({
      card: officialCard,
      accessCode: '8044',
      storage,
      bridge,
    });
    assert.deepEqual(officialResult, { authorized: false, deleted: false, releasedArchiveId: null });

    // 4. Valid password (8044) removes ONLY the targeted playable card and preserves archive record + binaries
    let releasedId: string | null = null;
    const validResult = await executePasswordProtectedCollectionRemoval({
      card: card1,
      accessCode: '8044',
      storage,
      bridge,
      releaseLeasedArtwork: (id) => {
        releasedId = id;
      },
    });
    assert.equal(validResult.authorized, true);
    assert.equal(validResult.deleted, true);
    assert.equal(validResult.releasedArchiveId, archiveId);
    assert.equal(releasedId, archiveId);

    assert.equal(await storage.getPlayableCard(playableId1), null, 'Targeted playable card must be removed');
    assert.ok(await storage.getPlayableCard(playableId2), 'Other playable cards must remain intact');
    assert.ok(await storage.getArchiveRecord(archiveId), 'Original archive record must be preserved');
    assert.ok(await storage.getArchiveBinaryForSide(archiveId, 'FRONT'), 'Front binary must be preserved');
    assert.ok(await storage.getArchiveBinaryForSide(archiveId, 'BACK'), 'Back binary must be preserved');

    // 5. Single-operation guarantee: subsequent removal without valid password is still blocked
    const followUpBlocked = await executePasswordProtectedCollectionRemoval({
      card: card2,
      accessCode: 'wrong',
      storage,
      bridge,
    });
    assert.deepEqual(followUpBlocked, { authorized: false, deleted: false, releasedArchiveId: null });
    assert.ok(await storage.getPlayableCard(playableId2), 'Second card must remain protected');
  });

  test('CollectionRemovalPasswordModal renders accessible prompt without exposing password or using browser storage', () => {
    const emptyHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CollectionRemovalPasswordModal, {
        card: null,
        onCancel: () => {},
        onAuthorizeRemoval: () => {},
      })
    );
    assert.equal(emptyHtml, '', 'Modal must not render when no card is pending removal');

    const card = makeMockGameViewCard({ name: 'PARSA' });
    const modalHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CollectionRemovalPasswordModal, {
        card,
        onCancel: () => {},
        onAuthorizeRemoval: () => {},
      })
    );
    assert.ok(modalHtml.includes('data-testid="collection-removal-password-modal"'));
    assert.ok(modalHtml.includes('data-testid="collection-removal-password-input"'));
    assert.ok(modalHtml.includes('data-testid="collection-removal-cancel-button"'));
    assert.ok(modalHtml.includes('data-testid="collection-removal-confirm-button"'));
    assert.ok(modalHtml.includes('PARSA'));
    assert.ok(modalHtml.includes('Card Archive'));
    assert.ok(!modalHtml.includes('8044'), 'Password must never appear in rendered modal UI');

    const modalSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/ui/components/CollectionRemovalPasswordModal.tsx'),
      'utf8'
    );
    const codeOnly = modalSource.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
    assert.ok(!codeOnly.includes('8044'), 'Modal must reuse verifyArchiveAccessCode rather than hardcoding 8044');
    assert.ok(!codeOnly.includes('localStorage'));
    assert.ok(!codeOnly.includes('sessionStorage'));
    assert.ok(!codeOnly.includes('indexedDB'));
  });
});

describe('Collections Menu — Front/Back Card Viewing & Asset Resolution', () => {
  test('CardBridge + CardArtworkManager resolve back artwork for paired cards, release BACK leases independently, and return null for single-sided/official cards', async () => {
    const storage = new ArchiveStorage();
    await storage.init();

    const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
    const pairedArchiveId = `arc-paired-inspect-${suffix}`;
    const pairedBackAssetId = `asset-back-inspect-${suffix}`;
    const singleArchiveId = `arc-single-inspect-${suffix}`;

    await storage.savePairedArchiveRecord(
      makePairedArchiveRecord(pairedArchiveId, pairedBackAssetId),
      createSampleBlob('PAIRED_FRONT'),
      createSampleBlob('PAIRED_BACK')
    );
    await storage.saveArchiveRecord(
      makeSingleSidedArchiveRecord(singleArchiveId),
      createSampleBlob('SINGLE_FRONT')
    );

    const pairedPlayable = makePlayableDef(`playable-paired-${suffix}`, pairedArchiveId, 'Paired Card');
    const singlePlayable = makePlayableDef(`playable-single-${suffix}`, singleArchiveId, 'Single Card');
    await storage.savePlayableCard(pairedPlayable);
    await storage.savePlayableCard(singlePlayable);

    const artworkManager = new CardArtworkManager(storage);
    const bridge = new CardBridge(storage, artworkManager);

    const pairedView = await bridge.convertPlayableToGameViewCard(pairedPlayable, { loadArtwork: true });
    const singleView = await bridge.convertPlayableToGameViewCard(singlePlayable, { loadArtwork: true });
    const officialView = bridge.getBuiltInCard('bw-s1-001');
    assert.ok(officialView, 'Official Set 1 card must exist');

    // Paired card resolves archiveId and acquires distinct BACK URL
    assert.equal(resolveCardBackArchiveId(pairedView, bridge), pairedArchiveId);
    const backUrl = await bridge.acquireArtwork(pairedArchiveId, 'BACK');
    assert.ok(backUrl, 'Paired card must resolve a back artwork URL');
    assert.notEqual(backUrl, pairedView.imageUrl, 'Back URL must be distinct from front URL');
    assert.equal(artworkManager.getActiveLeaseCount(pairedArchiveId, 'FRONT'), 1);
    assert.equal(artworkManager.getActiveLeaseCount(pairedArchiveId, 'BACK'), 1);

    // Releasing BACK lease drops BACK refCount to 0 without disturbing FRONT lease
    bridge.releaseArtwork(pairedArchiveId, 'BACK');
    assert.equal(artworkManager.getActiveLeaseCount(pairedArchiveId, 'BACK'), 0);
    assert.equal(artworkManager.getActiveLeaseCount(pairedArchiveId, 'FRONT'), 1);

    // Single-sided card returns null for BACK and allocates zero BACK leases
    assert.equal(resolveCardBackArchiveId(singleView, bridge), singleArchiveId);
    const missingBackUrl = await bridge.acquireArtwork(singleArchiveId, 'BACK');
    assert.equal(missingBackUrl, null, 'Single-sided card must not invent or return a back URL');
    assert.equal(artworkManager.getActiveLeaseCount(singleArchiveId, 'BACK'), 0);

    // Official Set 1 card has no archive mapping and no back image
    assert.equal(resolveCardBackArchiveId(officialView, bridge), null);
  });

  test('CardInspectorModal shows flip button ONLY when a valid back image is available', () => {
    const cardWithoutBack = makeMockGameViewCard({
      id: 'bw-s1-001',
      templateId: 'bw-s1-001',
      name: 'Dave, Patch Bay Maestro',
      backImageUrl: undefined,
    });
    const htmlWithoutBack = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CardInspectorModal, {
        card: cardWithoutBack,
        onClose: () => {},
      })
    );
    assert.ok(!htmlWithoutBack.includes('data-testid="card-inspector-flip-button"'), 'Must not show flip button when no back image exists');
    assert.ok(!htmlWithoutBack.includes('data-testid="card-inspector-back-image"'));
    assert.ok(htmlWithoutBack.includes('Dave, Patch Bay Maestro'));

    const cardWithBack = makeMockGameViewCard({
      id: 'imported-paired-99',
      templateId: 'imported-paired-99',
      name: 'PARSA',
      backImageUrl: 'blob:mock-url/parsa-back',
    });
    const htmlWithBack = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CardInspectorModal, {
        card: cardWithBack,
        onClose: () => {},
      })
    );
    assert.ok(htmlWithBack.includes('data-testid="card-inspector-flip-button"'), 'Must show flip button when back image is available');
    assert.ok(htmlWithBack.includes('View Back'));
    assert.ok(htmlWithBack.includes('aria-pressed="false"'));
  });
});
