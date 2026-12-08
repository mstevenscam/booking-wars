/**
 * BOOKING WARS — Story Mode Stage 3B.2B Session Orchestration & Idempotency Tests
 *
 * Strictly isolated runtime behavioral verification covering:
 * 1. Story encounter launch execution, FIXED_ROSTER preservation, stage-level theme resolution,
 *    exact matchId correlation, failure non-creation, and shared lock deduplication.
 * 2. Exactly-once PLAYER victory recording, stats/reward idempotency, and precondition guards.
 * 3. Exactly-once OPPONENT defeat recording (attempts +1, wins +0, 0 rewards/unlocks).
 * 4. Progression advancement, replay reward/celebration gating, and optional encounter/stage semantics.
 * 5. Persistence failure handling (match outcome preserved, rewards=[] when unsaved, no duplicate retry).
 * 6. Ordinary PLAY / Demo Mode isolation & reload cleanup.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import {
  ActiveStorySession,
  CampaignDefinition,
  CampaignRegistry,
  FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
  MemoryStoryStore,
  STORY_PROGRESS_STORAGE_KEY,
  StoryKeyValueStore,
  StoryProgressService,
  buildEphemeralProvidedStarterDeck,
  defineCampaign,
  evaluateCampaignProgress,
  executeStoryEncounterLaunch,
  processStoryMatchOutcome,
} from '../../story';
import { OFFICIAL_SET_1_CARDS } from '../../officialSet1';
import { StoryModeScreen } from '../../screens/StoryModeScreen';
import {
  LiveGameController,
  executeAppLaunchMatch,
} from '../matchBridge';
import {
  MemoryKeyValueStore,
  SAVED_DECKS_STORAGE_KEY,
  SavedDeck,
  SavedDeckService,
} from '../savedDeckService';

function getOfficialStarterDeck(): SavedDeck {
  const deck = buildEphemeralProvidedStarterDeck(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN);
  assert.ok(deck, 'Expected providedDeck starter');
  return deck;
}

function makeInvalidDeck(id: string, name: string): SavedDeck {
  const starter = getOfficialStarterDeck();
  return {
    id,
    name,
    cards: starter.cards.slice(0, 4).map((c) => ({ cardId: c.cardId, quantity: c.quantity })),
    createdAt: '2026-11-30T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z',
  };
}

function createIsolatedDeckService(decks: SavedDeck[], activeDeckId: string | null) {
  const kvStore = new MemoryKeyValueStore();
  kvStore.setItem(
    SAVED_DECKS_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      activeDeckId,
      decks,
      savedAt: '2026-11-30T00:00:00.000Z',
    })
  );
  return {
    kvStore,
    deckService: new SavedDeckService(kvStore, true),
  };
}

describe('Story Mode Stage 3B.2B — App Session Orchestration & Exactly-Once Outcomes', () => {
  test('1. Story launch creates engine-backed session with exact deck, FIXED_ROSTER, stage-level theme & matchId, and never on failure', async () => {
    const starterDeck = getOfficialStarterDeck();
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const controller = new LiveGameController();
    const isDeployingRef = { current: false };

    // Build custom registry where encounter omits battlefieldTheme so stage.presentation.battlefieldTheme wins
    const clonedCampaign: CampaignDefinition = JSON.parse(
      JSON.stringify(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN)
    );
    clonedCampaign.id = 'stage-theme-campaign';
    clonedCampaign.stages[0].presentation = { battlefieldTheme: 'CHRISTMAS_FANTASY' };
    delete clonedCampaign.stages[0].encounters[0].battlefieldTheme;

    const customRegistry = new CampaignRegistry();
    customRegistry.register(clonedCampaign, { cardCatalog: OFFICIAL_SET_1_CARDS });

    let createdSession: ActiveStorySession | null = null;
    const launchRes = await executeStoryEncounterLaunch({
      campaignId: 'stage-theme-campaign',
      stageId: clonedCampaign.stages[0].id,
      encounterId: clonedCampaign.stages[0].encounters[0].id,
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      isDeployingRef,
      registry: customRegistry,
      deckService,
      controller,
      onSessionCreated: (s) => {
        createdSession = s;
      },
    });

    assert.equal(launchRes.ok, true);
    assert.equal(launchRes.executed, true);
    assert.ok(launchRes.session);
    assert.equal(createdSession, launchRes.session);
    assert.equal(launchRes.session.matchId, controller.getEngineState()?.matchId);
    assert.equal(launchRes.session.matchId, controller.getState().matchId);
    assert.equal(launchRes.session.context.battlefieldTheme, 'CHRISTMAS_FANTASY');
    assert.equal(controller.getBattlefield(), 'CHRISTMAS_FANTASY');
    assert.equal(controller.getDifficulty(), clonedCampaign.stages[0].encounters[0].difficulty);
    assert.equal(controller.isLiveMatch(), true);
    assert.equal(controller.isEngineBacked(), true);
    assert.equal(controller.getAIDeckDiagnostics(), null);
    assert.equal(controller.getLastMatchManifests()?.p2.newlyGenerated, false);
    assert.equal(controller.getLastMatchManifests()?.p1.deckId, starterDeck.id);

    // Failed launch (invalid deck) creates NO active session and preserves prior match cleanly
    let badSessionCreated = false;
    const badLaunch = await executeStoryEncounterLaunch({
      campaignId: 'stage-theme-campaign',
      stageId: clonedCampaign.stages[0].id,
      encounterId: clonedCampaign.stages[0].encounters[0].id,
      playerDeck: makeInvalidDeck('bad_p1', 'Too Short'),
      playerDeckSource: 'SAVED_DECK',
      isDeployingRef,
      registry: customRegistry,
      deckService,
      controller,
      onSessionCreated: () => {
        badSessionCreated = true;
      },
    });
    assert.equal(badLaunch.ok, false);
    assert.equal(badLaunch.session, null);
    assert.equal(badSessionCreated, false);

    // Throwing executor also fails cleanly without creating session or leaving lock stuck
    const thrownLaunch = await executeStoryEncounterLaunch({
      campaignId: 'stage-theme-campaign',
      stageId: clonedCampaign.stages[0].id,
      encounterId: clonedCampaign.stages[0].encounters[0].id,
      playerDeck: starterDeck,
      playerDeckSource: 'SAVED_DECK',
      isDeployingRef,
      registry: customRegistry,
      deckService,
      controller,
      launchExecutor: async () => {
        throw new Error('Unexpected bridge exception');
      },
      onSessionCreated: () => {
        badSessionCreated = true;
      },
    });
    assert.equal(thrownLaunch.ok, false);
    assert.equal(thrownLaunch.session, null);
    assert.equal(badSessionCreated, false);
    assert.equal(isDeployingRef.current, false);
    assert.match(thrownLaunch.error ?? '', /Unexpected bridge exception/);
  });

  test('2. Exactly-once victory recording & full precondition gating', async () => {
    const starterDeck = getOfficialStarterDeck();
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const controller = new LiveGameController();
    const store = new MemoryStoryStore();
    const progressService = new StoryProgressService({ store });
    const isDeployingRef = { current: false };
    const recordedMatchIds = new Set<string>();

    const launch = await executeStoryEncounterLaunch({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      isDeployingRef,
      deckService,
      controller,
    });
    assert.ok(launch.session);
    const session = launch.session;

    // Precondition guards: null session, !isEngineBacked, unfinished match, missing winner, matchId mismatch
    assert.deepEqual(
      processStoryMatchOutcome({
        session: null,
        gameState: { matchId: session.matchId, isMatchFinished: true, winner: 'PLAYER', turnNumber: 4 },
        isEngineBacked: true,
        recordedMatchIds,
        progressService,
      }),
      { processed: false, reason: 'NO_ACTIVE_SESSION' }
    );
    assert.deepEqual(
      processStoryMatchOutcome({
        session,
        gameState: { matchId: session.matchId, isMatchFinished: true, winner: 'PLAYER', turnNumber: 4 },
        isEngineBacked: false,
        recordedMatchIds,
        progressService,
      }),
      { processed: false, reason: 'NOT_ENGINE_BACKED' }
    );
    assert.deepEqual(
      processStoryMatchOutcome({
        session,
        gameState: { matchId: session.matchId, isMatchFinished: false, winner: null, turnNumber: 1 },
        isEngineBacked: true,
        recordedMatchIds,
        progressService,
      }),
      { processed: false, reason: 'MATCH_NOT_FINISHED' }
    );
    assert.deepEqual(
      processStoryMatchOutcome({
        session,
        gameState: { matchId: session.matchId, isMatchFinished: true, winner: null, turnNumber: 4 },
        isEngineBacked: true,
        recordedMatchIds,
        progressService,
      }),
      { processed: false, reason: 'INVALID_WINNER' }
    );
    assert.deepEqual(
      processStoryMatchOutcome({
        session,
        gameState: { matchId: 'different-match-id', isMatchFinished: true, winner: 'PLAYER', turnNumber: 4 },
        isEngineBacked: true,
        recordedMatchIds,
        progressService,
      }),
      { processed: false, reason: 'MATCH_ID_MISMATCH' }
    );

    // Valid PLAYER victory records exactly once
    const firstResult = processStoryMatchOutcome({
      session,
      gameState: { matchId: session.matchId, isMatchFinished: true, winner: 'PLAYER', turnNumber: 6 },
      isEngineBacked: true,
      recordedMatchIds,
      progressService,
    });
    assert.equal(firstResult.processed, true);
    if (firstResult.processed) {
      assert.equal(firstResult.summary.isVictory, true);
      assert.equal(firstResult.summary.isReplay, false);
      assert.equal(firstResult.summary.saveSucceeded, true);
      assert.equal(firstResult.summary.turnCount, 6);
    }

    // Duplicate effect / callback invocations with same matchId must skip & never re-increment
    for (let i = 0; i < 3; i += 1) {
      const dup = processStoryMatchOutcome({
        session,
        gameState: { matchId: session.matchId, isMatchFinished: true, winner: 'PLAYER', turnNumber: 6 },
        isEngineBacked: true,
        recordedMatchIds,
        progressService,
      });
      assert.equal(dup.processed, false);
      if (!dup.processed) {
        assert.equal(dup.reason, 'ALREADY_RECORDED');
      }
    }

    const saved = progressService.getCampaignProgress('fall-of-the-booking-centre');
    assert.ok(saved);
    assert.deepEqual(saved.completedEncounterIds, ['s1-e1-unusual-welcome']);
    assert.equal(saved.encounterStats['s1-e1-unusual-welcome']?.attempts, 1);
    assert.equal(saved.encounterStats['s1-e1-unusual-welcome']?.wins, 1);
    assert.equal(saved.encounterStats['s1-e1-unusual-welcome']?.bestTurnCount, 6);
  });

  test('3. Exactly-once defeat recording increments attempts only, grants 0 rewards, and skips duplicates', async () => {
    const starterDeck = getOfficialStarterDeck();
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const controller = new LiveGameController();
    const store = new MemoryStoryStore();
    const progressService = new StoryProgressService({ store });
    const recordedMatchIds = new Set<string>();

    const launch = await executeStoryEncounterLaunch({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      playerDeck: starterDeck,
      playerDeckSource: 'SAVED_DECK',
      isDeployingRef: { current: false },
      deckService,
      controller,
    });
    assert.ok(launch.session);

    const defeatRes = processStoryMatchOutcome({
      session: launch.session,
      gameState: { matchId: launch.session.matchId, isMatchFinished: true, winner: 'OPPONENT', turnNumber: 7 },
      isEngineBacked: true,
      recordedMatchIds,
      progressService,
    });
    assert.equal(defeatRes.processed, true);
    if (defeatRes.processed) {
      assert.equal(defeatRes.summary.isVictory, false);
      assert.equal(defeatRes.summary.winner, 'OPPONENT');
      assert.deepEqual(defeatRes.summary.newlyClaimedRewardIds, []);
      assert.equal(defeatRes.summary.isFirstTimeStageClear, false);
      assert.equal(defeatRes.summary.isFirstTimeCampaignClear, false);
      assert.equal(defeatRes.summary.saveSucceeded, true);
    }

    const dupDefeat = processStoryMatchOutcome({
      session: launch.session,
      gameState: { matchId: launch.session.matchId, isMatchFinished: true, winner: 'OPPONENT', turnNumber: 7 },
      isEngineBacked: true,
      recordedMatchIds,
      progressService,
    });
    assert.equal(dupDefeat.processed, false);

    const record = progressService.getCampaignProgress('fall-of-the-booking-centre');
    assert.ok(record);
    assert.deepEqual(record.completedEncounterIds, []);
    assert.deepEqual(record.unlockedRewardIds, []);
    assert.equal(record.encounterStats['s1-e1-unusual-welcome']?.attempts, 1);
    assert.equal(record.encounterStats['s1-e1-unusual-welcome']?.wins, 0);
  });

  test('4. Progression advancement, stage/campaign replay celebration gating & optional semantics', async () => {
    const starterDeck = getOfficialStarterDeck();
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const controller = new LiveGameController();
    const store = new MemoryStoryStore();
    const progressService = new StoryProgressService({ store });
    const recordedMatchIds = new Set<string>();

    // Complete Stage 1 E1 -> E2 -> Boss E3
    for (const encId of ['s1-e1-unusual-welcome', 's1-e2-broken-reception', 's1-e3-boss-gatekeeper']) {
      const l = await executeStoryEncounterLaunch({
        campaignId: 'fall-of-the-booking-centre',
        stageId: 'stage-01-first-shift',
        encounterId: encId,
        playerDeck: starterDeck,
        playerDeckSource: 'PROVIDED_STARTER',
        isDeployingRef: { current: false },
        deckService,
        controller,
      });
      assert.ok(l.session);
      const outcome = processStoryMatchOutcome({
        session: l.session,
        gameState: { matchId: l.session.matchId, isMatchFinished: true, winner: 'PLAYER', turnNumber: 5 },
        isEngineBacked: true,
        recordedMatchIds,
        progressService,
      });
      assert.equal(outcome.processed, true);
      if (outcome.processed && encId === 's1-e3-boss-gatekeeper') {
        assert.equal(outcome.summary.isFirstTimeStageClear, true);
        assert.equal(outcome.summary.isFirstTimeCampaignClear, false);
        assert.ok(outcome.summary.newlyClaimedRewardIds.includes('unlock-s1-e3-marcus'));
        assert.equal(outcome.summary.unlocksNextStageId, 'stage-02-work-study-revolt');
      }
    }

    // Replay Stage 1 Boss with a new matchId: must NOT duplicate badge or set isFirstTimeStageClear
    const replayBoss = await executeStoryEncounterLaunch({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e3-boss-gatekeeper',
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      isDeployingRef: { current: false },
      deckService,
      controller,
    });
    assert.ok(replayBoss.session);
    const replayRes = processStoryMatchOutcome({
      session: replayBoss.session,
      gameState: { matchId: replayBoss.session.matchId, isMatchFinished: true, winner: 'PLAYER', turnNumber: 4 },
      isEngineBacked: true,
      recordedMatchIds,
      progressService,
    });
    assert.equal(replayRes.processed, true);
    if (replayRes.processed) {
      assert.equal(replayRes.summary.isReplay, true);
      assert.equal(replayRes.summary.isFirstTimeStageClear, false);
      assert.deepEqual(replayRes.summary.newlyClaimedRewardIds, []);
    }

    // Seed cleared Stages 1..7 + Stage 8 E1..E2, win Stage 8 Boss -> isFirstTimeCampaignClear === true;
    // then replay Stage 1 E1 -> isFirstTimeCampaignClear === false!
    for (const stage of FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages) {
      if (stage.order >= 2 && stage.order <= 7) {
        for (const enc of stage.encounters) {
          progressService.recordEncounterVictory({
            campaignId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id,
            contentVersion: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.contentVersion,
            encounterId: enc.id,
            completedStageId: enc.kind === 'BOSS' ? stage.id : undefined,
          });
        }
      }
    }
    for (const encId of ['s8-e1-last-defenders', 's8-e2-original-order']) {
      progressService.recordEncounterVictory({
        campaignId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id,
        contentVersion: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.contentVersion,
        encounterId: encId,
      });
    }

    const boss8Launch = await executeStoryEncounterLaunch({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-08-battle-for-booking-centre',
      encounterId: 's8-e3-boss-first-registrar',
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      isDeployingRef: { current: false },
      deckService,
      controller,
    });
    assert.ok(boss8Launch.session);
    const boss8Outcome = processStoryMatchOutcome({
      session: boss8Launch.session,
      gameState: { matchId: boss8Launch.session.matchId, isMatchFinished: true, winner: 'PLAYER', turnNumber: 8 },
      isEngineBacked: true,
      recordedMatchIds,
      progressService,
    });
    assert.equal(boss8Outcome.processed, true);
    if (boss8Outcome.processed) {
      assert.equal(boss8Outcome.summary.isFirstTimeStageClear, true);
      assert.equal(boss8Outcome.summary.isFirstTimeCampaignClear, true);
      assert.ok(boss8Outcome.summary.newlyClaimedRewardIds.includes('story_championship_fall_bc'));
      assert.ok(boss8Outcome.summary.newlyClaimedRewardIds.includes('lore-epilogue-master-ledger'));
    }

    const postClearReplay = await executeStoryEncounterLaunch({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      isDeployingRef: { current: false },
      deckService,
      controller,
    });
    assert.ok(postClearReplay.session);
    const postClearOutcome = processStoryMatchOutcome({
      session: postClearReplay.session,
      gameState: { matchId: postClearReplay.session.matchId, isMatchFinished: true, winner: 'PLAYER', turnNumber: 4 },
      isEngineBacked: true,
      recordedMatchIds,
      progressService,
    });
    assert.equal(postClearOutcome.processed, true);
    if (postClearOutcome.processed) {
      assert.equal(postClearOutcome.summary.isReplay, true);
      assert.equal(postClearOutcome.summary.isFirstTimeStageClear, false);
      assert.equal(postClearOutcome.summary.isFirstTimeCampaignClear, false);
      assert.deepEqual(postClearOutcome.summary.newlyClaimedRewardIds, []);
    }

    // Optional encounter + optional stage semantics preserved through processStoryMatchOutcome
    const optCampaign = defineCampaign({
      ...JSON.parse(JSON.stringify(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN)),
      id: 'opt-stage-campaign',
      stages: [
        {
          ...FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages[0],
          id: 'opt-stage-1',
          order: 1,
          encounters: [
            FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages[0].encounters[0],
            {
              ...FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages[0].encounters[1],
              id: 'opt-side-enc',
              kind: 'OPTIONAL',
            },
            FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages[0].encounters[2],
          ],
        },
        {
          ...FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages[1],
          id: 'opt-stage-2',
          order: 2,
          isOptional: true,
          unlockRule: { requiresCompletedStageIds: ['opt-stage-1'] },
        },
      ],
    });
    const optRegistry = new CampaignRegistry();
    const optRegRes = optRegistry.register(optCampaign, { cardCatalog: OFFICIAL_SET_1_CARDS });
    assert.equal(optRegRes.registered, true, 'Optional test campaign must register cleanly');
    const optStore = new MemoryStoryStore();
    const optProgress = new StoryProgressService({ store: optStore });
    const optRecorded = new Set<string>();

    for (const encId of [
      FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages[0].encounters[0].id,
      FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages[0].encounters[2].id,
    ]) {
      const l = await executeStoryEncounterLaunch({
        campaignId: 'opt-stage-campaign',
        stageId: 'opt-stage-1',
        encounterId: encId,
        playerDeck: starterDeck,
        playerDeckSource: 'PROVIDED_STARTER',
        isDeployingRef: { current: false },
        registry: optRegistry,
        deckService,
        controller,
      });
      assert.ok(l.session);
      const r = processStoryMatchOutcome({
        session: l.session,
        gameState: { matchId: l.session.matchId, isMatchFinished: true, winner: 'PLAYER', turnNumber: 5 },
        isEngineBacked: true,
        recordedMatchIds: optRecorded,
        registry: optRegistry,
        progressService: optProgress,
      });
      assert.equal(r.processed, true);
    }
    const optEval = evaluateCampaignProgress(
      optCampaign,
      optProgress.getCampaignProgress('opt-stage-campaign')
    );
    assert.equal(optEval.isCampaignCompleted, true, 'Required stage cleared with optional incomplete');
  });

  test('5. Persistence failure surfaces saveSucceeded=false, clears unsaved rewards & never duplicates retry', async () => {
    const starterDeck = getOfficialStarterDeck();
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const controller = new LiveGameController();
    const recordedMatchIds = new Set<string>();

    // Seed existing progress first (Stage 1 E1 & E2 complete)
    const backingStore = new MemoryStoryStore();
    const setupService = new StoryProgressService({ store: backingStore });
    setupService.recordEncounterVictory({
      campaignId: 'fall-of-the-booking-centre',
      contentVersion: '1.0.0',
      encounterId: 's1-e1-unusual-welcome',
    });
    setupService.recordEncounterVictory({
      campaignId: 'fall-of-the-booking-centre',
      contentVersion: '1.0.0',
      encounterId: 's1-e2-broken-reception',
    });
    const priorRawSnapshot = backingStore.getItem(STORY_PROGRESS_STORAGE_KEY);

    // Store whose setItem throws QuotaExceededError during Boss victory persistence
    const failingStore: StoryKeyValueStore = {
      getItem: (k) => backingStore.getItem(k),
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: (k) => backingStore.removeItem(k),
    };
    const failingProgressService = new StoryProgressService({
      store: failingStore,
      isPersistent: true,
    });

    const bossLaunch = await executeStoryEncounterLaunch({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e3-boss-gatekeeper',
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      isDeployingRef: { current: false },
      deckService,
      controller,
    });
    assert.ok(bossLaunch.session);

    const failOutcome = processStoryMatchOutcome({
      session: bossLaunch.session,
      gameState: { matchId: bossLaunch.session.matchId, isMatchFinished: true, winner: 'PLAYER', turnNumber: 7 },
      isEngineBacked: true,
      recordedMatchIds,
      progressService: failingProgressService,
    });

    assert.equal(failOutcome.processed, true);
    if (failOutcome.processed) {
      assert.equal(failOutcome.summary.isVictory, true);
      assert.equal(failOutcome.summary.saveSucceeded, false);
      assert.equal(failOutcome.summary.isPersistent, false);
      assert.match(failOutcome.summary.saveError ?? '', /QuotaExceededError/);
      assert.deepEqual(
        failOutcome.summary.newlyClaimedRewardIds,
        [],
        'Must not report rewards as persisted when save failed'
      );
    }

    // Subsequent effect pass with same matchId must NOT retry a non-idempotent save
    const noRetry = processStoryMatchOutcome({
      session: bossLaunch.session,
      gameState: { matchId: bossLaunch.session.matchId, isMatchFinished: true, winner: 'PLAYER', turnNumber: 7 },
      isEngineBacked: true,
      recordedMatchIds,
      progressService: failingProgressService,
    });
    assert.equal(noRetry.processed, false);
    if (!noRetry.processed) {
      assert.equal(noRetry.reason, 'ALREADY_RECORDED');
    }

    // Backing persisted snapshot stays completely uncorrupted
    assert.equal(backingStore.getItem(STORY_PROGRESS_STORAGE_KEY), priorRawSnapshot);

    // Warning banner renders cleanly on StoryModeScreen without crashing
    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        progressService: new StoryProgressService({ store: backingStore }),
        deckService: {
          getAllDecks: () => [starterDeck],
          getDeck: (id) => (id === starterDeck.id ? starterDeck : null),
          getActiveDeck: () => starterDeck,
          getActiveDeckId: () => starterDeck.id,
        },
        storyPersistenceWarning: 'Match victory completed, but Story Mode progress could not be saved: QuotaExceededError',
      })
    );
    assert.ok(html.includes('data-testid="story-persistence-warning"'));
    assert.ok(html.includes('QuotaExceededError'));
  });

  test('6. Ordinary PLAY takeover, Demo reset/load & reload semantics isolate Story outcomes completely', async () => {
    const starterDeck = getOfficialStarterDeck();
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const controller = new LiveGameController();
    const store = new MemoryStoryStore();
    const progressService = new StoryProgressService({ store });
    const isDeployingRef = { current: false };
    const recordedMatchIds = new Set<string>();

    // Record 1 prior encounter win to confirm existing progress stays intact across PLAY/reset/reload
    progressService.recordEncounterVictory({
      campaignId: 'fall-of-the-booking-centre',
      contentVersion: '1.0.0',
      encounterId: 's1-e1-unusual-welcome',
    });

    // Launch Story Encounter 2
    let activeSession: ActiveStorySession | null = null;
    const storyLaunch = await executeStoryEncounterLaunch({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e2-broken-reception',
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      isDeployingRef,
      deckService,
      controller,
      onSessionCreated: (s) => {
        activeSession = s;
      },
    });
    assert.ok(storyLaunch.ok && activeSession);

    // Failed ordinary PLAY launch does NOT clear activeSession
    const failedPlay = await executeAppLaunchMatch({
      isDeployingRef,
      deckOrId: 'missing_deck_id',
      deckService,
      controller,
      onSuccess: () => {
        activeSession = null;
      },
    });
    assert.equal(failedPlay.success, false);
    assert.ok(activeSession, 'Failed PLAY launch must preserve active Story session');

    // Successful ordinary PLAY launch clears activeSession
    const okPlay = await executeAppLaunchMatch({
      isDeployingRef,
      deckOrId: starterDeck,
      deckService,
      controller,
      difficulty: 'TECHNOLOGIST',
      battlefield: 'FILM_STUDIO',
      skipGlobalUnlockCheck: true,
      onSuccess: () => {
        activeSession = null;
      },
    });
    assert.equal(okPlay.success, true);
    assert.equal(activeSession, null, 'Successful PLAY takeover must clear Story session');

    // Finishing ordinary PLAY match records zero Story outcomes
    const playOutcome = processStoryMatchOutcome({
      session: activeSession,
      gameState: {
        matchId: okPlay.matchId!,
        isMatchFinished: true,
        winner: 'PLAYER',
        turnNumber: 9,
      },
      isEngineBacked: controller.isEngineBacked(),
      recordedMatchIds,
      progressService,
    });
    assert.equal(playOutcome.processed, false);
    if (!playOutcome.processed) {
      assert.equal(playOutcome.reason, 'NO_ACTIVE_SESSION');
    }

    // Even if a stale Story session reference somehow remained while controller reset/Demo loaded:
    const staleLaunch = await executeStoryEncounterLaunch({
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e2-broken-reception',
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      isDeployingRef,
      deckService,
      controller,
    });
    const staleSession = staleLaunch.session!;
    controller.reset();
    assert.deepEqual(
      processStoryMatchOutcome({
        session: staleSession,
        gameState: {
          matchId: staleSession.matchId,
          isMatchFinished: true,
          winner: 'PLAYER',
          turnNumber: 4,
        },
        isEngineBacked: controller.isEngineBacked(),
        recordedMatchIds,
        progressService,
      }),
      { processed: false, reason: 'NOT_ENGINE_BACKED' }
    );

    controller.loadDemoBattlefield();
    assert.deepEqual(
      processStoryMatchOutcome({
        session: staleSession,
        gameState: {
          matchId: staleSession.matchId,
          isMatchFinished: true,
          winner: 'PLAYER',
          turnNumber: 4,
        },
        isEngineBacked: controller.isEngineBacked(),
        recordedMatchIds,
        progressService,
      }),
      { processed: false, reason: 'NOT_ENGINE_BACKED' }
    );

    // Reload simulation: fresh App memory has session=null and demo controller; prior progress intact, Encounter 2 untouched
    const reloadedRecord = progressService.getCampaignProgress('fall-of-the-booking-centre');
    assert.deepEqual(reloadedRecord?.completedEncounterIds, ['s1-e1-unusual-welcome']);
    assert.equal(reloadedRecord?.encounterStats['s1-e2-broken-reception'], undefined);
  });
});
