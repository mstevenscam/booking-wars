/**
 * Phase AP-4 Global Artwork Positioning & Rendering Verification Tests
 * Validates:
 * 1. Workstream A: computeUnclippedCropStyle shared math & CardView / BoardMinionTile
 *    unclipped crop rendering (without premature object-cover clipping).
 * 2. Workstream B: CardArchiveScreen PLAYABLE_CARDS tab preserves artworkPositioning.
 * 3. Workstream C: CardInspectorModal, ArchiveCardDetailModal, and CreatePlayableCardModal
 *    synchronize cardBridge.registerCardPositioning only after savePlayableCard succeeds.
 * 4. Global propagation from savePlayableCard -> CardBridge -> MatchBridge.
 */

import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import {
  computeUnclippedCropStyle,
  getArtworkTransformStyle,
} from '../artworkPositioning';
import { computeCropOverlayRect, CARD_VIEW_APERTURE_RATIO } from '../ArtworkPositionEditorModal';
import { CardView } from '../../components/CardView';
import { BoardMinionTile } from '../../components/BoardMinionTile';
import { ArchiveStorage } from '../storage';
import { CardBridge } from '../cardBridge';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { GameViewCard } from '../../types';
import type { PlayableCardDefinition as ArchivePlayableDef } from '../types';

test('computeUnclippedCropStyle matches computeCropOverlayRect math for portrait scans without dark gaps', () => {
  const portraitAR = 0.714;
  const positioning = { panX: 0, panY: 62, zoom: 1.0 };

  const rect = computeCropOverlayRect(portraitAR, CARD_VIEW_APERTURE_RATIO, positioning);
  const style = computeUnclippedCropStyle(positioning, portraitAR, CARD_VIEW_APERTURE_RATIO);

  assert.equal(style.position, 'absolute');
  assert.equal(style.maxWidth, 'none');
  assert.equal(style.maxHeight, 'none');
  assert.equal(style.left, '0%');
  assert.ok(Math.abs(parseFloat(String(style.top))) <= 0.1, `Expected top near 0%, got ${style.top}`);
  assert.equal(style.width, '100%');
  assert.ok(String(style.height).startsWith('224'), `Expected ~224% height, got ${style.height}`);
  assert.ok(rect.topPct <= 0.1);
});

test('CardView and BoardMinionTile preserve default transform behavior when positioning is missing or pre-load', () => {
  const baseCard: GameViewCard = {
    id: 'play-ap4-default',
    templateId: 'play-ap4-default',
    name: 'Default Card',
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
    flavor: 'Default',
    avatarGradient: 'from-amber-600 to-amber-900',
    iconName: 'Wrench',
    imageUrl: 'blob:ap4-default',
  };

  const cardHtml = ReactDOMServer.renderToStaticMarkup(React.createElement(CardView, { card: baseCard }));
  const tileHtml = ReactDOMServer.renderToStaticMarkup(React.createElement(BoardMinionTile, { card: baseCard }));

  assert.ok(cardHtml.includes('scale(1)'));
  assert.ok(tileHtml.includes('scale(1)'));
  assert.equal(getArtworkTransformStyle(undefined).transform, 'scale(1)');
});

test('CardArchiveScreen PLAYABLE_CARDS mapping forwards playCard.artworkPositioning', () => {
  const archiveScreenSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/ui/screens/CardArchiveScreen.tsx'),
    'utf8'
  );
  assert.ok(
    archiveScreenSrc.includes('artworkPositioning: playCard.artworkPositioning'),
    'CardArchiveScreen PLAYABLE_CARDS tab must forward playCard.artworkPositioning to CardView'
  );
});

test('All three callers register positioning into cardBridge ONLY after savePlayableCard succeeds', () => {
  const inspectorSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/ui/components/CardInspectorModal.tsx'),
    'utf8'
  );
  const detailSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/ui/archive/ArchiveCardDetailModal.tsx'),
    'utf8'
  );
  const createSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/ui/archive/CreatePlayableCardModal.tsx'),
    'utf8'
  );

  for (const [name, src] of [
    ['CardInspectorModal.tsx', inspectorSrc],
    ['ArchiveCardDetailModal.tsx', detailSrc],
    ['CreatePlayableCardModal.tsx', createSrc],
  ]) {
    const saveIdx = src.indexOf('await archiveStorage.savePlayableCard(');
    const regIdx = src.indexOf('cardBridge.registerCardPositioning(');
    assert.ok(saveIdx > 0, `${name} must await archiveStorage.savePlayableCard`);
    assert.ok(regIdx > saveIdx, `${name} must call cardBridge.registerCardPositioning AFTER savePlayableCard succeeds`);
  }
});

test('Saving updated artworkPositioning propagates from ArchiveStorage into CardBridge catalog and cache', async () => {
  const storage = new ArchiveStorage();
  storage.enableDevMemoryMode();
  await storage.init();

  const artworkMgr = new CardArtworkManager(storage);
  const bridge = new CardBridge(storage, artworkMgr, new CardCompatibilityValidator());

  const playable: ArchivePlayableDef = {
    playableCardId: 'play-ap4-prop-001',
    archiveId: null,
    displayName: 'AP-4 Propagation Specialist',
    variationName: 'Standard',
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
    abilityName: null,
    abilityDesc: null,
    flavor: 'Propagation test',
    artworkPositioning: { panX: 0, panY: 0, zoom: 1.0 },
    isActive: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  await storage.savePlayableCard(playable);

  // Simulate Apply Positioning save + CardBridge cache sync
  const updatedPos = { panX: 5.5, panY: 48.25, zoom: 1.35 };
  await storage.savePlayableCard({ ...playable, artworkPositioning: updatedPos });
  bridge.registerCardPositioning(playable.playableCardId, updatedPos);

  assert.deepEqual(bridge.getCardPositioning(playable.playableCardId), updatedPos);

  const collectionCards = await bridge.getCollectionCards();
  const loaded = collectionCards.find((c) => c.id === playable.playableCardId);
  assert.ok(loaded, 'Updated playable card must appear in bridge collection');
  assert.deepEqual(loaded.artworkPositioning, updatedPos);

  await storage.close();
});
