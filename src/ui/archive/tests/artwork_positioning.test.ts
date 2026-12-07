/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Verification Test Suite: Imported Card Artwork Positioning, Pan, Zoom & Crop Controls
 * 
 * Tests:
 * 1. Mathematical coordinate calculation and aspect-ratio aware clamping
 * 2. Empty-space prevention across square, portrait, and landscape aspect ratios
 * 3. Zoom constraints (100% min to 300% max)
 * 4. CSS Transform generation for CardView, BoardMinionTile, and Inspector
 * 5. Persistence round-trip in ArchiveStorage (IndexedDB / memory)
 * 6. CardBridge and MatchBridge preservation of artwork positioning
 * 7. Backward compatibility for legacy cards without positioning metadata
 */

import { describe, test } from 'node:test';
import assert from 'node:assert';
import { 
  calculateAllowedPanBounds, 
  clampArtworkPositioning, 
  getArtworkTransformStyle,
  DEFAULT_ARTWORK_POSITIONING,
  MIN_ARTWORK_ZOOM,
  MAX_ARTWORK_ZOOM,
  DEFAULT_FRAME_ASPECT_RATIO
} from '../artworkPositioning';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { CardArtworkPositioning, PlayableCardDefinition } from '../types';
import { ArchiveStorage } from '../storage';
import { CardBridge } from '../cardBridge';
import { GameViewCard } from '../../types';
import { CardView } from '../../components/CardView';
import { BoardMinionTile } from '../../components/BoardMinionTile';
import { CardInspectorModal } from '../../components/CardInspectorModal';
import { ArtworkPositionEditorModal } from '../ArtworkPositionEditorModal';
import { CreatePlayableCardModal } from '../CreatePlayableCardModal';

describe('Imported Card Artwork Positioning & Clamping Engine', () => {

  describe('1. Mathematical Coordinate System & Bounds Calculation', () => {
    test('calculateAllowedPanBounds for square image (1:1) in default CCG frame (~1.35:1)', () => {
      // Image is taller than frame (1.0 < 1.35)
      // Height coverage at zoom 1.0 is 1.35, width coverage is 1.0
      const bounds = calculateAllowedPanBounds(1.0, 1.35, 1.0);
      assert.strictEqual(bounds.minPanX, 0);
      assert.strictEqual(bounds.maxPanX, 0);
      // Vertical excess allows panning: (1.35 - 1) * 50% = 17.5%
      assert.strictEqual(bounds.maxPanY, 17.5);
      assert.strictEqual(bounds.minPanY, -17.5);
    });

    test('calculateAllowedPanBounds for wide landscape image (16:9 = 1.778) in 4:3 frame (1.333)', () => {
      // Image is wider than frame (1.778 > 1.333)
      // Width coverage at zoom 1.0 is 1.778 / 1.333 = 1.334
      const bounds = calculateAllowedPanBounds(16 / 9, 4 / 3, 1.0);
      // Width excess allows horizontal panning: (1.3333 - 1) * 50% = ~16.67%
      assert.ok(bounds.maxPanX >= 16 && bounds.maxPanX <= 17);
      assert.ok(bounds.minPanX <= -16 && bounds.minPanX >= -17);
      // Height fits exactly at zoom 1.0, so vertical pan is locked at 0
      assert.strictEqual(bounds.minPanY, 0);
      assert.strictEqual(bounds.maxPanY, 0);
    });

    test('calculateAllowedPanBounds expands symmetrically as zoom increases', () => {
      const boundsZoom1 = calculateAllowedPanBounds(1.0, 1.0, 1.0);
      assert.strictEqual(boundsZoom1.maxPanX, 0);
      assert.strictEqual(boundsZoom1.maxPanY, 0);

      const boundsZoom2 = calculateAllowedPanBounds(1.0, 1.0, 2.0);
      // At zoom 2.0: (2 - 1) * 50% = 50%
      assert.strictEqual(boundsZoom2.maxPanX, 50);
      assert.strictEqual(boundsZoom2.minPanX, -50);
      assert.strictEqual(boundsZoom2.maxPanY, 50);
      assert.strictEqual(boundsZoom2.minPanY, -50);
    });
  });

  describe('2. Empty-Space Prevention & Clamping Invariants', () => {
    test('clampArtworkPositioning prevents empty space when user pans beyond limits', () => {
      // Square image in square frame at zoom 1.0 cannot pan
      const clamped = clampArtworkPositioning(
        { panX: 45, panY: -80, zoom: 1.0 },
        1.0,
        1.0
      );
      assert.strictEqual(clamped.panX, 0);
      assert.strictEqual(clamped.panY, 0);
      assert.strictEqual(clamped.zoom, 1.0);
    });

    test('clampArtworkPositioning allows valid pan within permitted bounds', () => {
      // At zoom 2.0 in 1:1 frame, bounds are +/- 50%
      const clamped = clampArtworkPositioning(
        { panX: 25, panY: -30, zoom: 2.0 },
        1.0,
        1.0
      );
      assert.strictEqual(clamped.panX, 25);
      assert.strictEqual(clamped.panY, -30);
      assert.strictEqual(clamped.zoom, 2.0);
    });

    test('clampArtworkPositioning pulls back pan if zoom decreases', () => {
      // If user was at panX = 40 (valid at zoom 2.0), but zoom drops to 1.2:
      // Max allowed pan at zoom 1.2 is (1.2 - 1) * 50% = 10%
      const clamped = clampArtworkPositioning(
        { panX: 40, panY: 0, zoom: 1.2 },
        1.0,
        1.0
      );
      assert.strictEqual(clamped.panX, 10);
      assert.strictEqual(clamped.zoom, 1.2);
    });
  });

  describe('3. Zoom Scale Boundaries', () => {
    test('enforces MIN_ARTWORK_ZOOM = 1.0 (cannot shrink below 100% to create empty borders)', () => {
      const clamped = clampArtworkPositioning(
        { panX: 0, panY: 0, zoom: 0.5 },
        1.35,
        1.35
      );
      assert.strictEqual(clamped.zoom, MIN_ARTWORK_ZOOM);
    });

    test('enforces MAX_ARTWORK_ZOOM = 3.0 (cannot exceed 300% zoom)', () => {
      const clamped = clampArtworkPositioning(
        { panX: 0, panY: 0, zoom: 5.5 },
        1.35,
        1.35
      );
      assert.strictEqual(clamped.zoom, MAX_ARTWORK_ZOOM);
    });
  });

  describe('4. CSS Transform Generation', () => {
    test('getArtworkTransformStyle returns clean CSS transform with positioning', () => {
      const style = getArtworkTransformStyle({ panX: 12.5, panY: -8.2, zoom: 1.45 });
      assert.strictEqual(style.transform, 'translate(12.5%, -8.2%) scale(1.45)');
      assert.strictEqual(style.transformOrigin, 'center center');
    });

    test('getArtworkTransformStyle returns default scale(1) when positioning is null or undefined', () => {
      const styleNull = getArtworkTransformStyle(null);
      assert.strictEqual(styleNull.transform, 'scale(1)');

      const styleUndef = getArtworkTransformStyle(undefined);
      assert.strictEqual(styleUndef.transform, 'scale(1)');
    });
  });

  describe('5. Storage Persistence & Round-Trip', () => {
    test('archiveStorage saves and retrieves PlayableCardDefinition with artworkPositioning', async () => {
      const storage = new ArchiveStorage();
      await storage.init();

      const positioning: CardArtworkPositioning = {
        panX: 18.5,
        panY: -12.0,
        zoom: 1.6,
      };

      const customPlayable: PlayableCardDefinition = {
        playableCardId: 'play-art-test-001',
        archiveId: 'arc-test-art-001',
        displayName: 'Marcus Cable Master',
        variationName: 'Cropped Edition',
        cardType: 'CHARACTER',
        rarity: 'RARE',
        department: 'TECH',
        shiftCost: 4,
        efficiency: 3,
        stamina: 5,
        maxStamina: 5,
        keywords: ['Front Desk Guard'],
        abilityName: 'Audio Patch',
        abilityDesc: 'Restore 3 stamina.',
        flavor: 'Preserved with custom pan and zoom framing.',
        artworkPositioning: positioning,
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await storage.savePlayableCard(customPlayable);
      const retrieved = await storage.getPlayableCard('play-art-test-001');

      assert.ok(retrieved !== null);
      assert.strictEqual(retrieved.displayName, 'Marcus Cable Master');
      assert.deepStrictEqual(retrieved.artworkPositioning, positioning);
    });
  });

  describe('6. CardBridge & GameViewCard Conversion', () => {
    test('convertPlayableToGameViewCard preserves artworkPositioning and registers it in bridge', async () => {
      const storage = new ArchiveStorage();
      await storage.init();
      const bridge = new CardBridge(storage);

      const positioning: CardArtworkPositioning = {
        panX: -14.2,
        panY: 8.5,
        zoom: 1.8,
      };

      const customPlayable: PlayableCardDefinition = {
        playableCardId: 'play-bridge-art-001',
        archiveId: 'arc-bridge-art-001',
        displayName: 'Maya Warden Framed',
        variationName: 'Zoomed Variant',
        cardType: 'CHARACTER',
        rarity: 'SUPERVISOR',
        department: 'ADMIN',
        shiftCost: 5,
        efficiency: 4,
        stamina: 6,
        maxStamina: 6,
        keywords: [],
        abilityName: null,
        abilityDesc: null,
        flavor: 'Framed perfectly in bridge test.',
        artworkPositioning: positioning,
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await storage.savePlayableCard(customPlayable);
      const viewCard = await bridge.convertPlayableToGameViewCard(customPlayable, { loadArtwork: false });

      assert.ok(viewCard.artworkPositioning !== undefined);
      assert.deepStrictEqual(viewCard.artworkPositioning, positioning);

      // Verify registered in bridge map for in-match lookup
      const registered = bridge.getCardPositioning('play-bridge-art-001');
      assert.deepStrictEqual(registered, positioning);
    });
  });

  describe('7. Backward Compatibility for Legacy Cards', () => {
    test('legacy card without artworkPositioning resolves to safe defaults without errors', async () => {
      const storage = new ArchiveStorage();
      await storage.init();
      const bridge = new CardBridge(storage);

      const legacyPlayable: PlayableCardDefinition = {
        playableCardId: 'play-legacy-001',
        archiveId: 'arc-legacy-001',
        displayName: 'Old Scan Card',
        variationName: 'Original 2021',
        cardType: 'CHARACTER',
        rarity: 'COMMON',
        department: 'FACILITIES',
        shiftCost: 2,
        efficiency: 2,
        stamina: 3,
        maxStamina: 3,
        keywords: [],
        abilityName: null,
        abilityDesc: null,
        flavor: 'Created before positioning metadata existed.',
        // artworkPositioning is omitted / undefined
        isActive: true,
        createdAt: '2021-01-01T00:00:00.000Z',
        updatedAt: '2021-01-01T00:00:00.000Z',
      };

      await storage.savePlayableCard(legacyPlayable);
      const viewCard = await bridge.convertPlayableToGameViewCard(legacyPlayable, { loadArtwork: false });

      assert.strictEqual(viewCard.artworkPositioning, undefined);
      const style = getArtworkTransformStyle(viewCard.artworkPositioning);
      assert.strictEqual(style.transform, 'scale(1)');
    });
  });

  describe('8. Component Rendering & UI Controls Verification', () => {
    const customCard: GameViewCard = {
      id: 'custom-card-view-test',
      templateId: 'custom-card-view-test',
      name: 'Custom Framed Specialist',
      cardType: 'CHARACTER',
      rarity: 'RARE',
      department: 'TECH',
      shiftCost: 4,
      efficiency: 4,
      stamina: 5,
      maxStamina: 5,
      keywords: ['Front Desk Guard'],
      flavor: 'Framed card verification.',
      avatarGradient: 'from-amber-600 to-amber-900',
      iconName: 'Wrench',
      imageUrl: 'blob:http://localhost:3000/imported-scan-positioning-test',
      artworkPositioning: {
        panX: 15.0,
        panY: -10.0,
        zoom: 1.5,
      },
    };

    test('CardView renders with custom transform style applied to artwork aperture', () => {
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card: customCard })
      );

      assert.ok(markup.includes('ccg-artwork-window'));
      assert.ok(markup.includes('translate(15%, -10%) scale(1.5)'));
    });

    test('BoardMinionTile renders with custom transform style on tactical battlefield minion', () => {
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BoardMinionTile, { card: customCard })
      );

      assert.ok(markup.includes('translate(15%, -10%) scale(1.5)'));
      assert.ok(markup.includes('blob:http://localhost:3000/imported-scan-positioning-test'));
    });

    test('ArtworkPositionEditorModal renders large preview, zoom slider, center, and reset controls', () => {
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(ArtworkPositionEditorModal, {
          isOpen: true,
          imageUrl: 'blob:http://localhost:3000/imported-scan-positioning-test',
          cardName: 'Custom Framed Specialist',
          initialPositioning: { panX: 10, panY: -5, zoom: 1.4 },
          onApply: () => {},
          onClose: () => {},
        })
      );

      assert.ok(markup.includes('Artwork Composition Editor'));
      assert.ok(markup.includes('Position &amp; Crop: Custom Framed Specialist') || markup.includes('Position & Crop'));
      assert.ok(markup.includes('140%')); // 1.4 zoom formatted as 140%
      assert.ok(markup.includes('Centre Image'));
      assert.ok(markup.includes('Reset Default'));
      assert.ok(markup.includes('Apply Positioning'));
      assert.ok(markup.includes('Cancel'));
      assert.ok(markup.includes('type="range"'));
    });

    test('CardInspectorModal renders Adjust Framing button for imported cards with artwork', () => {
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardInspectorModal, {
          card: customCard,
          onClose: () => {},
        })
      );

      assert.ok(markup.includes('Adjust Framing'));
      assert.ok(markup.includes('translate(15%, -10%) scale(1.5)'));
    });
  });

});
