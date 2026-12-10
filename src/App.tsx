/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Visual Development Phase V1 — Main App Client
 * 
 * Top-level application shell hosting the full digital CCG visual suite:
 * 1. Main Battlefield (Tactical 5-slot grid, Booking Queue conveyor, Morale orbs)
 * 2. Card Design & Detailed Inspector
 * 3. Main Menu
 * 4. Deck Builder (30-card roster assembly & Shift Length curve analysis)
 * 5. Card Collection (Humber Archive binder & foil showcase)
 * 6. Settings & Display (Audio, visual shake, pass-and-play handoff)
 * 7. Rules & Architecture Command Center (Preserved foundational engine specs)
 */

import React, { useState, useEffect, useRef } from 'react';
import { VisualScreenType, VisualGameState, AIDifficulty, BattlefieldTheme, BattlefieldSelection } from './ui/types';
import { liveGameController, LiveGameController, executeAppLaunchMatch, MatchManifestSnapshot } from './ui/archive/matchBridge';
import { savedDeckService, SavedDeckService, SavedDeck } from './ui/archive/savedDeckService';
import { settingsService } from './ui/settingsService';
import { audioManager } from './ui/audio/audioManager';
import { TopNavigation } from './ui/components/TopNavigation';
import { CinematicOpeningIntro } from './ui/components/arena/CinematicOpeningIntro';
import {
  markOpeningIntroSeen,
  shouldAutoPlayOpeningIntro,
} from './ui/components/arena/openingIntroStorage';
import { BattlefieldScreen } from './ui/screens/BattlefieldScreen';
import { MainMenuScreen } from './ui/screens/MainMenuScreen';
import { DEFAULT_STORY_CAMPAIGN_ID, StoryModeScreen } from './ui/screens/StoryModeScreen';
import { DeckBuilderScreen, StoryDeckBuilderContext } from './ui/screens/DeckBuilderScreen';
import { CardCollectionScreen } from './ui/screens/CardCollectionScreen';
import { CardArchiveScreen } from './ui/screens/CardArchiveScreen';
import { ArchivePasswordGate } from './ui/components/ArchivePasswordGate';
import { SettingsScreen } from './ui/screens/SettingsScreen';
import { CommandCenterScreen } from './ui/screens/CommandCenterScreen';
import {
  ActiveStorySession,
  CampaignRegistry,
  StoryEncounterLaunchRequest,
  StoryOutcomeSummary,
  StoryProgressService,
  buildEphemeralProvidedStarterDeck,
  buildStoryCustomDeck,
  buildStoryRandomStartingDeck,
  campaignRegistry,
  evaluateCampaignProgress,
  executeStoryEncounterLaunch,
  getCardUnlockHintMap,
  getStoryCustomDeckId,
  isRandomProgressionCampaign,
  processStoryMatchOutcome,
  resolveUnlockedStoryCardIds,
  storyProgressService,
} from './ui/story';
import { cardBridge } from './ui/archive/cardBridge';
import { OFFICIAL_SET_1_CARDS } from './ui/officialSet1';
import { SECRET_CARD_ID, SecretCardId } from './ui/secretCards';
import {
  emitSecretCardReveal,
  secretCardUnlockService,
  subscribeSecretCardReveal,
} from './ui/secretCardUnlockService';
import { SecretCardRevealModal } from './ui/components/SecretCardRevealModal';
import { ensureExistingPlaceholderLoreMigrated } from './ui/archive/defaultLorePhrases';
import { AlertCircle, X } from 'lucide-react';

const AudioAuditionPanel = React.lazy(() =>
  import('./ui/audio/AudioAuditionPanel').then((m) => ({ default: m.AudioAuditionPanel }))
);

/**
 * Visibility predicate for the floating App-level Story persistence warning toast.
 * Suppressed on STORY_MODE (where StoryModeScreen owns warnings) and while the
 * Battlefield Story finish modal for the active session is open.
 */
export function shouldShowAppStoryPersistenceWarning(params: {
  storyPersistenceWarning: string | null;
  activeScreen: VisualScreenType;
  activeStorySession: ActiveStorySession | null;
  gameState: Pick<VisualGameState, 'isMatchFinished' | 'matchId'>;
}): boolean {
  const { storyPersistenceWarning, activeScreen, activeStorySession, gameState } = params;
  if (!storyPersistenceWarning || activeScreen === 'STORY_MODE') {
    return false;
  }
  if (
    activeScreen === 'BATTLEFIELD' &&
    activeStorySession &&
    gameState.isMatchFinished &&
    activeStorySession.matchId === gameState.matchId
  ) {
    return false;
  }
  return true;
}

/**
 * Executes a Story Mode encounter launch without wiring `onError` to the main
 * Play launch-error modal so StoryModeScreen owns a single launch error banner.
 */
export async function runStoryLaunchFlow(params: {
  request: StoryEncounterLaunchRequest;
  isDeployingRef: { current: boolean };
  deckService: SavedDeckService;
  controller: LiveGameController;
  onSessionCreated: (session: ActiveStorySession) => void;
}): Promise<{ ok: boolean; error?: string; validationErrors?: string[] }> {
  const result = await executeStoryEncounterLaunch({
    ...params.request,
    isDeployingRef: params.isDeployingRef,
    deckService: params.deckService,
    controller: params.controller,
    onSessionCreated: params.onSessionCreated,
  });
  return {
    ok: result.ok,
    error: result.error,
    validationErrors: result.validationErrors,
  };
}

/**
 * Resolves the next unlocked Story encounter briefing target for Continue Story,
 * or null when no next AVAILABLE encounter exists (e.g. campaign complete).
 */
export function resolveContinueStoryTarget(params: {
  activeStorySession: ActiveStorySession | null;
  registry?: Pick<typeof campaignRegistry, 'getById'>;
  progressService?: Pick<typeof storyProgressService, 'getCampaignProgress'>;
}): { stageId: string; encounterId: string } | null {
  const {
    activeStorySession,
    registry = campaignRegistry,
    progressService = storyProgressService,
  } = params;
  if (!activeStorySession) return null;
  const campaign = registry.getById(activeStorySession.context.campaignId);
  if (!campaign) return null;
  const progress = progressService.getCampaignProgress(campaign.id);
  const evaluation = evaluateCampaignProgress(campaign, progress);
  if (evaluation.recommended.status !== 'AVAILABLE') {
    return null;
  }
  return {
    stageId: evaluation.recommended.stageId,
    encounterId: evaluation.recommended.encounterId,
  };
}

/**
 * Cleanly exits a Story battle (Continue, Return, finished-match nav, or mid-match Abandon)
 * and clears transient Story session state without recording match outcomes.
 */
export function executeExitStoryBattleFlow(params: {
  nextBriefing: { stageId: string; encounterId: string } | null;
  destinationScreen?: VisualScreenType;
  clearPersistenceWarning?: boolean;
  stopMatchAudio: () => void;
  resetController: () => void;
  resetMatchHealthTracker: () => void;
  setActiveStorySession: (value: ActiveStorySession | null) => void;
  setLastStoryOutcome: (value: StoryOutcomeSummary | null) => void;
  setStoryRetryError: (value: string | null) => void;
  setIsRetryingStoryEncounter: (value: boolean) => void;
  setPendingStoryBriefing: (value: { stageId: string; encounterId: string } | null) => void;
  setStoryPersistenceWarning?: (value: string | null) => void;
  setActiveScreen: (screen: VisualScreenType) => void;
}): void {
  params.stopMatchAudio();
  params.resetController();
  params.resetMatchHealthTracker();
  params.setActiveStorySession(null);
  params.setLastStoryOutcome(null);
  params.setStoryRetryError(null);
  params.setIsRetryingStoryEncounter(false);
  if (params.clearPersistenceWarning && params.setStoryPersistenceWarning) {
    params.setStoryPersistenceWarning(null);
  }
  params.setPendingStoryBriefing(params.nextBriefing);
  params.setActiveScreen(params.destinationScreen ?? 'STORY_MODE');
}

export type TopNavResolution =
  | { action: 'NOOP' }
  | { action: 'PROMPT_ABANDON'; targetScreen: VisualScreenType }
  | { action: 'EXIT_FINISHED_STORY'; targetScreen: VisualScreenType }
  | { action: 'NAVIGATE'; targetScreen: VisualScreenType };

/**
 * Returns true when `activeStorySession` belongs to an active, unfinished Story battle
 * matching the current controller `gameState.matchId`.
 */
export function isActiveUnfinishedStorySession(params: {
  activeStorySession: ActiveStorySession | null;
  gameState: Pick<VisualGameState, 'isMatchFinished' | 'matchId'>;
}): boolean {
  const { activeStorySession, gameState } = params;
  return Boolean(
    activeStorySession &&
      activeStorySession.context.isStoryMatch === true &&
      !gameState.isMatchFinished &&
      gameState.matchId &&
      activeStorySession.matchId === gameState.matchId
  );
}

/**
 * Blocks Reset Demo during an active unfinished Story encounter; allows Reset Demo
 * in ordinary PLAY, Demo Mode, or finished Story encounters.
 */
export function canExecuteResetDemo(params: {
  activeStorySession: ActiveStorySession | null;
  gameState: Pick<VisualGameState, 'isMatchFinished' | 'matchId'>;
}): boolean {
  return !isActiveUnfinishedStorySession(params);
}

/**
 * Pure navigation-interception decision helper for TopNavigation tabs & brand link.
 * QA-006: Unfinished active Story battles can be backgrounded cleanly when visiting
 * Menu, Collection, Settings, Deck Builder, or Archive (leaving the match resumable
 * via the Battlefield toolbar button). Returning directly to the Story Mode campaign
 * map still prompts abandonment, and finished Story matches exit cleanly.
 */
export function resolveTopNavScreenSelection(params: {
  targetScreen: VisualScreenType;
  activeScreen: VisualScreenType;
  activeStorySession: ActiveStorySession | null;
  gameState: Pick<VisualGameState, 'isMatchFinished' | 'matchId'>;
}): TopNavResolution {
  const { targetScreen, activeScreen, activeStorySession, gameState } = params;
  if (targetScreen === activeScreen) {
    return { action: 'NOOP' };
  }
  const hasMatchedStorySession = Boolean(
    activeStorySession &&
      activeStorySession.context.isStoryMatch === true &&
      gameState.matchId &&
      activeStorySession.matchId === gameState.matchId
  );
  if (activeScreen === 'BATTLEFIELD' && hasMatchedStorySession) {
    if (gameState.isMatchFinished) {
      return { action: 'EXIT_FINISHED_STORY', targetScreen };
    }
    if (targetScreen === 'STORY_MODE') {
      return { action: 'PROMPT_ABANDON', targetScreen };
    }
    return { action: 'NAVIGATE', targetScreen };
  }
  return { action: 'NAVIGATE', targetScreen };
}

/**
 * Retries the current Story encounter from `activeStorySession`'s exact deck/roster
 * snapshot while preserving active Story session state on launch failure.
 */
export async function executeRetryStoryFlow(params: {
  activeStorySession: ActiveStorySession | null;
  isRetryingStoryEncounter: boolean;
  isDeployingRef: { current: boolean };
  deckService: SavedDeckService;
  controller: LiveGameController;
  setIsRetryingStoryEncounter: (value: boolean) => void;
  setStoryRetryError: (value: string | null) => void;
  onSessionCreated: (session: ActiveStorySession) => void;
}): Promise<{ ok: boolean; error?: string }> {
  const { activeStorySession, isRetryingStoryEncounter } = params;
  if (!activeStorySession || isRetryingStoryEncounter) {
    return { ok: false };
  }
  params.setIsRetryingStoryEncounter(true);
  params.setStoryRetryError(null);
  try {
    const { context, playerDeck } = activeStorySession;
    const result = await executeStoryEncounterLaunch({
      campaignId: context.campaignId,
      stageId: context.stageId,
      encounterId: context.encounterId,
      playerDeck,
      playerDeckSource: context.playerDeckSource,
      isDeployingRef: params.isDeployingRef,
      deckService: params.deckService,
      controller: params.controller,
      onSessionCreated: params.onSessionCreated,
    });
    if (!result.ok) {
      const errorMessage =
        result.error ||
        result.validationErrors?.[0] ||
        'Unable to retry Story encounter.';
      params.setStoryRetryError(errorMessage);
      return { ok: false, error: errorMessage };
    }
    return { ok: true };
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message : 'Unable to retry Story encounter.';
    params.setStoryRetryError(errorMessage);
    return { ok: false, error: errorMessage };
  } finally {
    params.setIsRetryingStoryEncounter(false);
  }
}

export function resolveStoryDeckBuilderContext(params: {
  campaignId?: string | null;
  registry?: Pick<CampaignRegistry, 'getById'>;
  progressService?: StoryProgressService;
  officialCardIds?: readonly string[];
}): StoryDeckBuilderContext | undefined {
  const {
    campaignId,
    registry = campaignRegistry,
    progressService: progressSvc = storyProgressService,
    officialCardIds = OFFICIAL_SET_1_CARDS.map((c) => c.playableCardId),
  } = params;
  const resolvedId = campaignId?.trim() || DEFAULT_STORY_CAMPAIGN_ID;
  const activeCampaign = registry.getById(resolvedId);
  if (!activeCampaign) return undefined;

  const progress = progressSvc.getCampaignProgress(activeCampaign.id);
  const isRandom = isRandomProgressionCampaign(progress);
  const eligibleIds = isRandom
    ? Array.from(
        new Set([
          ...(progress?.randomProgression?.eligibleCardIds ?? []),
          ...cardBridge.getStaticPlayableCatalogSync().map((c) => c.templateId),
        ])
      )
    : officialCardIds;
  const existingCustom = buildStoryCustomDeck(activeCampaign, progress);
  const randomFallback = isRandom ? buildStoryRandomStartingDeck(activeCampaign, progress) : null;
  const starterFallback = buildEphemeralProvidedStarterDeck(activeCampaign);
  const initialDeck = existingCustom || randomFallback || (starterFallback
    ? {
        ...starterFallback,
        id: getStoryCustomDeckId(activeCampaign.id),
        name: `${activeCampaign.title} Custom Roster`,
      }
    : {
        id: getStoryCustomDeckId(activeCampaign.id),
        name: 'Story Campaign Roster',
        cards: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

  return {
    campaignId: activeCampaign.id,
    campaignTitle: activeCampaign.title,
    lockAllUnownedCards: isRandom,
    unlockedCardIds: resolveUnlockedStoryCardIds(activeCampaign, progress, eligibleIds),
    unlockHints: getCardUnlockHintMap(activeCampaign, progress),
    initialDeck,
    onSaveStoryDeck: ({ name, cards }) =>
      progressSvc.saveStoryCampaignDeck({
        campaignId: activeCampaign.id,
        contentVersion: activeCampaign.contentVersion,
        deckName: name,
        cards,
        preferredDeckId: getStoryCustomDeckId(activeCampaign.id),
      }),
  };
}

export default function App() {
  const [archiveUnlocked, setArchiveUnlocked] = useState(false);
  const isDevAuditionMode =
    import.meta.env.DEV &&
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('audio-audition') === '1';

  const [showOpeningIntro, setShowOpeningIntro] = useState<boolean>(() =>
    shouldAutoPlayOpeningIntro({ isDevAuditionMode })
  );
  const [openingIntroRunId, setOpeningIntroRunId] = useState<number>(0);

  const handleOpeningIntroComplete = () => {
    markOpeningIntroSeen();
    setShowOpeningIntro(false);
  };

  const handleReplayOpeningTitle = () => {
    setActiveScreen('MAIN_MENU');
    setOpeningIntroRunId((prev) => prev + 1);
    setShowOpeningIntro(true);
  };

  const [activeScreen, setActiveScreen] = useState<VisualScreenType>('MAIN_MENU');
  const [gameState, setGameState] = useState<VisualGameState>(liveGameController.getState());
  const [launchModalError, setLaunchModalError] = useState<{ title: string; errors: string[] } | null>(null);
  const [activeStorySession, setActiveStorySession] = useState<ActiveStorySession | null>(null);
  const [lastStoryOutcome, setLastStoryOutcome] = useState<StoryOutcomeSummary | null>(null);
  const [storyPersistenceWarning, setStoryPersistenceWarning] = useState<string | null>(null);
  const [pendingStoryBriefing, setPendingStoryBriefing] = useState<{
    stageId: string;
    encounterId: string;
  } | null>(null);
  const [storyRetryError, setStoryRetryError] = useState<string | null>(null);
  const [isRetryingStoryEncounter, setIsRetryingStoryEncounter] = useState<boolean>(false);
  const [pendingStoryNavScreen, setPendingStoryNavScreen] = useState<VisualScreenType | null>(null);
  const [storyDeckBuilderReturnTarget, setStoryDeckBuilderReturnTarget] = useState<{
    campaignId?: string;
    stageId: string;
    encounterId: string;
    encounterTitle: string;
    editStoryCustomDeck?: boolean;
  } | null>(null);
  const isDeployingRef = useRef<boolean>(false);
  const recordedMatchIdsRef = useRef<Set<string>>(new Set());
  const lastLaunchConfigRef = useRef<{
    deckId?: string;
    difficulty: AIDifficulty;
    battlefield: BattlefieldSelection;
  }>({
    difficulty: 'TECHNOLOGIST',
    battlefield: 'RANDOM',
  });

  const isStoryMatchActive = isActiveUnfinishedStorySession({
    activeStorySession,
    gameState,
  });
  const [pendingSecretReveals, setPendingSecretReveals] = useState<SecretCardId[]>([]);

  useEffect(() => {
    return subscribeSecretCardReveal((cardId) => {
      setPendingSecretReveals((prev) => (prev.includes(cardId) ? prev : [...prev, cardId]));
    });
  }, []);

  useEffect(() => {
    setPendingStoryNavScreen(null);
  }, [gameState.matchId, gameState.isMatchFinished, activeStorySession?.matchId]);

  useEffect(() => {
    if (isDevAuditionMode) return;
    audioManager.revive();
    void ensureExistingPlaceholderLoreMigrated();
    const unsubscribeController = liveGameController.subscribe((newState) => {
      setGameState(newState);
    });
    const unsubscribeSettings = settingsService.subscribe((nextSettings) => {
      audioManager.syncSettings(nextSettings);
    });
    return () => {
      unsubscribeController();
      unsubscribeSettings();
      liveGameController.dispose();
      audioManager.dispose();
    };
  }, [isDevAuditionMode]);

  useEffect(() => {
    if (isDevAuditionMode) return;
    audioManager.setScreenContext(activeScreen, liveGameController.isLiveMatch());
  }, [activeScreen, gameState.matchId, isDevAuditionMode]);

  useEffect(() => {
    if (isDevAuditionMode) return;
    if (activeScreen === 'BATTLEFIELD') {
      audioManager.syncMatchHealth(gameState);
      audioManager.setOutcomeDucking(Boolean(gameState.isMatchFinished));
    } else {
      audioManager.setOutcomeDucking(false);
    }
  }, [activeScreen, gameState, isDevAuditionMode]);

  // Authoritative exactly-once Story outcome persistence driven strictly by engine completion
  useEffect(() => {
    if (isDevAuditionMode || !activeStorySession) return;
    const outcomeResult = processStoryMatchOutcome({
      session: activeStorySession,
      gameState,
      isEngineBacked: liveGameController.isEngineBacked(),
      recordedMatchIds: recordedMatchIdsRef.current,
      progressService: storyProgressService,
    });
    if (!outcomeResult.processed) return;

    const { summary } = outcomeResult;
    setLastStoryOutcome(summary);
    if (!summary.saveSucceeded) {
      const outcomeLabel = summary.isVictory ? 'victory' : 'defeat';
      setStoryPersistenceWarning(
        `Match ${outcomeLabel} completed (${summary.encounterTitle}), but Story Mode progress could not be saved${summary.saveError ? `: ${summary.saveError}` : '.'}`
      );
    }
  }, [
    activeStorySession,
    gameState.isMatchFinished,
    gameState.winner,
    gameState.matchId,
    gameState.turnNumber,
    isDevAuditionMode,
  ]);

  if (isDevAuditionMode) {
    return (
      <React.Suspense fallback={<div className="min-h-screen bg-[#070a0f] text-slate-300 p-8 text-xs font-mono">Loading Audio Audition Workbench...</div>}>
        <AudioAuditionPanel />
      </React.Suspense>
    );
  }

  const handleAdvancePhase = () => {
    liveGameController.advancePhase();
  };

  const handlePlayCard = (cardId: string, targetSlot: number, targetHostInstanceId?: string): boolean => {
    return liveGameController.playCard(cardId, targetSlot, targetHostInstanceId);
  };

  const handleExecuteAttack = (
    attackerSlot: number, 
    targetSlot: number | 'SUPERVISOR'
  ): boolean => {
    return liveGameController.executeAttack(attackerSlot, targetSlot);
  };

  const handleExpediteTicket = (ticketId: string) => {
    liveGameController.expediteTicket(ticketId);
  };

  const handleResetDemo = () => {
    if (!canExecuteResetDemo({ activeStorySession, gameState })) {
      return;
    }
    setActiveStorySession(null);
    setLastStoryOutcome(null);
    setStoryRetryError(null);
    setPendingStoryBriefing(null);
    setPendingStoryNavScreen(null);
    setStoryDeckBuilderReturnTarget(null);
    liveGameController.reset();
    audioManager.resetMatchHealthTracker();
  };

  const handleLoadDemoBattlefield = () => {
    setActiveStorySession(null);
    setLastStoryOutcome(null);
    setStoryRetryError(null);
    setPendingStoryBriefing(null);
    setPendingStoryNavScreen(null);
    setStoryDeckBuilderReturnTarget(null);
    liveGameController.loadDemoBattlefield();
    audioManager.resetMatchHealthTracker();
    setActiveScreen('BATTLEFIELD');
  };

  const handleLaunchMatch = async (
    deckOrId?: SavedDeck | string,
    difficulty?: AIDifficulty,
    battlefield?: BattlefieldSelection
  ) => {
    const isRematchReuse =
      deckOrId === undefined && difficulty === undefined && battlefield === undefined;
    const effectiveDeckOrId = isRematchReuse ? lastLaunchConfigRef.current.deckId : deckOrId;
    const effectiveDifficulty =
      difficulty ?? (isRematchReuse ? lastLaunchConfigRef.current.difficulty : 'TECHNOLOGIST');
    const effectiveBattlefield =
      battlefield ?? (isRematchReuse ? lastLaunchConfigRef.current.battlefield : 'RANDOM');

    await executeAppLaunchMatch({
      isDeployingRef,
      deckOrId: effectiveDeckOrId,
      difficulty: effectiveDifficulty,
      battlefield: effectiveBattlefield,
      deckService: savedDeckService,
      controller: liveGameController,
      onSuccess: () => {
        const savedDeckId =
          typeof effectiveDeckOrId === 'string'
            ? effectiveDeckOrId
            : effectiveDeckOrId?.id;
        lastLaunchConfigRef.current = {
          deckId: savedDeckId,
          difficulty: effectiveDifficulty,
          battlefield: effectiveBattlefield,
        };
        audioManager.resetMatchHealthTracker();
        setActiveStorySession(null);
        setLastStoryOutcome(null);
        setStoryRetryError(null);
        setPendingStoryBriefing(null);
        setPendingStoryNavScreen(null);
        setStoryDeckBuilderReturnTarget(null);
        setActiveScreen('BATTLEFIELD');
      },
      onError: setLaunchModalError,
    });
  };

  const handleLaunchStoryEncounter = async (request: StoryEncounterLaunchRequest) => {
    return runStoryLaunchFlow({
      request,
      isDeployingRef,
      deckService: savedDeckService,
      controller: liveGameController,
      onSessionCreated: (session) => {
        setActiveStorySession(session);
        setLastStoryOutcome(null);
        setStoryPersistenceWarning(null);
        setStoryRetryError(null);
        setPendingStoryBriefing(null);
        setPendingStoryNavScreen(null);
        setStoryDeckBuilderReturnTarget(null);
        audioManager.resetMatchHealthTracker();
        setActiveScreen('BATTLEFIELD');
      },
    });
  };

  const exitStoryBattleToScreen = (
    nextBriefing: { stageId: string; encounterId: string } | null,
    clearPersistenceWarning = false,
    destinationScreen: VisualScreenType = 'STORY_MODE'
  ) => {
    setPendingStoryNavScreen(null);
    executeExitStoryBattleFlow({
      nextBriefing,
      destinationScreen,
      clearPersistenceWarning,
      stopMatchAudio: () => audioManager.stopMatchAudio(),
      resetController: () => liveGameController.reset(),
      resetMatchHealthTracker: () => audioManager.resetMatchHealthTracker(),
      setActiveStorySession,
      setLastStoryOutcome,
      setStoryRetryError,
      setIsRetryingStoryEncounter,
      setPendingStoryBriefing,
      setStoryPersistenceWarning,
      setActiveScreen,
    });
  };

  const handleContinueStory = () => {
    const nextBriefing = resolveContinueStoryTarget({
      activeStorySession,
      registry: campaignRegistry,
      progressService: storyProgressService,
    });
    exitStoryBattleToScreen(nextBriefing);
  };

  const handleReturnToStoryMode = () => {
    exitStoryBattleToScreen(null);
  };

  const handleAbandonStoryMatch = () => {
    const targetScreen = pendingStoryNavScreen ?? 'STORY_MODE';
    exitStoryBattleToScreen(null, true, targetScreen);
  };

  const handleSelectTopNavScreen = (targetScreen: VisualScreenType) => {
    const resolution = resolveTopNavScreenSelection({
      targetScreen,
      activeScreen,
      activeStorySession,
      gameState,
    });
    if (resolution.action === 'NOOP') {
      return;
    }
    if (resolution.action === 'PROMPT_ABANDON') {
      setPendingStoryNavScreen(resolution.targetScreen);
      return;
    }
    if (resolution.action === 'EXIT_FINISHED_STORY') {
      setStoryDeckBuilderReturnTarget(null);
      exitStoryBattleToScreen(null, false, resolution.targetScreen);
      return;
    }
    if (resolution.targetScreen !== 'DECK_BUILDER') {
      setStoryDeckBuilderReturnTarget(null);
    }
    setActiveScreen(resolution.targetScreen);
  };

  const handleOpenDeckBuilderFromBriefing = (target: {
    campaignId?: string;
    stageId: string;
    encounterId: string;
    encounterTitle: string;
    editStoryCustomDeck?: boolean;
  }) => {
    setPendingStoryBriefing(null);
    setStoryDeckBuilderReturnTarget(target);
    setActiveScreen('DECK_BUILDER');
  };

  const handleReturnFromDeckBuilderToStory = () => {
    const target = storyDeckBuilderReturnTarget;
    setStoryDeckBuilderReturnTarget(null);
    if (target) {
      setPendingStoryBriefing({
        stageId: target.stageId,
        encounterId: target.encounterId,
      });
    }
    setActiveScreen('STORY_MODE');
  };

  const handleRetryStoryEncounter = async () => {
    await executeRetryStoryFlow({
      activeStorySession,
      isRetryingStoryEncounter,
      isDeployingRef,
      deckService: savedDeckService,
      controller: liveGameController,
      setIsRetryingStoryEncounter,
      setStoryRetryError,
      onSessionCreated: (newSession) => {
        setActiveStorySession(newSession);
        setLastStoryOutcome(null);
        setStoryPersistenceWarning(null);
        setStoryRetryError(null);
        setPendingStoryNavScreen(null);
        audioManager.resetMatchHealthTracker();
        setActiveScreen('BATTLEFIELD');
      },
    });
  };

  return (
    <div className="min-h-screen lg:h-screen lg:max-h-screen bg-[#070a0f] text-slate-100 flex flex-col font-sans selection:bg-amber-500/30 selection:text-amber-200 overflow-y-auto lg:overflow-hidden">
      {/* Universal Top Navigation Header */}
      <TopNavigation
        activeScreen={activeScreen}
        onSelectScreen={handleSelectTopNavScreen}
        onResetDemo={handleResetDemo}
        turnNumber={gameState.turnNumber}
        matchId={gameState.matchId}
        isStoryMatchActive={isStoryMatchActive}
        isMatchResumable={liveGameController.isLiveMatch() && !gameState.isMatchFinished}
      />

      {/* Screen Router */}
      <main className={`flex-1 flex flex-col min-h-0 ${activeScreen === 'BATTLEFIELD' ? 'overflow-y-auto lg:overflow-hidden' : 'overflow-y-auto'}`}>
        {activeScreen === 'BATTLEFIELD' && (
          <BattlefieldScreen
            state={gameState}
            onAdvancePhase={handleAdvancePhase}
            onPlayCard={handlePlayCard}
            onExecuteAttack={handleExecuteAttack}
            onExpediteTicket={handleExpediteTicket}
            onResetDemo={handleResetDemo}
            onNavigateMainMenu={() => {
              audioManager.stopMatchAudio();
              if (gameState.isMatchFinished && !activeStorySession) {
                liveGameController.reset();
              }
              setActiveScreen('MAIN_MENU');
            }}
            onStartFreshMatch={handleLaunchMatch}
            onRunAITurn={() => liveGameController.executeAITurn()}
            onGetNextAIAction={() => liveGameController.getNextAIAction()}
            onResolvePendingDecision={(targetId) => liveGameController.resolvePendingDecision(targetId)}
            onResolveAIDecision={() => liveGameController.resolveAIDecision()}
            onQueueCard={(cardId, duration) => liveGameController.queueCard(cardId, duration)}
            onDirectStrike={() => liveGameController.directStrike()}
            onOvertimeDraw={() => liveGameController.overtimeDraw()}
            matchManifests={liveGameController.getLastMatchManifests()}
            storySession={activeStorySession}
            storyOutcome={lastStoryOutcome}
            storyPersistenceWarning={storyPersistenceWarning}
            storyRetryError={storyRetryError}
            isRetryingStoryEncounter={isRetryingStoryEncounter}
            onContinueStory={handleContinueStory}
            onRetryStoryEncounter={handleRetryStoryEncounter}
            onReturnToStoryMode={handleReturnToStoryMode}
            onAbandonStoryMatch={handleAbandonStoryMatch}
            externalAbandonConfirmOpen={pendingStoryNavScreen !== null}
            onCancelExternalAbandon={() => setPendingStoryNavScreen(null)}
          />
        )}

        {activeScreen === 'MAIN_MENU' && (
          <MainMenuScreen
            onNavigate={setActiveScreen}
            playerMorale={gameState.player.morale}
            opponentMorale={gameState.opponent.morale}
            turnNumber={gameState.turnNumber}
            onLaunchMatch={handleLaunchMatch}
            onStartFreshMatch={handleLaunchMatch}
            onLoadDemoBattlefield={handleLoadDemoBattlefield}
            isLiveMatchActive={liveGameController.isLiveMatch()}
            currentDifficulty={liveGameController.getDifficulty()}
            currentBattlefield={liveGameController.getBattlefield()}
            onOpenStoryMode={() => setActiveScreen('STORY_MODE')}
          />
        )}

        {activeScreen === 'STORY_MODE' && (
          <StoryModeScreen
            onNavigate={(screen) => {
              if (screen !== 'DECK_BUILDER') {
                setStoryDeckBuilderReturnTarget(null);
              }
              setActiveScreen(screen);
            }}
            progressService={storyProgressService}
            deckService={savedDeckService}
            onStartStoryEncounter={handleLaunchStoryEncounter}
            onOpenDeckBuilderFromBriefing={handleOpenDeckBuilderFromBriefing}
            storyPersistenceWarning={storyPersistenceWarning}
            onDismissStoryPersistenceWarning={() => setStoryPersistenceWarning(null)}
            initialBriefingTarget={pendingStoryBriefing}
            onConsumeInitialBriefingTarget={() => setPendingStoryBriefing(null)}
          />
        )}

        {activeScreen === 'DECK_BUILDER' && (() => {
          const storyCampaignContext = storyDeckBuilderReturnTarget?.editStoryCustomDeck
            ? resolveStoryDeckBuilderContext({
                campaignId: storyDeckBuilderReturnTarget.campaignId,
              })
            : undefined;
          return (
            <DeckBuilderScreen
              onLaunchMatch={handleLaunchMatch}
              storyReturnLabel={
                storyDeckBuilderReturnTarget
                  ? `Return to ${storyDeckBuilderReturnTarget.encounterTitle}`
                  : undefined
              }
              onReturnToStoryBriefing={
                storyDeckBuilderReturnTarget ? handleReturnFromDeckBuilderToStory : undefined
              }
              storyCampaignContext={storyCampaignContext}
            />
          );
        })()}

        {activeScreen === 'COLLECTION' && (
          <CardCollectionScreen />
        )}

        {activeScreen === 'ARCHIVE' && (
          <ArchivePasswordGate
            isUnlocked={archiveUnlocked}
            onUnlock={() => setArchiveUnlocked(true)}
            onSecretCodeMatch={() => {
              const res = secretCardUnlockService.unlockSecretCard(SECRET_CARD_ID.PISSED_OFF);
              if (res.newlyUnlocked) {
                emitSecretCardReveal(SECRET_CARD_ID.PISSED_OFF);
                return true;
              }
              return false;
            }}
            onMasterUnlockAllCodeMatch={() => {
              const eligibleCardIds = cardBridge
                .getStaticPlayableCatalogSync()
                .map((c) => c.templateId || c.id)
                .filter(Boolean);
              const campaign = campaignRegistry.getById(DEFAULT_STORY_CAMPAIGN_ID);
              storyProgressService.unlockAllCardsForCampaign({
                campaignId: DEFAULT_STORY_CAMPAIGN_ID,
                contentVersion: campaign?.contentVersion ?? '1.0.0',
                eligibleCardIds,
              });
              for (const secretId of Object.values(SECRET_CARD_ID)) {
                secretCardUnlockService.unlockSecretCard(secretId);
              }
              return true;
            }}
          >
            <CardArchiveScreen />
          </ArchivePasswordGate>
        )}

        {activeScreen === 'SETTINGS' && (
          <SettingsScreen
            onResetDemo={handleResetDemo}
            onLoadDemoBattlefield={handleLoadDemoBattlefield}
            onReplayOpeningTitle={handleReplayOpeningTitle}
          />
        )}

        {activeScreen === 'COMMAND_CENTER' && (
          <CommandCenterScreen />
        )}
      </main>

      {/* Story Persistence Failure Alert (hidden when Story Finish Modal already surfaces it) */}
      {shouldShowAppStoryPersistenceWarning({
        storyPersistenceWarning,
        activeScreen,
        activeStorySession,
        gameState,
      }) && (
        <div
          role="alert"
          data-testid="app-story-persistence-warning"
          data-outcome-match-id={lastStoryOutcome?.matchId ?? undefined}
          className="fixed bottom-4 right-4 z-50 max-w-md rounded-xl border border-amber-500/60 bg-slate-900/95 px-4 py-3 shadow-2xl flex items-start gap-3 text-xs text-amber-100"
        >
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="flex-1 leading-relaxed">{storyPersistenceWarning}</div>
          <button
            type="button"
            onClick={() => setStoryPersistenceWarning(null)}
            aria-label="Dismiss Story save warning"
            className="p-1 rounded hover:bg-amber-500/20 text-amber-300 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* First-Launch / Replay Cinematic Opening Title Sequence (layered cleanly over mounted Main Menu) */}
      {showOpeningIntro && !isDevAuditionMode && (
        <CinematicOpeningIntro
          key={openingIntroRunId}
          onComplete={handleOpeningIntroComplete}
        />
      )}

      {/* Special Icy-Chrome Lil Blizz Secret Card Reveal Modal (queued safely outside active matches) */}
      {(() => {
        const canShowSecretReveal =
          activeScreen !== 'BATTLEFIELD' || Boolean(gameState.isMatchFinished);
        const activeSecretId =
          canShowSecretReveal && !showOpeningIntro ? pendingSecretReveals[0] ?? null : null;
        const activeSecretCard = activeSecretId
          ? cardBridge.getSecretCard(activeSecretId)
          : null;
        return (
          <SecretCardRevealModal
            card={activeSecretCard}
            onClose={() => setPendingSecretReveals((prev) => prev.slice(1))}
          />
        );
      })()}

      {/* Pre-Launch Validation Error Dialog */}
      {launchModalError && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-rose-500/40 rounded-2xl p-6 max-w-lg w-full shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-3 rounded-xl bg-rose-500/20 text-rose-400 shrink-0">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-black text-slate-100">{launchModalError.title}</h3>
                <p className="text-xs text-slate-400">
                  The selected roster cannot be deployed to a match until all tournament compliance rules are met:
                </p>
                <ul className="mt-3 space-y-1.5 list-disc list-inside text-xs text-rose-300">
                  {launchModalError.errors.map((err, i) => (
                    <li key={i} className="leading-relaxed">{err}</li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
              <button
                onClick={() => setLaunchModalError(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                Dismiss
              </button>
              <button
                onClick={() => {
                  setLaunchModalError(null);
                  setActiveScreen('DECK_BUILDER');
                }}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black transition-colors shadow cursor-pointer"
              >
                Open Deck Builder
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
