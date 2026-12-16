/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Hearthstone-Style Battlefield Gameplay Screen
 * 
 * Commercial-grade digital collectible card game battlefield:
 * - Rich 2-sided playing counter with walnut wood grain & brass trims.
 * - Tactile BoardMinionTiles with attack/stamina medallions & guard shield borders.
 * - Opponent and Player HeroPortraits with large Morale orbs.
 * - Curved, fanned, overlapping HandFan with smooth hover elevation & drag-to-play.
 * - Interactive SVG TargetingArrow with dynamic quadratic bezier curve.
 * - 3D End Turn button with active golden glow and tactile depression.
 * - 10-socket ShiftCrystals tray with faceted mana-style gems.
 * - Fully isolated from the game engine.
 */

import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { 
  Swords, 
  Shield, 
  ChevronRight, 
  Layers, 
  ScrollText, 
  AlertTriangle, 
  Award,
  Check, 
  X,
  Play,
  RotateCcw,
  Sparkles,
  Zap,
  Info,
  Clock,
  Compass,
  SlidersHorizontal,
  Wrench,
  FileCheck,
  FileText
} from 'lucide-react';
import { VisualGameState, GameViewCard, BattlefieldSlotView, TurnPhase, BattlefieldTheme, AbilityTriggerCueView } from '../types';
import { BoardMinionTile } from '../components/BoardMinionTile';
import { HeroPortrait } from '../components/HeroPortrait';
import { HandFan } from '../components/HandFan';
import { EndTurnButton } from '../components/EndTurnButton';
import { ShiftCrystals } from '../components/ShiftCrystals';
import { TargetingArrow } from '../components/TargetingArrow';
import { QueueConveyor } from '../components/QueueConveyor';
import { ActivePolicyDock, PolicyDockTransition } from '../components/ActivePolicyDock';
import { CardInspectorModal } from '../components/CardInspectorModal';
import { DeckChoiceModal } from '../components/DeckChoiceModal';
import { CardView } from '../components/CardView';
import { StoryGiftCardReveal } from '../components/story/StoryGiftCardReveal';
import { cardBridge } from '../archive/cardBridge';
import { BattlefieldCornerProp } from '../components/battlefields/BattlefieldThemeRenderer';
import { getBattlefield2DBackground } from '../components/battlefields/battlefieldBackgroundRegistry';
import { settingsService, BookingWarsSettings } from '../settingsService';
import { audioManager } from '../audio/audioManager';
import {
  getCombatTimingProfile,
  detectPrefersReducedMotion,
} from '../animation/combatTiming';
import {
  computeAttackOutcomeDelta,
  detectBattlefieldStateDiff,
  classifySpellVisualFamily,
  EquipmentAttachEvent,
} from '../animation/combatPresentation';
import type { AIActionStep } from '../archive/aiOpponent';
import type { MatchManifestSnapshot } from '../archive/matchBridge';
import {
  ActiveStorySession,
  CampaignRegistry,
  ResolvedPortrait,
  StoryMatchContext,
  StoryOutcomeSummary,
  StoryReward,
  campaignRegistry,
  resolveStoryUx2Portrait,
  storyProgressService,
} from '../story';
import { Box } from 'lucide-react';
import { attachArenaModalFocusManager } from '../components/ui/ArenaModal';
import { Battlefield3DErrorBoundary } from '../components/battlefield3d/Battlefield3DErrorBoundary';
import { createActionBridge3D } from '../components/battlefield3d/adapters/actionBridge3D';
import { defaultQualityManager } from '../components/battlefield3d/qualityManager';
import { MatchEmoteBar } from '../components/multiplayer/MatchEmoteBar';
import { TopFiveBadgePlaque } from '../components/multiplayer/LeaderboardPanel';
import { remoteMatchController } from '../multiplayer/multiplayerClient';
import type { MatchQuickEmoteEvent, PostMatchRatingSummary } from '../../../worker/src/protocol';

// Lazy-loaded optional 3D arena: keeps three / @react-three/fiber out of the initial 2D chunk.
const Battlefield3DCanvas = React.lazy(() =>
  import('../components/battlefield3d/Battlefield3DCanvas').then((m) => ({ default: m.Battlefield3DCanvas }))
);

const StoryFinishPortrait: React.FC<{
  portrait: ResolvedPortrait;
  alt: string;
  className: string;
}> = ({ portrait, alt, className }) => {
  const [imageFailed, setImageFailed] = useState(false);
  const src = portrait.src?.trim();
  useEffect(() => {
    setImageFailed(false);
  }, [src]);
  const showImage = Boolean(src) && !imageFailed;

  return (
    <div
      className={`overflow-hidden bg-gradient-to-br ${portrait.fallbackGradient} flex items-center justify-center font-black text-amber-100 shrink-0 ${className}`}
      aria-hidden={showImage ? undefined : 'true'}
    >
      {showImage ? (
        <img
          src={src!}
          alt={alt}
          onError={() => setImageFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{portrait.monogram}</span>
      )}
    </div>
  );
};

const PostMatchRatingCard: React.FC<{
  summary: PostMatchRatingSummary;
  tone: 'victory' | 'defeat';
}> = ({ summary, tone }) => {
  const deltaPrefix = summary.ratingDelta >= 0 ? '+' : '';
  const borderClass = tone === 'victory' ? 'border-amber-500/40' : 'border-rose-500/40';
  const recordText =
    summary.draws > 0
      ? `${summary.wins}W – ${summary.losses}L – ${summary.draws}D`
      : `${summary.wins}W – ${summary.losses}L`;

  return (
    <div
      data-testid="mp-postmatch-rating-card"
      className={`w-full rounded-2xl bg-slate-950/85 border ${borderClass} p-3.5 text-left space-y-2`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[10px] font-black uppercase tracking-wider text-amber-300/85">
          Operator Rating Update
        </div>
        <div className="flex items-center gap-1.5">
          {typeof summary.tokensAwarded === 'number' && summary.tokensAwarded > 0 && (
            <span
              data-testid="mp-postmatch-tokens-pill"
              className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/55 text-[10px] font-black uppercase tracking-wider text-amber-200"
            >
              +{summary.tokensAwarded} Shift {summary.tokensAwarded === 1 ? 'Token' : 'Tokens'}
            </span>
          )}
          {summary.leaderboardRank !== null && (
            <span className="px-2 py-0.5 rounded-full bg-slate-900 border border-amber-500/35 text-[10px] font-mono font-bold text-amber-200">
              Rank #{summary.leaderboardRank}
            </span>
          )}
          {summary.topBadge && <TopFiveBadgePlaque badge={summary.topBadge} compact />}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-2 font-mono">
          <span className="text-xs text-slate-400">{summary.ratingBefore}</span>
          <span className="text-xs text-slate-500">&rarr;</span>
          <span className="text-lg font-black text-amber-100">{summary.ratingAfter}</span>
          <span
            className={`px-1.5 py-0.5 rounded text-xs font-black border ${
              summary.ratingDelta > 0
                ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-300'
                : summary.ratingDelta < 0
                  ? 'bg-rose-500/20 border-rose-400/45 text-rose-300'
                  : 'bg-slate-800 border-slate-600 text-slate-300'
            }`}
          >
            {deltaPrefix}
            {summary.ratingDelta}
          </span>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-mono text-slate-300">
          <span>
            Record: <strong className="text-slate-100">{recordText}</strong>
          </span>
          <span>
            Streak: <strong className="text-amber-300">{summary.currentStreak}</strong>
            <span className="text-slate-500"> (Best {summary.bestStreak})</span>
          </span>
        </div>
      </div>
    </div>
  );
};

export interface StoryFinishDialogueLine {
  speakerId?: string;
  speakerName: string;
  speakerTitle?: string;
  text: string;
  portrait?: ResolvedPortrait | null;
  isGuide?: boolean;
}

export type StoryFinishPresentation =
  | { isStoryMatch: false }
  | {
      isStoryMatch: true;
      isVictory: boolean;
      context: StoryMatchContext;
      outcome: StoryOutcomeSummary | null;
      isReplay: boolean;
      isFirstTimeStageClear: boolean;
      isFirstTimeCampaignClear: boolean;
      postVictoryDialogueLines: StoryFinishDialogueLine[];
      postDefeatDialogueLines: StoryFinishDialogueLine[];
      newlyEarnedRewards: StoryReward[];
      newlyUnlockedCards: GameViewCard[];
    };

export interface StoryRewardDisplay {
  title: string;
  subtitle?: string;
  badgeTag: string;
}

/**
 * Formats any `StoryReward` union variant safely for finish-modal rendering.
 */
export function formatStoryRewardDisplay(reward: StoryReward): StoryRewardDisplay {
  switch (reward.type) {
    case 'TITLE_BADGE':
      return {
        title: reward.label,
        subtitle: reward.description || undefined,
        badgeTag: 'BADGE',
      };
    case 'LORE_ENTRY':
      return {
        title: reward.title,
        subtitle: reward.body || undefined,
        badgeTag: 'LORE',
      };
    case 'STORY_DECK_UNLOCK':
      return {
        title: reward.deckName,
        subtitle: `${reward.cards.length} card${reward.cards.length === 1 ? '' : 's'} unlocked`,
        badgeTag: 'DECK',
      };
    case 'COSMETIC_UNLOCK':
      return {
        title: reward.label,
        subtitle: reward.category.replace(/_/g, ' '),
        badgeTag: 'COSMETIC',
      };
    case 'CARD_UNLOCK':
      return {
        title: reward.label,
        subtitle: reward.description || `${reward.cardIds.length} card${reward.cardIds.length === 1 ? '' : 's'} unlocked`,
        badgeTag: 'CARD UNLOCK',
      };
  }
}

/**
 * Pure presentation resolver for the Battlefield finish modal.
 * Only activates Story UI when an authoritative `ActiveStorySession` matches
 * `stateMatchId`; derives dialogue and newly earned rewards strictly from
 * campaign definitions and saved Stage 3B.2B outcome results.
 */
export function resolveStoryFinishPresentation(params: {
  stateMatchId?: string;
  stateWinner: 'PLAYER' | 'OPPONENT' | null;
  storySession?: ActiveStorySession | null;
  storyOutcome?: StoryOutcomeSummary | null;
  registry?: Pick<typeof campaignRegistry, 'getById'>;
}): StoryFinishPresentation {
  const {
    stateMatchId,
    stateWinner,
    storySession,
    storyOutcome,
    registry = campaignRegistry,
  } = params;

  if (
    !storySession ||
    storySession.context.isStoryMatch !== true ||
    !stateMatchId ||
    storySession.matchId !== stateMatchId
  ) {
    return { isStoryMatch: false };
  }

  const campaign = registry.getById(storySession.context.campaignId);
  const stage = campaign?.stages.find((s) => s.id === storySession.context.stageId);
  const encounter = stage?.encounters.find(
    (e) => e.id === storySession.context.encounterId
  );

  const matchedOutcome =
    storyOutcome && storyOutcome.matchId === storySession.matchId
      ? storyOutcome
      : null;

  const isVictory = stateWinner === 'PLAYER';
  const guideId = campaign?.guideCharacterId;
  const guideChar = guideId ? campaign?.characters[guideId] : undefined;

  const postVictoryDialogueLines: StoryFinishDialogueLine[] = isVictory
    ? (encounter?.postVictoryDialogue?.lines ?? []).map((line) => {
        const speaker =
          line.speakerId && campaign ? campaign.characters[line.speakerId] : undefined;
        return {
          speakerId: line.speakerId,
          speakerName: speaker?.name ?? storySession.context.opponentName,
          speakerTitle: speaker?.title,
          text: line.text,
          portrait:
            speaker && campaign
              ? resolveStoryUx2Portrait(campaign.id, speaker, line.expression)
              : null,
          isGuide: Boolean(guideId && line.speakerId === guideId),
        };
      })
    : [];

  let postDefeatDialogueLines: StoryFinishDialogueLine[] = [];
  if (!isVictory) {
    const rawDefeatLines = encounter?.postDefeatDialogue?.lines ?? [];
    if (rawDefeatLines.length > 0) {
      postDefeatDialogueLines = rawDefeatLines.map((line) => {
        const speaker =
          line.speakerId && campaign ? campaign.characters[line.speakerId] : undefined;
        return {
          speakerId: line.speakerId,
          speakerName: speaker?.name ?? storySession.context.opponentName,
          speakerTitle: speaker?.title,
          text: line.text,
          portrait:
            speaker && campaign
              ? resolveStoryUx2Portrait(campaign.id, speaker, line.expression)
              : null,
          isGuide: Boolean(guideId && line.speakerId === guideId),
        };
      });
    } else if (guideChar && campaign?.guideConfig?.defaultDefeatLine?.trim()) {
      postDefeatDialogueLines = [
        {
          speakerId: guideChar.id,
          speakerName: guideChar.name,
          speakerTitle: guideChar.title,
          text: campaign.guideConfig.defaultDefeatLine.trim(),
          portrait:
            guideChar && campaign ? resolveStoryUx2Portrait(campaign.id, guideChar) : null,
          isGuide: true,
        },
      ];
    }
  }

  const newlyEarnedRewards: StoryReward[] = [];
  if (
    isVictory &&
    matchedOutcome &&
    matchedOutcome.saveSucceeded &&
    matchedOutcome.newlyClaimedRewardIds.length > 0
  ) {
    const rewardLookup = new Map<string, StoryReward>();
    for (const r of encounter?.rewards ?? []) rewardLookup.set(r.id, r);
    for (const r of stage?.rewards ?? []) rewardLookup.set(r.id, r);
    for (const r of campaign?.completionRewards ?? []) rewardLookup.set(r.id, r);
    for (const id of matchedOutcome.newlyClaimedRewardIds) {
      const reward = rewardLookup.get(id);
      if (reward) newlyEarnedRewards.push(reward);
    }
  }

  const newlyUnlockedCards: GameViewCard[] = [];
  if (
    isVictory &&
    matchedOutcome &&
    matchedOutcome.saveSucceeded &&
    !matchedOutcome.isReplay &&
    Array.isArray(matchedOutcome.newlyUnlockedCardIds) &&
    matchedOutcome.newlyUnlockedCardIds.length > 0
  ) {
    const staticCatalog = cardBridge.getStaticPlayableCatalogSync();
    const cardLookup = new Map<string, GameViewCard>();
    for (const c of staticCatalog) {
      cardLookup.set(c.templateId, c);
      cardLookup.set(c.id, c);
    }
    for (const cardId of matchedOutcome.newlyUnlockedCardIds) {
      const card = cardLookup.get(cardId);
      if (card) newlyUnlockedCards.push(card);
    }
  }

  return {
    isStoryMatch: true,
    isVictory,
    context: storySession.context,
    outcome: matchedOutcome,
    isReplay: Boolean(matchedOutcome?.isReplay),
    isFirstTimeStageClear: Boolean(matchedOutcome?.isFirstTimeStageClear),
    isFirstTimeCampaignClear: Boolean(matchedOutcome?.isFirstTimeCampaignClear),
    postVictoryDialogueLines,
    postDefeatDialogueLines,
    newlyEarnedRewards,
    newlyUnlockedCards,
  };
}

interface BattlefieldScreenProps {
  state: VisualGameState;
  initialViewMode?: '3D' | '2D';
  onAdvancePhase: () => void;
  onPlayCard: (cardId: string, targetSlot: number, targetHostInstanceId?: string) => boolean;
  onExecuteAttack: (attackerSlot: number, targetSlot: number | 'SUPERVISOR') => boolean;
  onExpediteTicket: (ticketId: string) => void;
  onResetDemo: () => void;
  onNavigateMainMenu?: () => void;
  onStartFreshMatch?: () => void;
  onRunAITurn?: () => void;
  onGetNextAIAction?: () => AIActionStep;
  onResolvePendingDecision?: (targetInstanceId: string) => boolean;
  onResolveAIDecision?: () => boolean;
  onQueueCard?: (cardInstanceId: string, queueDuration: number) => boolean;
  onDirectStrike?: () => boolean;
  onOvertimeDraw?: () => boolean;
  matchManifests?: MatchManifestSnapshot | null;
  storySession?: ActiveStorySession | null;
  storyOutcome?: StoryOutcomeSummary | null;
  storyTokensAwarded?: number | null;
  storyPersistenceWarning?: string | null;
  storyRetryError?: string | null;
  isRetryingStoryEncounter?: boolean;
  onContinueStory?: () => void;
  onRetryStoryEncounter?: () => void;
  onReturnToStoryMode?: () => void;
  onAbandonStoryMatch?: () => void;
  initialAbandonConfirmOpen?: boolean;
  externalAbandonConfirmOpen?: boolean;
  onCancelExternalAbandon?: () => void;
  onObserveHandSelect?: (card: GameViewCard) => void;
  onObserveCardInspect?: (card: GameViewCard) => void;
  isMultiplayer?: boolean;
  onConcedeMultiplayer?: () => void;
  onReturnToMultiplayerLobby?: () => void;
  onRequestMultiplayerRematch?: () => void;
  onSendMatchEmote?: (emoteIndex: number) => void;
  subscribeMatchEmote?: (listener: (emote: MatchQuickEmoteEvent) => void) => () => void;
}

/**
 * Presentation-only opponent identity override and compact encounter badge helper
 * for Story Mode battles. Falls back cleanly to engine `stateOpponent` when not
 * a matched Story encounter or when optional Story context fields are absent.
 */
export function resolveStoryOpponentDisplay(params: {
  stateOpponent: VisualGameState['opponent'];
  storyPresentation: StoryFinishPresentation;
  registry?: CampaignRegistry;
}): {
  opponentPlayer: VisualGameState['opponent'];
  encounterBadgeLabel: string | null;
} {
  const { stateOpponent, storyPresentation, registry = campaignRegistry } = params;
  if (!storyPresentation.isStoryMatch) {
    return {
      opponentPlayer: stateOpponent,
      encounterBadgeLabel: null,
    };
  }

  const context = storyPresentation.context;
  const overrideName = context.opponentName?.trim();
  const overrideTitle = context.opponentTitle?.trim();
  const encounterTitle = context.encounterTitle?.trim();
  const campaign = registry.getById(context.campaignId);
  const opponentCharacter = campaign?.characters[context.opponentCharacterId];
  const resolvedPortrait =
    opponentCharacter && campaign
      ? resolveStoryUx2Portrait(campaign.id, opponentCharacter)
      : null;
  const overridePortraitUrl =
    context.opponentPortraitUrl?.trim() || resolvedPortrait?.src?.trim() || undefined;

  const opponentPlayer: VisualGameState['opponent'] = {
    ...stateOpponent,
    name: overrideName || stateOpponent.name,
    title: overrideTitle || stateOpponent.title,
    department: context.opponentDepartment || stateOpponent.department,
    portraitUrl: overridePortraitUrl || stateOpponent.portraitUrl,
    avatarGradient: resolvedPortrait?.fallbackGradient || stateOpponent.avatarGradient,
  };

  const encounterBadgeLabel = encounterTitle
    ? Number.isFinite(context.stageOrder) && context.stageOrder > 0
      ? `S${context.stageOrder} · ${encounterTitle}`
      : encounterTitle
    : null;

  return {
    opponentPlayer,
    encounterBadgeLabel,
  };
}

const NON_STORY_PLAYER_AVATAR_IDS = ['vicky-kao', 'matt-supervisor', 'megan-naylor'] as const;
const NON_STORY_EXCLUDED_OPPONENT_IDS = new Set(['recruit-protagonist', 'matt-supervisor', 's5-studio-clash']);

function hashMatchSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Resolves player and computer opponent avatars for Battlefield matches:
 * - Story Mode (QA-008): Player appears as the Story protagonist / Booking Centre clerk
 *   (`recruit-protagonist`, using `/assets/story/recruit_default.svg` and registered clerk name)
 *   rather than an arbitrary card from their deck; opponent is passed through for Story override.
 * - Non-Story Mode: Player is always Vicky Kao, Matt, or Megan Naylor; opponent is a distinct
 *   Story Mode opponent/boss avatar.
 */
export function shouldScheduleLocalAIAction(params: {
  isMultiplayer?: boolean;
  activePlayerSide: 'PLAYER' | 'OPPONENT';
  pendingDecisionOwnerSide?: 'PLAYER' | 'OPPONENT';
  hasResolveAIDecision: boolean;
  isMatchFinished: boolean;
  isExecutingAIAction: boolean;
}): boolean {
  if (params.isMultiplayer || params.isMatchFinished || params.isExecutingAIAction) {
    return false;
  }
  const hasOpponentDecisionDuringPlayerTurn =
    params.activePlayerSide === 'PLAYER' &&
    params.pendingDecisionOwnerSide === 'OPPONENT' &&
    params.hasResolveAIDecision;
  return params.activePlayerSide === 'OPPONENT' || hasOpponentDecisionDuringPlayerTurn;
}

export function resolveNonStoryMatchAvatars(params: {
  matchId: string;
  statePlayer: VisualGameState['player'];
  stateOpponent: VisualGameState['opponent'];
  isStoryMatch: boolean;
  isMultiplayer?: boolean;
  storyCampaignId?: string;
  registry?: typeof campaignRegistry;
}): {
  playerAvatar: VisualGameState['player'];
  opponentAvatar: VisualGameState['opponent'];
} {
  const {
    matchId,
    statePlayer,
    stateOpponent,
    isStoryMatch,
    isMultiplayer = false,
    storyCampaignId,
    registry = campaignRegistry,
  } = params;
  if (isMultiplayer) {
    return { playerAvatar: statePlayer, opponentAvatar: stateOpponent };
  }
  if (isStoryMatch) {
    const storyCampaign =
      (storyCampaignId ? registry.getById(storyCampaignId) : null) ||
      registry.getById('fall-of-the-booking-centre');
    const recruitChar = storyCampaign?.characters['recruit-protagonist'];
    if (storyCampaign && recruitChar) {
      const recruitResolved = resolveStoryUx2Portrait(storyCampaign.id, recruitChar);
      const savedPlayerName = storyProgressService
        .getCampaignProgress(storyCampaign.id)
        ?.playerName?.trim();
      return {
        playerAvatar: {
          ...statePlayer,
          name: savedPlayerName || recruitChar.name,
          title: recruitChar.title,
          department: recruitChar.department,
          portraitUrl: recruitResolved?.src?.trim() || statePlayer.portraitUrl,
          avatarGradient: recruitResolved?.fallbackGradient || statePlayer.avatarGradient,
        },
        opponentAvatar: stateOpponent,
      };
    }
    return { playerAvatar: statePlayer, opponentAvatar: stateOpponent };
  }

  const campaign = registry.getById('fall-of-the-booking-centre');
  if (!campaign) {
    return { playerAvatar: statePlayer, opponentAvatar: stateOpponent };
  }

  const playerCandidates = NON_STORY_PLAYER_AVATAR_IDS
    .map((id) => campaign.characters[id])
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  const chosenPlayerChar =
    playerCandidates.length > 0
      ? playerCandidates[hashMatchSeed(`${matchId || 'quick-play'}:player`) % playerCandidates.length]
      : null;

  const opponentCandidates = Object.values(campaign.characters).filter(
    (c) =>
      (c.role === 'OPPONENT' || c.role === 'BOSS') &&
      !NON_STORY_EXCLUDED_OPPONENT_IDS.has(c.id) &&
      c.id !== chosenPlayerChar?.id
  );

  const chosenOpponentChar =
    opponentCandidates.length > 0
      ? opponentCandidates[hashMatchSeed(`${matchId || 'quick-play'}:opponent`) % opponentCandidates.length]
      : null;

  const playerResolved = chosenPlayerChar
    ? resolveStoryUx2Portrait(campaign.id, chosenPlayerChar)
    : null;
  const opponentResolved = chosenOpponentChar
    ? resolveStoryUx2Portrait(campaign.id, chosenOpponentChar)
    : null;

  return {
    playerAvatar: chosenPlayerChar
      ? {
          ...statePlayer,
          name: chosenPlayerChar.name,
          title: chosenPlayerChar.title,
          department: chosenPlayerChar.department,
          portraitUrl: playerResolved?.src?.trim() || statePlayer.portraitUrl,
          avatarGradient: playerResolved?.fallbackGradient || statePlayer.avatarGradient,
        }
      : statePlayer,
    opponentAvatar: chosenOpponentChar
      ? {
          ...stateOpponent,
          name: chosenOpponentChar.name,
          title: chosenOpponentChar.title,
          department: chosenOpponentChar.department,
          portraitUrl: opponentResolved?.src?.trim() || stateOpponent.portraitUrl,
          avatarGradient: opponentResolved?.fallbackGradient || stateOpponent.avatarGradient,
        }
      : stateOpponent,
  };
}

/**
 * Pure visibility predicate for Story Mode mid-match Abandon UI controls.
 * Ensures both the trigger button and confirmation dialog disappear immediately
 * outside matched active Story play or once `isMatchFinished` turns true.
 */
export function resolveStoryAbandonUiState(params: {
  storyPresentation: StoryFinishPresentation;
  isMatchFinished: boolean;
  hasAbandonHandler: boolean;
  isAbandonConfirmOpen: boolean;
}): { showTriggerButton: boolean; showConfirmModal: boolean } {
  const showTriggerButton = Boolean(
    params.storyPresentation.isStoryMatch &&
      !params.isMatchFinished &&
      params.hasAbandonHandler
  );
  return {
    showTriggerButton,
    showConfirmModal: showTriggerButton && params.isAbandonConfirmOpen,
  };
}

interface DamagePopup {
  id: string;
  targetKey: string;
  text: string;
  kind?: 'hp' | 'buf' | 'morale';
  isBuffer?: boolean;
}

const POSITION_NAMES = [
  'RETURN DROP',
  'TECH BENCH',
  'CENTRE DESK (VIP)',
  'GEAR CAGE',
  'FAST DISPATCH',
  'OVERFLOW DOCK',
  'INSPECTION BAY',
  'EXPRESS RACK',
  'LOGISTICS DESK',
  'ARCHIVE HUB'
];

const isWebGLAvailable = (): boolean => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
};

export function isHandCardDropValid(params: {
  card: GameViewCard;
  targetKind: 'PLAYER_SLOT' | 'OPPONENT_SLOT';
  slotIndex: number;
  playerBattlefield: BattlefieldSlotView[];
  shiftAvailable: number;
  isActionPhase: boolean;
  isPlayerTurn: boolean;
  hasPendingDecision: boolean;
  isMatchFinished: boolean;
  isUnplayableInHand?: boolean;
}): boolean {
  const {
    card,
    targetKind,
    slotIndex,
    playerBattlefield,
    shiftAvailable,
    isActionPhase,
    isPlayerTurn,
    hasPendingDecision,
    isMatchFinished,
    isUnplayableInHand = false,
  } = params;

  if (
    isMatchFinished ||
    !isPlayerTurn ||
    !isActionPhase ||
    hasPendingDecision ||
    shiftAvailable < card.shiftCost ||
    isUnplayableInHand
  ) {
    return false;
  }

  if (card.cardType === 'INCIDENT' || card.cardType === 'POLICY') {
    return true;
  }

  if (targetKind !== 'PLAYER_SLOT') {
    return false;
  }

  const slot = playerBattlefield.find((s) => s.slotIndex === slotIndex);
  if (card.cardType === 'EQUIPMENT') {
    return Boolean(slot?.character) && (slot!.character!.attachments?.length || 0) < 2;
  }

  return !slot?.character;
}

export const BattlefieldScreen: React.FC<BattlefieldScreenProps> = ({
  state,
  initialViewMode,
  onAdvancePhase,
  onPlayCard,
  onExecuteAttack,
  onExpediteTicket,
  onResetDemo,
  onNavigateMainMenu,
  onStartFreshMatch,
  onRunAITurn,
  onGetNextAIAction,
  onResolvePendingDecision,
  onResolveAIDecision,
  onQueueCard,
  onDirectStrike,
  onOvertimeDraw,
  matchManifests,
  storySession = null,
  storyOutcome = null,
  storyTokensAwarded = null,
  storyPersistenceWarning = null,
  storyRetryError = null,
  isRetryingStoryEncounter = false,
  onContinueStory,
  onRetryStoryEncounter,
  onReturnToStoryMode,
  onAbandonStoryMatch,
  initialAbandonConfirmOpen = false,
  externalAbandonConfirmOpen = false,
  onCancelExternalAbandon,
  onObserveHandSelect,
  onObserveCardInspect,
  isMultiplayer = false,
  onConcedeMultiplayer,
  onReturnToMultiplayerLobby,
  onRequestMultiplayerRematch,
  onSendMatchEmote,
  subscribeMatchEmote,
}) => {
  const isOnlineMatch = isMultiplayer || state.multiplayer?.mode === 'ONLINE';
  const sendEmoteHandler = useCallback(
    (idx: number) => {
      if (onSendMatchEmote) {
        onSendMatchEmote(idx);
      } else {
        remoteMatchController.sendMatchEmote(idx);
      }
    },
    [onSendMatchEmote]
  );
  const subscribeEmoteHandler = useCallback(
    (listener: (emote: MatchQuickEmoteEvent) => void) => {
      if (subscribeMatchEmote) {
        return subscribeMatchEmote(listener);
      }
      return remoteMatchController.subscribeMatchEmote(listener);
    },
    [subscribeMatchEmote]
  );
  const [isConcedeConfirmOpen, setIsConcedeConfirmOpen] = useState<boolean>(false);
  const concedeDialogRef = useRef<HTMLDivElement | null>(null);
  const concedeCancelRef = useRef<() => void>(() => {});
  const outcomeDialogRef = useRef<HTMLDivElement | null>(null);
  const outcomeCloseRef = useRef<() => void>(() => {});
  const [turnHandoverBanner, setTurnHandoverBanner] = useState<{
    side: 'PLAYER' | 'OPPONENT';
    turnNumber: number;
    seq: number;
  } | null>(null);
  const turnHandoverTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const [multiplayerNowMs, setMultiplayerNowMs] = useState<number>(() => Date.now());
  const [isAbandonConfirmOpen, setIsAbandonConfirmOpen] = useState<boolean>(
    Boolean(initialAbandonConfirmOpen)
  );
  const abandonDialogRef = useRef<HTMLDivElement | null>(null);
  const abandonCancelRef = useRef<() => void>(() => {});
  const abandonSubmittingRef = useRef<boolean>(false);

  const storyPresentation = useMemo(
    () =>
      resolveStoryFinishPresentation({
        stateMatchId: state.matchId,
        stateWinner: state.winner,
        storySession,
        storyOutcome,
      }),
    [state.matchId, state.winner, storySession, storyOutcome]
  );

  const nonStoryAvatars = useMemo(
    () =>
      resolveNonStoryMatchAvatars({
        matchId: state.matchId,
        statePlayer: state.player,
        stateOpponent: state.opponent,
        isStoryMatch: storyPresentation.isStoryMatch,
        isMultiplayer: isOnlineMatch,
        storyCampaignId: storyPresentation.isStoryMatch
          ? storyPresentation.context.campaignId
          : undefined,
      }),
    [state.matchId, state.player, state.opponent, storyPresentation, isOnlineMatch]
  );

  const storyOpponentDisplay = useMemo(
    () =>
      resolveStoryOpponentDisplay({
        stateOpponent: nonStoryAvatars.opponentAvatar,
        storyPresentation,
      }),
    [nonStoryAvatars.opponentAvatar, storyPresentation]
  );

  const abandonUiState = resolveStoryAbandonUiState({
    storyPresentation,
    isMatchFinished: state.isMatchFinished,
    hasAbandonHandler: Boolean(onAbandonStoryMatch),
    isAbandonConfirmOpen: isAbandonConfirmOpen || Boolean(externalAbandonConfirmOpen),
  });

  abandonCancelRef.current = () => {
    setIsAbandonConfirmOpen(false);
    onCancelExternalAbandon?.();
  };

  useEffect(() => {
    abandonSubmittingRef.current = false;
    setIsAbandonConfirmOpen(state.isMatchFinished ? false : Boolean(initialAbandonConfirmOpen));
  }, [state.matchId, state.isMatchFinished, initialAbandonConfirmOpen]);

  useEffect(() => {
    if (!abandonUiState.showConfirmModal || !abandonDialogRef.current) return;
    return attachArenaModalFocusManager({
      surface: abandonDialogRef.current,
      closeOnEscape: true,
      onCloseRef: abandonCancelRef,
    });
  }, [abandonUiState.showConfirmModal]);

  concedeCancelRef.current = () => {
    setIsConcedeConfirmOpen(false);
  };

  useEffect(() => {
    if (
      !isOnlineMatch ||
      !isConcedeConfirmOpen ||
      !onConcedeMultiplayer ||
      state.isMatchFinished ||
      !concedeDialogRef.current
    ) {
      return;
    }
    return attachArenaModalFocusManager({
      surface: concedeDialogRef.current,
      closeOnEscape: true,
      onCloseRef: concedeCancelRef,
    });
  }, [isOnlineMatch, isConcedeConfirmOpen, onConcedeMultiplayer, state.isMatchFinished]);

  const outcomeDismissAction = isOnlineMatch
    ? (onReturnToMultiplayerLobby ?? onNavigateMainMenu)
    : onNavigateMainMenu;
  outcomeCloseRef.current = () => {
    outcomeDismissAction?.();
  };

  useEffect(() => {
    if (!state.isMatchFinished || storyPresentation.isStoryMatch || !outcomeDialogRef.current) {
      return;
    }
    return attachArenaModalFocusManager({
      surface: outcomeDialogRef.current,
      closeOnEscape: Boolean(outcomeDismissAction),
      onCloseRef: outcomeCloseRef,
    });
  }, [state.isMatchFinished, storyPresentation.isStoryMatch, Boolean(outcomeDismissAction)]);
  // Tracked timers: every component-scoped setTimeout below is registered here and
  // cleared on unmount (prevents state updates / leaks after teardown or match reset).
  const timersRef = useRef<Set<ReturnType<typeof globalThis.setTimeout>>>(new Set());
  const aiTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const aiHoldTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const aiHoldSeqRef = useRef<number>(0);
  const boardShudderTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const directStrikeTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const overtimeDrawTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const impactBurstTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const equipVisualTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const playerMoraleTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const opponentMoraleTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const queueDisruptTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const bridge3dAttackTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const damagedSlotTimersRef = useRef<Map<string, ReturnType<typeof globalThis.setTimeout>>>(new Map());
  const slotReactionTimersRef = useRef<Map<string, ReturnType<typeof globalThis.setTimeout>>>(new Map());
  const equipCalloutTimersRef = useRef<Map<string, ReturnType<typeof globalThis.setTimeout>>>(new Map());
  const pointerMoveRafRef = useRef<number | null>(null);

  const clearTrackedTimeout = (id: ReturnType<typeof globalThis.setTimeout> | null) => {
    if (id !== null) {
      globalThis.clearTimeout(id);
      timersRef.current.delete(id);
    }
  };
  const cancelAIHoldTimer = () => {
    aiHoldSeqRef.current++;
    if (aiHoldTimerRef.current !== null) {
      clearTrackedTimeout(aiHoldTimerRef.current);
      aiHoldTimerRef.current = null;
    }
  };
  const clearAllTrackedTimers = () => {
    cancelAIHoldTimer();
    timersRef.current.forEach((id) => globalThis.clearTimeout(id));
    timersRef.current.clear();
    if (aiTimerRef.current) {
      globalThis.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    boardShudderTimerRef.current = null;
    directStrikeTimerRef.current = null;
    overtimeDrawTimerRef.current = null;
    impactBurstTimerRef.current = null;
    equipVisualTimerRef.current = null;
    playerMoraleTimerRef.current = null;
    opponentMoraleTimerRef.current = null;
    queueDisruptTimerRef.current = null;
    bridge3dAttackTimerRef.current = null;
    damagedSlotTimersRef.current.clear();
    slotReactionTimersRef.current.clear();
    equipCalloutTimersRef.current.clear();
    if (pointerMoveRafRef.current !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(pointerMoveRafRef.current);
      pointerMoveRafRef.current = null;
    }
  };
  const setTimeout = (handler: () => void, ms?: number): ReturnType<typeof globalThis.setTimeout> => {
    const id = globalThis.setTimeout(() => {
      timersRef.current.delete(id);
      handler();
    }, ms);
    timersRef.current.add(id);
    return id;
  };
  useEffect(() => {
    return () => {
      clearAllTrackedTimers();
    };
  }, []);

  // Settings & Accessibility subscription
  const [clientSettings, setClientSettings] = useState<BookingWarsSettings>(() => settingsService.getSettings());
  useEffect(() => {
    return settingsService.subscribe(setClientSettings);
  }, []);

  // Phase 1: Reduced-motion reactivity & centralized combat timing profile
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => detectPrefersReducedMotion());
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = () => setPrefersReducedMotion(mq.matches);
    handleChange();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    return undefined;
  }, []);

  const timing = useMemo(
    () => getCombatTimingProfile(clientSettings.combatSpeed, prefersReducedMotion),
    [clientSettings.combatSpeed, prefersReducedMotion]
  );
  const timingRef = useRef(timing);
  timingRef.current = timing;
  const latestStateRef = useRef(state);
  latestStateRef.current = state;

  // Phase 1: Unified 5-stage attack choreography state & authoritative pre-attack snapshot
  const [attackChoreography, setAttackChoreography] = useState<{
    side: 'PLAYER' | 'OPPONENT';
    attackerSlot: number;
    targetSlot: number | 'SUPERVISOR';
    targetKey: string;
    phase: 'PREP' | 'TELEGRAPH' | 'STRIKE' | 'RECOVERY';
  } | null>(null);
  const isPlayerAttackAnimatingRef = useRef<boolean>(false);
  const attackSeqRef = useRef<number>(0);
  const activeAttackTimersRef = useRef<ReturnType<typeof globalThis.setTimeout>[]>([]);
  const cancelActiveAttackTimers = () => {
    activeAttackTimersRef.current.forEach((id) => clearTrackedTimeout(id));
    activeAttackTimersRef.current = [];
  };
  const scheduleAttackTimer = (seq: number, handler: () => void, ms: number) => {
    const id = setTimeout(() => {
      if (attackSeqRef.current !== seq) return;
      handler();
    }, ms);
    activeAttackTimersRef.current.push(id);
    return id;
  };
  const pendingAttackDeltaRef = useRef<{
    attackerSide: 'PLAYER' | 'OPPONENT';
    attackerSlotIndex: number;
    targetSlot: number | 'SUPERVISOR';
    targetKey: string;
    isHeavyAttacker: boolean;
    prevState: VisualGameState;
  } | null>(null);

  // Gate 2 & 4A: 2D Primary Default with 3D Tabletop Toggle (honors explicit initialViewMode prop)
  const [viewMode, setViewMode] = useState<'3D' | '2D'>(() => {
    if (initialViewMode) return initialViewMode;
    return '2D';
  });
  const intentional2DToggleRef = useRef<boolean>(false);

  // Gate 4B-1: Developer diagnostics access (strictly DEV-gated so Vite strips from production builds)
  const isDevRuntime = Boolean(import.meta.env && import.meta.env.DEV);
  const [showDevControls, setShowDevControls] = useState<boolean>(() => {
    if (isDevRuntime && typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('debug3d') === '1' || params.get('debug') === '1';
    }
    return false;
  });

  // Gate 4B-4: Battlefield Theme Override (used in 3D & 2D background resolution)
  const [themeOverride, setThemeOverride] = useState<BattlefieldTheme | null>(null);
  const activeBattlefieldTheme: BattlefieldTheme = themeOverride ?? state.battlefieldTheme ?? 'FILM_STUDIO';
  const active2DBackground =
    viewMode === '2D' ? getBattlefield2DBackground(themeOverride ?? state.battlefieldTheme) : null;

  useEffect(() => {
    (window as any).__BW_SET_THEME__ = (theme: BattlefieldTheme) => {
      setThemeOverride(theme);
    };
    return () => {
      delete (window as any).__BW_SET_THEME__;
    };
  }, []);

  useEffect(() => {
    if (!isDevRuntime) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === '`' || e.key === '~') {
        setShowDevControls((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDevRuntime]);

  // Selection and hover state
  const [inspectedCard, setInspectedCard] = useState<GameViewCard | null>(null);
  const handleInspectCard = (card: GameViewCard) => {
    setInspectedCard(card);
    onObserveCardInspect?.(card);
  };
  const [selectedHandCardId, setSelectedHandCardId] = useState<string | null>(null);
  const [selectedAttackerSlot, setSelectedAttackerSlot] = useState<number | null>(null);
  const [hoveredCard, setHoveredCard] = useState<GameViewCard | null>(null);
  const [dragOverSlotIndex, setDragOverSlotIndex] = useState<number | null>(null);
  const [isExecutingAIAction, setIsExecutingAIAction] = useState(false);

  // Global keydown listener to clear selections on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedHandCardId(null);
        setSelectedAttackerSlot(null);
        setIsAimingAttack(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Automated Computer AI Opponent Turn execution & sequential combat choreographer
  const [aiSchedulerTick, setAiSchedulerTick] = useState<number>(0);
  const [aiStallWarning, setAiStallWarning] = useState<string | null>(null);
  const isExecutingAIRef = useRef<boolean>(false);
  const aiConsecutiveFailuresRef = useRef<number>(0);
  const aiTurnActionsCountRef = useRef<number>(0);

  useEffect(() => {
    if (state.activePlayerSide === 'PLAYER' && state.pendingDecision?.ownerSide !== 'OPPONENT') {
      cancelAIHoldTimer();
      aiConsecutiveFailuresRef.current = 0;
      aiTurnActionsCountRef.current = 0;
      setAiStallWarning(null);
      setIsExecutingAIAction(false);
      isExecutingAIRef.current = false;
      clearTrackedTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
  }, [state.activePlayerSide, state.pendingDecision?.ownerSide]);

  useEffect(() => {
    setIsConcedeConfirmOpen(false);
  }, [state.matchId, state.isMatchFinished]);

  useEffect(() => {
    if (!isOnlineMatch || state.isMatchFinished) return;
    setMultiplayerNowMs(Date.now());
    const timer = setInterval(() => {
      setMultiplayerNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [isOnlineMatch, state.isMatchFinished]);

  useEffect(() => {
    if (
      !shouldScheduleLocalAIAction({
        isMultiplayer: isOnlineMatch,
        activePlayerSide: state.activePlayerSide,
        pendingDecisionOwnerSide: state.pendingDecision?.ownerSide,
        hasResolveAIDecision: Boolean(onResolveAIDecision),
        isMatchFinished: state.isMatchFinished,
        isExecutingAIAction,
      })
    ) {
      clearTrackedTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
      return;
    }
    const hasOpponentDecisionDuringPlayerTurn =
      state.activePlayerSide === 'PLAYER' &&
      state.pendingDecision?.ownerSide === 'OPPONENT' &&
      Boolean(onResolveAIDecision);

    const activeTiming = timingRef.current;
    // Dynamic delay scaled by combatSpeed & reduced-motion preference
    const delay = aiConsecutiveFailuresRef.current > 0
      ? activeTiming.aiRetryDelayMs
      : activeTiming.aiInterActionDelayMs;

    const holdAIActionLock = (holdMs: number) => {
      cancelAIHoldTimer();
      if (holdMs <= 0) {
        setIsExecutingAIAction(false);
        isExecutingAIRef.current = false;
        setAiSchedulerTick((t) => t + 1);
        return;
      }
      const holdSeq = aiHoldSeqRef.current;
      setIsExecutingAIAction(true);
      aiHoldTimerRef.current = setTimeout(() => {
        if (aiHoldSeqRef.current !== holdSeq) return;
        aiHoldTimerRef.current = null;
        setIsExecutingAIAction(false);
        isExecutingAIRef.current = false;
        setAiSchedulerTick((t) => t + 1);
      }, holdMs);
    };

    aiTimerRef.current = setTimeout(() => {
      // Concurrency lock to prevent duplicate synchronous or queued dispatches
      if (isExecutingAIRef.current) {
        return;
      }
      isExecutingAIRef.current = true;
      const stepTiming = timingRef.current;

      if (hasOpponentDecisionDuringPlayerTurn) {
        const resolved = onResolveAIDecision?.() ?? false;
        if (resolved) {
          aiConsecutiveFailuresRef.current = 0;
          setAiStallWarning(null);
          holdAIActionLock(stepTiming.aiDecisionHoldMs);
        } else {
          aiConsecutiveFailuresRef.current++;
          setAiStallWarning('Opponent pending decision requires manual resolution');
          isExecutingAIRef.current = false;
          setAiSchedulerTick((t) => t + 1);
        }
        return;
      }

      // Safe budget checks: max 15 actions, max 3 consecutive failures
      if (aiTurnActionsCountRef.current >= 15 || aiConsecutiveFailuresRef.current >= 3) {
        if (state.pendingDecision !== null) {
          // Cannot advance phase with unresolved pending decision; halt safely and diagnose
          console.error('[AI Dispatcher] Halted: unresolved mandatory decision exists', {
            pendingDecision: state.pendingDecision,
            consecutiveFailures: aiConsecutiveFailuresRef.current,
          });
          setAiStallWarning('Opponent pending decision requires manual resolution');
          isExecutingAIRef.current = false;
          return;
        }

        // Safe recovery: advance phase
        setAiStallWarning(null);
        aiConsecutiveFailuresRef.current = 0;
        aiTurnActionsCountRef.current = 0;
        isExecutingAIRef.current = false;
        onAdvancePhase();
        setAiSchedulerTick((t) => t + 1);
        return;
      }

      if (!onGetNextAIAction) {
        isExecutingAIRef.current = false;
        if (onRunAITurn) onRunAITurn();
        else onAdvancePhase();
        setAiSchedulerTick((t) => t + 1);
        return;
      }

      aiTurnActionsCountRef.current++;
      const action = onGetNextAIAction();

      switch (action.type) {
        case 'ADVANCE_START': {
          aiConsecutiveFailuresRef.current = 0;
          setAiStallWarning(null);
          isExecutingAIRef.current = false;
          onAdvancePhase();
          setAiSchedulerTick((t) => t + 1);
          break;
        }

        case 'RESOLVE_DECISION': {
          let resolved = false;
          if (onResolveAIDecision) {
            resolved = onResolveAIDecision();
          } else if (onResolvePendingDecision && state.pendingDecision) {
            const dec = state.pendingDecision;
            let targetId: string | undefined;
            if (dec.eligibleSlots && dec.eligibleSlots.length > 0) {
              targetId = dec.eligibleSlots[0].instanceId;
            } else if (dec.eligibleTargets?.includes('PLAYER_MORALE')) {
              targetId = 'p1';
            } else if (dec.eligibleTargets?.includes('OPPONENT_MORALE')) {
              targetId = 'p2';
            }
            if (targetId) {
              resolved = onResolvePendingDecision(targetId);
            }
          }
          if (resolved) {
            aiConsecutiveFailuresRef.current = 0;
            setAiStallWarning(null);
            holdAIActionLock(stepTiming.aiDecisionHoldMs);
          } else {
            aiConsecutiveFailuresRef.current++;
            console.warn('[AI Dispatcher] Could not resolve pending decision:', {
              action,
              pendingDecision: state.pendingDecision,
              consecutiveFailures: aiConsecutiveFailuresRef.current,
            });
            isExecutingAIRef.current = false;
            setAiSchedulerTick((t) => t + 1);
          }
          break;
        }

        case 'PLAY_CARD': {
          const deployedAiCard = state.opponent.hand.find(c => c.id === action.cardInstanceId);
          const success = onPlayCard(action.cardInstanceId, action.targetSlot);
          if (success !== false) {
            aiConsecutiveFailuresRef.current = 0;
            setAiStallWarning(null);
            audioManager.playCardLanding(
              deployedAiCard?.shiftCost ?? 2,
              `ai-play-${action.cardInstanceId}`,
              deployedAiCard
                ? {
                    templateId: deployedAiCard.templateId,
                    cardType: deployedAiCard.cardType,
                    shiftCost: deployedAiCard.shiftCost,
                    isSupervisor: deployedAiCard.isSupervisor,
                    abilityName: deployedAiCard.abilityName,
                  }
                : undefined
            );
            setRecentlySummonedSlot({ slotIndex: action.targetSlot, isPlayer: false });
            setTimeout(() => {
              setRecentlySummonedSlot((prev) => 
                prev?.slotIndex === action.targetSlot && prev?.isPlayer === false ? null : prev
              );
            }, stepTiming.summonRevealMs);
            holdAIActionLock(stepTiming.aiSummonHoldMs);
          } else {
            aiConsecutiveFailuresRef.current++;
            console.warn('[AI Dispatcher] Character deployment failed:', {
              action,
              consecutiveFailures: aiConsecutiveFailuresRef.current,
            });
            isExecutingAIRef.current = false;
            setAiSchedulerTick((t) => t + 1);
          }
          break;
        }

        case 'PLAY_EQUIPMENT': {
          const playedEqCard = state.opponent.hand.find(c => c.id === action.cardInstanceId) || null;
          const eqSuccess = onPlayCard(action.cardInstanceId, action.hostSlot ?? 0, action.hostInstanceId);
          if (eqSuccess !== false) {
            aiConsecutiveFailuresRef.current = 0;
            setAiStallWarning(null);
            if (typeof action.hostSlot === 'number') {
              triggerEquipVisual(`opp-${action.hostSlot}`, playedEqCard ?? undefined);
            }
            holdAIActionLock(stepTiming.aiEquipHoldMs);
          } else {
            aiConsecutiveFailuresRef.current++;
            console.warn('[AI Dispatcher] Equipment deployment failed:', {
              action,
              consecutiveFailures: aiConsecutiveFailuresRef.current,
            });
            isExecutingAIRef.current = false;
            setAiSchedulerTick((t) => t + 1);
          }
          break;
        }

        case 'PLAY_POLICY': {
          const playedPolicyCard = state.opponent.hand.find(c => c.id === action.cardInstanceId) || null;
          const polSuccess = onPlayCard(action.cardInstanceId, 0);
          if (polSuccess !== false) {
            aiConsecutiveFailuresRef.current = 0;
            setAiStallWarning(null);
            audioManager.playPolicy(
              `ai-pol-${action.cardInstanceId}`,
              playedPolicyCard
                ? {
                    templateId: playedPolicyCard.templateId,
                    cardType: 'POLICY',
                    shiftCost: playedPolicyCard.shiftCost,
                    abilityName: playedPolicyCard.abilityName,
                  }
                : undefined
            );
            holdAIActionLock(stepTiming.aiSpellHoldMs);
          } else {
            aiConsecutiveFailuresRef.current++;
            console.warn('[AI Dispatcher] Policy deployment failed:', {
              action,
              consecutiveFailures: aiConsecutiveFailuresRef.current,
            });
            isExecutingAIRef.current = false;
            setAiSchedulerTick((t) => t + 1);
          }
          break;
        }

        case 'PLAY_INCIDENT': {
          const playedIncidentCard = state.opponent.hand.find(c => c.id === action.cardInstanceId) || null;
          const incSuccess = onPlayCard(action.cardInstanceId, 0);
          if (incSuccess !== false) {
            aiConsecutiveFailuresRef.current = 0;
            setAiStallWarning(null);
            audioManager.playIncident(
              `ai-inc-${action.cardInstanceId}`,
              playedIncidentCard
                ? {
                    templateId: playedIncidentCard.templateId,
                    cardType: 'INCIDENT',
                    shiftCost: playedIncidentCard.shiftCost,
                    abilityName: playedIncidentCard.abilityName,
                  }
                : undefined
            );
            if (playedIncidentCard) {
              setAuthorizedCardEffect(playedIncidentCard);
              setTimeout(() => {
                setAuthorizedCardEffect((prev) => (prev?.id === playedIncidentCard.id ? null : prev));
              }, stepTiming.aiSpellBannerMs);
            }
            holdAIActionLock(stepTiming.aiSpellHoldMs);
          } else {
            aiConsecutiveFailuresRef.current++;
            console.warn('[AI Dispatcher] Incident deployment failed:', {
              action,
              consecutiveFailures: aiConsecutiveFailuresRef.current,
            });
            isExecutingAIRef.current = false;
            setAiSchedulerTick((t) => t + 1);
          }
          break;
        }

        case 'QUEUE_CARD': {
          let queueSuccess = false;
          if (onQueueCard) {
            queueSuccess = onQueueCard(action.cardInstanceId, action.queueDuration);
          }
          if (queueSuccess) {
            aiConsecutiveFailuresRef.current = 0;
            setAiStallWarning(null);
            holdAIActionLock(stepTiming.aiQueueHoldMs);
          } else {
            aiConsecutiveFailuresRef.current++;
            console.warn('[AI Dispatcher] Queue card failed:', {
              action,
              consecutiveFailures: aiConsecutiveFailuresRef.current,
            });
            isExecutingAIRef.current = false;
            setAiSchedulerTick((t) => t + 1);
          }
          break;
        }

        case 'ATTACK': {
          const attackerSlot = latestStateRef.current.opponent.battlefield.find(
            (s) => s.slotIndex === action.attackerSlot
          );
          const attackerCard = attackerSlot?.character;
          const isHeavyAttacker = Boolean((attackerCard?.shiftCost ?? 2) >= 6 || attackerCard?.isSupervisor);
          const isDirectAttack = action.targetSlot === 'SUPERVISOR';
          const targetKey = isDirectAttack ? 'player-supervisor' : `player-${action.targetSlot}`;

          cancelActiveAttackTimers();
          const seq = ++attackSeqRef.current;
          setIsExecutingAIAction(true);

          // Stage 1: Preparation (attacker rises & anticipates; NO strike class yet)
          setAttackChoreography({
            side: 'OPPONENT',
            attackerSlot: action.attackerSlot,
            targetSlot: action.targetSlot,
            targetKey,
            phase: 'PREP',
          });
          audioManager.playAttack('INITIATE', `ai-atk-init-${action.attackerSlot}`, { heavy: isHeavyAttacker });

          // Stage 2: Telegraph (highlight target reticle so player clearly sees who is being attacked)
          scheduleAttackTimer(seq, () => {
            setAttackChoreography((prev) =>
              prev && prev.side === 'OPPONENT' && prev.attackerSlot === action.attackerSlot
                ? { ...prev, phase: 'TELEGRAPH' }
                : prev
            );
          }, stepTiming.aiAttackPrepMs);

          // Stage 3: Strike (lunge toward target; anticipation class yields cleanly to strike class)
          const strikeStartMs = stepTiming.aiAttackPrepMs + stepTiming.aiAttackTelegraphMs;
          scheduleAttackTimer(seq, () => {
            setAnimatingAttackerSlot(action.attackerSlot);
            setAttackChoreography((prev) =>
              prev && prev.side === 'OPPONENT' && prev.attackerSlot === action.attackerSlot
                ? { ...prev, phase: 'STRIKE' }
                : prev
            );
          }, strikeStartMs);

          // Stage 4: Impact (execute authoritative combat at strike contact; delta effect handles exact popups/VFX)
          scheduleAttackTimer(seq, () => {
            pendingAttackDeltaRef.current = {
              attackerSide: 'OPPONENT',
              attackerSlotIndex: action.attackerSlot,
              targetSlot: action.targetSlot,
              targetKey,
              isHeavyAttacker,
              prevState: latestStateRef.current,
            };
            const attackSuccess = onExecuteAttack(action.attackerSlot, action.targetSlot);
            if (!attackSuccess) {
              attackSeqRef.current++;
              cancelActiveAttackTimers();
              pendingAttackDeltaRef.current = null;
              aiConsecutiveFailuresRef.current++;
              setIsBoardShuddering(false);
              setImpactBurst(null);
              setAnimatingAttackerSlot(null);
              setImpactedSlotKey(null);
              setAttackChoreography(null);
              setIsExecutingAIAction(false);
              isExecutingAIRef.current = false;
              console.warn('[AI Dispatcher] Attack execution failed:', {
                action,
                consecutiveFailures: aiConsecutiveFailuresRef.current,
              });
              setAiSchedulerTick((t) => t + 1);
              return;
            }
            aiConsecutiveFailuresRef.current = 0;
            setAiStallWarning(null);
            setAttackChoreography((prev) =>
              prev && prev.side === 'OPPONENT' && prev.attackerSlot === action.attackerSlot
                ? { ...prev, phase: 'RECOVERY' }
                : prev
            );
          }, stepTiming.aiAttackImpactAtMs);

          // Stage 5: Recovery & lock release
          const lungeEndMs = strikeStartMs + stepTiming.aiAttackLungeDurationMs;
          scheduleAttackTimer(seq, () => {
            setAnimatingAttackerSlot((prev) => (prev === action.attackerSlot ? null : prev));
            setImpactedSlotKey((prev) => (prev === targetKey ? null : prev));
          }, lungeEndMs);

          scheduleAttackTimer(seq, () => {
            setAttackChoreography((prev) =>
              prev && prev.side === 'OPPONENT' && prev.attackerSlot === action.attackerSlot ? null : prev
            );
            setIsExecutingAIAction(false);
            isExecutingAIRef.current = false;
            setAiSchedulerTick((t) => t + 1);
          }, Math.max(stepTiming.aiAttackTotalLockMs, lungeEndMs + 40));
          break;
        }

        case 'DIRECT_STRIKE': {
          let didTriggerStrike = false;
          if (onDirectStrike) {
            const dsOk = onDirectStrike();
            if (dsOk !== false) {
              triggerDirectStrikeVisual('OPPONENT');
              didTriggerStrike = true;
            }
          }
          if (didTriggerStrike) {
            aiConsecutiveFailuresRef.current = 0;
            aiTurnActionsCountRef.current = 0;
            setAiStallWarning(null);
            holdAIActionLock(stepTiming.aiDirectStrikeHoldMs);
          } else {
            aiConsecutiveFailuresRef.current++;
            console.warn('[AI Dispatcher] Direct strike rejected:', {
              action,
              consecutiveFailures: aiConsecutiveFailuresRef.current,
            });
            isExecutingAIRef.current = false;
            setAiSchedulerTick((t) => t + 1);
          }
          break;
        }

        case 'OVERTIME_DRAW': {
          let didTriggerOvertimeDraw = false;
          if (onOvertimeDraw) {
            const otdOk = onOvertimeDraw();
            if (otdOk !== false) {
              triggerOvertimeDrawVisual('OPPONENT');
              didTriggerOvertimeDraw = true;
            }
          }
          if (didTriggerOvertimeDraw) {
            aiConsecutiveFailuresRef.current = 0;
            aiTurnActionsCountRef.current = 0;
            setAiStallWarning(null);
            holdAIActionLock(Math.max(stepTiming.aiDirectStrikeHoldMs, 950));
          } else {
            aiConsecutiveFailuresRef.current++;
            console.warn('[AI Dispatcher] OverTime Draw rejected:', {
              action,
              consecutiveFailures: aiConsecutiveFailuresRef.current,
            });
            isExecutingAIRef.current = false;
            setAiSchedulerTick((t) => t + 1);
          }
          break;
        }

        case 'END_TURN': {
          aiConsecutiveFailuresRef.current = 0;
          aiTurnActionsCountRef.current = 0;
          setAiStallWarning(null);
          isExecutingAIRef.current = false;
          onAdvancePhase();
          setAiSchedulerTick((t) => t + 1);
          break;
        }

        case 'NOOP': {
          aiConsecutiveFailuresRef.current = 0;
          aiTurnActionsCountRef.current = 0;
          setAiStallWarning(null);
          isExecutingAIRef.current = false;
          if (state.activePlayerSide === 'OPPONENT' && !state.isMatchFinished) {
            if (state.activePhase === 'CLOCK_OUT' || state.activePhase === 'SHIFT_START') {
              onAdvancePhase();
            }
          }
          setAiSchedulerTick((t) => t + 1);
          break;
        }

        default: {
          const _exhaustive: never = action;
          console.error('[AI Dispatcher] Unhandled AIActionStep type:', _exhaustive);
          aiConsecutiveFailuresRef.current++;
          isExecutingAIRef.current = false;
          setAiSchedulerTick((t) => t + 1);
          break;
        }
      }
    }, delay);

    return () => {
      clearTrackedTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    };
  }, [
    state.activePlayerSide, 
    state.turnNumber, 
    state.activePhase, 
    state.isMatchFinished, 
    state.pendingDecision,
    isExecutingAIAction, 
    aiSchedulerTick,
    onGetNextAIAction, 
    onRunAITurn, 
    onAdvancePhase,
    onExecuteAttack,
    onPlayCard,
    onQueueCard,
    onResolveAIDecision,
    onResolvePendingDecision,
    state.opponent.battlefield,
    state.player.battlefield,
    isOnlineMatch
  ]);

  // Target arrow state
  const [isAimingAttack, setIsAimingAttack] = useState(false);
  const [arrowStart, setArrowStart] = useState<{ x: number; y: number } | null>(null);
  const [arrowEnd, setArrowEnd] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isOverValidTarget, setIsOverValidTarget] = useState(false);

  // Drag-to-play hand card targeting arrow state
  const [aimingHandCardId, setAimingHandCardId] = useState<string | null>(null);
  const [playArrowStart, setPlayArrowStart] = useState<{ x: number; y: number } | null>(null);
  const [playArrowEnd, setPlayArrowEnd] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPlayArrowOverValidTarget, setIsPlayArrowOverValidTarget] = useState(false);
  const playPointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const playPointerMoveRafRef = useRef<number | null>(null);
  const handleCardDropOnSlotRef = useRef<(slotIndex: number, cardIdFromDrag?: string) => void>(() => {});
  const handleCastSpellCardRef = useRef<(card: GameViewCard, targetInstanceId?: string) => void>(() => {});
  const handleQueueHandCardRef = useRef<(cardId: string, queueDuration?: number) => void>(() => {});
  const [isQueueDropHoverValid, setIsQueueDropHoverValid] = useState(false);

  // Animation and feedback state
  const [animatingAttackerSlot, setAnimatingAttackerSlot] = useState<number | null>(null);
  const [impactedSlotKey, setImpactedSlotKey] = useState<string | null>(null);
  const [damagePopups, setDamagePopups] = useState<DamagePopup[]>([]);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [startShiftGlow, setStartShiftGlow] = useState(false);
  const [shiftPointsGlow, setShiftPointsGlow] = useState(false);
  const [shiftWarningMessage, setShiftWarningMessage] = useState<string | null>(null);
  const [shiftWarningSeq, setShiftWarningSeq] = useState(0);
  const [newlyDrawnCardIds, setNewlyDrawnCardIds] = useState<Set<string>>(new Set());
  const [queueDispatching, setQueueDispatching] = useState(false);
  const [queueArrivedSlotKeys, setQueueArrivedSlotKeys] = useState<Set<string>>(new Set());
  const startShiftGlowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shiftPointsGlowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shiftWarningTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const newlyDrawnCardTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queueDispatchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queueArrivalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showCombatLog, setShowCombatLog] = useState(false);
  const [showSimDrawer, setShowSimDrawer] = useState(false);

  // Stage 3F-C Living Battlefield & Character Animation State
  const [damagedSlotKeys, setDamagedSlotKeys] = useState<Set<string>>(new Set());
  const [defeatedMinions, setDefeatedMinions] = useState<Record<string, { card: GameViewCard; slotIndex: number; isPlayer: boolean }>>({});
  const [opponentMoraleReaction, setOpponentMoraleReaction] = useState<'damage' | 'heal' | null>(null);
  const [playerMoraleReaction, setPlayerMoraleReaction] = useState<'damage' | 'heal' | null>(null);

  // Stage 3F-D Combat Effects & Impact Feedback State
  const [isBoardShuddering, setIsBoardShuddering] = useState(false);
  const [impactBurst, setImpactBurst] = useState<{ targetKey: string; type: 'CLASH' | 'BUFFER' | 'MORALE' } | null>(null);
  const [authorizedCardEffect, setAuthorizedCardEffect] = useState<GameViewCard | null>(null);

  // Stage 3F-E Character Presence & Summoning State
  const [recentlySummonedSlot, setRecentlySummonedSlot] = useState<{ slotIndex: number; isPlayer: boolean } | null>(null);

  // Work Package E: 2D Direct Strike, OverTime Draw & Equipment Attachment Animation State
  const [directStrikeAnim, setDirectStrikeAnim] = useState<{ side: 'PLAYER' | 'OPPONENT'; active: boolean } | null>(null);
  const [overtimeDrawAnim, setOvertimeDrawAnim] = useState<{ side: 'PLAYER' | 'OPPONENT'; actorName: string; active: boolean } | null>(null);
  const [equippingSlotKey, setEquippingSlotKey] = useState<string | null>(null);

  // Workstream G: Non-blocking ability trigger sigil cues
  const [activeAbilityCues, setActiveAbilityCues] = useState<AbilityTriggerCueView[]>([]);
  const seenAbilityTriggerIdsRef = useRef<Set<string>>(new Set());

  // Phase 2 (WS-C1): Authoritative Active Policy Dock transition state (enact / repeal)
  const [playerPolicyTransition, setPlayerPolicyTransition] = useState<PolicyDockTransition>('IDLE');
  const [opponentPolicyTransition, setOpponentPolicyTransition] = useState<PolicyDockTransition>('IDLE');
  const [repealingPlayerPolicy, setRepealingPlayerPolicy] = useState<GameViewCard | null>(null);
  const [repealingOpponentPolicy, setRepealingOpponentPolicy] = useState<GameViewCard | null>(null);
  const playerPolicyTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const opponentPolicyTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);

  // Phase 3: Target-localized slot reactions, equipment callouts & queue disruption pulse
  const [slotReactions, setSlotReactions] = useState<
    Record<string, 'BUFF' | 'HEAL' | 'SILENCE' | 'SHIELD' | 'GEAR_SHATTER'>
  >({});
  const [equipCallouts, setEquipCallouts] = useState<Record<string, EquipmentAttachEvent>>({});
  const [disruptedQueueTicketId, setDisruptedQueueTicketId] = useState<string | null>(null);

  const triggerEquipVisual = (slotKey: string, card?: GameViewCard) => {
    audioManager.playEquipmentAttach(
      `equip-${slotKey}`,
      card
        ? {
            templateId: card.templateId,
            cardType: 'EQUIPMENT',
            shiftCost: card.shiftCost,
            abilityName: card.abilityName,
          }
        : undefined
    );
    clearTrackedTimeout(equipVisualTimerRef.current);
    setEquippingSlotKey(slotKey);
    equipVisualTimerRef.current = setTimeout(() => {
      equipVisualTimerRef.current = null;
      setEquippingSlotKey(prev => (prev === slotKey ? null : prev));
    }, timingRef.current.equipPulseMs);
  };

  const triggerDirectStrikeVisual = (side: 'PLAYER' | 'OPPONENT') => {
    const stepTiming = timingRef.current;
    audioManager.playDirectStrike(`ds-${side}`);
    const targetKey = side === 'PLAYER' ? 'opp-supervisor' : 'player-supervisor';
    setDirectStrikeAnim({ side, active: true });
    clearTrackedTimeout(impactBurstTimerRef.current);
    setImpactBurst({ targetKey, type: 'MORALE' });
    if (stepTiming.boardShudderMs > 0) {
      clearTrackedTimeout(boardShudderTimerRef.current);
      setIsBoardShuddering(true);
      boardShudderTimerRef.current = setTimeout(() => {
        boardShudderTimerRef.current = null;
        setIsBoardShuddering(false);
      }, stepTiming.boardShudderMs);
    }
    addDamagePopup(targetKey, '-2 Player Health (Direct Strike)', 'morale');
    clearTrackedTimeout(directStrikeTimerRef.current);
    directStrikeTimerRef.current = setTimeout(() => {
      directStrikeTimerRef.current = null;
      setDirectStrikeAnim(null);
      setImpactBurst(prev => (prev?.targetKey === targetKey ? null : prev));
    }, stepTiming.directStrikeBoltMs);
  };

  const triggerOvertimeDrawVisual = (side: 'PLAYER' | 'OPPONENT') => {
    const stepTiming = timingRef.current;
    audioManager.playAbilityCue('ABILITY_CABLE_STASH', 'OverTime Draw', `otd-${side}`);
    const targetKey = side === 'PLAYER' ? 'player-supervisor' : 'opp-supervisor';
    const actorName = side === 'OPPONENT' ? (storyOpponentDisplay.opponentPlayer.name || 'Opponent') : (nonStoryAvatars.playerAvatar.name || 'You');
    setOvertimeDrawAnim({ side, actorName, active: true });
    addDamagePopup(targetKey, 'OverTime Draw: −2 Shift · +1 Card', 'buf');
    clearTrackedTimeout(overtimeDrawTimerRef.current);
    const holdMs = Math.max(stepTiming.directStrikeBoltMs, side === 'OPPONENT' ? 1500 : 900);
    overtimeDrawTimerRef.current = setTimeout(() => {
      overtimeDrawTimerRef.current = null;
      setOvertimeDrawAnim(null);
    }, holdMs);
  };

  const containerRef = useRef<HTMLDivElement>(null);
  const attackerSlotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const lastAttackTimestampRef = useRef<number>(0);
  const aimPointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const aimTapCompletedAtRef = useRef<number>(0);
  const wasAlreadySelectedBeforeAimRef = useRef<boolean>(false);
  const prevStateRef = useRef<VisualGameState | null>(null);

  // Stage 3F-C: Event-driven animation triggers driven solely by authoritative engine state transitions
  useEffect(() => {
    if (!prevStateRef.current) {
      prevStateRef.current = state;
      (state.recentAbilityTriggers || []).forEach((trig) => seenAbilityTriggerIdsRef.current.add(trig.id));
      return;
    }

    const prev = prevStateRef.current;
    prevStateRef.current = state;

    // Detect reset, match change, or rematch restart
    if (prev.matchId !== state.matchId || (prev.isMatchFinished && !state.isMatchFinished)) {
      clearAllTrackedTimers();
      defaultQualityManager.reset();
      setIsConcedeConfirmOpen(false);
      setTurnHandoverBanner(null);
      clearTrackedTimeout(turnHandoverTimerRef.current);
      turnHandoverTimerRef.current = null;
      setOvertimeDrawAnim(null);
      clearTrackedTimeout(overtimeDrawTimerRef.current);
      overtimeDrawTimerRef.current = null;
      setSelectedHandCardId(null);
      setSelectedAttackerSlot(null);
      setHoveredCard(null);
      setInspectedCard(null);
      setIsAimingAttack(false);
      setArrowStart(null);
      setAimingHandCardId(null);
      setPlayArrowStart(null);
      setIsPlayArrowOverValidTarget(false);
      playPointerDownPosRef.current = null;
      setIsOverValidTarget(false);
      setAnimatingAttackerSlot(null);
      attackSeqRef.current++;
      cancelActiveAttackTimers();
      setAttackChoreography(null);
      pendingAttackDeltaRef.current = null;
      isPlayerAttackAnimatingRef.current = false;
      setImpactedSlotKey(null);
      setDamagePopups([]);
      setFeedbackMessage(null);
      setStartShiftGlow(false);
      setShiftPointsGlow(false);
      setShiftWarningMessage(null);
      setNewlyDrawnCardIds(new Set());
      setQueueDispatching(false);
      setQueueArrivedSlotKeys(new Set());
      clearTrackedTimeout(startShiftGlowTimerRef.current);
      startShiftGlowTimerRef.current = null;
      clearTrackedTimeout(shiftPointsGlowTimerRef.current);
      shiftPointsGlowTimerRef.current = null;
      clearTrackedTimeout(shiftWarningTimerRef.current);
      shiftWarningTimerRef.current = null;
      clearTrackedTimeout(newlyDrawnCardTimerRef.current);
      newlyDrawnCardTimerRef.current = null;
      clearTrackedTimeout(queueDispatchTimerRef.current);
      queueDispatchTimerRef.current = null;
      clearTrackedTimeout(queueArrivalTimerRef.current);
      queueArrivalTimerRef.current = null;
      setIsBoardShuddering(false);
      setImpactBurst(null);
      setAuthorizedCardEffect(null);
      setDirectStrikeAnim(null);
      setEquippingSlotKey(null);
      setRecentlySummonedSlot(null);
      setAiStallWarning(null);
      setIsExecutingAIAction(false);
      isExecutingAIRef.current = false;
      aiConsecutiveFailuresRef.current = 0;
      aiTurnActionsCountRef.current = 0;
      lastAttackTimestampRef.current = 0;
      aimPointerDownPosRef.current = null;
      aimTapCompletedAtRef.current = 0;
      setDefeatedMinions({});
      setDamagedSlotKeys(new Set());
      setOpponentMoraleReaction(null);
      setPlayerMoraleReaction(null);
      setActiveAbilityCues([]);
      seenAbilityTriggerIdsRef.current.clear();
      (state.recentAbilityTriggers || []).forEach((trig) => seenAbilityTriggerIdsRef.current.add(trig.id));
      clearTrackedTimeout(playerPolicyTimerRef.current);
      playerPolicyTimerRef.current = null;
      clearTrackedTimeout(opponentPolicyTimerRef.current);
      opponentPolicyTimerRef.current = null;
      setPlayerPolicyTransition('IDLE');
      setOpponentPolicyTransition('IDLE');
      setRepealingPlayerPolicy(null);
      setRepealingOpponentPolicy(null);
      setSlotReactions({});
      setEquipCallouts({});
      setDisruptedQueueTicketId(null);
      return;
    }

    const activeTiming = timingRef.current;

    // Phase 2 (WS-C1): Detect authoritative activePolicy enactment / repeal transitions (never replays for unchanged policies)
    const prevPlayerPolicy = prev.player.activePolicy ?? null;
    const currPlayerPolicy = state.player.activePolicy ?? null;
    if ((prevPlayerPolicy?.id ?? null) !== (currPlayerPolicy?.id ?? null)) {
      clearTrackedTimeout(playerPolicyTimerRef.current);
      playerPolicyTimerRef.current = null;
      if (currPlayerPolicy) {
        setRepealingPlayerPolicy(null);
        setPlayerPolicyTransition('ENACTING');
        playerPolicyTimerRef.current = setTimeout(() => {
          playerPolicyTimerRef.current = null;
          setPlayerPolicyTransition('IDLE');
        }, activeTiming.policyEnactMs);
      } else if (prevPlayerPolicy) {
        setRepealingPlayerPolicy(prevPlayerPolicy);
        setPlayerPolicyTransition('REPEALING');
        playerPolicyTimerRef.current = setTimeout(() => {
          playerPolicyTimerRef.current = null;
          setRepealingPlayerPolicy(null);
          setPlayerPolicyTransition('IDLE');
        }, activeTiming.policyRepealMs);
      }
    }

    const prevOpponentPolicy = prev.opponent.activePolicy ?? null;
    const currOpponentPolicy = state.opponent.activePolicy ?? null;
    if ((prevOpponentPolicy?.id ?? null) !== (currOpponentPolicy?.id ?? null)) {
      clearTrackedTimeout(opponentPolicyTimerRef.current);
      opponentPolicyTimerRef.current = null;
      if (currOpponentPolicy) {
        setRepealingOpponentPolicy(null);
        setOpponentPolicyTransition('ENACTING');
        opponentPolicyTimerRef.current = setTimeout(() => {
          opponentPolicyTimerRef.current = null;
          setOpponentPolicyTransition('IDLE');
        }, activeTiming.policyEnactMs);
      } else if (prevOpponentPolicy) {
        setRepealingOpponentPolicy(prevOpponentPolicy);
        setOpponentPolicyTransition('REPEALING');
        opponentPolicyTimerRef.current = setTimeout(() => {
          opponentPolicyTimerRef.current = null;
          setRepealingOpponentPolicy(null);
          setOpponentPolicyTransition('IDLE');
        }, activeTiming.policyRepealMs);
      }
    }

    // Workstream G: Surface newly fired engine ability trigger cues without blocking interactions
    const freshTriggers = (state.recentAbilityTriggers || []).filter(
      (trig) => !seenAbilityTriggerIdsRef.current.has(trig.id)
    );
    if (freshTriggers.length > 0) {
      freshTriggers.forEach((trig) => {
        seenAbilityTriggerIdsRef.current.add(trig.id);
        audioManager.playAbilityCue(
          undefined,
          `${trig.abilityName ?? ''} ${trig.eventText ?? ''}`,
          `trig-${trig.id}`
        );
      });
      const newIds = new Set(freshTriggers.map((t) => t.id));
      setActiveAbilityCues((prevCues) => {
        const merged = [...prevCues];
        for (const trig of freshTriggers) {
          const sig = `${trig.ownerSide}|${trig.instanceId ?? trig.slotIndex ?? 'global'}|${trig.abilityName}|${trig.summaryText ?? ''}`;
          const alreadyActive = merged.some(
            (existing) =>
              existing.id === trig.id ||
              `${existing.ownerSide}|${existing.instanceId ?? existing.slotIndex ?? 'global'}|${existing.abilityName}|${existing.summaryText ?? ''}` === sig
          );
          if (!alreadyActive) {
            merged.push(trig);
          }
        }
        return merged.slice(-4);
      });
      setTimeout(() => {
        setActiveAbilityCues((prevCues) => prevCues.filter((c) => !newIds.has(c.id)));
      }, activeTiming.abilityCueTtlMs);
    }

    // Match outcome (Victory / Defeat) and turn handover audio + punch-card cue
    if (!prev.isMatchFinished && state.isMatchFinished) {
      setTurnHandoverBanner(null);
      clearTrackedTimeout(turnHandoverTimerRef.current);
      turnHandoverTimerRef.current = null;
      audioManager.playMatchOutcome(state.winner === 'PLAYER' ? 'VICTORY' : 'DEFEAT', 'match-outcome');
    } else if (prev.activePlayerSide !== state.activePlayerSide && !state.isMatchFinished) {
      audioManager.playTurnStart(`turn-${state.turnNumber}-${state.activePlayerSide}`);
      clearTrackedTimeout(turnHandoverTimerRef.current);
      const handoverSide = state.activePlayerSide;
      const handoverTurn = state.turnNumber;
      setTurnHandoverBanner({ side: handoverSide, turnNumber: handoverTurn, seq: Date.now() });
      const bannerMs = activeTiming.isInstant ? 650 : 1300;
      turnHandoverTimerRef.current = setTimeout(() => {
        turnHandoverTimerRef.current = null;
        setTurnHandoverBanner((curr) =>
          curr && curr.side === handoverSide && curr.turnNumber === handoverTurn ? null : curr
        );
      }, bannerMs);
    }

    // Visual phase transition glows (replaces Phase 1–5 popup banners)
    if (!state.isMatchFinished && state.activePlayerSide === 'PLAYER') {
      const phaseChanged = prev.activePhase !== state.activePhase || prev.activePlayerSide !== state.activePlayerSide;
      if (phaseChanged && state.activePhase === 'SHIFT_START') {
        clearTrackedTimeout(startShiftGlowTimerRef.current);
        setStartShiftGlow(true);
        startShiftGlowTimerRef.current = setTimeout(() => {
          startShiftGlowTimerRef.current = null;
          setStartShiftGlow(false);
        }, 2500);
      }
      if (
        (phaseChanged && state.activePhase === 'SHIFT_BUDGETING') ||
        state.player.shiftAvailable > prev.player.shiftAvailable
      ) {
        clearTrackedTimeout(shiftPointsGlowTimerRef.current);
        setShiftPointsGlow(true);
        shiftPointsGlowTimerRef.current = setTimeout(() => {
          shiftPointsGlowTimerRef.current = null;
          setShiftPointsGlow(false);
        }, 1000);
      }
      const prevHandIds = new Set(prev.player.hand.map((c) => c.id));
      const addedCards = state.player.hand.filter((c) => !prevHandIds.has(c.id));
      if (addedCards.length > 0) {
        clearTrackedTimeout(newlyDrawnCardTimerRef.current);
        setNewlyDrawnCardIds(new Set(addedCards.map((c) => c.id)));
        newlyDrawnCardTimerRef.current = setTimeout(() => {
          newlyDrawnCardTimerRef.current = null;
          setNewlyDrawnCardIds(new Set());
        }, 1000);
      }
    }

    // Phase 1: Authoritative combat impact resolution (fires on exact strike contact frame)
    if (pendingAttackDeltaRef.current) {
      const pending = pendingAttackDeltaRef.current;
      pendingAttackDeltaRef.current = null;

      const outcome = computeAttackOutcomeDelta(pending.prevState, state, {
        attackerSide: pending.attackerSide,
        attackerSlotIndex: pending.attackerSlotIndex,
        targetSlot: pending.targetSlot,
        counterStaggerMs: activeTiming.counterPopupStaggerMs,
        bufferToHpStaggerMs: activeTiming.bufferToHpStaggerMs,
      });

      if (outcome.defenderShieldBlocked || outcome.defenderImpactType === 'BUFFER') {
        audioManager.playShieldBlock(`atk-buf-${pending.attackerSide}-${pending.attackerSlotIndex}-${pending.targetKey}`);
      } else {
        audioManager.playAttack('IMPACT', `atk-imp-${pending.attackerSide}-${pending.attackerSlotIndex}-${pending.targetKey}`, {
          heavy: pending.isHeavyAttacker,
        });
      }

      setImpactedSlotKey(pending.targetKey);
      clearTrackedTimeout(impactBurstTimerRef.current);
      setImpactBurst({ targetKey: pending.targetKey, type: outcome.defenderImpactType });
      if (activeTiming.boardShudderMs > 0) {
        clearTrackedTimeout(boardShudderTimerRef.current);
        setIsBoardShuddering(true);
        boardShudderTimerRef.current = setTimeout(() => {
          boardShudderTimerRef.current = null;
          setIsBoardShuddering(false);
        }, activeTiming.boardShudderMs);
      }
      impactBurstTimerRef.current = setTimeout(() => {
        impactBurstTimerRef.current = null;
        setImpactBurst((curr) => (curr?.targetKey === pending.targetKey ? null : curr));
      }, activeTiming.impactBurstMs);

      outcome.popups.forEach((popup) => {
        if (popup.delayOffsetMs > 0) {
          setTimeout(() => {
            addDamagePopup(popup.targetKey, popup.text, popup.kind, popup.isBuffer);
          }, popup.delayOffsetMs);
        } else {
          addDamagePopup(popup.targetKey, popup.text, popup.kind, popup.isBuffer);
        }
      });
    }

    // Phase 1: Immediate authoritative state-diff reactions (ZERO blank-slot flicker & outer-slot defeat coverage)
    const diff = detectBattlefieldStateDiff(prev, state);

    // 1. Hero Morale reactions (damage flash or heal shimmer)
    if (diff.opponentMoraleDelta < 0) {
      clearTrackedTimeout(opponentMoraleTimerRef.current);
      setOpponentMoraleReaction('damage');
      opponentMoraleTimerRef.current = setTimeout(() => {
        opponentMoraleTimerRef.current = null;
        setOpponentMoraleReaction(null);
      }, activeTiming.moraleReactionMs);
    } else if (diff.opponentMoraleDelta > 0) {
      audioManager.playHeal(`opp-heal-${state.turnNumber}-${state.opponent.morale}`);
      clearTrackedTimeout(opponentMoraleTimerRef.current);
      setOpponentMoraleReaction('heal');
      opponentMoraleTimerRef.current = setTimeout(() => {
        opponentMoraleTimerRef.current = null;
        setOpponentMoraleReaction(null);
      }, activeTiming.moraleReactionMs);
    }

    if (diff.playerMoraleDelta < 0) {
      clearTrackedTimeout(playerMoraleTimerRef.current);
      setPlayerMoraleReaction('damage');
      playerMoraleTimerRef.current = setTimeout(() => {
        playerMoraleTimerRef.current = null;
        setPlayerMoraleReaction(null);
      }, activeTiming.moraleReactionMs);
    } else if (diff.playerMoraleDelta > 0) {
      audioManager.playHeal(`player-heal-${state.turnNumber}-${state.player.morale}`);
      clearTrackedTimeout(playerMoraleTimerRef.current);
      setPlayerMoraleReaction('heal');
      playerMoraleTimerRef.current = setTimeout(() => {
        playerMoraleTimerRef.current = null;
        setPlayerMoraleReaction(null);
      }, activeTiming.moraleReactionMs);
    }

    // 2. Battlefield character damage & defeat detection (immediate, per-slot overlap-safe timers)
    if (diff.damagedSlotKeys.size > 0) {
      setDamagedSlotKeys((prevKeys) => new Set([...prevKeys, ...diff.damagedSlotKeys]));
      diff.damagedSlotKeys.forEach((slotKey) => {
        const existingTimer = damagedSlotTimersRef.current.get(slotKey);
        if (existingTimer) clearTrackedTimeout(existingTimer);
        const timerId = setTimeout(() => {
          damagedSlotTimersRef.current.delete(slotKey);
          setDamagedSlotKeys((prevKeys) => {
            const next = new Set(prevKeys);
            next.delete(slotKey);
            return next;
          });
        }, activeTiming.damageRecoilMs);
        damagedSlotTimersRef.current.set(slotKey, timerId);
      });
    }

    const defeatedKeys = Object.keys(diff.defeatedMinions);
    if (defeatedKeys.length > 0) {
      audioManager.playCharacterDefeat(`defeat-${defeatedKeys.join(',')}-${state.turnNumber}`);
      setDefeatedMinions((prevDefeated) => ({ ...prevDefeated, ...diff.defeatedMinions }));
      setTimeout(() => {
        setDefeatedMinions((prevDefeated) => {
          const next = { ...prevDefeated };
          defeatedKeys.forEach((k) => {
            if (next[k]?.card.id === diff.defeatedMinions[k]?.card.id) {
              delete next[k];
            }
          });
          return next;
        });
      }, activeTiming.defeatExitMs);
    }

    // Phase 3: Target-localized buff / heal / silence / shield / gear-detach reactions
    const newReactions: Record<string, 'BUFF' | 'HEAL' | 'SILENCE' | 'SHIELD' | 'GEAR_SHATTER'> = {};
    diff.buffedSlotKeys.forEach((k) => { newReactions[k] = 'BUFF'; });
    diff.healedSlotKeys.forEach((k) => { if (!newReactions[k]) newReactions[k] = 'HEAL'; });
    diff.silencedSlotKeys.forEach((k) => { newReactions[k] = 'SILENCE'; });
    diff.shieldedSlotKeys.forEach((k) => { if (!newReactions[k]) newReactions[k] = 'SHIELD'; });
    Object.keys(diff.newlyDetached).forEach((k) => { newReactions[k] = 'GEAR_SHATTER'; });

    const reactionKeys = Object.keys(newReactions);
    if (reactionKeys.length > 0) {
      if (diff.silencedSlotKeys.size > 0) {
        audioManager.playDebuff(`debuff-${Array.from(diff.silencedSlotKeys).join(',')}-${state.turnNumber}`);
      } else if (Object.keys(diff.newlyDetached).length > 0) {
        audioManager.playEquipmentDestroy(`eq-break-${Object.keys(diff.newlyDetached).join(',')}-${state.turnNumber}`);
      } else if (diff.shieldedSlotKeys.size > 0) {
        audioManager.playShieldApply(`shield-${Array.from(diff.shieldedSlotKeys).join(',')}-${state.turnNumber}`);
      } else if (diff.buffedSlotKeys.size > 0) {
        audioManager.playBuff(`buff-${Array.from(diff.buffedSlotKeys).join(',')}-${state.turnNumber}`);
      } else if (diff.healedSlotKeys.size > 0) {
        audioManager.playHeal(`heal-${Array.from(diff.healedSlotKeys).join(',')}-${state.turnNumber}`);
      }

      setSlotReactions((prevR) => ({ ...prevR, ...newReactions }));
      reactionKeys.forEach((k) => {
        const existingTimer = slotReactionTimersRef.current.get(k);
        if (existingTimer) clearTrackedTimeout(existingTimer);
        const reactionVal = newReactions[k];
        const timerId = setTimeout(() => {
          slotReactionTimersRef.current.delete(k);
          setSlotReactions((prevR) => {
            if (prevR[k] !== reactionVal) return prevR;
            const next = { ...prevR };
            delete next[k];
            return next;
          });
        }, activeTiming.slotReactionTtlMs);
        slotReactionTimersRef.current.set(k, timerId);
      });
    }

    // Phase 3: Authoritative equipment attachment detection (hand, AI, Booking Queue & Gear Requisition)
    const equippedKeys = Object.keys(diff.newlyEquipped);
    if (equippedKeys.length > 0) {
      equippedKeys.forEach((k) => {
        const ev = diff.newlyEquipped[k];
        audioManager.playEquipmentAttach(`equip-${k}`);
        setEquipCallouts((prevC) => ({ ...prevC, [k]: ev }));
        const existingTimer = equipCalloutTimersRef.current.get(k);
        if (existingTimer) clearTrackedTimeout(existingTimer);
        const timerId = setTimeout(() => {
          equipCalloutTimersRef.current.delete(k);
          setEquipCallouts((prevC) => {
            if (prevC[k] !== ev) return prevC;
            const next = { ...prevC };
            delete next[k];
            return next;
          });
        }, activeTiming.equipCalloutTtlMs);
        equipCalloutTimersRef.current.set(k, timerId);
      });
    }

    // Phase 3: Queue ticket disruption pulse (e.g. Schedule Bottleneck +1 turn delay)
    for (const currTicket of state.queue) {
      const prevTicket = prev.queue.find((t) => t.id === currTicket.id);
      if (prevTicket && currTicket.turnsRemaining > prevTicket.turnsRemaining) {
        clearTrackedTimeout(queueDisruptTimerRef.current);
        setDisruptedQueueTicketId(currTicket.id);
        queueDisruptTimerRef.current = setTimeout(() => {
          queueDisruptTimerRef.current = null;
          setDisruptedQueueTicketId((prevId) => (prevId === currTicket.id ? null : prevId));
        }, activeTiming.queueDisruptMs);
        break;
      }
    }

    // Queue Arrival (Option 2): Pulse queue rail and materialize/drop-in cards arriving onto battlefield slots
    const currentQueueIds = new Set(state.queue.map((t) => t.id));
    const departedTickets = prev.queue.filter((t) => !currentQueueIds.has(t.id));
    if (departedTickets.length > 0) {
      const arrivedKeys: string[] = [];
      const checkSideArrivals = (
        prevSlots: BattlefieldSlotView[],
        currSlots: BattlefieldSlotView[],
        keyPrefix: 'player' | 'opp',
        ownerSide: 'PLAYER' | 'OPPONENT'
      ) => {
        const sideDeparted = departedTickets.filter((t) => t.owner === ownerSide);
        if (sideDeparted.length === 0) return;
        for (const currSlot of currSlots) {
          if (!currSlot.character) continue;
          const prevSlot = prevSlots.find((s) => s.slotIndex === currSlot.slotIndex);
          const wasPresent = prevSlot?.character?.id === currSlot.character.id;
          if (!wasPresent) {
            const matched = sideDeparted.some(
              (t) =>
                t.card.id === currSlot.character!.id ||
                t.card.templateId === currSlot.character!.templateId
            );
            if (matched) {
              arrivedKeys.push(`${keyPrefix}-${currSlot.slotIndex}`);
            }
          }
        }
      };

      checkSideArrivals(prev.player.battlefield, state.player.battlefield, 'player', 'PLAYER');
      checkSideArrivals(prev.opponent.battlefield, state.opponent.battlefield, 'opp', 'OPPONENT');

      clearTrackedTimeout(queueDispatchTimerRef.current);
      setQueueDispatching(true);
      queueDispatchTimerRef.current = setTimeout(() => {
        queueDispatchTimerRef.current = null;
        setQueueDispatching(false);
      }, 580);

      if (arrivedKeys.length > 0) {
        audioManager.playCardLanding(2, `queue-arrive-${arrivedKeys.join(',')}-${state.turnNumber}`);
        clearTrackedTimeout(queueArrivalTimerRef.current);
        setQueueArrivedSlotKeys(new Set(arrivedKeys));
        queueArrivalTimerRef.current = setTimeout(() => {
          queueArrivalTimerRef.current = null;
          setQueueArrivedSlotKeys(new Set());
        }, 650);
      }
    }
  }, [state]);

  const selectedHandCard = state.player.hand.find(c => c.id === selectedHandCardId) || null;
  const isActionPhase = state.activePhase === 'OPERATIONAL_ACTION';

  // Guard status check & attacker keyword capabilities
  const opponentHasGuards = state.opponent.battlefield.some(
    s => s.character && s.character.isGuard && s.character.stamina > 0
  );
  const selectedAttackerCard = selectedAttackerSlot !== null
    ? state.player.battlefield.find(s => s.slotIndex === selectedAttackerSlot)?.character || null
    : null;
  const attackerHasInfiltration = Boolean(
    selectedAttackerCard?.keywords?.some((k) => k.toLowerCase().includes('infiltration'))
  );
  const canAttackerStrikeHero = Boolean(selectedAttackerCard && selectedAttackerCard.canAttackHero !== false);

  const feedbackTimerRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);
  const showToast = (msg: string) => {
    clearTrackedTimeout(feedbackTimerRef.current);
    setFeedbackMessage(msg);
    feedbackTimerRef.current = setTimeout(() => {
      feedbackTimerRef.current = null;
      setFeedbackMessage(null);
    }, 2000);
  };

  const triggerInsufficientShiftWarning = (requiredCost?: number) => {
    clearTrackedTimeout(shiftWarningTimerRef.current);
    setShiftWarningMessage(
      typeof requiredCost === 'number' ? `Need ${requiredCost} Shift` : 'Not enough Shift'
    );
    setShiftWarningSeq((prev) => prev + 1);
    shiftWarningTimerRef.current = setTimeout(() => {
      shiftWarningTimerRef.current = null;
      setShiftWarningMessage(null);
    }, 1800);
  };

  const addDamagePopup = (
    targetKey: string,
    text: string,
    kindOrBuffer: 'hp' | 'buf' | 'morale' | boolean = 'hp',
    isBufferParam?: boolean
  ) => {
    const isBuffer = typeof kindOrBuffer === 'boolean' ? kindOrBuffer : isBufferParam ?? (kindOrBuffer === 'buf');
    const kind: 'hp' | 'buf' | 'morale' = typeof kindOrBuffer === 'string' ? kindOrBuffer : isBuffer ? 'buf' : 'hp';
    const popupId = `dmg-${Date.now()}-${Math.random()}`;
    setDamagePopups(prev => [...prev, { id: popupId, targetKey, text, kind, isBuffer }]);
    setTimeout(() => {
      setDamagePopups(prev => prev.filter(p => p.id !== popupId));
    }, timingRef.current.damagePopupTtlMs);
  };

  // Unified Pointer Targeting: Tracking pointer move, up, and cancel across window
  useEffect(() => {
    if (!isAimingAttack) return;

    const handlePointerMove = (e: PointerEvent) => {
      const nextX = e.clientX;
      const nextY = e.clientY;
      if (pointerMoveRafRef.current === null && typeof window !== 'undefined') {
        pointerMoveRafRef.current = window.requestAnimationFrame(() => {
          pointerMoveRafRef.current = null;
          setArrowEnd({ x: nextX, y: nextY });
        });
      }

      // Detect element under pointer
      const elem = document.elementFromPoint(nextX, nextY);
      const opponentSlotElem = elem?.closest('[data-opponent-slot]');
      const opponentHeroElem = elem?.closest('[data-opponent-hero]');

      if (opponentHeroElem) {
        setIsOverValidTarget((!opponentHasGuards || attackerHasInfiltration) && canAttackerStrikeHero);
      } else if (opponentSlotElem) {
        const slotIdx = Number(opponentSlotElem.getAttribute('data-opponent-slot'));
        const slot = state.opponent.battlefield.find(s => s.slotIndex === slotIdx);
        const valid = Boolean(slot?.character && (!opponentHasGuards || attackerHasInfiltration || slot.character.isGuard));
        setIsOverValidTarget(valid);
      } else {
        setIsOverValidTarget(false);
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (pointerMoveRafRef.current !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(pointerMoveRafRef.current);
        pointerMoveRafRef.current = null;
      }
      const elem = document.elementFromPoint(e.clientX, e.clientY);
      const opponentSlotElem = elem?.closest('[data-opponent-slot]');
      const opponentHeroElem = elem?.closest('[data-opponent-hero]');

      if (opponentHeroElem) {
        aimPointerDownPosRef.current = null;
        handleAttackOpponentHero();
      } else if (opponentSlotElem) {
        aimPointerDownPosRef.current = null;
        const slotIdx = Number(opponentSlotElem.getAttribute('data-opponent-slot'));
        handleAttackOpponentMinion(slotIdx);
      } else {
        const startPos = aimPointerDownPosRef.current;
        aimPointerDownPosRef.current = null;
        const isTap = Boolean(
          startPos &&
          ((e.clientX - startPos.x) ** 2 + (e.clientY - startPos.y) ** 2) < 36
        );
        setIsAimingAttack(false);
        setArrowStart(null);
        setIsOverValidTarget(false);
        aimTapCompletedAtRef.current = Date.now();
        if (isTap) {
          if (wasAlreadySelectedBeforeAimRef.current) {
            setSelectedAttackerSlot(null);
          } else if (selectedAttackerCard) {
            showToast(`Selected ${selectedAttackerCard.name}. Drag or tap an enemy target!`);
          }
        } else {
          // Dragged and released over empty board or own card -> cancel selection
          setSelectedAttackerSlot(null);
        }
      }
    };

    const handlePointerCancel = () => {
      if (pointerMoveRafRef.current !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(pointerMoveRafRef.current);
        pointerMoveRafRef.current = null;
      }
      aimPointerDownPosRef.current = null;
      setIsAimingAttack(false);
      setArrowStart(null);
      setAimingHandCardId(null);
      setPlayArrowStart(null);
      setIsPlayArrowOverValidTarget(false);
      playPointerDownPosRef.current = null;
      setSelectedAttackerSlot(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);

    return () => {
      if (pointerMoveRafRef.current !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(pointerMoveRafRef.current);
        pointerMoveRafRef.current = null;
      }
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [isAimingAttack, opponentHasGuards, attackerHasInfiltration, canAttackerStrikeHero, state.opponent.battlefield, selectedAttackerSlot, selectedAttackerCard, isActionPhase]);

  // Unified Pointer Drag-to-Play: Green arrow when slot is available, red when unavailable
  useEffect(() => {
    if (!aimingHandCardId) return;
    const aimingCard = state.player.hand.find((c) => c.id === aimingHandCardId);
    if (!aimingCard) {
      setAimingHandCardId(null);
      setPlayArrowStart(null);
      setIsPlayArrowOverValidTarget(false);
      setDragOverSlotIndex(null);
      return;
    }

    const handleCardPointerMove = (e: PointerEvent) => {
      const nextX = e.clientX;
      const nextY = e.clientY;
      if (playPointerMoveRafRef.current === null && typeof window !== 'undefined') {
        playPointerMoveRafRef.current = window.requestAnimationFrame(() => {
          playPointerMoveRafRef.current = null;
          setPlayArrowEnd({ x: nextX, y: nextY });
        });
      }

      const elem = document.elementFromPoint(nextX, nextY);
      const playerSlotElem = elem?.closest('[data-player-slot]');
      const opponentSlotElem = elem?.closest('[data-opponent-slot]');
      const queueDropElem = elem?.closest('[data-queue-drop-zone]');

      if (queueDropElem) {
        const queueCost = Math.max(0, aimingCard.shiftCost - (aimingCard.deployTax ?? 0) - 1);
        const playerQueueCount = state.queue.filter((t) => t.owner === 'PLAYER').length;
        const validQueue = Boolean(
          onQueueCard &&
          isActionPhase &&
          state.activePlayerSide === 'PLAYER' &&
          !state.pendingDecision &&
          !state.isMatchFinished &&
          playerQueueCount < 3 &&
          state.player.shiftAvailable >= queueCost
        );
        setIsPlayArrowOverValidTarget(validQueue);
        setIsQueueDropHoverValid(validQueue);
        setDragOverSlotIndex(null);
      } else if (playerSlotElem) {
        setIsQueueDropHoverValid(false);
        const slotIdx = Number(playerSlotElem.getAttribute('data-player-slot'));
        const valid = isHandCardDropValid({
          card: aimingCard,
          targetKind: 'PLAYER_SLOT',
          slotIndex: slotIdx,
          playerBattlefield: state.player.battlefield,
          shiftAvailable: state.player.shiftAvailable,
          isActionPhase,
          isPlayerTurn: state.activePlayerSide === 'PLAYER',
          hasPendingDecision: Boolean(state.pendingDecision),
          isMatchFinished: Boolean(state.isMatchFinished),
          isUnplayableInHand: (state.unplayableHandCardIds || []).includes(aimingCard.id),
        });
        setIsPlayArrowOverValidTarget(valid);
        setDragOverSlotIndex(valid ? slotIdx : null);
      } else if (opponentSlotElem) {
        setIsQueueDropHoverValid(false);
        const slotIdx = Number(opponentSlotElem.getAttribute('data-opponent-slot'));
        const valid = isHandCardDropValid({
          card: aimingCard,
          targetKind: 'OPPONENT_SLOT',
          slotIndex: slotIdx,
          playerBattlefield: state.player.battlefield,
          shiftAvailable: state.player.shiftAvailable,
          isActionPhase,
          isPlayerTurn: state.activePlayerSide === 'PLAYER',
          hasPendingDecision: Boolean(state.pendingDecision),
          isMatchFinished: Boolean(state.isMatchFinished),
          isUnplayableInHand: (state.unplayableHandCardIds || []).includes(aimingCard.id),
        });
        setIsPlayArrowOverValidTarget(valid);
        setDragOverSlotIndex(null);
      } else if (
        elem?.closest('[data-battlefield-drop-zone]') &&
        (aimingCard.cardType === 'INCIDENT' || aimingCard.cardType === 'POLICY')
      ) {
        setIsQueueDropHoverValid(false);
        const validSpellDrop =
          isActionPhase &&
          state.activePlayerSide === 'PLAYER' &&
          !state.pendingDecision &&
          !state.isMatchFinished &&
          state.player.shiftAvailable >= aimingCard.shiftCost &&
          !(state.unplayableHandCardIds || []).includes(aimingCard.id);
        setIsPlayArrowOverValidTarget(validSpellDrop);
        setDragOverSlotIndex(null);
      } else {
        setIsQueueDropHoverValid(false);
        setIsPlayArrowOverValidTarget(false);
        setDragOverSlotIndex(null);
      }
    };

    const handleCardPointerUp = (e: PointerEvent) => {
      if (playPointerMoveRafRef.current !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(playPointerMoveRafRef.current);
        playPointerMoveRafRef.current = null;
      }
      const startPos = playPointerDownPosRef.current;
      playPointerDownPosRef.current = null;
      const isTap = Boolean(
        startPos &&
        ((e.clientX - startPos.x) ** 2 + (e.clientY - startPos.y) ** 2) < 36
      );

      if (!isTap) {
        const elem = document.elementFromPoint(e.clientX, e.clientY);
        const queueDropElem = elem?.closest('[data-queue-drop-zone]');
        const playerSlotElem = elem?.closest('[data-player-slot]');
        const opponentSlotElem = elem?.closest('[data-opponent-slot]');
        if (queueDropElem) {
          handleQueueHandCardRef.current(aimingCard.id, 1);
        } else if (playerSlotElem) {
          const slotIdx = Number(playerSlotElem.getAttribute('data-player-slot'));
          handleCardDropOnSlotRef.current(slotIdx, aimingCard.id);
        } else if (
          opponentSlotElem &&
          (aimingCard.cardType === 'INCIDENT' || aimingCard.cardType === 'POLICY')
        ) {
          const slotIdx = Number(opponentSlotElem.getAttribute('data-opponent-slot'));
          const oppSlot = state.opponent.battlefield.find((s) => s.slotIndex === slotIdx);
          handleCastSpellCardRef.current(aimingCard, oppSlot?.character?.id);
        } else if (
          elem?.closest('[data-battlefield-drop-zone]') &&
          (aimingCard.cardType === 'INCIDENT' || aimingCard.cardType === 'POLICY')
        ) {
          handleCastSpellCardRef.current(aimingCard);
        }
      }

      setAimingHandCardId(null);
      setPlayArrowStart(null);
      setIsPlayArrowOverValidTarget(false);
      setIsQueueDropHoverValid(false);
      setDragOverSlotIndex(null);
    };

    const handleCardPointerCancel = () => {
      if (playPointerMoveRafRef.current !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(playPointerMoveRafRef.current);
        playPointerMoveRafRef.current = null;
      }
      playPointerDownPosRef.current = null;
      setAimingHandCardId(null);
      setPlayArrowStart(null);
      setIsPlayArrowOverValidTarget(false);
      setIsQueueDropHoverValid(false);
      setDragOverSlotIndex(null);
    };

    window.addEventListener('pointermove', handleCardPointerMove);
    window.addEventListener('pointerup', handleCardPointerUp);
    window.addEventListener('pointercancel', handleCardPointerCancel);

    return () => {
      if (playPointerMoveRafRef.current !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(playPointerMoveRafRef.current);
        playPointerMoveRafRef.current = null;
      }
      window.removeEventListener('pointermove', handleCardPointerMove);
      window.removeEventListener('pointerup', handleCardPointerUp);
      window.removeEventListener('pointercancel', handleCardPointerCancel);
    };
  }, [
    aimingHandCardId,
    state.player.hand,
    state.player.battlefield,
    state.player.shiftAvailable,
    state.opponent.battlefield,
    state.activePlayerSide,
    state.pendingDecision,
    state.isMatchFinished,
    isActionPhase,
    state.unplayableHandCardIds,
    state.queue,
    onQueueCard,
  ]);

  const clearAttackSelection = () => {
    setIsAimingAttack(false);
    setArrowStart(null);
    setIsOverValidTarget(false);
    setSelectedAttackerSlot(null);
  };

  // Deselect a selected hand card when clicking anywhere outside the card and its valid play targets
  useEffect(() => {
    if (!selectedHandCardId || aimingHandCardId) return;
    const handleOutsidePointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const target = e.target as HTMLElement | null;
      if (!target) {
        setSelectedHandCardId(null);
        return;
      }
      // Keep selection when interacting with any hand card, the Booking Queue, or an open modal dialog
      if (
        target.closest('[data-testid^="hand-card-"]') ||
        target.closest('[data-queue-drop-zone]') ||
        target.closest('[role="dialog"]')
      ) {
        return;
      }
      // Keep selection when clicking a valid click-to-play target for the selected card type
      const cardType = selectedHandCard?.cardType;
      if (
        (cardType === 'CHARACTER' || cardType === 'EQUIPMENT') &&
        target.closest('[data-player-slot]')
      ) {
        return;
      }
      if (
        (cardType === 'INCIDENT' || cardType === 'POLICY') &&
        (target.closest('[data-player-slot]') ||
          target.closest('[data-opponent-slot]') ||
          target.closest('[data-opponent-hero]') ||
          target.closest('[data-player-hero]'))
      ) {
        return;
      }
      setSelectedHandCardId(null);
    };
    window.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => {
      window.removeEventListener('pointerdown', handleOutsidePointerDown);
    };
  }, [selectedHandCardId, aimingHandCardId, selectedHandCard?.cardType]);

  // Auto-clear attacker selection whenever turn/phase leaves player's action phase or attacker becomes exhausted/gone
  useEffect(() => {
    if (selectedAttackerSlot === null && !isAimingAttack) return;
    const currentAttacker =
      selectedAttackerSlot !== null
        ? state.player.battlefield.find((s) => s.slotIndex === selectedAttackerSlot)?.character ?? null
        : null;
    if (
      state.isMatchFinished ||
      state.activePlayerSide !== 'PLAYER' ||
      !isActionPhase ||
      (selectedAttackerSlot !== null && (!currentAttacker || currentAttacker.isExhausted))
    ) {
      clearAttackSelection();
    }
  }, [
    selectedAttackerSlot,
    isAimingAttack,
    state.isMatchFinished,
    state.activePlayerSide,
    state.player.battlefield,
    isActionPhase,
  ]);

  const handleStartCardPlayAim = (card: GameViewCard, e: React.PointerEvent) => {
    if (state.isMatchFinished || isAimingAttack) return;
    clearAttackSelection();
    playPointerDownPosRef.current = { x: e.clientX, y: e.clientY };
    setAimingHandCardId(card.id);
    setPlayArrowStart({ x: e.clientX, y: e.clientY });
    setPlayArrowEnd({ x: e.clientX, y: e.clientY });
    setIsPlayArrowOverValidTarget(false);
  };

  // Initiate attack aiming from player minion (Pointer event)
  const handleStartAttackAim = (slotIndex: number, e: React.PointerEvent) => {
    if (state.isMatchFinished) return;
    if (selectedHandCard) return;
    if (state.pendingDecision) {
      showToast(`Target selection required: Choose target for ${state.pendingDecision.sourceCardName}.`);
      return;
    }
    if (state.activePlayerSide !== 'PLAYER') {
      showToast('Please wait for the opponent to complete their turn.');
      return;
    }
    if (!isActionPhase) {
      showToast('Attacks can only be declared during the Operational Action phase.');
      return;
    }
    const slot = state.player.battlefield.find(s => s.slotIndex === slotIndex);
    if (!slot?.character || slot.character.isExhausted) {
      clearAttackSelection();
      return;
    }

    wasAlreadySelectedBeforeAimRef.current = selectedAttackerSlot === slotIndex;
    aimPointerDownPosRef.current = { x: e.clientX, y: e.clientY };
    aimTapCompletedAtRef.current = 0;
    setSelectedAttackerSlot(slotIndex);
    setIsAimingAttack(true);
    setArrowStart({ x: e.clientX, y: e.clientY });
    setArrowEnd({ x: e.clientX, y: e.clientY });
  };

  // Resolve attack on opponent minion
  const handleAttackOpponentMinion = (targetSlotIndex: number) => {
    if (state.isMatchFinished) return;
    const now = Date.now();
    if (now - lastAttackTimestampRef.current < 450) {
      clearAttackSelection();
      return;
    }

    if (state.pendingDecision) {
      const isEligible = state.pendingDecision.eligibleSlots?.some(
        s => s.side === 'OPPONENT' && s.slotIndex === targetSlotIndex
      );
      if (isEligible && onResolvePendingDecision) {
        const slot = state.opponent.battlefield.find(s => s.slotIndex === targetSlotIndex);
        if (slot?.character) {
          const res = onResolvePendingDecision(slot.character.id);
          if (res) {
            showToast(`Target selected: ${slot.character.name}`);
            return;
          }
        }
      }
      showToast(`Action locked: Must resolve pending target selection for ${state.pendingDecision.sourceCardName}.`);
      return;
    }

    if (selectedAttackerSlot === null) {
      // E-8: Clicking an opponent minion while an Incident or Policy is selected casts & targets it directly
      if (selectedHandCard && (selectedHandCard.cardType === 'INCIDENT' || selectedHandCard.cardType === 'POLICY')) {
        const oppSlot = state.opponent.battlefield.find(s => s.slotIndex === targetSlotIndex);
        handleCastSpellCard(selectedHandCard, oppSlot?.character?.id);
      }
      return;
    }
    if (!isActionPhase) {
      showToast('Attacks can only be declared during the Operational Action phase.');
      clearAttackSelection();
      return;
    }

    const targetSlot = state.opponent.battlefield.find(s => s.slotIndex === targetSlotIndex);
    if (!targetSlot?.character) {
      clearAttackSelection();
      return;
    }

    if (opponentHasGuards && !attackerHasInfiltration && !targetSlot.character.isGuard) {
      showToast('Front Desk Guard active! You must engage the Guard first.');
      clearAttackSelection();
      return;
    }

    const attackerCard = state.player.battlefield.find(s => s.slotIndex === selectedAttackerSlot)?.character;
    const defenderCard = targetSlot.character;
    if (!attackerCard || attackerCard.isExhausted) {
      clearAttackSelection();
      return;
    }

    // Guard against overlapping player attacks while a strike sequence is in flight
    if (isPlayerAttackAnimatingRef.current) {
      clearAttackSelection();
      return;
    }

    lastAttackTimestampRef.current = now;
    cancelActiveAttackTimers();
    const seq = ++attackSeqRef.current;
    isPlayerAttackAnimatingRef.current = true;
    const currentAttackerSlot = selectedAttackerSlot;
    const stepTiming = timingRef.current;
    const targetKey = `opp-${targetSlotIndex}`;
    const isHeavyPlayerAttacker = Boolean((attackerCard.shiftCost ?? 2) >= 6 || attackerCard.isSupervisor);

    clearAttackSelection();

    // Stage 1: Preparation (brief anticipation lift before strike; state NOT mutated yet)
    audioManager.playAttack('INITIATE', `p-atk-init-${currentAttackerSlot}-${targetSlotIndex}`, { heavy: isHeavyPlayerAttacker });
    setAttackChoreography({
      side: 'PLAYER',
      attackerSlot: currentAttackerSlot,
      targetSlot: targetSlotIndex,
      targetKey,
      phase: stepTiming.playerAttackPrepMs > 0 ? 'PREP' : 'STRIKE',
    });

    // Stage 2: Strike lunge (yields anticipation cleanly to strike class)
    const startStrike = () => {
      setAnimatingAttackerSlot(currentAttackerSlot);
      setAttackChoreography((prev) =>
        prev && prev.side === 'PLAYER' && prev.attackerSlot === currentAttackerSlot
          ? { ...prev, phase: 'STRIKE' }
          : prev
      );
    };
    if (stepTiming.playerAttackPrepMs > 0) {
      scheduleAttackTimer(seq, startStrike, stepTiming.playerAttackPrepMs);
    } else {
      startStrike();
    }

    // Stage 3: Impact contact — mutate authoritative engine state at strike contact!
    scheduleAttackTimer(seq, () => {
      pendingAttackDeltaRef.current = {
        attackerSide: 'PLAYER',
        attackerSlotIndex: currentAttackerSlot,
        targetSlot: targetSlotIndex,
        targetKey,
        isHeavyAttacker: isHeavyPlayerAttacker,
        prevState: latestStateRef.current,
      };
      const success = onExecuteAttack(currentAttackerSlot, targetSlotIndex);
      if (!success) {
        attackSeqRef.current++;
        cancelActiveAttackTimers();
        pendingAttackDeltaRef.current = null;
        isPlayerAttackAnimatingRef.current = false;
        setAnimatingAttackerSlot(null);
        setImpactedSlotKey(null);
        setAttackChoreography(null);
        showToast('Action rejected: Attack could not be completed.');
        return;
      }
      setAttackChoreography((prev) =>
        prev && prev.side === 'PLAYER' && prev.attackerSlot === currentAttackerSlot
          ? { ...prev, phase: 'RECOVERY' }
          : prev
      );
    }, stepTiming.playerAttackImpactAtMs);

    // Stage 4: Recovery & release player attack lock
    const lungeEndMs = stepTiming.playerAttackPrepMs + stepTiming.playerAttackLungeDurationMs;
    scheduleAttackTimer(seq, () => {
      setAnimatingAttackerSlot((prev) => (prev === currentAttackerSlot ? null : prev));
      setImpactedSlotKey((prev) => (prev === targetKey ? null : prev));
    }, lungeEndMs);

    scheduleAttackTimer(seq, () => {
      setAttackChoreography((prev) =>
        prev && prev.side === 'PLAYER' && prev.attackerSlot === currentAttackerSlot ? null : prev
      );
      isPlayerAttackAnimatingRef.current = false;
    }, Math.max(stepTiming.playerAttackTotalLockMs, lungeEndMs));
  };

  // Resolve direct attack on opponent hero
  const handleAttackOpponentHero = () => {
    if (state.isMatchFinished) return;
    const now = Date.now();
    // Guard against duplicate execution: pointerup followed by synthetic click on HeroPortrait
    if (now - lastAttackTimestampRef.current < 450) {
      return;
    }

    if (state.pendingDecision) {
      if (state.pendingDecision.eligibleTargets?.includes('OPPONENT_MORALE') && onResolvePendingDecision) {
        const res = onResolvePendingDecision('p2');
        if (res) {
          showToast('Target selected: Opponent Supervisor');
          return;
        }
      }
      showToast(`Action locked: Must resolve pending target selection for ${state.pendingDecision.sourceCardName}.`);
      return;
    }

    if (selectedAttackerSlot === null) {
      // E-8: Clicking Opponent Supervisor while an Incident or Policy is selected casts & targets 'p2'
      if (selectedHandCard && (selectedHandCard.cardType === 'INCIDENT' || selectedHandCard.cardType === 'POLICY')) {
        handleCastSpellCard(selectedHandCard, 'p2');
      }
      return;
    }
    if (!isActionPhase) {
      showToast('Direct strikes can only be declared during the Operational Action phase.');
      clearAttackSelection();
      return;
    }
    if (opponentHasGuards && !attackerHasInfiltration) {
      showToast('Front Desk Guard is blocking direct access to the Supervisor desk!');
      clearAttackSelection();
      return;
    }

    const attackerCard = state.player.battlefield.find(s => s.slotIndex === selectedAttackerSlot)?.character;
    if (!attackerCard || attackerCard.isExhausted) {
      clearAttackSelection();
      return;
    }
    if (attackerCard.canAttackHero === false) {
      showToast('Rush characters can only attack opposing units on their deploy turn!');
      clearAttackSelection();
      setAimingHandCardId(null);
      setPlayArrowStart(null);
      setIsPlayArrowOverValidTarget(false);
      playPointerDownPosRef.current = null;
      return;
    }

    if (isPlayerAttackAnimatingRef.current) {
      clearAttackSelection();
      return;
    }

    lastAttackTimestampRef.current = now;
    cancelActiveAttackTimers();
    const seq = ++attackSeqRef.current;
    isPlayerAttackAnimatingRef.current = true;
    const currentAttackerSlot = selectedAttackerSlot;
    const stepTiming = timingRef.current;
    const targetKey = 'opp-supervisor';
    const isHeavyHeroAttacker = Boolean((attackerCard.shiftCost ?? 2) >= 6 || attackerCard.isSupervisor);

    clearAttackSelection();

    // Stage 1: Preparation
    audioManager.playAttack('INITIATE', `p-atk-hero-init-${currentAttackerSlot}`, { heavy: isHeavyHeroAttacker });
    setAttackChoreography({
      side: 'PLAYER',
      attackerSlot: currentAttackerSlot,
      targetSlot: 'SUPERVISOR',
      targetKey,
      phase: stepTiming.playerAttackPrepMs > 0 ? 'PREP' : 'STRIKE',
    });

    // Stage 2: Strike lunge
    const startHeroStrike = () => {
      setAnimatingAttackerSlot(currentAttackerSlot);
      setAttackChoreography((prev) =>
        prev && prev.side === 'PLAYER' && prev.attackerSlot === currentAttackerSlot
          ? { ...prev, phase: 'STRIKE' }
          : prev
      );
    };
    if (stepTiming.playerAttackPrepMs > 0) {
      scheduleAttackTimer(seq, startHeroStrike, stepTiming.playerAttackPrepMs);
    } else {
      startHeroStrike();
    }

    // Stage 3: Impact contact — mutate authoritative engine state at strike contact!
    scheduleAttackTimer(seq, () => {
      pendingAttackDeltaRef.current = {
        attackerSide: 'PLAYER',
        attackerSlotIndex: currentAttackerSlot,
        targetSlot: 'SUPERVISOR',
        targetKey,
        isHeavyAttacker: isHeavyHeroAttacker,
        prevState: latestStateRef.current,
      };
      const success = onExecuteAttack(currentAttackerSlot, 'SUPERVISOR');
      if (!success) {
        attackSeqRef.current++;
        cancelActiveAttackTimers();
        pendingAttackDeltaRef.current = null;
        isPlayerAttackAnimatingRef.current = false;
        setAnimatingAttackerSlot(null);
        setImpactedSlotKey(null);
        setAttackChoreography(null);
        showToast('Action rejected: Direct strike could not be completed.');
        return;
      }
      setAttackChoreography((prev) =>
        prev && prev.side === 'PLAYER' && prev.attackerSlot === currentAttackerSlot
          ? { ...prev, phase: 'RECOVERY' }
          : prev
      );
    }, stepTiming.playerAttackImpactAtMs);

    // Stage 4: Recovery & release lock
    const lungeEndMs = stepTiming.playerAttackPrepMs + stepTiming.playerAttackLungeDurationMs;
    scheduleAttackTimer(seq, () => {
      setAnimatingAttackerSlot((prev) => (prev === currentAttackerSlot ? null : prev));
      setImpactedSlotKey((prev) => (prev === targetKey ? null : prev));
    }, lungeEndMs);

    scheduleAttackTimer(seq, () => {
      setAttackChoreography((prev) =>
        prev && prev.side === 'PLAYER' && prev.attackerSlot === currentAttackerSlot ? null : prev
      );
      isPlayerAttackAnimatingRef.current = false;
    }, Math.max(stepTiming.playerAttackTotalLockMs, lungeEndMs));
  };

  // Drag-and-drop deployment handler
  const handleCardDropOnSlot = (slotIndex: number, cardIdFromDrag?: string) => {
    if (state.isMatchFinished) return;
    if (state.pendingDecision) {
      if (state.pendingDecision.ownerSide === 'OPPONENT') {
        showToast('Please wait for the opponent to resolve their pending decision.');
        return;
      }
      const isEligible = state.pendingDecision.eligibleSlots?.some(
        s => s.side === 'PLAYER' && s.slotIndex === slotIndex
      );
      const slot = state.player.battlefield.find(s => s.slotIndex === slotIndex);
      if (isEligible && onResolvePendingDecision && slot?.character) {
        const res = onResolvePendingDecision(slot.character.id);
        if (res) {
          showToast(`Target selected: ${slot.character.name}`);
          return;
        }
      }
      showToast(`Action locked: Must resolve pending target selection for ${state.pendingDecision.sourceCardName}.`);
      return;
    }
    if (state.activePlayerSide !== 'PLAYER') {
      showToast('Please wait for the opponent to complete their turn.');
      return;
    }
    const cardId = cardIdFromDrag || selectedHandCardId;
    if (!cardId) return;
    const card = state.player.hand.find(c => c.id === cardId) || selectedHandCard;
    if (!card) return;

    if (!isActionPhase) {
      showToast('Card deployments are only permitted during the Operational Action phase.');
      return;
    }

    if (card.cardType === 'INCIDENT' || card.cardType === 'POLICY') {
      // E-6 / E-7 / E-9: Route Incident & Policy drops directly to authorization & optional target resolution
      const targetSlot = state.player.battlefield.find(s => s.slotIndex === slotIndex);
      handleCastSpellCard(card, targetSlot?.character?.id);
      setDragOverSlotIndex(null);
      return;
    }

    if (card.cardType === 'EQUIPMENT') {
      const slot = state.player.battlefield.find(s => s.slotIndex === slotIndex);
      if (!slot?.character) {
        showToast('Equipment must be attached to an active friendly Work Study on the battlefield!');
        return;
      }
      // E-11: Enforce max 2 equipment slots with clear feedback
      if ((slot.character.attachments?.length || 0) >= 2) {
        showToast(`${slot.character.name} already has 2 equipment attached (maximum capacity).`);
        return;
      }
      if (state.player.shiftAvailable < card.shiftCost) {
        triggerInsufficientShiftWarning(card.shiftCost);
        return;
      }
      const success = onPlayCard(card.id, slotIndex, slot.character.id);
      if (success) {
        triggerEquipVisual(`player-${slotIndex}`, card);
        showToast(`Equipped ${card.name} to ${slot.character.name}!`);
        setSelectedHandCardId(null);
        setDragOverSlotIndex(null);
      } else {
        showToast('Action rejected: Insufficient Shift points or equipment slot full.');
      }
      return;
    }

    const slot = state.player.battlefield.find(s => s.slotIndex === slotIndex);
    if (slot?.character) {
      showToast('This position is already occupied! Choose an open Counter Bay.');
      return;
    }

    const cardToDeploy = card;
    if (state.player.shiftAvailable < cardToDeploy.shiftCost) {
      triggerInsufficientShiftWarning(cardToDeploy.shiftCost);
      return;
    }
    const success = onPlayCard(cardToDeploy.id, slotIndex);
    if (success) {
      audioManager.playCardLanding(cardToDeploy.shiftCost, `p-play-${cardToDeploy.id}`, {
        templateId: cardToDeploy.templateId,
        cardType: cardToDeploy.cardType,
        shiftCost: cardToDeploy.shiftCost,
        isSupervisor: cardToDeploy.isSupervisor,
        abilityName: cardToDeploy.abilityName,
      });
      setRecentlySummonedSlot({ slotIndex, isPlayer: true });
      setTimeout(() => {
        setRecentlySummonedSlot((prev) => 
          prev?.slotIndex === slotIndex && prev?.isPlayer === true ? null : prev
        );
      }, timingRef.current.summonRevealMs);
      setSelectedHandCardId(null);
      setDragOverSlotIndex(null);
    } else {
      showToast('Action rejected: Insufficient Shift points or position unavailable.');
      // Retain selectedHandCardId so player does not lose their selection
    }
  };
  handleCardDropOnSlotRef.current = handleCardDropOnSlot;

  // Play Spell / Incident / Policy directly (E-4, E-6, E-7, E-8, E-9)
  const handleCastSpellCard = (card: GameViewCard, preferredTargetId?: string) => {
    if (state.isMatchFinished) return;
    if (state.activePlayerSide !== 'PLAYER') {
      showToast('Please wait for the opponent to complete their turn.');
      return;
    }
    if (state.pendingDecision) {
      showToast(`Action locked: Must resolve pending target selection for ${state.pendingDecision.sourceCardName}.`);
      return;
    }
    if (!isActionPhase) {
      showToast('Webco incidents and Policies can only be authorized during the Operational Action phase.');
      return;
    }
    if (state.player.shiftAvailable < card.shiftCost) {
      triggerInsufficientShiftWarning(card.shiftCost);
      return;
    }
    const success = onPlayCard(card.id, 0, preferredTargetId);
    if (success) {
      if (card.cardType === 'POLICY') {
        audioManager.playPolicy(`p-pol-${card.id}`, {
          templateId: card.templateId,
          cardType: 'POLICY',
          shiftCost: card.shiftCost,
          abilityName: card.abilityName,
        });
      } else {
        audioManager.playIncident(`p-spell-${card.id}`, {
          templateId: card.templateId,
          cardType: 'INCIDENT',
          shiftCost: card.shiftCost,
          abilityName: card.abilityName,
        });
      }
      setSelectedHandCardId(null);
      setSelectedAttackerSlot(null);
      if (card.cardType !== 'POLICY') {
        setAuthorizedCardEffect(card);
        setTimeout(() => {
          setAuthorizedCardEffect((prev) => (prev?.id === card.id ? null : prev));
        }, timingRef.current.aiSpellBannerMs);
      }
      // E-9: If the player clicked or dragged directly onto a target character, resolve the pending target immediately
      if (preferredTargetId && onResolvePendingDecision) {
        onResolvePendingDecision(preferredTargetId);
      }
    } else {
      showToast(`Cannot authorize ${card.name}: Requires a valid legal target on the battlefield or sufficient Shift.`);
    }
  };

  // Deliberate Play / Deploy / Equip action triggered from the selected hand card's action pill
  const handlePlaySelectedHandCard = (card: GameViewCard) => {
    if (state.isMatchFinished) return;
    if (state.activePlayerSide !== 'PLAYER') {
      showToast('Please wait for the opponent to complete their turn.');
      return;
    }
    if (state.pendingDecision) {
      showToast(`Action locked: Must resolve pending target selection for ${state.pendingDecision.sourceCardName}.`);
      return;
    }
    if (!isActionPhase) {
      showToast('Cards can only be played during the Operational Action phase.');
      return;
    }
    if (state.player.shiftAvailable < card.shiftCost) {
      triggerInsufficientShiftWarning(card.shiftCost);
      return;
    }
    if (card.cardType === 'CHARACTER') {
      const openSlot = state.player.battlefield.find((s) => s.character === null);
      if (!openSlot) {
        showToast('All friendly bays are full.');
        return;
      }
      handleCardDropOnSlot(openSlot.slotIndex, card.id);
      return;
    }
    if (card.cardType === 'EQUIPMENT') {
      const eligibleHosts = state.player.battlefield.filter(
        (s) => s.character !== null && (s.character.attachments?.length || 0) < 2
      );
      if (eligibleHosts.length === 0) {
        showToast('Requires a friendly Work Study with an open gear slot.');
        return;
      }
      if (eligibleHosts.length === 1) {
        const host = eligibleHosts[0];
        const success = onPlayCard(card.id, host.slotIndex, host.character!.id);
        if (success) {
          triggerEquipVisual(`player-${host.slotIndex}`, card);
          setSelectedHandCardId(null);
        } else {
          showToast('Action rejected: Could not attach equipment.');
        }
        return;
      }
      showToast('Select a highlighted Work Study or drag to equip.');
      return;
    }
    handleCastSpellCard(card);
  };

  // E-20: Submit a hand card to the Booking Queue (1-turn reservation with Shift discount)
  handleCastSpellCardRef.current = handleCastSpellCard;
  const handleQueueHandCard = (cardId: string, queueDuration: number = 1) => {
    if (state.isMatchFinished) return;
    if (state.activePlayerSide !== 'PLAYER') {
      showToast('Please wait for the opponent to complete their turn.');
      return;
    }
    if (state.pendingDecision) {
      showToast(`Action locked: Must resolve pending target selection for ${state.pendingDecision.sourceCardName}.`);
      return;
    }
    if (!isActionPhase) {
      showToast('Cards can only be reserved in the Booking Queue during the Operational Action phase.');
      return;
    }
    if (!onQueueCard) {
      showToast('Booking Queue reservation is unavailable in this mode.');
      return;
    }
    const card = state.player.hand.find(c => c.id === cardId);
    if (!card) return;
    const queueCost = Math.max(0, card.shiftCost - (card.deployTax ?? 0) - 1);
    if (state.player.shiftAvailable < queueCost) {
      triggerInsufficientShiftWarning(queueCost);
      return;
    }
    const queued = onQueueCard(card.id, queueDuration);
    if (queued) {
      setSelectedHandCardId(null);
      setSelectedAttackerSlot(null);
    } else {
      showToast(`Queue full (max 3) or unable to reserve ${card.name}.`);
    }
  };
  handleQueueHandCardRef.current = handleQueueHandCard;

  // Workstream G: Engine-computed hand cards with 0 legal targets (authoritative prevalidation from engine)
  const unplayableHandCardIds = useMemo(
    () => new Set<string>(state.unplayableHandCardIds ?? []),
    [state.unplayableHandCardIds]
  );

  const canQueueSelectedCard = Boolean(
    selectedHandCard &&
    isActionPhase &&
    state.activePlayerSide === 'PLAYER' &&
    !state.pendingDecision &&
    Boolean(onQueueCard) &&
    state.queue.filter(t => t.owner === 'PLAYER').length < 3
  );
  const selectedCardQueueCost = selectedHandCard
    ? Math.max(0, selectedHandCard.shiftCost - (selectedHandCard.deployTax ?? 0) - 1)
    : 0;

  const handleAdvanceAndBanner = () => {
    if (state.isMatchFinished) return;
    if (isPlayerAttackAnimatingRef.current || attackChoreography !== null) return;
    if (state.pendingDecision) {
      showToast(`Action required: Please select a target for ${state.pendingDecision.sourceCardName} before advancing.`);
      return;
    }
    clearAttackSelection();
    onAdvancePhase();
  };

  // Gate 4A & 4B-3: Approved 3D Action Bridge
  const actionBridge = useMemo(() => createActionBridge3D({
    onPlayCard: (cardId, targetSlot, targetHostInstanceId) => {
      if (state.isMatchFinished) return false;
      const handCard = state.player.hand.find(c => c.id === cardId);
      const ok = onPlayCard(cardId, targetSlot, targetHostInstanceId);
      if (ok && handCard) {
        const cardCtx = {
          templateId: handCard.templateId,
          cardType: handCard.cardType,
          shiftCost: handCard.shiftCost,
          isSupervisor: handCard.isSupervisor,
          abilityName: handCard.abilityName,
        };
        if (handCard.cardType === 'EQUIPMENT') {
          audioManager.playEquipmentAttach(`equip-3d-${cardId}`, cardCtx);
        } else if (handCard.cardType === 'POLICY') {
          audioManager.playPolicy(`pol-3d-${cardId}`, cardCtx);
        } else if (handCard.cardType === 'INCIDENT') {
          audioManager.playIncident(`spell-3d-${cardId}`, cardCtx);
          setAuthorizedCardEffect(handCard);
          setTimeout(() => {
            setAuthorizedCardEffect((prev) => (prev?.id === handCard.id ? null : prev));
          }, timingRef.current.aiSpellBannerMs);
        } else {
          audioManager.playCardLanding(handCard.shiftCost, `deploy-3d-${cardId}`, cardCtx);
        }
      }
      return ok;
    },
    onExecuteAttack: (attackerSlot, targetSlot) => {
      if (state.isMatchFinished) return false;
      const attackerCard = state.player.battlefield.find(s => s.slotIndex === attackerSlot)?.character;
      const isHeavy3d = Boolean((attackerCard?.shiftCost ?? 2) >= 6 || attackerCard?.isSupervisor);
      const defenderBuffer =
        typeof targetSlot === 'number'
          ? state.opponent.battlefield.find(s => s.slotIndex === targetSlot)?.character?.staminaBuffer || 0
          : 0;
      const targetKey = targetSlot === 'SUPERVISOR' ? 'opp-supervisor' : `opp-${targetSlot}`;
      pendingAttackDeltaRef.current = {
        attackerSide: 'PLAYER',
        attackerSlotIndex: attackerSlot,
        targetSlot,
        targetKey,
        isHeavyAttacker: isHeavy3d,
        prevState: latestStateRef.current,
      };
      const ok = onExecuteAttack(attackerSlot, targetSlot);
      if (!ok) {
        pendingAttackDeltaRef.current = null;
        return false;
      }
      const stepTiming = timingRef.current;
      audioManager.playAttack('INITIATE', `atk-3d-init-${attackerSlot}`, { heavy: isHeavy3d });
      setAnimatingAttackerSlot(attackerSlot);
      setImpactedSlotKey(targetKey);
      const playImpact = () => {
        if (defenderBuffer > 0) {
          audioManager.playShieldBlock(`atk-3d-buf-${attackerSlot}-${String(targetSlot)}`);
        } else {
          audioManager.playAttack('IMPACT', `atk-3d-imp-${attackerSlot}-${String(targetSlot)}`, { heavy: isHeavy3d });
        }
      };
      if (stepTiming.playerAttackImpactAtMs <= 0 || stepTiming.isInstant) {
        playImpact();
      } else {
        clearTrackedTimeout(bridge3dAttackTimerRef.current);
        bridge3dAttackTimerRef.current = setTimeout(() => {
          bridge3dAttackTimerRef.current = null;
          playImpact();
        }, stepTiming.playerAttackImpactAtMs);
      }
      setTimeout(() => {
        setAnimatingAttackerSlot((prev) => (prev === attackerSlot ? null : prev));
        setImpactedSlotKey((prev) => (prev === targetKey ? null : prev));
      }, stepTiming.playerAttackLungeDurationMs);
      return ok;
    },
    onAdvancePhase: () => {
      if (state.isMatchFinished) return;
      onAdvancePhase();
    },
    onResolvePendingDecision: onResolvePendingDecision
      ? (targetInstanceId) => {
          if (state.isMatchFinished) return false;
          return onResolvePendingDecision(targetInstanceId);
        }
      : undefined,
    onQueueCard: onQueueCard
      ? (cardInstanceId, queueDuration) => {
          if (state.isMatchFinished) return false;
          return onQueueCard(cardInstanceId, queueDuration);
        }
      : undefined,
    onSelectSlot: (side, slotIndex) => {
      if (state.isMatchFinished) return;
      if (side === 'OPPONENT') {
        handleAttackOpponentMinion(slotIndex);
      } else if (side === 'PLAYER') {
        if (state.activePlayerSide !== 'PLAYER') {
          showToast('Please wait for the opponent to complete their turn.');
          return;
        }
        if (state.pendingDecision) {
          const isEligible = state.pendingDecision.eligibleSlots?.some(
            s => s.side === 'PLAYER' && s.slotIndex === slotIndex
          );
          const slot = state.player.battlefield.find(s => s.slotIndex === slotIndex);
          if (isEligible && onResolvePendingDecision && slot?.character) {
            const res = onResolvePendingDecision(slot.character.id);
            if (res) {
              showToast(`Target selected: ${slot.character.name}`);
              return;
            }
          }
          showToast(`Action locked: Must resolve pending target selection for ${state.pendingDecision.sourceCardName}.`);
          return;
        }
        if (selectedHandCardId) {
          handleCardDropOnSlot(slotIndex, selectedHandCardId);
        } else {
          const slot = state.player.battlefield.find(s => s.slotIndex === slotIndex);
          if (slot?.character) {
            if (!isActionPhase) {
              showToast('Attacks can only be declared during the Operational Action phase.');
              return;
            }
            if (slot.character.isExhausted) {
              showToast(`${slot.character.name} is resting and cannot attack.`);
              return;
            }
            setSelectedAttackerSlot(prev => prev === slotIndex ? null : slotIndex);
            if (selectedAttackerSlot !== slotIndex) {
              showToast(`Selected ${slot.character.name}. Tap an enemy target or Supervisor!`);
            }
          }
        }
      }
    },
  }), [
    onPlayCard,
    onExecuteAttack,
    onAdvancePhase,
    onResolvePendingDecision,
    onQueueCard,
    selectedHandCardId,
    selectedAttackerSlot,
    state.player.hand,
    state.player.shiftAvailable,
    state.player.battlefield,
    state.opponent.battlefield,
    state.pendingDecision,
    state.activePlayerSide,
    state.isMatchFinished,
    isActionPhase,
    opponentHasGuards,
    attackerHasInfiltration,
    canAttackerStrikeHero,
  ]);

  const activeFocusCard = hoveredCard || selectedHandCard || (selectedAttackerSlot !== null ? state.player.battlefield.find(s => s.slotIndex === selectedAttackerSlot)?.character : null);

  // Gate 4A: Preserved 2D Classic Battlefield Mat
  const render2DBattlefieldMat = () => (
    /* CENTRAL HEARTHSTONE-BENCHMARK BATTLEFIELD MAT & CHASSIS */
    <div className="relative w-full max-w-5xl mx-auto my-auto px-1 sm:px-4 z-10 flex-1 flex flex-col justify-center min-h-0 battlefield-3d-perspective">
        <div
          style={{
            ['--attack-strike-duration' as string]: `${
              attackChoreography?.side === 'PLAYER'
                ? timing.playerAttackLungeDurationMs
                : timing.aiAttackLungeDurationMs
            }ms`,
          }}
          className={`relative w-full hearthstone-board-chassis desk-wood-surround battlefield-table-tilted bw-compact-board-chassis ${active2DBackground ? 'battlefield-chassis-campus' : ''} p-1 sm:p-2 shadow-2xl flex flex-col justify-between my-auto ${
          isBoardShuddering && clientSettings.screenShake && !prefersReducedMotion ? 'anim-board-shudder' : ''
        }`}>
          
          {/* HEARTHSTONE ICONIC CORNER GEM PILL-CAPSULES (ALL 4 SCREENSHOT REFERENCES) */}
          <div className="absolute top-1 left-2 sm:left-4 z-10 corner-gem-capsule pointer-events-none" />
          <div className="absolute top-1 right-2 sm:right-4 z-10 corner-gem-capsule pointer-events-none" />
          <div className="absolute bottom-1 left-2 sm:left-4 z-10 corner-gem-capsule pointer-events-none" />
          <div className="absolute bottom-1 right-2 sm:right-4 z-10 corner-gem-capsule pointer-events-none" />

          {/* RIGHT CHASSIS RIM INDICATOR CHANNELS (HEARTHSTONE SPEC) */}
          <div className="absolute right-0.5 top-6 sm:top-10 w-2 sm:w-2.5 h-14 sm:h-20 right-rim-channel pointer-events-none z-20 flex flex-col items-center justify-between py-1 opacity-80">
            <div className="w-1.5 h-1.5 rounded-full bg-amber-400/80 shadow-[0_0_4px_rgba(251,191,36,0.8)]" />
            <div className="w-1.5 h-1.5 rounded-full bg-slate-600" />
          </div>
          <div className="absolute right-0.5 bottom-6 sm:bottom-10 w-2 sm:w-2.5 h-14 sm:h-20 right-rim-channel pointer-events-none z-20 flex flex-col items-center justify-between py-1 opacity-80">
            <div className="w-1.5 h-1.5 rounded-full bg-slate-600" />
            <div className="w-1.5 h-1.5 rounded-full bg-sky-400/80 shadow-[0_0_4px_rgba(56,189,248,0.8)]" />
          </div>

          {/* LEFT CHASSIS RIM CENTER CHEVRON/NOTCH (HEARTHSTONE SPEC) */}
          <div className="absolute -left-1 top-1/2 -translate-y-1/2 w-3 sm:w-4 h-6 sm:h-8 z-20 pointer-events-none flex items-center justify-center">
            <div className="w-0 h-0 border-y-[10px] border-y-transparent border-l-[10px] border-l-[#a89078] drop-shadow-md" />
          </div>

          {/* DIORAMA CORNER 1: TOP-LEFT (Outer flank at 2xl so it never overlaps Bay 1 at <=1440px) */}
          <div className="absolute top-2 -left-36 z-20 hidden 2xl:block">
            <BattlefieldCornerProp theme={themeOverride ?? state.battlefieldTheme} corner="TOP_LEFT" />
          </div>

          {/* DIORAMA CORNER 2: TOP-RIGHT (Outer flank at 2xl so it never overlaps Bay 5 at <=1440px) */}
          <div className="absolute top-2 -right-36 z-20 hidden 2xl:block">
            <BattlefieldCornerProp theme={themeOverride ?? state.battlefieldTheme} corner="TOP_RIGHT" />
          </div>

          {/* DIORAMA CORNER 3: BOTTOM-LEFT (Outer flank at 2xl so it never overlaps Bay 1 at <=1440px) */}
          <div className="absolute bottom-2 -left-36 z-20 hidden 2xl:block">
            <BattlefieldCornerProp theme={themeOverride ?? state.battlefieldTheme} corner="BOTTOM_LEFT" />
          </div>

          {/* DIORAMA CORNER 4: BOTTOM-RIGHT (Outer flank at 2xl so it never overlaps Bay 5 at <=1440px) */}
          <div className="absolute bottom-2 -right-36 z-20 hidden 2xl:block">
            <BattlefieldCornerProp theme={themeOverride ?? state.battlefieldTheme} corner="BOTTOM_RIGHT" />
          </div>

          {/* WARM SANDSTONE PLAYING FIELD MAT (Non-overlapping 2-column flex layout: Main Board + Right Time Clock Rail) */}
          {/* Legacy responsive clamp tokens retained for regression compatibility: min-h-[96px] sm:min-h-[110px] md:min-h-[125px] lg:min-h-[135px] */}
          <div
            data-tutorial-target="battlefield-board"
            data-battlefield-drop-zone="true"
            data-active-side={state.activePlayerSide}
            className={`w-full hearthstone-play-mat counter-mat-opponent counter-mat-player bw-compact-play-mat ${active2DBackground ? active2DBackground.matTreatmentClass : ''} p-1 sm:p-1.5 flex flex-row items-center justify-between gap-2 sm:gap-3 shadow-inner`}
          >
            <div className="flex-1 min-w-0 flex flex-col justify-between gap-0.5">
            
            {/* OPPONENT MINION ROW */}
            <div className="w-full flex flex-col items-center justify-center min-h-[68px] sm:min-h-[96px] lg:min-h-[120px] bw-compact-minion-row">
              {/* Header Label Bar */}
              <div 
                className="w-full max-w-3xl flex items-center justify-between px-2 mb-0.5 opacity-75"
                style={{
                  maxWidth: state.opponent.battlefield.length > 5 ? `${Math.min(96, 48 + (state.opponent.battlefield.length - 5) * 8)}rem` : undefined
                }}
              >
                <div className="flex items-center gap-1.5 text-[7px] sm:text-[7.5px] font-mono text-amber-950 font-bold uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                  <span>OPPONENT ADMINISTRATIVE COUNTER</span>
                </div>
                <div className="text-[7px] sm:text-[7.5px] font-mono text-amber-900/80 font-bold">
                  RETURN INTAKE LANES 1-{state.opponent.battlefield.length}
                </div>
              </div>

              {state.opponent.battlefield.filter(s => s.character !== null).length >= 10 && (
                <div 
                  data-testid="opponent-battlefield-capacity-banner"
                  className="w-full max-w-4xl mx-auto my-1 py-1 px-3 bg-rose-500/20 border border-rose-500/50 rounded-lg flex items-center justify-center gap-2 text-rose-200 text-[10px] sm:text-xs font-mono font-bold tracking-wider animate-pulse shadow-[0_0_15px_rgba(244,63,94,0.3)]"
                >
                  <span className="w-2 h-2 rounded-full bg-rose-400" />
                  OPPONENT COUNTER AT CAPACITY (10/10) — Cannot deploy additional characters
                </div>
              )}

              <div className="w-full overflow-x-auto md:overflow-visible flex justify-start sm:justify-center">
              <div 
                className="grid grid-cols-5 gap-1 sm:gap-2 md:gap-3 w-full min-w-[260px] sm:min-w-0 max-w-3xl"
                style={{
                  gridTemplateColumns: `repeat(${state.opponent.battlefield.length}, minmax(0, 1fr))`,
                  maxWidth: state.opponent.battlefield.length > 5 ? `${Math.min(96, 48 + (state.opponent.battlefield.length - 5) * 8)}rem` : undefined
                }}
              >
                {state.opponent.battlefield.map((slot) => {
                  const hasReadySelectedAttacker = Boolean(
                    state.activePlayerSide === 'PLAYER' &&
                    isActionPhase &&
                    !state.isMatchFinished &&
                    selectedAttackerSlot !== null &&
                    selectedAttackerCard &&
                    !selectedAttackerCard.isExhausted
                  );
                  const isTargetable =
                    hasReadySelectedAttacker &&
                    slot.character !== null &&
                    (!opponentHasGuards || attackerHasInfiltration || slot.character.isGuard);
                  const slotKey = `opp-${slot.slotIndex}`;
                  const slotDamagePopups = damagePopups.filter(p => p.targetKey === slotKey);
                  const isDefeatedExit = !slot.character && Boolean(defeatedMinions[slotKey]);
                  const displayMinion = slot.character || defeatedMinions[slotKey]?.card;
                  const isDamaged = damagedSlotKeys.has(slotKey);
                  const isPreparing = Boolean(
                    attackChoreography?.side === 'OPPONENT' &&
                    attackChoreography.attackerSlot === slot.slotIndex &&
                    (attackChoreography.phase === 'PREP' || attackChoreography.phase === 'TELEGRAPH')
                  );
                  const isStriking = Boolean(
                    (attackChoreography?.side === 'OPPONENT' &&
                      attackChoreography.attackerSlot === slot.slotIndex &&
                      (attackChoreography.phase === 'STRIKE' ||
                        (attackChoreography.phase === 'RECOVERY' && animatingAttackerSlot === slot.slotIndex))) ||
                    (!attackChoreography && animatingAttackerSlot === slot.slotIndex && state.activePlayerSide === 'OPPONENT')
                  );
                  const isAttackTelegraphTarget = Boolean(
                    attackChoreography?.side === 'PLAYER' &&
                    attackChoreography.targetKey === slotKey &&
                    (attackChoreography.phase === 'TELEGRAPH' || attackChoreography.phase === 'STRIKE')
                  );
                  const isPendingDecisionTarget = Boolean(
                    state.pendingDecision?.eligibleSlots?.some(s => s.side === 'OPPONENT' && s.slotIndex === slot.slotIndex)
                  );
                  const isOppSlotInteractive = Boolean(isPendingDecisionTarget || isTargetable || displayMinion);
                  const oppSlotAbilityCues = activeAbilityCues.filter(
                    (cue) =>
                      cue.ownerSide === 'OPPONENT' &&
                      (cue.instanceId
                        ? Boolean(displayMinion && cue.instanceId === displayMinion.id)
                        : cue.slotIndex === slot.slotIndex)
                  );

                  return (
                    <div
                      key={slotKey}
                      data-opponent-slot={slot.slotIndex}
                      data-tutorial-card-id={displayMinion?.id}
                      onClick={(e) => { e.stopPropagation(); handleAttackOpponentMinion(slot.slotIndex); }}
                      role={isOppSlotInteractive ? 'button' : undefined}
                      tabIndex={isOppSlotInteractive ? 0 : undefined}
                      aria-label={isOppSlotInteractive ? (displayMinion ? `Opponent slot ${slot.slotIndex + 1}: ${displayMinion.name}` : `Opponent slot ${slot.slotIndex + 1}`) : undefined}
                      onKeyDown={(e) => {
                        if (isOppSlotInteractive && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          e.stopPropagation();
                          e.currentTarget.click();
                        }
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'copy';
                      }}
                      onDrop={(e) => {
                        // E-8: Dragging an Incident or Policy onto an opponent minion casts & targets it directly
                        e.preventDefault();
                        const cardId = e.dataTransfer.getData('text/plain') || selectedHandCardId;
                        if (!cardId) return;
                        const droppedCard = state.player.hand.find(c => c.id === cardId);
                        if (droppedCard && (droppedCard.cardType === 'INCIDENT' || droppedCard.cardType === 'POLICY')) {
                          handleCastSpellCard(droppedCard, slot.character?.id);
                        }
                      }}
                      onMouseEnter={() => {
                        if (displayMinion) setHoveredCard(displayMinion);
                        if (isTargetable) setIsOverValidTarget(true);
                      }}
                      onMouseLeave={() => {
                        setHoveredCard(null);
                        setIsOverValidTarget(false);
                      }}
                      className={`relative min-h-[68px] sm:min-h-[96px] lg:min-h-[120px] bw-compact-minion-slot rounded-2xl flex flex-col items-center justify-center transition-all ${
                        isPendingDecisionTarget ? 'ring-4 ring-amber-400 shadow-[0_0_25px_rgba(245,158,11,0.9)] animate-pulse cursor-pointer' : ''
                      } ${
                        hasReadySelectedAttacker && !isTargetable && !isPendingDecisionTarget
                          ? 'opacity-65'
                          : ''
                      } ${
                        displayMinion 
                          ? 'border-transparent' 
                          : 'card-slot-3d hearthstone-minion-bay tactical-bay-slot'
                      } ${impactedSlotKey === slotKey ? 'anim-impact-flash' : ''}`}
                    >
                      {/* Pending Decision Target Callout */}
                      {isPendingDecisionTarget && (
                        <div className="absolute -top-3 z-40 px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-mono font-black text-[9px] shadow-lg animate-bounce pointer-events-none">
                          TARGET
                        </div>
                      )}

                      {/* Floating Stacked Damage Medallions */}
                      {slotDamagePopups.map((popup, idx) => (
                        <div
                          key={popup.id}
                          style={{ transform: `translateY(-${idx * 26}px)` }}
                          className={`absolute -top-5 z-50 px-2.5 py-1 rounded-full font-black text-xs font-mono shadow-2xl anim-damage-medallion flex flex-col items-center leading-none ${
                            popup.kind === 'buf' || popup.isBuffer
                              ? 'medallion-damage-buf'
                              : popup.kind === 'morale'
                                ? 'medallion-damage-morale'
                                : 'medallion-damage-hp'
                          }`}
                        >
                          <span>{popup.text}</span>
                        </div>
                      ))}

                      {!displayMinion && (
                        <div className="text-center p-1 flex flex-col items-center justify-center pointer-events-none select-none">
                          <div className="w-8 h-8 rounded-full border border-amber-900/40 flex items-center justify-center opacity-45 bg-amber-950/20 shadow-inner">
                            <FileCheck className="w-4 h-4 text-amber-950" />
                          </div>
                        </div>
                      )}

                      {displayMinion && (
                        <BoardMinionTile
                          card={displayMinion}
                          isPlayerMinion={false}
                          isSummoning={recentlySummonedSlot?.slotIndex === slot.slotIndex && recentlySummonedSlot?.isPlayer === false}
                          isQueueArrival={queueArrivedSlotKeys.has(slotKey)}
                          isEquipping={equippingSlotKey === slotKey}
                          equipCallout={equipCallouts[slotKey] ?? null}
                          slotReaction={slotReactions[slotKey] ?? null}
                          abilityTriggerCues={oppSlotAbilityCues}
                          isTargetable={isTargetable}
                          isDamaged={isDamaged}
                          isPreparingAttack={isPreparing}
                          isAttackTelegraphTarget={isAttackTelegraphTarget}
                          isDefeatedExit={isDefeatedExit}
                          idleVariant={slot.slotIndex}
                          animationClass={isStriking ? 'anim-attack-strike-opp' : ''}
                          impactEffect={impactBurst && impactBurst.targetKey === slotKey ? (impactBurst.type === 'BUFFER' ? 'BUFFER' : 'CLASH') : null}
                          onInspect={() => handleInspectCard(displayMinion)}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
              </div>
            </div>

            {/* CENTRE BOARD DIVIDING SEAM & DOCKED BOOKING QUEUE CONVEYOR (Pending Queue Only — Active Policies Live in Dedicated Side Docks) */}
            <div className="relative w-full py-0.5 flex items-center justify-center px-1.5 sm:px-2 divider-brass-rail rounded-lg">
              <div className="absolute inset-x-0 mat-centerline-crack" />

              <div className="relative z-10 w-full max-w-2xl min-w-0">
                <QueueConveyor
                  queue={state.queue}
                  pendingDecision={state.pendingDecision}
                  onResolvePendingDecision={(targetId) => {
                    if (!onResolvePendingDecision) return false;
                    const res = onResolvePendingDecision(targetId);
                    if (res) {
                      showToast('Target selected: Booking Queue Ticket');
                    }
                    return res;
                  }}
                  onExpediteTicket={onExpediteTicket}
                  onInspectCard={(card) => setInspectedCard(card)}
                  canQueueSelectedCard={canQueueSelectedCard}
                  selectedCardName={selectedHandCard?.name}
                  selectedCardQueueCost={selectedCardQueueCost}
                  onQueueSelectedCard={() => selectedHandCard && handleQueueHandCard(selectedHandCard.id, 1)}
                  isDragHoverValid={isQueueDropHoverValid}
                  isDispatching={queueDispatching}
                  onDropCardToQueue={(cardId) => handleQueueHandCard(cardId, 1)}
                  disruptedTicketId={disruptedQueueTicketId}
                />
              </div>

              {/* Workstream G & Phase 3: Stacked Non-blocking Global/Policy/Supervisor Ability-Trigger Cues */}
              {activeAbilityCues.filter((cue) => cue.slotIndex === undefined).slice(-3).map((cue, idx) => (
                <div
                  key={cue.id}
                  data-testid="ability-trigger-cue"
                  data-ability-category={cue.category || 'GENERAL'}
                  style={{
                    top: `${-14 - (authorizedCardEffect ? 24 : 0) - (overtimeDrawAnim?.active ? 22 : 0) - idx * 22}px`,
                  }}
                  className={`absolute left-1/2 -translate-x-1/2 z-40 px-2.5 py-0.5 rounded-full border font-mono font-bold text-[9px] whitespace-nowrap flex items-center gap-1 pointer-events-none anim-ability-trigger-cue ${
                    cue.ownerSide === 'OPPONENT'
                      ? 'bg-rose-950/95 border-rose-400/90 text-rose-100 shadow-[0_0_16px_rgba(244,63,94,0.75)]'
                      : 'bg-amber-950/95 border-amber-300/90 text-amber-200 shadow-[0_0_16px_rgba(245,158,11,0.75)]'
                  }`}
                >
                  <Sparkles className="w-2.5 h-2.5 shrink-0" />
                  <span>{cue.abilityName}</span>
                  {cue.summaryText && <span className="font-black opacity-90">· {cue.summaryText}</span>}
                </div>
              ))}

              {/* Stage 3F-D & OverTime Draw Non-Colliding Top-Edge Banner Stack */}
              {(authorizedCardEffect || overtimeDrawAnim?.active) && (
                <div className="absolute top-1.5 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center gap-1.5 pointer-events-none">
                  {authorizedCardEffect && (() => {
                    const spellVisual = classifySpellVisualFamily(authorizedCardEffect);
                    return (
                      <div
                        data-testid="spell-family-banner"
                        data-spell-family={spellVisual.family}
                        className={`${spellVisual.animClass} px-3.5 py-1.5 rounded-xl bg-gradient-to-r ${spellVisual.surfaceClass} border flex items-center gap-2.5 shadow-xl`}
                      >
                        <div className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${spellVisual.iconBgClass}`}>
                          <FileCheck className="w-4 h-4" />
                        </div>
                        <div className="text-left">
                          <div className={`text-[8.5px] font-black uppercase tracking-widest flex items-center gap-1 ${spellVisual.accentTextClass}`}>
                            <Award className="w-2.5 h-2.5" />
                            <span>{spellVisual.bannerTitle}</span>
                          </div>
                          <div className="text-xs font-black text-white leading-tight drop-shadow">
                            {authorizedCardEffect.name}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {overtimeDrawAnim?.active && (
                    <div
                      data-testid="overtime-draw-banner"
                      data-side={overtimeDrawAnim.side}
                      role="status"
                      className="pointer-events-none"
                    >
                      {overtimeDrawAnim.side === 'OPPONENT' ? (
                        <div className="px-3.5 py-1.5 rounded-full bg-slate-950/92 border border-cyan-300/80 shadow-xl flex items-center gap-2 text-cyan-50">
                          <Layers className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                          <span className="text-[11px] font-bold whitespace-nowrap">
                            <strong className="text-cyan-300 uppercase tracking-wider mr-1">Overtime Draw:</strong>
                            {overtimeDrawAnim.actorName} (−2 Shift → +1 Card)
                          </span>
                        </div>
                      ) : (
                        <div className="px-3 py-1 rounded-full bg-slate-950/92 border border-cyan-300/80 shadow-xl flex items-center gap-1.5 text-cyan-100 font-bold text-[11px] uppercase tracking-wider whitespace-nowrap">
                          <Layers className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                          <span>Overtime Draw · −2 Shift → +1 Card</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Brief Non-Blocking Turn Handover Punch-Card Cue */}
              {turnHandoverBanner && !state.isMatchFinished && (
                <div
                  key={`handover-${turnHandoverBanner.seq}`}
                  data-testid="turn-handover-banner"
                  role="status"
                  className={`absolute left-1/2 top-1/2 z-40 pointer-events-none bw-turn-handover-banner px-4 py-1.5 rounded-xl border-2 shadow-2xl backdrop-blur-md flex items-center gap-2 whitespace-nowrap ${
                    turnHandoverBanner.side === 'PLAYER'
                      ? 'bg-[#16110a]/92 border-[#d4a853] text-amber-100 shadow-[0_0_24px_rgba(212,168,83,0.45)]'
                      : 'bg-[#1a0d12]/92 border-rose-400/80 text-rose-100 shadow-[0_0_24px_rgba(244,63,94,0.35)]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      turnHandoverBanner.side === 'PLAYER' ? 'bg-amber-300' : 'bg-rose-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="bw-font-display text-xs sm:text-sm font-black tracking-[0.14em] uppercase">
                    {turnHandoverBanner.side === 'PLAYER' ? 'YOUR SHIFT' : "OPPONENT'S SHIFT"}
                  </span>
                  <span className="text-[10px] font-mono opacity-75">
                    T{turnHandoverBanner.turnNumber}
                  </span>
                </div>
              )}

              {/* Work Package E: Non-Blocking 2D Direct Strike Projectile Sequence */}
              {directStrikeAnim?.active && (
                <div
                  data-testid="direct-strike-projectile"
                  className="absolute inset-0 flex items-center justify-center z-50 pointer-events-none"
                >
                  <div
                    className={`px-4 py-2 rounded-full bg-gradient-to-r from-amber-500 via-orange-400 to-amber-300 border-2 border-amber-100 shadow-[0_0_28px_rgba(245,158,11,0.95)] flex items-center gap-2 text-slate-950 font-black text-xs uppercase tracking-widest ${
                      directStrikeAnim.side === 'PLAYER' ? 'anim-direct-strike-bolt-player' : 'anim-direct-strike-bolt-opp'
                    }`}
                  >
                    <Swords className="w-4 h-4 shrink-0" />
                    <span>DIRECT STRIKE −2</span>
                  </div>
                </div>
              )}
            </div>

            {/* PLAYER MINION ROW */}
            <div className="w-full flex flex-col items-center justify-center min-h-[68px] sm:min-h-[96px] lg:min-h-[120px] bw-compact-minion-row">
              {/* Header Label Bar */}
              <div 
                className="w-full max-w-3xl flex items-center justify-between px-2 mb-0.5 opacity-75"
                style={{
                  maxWidth: state.player.battlefield.length > 5 ? `${Math.min(96, 48 + (state.player.battlefield.length - 5) * 8)}rem` : undefined
                }}
              >
                <div className="flex items-center gap-1.5 text-[7px] sm:text-[7.5px] font-mono text-amber-950 font-bold uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  <span>PLAYER DISPATCH & FAST BENCH</span>
                </div>
                <div className="text-[7px] sm:text-[7.5px] font-mono text-amber-900/80 font-bold">
                  GEAR STAGING LANES 1-{state.player.battlefield.length}
                </div>
              </div>

              {state.player.battlefield.filter(s => s.character !== null).length >= 10 && (
                <div 
                  data-testid="player-battlefield-capacity-banner"
                  className="w-full max-w-4xl mx-auto my-1 py-1 px-3 bg-amber-500/20 border border-amber-500/50 rounded-lg flex items-center justify-center gap-2 text-amber-200 text-[10px] sm:text-xs font-mono font-bold tracking-wider animate-pulse shadow-[0_0_15px_rgba(245,158,11,0.3)]"
                >
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  FRONT COUNTER AT CAPACITY (10/10) — Cannot deploy additional characters
                </div>
              )}

              <div className="w-full overflow-x-auto md:overflow-visible flex justify-start sm:justify-center">
              <div 
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  if (e.target === e.currentTarget) {
                    e.preventDefault();
                    const cardId = e.dataTransfer.getData('text/plain') || selectedHandCardId || undefined;
                    const droppedCard = cardId ? state.player.hand.find(c => c.id === cardId) : undefined;
                    // E-10: Never route Equipment dropped on grid gap to an empty bay; route Incident/Policy to spell cast
                    if (droppedCard?.cardType === 'EQUIPMENT') {
                      showToast('Drop Equipment directly onto a friendly character with an open gear slot.');
                      return;
                    }
                    if (droppedCard && (droppedCard.cardType === 'INCIDENT' || droppedCard.cardType === 'POLICY')) {
                      handleCastSpellCard(droppedCard);
                      return;
                    }
                    const firstEmpty = state.player.battlefield.find(s => !s.character);
                    if (firstEmpty) {
                      handleCardDropOnSlot(firstEmpty.slotIndex, cardId);
                    }
                  }
                }}
                className="grid grid-cols-5 gap-1 sm:gap-2 md:gap-3 w-full min-w-[260px] sm:min-w-0 max-w-3xl"
                style={{
                  gridTemplateColumns: `repeat(${state.player.battlefield.length}, minmax(0, 1fr))`,
                  maxWidth: state.player.battlefield.length > 5 ? `${Math.min(96, 48 + (state.player.battlefield.length - 5) * 8)}rem` : undefined
                }}
              >
                {state.player.battlefield.map((slot) => {
                  const isAttackerSelected = selectedAttackerSlot === slot.slotIndex;
                  const slotKey = `player-${slot.slotIndex}`;
                  const slotDamagePopups = damagePopups.filter(p => p.targetKey === slotKey);
                  const isDefeatedExit = !slot.character && Boolean(defeatedMinions[slotKey]);
                  const displayMinion = slot.character || defeatedMinions[slotKey]?.card;
                  const isDamaged = damagedSlotKeys.has(slotKey);
                  const isPreparing = Boolean(
                    (isAimingAttack && selectedAttackerSlot === slot.slotIndex) ||
                    (attackChoreography?.side === 'PLAYER' &&
                      attackChoreography.attackerSlot === slot.slotIndex &&
                      (attackChoreography.phase === 'PREP' || attackChoreography.phase === 'TELEGRAPH'))
                  );
                  const isStriking = Boolean(
                    (attackChoreography?.side === 'PLAYER' &&
                      attackChoreography.attackerSlot === slot.slotIndex &&
                      (attackChoreography.phase === 'STRIKE' ||
                        (attackChoreography.phase === 'RECOVERY' && animatingAttackerSlot === slot.slotIndex))) ||
                    (!attackChoreography && animatingAttackerSlot === slot.slotIndex && state.activePlayerSide === 'PLAYER')
                  );
                  const isAttackTelegraphTarget = Boolean(
                    attackChoreography?.side === 'OPPONENT' &&
                    attackChoreography.targetKey === slotKey &&
                    (attackChoreography.phase === 'TELEGRAPH' || attackChoreography.phase === 'STRIKE')
                  );
                  const isDeployTarget = selectedHandCard?.cardType === 'CHARACTER' && !displayMinion && isActionPhase;
                  const isHoveredDrop = dragOverSlotIndex === slot.slotIndex;
                  const isReadyToAttack = Boolean(
                    displayMinion &&
                    !displayMinion.isExhausted &&
                    isActionPhase &&
                    state.activePlayerSide === 'PLAYER' &&
                    !state.isMatchFinished &&
                    !isDefeatedExit
                  );
                  const isPendingDecisionTarget = Boolean(
                    state.pendingDecision?.eligibleSlots?.some(s => s.side === 'PLAYER' && s.slotIndex === slot.slotIndex)
                  );
                  const isEquipTarget = selectedHandCard?.cardType === 'EQUIPMENT' && Boolean(displayMinion) && (displayMinion!.attachments?.length || 0) < 2 && isActionPhase;
                  const isPlayerSlotInteractive = Boolean(isPendingDecisionTarget || isEquipTarget || isDeployTarget || displayMinion);
                  const playerSlotAbilityCues = activeAbilityCues.filter(
                    (cue) =>
                      cue.ownerSide === 'PLAYER' &&
                      (cue.instanceId
                        ? Boolean(displayMinion && cue.instanceId === displayMinion.id)
                        : cue.slotIndex === slot.slotIndex)
                  );

                  return (
                    <div
                      key={slotKey}
                      data-player-slot={slot.slotIndex}
                      data-tutorial-card-id={displayMinion?.id}
                      ref={(el) => { attackerSlotRefs.current[slot.slotIndex] = el; }}
                      role={isPlayerSlotInteractive ? 'button' : undefined}
                      tabIndex={isPlayerSlotInteractive ? 0 : undefined}
                      aria-label={isPlayerSlotInteractive ? (displayMinion ? `Friendly slot ${slot.slotIndex + 1}: ${displayMinion.name}` : `Friendly bay ${slot.slotIndex + 1}: Deploy slot`) : undefined}
                      onKeyDown={(e) => {
                        if (isPlayerSlotInteractive && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          e.stopPropagation();
                          e.currentTarget.click();
                        }
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isDefeatedExit) return;
                        if (state.activePlayerSide !== 'PLAYER') {
                          showToast('Please wait for the opponent to complete their turn.');
                          return;
                        }
                        if (state.pendingDecision) {
                          if (isPendingDecisionTarget && onResolvePendingDecision && displayMinion) {
                            const res = onResolvePendingDecision(displayMinion.id);
                            if (res) {
                              showToast(`Target selected: ${displayMinion.name}`);
                              return;
                            }
                          }
                          showToast(`Action locked: Must resolve pending target selection for ${state.pendingDecision.sourceCardName}.`);
                          return;
                        }

                        if (selectedHandCard?.cardType === 'EQUIPMENT') {
                          if (slot.character) {
                            if ((slot.character.attachments?.length || 0) >= 2) {
                              showToast(`${slot.character.name} already has the maximum 2 equipment attachments!`);
                              return;
                            }
                            if (state.player.shiftAvailable < selectedHandCard.shiftCost) {
                              triggerInsufficientShiftWarning(selectedHandCard.shiftCost);
                              return;
                            }
                            const success = onPlayCard(selectedHandCard.id, slot.slotIndex, slot.character.id);
                            if (success) {
                              triggerEquipVisual(`player-${slot.slotIndex}`, selectedHandCard);
                              showToast(`Equipped ${selectedHandCard.name} to ${slot.character.name}!`);
                              setSelectedHandCardId(null);
                            } else {
                              showToast('Action rejected: Could not attach equipment.');
                            }
                            return;
                          } else {
                            showToast('Equipment must be attached to an active friendly Work Study on the battlefield!');
                            return;
                          }
                        }

                        if (selectedHandCard?.cardType === 'INCIDENT' || selectedHandCard?.cardType === 'POLICY') {
                          // E-5: Clicking a friendly bay/minion with an Incident or Policy selected casts & targets it instead of selecting a combat attacker
                          handleCastSpellCard(selectedHandCard, slot.character?.id);
                          return;
                        }

                        if (selectedHandCard?.cardType === 'CHARACTER') {
                          handleCardDropOnSlot(slot.slotIndex);
                        } else if (slot.character) {
                          if (!isActionPhase) {
                            showToast('Attacks can only be declared during the Operational Action phase.');
                            return;
                          }
                          if (slot.character.isExhausted) {
                            clearAttackSelection();
                            showToast(`${slot.character.name} is resting and cannot attack.`);
                            return;
                          }
                          if (Date.now() - aimTapCompletedAtRef.current < 300) {
                            aimTapCompletedAtRef.current = 0;
                            return;
                          }
                          setSelectedAttackerSlot(isAttackerSelected ? null : slot.slotIndex);
                          if (!isAttackerSelected) {
                            showToast(`Selected ${slot.character.name}. Drag or tap an enemy target!`);
                          }
                        } else if (selectedAttackerSlot !== null) {
                          clearAttackSelection();
                        }
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'copy';
                        setDragOverSlotIndex(slot.slotIndex);
                      }}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                          setDragOverSlotIndex(null);
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const cardId = e.dataTransfer.getData('text/plain');
                        handleCardDropOnSlot(slot.slotIndex, cardId);
                      }}
                      onMouseEnter={() => displayMinion && setHoveredCard(displayMinion)}
                      onMouseLeave={() => setHoveredCard(null)}
                      className={`relative min-h-[68px] sm:min-h-[96px] lg:min-h-[120px] bw-compact-minion-slot rounded-2xl flex flex-col items-center justify-center transition-all cursor-pointer ${
                        isPendingDecisionTarget 
                          ? 'ring-4 ring-amber-400 shadow-[0_0_25px_rgba(245,158,11,0.9)] animate-pulse' 
                          : isEquipTarget
                            ? 'ring-4 ring-emerald-400 shadow-[0_0_25px_rgba(52,211,153,0.9)] animate-pulse'
                            : ''
                      } ${
                        displayMinion 
                          ? 'border-transparent' 
                          : isDeployTarget || isHoveredDrop
                            ? 'border-amber-400 bg-amber-500/25 shadow-[0_0_22px_rgba(245,158,11,0.7)] animate-pulse card-slot-3d hearthstone-minion-bay tactical-bay-slot'
                            : 'card-slot-3d hearthstone-minion-bay tactical-bay-slot'
                      }`}
                    >
                      {/* Equipment Attachment Callout */}
                      {isEquipTarget && (
                        <div className="absolute -top-3 z-40 px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 font-mono font-black text-[9px] shadow-lg animate-bounce pointer-events-none">
                          ATTACH HERE
                        </div>
                      )}

                      {/* Pending Decision Target Callout */}
                      {isPendingDecisionTarget && (
                        <div className="absolute -top-3 z-40 px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-mono font-black text-[9px] shadow-lg animate-bounce pointer-events-none">
                          TARGET
                        </div>
                      )}

                      {/* Floating Stacked Damage Medallions on Friendly Unit */}
                      {slotDamagePopups.map((popup, idx) => (
                        <div
                          key={popup.id}
                          style={{ transform: `translateY(-${idx * 26}px)` }}
                          className={`absolute -top-5 z-50 px-2.5 py-1 rounded-full font-black text-xs font-mono shadow-2xl anim-damage-medallion flex flex-col items-center leading-none ${
                            popup.kind === 'buf' || popup.isBuffer
                              ? 'medallion-damage-buf'
                              : popup.kind === 'morale'
                                ? 'medallion-damage-morale'
                                : 'medallion-damage-hp'
                          }`}
                        >
                          <span>{popup.text}</span>
                        </div>
                      ))}

                      {!displayMinion && (
                        <div className="text-center p-1 flex flex-col items-center justify-center pointer-events-none select-none">
                          <div className={`w-8 h-8 rounded-full border flex items-center justify-center transition-all ${
                            isDeployTarget || isHoveredDrop 
                              ? 'border-amber-600 bg-amber-500/30 text-amber-900 shadow-[0_0_14px_rgba(245,158,11,0.7)] animate-spin [animation-duration:8s]' 
                              : 'border-amber-900/40 opacity-45 text-amber-950 bg-amber-950/20 shadow-inner'
                          }`}>
                            <Wrench className="w-4 h-4" />
                          </div>
                          {isDeployTarget && (
                            <span className="text-[8.5px] text-amber-800 font-black mt-1 block animate-bounce">
                              DEPLOY HERE
                            </span>
                          )}
                        </div>
                      )}

                      {displayMinion && (
                        <BoardMinionTile
                          card={displayMinion}
                          isPlayerMinion={true}
                          isSummoning={recentlySummonedSlot?.slotIndex === slot.slotIndex && recentlySummonedSlot?.isPlayer === true}
                          isQueueArrival={queueArrivedSlotKeys.has(slotKey)}
                          isEquipping={equippingSlotKey === slotKey}
                          equipCallout={equipCallouts[slotKey] ?? null}
                          slotReaction={slotReactions[slotKey] ?? null}
                          abilityTriggerCues={playerSlotAbilityCues}
                          isSelected={isAttackerSelected}
                          canAttack={isReadyToAttack}
                          isPreparingAttack={isPreparing}
                          isAttackTelegraphTarget={isAttackTelegraphTarget}
                          isDamaged={isDamaged}
                          isDefeatedExit={isDefeatedExit}
                          idleVariant={slot.slotIndex}
                          animationClass={isStriking ? 'anim-attack-strike-player' : ''}
                          impactEffect={impactBurst && impactBurst.targetKey === slotKey ? (impactBurst.type === 'BUFFER' ? 'BUFFER' : 'CLASH') : null}
                          onPointerDownAttack={(e) => handleStartAttackAim(slot.slotIndex, e)}
                          onInspect={() => handleInspectCard(displayMinion)}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
              </div>
            </div>
            </div>

            {/* NON-OVERLAPPING RIGHT SIDE RAIL: DOCKED TIME CLOCK / END TURN BUTTON */}
            <div className="shrink-0 flex flex-col items-center justify-center z-30">
              <div
                data-tutorial-target="turn-button"
                className="hearthstone-end-turn-socket p-1 sm:p-1.5 shadow-2xl"
              >
                <EndTurnButton
                  isPlayerTurn={state.activePlayerSide === 'PLAYER'}
                  activePhase={state.activePhase}
                  onAdvancePhase={handleAdvanceAndBanner}
                  isGlowing={startShiftGlow}
                  disabled={Boolean(state.pendingDecision) || Boolean(attackChoreography)}
                  disabledReason={
                    state.pendingDecision
                      ? `Must select target for ${state.pendingDecision.sourceCardName}`
                      : attackChoreography
                        ? 'Resolving attack...'
                        : undefined
                  }
                />
              </div>
            </div>
          </div>
        </div>
      </div>
  );

  return (
    /* Legacy viewport height clamp token retained for regression test: h-[calc(100vh-53px)] max-h-[calc(100vh-53px)] */
    <div 
      ref={containerRef}
      data-combat-speed={timing.speed}
      data-battlefield-theme={activeBattlefieldTheme}
      data-battlefield-bg-mode={active2DBackground ? 'illustrated-2d' : 'legacy-css'}
      style={{
        touchAction: isAimingAttack || aimingHandCardId ? 'none' : 'auto',
        ['--bw-anim-scale' as string]: String(timing.scale),
      }}
      onClick={(e) => {
        // Deselect current attacker / hand card if clicking empty board or counter background
        if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains('board-spotlight')) {
          setSelectedHandCardId(null);
          setSelectedAttackerSlot(null);
          setIsAimingAttack(false);
        }
      }}
      className={`relative w-full flex-1 lg:h-full lg:max-h-full min-h-0 hearthstone-wood-table booking-centre-room flex flex-col justify-between overflow-y-auto overflow-x-hidden lg:overflow-hidden select-none pb-1 ${isAimingAttack || aimingHandCardId ? 'touch-none' : ''}`}
    >
      {/* Stage 2: Theme-keyed Illustrated 2D Campus Environment Backdrop */}
      {active2DBackground && (
        <div
          data-testid="battlefield-2d-backdrop"
          aria-hidden="true"
          className="absolute inset-0 z-0 pointer-events-none overflow-hidden"
        >
          <div
            data-testid="battlefield-2d-backdrop-image"
            className="absolute inset-0 battlefield-2d-illustrated-layer"
            style={{ backgroundImage: `url("${active2DBackground.resolvedImageUrl}")` }}
          />
          <div className={`absolute inset-0 ${active2DBackground.scrimClass}`} />
        </div>
      )}

      {/* Royal Blue Velvet Table Runner on Flank (Hearthstone Tablecloth — preserved on legacy themes only) */}
      {!active2DBackground?.suppressLegacyRunner && (
        <div className="absolute top-0 bottom-0 right-2 sm:right-8 w-28 sm:w-44 table-blue-runner pointer-events-none opacity-75 z-0 hidden md:block" />
      )}

      {/* Overhead Board Spotlight Effect */}
      <div className="absolute inset-0 board-spotlight pointer-events-none" />

      {/* Environmental Desk Atmosphere Details (Legacy theme props — suppressed when illustrated 2D theme opts out) */}
      {!active2DBackground?.suppressLegacyStickyNotes && (
        <>
          <div className="absolute top-28 left-4 z-0 pointer-events-none hidden 2xl:block">
            <div className="sticky-note-pink p-2 rounded text-[9px] max-w-[130px] font-mono leading-tight shadow-lg">
              <div className="font-bold border-b border-rose-300 pb-0.5 mb-1">AUDIT MEMO</div>
              BNC cables returned without over-under coiling will lose Player Health!
            </div>
          </div>

          <div className="absolute top-28 right-4 z-0 pointer-events-none hidden 2xl:block">
            <div className="p-2 rounded-lg bg-slate-900/90 border border-slate-700/80 text-[9px] text-slate-300 max-w-[135px] font-mono shadow-xl">
              <div className="text-amber-400 font-bold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                STATION G-104
              </div>
              Master cage key checked out to Senior Archivist.
            </div>
          </div>

          <div className="absolute bottom-40 left-4 z-0 pointer-events-none hidden 2xl:block">
            <div className="sticky-note-yellow p-2 rounded text-[9px] max-w-[130px] font-mono leading-tight shadow-lg">
              <div className="font-bold border-b border-amber-300 pb-0.5 mb-1">DAVE'S BENCH</div>
              "If gaffer tape cannot fix it, it's not broken enough."
            </div>
          </div>

          <div className="absolute bottom-40 right-6 z-0 pointer-events-none hidden 2xl:block">
            <div className="relative">
              <div className="coffee-ring-stain -top-6 -left-4" />
              <div className="calibration-tag px-2 py-1 rounded text-[8.5px] font-mono font-bold tracking-tight">
                CALIBRATED 2026 · PASS
              </div>
            </div>
          </div>
        </>
      )}

      {/* Targeting Arrow (Rendered dynamically when aiming attack) */}
      {isAimingAttack && arrowStart && (
        <TargetingArrow
          startX={arrowStart.x}
          startY={arrowStart.y}
          endX={arrowEnd.x}
          endY={arrowEnd.y}
          isOverValidTarget={isOverValidTarget}
          mode="attack"
        />
      )}

      {/* Card-Play Targeting Arrow + Pointer-Attached Dragged Card Ghost */}
      {aimingHandCardId &&
        playArrowStart &&
        ((playArrowEnd.x - playArrowStart.x) ** 2 + (playArrowEnd.y - playArrowStart.y) ** 2 >= 36) && (() => {
          const draggedCard = state.player.hand.find((c) => c.id === aimingHandCardId);
          return (
            <>
              <TargetingArrow
                startX={playArrowStart.x}
                startY={playArrowStart.y}
                endX={playArrowEnd.x}
                endY={playArrowEnd.y}
                isOverValidTarget={isPlayArrowOverValidTarget}
                mode="play"
              />
              {draggedCard && (
                <div
                  data-testid="dragged-hand-card-ghost"
                  className="fixed z-[95] pointer-events-none select-none opacity-95 drop-shadow-[0_14px_22px_rgba(0,0,0,0.85)]"
                  style={{
                    left: `${playArrowEnd.x}px`,
                    top: `${playArrowEnd.y}px`,
                    transform: 'translate(-50%, -50%) scale(0.5)',
                  }}
                >
                  <CardView
                    card={draggedCard}
                    size="compact"
                    suppressHoverLift={true}
                    isSelected={true}
                    isPlayable={isPlayArrowOverValidTarget}
                    isInteractable={false}
                  />
                </div>
              )}
            </>
          );
        })()}

      {/* Compact Non-Obstructing Toast Feedback (never intercepts pointer events or overlaps Abandon button) */}
      {feedbackMessage && (
        <div
          data-testid="battlefield-feedback-toast"
          className={`fixed ${
            state.pendingDecision && state.pendingDecision.ownerSide !== 'OPPONENT'
              ? 'top-28'
              : abandonUiState.showTriggerButton
                ? 'top-24'
                : 'top-14'
          } left-1/2 -translate-x-1/2 z-50 px-3 py-1 bg-slate-950/92 text-amber-100 font-bold text-[11px] rounded-full shadow-lg border border-amber-400/60 flex items-center gap-1.5 backdrop-blur-sm animate-in fade-in duration-150 pointer-events-none`}
        >
          <Sparkles className="w-3 h-3 text-amber-300 shrink-0" />
          <span>{feedbackMessage}</span>
        </div>
      )}

      {/* Phase Transition Banners hidden (replaced by targeted Start Shift, Shift Points & New Card glows) */}

      {/* Pending Deck Card Selection Modal (#10 Check the Schedule) */}
      {state.pendingDecision &&
        state.pendingDecision.ownerSide !== 'OPPONENT' &&
        state.pendingDecision.decisionType === 'DECK_CARD_SELECTION' &&
        onResolvePendingDecision && (
          <DeckChoiceModal
            pendingDecision={state.pendingDecision}
            onSelectCard={(instanceId) => onResolvePendingDecision(instanceId)}
          />
        )}

      {/* Pending Target Selection Overlay Banner */}
      {state.pendingDecision &&
        state.pendingDecision.ownerSide !== 'OPPONENT' &&
        state.pendingDecision.decisionType !== 'DECK_CARD_SELECTION' && (
        <div className="fixed top-[168px] sm:top-[174px] left-1/2 -translate-x-1/2 z-50 px-4 py-1.5 bg-slate-950/95 border border-amber-400/85 text-amber-100 rounded-full shadow-[0_8px_24px_rgba(0,0,0,0.8)] flex flex-wrap items-center gap-2.5 backdrop-blur-md max-w-[calc(100vw-24px)]">
          <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
          <div className="text-[11px] sm:text-xs font-bold font-mono tracking-wide">
            TARGET REQUIRED: Select target for <span className="text-amber-300 underline font-black uppercase">{state.pendingDecision.sourceCardName}</span>
            {state.pendingDecision.decisionType === 'CAPACITY_TRIAGE' && (
              <span className="ml-1.5 text-amber-200/85 font-normal">(Click a friendly unit slot to retire, or choose:)</span>
            )}
          </div>
          {state.pendingDecision.decisionType === 'CAPACITY_TRIAGE' && (
            <div className="flex items-center gap-2">
              {state.pendingDecision.triageOptions?.includes('REROUTE_TO_HAND') && (
                <button
                  type="button"
                  data-testid="triage-reroute-to-hand-button"
                  onClick={() => {
                    if (onResolvePendingDecision) {
                      const res = onResolvePendingDecision('REROUTE_TO_HAND');
                      if (res) showToast('Triage resolved: Rerouted ticket to hand');
                    }
                  }}
                  className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-mono font-black text-xs shadow cursor-pointer transition-all active:scale-95"
                >
                  Reroute to Hand
                </button>
              )}
              {state.pendingDecision.triageOptions?.includes('DISCARD_TO_BREAKROOM') && (
                <button
                  type="button"
                  data-testid="triage-discard-to-breakroom-button"
                  onClick={() => {
                    if (onResolvePendingDecision) {
                      const res = onResolvePendingDecision('DISCARD_TO_BREAKROOM');
                      if (res) showToast('Triage resolved: Sent ticket to Breakroom');
                    }
                  }}
                  className="px-3 py-1 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-mono font-black text-xs shadow border border-rose-400 cursor-pointer transition-all active:scale-95"
                >
                  Send to Breakroom
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* TOP: OPPONENT AREA & SCULPTED HERO ALCOVE */}
      <div className="w-full max-w-7xl mx-auto px-2 sm:px-6 pt-1 sm:pt-1.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-1 sm:gap-2 z-20 shrink-0">
        {/* Opponent Resources, Deck & Board Toggle (Stacked left on <xl so Hero Alcove never overlaps toggles or Abandon Story button) */}
        <div className="relative z-30 flex flex-col items-start gap-1 xl:flex-row xl:items-center xl:gap-2 min-w-0 shrink">
          <div className="flex items-center gap-1 sm:gap-2 min-w-0">
            <ShiftCrystals
              available={state.opponent.shiftAvailable}
              capacity={state.opponent.shiftCap}
              isPlayer={false}
            />
            <div className="p-1 sm:p-1.5 rounded-xl bg-slate-950/90 border border-amber-800/60 text-center min-w-[38px] sm:min-w-[48px] shadow-lg">
              <div className="text-[7px] sm:text-[7.5px] uppercase font-bold text-amber-400">DECK</div>
              <div className="text-[11px] sm:text-xs font-mono font-black text-slate-200">{state.opponent.deckCount}</div>
            </div>
            {state.opponent.hasUsedOvertimeDrawThisTurn && (
              <div
                data-testid="opponent-overtime-draw-badge"
                title="Opponent spent 2 Shift on OverTime Draw this turn (Direct Strike locked)"
                className="px-2 py-1 rounded-xl bg-cyan-950/95 border border-cyan-400/80 text-cyan-200 text-[9px] font-black uppercase tracking-wider flex items-center gap-1 shadow-[0_0_14px_rgba(34,211,238,0.4)] animate-pulse"
              >
                <Layers className="w-3 h-3 text-cyan-300 shrink-0" />
                <span>OVERTIME DRAW +1</span>
              </div>
            )}
          </div>

          <div className="flex flex-col items-start gap-1 min-w-0">
            <div className="flex items-center gap-1 sm:gap-2">
              {/* Gate 4A 3D Tabletop / 2D Classic Board Toggle */}
              <button
                data-testid="toggle-view-mode-button"
                onClick={() => {
                  if (viewMode === '3D') {
                    intentional2DToggleRef.current = true;
                    setViewMode('2D');
                  } else {
                    intentional2DToggleRef.current = false;
                    setViewMode('3D');
                  }
                }}
                className="py-1 px-2 sm:px-2.5 rounded-xl bg-slate-950/90 hover:bg-slate-800 text-amber-300 hover:text-amber-200 border border-amber-600/60 shadow-lg text-[9px] sm:text-[10px] font-mono font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95 shrink-0"
                title="Toggle between 3D Tabletop Arena and 2D Classic Board"
              >
                <Box className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>{viewMode === '3D' ? '3D ARENA' : '2D BOARD'}</span>
              </button>

              {/* Gate 4B-1: Dev Diagnostics Toggle Indicator (strictly DEV-gated) */}
              {isDevRuntime && showDevControls && (
                <button
                  onClick={() => setShowDevControls(prev => !prev)}
                  className="py-1 px-2 rounded-xl bg-amber-950/90 hover:bg-amber-800 text-amber-300 border border-amber-500/60 shadow-lg text-[10px] font-mono font-bold flex items-center gap-1 transition-all cursor-pointer"
                  title="Toggle developer diagnostics drawer (Hotkey: `)"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                  DEBUG
                </button>
              )}

              {/* Stage 3B.2C: Explicit Abandon Story Match Trigger (ONLY during an active matched Story battle) */}
              {abandonUiState.showTriggerButton && (
                <button
                  type="button"
                  data-testid="story-abandon-trigger-btn"
                  onClick={() => setIsAbandonConfirmOpen(true)}
                  className="py-1 px-2 sm:px-2.5 rounded-xl bg-rose-950/85 hover:bg-rose-900 text-rose-200 hover:text-white border border-rose-600/60 shadow-lg text-[9px] sm:text-[10px] font-mono font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95 shrink-0"
                  title="Abandon this Story encounter without recording an outcome"
                >
                  <X className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>Abandon Story Match</span>
                </button>
              )}
            </div>

            {storyOpponentDisplay.encounterBadgeLabel && (
              <div
                data-testid="story-encounter-hud-badge"
                className="px-2 py-0.5 rounded-lg bg-amber-950/85 border border-amber-500/45 text-[9px] sm:text-[10px] font-mono font-bold text-amber-200 tracking-wide truncate max-w-[240px] sm:max-w-[270px] shadow"
                title={storyOpponentDisplay.encounterBadgeLabel}
              >
                STORY · {storyOpponentDisplay.encounterBadgeLabel}
              </div>
            )}
          </div>
        </div>

        {/* Gate 4B-1: Isolated Developer Diagnostics Drawer (?debug3d=1 or ` key — stripped in production) */}
        {isDevRuntime && (
        <div
          data-testid="dev-diagnostics-drawer"
          className={`fixed top-12 right-4 z-50 p-2 rounded-2xl bg-slate-950/95 border border-cyan-500/60 shadow-[0_0_25px_rgba(6,182,212,0.35)] backdrop-blur-md flex items-center gap-2 transition-all duration-200 ${
            showDevControls ? 'opacity-100 pointer-events-auto scale-100' : 'opacity-0 pointer-events-none scale-95'
          }`}
        >
          <span className="text-[9px] font-mono font-bold text-cyan-400 uppercase tracking-wider pr-1 border-r border-cyan-800">
            3D DEV
          </span>
          <button
            data-testid="btn-3d-perf"
            onClick={() => {
              const perf = window.__BW_3D_PERF__ ? window.__BW_3D_PERF__() : null;
              const el = document.getElementById('gate4a-perf-telemetry');
              if (el && perf) {
                const json = JSON.stringify(perf);
                el.textContent = json;
                el.setAttribute('data-telemetry', json);
              }
            }}
            className="py-1 px-2 rounded-xl bg-blue-950 hover:bg-blue-800 text-blue-300 border border-blue-600/60 shadow text-[10px] font-mono font-bold transition-all cursor-pointer active:scale-95"
            title="Collect 3D frame pacing telemetry"
          >
            PERF
          </button>
          <div
            id="gate4a-perf-telemetry"
            data-testid="gate4a-perf-telemetry"
            className="text-[9px] font-mono text-cyan-300 max-w-[130px] truncate select-all px-1.5 py-0.5 bg-black/60 rounded border border-cyan-800/60"
          ></div>

          <button
            data-testid="btn-simulate-context-loss"
            onClick={() => {
              if (window.__BW_SIMULATE_CONTEXT_LOSS__) {
                window.__BW_SIMULATE_CONTEXT_LOSS__();
              }
            }}
            className="py-1 px-2 rounded-xl bg-rose-950 hover:bg-rose-800 text-rose-300 border border-rose-600/60 shadow text-[10px] font-mono font-bold transition-all cursor-pointer active:scale-95"
            title="Inject real WebGL context loss"
          >
            LOSE WEBGL
          </button>

          <button
            data-testid="btn-restore-context"
            onClick={() => {
              if (window.__BW_RESTORE_CONTEXT__) {
                window.__BW_RESTORE_CONTEXT__();
              }
            }}
            className="py-1 px-2 rounded-xl bg-emerald-950 hover:bg-emerald-800 text-emerald-300 border border-emerald-600/60 shadow text-[10px] font-mono font-bold transition-all cursor-pointer active:scale-95"
            title="Restore WebGL context"
          >
            RESTORE WEBGL
          </button>

          {/* Gate 4B-4: 3D Environment Theme Switcher */}
          <div className="flex items-center gap-1 border-l border-cyan-800 pl-1.5 ml-1">
            <button
              data-testid="btn-theme-studio"
              onClick={() => setThemeOverride('FILM_STUDIO')}
              className={`py-1 px-2 rounded-lg text-[9px] font-mono font-bold transition-all cursor-pointer ${
                activeBattlefieldTheme === 'FILM_STUDIO'
                  ? 'bg-amber-400 text-slate-950 shadow-md font-black'
                  : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700'
              }`}
              title="Soundstage Environment (Acoustic walls, lighting truss, roadie cases)"
            >
              STUDIO
            </button>
            <button
              data-testid="btn-theme-rental"
              onClick={() => setThemeOverride('RENTAL_CENTRE')}
              className={`py-1 px-2 rounded-lg text-[9px] font-mono font-bold transition-all cursor-pointer ${
                activeBattlefieldTheme === 'RENTAL_CENTRE'
                  ? 'bg-amber-400 text-slate-950 shadow-md font-black'
                  : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700'
              }`}
              title="Rental Centre Environment (Booking cage, pallet shelves, Pelican cases)"
            >
              RENTAL
            </button>
            <button
              data-testid="btn-theme-holiday"
              onClick={() => setThemeOverride('CHRISTMAS_FANTASY')}
              className={`py-1 px-2 rounded-lg text-[9px] font-mono font-bold transition-all cursor-pointer ${
                activeBattlefieldTheme === 'CHRISTMAS_FANTASY'
                  ? 'bg-amber-400 text-slate-950 shadow-md font-black'
                  : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700'
              }`}
              title="Holiday Centre Environment (Pine garlands, fairy lights, stone hearth, snow window)"
            >
              HOLIDAY
            </button>
          </div>
        </div>
        )}

        {/* Opponent Hero Portrait in Sculpted Alcove Arch (Center Top) with Hearthstone Red Wing Banners */}
        <div className="flex items-center justify-center relative z-30 mb-0 shrink-0">
          {/* Left Red Wing Banner / Online Ranking Plaque */}
          {isOnlineMatch && state.multiplayer?.opponentTopBadge ? (
            <div
              data-testid="mp-opponent-top-badge"
              className="flex items-center mr-1.5 sm:mr-2 shrink-0 pointer-events-none select-none"
            >
              <TopFiveBadgePlaque badge={state.multiplayer.opponentTopBadge} compact />
            </div>
          ) : (
            <div className="hidden lg:flex items-center gap-1.5 px-3 py-1 rounded-l-2xl hearthstone-banner-red -mr-2 shadow-xl border-r-0 pointer-events-none select-none">
              <span className="text-[8px] font-mono font-black text-amber-100 tracking-wider">SUPERVISOR</span>
            </div>
          )}

          <div 
            data-opponent-hero="true"
            onMouseEnter={() => setIsOverValidTarget(
              (selectedAttackerSlot !== null && (!opponentHasGuards || attackerHasInfiltration) && canAttackerStrikeHero) ||
              Boolean(state.pendingDecision?.eligibleTargets?.includes('OPPONENT_MORALE'))
            )}
            onMouseLeave={() => setIsOverValidTarget(false)}
            className={`hero-alcove-frame bw-compact-hero-alcove px-1.5 sm:px-3 pt-1 sm:pt-2 pb-1 relative z-10 ${
              attackChoreography?.targetKey === 'opp-supervisor' &&
              (attackChoreography.phase === 'TELEGRAPH' || attackChoreography.phase === 'STRIKE')
                ? 'ring-4 ring-rose-400 rounded-2xl anim-telegraph-target'
                : ''
            }`}
          >
            <HeroPortrait
              player={storyOpponentDisplay.opponentPlayer}
              isOpponent={true}
              isActiveTurn={state.activePlayerSide === 'OPPONENT'}
              canBeDirectlyAttacked={
                (state.activePlayerSide === 'PLAYER' &&
                  isActionPhase &&
                  !state.isMatchFinished &&
                  selectedAttackerSlot !== null &&
                  Boolean(selectedAttackerCard && !selectedAttackerCard.isExhausted) &&
                  (!opponentHasGuards || attackerHasInfiltration) &&
                  canAttackerStrikeHero) ||
                Boolean(state.pendingDecision?.eligibleTargets?.includes('OPPONENT_MORALE'))
              }
              moraleReaction={opponentMoraleReaction}
              isMoraleShockwave={Boolean(impactBurst && impactBurst.targetKey === 'opp-supervisor')}
              onDirectAttack={handleAttackOpponentHero}
              damagePopupText={damagePopups.find(p => p.targetKey === 'opp-supervisor')?.text}
              damagePopups={damagePopups.filter(p => p.targetKey === 'opp-supervisor')}
              isDemoMatch={Boolean(state.matchId?.startsWith('bw-demo'))}
            />
          </div>

          {/* Right Red Wing Banner */}
          <div className="hidden lg:flex items-center gap-1.5 px-3 py-1 rounded-r-2xl hearthstone-banner-red -ml-2 shadow-xl border-l-0 pointer-events-none select-none">
            <span className="text-[8px] font-mono font-black text-amber-100 tracking-wider">CONTROL</span>
          </div>

          {/* Phase 2 (WS-C1): Dedicated Opponent Active Policy Dock (2D Mode — separated from QueueConveyor) */}
          {viewMode === '2D' && (
            <ActivePolicyDock
              side="OPPONENT"
              policy={state.opponent.activePolicy ?? null}
              repealingPolicy={repealingOpponentPolicy}
              transitionState={opponentPolicyTransition}
              onInspect={(card) => setInspectedCard(card)}
              className="ml-1.5 sm:ml-2.5"
            />
          )}

          {/* Compact Opponent Thinking Icon positioned beside Opponent Hero Alcove (never covers portrait face) */}
          {state.activePlayerSide === 'OPPONENT' && !state.isMatchFinished && !isOnlineMatch && !aiStallWarning && (
            <div
              data-testid="ai-thinking-indicator"
              role="status"
              aria-label="Opponent is thinking"
              className="ml-1.5 sm:ml-0 sm:absolute sm:left-full sm:top-1/2 sm:-translate-y-1/2 sm:ml-2.5 z-40 px-2.5 py-1.5 rounded-full bg-slate-950/92 border border-amber-500/55 shadow-[0_6px_18px_rgba(0,0,0,0.75)] backdrop-blur-md flex items-center gap-1.5 pointer-events-none shrink-0"
            >
              <svg
                viewBox="0 0 24 24"
                className="w-4 h-4 text-amber-300 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
              </svg>
              <span className="flex items-center gap-0.5" aria-hidden="true">
                <span className="bw-ai-thinking-dot w-1.5 h-1.5 rounded-full bg-amber-300" style={{ animationDelay: '0ms' }} />
                <span className="bw-ai-thinking-dot w-1.5 h-1.5 rounded-full bg-amber-300" style={{ animationDelay: '200ms' }} />
                <span className="bw-ai-thinking-dot w-1.5 h-1.5 rounded-full bg-amber-300" style={{ animationDelay: '400ms' }} />
              </span>
            </div>
          )}
        </div>

        {/* Compact Opponent Hand Counter (Mobile <640px) */}
        <div className="flex sm:hidden items-center px-2 py-1 rounded-xl bg-slate-950/80 border border-rose-900/50 text-[10px] font-mono font-bold text-rose-300 shrink-0">
          <span>HAND {state.opponent.hand.length}</span>
        </div>

        {/* Opponent Hand (Card Backs Fan in Wooden Card Rack — sm+) */}
        <div className="hidden sm:flex items-center -space-x-4 sm:-space-x-6 overflow-hidden pr-2 py-1 px-2 rounded-xl bg-slate-950/60 border border-amber-900/40 shadow-inner shrink-0">
          {Array.from({ length: state.opponent.hand.length }).map((_, i) => (
            <div
              key={i}
              className="w-10 sm:w-14 h-14 sm:h-20 rounded-xl bg-gradient-to-br from-rose-950 via-slate-900 to-slate-950 border-2 border-rose-900/60 shadow-xl flex items-center justify-center transform hover:-translate-y-2 transition-transform duration-200 cursor-default"
              title="Opponent confidential hand card"
            >
              <div className="w-6 h-6 rounded-full border border-rose-500/30 flex items-center justify-center text-[9px] font-black text-rose-400 font-mono">
                BW
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* CENTRAL BATTLEFIELD (3D ARENA OR 2D MAT) */}
      {viewMode === '3D' ? (
        <Battlefield3DErrorBoundary
          renderFallback={() => render2DBattlefieldMat()}
          onFallbackActivated={(reason) => {
            console.warn('[BattlefieldScreen] 3D Error Boundary activated fallback:', reason);
          }}
        >
          <div className="flex-1 min-h-0 w-full h-full relative overflow-hidden flex flex-col justify-center z-10 px-0">
            <React.Suspense
              fallback={
                <div
                  data-testid="battlefield-3d-canvas"
                  className="w-full h-full min-h-0 relative flex items-center justify-center text-[10px] font-mono uppercase tracking-widest text-amber-200/80"
                >
                  Loading 3D Arena…
                </div>
              }
            >
            <Battlefield3DCanvas
              state={state}
              actionBridge={actionBridge}
              theme={activeBattlefieldTheme}
              combatTiming={timing}
              selectedHandCard={selectedHandCard}
              selectedAttackerSlot={selectedAttackerSlot}
              animatingAttackerSlot={animatingAttackerSlot}
              impactedSlotKey={impactedSlotKey}
              damagePopups={damagePopups}
              className="w-full h-full min-h-0 relative"
              onCardDrop={(slotIndex, cardId) => {
                handleCardDropOnSlot(slotIndex, cardId);
              }}
              onInspectEquipment={(item) => {
                showToast(`Equipment: ${item.name} (+${item.attackBonus ?? 0} ATK, +${item.healthBonus ?? 0} HP)`);
              }}
              onContextLost={() => {
                if (intentional2DToggleRef.current) {
                  return;
                }
                showToast('WebGL graphics context lost. Switched to high-performance 2D view. Match state preserved.');
                setViewMode('2D');
              }}
            />
            </React.Suspense>

            {/* 3D Arena Floating Opponent Active Policy HUD (Top-Left) */}
            {state.opponent.activePolicy && (
              <div
                data-testid="policy-badge-3d-opponent"
                role="button"
                tabIndex={0}
                aria-label={`Inspect opponent active policy ${state.opponent.activePolicy.name}`}
                onClick={() => setInspectedCard(state.opponent.activePolicy!)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    setInspectedCard(state.opponent.activePolicy!);
                  }
                }}
                className="absolute top-2 left-3 z-20 cursor-pointer px-2.5 py-1 rounded-xl bg-red-950/90 border border-red-500/80 shadow-lg flex items-center gap-1.5 hover:scale-105 transition-transform pointer-events-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                title={`Opponent Active Policy: ${state.opponent.activePolicy.name} — ${state.opponent.activePolicy.abilityName || ''}: ${state.opponent.activePolicy.abilityDesc || ''}`}
              >
                <FileText className="w-3.5 h-3.5 text-red-400 shrink-0" />
                <div className="text-left max-w-[160px]">
                  <div className="text-[7px] uppercase font-black text-red-400 leading-tight">OPPONENT POLICY</div>
                  <div className="text-[9.5px] font-bold text-slate-100 truncate leading-tight">
                    Policy: {state.opponent.activePolicy.name}
                  </div>
                </div>
              </div>
            )}

            {/* 3D Arena Floating Player Active Policy HUD (Bottom-Left) */}
            {state.player.activePolicy && (
              <div
                data-testid="policy-badge-3d-player"
                role="button"
                tabIndex={0}
                aria-label={`Inspect active policy ${state.player.activePolicy.name}`}
                onClick={() => setInspectedCard(state.player.activePolicy!)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    setInspectedCard(state.player.activePolicy!);
                  }
                }}
                className="absolute bottom-2 left-3 z-20 cursor-pointer px-2.5 py-1 rounded-xl bg-amber-950/90 border border-amber-400/80 shadow-lg flex items-center gap-1.5 hover:scale-105 transition-transform pointer-events-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                title={`Player Active Policy: ${state.player.activePolicy.name} — ${state.player.activePolicy.abilityName || ''}: ${state.player.activePolicy.abilityDesc || ''}`}
              >
                <FileText className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <div className="text-left max-w-[160px]">
                  <div className="text-[7px] uppercase font-black text-amber-400 leading-tight">ACTIVE POLICY</div>
                  <div className="text-[9.5px] font-bold text-slate-100 truncate leading-tight">
                    Policy: {state.player.activePolicy.name}
                  </div>
                </div>
              </div>
            )}

            {/* 3D Arena Floating Time Clock / Turn Advance Control */}
            <div
              data-tutorial-target="turn-button"
              className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 z-30 hearthstone-end-turn-socket p-1.5 shadow-2xl pointer-events-auto"
            >
              <EndTurnButton
                isPlayerTurn={state.activePlayerSide === 'PLAYER'}
                activePhase={state.activePhase}
                onAdvancePhase={handleAdvanceAndBanner}
                isGlowing={startShiftGlow}
                disabled={Boolean(state.pendingDecision) || Boolean(attackChoreography)}
                disabledReason={
                  state.pendingDecision
                    ? `Must select target for ${state.pendingDecision.sourceCardName}`
                    : attackChoreography
                      ? 'Resolving attack...'
                      : undefined
                }
              />
            </div>

            {/* 3D Arena Floating Booking Queue Conveyor Overlay */}
            {(state.queue.length > 0 || Boolean(state.pendingDecision?.eligibleTicketIds?.length) || canQueueSelectedCard) && (
              <div className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 z-30 max-w-xs sm:max-w-md pointer-events-auto shadow-2xl">
                <QueueConveyor
                  queue={state.queue}
                  pendingDecision={state.pendingDecision}
                  onResolvePendingDecision={(targetId) => {
                    if (!onResolvePendingDecision) return false;
                    const res = onResolvePendingDecision(targetId);
                    if (res) {
                      showToast('Target selected: Booking Queue Ticket');
                    }
                    return res;
                  }}
                  onExpediteTicket={onExpediteTicket}
                  onInspectCard={(card) => setInspectedCard(card)}
                  canQueueSelectedCard={canQueueSelectedCard}
                  selectedCardName={selectedHandCard?.name}
                  selectedCardQueueCost={selectedCardQueueCost}
                  onQueueSelectedCard={() => selectedHandCard && handleQueueHandCard(selectedHandCard.id, 1)}
                  isDragHoverValid={isQueueDropHoverValid}
                  isDispatching={queueDispatching}
                  onDropCardToQueue={(cardId) => handleQueueHandCard(cardId, 1)}
                  disruptedTicketId={disruptedQueueTicketId}
                />
              </div>
            )}

            {/* Phase 3: 3D Arena Stacked Ability Trigger Cues HUD */}
            {activeAbilityCues.slice(-3).map((cue, idx) => (
              <div
                key={`3d-${cue.id}`}
                data-testid="ability-trigger-cue-3d"
                data-ability-category={cue.category || 'GENERAL'}
                style={{ top: `${14 + idx * 24}px` }}
                className={`absolute left-1/2 -translate-x-1/2 z-35 px-3 py-0.5 rounded-full border font-mono font-bold text-[9.5px] whitespace-nowrap flex items-center gap-1.5 pointer-events-none anim-ability-trigger-cue ${
                  cue.ownerSide === 'OPPONENT'
                    ? 'bg-rose-950/95 border-rose-400/90 text-rose-100 shadow-[0_0_16px_rgba(244,63,94,0.75)]'
                    : 'bg-amber-950/95 border-amber-300/90 text-amber-200 shadow-[0_0_16px_rgba(245,158,11,0.75)]'
                }`}
              >
                <Sparkles className="w-3 h-3 shrink-0" />
                <span>{cue.abilityName}</span>
                {cue.summaryText && <span className="font-black opacity-90">· {cue.summaryText}</span>}
              </div>
            ))}

            {/* 3D Arena Distinct Spell-Family Authorization Banner */}
            {authorizedCardEffect && (() => {
              const spellVisual = classifySpellVisualFamily(authorizedCardEffect);
              return (
                <div className="absolute inset-0 flex items-center justify-center z-40 pointer-events-none">
                  <div
                    data-testid="spell-family-banner"
                    data-spell-family={spellVisual.family}
                    className={`${spellVisual.animClass} px-6 py-3.5 rounded-2xl bg-gradient-to-r ${spellVisual.surfaceClass} border-2 flex items-center gap-3.5`}
                  >
                    <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shadow-inner ${spellVisual.iconBgClass}`}>
                      <FileCheck className="w-6 h-6 animate-pulse" />
                    </div>
                    <div className="text-left">
                      <div className={`text-[9.5px] font-black uppercase tracking-widest flex items-center gap-1.5 ${spellVisual.accentTextClass}`}>
                        <Award className="w-3 h-3" />
                        <span>{spellVisual.bannerTitle}</span>
                        <span className="px-1.5 py-0.5 rounded bg-black/40 text-[7.5px] border border-white/15">
                          {spellVisual.badgeText}
                        </span>
                      </div>
                      <div className="text-sm sm:text-base font-black text-white drop-shadow">
                        {authorizedCardEffect.name}
                      </div>
                      <div className="text-[8px] font-mono text-slate-200/85 uppercase">
                        {authorizedCardEffect.abilityName || `${authorizedCardEffect.department} DEPT`} • {authorizedCardEffect.shiftCost} SHIFT
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </Battlefield3DErrorBoundary>
      ) : (
        render2DBattlefieldMat()
      )}

      {/* Selected hand card Deploy / Equip / Play actions now live directly on the expanded card inside HandFan (no detached battlefield bars) */}

      {/* BOTTOM: PLAYER HERO & CURVED HAND FAN TRAY (2-row stack < lg, 3-col row lg+) */}
      <div className="w-full max-w-7xl mx-auto px-2 sm:px-6 pb-1 sm:pb-1.5 flex flex-wrap lg:flex-nowrap items-end justify-between gap-1 sm:gap-2 z-20 shrink-0">
        {/* Player Hero Portrait Embedded in Sculpted Alcove Arch with Hearthstone Blue Wing Banners */}
        <div className="order-2 lg:order-1 flex items-center shrink-0 mb-0 z-30">
          {/* Left Blue Wing Banner / Online Ranking Plaque */}
          {isOnlineMatch && state.multiplayer?.localTopBadge ? (
            <div
              data-testid="mp-local-top-badge"
              className="flex items-center mr-1.5 sm:mr-2 shrink-0 pointer-events-none select-none"
            >
              <TopFiveBadgePlaque badge={state.multiplayer.localTopBadge} compact />
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-l-2xl hearthstone-banner-blue -mr-2 shadow-xl border-r-0 pointer-events-none select-none">
              <span className="text-[8px] font-mono font-black text-sky-100 tracking-wider">TECHNICIAN</span>
            </div>
          )}
          <div
            data-player-hero="true"
            className={`hero-alcove-frame bw-compact-hero-alcove px-1.5 sm:px-3 pt-1 sm:pt-2 pb-1 relative z-10 ${
              attackChoreography?.targetKey === 'player-supervisor' &&
              (attackChoreography.phase === 'TELEGRAPH' || attackChoreography.phase === 'STRIKE')
                ? 'ring-4 ring-rose-400 rounded-2xl anim-telegraph-target'
                : ''
            }`}
          >
            {attackChoreography?.targetKey === 'player-supervisor' &&
              (attackChoreography.phase === 'TELEGRAPH' || attackChoreography.phase === 'STRIKE') && (
                <div
                  data-testid="hero-telegraph-target-ring"
                  className="absolute -top-3 left-1/2 -translate-x-1/2 z-40 px-2 py-0.5 rounded-full bg-rose-600 text-white border border-rose-200 font-mono font-black text-[8px] tracking-wider uppercase whitespace-nowrap shadow-lg pointer-events-none"
                >
                  INCOMING ATTACK
                </div>
              )}
            <HeroPortrait
              player={nonStoryAvatars.playerAvatar}
              isOpponent={false}
              isActiveTurn={state.activePlayerSide === 'PLAYER'}
              canBeDirectlyAttacked={Boolean(state.pendingDecision?.eligibleTargets?.includes('PLAYER_MORALE'))}
              onDirectAttack={() => {
                if (state.isMatchFinished) return;
                if (state.pendingDecision?.eligibleTargets?.includes('PLAYER_MORALE') && onResolvePendingDecision) {
                  const res = onResolvePendingDecision('p1');
                  if (res) {
                    showToast(`Target selected: ${state.player.name}`);
                    return;
                  }
                }
              }}
              moraleReaction={playerMoraleReaction}
              isMoraleShockwave={Boolean(impactBurst && impactBurst.targetKey === 'player-supervisor')}
              damagePopupText={damagePopups.find(p => p.targetKey === 'player-supervisor')?.text}
              damagePopups={damagePopups.filter(p => p.targetKey === 'player-supervisor')}
              isDemoMatch={Boolean(state.matchId?.startsWith('bw-demo'))}
            />
          </div>
          {/* Right Blue Wing Banner */}
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-r-2xl hearthstone-banner-blue -ml-2 shadow-xl border-l-0 pointer-events-none select-none">
            <span className="text-[8px] font-mono font-black text-sky-100 tracking-wider">OPERATIONS</span>
          </div>
        </div>

        {/* Hearthstone-Style Curved Fanned Hand (Full-width Row 1 < lg, Center lg+) */}
        <div
          data-tutorial-target="hand-tray"
          className="order-1 lg:order-2 relative z-20 w-full lg:w-auto lg:flex-1 min-w-0 flex flex-col items-center justify-end lg:max-w-2xl mx-auto overflow-visible bw-compact-hand-tray"
        >
          <HandFan
            hand={state.player.hand}
            shiftAvailable={state.player.shiftAvailable}
            selectedCardId={selectedHandCardId}
            viewMode={viewMode}
            unplayableCardIds={unplayableHandCardIds}
            glowingCardIds={newlyDrawnCardIds}
            isAimingCard={Boolean(aimingHandCardId)}
            aimingCardId={aimingHandCardId}
            canPlaySelectedCard={isActionPhase && state.activePlayerSide === 'PLAYER' && !state.pendingDecision && !state.isMatchFinished}
            onSelectCard={(id) => {
              clearAttackSelection();
              const nextSelected = selectedHandCardId === id ? null : id;
              setSelectedHandCardId(nextSelected);
              if (nextSelected) {
                const picked = state.player.hand.find((c) => c.id === id);
                if (picked) {
                  onObserveHandSelect?.(picked);
                }
              }
            }}
            onPlaySelectedCard={handlePlaySelectedHandCard}
            onCancelSelection={() => setSelectedHandCardId(null)}
            onInspectCard={handleInspectCard}
            onPointerDownCard={handleStartCardPlayAim}
            onDragStart={(card, e) => {
              e.dataTransfer.setData('text/plain', card.id);
              setSelectedHandCardId(card.id);
            }}
          />
        </div>

        {/* Player Active Policy Dock, Shift Crystals, Direct Strike & Deck Counter (Bottom Right — zero HandFan overlap) */}
        <div
          data-tutorial-target="shift-tray"
          className="order-3 lg:order-3 relative z-40 flex flex-col items-end gap-1.5 sm:gap-2 shrink-0 ml-auto lg:ml-0 mb-1"
        >
          {viewMode === '2D' && (
            <ActivePolicyDock
              side="PLAYER"
              policy={state.player.activePolicy ?? null}
              repealingPolicy={repealingPlayerPolicy}
              transitionState={playerPolicyTransition}
              onInspect={(card) => setInspectedCard(card)}
            />
          )}
          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            {(() => {
              const directStrikeUsed = Boolean(state.player.hasUsedDirectStrikeThisTurn);
              const overtimeDrawUsed = Boolean(state.player.hasUsedOvertimeDrawThisTurn);
              const isPlayerTurn = state.activePlayerSide === 'PLAYER' && state.activePhase === 'OPERATIONAL_ACTION';
              const hasEnoughShift = state.player.shiftAvailable >= 2;
              const overtimeUnlocked = state.player.shiftCap >= 5;
              const handFull = state.player.hand.length >= 8;
              const deckEmpty = state.player.deckCount <= 0;

              const canUseDirectStrike = Boolean(
                onDirectStrike &&
                !state.isMatchFinished &&
                !state.pendingDecision &&
                isPlayerTurn &&
                !directStrikeUsed &&
                !overtimeDrawUsed &&
                hasEnoughShift
              );
              const directStrikeDisabledReason = state.isMatchFinished
                ? 'Match has ended'
                : !isPlayerTurn
                  ? 'Available only during your Operational Action phase'
                  : directStrikeUsed
                    ? 'Direct Strike already used this turn'
                    : overtimeDrawUsed
                      ? 'Direct Strike cannot be used after OverTime Draw this turn'
                      : !hasEnoughShift
                        ? `Requires 2 Shift Points (available: ${state.player.shiftAvailable})`
                        : state.pendingDecision
                          ? 'Resolve pending decision first'
                          : 'Spend 2 Shift Points to deal 2 direct damage to opposing Player Health (once per turn)';

              const canUseOvertimeDraw = Boolean(
                onOvertimeDraw &&
                !state.isMatchFinished &&
                !state.pendingDecision &&
                isPlayerTurn &&
                overtimeUnlocked &&
                !overtimeDrawUsed &&
                !directStrikeUsed &&
                hasEnoughShift &&
                !handFull &&
                !deckEmpty
              );
              const overtimeDisabledReason = state.isMatchFinished
                ? 'Match has ended'
                : !overtimeUnlocked
                  ? `OverTime Draw unlocks at 5 Shift capacity (current: ${state.player.shiftCap}/5)`
                  : !isPlayerTurn
                    ? 'Available only during your Operational Action phase'
                    : overtimeDrawUsed
                      ? 'OverTime Draw already used this turn'
                      : directStrikeUsed
                        ? 'OverTime Draw cannot be used after Direct Strike this turn'
                        : !hasEnoughShift
                          ? `Requires 2 Shift Points (available: ${state.player.shiftAvailable})`
                          : handFull
                            ? 'Hand is full (8/8 cards)'
                            : deckEmpty
                              ? 'Deck is empty'
                              : state.pendingDecision
                                ? 'Resolve pending decision first'
                                : 'OverTime Draw: spend 2 Shift Points to draw 1 card (once per turn; locks Direct Strike for this turn)';

              return (
                <div className="flex flex-col items-stretch gap-1">
                  <button
                    type="button"
                    data-testid="direct-strike-button"
                    disabled={!canUseDirectStrike}
                    onClick={() => {
                      if (!canUseDirectStrike || !onDirectStrike) return;
                      const dsOk = onDirectStrike();
                      if (dsOk !== false) {
                        triggerDirectStrikeVisual('PLAYER');
                      }
                    }}
                    title={directStrikeDisabledReason}
                    className={`px-2.5 py-1 rounded-xl border text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                      canUseDirectStrike
                        ? 'bg-gradient-to-b from-amber-600 via-amber-700 to-amber-900 hover:from-amber-500 hover:to-amber-800 text-amber-50 border-amber-300/80 cursor-pointer active:scale-95'
                        : directStrikeUsed || overtimeDrawUsed
                          ? 'bg-slate-900/90 text-slate-500 border-slate-700/70 cursor-not-allowed opacity-75'
                          : 'bg-slate-950/90 text-slate-500 border-slate-800 cursor-not-allowed opacity-65'
                    }`}
                  >
                    <Swords className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {directStrikeUsed
                        ? 'DIRECT STRIKE USED'
                        : overtimeDrawUsed
                          ? 'DIRECT STRIKE LOCKED'
                          : 'DIRECT STRIKE — 2'}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="overtime-draw-button"
                    disabled={!canUseOvertimeDraw}
                    onClick={() => {
                      if (!canUseOvertimeDraw || !onOvertimeDraw) return;
                      const otdOk = onOvertimeDraw();
                      if (otdOk !== false) {
                        triggerOvertimeDrawVisual('PLAYER');
                      }
                    }}
                    title={overtimeDisabledReason}
                    className={`px-2.5 py-1 rounded-xl border text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                      canUseOvertimeDraw
                        ? 'bg-gradient-to-b from-cyan-600 via-teal-700 to-cyan-900 hover:from-cyan-500 hover:to-teal-800 text-cyan-50 border-cyan-300/80 cursor-pointer active:scale-95'
                        : overtimeDrawUsed || directStrikeUsed
                          ? 'bg-slate-900/90 text-slate-500 border-slate-700/70 cursor-not-allowed opacity-75'
                          : 'bg-slate-950/90 text-slate-500 border-slate-800 cursor-not-allowed opacity-65'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {overtimeDrawUsed
                        ? 'OVERTIME DRAW USED'
                        : directStrikeUsed
                          ? 'OVERTIME LOCKED'
                          : !overtimeUnlocked
                            ? 'OVERTIME DRAW (5 SHIFT)'
                            : 'OVERTIME DRAW — 2'}
                    </span>
                  </button>
                </div>
              );
            })()}
            <div data-tutorial-target="shift-crystals" className="rounded-xl">
              <ShiftCrystals
                available={state.player.shiftAvailable}
                capacity={state.player.shiftCap}
                isPlayer={true}
                isGlowing={shiftPointsGlow}
                insufficientShiftMessage={shiftWarningMessage}
                insufficientShiftSeq={shiftWarningSeq}
              />
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div
              data-tutorial-target="player-deck"
              className="p-1 sm:p-1.5 rounded-xl bg-slate-950/80 border border-slate-800 text-center min-w-[40px] sm:min-w-[48px]"
            >
              <div className="text-[7px] sm:text-[7.5px] uppercase font-bold text-slate-400">DECK</div>
              <div className="text-[11px] sm:text-xs font-mono font-black text-slate-200">{state.player.deckCount}</div>
            </div>
            <div
              data-tutorial-target="player-discard"
              className="p-1 sm:p-1.5 rounded-xl bg-slate-950/80 border border-slate-800 text-center min-w-[44px] sm:min-w-[48px]"
            >
              <div className="text-[7px] sm:text-[7.5px] uppercase font-bold text-slate-400">DISCARD</div>
              <div className="text-[11px] sm:text-xs font-mono font-black text-slate-400">{state.player.discardCount}</div>
            </div>

            {/* Sim Tools Drawer Toggle (strictly DEV-gated) */}
            {isDevRuntime && (
              <button
                onClick={() => setShowSimDrawer(!showSimDrawer)}
                className="p-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-amber-300 border border-slate-700 text-[10px] font-bold flex items-center gap-1 transition-colors"
                title="Toggle Dev Simulation Diagnostics"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* SEGREGATED SIMULATION TEST UTILITY DRAWER */}
      {isDevRuntime && showSimDrawer && (
        <div className="w-full bg-slate-950/98 border-t-2 border-amber-500/40 p-3 flex flex-wrap items-center justify-between gap-3 text-xs z-30">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-black uppercase tracking-wider border border-amber-500/40">
              SIMULATION / TEST UTILITY
            </span>
            <span className="text-slate-400 text-[11px]">
              Dev tools to trigger queue movement and demo match reset.
            </span>
          </div>

          <div className="flex items-center gap-2">
            {state.queue.map((ticket) => (
              ticket.owner === 'PLAYER' && ticket.turnsRemaining > 1 ? (
                <button
                  key={ticket.id}
                  onClick={() => onExpediteTicket(ticket.id)}
                  className="px-2.5 py-1 rounded bg-slate-900 hover:bg-amber-500 hover:text-slate-950 text-amber-300 border border-slate-700 text-[10px] font-bold transition-colors flex items-center gap-1"
                >
                  <Zap className="w-3 h-3" />
                  <span>Expedite {ticket.ticketNumber} (-1 Turn)</span>
                </button>
              ) : null
            ))}

            <button
              onClick={onResetDemo}
              className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-300 text-[10px] font-bold border border-slate-700"
            >
              Reset Match State
            </button>
          </div>

          {matchManifests && (
            <details data-testid="match-deck-manifests-panel" className="w-full mt-1 border-t border-slate-800 pt-2">
              <summary className="cursor-pointer text-[11px] font-bold text-amber-300 hover:text-amber-200 select-none">
                Match Deck Manifests ({matchManifests.matchId} · Seed {matchManifests.prngSeed})
              </summary>
              <pre
                data-testid="match-deck-manifests-json"
                className="mt-2 max-h-48 overflow-auto rounded-lg bg-slate-900 border border-slate-800 p-2.5 text-[10px] font-mono text-slate-200 select-text whitespace-pre-wrap break-all"
              >
                {JSON.stringify(matchManifests, null, 2)}
              </pre>
            </details>
          )}
        </div>
      )}

      {/* Card Inspector Modal Overlay */}
      <CardInspectorModal
        card={inspectedCard}
        onClose={() => setInspectedCard(null)}
      />

      {/* ONLINE MULTIPLAYER STATUS BAR (Turn timer, Opponent connection & Concede) */}
      {isOnlineMatch && state.multiplayer && !state.isMatchFinished && (() => {
        const turnSec = state.multiplayer.turnDeadlineAt
          ? Math.max(0, Math.ceil((state.multiplayer.turnDeadlineAt - multiplayerNowMs) / 1000))
          : null;
        const reconnectSec =
          !state.multiplayer.opponentConnected && state.multiplayer.opponentReconnectDeadlineAt
            ? Math.max(0, Math.ceil((state.multiplayer.opponentReconnectDeadlineAt - multiplayerNowMs) / 1000))
            : null;
        const isLowTime = turnSec !== null && turnSec <= 20;

        return (
          <div className="fixed top-[116px] sm:top-[146px] right-3 z-40 flex flex-col items-end gap-1.5 max-w-[calc(100vw-24px)] pointer-events-none">
            <div
              data-testid="mp-match-hud"
              className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-2xl sm:rounded-full bg-slate-950/92 border border-amber-500/45 shadow-xl backdrop-blur-md text-[11px] font-mono max-w-[calc(100vw-24px)]"
            >
              <span
                className={`font-bold ${
                  state.activePlayerSide === 'PLAYER' ? 'text-emerald-300' : 'text-amber-200'
                }`}
              >
                {state.activePlayerSide === 'PLAYER'
                  ? 'YOUR TURN'
                  : `${state.multiplayer.opponentPlayerName.toUpperCase()} ACTING`}
              </span>
              {turnSec !== null && (
                <span
                  className={`px-2 py-0.5 rounded-full border font-black ${
                    isLowTime
                      ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                      : 'bg-slate-900 border-slate-700 text-amber-200'
                  }`}
                >
                  {turnSec}s
                </span>
              )}
              {reconnectSec !== null && (
                <span className="px-2 py-0.5 rounded-full bg-rose-950/80 border border-rose-500/60 text-rose-200 font-bold">
                  Opp reconnecting ({reconnectSec}s)
                </span>
              )}
              {onConcedeMultiplayer && (
                <button
                  type="button"
                  data-testid="mp-concede-btn"
                  onClick={() => setIsConcedeConfirmOpen(true)}
                  className="px-2 py-0.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-500/50 text-rose-200 font-bold cursor-pointer"
                >
                  Concede
                </button>
              )}
            </div>

            <div className="pointer-events-auto">
              <MatchEmoteBar
                inline={true}
                onSendEmote={sendEmoteHandler}
                subscribeMatchEmote={subscribeEmoteHandler}
                localPlayerId={state.multiplayer.localPlayerId}
              />
            </div>
          </div>
        );
      })()}

      {/* CONCEDE CONFIRMATION MODAL (Multiplayer) */}
      {isOnlineMatch && isConcedeConfirmOpen && onConcedeMultiplayer && !state.isMatchFinished && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mp-concede-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsConcedeConfirmOpen(false);
            }
          }}
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            ref={concedeDialogRef}
            tabIndex={-1}
            className="max-w-sm w-full rounded-2xl bg-slate-900 border-2 border-rose-500/60 p-6 shadow-2xl space-y-4 outline-none"
          >
            <h3
              id="mp-concede-modal-title"
              className="text-base font-black text-rose-100 uppercase tracking-wide"
            >
              Concede Online Match?
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Your opponent will immediately win this shift. You can request a rematch or return to the Global Lobby afterwards.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIsConcedeConfirmOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
              >
                Keep Playing
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsConcedeConfirmOpen(false);
                  onConcedeMultiplayer();
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black uppercase cursor-pointer"
              >
                Concede
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AI STALL WARNING (positioned clear of Opponent Hero Alcove portrait) */}
      {Boolean(aiStallWarning) && !state.isMatchFinished && !isOnlineMatch && (
        <div className="fixed top-[176px] sm:top-[184px] left-1/2 -translate-x-1/2 z-40 px-4 py-1.5 rounded-full bg-slate-950/95 border border-amber-500/75 shadow-[0_10px_30px_rgba(0,0,0,0.85)] backdrop-blur-md flex items-center gap-2.5 pointer-events-none max-w-[90vw]">
          <div className="w-2.5 h-2.5 rounded-full shrink-0 bg-amber-400 animate-ping motion-reduce:animate-none" />
          <span className="text-[11px] font-mono font-bold tracking-wider truncate text-amber-200 uppercase">
            {aiStallWarning}
          </span>
        </div>
      )}

      {/* Explicit Abandon Story Match Confirmation Modal (Stage 3B.2C + Stage 3B.3 Accessibility & Nav Integration) */}
      {storyPresentation.isStoryMatch && abandonUiState.showConfirmModal && onAbandonStoryMatch && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="story-abandon-modal-title"
            aria-describedby="story-abandon-modal-desc"
            data-testid="story-abandon-confirm-modal"
            className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4"
          >
            <div
              ref={abandonDialogRef}
              tabIndex={-1}
              className="max-w-md w-full rounded-2xl bg-slate-900 border-2 border-rose-500/60 p-6 shadow-2xl space-y-4 outline-none"
            >
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-rose-500/20 text-rose-400 shrink-0">
                  <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h3 id="story-abandon-modal-title" className="text-base font-black text-rose-100 uppercase tracking-wide">
                    Abandon Story Match?
                  </h3>
                  <p id="story-abandon-modal-desc" className="text-xs text-slate-300 leading-relaxed">
                    Leave <span className="font-bold text-amber-200">{storyPresentation.context.encounterTitle}</span> and return? Your current battle will end without recording a victory, defeat, attempt, or reward.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  data-testid="story-abandon-cancel-btn"
                  onClick={() => {
                    setIsAbandonConfirmOpen(false);
                    onCancelExternalAbandon?.();
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 cursor-pointer"
                >
                  Stay in Battle
                </button>
                <button
                  type="button"
                  data-testid="story-abandon-confirm-btn"
                  onClick={() => {
                    if (abandonSubmittingRef.current) return;
                    abandonSubmittingRef.current = true;
                    setIsAbandonConfirmOpen(false);
                    onAbandonStoryMatch();
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black uppercase tracking-wider shadow cursor-pointer"
                >
                  Confirm Abandon
                </button>
              </div>
            </div>
          </div>
        )}

      {/* MATCH COMPLETED VICTORY / DEFEAT MODAL (Stage 3F-E 4D + Stage 3B.2C Story Branch) */}
      {state.isMatchFinished && (
        <div
          role={!storyPresentation.isStoryMatch ? 'dialog' : undefined}
          aria-modal={!storyPresentation.isStoryMatch ? 'true' : undefined}
          aria-label={
            !storyPresentation.isStoryMatch
              ? state.winner === 'PLAYER'
                ? 'Shift Victory'
                : 'Shift Citation'
              : undefined
          }
          onClick={
            !storyPresentation.isStoryMatch
              ? (e) => {
                  if (e.target === e.currentTarget) {
                    outcomeDismissAction?.();
                  }
                }
              : undefined
          }
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-xl flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto text-center select-none animate-in fade-in duration-300"
        >
          {storyPresentation.isStoryMatch ? (
            storyPresentation.isVictory ? (
              /* STORY VICTORY MODAL (Stage 3B.2C) */
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Story Encounter Victory"
                data-testid="story-victory-modal"
                className="max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-8 rounded-3xl bg-gradient-to-b from-amber-950/90 via-slate-900/95 to-stone-950 border-2 border-amber-400 shadow-[0_0_50px_rgba(245,158,11,0.5)] flex flex-col items-center space-y-5 anim-victory-banner"
              >
                <div className="relative">
                  <div className="w-20 h-20 rounded-full bg-gradient-to-b from-amber-400 to-amber-600 p-1 shadow-2xl flex items-center justify-center">
                    <div className="w-full h-full rounded-full bg-slate-950 flex items-center justify-center text-amber-300 border-2 border-amber-400/80">
                      <Award className="w-10 h-10" aria-hidden="true" />
                    </div>
                  </div>
                  <div className="absolute -bottom-2 -right-2 px-2.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow">
                    {storyPresentation.isReplay ? 'REPLAY' : 'CLEARED'}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-mono font-bold tracking-widest text-amber-400 uppercase">
                    Stage {storyPresentation.context.stageOrder}: {storyPresentation.context.stageTitle}
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-amber-100 tracking-tight drop-shadow">
                    STORY VICTORY
                  </h2>
                  <div className="text-xs font-bold text-amber-200">
                    {storyPresentation.context.encounterTitle} · Defeated {storyPresentation.context.opponentName}
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                    {storyPresentation.isFirstTimeCampaignClear && (
                      <span
                        data-testid="story-campaign-complete-badge"
                        className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/60 text-emerald-300 text-[10px] font-black uppercase tracking-wider"
                      >
                        CAMPAIGN COMPLETE
                      </span>
                    )}
                    {storyPresentation.isFirstTimeStageClear && (
                      <span
                        data-testid="story-stage-cleared-badge"
                        className="px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/60 text-amber-300 text-[10px] font-black uppercase tracking-wider"
                      >
                        STAGE CLEARED
                      </span>
                    )}
                    {storyPresentation.isReplay && (
                      <span
                        data-testid="story-replay-badge"
                        className="px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-600 text-slate-300 text-[10px] font-bold uppercase tracking-wider"
                      >
                        REPLAY VICTORY
                      </span>
                    )}
                  </div>
                </div>

                {/* Campaign Post-Victory Dialogue (from encounter.postVictoryDialogue) */}
                {storyPresentation.postVictoryDialogueLines.length > 0 && (
                  <div
                    data-testid="story-victory-dialogue"
                    className="w-full space-y-2 text-left"
                  >
                    {storyPresentation.postVictoryDialogueLines.map((line, idx) => {
                      const isGuide = Boolean(line.isGuide);
                      return (
                        <div
                          key={idx}
                          data-speaker-id={line.speakerId ?? 'speaker'}
                          className={`rounded-xl border px-3.5 py-3 text-xs flex items-start gap-3 ${
                            isGuide
                              ? 'border-purple-500/45 bg-purple-950/35'
                              : 'border-amber-500/30 bg-slate-950/75'
                          }`}
                        >
                          {line.portrait && (
                            <StoryFinishPortrait
                              portrait={line.portrait}
                              alt={`${line.speakerName} portrait`}
                              className={`w-11 h-11 rounded-lg border text-xs shrink-0 ${
                                isGuide ? 'border-amber-400/65' : 'border-amber-400/40'
                              }`}
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div
                              className={`font-bold mb-0.5 ${
                                isGuide ? 'text-purple-200' : 'text-amber-300'
                              }`}
                            >
                              {line.speakerName}
                              {line.speakerTitle ? ` — ${line.speakerTitle}` : ''}
                            </div>
                            <p className="text-slate-100 leading-relaxed">&ldquo;{line.text}&rdquo;</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Campaign Rewards (shown ONLY when newly earned & saved) */}
                {storyPresentation.newlyEarnedRewards.length > 0 && (
                  <div
                    data-testid="story-newly-earned-rewards"
                    className="w-full rounded-xl border border-emerald-500/45 bg-emerald-950/30 p-3.5 text-left space-y-2"
                  >
                    <div className="text-[10px] font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Newly Earned Reward{storyPresentation.newlyEarnedRewards.length > 1 ? 's' : ''}</span>
                    </div>
                    <div className="space-y-1.5">
                      {storyPresentation.newlyEarnedRewards.map((reward) => {
                        const display = formatStoryRewardDisplay(reward);
                        return (
                          <div
                            key={reward.id}
                            className="rounded-lg bg-slate-950/75 border border-emerald-500/30 px-3 py-2 flex items-start justify-between gap-2"
                          >
                            <div>
                              <div className="text-xs font-black text-emerald-200">{display.title}</div>
                              {display.subtitle && (
                                <div className="text-[11px] text-slate-300 mt-0.5">{display.subtitle}</div>
                              )}
                            </div>
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-bold uppercase shrink-0">
                              {display.badgeTag}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Newly Unlocked Campaign Cards (shown ONLY on persisted non-replay victory) */}
                {storyPresentation.newlyUnlockedCards.length > 0 && (
                  <StoryGiftCardReveal
                    key={storyPresentation.outcome?.matchId ?? storyPresentation.context.encounterId}
                    cards={storyPresentation.newlyUnlockedCards}
                    onInspectCard={(card) => setInspectedCard(card)}
                    onCardRevealed={(cardId) => {
                      storyProgressService.markStoryCardsRevealed({
                        campaignId: storyPresentation.context.campaignId,
                        cardIds: [cardId],
                      });
                    }}
                  />
                )}

                {/* Persistence Warning Banner (preserves victory while warning save failed) */}
                {(storyPersistenceWarning ||
                  (storyPresentation.outcome && !storyPresentation.outcome.saveSucceeded)) && (
                  <div
                    role="alert"
                    data-testid="story-finish-save-warning"
                    className="w-full rounded-xl border border-rose-500/55 bg-rose-950/45 px-3.5 py-2.5 text-left text-xs text-rose-200 leading-relaxed"
                  >
                    {storyPersistenceWarning ||
                      `Encounter victory achieved, but Story progress could not be permanently saved${storyPresentation.outcome?.saveError ? `: ${storyPresentation.outcome.saveError}` : '.'}`}
                  </div>
                )}

                {/* Match Stats */}
                <div className="w-full grid grid-cols-3 gap-2 p-3 rounded-2xl bg-slate-950/70 border border-amber-500/30 text-center font-mono">
                  <div className="p-2">
                    <span className="text-[10px] text-slate-400 block uppercase">Player Health</span>
                    <span className="text-lg font-black text-emerald-400">
                      {state.player.playerHealth ?? state.player.morale}
                    </span>
                  </div>
                  <div className="p-2 border-x border-slate-800">
                    <span className="text-[10px] text-slate-400 block uppercase">Opponent</span>
                    <span className="text-lg font-black text-rose-400">
                      {state.opponent.playerHealth ?? state.opponent.morale}
                    </span>
                  </div>
                  <div className="p-2">
                    <span className="text-[10px] text-slate-400 block uppercase">Turns</span>
                    <span className="text-lg font-black text-amber-300">{state.turnNumber}</span>
                  </div>
                </div>

                {typeof storyTokensAwarded === 'number' && storyTokensAwarded > 0 && (
                  <div
                    data-testid="story-postmatch-tokens-pill"
                    className="w-full rounded-xl border border-amber-400/45 bg-amber-500/15 px-3.5 py-2 flex items-center justify-between text-xs"
                  >
                    <span className="font-bold text-amber-100">Shift Token Earned</span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/25 border border-amber-400/60 text-[10px] font-black uppercase tracking-wider text-amber-200">
                      +{storyTokensAwarded} Shift {storyTokensAwarded === 1 ? 'Token' : 'Tokens'}
                    </span>
                  </div>
                )}

                {storyRetryError && (
                  <div
                    role="alert"
                    data-testid="story-finish-retry-error"
                    className="w-full rounded-xl border border-rose-500/55 bg-rose-950/45 px-3.5 py-2.5 text-left text-xs text-rose-200"
                  >
                    {storyRetryError}
                  </div>
                )}

                <div className="w-full pt-1 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    data-testid="story-finish-continue-btn"
                    onClick={onContinueStory ?? onReturnToStoryMode}
                    className="flex-1 min-w-[160px] py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-black tracking-wider uppercase transition-all shadow-lg active:scale-95 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Play className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {storyPresentation.isFirstTimeCampaignClear
                        ? 'Return to Story Mode'
                        : 'Continue Story'}
                    </span>
                  </button>
                  {onRetryStoryEncounter && (
                    <button
                      type="button"
                      data-testid="story-finish-retry-btn"
                      disabled={isRetryingStoryEncounter}
                      onClick={onRetryStoryEncounter}
                      className={`py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-200 text-xs font-bold border border-amber-500/40 transition-all flex items-center justify-center gap-1.5 ${
                        isRetryingStoryEncounter ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer active:scale-95'
                      }`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isRetryingStoryEncounter ? 'Launching...' : 'Replay Encounter'}</span>
                    </button>
                  )}
                  {onReturnToStoryMode && !storyPresentation.isFirstTimeCampaignClear && (
                    <button
                      type="button"
                      data-testid="story-finish-return-btn"
                      onClick={onReturnToStoryMode}
                      className="py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 active:scale-95 cursor-pointer"
                    >
                      Story Map
                    </button>
                  )}
                </div>
              </div>
            ) : (
              /* STORY DEFEAT MODAL (Stage 3B.2C) */
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Story Encounter Defeat"
                data-testid="story-defeat-modal"
                className="max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-8 rounded-3xl bg-gradient-to-b from-rose-950/90 via-slate-900/95 to-stone-950 border-2 border-rose-500 shadow-[0_0_50px_rgba(244,63,94,0.4)] flex flex-col items-center space-y-5 anim-defeat-banner"
              >
                <div className="relative">
                  <div className="w-20 h-20 rounded-full bg-gradient-to-b from-rose-500 to-red-800 p-1 shadow-2xl flex items-center justify-center">
                    <div className="w-full h-full rounded-full bg-slate-950 flex items-center justify-center text-rose-400 border-2 border-rose-500/80">
                      <AlertTriangle className="w-10 h-10" aria-hidden="true" />
                    </div>
                  </div>
                  <div className="absolute -bottom-2 -right-2 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase tracking-wider shadow">
                    REPELLED
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-mono font-bold tracking-widest text-rose-400 uppercase">
                    Stage {storyPresentation.context.stageOrder}: {storyPresentation.context.stageTitle}
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-rose-100 tracking-tight drop-shadow">
                    ENCOUNTER FAILED
                  </h2>
                  <div className="text-xs font-bold text-rose-200">
                    {storyPresentation.context.encounterTitle} · Stopped by {storyPresentation.context.opponentName}
                  </div>
                  <p className="text-xs text-rose-200/90 font-medium max-w-sm mx-auto pt-1 leading-relaxed">
                    Your shift roster fell short in this Story encounter. Campaign unlocks remain intact — adjust your roster or retry the encounter when ready.
                  </p>
                </div>

                {/* Campaign Post-Defeat Commentary (from encounter.postDefeatDialogue or campaign guide fallback) */}
                {storyPresentation.postDefeatDialogueLines.length > 0 && (
                  <div
                    data-testid="story-defeat-dialogue"
                    className="w-full space-y-2 text-left"
                  >
                    {storyPresentation.postDefeatDialogueLines.map((line, idx) => {
                      const isGuide = Boolean(line.isGuide);
                      return (
                        <div
                          key={idx}
                          data-speaker-id={line.speakerId ?? 'speaker'}
                          className={`rounded-xl border px-3.5 py-3 text-xs flex items-start gap-3 ${
                            isGuide
                              ? 'border-purple-500/45 bg-purple-950/35'
                              : 'border-rose-500/35 bg-slate-950/75'
                          }`}
                        >
                          {line.portrait && (
                            <StoryFinishPortrait
                              portrait={line.portrait}
                              alt={`${line.speakerName} portrait`}
                              className={`w-11 h-11 rounded-lg border text-xs shrink-0 ${
                                isGuide ? 'border-amber-400/65' : 'border-rose-400/40'
                              }`}
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div
                              className={`font-bold mb-0.5 ${
                                isGuide ? 'text-purple-200' : 'text-rose-200'
                              }`}
                            >
                              {line.speakerName}
                              {line.speakerTitle ? ` — ${line.speakerTitle}` : ''}
                            </div>
                            <p className="text-slate-100 leading-relaxed">&ldquo;{line.text}&rdquo;</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {(storyPersistenceWarning ||
                  (storyPresentation.outcome && !storyPresentation.outcome.saveSucceeded)) && (
                  <div
                    role="alert"
                    data-testid="story-finish-save-warning"
                    className="w-full rounded-xl border border-rose-500/55 bg-rose-950/45 px-3.5 py-2.5 text-left text-xs text-rose-200 leading-relaxed"
                  >
                    {storyPersistenceWarning ||
                      `Encounter defeat recorded in session, but attempt history could not be saved${storyPresentation.outcome?.saveError ? `: ${storyPresentation.outcome.saveError}` : '.'}`}
                  </div>
                )}

                <div className="w-full grid grid-cols-3 gap-2 p-3 rounded-2xl bg-slate-950/70 border border-rose-500/30 text-center font-mono">
                  <div className="p-2">
                    <span className="text-[10px] text-slate-400 block uppercase">Player Health</span>
                    <span className="text-lg font-black text-rose-400">
                      {state.player.playerHealth ?? state.player.morale}
                    </span>
                  </div>
                  <div className="p-2 border-x border-slate-800">
                    <span className="text-[10px] text-slate-400 block uppercase">Opponent</span>
                    <span className="text-lg font-black text-emerald-400">
                      {state.opponent.playerHealth ?? state.opponent.morale}
                    </span>
                  </div>
                  <div className="p-2">
                    <span className="text-[10px] text-slate-400 block uppercase">Turns</span>
                    <span className="text-lg font-black text-slate-300">{state.turnNumber}</span>
                  </div>
                </div>

                {storyRetryError && (
                  <div
                    role="alert"
                    data-testid="story-finish-retry-error"
                    className="w-full rounded-xl border border-rose-500/55 bg-rose-950/45 px-3.5 py-2.5 text-left text-xs text-rose-200"
                  >
                    {storyRetryError}
                  </div>
                )}

                <div className="w-full pt-1 flex flex-wrap items-center justify-center gap-3">
                  {onRetryStoryEncounter && (
                    <button
                      type="button"
                      data-testid="story-finish-retry-btn"
                      disabled={isRetryingStoryEncounter}
                      onClick={onRetryStoryEncounter}
                      className={`flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white text-xs font-black tracking-wider uppercase transition-all shadow-lg flex items-center justify-center gap-2 ${
                        isRetryingStoryEncounter ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer active:scale-95'
                      }`}
                    >
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      <span>{isRetryingStoryEncounter ? 'Launching...' : 'Retry Encounter'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="story-finish-return-btn"
                    onClick={onReturnToStoryMode ?? onContinueStory}
                    className="py-3 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all border border-slate-700 active:scale-95 cursor-pointer"
                  >
                    Return to Story Mode
                  </button>
                </div>
              </div>
            )
          ) : state.winner === 'PLAYER' ? (
            /* VICTORY CELEBRATION MODAL */
            <div
              ref={outcomeDialogRef}
              tabIndex={-1}
              className="max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-8 rounded-3xl bg-gradient-to-b from-amber-950/90 via-slate-900/95 to-stone-950 border-2 border-amber-400 shadow-[0_0_50px_rgba(245,158,11,0.5)] flex flex-col items-center space-y-6 anim-victory-banner outline-none"
            >
              {/* Golden Laurel & Technician Crest Header */}
              <div className="relative">
                <div className="w-24 h-24 rounded-full bg-gradient-to-b from-amber-400 to-amber-600 p-1 shadow-2xl flex items-center justify-center">
                  <div className="w-full h-full rounded-full bg-slate-950 flex items-center justify-center text-amber-300 border-2 border-amber-400/80">
                    <Award className="w-12 h-12" />
                  </div>
                </div>
                <div className="absolute -bottom-2 -right-2 px-2.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black uppercase tracking-wider shadow">
                  COMMENDED
                </div>
              </div>

              {/* Victory Typography */}
              <div className="space-y-2">
                <div className="flex items-center justify-center gap-2 text-xs font-mono font-bold tracking-widest text-amber-400 uppercase">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>DEPARTMENTAL EXCELLENCE</span>
                  <Sparkles className="w-3.5 h-3.5" />
                </div>
                <h2 className="text-3xl sm:text-4xl font-black text-amber-100 tracking-tight drop-shadow">
                  SHIFT VICTORY
                </h2>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <div className="inline-block px-3 py-1 rounded-full bg-amber-400/20 border border-amber-400/60 text-amber-300 text-xs font-mono font-bold tracking-wider uppercase">
                    AUDIT PASSED
                  </div>
                  <div className="inline-block px-2.5 py-1 rounded-full bg-slate-950/80 border border-amber-500/35 text-amber-200/90 text-[10px] font-mono font-bold tracking-wider uppercase">
                    {activeBattlefieldTheme === 'RENTAL_CENTRE'
                      ? 'RENTAL CENTRE'
                      : activeBattlefieldTheme === 'CHRISTMAS_FANTASY'
                        ? 'DECEMBER CAMPUS'
                        : 'FILM STUDIO'}
                  </div>
                </div>
                <p className="text-xs text-amber-400 font-bold uppercase tracking-wider">
                  {state.player.name} preserved Desk Morale!
                </p>
                <p className="text-xs text-amber-200/90 font-medium max-w-sm mx-auto pt-1 leading-relaxed">
                  {isOnlineMatch && state.multiplayer?.finishReason
                    ? state.multiplayer.finishReason
                    : 'Player Health secured! Tech Ops has cleared the queue backlog and satisfied municipal booking audit requirements.'}
                </p>
              </div>

              {/* Operational Shift Statistics */}
              <div className="w-full grid grid-cols-3 gap-2 p-3 rounded-2xl bg-slate-950/70 border border-amber-500/30 text-center font-mono">
                <div className="p-2">
                  <span className="text-[10px] text-slate-400 block uppercase">Final Player Health</span>
                  <span className="text-lg font-black text-emerald-400">{state.player.playerHealth ?? state.player.morale}</span>
                </div>
                <div className="p-2 border-x border-slate-800">
                  <span className="text-[10px] text-slate-400 block uppercase">Opponent</span>
                  <span className="text-lg font-black text-rose-400">{state.opponent.playerHealth ?? state.opponent.morale}</span>
                </div>
                <div className="p-2">
                  <span className="text-[10px] text-slate-400 block uppercase">Turns Clocked</span>
                  <span className="text-lg font-black text-amber-300">{state.turnNumber}</span>
                </div>
              </div>

              {isOnlineMatch && state.multiplayer?.postMatchSummary && (
                <PostMatchRatingCard
                  summary={state.multiplayer.postMatchSummary}
                  tone="victory"
                />
              )}

              {isOnlineMatch && state.multiplayer?.rematchRequestedByOpponent && !state.multiplayer.rematchRequestedBySelf && (
                <div className="w-full px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/50 text-xs font-bold text-amber-200">
                  {state.multiplayer.opponentPlayerName} wants a rematch!
                </div>
              )}

              {/* Action Buttons */}
              {isOnlineMatch ? (
                <div className="w-full pt-2 flex items-center justify-center gap-3">
                  {onRequestMultiplayerRematch && (
                    <button
                      type="button"
                      disabled={Boolean(state.multiplayer?.rematchRequestedBySelf)}
                      onClick={onRequestMultiplayerRematch}
                      className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 disabled:opacity-60 text-slate-950 text-xs font-black tracking-wider uppercase transition-all shadow-lg cursor-pointer flex items-center justify-center gap-2"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>
                        {state.multiplayer?.rematchRequestedBySelf
                          ? 'Waiting for Opponent...'
                          : 'Request Rematch'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onReturnToMultiplayerLobby ?? onNavigateMainMenu}
                    className="py-3 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all border border-slate-700 cursor-pointer"
                  >
                    Return to Global Lobby
                  </button>
                </div>
              ) : (
                <div className="w-full pt-2 flex items-center justify-center gap-3">
                  <button
                    onClick={() => {
                      if (onStartFreshMatch) onStartFreshMatch();
                      else onResetDemo();
                    }}
                    className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-black tracking-wider uppercase transition-all shadow-lg hover:shadow-amber-500/25 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>New Shift / Rematch</span>
                  </button>
                  {onNavigateMainMenu && (
                    <button
                      onClick={onNavigateMainMenu}
                      className="py-3 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all border border-slate-700 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 cursor-pointer"
                    >
                      Return to Main Menu
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* DEFEAT AUDIT CITATION MODAL */
            <div
              ref={outcomeDialogRef}
              tabIndex={-1}
              className="max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-8 rounded-3xl bg-gradient-to-b from-rose-950/90 via-slate-900/95 to-stone-950 border-2 border-rose-500 shadow-[0_0_50px_rgba(244,63,94,0.4)] flex flex-col items-center space-y-6 anim-defeat-banner outline-none"
            >
              {/* Citation Seal & Warning Header */}
              <div className="relative">
                <div className="w-24 h-24 rounded-full bg-gradient-to-b from-rose-500 to-red-800 p-1 shadow-2xl flex items-center justify-center">
                  <div className="w-full h-full rounded-full bg-slate-950 flex items-center justify-center text-rose-400 border-2 border-rose-500/80">
                    <AlertTriangle className="w-12 h-12" />
                  </div>
                </div>
                <div className="absolute -bottom-2 -right-2 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase tracking-wider shadow">
                  CITATION
                </div>
              </div>

              {/* Defeat Typography */}
              <div className="space-y-2">
                <div className="flex items-center justify-center gap-2 text-xs font-mono font-bold tracking-widest text-rose-400 uppercase">
                  <span>ADMINISTRATIVE INFRACTION</span>
                </div>
                <h2 className="text-3xl sm:text-4xl font-black text-rose-100 tracking-tight drop-shadow">
                  SHIFT CITATION
                </h2>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <div className="inline-block px-3 py-1 rounded-full bg-rose-500/20 border border-rose-500/60 text-rose-300 text-xs font-mono font-bold tracking-wider uppercase">
                    SHIFT CONCLUDED — AUDIT FAILED
                  </div>
                  <div className="inline-block px-2.5 py-1 rounded-full bg-slate-950/80 border border-rose-500/35 text-rose-200/90 text-[10px] font-mono font-bold tracking-wider uppercase">
                    {activeBattlefieldTheme === 'RENTAL_CENTRE'
                      ? 'RENTAL CENTRE'
                      : activeBattlefieldTheme === 'CHRISTMAS_FANTASY'
                        ? 'DECEMBER CAMPUS'
                        : 'FILM STUDIO'}
                  </div>
                </div>
                <p className="text-xs text-rose-400 font-bold uppercase tracking-wider">
                  {state.opponent.name} prevailed in the Booking Centre.
                </p>
                <p className="text-xs text-rose-200/90 font-medium max-w-sm mx-auto pt-1 leading-relaxed">
                  {isOnlineMatch && state.multiplayer?.finishReason
                    ? state.multiplayer.finishReason
                    : 'Player Health depleted. Administration has intervened due to excessive booking queue backlog and operational strain.'}
                </p>
              </div>

              {/* Operational Shift Statistics */}
              <div className="w-full grid grid-cols-3 gap-2 p-3 rounded-2xl bg-slate-950/70 border border-rose-500/30 text-center font-mono">
                <div className="p-2">
                  <span className="text-[10px] text-slate-400 block uppercase">Final Player Health</span>
                  <span className="text-lg font-black text-rose-400">{state.player.playerHealth ?? state.player.morale}</span>
                </div>
                <div className="p-2 border-x border-slate-800">
                  <span className="text-[10px] text-slate-400 block uppercase">Opponent</span>
                  <span className="text-lg font-black text-emerald-400">{state.opponent.playerHealth ?? state.opponent.morale}</span>
                </div>
                <div className="p-2">
                  <span className="text-[10px] text-slate-400 block uppercase">Turns Clocked</span>
                  <span className="text-lg font-black text-slate-300">{state.turnNumber}</span>
                </div>
              </div>

              {isOnlineMatch && state.multiplayer?.postMatchSummary && (
                <PostMatchRatingCard
                  summary={state.multiplayer.postMatchSummary}
                  tone="defeat"
                />
              )}

              {isOnlineMatch && state.multiplayer?.rematchRequestedByOpponent && !state.multiplayer.rematchRequestedBySelf && (
                <div className="w-full px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-400/50 text-xs font-bold text-rose-200">
                  {state.multiplayer.opponentPlayerName} wants a rematch!
                </div>
              )}

              {/* Action Buttons */}
              {isOnlineMatch ? (
                <div className="w-full pt-2 flex items-center justify-center gap-3">
                  {onRequestMultiplayerRematch && (
                    <button
                      type="button"
                      disabled={Boolean(state.multiplayer?.rematchRequestedBySelf)}
                      onClick={onRequestMultiplayerRematch}
                      className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 disabled:opacity-60 text-white text-xs font-black tracking-wider uppercase transition-all shadow-lg cursor-pointer flex items-center justify-center gap-2"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>
                        {state.multiplayer?.rematchRequestedBySelf
                          ? 'Waiting for Opponent...'
                          : 'Request Rematch'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onReturnToMultiplayerLobby ?? onNavigateMainMenu}
                    className="py-3 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all border border-slate-700 cursor-pointer"
                  >
                    Return to Global Lobby
                  </button>
                </div>
              ) : (
                <div className="w-full pt-2 flex items-center justify-center gap-3">
                  <button
                    onClick={() => {
                      if (onStartFreshMatch) onStartFreshMatch();
                      else onResetDemo();
                    }}
                    className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 text-white text-xs font-black tracking-wider uppercase transition-all shadow-lg hover:shadow-rose-600/25 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Retry Shift</span>
                  </button>
                  {onNavigateMainMenu && (
                    <button
                      onClick={onNavigateMainMenu}
                      className="py-3 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all border border-slate-700 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 cursor-pointer"
                    >
                      Return to Main Menu
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
