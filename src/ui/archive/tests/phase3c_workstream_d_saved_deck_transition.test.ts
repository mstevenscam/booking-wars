/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 3C — Workstream D (Updated for Workstream E Permanent Removal)
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import 'fake-indexeddb/auto';

import { ArchiveStorage } from '../storage.js';
import { CardArtworkManager } from '../cardArtworkManager.js';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator.js';
import { CardBridge } from '../cardBridge.js';
import {
  SavedDeckService,
  MemoryKeyValueStore,
  STARTER_DECK_ID,
  SAVED_DECKS_STORAGE_KEY,
  createDefaultStarterDeck,
} from '../savedDeckService.js';
import { DeckBuilderScreen } from '../../screens/DeckBuilderScreen.js';
import { GameViewCard } from '../../types.js';

function makeBridge() {
  const storage = new ArchiveStorage();
  const artwork = new CardArtworkManager(storage);
  const validator = new CardCompatibilityValidator(storage);
  const bridge = new CardBridge(storage, artwork, validator);
  return { storage, artwork, validator, bridge };
}

function makeValidImportedCard(id = 'play-imported-valid-001'): GameViewCard {
  return {
    id,
    templateId: id,
    name: 'Imported Camera Operator',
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
    avatarGradient: 'from-amber-600 to-amber-900',
    iconName: 'Wrench',
    flavor: 'Valid imported card.',
  };
}

describe('Phase 3C Workstream D — Missing Entry Preservation & Starter Deck Reset', () => {
  test('1. Opening and rendering a deck with missing play-* entries never mutates storage', () => {
    const { bridge } = makeBridge();
    const store = new MemoryKeyValueStore();
    const service = new SavedDeckService(store, true);
    const validImported = makeValidImportedCard('play-imported-valid-001');
    const catalog = [...bridge.getBuiltInCards(), validImported];

    const saved = service.saveDeck({
      id: 'deck_mixed_test',
      name: 'Mixed & Missing Roster',
      cards: [
        { cardId: 'bw-s1-006', quantity: 2 },
        { cardId: 'play-imported-valid-001', quantity: 2 },
        { cardId: 'play-1794936333201-6c73d', quantity: 2 },
      ],
    });
    assert.strictEqual(saved.success, true);
    const rawBefore = store.getItem(SAVED_DECKS_STORAGE_KEY);

    const resolution = service.resolveDeck(service.getDeck('deck_mixed_test')!, catalog);
    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(DeckBuilderScreen, { bridge, deckService: service })
    );

    assert.strictEqual(store.getItem(SAVED_DECKS_STORAGE_KEY), rawBefore);
    assert.strictEqual(resolution.missingEntries.length, 1);
    assert.strictEqual(resolution.missingEntries[0].cardId, 'play-1794936333201-6c73d');
    assert.strictEqual(resolution.resolvedCards.length, 2);
    assert.ok(html.includes('Missing Archive Asset'));
  });

  test('2. Starter deck reset replaces ONLY starter_deck_av_crew and leaves all other saved decks untouched', () => {
    const { bridge } = makeBridge();
    const store = new MemoryKeyValueStore();
    const service = new SavedDeckService(store, true);

    service.saveDeck({
      id: STARTER_DECK_ID,
      name: 'AV Shift Roster (Default)',
      cards: [
        { cardId: 'play-1794936333201-6c73d', quantity: 2 },
        { cardId: 'play-1794936160651-l42m8', quantity: 2 },
      ],
    });
    service.saveDeck({
      id: 'deck_user_other',
      name: 'Other Saved Deck',
      cards: [
        { cardId: 'bw-s1-006', quantity: 2 },
        { cardId: 'play-1794936333201-6c73d', quantity: 1 },
      ],
    });

    service.setActiveDeckId(STARTER_DECK_ID);
    const starterHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(DeckBuilderScreen, { bridge, deckService: service })
    );
    assert.ok(starterHtml.includes('Reset to Current Starter'));

    const nonStarterReset = service.resetStarterDeckToCurrent('deck_user_other');
    assert.strictEqual(nonStarterReset.success, false);

    const resetRes = service.resetStarterDeckToCurrent(STARTER_DECK_ID);
    assert.strictEqual(resetRes.success, true);
    assert.deepStrictEqual(service.getDeck(STARTER_DECK_ID)!.cards, createDefaultStarterDeck().cards);

    assert.deepStrictEqual(service.getDeck('deck_user_other')!.cards, [
      { cardId: 'bw-s1-006', quantity: 2 },
      { cardId: 'play-1794936333201-6c73d', quantity: 1 },
    ]);
  });
});
