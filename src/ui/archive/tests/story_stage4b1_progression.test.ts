/**
 * BOOKING WARS — Story Mode Stage 4B-1: Campaign Card Progression & Unlocks Tests
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
  MemoryStoryStore,
  STORY_PROGRESS_STORAGE_KEY,
  StoryKeyValueStore,
  StoryProgressService,
  buildEphemeralProvidedStarterDeck,
  campaignRegistry,
  computeVictoryOutcome,
  executeStoryEncounterLaunch,
  getCampaignStarterPoolIds,
  getStoryCustomDeckId,
  processStoryMatchOutcome,
  reconcileRetroactiveUnlocks,
  resolveStoryPlayerDeck,
  resolveUnlockedStoryCardIds,
  validateCampaignDefinition,
  validateStoryCustomDeckPool,
} from '../../story';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import { LiveGameController, validateRosterForMatch } from '../matchBridge';
import {
  MemoryKeyValueStore,
  SAVED_DECKS_STORAGE_KEY,
  SavedDeck,
  SavedDeckService,
} from '../savedDeckService';

const EXPECTED_TEN_UNLOCKS = [
  'bw-s1-002',
  'bw-s1-003',
  'bw-s1-013',
  'bw-s1-023',
  'bw-s1-015',
  'bw-s1-004',
  'bw-s1-022',
  'bw-s1-005',
  'bw-s1-026',
  'bw-s1-009',
] as const;

function createIsolatedDeckService(decks: SavedDeck[], activeDeckId: string | null) {
  const kvStore = new MemoryKeyValueStore();
  kvStore.setItem(
    SAVED_DECKS_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      activeDeckId,
      decks,
      savedAt: '2026-12-01T00:00:00.000Z',
    })
  );
  return {
    kvStore,
    deckService: new SavedDeckService(kvStore, true),
  };
}

describe('Story Mode Stage 4B-1 — Progression Foundation, Unlocks & AI Rebalancing', () => {
  test('1. Starter pool (16 IDs) and starter deck (30 cards, 1 Supervisor) are distinct and tournament-legal', async () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const starterPool = getCampaignStarterPoolIds(campaign);
    assert.equal(starterPool.length, 16);
    for (const lockedId of EXPECTED_TEN_UNLOCKS) {
      assert.equal(starterPool.includes(lockedId), false, `Starter pool must not include ${lockedId}`);
    }

    const starterDeck = buildEphemeralProvidedStarterDeck(campaign);
    assert.ok(starterDeck);
    assert.equal(starterDeck.cards.length, 16);
    const totalQty = starterDeck.cards.reduce((s, c) => s + c.quantity, 0);
    assert.equal(totalQty, 30);

    const report = await validateRosterForMatch(starterDeck);
    assert.equal(report.valid, true, report.errors.join('; '));
    assert.equal(report.supervisorCount, 1);

    const initialUnlocked = resolveUnlockedStoryCardIds(campaign, null, OFFICIAL_SET_1_CARDS.map((c) => c.playableCardId));
    assert.deepEqual(new Set(initialUnlocked), new Set(starterPool));
  });

  test('2. Full 24-encounter progression unlocks all 10 Official cards, Stage 8 completion rewards, and suppresses replay duplicates', async () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const starterDeck = buildEphemeralProvidedStarterDeck(campaign)!;
    const { kvStore, deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const savedBefore = kvStore.getItem(SAVED_DECKS_STORAGE_KEY);

    const storyStore = new MemoryStoryStore();
    const progressService = new StoryProgressService({ store: storyStore });
    const controller = new LiveGameController();
    const isDeployingRef = { current: false };
    const recordedMatchIds = new Set<string>();

    const allEncounters = campaign.stages.flatMap((s) => s.encounters.map((e) => ({ stage: s, enc: e })));
    const unlockedInOrder: string[] = [];

    for (const { stage, enc } of allEncounters) {
      const launch = await executeStoryEncounterLaunch({
        campaignId: campaign.id,
        stageId: stage.id,
        encounterId: enc.id,
        playerDeck: starterDeck,
        playerDeckSource: 'PROVIDED_STARTER',
        isDeployingRef,
        deckService,
        controller,
      });
      assert.equal(launch.ok, true);
      const res = processStoryMatchOutcome({
        session: launch.session!,
        gameState: { matchId: launch.session!.matchId, isMatchFinished: true, winner: 'PLAYER', turnNumber: 5 },
        isEngineBacked: true,
        recordedMatchIds,
        progressService,
      });
      assert.equal(res.processed, true);
      if (res.processed) {
        assert.equal(res.summary.saveSucceeded, true);
        unlockedInOrder.push(...(res.summary.newlyUnlockedCardIds ?? []));
      }
      controller.reset();
    }

    assert.deepEqual(unlockedInOrder, [...EXPECTED_TEN_UNLOCKS]);

    const finalProgress = progressService.getCampaignProgress(campaign.id)!;
    assert.equal(finalProgress.unlockedCardIds?.length, 10);
    assert.equal(finalProgress.unlockedRewardIds.some((id) => id.startsWith('badge-')), false);
    assert.ok(finalProgress.unlockedRewardIds.includes('story_championship_fall_bc'));
    assert.ok(finalProgress.unlockedRewardIds.includes('lore-epilogue-master-ledger'));

    const allResolved = resolveUnlockedStoryCardIds(
      campaign,
      finalProgress,
      OFFICIAL_SET_1_CARDS.map((c) => c.playableCardId)
    );
    assert.equal(allResolved.length, 26);

    // Replay Stage 1 Boss & Stage 8 Boss -> zero duplicate unlocks or rewards
    for (const replayEncId of ['s1-e3-boss-gatekeeper', 's8-e3-boss-first-registrar']) {
      const replayOutcome = computeVictoryOutcome(
        campaign,
        progressService.getCampaignProgress(campaign.id),
        replayEncId,
        OFFICIAL_SET_1_CARDS.map((c) => c.playableCardId)
      );
      assert.equal(replayOutcome.isReplay, true);
      assert.deepEqual(replayOutcome.newlyClaimedRewardIds, []);
      assert.deepEqual(replayOutcome.newlyUnlockedCardIds, []);
    }

    assert.equal(kvStore.getItem(SAVED_DECKS_STORAGE_KEY), savedBefore);
  });

  test('3. Defeat & failed-save suppress unlock announcements; retroactive reconciliation & corrupt field sanitization preserve clears', async () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const starterDeck = buildEphemeralProvidedStarterDeck(campaign)!;
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);

    // 3a. Defeat grants 0 unlocks
    const store = new MemoryStoryStore();
    const svc = new StoryProgressService({ store });
    const controller = new LiveGameController();
    const launch = await executeStoryEncounterLaunch({
      campaignId: campaign.id,
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e3-boss-gatekeeper',
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      isDeployingRef: { current: false },
      deckService,
      controller,
    });
    const defeatRes = processStoryMatchOutcome({
      session: launch.session!,
      gameState: { matchId: launch.session!.matchId, isMatchFinished: true, winner: 'OPPONENT', turnNumber: 4 },
      isEngineBacked: true,
      recordedMatchIds: new Set(),
      progressService: svc,
    });
    assert.equal(defeatRes.processed, true);
    if (defeatRes.processed) {
      assert.deepEqual(defeatRes.summary.newlyUnlockedCardIds, []);
      assert.deepEqual(defeatRes.summary.newlyClaimedRewardIds, []);
    }
    controller.reset();

    // 3b. Failed save suppresses newlyUnlockedCardIds & newlyClaimedRewardIds
    const failingStore: StoryKeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    };
    const failSvc = new StoryProgressService({ store: failingStore });
    const launch2 = await executeStoryEncounterLaunch({
      campaignId: campaign.id,
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e3-boss-gatekeeper',
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      isDeployingRef: { current: false },
      deckService,
      controller,
    });
    const failRes = processStoryMatchOutcome({
      session: launch2.session!,
      gameState: { matchId: launch2.session!.matchId, isMatchFinished: true, winner: 'PLAYER', turnNumber: 4 },
      isEngineBacked: true,
      recordedMatchIds: new Set(),
      progressService: failSvc,
    });
    assert.equal(failRes.processed, true);
    if (failRes.processed) {
      assert.equal(failRes.summary.saveSucceeded, false);
      assert.deepEqual(failRes.summary.newlyUnlockedCardIds, []);
      assert.deepEqual(failRes.summary.newlyClaimedRewardIds, []);
    }
    controller.reset();

    // 3c. Pre-Stage-4 save retroactive reconciliation (idempotent) + corrupt unlockedCardIds/storyCampaignDeck sanitization
    const preStage4Store = new MemoryStoryStore();
    preStage4Store.setItem(
      STORY_PROGRESS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: '2026-11-30T00:00:00.000Z',
        activeCampaignId: campaign.id,
        campaigns: {
          [campaign.id]: {
            campaignId: campaign.id,
            lastPlayedContentVersion: '1.0.0',
            startedAt: '2026-11-30T00:00:00.000Z',
            updatedAt: '2026-11-30T00:00:00.000Z',
            completedStageIds: ['stage-01-first-shift'],
            completedEncounterIds: ['s1-e1-unusual-welcome', 's1-e2-broken-reception', 's1-e3-boss-gatekeeper'],
            unlockedRewardIds: ['badge-first-shift'],
            unlockedCardIds: [123, 'bw-s1-002'],
            storyCampaignDeck: 'corrupt-deck-entry',
            flags: {},
            encounterStats: {},
            preferredPlayerDeckId: null,
          },
        },
      })
    );
    const recSvc = new StoryProgressService({ store: preStage4Store });
    const loaded = recSvc.loadAll();
    assert.equal(loaded.recovered, true);
    const rec = recSvc.getCampaignProgress(campaign.id)!;
    assert.deepEqual(rec.completedStageIds, ['stage-01-first-shift']);
    assert.deepEqual(rec.completedEncounterIds.length, 3);
    assert.equal(rec.storyCampaignDeck, null);

    const recon = reconcileRetroactiveUnlocks(
      campaign,
      rec,
      OFFICIAL_SET_1_CARDS.map((c) => c.playableCardId)
    );
    assert.equal(recon.unlockedCardIds.includes('bw-s1-002'), true);
    const persist1 = recSvc.reconcileCampaignCardUnlocks({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      unlockedCardIds: recon.unlockedCardIds,
      rewardIds: recon.missingRewardIds,
    });
    assert.equal(persist1.success, true);
    const persist2 = recSvc.reconcileCampaignCardUnlocks({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      unlockedCardIds: recon.unlockedCardIds,
      rewardIds: recon.missingRewardIds,
    });
    assert.equal(persist2.changed, false);
  });

  test('4. Imported cards (75 variations) stay eligible from Stage 1; locked Official cards rejected from STORY_CUSTOM_DECK; SAVED_DECK unrestricted', async () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const officialIds = OFFICIAL_SET_1_CARDS.map((c) => c.playableCardId);

    // Build 75 imported variation IDs (not in Official Set 1) + check all 75 pass Story pool check at Stage 1
    const importedIds = Array.from({ length: 75 }, (_, i) => `play-imported-var-${i + 1}`);
    const importedEntries = importedIds.map((cardId) => ({ cardId, quantity: 1 }));
    const poolCheckImported = validateStoryCustomDeckPool(campaign, importedEntries, null, officialIds);
    assert.equal(poolCheckImported.valid, true);
    assert.deepEqual(poolCheckImported.lockedCardIds, []);

    // Locked Official card (bw-s1-009) is rejected at Stage 1
    const lockedCheck = validateStoryCustomDeckPool(
      campaign,
      [{ cardId: 'bw-s1-009', quantity: 1 }],
      null,
      officialIds
    );
    assert.equal(lockedCheck.valid, false);
    assert.deepEqual(lockedCheck.lockedCardIds, ['bw-s1-009']);

    // Existing valid SAVED_DECK containing locked Official card bw-s1-009 remains playable as-is in Story Mode
    const savedWithLocked: SavedDeck = {
      id: 'user-saved-deck-with-helena',
      name: 'User Saved Roster',
      cards: [
        { cardId: 'bw-s1-005', quantity: 1 },
        { cardId: 'bw-s1-009', quantity: 2 },
        ...buildEphemeralProvidedStarterDeck(campaign)!.cards.slice(1, 14),
        { cardId: 'bw-s1-024', quantity: 1 },
      ],
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };
    const { deckService } = createIsolatedDeckService([savedWithLocked], savedWithLocked.id);
    const resolved = await resolveStoryPlayerDeck({
      campaign,
      preferredPlayerDeckId: savedWithLocked.id,
      deckService,
    });
    assert.equal(resolved.resolved, true);
    assert.equal(resolved.source, 'SAVED_DECK');
    assert.equal(resolved.deck?.id, savedWithLocked.id);

    // STORY_CUSTOM_DECK resolves cleanly when valid & unlocked
    const storyStore = new MemoryStoryStore();
    const storySvc = new StoryProgressService({ store: storyStore });
    storySvc.saveStoryCampaignDeck({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      deckName: 'My Story Custom Roster',
      cards: buildEphemeralProvidedStarterDeck(campaign)!.cards,
      preferredDeckId: getStoryCustomDeckId(campaign.id),
    });
    const customRes = await resolveStoryPlayerDeck({
      campaign,
      preferredPlayerDeckId: getStoryCustomDeckId(campaign.id),
      progress: storySvc.getCampaignProgress(campaign.id),
      deckService,
    });
    assert.equal(customRes.resolved, true);
    assert.equal(customRes.source, 'STORY_CUSTOM_DECK');
  });

  test('5. All 24 AI rosters validate cleanly; Act I contains zero late-game unlock cards; Stage 1 Boss showcases bw-s1-020 & bw-s1-025', () => {
    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const validation = validateCampaignDefinition(campaign, { cardCatalog: OFFICIAL_SET_1_CARDS });
    assert.equal(validation.valid, true, validation.errors.join('; '));
    assert.equal(validation.completeness, 'COMPLETE');

    const lateGameOnlyIds = new Set(['bw-s1-009', 'bw-s1-013', 'bw-s1-015', 'bw-s1-022', 'bw-s1-023', 'bw-s1-026']);
    const act1Stages = campaign.stages.slice(0, 2);
    for (const stage of act1Stages) {
      for (const enc of stage.encounters) {
        assert.equal(enc.opponentDeck.strategy, 'FIXED_ROSTER');
        if (enc.opponentDeck.strategy === 'FIXED_ROSTER') {
          for (const entry of enc.opponentDeck.cards) {
            assert.equal(
              lateGameOnlyIds.has(entry.cardId),
              false,
              `Act I encounter ${enc.id} must not include late-game unlock card ${entry.cardId}`
            );
          }
        }
      }
    }

    const s1Boss = campaign.stages[0].encounters[2];
    if (s1Boss.opponentDeck.strategy === 'FIXED_ROSTER') {
      const ids = s1Boss.opponentDeck.cards.map((c) => c.cardId);
      assert.equal(ids.includes('bw-s1-020'), true);
      assert.equal(ids.includes('bw-s1-025'), true);
    }
    assert.equal(campaignRegistry.getById(campaign.id)?.id, campaign.id);
  });
});
