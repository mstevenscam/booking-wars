/**
 * BOOKING WARS — Story Mode Stage 3B.2C Finish Modal, Continue/Retry/Abandon & Polish Tests
 *
 * Verifies real production behavior across:
 * 1. Story victory modal (dynamic postVictoryDialogue, newly earned badges, save failure warning)
 * 2. Replay celebration suppression & zero duplicate rewards
 * 3. Story defeat modal (no invented dialogue, zero rewards, persistence warning)
 * 4. Continue Story next-briefing handoff (no auto-launch) & campaign completion path
 * 5. Retry Encounter exact deck/opponent/difficulty/theme reuse with new matchId & zero PLAY/AI fallback
 * 6. Abandon Story Match trigger, cancel safety & zero outcome/attempt/reward recording
 * 7. Ordinary PLAY / Demo isolation (including mismatched session guard)
 * 8. All 3 Stage 3B.2B QA polish items (single error surface, Close disabled on launch, updated header)
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import {
  executeExitStoryBattleFlow,
  executeRetryStoryFlow,
  resolveContinueStoryTarget,
  runStoryLaunchFlow,
  shouldShowAppStoryPersistenceWarning,
} from '../../../App';
import {
  ActiveStorySession,
  FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
  MemoryStoryStore,
  StoryOutcomeSummary,
  StoryProgressService,
  buildEphemeralProvidedStarterDeck,
  evaluateCampaignProgress,
  executeStoryEncounterLaunch,
  processStoryMatchOutcome,
} from '../../story';
import {
  BattlefieldScreen,
  resolveStoryAbandonUiState,
  resolveStoryFinishPresentation,
} from '../../screens/BattlefieldScreen';
import {
  EncounterBriefingModal,
  StoryModeScreen,
} from '../../screens/StoryModeScreen';
import { LiveGameController } from '../matchBridge';
import { createInitialDemoState } from '../../mock_controller';
import {
  MemoryKeyValueStore,
  SAVED_DECKS_STORAGE_KEY,
  SavedDeck,
  SavedDeckService,
} from '../savedDeckService';
import { VisualGameState } from '../../types';

function collectElements(node: unknown, out: React.ReactElement[] = []): React.ReactElement[] {
  if (!node) return out;
  if (Array.isArray(node)) {
    for (const child of node) collectElements(child, out);
    return out;
  }
  if (React.isValidElement(node)) {
    out.push(node);
    const props = node.props as Record<string, unknown>;
    if (props.children) collectElements(props.children, out);
  }
  return out;
}

function getOfficialStarterDeck(): SavedDeck {
  const deck = buildEphemeralProvidedStarterDeck(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN);
  assert.ok(deck);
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
      savedAt: '2026-11-30T00:00:00.000Z',
    })
  );
  return { kvStore, deckService: new SavedDeckService(kvStore, true) };
}

function makeBattlefieldState(overrides: Partial<VisualGameState> = {}): VisualGameState {
  const base = createInitialDemoState();
  return {
    ...base,
    matchId: 'story-test-match-1',
    turnNumber: 6,
    activePhase: 'OPERATIONAL_ACTION',
    activePlayerSide: 'PLAYER',
    player: {
      ...base.player,
      morale: 22,
      playerHealth: 22,
      hand: [],
      battlefield: Array.from({ length: 5 }, (_, slotIndex) => ({
        slotIndex,
        character: null,
      })),
      activePolicy: null,
    },
    opponent: {
      ...base.opponent,
      name: 'Intake Clerk Bram',
      morale: 0,
      playerHealth: 0,
      hand: [],
      battlefield: Array.from({ length: 5 }, (_, slotIndex) => ({
        slotIndex,
        character: null,
      })),
      activePolicy: null,
    },
    queue: [],
    isMatchFinished: true,
    winner: 'PLAYER',
    difficulty: 'FIRST_YEAR',
    battlefieldTheme: 'RENTAL_CENTRE',
    ...overrides,
  };
}

function makeStorySession(
  matchId: string,
  playerDeck: SavedDeck,
  encounterId = 's1-e3-boss-gatekeeper',
  encounterTitle = 'The Gatekeeper',
  opponentName = 'The Gatekeeper'
): ActiveStorySession {
  return {
    matchId,
    playerDeck,
    launchedAt: '2026-11-30T12:00:00.000Z',
    context: {
      isStoryMatch: true,
      matchId,
      campaignId: 'fall-of-the-booking-centre',
      campaignTitle: 'The Fall of the Booking Centre',
      contentVersion: '1.0.0',
      stageId: 'stage-01-first-shift',
      stageOrder: 1,
      stageTitle: 'The First Shift',
      encounterId,
      encounterTitle,
      encounterKind: encounterId.includes('boss') ? 'BOSS' : 'STANDARD',
      opponentCharacterId: encounterId === 's1-e3-boss-gatekeeper' ? 's1-e3-gatekeeper' : 's1-e1-clerk',
      opponentName,
      opponentDepartment: 'ADMIN',
      difficulty: 'WORK_STUDY',
      battlefieldTheme: 'RENTAL_CENTRE',
      playerDeckId: playerDeck.id,
      playerDeckName: playerDeck.name,
      playerDeckSource: 'PROVIDED_STARTER',
      opponentDeckName: 'Gatekeeper Iron Ledger',
    },
  };
}

describe('Story Mode Stage 3B.2C — Finish Modal, Continue/Retry/Abandon & QA Polish', () => {
  test('1. Story victory modal renders campaign postVictoryDialogue & ONLY saved newly earned badges (never on save failure or replay)', () => {
    const starterDeck = getOfficialStarterDeck();
    const session = makeStorySession('story-win-1', starterDeck);
    const state = makeBattlefieldState({ matchId: 'story-win-1', winner: 'PLAYER' });
    const outcome: StoryOutcomeSummary = {
      matchId: 'story-win-1',
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e3-boss-gatekeeper',
      encounterTitle: 'The Gatekeeper',
      winner: 'PLAYER',
      isVictory: true,
      isReplay: false,
      isFirstTimeStageClear: true,
      isFirstTimeCampaignClear: false,
      completedStageId: 'stage-01-first-shift',
      unlocksNextStageId: 'stage-02-work-study-revolt',
      newlyClaimedRewardIds: ['unlock-s1-e3-marcus'],
      saveSucceeded: true,
      isPersistent: true,
      turnCount: 6,
      recordedAt: '2026-11-30T12:05:00.000Z',
    };

    let continued = 0;
    let replayed = 0;
    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state,
        initialViewMode: '2D',
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        onContinueStory: () => { continued += 1; },
        onRetryStoryEncounter: () => { replayed += 1; },
        onReturnToStoryMode: () => {},
        onAbandonStoryMatch: () => {},
        storySession: session,
        storyOutcome: outcome,
      })
    );

    assert.ok(html.includes('data-testid="story-victory-modal"'));
    assert.ok(!html.includes('SHIFT VICTORY'), 'Must not render standard PLAY modal');
    assert.ok(!html.includes('story-abandon-trigger-btn'), 'Abandon trigger must hide after match finishes');
    assert.ok(html.includes('Deadbolt catches flush now. Keep your returns off the threshold'), 'Must render dynamic postVictoryDialogue');
    assert.ok(html.includes('data-testid="story-stage-cleared-badge"'));
    assert.ok(!html.includes('data-testid="story-campaign-complete-badge"'));
    assert.ok(html.includes('data-testid="story-newly-earned-rewards"'));
    assert.ok(html.includes('Marcus Vance'));
    assert.ok(html.includes('Continue Story'));
    assert.ok(html.includes('Replay Encounter'));

    // Save failure suppresses rewards and preserves victory + warning banner
    const unsavedOutcome: StoryOutcomeSummary = {
      ...outcome,
      newlyClaimedRewardIds: [],
      saveSucceeded: false,
      isPersistent: false,
      saveError: 'QuotaExceededError',
    };
    const unsavedHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state,
        initialViewMode: '2D',
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        storySession: session,
        storyOutcome: unsavedOutcome,
      })
    );
    assert.ok(unsavedHtml.includes('data-testid="story-victory-modal"'));
    assert.ok(!unsavedHtml.includes('data-testid="story-newly-earned-rewards"'), 'Must not display rewards when save failed');
    assert.ok(unsavedHtml.includes('data-testid="story-finish-save-warning"'));
    assert.ok(unsavedHtml.includes('QuotaExceededError'));

    // Replay suppresses first-time celebrations & shows no newly earned badges
    const replayOutcome: StoryOutcomeSummary = {
      ...outcome,
      isReplay: true,
      isFirstTimeStageClear: false,
      isFirstTimeCampaignClear: false,
      newlyClaimedRewardIds: [],
    };
    const replayHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state,
        initialViewMode: '2D',
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        storySession: session,
        storyOutcome: replayOutcome,
      })
    );
    assert.ok(replayHtml.includes('data-testid="story-replay-badge"'));
    assert.ok(!replayHtml.includes('data-testid="story-stage-cleared-badge"'));
    assert.ok(!replayHtml.includes('data-testid="story-newly-earned-rewards"'));
    assert.equal(continued, 0);
    assert.equal(replayed, 0);
  });

  test('2. Story defeat modal renders intentional defeat UI, zero rewards, fallback message & preserves persistence warning', () => {
    const starterDeck = getOfficialStarterDeck();
    const session = makeStorySession('story-loss-1', starterDeck, 's1-e1-unusual-welcome', 'An Unusual Welcome', 'Intake Clerk Bram');
    const state = makeBattlefieldState({
      matchId: 'story-loss-1',
      winner: 'OPPONENT',
      player: { ...makeBattlefieldState().player, morale: 0, playerHealth: 0 },
      opponent: { ...makeBattlefieldState().opponent, morale: 14, playerHealth: 14 },
    });
    const outcome: StoryOutcomeSummary = {
      matchId: 'story-loss-1',
      campaignId: 'fall-of-the-booking-centre',
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      encounterTitle: 'An Unusual Welcome',
      winner: 'OPPONENT',
      isVictory: false,
      isReplay: false,
      isFirstTimeStageClear: false,
      isFirstTimeCampaignClear: false,
      newlyClaimedRewardIds: [],
      saveSucceeded: true,
      isPersistent: true,
      turnCount: 6,
      recordedAt: '2026-11-30T12:06:00.000Z',
    };

    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state,
        initialViewMode: '2D',
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        onRetryStoryEncounter: () => {},
        onReturnToStoryMode: () => {},
        storySession: session,
        storyOutcome: outcome,
        storyPersistenceWarning: 'Attempt history failed to save.',
      })
    );

    assert.ok(html.includes('data-testid="story-defeat-modal"'));
    assert.ok(!html.includes('SHIFT CITATION'), 'Must not render standard PLAY defeat modal');
    assert.ok(!html.includes('data-testid="story-newly-earned-rewards"'));
    assert.ok(!html.includes('data-testid="story-victory-dialogue"'));
    assert.ok(html.includes('Retry Encounter'));
    assert.ok(html.includes('Return to Story Mode'));
    assert.ok(html.includes('Attempt history failed to save.'));
  });

  test('3. Continue Story opens next encounter briefing on StoryModeScreen without auto-launching, and handles campaign complete', () => {
    const store = new MemoryStoryStore();
    const progressService = new StoryProgressService({ store });
    const starterDeck = getOfficialStarterDeck();
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);

    progressService.recordEncounterVictory({
      campaignId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id,
      contentVersion: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.contentVersion,
      encounterId: 's1-e1-unusual-welcome',
    });

    const controller = new LiveGameController();
    const activeE1Session = makeStorySession(
      'story-e1-win',
      starterDeck,
      's1-e1-unusual-welcome',
      'An Unusual Welcome',
      'Intake Clerk Bram'
    );
    const nextTarget = resolveContinueStoryTarget({
      activeStorySession: activeE1Session,
      progressService,
    });
    assert.deepEqual(nextTarget, {
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e2-broken-reception',
    });

    let activeSessionAfterContinue: ActiveStorySession | null = activeE1Session;
    let lastOutcomeAfterContinue: StoryOutcomeSummary | null = {
      matchId: 'story-e1-win',
      campaignId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id,
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      encounterTitle: 'An Unusual Welcome',
      winner: 'PLAYER',
      isVictory: true,
      isReplay: false,
      isFirstTimeStageClear: false,
      isFirstTimeCampaignClear: false,
      newlyClaimedRewardIds: [],
      saveSucceeded: true,
      isPersistent: true,
      turnCount: 4,
      recordedAt: '2026-11-30T12:00:00.000Z',
    };
    let pendingBriefing: { stageId: string; encounterId: string } | null = null;
    let screen = 'BATTLEFIELD';
    executeExitStoryBattleFlow({
      nextBriefing: nextTarget,
      stopMatchAudio: () => {},
      resetController: () => controller.reset(),
      resetMatchHealthTracker: () => {},
      setActiveStorySession: (v) => {
        activeSessionAfterContinue = v;
      },
      setLastStoryOutcome: (v) => {
        lastOutcomeAfterContinue = v;
      },
      setStoryRetryError: () => {},
      setIsRetryingStoryEncounter: () => {},
      setPendingStoryBriefing: (v) => {
        pendingBriefing = v;
      },
      setActiveScreen: (s) => {
        screen = s;
      },
    });
    assert.equal(activeSessionAfterContinue, null);
    assert.equal(lastOutcomeAfterContinue, null);
    assert.equal(screen, 'STORY_MODE');
    assert.deepEqual(pendingBriefing, nextTarget);

    let autoLaunched = false;
    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        progressService,
        deckService,
        initialBriefingTarget: pendingBriefing,
        onStartStoryEncounter: () => {
          autoLaunched = true;
        },
      })
    );

    assert.equal(autoLaunched, false, 'Continue Story must NEVER auto-launch next encounter');
    assert.ok(html.includes('data-testid="story-briefing-modal"'));
    assert.ok(html.includes('The Claw Machine Pop-Up'));

    // Campaign complete returns null next target and presents Return to Story Mode cleanly
    for (const st of FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages) {
      for (const enc of st.encounters) {
        progressService.recordEncounterVictory({
          campaignId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id,
          contentVersion: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.contentVersion,
          encounterId: enc.id,
        });
      }
    }
    const completeTarget = resolveContinueStoryTarget({
      activeStorySession: makeStorySession(
        'story-final-win',
        starterDeck,
        's8-e3-boss-first-registrar',
        'The First Registrar',
        'The First Registrar'
      ),
      progressService,
    });
    assert.equal(completeTarget, null, 'Completed campaign must yield null next briefing target');

    const session = makeStorySession('story-final-win', starterDeck, 's8-e3-boss-first-registrar', 'The First Registrar', 'The First Registrar');
    const finalHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state: makeBattlefieldState({ matchId: 'story-final-win', winner: 'PLAYER' }),
        initialViewMode: '2D',
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        onContinueStory: () => {},
        onReturnToStoryMode: () => {},
        storySession: session,
        storyOutcome: {
          matchId: 'story-final-win',
          campaignId: 'fall-of-the-booking-centre',
          stageId: 'stage-08-battle-for-booking-centre',
          encounterId: 's8-e3-boss-first-registrar',
          encounterTitle: 'The First Registrar',
          winner: 'PLAYER',
          isVictory: true,
          isReplay: false,
          isFirstTimeStageClear: true,
          isFirstTimeCampaignClear: true,
          newlyClaimedRewardIds: ['story_championship_fall_bc', 'lore-epilogue-master-ledger'],
          saveSucceeded: true,
          isPersistent: true,
          turnCount: 9,
          recordedAt: '2026-11-30T12:10:00.000Z',
        },
      })
    );
    assert.ok(finalHtml.includes('data-testid="story-campaign-complete-badge"'));
    assert.ok(finalHtml.includes('Return to Story Mode'));
  });

  test('4. Retry Encounter reproduces exact Story deck/opponent/difficulty/theme with a brand-new matchId & preserves context on failed retry', async () => {
    const starterDeck = getOfficialStarterDeck();
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const controller = new LiveGameController();
    const isDeployingRef = { current: false };

    let activeSession: ActiveStorySession | null = null;
    const launch1 = await runStoryLaunchFlow({
      request: {
        campaignId: 'fall-of-the-booking-centre',
        stageId: 'stage-02-work-study-revolt',
        encounterId: 's2-e3-boss-kestrel',
        playerDeck: starterDeck,
        playerDeckSource: 'SAVED_DECK',
      },
      isDeployingRef,
      deckService,
      controller,
      onSessionCreated: (s) => {
        activeSession = s;
      },
    });
    assert.equal(launch1.ok, true);
    const firstSession = activeSession as ActiveStorySession | null;
    assert.ok(firstSession);
    const firstMatchId = firstSession.matchId;

    // Retry reuses activeStorySession fields exclusively via executeRetryStoryFlow
    let retryingState = false;
    let retryError: string | null = null;
    let retriedSession: ActiveStorySession | null = null;
    const retry1 = await executeRetryStoryFlow({
      activeStorySession: firstSession,
      isRetryingStoryEncounter: false,
      isDeployingRef,
      deckService,
      controller,
      setIsRetryingStoryEncounter: (v) => {
        retryingState = v;
      },
      setStoryRetryError: (v) => {
        retryError = v;
      },
      onSessionCreated: (s) => {
        retriedSession = s;
        activeSession = s;
      },
    });
    assert.equal(retry1.ok, true);
    assert.equal(retryingState, false);
    assert.equal(retryError, null);
    const secondSession = retriedSession as ActiveStorySession | null;
    assert.ok(secondSession);
    assert.notEqual(secondSession.matchId, firstMatchId, 'Retry must generate a brand-new matchId');
    assert.equal(secondSession.context.encounterId, 's2-e3-boss-kestrel');
    assert.equal(secondSession.playerDeck.id, starterDeck.id);
    assert.equal(controller.getAIDeckDiagnostics(), null, 'Retry must use FIXED_ROSTER, never aiDeckBuilder');
    assert.equal(controller.getLastMatchManifests()?.p2.newlyGenerated, false);

    // Concurrent re-entrancy guard blocks overlapping retry while already retrying
    const guardedRetry = await executeRetryStoryFlow({
      activeStorySession: secondSession,
      isRetryingStoryEncounter: true,
      isDeployingRef,
      deckService,
      controller,
      setIsRetryingStoryEncounter: () => {},
      setStoryRetryError: () => {},
      onSessionCreated: () => {
        throw new Error('Should not launch while already retrying');
      },
    });
    assert.equal(guardedRetry.ok, false);

    // Failed retry sets error without replacing activeStorySession
    const preservedMatchId = secondSession.matchId;
    const invalidSession: ActiveStorySession = {
      ...secondSession,
      context: {
        ...secondSession.context,
        encounterId: 'nonexistent-encounter-id',
      },
    };
    let createdOnFailure = false;
    const badRetry = await executeRetryStoryFlow({
      activeStorySession: invalidSession,
      isRetryingStoryEncounter: false,
      isDeployingRef,
      deckService,
      controller,
      setIsRetryingStoryEncounter: (v) => {
        retryingState = v;
      },
      setStoryRetryError: (v) => {
        retryError = v;
      },
      onSessionCreated: () => {
        createdOnFailure = true;
      },
    });
    assert.equal(badRetry.ok, false);
    assert.equal(retryingState, false);
    assert.ok(retryError, 'Failed retry must surface retryError');
    assert.equal(createdOnFailure, false);
    assert.equal(
      (activeSession as ActiveStorySession | null)?.matchId,
      preservedMatchId,
      'Failed retry must preserve active Story session'
    );
  });

  test('5. Abandon Story Match modal, cancel safety, finish auto-close & zero outcome/attempt/reward recording', async () => {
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
      playerDeckSource: 'PROVIDED_STARTER',
      isDeployingRef: { current: false },
      deckService,
      controller,
    });
    assert.ok(launch.session);
    let currentSession: ActiveStorySession | null = launch.session;
    let lastOutcome: StoryOutcomeSummary | null = null;
    let persistenceWarning: string | null = 'Stale warning';
    let retryError: string | null = 'Stale retry error';
    let isRetrying = true;
    let pendingBriefing: { stageId: string; encounterId: string } | null = {
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
    };
    let screen = 'BATTLEFIELD';
    let abandonCallbackInvoked = false;

    const triggerOnlyHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state: makeBattlefieldState({ matchId: launch.session.matchId, isMatchFinished: false, winner: null, activePhase: 'OPERATIONAL_ACTION' }),
        initialViewMode: '2D',
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        onAbandonStoryMatch: () => {
          abandonCallbackInvoked = true;
        },
        storySession: currentSession,
      })
    );
    assert.ok(triggerOnlyHtml.includes('data-testid="story-abandon-trigger-btn"'));
    assert.ok(!triggerOnlyHtml.includes('data-testid="story-abandon-confirm-modal"'));

    // Open confirm modal shows Stay in Battle (cancel) and Confirm Abandon
    const confirmModalOpenHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state: makeBattlefieldState({ matchId: launch.session.matchId, isMatchFinished: false, winner: null, activePhase: 'OPERATIONAL_ACTION' }),
        initialViewMode: '2D',
        initialAbandonConfirmOpen: true,
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        onAbandonStoryMatch: () => {
          abandonCallbackInvoked = true;
        },
        storySession: currentSession,
      })
    );
    assert.ok(confirmModalOpenHtml.includes('data-testid="story-abandon-confirm-modal"'));
    assert.ok(confirmModalOpenHtml.includes('data-testid="story-abandon-cancel-btn"'));
    assert.ok(confirmModalOpenHtml.includes('Stay in Battle'));
    assert.ok(confirmModalOpenHtml.includes('data-testid="story-abandon-confirm-btn"'));
    assert.ok(confirmModalOpenHtml.includes('Confirm Abandon'));
    assert.equal(abandonCallbackInvoked, false);

    // If match finishes while Abandon modal was open, both trigger and modal disappear cleanly
    const finishedStoryPresentation = resolveStoryFinishPresentation({
      stateMatchId: launch.session.matchId,
      stateWinner: 'PLAYER',
      storySession: currentSession,
    });
    assert.deepEqual(
      resolveStoryAbandonUiState({
        storyPresentation: finishedStoryPresentation,
        isMatchFinished: true,
        hasAbandonHandler: true,
        isAbandonConfirmOpen: true,
      }),
      { showTriggerButton: false, showConfirmModal: false }
    );
    const finishedHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state: makeBattlefieldState({ matchId: launch.session.matchId, isMatchFinished: true, winner: 'PLAYER' }),
        initialViewMode: '2D',
        initialAbandonConfirmOpen: true,
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        onAbandonStoryMatch: () => {},
        storySession: currentSession,
      })
    );
    assert.ok(!finishedHtml.includes('data-testid="story-abandon-trigger-btn"'));
    assert.ok(!finishedHtml.includes('data-testid="story-abandon-confirm-modal"'));

    // Confirmed abandon executes App's exit flow with zero outcome/attempt/reward recording
    let audioStopped = false;
    executeExitStoryBattleFlow({
      nextBriefing: null,
      clearPersistenceWarning: true,
      stopMatchAudio: () => {
        audioStopped = true;
      },
      resetController: () => controller.reset(),
      resetMatchHealthTracker: () => {},
      setActiveStorySession: (v) => {
        currentSession = v;
      },
      setLastStoryOutcome: (v) => {
        lastOutcome = v;
      },
      setStoryRetryError: (v) => {
        retryError = v;
      },
      setIsRetryingStoryEncounter: (v) => {
        isRetrying = v;
      },
      setPendingStoryBriefing: (v) => {
        pendingBriefing = v;
      },
      setStoryPersistenceWarning: (v) => {
        persistenceWarning = v;
      },
      setActiveScreen: (s) => {
        screen = s;
      },
    });
    assert.equal(audioStopped, true);
    assert.equal(currentSession, null);
    assert.equal(lastOutcome, null);
    assert.equal(persistenceWarning, null);
    assert.equal(retryError, null);
    assert.equal(isRetrying, false);
    assert.equal(pendingBriefing, null);
    assert.equal(screen, 'STORY_MODE');
    assert.equal(controller.getAIDeckDiagnostics(), null);

    const afterAbandonProcess = processStoryMatchOutcome({
      session: currentSession,
      gameState: controller.getState(),
      isEngineBacked: controller.isEngineBacked(),
      recordedMatchIds,
      progressService,
    });
    assert.deepEqual(afterAbandonProcess, { processed: false, reason: 'NO_ACTIVE_SESSION' });
    assert.equal(progressService.getCampaignProgress('fall-of-the-booking-centre'), null);
  });

  test('6. Ordinary PLAY, Demo Mode & mismatched Story sessions render standard finish modal cleanly', () => {
    const starterDeck = getOfficialStarterDeck();
    const mismatchedSession = makeStorySession('story-old-id', starterDeck);
    const playState = makeBattlefieldState({ matchId: 'bw-play-new-99', winner: 'PLAYER' });

    const presNull = resolveStoryFinishPresentation({
      stateMatchId: playState.matchId,
      stateWinner: 'PLAYER',
      storySession: null,
    });
    assert.deepEqual(presNull, { isStoryMatch: false });

    const presMismatch = resolveStoryFinishPresentation({
      stateMatchId: playState.matchId,
      stateWinner: 'PLAYER',
      storySession: mismatchedSession,
    });
    assert.deepEqual(presMismatch, { isStoryMatch: false });

    const playHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state: playState,
        initialViewMode: '2D',
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        onNavigateMainMenu: () => {},
        onStartFreshMatch: () => {},
        storySession: mismatchedSession,
      })
    );
    assert.ok(playHtml.includes('SHIFT VICTORY'));
    assert.ok(playHtml.includes('New Shift / Rematch'));
    assert.ok(playHtml.includes('Return to Main Menu'));
    assert.ok(!playHtml.includes('data-testid="story-victory-modal"'));
    assert.ok(!playHtml.includes('data-testid="story-abandon-trigger-btn"'));

    const demoDefeatHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state: makeBattlefieldState({ matchId: 'bw-match-772', winner: 'OPPONENT' }),
        initialViewMode: '2D',
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
      })
    );
    assert.ok(demoDefeatHtml.includes('SHIFT CITATION'));
    assert.ok(demoDefeatHtml.includes('Retry Shift'));
    assert.ok(!demoDefeatHtml.includes('data-testid="story-defeat-modal"'));
  });

  test('7. Resolves Stage 3B.2B QA observations behaviorally (single launch error, App warning gating, disabled briefing Close on launch)', async () => {
    const starterDeck = getOfficialStarterDeck();
    const { deckService } = createIsolatedDeckService([starterDeck], starterDeck.id);
    const controller = new LiveGameController();

    // QA Item 1 & App warning suppression: runStoryLaunchFlow returns inline failure without touching any external modal
    let sessionCreated = false;
    const failedLaunch = await runStoryLaunchFlow({
      request: {
        campaignId: 'fall-of-the-booking-centre',
        stageId: 'stage-01-first-shift',
        encounterId: 'missing-encounter',
        playerDeck: starterDeck,
        playerDeckSource: 'PROVIDED_STARTER',
      },
      isDeployingRef: { current: false },
      deckService,
      controller,
      onSessionCreated: () => {
        sessionCreated = true;
      },
    });
    assert.equal(failedLaunch.ok, false);
    assert.ok(failedLaunch.error);
    assert.equal(sessionCreated, false);

    // StoryModeScreen renders the single launchError banner inline cleanly
    const activeSession = makeStorySession('story-qa-err', starterDeck);
    assert.equal(
      shouldShowAppStoryPersistenceWarning({
        storyPersistenceWarning: 'Save failed',
        activeScreen: 'BATTLEFIELD',
        activeStorySession: activeSession,
        gameState: { isMatchFinished: true, matchId: 'story-qa-err' },
      }),
      false,
      'Floating persistence toast must hide behind Battlefield Story finish modal'
    );
    assert.equal(
      shouldShowAppStoryPersistenceWarning({
        storyPersistenceWarning: 'Save failed',
        activeScreen: 'STORY_MODE',
        activeStorySession: null,
        gameState: { isMatchFinished: false, matchId: 'bw-play-1' },
      }),
      false,
      'Floating persistence toast must hide on STORY_MODE where StoryModeScreen displays its own warning'
    );
    assert.equal(
      shouldShowAppStoryPersistenceWarning({
        storyPersistenceWarning: 'Save failed',
        activeScreen: 'MAIN_MENU',
        activeStorySession: null,
        gameState: { isMatchFinished: false, matchId: 'bw-play-1' },
      }),
      true
    );

    // QA Item 2: EncounterBriefingModal blocks Close button, backdrop, Escape, and onClose callback while launching
    let closeCalls = 0;
    const tree = EncounterBriefingModal({
      campaign: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
      stage: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages[0],
      encounter: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages[0].encounters[0],
      encounterIndex: 0,
      isReplay: false,
      deckResolution: {
        resolved: true,
        deck: starterDeck,
        source: 'PROVIDED_STARTER',
        usedFallback: true,
        fallbackReason: 'SYSTEM_DEFAULT_ACTIVE_DECK',
        requiresPlayerChoice: false,
        validationErrors: [],
      },
      deckOptions: [],
      isResolvingDeck: false,
      isDeckPickerOpen: false,
      hasConfirmedChoice: true,
      deckChoiceError: null,
      isLaunchingEncounter: true,
      launchError: null,
      placeholderLaunchInfo: null,
      startEncounterDisabled: true,
      onClose: () => {
        closeCalls += 1;
      },
      onToggleDeckPicker: () => {},
      onSelectDeck: () => {},
      onOpenDeckBuilder: () => {},
      onStartEncounter: () => {},
    });
    assert.ok(React.isValidElement(tree));
    const modalProps = tree.props as {
      showCloseButton?: boolean;
      closeOnBackdropClick?: boolean;
      closeOnEscape?: boolean;
      onClose?: () => void;
      footer?: React.ReactNode;
    };
    assert.equal(modalProps.showCloseButton, false);
    assert.equal(modalProps.closeOnBackdropClick, false);
    assert.equal(modalProps.closeOnEscape, false);
    modalProps.onClose?.();
    assert.equal(closeCalls, 0, 'onClose must be a no-op while isLaunchingEncounter is true');
    const footerElements = collectElements(modalProps.footer);
    const closeBtn = footerElements.find(
      (el) => (el.props as Record<string, unknown>)['data-testid'] === 'story-briefing-close-btn'
    );
    assert.ok(closeBtn, 'Missing story-briefing-close-btn');
    assert.equal((closeBtn.props as { disabled?: boolean }).disabled, true);

    // When not launching, onClose works normally
    const idleTree = EncounterBriefingModal({
      campaign: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
      stage: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages[0],
      encounter: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages[0].encounters[0],
      encounterIndex: 0,
      isReplay: false,
      deckResolution: {
        resolved: true,
        deck: starterDeck,
        source: 'PROVIDED_STARTER',
        usedFallback: true,
        fallbackReason: 'SYSTEM_DEFAULT_ACTIVE_DECK',
        requiresPlayerChoice: false,
        validationErrors: [],
      },
      deckOptions: [],
      isResolvingDeck: false,
      isDeckPickerOpen: false,
      hasConfirmedChoice: true,
      deckChoiceError: null,
      isLaunchingEncounter: false,
      launchError: 'Previous launch error',
      placeholderLaunchInfo: null,
      startEncounterDisabled: false,
      onClose: () => {
        closeCalls += 1;
      },
      onToggleDeckPicker: () => {},
      onSelectDeck: () => {},
      onOpenDeckBuilder: () => {},
      onStartEncounter: () => {},
    });
    assert.ok(React.isValidElement(idleTree));
    const idleProps = idleTree.props as { onClose?: () => void };
    idleProps.onClose?.();
    assert.equal(closeCalls, 1);
  });
});
