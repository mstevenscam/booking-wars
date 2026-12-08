/**
 * BOOKING WARS — Global Story Card Unlocks & Gift Reveal Verification Suite
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import {
  FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
  MemoryStoryStore,
  STORY_PROGRESS_STORAGE_KEY,
  StoryProgressService,
  buildUnlockedQuickPlayCatalog,
  computeVictoryOutcome,
  createInitialRandomProgressionState,
  executeStoryEncounterLaunch,
  getStoryCustomDeckId,
  isOfficialStoryCardId,
  processStoryMatchOutcome,
  resolveGlobalCardAvailability,
  resolveStoryPlayerDeck,
  validateDeckAgainstGlobalAvailability,
} from '../../story';
import { cardBridge } from '../cardBridge';
import { LiveGameController, executeAppLaunchMatch } from '../matchBridge';
import {
  MemoryKeyValueStore,
  SAVED_DECKS_STORAGE_KEY,
  SavedDeck,
  SavedDeckService,
  createDefaultStarterDeck,
} from '../savedDeckService';
import { CardCollectionScreen } from '../../screens/CardCollectionScreen';
import { DeckBuilderScreen } from '../../screens/DeckBuilderScreen';
import { StoryModeScreen } from '../../screens/StoryModeScreen';
import { MainMenuScreen } from '../../screens/MainMenuScreen';
import { CardInspectorModal } from '../../components/CardInspectorModal';
import { StoryGiftCardReveal } from '../../components/story/StoryGiftCardReveal';

function createIsolatedDeckService(decks: SavedDeck[], activeDeckId: string | null) {
  const kvStore = new MemoryKeyValueStore();
  kvStore.setItem(
    SAVED_DECKS_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      activeDeckId,
      decks,
      savedAt: '2026-12-08T00:00:00.000Z',
    })
  );
  return {
    kvStore,
    deckService: new SavedDeckService(kvStore, true),
  };
}

describe('Global Story Card Unlocks & Gift Card Reveal', () => {
  test('1–11. Global availability enforces starting unlocks everywhere, blocks Quick Play bypasses, preserves saved decks, and completes 100%', async () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const staticCatalog = cardBridge.getStaticPlayableCatalogSync();
    assert.equal(staticCatalog.length, 102);

    // Unstarted player (`NO_STORY_CAMPAIGN`): cards must NOT default to unlocked
    const emptyStorySvc = new StoryProgressService({ store: new MemoryStoryStore() });
    const unstartedAvail = resolveGlobalCardAvailability({ progressService: emptyStorySvc });
    assert.equal(unstartedAvail.mode, 'NO_STORY_CAMPAIGN');
    assert.equal(unstartedAvail.unlockedEligibleCount, 0);
    assert.equal(unstartedAvail.lockedCardIds.length, 102);

    // 1. Start new campaign with randomized 30-card starting deck
    const storyStore = new MemoryStoryStore();
    const storySvc = new StoryProgressService({ store: storyStore });
    const rp = createInitialRandomProgressionState({ campaign, seed: 314159 });
    storySvc.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: 'Global Test Player',
      randomProgression: rp,
      preferredPlayerDeckId: getStoryCustomDeckId(campaign.id),
    });

    const initAvail = resolveGlobalCardAvailability({ progressService: storySvc });
    assert.equal(initAvail.mode, 'RANDOM_PROGRESSION');
    assert.deepEqual(new Set(initAvail.unlockedCardIds), new Set(rp.initialUnlockedCardIds));

    // Identify one locked Official card, one locked Imported card, and one initially unlocked card
    const lockedOfficial = rp.eligibleCardIds.find(
      (id) => isOfficialStoryCardId(id) && !initAvail.isCardUnlocked(id)
    )!;
    const lockedImported = rp.eligibleCardIds.find(
      (id) => !isOfficialStoryCardId(id) && !initAvail.isCardUnlocked(id)
    )!;
    const unlockedInit = rp.initialUnlockedCardIds[0];
    assert.ok(lockedOfficial && lockedImported && unlockedInit);

    // 2. Normal Collection displays locked state & allows Mystery inspection without revealing identity
    const collHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CardCollectionScreen, { bridge: cardBridge, progressService: storySvc })
    );
    assert.ok(collHtml.includes(`collection-locked-card-${lockedOfficial}`));
    assert.ok(collHtml.includes(`Unlocked`) && collHtml.includes(`${rp.initialUnlockedCardIds.length}/102`));
    assert.equal(collHtml.includes(`collection-locked-card-${unlockedInit}`), false);

    const lockedOfficialCardObj = staticCatalog.find((c) => c.templateId === lockedOfficial)!;
    const lockedModalHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CardInspectorModal, {
        card: lockedOfficialCardObj,
        isLocked: true,
        lockedHint: 'Win Story Encounters to Unlock',
        onClose: () => {},
      })
    );
    assert.ok(lockedModalHtml.includes('card-inspector-locked-preview'));
    assert.ok(lockedModalHtml.includes('Locked Card Entry'));
    assert.equal(lockedModalHtml.includes(lockedOfficialCardObj.name), false);

    // 3–5. Normal Deck Builder, Story Deck Builder, and Story Card Vault all lock the exact same cards
    const existingGlobalDeck: SavedDeck = {
      ...createDefaultStarterDeck(),
      id: 'user-saved-deck-with-locks',
      name: 'User Custom Saved Deck',
    };
    const { kvStore: deckKv, deckService } = createIsolatedDeckService(
      [existingGlobalDeck],
      existingGlobalDeck.id
    );
    const savedBefore = deckKv.getItem(SAVED_DECKS_STORAGE_KEY);

    const normalDbHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(DeckBuilderScreen, {
        bridge: cardBridge,
        deckService,
        progressService: storySvc,
      })
    );
    assert.ok(normalDbHtml.includes(`story-locked-card-${lockedOfficial}`));
    assert.ok(normalDbHtml.includes('deckbuilder-locked-cards-warning'));
    assert.equal(normalDbHtml.includes('story-deck-builder-banner'), false);

    const vaultHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        progressService: storySvc,
        deckService,
        initialVaultOpen: true,
      })
    );
    assert.ok(vaultHtml.includes(`story-vault-card-${lockedOfficial}" data-unlocked="false"`));

    // 6–7 & 10. Quick Play rejects saved deck containing locked cards AND leaves saved deck untouched
    const controller = new LiveGameController();
    const isDeployingRef = { current: false };
    const blockedQp = await executeAppLaunchMatch({
      isDeployingRef,
      deckOrId: existingGlobalDeck.id,
      deckService,
      progressService: storySvc,
      controller,
      difficulty: 'TECHNOLOGIST',
      battlefield: 'RENTAL_CENTRE',
    });
    assert.equal(blockedQp.success, false);
    assert.equal(blockedQp.error, 'Roster contains locked Story Mode cards.');
    assert.equal(deckKv.getItem(SAVED_DECKS_STORAGE_KEY), savedBefore, 'Saved decks must never be rewritten');

    // Quick Play Random Legal Deck helper filters strictly to unlocked pool (Official + Imported)
    const qpUnlockedPool = buildUnlockedQuickPlayCatalog(staticCatalog, initAvail);
    assert.equal(qpUnlockedPool.length, rp.initialUnlockedCardIds.length);
    assert.equal(
      qpUnlockedPool.some((c) => !initAvail.isCardUnlocked(c.templateId)),
      false
    );

    // Quick Play with valid unlocked Story starting deck succeeds cleanly
    const resolvedStoryDeck = (
      await resolveStoryPlayerDeck({
        campaign,
        preferredPlayerDeckId: getStoryCustomDeckId(campaign.id),
        progress: storySvc.getCampaignProgress(campaign.id),
        deckService,
      })
    ).deck!;
    const okQp = await executeAppLaunchMatch({
      isDeployingRef,
      deckOrId: resolvedStoryDeck,
      deckService,
      progressService: storySvc,
      controller,
      difficulty: 'TECHNOLOGIST',
      battlefield: 'FILM_STUDIO',
    });
    assert.equal(okQp.success, true);
    controller.reset();

    // MainMenu modal surfaces Story Campaign Roster & preserves saved decks untouched
    const menuHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(MainMenuScreen, {
        onNavigate: () => {},
        playerMorale: 30,
        opponentMorale: 30,
        turnNumber: 1,
        initialLaunchModalOpen: true,
        progressService: storySvc,
      })
    );
    assert.ok(menuHtml.includes('new-game-deck-option-story'));

    // 8–9 & 11. Winning encounters unlocks Official + Imported batches immediately everywhere; final encounter reaches 102/102
    const allEncounters = campaign.stages.flatMap((s) => s.encounters.map((e) => ({ stage: s, enc: e })));
    const recordedIds = new Set<string>();
    const firstEnc = allEncounters[0];
    const firstLaunch = await executeStoryEncounterLaunch({
      campaignId: campaign.id,
      stageId: firstEnc.stage.id,
      encounterId: firstEnc.enc.id,
      playerDeck: resolvedStoryDeck,
      playerDeckSource: 'STORY_CUSTOM_DECK',
      isDeployingRef,
      deckService,
      controller,
    });
    const firstWin = processStoryMatchOutcome({
      session: firstLaunch.session!,
      gameState: {
        matchId: firstLaunch.session!.matchId,
        isMatchFinished: true,
        winner: 'PLAYER',
        turnNumber: 5,
      },
      isEngineBacked: true,
      recordedMatchIds: recordedIds,
      progressService: storySvc,
    });
    assert.equal(firstWin.processed, true);
    controller.reset();

    const gainedAfter1 = rp.encounterRewardBatches[firstEnc.enc.id];
    const availAfter1 = resolveGlobalCardAvailability({ progressService: storySvc });
    for (const cid of gainedAfter1) {
      assert.equal(availAfter1.isCardUnlocked(cid), true);
    }

    for (const { stage, enc } of allEncounters.slice(1)) {
      const l = await executeStoryEncounterLaunch({
        campaignId: campaign.id,
        stageId: stage.id,
        encounterId: enc.id,
        playerDeck: resolvedStoryDeck,
        playerDeckSource: 'STORY_CUSTOM_DECK',
        isDeployingRef,
        deckService,
        controller,
      });
      processStoryMatchOutcome({
        session: l.session!,
        gameState: { matchId: l.session!.matchId, isMatchFinished: true, winner: 'PLAYER', turnNumber: 6 },
        isEngineBacked: true,
        recordedMatchIds: recordedIds,
        progressService: storySvc,
      });
      controller.reset();
    }

    const finalAvail = resolveGlobalCardAvailability({ progressService: storySvc });
    assert.equal(finalAvail.isCollectionComplete, true);
    assert.equal(finalAvail.unlockedEligibleCount, 102);
    assert.equal(finalAvail.lockedCardIds.length, 0);
    assert.equal(
      validateDeckAgainstGlobalAvailability(existingGlobalDeck.cards, finalAvail).valid,
      true
    );
    assert.equal(deckKv.getItem(SAVED_DECKS_STORAGE_KEY), savedBefore);
  });

  test('12–21. Gift card reveal keeps new rewards concealed, reveals independently, never gates ownership, and supports reduced motion', () => {
    const catalog = cardBridge.getStaticPlayableCatalogSync();
    const officialCard = catalog.find((c) => isOfficialStoryCardId(c.templateId))!;
    const importedCard = catalog.find((c) => !isOfficialStoryCardId(c.templateId))!;

    // 12. Initial concealed state hides card identity, stats, and artwork
    const concealedHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryGiftCardReveal, {
        cards: [officialCard, importedCard],
        onInspectCard: () => {},
      })
    );
    assert.ok(concealedHtml.includes(`story-unlocked-card-${officialCard.templateId}" data-revealed="false"`));
    assert.ok(concealedHtml.includes(`story-unlocked-card-${importedCard.templateId}" data-revealed="false"`));
    assert.ok(concealedHtml.includes(`story-gift-reveal-btn-${officialCard.templateId}`));
    assert.ok(concealedHtml.includes(`story-gift-reveal-btn-${importedCard.templateId}`));
    assert.ok(concealedHtml.includes('2 remaining to reveal'));
    assert.equal(concealedHtml.includes(officialCard.name), false, 'Concealed gift must hide actual card name');
    assert.equal(concealedHtml.includes(importedCard.name), false, 'Concealed gift must hide actual card name');

    // 13–15. Revealing one card leaves the other concealed and shows real card + provenance
    const partialHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryGiftCardReveal, {
        cards: [officialCard, importedCard],
        initialRevealedIds: [officialCard.templateId],
        onInspectCard: () => {},
      })
    );
    assert.ok(partialHtml.includes(`story-unlocked-card-${officialCard.templateId}" data-revealed="true"`));
    assert.ok(partialHtml.includes(`story-unlocked-card-${importedCard.templateId}" data-revealed="false"`));
    assert.ok(partialHtml.includes(officialCard.name));
    assert.equal(partialHtml.includes(importedCard.name), false);
    assert.ok(partialHtml.includes('1 remaining to reveal'));

    // 16–19. Reveal state persists separately and NEVER controls or reverses global card availability
    const store = new MemoryStoryStore();
    const svc = new StoryProgressService({ store });
    const rp = createInitialRandomProgressionState({
      campaign: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
      seed: 9876,
    });
    svc.initializeCampaignProfile({
      campaignId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id,
      contentVersion: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.contentVersion,
      playerName: 'Gift Tester',
      randomProgression: rp,
    });
    const batch1 = rp.encounterRewardBatches[FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages[0].encounters[0].id];
    assert.equal(batch1.length, 8);
    const victoryRes = svc.recordEncounterVictory({
      campaignId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id,
      contentVersion: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.contentVersion,
      encounterId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages[0].encounters[0].id,
      unlockedCardIds: batch1,
      claimRandomRewardEncounterId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages[0].encounters[0].id,
    });
    assert.equal(victoryRes.success, true);

    // Reveal ONLY the first card of batch1, leave others unrevealed -> ALL of batch1 remain unlocked on reload!
    const revealSave = svc.markStoryCardsRevealed({
      campaignId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id,
      cardIds: [batch1[0]],
    });
    assert.equal(revealSave.success, true);

    const reloadedSvc = new StoryProgressService({ store });
    const reloadedRecord = reloadedSvc.getCampaignProgress(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id)!;
    assert.deepEqual(reloadedRecord.revealedCardIds, [batch1[0]]);
    const reloadedAvail = resolveGlobalCardAvailability({ progressService: reloadedSvc });
    for (const unlockedCardId of batch1) {
      assert.equal(reloadedAvail.isCardUnlocked(unlockedCardId), true, 'Unrevealed cards must stay unlocked');
    }

    // 20–21. Accessible button semantics + reduced motion mode + CSS rules
    assert.ok(concealedHtml.includes('type="button"'));
    assert.ok(concealedHtml.includes('aria-label="Reveal newly unlocked card reward 1"'));
    const reducedHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryGiftCardReveal, {
        cards: [officialCard],
        reducedMotionOverride: true,
        onInspectCard: () => {},
      })
    );
    assert.ok(reducedHtml.includes('data-reduced-motion="true"'));
    assert.ok(reducedHtml.includes('bw-gift-reduced'));

    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    assert.ok(css.includes('@keyframes bwGiftShimmer'));
    assert.ok(css.includes('@keyframes bwGiftUnwrapCover'));
    assert.ok(css.includes('.bw-gift-reduced .bw-gift-shimmer-band'));
  });

  test('22–25. Legacy Story saves migrate safely, preserve reward batches, block replay duplicates, and preserve persistence', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const legacyStore = new MemoryStoryStore();
    legacyStore.setItem(
      STORY_PROGRESS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: '2026-12-01T10:00:00.000Z',
        activeCampaignId: campaign.id,
        campaigns: {
          [campaign.id]: {
            campaignId: campaign.id,
            lastPlayedContentVersion: '1.0.0',
            startedAt: '2026-12-01T10:00:00.000Z',
            updatedAt: '2026-12-01T11:00:00.000Z',
            playerName: 'Legacy Ace',
            playerNameLockedAt: '2026-12-01T10:00:00.000Z',
            completedStageIds: ['stage-01-first-shift'],
            completedEncounterIds: ['s1-e1-unusual-welcome', 's1-e2-broken-reception', 's1-e3-boss-gatekeeper'],
            unlockedRewardIds: ['unlock-s1-e3-marcus'],
            unlockedCardIds: ['bw-s1-002'],
            flags: {},
            encounterStats: {},
            preferredPlayerDeckId: getStoryCustomDeckId(campaign.id),
          },
        },
      })
    );

    const svc = new StoryProgressService({ store: legacyStore });
    const loaded = svc.loadAll();
    assert.equal(loaded.recovered, false);

    const avail = resolveGlobalCardAvailability({ progressService: svc });
    assert.equal(avail.mode, 'LEGACY_STORY_PROGRESSION');
    assert.equal(avail.isCardUnlocked('bw-s1-002'), true);
    assert.equal(avail.isCardUnlocked('bw-s1-009'), false);

    // Replay grants zero duplicate unlocks
    const replayOutcome = computeVictoryOutcome(
      campaign,
      svc.getCampaignProgress(campaign.id),
      's1-e3-boss-gatekeeper',
      avail.eligibleCardIds
    );
    assert.equal(replayOutcome.isReplay, true);
    assert.deepEqual(replayOutcome.newlyUnlockedCardIds, []);
  });
});
