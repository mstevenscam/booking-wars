/**
 * BOOKING WARS — App-Level Story Session Orchestration & Outcome Processor (Stage 3B.2B)
 *
 * Bridges StoryModeScreen encounter launch requests to `launchStoryEncounter()` and
 * processes authoritative engine match completion exactly once per `matchId` using
 * `computeVictoryOutcome()` and `StoryProgressService`.
 *
 * Strictly in-memory session lifecycle:
 * - Never persists in-flight Story sessions to browser storage.
 * - Never mutates saved decks (`booking_wars_saved_decks_v1`).
 * - Requires engine-backed finished state matching the active session `matchId`.
 */

import {
  AppLaunchMatchOptions,
  AppLaunchMatchResult,
  LiveGameController,
  MatchRosterValidationReport,
  liveGameController,
} from '../archive/matchBridge';
import { SavedDeck, SavedDeckService, savedDeckService } from '../archive/savedDeckService';
import { cardBridge } from '../archive/cardBridge';
import { OFFICIAL_SET_1_CARDS } from '../officialSet1';
import { SECRET_CARD_ID, SecretCardId } from '../secretCards';
import {
  SecretCardUnlockService,
  emitSecretCardReveal,
  secretCardUnlockService,
} from '../secretCardUnlockService';
import { VisualGameState } from '../types';
import { CampaignRegistry, campaignRegistry } from './campaignRegistry';
import { StoryPlayerDeckSource } from './storyDeckResolver';
import {
  StoryLaunchResult,
  StoryMatchContext,
  launchStoryEncounter,
} from './storyMatchLauncher';
import {
  computeVictoryOutcome,
  evaluateCampaignProgress,
  resolveUnlockedStoryCardIds,
} from './storyProgression';
import { isRandomProgressionCampaign } from './storyRandomProgression';
import { StoryProgressService, storyProgressService } from './storyProgressService';

export interface ActiveStorySession {
  readonly matchId: string;
  readonly context: StoryMatchContext;
  readonly playerDeck: SavedDeck;
  readonly launchedAt: string;
}

export interface StoryEncounterLaunchRequest {
  campaignId: string;
  stageId: string;
  encounterId: string;
  playerDeck: SavedDeck;
  playerDeckSource: StoryPlayerDeckSource;
}

export interface StoryEncounterLaunchExecutionParams extends StoryEncounterLaunchRequest {
  matchId?: string;
  isDeployingRef: { current: boolean };
  registry?: Pick<CampaignRegistry, 'getById'>;
  deckService?: SavedDeckService;
  controller?: LiveGameController;
  rosterValidator?: (deck: SavedDeck) => Promise<MatchRosterValidationReport>;
  launchExecutor?: (options: AppLaunchMatchOptions) => Promise<AppLaunchMatchResult>;
  nowFn?: () => string;
  onSessionCreated?: (session: ActiveStorySession) => void;
  onError?: (modalError: { title: string; errors: string[] }) => void;
}

export interface StoryEncounterLaunchExecutionResult {
  ok: boolean;
  executed: boolean;
  session: ActiveStorySession | null;
  error?: string;
  validationErrors?: string[];
  launchResult?: StoryLaunchResult;
}

export interface StoryOutcomeSummary {
  matchId: string;
  campaignId: string;
  stageId: string;
  encounterId: string;
  encounterTitle: string;
  winner: 'PLAYER' | 'OPPONENT';
  isVictory: boolean;
  isReplay: boolean;
  isFirstTimeStageClear: boolean;
  isFirstTimeCampaignClear: boolean;
  completedStageId?: string;
  unlocksNextStageId?: string;
  /** Cleared to [] if saveSucceeded is false so unsaved rewards are never reported as persisted. */
  newlyClaimedRewardIds: string[];
  /** Cleared to [] if saveSucceeded is false so unsaved card unlocks are never announced. */
  newlyUnlockedCardIds?: string[];
  saveSucceeded: boolean;
  isPersistent: boolean;
  saveError?: string;
  turnCount: number;
  recordedAt: string;
}

export type StoryOutcomeSkipReason =
  | 'NO_ACTIVE_SESSION'
  | 'NOT_ENGINE_BACKED'
  | 'MATCH_NOT_FINISHED'
  | 'INVALID_WINNER'
  | 'MATCH_ID_MISMATCH'
  | 'ALREADY_RECORDED'
  | 'CAMPAIGN_NOT_FOUND';

export type StoryOutcomeProcessResult =
  | {
      processed: false;
      reason: StoryOutcomeSkipReason;
    }
  | {
      processed: true;
      summary: StoryOutcomeSummary;
    };

function clonePlayerDeckSnapshot(deck: SavedDeck): SavedDeck {
  return {
    id: deck.id,
    name: deck.name,
    cards: deck.cards.map((entry) => ({
      cardId: entry.cardId,
      quantity: entry.quantity,
    })),
    createdAt: deck.createdAt,
    updatedAt: deck.updatedAt,
  };
}

/**
 * Validates and launches a Story Mode encounter through `launchStoryEncounter()`,
 * building an immutable in-memory `ActiveStorySession` ONLY on confirmed success.
 */
export async function executeStoryEncounterLaunch(
  params: StoryEncounterLaunchExecutionParams
): Promise<StoryEncounterLaunchExecutionResult> {
  const {
    campaignId,
    stageId,
    encounterId,
    playerDeck,
    playerDeckSource,
    matchId,
    isDeployingRef,
    registry = campaignRegistry,
    deckService = savedDeckService,
    controller = liveGameController,
    rosterValidator,
    launchExecutor,
    nowFn = () => new Date().toISOString(),
    onSessionCreated,
    onError,
  } = params;

  try {
    const launchResult = await launchStoryEncounter({
      campaignId,
      stageId,
      encounterId,
      playerDeck,
      playerDeckSource,
      matchId,
      isDeployingRef,
      registry,
      deckService,
      controller,
      rosterValidator,
      launchExecutor,
      onError,
    });

    if (
      !launchResult.ok ||
      !launchResult.executed ||
      !launchResult.context ||
      !launchResult.matchId ||
      !launchResult.matchResult?.success
    ) {
      return {
        ok: false,
        executed: launchResult.executed,
        session: null,
        error: launchResult.error ?? 'Failed to launch Story encounter.',
        validationErrors: launchResult.validationErrors,
        launchResult,
      };
    }

    const session: ActiveStorySession = Object.freeze({
      matchId: launchResult.matchId,
      context: Object.freeze({ ...launchResult.context }),
      playerDeck: clonePlayerDeckSnapshot(playerDeck),
      launchedAt: nowFn(),
    });

    onSessionCreated?.(session);

    return {
      ok: true,
      executed: true,
      session,
      launchResult,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    onError?.({
      title: 'Story Encounter Launch Failed',
      errors: [msg],
    });
    return {
      ok: false,
      executed: false,
      session: null,
      error: msg,
      validationErrors: [msg],
    };
  }
}

export interface ProcessStoryMatchOutcomeParams {
  session: ActiveStorySession | null;
  gameState: Pick<VisualGameState, 'matchId' | 'isMatchFinished' | 'winner' | 'turnNumber'>;
  isEngineBacked: boolean;
  recordedMatchIds: Set<string>;
  registry?: Pick<CampaignRegistry, 'getById'>;
  progressService?: StoryProgressService;
  secretUnlockService?: Pick<SecretCardUnlockService, 'unlockSecretCard'>;
  onSecretCardReveal?: (cardId: SecretCardId) => void;
  nowFn?: () => string;
}

/**
 * Authoritatively records victory or defeat for a finished engine-backed Story battle
 * exactly once per `matchId`. Synchronously claims `session.matchId` before persistence
 * so duplicate effects, rerenders, or callbacks can never double-increment stats or rewards.
 */
export function processStoryMatchOutcome(
  params: ProcessStoryMatchOutcomeParams
): StoryOutcomeProcessResult {
  const {
    session,
    gameState,
    isEngineBacked,
    recordedMatchIds,
    registry = campaignRegistry,
    progressService = storyProgressService,
    secretUnlockService: secretUnlockSvc = secretCardUnlockService,
    onSecretCardReveal = emitSecretCardReveal,
    nowFn = () => new Date().toISOString(),
  } = params;

  if (!session) {
    return { processed: false, reason: 'NO_ACTIVE_SESSION' };
  }
  if (!isEngineBacked) {
    return { processed: false, reason: 'NOT_ENGINE_BACKED' };
  }
  if (!gameState.isMatchFinished) {
    return { processed: false, reason: 'MATCH_NOT_FINISHED' };
  }
  if (gameState.winner !== 'PLAYER' && gameState.winner !== 'OPPONENT') {
    return { processed: false, reason: 'INVALID_WINNER' };
  }
  if (gameState.matchId !== session.matchId) {
    return { processed: false, reason: 'MATCH_ID_MISMATCH' };
  }
  if (recordedMatchIds.has(session.matchId)) {
    return { processed: false, reason: 'ALREADY_RECORDED' };
  }

  const campaign = registry.getById(session.context.campaignId);
  if (!campaign) {
    return { processed: false, reason: 'CAMPAIGN_NOT_FOUND' };
  }
  const encounterExists = campaign.stages.some(
    (s) =>
      s.id === session.context.stageId &&
      s.encounters.some((e) => e.id === session.context.encounterId)
  );
  if (!encounterExists) {
    return { processed: false, reason: 'CAMPAIGN_NOT_FOUND' };
  }

  // Synchronous claim BEFORE reading/writing persistence prevents duplicate recording
  recordedMatchIds.add(session.matchId);

  const prevProgress = progressService.getCampaignProgress(campaign.id);
  const prevEval = evaluateCampaignProgress(campaign, prevProgress);
  const recordedAt = nowFn();

  if (gameState.winner === 'PLAYER') {
    const isRandom = isRandomProgressionCampaign(prevProgress);
    const eligibleCardIds = isRandom
      ? Array.from(
          new Set([
            ...(prevProgress?.randomProgression?.eligibleCardIds ?? []),
            ...cardBridge.getStaticPlayableCatalogSync().map((c) => c.templateId),
          ])
        )
      : OFFICIAL_SET_1_CARDS.map((c) => c.playableCardId);

    const outcome = computeVictoryOutcome(
      campaign,
      prevProgress,
      session.context.encounterId,
      eligibleCardIds
    );

    const unlockedAfterWin = new Set([
      ...resolveUnlockedStoryCardIds(campaign, prevProgress, eligibleCardIds),
      ...outcome.newlyUnlockedCardIds,
    ]);
    const targetEligibleIds = prevProgress?.randomProgression?.eligibleCardIds ?? eligibleCardIds;
    const allEligibleUnlockedAfterWin =
      isRandom &&
      targetEligibleIds.length > 0 &&
      targetEligibleIds.every((id) => unlockedAfterWin.has(id));

    const saveResult = progressService.recordEncounterVictory({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      encounterId: session.context.encounterId,
      completedStageId: outcome.completedStageId,
      rewardIds: outcome.newlyClaimedRewardIds,
      unlockedCardIds: outcome.newlyUnlockedCardIds,
      claimRandomRewardEncounterId:
        isRandom && !outcome.isReplay ? session.context.encounterId : undefined,
      markCollectionCompleted:
        isRandom && (outcome.completesCampaign || allEligibleUnlockedAfterWin),
      turnCount: gameState.turnNumber,
    });

    const isFirstTimeStageClear = Boolean(
      outcome.completedStageId &&
        !prevEval.completedStageIds.includes(outcome.completedStageId)
    );
    const isFirstTimeCampaignClear = Boolean(
      outcome.completesCampaign && !prevEval.isCampaignCompleted
    );

    if (saveResult.success && isFirstTimeCampaignClear) {
      const secretRes = secretUnlockSvc.unlockSecretCard(SECRET_CARD_ID.JEFF_WINCH);
      if (secretRes.newlyUnlocked) {
        onSecretCardReveal(SECRET_CARD_ID.JEFF_WINCH);
      }
    }

    return {
      processed: true,
      summary: {
        matchId: session.matchId,
        campaignId: campaign.id,
        stageId: session.context.stageId,
        encounterId: session.context.encounterId,
        encounterTitle: session.context.encounterTitle,
        winner: 'PLAYER',
        isVictory: true,
        isReplay: outcome.isReplay,
        isFirstTimeStageClear,
        isFirstTimeCampaignClear,
        completedStageId: outcome.completedStageId,
        unlocksNextStageId: outcome.unlocksNextStageId,
        newlyClaimedRewardIds: saveResult.success
          ? [...saveResult.newlyClaimedRewardIds]
          : [],
        newlyUnlockedCardIds: saveResult.success
          ? [...saveResult.newlyUnlockedCardIds]
          : [],
        saveSucceeded: saveResult.success,
        isPersistent: saveResult.isPersistent,
        saveError: saveResult.error,
        turnCount: gameState.turnNumber,
        recordedAt,
      },
    };
  }

  const defeatSave = progressService.recordEncounterDefeat({
    campaignId: campaign.id,
    contentVersion: campaign.contentVersion,
    encounterId: session.context.encounterId,
  });

  return {
    processed: true,
    summary: {
      matchId: session.matchId,
      campaignId: campaign.id,
      stageId: session.context.stageId,
      encounterId: session.context.encounterId,
      encounterTitle: session.context.encounterTitle,
      winner: 'OPPONENT',
      isVictory: false,
      isReplay: prevEval.completedEncounterIds.includes(session.context.encounterId),
      isFirstTimeStageClear: false,
      isFirstTimeCampaignClear: false,
      newlyClaimedRewardIds: [],
      newlyUnlockedCardIds: [],
      saveSucceeded: defeatSave.success,
      isPersistent: defeatSave.isPersistent,
      saveError: defeatSave.error,
      turnCount: gameState.turnNumber,
      recordedAt,
    },
  };
}
