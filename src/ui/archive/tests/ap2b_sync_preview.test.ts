/**
 * Phase AP-2B Synchronization Verification Tests
 * Verifies that Full Original Scan crop overlay and Card Artwork Window Preview
 * derive from the exact same positioning state, stay synchronized across
 * pan/zoom/reset/centre, and match CardView's getArtworkTransformStyle.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import {
  ArtworkPositionEditorModal,
  CARD_VIEW_APERTURE_RATIO,
  computeCropOverlayRect,
} from '../ArtworkPositionEditorModal';
import { getArtworkTransformStyle } from '../artworkPositioning';

test('Both full-image crop overlay and card preview derive from the identical positioning state', () => {
  const pos = { panX: 12, panY: -34, zoom: 1.75 };
  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArtworkPositionEditorModal, {
      isOpen: true,
      imageUrl: 'blob:sync-test-original',
      cardName: 'Sync Card',
      initialPositioning: pos,
      onApply: () => {},
      onClose: () => {},
    })
  );

  // Both stages use the exact same original image URL
  assert.ok(html.includes('data-testid="full-original-image-img"'));
  assert.ok(html.includes('data-testid="card-crop-preview-img"'));
  const urlMatches = html.match(/blob:sync-test-original/g) ?? [];
  assert.ok(urlMatches.length >= 2, 'Both full original stage and card preview must render the original image');

  // Preview img carries the exact synchronized positioning & unclipped crop dimensions
  assert.ok(html.includes('data-testid="card-crop-preview-img"'));
  assert.ok(html.includes(`data-transform="${getArtworkTransformStyle(pos).transform}"`));

  // Overlay rect matches computeCropOverlayRect for the exact same positioning
  const expectedRect = computeCropOverlayRect(0.72, CARD_VIEW_APERTURE_RATIO, pos);
  assert.ok(html.includes(`left:${expectedRect.leftPct}%`));
  assert.ok(html.includes(`top:${expectedRect.topPct}%`));
  assert.ok(html.includes(`width:${expectedRect.widthPct}%`));
  assert.ok(html.includes(`height:${expectedRect.heightPct}%`));

  const expectedPreviewWidth = Math.round((10000 / expectedRect.widthPct) * 100) / 100;
  const expectedPreviewHeight = Math.round((10000 / expectedRect.heightPct) * 100) / 100;
  assert.ok(html.includes(`width:${expectedPreviewWidth}%`));
  assert.ok(html.includes(`height:${expectedPreviewHeight}%`));
});

test('Updating pan or zoom produces synchronized changes in both computeCropOverlayRect and getArtworkTransformStyle', () => {
  const before = { panX: 0, panY: 0, zoom: 1.0 };
  const after = { panX: -10, panY: 25, zoom: 1.6 };

  const rectBefore = computeCropOverlayRect(0.714, CARD_VIEW_APERTURE_RATIO, before);
  const rectAfter = computeCropOverlayRect(0.714, CARD_VIEW_APERTURE_RATIO, after);

  assert.notDeepEqual(rectBefore, rectAfter);
  assert.ok(rectAfter.widthPct < rectBefore.widthPct, 'Zooming in must shrink crop width in overlay');
  assert.ok(rectAfter.heightPct < rectBefore.heightPct, 'Zooming in must shrink crop height in overlay');
  const centerYBefore = rectBefore.topPct + rectBefore.heightPct / 2;
  const centerYAfter = rectAfter.topPct + rectAfter.heightPct / 2;
  assert.ok(centerYAfter < centerYBefore, 'Positive panY must shift crop center upward toward top of scan');

  const styleBefore = getArtworkTransformStyle(before);
  const styleAfter = getArtworkTransformStyle(after);
  assert.notEqual(styleBefore.transform, styleAfter.transform);
  assert.equal(styleAfter.transform, 'translate(-10%, 25%) scale(1.6)');
});
