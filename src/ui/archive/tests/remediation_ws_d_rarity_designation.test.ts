import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import 'fake-indexeddb/auto';

import { CANONICAL_CARD_RARITIES, GameViewCard } from '../../types';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import {
  normalizeCardRarity,
  getRarityDisplayName,
  isSupervisorCard,
  isUniqueCard,
  isUniqueRarity,
} from '../cardAccessors';
import { validateImportedCard } from '../../../engine/card_importer';
import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import { CardView } from '../../components/CardView';
import { filterCollectionCards, calculateCollectionStats } from '../../screens/CardCollectionScreen';

function makeBaseViewCard(over: Partial<GameViewCard> = {}): GameViewCard {
  return {
    id: 'test-card',
    templateId: 'test-card',
    name: 'Test Card',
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
    iconName: 'User',
    ...over,
  };
}

describe('Workstream D — Canonical Rarity, Supervisor Classification & Independent UNIQUE Designation', () => {
  test('D1. Canonical rarities are strictly COMMON, UNCOMMON, RARE; Official Supervisors & unresolved cards stay UNASSIGNED', () => {
    assert.deepStrictEqual([...CANONICAL_CARD_RARITIES], ['COMMON', 'UNCOMMON', 'RARE']);

    const supCards = OFFICIAL_SET_1_CARDS.filter((c) => (c as any).isSupervisor);
    assert.strictEqual(supCards.length, 5);
    for (const sup of supCards) {
      assert.strictEqual(sup.rarity, 'UNASSIGNED', `Supervisor ${sup.playableCardId} must preserve UNASSIGNED rarity`);
      assert.strictEqual(isSupervisorCard(sup as any), true);
      assert.strictEqual(isUniqueCard(sup as any), false);
    }

    for (const unresolvedId of ['bw-s1-009', 'bw-s1-022', 'bw-s1-023', 'bw-s1-026']) {
      const card = OFFICIAL_SET_1_CARDS.find((c) => c.playableCardId === unresolvedId)!;
      assert.ok(card);
      assert.strictEqual(card.rarity, 'UNASSIGNED', `${unresolvedId} must keep explicit UNASSIGNED rarity without guessing`);
      assert.strictEqual(isUniqueCard(card as any), false, `${unresolvedId} must not auto-receive isUnique: true`);
    }
  });

  test('D2. Supervisor classification is independent of rarity across COMMON, UNCOMMON, RARE, and UNASSIGNED', () => {
    for (const rarity of ['COMMON', 'UNCOMMON', 'RARE', 'UNASSIGNED'] as const) {
      assert.strictEqual(isSupervisorCard({ rarity, isSupervisor: true }), true);
      assert.strictEqual(isSupervisorCard({ rarity, subtype: 'SUPERVISOR' }), true);
    }
    // RARE card never becomes Supervisor; SUPERVISOR rarity alone never marks a card Supervisor in accessors/importer
    assert.strictEqual(isSupervisorCard({ rarity: 'RARE' }), false);
    assert.strictEqual(isSupervisorCard({ rarity: 'SUPERVISOR' }), false);

    const rareNonSup = validateImportedCard({
      cardId: 'imp-rare-ws',
      name: 'Rare Work Study',
      cardType: 'CHARACTER',
      rarity: 'RARE',
      isWorkStudy: true,
      subtype: 'WORK_STUDY',
      shiftCost: 4,
      attack: 4,
      health: 4,
    });
    assert.strictEqual(rareNonSup.valid, true);
    assert.strictEqual(rareNonSup.cardDefinition?.rarity, 'RARE');
    assert.strictEqual(rareNonSup.cardDefinition?.isSupervisor, undefined);
  });

  test('D3. Legacy UNIQUE rarity never auto-sets isUnique; separate isUnique drives the UNIQUE seal and rarity gem stays independent', () => {
    assert.strictEqual(normalizeCardRarity('UNIQUE'), 'UNASSIGNED');
    assert.strictEqual(getRarityDisplayName('UNASSIGNED'), 'Unassigned');
    assert.strictEqual(isUniqueRarity('UNIQUE'), false);
    assert.strictEqual(isUniqueRarity('RARE'), false);

    const legacyUniqueCard = makeBaseViewCard({ id: 'leg-u', rarity: 'UNIQUE', isUnique: undefined });
    assert.strictEqual(isUniqueCard(legacyUniqueCard), false);
    const legacyHtml = ReactDOMServer.renderToStaticMarkup(React.createElement(CardView, { card: legacyUniqueCard }));
    assert.strictEqual(legacyHtml.includes('bw-unique-seal'), false);

    const explicitUniqueCommon = makeBaseViewCard({ id: 'exp-u', rarity: 'COMMON', isUnique: true });
    assert.strictEqual(isUniqueCard(explicitUniqueCommon), true);
    const explicitHtml = ReactDOMServer.renderToStaticMarkup(React.createElement(CardView, { card: explicitUniqueCommon }));
    assert.strictEqual(explicitHtml.includes('bw-unique-seal'), true);
    assert.strictEqual(explicitHtml.includes('rarity-gem-common'), true);
  });

  test('D4. Collection stats & rarity filters separate COMMON/UNCOMMON/RARE/UNASSIGNED from Supervisor and UNIQUE', () => {
    const cards: GameViewCard[] = [
      makeBaseViewCard({ id: 'c1', rarity: 'COMMON' }),
      makeBaseViewCard({ id: 'c2', rarity: 'RARE', isUnique: true }),
      makeBaseViewCard({ id: 'c3', rarity: 'UNASSIGNED', isSupervisor: true, subtype: 'SUPERVISOR' }),
      makeBaseViewCard({ id: 'c4', rarity: 'RARE', isSupervisor: true, subtype: 'SUPERVISOR' }),
    ];
    const stats = calculateCollectionStats(cards);
    assert.strictEqual(stats.commons, 1);
    assert.strictEqual(stats.rares, 2);
    assert.strictEqual(stats.supervisors, 2);
    assert.strictEqual(stats.uniques, 1);

    const rareOnly = filterCollectionCards(cards, {
      dept: 'ALL',
      rarity: 'RARE',
      cardType: 'ALL',
      source: 'ALL',
      searchQuery: '',
    });
    assert.strictEqual(rareOnly.length, 2);
  });

  test('D5. Imported Supervisor classification (including Spider mom Variation 2) and artwork metadata survive conversion', async () => {
    const storage = new ArchiveStorage();
    await storage.init();
    await storage.clearAll();
    const artwork = new CardArtworkManager(storage);
    const validator = new CardCompatibilityValidator(storage);
    const bridge = new CardBridge(storage, artwork, validator);

    await storage.saveArchiveRecord(
      {
        archiveId: 'arc-spider-mom',
        originalFileName: 'Spider mom.png',
        classification: 'CARD_ARTWORK',
        cardType: 'CHARACTER',
        originalCreationYear: 2024,
        sourceFolderPath: null,
        sourceDriveFileId: null,
        importedAt: '2026-11-26T00:00:00.000Z',
        frontAsset: {
          binaryKey: 'bin-spider',
          thumbnailKey: 'thm-spider',
          mimeType: 'image/png',
          byteSize: 8,
          checksum: 'chk-spider',
        },
      } as any,
      new Blob(['img'], { type: 'image/png' }),
      null
    );

    const spiderMomVar2 = {
      playableCardId: 'play-spider-mom-v2',
      archiveId: 'arc-spider-mom',
      displayName: 'Spider mom',
      variationName: 'Variation 2',
      cardType: 'CHARACTER' as const,
      rarity: 'SUPERVISOR' as any, // Legacy stored Supervisor without explicit isSupervisor flag
      department: 'CHAOS' as const,
      shiftCost: 5,
      attack: 4,
      health: 5,
      maxHealth: 5,
      efficiency: 4,
      stamina: 5,
      maxStamina: 5,
      keywords: [],
      abilityId: null,
      abilityName: null,
      abilityDesc: null,
      flavor: 'Imported Supervisor',
      artworkPositioning: { panX: 10, panY: -5, zoom: 1.2 },
      isActive: true,
      source: 'IMPORTED' as const,
      createdAt: '2026-11-26T00:00:00.000Z',
      updatedAt: '2026-11-26T00:00:00.000Z',
    };
    await storage.savePlayableCard(spiderMomVar2);

    const view = await bridge.convertPlayableToGameViewCard(spiderMomVar2);
    assert.strictEqual(view.isSupervisor, true, 'Imported Spider mom Variation 2 Supervisor must be preserved');
    assert.strictEqual(view.rarity, 'UNASSIGNED', 'Supervisor rarity token must normalize to UNASSIGNED');
    assert.deepStrictEqual(view.artworkPositioning, { panX: 10, panY: -5, zoom: 1.2 });
    assert.strictEqual(view.archiveId, 'arc-spider-mom');
  });
});
