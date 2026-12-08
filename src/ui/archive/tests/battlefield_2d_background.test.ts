/**
 * BOOKING WARS: 2D BATTLEFIELD BACKGROUND REDESIGN — STAGES 2 & 3
 *
 * Focused regression suite verifying:
 * 1. Theme-keyed registry & GitHub Pages subpath URL resolution across all 3 arenas.
 * 2. Disk integrity of all 3 2D backdrop WebP assets (1920x1080, <= 350 KB, valid RIFF/WEBP).
 * 3. All 3 themes in 2D mode mount pointer-events-none backdrop & matte surface while
 *    preserving click-to-deselect hooks and suppressing clashing tavern runner / sticky notes.
 * 4. Undefined theme preserves legacy CSS fallback; 3D mode omits 2D illustrated backdrops.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { getBattlefield2DBackground } from '../../components/battlefields/battlefieldBackgroundRegistry';
import { BattlefieldScreen } from '../../screens/BattlefieldScreen';
import { defaultMockController } from '../../mock_controller';
import { BattlefieldTheme } from '../../types';

function readWebPDimensions(buf: Buffer): { width: number; height: number } {
  const riff = buf.slice(0, 4).toString('ascii');
  const webp = buf.slice(8, 12).toString('ascii');
  assert.equal(riff, 'RIFF');
  assert.equal(webp, 'WEBP');

  const chunk = buf.slice(12, 16).toString('ascii');
  if (chunk === 'VP8 ') {
    return {
      width: buf.readUInt16LE(26) & 0x3fff,
      height: buf.readUInt16LE(28) & 0x3fff,
    };
  }
  if (chunk === 'VP8X') {
    return {
      width: 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16)),
      height: 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16)),
    };
  }
  if (chunk === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return {
      width: (bits & 0x3fff) + 1,
      height: ((bits >> 14) & 0x3fff) + 1,
    };
  }
  throw new Error(`Unsupported WebP chunk header: ${chunk}`);
}

const EXPECTED_THEMES: Array<{
  theme: BattlefieldTheme;
  assetFile: string;
  scrimClass: string;
  matClass: string;
}> = [
  {
    theme: 'RENTAL_CENTRE',
    assetFile: 'rental-centre-2d.webp',
    scrimClass: 'battlefield-2d-scrim-rental',
    matClass: 'battlefield-mat-rental-matte',
  },
  {
    theme: 'FILM_STUDIO',
    assetFile: 'film-studio-2d.webp',
    scrimClass: 'battlefield-2d-scrim-studio',
    matClass: 'battlefield-mat-studio-matte',
  },
  {
    theme: 'CHRISTMAS_FANTASY',
    assetFile: 'christmas-campus-2d.webp',
    scrimClass: 'battlefield-2d-scrim-holiday',
    matClass: 'battlefield-mat-holiday-matte',
  },
];

describe('Stages 2 & 3 — 2D Battlefield Background Registry & Integration (All 3 Arenas)', () => {
  test('1. Registry resolves all 3 themes cleanly at root and GitHub Pages subpath', () => {
    for (const item of EXPECTED_THEMES) {
      const expectedPath = `/assets/board/${item.assetFile}`;
      const resolvedDefault = getBattlefield2DBackground(item.theme);
      assert.ok(resolvedDefault, `Expected config for ${item.theme}`);
      assert.equal(resolvedDefault.theme, item.theme);
      assert.equal(resolvedDefault.imagePath, expectedPath);
      assert.equal(resolvedDefault.resolvedImageUrl, expectedPath);
      assert.equal(resolvedDefault.scrimClass, item.scrimClass);
      assert.equal(resolvedDefault.matTreatmentClass, item.matClass);

      const resolvedSubpath = getBattlefield2DBackground(item.theme, '/booking-wars-playable/');
      assert.ok(resolvedSubpath);
      assert.equal(resolvedSubpath.resolvedImageUrl, `/booking-wars-playable${expectedPath}`);
    }

    assert.equal(getBattlefield2DBackground(undefined), null);
  });

  test('2. All three public/assets/board/*.webp files exist as 1920x1080 WebP <= 350 KB', () => {
    for (const item of EXPECTED_THEMES) {
      const assetPath = path.resolve(process.cwd(), 'public', 'assets', 'board', item.assetFile);
      assert.equal(fs.existsSync(assetPath), true, `Missing asset: ${assetPath}`);

      const buf = fs.readFileSync(assetPath);
      assert.ok(
        buf.length > 0 && buf.length <= 350 * 1024,
        `Unexpected file size for ${item.assetFile}: ${buf.length} bytes`
      );

      const dims = readWebPDimensions(buf);
      assert.equal(dims.width, 1920, `Width mismatch for ${item.assetFile}`);
      assert.equal(dims.height, 1080, `Height mismatch for ${item.assetFile}`);
    }
  });

  test('3. 2D mode mounts illustrated backdrop and matte mat for all 3 themes while preserving hooks', () => {
    const baseState = defaultMockController.getState();

    for (const item of EXPECTED_THEMES) {
      const html = renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: { ...baseState, battlefieldTheme: item.theme },
          initialViewMode: '2D',
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
        })
      );

      assert.ok(html.includes(`data-battlefield-theme="${item.theme}"`));
      assert.ok(html.includes('data-battlefield-bg-mode="illustrated-2d"'));
      assert.ok(html.includes('data-testid="battlefield-2d-backdrop"'));
      assert.ok(html.includes(`/assets/board/${item.assetFile}`));
      assert.ok(html.includes(item.scrimClass));
      assert.ok(html.includes(item.matClass));

      // Preserved click-to-deselect, board geometry & existing regression hooks
      assert.ok(html.includes('booking-centre-room'));
      assert.ok(html.includes('board-spotlight'));
      assert.ok(html.includes('hearthstone-board-chassis'));
      assert.ok(html.includes('hearthstone-play-mat'));
      assert.ok(html.includes('pointer-events-none'));

      // Suppresses clashing legacy royal-blue runner and sticky notes
      assert.equal(html.includes('table-blue-runner'), false);
      assert.equal(html.includes('AUDIT MEMO'), false);
    }
  });

  test('4. Undefined theme preserves legacy CSS fallback, and 3D mode omits 2D backdrop across all themes', () => {
    const baseState = defaultMockController.getState();

    const htmlLegacy = renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state: { ...baseState, battlefieldTheme: undefined },
        initialViewMode: '2D',
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
      })
    );
    assert.ok(htmlLegacy.includes('data-battlefield-bg-mode="legacy-css"'));
    assert.equal(htmlLegacy.includes('data-testid="battlefield-2d-backdrop"'), false);
    assert.ok(htmlLegacy.includes('table-blue-runner'));
    assert.ok(htmlLegacy.includes('AUDIT MEMO'));

    for (const item of EXPECTED_THEMES) {
      const html3D = renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: { ...baseState, battlefieldTheme: item.theme },
          initialViewMode: '3D',
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
        })
      );

      assert.equal(html3D.includes('data-testid="battlefield-2d-backdrop"'), false);
      assert.equal(html3D.includes(item.matClass), false);
    }
  });
});
