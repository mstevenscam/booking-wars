/**
 * BOOKING WARS — Lil Blizz Native Secret Cards Verification Suite
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import 'fake-indexeddb/auto';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import {
  SECRET_CARDS,
  SECRET_CARD_ARTWORK_PATHS,
  SECRET_CARD_AUDIO_PATHS,
  SECRET_CARD_ID,
  SECRET_CARD_IDS,
  isSecretCardId,
} from '../../secretCards';
import {
  MemorySecretStore,
  SECRET_CARDS_STORAGE_KEY,
  SecretCardUnlockService,
  secretCardUnlockService,
} from '../../secretCardUnlockService';
import {
  BUILT_IN_CARD_IDS,
  CardCompatibilityValidator,
} from '../cardCompatibilityValidator';
import { resolveCardArtwork } from '../cardArtworkRegistry';
import { CardBridge } from '../cardBridge';
import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import {
  LiveGameController,
  executeAppLaunchMatch,
  validateRosterForMatch,
} from '../matchBridge';
import { MemoryKeyValueStore, SAVED_DECKS_STORAGE_KEY, SavedDeck, SavedDeckService } from '../savedDeckService';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import { CANONICAL_ABILITY_CATALOG, dispatchTriggers, resolveAbilityEffect } from '../../../engine/abilities.js';
import {
  CardDefinition,
  TOKEN_TEMP_INTERN_DEFINITION,
  createInitialGameState,
  instantiateCard,
} from '../../../engine/state.js';
import { evaluateStateBasedActions } from '../../../engine/turn_manager.js';
import {
  FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
  MemoryStoryStore,
  StoryProgressService,
  createInitialRandomProgressionState,
  getEligibleStoryCardCatalog,
  resolveGlobalCardAvailability,
  validateDeckAgainstGlobalAvailability,
} from '../../story';
import {
  DARIK_CHAOS_CARD_ID,
  advanceDarikClickCount,
  CardCollectionScreen,
} from '../../screens/CardCollectionScreen';
import { DeckBuilderScreen } from '../../screens/DeckBuilderScreen';
import {
  EncounterBriefingModal,
  isFirstVickySecretAvatarTarget,
} from '../../screens/StoryModeScreen';
import {
  ArchivePasswordGate,
  isSecretArchivePassword,
  verifyArchiveAccessCode,
} from '../../components/ArchivePasswordGate';
import { SecretCardRevealModal } from '../../components/SecretCardRevealModal';
import {
  RevealAudioElementLike,
  SecretRevealAudioController,
} from '../../audio/secretRevealAudio';
import { DEFAULT_SETTINGS } from '../../settingsService';

function createBaseDeckCards(): Array<{ cardId: string; quantity: number }> {
  return [
    { cardId: 'bw-s1-004', quantity: 1 },
    { cardId: 'bw-s1-006', quantity: 2 },
    { cardId: 'bw-s1-007', quantity: 2 },
    { cardId: 'bw-s1-008', quantity: 2 },
    { cardId: 'bw-s1-009', quantity: 2 },
    { cardId: 'bw-s1-010', quantity: 2 },
    { cardId: 'bw-s1-011', quantity: 2 },
    { cardId: 'bw-s1-012', quantity: 2 },
    { cardId: 'bw-s1-013', quantity: 2 },
    { cardId: 'bw-s1-014', quantity: 2 },
    { cardId: 'bw-s1-015', quantity: 2 },
    { cardId: 'bw-s1-016', quantity: 2 },
    { cardId: 'bw-s1-017', quantity: 2 },
    { cardId: 'bw-s1-018', quantity: 2 },
    { cardId: 'bw-s1-019', quantity: 2 },
    { cardId: 'bw-s1-020', quantity: 1 },
  ];
}

function makeEngineTestDeck(prefix: string): CardDefinition[] {
  const deck: CardDefinition[] = [];
  for (let i = 0; i < 30; i++) {
    deck.push({
      id: `${prefix}_${i}`,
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

describe('Lil Blizz Secret Native Cards — Complete Verification', () => {
  test('1. Native definitions, exact approved stats, canonical ability IDs, asset files, and serialization integrity', () => {
    assert.equal(OFFICIAL_SET_1_CARDS.length, 26);
    assert.equal(BUILT_IN_CARD_IDS.size, 26);
    assert.ok(SECRET_CARDS.length >= 3);
    assert.ok(SECRET_CARD_IDS.size >= 3);

    const spaghetti = SECRET_CARDS.find((c) => c.playableCardId === SECRET_CARD_ID.SECONDHAND_SPAGHETTI)!;
    assert.equal(spaghetti.displayName, 'Secondhand Speghetti');
    assert.equal(spaghetti.shiftCost, 4);
    assert.equal(spaghetti.attack, 4);
    assert.equal(spaghetti.health, 5);
    assert.equal(spaghetti.abilityId, 'ABILITY_STAND_IN_CREW');
    assert.ok(CANONICAL_ABILITY_CATALOG[spaghetti.abilityId!]);

    const pissedOff = SECRET_CARDS.find((c) => c.playableCardId === SECRET_CARD_ID.PISSED_OFF)!;
    assert.equal(pissedOff.displayName, 'Pissed Off');
    assert.equal(pissedOff.shiftCost, 5);
    assert.equal(pissedOff.attack, 5);
    assert.equal(pissedOff.health, 5);
    assert.equal(pissedOff.abilityId, 'ABILITY_HEAVY_FLIGHT_CASE');
    assert.ok(CANONICAL_ABILITY_CATALOG[pissedOff.abilityId!]);

    const summer = SECRET_CARDS.find((c) => c.playableCardId === SECRET_CARD_ID.SUMMER)!;
    assert.equal(summer.displayName, 'Summer');
    assert.equal(summer.shiftCost, 5);
    assert.equal(summer.attack, 3);
    assert.equal(summer.health, 6);
    assert.equal(summer.abilityId, 'ABILITY_BENCH_TEST');
    assert.ok(CANONICAL_ABILITY_CATALOG[summer.abilityId!]);

    for (const card of SECRET_CARDS) {
      assert.equal(card.source, 'OFFICIAL');
      assert.deepEqual(card.keywords, [], 'Secret cards must not have extra keywords');
      const roundTripped = JSON.parse(JSON.stringify(card));
      assert.deepEqual(roundTripped, card);
    }

    // All supplied media files exist on disk under public/assets/
    for (const id of Object.values(SECRET_CARD_ID)) {
      const artRel = SECRET_CARD_ARTWORK_PATHS[id];
      const audioRel = SECRET_CARD_AUDIO_PATHS[id];
      const artAbs = path.resolve(process.cwd(), 'public', artRel.replace(/^\//, ''));
      assert.equal(fs.existsSync(artAbs), true, `Missing artwork binary: ${artAbs}`);
      if (audioRel) {
        const audioAbs = path.resolve(process.cwd(), 'public', audioRel.replace(/^\//, ''));
        assert.equal(fs.existsSync(audioAbs), true, `Missing audio binary: ${audioAbs}`);
      }
      assert.ok(resolveCardArtwork(id)?.endsWith(artRel));
    }

    // Imported cards cannot collide with SECRET_CARD_IDS
    const validator = new CardCompatibilityValidator();
    const collisionReport = validator.validate({
      ...spaghetti,
      source: 'IMPORTED',
      archiveId: 'arc-fake-collision',
    });
    assert.equal(collisionReport.isPlayable, false);
    assert.equal(collisionReport.category, 'ID_COLLISION');
  });

  test('2. Complete secrecy before discovery and independent single-card reveal isolation', async () => {
    const isolatedStorage = new ArchiveStorage();
    const bridge = new CardBridge(isolatedStorage, new CardArtworkManager(isolatedStorage));

    const staticCatalog = bridge.getStaticPlayableCatalogSync();
    const storyEligible = getEligibleStoryCardCatalog();
    assert.equal(staticCatalog.some((c) => isSecretCardId(c.templateId)), false);
    assert.equal(storyEligible.some((c) => isSecretCardId(c.templateId)), false);

    // Clear default secret store just in case
    assert.deepEqual(secretCardUnlockService.getUnlockedCardIds(), []);

    const collectionCardsBefore = await bridge.getCollectionCards({ loadArtwork: false });
    assert.equal(collectionCardsBefore.some((c) => isSecretCardId(c.templateId)), false);

    // SSR of CardCollectionScreen & DeckBuilderScreen must contain zero traces of secret cards
    const collectionHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CardCollectionScreen, { bridge })
    );
    const deckHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(DeckBuilderScreen, { bridge })
    );
    for (const html of [collectionHtml, deckHtml]) {
      assert.equal(html.includes('Secondhand Speghetti'), false);
      assert.equal(html.includes('Pissed Off'), false);
      assert.equal(html.includes('Lil Blizz'), false);
      assert.equal(html.includes('bw-secret-'), false);
    }

    // Global availability locks all 3 before discovery even if injected into a deck
    const storySvc = new StoryProgressService({ store: new MemoryStoryStore() });
    const secretSvc = new SecretCardUnlockService({ store: new MemorySecretStore() });
    const availBefore = resolveGlobalCardAvailability({
      progressService: storySvc,
      secretUnlockService: secretSvc,
    });
    assert.equal(availBefore.isCardUnlocked(SECRET_CARD_ID.SECONDHAND_SPAGHETTI), false);
    assert.equal(availBefore.isCardUnlocked(SECRET_CARD_ID.PISSED_OFF), false);
    assert.equal(availBefore.isCardUnlocked(SECRET_CARD_ID.SUMMER), false);

    // Unlocking ONLY Summer keeps Secondhand Speghetti and Pissed Off completely hidden
    const unlockedSet = new Set<string>([SECRET_CARD_ID.SUMMER]);
    const revealedList = bridge.getUnlockedSecretCards(unlockedSet);
    assert.equal(revealedList.length, 1);
    assert.equal(revealedList[0].templateId, SECRET_CARD_ID.SUMMER);
  });

  test('3. Trigger 1 (Vicky first avatar), Trigger 2 (Archive password 69), Trigger 3 (Darik 5 clicks)', () => {
    // --- Trigger 1: Vicky's first Story encounter ---
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const stage4 = campaign.stages.find((s) => s.encounters.some((e) => e.id === 's4-e3-boss-voss'))!;
    const vickyEnc = stage4.encounters.find((e) => e.id === 's4-e3-boss-voss')!;
    assert.equal(isFirstVickySecretAvatarTarget(vickyEnc.id, 'vicky-kao'), true);
    assert.equal(isFirstVickySecretAvatarTarget('s6-e3-boss-ava', 'vicky-kao'), false);
    assert.equal(isFirstVickySecretAvatarTarget('s1-e1-unusual-welcome', 'ethan-hale'), false);

    const vickyHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(EncounterBriefingModal, {
        campaign,
        stage: stage4,
        encounter: vickyEnc,
        encounterIndex: 2,
        isReplay: false,
        deckResolution: null,
        deckOptions: [],
        isResolvingDeck: false,
        isDeckPickerOpen: false,
        hasConfirmedChoice: false,
        deckChoiceError: null,
        isLaunchingEncounter: false,
        launchError: null,
        placeholderLaunchInfo: null,
        startEncounterDisabled: false,
        onClose: () => {},
        onToggleDeckPicker: () => {},
        onSelectDeck: () => {},
        onOpenDeckBuilder: () => {},
        onStartEncounter: () => {},
      })
    );
    assert.ok(vickyHtml.includes('data-testid="story-vicky-first-avatar-trigger"'));
    assert.ok(vickyHtml.includes('bw-secret-vicky-shimmer'));
    assert.ok(vickyHtml.includes('aria-label="Vicky Kao portrait"'));
    assert.equal(vickyHtml.includes('Secondhand Speghetti'), false);

    // Other encounters never render the Vicky secret avatar trigger
    const stage1 = campaign.stages[0];
    const s1e1Html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(EncounterBriefingModal, {
        campaign,
        stage: stage1,
        encounter: stage1.encounters[0],
        encounterIndex: 0,
        isReplay: false,
        deckResolution: null,
        deckOptions: [],
        isResolvingDeck: false,
        isDeckPickerOpen: false,
        hasConfirmedChoice: false,
        deckChoiceError: null,
        isLaunchingEncounter: false,
        launchError: null,
        placeholderLaunchInfo: null,
        startEncounterDisabled: false,
        onClose: () => {},
        onToggleDeckPicker: () => {},
        onSelectDeck: () => {},
        onOpenDeckBuilder: () => {},
        onStartEncounter: () => {},
      })
    );
    assert.equal(s1e1Html.includes('story-vicky-first-avatar-trigger'), false);

    // --- Trigger 2: Archive password 69 ---
    assert.equal(isSecretArchivePassword('69'), true);
    assert.equal(isSecretArchivePassword(' 69 '), true);
    assert.equal(isSecretArchivePassword('8044'), false);
    assert.equal(isSecretArchivePassword('690'), false);
    assert.equal(verifyArchiveAccessCode('69'), false);
    assert.equal(verifyArchiveAccessCode('8044'), true);

    const gateHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(ArchivePasswordGate, {
        isUnlocked: false,
        onUnlock: () => {},
        onSecretCodeMatch: () => true,
        children: React.createElement('div', null, 'Archive'),
      })
    );
    assert.ok(gateHtml.includes('data-testid="archive-password-gate"'));
    assert.equal(gateHtml.includes('69'), false, 'Secret code must not leak into UI');

    // Keep ArchivePasswordGate free of persistent storage
    const gateSource = fs.readFileSync(
      path.resolve(process.cwd(), 'src/ui/components/ArchivePasswordGate.tsx'),
      'utf8'
    );
    const gateCodeOnly = gateSource.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
    assert.equal(gateCodeOnly.includes('localStorage'), false);
    assert.equal(gateCodeOnly.includes('sessionStorage'), false);
    assert.equal(gateCodeOnly.includes('indexedDB'), false);

    // --- Trigger 3: Darik Chaos 5 consecutive clicks ---
    const darikCard = { id: DARIK_CHAOS_CARD_ID, templateId: DARIK_CHAOS_CARD_ID, name: 'DARIK CHAOS' };
    const otherCard = { id: 'bw-s1-001', templateId: 'bw-s1-001', name: 'Avery Chen' };

    let count = 0;
    for (let i = 1; i <= 4; i++) {
      const step = advanceDarikClickCount(count, darikCard, false);
      count = step.nextCount;
      assert.equal(count, i);
      assert.equal(step.shouldUnlockSummer, false, '4 clicks must not unlock Summer');
    }
    // Clicking another card resets counter cleanly
    const resetStep = advanceDarikClickCount(count, otherCard, false);
    assert.equal(resetStep.nextCount, 0);
    assert.equal(resetStep.shouldUnlockSummer, false);

    // Reaching 5 consecutive clicks triggers unlock
    count = 0;
    for (let i = 1; i <= 4; i++) {
      count = advanceDarikClickCount(count, darikCard, false).nextCount;
    }
    const fifth = advanceDarikClickCount(count, darikCard, false);
    assert.equal(fifth.shouldUnlockSummer, true);
    assert.equal(fifth.nextCount, 0);

    // Repeated clicks after unlock are no-ops
    const postUnlock = advanceDarikClickCount(0, darikCard, true);
    assert.equal(postUnlock.shouldUnlockSummer, false);
    assert.equal(postUnlock.nextCount, 0);
  });

  test('4. Match validation, launch, and exact canonical engine execution for all 3 secret abilities', async () => {
    // Deck validation + launch with unlocked secret cards
    const roster: SavedDeck = {
      id: 'secret_deck_test',
      name: 'Lil Blizz Roster',
      cards: [
        ...createBaseDeckCards().slice(0, 14),
        { cardId: SECRET_CARD_ID.SECONDHAND_SPAGHETTI, quantity: 1 },
        { cardId: SECRET_CARD_ID.PISSED_OFF, quantity: 1 },
        { cardId: SECRET_CARD_ID.SUMMER, quantity: 1 },
      ],
      createdAt: '2026-12-08T00:00:00.000Z',
      updatedAt: '2026-12-08T00:00:00.000Z',
    };
    const total = roster.cards.reduce((s, e) => s + e.quantity, 0);
    assert.equal(total, 30);

    const report = await validateRosterForMatch(roster);
    assert.equal(report.valid, true, `Validation failed: ${report.errors.join('; ')}`);

    // Blocked cleanly if Story Campaign unlocked cards are missing OR secret cards are locked
    const controller = new LiveGameController();
    const capturedErrors: string[] = [];
    const blockedLaunch = await executeAppLaunchMatch({
      isDeployingRef: { current: false },
      deckOrId: roster,
      skipGlobalUnlockCheck: false,
      progressService: new StoryProgressService({ store: new MemoryStoryStore() }),
      controller,
      onError: (err) => capturedErrors.push(...err.errors),
    });
    assert.equal(blockedLaunch.success, false);
    assert.ok(
      capturedErrors.some((e) => e.includes('locked')) || (blockedLaunch.error ?? '').includes('locked'),
      'Undiscovered secret cards must be blocked on match launch'
    );

    // Engine ability verification directly from converted native definitions
    const bridge = new CardBridge();
    const spaghettiDef = bridge.convertPlayableToEngineCardDefinition(
      bridge.getSecretCardPlayableDefinition(SECRET_CARD_ID.SECONDHAND_SPAGHETTI)!
    );
    const pissedOffDef = bridge.convertPlayableToEngineCardDefinition(
      bridge.getSecretCardPlayableDefinition(SECRET_CARD_ID.PISSED_OFF)!
    );
    const summerDef = bridge.convertPlayableToEngineCardDefinition(
      bridge.getSecretCardPlayableDefinition(SECRET_CARD_ID.SUMMER)!
    );

    assert.equal(spaghettiDef.abilities?.[0]?.abilityId, 'ABILITY_STAND_IN_CREW');
    assert.equal(pissedOffDef.abilities?.[0]?.abilityId, 'ABILITY_HEAVY_FLIGHT_CASE');
    assert.equal(summerDef.abilities?.[0]?.abilityId, 'ABILITY_BENCH_TEST');

    // A) Secondhand Speghetti -> ABILITY_STAND_IN_CREW summons 1/1 TEMP INTERN on clock-out
    const state1 = createInitialGameState({
      matchId: 'secret_eng_1',
      p1Deck: makeEngineTestDeck('p1'),
      p2Deck: makeEngineTestDeck('p2'),
      prngSeed: 101,
    });
    const spagInst = instantiateCard(spaghettiDef, 'p1');
    spagInst.stamina = 0; // Clocked out
    state1.players.p1.battlefield.push({
      slotId: 'slot_0',
      card: spagInst,
      canAttack: true,
      enteredTurn: 1,
    });
    evaluateStateBasedActions(state1);
    assert.equal(state1.players.p1.breakroom.some((c) => c.cardDefId === SECRET_CARD_ID.SECONDHAND_SPAGHETTI), true);
    const summonedIntern = state1.players.p1.battlefield.find(
      (s) => s.card.cardDefId === TOKEN_TEMP_INTERN_DEFINITION.id
    );
    assert.ok(summonedIntern, 'Secondhand Speghetti clocking out must summon 1/1 TEMP INTERN');
    assert.equal(summonedIntern!.card.efficiency, 1);
    assert.equal(summonedIntern!.card.stamina, 1);

    // B) Pissed Off -> ABILITY_HEAVY_FLIGHT_CASE deals 1 damage to attacker on damage taken
    const state2 = createInitialGameState({
      matchId: 'secret_eng_2',
      p1Deck: makeEngineTestDeck('p1'),
      p2Deck: makeEngineTestDeck('p2'),
      prngSeed: 202,
    });
    const pissedInst = instantiateCard(pissedOffDef, 'p1');
    const attacker = state2.players.p2.hand[0];
    attacker.stamina = 5;
    attacker.maxStamina = 5;
    const attackerSlot = { slotId: 'slot_0', card: attacker, canAttack: true, enteredTurn: 1 };
    state2.players.p1.battlefield.push({ slotId: 'slot_0', card: pissedInst, canAttack: true, enteredTurn: 1 });
    state2.players.p2.battlefield.push(attackerSlot);

    const dmgRes = dispatchTriggers(state2, 'ON_DAMAGE_TAKEN', {
      trigger: 'ON_DAMAGE_TAKEN',
      sourceInstanceId: pissedInst.instanceId,
      sourcePlayerId: 'p1',
      attackerSlot,
      damageAmount: 2,
    });
    assert.equal(dmgRes.success, true);
    assert.equal(attacker.stamina, 4, 'Heavy Flight Case must retaliate 1 damage to attacker');

    // C) Summer -> ABILITY_BENCH_TEST gives random friendly character +1/+1 permanently
    const state3 = createInitialGameState({
      matchId: 'secret_eng_3',
      p1Deck: makeEngineTestDeck('p1'),
      p2Deck: makeEngineTestDeck('p2'),
      prngSeed: 303,
    });
    const summerInst = instantiateCard(summerDef, 'p1');
    state3.players.p1.battlefield.push({ slotId: 'slot_0', card: summerInst, canAttack: true, enteredTurn: 1 });
    const benchRes = resolveAbilityEffect(state3, 'p1', summerInst.instanceId, summerInst.abilities![0], {
      type: 'NONE',
    });
    assert.equal(benchRes.success, true);
    assert.equal(summerInst.efficiency, 4);
    assert.equal(summerInst.stamina, 7);
    assert.equal(summerInst.maxStamina, 7);
  });

  test('5. Special icy-chrome reveal modal & individual 5s audio controller (single play, stop, no overlap, mute, reduced-motion)', async () => {
    const bridge = new CardBridge();
    const cardView = bridge.getSecretCard(SECRET_CARD_ID.PISSED_OFF)!;

    // Concealed & reduced motion SSR verification
    const revealHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(SecretCardRevealModal, {
        card: cardView,
        reducedMotionOverride: true,
        onClose: () => {},
      })
    );
    assert.ok(revealHtml.includes('data-testid="secret-card-reveal-modal"'));
    assert.ok(revealHtml.includes('data-reduced-motion="true"'));
    assert.ok(revealHtml.includes('bw-ice-reduced'));
    assert.ok(revealHtml.includes('data-testid="secret-reveal-face-down"'));

    // CSS includes icy-chrome reveal & reduced-motion rules
    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    assert.ok(css.includes('@keyframes bwIceLightSweep'));
    assert.ok(css.includes('@keyframes bwIceCardFlip'));
    assert.ok(css.includes('.bw-secret-vicky-shimmer'));
    assert.ok(css.includes('.bw-ice-reduced'));

    // Audio controller verification
    const createdElements: Array<RevealAudioElementLike & { endedCb?: () => void; pauseCount: number; playCount: number }> = [];
    const duckTransitions: boolean[] = [];
    let currentSettings = { ...DEFAULT_SETTINGS, masterMuted: false, musicVolume: 0.5 };

    const audioCtrl = new SecretRevealAudioController({
      getSettings: () => currentSettings,
      onDuckChange: (active) => duckTransitions.push(active),
      createAudioElement: (src) => {
        const mockEl: RevealAudioElementLike & { endedCb?: () => void; pauseCount: number; playCount: number } = {
          src,
          loop: true,
          volume: 1,
          muted: false,
          currentTime: 0,
          paused: true,
          preload: '',
          pauseCount: 0,
          playCount: 0,
          play() {
            this.paused = false;
            this.playCount += 1;
            return Promise.resolve();
          },
          pause() {
            this.paused = true;
            this.pauseCount += 1;
          },
          addEventListener(type, cb) {
            if (type === 'ended') this.endedCb = cb;
          },
          removeEventListener(type, cb) {
            if (type === 'ended' && this.endedCb === cb) this.endedCb = undefined;
          },
        };
        createdElements.push(mockEl);
        return mockEl;
      },
    });

    // Starts clip 1 once, loop=false, ducks BGM
    const play1 = audioCtrl.playRevealClip(SECRET_CARD_ID.SECONDHAND_SPAGHETTI);
    assert.equal(play1.started, true);
    assert.ok(play1.src?.endsWith(SECRET_CARD_AUDIO_PATHS[SECRET_CARD_ID.SECONDHAND_SPAGHETTI]!));
    assert.equal(createdElements[0].loop, false);
    assert.equal(createdElements[0].paused, false);
    assert.deepEqual(duckTransitions, [true]);

    // Starting clip 2 stops clip 1 cleanly -> zero overlap
    const play2 = audioCtrl.playRevealClip(SECRET_CARD_ID.PISSED_OFF);
    assert.equal(play2.started, true);
    assert.equal(createdElements[0].paused, true);
    assert.equal(createdElements[1].paused, false);
    assert.ok(play2.src?.endsWith(SECRET_CARD_AUDIO_PATHS[SECRET_CARD_ID.PISSED_OFF]!));

    // Ending clip stops playback & restores ducking
    createdElements[1].endedCb?.();
    assert.equal(createdElements[1].paused, true);
    assert.equal(duckTransitions[duckTransitions.length - 1], false);

    // Muted setting skips audio cleanly
    currentSettings = { ...DEFAULT_SETTINGS, masterMuted: true, musicVolume: 0.5 };
    const mutedPlay = audioCtrl.playRevealClip(SECRET_CARD_ID.SUMMER);
    assert.equal(mutedPlay.started, false);
    assert.equal(mutedPlay.skippedMuted, true);

    // Browser autoplay block degrades gracefully without throwing
    currentSettings = { ...DEFAULT_SETTINGS, masterMuted: false, musicVolume: 0.5 };
    const blockedCtrl = new SecretRevealAudioController({
      getSettings: () => currentSettings,
      onDuckChange: () => {},
      createAudioElement: (src) => ({
        src,
        loop: false,
        volume: 0.5,
        muted: false,
        currentTime: 0,
        paused: true,
        preload: 'auto',
        play: () => Promise.reject(new Error('NotAllowedError')),
        pause: () => {},
      }),
    });
    assert.doesNotThrow(() => blockedCtrl.playRevealClip(SECRET_CARD_ID.SUMMER));
    blockedCtrl.stop();
  });

  test('6. Permanent persistence survives reloads, new Story campaigns, Story resets, and stays separate from Story 8-card rewards', () => {
    const secretStore = new MemorySecretStore();
    const svc1 = new SecretCardUnlockService({ store: secretStore });

    // Idempotent unlock
    const u1 = svc1.unlockSecretCard(SECRET_CARD_ID.SECONDHAND_SPAGHETTI);
    assert.equal(u1.newlyUnlocked, true);
    const u1Dup = svc1.unlockSecretCard(SECRET_CARD_ID.SECONDHAND_SPAGHETTI);
    assert.equal(u1Dup.newlyUnlocked, false);
    assert.equal(u1Dup.alreadyUnlocked, true);

    assert.equal(svc1.unlockSecretCard(SECRET_CARD_ID.PISSED_OFF).newlyUnlocked, true);
    assert.equal(svc1.unlockSecretCard(SECRET_CARD_ID.SUMMER).newlyUnlocked, true);
    assert.equal(svc1.getUnlockedCardIds().length, 3);

    // Survives simulated browser reload
    const svcReloaded = new SecretCardUnlockService({ store: secretStore });
    assert.equal(svcReloaded.isUnlocked(SECRET_CARD_ID.SECONDHAND_SPAGHETTI), true);
    assert.equal(svcReloaded.isUnlocked(SECRET_CARD_ID.PISSED_OFF), true);
    assert.equal(svcReloaded.isUnlocked(SECRET_CARD_ID.SUMMER), true);

    // Survives starting & resetting Story Mode campaigns, and stays separate from Story 8-card rewards
    const storyStore = new MemoryStoryStore();
    const storySvc = new StoryProgressService({ store: storyStore });
    const deckStore = new MemoryKeyValueStore();
    const deckSvc = new SavedDeckService(deckStore, true);
    const deckSnapshotBefore = deckStore.getItem(SAVED_DECKS_STORAGE_KEY);

    const rp = createInitialRandomProgressionState({
      campaign: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
      seed: 12345,
    });
    assert.equal(rp.eligibleCardIds.some((id) => isSecretCardId(id)), false);
    assert.equal(
      Object.values(rp.encounterRewardBatches).flat().some((id) => isSecretCardId(id)),
      false
    );

    storySvc.initializeCampaignProfile({
      campaignId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id,
      contentVersion: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.contentVersion,
      playerName: 'Lil Blizz Fan',
      randomProgression: rp,
    });

    const availDuringStory = resolveGlobalCardAvailability({
      progressService: storySvc,
      secretUnlockService: svcReloaded,
    });
    assert.equal(availDuringStory.isCardUnlocked(SECRET_CARD_ID.SECONDHAND_SPAGHETTI), true);
    assert.equal(availDuringStory.isCardUnlocked(SECRET_CARD_ID.PISSED_OFF), true);
    assert.equal(availDuringStory.isCardUnlocked(SECRET_CARD_ID.SUMMER), true);

    // Reset Story campaign -> secret unlocks STILL persist permanently!
    storySvc.resetCampaignProgress(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id);
    const availAfterReset = resolveGlobalCardAvailability({
      progressService: storySvc,
      secretUnlockService: svcReloaded,
    });
    assert.equal(availAfterReset.mode, 'NO_STORY_CAMPAIGN');
    assert.equal(availAfterReset.isCardUnlocked(SECRET_CARD_ID.SECONDHAND_SPAGHETTI), true);
    assert.equal(availAfterReset.isCardUnlocked(SECRET_CARD_ID.PISSED_OFF), true);
    assert.equal(availAfterReset.isCardUnlocked(SECRET_CARD_ID.SUMMER), true);

    // Secret storage never touches saved decks or Story storage
    assert.ok(secretStore.getItem(SECRET_CARDS_STORAGE_KEY));
    assert.equal(deckStore.getItem(SAVED_DECKS_STORAGE_KEY), deckSnapshotBefore);
    assert.equal(deckSvc.getAllDecks().some((d) => d.cards.some((c) => isSecretCardId(c.cardId))), false);
  });
});
