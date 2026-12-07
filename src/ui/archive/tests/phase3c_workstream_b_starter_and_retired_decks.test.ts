/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 3C — Workstream B (Updated for Workstream E Permanent Removal)
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import 'fake-indexeddb/auto';

import { OFFICIAL_SET_1_CARDS } from '../../officialSet1.js';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator.js';
import { CardBridge } from '../cardBridge.js';
import { ArchiveStorage } from '../storage.js';
import { CardArtworkManager } from '../cardArtworkManager.js';
import { validateRosterForMatch } from '../matchBridge.js';
import {
  SavedDeckService,
  MemoryKeyValueStore,
  createDefaultStarterDeck,
  SAVED_DECKS_STORAGE_KEY,
} from '../savedDeckService.js';
import { DeckBuilderScreen, executeDeckDeployment } from '../../screens/DeckBuilderScreen.js';

function makeBridge() {
  const storage = new ArchiveStorage();
  const artwork = new CardArtworkManager(storage);
  const validator = new CardCompatibilityValidator(storage);
  const bridge = new CardBridge(storage, artwork, validator);
  return { storage, artwork, validator, bridge };
}

describe('Phase 3C Workstream B — Starter Deck & Unavailable Saved-Deck Handling', () => {
  test('1. New Official Set 1 starter deck is 30 legal cards, 1 Supervisor (bw-s1-001), and works with 0 imported cards', async () => {
    const { bridge } = makeBridge();
    const starter = createDefaultStarterDeck();
    assert.strictEqual(starter.id, 'starter_deck_av_crew');

    const totalCards = starter.cards.reduce((sum, e) => sum + e.quantity, 0);
    assert.strictEqual(totalCards, 30);

    const set1Ids = new Set(OFFICIAL_SET_1_CARDS.map((c) => c.playableCardId));
    for (const entry of starter.cards) {
      assert.ok(set1Ids.has(entry.cardId));
      assert.ok(entry.quantity >= 1 && entry.quantity <= 2);
    }

    const matchReport = await validateRosterForMatch(starter, bridge);
    assert.strictEqual(matchReport.valid, true, `Starter validation failed: ${matchReport.errors.join(', ')}`);
  });

  test('2. Saved deck with unavailable entries retains IDs without mutating persistence', () => {
    const { bridge } = makeBridge();
    const store = new MemoryKeyValueStore();
    const service = new SavedDeckService(store, true);

    const saved = service.saveDeck({
      id: 'deck_unavailable',
      name: 'Unavailable Roster',
      cards: [
        { cardId: 'dave_maestro', quantity: 1 },
        { cardId: 'bw-s1-006', quantity: 2 },
      ],
    });
    assert.strictEqual(saved.success, true);

    const rawBefore = store.getItem(SAVED_DECKS_STORAGE_KEY);
    const resolution = service.resolveDeck(saved, bridge.getBuiltInCards());
    assert.strictEqual(store.getItem(SAVED_DECKS_STORAGE_KEY), rawBefore);
    assert.strictEqual(resolution.missingEntries.length, 1);
    assert.strictEqual(resolution.missingEntries[0].cardId, 'dave_maestro');
    assert.strictEqual(resolution.resolvedCards.length, 1);
    assert.strictEqual(resolution.isComplete, false);
  });

  test('3. DeckBuilderScreen displays Missing Archive Asset and blocks deploy when entries are missing', () => {
    const { bridge } = makeBridge();
    const store = new MemoryKeyValueStore();
    const service = new SavedDeckService(store, true);

    service.saveDeck({
      id: 'deck_missing_ui',
      name: 'Missing Entries Deck',
      cards: [
        { cardId: 'dave_maestro', quantity: 1 },
        { cardId: 'bw-s1-006', quantity: 2 },
      ],
    });

    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(DeckBuilderScreen, { bridge, deckService: service })
    );
    assert.ok(html.includes('Missing Archive Asset'));

    const loaded = service.getDeck('deck_missing_ui')!;
    const resolution = service.resolveDeck(loaded, bridge.getBuiltInCards());
    const toasts: string[] = [];
    let deployed = false;
    const result = executeDeckDeployment({
      resolution,
      totalDeckCards: resolution.totalCards,
      saveDeck: () => service.saveDeck(loaded),
      onLaunchMatch: () => {
        deployed = true;
      },
      showToast: (m) => toasts.push(m),
    });

    assert.strictEqual(result.deployed, false);
    assert.strictEqual(result.reason, 'MISSING_ENTRIES');
    assert.strictEqual(deployed, false);
    assert.ok(toasts[0]?.includes('missing from archive'));
  });
});
