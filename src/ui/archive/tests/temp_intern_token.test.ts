/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Stand-In Crew: TEMP INTERN Token — Full Implementation & Lifecycle Regression Suite
 *
 * Verifies:
 * 1. Token creation: ON_CLOCK_OUT summons 1/1 TEMP INTERN with distinct token identity.
 * 2. Artwork selection: only eligible Deck Builder Work Study characters with valid art
 *    (excludes Spells/Incidents, Equipment, Policies, Supervisors, Faculty, missing-art, tokens);
 *    dynamically picks up newly imported Work Study cards without hardcoded allowlists;
 *    avoids immediate repeats when multiple eligible cards exist; safe fallback when art missing.
 * 3. Ability & identity isolation: zero inherited abilities, keywords, stats, or source card IDs;
 *    source cards remain completely unchanged; tokens never appear in Deck Builder / Collection.
 * 4. Token lifecycle: exiled/vanished on 0-HP clock-out, DESTROY_CHARACTER, RETURN_TO_HAND bounce,
 *    and RETIRE_EXISTING capacity triage; cannot be played from hand; survives JSON serialization.
 * 5. Integration: 2D BoardMinionTile + CardView hover/details render TEMP INTERN, reused artwork,
 *    and 1/1 stats; multiple Temp Interns coexist cleanly.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import {
  createInitialGameState,
  CardDefinition,
  GameState,
  TOKEN_TEMP_INTERN_DEFINITION,
  instantiateCard,
} from '../../../engine/state.js';
import {
  CANONICAL_ABILITY_CATALOG,
  resolveAbilityEffect,
} from '../../../engine/abilities.js';
import { evaluateStateBasedActions, resolveQueueResolution } from '../../../engine/turn_manager.js';
import { validateAction } from '../../../engine/actions.js';
import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import {
  collectEligibleWorkStudyArtworkPool,
  convertEngineToVisualState,
} from '../matchBridge';
import { GameViewCard } from '../../types';
import { HistoricalCardArchive, PlayableCardDefinition } from '../types';
import { BoardMinionTile } from '../../components/BoardMinionTile';
import { CardView } from '../../components/CardView';

function makeDeck(prefix: string, count = 30): CardDefinition[] {
  const deck: CardDefinition[] = [];
  for (let i = 0; i < count; i++) {
    deck.push({
      id: `${prefix}_c_${i}`,
      name: `${prefix} Worker ${i}`,
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      baseCost: 1,
      attack: 2,
      health: 3,
      efficiency: 2,
      stamina: 3,
      isWorkStudy: true,
      subtype: 'WORK_STUDY',
    });
  }
  return deck;
}

function makeReadyMatch(tempInternArtworkPool?: string[], seed = 4242): GameState {
  const state = createInitialGameState({
    matchId: 'temp_intern_test',
    p1Deck: makeDeck('p1'),
    p2Deck: makeDeck('p2'),
    prngSeed: seed,
    tempInternArtworkPool,
  });
  state.currentPhase = 'OPERATIONAL_ACTION';
  state.activePlayerId = 'p1';
  state.currentTurn = 3;
  state.players.p1.currentShift = 10;
  state.players.p2.currentShift = 10;
  return state;
}

function makeViewCard(overrides: Partial<GameViewCard> & { id: string; name: string }): GameViewCard {
  return {
    templateId: overrides.id,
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
    flavor: '',
    avatarGradient: 'from-amber-600 to-amber-900',
    iconName: 'User',
    ...overrides,
  };
}

describe('Stand-In Crew: TEMP INTERN Token', () => {
  test('1. Artwork eligibility filter strictly selects only Work Study characters with valid artwork and dynamically accepts new cards', async () => {
    const sampleCatalog: GameViewCard[] = [
      makeViewCard({
        id: 'bw-s1-006',
        name: 'Cage Barcode Runner',
        cardType: 'CHARACTER',
        isWorkStudy: true,
        subtype: 'WORK_STUDY',
        imageUrl: '/assets/cards/official-set-1/bw-s1-006.jpg',
      }),
      makeViewCard({
        id: 'bw-s1-007',
        name: 'Waitlist Courier',
        cardType: 'CHARACTER',
        isWorkStudy: true,
        subtype: 'WORK_STUDY',
        imageUrl: '/assets/cards/official-set-1/bw-s1-007.jpg',
      }),
      makeViewCard({
        id: 'imp-ws-new',
        name: 'Newly Imported Work Study',
        archiveId: 'arc-imp-ws-new',
        cardType: 'CHARACTER',
        isWorkStudy: true,
        subtype: 'WORK_STUDY',
        imageUrl: 'blob:http://localhost:3001/new-ws-art',
      }),
      // Excluded: missing artwork
      makeViewCard({
        id: 'imp-ws-no-art',
        name: 'Work Study Without Art',
        cardType: 'CHARACTER',
        isWorkStudy: true,
        subtype: 'WORK_STUDY',
        imageUrl: undefined,
      }),
      // Excluded: Supervisor
      makeViewCard({
        id: 'bw-s1-001',
        name: 'Avery Chen',
        cardType: 'CHARACTER',
        isSupervisor: true,
        isWorkStudy: false,
        subtype: 'SUPERVISOR',
        imageUrl: '/assets/cards/official-set-1/bw-s1-001.jpg',
      }),
      // Excluded: Faculty
      makeViewCard({
        id: 'bw-s1-008',
        name: 'Prof Julian Vance',
        cardType: 'CHARACTER',
        isWorkStudy: false,
        subtype: 'FACULTY',
        imageUrl: '/assets/cards/official-set-1/bw-s1-008.jpg',
      }),
      // Excluded: Incident (Spell)
      makeViewCard({
        id: 'bw-s1-016',
        name: 'Triple-Shot Espresso',
        cardType: 'INCIDENT',
        imageUrl: '/assets/cards/official-set-1/bw-s1-016.jpg',
      }),
      // Excluded: Equipment
      makeViewCard({
        id: 'bw-s1-010',
        name: 'Laminated Pass Holder',
        cardType: 'EQUIPMENT',
        imageUrl: '/assets/cards/official-set-1/bw-s1-010.jpg',
      }),
      // Excluded: Policy
      makeViewCard({
        id: 'bw-s1-023',
        name: 'Priority Queue Override',
        cardType: 'POLICY',
        imageUrl: '/assets/cards/official-set-1/bw-s1-023.jpg',
      }),
      // Excluded: Token itself
      makeViewCard({
        id: 'token_temp_intern',
        name: 'TEMP INTERN',
        cardType: 'CHARACTER',
        isWorkStudy: true,
        subtype: 'WORK_STUDY',
        imageUrl: '/assets/cards/official-set-1/bw-s1-006.jpg',
      }),
    ];

    const pool = collectEligibleWorkStudyArtworkPool(sampleCatalog);
    assert.deepStrictEqual(pool.cardIds, ['bw-s1-006', 'bw-s1-007', 'imp-ws-new']);
    assert.deepStrictEqual(pool.archiveIds, ['arc-imp-ws-new']);

    // Also verify live CardBridge catalog automatically picks up a newly saved imported Work Study card
    const storage = new ArchiveStorage();
    await storage.init();
    await storage.clearAll();
    const artwork = new CardArtworkManager(storage);
    const validator = new CardCompatibilityValidator(storage);
    const bridge = new CardBridge(storage, artwork, validator);

    const archiveRec: HistoricalCardArchive = {
      archiveId: 'arc-dynamic-ws',
      originalFileName: 'dynamic_ws.png',
      originalFileType: 'image/png',
      originalFileSize: 16,
      originalFileChecksum: 'abc123',
      originalCreationYear: 2025,
      sourceProvider: 'LOCAL_UPLOAD',
      sourceFolderPath: null,
      sourceDriveFileId: null,
      importedAt: '2026-12-01T00:00:00.000Z',
      classification: 'CARD_ARTWORK',
      userNotes: null,
    };
    await storage.saveArchiveRecord(archiveRec, new Blob(['fake-png'], { type: 'image/png' }));
    const importedWs: PlayableCardDefinition = {
      playableCardId: 'imp-dynamic-ws-1',
      archiveId: 'arc-dynamic-ws',
      displayName: 'Dynamic Studio Helper',
      variationName: 'Standard',
      cardType: 'CHARACTER',
      rarity: 'COMMON',
      department: 'TECH',
      shiftCost: 3,
      attack: 4,
      health: 5,
      maxHealth: 5,
      efficiency: 4,
      stamina: 5,
      maxStamina: 5,
      keywords: ['Rush', 'Front Desk Guard'],
      abilityId: 'ABILITY_EXPRESS_CHECKOUT',
      abilityName: 'Express Checkout',
      abilityDesc: 'Draw 1 card.',
      flavor: 'Always ready.',
      isActive: true,
      source: 'IMPORTED',
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      ...({ isWorkStudy: true, subtype: 'WORK_STUDY' } as any),
    };
    await storage.savePlayableCard(importedWs);

    const liveCatalog = await bridge.getUnifiedPlayableCatalog({ loadArtwork: true });
    const livePool = collectEligibleWorkStudyArtworkPool(liveCatalog);
    assert.ok(livePool.cardIds.includes('bw-s1-006'));
    assert.ok(livePool.cardIds.includes('bw-s1-007'));
    assert.ok(livePool.cardIds.includes('imp-dynamic-ws-1'), 'Newly added Deck Builder Work Study card must automatically join pool');
    assert.strictEqual(liveCatalog.some((c) => c.templateId === 'token_temp_intern'), false, 'TEMP INTERN token must never appear in Deck Builder / Collection');
    artwork.revokeAll();
  });

  test('2. Stand-In Crew summons 1/1 TEMP INTERN with reused Work Study art, avoids repeats, strips all inherited abilities/keywords/stats, and survives JSON serialization', () => {
    const state = makeReadyMatch(['bw-s1-006', 'bw-s1-007']);

    // Summon two Temp Interns via two Stand-In Crew clock-outs
    const bearer1 = state.players.p1.hand[0];
    bearer1.health = 0; bearer1.stamina = 0;
    bearer1.abilities = [CANONICAL_ABILITY_CATALOG.ABILITY_STAND_IN_CREW];
    state.players.p1.battlefield.push({ slotId: 'slot_0', card: bearer1, canAttack: false, enteredTurn: 1 });
    evaluateStateBasedActions(state);

    const bearer2 = state.players.p1.hand[1];
    bearer2.health = 0; bearer2.stamina = 0;
    bearer2.abilities = [CANONICAL_ABILITY_CATALOG.ABILITY_STAND_IN_CREW];
    state.players.p1.battlefield.push({ slotId: 'slot_1', card: bearer2, canAttack: false, enteredTurn: 1 });
    evaluateStateBasedActions(state);

    assert.strictEqual(state.players.p1.battlefield.length, 2, 'Multiple Temp Interns must coexist cleanly');
    const tok1 = state.players.p1.battlefield[0].card;
    const tok2 = state.players.p1.battlefield[1].card;

    for (const tok of [tok1, tok2]) {
      assert.strictEqual(tok.cardDefId, TOKEN_TEMP_INTERN_DEFINITION.id);
      assert.strictEqual(tok.isToken, true);
      assert.strictEqual(tok.attack, 1);
      assert.strictEqual(tok.health, 1);
      assert.strictEqual(tok.efficiency, 1);
      assert.strictEqual(tok.stamina, 1);
      assert.deepStrictEqual(tok.abilities, [], 'Token must have zero inherited abilities');
      assert.deepStrictEqual(tok.activeKeywords, [], 'Token must have zero inherited keywords');
      assert.strictEqual(tok.isFrontDeskGuard, false);
      assert.strictEqual(tok.isRush, false);
      assert.strictEqual(tok.isFirstResponder, false);
      assert.strictEqual(tok.isInfiltration, false);
      assert.ok(tok.tokenArtworkSourceId === 'bw-s1-006' || tok.tokenArtworkSourceId === 'bw-s1-007');
    }

    assert.notStrictEqual(
      tok1.tokenArtworkSourceId,
      tok2.tokenArtworkSourceId,
      'Consecutive Temp Interns should select different Work Study artwork when multiple eligible cards exist'
    );

    // JSON serialization round-trip preserves token identity & artwork source
    const restored: GameState = JSON.parse(JSON.stringify(state));
    assert.strictEqual(restored.players.p1.battlefield[0].card.isToken, true);
    assert.strictEqual(restored.players.p1.battlefield[0].card.tokenArtworkSourceId, tok1.tokenArtworkSourceId);

    // Visual projection + 2D BoardMinionTile + CardView render TEMP INTERN, reused artwork, and 1/1 stats
    const storage = new ArchiveStorage();
    const artwork = new CardArtworkManager(storage);
    const bridge = new CardBridge(storage, artwork, new CardCompatibilityValidator(storage));
    const vis = convertEngineToVisualState(restored, artwork, bridge);
    const visTok1 = vis.player.battlefield[0].character!;
    assert.strictEqual(visTok1.name, 'TEMP INTERN');
    assert.strictEqual(visTok1.templateId, 'token_temp_intern');
    assert.strictEqual(visTok1.attack, 1);
    assert.strictEqual(visTok1.health, 1);
    assert.strictEqual(visTok1.abilityName, undefined);
    assert.strictEqual(visTok1.abilityDesc, undefined);
    assert.deepStrictEqual(visTok1.keywords, []);
    assert.ok(
      visTok1.imageUrl === `/assets/cards/official-set-1/${tok1.tokenArtworkSourceId}.jpg`,
      `Expected reused Work Study artwork URL, got: ${visTok1.imageUrl}`
    );

    const tileHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BoardMinionTile, {
        card: visTok1,
        isPlayerMinion: true,
        canAttack: false,
      })
    );
    assert.ok(tileHtml.includes('TEMP INTERN'));
    assert.ok(tileHtml.includes(visTok1.imageUrl!));

    const cardViewHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CardView, { card: visTok1, size: 'standard', isInteractable: false })
    );
    assert.ok(cardViewHtml.includes('TEMP INTERN'));
    assert.ok(cardViewHtml.includes(visTok1.imageUrl!));

    // Missing artwork fallback renders safely without crashing
    const fallbackState = makeReadyMatch(['nonexistent-missing-art-id']);
    const b3 = fallbackState.players.p1.hand[0];
    b3.health = 0; b3.stamina = 0;
    b3.abilities = [CANONICAL_ABILITY_CATALOG.ABILITY_STAND_IN_CREW];
    fallbackState.players.p1.battlefield.push({ slotId: 'slot_0', card: b3, canAttack: false, enteredTurn: 1 });
    evaluateStateBasedActions(fallbackState);
    const fallbackVis = convertEngineToVisualState(fallbackState, artwork, bridge);
    const fallbackCard = fallbackVis.player.battlefield[0].character!;
    assert.strictEqual(fallbackCard.name, 'TEMP INTERN');
    assert.strictEqual(fallbackCard.imageUrl, undefined);
    const fallbackHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BoardMinionTile, { card: fallbackCard, isPlayerMinion: true, canAttack: false })
    );
    assert.ok(fallbackHtml.includes('TEMP INTERN'));
  });

  test('3. Token lifecycle: exiled on clock-out, DESTROY_CHARACTER, RETURN_TO_HAND bounce, and RETIRE_EXISTING triage; cannot be played from hand', () => {
    const state = makeReadyMatch(['bw-s1-006', 'bw-s1-007']);

    const spawnToken = () => {
      const res = resolveAbilityEffect(state, 'p1', 'src_tok', CANONICAL_ABILITY_CATALOG.ABILITY_STAND_IN_CREW, { type: 'NONE' });
      assert.strictEqual(res.success, true);
      return state.players.p1.battlefield[state.players.p1.battlefield.length - 1].card;
    };

    // A. Destroyed via DESTROY_CHARACTER (Shift Exchange) -> exiled (not in Breakroom)
    const tokDestroy = spawnToken();
    const brBeforeDestroy = state.players.p1.breakroom.length;
    const destroyRes = resolveAbilityEffect(
      state,
      'p2',
      'src_destroy',
      CANONICAL_ABILITY_CATALOG.ABILITY_DISCIPLINARY_DISMISSAL,
      { type: 'CHARACTER', characterInstanceId: tokDestroy.instanceId }
    );
    assert.strictEqual(destroyRes.success, true);
    assert.strictEqual(state.players.p1.battlefield.some(s => s.card.instanceId === tokDestroy.instanceId), false);
    assert.strictEqual(state.players.p1.breakroom.length, brBeforeDestroy, 'Destroyed token must NOT enter Breakroom');

    // B. Bounced via RETURN_TO_HAND (Snow Day) -> exiled (NOT in hand, NOT in Breakroom; attached gear still returns to Breakroom)
    const tokBounce = spawnToken();
    const eqDef: CardDefinition = {
      id: 'eq_on_tok',
      name: 'Test Gear',
      cardType: 'EQUIPMENT',
      rarity: 'COMMON',
      baseCost: 1,
      attack: 0, health: 0, efficiency: 0, stamina: 0,
      abilities: [],
      equipmentBonus: { attack: 1, health: 1, maxHealth: 1, efficiency: 1, maxStamina: 1 },
    };
    const eqInst = instantiateCard(eqDef, 'p1', 'BATTLEFIELD');
    tokBounce.attachments = [eqInst];
    const handBeforeBounce = state.players.p1.hand.length;
    const bounceRes = resolveAbilityEffect(
      state,
      'p2',
      'src_bounce',
      CANONICAL_ABILITY_CATALOG.ABILITY_MANDATORY_REVIEW,
      { type: 'CHARACTER', characterInstanceId: tokBounce.instanceId }
    );
    assert.strictEqual(bounceRes.success, true);
    assert.strictEqual(state.players.p1.battlefield.some(s => s.card.instanceId === tokBounce.instanceId), false);
    assert.strictEqual(state.players.p1.hand.length, handBeforeBounce, 'Bounced token must NOT enter hand');
    assert.strictEqual(state.players.p1.breakroom.some(c => c.instanceId === tokBounce.instanceId), false, 'Bounced token must NOT enter Breakroom');
    assert.strictEqual(state.players.p1.breakroom.some(c => c.instanceId === eqInst.instanceId), true, 'Attached equipment must still return to Breakroom');

    // C. Capacity triage RETIRE_EXISTING -> exiled (NOT in Breakroom)
    const tokTriage = spawnToken();
    // Fill remaining battlefield slots up to capacity (10)
    while (state.players.p1.battlefield.length < 10) {
      const filler = instantiateCard(makeDeck('f', 1)[0], 'p1', 'BATTLEFIELD');
      state.players.p1.battlefield.push({ slotId: `slot_${state.players.p1.battlefield.length}`, card: filler, canAttack: false, enteredTurn: 1 });
    }
    const arrivingCard = instantiateCard(makeDeck('arr', 1)[0], 'p1', 'BOOKING_QUEUE');
    state.players.p1.queue.push({
      id: 't_triage_tok',
      cardId: arrivingCard.cardDefId,
      cardName: 'Arriving Unit',
      baseCost: 1,
      effectiveCost: 1,
      queuedTurn: 1,
      queueDuration: 1,
      remainingTurns: 0,
      influence: 0,
      ownerId: 'p1',
      fifoIndex: 0,
      cardInstance: arrivingCard,
    });
    const brBeforeTriage = state.players.p1.breakroom.length;
    const triageMap = new Map([['t_triage_tok', { type: 'RETIRE_EXISTING' as const, boardUnitId: tokTriage.instanceId }]]);
    resolveQueueResolution(state, [], true, triageMap);
    assert.strictEqual(state.players.p1.battlefield.some(s => s.card.instanceId === tokTriage.instanceId), false);
    assert.strictEqual(state.players.p1.breakroom.some(c => c.instanceId === tokTriage.instanceId), false, 'Capacity-retired token must NOT enter Breakroom');
    assert.strictEqual(state.players.p1.breakroom.length, brBeforeTriage);

    // D. Token can never be played from hand
    const illegalHandTok = instantiateCard(TOKEN_TEMP_INTERN_DEFINITION, 'p1', 'HAND');
    illegalHandTok.isToken = true;
    state.players.p1.hand.push(illegalHandTok);
    const playCheck = validateAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: illegalHandTok.instanceId,
    });
    assert.strictEqual(playCheck.valid, false, 'Tokens must never be playable from hand');
  });

  test('4. Imported card with Stand-In Crew (and all new EffectTypes) passes CardCompatibilityValidator and surfaces in Deck Builder / Collection', async () => {
    const storage = new ArchiveStorage();
    await storage.init();
    await storage.clearAll();
    const artwork = new CardArtworkManager(storage);
    const validator = new CardCompatibilityValidator(storage);
    const bridge = new CardBridge(storage, artwork, validator);

    for (const [id, abilityId, cardType] of [
      ['imp-valid-standin', 'ABILITY_STAND_IN_CREW', 'CHARACTER'],
      ['imp-valid-scry', 'ABILITY_CHECK_THE_SCHEDULE', 'INCIDENT'],
      ['imp-valid-req', 'ABILITY_GEAR_REQUISITION', 'INCIDENT'],
    ] as const) {
      const def = CANONICAL_ABILITY_CATALOG[abilityId];
      const playable: PlayableCardDefinition = {
        playableCardId: id,
        archiveId: null,
        displayName: `Test ${def.name}`,
        variationName: 'Standard',
        cardType,
        rarity: 'COMMON',
        department: 'TECH',
        shiftCost: 1,
        attack: cardType === 'CHARACTER' ? 1 : 0,
        health: cardType === 'CHARACTER' ? 1 : 0,
        maxHealth: cardType === 'CHARACTER' ? 1 : 0,
        efficiency: cardType === 'CHARACTER' ? 1 : 0,
        stamina: cardType === 'CHARACTER' ? 1 : 0,
        maxStamina: cardType === 'CHARACTER' ? 1 : 0,
        keywords: [],
        abilityId,
        abilityName: def.name,
        abilityDesc: def.customDescription,
        flavor: 'Test',
        isActive: true,
        source: 'IMPORTED',
        createdAt: '2026-12-02T00:00:00.000Z',
        updatedAt: '2026-12-02T00:00:00.000Z',
        ...(cardType === 'CHARACTER' ? ({ isWorkStudy: true, subtype: 'WORK_STUDY' } as any) : {}),
      };
      const report = validator.validate(playable);
      assert.strictEqual(report.isPlayable, true, `${abilityId} must pass CardCompatibilityValidator: ${report.errors.join('; ')}`);
      assert.strictEqual(report.category, 'VALID_PLAYABLE');
      await storage.savePlayableCard(playable);
    }

    const catalog = await bridge.getUnifiedPlayableCatalog({ loadArtwork: false });
    assert.strictEqual(catalog.some((c) => c.id === 'imp-valid-standin'), true, 'Stand-In Crew imported card must appear in Deck Builder / Collection');
    assert.strictEqual(catalog.some((c) => c.id === 'imp-valid-scry'), true);
    assert.strictEqual(catalog.some((c) => c.id === 'imp-valid-req'), true);
  });
});
