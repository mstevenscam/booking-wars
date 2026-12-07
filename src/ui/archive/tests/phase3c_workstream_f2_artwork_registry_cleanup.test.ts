/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 3C — Workstream F2: Legacy Artwork Registry Cleanup & Test Reconciliation Suite
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import 'fake-indexeddb/auto';

import {
  CardArtworkMetadata,
  OFFICIAL_CARD_ARTWORK,
  resolveCardArtwork,
} from '../cardArtworkRegistry';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import { convertEngineToVisualState, createStandardComplianceRoster } from '../matchBridge';
import { createInitialGameState } from '../../../engine/state';
import { CardView } from '../../components/CardView';
import { BoardMinionTile } from '../../components/BoardMinionTile';
import { PlayableCardDefinition } from '../types';

const RETIRED_LEGACY_IDS = [
  'dave_maestro',
  'bw-c-001',
  'maya_warden',
  'bw-c-009',
  'marcus_audio',
  'bw-c-004',
  'sarah_cable',
  'bw-c-002',
  'broadcast_camera',
  'broadcast_4k_rig',
  'bw-c-003',
  'freelance_grip',
  'bw-c-008',
  'audit_intern',
  'bw-c-010',
  'prof_hendershot',
  'bw-c-011',
  'senior_archivist',
  'bw-c-012',
  'asset_tag_drone',
  'asset_drone',
  'bw-c-013',
  'assistant_booking_coord',
  'bw-c-019',
  'gaffer_tape',
  'industrial_gaffer_tape',
  'bw-c-006',
  'admin_walkie_talkie',
  'walkie_talkie',
  'bw-c-016',
  'shotgun_boom_rig',
  'bw-c-020',
  'lost_key_fob',
  'bw-c-021',
  'bulb_catastrophe',
  'projector_bulb_catastrophe',
  'bw-c-005',
  'coffee_spill',
  'dark_roast_soundcraft',
  'bw-c-014',
  'double_booked_studio',
  'double_booked_4b',
  'bw-c-017',
  'overdue_red_notice',
  'bw-c-018',
  'red_bull_stash',
  'emergency_coffee_stash',
  'bw-c-022',
  'emergency_override',
  'bw-c-007',
  'c_stand_forest',
  'century_stands',
  'forest_of_century_stands',
  'bw-c-015',
];

const RETIRED_LEGACY_JPGS = [
  'broadcast_4k_rig.jpg',
  'century_stands.jpg',
  'dark_roast_soundcraft.jpg',
  'dave_maestro.jpg',
  'emergency_override.jpg',
  'industrial_gaffer_tape.jpg',
  'marcus_audio.jpg',
  'maya_warden.jpg',
  'overdue_red_notice.jpg',
  'projector_bulb_catastrophe.jpg',
  'sarah_cable.jpg',
  'walkie_talkie.jpg',
];

describe('Phase 3C Workstream F2 — Legacy Artwork Registry Cleanup', () => {
  test('1. OFFICIAL_CARD_ARTWORK contains zero retired legacy entries and preserves CardArtworkMetadata type contract', () => {
    for (const key of Object.keys(OFFICIAL_CARD_ARTWORK)) {
      assert.ok(key.startsWith('bw-s1-'), `Only Official Set 1 keys permitted (found '${key}')`);
    }

    for (const retiredId of RETIRED_LEGACY_IDS) {
      assert.strictEqual(
        resolveCardArtwork(retiredId),
        null,
        `Retired legacy ID '${retiredId}' must resolve to null`
      );
    }

    const metaCheck: CardArtworkMetadata = {
      cardId: 'bw-s1-001',
      imagePath: '/assets/cards/official-set-1/bw-s1-001.jpg',
      subjectDescription: 'Sample metadata check',
      frameCategory: 'WORK_STUDY',
    };
    assert.strictEqual(metaCheck.cardId, 'bw-s1-001');
  });

  test('2. Registered Official Set 1 cards resolve to their paths and unregistered cards fall back to null', () => {
    assert.strictEqual(OFFICIAL_SET_1_CARDS.length, 26);

    for (const card of OFFICIAL_SET_1_CARDS) {
      const resolved = resolveCardArtwork(card.playableCardId);
      if (OFFICIAL_CARD_ARTWORK[card.playableCardId]) {
        assert.strictEqual(resolved, OFFICIAL_CARD_ARTWORK[card.playableCardId]);
      } else {
        assert.strictEqual(
          resolved,
          null,
          `Unregistered Official Set 1 card '${card.playableCardId}' must return null`
        );
      }
    }

    assert.strictEqual(resolveCardArtwork('bw-s1-001'), '/assets/cards/official-set-1/bw-s1-001.jpg');
    assert.strictEqual(resolveCardArtwork('  BW-S1-001  '), '/assets/cards/official-set-1/bw-s1-001.jpg');
    assert.strictEqual(resolveCardArtwork('bw-s1-006'), '/assets/cards/official-set-1/bw-s1-006.jpg');
    assert.strictEqual(resolveCardArtwork('unregistered-card-id'), null);
  });

  test('3. resolveCardArtwork prioritizes imported existingImageUrl (blob/data URLs) over registry and skips whitespace-only URLs', () => {
    const blobUrl = 'blob:http://localhost:3000/imported-card-art-001';
    const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    assert.strictEqual(resolveCardArtwork('play-imported-001', blobUrl), blobUrl);
    assert.strictEqual(resolveCardArtwork('bw-s1-001', dataUrl), dataUrl);
    assert.strictEqual(resolveCardArtwork('bw-s1-001', blobUrl), blobUrl);
    assert.strictEqual(resolveCardArtwork('unregistered-card-id', '   '), null);
    assert.strictEqual(resolveCardArtwork('bw-s1-001', '   '), '/assets/cards/official-set-1/bw-s1-001.jpg');
  });

  test('4. CardBridge, CardView, BoardMinionTile, and MatchBridge preserve imported blobs and Official Set 1 fallbacks', async () => {
    const storage = new ArchiveStorage();
    await storage.init();
    await storage.clearAll();
    const artwork = new CardArtworkManager(storage);
    const validator = new CardCompatibilityValidator(storage);
    const bridge = new CardBridge(storage, artwork, validator);

    try {
      const builtIn = bridge.getBuiltInCards();
      assert.strictEqual(builtIn.length, 26);
      for (const official of builtIn) {
        assert.ok(OFFICIAL_CARD_ARTWORK[official.id], `Expected registered art for ${official.id}`);
        assert.strictEqual(resolveCardArtwork(official.id, official.imageUrl), OFFICIAL_CARD_ARTWORK[official.id]);
      }

      // Render a card without explicit or registered artwork -> SVG procedural fallback
      const fallbackCard = { ...builtIn[0], id: 'unregistered-fallback-test', imageUrl: undefined };
      const officialHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(CardView, { card: fallbackCard })
      );
      assert.ok(officialHtml.includes('<svg'));
      assert.strictEqual(officialHtml.includes('/assets/cards/art/'), false);

      // Save real binary + imported PlayableCardDefinition -> acquires IndexedDB blob URL
      const blob = new Blob(['png-bytes'], { type: 'image/png' });
      const archiveId = 'arc-f2-imported-001';
      await storage.saveArchiveRecord(
        {
          archiveId,
          classification: 'CARD_ARTWORK',
          originalCreationYear: 2024,
          userNotes: null,
          originalFileName: 'f2_imported.png',
          originalFileType: 'image/png',
          originalFileSize: blob.size,
          originalFileChecksum: 'hash_f2_001',
          sourceProvider: 'LOCAL_UPLOAD',
          sourceFolderPath: null,
          sourceDriveFileId: null,
          importedAt: new Date().toISOString(),
        },
        blob,
        null
      );

      const importedPlayable: PlayableCardDefinition = {
        playableCardId: 'play-f2-imported-001',
        archiveId,
        source: 'IMPORTED',
        displayName: 'Imported Studio Specialist',
        variationName: 'Original Scan',
        cardType: 'CHARACTER',
        rarity: 'SUPERVISOR',
        department: 'TECH',
        shiftCost: 4,
        attack: 3,
        health: 5,
        maxHealth: 5,
        efficiency: 3,
        stamina: 5,
        maxStamina: 5,
        keywords: ['Front Desk Guard'],
        abilityId: null,
        abilityName: null,
        abilityDesc: 'Test imported card.',
        flavor: 'Imported artwork preserved.',
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await storage.savePlayableCard(importedPlayable);
      await bridge.getImportedCards({ loadArtwork: true });

      const viewCard = await bridge.convertPlayableToGameViewCard(importedPlayable, { loadArtwork: true });
      assert.ok(viewCard.imageUrl && viewCard.imageUrl.startsWith('blob:'));

      const cardMarkup = ReactDOMServer.renderToStaticMarkup(React.createElement(CardView, { card: viewCard }));
      const tileMarkup = ReactDOMServer.renderToStaticMarkup(React.createElement(BoardMinionTile, { card: viewCard }));
      assert.ok(cardMarkup.includes(viewCard.imageUrl));
      assert.ok(tileMarkup.includes(viewCard.imageUrl));

      // Verify matchBridge dynamic Supervisor portrait uses Official Set 1 artwork vs imported blob URL
      const p1Deck = createStandardComplianceRoster(bridge);
      const impSupDef = bridge.convertPlayableToEngineCardDefinition(importedPlayable);
      const p2Deck = [impSupDef, ...createStandardComplianceRoster(bridge).slice(1)];
      const engineState = createInitialGameState({ p1Deck, p2Deck });
      const visualState = convertEngineToVisualState(engineState, artwork, bridge);
      assert.strictEqual(visualState.player.portraitUrl, '/assets/cards/official-set-1/bw-s1-002.jpg');
      assert.strictEqual(visualState.opponent.portraitUrl, viewCard.imageUrl);
    } finally {
      artwork.revokeAll();
    }
  });

  test('5. All 12 retired legacy JPG files have been physically removed from public/assets/cards/art/ (F3 completion)', () => {
    const artDir = path.resolve(process.cwd(), 'public/assets/cards/art');
    for (const fileName of RETIRED_LEGACY_JPGS) {
      assert.strictEqual(
        fs.existsSync(path.join(artDir, fileName)),
        false,
        `Retired legacy artwork '${fileName}' must not exist in public/assets/cards/art/`
      );
    }
  });
});
