import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';

import {
  CANONICAL_ABILITY_CATALOG,
  CREATION_OFFICIAL_ABILITIES_CATALOG,
  EXCLUDED_CREATION_ABILITY_IDS,
} from '../../../engine/abilities';
import { SavedDeckService, MemoryKeyValueStore } from '../savedDeckService';
import { validateRosterForMatch } from '../matchBridge';
import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import { PlayableCardDefinition } from '../types';
import { GameViewCard } from '../../types';

function makeViewCard(over: Partial<GameViewCard> & { id: string; name: string }): GameViewCard {
  return {
    templateId: over.id,
    cardType: 'CHARACTER',
    rarity: 'COMMON',
    department: 'TECH',
    shiftCost: 2,
    attack: 2,
    health: 2,
    maxHealth: 2,
    efficiency: 2,
    stamina: 2,
    maxStamina: 2,
    keywords: [],
    flavor: 'Test',
    avatarGradient: 'from-amber-600 to-amber-900',
    iconName: 'User',
    ...over,
  };
}

describe('Workstream F — Ability Catalog Integrity & SavedDeck Validation', () => {
  test('F1. Creation catalog separates Shift Help (+1) vs Shift Extension (+2) and excludes 6 unimplemented/noop presets', () => {
    // 1. Canonical catalog preserves ABILITY_BUDGET_REALLOCATION (+2, no secondaryValue: -1) & ABILITY_EMERGENCY_FUNDING (+1)
    assert.strictEqual(CANONICAL_ABILITY_CATALOG.ABILITY_BUDGET_REALLOCATION.primaryValue, 2);
    assert.strictEqual((CANONICAL_ABILITY_CATALOG.ABILITY_BUDGET_REALLOCATION as any).secondaryValue, undefined);
    assert.strictEqual(CANONICAL_ABILITY_CATALOG.ABILITY_EMERGENCY_FUNDING.primaryValue, 1);

    // 2. Player-facing creation catalog uses distinct labels for both Shift abilities
    const shiftHelp1 = CREATION_OFFICIAL_ABILITIES_CATALOG.find((a) => a.id === 'ABILITY_EMERGENCY_FUNDING');
    const shiftExt2 = CREATION_OFFICIAL_ABILITIES_CATALOG.find((a) => a.id === 'ABILITY_BUDGET_REALLOCATION');
    assert.ok(shiftHelp1 && shiftExt2);
    assert.notStrictEqual(shiftHelp1.name, shiftExt2.name);
    assert.ok(shiftHelp1.name.includes('+1'));
    assert.ok(shiftExt2.name.includes('+2'));

    // 3. All 6 misleading/unimplemented presets are excluded from player-facing card creation options
    for (const excludedId of [
      'ABILITY_AUDIT_IMMUNITY',
      'ABILITY_BUREAUCRATIC_RED_TAPE',
      'ABILITY_MYSTERY_USB_DRIVE',
      'ABILITY_FRONT_DESK_GUARD',
      'ABILITY_TELEPHOTO_ZOOM',
      'ABILITY_HEAVY_RIGGING',
    ]) {
      assert.ok(EXCLUDED_CREATION_ABILITY_IDS.has(excludedId));
      assert.strictEqual(
        CREATION_OFFICIAL_ABILITIES_CATALOG.some((a) => a.id === excludedId),
        false,
        `${excludedId} must not be exposed in creation catalog`
      );
      // Underlying CANONICAL_ABILITY_CATALOG preserves existing definitions
      assert.ok((CANONICAL_ABILITY_CATALOG as Record<string, unknown>)[excludedId]);
    }
  });

  test('F2. SavedDeckService.saveDeck rejects duplicate card IDs > 2, combined source-copy > 2, and Option A without silent mutation', () => {
    const store = new MemoryKeyValueStore();
    const deckService = new SavedDeckService(store);

    const catalog: GameViewCard[] = [
      makeViewCard({
        id: 'sup-shared',
        name: 'Shared Sup',
        archiveId: 'arc-shared',
        sourceCardId: 'arc-shared',
        isSupervisor: true,
        isWorkStudy: false,
        subtype: 'SUPERVISOR',
      }),
      makeViewCard({
        id: 'ws-shared',
        name: 'Shared WS',
        archiveId: 'arc-shared',
        sourceCardId: 'arc-shared',
        isSupervisor: false,
        isWorkStudy: true,
        subtype: 'WORK_STUDY',
      }),
      makeViewCard({
        id: 'eq-shared',
        name: 'Shared Gear',
        cardType: 'EQUIPMENT',
        archiveId: 'arc-shared',
        sourceCardId: 'arc-shared',
      }),
      makeViewCard({
        id: 'var-a',
        name: 'Var A',
        archiveId: 'arc-multi',
        sourceCardId: 'arc-multi',
        isWorkStudy: true,
        subtype: 'WORK_STUDY',
      }),
      makeViewCard({
        id: 'var-b',
        name: 'Var B',
        archiveId: 'arc-multi',
        sourceCardId: 'arc-multi',
        isWorkStudy: true,
        subtype: 'WORK_STUDY',
      }),
    ];

    // 1. Repeated cardId entries exceeding 2 copies rejected explicitly without clamping/writing
    const dupFail = deckService.saveDeck({
      name: 'Dup Test',
      cards: [
        { cardId: 'var-a', quantity: 2 },
        { cardId: 'var-a', quantity: 2 },
      ],
      catalog,
    });
    assert.strictEqual(dupFail.success, false);
    assert.ok(dupFail.validationErrors && dupFail.validationErrors.some((e) => e.includes('2-copy')));
    assert.strictEqual(deckService.getAllDecks().some((d) => d.name === 'Dup Test'), false);

    // 2. Combined source-identity > 2 across different variation IDs rejected
    const srcFail = deckService.saveDeck({
      name: 'Combined Source Fail',
      cards: [
        { cardId: 'var-a', quantity: 2 },
        { cardId: 'var-b', quantity: 1 },
      ],
      catalog,
    });
    assert.strictEqual(srcFail.success, false);
    assert.ok(srcFail.validationErrors && srcFail.validationErrors.some((e) => e.includes('combined variation limit')));

    // 3. Narrow Option A violation (Supervisor + Work Study from same source) rejected
    const optAFail = deckService.saveDeck({
      name: 'Option A Fail',
      cards: [
        { cardId: 'sup-shared', quantity: 1 },
        { cardId: 'ws-shared', quantity: 1 },
      ],
      catalog,
    });
    assert.strictEqual(optAFail.success, false);
    assert.ok(optAFail.validationErrors && optAFail.validationErrors.some((e) => e.includes('Supervisor variation with a Work Study variation')));

    // 4. Allowed same-source non-Work-Study (Supervisor + Equipment = 2 combined) succeeds
    const allowedSave = deckService.saveDeck({
      name: 'Option A Allowed',
      cards: [
        { cardId: 'sup-shared', quantity: 1 },
        { cardId: 'eq-shared', quantity: 1 },
      ],
      catalog,
    });
    assert.strictEqual(allowedSave.success, true, allowedSave.error);
  });

  test('F3. validateRosterForMatch includes Official Set 1 cards in source-copy & Option A tracking', async () => {
    const storage = new ArchiveStorage();
    await storage.init();
    await storage.clearAll();
    const artwork = new CardArtworkManager(storage);
    const validator = new CardCompatibilityValidator(storage);
    const bridge = new CardBridge(storage, artwork, validator);

    // Register an imported card sharing archiveId with an Official card ID ('bw-s1-006')
    const sharedImp: PlayableCardDefinition = {
      playableCardId: 'imp-shares-official',
      archiveId: 'bw-s1-006',
      displayName: 'Shared Official Clone',
      variationName: 'Var 2',
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      department: 'ADMIN',
      shiftCost: 2,
      attack: 2,
      health: 2,
      maxHealth: 2,
      efficiency: 2,
      stamina: 2,
      maxStamina: 2,
      keywords: [],
      abilityId: null,
      abilityName: null,
      abilityDesc: null,
      flavor: 'Clone',
      isActive: true,
      source: 'IMPORTED',
      createdAt: '2026-11-26T00:00:00.000Z',
      updatedAt: '2026-11-26T00:00:00.000Z',
    };
    await storage.savePlayableCard(sharedImp);

    const officialIds = bridge.getOfficialSet1Cards().filter((c) => !c.isSupervisor).map((c) => c.id);
    const fillerEntries = officialIds.slice(0, 14).map((id) => ({ cardId: id, quantity: 2 }));
    // Adjust if bw-s1-006 was already in first 14: exclude bw-s1-006 from filler, add 2 of bw-s1-006 + 1 of imp-shares-official
    const non006 = officialIds.filter((id) => id !== 'bw-s1-006').slice(0, 13).map((id) => ({ cardId: id, quantity: 2 }));
    const deck = {
      id: 'd-f3',
      name: 'Mixed Official Source Cap',
      cards: [
        { cardId: 'bw-s1-001', quantity: 1 },
        { cardId: 'bw-s1-006', quantity: 2 },
        { cardId: 'imp-shares-official', quantity: 1 },
        ...non006,
      ],
      createdAt: '',
      updatedAt: '',
    };

    const matchCheck = await validateRosterForMatch(deck, bridge, storage);
    assert.strictEqual(matchCheck.valid, false);
    assert.ok(matchCheck.errors.some((e) => e.includes('2-copy combined variation limit')));
  });
});
