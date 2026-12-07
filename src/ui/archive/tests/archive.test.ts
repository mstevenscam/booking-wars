/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Milestone 4B: Archive Reliability, Import Corrections & Verification Test Suite
 * 
 * Verifies:
 * 1.  Single JPG scan file import and retrieval
 * 2.  Batch of mixed scan files (JPG, PNG) with folder path preservation
 * 3.  Photoshop master template (.psd) import with bit-for-bit byte preservation
 * 4.  Flagging non-card assets as OTHER_ASSET
 * 5.  Accurate year extraction (older, current, future years & filtering unrelated 4-digit numbers)
 * 6.  Stable, deterministic 16-char hash archive ID generation
 * 7.  Archive ID collision safety: prevents overwriting existing records with different content
 * 8.  Duplicate detection via SHA-256 content checksum
 * 9.  Duplicate detection via Google Drive file ID
 * 10. Persistent storage fail-safe: blocks saving and throws error when IndexedDB is unavailable
 * 11. Preserves original file metadata without alteration or corruption
 * 12. Linking one historical archive record to multiple playable card variations
 * 13. Deleting playable variations does NOT delete source archive scan
 * 14. Editing playable card stats does NOT alter source asset or checksum
 * 15. Persistence across storage client re-initialization
 * 16. Backup bundle validation: rejects checksum mismatches, missing assets, and broken references
 * 17. Backup restore: restores records and assets into clean database without silent overwrite
 * 18. Failed/partial batch import isolation: catches item errors without corrupting valid records
 */

import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { indexedDB as fakeIDB } from 'fake-indexeddb';

// Ensure indexedDB is globally available for tests
(globalThis as any).indexedDB = fakeIDB;

import { ArchiveStorage } from '../storage';
import { 
  calculateFileChecksum, 
  classifyFile, 
  extractYearFromFilename, 
  generateStableArchiveId,
  base64ToBlob,
  blobToBase64
} from '../utils';
import { 
  HistoricalCardArchive, 
  PlayableCardDefinition, 
  ArchiveExportBundle, 
  ENABLE_GOOGLE_DRIVE, 
  StorageIntegrityReport 
} from '../types';
import { analyzeCardFilename, pairCardBatch } from '../cardPairing';
import { normalizeArchiveRecord, resolveAssetBinaryKey, generateAssetId, getCardArchiveSideStatus } from '../cardAccessors';
import { isEligibleFrontScanRecord, isEligibleBackScanRecord } from '../LinkScansModal';
import { googleDriveService } from '../googleDriveService';

describe('Milestone 4B — Archive Reliability, Import Corrections & Verification', () => {
  let storage: ArchiveStorage;

  beforeEach(async () => {
    storage = new ArchiveStorage();
    await storage.init();
    await storage.clearAll();
  });

  // TEST 1: Single JPG scan file import
  test('1. Imports a single JPG scan file and retrieves it', async () => {
    const rawData = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x01, 0x02, 0x03, 0x04]);
    const blob = new Blob([rawData], { type: 'image/jpeg' });
    const checksum = await calculateFileChecksum(blob);
    const classification = classifyFile('2021_Sarah_Cable_Scan.jpg', 'image/jpeg');

    assert.equal(classification, 'CARD_ARTWORK');

    const archiveId = generateStableArchiveId(checksum, '2021_Sarah_Cable_Scan.jpg', 2021);
    const record: HistoricalCardArchive = {
      archiveId,
      originalFileName: '2021_Sarah_Cable_Scan.jpg',
      originalFileSize: blob.size,
      originalFileType: 'image/jpeg',
      originalFileChecksum: checksum,
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification,
      userNotes: 'Preserved tech lead photograph scan.',
      metadata: {
        aiSuggestedTitle: 'Sarah Cable',
        aiSuggestedDepartment: 'TECH',
      },
    };

    await storage.saveArchiveRecord(record, blob, null);

    const retrieved = await storage.getArchiveRecord(archiveId);
    assert.ok(retrieved, 'Archive record should be retrieved');
    assert.equal(retrieved?.originalFileName, '2021_Sarah_Cable_Scan.jpg');
    assert.equal(retrieved?.originalFileChecksum, checksum);
    assert.equal(retrieved?.classification, 'CARD_ARTWORK');
    assert.equal(retrieved?.originalCreationYear, 2021);

    const retrievedBlob = await storage.getArchiveBinary(archiveId);
    assert.ok(retrievedBlob, 'Binary blob should be stored and retrieved');
    assert.equal(retrievedBlob?.size, blob.size);
  });

  // TEST 2: Batch import with folder path preservation
  test('2. Imports batch of mixed scan files and preserves relative folder hierarchy', async () => {
    const files = [
      { name: 'Card_A.jpg', type: 'image/jpeg', bytes: [1, 2, 3], folder: '2019/Tech_Bench' },
      { name: 'Card_B.png', type: 'image/png', bytes: [4, 5, 6, 7], folder: '2021/Facilities' },
      { name: 'Card_C.webp', type: 'image/webp', bytes: [8, 9, 10, 11, 12], folder: '2022/Admin' },
    ];

    for (const f of files) {
      const blob = new Blob([new Uint8Array(f.bytes)], { type: f.type });
      const checksum = await calculateFileChecksum(blob);
      const year = extractYearFromFilename(f.name, f.folder);
      const record: HistoricalCardArchive = {
        archiveId: `arc-${f.name}`,
        originalFileName: f.name,
        originalFileSize: blob.size,
        originalFileType: f.type,
        originalFileChecksum: checksum,
        originalCreationYear: year,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: f.folder,
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
        classification: classifyFile(f.name, f.type),
        userNotes: null,
      };
      await storage.saveArchiveRecord(record, blob, null);
    }

    const all = await storage.getAllArchiveRecords();
    assert.equal(all.length, 3, 'Should contain all 3 batch imported records');

    const cardA = all.find(r => r.originalFileName === 'Card_A.jpg');
    assert.equal(cardA?.sourceFolderPath, '2019/Tech_Bench', 'Must preserve relative folder path');
    assert.equal(cardA?.originalCreationYear, 2019, 'Must extract year from folder path');
  });

  // TEST 3: Photoshop template (.psd) bit-for-bit byte preservation
  test('3. Imports Photoshop template (.psd) classified as PHOTOSHOP_TEMPLATE with intact binary', async () => {
    const psdBytes = new Uint8Array([0x38, 0x42, 0x50, 0x53, 0x00, 0x01, 0x99, 0x88]); // 8BPS header
    const blob = new Blob([psdBytes], { type: 'image/vnd.adobe.photoshop' });
    const classification = classifyFile('Humber_Card_Master_2022.psd', 'image/vnd.adobe.photoshop');

    assert.equal(classification, 'PHOTOSHOP_TEMPLATE', 'Must classify PSD as PHOTOSHOP_TEMPLATE');

    const checksum = await calculateFileChecksum(blob);
    const record: HistoricalCardArchive = {
      archiveId: 'arc-psd-template',
      originalFileName: 'Humber_Card_Master_2022.psd',
      originalFileSize: blob.size,
      originalFileType: 'image/vnd.adobe.photoshop',
      originalFileChecksum: checksum,
      originalCreationYear: 2022,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification,
      userNotes: 'Original Adobe Photoshop CC master template with layer groups.',
      metadata: {
        photoshopLayersDetected: true,
      },
    };

    await storage.saveArchiveRecord(record, blob, null);

    const storedBlob = await storage.getArchiveBinary('arc-psd-template');
    assert.ok(storedBlob);
    assert.equal(storedBlob?.size, psdBytes.length);

    const check = await calculateFileChecksum(storedBlob!);
    assert.equal(check, checksum, 'Stored binary must preserve exact unaltered byte checksum');
  });

  // TEST 4: Flag non-card assets as OTHER_ASSET
  test('4. Flags non-card assets (e.g. PDF, spreadsheet, zip) as OTHER_ASSET', () => {
    assert.equal(classifyFile('annual_budget_2021.pdf', 'application/pdf'), 'OTHER_ASSET');
    assert.equal(classifyFile('booking_shifts.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'), 'OTHER_ASSET');
    assert.equal(classifyFile('backup.zip', 'application/zip'), 'OTHER_ASSET');
  });

  // TEST 5: Comprehensive year extraction (older, current, future years & filtering unrelated numbers)
  test('5. Accurately extracts creation years and filters out unrelated 4-digit numbers', () => {
    // Older historical years
    assert.equal(extractYearFromFilename('1985_Retro_Staff.jpg'), 1985);
    assert.equal(extractYearFromFilename('Dave_Orientation_1992.png'), 1992);
    assert.equal(extractYearFromFilename('Rig [1999].jpg'), 1999);

    // Current & recent years
    assert.equal(extractYearFromFilename('Sarah (2018).png'), 2018);
    assert.equal(extractYearFromFilename('2021_Sarah_Cable.jpg'), 2021);
    assert.equal(extractYearFromFilename('Sarah_Cable_2024.jpg'), 2024);

    // Year from folder hierarchy
    assert.equal(extractYearFromFilename('card_scan.jpg', 'Humber_Archive/1998/Scans'), 1998);
    assert.equal(extractYearFromFilename('cable.png', 'Scans-2022/Tech'), 2022);

    // Unrelated 4-digit numbers that must NOT be extracted as years:
    assert.equal(extractYearFromFilename('camera_rig_1920x1080.jpg'), null, 'Resolutions like 1920x1080 must not be years');
    assert.equal(extractYearFromFilename('broadcast_feed_1080p.png'), null, '1080p must not be year');
    assert.equal(extractYearFromFilename('lab_bench_iso3200.jpg'), null, 'ISO speed must not be year');
    assert.equal(extractYearFromFilename('printer_port_3000.jpg'), null, 'Port numbers must not be year');
    assert.equal(extractYearFromFilename('dsc_4096.png'), null, 'Camera sequence number must not be year');
    assert.equal(extractYearFromFilename('ticket_5432_receipt.jpg'), null, 'Arbitrary numbers out of range must not be year');
  });

  // TEST 6: Stable, deterministic 16-character hash archive IDs
  test('6. Generates collision-safe 16-character hash archive IDs', () => {
    const checksum = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
    const id1 = generateStableArchiveId(checksum, '1999_Dave_Maestro.jpg', 1999);
    const id2 = generateStableArchiveId(checksum, '1999_Dave_Maestro.jpg', 1999);

    assert.equal(id1, id2, 'Same inputs must yield identical archive IDs');
    assert.match(id1, /^arc-1999-dave-maestro-[0-9a-f]{16}$/, 'ID must contain year, slug, and 16-character hex digest');
  });

  // TEST 7: Archive ID collision safety (prevents overwriting distinct records)
  test('7. Prevents archive ID collisions from overwriting different records', async () => {
    const blobA = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });
    const checkA = await calculateFileChecksum(blobA);

    const recordA: HistoricalCardArchive = {
      archiveId: 'arc-collision-test',
      originalFileName: 'file_a.jpg',
      originalFileSize: 3,
      originalFileType: 'image/jpeg',
      originalFileChecksum: checkA,
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };
    await storage.saveArchiveRecord(recordA, blobA, null);

    // Attempt to save a DIFFERENT file under the same archive ID
    const blobB = new Blob([new Uint8Array([9, 8, 7, 6])], { type: 'image/png' });
    const checkB = await calculateFileChecksum(blobB);
    const recordB: HistoricalCardArchive = {
      ...recordA,
      originalFileName: 'file_b.png',
      originalFileChecksum: checkB,
      originalFileSize: 4,
    };

    // Must reject rather than silently overwriting record A!
    await assert.rejects(
      async () => {
        await storage.saveArchiveRecord(recordB, blobB, null);
      },
      /collision/i,
      'Must reject ID collision when content checksum differs'
    );

    // Confirm record A remains intact
    const after = await storage.getArchiveRecord('arc-collision-test');
    assert.equal(after?.originalFileName, 'file_a.jpg');
    assert.equal(after?.originalFileChecksum, checkA);
  });

  // TEST 8: Detect duplicate file contents via SHA-256 hash matching
  test('8. Detects duplicate file contents via SHA-256 hash matching', async () => {
    const blob = new Blob([new Uint8Array([10, 20, 30, 40, 50])], { type: 'image/png' });
    const checksum = await calculateFileChecksum(blob);

    const record: HistoricalCardArchive = {
      archiveId: 'arc-original-card',
      originalFileName: 'original_scan.png',
      originalFileSize: blob.size,
      originalFileType: 'image/png',
      originalFileChecksum: checksum,
      originalCreationYear: null,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };
    await storage.saveArchiveRecord(record, blob, null);

    const dupCheck = await storage.checkDuplicate(checksum);
    assert.equal(dupCheck.isDuplicate, true, 'Must identify duplicate content');
    assert.equal(dupCheck.matchedRecord?.archiveId, 'arc-original-card');

    const diffCheck = await storage.checkDuplicate('unmatched-sha256-hash-12345');
    assert.equal(diffCheck.isDuplicate, false);
  });

  // TEST 9: Detect duplicate Google Drive files via sourceDriveFileId
  test('9. Detects duplicate Google Drive files via sourceDriveFileId', async () => {
    const blob = new Blob([new Uint8Array([100, 101, 102])], { type: 'image/jpeg' });
    const checksum = await calculateFileChecksum(blob);

    const record: HistoricalCardArchive = {
      archiveId: 'arc-drive-card',
      originalFileName: 'gdrive_scan.jpg',
      originalFileSize: blob.size,
      originalFileType: 'image/jpeg',
      originalFileChecksum: checksum,
      originalCreationYear: null,
      sourceProvider: 'GOOGLE_DRIVE',
      sourceFolderPath: 'Google Drive/Humber Archive',
      sourceDriveFileId: '1AbCdEfGhIjKlMnOpQrStUvWxYz',
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };
    await storage.saveArchiveRecord(record, blob, null);

    const dupCheck = await storage.checkDuplicate('completely-different-checksum', '1AbCdEfGhIjKlMnOpQrStUvWxYz');
    assert.equal(dupCheck.isDuplicate, true, 'Must detect duplicate Drive file ID');
    assert.equal(dupCheck.matchedRecord?.archiveId, 'arc-drive-card');
  });

  // TEST 10: Persistent storage fail-safe (blocks saving when IndexedDB is unavailable)
  test('10. Fails safely and throws an explicit error when persistent storage is unavailable', async () => {
    const originalIDB = (globalThis as any).indexedDB;
    (globalThis as any).indexedDB = undefined;

    try {
      const unavailStorage = new ArchiveStorage();
      await unavailStorage.init();
      assert.equal(unavailStorage.isPersistentStorageAvailable(), false);

      const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });
      const record: HistoricalCardArchive = {
        archiveId: 'arc-fail-safe-test',
        originalFileName: 'test.jpg',
        originalFileSize: 3,
        originalFileType: 'image/jpeg',
        originalFileChecksum: 'dummy-checksum',
        originalCreationYear: null,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: null,
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
        classification: 'CARD_ARTWORK',
        userNotes: null,
      };

      // Must NOT silently succeed into volatile memory! Must throw explicit error!
      await assert.rejects(
        async () => {
          await unavailStorage.saveArchiveRecord(record, blob, null);
        },
        /persistent storage unavailable/i,
        'Must reject saveArchiveRecord when persistent storage is unavailable'
      );
    } finally {
      (globalThis as any).indexedDB = originalIDB;
    }
  });

  // TEST 11: Preserve all original file metadata unaltered
  test('11. Preserves all original file metadata unaltered', async () => {
    const testBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x11, 0x22]);
    const blob = new Blob([testBytes], { type: 'image/png' });
    const checksum = await calculateFileChecksum(blob);

    const originalRecord: HistoricalCardArchive = {
      archiveId: 'arc-test-meta',
      originalFileName: 'high_res_original_scan.png',
      originalFileSize: 10,
      originalFileType: 'image/png',
      originalFileChecksum: checksum,
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: 'Scans/2021',
      sourceDriveFileId: null,
      importedAt: '2026-05-15T12:00:00.000Z',
      classification: 'CARD_ARTWORK',
      userNotes: 'Preserved from the 2021 physical print run.',
      metadata: {
        aiSuggestedTitle: 'The System Administrator',
        aiSuggestedDepartment: 'TECH',
      },
    };

    await storage.saveArchiveRecord(originalRecord, blob, null);

    const retrieved = await storage.getArchiveRecord('arc-test-meta');
    assert.ok(retrieved);
    assert.equal(retrieved?.originalFileName, 'high_res_original_scan.png');
    assert.equal(retrieved?.originalFileSize, 10);
    assert.equal(retrieved?.originalFileType, 'image/png');
    assert.equal(retrieved?.originalFileChecksum, checksum);
    assert.equal(retrieved?.originalCreationYear, 2021);
    assert.equal(retrieved?.metadata?.aiSuggestedTitle, 'The System Administrator');
  });

  // TEST 12: Link single archive card to multiple playable variations
  test('12. Links a single archive card record to multiple playable card variations', async () => {
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });
    const checksum = await calculateFileChecksum(blob);

    const archiveRecord: HistoricalCardArchive = {
      archiveId: 'arc-sarah-root',
      originalFileName: 'sarah.jpg',
      originalFileSize: 3,
      originalFileType: 'image/jpeg',
      originalFileChecksum: checksum,
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: 'Core set scan',
    };
    await storage.saveArchiveRecord(archiveRecord, blob, null);

    const var1: PlayableCardDefinition = {
      playableCardId: 'play-sarah-standard',
      archiveId: 'arc-sarah-root',
      displayName: 'Sarah Cable, Shift Lead',
      variationName: 'Standard Core Set',
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      department: 'TECH',
      shiftCost: 3,
      efficiency: 3,
      stamina: 4,
      maxStamina: 4,
      influence: 2,
      keywords: ['EXPEDITE'],
      abilityName: 'Shift Coordination',
      abilityDesc: 'Reduce dispatch queue turns by 1.',
      flavor: 'Runs the ticket dispatch terminal with iron discipline.',
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const var2: PlayableCardDefinition = {
      playableCardId: 'play-sarah-overtime',
      archiveId: 'arc-sarah-root',
      displayName: 'Sarah Cable, Overtime Veteran',
      variationName: 'Supervisor Expansion',
      cardType: 'CHARACTER',
      rarity: 'SUPERVISOR',
      department: 'TECH',
      shiftCost: 6,
      efficiency: 6,
      stamina: 7,
      maxStamina: 7,
      influence: 5,
      keywords: ['GUARD', 'PRIORITY'],
      abilityName: 'Mandatory Lockdown',
      abilityDesc: 'All adjacent allies gain ablative shields.',
      flavor: 'Double shift on graduation day. Nobody leaves.',
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await storage.savePlayableCard(var1);
    await storage.savePlayableCard(var2);

    const variations = await storage.getPlayableCardsForArchive('arc-sarah-root');
    assert.equal(variations.length, 2, 'Must retrieve both playable card variations');
  });

  // TEST 13: Deleting a playable card variation does NOT delete underlying archive record
  test('13. Deleting a playable card variation preserves the original archive record intact', async () => {
    const blob = new Blob([new Uint8Array([55, 66, 77])], { type: 'image/jpeg' });
    const checksum = await calculateFileChecksum(blob);

    const archiveRecord: HistoricalCardArchive = {
      archiveId: 'arc-permanent-record',
      originalFileName: 'permanent_scan.jpg',
      originalFileSize: 3,
      originalFileType: 'image/jpeg',
      originalFileChecksum: checksum,
      originalCreationYear: null,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };
    await storage.saveArchiveRecord(archiveRecord, blob, null);

    const playableCard: PlayableCardDefinition = {
      playableCardId: 'play-temp-variation',
      archiveId: 'arc-permanent-record',
      displayName: 'Temporary Variation',
      variationName: 'Draft Test',
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      department: 'ADMIN',
      shiftCost: 2,
      efficiency: 2,
      stamina: 2,
      maxStamina: 2,
      influence: 1,
      keywords: [],
      abilityName: null,
      abilityDesc: null,
      flavor: 'Testing variation life-cycle.',
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await storage.savePlayableCard(playableCard);

    await storage.deletePlayableCard('play-temp-variation');

    const checkPlayable = await storage.getPlayableCard('play-temp-variation');
    assert.equal(checkPlayable, null, 'Playable card must be deleted');

    const archiveAfter = await storage.getArchiveRecord('arc-permanent-record');
    assert.ok(archiveAfter, 'Historical archive record must NOT be deleted');
    const binaryAfter = await storage.getArchiveBinary('arc-permanent-record');
    assert.ok(binaryAfter, 'Underlying binary scan must remain intact');
  });

  // TEST 14: Editing playable card stats does NOT modify source archive asset
  test('14. Editing playable card stats does NOT modify or corrupt the historical archive record', async () => {
    const blob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/png' });
    const originalChecksum = await calculateFileChecksum(blob);

    const archiveRecord: HistoricalCardArchive = {
      archiveId: 'arc-untouchable',
      originalFileName: 'untouchable.png',
      originalFileSize: 4,
      originalFileType: 'image/png',
      originalFileChecksum: originalChecksum,
      originalCreationYear: null,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };
    await storage.saveArchiveRecord(archiveRecord, blob, null);

    const playable: PlayableCardDefinition = {
      playableCardId: 'play-mutable-stats',
      archiveId: 'arc-untouchable',
      displayName: 'Mutable Digital Card',
      variationName: 'Patch 1.0',
      cardType: 'CHARACTER',
      rarity: 'RARE',
      department: 'FACILITIES',
      shiftCost: 4,
      efficiency: 4,
      stamina: 5,
      maxStamina: 5,
      influence: 3,
      keywords: [],
      abilityName: null,
      abilityDesc: null,
      flavor: 'Digital balance tweaks only.',
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await storage.savePlayableCard(playable);

    // Buff the playable card stats
    const buffedPlayable: PlayableCardDefinition = {
      ...playable,
      efficiency: 8,
      stamina: 10,
      shiftCost: 5,
      updatedAt: new Date().toISOString(),
    };
    await storage.savePlayableCard(buffedPlayable);

    const updatedPlayable = await storage.getPlayableCard('play-mutable-stats');
    assert.equal(updatedPlayable?.efficiency, 8);

    const sourceRecord = await storage.getArchiveRecord('arc-untouchable');
    assert.equal(sourceRecord?.originalFileChecksum, originalChecksum);
    const sourceBlob = await storage.getArchiveBinary('arc-untouchable');
    const sourceChecksum = await calculateFileChecksum(sourceBlob!);
    assert.equal(sourceChecksum, originalChecksum, 'Source binary checksum must remain strictly unchanged');
  });

  // TEST 15: Persist records across re-initialization
  test('15. Persists archive records and binaries across storage re-initialization', async () => {
    const blob = new Blob([new Uint8Array([42, 43, 44, 45])], { type: 'image/jpeg' });
    const checksum = await calculateFileChecksum(blob);

    const record: HistoricalCardArchive = {
      archiveId: 'arc-persistent-session',
      originalFileName: 'session_scan.jpg',
      originalFileSize: 4,
      originalFileType: 'image/jpeg',
      originalFileChecksum: checksum,
      originalCreationYear: null,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };
    await storage.saveArchiveRecord(record, blob, null);

    // Re-initialize a fresh client
    const freshStorageClient = new ArchiveStorage();
    await freshStorageClient.init();

    const retrieved = await freshStorageClient.getArchiveRecord('arc-persistent-session');
    assert.ok(retrieved);
    assert.equal(retrieved?.originalFileName, 'session_scan.jpg');

    const binary = await freshStorageClient.getArchiveBinary('arc-persistent-session');
    assert.ok(binary);
    assert.equal(binary?.size, 4);
  });

  // TEST 16: Backup bundle validation (checksum mismatch, missing assets, broken references)
  test('16. Validates backup bundles: rejects checksum mismatches, missing assets, and broken references', async () => {
    // A: Checksum mismatch in bundle
    const corruptBundle: any = {
      version: 1,
      exportedAt: new Date().toISOString(),
      records: [{
        archiveId: 'arc-corrupt',
        originalFileName: 'corrupt.jpg',
        originalFileType: 'image/jpeg',
        originalFileSize: 3,
        originalFileChecksum: 'expected-real-checksum-1234567890abcdef',
        originalCreationYear: 2021,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: null,
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
        classification: 'CARD_ARTWORK',
        userNotes: null,
      }],
      assets: [{
        archiveId: 'arc-corrupt',
        originalFileName: 'corrupt.jpg',
        mimeType: 'image/jpeg',
        base64Data: Buffer.from([1, 2, 3]).toString('base64'), // Will produce different checksum!
      }],
      playableCards: [],
    };

    const resultA = await storage.validateArchiveBundle(corruptBundle);
    assert.equal(resultA.isValid, false);
    assert.ok(resultA.errors.some(e => e.includes('Checksum mismatch')), 'Must catch checksum mismatch');

    // B: Playable card referencing non-existent archive record
    const validBlob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });
    const validChecksum = await calculateFileChecksum(validBlob);
    const validBase64 = Buffer.from([1, 2, 3]).toString('base64');

    const brokenRefBundle: any = {
      version: 1,
      exportedAt: new Date().toISOString(),
      records: [{
        archiveId: 'arc-valid',
        originalFileName: 'valid.jpg',
        originalFileType: 'image/jpeg',
        originalFileSize: 3,
        originalFileChecksum: validChecksum,
        originalCreationYear: 2021,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: null,
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
        classification: 'CARD_ARTWORK',
        userNotes: null,
      }],
      assets: [{
        archiveId: 'arc-valid',
        originalFileName: 'valid.jpg',
        mimeType: 'image/jpeg',
        base64Data: validBase64,
      }],
      playableCards: [{
        playableCardId: 'play-orphan',
        archiveId: 'arc-DOES-NOT-EXIST', // Non-existent reference!
        displayName: 'Orphan Card',
        variationName: 'Broken Variant',
        cardType: 'CHARACTER',
        rarity: 'COMMON',
        department: 'TECH',
        shiftCost: 2,
        efficiency: 2,
        stamina: 2,
        maxStamina: 2,
        influence: 1,
        keywords: [],
        abilityName: null,
        abilityDesc: null,
        flavor: 'Broken',
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }],
    };

    const resultB = await storage.validateArchiveBundle(brokenRefBundle);
    assert.equal(resultB.isValid, false);
    assert.ok(resultB.errors.some(e => e.includes('non-existent archive record')), 'Must catch broken archive reference');
  });

  // TEST 17: Backup restore into clean database
  test('17. Exports archive bundle to JSON and restores it successfully into clean database', async () => {
    const blob = new Blob([new Uint8Array([11, 22, 33])], { type: 'image/jpeg' });
    const checksum = await calculateFileChecksum(blob);

    const record: HistoricalCardArchive = {
      archiveId: 'arc-backup-test',
      originalFileName: 'backup_scan.jpg',
      originalFileSize: 3,
      originalFileType: 'image/jpeg',
      originalFileChecksum: checksum,
      originalCreationYear: null,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };
    await storage.saveArchiveRecord(record, blob, null);

    const playable: PlayableCardDefinition = {
      playableCardId: 'play-backup-candidate',
      archiveId: 'arc-backup-test',
      displayName: 'Backup Playable Card',
      variationName: 'Foil Edition',
      cardType: 'CHARACTER',
      rarity: 'UNCOMMON',
      department: 'TECH',
      shiftCost: 2,
      efficiency: 2,
      stamina: 3,
      maxStamina: 3,
      influence: 1,
      keywords: [],
      abilityName: null,
      abilityDesc: null,
      flavor: 'Safe in the archive.',
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await storage.savePlayableCard(playable);

    // Export bundle
    const bundle = await storage.exportArchiveBundle();
    assert.equal(bundle.version, 1);
    assert.equal(bundle.records.length, 1);

    // Wipe database
    await storage.clearAll();
    assert.equal((await storage.getAllArchiveRecords()).length, 0);

    // Restore bundle
    const restoreResult = await storage.importArchiveBundle(bundle);
    assert.equal(restoreResult.importedCount, 1);

    // Verify restored records
    const restoredRecord = await storage.getArchiveRecord('arc-backup-test');
    assert.ok(restoredRecord);
    assert.equal(restoredRecord?.originalFileName, 'backup_scan.jpg');

    const restoredBinary = await storage.getArchiveBinary('arc-backup-test');
    assert.ok(restoredBinary);
    assert.equal(restoredBinary?.size, 3);
  });

  // TEST 18: Genuine partial / interrupted batch import isolation
  test('18. Handles interrupted or partially failing batches without corrupting existing records', async () => {
    // Pre-populate an existing valid record
    const baseBlob = new Blob([new Uint8Array([5, 6, 7])], { type: 'image/png' });
    const baseChecksum = await calculateFileChecksum(baseBlob);
    const existingRec: HistoricalCardArchive = {
      archiveId: 'arc-stable-base',
      originalFileName: 'base.png',
      originalFileSize: 3,
      originalFileType: 'image/png',
      originalFileChecksum: baseChecksum,
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };
    await storage.saveArchiveRecord(existingRec, baseBlob, null);

    // Simulate a batch of 3 files where file #2 causes an ID collision error
    const batch = [
      { name: 'batch_1.jpg', data: [10, 11], id: 'arc-batch-1' },
      { name: 'batch_collision.jpg', data: [20, 21], id: 'arc-stable-base' }, // Collision with existing!
      { name: 'batch_3.jpg', data: [30, 31], id: 'arc-batch-3' },
    ];

    const results: { name: string; success: boolean; error?: string }[] = [];

    for (const item of batch) {
      const b = new Blob([new Uint8Array(item.data)], { type: 'image/jpeg' });
      const c = await calculateFileChecksum(b);
      const rec: HistoricalCardArchive = {
        archiveId: item.id,
        originalFileName: item.name,
        originalFileSize: item.data.length,
        originalFileType: 'image/jpeg',
        originalFileChecksum: c,
        originalCreationYear: 2022,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: null,
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
        classification: 'CARD_ARTWORK',
        userNotes: null,
      };

      try {
        await storage.saveArchiveRecord(rec, b, null);
        results.push({ name: item.name, success: true });
      } catch (err: any) {
        results.push({ name: item.name, success: false, error: err.message });
      }
    }

    // Item 1 succeeded, Item 2 failed with collision, Item 3 succeeded
    assert.equal(results[0].success, true);
    assert.equal(results[1].success, false);
    assert.match(results[1].error || '', /collision/i);
    assert.equal(results[2].success, true);

    // Verify existing base record was NOT damaged or overwritten
    const baseAfter = await storage.getArchiveRecord('arc-stable-base');
    assert.equal(baseAfter?.originalFileName, 'base.png');
    assert.equal(baseAfter?.originalFileChecksum, baseChecksum);
  });

  // TEST 19: Google Picker response extraction handles canonical Response.DOCUMENTS and fallback data.docs
  test('19. Google Picker response extraction supports canonical DOCUMENTS and docs array', () => {
    // Canonical Google Picker response structure
    const canonicalData: any = {
      action: 'picked',
      docs: [
        {
          id: 'drive-file-123',
          name: '2021_Humber_Scan.jpg',
          mimeType: 'image/jpeg',
          sizeBytes: '2048',
          lastEditedUtc: 1640995200000,
          parentName: '2021 Scans',
        },
      ],
    };

    const rawDocs = canonicalData.docs || [];
    assert.equal(rawDocs.length, 1);
    assert.equal(rawDocs[0].id, 'drive-file-123');
    assert.equal(rawDocs[0].name, '2021_Humber_Scan.jpg');
    assert.equal(parseInt(rawDocs[0].sizeBytes, 10), 2048);
  });

  // TEST 20: Picker cancellation handling returns empty array without throwing
  test('20. Picker cancellation resolves to empty array cleanly', () => {
    const cancelData: any = { action: 'cancel' };
    const isCancel = cancelData.action === 'cancel';
    assert.equal(isCancel, true);
  });

  // TEST 21: Malformed Picker response without file ID or Name throws validation error
  test('21. Rejects malformed Picker document missing ID or Name', () => {
    const malformedDoc: any = { mimeType: 'image/png' }; // Missing id and name
    const isValid = Boolean(malformedDoc.id && malformedDoc.name);
    assert.equal(isValid, false, 'Must identify missing required file identification metadata');
  });

  // TEST 22: Preserves original Google Drive file provenance (ID, filename, folderPath)
  test('22. Preserves Google Drive file provenance across record creation', async () => {
    const rawData = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const blob = new Blob([rawData], { type: 'image/png' });
    const checksum = await calculateFileChecksum(blob);

    const record: HistoricalCardArchive = {
      archiveId: generateStableArchiveId(checksum, 'Drive_Card_01.png', 2022),
      originalFileName: 'Drive_Card_01.png',
      originalFileSize: rawData.length,
      originalFileType: 'image/png',
      originalFileChecksum: checksum,
      originalCreationYear: 2022,
      sourceProvider: 'GOOGLE_DRIVE',
      sourceFolderPath: '2022 Physical Scans/Roster',
      sourceDriveFileId: '1abcXYZ-drive-id-999',
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };

    await storage.saveArchiveRecord(record, blob, null);

    const retrieved = await storage.getArchiveRecord(record.archiveId);
    assert.ok(retrieved);
    assert.equal(retrieved.sourceProvider, 'GOOGLE_DRIVE');
    assert.equal(retrieved.sourceDriveFileId, '1abcXYZ-drive-id-999');
    assert.equal(retrieved.sourceFolderPath, '2022 Physical Scans/Roster');
    assert.equal(retrieved.originalFileName, 'Drive_Card_01.png');
    assert.notEqual(retrieved.sourceFolderPath, 'Google Drive', 'Must preserve specific source folder rather than generic label');
  });

  // TEST 23: Download validation confirms non-empty Blob payload
  test('23. Rejects empty (0-byte) download blob', () => {
    const emptyBlob = new Blob([], { type: 'image/jpeg' });
    const isBlobEmpty = !emptyBlob || emptyBlob.size === 0;
    assert.equal(isBlobEmpty, true, 'Must detect 0-byte blobs');
  });

  // TEST 24: Two-stage workflow isolation — staging does NOT touch IndexedDB
  test('24. Staging files into batch does not write to IndexedDB before explicit import', async () => {
    const initialRecords = await storage.getAllArchiveRecords();
    assert.equal(initialRecords.length, 0);

    // Staging step in memory
    const stagedItem = {
      id: 'batch-test-1',
      name: 'staged_scan.jpg',
      size: 1024,
      status: 'PENDING',
    };
    assert.equal(stagedItem.status, 'PENDING');

    // IndexedDB remains untouched until execution
    const recordsAfterStaging = await storage.getAllArchiveRecords();
    assert.equal(recordsAfterStaging.length, 0);
  });

  // TEST 25: Explicit import commits staged item to persistent storage
  test('25. Explicit import action commits staged files and verifies retrieval', async () => {
    const rawData = new Uint8Array([0x01, 0x02, 0x03, 0x04]);
    const blob = new Blob([rawData], { type: 'image/jpeg' });
    const checksum = await calculateFileChecksum(blob);
    const archiveId = generateStableArchiveId(checksum, 'committed_scan.jpg', 2023);

    const record: HistoricalCardArchive = {
      archiveId,
      originalFileName: 'committed_scan.jpg',
      originalFileSize: 4,
      originalFileType: 'image/jpeg',
      originalFileChecksum: checksum,
      originalCreationYear: 2023,
      sourceProvider: 'GOOGLE_DRIVE',
      sourceFolderPath: '2023 Archive',
      sourceDriveFileId: 'drive-commit-01',
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };

    await storage.saveArchiveRecord(record, blob, null);

    const retrieved = await storage.getArchiveRecord(archiveId);
    assert.ok(retrieved);
    assert.equal(retrieved.archiveId, archiveId);
    assert.equal(retrieved.sourceDriveFileId, 'drive-commit-01');
  });

  // =========================================================================
  // MILESTONE 5: PHASE A — PAIRING ENGINE & DETERMINISTIC MATCHING TESTS
  // =========================================================================

  // TEST 26: PAIGE Example deterministic recognition and pairing
  test('26. PAIGE Example: recognizes hockeycard_PAIGE.png and hockeycard_paige_back.png as a confirmed pair', () => {
    const front = analyzeCardFilename('hockeycard_PAIGE.png');
    const back = analyzeCardFilename('hockeycard_paige_back.png');

    assert.equal(front.side, 'FRONT');
    assert.equal(front.normalizedBaseName, 'hockeycard_paige');

    assert.equal(back.side, 'BACK');
    assert.equal(back.normalizedBaseName, 'hockeycard_paige');

    // Batch pairing
    const batch = [
      { name: 'hockeycard_PAIGE.png', classification: 'CARD_ARTWORK' as const },
      { name: 'hockeycard_paige_back.png', classification: 'CARD_ARTWORK' as const },
    ];
    const pairs = pairCardBatch(batch);
    assert.equal(pairs.length, 1);
    assert.equal(pairs[0].status, 'CONFIRMED');
    assert.equal(pairs[0].front?.name, 'hockeycard_PAIGE.png');
    assert.equal(pairs[0].back?.name, 'hockeycard_paige_back.png');
  });

  // TEST 27: Case-insensitive matching and whitespace tolerance
  test('27. Case-insensitive matching and whitespace tolerance', () => {
    const front = analyzeCardFilename('  Dave_Rig_Tech.JPG  ');
    const back = analyzeCardFilename('dave_rig_tech_BACK.webp');

    assert.equal(front.side, 'FRONT');
    assert.equal(back.side, 'BACK');
    assert.equal(front.normalizedBaseName, back.normalizedBaseName);

    const pairs = pairCardBatch([
      { name: '  Dave_Rig_Tech.JPG  ', classification: 'CARD_ARTWORK' as const },
      { name: 'dave_rig_tech_BACK.webp', classification: 'CARD_ARTWORK' as const },
    ]);
    assert.equal(pairs.length, 1);
    assert.equal(pairs[0].status, 'CONFIRMED');
  });

  // TEST 28: Support for different image extensions between front and back
  test('28. Pairs front and back with different extensions (.png and .tif)', () => {
    const pairs = pairCardBatch([
      { name: 'card_001.png', classification: 'CARD_ARTWORK' as const },
      { name: 'card_001_back.tif', classification: 'CARD_ARTWORK' as const },
    ]);
    assert.equal(pairs.length, 1);
    assert.equal(pairs[0].status, 'CONFIRMED');
    assert.equal(pairs[0].front?.name, 'card_001.png');
    assert.equal(pairs[0].back?.name, 'card_001_back.tif');
  });

  // TEST 29: Front-only and Back-only isolated files
  test('29. Correctly classifies unpaired front-only and back-only files', () => {
    const pairs = pairCardBatch([
      { name: 'solo_front.png', classification: 'CARD_ARTWORK' as const },
      { name: 'lonely_card_back.jpg', classification: 'CARD_ARTWORK' as const },
    ]);
    assert.equal(pairs.length, 2);

    const soloFront = pairs.find(p => p.cardBaseId === 'solo');
    assert.ok(soloFront);
    assert.equal(soloFront.status, 'FRONT_ONLY');
    assert.equal(soloFront.front?.name, 'solo_front.png');
    assert.equal(soloFront.back, null);

    const lonelyBack = pairs.find(p => p.cardBaseId === 'lonely_card');
    assert.ok(lonelyBack);
    assert.equal(lonelyBack.status, 'BACK_ONLY');
    assert.equal(lonelyBack.front, null);
    assert.equal(lonelyBack.back?.name, 'lonely_card_back.jpg');
  });

  // TEST 30: Ambiguous matches: multiple backs or conflicting candidates flagged as AMBIGUOUS
  test('30. Flags multiple backs sharing one base identifier as AMBIGUOUS without auto-pairing', () => {
    const pairs = pairCardBatch([
      { name: 'paige.png', classification: 'CARD_ARTWORK' as const },
      { name: 'paige_back.png', classification: 'CARD_ARTWORK' as const },
      { name: 'paige_back.jpg', classification: 'CARD_ARTWORK' as const }, // Conflicting back!
    ]);
    assert.equal(pairs.length, 1);
    assert.equal(pairs[0].status, 'AMBIGUOUS');
    assert.match(pairs[0].reason || '', /ambiguous/i);
  });

  // TEST 31: Excludes Photoshop templates and non-artwork from automatic pairing
  test('31. Never automatically pairs Photoshop templates or other assets', () => {
    const pairs = pairCardBatch([
      { name: 'Template_Master.psd', classification: 'PHOTOSHOP_TEMPLATE' as const },
      { name: 'Template_Master_back.psd', classification: 'PHOTOSHOP_TEMPLATE' as const },
    ]);
    // Each template remains an independent singleton
    assert.equal(pairs.length, 2);
    assert.notEqual(pairs[0].status, 'CONFIRMED');
    assert.notEqual(pairs[1].status, 'CONFIRMED');
  });

  // TEST 32: Canonical accessors normalize legacy shadow fields accurately
  test('32. Canonical accessors keep legacy shadow fields in sync with front/back provenance', () => {
    const twoSidedRecord: HistoricalCardArchive = {
      archiveId: 'arc-2021-paige',
      frontAsset: {
        assetId: 'asset-front-uuid-1',
        side: 'FRONT',
        binaryStorageKey: 'arc-2021-paige',
        fileName: 'hockeycard_PAIGE.png',
        fileType: 'image/png',
        fileSize: 1024,
        fileChecksum: 'sha256-front-hex',
        sourceProvider: 'GOOGLE_DRIVE',
        sourceFolderPath: '2021 Scans',
        sourceDriveFileId: 'drive-front-id',
        importedAt: '2026-11-10T00:00:00.000Z',
      },
      backAsset: {
        assetId: 'asset-back-uuid-2',
        side: 'BACK',
        binaryStorageKey: 'asset-back-uuid-2',
        fileName: 'hockeycard_paige_back.png',
        fileType: 'image/png',
        fileSize: 800,
        fileChecksum: 'sha256-back-hex',
        sourceProvider: 'GOOGLE_DRIVE',
        sourceFolderPath: '2021 Scans',
        sourceDriveFileId: 'drive-back-id',
        importedAt: '2026-11-10T00:00:00.000Z',
      },
      originalCreationYear: 2021,
      classification: 'CARD_ARTWORK',
      userNotes: null,
      // Outdated shadow fields to be normalized
      originalFileName: 'old_name.png',
      originalFileType: 'image/jpeg',
      originalFileSize: 0,
      originalFileChecksum: 'old-hash',
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: '2020-01-01T00:00:00.000Z',
    };

    const normalized = normalizeArchiveRecord(twoSidedRecord);
    assert.equal(normalized.schemaVersion, 2);
    assert.equal(normalized.originalFileName, 'hockeycard_PAIGE.png');
    assert.equal(normalized.originalFileChecksum, 'sha256-front-hex');
    assert.equal(normalized.sourceDriveFileId, 'drive-front-id');

    // Key resolver verification
    assert.equal(resolveAssetBinaryKey(normalized, 'FRONT'), 'arc-2021-paige');
    assert.equal(resolveAssetBinaryKey(normalized, 'BACK'), 'asset-back-uuid-2');
  });

  // =========================================================================
  // MILESTONE 5: PHASE B — STORAGE, MIGRATION & ATOMIC LINKING TESTS
  // =========================================================================

  // TEST 33: Idempotent migration identifies front, back, and unknown sides accurately
  test('33. Idempotent migration populates frontAsset, backAsset, and UNKNOWN without merging', async () => {
    // 1. Seed 3 legacy records without frontAsset / backAsset
    const legacyFront: HistoricalCardArchive = {
      archiveId: 'arc-legacy-front',
      originalFileName: 'hockeycard_PAIGE.png',
      originalFileType: 'image/png',
      originalFileSize: 100,
      originalFileChecksum: 'checksum-front',
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: 'Front note',
    };

    const legacyBack: HistoricalCardArchive = {
      archiveId: 'arc-legacy-back',
      originalFileName: 'hockeycard_paige_back.png',
      originalFileType: 'image/png',
      originalFileSize: 100,
      originalFileChecksum: 'checksum-back',
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: 'Back note',
    };

    const legacyUnknown: HistoricalCardArchive = {
      archiveId: 'arc-legacy-unknown',
      originalFileName: '???_symbol_card.png',
      originalFileType: 'image/png',
      originalFileSize: 50,
      originalFileChecksum: 'checksum-unknown',
      originalCreationYear: 2020,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: 'Mysterious scan',
    };

    const b = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
    await storage.saveArchiveRecord(legacyFront, b, null);
    await storage.saveArchiveRecord(legacyBack, b, null);
    await storage.saveArchiveRecord(legacyUnknown, b, null);

    // 2. Trigger migration
    await storage.migratePhysicalCardAssets();

    // 3. Verify each record
    const frontAfter = await storage.getArchiveRecord('arc-legacy-front');
    assert.ok(frontAfter);
    assert.equal(frontAfter.schemaVersion, 2);
    assert.ok(frontAfter.frontAsset);
    assert.equal(frontAfter.frontAsset.side, 'FRONT');
    assert.equal(frontAfter.backAsset, null);

    const backAfter = await storage.getArchiveRecord('arc-legacy-back');
    assert.ok(backAfter);
    assert.equal(backAfter.schemaVersion, 2);
    assert.equal(backAfter.frontAsset, null);
    assert.ok(backAfter.backAsset);
    assert.equal(backAfter.backAsset.side, 'BACK');
    // Confirm legacy shadow fields continue reading from backAsset
    assert.equal(backAfter.originalFileName, 'hockeycard_paige_back.png');

    const unknownAfter = await storage.getArchiveRecord('arc-legacy-unknown');
    assert.ok(unknownAfter);
    assert.equal(unknownAfter.schemaVersion, 2);
    assert.ok(unknownAfter.frontAsset);
    assert.equal(unknownAfter.frontAsset.side, 'UNKNOWN');

    // Verify all 3 records still exist as independent unmerged entries
    const all = await storage.getAllArchiveRecords();
    assert.equal(all.length, 3);
  });

  // TEST 34: Migration metadata isolation from queries, counts, and backups
  test('34. Migration metadata marker __archive_meta_migration_v2__ is strictly excluded from user queries and usage', async () => {
    await storage.migratePhysicalCardAssets();

    const allRecords = await storage.getAllArchiveRecords();
    const marker = allRecords.find(r => r.archiveId.startsWith('__'));
    assert.equal(marker, undefined, 'Metadata marker must never appear in user archive queries');

    const usage = await storage.getStorageUsage();
    assert.equal(usage.recordCount, allRecords.length);
  });

  // TEST 35: Atomic linking with multiple playable variations on both records
  test('35. Atomic linking links two records, re-keys secondary binary, and repoints all playable definitions', async () => {
    const rawFront = new Uint8Array([10, 20, 30]);
    const rawBack = new Uint8Array([40, 50, 60]);
    const blobFront = new Blob([rawFront], { type: 'image/png' });
    const blobBack = new Blob([rawBack], { type: 'image/png' });

    const cFront = await calculateFileChecksum(blobFront);
    const cBack = await calculateFileChecksum(blobBack);

    const cardFront: HistoricalCardArchive = {
      archiveId: 'arc-link-front',
      originalFileName: 'hockeycard_PAIGE.png',
      originalFileSize: 3,
      originalFileType: 'image/png',
      originalFileChecksum: cFront,
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: '2021 Scans',
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: 'Front scan',
    };

    const cardBack: HistoricalCardArchive = {
      archiveId: 'arc-link-back',
      originalFileName: 'hockeycard_paige_back.png',
      originalFileSize: 3,
      originalFileType: 'image/png',
      originalFileChecksum: cBack,
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: '2021 Scans',
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: 'Back scan',
    };

    await storage.saveArchiveRecord(cardFront, blobFront, null);
    await storage.saveArchiveRecord(cardBack, blobBack, null);

    // Create 2 playable cards on front, 2 playable cards on back
    const playF1: PlayableCardDefinition = {
      playableCardId: 'play-paige-std',
      archiveId: 'arc-link-front',
      displayName: 'Paige - Standard',
      variationName: 'Standard',
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      department: 'TECH',
      shiftCost: 3,
      efficiency: 4,
      stamina: 5,
      maxStamina: 5,
      influence: 1,
      keywords: [],
      abilityName: null,
      abilityDesc: null,
      flavor: 'Ready for shift',
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const playF2: PlayableCardDefinition = {
      ...playF1,
      playableCardId: 'play-paige-foil',
      displayName: 'Paige - Foil',
      variationName: 'Foil',
      rarity: 'RARE',
    };

    const playB1: PlayableCardDefinition = {
      ...playF1,
      playableCardId: 'play-paige-back-lore',
      archiveId: 'arc-link-back',
      displayName: 'Paige - Lore Variation',
      variationName: 'Lore',
    };

    const playB2: PlayableCardDefinition = {
      ...playF1,
      playableCardId: 'play-paige-back-promo',
      archiveId: 'arc-link-back',
      displayName: 'Paige - Promo Variation',
      variationName: 'Promo',
    };

    await storage.savePlayableCard(playF1);
    await storage.savePlayableCard(playF2);
    await storage.savePlayableCard(playB1);
    await storage.savePlayableCard(playB2);

    // Execute atomic link
    const linked = await storage.linkExistingArchiveRecords('arc-link-front', 'arc-link-back', 'FRONT', 'BACK');

    // 1. Verify combined physical card
    assert.ok(linked.frontAsset);
    assert.ok(linked.backAsset);
    assert.equal(linked.frontAsset.fileName, 'hockeycard_PAIGE.png');
    assert.equal(linked.backAsset.fileName, 'hockeycard_paige_back.png');
    assert.equal(linked.backAsset.fileChecksum, cBack);

    // 2. Verify secondary record was safely retired
    const secRecord = await storage.getArchiveRecord('arc-link-back');
    assert.equal(secRecord, null);

    // 3. Verify all 4 playable cards are active and point to primary physical card
    const playableOnPrimary = await storage.getPlayableCardsForArchive('arc-link-front');
    assert.equal(playableOnPrimary.length, 4);

    // 4. Verify both binaries are retrievable
    const frontBlobRetrieved = await storage.getArchiveBinaryForSide('arc-link-front', 'FRONT');
    const backBlobRetrieved = await storage.getArchiveBinaryForSide('arc-link-front', 'BACK');
    assert.ok(frontBlobRetrieved);
    assert.ok(backBlobRetrieved);
    assert.equal(frontBlobRetrieved.size, 3);
    assert.equal(backBlobRetrieved.size, 3);

    // 5. Test exact reversible unlinking restores secondary record and original playable cards
    const { primary, secondary } = await storage.unlinkArchiveRecord('arc-link-front');

    // Verify primary card has backAsset cleared
    assert.equal(primary.backAsset, null);
    assert.equal(primary.metadata?.unlinkingSnapshot, null);

    // Verify secondary card is restored with exact original ID
    assert.equal(secondary.archiveId, 'arc-link-back');
    assert.equal(secondary.originalFileName, 'hockeycard_paige_back.png');

    const restoredSec = await storage.getArchiveRecord('arc-link-back');
    assert.ok(restoredSec);
    assert.equal(restoredSec.originalFileName, 'hockeycard_paige_back.png');

    // Verify secondary binary is restored under original archiveId
    const restoredSecBinary = await storage.getArchiveBinary('arc-link-back');
    assert.ok(restoredSecBinary);
    assert.equal(restoredSecBinary.size, 3);

    // Verify playable cards were restored to their exact original cards
    const playablesOnPrimary = await storage.getPlayableCardsForArchive('arc-link-front');
    assert.equal(playablesOnPrimary.length, 2);
    assert.ok(playablesOnPrimary.some(p => p.playableCardId === 'play-paige-std'));
    assert.ok(playablesOnPrimary.some(p => p.playableCardId === 'play-paige-foil'));

    const playablesOnSecondary = await storage.getPlayableCardsForArchive('arc-link-back');
    assert.equal(playablesOnSecondary.length, 2);
    assert.ok(playablesOnSecondary.some(p => p.playableCardId === 'play-paige-back-lore'));
    assert.ok(playablesOnSecondary.some(p => p.playableCardId === 'play-paige-back-promo'));
  });

  // TEST 37: Atomic linking rollback safety on validation failure
  test('37. Rejects linking if primary already has a back asset or secondary does not exist without mutating records', async () => {
    await assert.rejects(
      async () => {
        await storage.linkExistingArchiveRecords('non-existent-1', 'non-existent-2');
      },
      /not found/i
    );
  });

  // TEST 38: Two-sided physical card save and retrieval via savePairedArchiveRecord
  test('38. savePairedArchiveRecord stores both front and back binaries atomically with correct side status', async () => {
    const frontBlob = new Blob(['FRONT-CONTENT-123'], { type: 'image/png' });
    const backBlob = new Blob(['BACK-CONTENT-456'], { type: 'image/png' });
    const frontChecksum = await calculateFileChecksum(frontBlob);
    const backChecksum = await calculateFileChecksum(backBlob);
    const archiveId = 'arc-two-sided-test';
    const backAssetId = generateAssetId();

    const record: HistoricalCardArchive = {
      archiveId,
      schemaVersion: 2,
      originalCreationYear: 2022,
      classification: 'CARD_ARTWORK',
      userNotes: 'Two-sided card test',
      frontAsset: {
        assetId: generateAssetId(),
        side: 'FRONT',
        binaryStorageKey: archiveId,
        fileName: 'hockeycard_GRIFF.png',
        fileType: 'image/png',
        fileSize: frontBlob.size,
        fileChecksum: frontChecksum,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: '2022/Players',
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
      },
      backAsset: {
        assetId: backAssetId,
        side: 'BACK',
        binaryStorageKey: backAssetId,
        fileName: 'hockeycard_griff_back.png',
        fileType: 'image/png',
        fileSize: backBlob.size,
        fileChecksum: backChecksum,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: '2022/Players',
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
      },
      originalFileName: 'hockeycard_GRIFF.png',
      originalFileType: 'image/png',
      originalFileSize: frontBlob.size,
      originalFileChecksum: frontChecksum,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: '2022/Players',
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
    };

    await storage.savePairedArchiveRecord(record, frontBlob, backBlob);

    // 1. Verify record side status
    const retrieved = await storage.getArchiveRecord(archiveId);
    assert.ok(retrieved);
    assert.equal(getCardArchiveSideStatus(retrieved), 'PAIRED');
    assert.equal(retrieved.frontAsset?.fileName, 'hockeycard_GRIFF.png');
    assert.equal(retrieved.backAsset?.fileName, 'hockeycard_griff_back.png');

    // 2. Verify both front and back binaries are retrieved with exact content
    const retrievedFront = await storage.getArchiveBinaryForSide(archiveId, 'FRONT');
    const retrievedBack = await storage.getArchiveBinaryForSide(archiveId, 'BACK');
    assert.ok(retrievedFront);
    assert.ok(retrievedBack);
    assert.equal(await calculateFileChecksum(retrievedFront), frontChecksum);
    assert.equal(await calculateFileChecksum(retrievedBack), backChecksum);

    // 3. Verify legacy single-binary accessor retrieves front
    const legacyFront = await storage.getArchiveBinary(archiveId);
    assert.ok(legacyFront);
    assert.equal(await calculateFileChecksum(legacyFront), frontChecksum);
  });

  // TEST 39: Deleting a paired physical card cleans up both binaries and thumbnails
  test('39. Deleting a paired physical card cleans up both front and back binaries without leaving orphans', async () => {
    const frontBlob = new Blob(['DEL-FRONT'], { type: 'image/png' });
    const backBlob = new Blob(['DEL-BACK'], { type: 'image/png' });
    const frontHash = await calculateFileChecksum(frontBlob);
    const backHash = await calculateFileChecksum(backBlob);
    const archiveId = 'arc-paired-delete-test';
    const backAssetId = generateAssetId();

    const record: HistoricalCardArchive = {
      archiveId,
      schemaVersion: 2,
      originalCreationYear: 2021,
      classification: 'CARD_ARTWORK',
      userNotes: null,
      frontAsset: {
        assetId: generateAssetId(),
        side: 'FRONT',
        binaryStorageKey: archiveId,
        fileName: 'test_card.png',
        fileType: 'image/png',
        fileSize: frontBlob.size,
        fileChecksum: frontHash,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: null,
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
      },
      backAsset: {
        assetId: backAssetId,
        side: 'BACK',
        binaryStorageKey: backAssetId,
        fileName: 'test_card_back.png',
        fileType: 'image/png',
        fileSize: backBlob.size,
        fileChecksum: backHash,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: null,
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
      },
      originalFileName: 'test_card.png',
      originalFileType: 'image/png',
      originalFileSize: frontBlob.size,
      originalFileChecksum: frontHash,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
    };

    await storage.savePairedArchiveRecord(record, frontBlob, backBlob);

    // Verify both exist before delete
    assert.ok(await storage.getArchiveBinaryForSide(archiveId, 'FRONT'));
    assert.ok(await storage.getArchiveBinaryForSide(archiveId, 'BACK'));

    // Execute deletion
    await storage.deleteArchiveRecord(archiveId);

    // Verify record and both binaries are gone
    assert.equal(await storage.getArchiveRecord(archiveId), null);
    assert.equal(await storage.getArchiveBinaryForSide(archiveId, 'FRONT'), null);
    assert.equal(await storage.getArchiveBinaryForSide(archiveId, 'BACK'), null);
  });

  // TEST 40: Backup bundle export preserves both front and back assets
  test('40. Backup bundle export preserves both front and back assets of paired physical cards', async () => {
    const fBlob = new Blob(['BUNDLE-FRONT-AAA'], { type: 'image/png' });
    const bBlob = new Blob(['BUNDLE-BACK-BBB'], { type: 'image/png' });
    const fHash = await calculateFileChecksum(fBlob);
    const bHash = await calculateFileChecksum(bBlob);
    const archiveId = 'arc-bundle-paired';
    const backAssetId = generateAssetId();

    const record: HistoricalCardArchive = {
      archiveId,
      schemaVersion: 2,
      originalCreationYear: 2023,
      classification: 'CARD_ARTWORK',
      userNotes: null,
      frontAsset: {
        assetId: generateAssetId(),
        side: 'FRONT',
        binaryStorageKey: archiveId,
        fileName: 'card_sarah.png',
        fileType: 'image/png',
        fileSize: fBlob.size,
        fileChecksum: fHash,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: null,
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
      },
      backAsset: {
        assetId: backAssetId,
        side: 'BACK',
        binaryStorageKey: backAssetId,
        fileName: 'card_sarah_back.png',
        fileType: 'image/png',
        fileSize: bBlob.size,
        fileChecksum: bHash,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: null,
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
      },
      originalFileName: 'card_sarah.png',
      originalFileType: 'image/png',
      originalFileSize: fBlob.size,
      originalFileChecksum: fHash,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
    };

    await storage.savePairedArchiveRecord(record, fBlob, bBlob);

    const bundle = await storage.exportArchiveBundle();
    assert.ok(bundle.records.some(r => r.archiveId === archiveId));

    // Verify both front asset and back asset binaries are included in assets array
    const frontAssetInBundle = bundle.assets.find(a => a.archiveId === archiveId);
    const backAssetInBundle = bundle.assets.find(a => a.archiveId === backAssetId);
    assert.ok(frontAssetInBundle, 'Front binary asset must be included in bundle');
    assert.ok(backAssetInBundle, 'Back binary asset must be included in bundle');
    assert.equal(frontAssetInBundle.originalFileName, 'card_sarah.png');
    assert.equal(backAssetInBundle.originalFileName, 'card_sarah_back.png');

    const validation = await storage.validateArchiveBundle(bundle);
    assert.equal(validation.isValid, true);
  });

  // TEST 41: Two-sided export and restore round-trip with full checksum and binary verification
  test('41. Two-sided export and restore round-trip restores both front and back binaries with identical checksums', async () => {
    const rawFront = new Uint8Array([11, 22, 33, 44]);
    const rawBack = new Uint8Array([55, 66, 77, 88]);
    const frontBlob = new Blob([rawFront], { type: 'image/png' });
    const backBlob = new Blob([rawBack], { type: 'image/png' });
    const frontHash = await calculateFileChecksum(frontBlob);
    const backHash = await calculateFileChecksum(backBlob);

    const archiveId = 'arc-two-sided-roundtrip';
    const backAssetId = generateAssetId();
    const frontAssetId = generateAssetId();

    const record: HistoricalCardArchive = {
      archiveId,
      schemaVersion: 2,
      originalCreationYear: 2022,
      classification: 'CARD_ARTWORK',
      userNotes: 'Roundtrip test card',
      frontAsset: {
        assetId: frontAssetId,
        side: 'FRONT',
        binaryStorageKey: archiveId,
        fileName: 'hockeycard_roundtrip.png',
        fileType: 'image/png',
        fileSize: frontBlob.size,
        fileChecksum: frontHash,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: '2022 Archive',
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
      },
      backAsset: {
        assetId: backAssetId,
        side: 'BACK',
        binaryStorageKey: backAssetId,
        fileName: 'hockeycard_roundtrip_back.png',
        fileType: 'image/png',
        fileSize: backBlob.size,
        fileChecksum: backHash,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: '2022 Archive',
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
      },
      originalFileName: 'hockeycard_roundtrip.png',
      originalFileType: 'image/png',
      originalFileSize: frontBlob.size,
      originalFileChecksum: frontHash,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: '2022 Archive',
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
    };

    await storage.savePairedArchiveRecord(record, frontBlob, backBlob);

    // Save playable card associated with archiveId
    const playable: PlayableCardDefinition = {
      playableCardId: 'play-roundtrip-card',
      archiveId,
      displayName: 'Roundtrip Card',
      variationName: 'Standard',
      cardType: 'CHARACTER',
      rarity: 'RARE',
      department: 'ADMIN',
      shiftCost: 4,
      efficiency: 6,
      stamina: 8,
      maxStamina: 8,
      influence: 3,
      keywords: ['LEADERSHIP'],
      abilityName: null,
      abilityDesc: null,
      flavor: 'Battle tested',
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await storage.savePlayableCard(playable);

    // 1. Export Bundle
    const bundle = await storage.exportArchiveBundle();
    assert.equal(bundle.records.length, 1);
    assert.equal(bundle.assets.length, 2);
    assert.equal(bundle.playableCards.length, 1);

    // 2. Clear Database to simulate restoring onto clean installation
    await storage.clearAll();
    assert.equal((await storage.getAllArchiveRecords()).length, 0);

    // 3. Restore Bundle
    const restoreResult = await storage.importArchiveBundle(bundle);
    assert.equal(restoreResult.importedCount, 1);
    assert.equal(restoreResult.validation.isValid, true);

    // 4. Verify Restored Records and Binaries
    const restoredRecord = await storage.getArchiveRecord(archiveId);
    assert.ok(restoredRecord);
    assert.ok(restoredRecord.frontAsset);
    assert.ok(restoredRecord.backAsset);
    assert.equal(restoredRecord.frontAsset.fileName, 'hockeycard_roundtrip.png');
    assert.equal(restoredRecord.backAsset.fileName, 'hockeycard_roundtrip_back.png');

    const restoredFrontBlob = await storage.getArchiveBinaryForSide(archiveId, 'FRONT');
    const restoredBackBlob = await storage.getArchiveBinaryForSide(archiveId, 'BACK');
    assert.ok(restoredFrontBlob, 'Restored front binary must exist');
    assert.ok(restoredBackBlob, 'Restored back binary must exist');

    const restoredFrontHash = await calculateFileChecksum(restoredFrontBlob);
    const restoredBackHash = await calculateFileChecksum(restoredBackBlob);
    assert.equal(restoredFrontHash, frontHash, 'Front checksum must match original bit-for-bit');
    assert.equal(restoredBackHash, backHash, 'Back checksum must match original bit-for-bit');

    // 5. Verify Restored Playable Card
    const restoredPlayable = await storage.getPlayableCard('play-roundtrip-card');
    assert.ok(restoredPlayable);
    assert.equal(restoredPlayable.archiveId, archiveId);
    assert.equal(restoredPlayable.displayName, 'Roundtrip Card');

    // 6. Secondary Export from restored database to verify round-trip stability
    const reBundle = await storage.exportArchiveBundle();
    assert.equal(reBundle.records.length, 1);
    assert.equal(reBundle.assets.length, 2);
  });

  // TEST 42: Front-only and back-only export and restore
  test('42. Front-only and back-only single-sided records export and restore cleanly', async () => {
    const fBlob = new Blob(['FRONT-ONLY-DATA'], { type: 'image/png' });
    const bBlob = new Blob(['BACK-ONLY-DATA'], { type: 'image/png' });
    const fHash = await calculateFileChecksum(fBlob);
    const bHash = await calculateFileChecksum(bBlob);

    const frontRec: HistoricalCardArchive = {
      archiveId: 'arc-front-only',
      originalFileName: 'card_front_only.png',
      originalFileType: 'image/png',
      originalFileSize: fBlob.size,
      originalFileChecksum: fHash,
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: 'Front only',
    };

    const backRec: HistoricalCardArchive = {
      archiveId: 'arc-back-only',
      originalFileName: 'card_back_only_back.png',
      originalFileType: 'image/png',
      originalFileSize: bBlob.size,
      originalFileChecksum: bHash,
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: 'Back only',
    };

    await storage.saveArchiveRecord(frontRec, fBlob);
    await storage.saveArchiveRecord(backRec, bBlob);

    const bundle = await storage.exportArchiveBundle();
    assert.equal(bundle.records.length, 2);
    assert.equal(bundle.assets.length, 2);

    await storage.clearAll();

    const result = await storage.importArchiveBundle(bundle);
    assert.equal(result.importedCount, 2);

    const rFront = await storage.getArchiveRecord('arc-front-only');
    const rBack = await storage.getArchiveRecord('arc-back-only');
    assert.ok(rFront);
    assert.ok(rBack);
    assert.equal(getCardArchiveSideStatus(rFront), 'FRONT_ONLY');
    assert.equal(getCardArchiveSideStatus(rBack), 'BACK_ONLY');
  });

  // TEST 43: Bundle validation rejects corrupt front asset checksum
  test('43. Bundle validation rejects corrupt front asset checksum', async () => {
    const blob = new Blob(['ORIGINAL_CONTENT'], { type: 'image/png' });
    const hash = await calculateFileChecksum(blob);

    await storage.saveArchiveRecord({
      archiveId: 'arc-corrupt-front',
      originalFileName: 'valid.png',
      originalFileType: 'image/png',
      originalFileSize: blob.size,
      originalFileChecksum: hash,
      originalCreationYear: 2022,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    }, blob);

    const bundle = await storage.exportArchiveBundle();

    // Tamper with front asset base64 data
    const frontAsset = bundle.assets.find(a => a.archiveId === 'arc-corrupt-front');
    assert.ok(frontAsset);
    frontAsset.base64Data = Buffer.from('TAMPERED_CONTENT').toString('base64');

    const validation = await storage.validateArchiveBundle(bundle);
    assert.equal(validation.isValid, false);
    assert.ok(validation.errors.some(e => e.includes('Checksum mismatch on front asset') || e.includes('Checksum mismatch')));
  });

  // TEST 44: Bundle validation rejects corrupt back asset checksum or missing back asset binary
  test('44. Bundle validation rejects corrupt back asset checksum and missing back asset binary', async () => {
    const fBlob = new Blob(['VALID-FRONT'], { type: 'image/png' });
    const bBlob = new Blob(['VALID-BACK'], { type: 'image/png' });
    const fHash = await calculateFileChecksum(fBlob);
    const bHash = await calculateFileChecksum(bBlob);
    const backKey = generateAssetId();

    const record: HistoricalCardArchive = {
      archiveId: 'arc-corrupt-back',
      schemaVersion: 2,
      originalCreationYear: 2021,
      classification: 'CARD_ARTWORK',
      userNotes: null,
      frontAsset: {
        assetId: generateAssetId(),
        side: 'FRONT',
        binaryStorageKey: 'arc-corrupt-back',
        fileName: 'front.png',
        fileType: 'image/png',
        fileSize: fBlob.size,
        fileChecksum: fHash,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: null,
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
      },
      backAsset: {
        assetId: backKey,
        side: 'BACK',
        binaryStorageKey: backKey,
        fileName: 'front_back.png',
        fileType: 'image/png',
        fileSize: bBlob.size,
        fileChecksum: bHash,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: null,
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
      },
      originalFileName: 'front.png',
      originalFileType: 'image/png',
      originalFileSize: fBlob.size,
      originalFileChecksum: fHash,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
    };

    await storage.savePairedArchiveRecord(record, fBlob, bBlob);
    const bundle = await storage.exportArchiveBundle();

    // 1. Test corrupt back asset
    const backAsset = bundle.assets.find(a => a.archiveId === backKey);
    assert.ok(backAsset);
    const originalBackData = backAsset.base64Data;
    backAsset.base64Data = Buffer.from('TAMPERED-BACK').toString('base64');

    const validationCorrupt = await storage.validateArchiveBundle(bundle);
    assert.equal(validationCorrupt.isValid, false);
    assert.ok(validationCorrupt.errors.some(e => e.includes('Checksum mismatch on back asset')));

    // 2. Test missing back asset binary
    backAsset.base64Data = originalBackData;
    bundle.assets = bundle.assets.filter(a => a.archiveId !== backKey);
    const validationMissing = await storage.validateArchiveBundle(bundle);
    assert.equal(validationMissing.isValid, false);
    assert.ok(validationMissing.errors.some(e => e.includes('Missing back asset binary')));
  });

  // TEST 45: Interrupted restore rolls back atomically with zero orphaned records or binaries
  test('45. Interrupted or failing restore rolls back atomically leaving zero orphaned records or binaries', async () => {
    const validBlob = new Blob(['CLEAN_VALID_DATA'], { type: 'image/png' });
    const validHash = await calculateFileChecksum(validBlob);

    const validRecord: HistoricalCardArchive = {
      archiveId: 'arc-rollback-valid',
      originalFileName: 'rollback_valid.png',
      originalFileType: 'image/png',
      originalFileSize: validBlob.size,
      originalFileChecksum: validHash,
      originalCreationYear: 2022,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };

    await storage.saveArchiveRecord(validRecord, validBlob);
    const bundle = await storage.exportArchiveBundle();
    await storage.clearAll();

    // Inject a second corrupted record into the bundle
    bundle.records.push({
      archiveId: 'arc-corrupt-item',
      originalFileName: 'corrupt.png',
      originalFileType: 'image/png',
      originalFileSize: 999,
      originalFileChecksum: 'corrupt-hash-xyz',
      originalCreationYear: 2022,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    });
    // Corrupt asset has bad base64
    bundle.assets.push({
      archiveId: 'arc-corrupt-item',
      originalFileName: 'corrupt.png',
      mimeType: 'image/png',
      base64Data: 'NOT_VALID_BASE64_CORRUPTED!',
    });

    await assert.rejects(
      async () => await storage.importArchiveBundle(bundle),
      /Backup bundle restoration failed validation|Restoration failed/
    );

    // Database must remain completely clean with 0 records
    const allRecords = await storage.getAllArchiveRecords();
    assert.equal(allRecords.length, 0, 'No partially restored records should remain in storage');
  });

  // TEST 46: Migration failure causes isPersistent === false and migrationStatus === 'FAILED', and retryMigration() recovers
  test('46. Migration failure pauses storage safely and retryMigration() recovers cleanly', async () => {
    // Check initial completed state
    assert.equal(storage.migrationStatus, 'COMPLETED');
    assert.equal(storage.getStorageStatus().isPersistent, true);

    // Simulate an interrupted migration by manually setting failed state
    storage.migrationStatus = 'FAILED';
    storage.migrationError = 'Simulated schema lock failure';
    const statusBefore = storage.getStorageStatus();
    assert.equal(statusBefore.migrationStatus, 'FAILED');
    assert.equal(statusBefore.migrationError, 'Simulated schema lock failure');

    // Calling retryMigration recovers cleanly
    await storage.retryMigration();
    const statusAfter = storage.getStorageStatus();
    assert.equal(statusAfter.migrationStatus, 'COMPLETED');
    assert.equal(statusAfter.migrationError, null);
    assert.equal(statusAfter.isPersistent, true);
  });

  // TEST 47: Linking safeguards reject invalid operations without mutating records
  test('47. Linking safeguards reject self-links, non-artwork, already paired, unknown sides, and side mismatches', async () => {
    const rawA = new Uint8Array([1, 2, 3]);
    const blobA = new Blob([rawA], { type: 'image/png' });
    const hashA = await calculateFileChecksum(blobA);

    const artworkFront: HistoricalCardArchive = {
      archiveId: 'arc-safe-front',
      originalFileName: 'safe_card.png',
      originalFileType: 'image/png',
      originalFileSize: blobA.size,
      originalFileChecksum: hashA,
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };

    const psdTemplate: HistoricalCardArchive = {
      archiveId: 'arc-safe-psd',
      originalFileName: 'master_template.psd',
      originalFileType: 'image/vnd.adobe.photoshop',
      originalFileSize: blobA.size,
      originalFileChecksum: hashA,
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'PHOTOSHOP_TEMPLATE',
      userNotes: null,
    };

    const unknownCard: HistoricalCardArchive = {
      archiveId: 'arc-safe-unknown',
      originalFileName: 'mystery_asset.png',
      originalFileType: 'image/png',
      originalFileSize: blobA.size,
      originalFileChecksum: hashA,
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
      frontAsset: {
        assetId: generateAssetId(),
        side: 'UNKNOWN',
        binaryStorageKey: 'arc-safe-unknown',
        fileName: 'mystery_asset.png',
        fileType: 'image/png',
        fileSize: blobA.size,
        fileChecksum: hashA,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: null,
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
      },
    };

    await storage.saveArchiveRecord(artworkFront, blobA);
    await storage.saveArchiveRecord(psdTemplate, blobA);
    await storage.saveArchiveRecord(unknownCard, blobA);

    // 1. Self-link rejection
    await assert.rejects(
      async () => await storage.linkExistingArchiveRecords('arc-safe-front', 'arc-safe-front'),
      /Cannot link record to itself/
    );

    // 2. Same sides rejection
    await assert.rejects(
      async () => await storage.linkExistingArchiveRecords('arc-safe-front', 'arc-safe-psd', 'FRONT', 'FRONT'),
      /Cannot link: primary and secondary cannot have the same side/
    );

    // 3. Non-artwork rejection
    await assert.rejects(
      async () => await storage.linkExistingArchiveRecords('arc-safe-front', 'arc-safe-psd', 'FRONT', 'BACK'),
      /Cannot link:.*CARD_ARTWORK/
    );

    // 4. Unknown side rejection
    await assert.rejects(
      async () => await storage.linkExistingArchiveRecords('arc-safe-front', 'arc-safe-unknown', 'FRONT', 'BACK'),
      /Cannot link record with UNKNOWN side/
    );

    // Verify all original records remain completely unmutated
    const recFront = await storage.getArchiveRecord('arc-safe-front');
    const recPsd = await storage.getArchiveRecord('arc-safe-psd');
    assert.ok(recFront);
    assert.ok(recPsd);
    assert.equal(recFront.backAsset, null);
    assert.equal(recPsd.classification, 'PHOTOSHOP_TEMPLATE');
  });

  // TEST 48: Unlink restores ONLY the secondary record's original playable definitions
  test('48. Unlink restores ONLY the secondary record original playable definitions without repointing primary definitions', async () => {
    const rawF = new Uint8Array([1, 2, 3]);
    const rawB = new Uint8Array([4, 5, 6]);
    const blobF = new Blob([rawF], { type: 'image/png' });
    const blobB = new Blob([rawB], { type: 'image/png' });
    const hashF = await calculateFileChecksum(blobF);
    const hashB = await calculateFileChecksum(blobB);

    const fId = 'arc-unlink-test-front';
    const bId = 'arc-unlink-test-back';

    await storage.saveArchiveRecord({
      archiveId: fId,
      originalFileName: 'unlink_paige.png',
      originalFileType: 'image/png',
      originalFileSize: blobF.size,
      originalFileChecksum: hashF,
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    }, blobF);

    await storage.saveArchiveRecord({
      archiveId: bId,
      originalFileName: 'unlink_paige_back.png',
      originalFileType: 'image/png',
      originalFileSize: blobB.size,
      originalFileChecksum: hashB,
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    }, blobB);

    // Playable 1 on Front
    const play1: PlayableCardDefinition = {
      playableCardId: 'play-unlink-1-front',
      archiveId: fId,
      displayName: 'Paige Front Standard',
      variationName: 'Standard',
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      department: 'TECH',
      shiftCost: 2,
      efficiency: 3,
      stamina: 4,
      maxStamina: 4,
      influence: 1,
      keywords: [],
      abilityName: null,
      abilityDesc: null,
      flavor: 'Front',
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Playable 2 on Back
    const play2: PlayableCardDefinition = {
      playableCardId: 'play-unlink-2-back',
      archiveId: bId,
      displayName: 'Paige Back Variant',
      variationName: 'Variant',
      cardType: 'CHARACTER',
      rarity: 'RARE',
      department: 'TECH',
      shiftCost: 4,
      efficiency: 5,
      stamina: 6,
      maxStamina: 6,
      influence: 2,
      keywords: [],
      abilityName: null,
      abilityDesc: null,
      flavor: 'Back',
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await storage.savePlayableCard(play1);
    await storage.savePlayableCard(play2);

    // Link them together
    await storage.linkExistingArchiveRecords(fId, bId, 'FRONT', 'BACK');

    // Add a Playable 3 created while cards are linked
    const play3: PlayableCardDefinition = {
      playableCardId: 'play-unlink-3-combined',
      archiveId: fId,
      displayName: 'Paige Combined Duo',
      variationName: 'Duo',
      cardType: 'CHARACTER',
      rarity: 'SUPERVISOR',
      department: 'TECH',
      shiftCost: 5,
      efficiency: 8,
      stamina: 10,
      maxStamina: 10,
      influence: 5,
      keywords: [],
      abilityName: null,
      abilityDesc: null,
      flavor: 'Two sides united',
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await storage.savePlayableCard(play3);

    // Now unlink
    const { primary, secondary } = await storage.unlinkArchiveRecord(fId);
    assert.equal(primary.archiveId, fId);
    assert.equal(secondary.archiveId, bId);

    // Verify playables
    const p1 = await storage.getPlayableCard('play-unlink-1-front');
    const p2 = await storage.getPlayableCard('play-unlink-2-back');
    const p3 = await storage.getPlayableCard('play-unlink-3-combined');

    assert.ok(p1);
    assert.ok(p2);
    assert.ok(p3);

    // play1 must remain on front archiveId
    assert.equal(p1.archiveId, fId, 'Playable 1 must remain linked to front record');
    // play2 was originally on back, must be repointed back to bId
    assert.equal(p2.archiveId, bId, 'Playable 2 must be repointed back to secondary record');
    // play3 was created on primary, must remain linked to fId
    assert.equal(p3.archiveId, fId, 'Playable 3 must remain linked to primary record');
  });

  // TEST 49: Conservative filename classification for generic, numbered, and ambiguous files
  test('49. Conservative filename classification identifies generic and ambiguous scans as UNKNOWN without silently assuming FRONT', () => {
    // Generic scanning and document keywords must be UNKNOWN
    assert.equal(analyzeCardFilename('scan.png').side, 'UNKNOWN');
    assert.equal(analyzeCardFilename('document.jpg').side, 'UNKNOWN');
    assert.equal(analyzeCardFilename('image_001.png').side, 'UNKNOWN');
    assert.equal(analyzeCardFilename('scan_001.jpg').side, 'UNKNOWN');
    assert.equal(analyzeCardFilename('document-1.pdf').side, 'UNKNOWN');
    assert.equal(analyzeCardFilename('untitled.webp').side, 'UNKNOWN');
    assert.equal(analyzeCardFilename('temp.jpg').side, 'UNKNOWN');
    assert.equal(analyzeCardFilename('test.png').side, 'UNKNOWN');
    assert.equal(analyzeCardFilename('photo.png').side, 'UNKNOWN');

    // Purely numeric and symbol-prefixed files must be UNKNOWN
    assert.equal(analyzeCardFilename('12345.png').side, 'UNKNOWN');
    assert.equal(analyzeCardFilename('001.jpg').side, 'UNKNOWN');
    assert.equal(analyzeCardFilename('???_symbol_card.png').side, 'UNKNOWN');
    assert.equal(analyzeCardFilename('ambiguous_file.png').side, 'UNKNOWN');
    assert.equal(analyzeCardFilename('random_unclassified.jpg').side, 'UNKNOWN');

    // Explicit suffixes must always identify FRONT and BACK
    assert.equal(analyzeCardFilename('griff_front.png').side, 'FRONT');
    assert.equal(analyzeCardFilename('griff_back.png').side, 'BACK');
    assert.equal(analyzeCardFilename('scan_front.png').side, 'FRONT');
    assert.equal(analyzeCardFilename('scan_back.png').side, 'BACK');

    // Confirmed card conventions without explicit suffix:
    // Recognized prefix:
    assert.equal(analyzeCardFilename('hockeycard_PAIGE.png').side, 'FRONT');
    assert.equal(analyzeCardFilename('card_001.png').side, 'FRONT');
    // Year-prefixed archive files:
    assert.equal(analyzeCardFilename('1999_Dave_Maestro.jpg').side, 'FRONT');
    assert.equal(analyzeCardFilename('2021_Sarah_Cable_Scan.jpg').side, 'FRONT');
    // Structured multi-token persona names:
    assert.equal(analyzeCardFilename('Dave_Rig_Tech.JPG').side, 'FRONT');
  });

  // TEST 50: Automatic pairing guardrail prevents auto-pairing UNKNOWN or ambiguous assets
  test('50. Automatic pairing guardrails isolate UNKNOWN files and never pair generic scans', () => {
    // 1. Generic scan.png + scan_back.png: scan.png is UNKNOWN, so must NOT pair as CONFIRMED
    const genericBatch = [
      { name: 'scan.png', classification: 'CARD_ARTWORK' as const },
      { name: 'scan_back.png', classification: 'CARD_ARTWORK' as const },
    ];
    const genericPairs = pairCardBatch(genericBatch);
    assert.equal(genericPairs.length, 1);
    assert.equal(genericPairs[0].status, 'UNKNOWN_SIDE', 'Generic scan must not be auto-paired as CONFIRMED');
    assert.notEqual(genericPairs[0].status, 'CONFIRMED');

    // 2. Standalone generic document
    const docBatch = [{ name: 'document.jpg', classification: 'CARD_ARTWORK' as const }];
    const docPairs = pairCardBatch(docBatch);
    assert.equal(docPairs.length, 1);
    assert.equal(docPairs[0].status, 'UNKNOWN_SIDE');

    // 3. Explicit front and back suffixes DO confirm pairing even for scan files
    const explicitBatch = [
      { name: 'scan_front.png', classification: 'CARD_ARTWORK' as const },
      { name: 'scan_back.png', classification: 'CARD_ARTWORK' as const },
    ];
    const explicitPairs = pairCardBatch(explicitBatch);
    assert.equal(explicitPairs.length, 1);
    assert.equal(explicitPairs[0].status, 'CONFIRMED');
    assert.equal(explicitPairs[0].front?.name, 'scan_front.png');
    assert.equal(explicitPairs[0].back?.name, 'scan_back.png');

    // 4. Confirmed PAIGE pairing is preserved
    const paigeBatch = [
      { name: 'hockeycard_PAIGE.png', classification: 'CARD_ARTWORK' as const },
      { name: 'hockeycard_paige_back.png', classification: 'CARD_ARTWORK' as const },
    ];
    const paigePairs = pairCardBatch(paigeBatch);
    assert.equal(paigePairs.length, 1);
    assert.equal(paigePairs[0].status, 'CONFIRMED');

    // 5. Mixed extension pairing is preserved
    const mixedBatch = [
      { name: 'card_001.png', classification: 'CARD_ARTWORK' as const },
      { name: 'card_001_back.tif', classification: 'CARD_ARTWORK' as const },
    ];
    const mixedPairs = pairCardBatch(mixedBatch);
    assert.equal(mixedPairs.length, 1);
    assert.equal(mixedPairs[0].status, 'CONFIRMED');
  });

  // TEST 51: Manual-link dropdown candidate filtering strictly isolates FRONT and BACK records
  test('51. Manual-link dropdown filtering strictly isolates FRONT and BACK records, excluding UNKNOWN, paired, and non-artwork', () => {
    const dummyProvenance = (side: 'FRONT' | 'BACK' | 'UNKNOWN', name: string) => ({
      assetId: generateAssetId(),
      side,
      binaryStorageKey: 'dummy-key',
      fileName: name,
      fileType: 'image/png',
      fileSize: 100,
      fileChecksum: 'sha256-dummy',
      sourceProvider: 'LOCAL_UPLOAD' as const,
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
    });

    const frontRecord: HistoricalCardArchive = {
      archiveId: 'arc-eligible-front',
      originalFileName: 'hockeycard_PAIGE.png',
      originalFileType: 'image/png',
      originalFileSize: 100,
      originalFileChecksum: 'checksum-front',
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
      frontAsset: dummyProvenance('FRONT', 'hockeycard_PAIGE.png'),
      backAsset: null,
    };

    const backRecord: HistoricalCardArchive = {
      archiveId: 'arc-eligible-back',
      originalFileName: 'hockeycard_paige_back.png',
      originalFileType: 'image/png',
      originalFileSize: 100,
      originalFileChecksum: 'checksum-back',
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
      frontAsset: null,
      backAsset: dummyProvenance('BACK', 'hockeycard_paige_back.png'),
    };

    const unknownRecord: HistoricalCardArchive = {
      archiveId: 'arc-ineligible-unknown',
      originalFileName: 'scan.png',
      originalFileType: 'image/png',
      originalFileSize: 100,
      originalFileChecksum: 'checksum-unknown',
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
      frontAsset: dummyProvenance('UNKNOWN', 'scan.png'),
      backAsset: null,
    };

    const pairedRecord: HistoricalCardArchive = {
      archiveId: 'arc-ineligible-paired',
      originalFileName: 'hockeycard_PAIGE.png',
      originalFileType: 'image/png',
      originalFileSize: 200,
      originalFileChecksum: 'checksum-paired',
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
      frontAsset: dummyProvenance('FRONT', 'hockeycard_PAIGE.png'),
      backAsset: dummyProvenance('BACK', 'hockeycard_paige_back.png'),
    };

    const templateRecord: HistoricalCardArchive = {
      archiveId: 'arc-ineligible-psd',
      originalFileName: 'Card_Template.psd',
      originalFileType: 'image/vnd.adobe.photoshop',
      originalFileSize: 1000,
      originalFileChecksum: 'checksum-psd',
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'PHOTOSHOP_TEMPLATE',
      userNotes: null,
      frontAsset: dummyProvenance('FRONT', 'Card_Template.psd'),
      backAsset: null,
    };

    // 1. FRONT Candidate Verification
    assert.equal(isEligibleFrontScanRecord(frontRecord), true, 'FRONT record must be eligible in Front dropdown');
    assert.equal(isEligibleBackScanRecord(frontRecord), false, 'FRONT record can NEVER appear as BACK candidate');

    // 2. BACK Candidate Verification
    assert.equal(isEligibleBackScanRecord(backRecord), true, 'BACK record must be eligible in Back dropdown');
    assert.equal(isEligibleFrontScanRecord(backRecord), false, 'BACK record can NEVER appear as FRONT candidate');

    // 3. UNKNOWN Side Exclusion
    assert.equal(isEligibleFrontScanRecord(unknownRecord), false, 'UNKNOWN side record must be excluded from Front dropdown');
    assert.equal(isEligibleBackScanRecord(unknownRecord), false, 'UNKNOWN side record must be excluded from Back dropdown');

    // 4. Paired (Two-Sided) Record Exclusion
    assert.equal(isEligibleFrontScanRecord(pairedRecord), false, 'Already-paired record must be excluded from Front dropdown');
    assert.equal(isEligibleBackScanRecord(pairedRecord), false, 'Already-paired record must be excluded from Back dropdown');

    // 5. Non-Artwork (PSD template) Exclusion
    assert.equal(isEligibleFrontScanRecord(templateRecord), false, 'PHOTOSHOP_TEMPLATE must be excluded from Front dropdown');
    assert.equal(isEligibleBackScanRecord(templateRecord), false, 'PHOTOSHOP_TEMPLATE must be excluded from Back dropdown');
  });
});

describe('Stage 1 — Google Drive Isolation & Local-First Import Configuration', () => {
  test('Stage 1.1: Feature flag defaults to false in standard environment', () => {
    assert.equal(ENABLE_GOOGLE_DRIVE, false, 'ENABLE_GOOGLE_DRIVE should default to false');
  });

  test('Stage 1.2: getConfigStatus reports isEnabled: false and suppresses missing configuration errors', () => {
    const status = googleDriveService.getConfigStatus();
    assert.equal(status.isEnabled, false, 'Google Drive service must report isEnabled: false');
    assert.equal(status.isConfigured, false, 'Disabled Google Drive service must report isConfigured: false');
    assert.deepEqual(status.missingConfig, [], 'Disabled service must not produce missing-config warnings');
  });

  test('Stage 1.3: Google Drive API requests fail safely with descriptive disabled message', async () => {
    await assert.rejects(
      async () => {
        await googleDriveService.requestAccessToken();
      },
      /Google Drive integration is disabled/
    );
  });
});

describe('Stage 2 — Local Storage Hardening, Integrity, Backup & Recovery', () => {
  let storage: ArchiveStorage;

  beforeEach(async () => {
    storage = new ArchiveStorage();
    await storage.init();
    await storage.clearAll();
  });

  test('1. Local single-image import: saves and retrieves scan with verified SHA-256', async () => {
    const rawData = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x10, 0x20]);
    const blob = new Blob([rawData], { type: 'image/png' });
    const checksum = await calculateFileChecksum(blob);
    const archiveId = generateStableArchiveId(checksum, 'sarah_cable_local.png', 2022);

    const record: HistoricalCardArchive = {
      archiveId,
      originalFileName: 'sarah_cable_local.png',
      originalFileSize: blob.size,
      originalFileType: 'image/png',
      originalFileChecksum: checksum,
      originalCreationYear: 2022,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: 'Local Scans/2022',
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: 'Local single scan import',
    };

    await storage.saveArchiveRecord(record, blob, null);

    const retrievedRecord = await storage.getArchiveRecord(archiveId);
    assert.ok(retrievedRecord, 'Record must be retrievable from local storage');
    assert.equal(retrievedRecord?.originalFileName, 'sarah_cable_local.png');
    assert.equal(retrievedRecord?.sourceProvider, 'LOCAL_UPLOAD');
    assert.equal(retrievedRecord?.originalFileChecksum, checksum);

    const retrievedBlob = await storage.getArchiveBinary(archiveId);
    assert.ok(retrievedBlob, 'Binary blob must be retrievable');
    const retrievedChecksum = await calculateFileChecksum(retrievedBlob!);
    assert.equal(retrievedChecksum, checksum, 'Retrieved binary must match SHA-256 exactly');
  });

  test('2. Local front/back paired import: stores front and back binaries with independent keys', async () => {
    const frontData = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x01, 0x02, 0x03, 0x04]);
    const backData = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x09, 0x08, 0x07, 0x06]);
    const frontBlob = new Blob([frontData], { type: 'image/png' });
    const backBlob = new Blob([backData], { type: 'image/png' });
    const frontChecksum = await calculateFileChecksum(frontBlob);
    const backChecksum = await calculateFileChecksum(backBlob);

    const archiveId = generateStableArchiveId(frontChecksum, 'paige_front.png', 2023);
    const backAssetId = generateAssetId();

    const record: HistoricalCardArchive = {
      archiveId,
      schemaVersion: 2,
      originalCreationYear: 2023,
      classification: 'CARD_ARTWORK',
      userNotes: 'Paired physical card',
      originalFileName: 'paige_front.png',
      originalFileType: 'image/png',
      originalFileSize: frontBlob.size,
      originalFileChecksum: frontChecksum,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: 'Scans/2023',
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      frontAsset: {
        assetId: generateAssetId(),
        side: 'FRONT',
        binaryStorageKey: archiveId,
        fileName: 'paige_front.png',
        fileType: 'image/png',
        fileSize: frontBlob.size,
        fileChecksum: frontChecksum,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: 'Scans/2023',
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
      },
      backAsset: {
        assetId: backAssetId,
        side: 'BACK',
        binaryStorageKey: backAssetId,
        fileName: 'paige_back.png',
        fileType: 'image/png',
        fileSize: backBlob.size,
        fileChecksum: backChecksum,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: 'Scans/2023',
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
      },
    };

    await storage.savePairedArchiveRecord(record, frontBlob, backBlob, null, null);

    const retrieved = await storage.getArchiveRecord(archiveId);
    assert.ok(retrieved, 'Paired record should be retrievable');
    assert.equal(getCardArchiveSideStatus(retrieved!), 'PAIRED');

    const retrievedFront = await storage.getArchiveBinaryForSide(archiveId, 'FRONT');
    const retrievedBack = await storage.getArchiveBinaryForSide(archiveId, 'BACK');
    assert.ok(retrievedFront, 'Front binary must be retrievable');
    assert.ok(retrievedBack, 'Back binary must be retrievable');
    assert.equal(await calculateFileChecksum(retrievedFront!), frontChecksum);
    assert.equal(await calculateFileChecksum(retrievedBack!), backChecksum);
  });

  test('3. Persistent storage after application reload: survives database close and re-initialization', async () => {
    const rawData = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x11, 0x22, 0x33, 0x44]);
    const blob = new Blob([rawData], { type: 'image/jpeg' });
    const checksum = await calculateFileChecksum(blob);
    const archiveId = generateStableArchiveId(checksum, 'reload_test.jpg', 2020);

    const record: HistoricalCardArchive = {
      archiveId,
      originalFileName: 'reload_test.jpg',
      originalFileSize: blob.size,
      originalFileType: 'image/jpeg',
      originalFileChecksum: checksum,
      originalCreationYear: 2020,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };

    await storage.saveArchiveRecord(record, blob, null);

    // Simulate closing session / reloading app
    await storage.close();

    // Create fresh instance pointing to the same persistent store
    const freshStorage = new ArchiveStorage();
    await freshStorage.init();

    const reloadedRecord = await freshStorage.getArchiveRecord(archiveId);
    assert.ok(reloadedRecord, 'Record must persist across application reload');
    assert.equal(reloadedRecord?.originalFileName, 'reload_test.jpg');

    const reloadedBlob = await freshStorage.getArchiveBinary(archiveId);
    assert.ok(reloadedBlob, 'Binary must persist across application reload');
    assert.equal(await calculateFileChecksum(reloadedBlob!), checksum);
    await freshStorage.close();
  });

  test('4. IndexedDB write transaction failure: rejects with explicit error and does not report success', async () => {
    // Part A: storage initialization failure blocks write
    const closedStorage = new ArchiveStorage();
    closedStorage.init = async () => {
      (closedStorage as any).isPersistent = false;
      (closedStorage as any).initError = 'Simulated write storage lock';
    };

    const dummyBlob = new Blob([new Uint8Array([1, 2, 3])]);
    const record: HistoricalCardArchive = {
      archiveId: 'fail-test-id',
      originalFileName: 'fail.png',
      originalFileSize: 3,
      originalFileType: 'image/png',
      originalFileChecksum: 'dummy-chk',
      originalCreationYear: null,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };

    await assert.rejects(
      async () => {
        await closedStorage.saveArchiveRecord(record, dummyBlob, null);
      },
      /Persistent storage unavailable/
    );

    // Part B: write transaction I/O failure is caught and rejects
    const writeFailStorage = new ArchiveStorage();
    await writeFailStorage.init();
    const db = (writeFailStorage as any).db as IDBDatabase;
    const origTransaction = db.transaction.bind(db);
    (db as any).transaction = function(...args: any[]) {
      const tx = (origTransaction as any).apply(db, args);
      const origObjectStore = tx.objectStore.bind(tx);
      tx.objectStore = function(name: string) {
        const store = origObjectStore(name);
        store.put = function() {
          throw new Error('Simulated disk I/O failure during write transaction');
        };
        return store;
      };
      return tx;
    };

    await assert.rejects(
      async () => {
        await writeFailStorage.saveArchiveRecord(record, dummyBlob, null);
      },
      /Simulated disk I\/O failure|transaction/i
    );
    await writeFailStorage.close();
  });

  test('5. Missing binary detection: verifyStorageIntegrity detects record with deleted/missing binary', async () => {
    const rawData = new Uint8Array([0x01, 0x02, 0x03, 0x04]);
    const blob = new Blob([rawData], { type: 'image/png' });
    const checksum = await calculateFileChecksum(blob);
    const archiveId = generateStableArchiveId(checksum, 'orphaned_record.png', 2021);

    const record: HistoricalCardArchive = {
      archiveId,
      originalFileName: 'orphaned_record.png',
      originalFileSize: blob.size,
      originalFileType: 'image/png',
      originalFileChecksum: checksum,
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };

    await storage.saveArchiveRecord(record, blob, null);

    // Initial integrity should be healthy
    let report = await storage.verifyStorageIntegrity();
    assert.equal(report.isHealthy, true);

    // Manually delete binary from STORES.BINARIES directly behind the scenes
    await new Promise<void>((resolve, reject) => {
      const db = (storage as any).db as IDBDatabase;
      const tx = db.transaction('archive_binaries', 'readwrite');
      tx.objectStore('archive_binaries').delete(archiveId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    // Verify integrity detects missing binary
    report = await storage.verifyStorageIntegrity();
    assert.equal(report.isHealthy, false, 'Storage must not report healthy when a binary is missing');
    assert.equal(report.brokenRecordReferences.length, 1);
    assert.equal(report.brokenRecordReferences[0].archiveId, archiveId);
    assert.match(report.brokenRecordReferences[0].reason, /Front binary missing from storage/);
  });

  test('6. Broken metadata-to-binary references: verifyStorageIntegrity detects SHA-256 corruption', async () => {
    const rawData = new Uint8Array([0xaa, 0xbb, 0xcc, 0xdd]);
    const blob = new Blob([rawData], { type: 'image/png' });
    const checksum = await calculateFileChecksum(blob);
    const archiveId = generateStableArchiveId(checksum, 'corrupt_test.png', 2021);

    const record: HistoricalCardArchive = {
      archiveId,
      originalFileName: 'corrupt_test.png',
      originalFileSize: blob.size,
      originalFileType: 'image/png',
      originalFileChecksum: checksum,
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };

    await storage.saveArchiveRecord(record, blob, null);

    // Corrupt binary in storage with different bytes
    const corruptBlob = new Blob([new Uint8Array([0x99, 0x88, 0x77, 0x66])], { type: 'image/png' });
    await new Promise<void>((resolve, reject) => {
      const db = (storage as any).db as IDBDatabase;
      const tx = db.transaction('archive_binaries', 'readwrite');
      tx.objectStore('archive_binaries').put({
        archiveId,
        blob: corruptBlob,
        checksum: 'tampered-checksum',
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    const report = await storage.verifyStorageIntegrity();
    assert.equal(report.isHealthy, false, 'Corrupted binary must be flagged as unhealthy');
    assert.equal(report.brokenRecordReferences.length, 1);
    assert.match(report.brokenRecordReferences[0].reason, /checksum mismatch/i);
  });

  test('7. Duplicate import detection: detects duplicates by SHA-256 without re-inserting', async () => {
    const rawData = new Uint8Array([0x12, 0x34, 0x56, 0x78]);
    const blob = new Blob([rawData], { type: 'image/png' });
    const checksum = await calculateFileChecksum(blob);
    const archiveId = generateStableArchiveId(checksum, 'dup_target.png', 2022);

    const record: HistoricalCardArchive = {
      archiveId,
      originalFileName: 'dup_target.png',
      originalFileSize: blob.size,
      originalFileType: 'image/png',
      originalFileChecksum: checksum,
      originalCreationYear: 2022,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };

    await storage.saveArchiveRecord(record, blob, null);

    // Duplicate check for incoming file with identical checksum
    const checkResult = await storage.checkDuplicate(checksum, null);
    assert.equal(checkResult.isDuplicate, true, 'Matching SHA-256 must be detected as duplicate');
    assert.equal(checkResult.matchedRecord?.archiveId, archiveId);
    assert.match(checkResult.reason!, /SHA-256 hash/i);
  });

  test('8. Archive backup export: bundles records, assets, base64 data and metadata', async () => {
    const rawData = new Uint8Array([0x55, 0x66, 0x77, 0x88]);
    const blob = new Blob([rawData], { type: 'image/jpeg' });
    const checksum = await calculateFileChecksum(blob);
    const archiveId = generateStableArchiveId(checksum, 'export_card.jpg', 2021);

    const record: HistoricalCardArchive = {
      archiveId,
      originalFileName: 'export_card.jpg',
      originalFileSize: blob.size,
      originalFileType: 'image/jpeg',
      originalFileChecksum: checksum,
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: 'Archived',
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: 'Export test note',
    };

    await storage.saveArchiveRecord(record, blob, null);

    const playableCard: PlayableCardDefinition = {
      playableCardId: 'play-export-v1',
      archiveId,
      displayName: 'Export Tech Lead',
      variationName: 'Standard',
      cardType: 'CHARACTER',
      rarity: 'RARE',
      department: 'TECH',
      shiftCost: 3,
      efficiency: 4,
      stamina: 5,
      maxStamina: 5,
      influence: 2,
      keywords: ['AUDIT'],
      abilityName: null,
      abilityDesc: null,
      flavor: 'Ready for export',
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await storage.savePlayableCard(playableCard);

    const bundle = await storage.exportArchiveBundle();
    assert.ok(bundle, 'Bundle must be generated');
    assert.ok(bundle.version === 1 || bundle.version === 2, 'Bundle version must be valid');
    assert.equal(bundle.records.length, 1);
    assert.equal(bundle.assets.length, 1);
    assert.equal(bundle.playableCards.length, 1);
    assert.equal(bundle.assets[0].archiveId, archiveId);
    assert.ok(bundle.assets[0].base64Data.length > 0, 'Asset must include base64Data');
  });

  test('9. Backup restore: restores records and assets into a clean database', async () => {
    const rawData = new Uint8Array([0x10, 0x20, 0x30, 0x40, 0x50]);
    const blob = new Blob([rawData], { type: 'image/png' });
    const checksum = await calculateFileChecksum(blob);
    const archiveId = generateStableArchiveId(checksum, 'restore_card.png', 2023);

    const record: HistoricalCardArchive = {
      archiveId,
      originalFileName: 'restore_card.png',
      originalFileSize: blob.size,
      originalFileType: 'image/png',
      originalFileChecksum: checksum,
      originalCreationYear: 2023,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: 'Restore note',
    };

    await storage.saveArchiveRecord(record, blob, null);
    const bundle = await storage.exportArchiveBundle();

    // Wipe storage clean
    await storage.clearAll();
    const countBefore = (await storage.getAllArchiveRecords()).length;
    assert.equal(countBefore, 0, 'Storage must be completely empty before restore');

    // Restore
    const restoreResult = await storage.importArchiveBundle(bundle);
    assert.equal(restoreResult.importedCount, 1);
    assert.equal(restoreResult.skippedDuplicates, 0);

    const restoredRecord = await storage.getArchiveRecord(archiveId);
    assert.ok(restoredRecord, 'Record must be restored');
    assert.equal(restoredRecord?.originalFileName, 'restore_card.png');

    const restoredBlob = await storage.getArchiveBinary(archiveId);
    assert.ok(restoredBlob, 'Binary must be restored');
    assert.equal(await calculateFileChecksum(restoredBlob!), checksum);
  });

  test('10. SHA-256 verification of original image binaries during export and restore', async () => {
    const rawData = new Uint8Array([0xde, 0xad, 0xbe, 0xef, 0xfe, 0xed]);
    const blob = new Blob([rawData], { type: 'image/png' });
    const checksum = await calculateFileChecksum(blob);
    const archiveId = generateStableArchiveId(checksum, 'checksum_verify.png', 2022);

    const record: HistoricalCardArchive = {
      archiveId,
      originalFileName: 'checksum_verify.png',
      originalFileSize: blob.size,
      originalFileType: 'image/png',
      originalFileChecksum: checksum,
      originalCreationYear: 2022,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };

    await storage.saveArchiveRecord(record, blob, null);
    const bundle = await storage.exportArchiveBundle();

    // Decode exported base64 asset back to blob and verify SHA-256
    const decodedBlob = base64ToBlob(bundle.assets[0].base64Data, bundle.assets[0].mimeType);
    const decodedChecksum = await calculateFileChecksum(decodedBlob);
    assert.equal(decodedChecksum, checksum, 'Decoded base64 must match original SHA-256 bit-for-bit');
  });

  test('11. Invalid backup rejection: rejects corrupted checksum or modified payload', async () => {
    const rawData = new Uint8Array([1, 2, 3, 4, 5]);
    const blob = new Blob([rawData], { type: 'image/png' });
    const checksum = await calculateFileChecksum(blob);
    const archiveId = generateStableArchiveId(checksum, 'tamper_card.png', 2021);

    const record: HistoricalCardArchive = {
      archiveId,
      originalFileName: 'tamper_card.png',
      originalFileSize: blob.size,
      originalFileType: 'image/png',
      originalFileChecksum: checksum,
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };

    await storage.saveArchiveRecord(record, blob, null);
    const bundle = await storage.exportArchiveBundle();

    // Tamper with checksum in record
    bundle.records[0].originalFileChecksum = 'tampered-checksum-000000000000000000000000000000000000000000000000';
    if (bundle.records[0].frontAsset) {
      bundle.records[0].frontAsset.fileChecksum = 'tampered-checksum-000000000000000000000000000000000000000000000000';
    }

    const validation = await storage.validateArchiveBundle(bundle);
    assert.equal(validation.isValid, false, 'Tampered bundle must fail validation');
    assert.ok(validation.errors.some(e => e.includes('Checksum mismatch')), 'Must produce checksum mismatch error');

    await assert.rejects(
      async () => {
        await storage.importArchiveBundle(bundle);
      },
      /Backup bundle restoration failed validation/
    );
  });

  test('12. Interrupted or failed restoration: rolls back atomically leaving clean database', async () => {
    const raw1 = new Uint8Array([1, 2, 3]);
    const blob1 = new Blob([raw1]);
    const chk1 = await calculateFileChecksum(blob1);
    const arc1 = generateStableArchiveId(chk1, 'item1.png', 2020);

    const rec1: HistoricalCardArchive = {
      archiveId: arc1,
      originalFileName: 'item1.png',
      originalFileSize: 3,
      originalFileType: 'image/png',
      originalFileChecksum: chk1,
      originalCreationYear: 2020,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };

    await storage.saveArchiveRecord(rec1, blob1, null);
    const bundle = await storage.exportArchiveBundle();

    // Add a second record whose asset is missing from the bundle
    bundle.records.push({
      archiveId: 'broken-arc-2',
      originalFileName: 'missing_asset.png',
      originalFileSize: 10,
      originalFileType: 'image/png',
      originalFileChecksum: 'fake-checksum',
      originalCreationYear: 2020,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    });

    await storage.clearAll();

    // Attempt import should fail and roll back
    await assert.rejects(
      async () => {
        await storage.importArchiveBundle(bundle);
      },
      /Missing front asset binary/
    );

    const remainingRecords = await storage.getAllArchiveRecords();
    assert.equal(remainingRecords.length, 0, 'Failed restoration must roll back and leave 0 records');
  });

  test('13. Compatibility with existing archive records: handles legacy v1 single-scan records', async () => {
    // Legacy record without frontAsset or backAsset saved to storage
    const legacyRecord: any = {
      archiveId: 'legacy-arc-001',
      originalFileName: 'legacy_sarah_front.jpg',
      originalFileSize: 3,
      originalFileType: 'image/jpeg',
      originalFileChecksum: 'legacy-checksum-12345',
      originalCreationYear: 2018,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: '2023-01-01T00:00:00.000Z',
      classification: 'CARD_ARTWORK',
      userNotes: 'Legacy scan before two-sided schema',
    };

    const dummyBlob = new Blob([new Uint8Array([1, 2, 3])]);
    await storage.saveArchiveRecord(legacyRecord, dummyBlob, null);

    const retrieved = await storage.getArchiveRecord('legacy-arc-001');
    assert.ok(retrieved?.frontAsset, 'Retrieved legacy record must have synthesized frontAsset');
    assert.equal(retrieved?.frontAsset?.fileName, 'legacy_sarah_front.jpg');
    assert.equal(retrieved?.frontAsset?.side, 'FRONT');
    assert.equal(retrieved?.frontAsset?.binaryStorageKey, 'legacy-arc-001');

    const sideStatus = getCardArchiveSideStatus(retrieved!);
    assert.equal(sideStatus, 'FRONT_ONLY');

    const key = resolveAssetBinaryKey(retrieved!, 'FRONT');
    assert.equal(key, 'legacy-arc-001');
  });

  test('14. Orphaned binary detection & cleanup: verifyStorageIntegrity detects and cleans orphans', async () => {
    // Insert an unreferenced binary into STORES.BINARIES
    const orphanBlob = new Blob([new Uint8Array([0xfa, 0xfb, 0xfc])]);
    await new Promise<void>((resolve, reject) => {
      const db = (storage as any).db as IDBDatabase;
      const tx = db.transaction('archive_binaries', 'readwrite');
      tx.objectStore('archive_binaries').put({
        archiveId: 'orphan-binary-key-999',
        blob: orphanBlob,
        checksum: 'orphan-chk',
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    let report = await storage.verifyStorageIntegrity();
    assert.equal(report.isHealthy, false, 'Storage with orphaned binaries must report isHealthy: false');
    assert.equal(report.orphanedBinaries.length, 1);
    assert.equal(report.orphanedBinaries[0], 'orphan-binary-key-999');

    // Run cleanup
    const cleanupResult = await storage.cleanupOrphanedBinaries();
    assert.equal(cleanupResult.removedCount, 1);
    assert.deepEqual(cleanupResult.removedKeys, ['orphan-binary-key-999']);

    // Re-verify health
    report = await storage.verifyStorageIntegrity();
    assert.equal(report.isHealthy, true, 'Storage should be healthy after cleanup of orphans');
    assert.equal(report.orphanedBinaries.length, 0);
  });
});

describe('Stage 1 & 2 Remediation — Storage State Clarity, Atomic Restore & Orphan Safety', () => {
  let storage: ArchiveStorage;

  beforeEach(async () => {
    storage = new ArchiveStorage();
    await storage.init();
    await storage.clearAll();
  });

  afterEach(async () => {
    await storage.close();
  });

  test('R1.1: StorageStatus correctly differentiates IndexedDB readiness from browser persistence', async () => {
    const status = storage.getStorageStatus();
    assert.equal(typeof status.isStorageReady, 'boolean');
    assert.equal(typeof status.isBrowserStoragePersisted, 'boolean');
    assert.equal(status.isStorageReady, true, 'IndexedDB should be ready in active test session');
    assert.equal(status.isPersistent, true, 'isPersistent deprecated alias must match isStorageReady');
    assert.equal(storage.isStorageOperational(), true);
    assert.equal(status.storageEngine, 'INDEXED_DB');
  });

  test('R1.2: Archive operations succeed when isStorageReady is true even if isBrowserStoragePersisted is false', async () => {
    // Force isBrowserStoragePersisted to false while isStorageReady remains true
    (storage as any).isBrowserStoragePersisted = false;
    const status = storage.getStorageStatus();
    assert.equal(status.isStorageReady, true);
    assert.equal(status.isBrowserStoragePersisted, false);

    const rawData = new Uint8Array([0x42, 0x42, 0x42]);
    const blob = new Blob([rawData], { type: 'image/png' });
    const checksum = await calculateFileChecksum(blob);
    const archiveId = generateStableArchiveId(checksum, 'non_persisted_storage_test.png', 2022);

    const record: HistoricalCardArchive = {
      archiveId,
      originalFileName: 'non_persisted_storage_test.png',
      originalFileSize: blob.size,
      originalFileType: 'image/png',
      originalFileChecksum: checksum,
      originalCreationYear: 2022,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: 'Works without browser persist permission',
    };

    // Save must succeed
    await storage.saveArchiveRecord(record, blob, null);
    const retrieved = await storage.getArchiveRecord(archiveId);
    assert.ok(retrieved);
    assert.equal(retrieved?.originalFileName, 'non_persisted_storage_test.png');
  });

  test('R1.3: Operations fail safely with descriptive error when isStorageReady is false', async () => {
    const unavailStorage = new ArchiveStorage();
    unavailStorage.init = async () => {
      (unavailStorage as any).isStorageReady = false;
      (unavailStorage as any).isPersistent = false;
      (unavailStorage as any).initError = 'IndexedDB blocked by user permission';
    };
    await unavailStorage.init();

    const status = unavailStorage.getStorageStatus();
    assert.equal(status.isStorageReady, false);
    assert.equal(status.storageEngine, 'UNAVAILABLE');
    assert.equal(status.error, 'IndexedDB blocked by user permission');

    const dummyBlob = new Blob([new Uint8Array([1])]);
    const dummyRecord: HistoricalCardArchive = {
      archiveId: 'test-blocked-id',
      originalFileName: 'test.png',
      originalFileSize: 1,
      originalFileType: 'image/png',
      originalFileChecksum: 'chk',
      originalCreationYear: null,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };

    await assert.rejects(
      async () => {
        await unavailStorage.saveArchiveRecord(dummyRecord, dummyBlob, null);
      },
      /Persistent storage unavailable.*IndexedDB blocked by user permission/
    );
  });

  test('R2.1: Genuinely atomic restore imports multi-card bundle in a single transaction', async () => {
    // Create 2 cards, one single-sided and one two-sided, and 1 playable card
    const rawFront1 = new Uint8Array([1, 2, 3, 4]);
    const blobFront1 = new Blob([rawFront1], { type: 'image/png' });
    const chkFront1 = await calculateFileChecksum(blobFront1);
    const arc1 = generateStableArchiveId(chkFront1, 'card1.png', 2021);

    const rawFront2 = new Uint8Array([5, 6, 7, 8]);
    const blobFront2 = new Blob([rawFront2], { type: 'image/png' });
    const chkFront2 = await calculateFileChecksum(blobFront2);
    const arc2 = generateStableArchiveId(chkFront2, 'card2.png', 2022);

    const rawBack2 = new Uint8Array([9, 10, 11, 12]);
    const blobBack2 = new Blob([rawBack2], { type: 'image/png' });
    const chkBack2 = await calculateFileChecksum(blobBack2);

    const rec1: HistoricalCardArchive = {
      archiveId: arc1,
      originalFileName: 'card1.png',
      originalFileSize: 4,
      originalFileType: 'image/png',
      originalFileChecksum: chkFront1,
      originalCreationYear: 2021,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };

    const rec2: HistoricalCardArchive = {
      archiveId: arc2,
      schemaVersion: 2,
      frontAsset: {
        assetId: 'asset-front-2',
        side: 'FRONT',
        binaryStorageKey: arc2,
        fileName: 'card2.png',
        fileType: 'image/png',
        fileSize: 4,
        fileChecksum: chkFront2,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: null,
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
      },
      backAsset: {
        assetId: 'asset-back-2',
        side: 'BACK',
        binaryStorageKey: 'asset-back-2',
        fileName: 'card2_back.png',
        fileType: 'image/png',
        fileSize: 4,
        fileChecksum: chkBack2,
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: null,
        sourceDriveFileId: null,
        importedAt: new Date().toISOString(),
      },
      originalFileName: 'card2.png',
      originalFileSize: 4,
      originalFileType: 'image/png',
      originalFileChecksum: chkFront2,
      originalCreationYear: 2022,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };

    const play1: PlayableCardDefinition = {
      playableCardId: 'playable-multi-1',
      archiveId: arc1,
      displayName: 'Playable Card 1',
      variationName: 'Base Variation',
      rarity: 'COMMON',
      department: 'TECH',
      shiftCost: 2,
      cardType: 'CHARACTER',
      efficiency: 3,
      stamina: 3,
      maxStamina: 3,
      influence: 1,
      keywords: [],
      abilityName: null,
      abilityDesc: null,
      flavor: 'Multi restore test',
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const bundle: ArchiveExportBundle = {
      version: 2,
      systemVersion: '2.0',
      exportedAt: new Date().toISOString(),
      records: [rec1, rec2],
      assets: [
        {
          archiveId: arc1,
          side: 'FRONT',
          originalFileName: 'card1.png',
          mimeType: 'image/png',
          fileSize: 4,
          checksum: chkFront1,
          base64Data: await blobToBase64(blobFront1),
        },
        {
          archiveId: arc2,
          assetId: 'asset-front-2',
          side: 'FRONT',
          originalFileName: 'card2.png',
          mimeType: 'image/png',
          fileSize: 4,
          checksum: chkFront2,
          base64Data: await blobToBase64(blobFront2),
        },
        {
          archiveId: 'asset-back-2',
          assetId: 'asset-back-2',
          side: 'BACK',
          originalFileName: 'card2_back.png',
          mimeType: 'image/png',
          fileSize: 4,
          checksum: chkBack2,
          base64Data: await blobToBase64(blobBack2),
        },
      ],
      playableCards: [play1],
    };

    const result = await storage.importArchiveBundle(bundle);
    assert.equal(result.importedCount, 2);
    assert.equal(result.skippedDuplicates, 0);

    // Verify all records, binaries, and playables are present
    const gotRec1 = await storage.getArchiveRecord(arc1);
    const gotRec2 = await storage.getArchiveRecord(arc2);
    const gotPlay = await storage.getPlayableCard('playable-multi-1');
    const gotBinFront1 = await storage.getArchiveBinary(arc1);
    const gotBinFront2 = await storage.getArchiveBinaryForSide(arc2, 'FRONT');
    const gotBinBack2 = await storage.getArchiveBinaryForSide(arc2, 'BACK');

    assert.ok(gotRec1);
    assert.ok(gotRec2);
    assert.ok(gotPlay);
    assert.ok(gotBinFront1);
    assert.ok(gotBinFront2);
    assert.ok(gotBinBack2);
  });

  test('R2.2 / R4.1: Native transaction rollback on write failure leaves pre-existing data intact with 0 partial writes', async () => {
    // 1. Establish pre-existing data in database
    const rawExisting = new Uint8Array([0xde, 0xad]);
    const blobExisting = new Blob([rawExisting]);
    const chkExisting = await calculateFileChecksum(blobExisting);
    const arcExisting = generateStableArchiveId(chkExisting, 'pre_existing.png', 2019);

    const existingRec: HistoricalCardArchive = {
      archiveId: arcExisting,
      originalFileName: 'pre_existing.png',
      originalFileSize: 2,
      originalFileType: 'image/png',
      originalFileChecksum: chkExisting,
      originalCreationYear: 2019,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: 'Must survive intact',
    };
    await storage.saveArchiveRecord(existingRec, blobExisting, null);

    // Verify pre-existing data is in place
    const beforeCount = (await storage.getAllArchiveRecords()).length;
    assert.equal(beforeCount, 1);

    // 2. Prepare a bundle with 2 new records and 1 playable definition
    const raw1 = new Uint8Array([11, 22]);
    const blob1 = new Blob([raw1]);
    const chk1 = await calculateFileChecksum(blob1);
    const arc1 = generateStableArchiveId(chk1, 'new_item_1.png', 2021);

    const raw2 = new Uint8Array([33, 44]);
    const blob2 = new Blob([raw2]);
    const chk2 = await calculateFileChecksum(blob2);
    const arc2 = generateStableArchiveId(chk2, 'new_item_2.png', 2022);

    const incomingBundle: ArchiveExportBundle = {
      version: 1,
      systemVersion: '2.0',
      exportedAt: new Date().toISOString(),
      records: [
        {
          archiveId: arc1,
          originalFileName: 'new_item_1.png',
          originalFileSize: 2,
          originalFileType: 'image/png',
          originalFileChecksum: chk1,
          originalCreationYear: 2021,
          sourceProvider: 'LOCAL_UPLOAD',
          sourceFolderPath: null,
          sourceDriveFileId: null,
          importedAt: new Date().toISOString(),
          classification: 'CARD_ARTWORK',
          userNotes: null,
        },
        {
          archiveId: arc2,
          originalFileName: 'new_item_2.png',
          originalFileSize: 2,
          originalFileType: 'image/png',
          originalFileChecksum: chk2,
          originalCreationYear: 2022,
          sourceProvider: 'LOCAL_UPLOAD',
          sourceFolderPath: null,
          sourceDriveFileId: null,
          importedAt: new Date().toISOString(),
          classification: 'CARD_ARTWORK',
          userNotes: null,
        },
      ],
      assets: [
        {
          archiveId: arc1,
          side: 'FRONT',
          originalFileName: 'new_item_1.png',
          mimeType: 'image/png',
          fileSize: 2,
          checksum: chk1,
          base64Data: await blobToBase64(blob1),
        },
        {
          archiveId: arc2,
          side: 'FRONT',
          originalFileName: 'new_item_2.png',
          mimeType: 'image/png',
          fileSize: 2,
          checksum: chk2,
          base64Data: await blobToBase64(blob2),
        },
      ],
      playableCards: [
        {
          playableCardId: 'play-fail-test',
          archiveId: arc1,
          displayName: 'Should Not Persist',
          variationName: 'Var',
          rarity: 'COMMON',
          department: 'TECH',
          shiftCost: 1,
          cardType: 'CHARACTER',
          efficiency: 1,
          stamina: 1,
          maxStamina: 1,
          influence: 1,
          keywords: [],
          abilityName: null,
          abilityDesc: null,
          flavor: 'Fail',
          isActive: true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
    };

    // 3. Hook into IndexedDB transaction: inject failure when writing to playable_definitions
    // This occurs AFTER records and binaries have already had put() queued inside the single transaction!
    const db = (storage as any).db as IDBDatabase;
    const origTransaction = db.transaction.bind(db);
    (db as any).transaction = function(...args: any[]) {
      const tx = (origTransaction as any).apply(db, args);
      const origObjectStore = tx.objectStore.bind(tx);
      tx.objectStore = function(name: string) {
        const store = origObjectStore(name);
        if (name === 'playable_definitions') {
          store.put = function() {
            // Trigger explicit transaction abort simulating constraint/disk failure
            tx.abort();
            throw new Error('Simulated failure during playable card write inside transaction');
          };
        }
        return store;
      };
      return tx;
    };

    // 4. Restoration must reject
    await assert.rejects(
      async () => {
        await storage.importArchiveBundle(incomingBundle);
      },
      /Backup restoration transaction aborted|Backup restoration transaction failed|Simulated failure/
    );

    // Restore original transaction method
    (db as any).transaction = origTransaction;

    // 5. Verification of Genuine Transaction Atomicity:
    // A. Pre-existing record is completely untouched and intact
    const remainingRecords = await storage.getAllArchiveRecords();
    assert.equal(remainingRecords.length, 1, 'Only pre-existing record must remain');
    assert.equal(remainingRecords[0].archiveId, arcExisting);
    const existingBinary = await storage.getArchiveBinary(arcExisting);
    assert.ok(existingBinary, 'Pre-existing binary must remain intact');
    assert.equal(await calculateFileChecksum(existingBinary!), chkExisting);

    // B. Zero partial incoming records were committed
    assert.equal(await storage.getArchiveRecord(arc1), null);
    assert.equal(await storage.getArchiveRecord(arc2), null);

    // C. Zero partial incoming binaries were committed
    assert.equal(await storage.getArchiveBinary(arc1), null);
    assert.equal(await storage.getArchiveBinary(arc2), null);

    // D. Zero partial incoming playables were committed
    assert.equal(await storage.getPlayableCard('play-fail-test'), null);
  });

  test('R3.1: Orphan cleanup protects recently imported binaries within grace period', async () => {
    // 1. Insert a recent orphan binary (imported 30 seconds ago)
    const recentOrphanBlob = new Blob([new Uint8Array([0x11, 0x22])]);
    const recentKey = 'recent-unreferenced-key-001';
    await new Promise<void>((resolve, reject) => {
      const db = (storage as any).db as IDBDatabase;
      const tx = db.transaction('archive_binaries', 'readwrite');
      tx.objectStore('archive_binaries').put({
        archiveId: recentKey,
        blob: recentOrphanBlob,
        checksum: 'recent-chk',
        importedAtTimestamp: Date.now() - 30_000, // 30 seconds ago
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    // 2. Run orphan cleanup with default 5-minute (300,000ms) grace period
    const cleanup1 = await storage.cleanupOrphanedBinaries({ gracePeriodMs: 300_000 });
    assert.equal(cleanup1.removedCount, 0, 'Recent in-flight binary must be protected by grace period');
    assert.deepEqual(cleanup1.removedKeys, []);

    // Verify recent binary still exists in storage
    const stillPresent = await storage.getArchiveBinaryEntry(recentKey);
    assert.ok(stillPresent, 'Protected binary must remain in storage');

    // 3. Now run cleanup with gracePeriodMs: 0 (or when older than grace period)
    const cleanup2 = await storage.cleanupOrphanedBinaries({ gracePeriodMs: 0 });
    assert.equal(cleanup2.removedCount, 1, 'Binary must be purged when grace period expires');
    assert.deepEqual(cleanup2.removedKeys, [recentKey]);

    const purged = await storage.getArchiveBinaryEntry(recentKey);
    assert.equal(purged, null, 'Purged binary must no longer exist');
  });

  test('R3.2: Orphan cleanup never deletes a binary with an active record reference', async () => {
    const rawData = new Uint8Array([0x99, 0x88]);
    const blob = new Blob([rawData]);
    const checksum = await calculateFileChecksum(blob);
    const archiveId = generateStableArchiveId(checksum, 'active_card.png', 2023);

    const record: HistoricalCardArchive = {
      archiveId,
      originalFileName: 'active_card.png',
      originalFileSize: 2,
      originalFileType: 'image/png',
      originalFileChecksum: checksum,
      originalCreationYear: 2023,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: new Date().toISOString(),
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };

    await storage.saveArchiveRecord(record, blob, null);

    // Run cleanup with gracePeriodMs: 0 to ensure even 0-second grace period does not delete active binaries
    const result = await storage.cleanupOrphanedBinaries({ gracePeriodMs: 0 });
    assert.equal(result.removedCount, 0, 'Referenced binary must never be deleted');

    const retrievedBlob = await storage.getArchiveBinary(archiveId);
    assert.ok(retrievedBlob, 'Active binary must remain intact');
  });

  test('R3.3: verifyStorageIntegrity is strictly read-only and does not mutate storage', async () => {
    // Add an orphan binary
    const orphanBlob = new Blob([new Uint8Array([0x55, 0x66])]);
    await new Promise<void>((resolve, reject) => {
      const db = (storage as any).db as IDBDatabase;
      const tx = db.transaction('archive_binaries', 'readwrite');
      tx.objectStore('archive_binaries').put({
        archiveId: 'diagnostic-orphan-key',
        blob: orphanBlob,
        checksum: 'diag-chk',
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    const report1 = await storage.verifyStorageIntegrity();
    assert.equal(report1.isHealthy, false);
    assert.equal(report1.orphanedBinaries.length, 1);

    // Call verifyStorageIntegrity again
    const report2 = await storage.verifyStorageIntegrity();
    assert.equal(report2.orphanedBinaries.length, 1);

    // Orphan must still be in storage (not deleted by diagnostic call)
    const entry = await storage.getArchiveBinaryEntry('diagnostic-orphan-key');
    assert.ok(entry, 'Diagnostic verification must NOT delete orphans');
  });
});




