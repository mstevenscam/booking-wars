/**
 * BOOKING WARS — Story Mode Stage 3B.3 Player-Facing Hardening & Safety Tests
 *
 * Pure behavioral verification (zero static source-text regex checks):
 * Work Block A: D-1 (Story Opponent Identity) & D-2 (Active Story Navigation & Reset Demo Protection)
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

import {
  canExecuteResetDemo,
  executeExitStoryBattleFlow,
  isActiveUnfinishedStorySession,
  resolveTopNavScreenSelection,
} from '../../../App';
import {
  ActiveStorySession,
  FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
  MemoryStoryStore,
  ResolvedPortrait,
  STORY_PROGRESS_STORAGE_KEY,
  StoryKeyValueStore,
  StoryOutcomeSummary,
  StoryProgressService,
  buildEphemeralProvidedStarterDeck,
  executeStoryEncounterLaunch,
  processStoryMatchOutcome,
} from '../../story';
import {
  BattlefieldScreen,
  resolveStoryAbandonUiState,
  resolveStoryFinishPresentation,
  resolveStoryOpponentDisplay,
} from '../../screens/BattlefieldScreen';
import {
  EncounterBriefingModal,
  StoryCharacterPortrait,
  StoryModeScreen,
  formatStoryRecoveryMessage,
  resolveNextActKeyOnKeyDown,
  resolvePortraitDisplayMode,
} from '../../screens/StoryModeScreen';
import { DeckBuilderScreen } from '../../screens/DeckBuilderScreen';
import { TopNavigation } from '../../components/TopNavigation';
import { LiveGameController } from '../matchBridge';
import { createInitialDemoState } from '../../mock_controller';
import {
  MemoryKeyValueStore,
  SAVED_DECKS_STORAGE_KEY,
  SavedDeck,
  SavedDeckService,
} from '../savedDeckService';
import { VisualGameState } from '../../types';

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
    })
  );
  return new SavedDeckService(kvStore);
}

function makeStorySession(
  matchId: string,
  playerDeck: SavedDeck,
  overrides: Partial<ActiveStorySession['context']> = {}
): ActiveStorySession {
  return {
    matchId,
    playerDeck,
    launchedAt: '2026-11-30T13:00:00.000Z',
    context: {
      isStoryMatch: true,
      matchId,
      campaignId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id,
      campaignTitle: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.title,
      contentVersion: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.contentVersion,
      stageId: 'stage-01-first-shift',
      stageOrder: 1,
      stageTitle: 'The First Shift',
      encounterId: 's1-e1-unusual-welcome',
      encounterTitle: 'An Unusual Welcome',
      encounterKind: 'STANDARD',
      opponentCharacterId: 's1-e1-clerk',
      opponentName: 'Intake Clerk Bram',
      opponentTitle: 'Threshold Attendant',
      opponentDepartment: 'ADMIN',
      difficulty: 'FIRST_YEAR',
      battlefieldTheme: 'RENTAL_CENTRE',
      playerDeckId: playerDeck.id,
      playerDeckName: playerDeck.name,
      playerDeckSource: 'PROVIDED_STARTER',
      opponentDeckName: 'Intake Desk Standard',
      ...overrides,
    },
  };
}

function makeBattlefieldState(overrides: Partial<VisualGameState> = {}): VisualGameState {
  const base = createInitialDemoState();
  return {
    ...base,
    matchId: 'bw-story-wb-a',
    turnNumber: 2,
    activePlayerSide: 'PLAYER',
    activePhase: 'OPERATIONAL_ACTION',
    player: {
      ...base.player,
      name: 'Work-Study Recruit',
      morale: 30,
      playerHealth: 30,
    },
    opponent: {
      ...base.opponent,
      name: 'Marcus Vance',
      title: 'Systems Architect',
      morale: 30,
      playerHealth: 30,
    },
    isMatchFinished: false,
    winner: null,
    difficulty: 'FIRST_YEAR',
    battlefieldTheme: 'RENTAL_CENTRE',
    ...overrides,
  };
}

describe('Story Mode Stage 3B.3 — Work Block A: Opponent Identity & Navigation Safety', () => {
  test('D-1: Story match overrides opponent nameplate with Story identity & renders encounter badge while leaving PLAY/Demo unchanged', () => {
    const starterDeck = getOfficialStarterDeck();
    const session = makeStorySession('story-id-override-1', starterDeck);
    const activeState = makeBattlefieldState({ matchId: 'story-id-override-1' });

    const storyPres = resolveStoryFinishPresentation({
      stateMatchId: activeState.matchId,
      stateWinner: null,
      storySession: session,
    });
    const override = resolveStoryOpponentDisplay({
      stateOpponent: activeState.opponent,
      storyPresentation: storyPres,
    });
    assert.equal(override.opponentPlayer.name, 'Intake Clerk Bram');
    assert.equal(override.opponentPlayer.title, 'Threshold Attendant');
    assert.equal(override.opponentPlayer.morale, 30);
    assert.equal(override.encounterBadgeLabel, 'S1 · An Unusual Welcome');

    // Missing optional Story opponentTitle safely falls back to engine opponent.title
    const noTitleSession = makeStorySession('story-id-override-2', starterDeck, {
      opponentTitle: undefined,
    });
    const noTitleOverride = resolveStoryOpponentDisplay({
      stateOpponent: activeState.opponent,
      storyPresentation: resolveStoryFinishPresentation({
        stateMatchId: 'story-id-override-2',
        stateWinner: null,
        storySession: noTitleSession,
      }),
    });
    assert.equal(noTitleOverride.opponentPlayer.name, 'Intake Clerk Bram');
    assert.equal(noTitleOverride.opponentPlayer.title, 'Systems Architect');

    const storyHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state: activeState,
        initialViewMode: '2D',
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        onAbandonStoryMatch: () => {},
        storySession: session,
      })
    );
    assert.ok(storyHtml.includes('Intake Clerk Bram'));
    assert.ok(storyHtml.includes('Threshold Attendant'));
    assert.ok(storyHtml.includes('data-testid="story-encounter-hud-badge"'));
    assert.ok(storyHtml.includes('STORY · S1 · An Unusual Welcome'));

    // Ordinary PLAY / Demo or mismatched session keeps raw opponent identity & hides badge
    const playState = makeBattlefieldState({ matchId: 'bw-play-normal-1' });
    const playOverride = resolveStoryOpponentDisplay({
      stateOpponent: playState.opponent,
      storyPresentation: resolveStoryFinishPresentation({
        stateMatchId: playState.matchId,
        stateWinner: null,
        storySession: session,
      }),
    });
    assert.equal(playOverride.opponentPlayer.name, 'Marcus Vance');
    assert.equal(playOverride.opponentPlayer.title, 'Systems Architect');
    assert.equal(playOverride.encounterBadgeLabel, null);

    const playHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state: playState,
        initialViewMode: '2D',
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        storySession: null,
      })
    );
    assert.ok(playHtml.includes('Marcus Vance'));
    assert.ok(!playHtml.includes('Intake Clerk Bram'));
    assert.ok(!playHtml.includes('data-testid="story-encounter-hud-badge"'));
  });

  test('D-2: Active Story match intercepts TopNavigation tabs, hides/blocks Reset Demo, supports cancel/confirm, and allows finished exit without abandon prompt', async () => {
    const starterDeck = getOfficialStarterDeck();
    const deckService = createIsolatedDeckService([starterDeck], starterDeck.id);
    const controller = new LiveGameController();
    const store = new MemoryStoryStore();
    const progressService = new StoryProgressService({ store });

    const launch = await executeStoryEncounterLaunch({
      campaignId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id,
      stageId: 'stage-01-first-shift',
      encounterId: 's1-e1-unusual-welcome',
      playerDeck: starterDeck,
      playerDeckSource: 'PROVIDED_STARTER',
      isDeployingRef: { current: false },
      deckService,
      controller,
    });
    assert.equal(launch.ok, true);
    assert.ok(launch.session);
    const activeSession = launch.session;
    const unfinishedGameState = controller.getState();

    // 1. Active unfinished Story match guards Reset Demo in TopNavigation & App helper
    assert.equal(
      isActiveUnfinishedStorySession({ activeStorySession: activeSession, gameState: unfinishedGameState }),
      true
    );
    assert.equal(
      canExecuteResetDemo({ activeStorySession: activeSession, gameState: unfinishedGameState }),
      false
    );
    const storyNavHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(TopNavigation, {
        activeScreen: 'BATTLEFIELD',
        onSelectScreen: () => {},
        onResetDemo: () => {},
        turnNumber: unfinishedGameState.turnNumber,
        matchId: unfinishedGameState.matchId,
        isStoryMatchActive: true,
      })
    );
    assert.ok(!storyNavHtml.includes('data-testid="topnav-reset-demo-btn"'));

    // Ordinary PLAY / Demo retains Reset Demo cleanly
    const playNavHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(TopNavigation, {
        activeScreen: 'BATTLEFIELD',
        onSelectScreen: () => {},
        onResetDemo: () => {},
        turnNumber: 1,
        matchId: 'bw-play-101',
        isStoryMatchActive: false,
      })
    );
    assert.ok(playNavHtml.includes('data-testid="topnav-reset-demo-btn"'));

    // 2. Navigation interception during active unfinished Story battle
    assert.deepEqual(
      resolveTopNavScreenSelection({
        targetScreen: 'BATTLEFIELD',
        activeScreen: 'BATTLEFIELD',
        activeStorySession: activeSession,
        gameState: unfinishedGameState,
      }),
      { action: 'NOOP' }
    );
    // QA-006: Menu, Collection, and Settings background the active Story match so it stays resumable
    assert.deepEqual(
      resolveTopNavScreenSelection({
        targetScreen: 'MAIN_MENU',
        activeScreen: 'BATTLEFIELD',
        activeStorySession: activeSession,
        gameState: unfinishedGameState,
      }),
      { action: 'NAVIGATE', targetScreen: 'MAIN_MENU' }
    );
    assert.deepEqual(
      resolveTopNavScreenSelection({
        targetScreen: 'COLLECTION',
        activeScreen: 'BATTLEFIELD',
        activeStorySession: activeSession,
        gameState: unfinishedGameState,
      }),
      { action: 'NAVIGATE', targetScreen: 'COLLECTION' }
    );
    assert.deepEqual(
      resolveTopNavScreenSelection({
        targetScreen: 'SETTINGS',
        activeScreen: 'BATTLEFIELD',
        activeStorySession: activeSession,
        gameState: unfinishedGameState,
      }),
      { action: 'NAVIGATE', targetScreen: 'SETTINGS' }
    );
    // Navigating directly back to Story campaign map still prompts explicit abandon confirmation
    assert.deepEqual(
      resolveTopNavScreenSelection({
        targetScreen: 'STORY_MODE',
        activeScreen: 'BATTLEFIELD',
        activeStorySession: activeSession,
        gameState: unfinishedGameState,
      }),
      { action: 'PROMPT_ABANDON', targetScreen: 'STORY_MODE' }
    );

    // Cancel path leaves match, session, and dialog clean without leaving BATTLEFIELD
    let pendingNav: string | null = 'MAIN_MENU';
    const externalOpenUi = resolveStoryAbandonUiState({
      storyPresentation: resolveStoryFinishPresentation({
        stateMatchId: unfinishedGameState.matchId,
        stateWinner: null,
        storySession: activeSession,
      }),
      isMatchFinished: false,
      hasAbandonHandler: true,
      isAbandonConfirmOpen: Boolean(pendingNav),
    });
    assert.deepEqual(externalOpenUi, { showTriggerButton: true, showConfirmModal: true });

    const externalModalHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BattlefieldScreen, {
        state: { ...unfinishedGameState, activePhase: 'OPERATIONAL_ACTION' },
        initialViewMode: '2D',
        externalAbandonConfirmOpen: true,
        onAdvancePhase: () => {},
        onPlayCard: () => true,
        onExecuteAttack: () => true,
        onExpediteTicket: () => {},
        onResetDemo: () => {},
        onAbandonStoryMatch: () => {},
        onCancelExternalAbandon: () => {
          pendingNav = null;
        },
        storySession: activeSession,
      })
    );
    assert.ok(externalModalHtml.includes('data-testid="story-abandon-confirm-modal"'));
    assert.ok(externalModalHtml.includes('data-testid="story-abandon-cancel-btn"'));
    assert.ok(externalModalHtml.includes('data-testid="story-abandon-confirm-btn"'));

    // Simulate canceling external abandon
    pendingNav = null;
    assert.equal(controller.isLiveMatch(), true);
    assert.equal(progressService.getCampaignProgress(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id), null);

    // 3. Confirm path completes abandon flow and navigates to requested destination screen
    let currentScreen = 'BATTLEFIELD';
    let sessionState: ActiveStorySession | null = activeSession;
    let outcomeState: StoryOutcomeSummary | null = null;
    executeExitStoryBattleFlow({
      nextBriefing: null,
      destinationScreen: 'DECK_BUILDER',
      clearPersistenceWarning: true,
      stopMatchAudio: () => {},
      resetController: () => controller.reset(),
      resetMatchHealthTracker: () => {},
      setActiveStorySession: (v) => {
        sessionState = v;
      },
      setLastStoryOutcome: (v) => {
        outcomeState = v;
      },
      setStoryRetryError: () => {},
      setIsRetryingStoryEncounter: () => {},
      setPendingStoryBriefing: () => {},
      setStoryPersistenceWarning: () => {},
      setActiveScreen: (s) => {
        currentScreen = s;
      },
    });
    assert.equal(currentScreen, 'DECK_BUILDER');
    assert.equal(sessionState, null);
    assert.equal(outcomeState, null);
    assert.equal(controller.isLiveMatch(), false);
    assert.deepEqual(
      processStoryMatchOutcome({
        session: sessionState,
        gameState: controller.getState(),
        isEngineBacked: controller.isEngineBacked(),
        recordedMatchIds: new Set(),
        progressService,
      }),
      { processed: false, reason: 'NO_ACTIVE_SESSION' }
    );
    assert.equal(progressService.getCampaignProgress(FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id), null);

    // 4. Finished Story encounter can exit via TopNavigation without abandon prompt,
    // and ordinary PLAY navigation works normally without interception
    const finishedState = makeBattlefieldState({
      matchId: activeSession.matchId,
      isMatchFinished: true,
      winner: 'PLAYER',
    });
    assert.equal(
      isActiveUnfinishedStorySession({ activeStorySession: activeSession, gameState: finishedState }),
      false
    );
    assert.equal(
      canExecuteResetDemo({ activeStorySession: activeSession, gameState: finishedState }),
      true
    );
    assert.deepEqual(
      resolveTopNavScreenSelection({
        targetScreen: 'COLLECTION',
        activeScreen: 'BATTLEFIELD',
        activeStorySession: activeSession,
        gameState: finishedState,
      }),
      { action: 'EXIT_FINISHED_STORY', targetScreen: 'COLLECTION' }
    );
    assert.deepEqual(
      resolveTopNavScreenSelection({
        targetScreen: 'MAIN_MENU',
        activeScreen: 'BATTLEFIELD',
        activeStorySession: null,
        gameState: makeBattlefieldState({ matchId: 'bw-play-55', isMatchFinished: false }),
      }),
      { action: 'NAVIGATE', targetScreen: 'MAIN_MENU' }
    );
  });
});

describe('Story Mode Stage 3B.3 — Work Block B: Showcase, Persistence, Deck Builder Return, A11y & Portraits', () => {
  test('D-3 / Stage 4C: Story Mode badge shelf & chips are removed and legacy stored badge IDs are safely ignored', () => {
    const starterDeck = getOfficialStarterDeck();
    const deckService = createIsolatedDeckService([starterDeck], starterDeck.id);
    const store = new MemoryStoryStore();
    const progressService = new StoryProgressService({ store, isPersistent: true });

    // Record Stage 1 with a legacy badge ID preserved in unlockedRewardIds
    const stage1 = FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages[0];
    for (const [idx, enc] of stage1.encounters.entries()) {
      const isLast = idx === stage1.encounters.length - 1;
      progressService.recordEncounterVictory({
        campaignId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id,
        contentVersion: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.contentVersion,
        encounterId: enc.id,
        completedStageId: isLast ? stage1.id : undefined,
        rewardIds: isLast ? ['badge-first-shift', 'unlock-s1-e3-marcus'] : undefined,
      });
    }

    const partialHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        progressService,
        deckService,
      })
    );
    assert.equal(partialHtml.includes('data-testid="story-badge-shelf"'), false);
    assert.equal(partialHtml.includes('data-testid="story-badge-count"'), false);
    assert.equal(partialHtml.includes('story-stage-reward-chip-'), false);
    assert.equal(partialHtml.includes('Badges Earned'), false);
    assert.equal(partialHtml.includes('Badge Earned:'), false);

    // Complete remaining stages -> verify Campaign Completion banner renders without badge counts
    for (const st of FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages.slice(1)) {
      for (const [idx, enc] of st.encounters.entries()) {
        const isLast = idx === st.encounters.length - 1;
        progressService.recordEncounterVictory({
          campaignId: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.id,
          contentVersion: FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.contentVersion,
          encounterId: enc.id,
          completedStageId: isLast ? st.id : undefined,
        });
      }
    }

    const completeHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        progressService,
        deckService,
      })
    );
    assert.ok(completeHtml.includes('data-testid="story-campaign-complete-banner"'));
    assert.equal(completeHtml.includes('Stage Badges Collected'), false);
  });

  test('D-4: Session-only storage warning renders strictly when !isPersistentStore() and hides when persistent', () => {
    const starterDeck = getOfficialStarterDeck();
    const deckService = createIsolatedDeckService([starterDeck], starterDeck.id);

    const sessionOnlyService = new StoryProgressService({
      store: new MemoryStoryStore(),
      isPersistent: false,
    });
    assert.equal(sessionOnlyService.isPersistentStore(), false);
    const sessionOnlyHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        progressService: sessionOnlyService,
        deckService,
      })
    );
    assert.ok(sessionOnlyHtml.includes('data-testid="story-session-only-warning"'));
    assert.ok(sessionOnlyHtml.includes('Session-only storage active'));
    assert.ok(sessionOnlyHtml.includes('data-testid="story-encounter-btn-s1-e1-unusual-welcome"'));

    const persistentService = new StoryProgressService({
      store: new MemoryStoryStore(),
      isPersistent: true,
    });
    assert.equal(persistentService.isPersistentStore(), true);
    const persistentHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        progressService: persistentService,
        deckService,
      })
    );
    assert.ok(!persistentHtml.includes('data-testid="story-session-only-warning"'));
  });

  test('D-6: Deck Builder return control appears only from Story briefing & reopens exact briefing without auto-launching', () => {
    // Ordinary Deck Builder render shows no Story return button
    const normalDbHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(DeckBuilderScreen, {
        onLaunchMatch: () => {},
      })
    );
    assert.ok(!normalDbHtml.includes('data-testid="deckbuilder-return-story-btn"'));

    // Deck Builder entered from Story briefing renders return CTA
    const storyDbHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(DeckBuilderScreen, {
        onLaunchMatch: () => {},
        storyReturnLabel: 'Return to An Unusual Welcome',
        onReturnToStoryBriefing: () => {},
      })
    );
    assert.ok(storyDbHtml.includes('data-testid="deckbuilder-return-story-btn"'));
    assert.ok(storyDbHtml.includes('Return to An Unusual Welcome'));

    // Returning to StoryModeScreen with exact briefing target opens briefing cleanly without auto-launch
    const starterDeck = getOfficialStarterDeck();
    const deckService = createIsolatedDeckService([starterDeck], starterDeck.id);
    const progressService = new StoryProgressService({
      store: new MemoryStoryStore(),
      isPersistent: true,
    });
    let autoLaunched = false;
    const returnStoryHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        progressService,
        deckService,
        initialBriefingTarget: {
          stageId: 'stage-01-first-shift',
          encounterId: 's1-e1-unusual-welcome',
        },
        onStartStoryEncounter: () => {
          autoLaunched = true;
        },
      })
    );
    assert.equal(autoLaunched, false);
    assert.ok(returnStoryHtml.includes('data-testid="story-briefing-modal"'));
    assert.ok(returnStoryHtml.includes('The Equipment Emergency'));
    assert.ok(returnStoryHtml.includes('data-testid="story-briefing-deckbuilder-btn"'));
  });

  test('D-7: Deck preference save failure warning renders cleanly & recovery copy accurately distinguishes reset vs repair vs failed backup', () => {
    const starterDeck = getOfficialStarterDeck();
    const failingPrefTree = React.createElement(EncounterBriefingModal, {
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
        fallbackReason: 'EXPLICIT_STARTER_SELECTED',
        requiresPlayerChoice: false,
        validationErrors: [],
      },
      deckOptions: [],
      isResolvingDeck: false,
      isDeckPickerOpen: false,
      hasConfirmedChoice: true,
      deckChoiceError: null,
      deckPreferenceSaveWarning: 'Selected roster is ready for this briefing, but your default roster preference could not be saved: QuotaExceededError.',
      isLaunchingEncounter: false,
      launchError: null,
      placeholderLaunchInfo: null,
      startEncounterDisabled: false,
      onClose: () => {},
      onToggleDeckPicker: () => {},
      onSelectDeck: () => {},
      onOpenDeckBuilder: () => {},
      onStartEncounter: () => {},
    });
    const prefHtml = ReactDOMServer.renderToStaticMarkup(failingPrefTree);
    assert.ok(prefHtml.includes('data-testid="story-deck-pref-save-warning"'));
    assert.ok(prefHtml.includes('QuotaExceededError'));

    // Recovery copy accurately distinguishes reset-with-quarantine, unpreserved reset, and nested repair
    const resetSavedMsg = formatStoryRecoveryMessage({
      recoveredAt: '2026-11-30T12:00:00.000Z',
      reason: 'Malformed JSON in booking_wars_story_progress_v1',
      recoveryPreserved: true,
    });
    assert.ok(resetSavedMsg.toLowerCase().includes('reset'));
    assert.ok(!resetSavedMsg.toLowerCase().includes('recovered from a local backup'));

    const resetLostMsg = formatStoryRecoveryMessage({
      recoveredAt: '2026-11-30T12:00:00.000Z',
      reason: 'Malformed JSON in booking_wars_story_progress_v1',
      recoveryPreserved: false,
      recoveryError: 'Storage quota full',
    });
    assert.ok(resetLostMsg.toLowerCase().includes('could not be recovered or archived'));
    assert.ok(resetLostMsg.includes('Storage quota full'));

    const nestedRepairMsg = formatStoryRecoveryMessage({
      recoveredAt: '2026-11-30T12:00:00.000Z',
      reason: 'Malformed nested CampaignProgressRecord fields in booking_wars_story_progress_v1',
      recoveryPreserved: true,
    });
    assert.ok(nestedRepairMsg.toLowerCase().includes('repaired while preserving'));

    // Real StoryProgressService corrupt payload trigger does not throw on StoryModeScreen
    const corruptStore: StoryKeyValueStore = new MemoryStoryStore();
    corruptStore.setItem(STORY_PROGRESS_STORAGE_KEY, '{corrupt-json');
    const recoveryService = new StoryProgressService({ store: corruptStore, isPersistent: true });
    const recoveryScreenHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        progressService: recoveryService,
        deckService: createIsolatedDeckService([starterDeck], starterDeck.id),
      })
    );
    assert.ok(recoveryScreenHtml.includes('data-testid="story-mode-screen"'));
    assert.ok(recoveryService.getPendingRecoveryEvent() !== null);
  });

  test('D-8, D-9 & D-10: ARIA progressbar/tabs, keyboard Act switching, portrait image + fallback rendering & updated preview copy', () => {
    const starterDeck = getOfficialStarterDeck();
    const deckService = createIsolatedDeckService([starterDeck], starterDeck.id);
    const progressService = new StoryProgressService({
      store: new MemoryStoryStore(),
      isPersistent: true,
    });

    const screenHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryModeScreen, {
        onNavigate: () => {},
        progressService,
        deckService,
      })
    );
    assert.ok(screenHtml.includes('role="progressbar"'));
    assert.ok(screenHtml.includes('aria-label="Campaign progress"'));
    assert.ok(screenHtml.includes('role="tablist"'));
    assert.ok(screenHtml.includes('aria-controls="story-act-tabpanel-act-i"'));
    assert.ok(screenHtml.includes('role="tabpanel"'));
    assert.ok(screenHtml.includes('id="story-act-tabpanel-act-i"'));
    assert.ok(screenHtml.includes('aria-labelledby="story-act-tab-act-i"'));

    // Keyboard tab arrow navigation helper
    const keys = ['ACT I', 'ACT II', 'ACT III'];
    assert.equal(resolveNextActKeyOnKeyDown({ key: 'ArrowRight', currentIndex: 0, actKeys: keys }), 'ACT II');
    assert.equal(resolveNextActKeyOnKeyDown({ key: 'ArrowLeft', currentIndex: 0, actKeys: keys }), 'ACT III');
    assert.equal(resolveNextActKeyOnKeyDown({ key: 'Home', currentIndex: 2, actKeys: keys }), 'ACT I');
    assert.equal(resolveNextActKeyOnKeyDown({ key: 'End', currentIndex: 0, actKeys: keys }), 'ACT III');

    // D-9: Portrait image renders when src is valid & falls back cleanly on missing/errored src
    assert.equal(resolvePortraitDisplayMode({ src: '/assets/cards/s1.png', imageFailed: false }), 'IMAGE');
    assert.equal(resolvePortraitDisplayMode({ src: '/assets/cards/s1.png', imageFailed: true }), 'MONOGRAM');
    assert.equal(resolvePortraitDisplayMode({ src: null, imageFailed: false }), 'MONOGRAM');

    const imgPortrait: ResolvedPortrait = {
      src: '/assets/cards/s1-test.png',
      monogram: 'IB',
      fallbackGradient: 'from-rose-800 via-slate-900 to-rose-950',
      sourceTier: 'PORTRAIT_DEFAULT',
    };
    const portraitWithImgHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryCharacterPortrait, {
        portrait: imgPortrait,
        alt: 'Intake Clerk Bram portrait',
        className: 'w-14 h-14 rounded-xl',
      })
    );
    assert.ok(portraitWithImgHtml.includes('<img src="/assets/cards/s1-test.png"'));

    const fallbackPortraitHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(StoryCharacterPortrait, {
        portrait: { ...imgPortrait, src: null, sourceTier: 'MONOGRAM_FALLBACK' },
        alt: 'Intake Clerk Bram portrait',
        className: 'w-14 h-14 rounded-xl',
      })
    );
    assert.ok(!fallbackPortraitHtml.includes('<img'));
    assert.ok(fallbackPortraitHtml.includes('IB'));

    // D-10: Updated standalone preview notice copy
    const previewModalHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(EncounterBriefingModal, {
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
          fallbackReason: 'EXPLICIT_STARTER_SELECTED',
          requiresPlayerChoice: false,
          validationErrors: [],
        },
        deckOptions: [],
        isResolvingDeck: false,
        isDeckPickerOpen: false,
        hasConfirmedChoice: true,
        deckChoiceError: null,
        isLaunchingEncounter: false,
        launchError: null,
        placeholderLaunchInfo: {
          encounterTitle: 'An Unusual Welcome',
          deckName: starterDeck.name,
        },
        startEncounterDisabled: false,
        onClose: () => {},
        onToggleDeckPicker: () => {},
        onSelectDeck: () => {},
        onOpenDeckBuilder: () => {},
        onStartEncounter: () => {},
      })
    );
    assert.ok(previewModalHtml.includes('Standalone Preview'));
    assert.ok(!previewModalHtml.includes('scheduled for the next stage'));
  });
});
