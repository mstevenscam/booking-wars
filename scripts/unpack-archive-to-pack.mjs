import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const DEFAULT_INPUT = '/tmp/booking_wars_stageb_export/booking-wars-archive-backup-2026-12-07.json';
const inputPath = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_INPUT;

const OUT_ASSET_DIR = path.join(ROOT_DIR, 'public', 'assets', 'cards', 'imported');
const OUT_DATA_FILE = path.join(ROOT_DIR, 'src', 'ui', 'data', 'permanentImportedPackData.ts');

const BROWSER_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/svg+xml',
]);

function sanitizeSegment(value) {
  return String(value || '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'unknown';
}

function getExtension(fileName, mimeType) {
  const rawExt = path.extname(String(fileName || '')).toLowerCase();
  if (rawExt && /^\.[a-z0-9]{1,8}$/.test(rawExt)) {
    return rawExt === '.jpeg' ? '.jpg' : rawExt;
  }
  switch ((mimeType || '').toLowerCase()) {
    case 'image/png':
      return '.png';
    case 'image/jpeg':
    case 'image/jpg':
      return '.jpg';
    case 'image/webp':
      return '.webp';
    case 'image/gif':
      return '.gif';
    case 'image/vnd.adobe.photoshop':
      return '.psd';
    default:
      return '.bin';
  }
}

function decodeBase64(data) {
  const b64 = data.includes(',') ? data.split(',')[1] : data;
  return Buffer.from(b64, 'base64');
}

function sha256Hex(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function isBrowserImage(mimeType, ext) {
  if (BROWSER_IMAGE_MIMES.has((mimeType || '').toLowerCase())) {
    return true;
  }
  return ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif', '.svg'].includes(ext.toLowerCase());
}

function findFrontAsset(record, assets) {
  if (record.frontAsset === null && record.backAsset) {
    return undefined;
  }
  const frontKey = record.frontAsset?.binaryStorageKey || record.archiveId;
  return assets.find(
    (a) =>
      a.archiveId === frontKey ||
      (record.frontAsset && a.assetId === record.frontAsset.assetId) ||
      (a.archiveId === record.archiveId && a.side !== 'BACK')
  );
}

function findBackAsset(record, assets) {
  if (!record.backAsset) return undefined;
  const backKey = record.backAsset.binaryStorageKey || record.backAsset.assetId;
  return assets.find(
    (a) =>
      a.archiveId === backKey ||
      a.assetId === record.backAsset.assetId ||
      (a.side === 'BACK' && (a.archiveId === backKey || a.archiveId === record.archiveId))
  );
}

function main() {
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Archive export bundle not found at: ${inputPath}`);
  }

  console.log(`Reading archive export: ${inputPath}`);
  const bundle = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  const records = Array.isArray(bundle.records) ? bundle.records : [];
  const assets = Array.isArray(bundle.assets) ? bundle.assets : [];
  const playableCards = Array.isArray(bundle.playableCards) ? bundle.playableCards : [];

  if (records.length === 0 || assets.length === 0 || playableCards.length === 0) {
    throw new Error('Bundle is missing records, assets, or playableCards.');
  }

  fs.mkdirSync(OUT_ASSET_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(OUT_DATA_FILE), { recursive: true });

  // Clear previously generated files in target folder so stale assets never linger
  for (const existing of fs.readdirSync(OUT_ASSET_DIR)) {
    fs.unlinkSync(path.join(OUT_ASSET_DIR, existing));
  }

  const writtenAssetSet = new Set();
  const artworkMap = {};
  const writtenFiles = new Set();
  let totalBytes = 0;
  let pairedCount = 0;

  for (const record of records) {
    const safeArchiveId = sanitizeSegment(record.archiveId);
    const entry = {};

    // 1. Front binary (unless strictly a back-only record)
    const frontAsset = findFrontAsset(record, assets);
    if (!frontAsset && !(record.frontAsset === null && record.backAsset)) {
      throw new Error(`Missing front asset binary for record '${record.originalFileName}' (${record.archiveId}).`);
    }
    if (frontAsset) {
      const frontBuf = decodeBase64(frontAsset.base64Data);
      const frontSha = sha256Hex(frontBuf);
      const expectedFrontSha = record.frontAsset?.fileChecksum || record.originalFileChecksum;
      if (frontSha !== frontAsset.checksum || (expectedFrontSha && frontSha !== expectedFrontSha)) {
        throw new Error(`SHA-256 mismatch on front binary for '${record.originalFileName}' (${record.archiveId}).`);
      }

      const frontExt = getExtension(frontAsset.originalFileName || record.originalFileName, frontAsset.mimeType || record.originalFileType);
      const frontFileName = `${safeArchiveId}-front${frontExt}`;
      if (writtenFiles.has(frontFileName)) {
        throw new Error(`Filename collision: ${frontFileName}`);
      }
      fs.writeFileSync(path.join(OUT_ASSET_DIR, frontFileName), frontBuf);
      writtenFiles.add(frontFileName);
      writtenAssetSet.add(frontAsset);
      totalBytes += frontBuf.length;

      const frontPublicPath = `/assets/cards/imported/${frontFileName}`;
      if (isBrowserImage(frontAsset.mimeType, frontExt)) {
        entry.front = frontPublicPath;
      } else {
        entry.templateAsset = frontPublicPath;
      }
    }

    // 2. Back binary (if paired)
    if (record.backAsset) {
      pairedCount++;
      const backAsset = findBackAsset(record, assets);
      if (!backAsset) {
        throw new Error(`Missing back asset binary for record '${record.originalFileName}' (${record.archiveId}).`);
      }
      const backBuf = decodeBase64(backAsset.base64Data);
      const backSha = sha256Hex(backBuf);
      if (backSha !== backAsset.checksum || (record.backAsset.fileChecksum && backSha !== record.backAsset.fileChecksum)) {
        throw new Error(`SHA-256 mismatch on back binary for '${record.originalFileName}' (${record.archiveId}).`);
      }

      const backExt = getExtension(backAsset.originalFileName || record.backAsset.fileName, backAsset.mimeType || record.backAsset.fileType);
      const backFileName = `${safeArchiveId}-back${backExt}`;
      if (writtenFiles.has(backFileName)) {
        throw new Error(`Filename collision: ${backFileName}`);
      }
      fs.writeFileSync(path.join(OUT_ASSET_DIR, backFileName), backBuf);
      writtenFiles.add(backFileName);
      writtenAssetSet.add(backAsset);
      totalBytes += backBuf.length;

      const backPublicPath = `/assets/cards/imported/${backFileName}`;
      if (isBrowserImage(backAsset.mimeType, backExt)) {
        entry.back = backPublicPath;
      }
    }

    artworkMap[record.archiveId] = entry;
  }

  // Ensure zero orphan/unpacked assets remain in bundle.assets
  if (writtenAssetSet.size !== assets.length) {
    throw new Error(`Asset count mismatch: unpacked ${writtenAssetSet.size} of ${assets.length} bundle assets.`);
  }

  // Validate playable -> archive links and unique playable IDs
  const recordIds = new Set(records.map((r) => r.archiveId));
  const seenPlayableIds = new Set();
  const uniqueSourceIds = new Set();
  for (const p of playableCards) {
    if (!p.playableCardId || seenPlayableIds.has(p.playableCardId)) {
      throw new Error(`Invalid or duplicate playableCardId: ${p.playableCardId}`);
    }
    seenPlayableIds.add(p.playableCardId);
    if (!recordIds.has(p.archiveId)) {
      throw new Error(`Playable card '${p.playableCardId}' references missing archiveId '${p.archiveId}'.`);
    }
    uniqueSourceIds.add(p.archiveId);
  }

  const metadata = {
    exportedAt: bundle.exportedAt || new Date().toISOString(),
    archiveRecordCount: records.length,
    binaryAssetCount: assets.length,
    playableCardCount: playableCards.length,
    uniqueSourceIdentityCount: uniqueSourceIds.size,
    pairedCardCount: pairedCount,
    totalAssetBytes: totalBytes,
  };

  const tsContent = `/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Permanent Imported Card Content Pack Data (Stage B — Generated from Verified Archive Export)
 *
 * Generated by scripts/unpack-archive-to-pack.mjs
 * Do not hand-edit generated binary paths or archival hashes.
 */

import type { HistoricalCardArchive, PlayableCardDefinition } from '../archive/types';

export interface PermanentImportedArtworkEntry {
  front?: string;
  back?: string;
  templateAsset?: string;
}

export interface PermanentImportedPackMetadata {
  exportedAt: string;
  archiveRecordCount: number;
  binaryAssetCount: number;
  playableCardCount: number;
  uniqueSourceIdentityCount: number;
  pairedCardCount: number;
  totalAssetBytes: number;
}

export const PERMANENT_IMPORTED_PACK_METADATA: PermanentImportedPackMetadata = ${JSON.stringify(metadata, null, 2)};

export const PERMANENT_IMPORTED_ARTWORK_MAP: Record<string, PermanentImportedArtworkEntry> = ${JSON.stringify(artworkMap, null, 2)};

export const PERMANENT_IMPORTED_ARCHIVE_RECORDS: HistoricalCardArchive[] = ${JSON.stringify(records, null, 2)} as HistoricalCardArchive[];

export const PERMANENT_IMPORTED_CARDS: PlayableCardDefinition[] = ${JSON.stringify(playableCards, null, 2)} as PlayableCardDefinition[];
`;

  fs.writeFileSync(OUT_DATA_FILE, tsContent, 'utf8');

  console.log('=== UNPACK & PACK GENERATION COMPLETE ===');
  console.log('Metadata:', metadata);
  console.log(`Files written to public/assets/cards/imported/: ${writtenFiles.size}`);
  console.log(`Total unpacked bytes: ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
  console.log(`Data module written to: ${OUT_DATA_FILE}`);
}

main();
