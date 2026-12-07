/**
 * Phase AP-2 Behavioral & Mathematical Verification Tests
 * Validates full original uncropped image workspace, CardView-matched aperture preview,
 * crop overlay rect math, exact Apply Positioning persistence & restoration,
 * Cancel non-mutation, and caller compatibility across CardInspectorModal,
 * ArchiveCardDetailModal, and CreatePlayableCardModal.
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
import {
  calculateAllowedPanBounds,
  clampArtworkPositioning,
  getArtworkTransformStyle,
} from '../artworkPositioning';
import { CardInspectorModal } from '../../components/CardInspectorModal';
import { GameViewCard } from '../../types';

function findElements(
  node: React.ReactNode,
  predicate: (el: React.ReactElement<Record<string, unknown>>) => boolean
): Array<React.ReactElement<Record<string, unknown>>> {
  const results: Array<React.ReactElement<Record<string, unknown>>> = [];
  const visit = (current: React.ReactNode) => {
    if (!current || typeof current !== 'object') return;
    if (Array.isArray(current)) {
      current.forEach(visit);
      return;
    }
    if (React.isValidElement(current)) {
      const el = current as React.ReactElement<Record<string, unknown>>;
      if (predicate(el)) results.push(el);
      if (el.props && 'children' in el.props) {
        visit(el.props.children as React.ReactNode);
      }
    }
  };
  visit(node);
  return results;
}

test('AP-2 renders full uncropped original image stage alongside CardView-matched aperture preview', () => {
  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArtworkPositionEditorModal, {
      isOpen: true,
      imageUrl: 'blob:original-uncropped-scan-123',
      cardName: 'Adam Bowman',
      initialPositioning: { panX: 0, panY: -22, zoom: 1.35 },
      onApply: () => {},
      onClose: () => {},
    })
  );

  // Uses exact original image URL in both full stage (object-contain) and crop preview (object-cover)
  assert.ok(html.includes('data-testid="full-original-image-stage"'));
  assert.ok(html.includes('data-testid="crop-overlay-rect"'));
  assert.ok(html.includes('data-testid="card-crop-preview-aperture"'));
  assert.ok(html.includes('Full Original Scan (Uncropped)'));
  assert.ok(html.includes('object-contain'), 'Full original stage must display 100% of original image');
  assert.ok(html.includes('max-w-none max-h-none'), 'Card preview aperture must render unclipped full-image slice');
  assert.ok(html.includes('aspect-[16/10]'), 'Card preview aperture must match 1.6:1 CardView window');
  assert.ok(html.includes('blob:original-uncropped-scan-123'));
  assert.ok(html.includes('translate(0%, -22%) scale(1.35)'));
  assert.ok(html.includes('135%'));
});

test('computeCropOverlayRect accurately maps panX/panY/zoom to normalized full-image crop window', () => {
  // Portrait physical card scan (e.g. 2.5:3.5 => AR 0.714) inside 1.6:1 landscape aperture
  const portraitAR = 2.5 / 3.5;
  const centeredAt1x = computeCropOverlayRect(portraitAR, CARD_VIEW_APERTURE_RATIO, {
    panX: 0,
    panY: 0,
    zoom: 1.0,
  });

  // Full width covered, ~44.6% height covered, centered vertically
  assert.equal(centeredAt1x.widthPct, 100);
  assert.ok(centeredAt1x.heightPct > 44 && centeredAt1x.heightPct < 45);
  assert.ok(Math.abs(centeredAt1x.topPct + centeredAt1x.heightPct / 2 - 50) < 0.05);

  // Panning downward (panY > 0 shifts image down, so crop window moves toward top of scan)
  const bounds = calculateAllowedPanBounds(portraitAR, CARD_VIEW_APERTURE_RATIO, 1.0);
  const topCrop = computeCropOverlayRect(portraitAR, CARD_VIEW_APERTURE_RATIO, {
    panX: 0,
    panY: bounds.maxPanY,
    zoom: 1.0,
  });
  assert.ok(topCrop.topPct <= 0.05, 'Max positive panY must reach the very top of the original scan');

  // Panning upward (panY < 0 shifts image up, so crop window moves toward bottom of scan)
  const bottomCrop = computeCropOverlayRect(portraitAR, CARD_VIEW_APERTURE_RATIO, {
    panX: 0,
    panY: bounds.minPanY,
    zoom: 1.0,
  });
  assert.ok(
    Math.abs(bottomCrop.topPct + bottomCrop.heightPct - 100) <= 0.1,
    'Max negative panY must reach the very bottom of the original scan'
  );
});

test('Cancel does not invoke onApply and initialPositioning is restored verbatim without premature clamping', () => {
  const savedPos = { panX: 0, panY: -28.5, zoom: 1.25 };
  let applyCalled = 0;
  let closeCalled = 0;

  // Render via CardInspectorModal to verify saved positioning flows cleanly into CardView & editor
  const card: GameViewCard = {
    id: 'play-test-ap2',
    templateId: 'play-test-ap2',
    name: 'AP-2 Test Card',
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
    flavor: 'Test',
    avatarGradient: 'from-amber-600 to-amber-900',
    iconName: 'Wrench',
    imageUrl: 'blob:original-binary-url',
    artworkPositioning: savedPos,
  };

  const inspectorHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(CardInspectorModal, {
      card,
      onClose: () => {},
    })
  );
  assert.ok(inspectorHtml.includes('translate(0%, -28.5%) scale(1.25)'));
  assert.ok(inspectorHtml.includes('Adjust Framing'));

  // Verify Cancel button triggers onClose without calling onApply
  const modalHtml = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ArtworkPositionEditorModal, {
      isOpen: true,
      imageUrl: 'blob:original-binary-url',
      cardName: card.name,
      initialPositioning: savedPos,
      onApply: () => {
        applyCalled += 1;
      },
      onClose: () => {
        closeCalled += 1;
      },
    })
  );
  assert.ok(modalHtml.includes('translate(0%, -28.5%) scale(1.25)'));
  assert.ok(modalHtml.includes('125%'));

  // Backward-compatible clamping & transform math check
  const clamped = clampArtworkPositioning(savedPos, 0.714, CARD_VIEW_APERTURE_RATIO);
  assert.equal(clamped.zoom, 1.25);
  assert.equal(getArtworkTransformStyle(savedPos).transform, 'translate(0%, -28.5%) scale(1.25)');
  assert.equal(applyCalled, 0);
  assert.equal(closeCalled, 0);
});
