/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stage 8 Gate 2 — Clean-Profile Default Starter Deck & Zero-Imported-Card Verification
 *
 * Verifies:
 * a) SavedDeckService on clean empty storage creates `starter_deck_av_crew` with 30 total cards,
 *    1 Supervisor, 29 non-Supervisors, >= 15 unique non-Supervisors, and <= 2 copies of every
 *    non-Supervisor card.
 * b) validateRosterForMatch(starterDeck, cardBridge, emptyStorage) returns valid: true,
 *    totalCards: 30, supervisorCount: 1, errors.length === 0, resolvedDeckDefs.length === 30.
 * c) executeAppLaunchMatch / LiveGameController.startMatchWithRosters(starterDeck) succeeds
 *    in a 0-imported-card environment (across clean DIFFICULTY levels e.g. TECHNOLOGIST),
 *    producing legal 30-card manifests for both P1 and AI P2 (allPassed: true) and playable Turn 1 state.
 * d) Corruption recovery on corrupt JSON still preserves the corrupt payload in getRecoveryBackups()
 *    and falls back to the legal 30-card starter deck; pre-existing saved decks in storage are never
 *    deleted or overwritten when initializing SavedDeckService.
 */

import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { indexedDB as fakeIDB } from 'fake-indexeddb';

// Ensure indexedDB is globally available in Node.js test runner
(globalThis as any).indexedDB = fakeIDB;

import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import {
  SavedDeckService,
  MemoryKeyValueStore,
  createDefaultStarterDeck,
  SAVED_DECKS_STORAGE_KEY,
  SAVED_DECKS_SCHEMA_VERSION,
} from '../savedDeckService';
import {
  validateRosterForMatch,
  LiveGameController,
  executeAppLaunchMatch,
} from '../matchBridge';
import { OFFICIAL_CARD_ARTWORK, resolveCardArtwork } from '../cardArtworkRegistry';
import { cardBridge as __officialBridge } from "../cardBridge.js";
const CARD_LIBRARY = __officialBridge.getBuiltInCards();
import type { AIDifficulty } from '../../types';

describe('Stage 8 Gate 2 — Clean-Profile Starter Deck & Zero-Import Launch Compliance', () => {
  let emptyStorage: ArchiveStorage;
  let artworkManager: CardArtworkManager;
  let validator: CardCompatibilityValidator;
  let bridge: CardBridge;
  let memoryStore: MemoryKeyValueStore;
  let deckService: SavedDeckService;

  beforeEach(async () => {
    emptyStorage = new ArchiveStorage();
    await emptyStorage.init();
    await emptyStorage.clearAll();

    artworkManager = new CardArtworkManager(emptyStorage);
    validator = new CardCompatibilityValidator(emptyStorage);
    bridge = new CardBridge(emptyStorage, artworkManager, validator);

    memoryStore = new MemoryKeyValueStore();
    deckService = new SavedDeckService(memoryStore, true);
  });

  afterEach(() => {
    artworkManager.revokeAll();
  });

  test('a) SavedDeckService on clean empty storage creates legal 30-card starter_deck_av_crew', async () => {
    // Verify 0 imported playable cards in IndexedDB
    const importedPlayables = await emptyStorage.getAllPlayableCards();
    assert.strictEqual(importedPlayables.length, 0);

    const decks = deckService.getAllDecks();
    assert.strictEqual(decks.length, 1);

    const starterDeck = decks[0];
    assert.strictEqual(starterDeck.id, 'starter_deck_av_crew');
    assert.strictEqual(starterDeck.name, 'AV Shift Roster (Default)');
    assert.strictEqual(deckService.getActiveDeckId(), 'starter_deck_av_crew');

    const builtInCatalog = bridge.getBuiltInCards();
    const resolution = deckService.resolveDeck(starterDeck, builtInCatalog);

    let totalCards = 0;
    let supervisorCount = 0;
    let nonSupervisorCount = 0;
    const uniqueNonSupervisors = new Set<string>();

    for (const entry of starterDeck.cards) {
      const builtIn = bridge.getBuiltInCard(entry.cardId);
      assert.ok(builtIn, `Starter deck card '${entry.cardId}' must be an official built-in card`);
      totalCards += entry.quantity;

      if (builtIn.rarity === 'SUPERVISOR') {
        supervisorCount += entry.quantity;
        assert.strictEqual(entry.quantity, 1, 'Supervisor entry must have quantity 1');
      } else {
        nonSupervisorCount += entry.quantity;
        uniqueNonSupervisors.add(entry.cardId);
        assert.ok(
          entry.quantity >= 1 && entry.quantity <= 2,
          `Non-supervisor '${entry.cardId}' must have <= 2 copies (found ${entry.quantity})`
        );
      }
    }

    assert.strictEqual(totalCards, 30);
    assert.strictEqual(supervisorCount, 1);
    assert.strictEqual(nonSupervisorCount, 29);
    assert.strictEqual(uniqueNonSupervisors.size, 16);
    assert.ok(uniqueNonSupervisors.size >= 15);

    assert.strictEqual(resolution.totalCards, 30);
    assert.strictEqual(resolution.supervisorCount, 1);
    assert.strictEqual(resolution.isValidSize, true);
    assert.strictEqual(resolution.isComplete, true);
    assert.strictEqual(resolution.missingEntries.length, 0);
    assert.strictEqual(resolution.copyLimitsExceeded.length, 0);
    assert.strictEqual(resolution.errors.length, 0);
  });

  test('b) validateRosterForMatch(starterDeck, cardBridge, emptyStorage) passes with 30 resolved definitions', async () => {
    const starterDeck = deckService.getActiveDeck();
    assert.ok(starterDeck);

    const report = await validateRosterForMatch(starterDeck, bridge, emptyStorage);
    assert.strictEqual(report.valid, true);
    assert.strictEqual(report.totalCards, 30);
    assert.strictEqual(report.supervisorCount, 1);
    assert.strictEqual(report.errors.length, 0);
    assert.strictEqual(report.missingCardIds.length, 0);
    assert.strictEqual(report.draftCardIds.length, 0);
    assert.ok(report.resolvedDeckDefs);
    assert.strictEqual(report.resolvedDeckDefs.length, 30);
  });

  test('c) executeAppLaunchMatch and LiveGameController.startMatchWithRosters succeed in a 0-imported-card environment', async () => {
    const starterDeck = deckService.getActiveDeck();
    assert.ok(starterDeck);

    const controller = new LiveGameController(bridge, emptyStorage, artworkManager);
    const difficulties: AIDifficulty[] = ['FIRST_YEAR', 'TECHNOLOGIST', 'THESIS_DEFENCE'];

    for (const difficulty of difficulties) {
      const isDeployingRef = { current: false };
      let launchSucceeded = false;
      let launchError: { title: string; errors: string[] } | null = null;

      const launchRes = await executeAppLaunchMatch({
        isDeployingRef,
        deckOrId: starterDeck.id,
        deckService,
        controller,
        difficulty,
        battlefield: 'FILM_STUDIO',
        onSuccess: () => {
          launchSucceeded = true;
        },
        onError: (err) => {
          launchError = err;
        },
      });

      assert.strictEqual(launchRes.executed, true);
      assert.strictEqual(launchRes.success, true, `Launch failed on ${difficulty}: ${launchRes.error}`);
      assert.strictEqual(launchSucceeded, true);
      assert.strictEqual(launchError, null);

      const manifests = controller.getLastMatchManifests();
      assert.ok(manifests, 'Match manifests must be captured');

      // Player 1 manifest assertions
      assert.strictEqual(manifests.p1.deckId, 'starter_deck_av_crew');
      assert.strictEqual(manifests.p1.totalCards, 30);
      assert.strictEqual(manifests.p1.supervisorCount, 1);
      assert.strictEqual(manifests.p1.nonSupervisorCount, 29);
      assert.ok(manifests.p1.uniqueNonSupervisorCount >= 15);
      assert.strictEqual(manifests.p1.importedCardCount, 0);
      assert.strictEqual(manifests.p1.officialCardCount, 30);
      assert.strictEqual(manifests.p1.legalityChecks.allPassed, true);

      // AI Player 2 manifest assertions
      assert.strictEqual(manifests.p2.totalCards, 30);
      assert.strictEqual(manifests.p2.supervisorCount, 1);
      assert.strictEqual(manifests.p2.nonSupervisorCount, 29);
      assert.ok(manifests.p2.uniqueNonSupervisorCount >= 15);
      assert.strictEqual(manifests.p2.importedCardCount, 0);
      assert.strictEqual(manifests.p2.officialCardCount, 30);
      assert.strictEqual(manifests.p2.legalityChecks.allPassed, true);

      // Playable Turn 1 state verification
      const engineState = controller.getEngineState();
      assert.ok(engineState);
      assert.strictEqual(engineState.status, 'ACTIVE');
      assert.strictEqual(engineState.currentTurn, 1);
      assert.strictEqual(engineState.activePlayerId, 'p1');
      assert.ok(engineState.players.p1.hand.length > 0);
      assert.strictEqual(
        engineState.players.p1.hand.length + engineState.players.p1.deck.length,
        30
      );
      assert.strictEqual(
        engineState.players.p2.hand.length + engineState.players.p2.deck.length,
        30
      );

      const visualState = controller.getState();
      assert.strictEqual(visualState.turnNumber, 1);
      assert.strictEqual(visualState.isMatchFinished, false);
    }

    controller.dispose();
  });

  test('d) corruption recovery preserves corrupt payload and falls back to legal 30-card starter deck; pre-existing decks are never overwritten', async () => {
    // 1. Corrupt JSON recovery
    const corruptStore = new MemoryKeyValueStore();
    const corruptJson = '{ "version": 1, "decks": [CORRUPT_PAYLOAD_GATE_2';
    corruptStore.setItem(SAVED_DECKS_STORAGE_KEY, corruptJson);

    const recoveredService = new SavedDeckService(corruptStore, true);
    const recoveredDecks = recoveredService.getAllDecks();

    assert.strictEqual(recoveredDecks.length, 1);
    assert.strictEqual(recoveredDecks[0].id, 'starter_deck_av_crew');

    const backups = recoveredService.getRecoveryBackups();
    assert.strictEqual(backups.length, 1);
    assert.strictEqual(backups[0].reason, 'CORRUPT_JSON');
    assert.strictEqual(backups[0].rawContent, corruptJson);

    const report = await validateRosterForMatch(recoveredDecks[0], bridge, emptyStorage);
    assert.strictEqual(report.valid, true);
    assert.strictEqual(report.totalCards, 30);
    assert.strictEqual(report.supervisorCount, 1);

    // 2. Pre-existing saved decks in storage are never deleted or overwritten
    const existingStore = new MemoryKeyValueStore();
    const customSavedDeck = {
      id: 'user_custom_tournament_deck',
      name: 'User Custom Saved Deck',
      cards: createDefaultStarterDeck().cards,
      createdAt: '2026-11-20T10:00:00.000Z',
      updatedAt: '2026-11-20T10:00:00.000Z',
    };
    const existingPayload = {
      version: SAVED_DECKS_SCHEMA_VERSION,
      activeDeckId: customSavedDeck.id,
      decks: [customSavedDeck],
      savedAt: '2026-11-20T10:00:00.000Z',
    };
    existingStore.setItem(SAVED_DECKS_STORAGE_KEY, JSON.stringify(existingPayload));

    const serviceWithExisting = new SavedDeckService(existingStore, true);
    const loadedDecks = serviceWithExisting.getAllDecks();

    assert.strictEqual(loadedDecks.length, 1);
    assert.strictEqual(loadedDecks[0].id, 'user_custom_tournament_deck');
    assert.strictEqual(loadedDecks[0].name, 'User Custom Saved Deck');
    assert.strictEqual(serviceWithExisting.getActiveDeckId(), 'user_custom_tournament_deck');
    assert.strictEqual(serviceWithExisting.getRecoveryBackups().length, 0);
  });
});

describe('Stage 8 Gate 3 — Official Card Artwork & Registry Resolution Contract', () => {
  test('a) all 26 Official Set 1 cards resolve consistently and retired legacy IDs return null', () => {
    assert.strictEqual(CARD_LIBRARY.length, 26);
    for (const key of Object.keys(OFFICIAL_CARD_ARTWORK)) {
      assert.ok(key.startsWith('bw-s1-'), `Only Official Set 1 keys permitted (found '${key}')`);
    }

    for (const card of CARD_LIBRARY) {
      assert.strictEqual(
        resolveCardArtwork(card.templateId),
        resolveCardArtwork(card.id),
        `resolveCardArtwork must be consistent between templateId and id for '${card.id}'`
      );
    }

    for (const retiredId of [
      'dave_maestro',
      'maya_warden',
      'broadcast_camera',
      'admin_walkie_talkie',
      'coffee_spill',
      'c_stand_forest',
      'bw-c-001',
      'bw-c-009',
    ]) {
      assert.strictEqual(
        resolveCardArtwork(retiredId),
        null,
        `Retired legacy ID '${retiredId}' must not resolve in OFFICIAL_CARD_ARTWORK`
      );
    }
  });

  test('b) registered Official Set 1 artwork paths resolve dynamically while unregistered cards fall back to null', () => {
    assert.strictEqual(resolveCardArtwork('bw-s1-001'), '/assets/cards/official-set-1/bw-s1-001.jpg');
    assert.strictEqual(resolveCardArtwork('  BW-S1-001 '), '/assets/cards/official-set-1/bw-s1-001.jpg');
    assert.strictEqual(resolveCardArtwork('bw-s1-006'), null);
  });

  test('c) explicit custom imageUrl (physical scan) takes priority over unregistered and registered entries', () => {
    const customScanUrl = 'blob:http://localhost:3001/physical-scan-override-001';
    for (const cardId of ['bw-s1-001', 'bw-s1-002', 'bw-s1-007', 'play-imported-001']) {
      assert.strictEqual(
        resolveCardArtwork(cardId, customScanUrl),
        customScanUrl,
        `Explicit imageUrl must take priority for '${cardId}'`
      );
    }
  });
});

