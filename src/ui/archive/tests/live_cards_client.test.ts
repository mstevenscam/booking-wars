/**
 * LIVE CARDS LOADER & PUBLISHER CLIENT REGRESSION TESTS
 *
 * Verifies:
 * 1. `bootstrapLiveCatalog()` fetches `/api/live-cards`, updates `cardBridge.getStaticPlayableCatalogSync()`,
 *    `cardBridge.getCardByTemplateOrPlayableId()`, `cardBridge.getPermanentImportedPlayableDefinition()`,
 *    `resolveCardArtwork()`, `resolveLiveCardBackArtwork()`, and `validateMultiplayerDeck()`.
 * 2. Draft records and built-in ID collisions (`bw-s1-001`) never leak into player catalogs or overwrite built-in art/defs.
 * 3. `clearLivePublishedCards()` & `clearLiveMultiplayerCards()` restore pristine built-in state cleanly.
 * 4. Offline / HTTP error / SSR (missing `fetch`) safety: resolves `null` silently without throwing.
 * 5. `compressBlobToWebpBase64()` falls back cleanly when Canvas/DOM is unavailable.
 * 6. `LiveCardsPublisherPanel` renders with `archive-live-drops-panel` contract and zero `transition-all`.
 */

import test, { afterEach, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import type { LiveCardRecord, LiveCardsCatalogResponse } from '../../../../worker/src/protocol';
import {
  clearLiveMultiplayerCards,
  isBuiltInMultiplayerCardId,
  validateMultiplayerDeck,
} from '../../../../worker/src/catalog';
import { getArenaHttpBaseUrl } from '../../multiplayer/config';
import {
  clearLiveCardArtworkRegistry,
  resolveCardArtwork,
  resolveLiveCardBackArtwork,
} from '../cardArtworkRegistry';
import { cardBridge } from '../cardBridge';
import { compressBlobToWebpBase64, liveCardClient } from '../liveCardClient';
import type { PlayableCardDefinition } from '../types';
import { LiveCardsPublisherPanel } from '../../components/archive/LiveCardsPublisherPanel';
import {
  resolveGlobalCardAvailability,
  validateDeckAgainstGlobalAvailability,
} from '../../story/storyCardAvailability';
import { getEligibleStoryCardCatalog } from '../../story/storyRandomProgression';

const ORIGINAL_FETCH = globalThis.fetch;
const ORIGINAL_WINDOW = (globalThis as { window?: unknown }).window;
const ORIGINAL_CUSTOM_EVENT = (globalThis as { CustomEvent?: unknown }).CustomEvent;

function makeLivePlayable(id: string, name: string): PlayableCardDefinition {
  return {
    playableCardId: id,
    archiveId: 'arc-remote-only-01',
    displayName: name,
    variationName: 'Live Drop v1',
    cardType: 'CHARACTER',
    rarity: 'RARE',
    department: 'TECH',
    shiftCost: 3,
    attack: 3,
    health: 4,
    maxHealth: 4,
    efficiency: 3,
    stamina: 4,
    maxStamina: 4,
    keywords: ['Rush'],
    abilityId: null,
    abilityName: null,
    abilityDesc: null,
    flavor: 'Deployed live from the Arena archive.',
    isActive: true,
    source: 'IMPORTED',
    createdAt: '2026-12-16T00:00:00.000Z',
    updatedAt: '2026-12-16T00:00:00.000Z',
  };
}

function buildTestDeckWithLiveCard(liveCardId: string) {
  return {
    deckId: 'test-live-deck',
    deckName: 'Live Drop Compliance Mix',
    cards: [
      { cardId: 'bw-s1-002', quantity: 1 },
      { cardId: 'bw-s1-006', quantity: 2 },
      { cardId: 'bw-s1-007', quantity: 2 },
      { cardId: 'bw-s1-008', quantity: 2 },
      { cardId: 'bw-s1-010', quantity: 2 },
      { cardId: 'bw-s1-011', quantity: 2 },
      { cardId: 'bw-s1-012', quantity: 2 },
      { cardId: 'bw-s1-013', quantity: 2 },
      { cardId: 'bw-s1-014', quantity: 2 },
      { cardId: 'bw-s1-015', quantity: 2 },
      { cardId: 'bw-s1-017', quantity: 2 },
      { cardId: 'bw-s1-018', quantity: 2 },
      { cardId: 'bw-s1-019', quantity: 2 },
      { cardId: 'bw-s1-020', quantity: 2 },
      { cardId: 'bw-s1-025', quantity: 1 },
      { cardId: liveCardId, quantity: 2 },
    ],
  };
}

describe('Live Cards Client Loader & Catalog Integration', () => {
  afterEach(() => {
    globalThis.fetch = ORIGINAL_FETCH;
    if (ORIGINAL_WINDOW === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = ORIGINAL_WINDOW;
    }
    if (ORIGINAL_CUSTOM_EVENT === undefined) {
      delete (globalThis as { CustomEvent?: unknown }).CustomEvent;
    } else {
      (globalThis as { CustomEvent?: unknown }).CustomEvent = ORIGINAL_CUSTOM_EVENT;
    }
    cardBridge.clearLivePublishedCards();
    clearLiveMultiplayerCards();
    clearLiveCardArtworkRegistry();
  });

  test('bootstrapLiveCatalog hydrates static catalog, artwork registry, engine conversion, and multiplayer deck validation', async () => {
    const liveCardId = 'live-drop-promo-01';
    const draftCardId = 'live-drop-draft-02';
    const liveRecord: LiveCardRecord = {
      playableCardId: liveCardId,
      packId: 'pack-night-shift',
      definition: makeLivePlayable(liveCardId, 'Night Shift Rigger'),
      frontArtUrl: '/api/live-cards/art/night-shift-front.webp',
      backArtUrl: 'https://cdn.example.com/night-shift-back.webp',
      status: 'PUBLISHED',
      version: 2,
      publishedAt: 1_765_000_000_000,
      updatedAt: 1_765_000_000_000,
    };
    const draftRecord: LiveCardRecord = {
      playableCardId: draftCardId,
      packId: 'pack-night-shift',
      definition: makeLivePlayable(draftCardId, 'Secret Draft Card'),
      frontArtUrl: '/api/live-cards/art/draft-front.webp',
      backArtUrl: null,
      status: 'DRAFT',
      version: 1,
      publishedAt: null,
      updatedAt: 1_765_000_000_000,
    };
    const collidingRecord: LiveCardRecord = {
      playableCardId: 'bw-s1-001',
      packId: null,
      definition: makeLivePlayable('bw-s1-001', 'Hijacked Built-In'),
      frontArtUrl: 'https://evil.example.com/hijack.webp',
      backArtUrl: 'https://evil.example.com/hijack-back.webp',
      status: 'PUBLISHED',
      version: 9,
      publishedAt: 1_765_000_000_000,
      updatedAt: 1_765_000_000_000,
    };

    const mockCatalog: LiveCardsCatalogResponse = {
      catalogVersion: 4,
      packs: [
        {
          packId: 'pack-night-shift',
          name: 'Night Shift Expansion',
          description: 'Live drop wave 1',
          deliveryMode: 'DIRECT',
          status: 'PUBLISHED',
          cardCount: 1,
          publishedAt: 1_765_000_000_000,
          createdAt: 1_765_000_000_000,
          updatedAt: 1_765_000_000_000,
        },
      ],
      cards: [liveRecord, draftRecord, collidingRecord],
    };

    const dispatchedEvents: Array<{ type: string; detail: unknown }> = [];
    class MockCustomEvent {
      public type: string;
      public detail: unknown;
      constructor(type: string, init?: { detail?: unknown }) {
        this.type = type;
        this.detail = init?.detail;
      }
    }
    (globalThis as { CustomEvent?: unknown }).CustomEvent = MockCustomEvent;
    (globalThis as { window?: unknown }).window = {
      dispatchEvent: (ev: { type: string; detail: unknown }) => {
        dispatchedEvents.push({ type: ev.type, detail: ev.detail });
        return true;
      },
    };

    let requestedUrl = '';
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      requestedUrl = String(input);
      return new Response(JSON.stringify({ ok: true, catalog: mockCatalog }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const baselineStaticCount = cardBridge.getStaticPlayableCatalogSync().length;
    const result = await liveCardClient.bootstrapLiveCatalog();

    assert.ok(result, 'bootstrapLiveCatalog must return normalized catalog');
    assert.equal(requestedUrl, `${getArenaHttpBaseUrl()}/api/live-cards`);
    assert.equal(result.catalogVersion, 4);
    assert.equal(dispatchedEvents.length, 1);
    assert.equal(dispatchedEvents[0].type, 'bw-live-catalog-updated');

    // Static catalog includes published non-colliding live card, excludes DRAFT & collision duplicate
    const staticCatalog = cardBridge.getStaticPlayableCatalogSync();
    assert.equal(staticCatalog.length, baselineStaticCount + 1);
    const liveViewCard = staticCatalog.find((c) => c.templateId === liveCardId);
    assert.ok(liveViewCard, 'Published live card must appear in static catalog');
    assert.equal(liveViewCard.name, 'Night Shift Rigger');
    assert.equal(
      staticCatalog.some((c) => c.templateId === draftCardId),
      false,
      'Draft live card must never appear in static catalog'
    );

    // Built-in card remains completely untouched
    const officialBuiltIn = staticCatalog.find((c) => c.templateId === 'bw-s1-001');
    assert.ok(officialBuiltIn);
    assert.notEqual(officialBuiltIn.name, 'Hijacked Built-In');
    assert.equal(
      resolveCardArtwork('bw-s1-001'),
      '/assets/cards/official-set-1/bw-s1-001.jpg'
    );
    assert.equal(resolveLiveCardBackArtwork('bw-s1-001'), null);

    // Live artwork resolves cleanly for front & back
    assert.equal(
      resolveCardArtwork(liveCardId),
      `${getArenaHttpBaseUrl()}/api/live-cards/art/night-shift-front.webp`
    );
    assert.equal(
      resolveLiveCardBackArtwork(liveCardId),
      'https://cdn.example.com/night-shift-back.webp'
    );

    // Bridge lookup & engine conversion for match launch work without IndexedDB
    const lookedUp = await cardBridge.getCardByTemplateOrPlayableId(liveCardId);
    assert.ok(lookedUp);
    assert.equal(lookedUp.name, 'Night Shift Rigger');
    const resolvedPlayable = cardBridge.getPlayableDefinitionById(liveCardId);
    assert.ok(resolvedPlayable);
    const engineDef = cardBridge.convertPlayableToEngineCardDefinition(resolvedPlayable);
    assert.equal(engineDef.id, liveCardId);
    assert.equal(engineDef.attack, 3);
    assert.equal(engineDef.health, 4);

    // Multiplayer deck validator accepts decks containing the live card
    const validation = validateMultiplayerDeck(buildTestDeckWithLiveCard(liveCardId));
    assert.equal(validation.valid, true, `Expected valid deck, got: ${validation.errors.join('; ')}`);
    assert.equal(validation.cardDefinitions.length, 30);
  });

  test('clearLivePublishedCards and clearLiveMultiplayerCards restore pristine built-in state', async () => {
    const liveCardId = 'live-drop-promo-reset';
    cardBridge.setLivePublishedCards([
      {
        playableCardId: liveCardId,
        packId: null,
        definition: makeLivePlayable(liveCardId, 'Temporary Drop'),
        frontArtUrl: 'https://cdn.example.com/temp-front.webp',
        backArtUrl: 'https://cdn.example.com/temp-back.webp',
        status: 'PUBLISHED',
        version: 1,
        publishedAt: 1_765_000_000_000,
        updatedAt: 1_765_000_000_000,
      },
    ]);

    assert.ok(
      cardBridge.getStaticPlayableCatalogSync().some((c) => c.templateId === liveCardId)
    );
    assert.equal(resolveCardArtwork(liveCardId), 'https://cdn.example.com/temp-front.webp');
    assert.equal(resolveLiveCardBackArtwork(liveCardId), 'https://cdn.example.com/temp-back.webp');

    cardBridge.clearLivePublishedCards();
    clearLiveMultiplayerCards();

    assert.equal(
      cardBridge.getStaticPlayableCatalogSync().some((c) => c.templateId === liveCardId),
      false
    );
    assert.equal(resolveCardArtwork(liveCardId), null);
    assert.equal(resolveLiveCardBackArtwork(liveCardId), null);
    assert.equal(isBuiltInMultiplayerCardId('bw-s1-001'), true);
    assert.equal(
      resolveCardArtwork('bw-s1-001'),
      '/assets/cards/official-set-1/bw-s1-001.jpg'
    );

    const validationAfterClear = validateMultiplayerDeck(buildTestDeckWithLiveCard(liveCardId));
    assert.equal(validationAfterClear.valid, false);
  });

  test('bootstrapLiveCatalog degrades silently when offline, HTTP 500, or fetch is unavailable', async () => {
    const baselineCount = cardBridge.getStaticPlayableCatalogSync().length;

    // 1. Network rejection
    globalThis.fetch = (async () => {
      throw new Error('Network offline');
    }) as typeof fetch;
    const offlineRes = await liveCardClient.bootstrapLiveCatalog();
    assert.equal(offlineRes, null);
    assert.equal(cardBridge.getStaticPlayableCatalogSync().length, baselineCount);

    // 2. Server 500
    globalThis.fetch = (async () =>
      new Response('Internal Error', { status: 500 })) as typeof fetch;
    const errorRes = await liveCardClient.bootstrapLiveCatalog();
    assert.equal(errorRes, null);

    // 3. SSR / missing fetch
    (globalThis as { fetch?: unknown }).fetch = undefined;
    const ssrRes = await liveCardClient.bootstrapLiveCatalog();
    assert.equal(ssrRes, null);
  });

  test('compressBlobToWebpBase64 falls back cleanly when Canvas/DOM is unavailable', async () => {
    const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 42, 99]);
    const blob = new Blob([bytes], { type: 'image/png' });
    const compressed = await compressBlobToWebpBase64(blob);

    assert.equal(compressed.contentType, 'image/png');
    assert.equal(compressed.byteSize, bytes.byteLength);
    assert.equal(
      compressed.base64,
      Buffer.from(bytes).toString('base64')
    );
  });

  test('LiveCardsPublisherPanel renders cleanly in SSR and obeys Arena DS styling rules', () => {
    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(LiveCardsPublisherPanel, {
        localPlayableCards: [],
      })
    );
    assert.ok(html.includes('data-testid="archive-live-drops-panel"'));
    assert.ok(html.includes('Live Drops Admin Key Required'));

    const panelPath = path.resolve(
      process.cwd(),
      'src/ui/components/archive/LiveCardsPublisherPanel.tsx'
    );
    const source = fs.readFileSync(panelPath, 'utf8');
    assert.ok(!source.includes('transition-all'), 'Must never use transition-all');
  });

  test('Slot-Machine-unlocked / live published cards are immediately unlocked in Deck Builder and exempt from Story Mode locks', async () => {
    const slotLiveCardId = 'play-slot-prize-live-001';
    const liveDef = makeLivePlayable(slotLiveCardId, 'Slot Prize Card');
    const record: LiveCardRecord = {
      playableCardId: slotLiveCardId,
      packId: 'pack-slot-drop',
      definition: liveDef,
      frontArtUrl: 'https://worker.example/api/live-cards/art/asset-slot-front',
      backArtUrl: null,
      status: 'PUBLISHED',
      version: 1,
      publishedAt: 1_700_000_000_000,
      updatedAt: 1_700_000_000_000,
    };

    const payload: LiveCardsCatalogResponse = {
      catalogVersion: 2,
      packs: [],
      cards: [record],
    };

    globalThis.fetch = async (input) => {
      const url = String(input);
      if (url.endsWith('/api/live-cards')) {
        return new Response(JSON.stringify({ ok: true, catalog: payload }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response('Not Found', { status: 404 });
    };

    await liveCardClient.bootstrapLiveCatalog();

    // Even with zero Story campaign progress (progressOverride: null), the Slot-won card is immediately unlocked
    const availability = resolveGlobalCardAvailability({ progressOverride: null });
    assert.equal(availability.isCardUnlocked(slotLiveCardId), true);
    assert.equal(availability.eligibleSet.has(slotLiveCardId), false);
    assert.equal(availability.lockedCardIds.includes(slotLiveCardId), false);

    const validation = validateDeckAgainstGlobalAvailability(
      [{ cardId: slotLiveCardId, quantity: 2 }],
      availability
    );
    assert.equal(validation.valid, true, validation.errors.join('; '));
    assert.deepEqual(validation.lockedCardIds, []);

    const storyPool = getEligibleStoryCardCatalog();
    assert.equal(
      storyPool.some((c) => (c.templateId || c.id) === slotLiveCardId),
      false,
      'Live / Slot Machine cards must not leak into Story Mode progression pool'
    );
  });
});
