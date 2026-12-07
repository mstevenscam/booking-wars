/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Reversible Card-Back Archive Lore Patch — Behavioral Tests
 */

import 'fake-indexeddb/auto';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { PlayableCardDefinition } from '../types';
import { ArchiveStorage } from '../storage';
import {
  CARD_BACK_LORE_ENTRIES,
  CARD_BACK_LORE_UNDO_STORAGE_KEY,
  KeyValueStorageLike,
  applyCardBackLoreUpdates,
  findMatchingLoreEntry,
  loadCardBackLoreUndoSnapshot,
  undoCardBackLoreUpdates,
} from '../cardBackLorePatch';
import { SettingsScreen } from '../../screens/SettingsScreen';

function createMemoryKv(): KeyValueStorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

function makeCard(overrides: Partial<PlayableCardDefinition>): PlayableCardDefinition {
  return {
    playableCardId: 'play-test-1',
    archiveId: 'arc-test-1',
    displayName: 'TEST CARD',
    variationName: 'Standard',
    cardType: 'CHARACTER',
    rarity: 'COMMON',
    department: 'TECH',
    shiftCost: 3,
    attack: 3,
    health: 4,
    maxHealth: 4,
    efficiency: 3,
    stamina: 4,
    maxStamina: 4,
    keywords: ['Front Desk Guard'],
    abilityId: 'ABILITY_DIVINE_LANYARD',
    abilityName: 'Successful Scan',
    abilityDesc: 'Give adjacent characters +1/+1.',
    flavor: '"Originally scanned from physical card archives (Historical)."',
    artworkPositioning: { panX: 5, panY: -10, zoom: 1.35 },
    isActive: true,
    source: 'IMPORTED',
    createdAt: '2026-11-20T00:00:00.000Z',
    updatedAt: '2026-11-21T12:00:00.000Z',
    ...overrides,
  };
}

describe('Reversible Card-Back Archive Lore Patch', () => {
  test('1. Manifest contains 45 valid unique entries matching by playableCardId, archiveId, or name', () => {
    assert.equal(CARD_BACK_LORE_ENTRIES.length, 45);
    const ids = new Set<string>();
    for (const entry of CARD_BACK_LORE_ENTRIES) {
      assert.ok(entry.playableCardId.length > 5);
      assert.ok(entry.archiveId.startsWith('arc-'));
      assert.ok(entry.lore.trim().length >= 30, `Expected meaningful lore for ${entry.displayName}`);
      assert.ok(!ids.has(entry.playableCardId), `Duplicate playableCardId ${entry.playableCardId}`);
      ids.add(entry.playableCardId);
    }

    // Matches recreated playableCardId via archiveId (e.g. port 3001 GRIFF FRONT replacement)
    const griffRecreated = makeCard({
      playableCardId: 'play-3001-griff-recreated',
      archiveId: 'arc-griff-front-ca543011128d866a',
      displayName: 'GRIFF FRONT',
    });
    const matched = findMatchingLoreEntry(griffRecreated);
    assert.ok(matched);
    assert.ok(matched.lore.includes('Griffin'));
  });

  test('2. applyCardBackLoreUpdates updates ONLY flavor/updatedAt and undo restores exact original state', async () => {
    const kv = createMemoryKv();
    const memCards = new Map<string, PlayableCardDefinition>();

    const gaby = makeCard({
      playableCardId: 'play-1795453453096-7bzjy',
      archiveId: 'arc-gabyy-front-286e8eeb9d3f5528',
      displayName: 'GABYY FRONT',
      flavor: '"Originally scanned from physical card archives (Historical)."',
      updatedAt: '2026-11-22T10:00:00.000Z',
    });
    const stern = makeCard({
      playableCardId: 'play-1795454581881-yprvp',
      archiveId: 'arc-stern-carrara-front-b8c79a09d5ebd936',
      displayName: 'STERN CARRARA',
      flavor: 'SO STERN IT HURTS',
      updatedAt: '2026-11-22T11:00:00.000Z',
    });
    const griffFromArchiveId = makeCard({
      playableCardId: 'play-griff-3001-version',
      archiveId: 'arc-griff-front-ca543011128d866a',
      displayName: 'GRIFF FRONT',
      shiftCost: 3,
      attack: 3,
      health: 4,
      abilityId: 'ABILITY_DIVINE_LANYARD',
      flavor: 'Old placeholder flavor',
      updatedAt: '2026-12-03T15:05:00.000Z',
    });
    const untouched = makeCard({
      playableCardId: 'play-no-back-card',
      archiveId: 'arc-no-back-card',
      displayName: 'NO BACK CARD',
      flavor: 'Keep me untouched',
      updatedAt: '2026-11-19T09:00:00.000Z',
    });

    for (const c of [gaby, stern, griffFromArchiveId, untouched]) {
      memCards.set(c.playableCardId, c);
    }

    const storage = {
      getAllPlayableCards: async () => Array.from(memCards.values()),
      savePlayableCard: async (card: PlayableCardDefinition) => {
        memCards.set(card.playableCardId, card);
      },
    };

    const applyRes = await applyCardBackLoreUpdates(storage, kv);
    assert.equal(applyRes.updatedCount, 3);
    assert.equal(applyRes.skippedCount, 1);

    // Check snapshot persisted cleanly
    const snap = loadCardBackLoreUndoSnapshot(kv);
    assert.ok(snap);
    assert.equal(snap.entries.length, 3);
    assert.equal(kv.getItem(CARD_BACK_LORE_UNDO_STORAGE_KEY) !== null, true);

    // Confirm matched cards got new lore while ALL stats/abilities/crops stayed identical
    const gabyAfter = memCards.get(gaby.playableCardId)!;
    assert.ok(gabyAfter.flavor.includes('Gabriella scores every shift'));
    assert.equal(gabyAfter.attack, gaby.attack);
    assert.equal(gabyAfter.health, gaby.health);
    assert.equal(gabyAfter.shiftCost, gaby.shiftCost);
    assert.equal(gabyAfter.abilityId, gaby.abilityId);
    assert.equal(gabyAfter.abilityName, gaby.abilityName);
    assert.deepEqual(gabyAfter.artworkPositioning, gaby.artworkPositioning);
    assert.deepEqual(gabyAfter.keywords, gaby.keywords);

    const sternAfter = memCards.get(stern.playableCardId)!;
    assert.ok(sternAfter.flavor.includes('Tactical Silence'));

    const griffAfter = memCards.get(griffFromArchiveId.playableCardId)!;
    assert.ok(griffAfter.flavor.includes('Griffin disarms rival staff'));
    assert.equal(griffAfter.abilityId, 'ABILITY_DIVINE_LANYARD');

    // Unrelated card left completely untouched
    const untouchedAfter = memCards.get(untouched.playableCardId)!;
    assert.equal(untouchedAfter.flavor, 'Keep me untouched');
    assert.equal(untouchedAfter.updatedAt, '2026-11-19T09:00:00.000Z');

    // Re-applying a second time preserves the TRUE original pre-patch previousFlavor
    const secondApplyRes = await applyCardBackLoreUpdates(storage, kv);
    assert.equal(secondApplyRes.updatedCount, 3);
    const snapAfterSecond = loadCardBackLoreUndoSnapshot(kv)!;
    const sternSnap = snapAfterSecond.entries.find((e) => e.playableCardId === stern.playableCardId)!;
    assert.equal(sternSnap.previousFlavor, 'SO STERN IT HURTS');

    // Undo restores exact original flavor and updatedAt and removes undo key
    const undoRes = await undoCardBackLoreUpdates(storage, kv);
    assert.equal(undoRes.hadSnapshot, true);
    assert.equal(undoRes.restoredCount, 3);
    assert.equal(loadCardBackLoreUndoSnapshot(kv), null);

    assert.equal(memCards.get(gaby.playableCardId)!.flavor, gaby.flavor);
    assert.equal(memCards.get(gaby.playableCardId)!.updatedAt, gaby.updatedAt);
    assert.equal(memCards.get(stern.playableCardId)!.flavor, 'SO STERN IT HURTS');
    assert.equal(memCards.get(stern.playableCardId)!.updatedAt, stern.updatedAt);
    assert.equal(memCards.get(griffFromArchiveId.playableCardId)!.flavor, 'Old placeholder flavor');

    // Real ArchiveStorage instance compatibility check
    const idbStorage = new ArchiveStorage();
    const emptyUndo = await undoCardBackLoreUpdates(idbStorage, kv);
    assert.equal(emptyUndo.hadSnapshot, false);
  });

  test('3. SettingsScreen renders discreet Archive Card-Back Lore Sync control cleanly in SSR', () => {
    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(SettingsScreen, {
        onResetDemo: () => {},
        onLoadDemoBattlefield: () => {},
      })
    );
    assert.ok(html.includes('Archive Card-Back Lore Sync'));
    assert.ok(html.includes('data-testid="settings-apply-card-back-lore"'));
    assert.ok(html.includes('Apply Card-Back Lore'));
  });
});
