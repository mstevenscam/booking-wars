/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * New Game Difficulty & Battlefield Arena Configuration Test Suite (P1)
 *
 * Verifies:
 * 1. All 6 AI difficulty tiers are defined, distinct, selectable, and default to TECHNOLOGIST (Level 3).
 * 2. Selected difficulty correctly configures LiveGameController and VisualGameState.
 * 3. All 3 Battlefield themes + RANDOM option are supported and default to RANDOM.
 * 4. RANDOM resolves exactly ONCE at match launch to a concrete theme (FILM_STUDIO, RENTAL_CENTRE, or CHRISTMAS_FANTASY).
 * 5. Battlefield theme remains persistent across turns, phases, and state updates (no mid-match re-randomization).
 * 6. Explicitly selected battlefield is preserved and never overridden.
 * 7. executeAppLaunchMatch applies default parameters correctly.
 * 8. MainMenuScreen renders prominent "Start a New Game" action and modal selections.
 */

import 'fake-indexeddb/auto';
import { describe, test } from 'node:test';
import assert from 'node:assert';
import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { cardBridge } from '../cardBridge.js';
import { ArchiveStorage } from '../storage.js';
import { CardArtworkManager } from '../cardArtworkManager.js';
import {
  LiveGameController,
  executeAppLaunchMatch,
  STANDARD_COMPLIANCE_ROSTER_SPEC,
} from '../matchBridge.js';
import {
  AIDifficulty,
  BattlefieldTheme,
} from '../../types.js';
import { AI_DIFFICULTY_PROFILES } from '../aiOpponent.js';
import { buildRandomLegalPlayerDeck } from '../aiDeckBuilder.js';
import { MemoryKeyValueStore, SavedDeckService, savedDeckService } from '../savedDeckService.js';
import { MainMenuScreen } from '../../screens/MainMenuScreen.js';

describe('P1 New Game Difficulty & Battlefield Arena Configuration Suite', () => {
  const storage = new ArchiveStorage();
  const artworkManager = new CardArtworkManager(storage);

  const ALL_DIFFICULTIES: AIDifficulty[] = [
    'FIRST_YEAR',
    'WORK_STUDY',
    'TECHNOLOGIST',
    'COORDINATOR',
    'DEPARTMENT_HEAD',
    'THESIS_DEFENCE',
  ];

  const ALL_BATTLEFIELDS: BattlefieldTheme[] = [
    'FILM_STUDIO',
    'RENTAL_CENTRE',
    'CHRISTMAS_FANTASY',
  ];

  function getTestValidDeck() {
    return {
      id: 'test_valid_roster_30',
      name: 'Tournament Legal Compliance Roster',
      cards: STANDARD_COMPLIANCE_ROSTER_SPEC.map(e => ({
        cardId: e.templateId,
        quantity: e.count,
      })),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  // =========================================================================
  // SECTION 1: AI DIFFICULTY CONFIGURATION
  // =========================================================================
  describe('1. AI Difficulty Profiles & Controller Integration', () => {

    test('1.1 All 6 difficulty profiles exist with distinct tactical parameters', () => {
      for (const diff of ALL_DIFFICULTIES) {
        const profile = AI_DIFFICULTY_PROFILES[diff];
        assert.ok(profile, `Profile for ${diff} must exist`);
        assert.strictEqual(typeof profile.level, 'number');
        assert.strictEqual(typeof profile.name, 'string');
        assert.strictEqual(typeof profile.description, 'string');
        assert.strictEqual(typeof profile.lookaheadDepth, 'number');
        assert.strictEqual(typeof profile.tradeEvaluationThreshold, 'number');
      }

      // Check progression: Level 1 has lowest threshold (-10), Level 6 has highest threshold (3)
      assert.ok(
        AI_DIFFICULTY_PROFILES.THESIS_DEFENCE.tradeEvaluationThreshold >
        AI_DIFFICULTY_PROFILES.FIRST_YEAR.tradeEvaluationThreshold
      );
      assert.ok(
        AI_DIFFICULTY_PROFILES.THESIS_DEFENCE.lookaheadDepth >=
        AI_DIFFICULTY_PROFILES.FIRST_YEAR.lookaheadDepth
      );
    });

    test('1.2 Default difficulty is TECHNOLOGIST (Level 3 Baseline)', () => {
      const controller = new LiveGameController(cardBridge, storage, artworkManager);
      assert.strictEqual(controller.getDifficulty(), 'TECHNOLOGIST');
      assert.strictEqual(AI_DIFFICULTY_PROFILES.TECHNOLOGIST.level, 3);
      controller.dispose();
    });

    test('1.3 Selected difficulty applies to LiveGameController and VisualGameState', async () => {
      const controller = new LiveGameController(cardBridge, storage, artworkManager);
      const deck = getTestValidDeck();

      for (const diff of ALL_DIFFICULTIES) {
        const result = await controller.startMatchWithRosters(deck, undefined, {
          difficulty: diff,
        });
        assert.strictEqual(result.success, true);
        assert.strictEqual(controller.getDifficulty(), diff);
        assert.strictEqual(controller.getState().difficulty, diff);
      }
      controller.dispose();
    });
  });

  // =========================================================================
  // SECTION 2: BATTLEFIELD ARENA CONFIGURATION
  // =========================================================================
  describe('2. Battlefield Arena Themes & Random Resolution', () => {

    test('2.1 Explicit battlefield theme selection is honored and saved', async () => {
      const controller = new LiveGameController(cardBridge, storage, artworkManager);
      const deck = getTestValidDeck();

      for (const theme of ALL_BATTLEFIELDS) {
        const result = await controller.startMatchWithRosters(deck, undefined, {
          battlefield: theme,
        });
        assert.strictEqual(result.success, true);
        assert.strictEqual(controller.getBattlefield(), theme);
        assert.strictEqual(controller.getState().battlefieldTheme, theme);
      }
      controller.dispose();
    });

    test('2.2 RANDOM battlefield resolves to a valid theme exactly ONCE at match launch', async () => {
      const controller = new LiveGameController(cardBridge, storage, artworkManager);
      const deck = getTestValidDeck();

      const result = await controller.startMatchWithRosters(deck, undefined, {
        battlefield: 'RANDOM',
      });

      assert.strictEqual(result.success, true);
      const resolvedTheme = controller.getBattlefield();
      assert.ok(
        ALL_BATTLEFIELDS.includes(resolvedTheme),
        `Resolved theme must be one of the 3 valid arenas, received: ${resolvedTheme}`
      );
      assert.strictEqual(controller.getState().battlefieldTheme, resolvedTheme);

      // Verify persistence: subsequent phase advances or syncs do NOT re-randomize
      controller.advancePhase();
      assert.strictEqual(
        controller.getBattlefield(),
        resolvedTheme,
        'Battlefield must remain constant after phase advance'
      );
      assert.strictEqual(
        controller.getState().battlefieldTheme,
        resolvedTheme,
        'Visual state battlefield theme must remain constant after phase advance'
      );

      controller.dispose();
    });

    test('2.3 executeAppLaunchMatch defaults difficulty to TECHNOLOGIST and battlefield to RANDOM', async () => {
      const controller = new LiveGameController(cardBridge, storage, artworkManager);
      const isDeployingRef = { current: false };

      const memStore = new MemoryKeyValueStore();
      const deckService = new SavedDeckService(memStore, false);
      const validDeck = getTestValidDeck();
      const saveRes = deckService.saveDeck({ name: validDeck.name, cards: validDeck.cards });
      deckService.setActiveDeckId(saveRes.id);

      let launchedSuccess = false;
      const launchResult = await executeAppLaunchMatch({
        isDeployingRef,
        controller,
        deckService,
        skipGlobalUnlockCheck: true,
        onSuccess: () => { launchedSuccess = true; },
      });

      assert.strictEqual(launchResult.success, true);
      assert.strictEqual(launchedSuccess, true);
      assert.strictEqual(controller.getDifficulty(), 'TECHNOLOGIST');
      assert.ok(ALL_BATTLEFIELDS.includes(controller.getBattlefield()));

      controller.dispose();
    });
  });

  // =========================================================================
  // SECTION 3: MAIN MENU UI INTEGRATION
  // =========================================================================
  describe('3. MainMenuScreen Presentation & Selection Flow', () => {

    test('3.1 MainMenuScreen renders prominent "Start a New Game" action', () => {
      const html = ReactDOMServer.renderToStaticMarkup(
        React.createElement(MainMenuScreen, {
          onNavigate: () => {},
          playerMorale: 30,
          opponentMorale: 30,
          turnNumber: 1,
          isLiveMatchActive: false,
          currentDifficulty: 'TECHNOLOGIST',
          currentBattlefield: 'RANDOM',
        })
      );

      assert.ok(html.includes('Start a New Game'), 'Must render Start a New Game button');
      assert.ok(!html.includes('Resume Current Shift'), 'Must not render Resume button when match is inactive');
    });

    test('3.2 MainMenuScreen renders "Resume Current Shift" only when a live match is active', () => {
      const html = ReactDOMServer.renderToStaticMarkup(
        React.createElement(MainMenuScreen, {
          onNavigate: () => {},
          playerMorale: 25,
          opponentMorale: 28,
          turnNumber: 3,
          isLiveMatchActive: true,
          currentDifficulty: 'COORDINATOR',
          currentBattlefield: 'CHRISTMAS_FANTASY',
        })
      );

      assert.ok(html.includes('Start a New Game'), 'Must still offer Start a New Game');
      assert.ok(html.includes('Resume Battlefield Shift'), 'Must render Resume Battlefield Shift when match is active');
    });

    test('3.3 Start a New Game modal renders compact deck & difficulty dropdowns, Build a New Deck button, and 4 battlefield picture buttons', () => {
      const html = ReactDOMServer.renderToStaticMarkup(
        React.createElement(MainMenuScreen, {
          onNavigate: () => {},
          playerMorale: 30,
          opponentMorale: 30,
          turnNumber: 1,
          isLiveMatchActive: false,
          currentDifficulty: 'TECHNOLOGIST',
          currentBattlefield: 'FILM_STUDIO',
          initialLaunchModalOpen: true,
        })
      );

      // Section 1: Roster Selection (Card Deck Selection) dropdown + Random Legal Deck pinned at top in yellow + Build a New Deck button
      assert.ok(html.includes('(Card Deck Selection)'), 'Must include (Card Deck Selection) label');
      assert.ok(html.includes('data-testid="new-game-deck-select"'), 'Must render deck dropdown');
      assert.ok(html.includes('data-testid="new-game-deck-option-random"'), 'Must render Random Legal Deck option');
      assert.ok(html.includes('Random Legal Deck (Auto-Balanced — 30 cards)'), 'Must include Random Legal Deck label');
      assert.ok(html.includes('sticky top-0') && html.includes('text-yellow-300'), 'Random Legal Deck must be pinned at top in yellow');
      assert.ok(
        html.indexOf('data-testid="new-game-deck-option-random"') <
          html.indexOf('data-testid="new-game-deck-option-starter"'),
        'Random Legal Deck must appear at the very top of the dropdown'
      );
      assert.ok(html.includes('data-testid="new-game-build-deck-btn"'), 'Must render Build a New Deck button');
      assert.ok(html.includes('Build a New Deck'));

      // Section 2: Difficulty dropdown (Level — Name) + concise description
      assert.ok(html.includes('data-testid="new-game-difficulty-select"'), 'Must render difficulty dropdown');
      assert.ok(html.includes('Level 1 — First Year'));
      assert.ok(html.includes('Level 6 — Thesis Defence'));
      assert.ok(html.includes('data-testid="new-game-difficulty-desc"'));

      // Section 3: 4 Battlefield picture buttons + cute description
      for (const id of ['RANDOM', 'FILM_STUDIO', 'RENTAL_CENTRE', 'CHRISTMAS_FANTASY']) {
        assert.ok(html.includes(`data-testid="new-game-battlefield-${id}"`), `Missing battlefield button ${id}`);
      }
      assert.ok(html.includes('data-testid="new-game-battlefield-desc"'));
      assert.ok(html.includes('Quiet on set!'));
    });

    test('3.4 buildRandomLegalPlayerDeck builds a balanced, legal 30-card deck without mutating saved decks', () => {
      const catalog = cardBridge.getBuiltInCards();
      const decksBefore = JSON.stringify(savedDeckService.getAllDecks());

      const deckA = buildRandomLegalPlayerDeck(catalog, 1001);
      const deckB = buildRandomLegalPlayerDeck(catalog, 2002);

      for (const deck of [deckA, deckB]) {
        const report = savedDeckService.resolveDeck(deck, catalog);
        assert.strictEqual(report.isComplete, true, `Random deck must be legal/complete: ${report.errors.join(', ')}`);
        assert.strictEqual(report.totalCards, 30, 'Random deck must have exactly 30 cards');
        assert.strictEqual(report.errors.length, 0, 'Random deck must have zero validation errors');
        for (const entry of deck.cards) {
          assert.ok(entry.quantity >= 1 && entry.quantity <= 2, `Copy limit violated for ${entry.cardId}: ${entry.quantity}`);
        }
      }

      // Different seeds produce varied deck compositions
      const sigA = JSON.stringify(deckA.cards);
      const sigB = JSON.stringify(deckB.cards);
      assert.notStrictEqual(sigA, sigB, 'Different seeds should produce varied random legal decks');

      // Saved decks remain completely untouched
      assert.strictEqual(JSON.stringify(savedDeckService.getAllDecks()), decksBefore);
    });
  });
});
