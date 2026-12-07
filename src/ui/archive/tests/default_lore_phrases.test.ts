/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Default Upcoming Lore Phrases & Legacy Placeholder Migration — Behavioral Tests
 */

import 'fake-indexeddb/auto';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { HistoricalCardArchive, PlayableCardDefinition } from '../types';
import { ArchiveStorage } from '../storage';
import {
  DEFAULT_UPCOMING_LORE_PHRASES,
  assignUpcomingLoreToExistingPlaceholderCards,
  ensureExistingPlaceholderLoreMigrated,
  isLegacyPlaceholderLore,
  pickRandomUpcomingLore,
} from '../defaultLorePhrases';
import { applyCardBackLoreUpdates } from '../cardBackLorePatch';
import { CreatePlayableCardModal } from '../CreatePlayableCardModal';

function makePlayable(overrides: Partial<PlayableCardDefinition>): PlayableCardDefinition {
  return {
    playableCardId: 'play-lore-test-1',
    archiveId: 'arc-lore-test-1',
    displayName: 'TEST WORKSTUDY',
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
    keywords: ['Front Desk Guard'],
    abilityId: 'ABILITY_DIVINE_LANYARD',
    abilityName: 'Quick Check',
    abilityDesc: 'Give adjacent characters +1/+1.',
    flavor: '"Originally scanned from physical card archives (Historical)."',
    artworkPositioning: { panX: 4, panY: -6, zoom: 1.25 },
    isActive: true,
    source: 'IMPORTED',
    createdAt: '2026-11-20T00:00:00.000Z',
    updatedAt: '2026-11-21T12:00:00.000Z',
    ...overrides,
  };
}

function makeArchiveRecord(overrides: Partial<HistoricalCardArchive> = {}): HistoricalCardArchive {
  return {
    archiveId: 'arc-new-upload-1',
    schemaVersion: 2,
    originalCreationYear: 2022,
    classification: 'CARD_ARTWORK',
    userNotes: null,
    originalFileName: '2022_new_recruit.png',
    originalFileType: 'image/png',
    originalFileSize: 1024,
    originalFileChecksum: 'a'.repeat(64),
    sourceProvider: 'LOCAL_UPLOAD',
    sourceFolderPath: null,
    sourceDriveFileId: null,
    importedAt: '2026-12-04T12:00:00.000Z',
    ...overrides,
  };
}

describe('Default Upcoming Lore Phrases & Existing Card Migration', () => {
  test('1. Provides all 4 approved phrases and selects across all indices cleanly', () => {
    assert.equal(DEFAULT_UPCOMING_LORE_PHRASES.length, 4);
    assert.equal(
      DEFAULT_UPCOMING_LORE_PHRASES[0],
      'First shift just clocked in — their Booking Centre legend is still being written. Official lore coming soon.'
    );
    assert.equal(
      DEFAULT_UPCOMING_LORE_PHRASES[1],
      'Their journey has only just begun, and their story is still being written. Official lore coming soon.'
    );
    assert.equal(
      DEFAULT_UPCOMING_LORE_PHRASES[2],
      'Personnel file opened — tales from the front desk are still unfolding. Full archive lore coming soon.'
    );
    assert.equal(
      DEFAULT_UPCOMING_LORE_PHRASES[3],
      'A new chapter begins — story still in progress. Lore coming soon.'
    );

    assert.equal(pickRandomUpcomingLore(() => 0), DEFAULT_UPCOMING_LORE_PHRASES[0]);
    assert.equal(pickRandomUpcomingLore(() => 0.25), DEFAULT_UPCOMING_LORE_PHRASES[1]);
    assert.equal(pickRandomUpcomingLore(() => 0.5), DEFAULT_UPCOMING_LORE_PHRASES[2]);
    assert.equal(pickRandomUpcomingLore(() => 0.99), DEFAULT_UPCOMING_LORE_PHRASES[3]);
    assert.equal(pickRandomUpcomingLore(() => -0.2), DEFAULT_UPCOMING_LORE_PHRASES[0]);
    assert.equal(pickRandomUpcomingLore(() => 1.5), DEFAULT_UPCOMING_LORE_PHRASES[3]);
  });

  test('2. Detects empty and legacy placeholder lore while preserving real lore and upcoming phrases', () => {
    assert.equal(isLegacyPlaceholderLore(undefined), true);
    assert.equal(isLegacyPlaceholderLore(null), true);
    assert.equal(isLegacyPlaceholderLore(''), true);
    assert.equal(isLegacyPlaceholderLore('   '), true);
    assert.equal(
      isLegacyPlaceholderLore('"Originally scanned from physical card archives (Historical)."'),
      true
    );
    assert.equal(
      isLegacyPlaceholderLore('Originally scanned from physical card archives (2022).'),
      true
    );
    assert.equal(
      isLegacyPlaceholderLore('A historical card preserved in the Humber Booking Centre Archive.'),
      true
    );

    for (const phrase of DEFAULT_UPCOMING_LORE_PHRASES) {
      assert.equal(isLegacyPlaceholderLore(phrase), false);
    }
    assert.equal(
      isLegacyPlaceholderLore('Belly rubs and pets: infinite.'),
      false
    );
  });

  test('3. Migrates existing placeholder/blank cards in IndexedDB, preserves all other fields, and is strictly idempotent', async () => {
    const db = new ArchiveStorage();
    await db.init();

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const cardLegacy = makePlayable({
      playableCardId: `play-legacy-${suffix}`,
      archiveId: `arc-legacy-${suffix}`,
      displayName: 'LEGACY PLACEHOLDER',
      flavor: '"Originally scanned from physical card archives (Historical)."',
    });
    const cardBlank = makePlayable({
      playableCardId: `play-blank-${suffix}`,
      archiveId: `arc-blank-${suffix}`,
      displayName: 'BLANK LORE',
      flavor: '   ',
      shiftCost: 5,
      attack: 4,
      health: 6,
      maxHealth: 6,
      efficiency: 4,
      stamina: 6,
      maxStamina: 6,
    });
    const cardRealLore = makePlayable({
      playableCardId: `play-real-${suffix}`,
      archiveId: `arc-real-${suffix}`,
      displayName: 'REAL LORE CARD',
      flavor: 'Always guards the HAMS desk before 9 AM.',
    });

    await db.savePlayableCard(cardLegacy);
    await db.savePlayableCard(cardBlank);
    await db.savePlayableCard(cardRealLore);

    const allBefore = await db.getAllPlayableCards();
    const expectedToUpdate = allBefore.filter((c) => isLegacyPlaceholderLore(c.flavor)).length;
    const expectedToSkip = allBefore.length - expectedToUpdate;
    assert.ok(expectedToUpdate >= 2);
    assert.ok(expectedToSkip >= 1);

    let step = 0;
    const sequence = [0.0, 0.25, 0.5, 0.75];
    const firstRun = await assignUpcomingLoreToExistingPlaceholderCards(db, {
      rng: () => sequence[step++ % sequence.length],
    });

    assert.equal(firstRun.updatedCount, expectedToUpdate);
    assert.equal(firstRun.skippedCount, expectedToSkip);

    const legacyAfter = (await db.getPlayableCard(cardLegacy.playableCardId))!;
    const blankAfter = (await db.getPlayableCard(cardBlank.playableCardId))!;
    const realAfter = (await db.getPlayableCard(cardRealLore.playableCardId))!;

    assert.ok(DEFAULT_UPCOMING_LORE_PHRASES.includes(legacyAfter.flavor));
    assert.ok(DEFAULT_UPCOMING_LORE_PHRASES.includes(blankAfter.flavor));
    assert.notEqual(legacyAfter.flavor, cardLegacy.flavor);
    assert.equal(realAfter.flavor, 'Always guards the HAMS desk before 9 AM.');

    // Verify all non-flavor metadata remains intact
    assert.equal(blankAfter.shiftCost, 5);
    assert.equal(blankAfter.efficiency, 4);
    assert.equal(blankAfter.stamina, 6);
    assert.deepEqual(legacyAfter.artworkPositioning, cardLegacy.artworkPositioning);
    assert.equal(legacyAfter.abilityId, cardLegacy.abilityId);

    // Second run must update zero cards
    const secondRun = await assignUpcomingLoreToExistingPlaceholderCards(db);
    assert.equal(secondRun.updatedCount, 0);
    assert.equal(secondRun.skippedCount, allBefore.length);
  });

  test('4. Cards migrated to upcoming lore stay eligible for future Card-Back Lore Sync updates', async () => {
    const store = new Map<string, PlayableCardDefinition>();
    const gaby = makePlayable({
      playableCardId: 'play-1795453453096-7bzjy',
      archiveId: 'arc-gabyy-front-286e8eeb9d3f5528',
      displayName: 'GABYY FRONT',
      flavor: '"Originally scanned from physical card archives (Historical)."',
    });
    store.set(gaby.playableCardId, gaby);

    const memStorage = {
      getAllPlayableCards: async () => Array.from(store.values()),
      savePlayableCard: async (c: PlayableCardDefinition) => {
        store.set(c.playableCardId, c);
      },
    };

    const migrated = await assignUpcomingLoreToExistingPlaceholderCards(memStorage, {
      rng: () => 0.25,
    });
    assert.equal(migrated.updatedCount, 1);
    assert.equal(store.get(gaby.playableCardId)!.flavor, DEFAULT_UPCOMING_LORE_PHRASES[1]);

    const kvStore = new Map<string, string>();
    const kv = {
      getItem: (k: string) => kvStore.get(k) ?? null,
      setItem: (k: string, v: string) => {
        kvStore.set(k, v);
      },
      removeItem: (k: string) => {
        kvStore.delete(k);
      },
    };
    const synced = await applyCardBackLoreUpdates(memStorage, kv);
    assert.equal(synced.updatedCount, 1);
    assert.ok(store.get(gaby.playableCardId)!.flavor.includes('Gabriella scores every shift'));
  });

  test('5. CreatePlayableCardModal previews one of the 4 upcoming-lore phrases for new uploads without back/lore and Node startup migration no-ops cleanly', async () => {
    const markup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CreatePlayableCardModal, {
        archiveRecord: makeArchiveRecord(),
        isOpen: true,
        onClose: () => {},
        onCardCreated: () => {},
      })
    );

    assert.equal(markup.includes('Originally scanned from physical card archives'), false);
    assert.equal(markup.includes('A historical card preserved in the Humber Booking Centre Archive.'), false);
    assert.ok(
      DEFAULT_UPCOMING_LORE_PHRASES.some((phrase) => markup.includes(phrase)),
      'New upload preview must display one of the 4 random upcoming-lore phrases'
    );

    const nodeResult = await ensureExistingPlaceholderLoreMigrated();
    assert.deepEqual(nodeResult, { updatedCount: 0, skippedCount: 0 });
  });
});
