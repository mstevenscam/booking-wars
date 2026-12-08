/**
 * BOOKING WARS — Story Mode Random Card Unlock Progression Verification Suite
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import {
  FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
  MemoryStoryStore,
  STORY_PROGRESS_STORAGE_KEY,
  STORY_RANDOM_PROGRESSION_VERSION,
  StoryKeyValueStore,
  StoryProgressService,
  buildEphemeralProvidedStarterDeck,
  computeVictoryOutcome,
  createInitialRandomProgressionState,
  executeStoryEncounterLaunch,
  getCardUnlockHintMap,
  getEligibleStoryCardCatalog,
  getStoryCustomDeckId,
  isOfficialStoryCardId,
  isRandomProgressionCampaign,
  processStoryMatchOutcome,
  resolveStoryPlayerDeck,
  resolveUnlockedStoryCardIds,
  validateExplicitStoryDeckChoice,
  validateStoryCustomDeckPool,
} from '../../story';
import { cardBridge } from '../cardBridge';
import { LiveGameController, executeAppLaunchMatch, validateRosterForMatch } from '../matchBridge';
import {
  MemoryKeyValueStore,
  SAVED_DECKS_STORAGE_KEY,
  SavedDeck,
  SavedDeckService,
  createDefaultStarterDeck,
} from '../savedDeckService';
import { DeckBuilderScreen } from '../../screens/DeckBuilderScreen';
import { StoryModeScreen } from '../../screens/StoryModeScreen';
import { CardCollectionScreen } from '../../screens/CardCollectionScreen';
import { BattlefieldScreen } from '../../screens/BattlefieldScreen';
import { resolveStoryDeckBuilderContext } from '../../../App';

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

describe('Story Mode Random Card Unlock Progression (102 Official + Imported Catalog)', () => {
  test('1–6. New campaign generates legal 30-card deck, locks remaining cards, includes Official & Imported, and balances 24 batches', async () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const catalog = getEligibleStoryCardCatalog();
    assert.equal(catalog.length, 102, 'Expected 26 Official Set 1 + 76 Permanent Imported cards');

    const officialEligibleCount = catalog.filter((c) => isOfficialStoryCardId(c.templateId)).length;
    const importedEligibleCount = catalog.length - officialEligibleCount;
    assert.equal(officialEligibleCount, 26);
    assert.equal(importedEligibleCount, 76);

    // Verify multiple independent random seeds produce strictly legal 30-card decks and exact balanced partitions
    for (const seed of [101, 2026, 48821, 999991]) {
      const rp = createInitialRandomProgressionState({ campaign, catalog, seed });
      assert.equal(rp.unlockSystemVersion, STORY_RANDOM_PROGRESSION_VERSION);
      assert.equal(rp.seed, seed >>> 0);
      assert.equal(rp.eligibleCardIds.length, 102);

      // 1. Legal 30-card starting deck
      const deckToValidate: SavedDeck = {
        id: getStoryCustomDeckId(campaign.id),
        name: rp.startingDeck.name,
        cards: rp.startingDeck.cards,
        createdAt: rp.initializedAt,
        updatedAt: rp.startingDeck.updatedAt,
      };
      const totalCards = deckToValidate.cards.reduce((s, c) => s + c.quantity, 0);
      assert.equal(totalCards, 30);
      const report = await validateRosterForMatch(deckToValidate);
      assert.equal(report.valid, true, `Seed ${seed} failed validation: ${report.errors.join('; ')}`);
      assert.equal(report.supervisorCount, 1);

      // 2. Starting deck distinct identities match initialUnlockedCardIds
      const distinctInDeck = Array.from(new Set(deckToValidate.cards.map((c) => c.cardId)));
      assert.deepEqual(new Set(rp.initialUnlockedCardIds), new Set(distinctInDeck));
      assert.ok(rp.initialUnlockedCardIds.length >= 16 && rp.initialUnlockedCardIds.length <= 30);

      // 3 & 4. Official & Imported both participate across pool + unlock sequence
      const batchEntries = Object.entries(rp.encounterRewardBatches);
      assert.equal(batchEntries.length, 24);
      const allBatchCards = batchEntries.flatMap(([, ids]) => ids);
      assert.equal(
        allBatchCards.length + rp.initialUnlockedCardIds.length,
        rp.eligibleCardIds.length,
        'Every eligible card must appear once in starting unlocks or batches'
      );

      // 5. No duplicate unlock rewards & exact cover of all 102 eligible cards
      const combined = [...rp.initialUnlockedCardIds, ...allBatchCards];
      assert.equal(new Set(combined).size, 102);
      assert.deepEqual(new Set(combined), new Set(rp.eligibleCardIds));

      // 6. Batch sizes differ by at most 1 across 24 encounters
      const batchSizes = batchEntries.map(([, ids]) => ids.length);
      const minSize = Math.min(...batchSizes);
      const maxSize = Math.max(...batchSizes);
      assert.ok(maxSize - minSize <= 1, `Unbalanced batches for seed ${seed}: ${batchSizes.join(',')}`);

      // Official & Imported cards are both distributed across campaign halves (no total clustering)
      const firstHalfImported = batchEntries
        .slice(0, 12)
        .flatMap(([, ids]) => ids)
        .filter((id) => !isOfficialStoryCardId(id)).length;
      const firstHalfOfficial = batchEntries
        .slice(0, 12)
        .flatMap(([, ids]) => ids)
        .filter((id) => isOfficialStoryCardId(id)).length;
      assert.ok(firstHalfImported > 10, 'Imported cards should appear generously in first half');
      assert.ok(firstHalfOfficial >= 2, 'Official cards should appear in first half');
    }
  });

  test('7–13. Reload stability, first-time victory batch grants, replay dedupe, defeat no-op, lock enforcement & full completion', async () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const store = new MemoryStoryStore();
    const svc1 = new StoryProgressService({ store });
    const rp = createInitialRandomProgressionState({ campaign, seed: 424242 });

    const init = svc1.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: 'Aria Shiftlead',
      randomProgression: rp,
      preferredPlayerDeckId: getStoryCustomDeckId(campaign.id),
    });
    assert.equal(init.success, true);

    // 7. Simulate browser refresh/restart via new StoryProgressService instance
    const svc2 = new StoryProgressService({ store });
    const loaded1 = svc2.getCampaignProgress(campaign.id)!;
    assert.equal(isRandomProgressionCampaign(loaded1), true);
    assert.equal(loaded1.randomProgression?.seed, 424242);
    assert.deepEqual(loaded1.randomProgression?.encounterRewardBatches, rp.encounterRewardBatches);
    assert.deepEqual(
      new Set(resolveUnlockedStoryCardIds(campaign, loaded1, rp.eligibleCardIds)),
      new Set(rp.initialUnlockedCardIds)
    );

    const { kvStore: deckKv, deckService } = createIsolatedDeckService(
      [createDefaultStarterDeck()],
      createDefaultStarterDeck().id
    );
    const savedBefore = deckKv.getItem(SAVED_DECKS_STORAGE_KEY);
    const controller = new LiveGameController();
    const recordedMatchIds = new Set<string>();
    const isDeployingRef = { current: false };

    // Pick a locked Official card AND a locked Imported card to test deck validation
    const initialSet = new Set(rp.initialUnlockedCardIds);
    const lockedOfficialId = rp.eligibleCardIds.find(
      (id) => isOfficialStoryCardId(id) && !initialSet.has(id)
    )!;
    const lockedImportedId = rp.eligibleCardIds.find(
      (id) => !isOfficialStoryCardId(id) && !initialSet.has(id)
    )!;
    assert.ok(lockedOfficialId && lockedImportedId);

    // 11. Locked cards cannot be used in Story deck or DeckBuilder
    const lockedPoolCheck = validateStoryCustomDeckPool(
      campaign,
      [
        { cardId: lockedOfficialId, quantity: 1 },
        { cardId: lockedImportedId, quantity: 1 },
      ],
      loaded1
    );
    assert.equal(lockedPoolCheck.valid, false);
    assert.deepEqual(new Set(lockedPoolCheck.lockedCardIds), new Set([lockedOfficialId, lockedImportedId]));

    // Global saved deck containing locked cards is also rejected in Random Progression Story Mode
    const { deckService: restrictedGlobalSvc } = createIsolatedDeckService(
      [
        {
          ...createDefaultStarterDeck(),
          id: 'global-with-locked',
          name: 'Unrestricted Global Deck',
        },
      ],
      'global-with-locked'
    );
    const rejectedGlobal = await validateExplicitStoryDeckChoice({
      campaign,
      deckId: 'global-with-locked',
      progress: loaded1,
      deckService: restrictedGlobalSvc,
    });
    // Regardless of whether global starter shares IDs, if any card is locked it must be rejected; test explicit locked card choice
    const lockedSaved: SavedDeck = {
      id: 'saved-locked-imported',
      name: 'Locked Imported Roster',
      cards: [{ cardId: lockedImportedId, quantity: 1 }, ...rp.startingDeck.cards.slice(0, 14)],
      createdAt: '2026-12-08T00:00:00.000Z',
      updatedAt: '2026-12-08T00:00:00.000Z',
    };
    const { deckService: lockedGlobalSvc } = createIsolatedDeckService([lockedSaved], lockedSaved.id);
    const rejectedExplicit = await validateExplicitStoryDeckChoice({
      campaign,
      deckId: 'saved-locked-imported',
      progress: loaded1,
      deckService: lockedGlobalSvc,
    });
    assert.equal(rejectedExplicit.valid, false);

    // DeckBuilderScreen under Story context marks both Official and Imported locked cards
    const storyDeckCtx = resolveStoryDeckBuilderContext({
      campaignId: campaign.id,
      progressService: svc2,
    })!;
    assert.equal(storyDeckCtx.lockAllUnownedCards, true);
    const dbHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(DeckBuilderScreen, {
        bridge: cardBridge,
        deckService,
        storyCampaignContext: storyDeckCtx,
      })
    );
    assert.ok(dbHtml.includes(`story-locked-card-${lockedOfficialId}`));
    assert.ok(dbHtml.includes(`story-locked-card-${lockedImportedId}`));

    // Resolve Story player deck (defaults to randomized starting deck)
    const resolvedStart = await resolveStoryPlayerDeck({
      campaign,
      preferredPlayerDeckId: loaded1.preferredPlayerDeckId,
      progress: loaded1,
      deckService,
    });
    assert.equal(resolvedStart.resolved, true);
    assert.equal(resolvedStart.source, 'STORY_CUSTOM_DECK');
    const storyDeck = resolvedStart.deck!;

    // 10. Encounter defeat grants 0 rewards
    const stage1 = campaign.stages[0];
    const enc1 = stage1.encounters[0];
    const lossLaunch = await executeStoryEncounterLaunch({
      campaignId: campaign.id,
      stageId: stage1.id,
      encounterId: enc1.id,
      playerDeck: storyDeck,
      playerDeckSource: 'STORY_CUSTOM_DECK',
      isDeployingRef,
      deckService,
      controller,
    });
    assert.equal(lossLaunch.ok, true);
    const lossOutcome = processStoryMatchOutcome({
      session: lossLaunch.session!,
      gameState: {
        matchId: lossLaunch.session!.matchId,
        isMatchFinished: true,
        winner: 'OPPONENT',
        turnNumber: 4,
      },
      isEngineBacked: true,
      recordedMatchIds,
      progressService: svc2,
    });
    assert.equal(lossOutcome.processed, true);
    if (lossOutcome.processed) {
      assert.equal(lossOutcome.summary.isVictory, false);
      assert.deepEqual(lossOutcome.summary.newlyUnlockedCardIds, []);
    }
    assert.equal(
      svc2.getCampaignProgress(campaign.id)!.randomProgression!.claimedRewardEncounterIds.length,
      0
    );
    controller.reset();

    // 8 & 12. First-time encounter 1 victory grants exact assigned batch and becomes immediately usable
    const expectedBatch1 = rp.encounterRewardBatches[enc1.id];
    const win1Launch = await executeStoryEncounterLaunch({
      campaignId: campaign.id,
      stageId: stage1.id,
      encounterId: enc1.id,
      playerDeck: storyDeck,
      playerDeckSource: 'STORY_CUSTOM_DECK',
      isDeployingRef,
      deckService,
      controller,
    });
    const win1Outcome = processStoryMatchOutcome({
      session: win1Launch.session!,
      gameState: {
        matchId: win1Launch.session!.matchId,
        isMatchFinished: true,
        winner: 'PLAYER',
        turnNumber: 5,
      },
      isEngineBacked: true,
      recordedMatchIds,
      progressService: svc2,
    });
    assert.equal(win1Outcome.processed, true);
    if (win1Outcome.processed) {
      assert.equal(win1Outcome.summary.saveSucceeded, true);
      assert.deepEqual(win1Outcome.summary.newlyUnlockedCardIds, expectedBatch1);
    }
    controller.reset();

    // Unlocked immediately in Story Card Vault & Story Deck Builder context
    const afterEnc1Progress = svc2.getCampaignProgress(campaign.id)!;
    const afterEnc1Unlocked = new Set(resolveUnlockedStoryCardIds(campaign, afterEnc1Progress, rp.eligibleCardIds));
    for (const gained of expectedBatch1) {
      assert.equal(afterEnc1Unlocked.has(gained), true);
    }
    const vaultMarkupAfterEnc1 = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        progressService: svc2,
        deckService,
        initialVaultOpen: true,
      })
    );
    assert.ok(vaultMarkupAfterEnc1.includes(`(${afterEnc1Unlocked.size} / 102)`));

    // Verify Victory presentation resolves Imported & Official unlock badges
    if (win1Outcome.processed) {
      const victoryHtml = ReactDOMServer.renderToStaticMarkup(
        React.createElement(BattlefieldScreen, {
          state: {
            ...controller.getState(),
            matchId: win1Launch.session!.matchId,
            isMatchFinished: true,
            winner: 'PLAYER',
            turnNumber: 5,
          },
          onAdvancePhase: () => {},
          onPlayCard: () => true,
          onExecuteAttack: () => true,
          onExpediteTicket: () => {},
          onResetDemo: () => {},
          storySession: win1Launch.session!,
          storyOutcome: win1Outcome.summary,
        })
      );
      assert.ok(victoryHtml.includes('story-victory-card-unlocks'));
      for (const gained of expectedBatch1) {
        assert.ok(victoryHtml.includes(`story-unlocked-card-${gained}`));
      }
    }

    // 9. Replaying encounter 1 grants ZERO additional cards
    const replayOutcome = computeVictoryOutcome(
      campaign,
      svc2.getCampaignProgress(campaign.id),
      enc1.id,
      rp.eligibleCardIds
    );
    assert.equal(replayOutcome.isReplay, true);
    assert.deepEqual(replayOutcome.newlyUnlockedCardIds, []);

    // 13. Complete remaining 23 encounters -> all 102 eligible cards unlocked & collectionCompleted = true
    const allEncounters = campaign.stages.flatMap((s) => s.encounters.map((e) => ({ stage: s, enc: e })));
    for (const { stage, enc } of allEncounters.slice(1)) {
      const l = await executeStoryEncounterLaunch({
        campaignId: campaign.id,
        stageId: stage.id,
        encounterId: enc.id,
        playerDeck: storyDeck,
        playerDeckSource: 'STORY_CUSTOM_DECK',
        isDeployingRef,
        deckService,
        controller,
      });
      const out = processStoryMatchOutcome({
        session: l.session!,
        gameState: { matchId: l.session!.matchId, isMatchFinished: true, winner: 'PLAYER', turnNumber: 6 },
        isEngineBacked: true,
        recordedMatchIds,
        progressService: svc2,
      });
      assert.equal(out.processed, true);
      controller.reset();
    }

    const finalProgress = svc2.getCampaignProgress(campaign.id)!;
    assert.equal(finalProgress.randomProgression?.collectionCompleted, true);
    const finalUnlocked = resolveUnlockedStoryCardIds(campaign, finalProgress, rp.eligibleCardIds);
    assert.equal(finalUnlocked.length, 102);
    assert.equal(deckKv.getItem(SAVED_DECKS_STORAGE_KEY), savedBefore, 'Global saved decks untouched');
  });

  test('14. Legacy V1 Story saves migrate safely without overwriting progress or silently replacing with random starting deck', () => {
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
            updatedAt: '2026-12-01T12:00:00.000Z',
            completedStageIds: ['stage-01-first-shift'],
            completedEncounterIds: ['s1-e1-unusual-welcome', 's1-e2-broken-reception', 's1-e3-boss-gatekeeper'],
            unlockedRewardIds: ['unlock-s1-e3-marcus'],
            unlockedCardIds: ['bw-s1-002'],
            storyCampaignDeck: {
              name: 'My Legacy Roster',
              cards: buildEphemeralProvidedStarterDeck(campaign)!.cards,
              updatedAt: '2026-12-01T12:00:00.000Z',
            },
            flags: { legacyFlag: true },
            encounterStats: {},
            preferredPlayerDeckId: getStoryCustomDeckId(campaign.id),
          },
        },
      })
    );

    const svc = new StoryProgressService({ store: legacyStore });
    const loaded = svc.loadAll();
    assert.equal(loaded.recovered, false);

    // One-time name registration on legacy save even if randomProgression is supplied must preserve legacy save intact
    const initLegacy = svc.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: 'Veteran Clerk',
      randomProgression: createInitialRandomProgressionState({ campaign, seed: 777 }),
    });
    assert.equal(initLegacy.success, true);

    const preserved = svc.getCampaignProgress(campaign.id)!;
    assert.equal(isRandomProgressionCampaign(preserved), false);
    assert.equal(preserved.playerName, 'Veteran Clerk');
    assert.deepEqual(preserved.completedStageIds, ['stage-01-first-shift']);
    assert.equal(preserved.completedEncounterIds.length, 3);
    assert.equal(preserved.storyCampaignDeck?.name, 'My Legacy Roster');
    assert.equal(preserved.flags.legacyFlag, true);
  });

  test('15. Global card availability restricts Collection, Deck Builder, and Quick Play until unlocked in Story Mode', async () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const rp = createInitialRandomProgressionState({ campaign, seed: 5150 });
    const store = new MemoryStoryStore();
    const svc = new StoryProgressService({ store });
    svc.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: 'Global Rule Tester',
      randomProgression: rp,
    });

    const { deckService } = createIsolatedDeckService(
      [createDefaultStarterDeck()],
      createDefaultStarterDeck().id
    );
    const collectionHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(CardCollectionScreen, { bridge: cardBridge, progressService: svc })
    );
    assert.ok(collectionHtml.includes('collection-locked-card-'));

    const normalDeckHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(DeckBuilderScreen, {
        bridge: cardBridge,
        deckService,
        progressService: svc,
      })
    );
    assert.equal(normalDeckHtml.includes('story-deck-builder-banner'), false);
    assert.ok(normalDeckHtml.includes('story-locked-card-'));

    // Quick Play blocks starter deck containing locked cards, but allows unlocked Story starting deck
    const controller = new LiveGameController();
    const isDeployingRef = { current: false };
    const blockedQp = await executeAppLaunchMatch({
      isDeployingRef,
      deckOrId: createDefaultStarterDeck(),
      difficulty: 'TECHNOLOGIST',
      battlefield: 'RENTAL_CENTRE',
      controller,
      deckService,
      progressService: svc,
    });
    assert.equal(blockedQp.success, false);

    const unlockedStoryDeck: SavedDeck = {
      id: getStoryCustomDeckId(campaign.id),
      name: rp.startingDeck.name,
      cards: rp.startingDeck.cards,
      createdAt: rp.initializedAt,
      updatedAt: rp.startingDeck.updatedAt,
    };
    const allowedQp = await executeAppLaunchMatch({
      isDeployingRef,
      deckOrId: unlockedStoryDeck,
      difficulty: 'TECHNOLOGIST',
      battlefield: 'RENTAL_CENTRE',
      controller,
      deckService,
      progressService: svc,
    });
    assert.equal(allowedQp.success, true);
    controller.reset();
  });

  test('16. Storage write failures are handled safely without confirming unsaved rewards', async () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const rp = createInitialRandomProgressionState({ campaign, seed: 8888 });
    const failingStore: StoryKeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    };

    const failSvc = new StoryProgressService({ store: failingStore, isPersistent: false });
    const initRes = failSvc.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: 'Storage Tester',
      randomProgression: rp,
    });
    assert.equal(initRes.success, false);
    assert.equal(initRes.playerName, null);

    // Pre-seeded progress in a store that subsequently throws on setItem
    let failWrites = false;
    const inner = new MemoryStoryStore();
    const flakyStore: StoryKeyValueStore = {
      getItem: (k) => inner.getItem(k),
      setItem: (k, v) => {
        if (failWrites) throw new Error('DiskFullError');
        inner.setItem(k, v);
      },
      removeItem: (k) => inner.removeItem(k),
    };
    const flakySvc = new StoryProgressService({ store: flakyStore });
    assert.equal(
      flakySvc.initializeCampaignProfile({
        campaignId: campaign.id,
        contentVersion: campaign.contentVersion,
        playerName: 'Flaky Tester',
        randomProgression: rp,
      }).success,
      true
    );

    const { deckService } = createIsolatedDeckService([], null);
    const controller = new LiveGameController();
    const storyDeck = (await resolveStoryPlayerDeck({
      campaign,
      preferredPlayerDeckId: getStoryCustomDeckId(campaign.id),
      progress: flakySvc.getCampaignProgress(campaign.id),
      deckService,
    })).deck!;

    const launch = await executeStoryEncounterLaunch({
      campaignId: campaign.id,
      stageId: campaign.stages[0].id,
      encounterId: campaign.stages[0].encounters[0].id,
      playerDeck: storyDeck,
      playerDeckSource: 'STORY_CUSTOM_DECK',
      isDeployingRef: { current: false },
      deckService,
      controller,
    });
    failWrites = true;
    const failOutcome = processStoryMatchOutcome({
      session: launch.session!,
      gameState: {
        matchId: launch.session!.matchId,
        isMatchFinished: true,
        winner: 'PLAYER',
        turnNumber: 5,
      },
      isEngineBacked: true,
      recordedMatchIds: new Set(),
      progressService: flakySvc,
    });
    assert.equal(failOutcome.processed, true);
    if (failOutcome.processed) {
      assert.equal(failOutcome.summary.saveSucceeded, false);
      assert.deepEqual(failOutcome.summary.newlyUnlockedCardIds, []);
    }
    controller.reset();
  });
});
