/**
 * BOOKING WARS — Residual Integrity F1 Test
 * Verifies isUnique propagation into in-match GameViewCard instances via isolated fixture,
 * independent BoardMinionTile border styling (RARE vs UNIQUE), and unchanged real Official cards.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import 'fake-indexeddb/auto';

import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import { LiveGameController } from '../matchBridge';
import { SavedDeck } from '../savedDeckService';
import { PlayableCardDefinition } from '../types';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import { CardView } from '../../components/CardView';
import { BoardMinionTile } from '../../components/BoardMinionTile';
import { isSupervisorCard } from '../cardAccessors';
import { instantiateCard } from '../../../engine/state';

describe('Workstream F1 — isUnique Propagation & Independent Rarity Rendering', () => {
  test('Isolated isUnique: true fixture propagates through storage -> bridge -> engine -> visual state while keeping real cards untouched', async () => {
    // 1. Real Official Set 1 cards remain isUnique: false (9 UNASSIGNED, 0 RARE)
    assert.strictEqual(OFFICIAL_SET_1_CARDS.every((c) => c.isUnique === false), true);
    assert.strictEqual(OFFICIAL_SET_1_CARDS.filter((c) => c.rarity === 'UNASSIGNED').length, 9);

    const storage = new ArchiveStorage();
    await storage.init();
    await storage.clearAll();
    const artwork = new CardArtworkManager(storage);
    const validator = new CardCompatibilityValidator(storage);
    const bridge = new CardBridge(storage, artwork, validator);

    const blob = new Blob(['test-img'], { type: 'image/png' });
    await storage.saveArchiveRecord(
      {
        archiveId: 'arc-unique-fixture',
        classification: 'CARD_ARTWORK',
        originalCreationYear: 2026,
        userNotes: null,
        originalFileName: 'UNIQUE_FIXTURE.png',
        originalFileType: 'image/png',
        originalFileSize: blob.size,
        originalFileChecksum: 'chk-unique-fixture',
        sourceProvider: 'LOCAL_UPLOAD',
        sourceFolderPath: null,
        sourceDriveFileId: null,
        importedAt: '2026-11-27T00:00:00.000Z',
      },
      blob,
      null
    );

    const uniqueFixture: PlayableCardDefinition & { subtype?: string; isWorkStudy?: boolean } = {
      playableCardId: 'play-unique-common-fixture',
      archiveId: 'arc-unique-fixture',
      displayName: 'Test Unique Common',
      variationName: 'Fixture',
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      isUnique: true,
      isWorkStudy: true,
      subtype: 'WORK_STUDY',
      department: 'TECH',
      shiftCost: 2,
      attack: 2,
      health: 3,
      maxHealth: 3,
      efficiency: 2,
      stamina: 3,
      maxStamina: 3,
      keywords: [],
      abilityId: null,
      abilityName: null,
      abilityDesc: null,
      flavor: 'Isolated F1 fixture.',
      isActive: true,
      source: 'IMPORTED',
      createdAt: '2026-11-27T00:00:00.000Z',
      updatedAt: '2026-11-27T00:00:00.000Z',
    };
    await storage.savePlayableCard(uniqueFixture);

    // Verify Collection catalog preserves isUnique: true with COMMON rarity
    const catalog = await bridge.getUnifiedPlayableCatalog({ loadArtwork: false });
    const fixtureView = catalog.find((c) => c.id === uniqueFixture.playableCardId)!;
    assert.ok(fixtureView);
    assert.strictEqual(fixtureView.rarity, 'COMMON');
    assert.strictEqual(fixtureView.isUnique, true);
    assert.strictEqual(Boolean(fixtureView.isSupervisor), false);

    // Verify Engine CardDefinition & CardInstance preserve isUnique: true
    const engineDef = bridge.convertPlayableToEngineCardDefinition(uniqueFixture);
    assert.strictEqual(engineDef.isUnique, true);
    const engineInst = instantiateCard(engineDef, 'p1', 'HAND');
    assert.strictEqual(engineInst.isUnique, true);

    // Verify LiveGameController propagates isUnique onto in-match hand/battlefield GameViewCard
    const nonSups = OFFICIAL_SET_1_CARDS.filter((c) => !isSupervisorCard(c)).slice(0, 14);
    const roster: SavedDeck = {
      id: 'deck-unique-f1',
      name: 'F1 Fixture Deck',
      cards: [
        { cardId: 'bw-s1-001', quantity: 1 },
        { cardId: uniqueFixture.playableCardId, quantity: 2 },
        ...nonSups.slice(0, 13).map((c) => ({ cardId: c.playableCardId, quantity: 2 })),
        { cardId: nonSups[13].playableCardId, quantity: 1 },
      ],
      createdAt: '',
      updatedAt: '',
    };

    const controller = new LiveGameController(bridge, storage, artwork);
    const res = await controller.startMatchWithRosters(roster, undefined, {
      difficulty: 'TECHNOLOGIST',
      prngSeed: 123,
      shuffleDecks: false,
    });
    assert.strictEqual(res.success, true, res.error);

    // Verify opening hand from startMatchWithRosters already carries isUnique: true on the fixture and false on all Official cards
    const handView = controller.getState();
    const dealtFixture = handView.player.hand.find((c) => c.templateId === uniqueFixture.playableCardId);
    assert.ok(dealtFixture, 'Dealt fixture card present in opening match hand');
    assert.strictEqual(dealtFixture.isUnique, true);
    assert.strictEqual(dealtFixture.rarity, 'COMMON');
    assert.ok(
      handView.player.hand.filter((c) => c.templateId !== uniqueFixture.playableCardId).every((c) => !c.isUnique),
      'All real Official cards remain non-UNIQUE in-match'
    );

    const engineState = controller.getEngineState()!;
    const { convertEngineToVisualState } = await import('../matchBridge');
    const visual = convertEngineToVisualState(engineState, artwork, bridge);
    const inMatchCard = visual.player.hand.find((c) => c.templateId === uniqueFixture.playableCardId);
    assert.ok(inMatchCard, 'Fixture card present in visual match hand');
    assert.strictEqual(inMatchCard.isUnique, true);
    assert.strictEqual(inMatchCard.rarity, 'COMMON');

    // Verify CardView renders UNIQUE seal + COMMON gem, and BoardMinionTile renders card-rarity-common + holo shimmer (never conflated with card-rarity-rare)
    const cardViewHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CardView, { card: inMatchCard, size: 'standard' })
    );
    assert.ok(cardViewHtml.includes('bw-unique-seal'));
    assert.ok(cardViewHtml.includes('card-rarity-common'));
    assert.strictEqual(cardViewHtml.includes('card-rarity-rare'), false);

    const tileHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BoardMinionTile, { card: inMatchCard })
    );
    assert.ok(tileHtml.includes('card-holo-shimmer'));
    assert.ok(tileHtml.includes('card-rarity-common'));
    assert.strictEqual(tileHtml.includes('card-rarity-rare'), false);
  });
});
