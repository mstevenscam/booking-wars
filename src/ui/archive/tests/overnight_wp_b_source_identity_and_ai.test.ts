/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Work Package B Verification Suite — Source-Identity Copy Limits, Narrow Option A & AI Cleanup
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';

import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import { SavedDeckService, MemoryKeyValueStore } from '../savedDeckService';
import { validateRosterForMatch } from '../matchBridge';
import { AIDeckConstructionService } from '../aiDeckBuilder';
import { getCardCopyIdentity, violatesOptionASourceRule, isSupervisorCard } from '../cardAccessors';
import { AIDifficulty } from '../../types';
import { PlayableCardDefinition } from '../types';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';

function makePlayable(over: Partial<PlayableCardDefinition> & { playableCardId: string; archiveId: string; displayName: string }): PlayableCardDefinition {
  return {
    variationName: 'Standard Roster',
    cardType: 'CHARACTER',
    rarity: 'COMMON',
    department: 'TECH',
    shiftCost: 3,
    attack: 3,
    health: 3,
    maxHealth: 3,
    efficiency: 3,
    stamina: 3,
    maxStamina: 3,
    keywords: [],
    abilityId: null,
    abilityName: null,
    abilityDesc: null,
    flavor: '',
    isActive: true,
    source: 'IMPORTED',
    createdAt: '2026-11-26T00:00:00.000Z',
    updatedAt: '2026-11-26T00:00:00.000Z',
    ...over,
  } as PlayableCardDefinition;
}

describe('Work Package B — Source Identity, Option A & AI Collection Integrity', () => {
  test('B1/B2. SavedDeckService.resolveDeck and validateRosterForMatch reject >2 combined source copies and Option A Sup+WS conflicts', async () => {
    const storage = new ArchiveStorage();
    await storage.init();
    await storage.clearAll();
    const artwork = new CardArtworkManager(storage);
    const validator = new CardCompatibilityValidator(storage);
    const bridge = new CardBridge(storage, artwork, validator);

    const blob = new Blob(['img'], { type: 'image/png' });
    const sharedBrainArc = 'arc-brain-shared';
    const sharedMattArc = 'arc-vrmatt-shared';
    for (const [arcId, name] of [
      [sharedBrainArc, 'BRAIN.png'],
      [sharedMattArc, 'VR_MATT.png'],
    ]) {
      await storage.saveArchiveRecord(
        {
          archiveId: arcId,
          classification: 'CARD_ARTWORK',
          originalCreationYear: 2024,
          userNotes: null,
          originalFileName: name,
          originalFileType: 'image/png',
          originalFileSize: blob.size,
          originalFileChecksum: `hash_${arcId}`,
          sourceProvider: 'LOCAL_UPLOAD',
          sourceFolderPath: null,
          sourceDriveFileId: null,
          importedAt: '2026-11-26T00:00:00.000Z',
        },
        blob,
        null
      );
    }

    const brainVar1 = makePlayable({
      playableCardId: 'play-brain-v1',
      archiveId: sharedBrainArc,
      displayName: 'BRAIN',
      rarity: 'UNIQUE',
      isWorkStudy: true,
      subtype: 'WORK_STUDY',
    } as any);
    const brainVar2 = makePlayable({
      playableCardId: 'play-brain-v2',
      archiveId: sharedBrainArc,
      displayName: 'BRAIN',
      rarity: 'UNCOMMON',
      isWorkStudy: true,
      subtype: 'WORK_STUDY',
    } as any);
    const vrMattSup = makePlayable({
      playableCardId: 'play-matt-sup',
      archiveId: sharedMattArc,
      displayName: 'VR MATT',
      rarity: 'UNASSIGNED',
      isSupervisor: true,
      isWorkStudy: false,
      subtype: 'SUPERVISOR',
    } as any);
    const vrMattWs = makePlayable({
      playableCardId: 'play-matt-ws',
      archiveId: sharedMattArc,
      displayName: 'VR MATT',
      rarity: 'COMMON',
      isWorkStudy: true,
      subtype: 'WORK_STUDY',
    } as any);
    const vrMattEquip = makePlayable({
      playableCardId: 'play-matt-eq',
      archiveId: sharedMattArc,
      displayName: 'VR MATT GEAR',
      cardType: 'EQUIPMENT',
      rarity: 'COMMON',
      attack: 1,
      health: 1,
      maxHealth: 1,
      efficiency: 1,
      stamina: 1,
      maxStamina: 1,
    });

    for (const p of [brainVar1, brainVar2, vrMattSup, vrMattWs, vrMattEquip]) {
      await storage.savePlayableCard(p);
    }

    const catalog = await bridge.getUnifiedPlayableCatalog({ loadArtwork: false });
    assert.strictEqual(catalog.length, 26 + 5);

    const deckService = new SavedDeckService(new MemoryKeyValueStore(), false);
    const fillerNonSup = OFFICIAL_SET_1_CARDS.filter((c) => !isSupervisorCard(c)).slice(0, 14);

    // 1. 4-copy source bypass (2x brainVar1 + 2x brainVar2) must be rejected
    const fourCopyCards = [
      { cardId: 'bw-s1-001', quantity: 1 },
      { cardId: 'play-brain-v1', quantity: 2 },
      { cardId: 'play-brain-v2', quantity: 2 },
      ...fillerNonSup.slice(0, 12).map((c) => ({ cardId: c.playableCardId, quantity: 2 })),
      { cardId: fillerNonSup[12].playableCardId, quantity: 1 },
    ];
    const fourCopyDeck = { id: 'd1', name: '4-Copy Test', cards: fourCopyCards, createdAt: '', updatedAt: '' };
    const res4 = deckService.resolveDeck(fourCopyDeck, catalog);
    assert.strictEqual(res4.isComplete, false);
    assert.ok(res4.errors.some((e) => e.includes('combined variation limit')));
    const match4 = await validateRosterForMatch(fourCopyDeck, bridge, storage);
    assert.strictEqual(match4.valid, false);

    // 2. Narrow Option A: Supervisor + Work Study from same source must be rejected
    const optionAConflictCards = [
      { cardId: 'play-matt-sup', quantity: 1 },
      { cardId: 'play-matt-ws', quantity: 1 },
      ...fillerNonSup.slice(0, 14).map((c) => ({ cardId: c.playableCardId, quantity: 2 })),
    ];
    const conflictDeck = { id: 'd2', name: 'Option A Conflict', cards: optionAConflictCards, createdAt: '', updatedAt: '' };
    const resConflict = deckService.resolveDeck(conflictDeck, catalog);
    assert.strictEqual(resConflict.isComplete, false);
    assert.ok(resConflict.errors.some((e) => e.includes('cannot combine a Supervisor variation with a Work Study variation')));
    const matchConflict = await validateRosterForMatch(conflictDeck, bridge, storage);
    assert.strictEqual(matchConflict.valid, false);

    // 3. Narrow Option A allowed: Supervisor + Equipment from same source (combined 2 <= 2) must pass!
    const optionAAllowedCards = [
      { cardId: 'play-matt-sup', quantity: 1 },
      { cardId: 'play-matt-eq', quantity: 1 },
      ...fillerNonSup.slice(0, 14).map((c) => ({ cardId: c.playableCardId, quantity: 2 })),
    ];
    const allowedDeck = { id: 'd3', name: 'Option A Allowed', cards: optionAAllowedCards, createdAt: '', updatedAt: '' };
    const resAllowed = deckService.resolveDeck(allowedDeck, catalog);
    assert.strictEqual(resAllowed.isComplete, true, resAllowed.errors.join('; '));
    const matchAllowed = await validateRosterForMatch(allowedDeck, bridge, storage);
    assert.strictEqual(matchAllowed.valid, true, matchAllowed.errors.join('; '));
  });

  test('B1. AI Deck Construction enforces source-identity <= 2 and narrow Option A across all 6 difficulties', async () => {
    const storage = new ArchiveStorage();
    await storage.init();
    await storage.clearAll();
    const artwork = new CardArtworkManager(storage);
    const validator = new CardCompatibilityValidator(storage);
    const bridge = new CardBridge(storage, artwork, validator);

    const catalog = bridge.getBuiltInCards().map((c) => ({ ...c }));
    // Inject synthetic multi-variation source groups into catalog
    catalog.push(
      { ...catalog.find((c) => c.id === 'bw-s1-006')!, id: 'imp-brain-1', templateId: 'imp-brain-1', archiveId: 'arc-brain', sourceCardId: 'arc-brain', name: 'BRAIN V1' },
      { ...catalog.find((c) => c.id === 'bw-s1-007')!, id: 'imp-brain-2', templateId: 'imp-brain-2', archiveId: 'arc-brain', sourceCardId: 'arc-brain', name: 'BRAIN V2' },
      { ...catalog.find((c) => c.id === 'bw-s1-001')!, id: 'imp-matt-sup', templateId: 'imp-matt-sup', archiveId: 'arc-matt', sourceCardId: 'arc-matt', name: 'VR MATT SUP' },
      { ...catalog.find((c) => c.id === 'bw-s1-006')!, id: 'imp-matt-ws', templateId: 'imp-matt-ws', archiveId: 'arc-matt', sourceCardId: 'arc-matt', name: 'VR MATT WS' }
    );

    const aiBuilder = new AIDeckConstructionService();
    const tiers: AIDifficulty[] = ['FIRST_YEAR', 'WORK_STUDY', 'TECHNOLOGIST', 'COORDINATOR', 'DEPARTMENT_HEAD', 'THESIS_DEFENCE'];

    for (const tier of tiers) {
      for (let seed = 1; seed <= 5; seed++) {
        const res = aiBuilder.constructDeck(catalog, {
          difficulty: tier,
          prngSeed: seed,
          preferredSupervisorId: 'imp-matt-sup',
        });
        assert.strictEqual(res.diagnostics.totalCards, 30);
        const supId = res.diagnostics.supervisor!.cardId;
        const supCard = catalog.find((c) => c.id === supId)!;
        const sourceCounts = new Map<string, number>();

        for (const entry of res.deck!.cards) {
          const card = catalog.find((c) => (c.templateId || c.id) === entry.cardId)!;
          const src = getCardCopyIdentity(card);
          sourceCounts.set(src, (sourceCounts.get(src) || 0) + entry.quantity);
          if (entry.cardId !== supId) {
            assert.strictEqual(violatesOptionASourceRule(supCard, card), false, `Tier ${tier} violated Option A`);
          }
        }
        for (const [src, count] of sourceCounts.entries()) {
          assert.ok(count <= 2, `Tier ${tier} exceeded 2-copy source cap for ${src}: ${count}`);
        }
      }
    }
  });
});
