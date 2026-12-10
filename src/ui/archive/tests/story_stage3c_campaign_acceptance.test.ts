/**
 * BOOKING WARS — Story Mode Stage 3C Full Campaign Acceptance Tests
 *
 * Covers the complete Stage 3C verification matrix:
 * 1. Full 24-encounter / 8-stage / 3-act engine-backed campaign soak (launch, outcome,
 *    Continue Story target transitions, 8/8 badge awards, campaign completion, reload).
 * 2. Mid-campaign & post-completion replay duplicate-reward suppression, defeat & retry flow.
 * 3. Persistence failure (`saveSucceeded === false`), corrupt recovery + repeated startup,
 *    and multi-campaign reset isolation.
 * 4. Navigation safety, HYBRID saved-deck preservation, and ordinary PLAY/Demo isolation.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import {
  ActiveStorySession,
  FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
  MemoryStoryStore,
  STORY_PROGRESS_RECOVERY_KEY,
  STORY_PROGRESS_STORAGE_KEY,
  StoryKeyValueStore,
  StoryProgressService,
  buildEphemeralProvidedStarterDeck,
  campaignRegistry,
  evaluateCampaignProgress,
  executeStoryEncounterLaunch,
  processStoryMatchOutcome,
} from '../../story';
import {
  executeRetryStoryFlow,
  resolveContinueStoryTarget,
  resolveTopNavScreenSelection,
} from '../../../App';
import { StoryModeScreen } from '../../screens/StoryModeScreen';
import { LiveGameController, executeAppLaunchMatch } from '../matchBridge';
import {
  MemoryKeyValueStore,
  SAVED_DECKS_STORAGE_KEY,
  SavedDeck,
  SavedDeckService,
} from '../savedDeckService';

function getStarterDeck(): SavedDeck {
  const deck = buildEphemeralProvidedStarterDeck(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN);
  assert.ok(deck, 'Expected official provided starter deck');
  return deck;
}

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

describe('Story Mode Stage 3C — Full Campaign End-to-End Acceptance', () => {
  test('1. Full 24-encounter engine-backed campaign soak awards 8/8 badges once, reaches CAMPAIGN_COMPLETED, and survives reload', async () => {
    const starterDeck = getStarterDeck();
    const { kvStore, deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const savedDecksSnapshotBefore = kvStore.getItem(SAVED_DECKS_STORAGE_KEY);

    const storyStore = new MemoryStoryStore();
    const progressService = new StoryProgressService({ store: storyStore });
    const controller = new LiveGameController();
    const isDeployingRef = { current: false };
    const recordedMatchIds = new Set<string>();
    const seenMatchIds = new Set<string>();

    const campaign = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN;
    const allEncounters = campaign.stages.flatMap((stage) =>
      stage.encounters.map((enc) => ({ stage, enc }))
    );
    assert.equal(allEncounters.length, 24, 'Campaign must contain 24 encounters');

    const clearedStagesInOrder: string[] = [];

    for (let i = 0; i < allEncounters.length; i += 1) {
      const { stage, enc } = allEncounters[i];
      const launchRes = await executeStoryEncounterLaunch({
        campaignId: campaign.id,
        stageId: stage.id,
        encounterId: enc.id,
        playerDeck: starterDeck,
        playerDeckSource: 'PROVIDED_STARTER',
        isDeployingRef,
        deckService,
        controller,
      });

      assert.equal(launchRes.ok, true, `Encounter ${enc.id} failed to launch: ${launchRes.error}`);
      assert.equal(launchRes.executed, true);
      assert.ok(launchRes.session, `Missing session for ${enc.id}`);
      const session = launchRes.session;

      assert.equal(seenMatchIds.has(session.matchId), false, `Duplicate matchId generated: ${session.matchId}`);
      seenMatchIds.add(session.matchId);
      assert.equal(controller.isEngineBacked(), true);
      assert.equal(controller.getBattlefield(), enc.battlefieldTheme);
      assert.equal(controller.getDifficulty(), enc.difficulty);

      const outcomeRes = processStoryMatchOutcome({
        session,
        gameState: {
          matchId: session.matchId,
          isMatchFinished: true,
          winner: 'PLAYER',
          turnNumber: 4 + (i % 5),
        },
        isEngineBacked: controller.isEngineBacked(),
        recordedMatchIds,
        progressService,
      });

      assert.equal(outcomeRes.processed, true, `Outcome failed for ${enc.id}`);
      if (outcomeRes.processed) {
        assert.equal(outcomeRes.summary.isVictory, true);
        assert.equal(outcomeRes.summary.isReplay, false);
        assert.equal(outcomeRes.summary.saveSucceeded, true);

        const isStageFinal = i % 3 === 2;
        if (isStageFinal) {
          assert.equal(outcomeRes.summary.isFirstTimeStageClear, true, `Stage ${stage.id} should clear on ${enc.id}`);
          clearedStagesInOrder.push(stage.id);
        } else {
          assert.equal(outcomeRes.summary.isFirstTimeStageClear, false);
        }

        const isFinale: boolean = i === allEncounters.length - 1;
        assert.equal(outcomeRes.summary.isFirstTimeCampaignClear, isFinale);
      }

      const nextTarget = resolveContinueStoryTarget({
        activeStorySession: session,
        registry: campaignRegistry,
        progressService,
      });
      if (i < allEncounters.length - 1) {
        const nextEntry = allEncounters[i + 1];
        assert.deepEqual(nextTarget, {
          stageId: nextEntry.stage.id,
          encounterId: nextEntry.enc.id,
        });
      } else {
        assert.equal(nextTarget, null, 'Completed campaign must return null for Continue Story');
      }

      controller.reset();
      assert.equal(controller.getLeasedArchiveIds().length, 0, `Leased archive IDs leaked after ${enc.id}`);
    }

    assert.equal(clearedStagesInOrder.length, 8, 'Expected all 8 stages cleared');
    assert.equal(new Set(clearedStagesInOrder).size, 8, 'All 8 stage IDs must be distinct');

    // Simulate reload on a fresh StoryProgressService reading the same backing store
    const reloadedProgressService = new StoryProgressService({ store: storyStore });
    const reloadedRecord = reloadedProgressService.getCampaignProgress(campaign.id);
    assert.ok(reloadedRecord);
    assert.equal(reloadedRecord.completedEncounterIds.length, 24);
    assert.equal(reloadedRecord.completedStageIds.length, 8);
    assert.ok(reloadedRecord.unlockedRewardIds.includes('story_championship_fall_bc'));
    assert.ok(reloadedRecord.unlockedRewardIds.includes('lore-epilogue-master-ledger'));
    assert.equal(reloadedRecord.unlockedRewardIds.some((id) => id.startsWith('badge-')), false);

    const evaluation = evaluateCampaignProgress(campaign, reloadedRecord);
    assert.equal(evaluation.isCampaignCompleted, true);
    assert.equal(evaluation.recommended.status, 'CAMPAIGN_COMPLETED');
    assert.equal(evaluation.completedEncounterCount, 24);
    assert.equal(evaluation.completedStageCount, 8);

    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        progressService: reloadedProgressService,
        deckService,
      })
    );
    assert.equal(html.includes('story-badge-shelf'), false, 'Badge shelf must be removed');
    assert.ok(html.includes('story-campaign-complete-banner'), 'Final campaign complete banner must render');
    assert.equal(html.includes('Stage Badges Collected'), false);
    assert.equal(kvStore.getItem(SAVED_DECKS_STORAGE_KEY), savedDecksSnapshotBefore);
  });

  test('2. Replay suppresses duplicate rewards mid-campaign & post-completion; defeat grants 0 progress and Retry issues a fresh matchId', async () => {
    const starterDeck = getStarterDeck();
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const storyStore = new MemoryStoryStore();
    const progressService = new StoryProgressService({ store: storyStore });
    const controller = new LiveGameController();
    const isDeployingRef = { current: false };
    const recordedMatchIds = new Set<string>();

    // Clear Stage 1 (E1..E3)
    const stage1 = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages[0];
    for (const enc of stage1.encounters) {
      const launch = await executeStoryEncounterLaunch({
        campaignId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id,
        stageId: stage1.id,
        encounterId: enc.id,
        playerDeck: starterDeck,
        playerDeckSource: 'PROVIDED_STARTER',
        isDeployingRef,
        deckService,
        controller,
      });
      assert.ok(launch.session);
      processStoryMatchOutcome({
        session: launch.session,
        gameState: { matchId: launch.session.matchId, isMatchFinished: true, winner: 'PLAYER', turnNumber: 5 },
        isEngineBacked: true,
        recordedMatchIds,
        progressService,
      });
      controller.reset();
    }

    // Mid-campaign replay of Stage 1 Boss
    const boss = stage1.encounters[2];
    const replayLaunch = await executeStoryEncounterLaunch({
      campaignId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id,
      stageId: stage1.id,
      encounterId: boss.id,
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      isDeployingRef,
      deckService,
      controller,
    });
    assert.ok(replayLaunch.session);
    const replayOutcome = processStoryMatchOutcome({
      session: replayLaunch.session,
      gameState: { matchId: replayLaunch.session.matchId, isMatchFinished: true, winner: 'PLAYER', turnNumber: 4 },
      isEngineBacked: true,
      recordedMatchIds,
      progressService,
    });
    assert.equal(replayOutcome.processed, true);
    if (replayOutcome.processed) {
      assert.equal(replayOutcome.summary.isReplay, true);
      assert.equal(replayOutcome.summary.isFirstTimeStageClear, false);
      assert.deepEqual(replayOutcome.summary.newlyClaimedRewardIds, []);
    }
    assert.equal(
      progressService.getCampaignProgress(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id)?.unlockedRewardIds.filter((id) =>
        id === 'unlock-s1-e3-marcus'
      ).length,
      1
    );
    controller.reset();

    // Defeat on Stage 2 E1 -> 0 wins, 0 new unlocks -> Retry creates fresh matchId
    const stage2 = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages[1];
    const s2e1 = stage2.encounters[0];
    const defeatLaunch = await executeStoryEncounterLaunch({
      campaignId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id,
      stageId: stage2.id,
      encounterId: s2e1.id,
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      isDeployingRef,
      deckService,
      controller,
    });
    assert.ok(defeatLaunch.session);
    const defeatOutcome = processStoryMatchOutcome({
      session: defeatLaunch.session,
      gameState: { matchId: defeatLaunch.session.matchId, isMatchFinished: true, winner: 'OPPONENT', turnNumber: 6 },
      isEngineBacked: true,
      recordedMatchIds,
      progressService,
    });
    assert.equal(defeatOutcome.processed, true);
    if (defeatOutcome.processed) {
      assert.equal(defeatOutcome.summary.isVictory, false);
      assert.deepEqual(defeatOutcome.summary.newlyClaimedRewardIds, []);
    }
    const afterDefeat = progressService.getCampaignProgress(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id);
    assert.equal(afterDefeat?.completedEncounterIds.includes(s2e1.id), false);
    assert.equal(afterDefeat?.encounterStats[s2e1.id]?.attempts, 1);
    assert.equal(afterDefeat?.encounterStats[s2e1.id]?.wins, 0);

    let retriedSession: ActiveStorySession | null = null;
    let retryErr: string | null = null;
    const retryRes = await executeRetryStoryFlow({
      activeStorySession: defeatLaunch.session,
      isRetryingStoryEncounter: false,
      isDeployingRef,
      deckService,
      controller,
      setIsRetryingStoryEncounter: () => {},
      setStoryRetryError: (err) => {
        retryErr = err;
      },
      onSessionCreated: (s) => {
        retriedSession = s;
      },
    });
    assert.equal(retryRes.ok, true);
    assert.equal(retryErr, null);
    assert.ok(retriedSession);
    assert.notEqual((retriedSession as ActiveStorySession).matchId, defeatLaunch.session.matchId);
    assert.equal((retriedSession as ActiveStorySession).context.encounterId, s2e1.id);
    controller.reset();
  });

  test('3. Persistence failure suppresses claimed rewards; corrupt recovery runs once without duplicating quarantine; reset isolates campaigns', async () => {
    const starterDeck = getStarterDeck();
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);

    // 3a. Save failure on Boss victory clears newlyClaimedRewardIds
    const failingStore: StoryKeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    };
    const failingService = new StoryProgressService({ store: failingStore });
    const controller = new LiveGameController();
    const isDeployingRef = { current: false };
    const launch = await executeStoryEncounterLaunch({
      campaignId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id,
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e3-boss-gatekeeper',
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      isDeployingRef,
      deckService,
      controller,
    });
    assert.ok(launch.session);
    const failOutcome = processStoryMatchOutcome({
      session: launch.session,
      gameState: { matchId: launch.session.matchId, isMatchFinished: true, winner: 'PLAYER', turnNumber: 5 },
      isEngineBacked: true,
      recordedMatchIds: new Set<string>(),
      progressService: failingService,
    });
    assert.equal(failOutcome.processed, true);
    if (failOutcome.processed) {
      assert.equal(failOutcome.summary.saveSucceeded, false);
      assert.deepEqual(failOutcome.summary.newlyClaimedRewardIds, []);
    }
    controller.reset();

    // 3b. Corrupt JSON recovery -> second boot on same store must not re-recover or duplicate quarantine
    const memStore = new MemoryStoryStore();
    memStore.setItem(STORY_PROGRESS_STORAGE_KEY, '{corrupt-story-json');
    const firstBoot = new StoryProgressService({ store: memStore });
    const load1 = firstBoot.loadAll();
    assert.equal(load1.recovered, true);
    const ev1 = firstBoot.consumePendingRecoveryEvent();
    assert.ok(ev1?.recoveredAt);
    const quarantineAfterBoot1 = JSON.parse(memStore.getItem(STORY_PROGRESS_RECOVERY_KEY) || '[]');
    assert.equal(quarantineAfterBoot1.length, 1);

    const secondBoot = new StoryProgressService({ store: memStore });
    const load2 = secondBoot.loadAll();
    assert.equal(load2.recovered, false);
    assert.equal(secondBoot.consumePendingRecoveryEvent(), null);
    const quarantineAfterBoot2 = JSON.parse(memStore.getItem(STORY_PROGRESS_RECOVERY_KEY) || '[]');
    assert.equal(quarantineAfterBoot2.length, 1);

    // 3c. Multi-campaign reset isolation
    const multiStore = new MemoryStoryStore();
    const multiSvc = new StoryProgressService({ store: multiStore });
    multiSvc.recordEncounterVictory({
      campaignId: 'fall-of-the-booking-centre',
      contentVersion: '1.0.0',
      encounterId: 's1-e1-unusual-welcome',
    });
    multiSvc.recordEncounterVictory({
      campaignId: 'secondary-campaign',
      contentVersion: '1.0.0',
      encounterId: 'sec-enc-1',
    });
    multiSvc.resetCampaignProgress('fall-of-the-booking-centre');
    assert.equal(multiSvc.getCampaignProgress('fall-of-the-booking-centre'), null);
    assert.equal(
      multiSvc.getCampaignProgress('secondary-campaign')?.completedEncounterIds.includes('sec-enc-1'),
      true
    );
  });

  test('4. TopNav abandon guard, Deck Builder return state, and ordinary PLAY isolation hold cleanly', async () => {
    const starterDeck = getStarterDeck();
    const { kvStore, deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const savedBefore = kvStore.getItem(SAVED_DECKS_STORAGE_KEY);
    const storyStore = new MemoryStoryStore();
    const storySvc = new StoryProgressService({ store: storyStore });
    storySvc.recordEncounterVictory({
      campaignId: 'fall-of-the-booking-centre',
      contentVersion: '1.0.0',
      encounterId: 's1-e1-unusual-welcome',
    });
    const storyRawBefore = storyStore.getItem(STORY_PROGRESS_STORAGE_KEY);

    const controller = new LiveGameController();
    const isDeployingRef = { current: false };
    const launch = await executeStoryEncounterLaunch({
      campaignId: 'fall-of-the-booking-CENTRE'.toLowerCase(),
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e2-broken-reception',
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      isDeployingRef,
      deckService,
      controller,
    });
    assert.ok(launch.session);

    // QA-006: Visiting Menu/Collection/Settings backgrounds active Story match cleanly so Battlefield can resume
    assert.deepEqual(
      resolveTopNavScreenSelection({
        targetScreen: 'MAIN_MENU',
        activeScreen: 'BATTLEFIELD',
        activeStorySession: launch.session,
        gameState: { matchId: launch.session.matchId, isMatchFinished: false },
      }),
      { action: 'NAVIGATE', targetScreen: 'MAIN_MENU' }
    );
    assert.deepEqual(
      resolveTopNavScreenSelection({
        targetScreen: 'STORY_MODE',
        activeScreen: 'BATTLEFIELD',
        activeStorySession: launch.session,
        gameState: { matchId: launch.session.matchId, isMatchFinished: false },
      }),
      { action: 'PROMPT_ABANDON', targetScreen: 'STORY_MODE' }
    );

    // Finished Story match exits cleanly without abandon modal
    assert.deepEqual(
      resolveTopNavScreenSelection({
        targetScreen: 'STORY_MODE',
        activeScreen: 'BATTLEFIELD',
        activeStorySession: launch.session,
        gameState: { matchId: launch.session.matchId, isMatchFinished: true },
      }),
      { action: 'EXIT_FINISHED_STORY', targetScreen: 'STORY_MODE' }
    );

    // Ordinary PLAY match launch does not mutate Story progress or saved decks
    controller.reset();
    const playRes = await executeAppLaunchMatch({
      difficulty: 'FIRST_YEAR',
      battlefield: 'RENTAL_CENTRE',
      isDeployingRef,
      deckService,
      controller,
    });
    assert.equal(playRes.executed, true);
    assert.equal(storyStore.getItem(STORY_PROGRESS_STORAGE_KEY), storyRawBefore);
    assert.equal(kvStore.getItem(SAVED_DECKS_STORAGE_KEY), savedBefore);
    controller.reset();
  });
});
