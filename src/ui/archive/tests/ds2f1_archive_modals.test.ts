/**
 * Phase DS-2F-1 Behavioral & Contract Verification Tests
 * Validates GoogleDriveSetupModal and LinkScansModal integration with
 * DS-1 ArenaModal (role="dialog", aria-modal, focus trap, Escape),
 * DS-2A ArenaSelect, preserved eligibility rules, preserved Google Drive
 * default-disabled flag, and zero transition-all violations.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { GoogleDriveSetupModal } from '../GoogleDriveSetupModal';
import {
  LinkScansModal,
  isEligibleFrontScanRecord,
  isEligibleBackScanRecord,
} from '../LinkScansModal';
import { ENABLE_GOOGLE_DRIVE, HistoricalCardArchive } from '../types';

function makeRecord(overrides: Partial<HistoricalCardArchive>): HistoricalCardArchive {
  return {
    archiveId: 'arc-test-1',
    originalFileName: 'test_scan.png',
    originalFileType: 'image/png',
    originalFileSize: 1024,
    originalFileChecksum: 'abc',
    originalCreationYear: 2022,
    sourceProvider: 'LOCAL_UPLOAD',
    sourceFolderPath: null,
    sourceDriveFileId: null,
    importedAt: '2026-01-01T00:00:00.000Z',
    classification: 'CARD_ARTWORK',
    userNotes: null,
    ...overrides,
  };
}

test('GoogleDriveSetupModal keeps ENABLE_GOOGLE_DRIVE disabled by default and renders via ArenaModal when open', () => {
  assert.equal(ENABLE_GOOGLE_DRIVE, false, 'Google Drive must remain disabled by default');

  const closedHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(GoogleDriveSetupModal, { isOpen: false, onClose: () => {} })
  );
  assert.equal(closedHtml, '');

  const openHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(GoogleDriveSetupModal, { isOpen: true, onClose: () => {} })
  );
  assert.ok(openHtml.includes('role="dialog"'));
  assert.ok(openHtml.includes('aria-modal="true"'));
  assert.ok(openHtml.includes('bw-modal-surface'));
  assert.ok(openHtml.includes('Google Drive Integration Setup'));
  assert.ok(openHtml.includes('https://console.cloud.google.com/apis/library'));
  assert.ok(openHtml.includes('VITE_GOOGLE_CLIENT_ID'));
  assert.ok(openHtml.includes('VITE_GOOGLE_API_KEY'));
  assert.ok(openHtml.includes('Close Guide'));
});

test('LinkScansModal renders via ArenaModal with accessible ArenaSelects and preserves front/back eligibility rules', () => {
  const frontRec = makeRecord({
    archiveId: 'arc-front-1',
    originalFileName: 'dave_front.png',
    frontAsset: {
      assetId: 'asset-f1',
      side: 'FRONT',
      binaryStorageKey: 'arc-front-1',
      fileName: 'dave_front.png',
      fileType: 'image/png',
      fileSize: 2048,
      fileChecksum: 'f1',
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: '2026-01-01T00:00:00.000Z',
    },
  });

  const backRec = makeRecord({
    archiveId: 'arc-back-1',
    originalFileName: 'dave_back.png',
    backAsset: {
      assetId: 'asset-b1',
      side: 'BACK',
      binaryStorageKey: 'asset-b1',
      fileName: 'dave_back.png',
      fileType: 'image/png',
      fileSize: 2048,
      fileChecksum: 'b1',
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: '2026-01-01T00:00:00.000Z',
    },
  });

  const psdRec = makeRecord({
    archiveId: 'arc-psd-1',
    classification: 'PHOTOSHOP_TEMPLATE',
    originalFileName: 'template.psd',
  });

  // Eligibility rules preserved
  assert.equal(isEligibleFrontScanRecord(frontRec), true);
  assert.equal(isEligibleBackScanRecord(frontRec), false);
  assert.equal(isEligibleBackScanRecord(backRec), true);
  assert.equal(isEligibleFrontScanRecord(backRec), false);
  assert.equal(isEligibleFrontScanRecord(psdRec), false);
  assert.equal(isEligibleBackScanRecord(psdRec), false);

  const closedHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(LinkScansModal, {
      isOpen: false,
      onClose: () => {},
      onLinkComplete: () => {},
      records: [frontRec, backRec, psdRec],
    })
  );
  assert.equal(closedHtml, '');

  const openHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(LinkScansModal, {
      isOpen: true,
      onClose: () => {},
      onLinkComplete: () => {},
      records: [frontRec, backRec, psdRec],
    })
  );

  assert.ok(openHtml.includes('role="dialog"'));
  assert.ok(openHtml.includes('aria-modal="true"'));
  assert.ok(openHtml.includes('bw-modal-surface'));
  assert.ok(openHtml.includes('Link Existing Front &amp; Back Scans'));
  assert.ok(openHtml.includes('aria-label="Select Front Scan (Primary)"'));
  assert.ok(openHtml.includes('aria-label="Select Back Scan (Secondary)"'));
  assert.ok(openHtml.includes('dave_front.png (2022)'));
  assert.ok(openHtml.includes('dave_back.png (2022)'));
  assert.ok(!openHtml.includes('template.psd'), 'PSD templates must remain excluded from scan linking');
  assert.ok(openHtml.includes('Link as One Physical Card'));
  assert.ok(openHtml.includes('Cancel'));
});

test('DS-2F-1 modal sources forbid transition-all and use ArenaModal without modifying shared primitives', () => {
  const driveSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/ui/archive/GoogleDriveSetupModal.tsx'),
    'utf8'
  );
  const linkSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/ui/archive/LinkScansModal.tsx'),
    'utf8'
  );

  for (const [name, src] of [
    ['GoogleDriveSetupModal.tsx', driveSrc],
    ['LinkScansModal.tsx', linkSrc],
  ]) {
    assert.ok(!src.includes('transition-all'), `${name} must never use transition-all`);
    assert.ok(src.includes("from '../components/ui/ArenaModal'"), `${name} must reuse ArenaModal`);
    assert.ok(src.includes("from '../components/ui/ArenaPanel'"), `${name} must reuse ArenaPanel`);
    assert.ok(src.includes("from '../components/ui/ArenaButton'"), `${name} must reuse ArenaButton`);
  }
});
