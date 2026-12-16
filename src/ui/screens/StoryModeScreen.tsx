/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Story Mode Stages 3B.1–3B.3 — Campaign Interface, Navigation, Rewards & Briefing
 *
 * 2D-only campaign browser and encounter briefing screen built on DS-1 primitives
 * (ArenaPanel, ArenaButton, ArenaModal). Consumes Story Mode progression and HYBRID
 * deck resolution contracts strictly read-only on saved decks, and delegates live
 * encounter deployment exclusively through the optional `onStartStoryEncounter` prop
 * (falling back to a preview notice only when no launch handler is supplied).
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookMarked,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Crown,
  Info,
  Layers,
  Lock,
  MapPin,
  MoreHorizontal,
  RefreshCw,
  Shield,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import { AIDifficulty, BattlefieldTheme, GameViewCard, VisualScreenType } from '../types';
import { savedDeckService } from '../archive/savedDeckService';
import { ComicStoryModalPlayer } from '../story/comic/ComicStoryModalPlayer';
import { getEncounterComicScene } from '../story/comic/comicRegistry';
import type { ComicScene } from '../story/comic/comicSchema';
import { cardBridge } from '../archive/cardBridge';
import { OFFICIAL_SET_1_CARDS } from '../officialSet1';
import { SECRET_CARD_ID } from '../secretCards';
import { emitSecretCardReveal, secretCardUnlockService } from '../secretCardUnlockService';
import { CardInspectorModal } from '../components/CardInspectorModal';
import { CardView } from '../components/CardView';
import {
  CampaignDefinition,
  CampaignProgressEvaluation,
  CampaignProgressRecord,
  FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN,
  ReadOnlySavedDeckService,
  ResolvedPortrait,
  STORY_PLAYER_NAME_MAX_LENGTH,
  StoryDeckFallbackReason,
  StoryDeckOption,
  StoryDeckResolutionResult,
  StoryEncounter,
  StoryEncounterLaunchRequest,
  StoryProgressService,
  getCardUnlockHintMap,
  getStoryCustomDeckId,
  createInitialRandomProgressionState,
  isRandomProgressionCampaign,
  normalizeStoryPlayerName,
  reconcileRetroactiveUnlocks,
  resolveUnlockedStoryCardIds,
  StoryRecoveryEvent,
  StoryRosterValidatorFn,
  StoryStage,
  StoryStageProgressState,
  campaignRegistry,
  evaluateCampaignProgress,
  isUx2IllustratedCampaign,
  resolveEncounterFeatureArt,
  resolveStoryBattlefieldTheme,
  resolveStoryPlayerDeck,
  resolveStoryUx2Portrait,
  listStoryDeckOptions,
  storyProgressService,
  validateExplicitStoryDeckChoice,
} from '../story';
import {
  StoryPortraitImg,
  resolvePortraitDisplayMode,
} from '../story/components/StoryPortraitImg';
import { BookingCentreHeroBanner } from '../story/components/BookingCentreHeroBanner';
import { SemesterJourneyMap } from '../story/components/SemesterJourneyMap';
import {
  EncounterCardTile,
  getEncounterStatusBadgeMeta,
} from '../story/components/EncounterCardTile';
import { ArenaButton } from '../components/ui/ArenaButton';
import { ArenaModal } from '../components/ui/ArenaModal';
import { ArenaPanel } from '../components/ui/ArenaPanel';
import { accountClient } from '../multiplayer/accountClient';

export const DEFAULT_STORY_CAMPAIGN_ID = 'fall-of-the-booking-centre';

export interface StoryStageWithProgress {
  stage: StoryStage;
  progress: StoryStageProgressState;
}

export interface StoryActGroup {
  actKey: string;
  actTitle: string;
  stages: StoryStageWithProgress[];
  completedStageCount: number;
  totalStageCount: number;
}

export interface StoryModeScreenProps {
  onNavigate: (screen: VisualScreenType) => void;
  campaignId?: string;
  progressService?: StoryProgressService;
  deckService?: ReadOnlySavedDeckService;
  rosterValidator?: StoryRosterValidatorFn;
  onStartStoryEncounter?: (
    request: StoryEncounterLaunchRequest
  ) => Promise<{ ok: boolean; error?: string; validationErrors?: string[] }> | void;
  onOpenDeckBuilderFromBriefing?: (target: {
    campaignId?: string;
    stageId: string;
    encounterId: string;
    encounterTitle: string;
    editStoryCustomDeck?: boolean;
  }) => void;
  storyPersistenceWarning?: string | null;
  onDismissStoryPersistenceWarning?: () => void;
  initialBriefingTarget?: { stageId: string; encounterId: string } | null;
  onConsumeInitialBriefingTarget?: () => void;
  initialVaultOpen?: boolean;
}

/**
 * Translates a `StoryRecoveryEvent` accurately without claiming backup restoration
 * when corrupt primary data had to be reset.
 */
export function formatStoryRecoveryMessage(event: StoryRecoveryEvent): string {
  const isPartialRepair = event.reason.toLowerCase().includes('malformed nested');
  if (isPartialRepair) {
    return event.recoveryPreserved
      ? 'Corrupted Story Mode fields were repaired while preserving intact campaign progress (an archive snapshot of the previous record was saved locally).'
      : 'Corrupted Story Mode fields were repaired while preserving intact campaign progress (a local backup archive could not be saved).';
  }
  if (event.recoveryPreserved) {
    return 'Saved Story Mode progress data was unreadable and had to be reset. An unreadable quarantine copy was saved locally.';
  }
  return `Saved Story Mode progress data was unreadable and had to be reset; prior data could not be recovered or archived locally.${event.recoveryError ? ` (${event.recoveryError})` : ''}`;
}

/**
 * Resolves next Act tab key for accessible keyboard navigation (`ArrowLeft`, `ArrowRight`, `Home`, `End`).
 */
export function resolveNextActKeyOnKeyDown(params: {
  key: string;
  currentIndex: number;
  actKeys: readonly string[];
}): string | null {
  const { key, currentIndex, actKeys } = params;
  if (actKeys.length === 0 || currentIndex < 0 || currentIndex >= actKeys.length) {
    return null;
  }
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return actKeys[(currentIndex + 1) % actKeys.length];
    case 'ArrowLeft':
    case 'ArrowUp':
      return actKeys[(currentIndex - 1 + actKeys.length) % actKeys.length];
    case 'Home':
      return actKeys[0];
    case 'End':
      return actKeys[actKeys.length - 1];
    default:
      return null;
  }
}

function toActSlug(actKey: string): string {
  return actKey.toLowerCase().replace(/\s+/g, '-');
}

export interface StoryNameGateState {
  mode: 'NEW_CAMPAIGN' | 'LEGACY_REGISTRATION' | 'LOCKED';
  lockedPlayerName: string | null;
}

/**
 * Determines whether the Story campaign requires first-shift name setup,
 * one-time name registration for a legacy V1 save, or already has a locked clerk name.
 */
export function resolveStoryNameGateState(
  progressRecord: CampaignProgressRecord | null
): StoryNameGateState {
  if (progressRecord) {
    const locked = normalizeStoryPlayerName(progressRecord.playerName);
    if (locked) {
      return { mode: 'LOCKED', lockedPlayerName: locked };
    }
    const hasExistingProgress =
      progressRecord.completedEncounterIds.length > 0 ||
      progressRecord.completedStageIds.length > 0 ||
      progressRecord.unlockedRewardIds.length > 0 ||
      Object.keys(progressRecord.encounterStats ?? {}).length > 0 ||
      (progressRecord.unlockedCardIds?.length ?? 0) > 0 ||
      Boolean(progressRecord.storyCampaignDeck);
    if (hasExistingProgress) {
      return { mode: 'LEGACY_REGISTRATION', lockedPlayerName: null };
    }
  }
  return { mode: 'NEW_CAMPAIGN', lockedPlayerName: null };
}

/**
 * Resolves a stage-specific or campaign-completion guide check-in line strictly from campaign data.
 * Returns `null` when the campaign defines no guide or no matching check-in line.
 */
export function resolveCampaignGuideCheckIn(
  campaign: CampaignDefinition,
  params: {
    stageId?: string | null;
    isCampaignCompleted: boolean;
  }
): string | null {
  if (!campaign.guideCharacterId || !campaign.characters[campaign.guideCharacterId]) {
    return null;
  }
  if (params.isCampaignCompleted) {
    const completionLine = campaign.guideConfig?.completionCheckIn?.trim();
    return completionLine && completionLine.length > 0 ? completionLine : null;
  }
  const orderedStages = [...campaign.stages].sort((a, b) => a.order - b.order);
  const targetStage =
    (params.stageId ? orderedStages.find((s) => s.id === params.stageId) : undefined) ??
    orderedStages[0];
  const line = targetStage?.guideCheckIn?.trim();
  return line && line.length > 0 ? line : null;
}

export { resolvePortraitDisplayMode };

export function isFirstVickySecretAvatarTarget(
  encounterId: string,
  opponentId?: string | null
): boolean {
  return encounterId === 's4-e3-boss-voss' && opponentId === 'vicky-kao';
}

/**
 * Renders opponent character portrait image when `portrait.src` is supplied,
 * falling back deterministically to the monogram badge if missing or `onError` fires.
 */
export const StoryCharacterPortrait: React.FC<{
  portrait: ResolvedPortrait;
  alt: string;
  className: string;
}> = ({ portrait, alt, className }) => (
  <StoryPortraitImg portrait={portrait} alt={alt} className={className} />
);

/**
 * Hook-owning portrait wrapper for Vicky Kao's first Story encounter avatar appearance.
 * Kept separate so EncounterBriefingModal stays a pure function.
 */
const VickyFirstAvatarPortrait: React.FC<{
  portrait: ResolvedPortrait;
  alt: string;
  className: string;
}> = ({ portrait, alt, className }) => {
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() =>
    secretCardUnlockService.isUnlocked(SECRET_CARD_ID.SECONDHAND_SPAGHETTI)
  );

  useEffect(() => {
    setIsUnlocked(secretCardUnlockService.isUnlocked(SECRET_CARD_ID.SECONDHAND_SPAGHETTI));
    return secretCardUnlockService.subscribe(() => {
      setIsUnlocked(secretCardUnlockService.isUnlocked(SECRET_CARD_ID.SECONDHAND_SPAGHETTI));
    });
  }, []);

  if (isUnlocked) {
    return <StoryCharacterPortrait portrait={portrait} alt={alt} className={className} />;
  }

  const handleActivate = () => {
    const res = secretCardUnlockService.unlockSecretCard(SECRET_CARD_ID.SECONDHAND_SPAGHETTI);
    if (res.newlyUnlocked) {
      emitSecretCardReveal(SECRET_CARD_ID.SECONDHAND_SPAGHETTI);
    }
    setIsUnlocked(true);
  };

  return (
    <button
      type="button"
      data-testid="story-vicky-first-avatar-trigger"
      aria-label={alt}
      onClick={handleActivate}
      className="bw-secret-vicky-shimmer relative rounded-xl p-0 border-0 bg-transparent cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 shrink-0"
    >
      <StoryCharacterPortrait portrait={portrait} alt={alt} className={className} />
    </button>
  );
};

export function formatActDisplayTitle(
  actLabel?: string,
  actTitles?: Record<string, string>
): string {
  const raw = (actLabel || '').trim();
  const key = (raw || 'CAMPAIGN').toUpperCase();
  if (actTitles) {
    if (raw && actTitles[raw]) return actTitles[raw];
    if (actTitles[key]) return actTitles[key];
  }
  return raw || 'Campaign';
}

export function groupStagesByAct(
  campaign: CampaignDefinition,
  evaluation: CampaignProgressEvaluation
): StoryActGroup[] {
  const progressByStageId = new Map<string, StoryStageProgressState>();
  for (const stageProg of evaluation.stages) {
    progressByStageId.set(stageProg.stageId, stageProg);
  }

  const orderedStages = [...campaign.stages].sort((a, b) => a.order - b.order);
  const groups = new Map<string, StoryStageWithProgress[]>();

  for (const stage of orderedStages) {
    const progress = progressByStageId.get(stage.id);
    if (!progress) continue;
    const actKey = (stage.actLabel || 'CAMPAIGN').trim().toUpperCase();
    const bucket = groups.get(actKey) || [];
    bucket.push({ stage, progress });
    groups.set(actKey, bucket);
  }

  return Array.from(groups.entries()).map(([actKey, stages]) => ({
    actKey,
    actTitle: formatActDisplayTitle(stages[0]?.stage.actLabel ?? actKey, campaign.actTitles),
    stages,
    completedStageCount: stages.filter((s) => s.progress.isCompleted).length,
    totalStageCount: stages.length,
  }));
}

/**
 * Selects the single stage that should default expanded inside an Act accordion:
 * current frontier stage first, else earliest unlocked incomplete stage,
 * else the final stage if the Act is cleared, else the first stage.
 */
export function getDefaultExpandedStageId(actGroup: StoryActGroup | undefined): string | null {
  if (!actGroup || actGroup.stages.length === 0) return null;
  const current = actGroup.stages.find((s) => s.progress.status === 'CURRENT');
  if (current) return current.stage.id;
  const firstAvailable = actGroup.stages.find(
    (s) => s.progress.isUnlocked && !s.progress.isCompleted
  );
  if (firstAvailable) return firstAvailable.stage.id;
  const allCompleted = actGroup.stages.every((s) => s.progress.isCompleted);
  if (allCompleted) return actGroup.stages[actGroup.stages.length - 1].stage.id;
  return actGroup.stages[0].stage.id;
}

export function formatDifficultyLabel(difficulty: AIDifficulty): string {
  switch (difficulty) {
    case 'FIRST_YEAR':
      return 'Level 1 · First Year';
    case 'WORK_STUDY':
      return 'Level 2 · Work Study';
    case 'TECHNOLOGIST':
      return 'Level 3 · Technologist';
    case 'COORDINATOR':
      return 'Level 4 · Coordinator';
    case 'DEPARTMENT_HEAD':
      return 'Level 5 · Dept Head';
    case 'THESIS_DEFENCE':
      return 'Level 6 · Thesis Defence';
    default:
      return difficulty;
  }
}

export function formatBattlefieldThemeLabel(theme: BattlefieldTheme): string {
  switch (theme) {
    case 'RENTAL_CENTRE':
      return 'Media Equipment Rental Centre';
    case 'FILM_STUDIO':
      return 'Film Studio Soundstage';
    case 'CHRISTMAS_FANTASY':
      return 'Christmas Fantasy Battlefield';
    default:
      return theme;
  }
}

/**
 * Translates internal StoryDeckFallbackReason codes into clear player-facing messages.
 * Internal enum tokens must never be surfaced directly in UI copy.
 */
export function formatDeckFallbackNotice(result: StoryDeckResolutionResult): string | null {
  const reason: StoryDeckFallbackReason = result.fallbackReason;
  switch (reason) {
    case 'NONE':
    case 'EXPLICIT_STARTER_SELECTED':
      return null;
    case 'SYSTEM_DEFAULT_ACTIVE_DECK':
      return 'Offering the official campaign starter roster. You may deploy immediately or choose any valid saved deck.';
    case 'NO_SAVED_DECKS':
      return 'No custom saved rosters were found, so the official campaign starter roster is ready for deployment.';
    case 'PREFERRED_DECK_MISSING':
      return 'Your previously selected Story Mode roster could not be found. Please confirm the campaign starter or choose a different deck.';
    case 'STORY_CUSTOM_DECK_INVALID':
      return 'Your Story custom roster does not currently satisfy campaign legality rules (30 cards, unlocked Official Set 1 + Imported cards). Please update it or confirm the campaign starter.';
    case 'PREFERRED_DECK_INVALID':
      return 'Your previously selected Story Mode roster is not currently tournament-legal. Please choose a valid deck or confirm the campaign starter.';
    case 'ACTIVE_DECK_MISSING':
      return 'No active roster is currently selected. Please choose a valid deck or confirm the campaign starter.';
    case 'ACTIVE_DECK_INVALID':
      return 'Your active saved roster does not meet tournament rules. Please choose a valid deck or confirm the campaign starter.';
    case 'PROVIDED_STARTER_UNAVAILABLE':
      return 'No valid Story Mode roster is available. Please assemble a legal 30-card roster in the Deck Builder.';
    default:
      return null;
  }
}

export function getRecommendedTargetForCampaign(
  campaign: CampaignDefinition,
  evaluation: CampaignProgressEvaluation
): { stage: StoryStage; encounter: StoryEncounter } | null {
  const rec = evaluation.recommended;
  if (rec.status !== 'AVAILABLE') {
    return null;
  }
  const stage = campaign.stages.find((s) => s.id === rec.stageId);
  const encounter = stage?.encounters.find((e) => e.id === rec.encounterId);
  if (!stage || !encounter) return null;
  return { stage, encounter };
}

export const StoryModeScreen: React.FC<StoryModeScreenProps> = ({
  onNavigate,
  campaignId = DEFAULT_STORY_CAMPAIGN_ID,
  progressService = storyProgressService,
  deckService = savedDeckService,
  rosterValidator,
  onStartStoryEncounter,
  onOpenDeckBuilderFromBriefing,
  storyPersistenceWarning = null,
  onDismissStoryPersistenceWarning,
  initialBriefingTarget = null,
  onConsumeInitialBriefingTarget,
  initialVaultOpen = false,
}) => {
  const campaign = campaignRegistry.getById(campaignId);

  const [progressVersion, setProgressVersion] = useState<number>(0);
  const [recoveryNotice, setRecoveryNotice] = useState<StoryRecoveryEvent | null>(null);
  const [selectedActKey, setSelectedActKey] = useState<string>(() => {
    if (initialBriefingTarget && campaign) {
      const targetStage = campaign.stages.find((s) => s.id === initialBriefingTarget.stageId);
      if (targetStage) {
        return (targetStage.actLabel || 'CAMPAIGN').trim().toUpperCase();
      }
    }
    if (campaign) {
      const initEval = evaluateCampaignProgress(
        campaign,
        progressService.getCampaignProgress(campaign.id)
      );
      const currentStage = campaign.stages.find((s) => s.id === initEval.currentStageId);
      if (currentStage) {
        return (currentStage.actLabel || 'CAMPAIGN').trim().toUpperCase();
      }
      if (campaign.stages[0]) {
        return (campaign.stages[0].actLabel || 'CAMPAIGN').trim().toUpperCase();
      }
    }
    return 'CAMPAIGN';
  });

  const [briefingTarget, setBriefingTarget] = useState<{
    stageId: string;
    encounterId: string;
  } | null>(() => {
    if (!initialBriefingTarget || !campaign) return null;
    const initEval = evaluateCampaignProgress(
      campaign,
      progressService.getCampaignProgress(campaign.id)
    );
    const stageProg = initEval.stages.find((s) => s.stageId === initialBriefingTarget.stageId);
    const encProg = stageProg?.encounters.find(
      (e) => e.encounterId === initialBriefingTarget.encounterId
    );
    if (!encProg || !encProg.isUnlocked || encProg.status === 'LOCKED') return null;
    return initialBriefingTarget;
  });

  const [deckResolution, setDeckResolution] = useState<StoryDeckResolutionResult | null>(null);
  const [deckOptions, setDeckOptions] = useState<StoryDeckOption[]>([]);
  const [isResolvingDeck, setIsResolvingDeck] = useState<boolean>(false);
  const [isDeckPickerOpen, setIsDeckPickerOpen] = useState<boolean>(false);
  const [hasConfirmedChoice, setHasConfirmedChoice] = useState<boolean>(false);
  const [deckChoiceError, setDeckChoiceError] = useState<string | null>(null);
  const [deckPreferenceSaveWarning, setDeckPreferenceSaveWarning] = useState<string | null>(null);
  const [isLaunchingEncounter, setIsLaunchingEncounter] = useState<boolean>(false);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [isVaultOpen, setIsVaultOpen] = useState<boolean>(Boolean(initialVaultOpen));
  const [vaultTab, setVaultTab] = useState<'OFFICIAL' | 'IMPORTED'>('OFFICIAL');
  const [vaultImportedCards, setVaultImportedCards] = useState<GameViewCard[]>([]);
  const [vaultInspectedState, setVaultInspectedState] = useState<{
    card: GameViewCard;
    isLocked: boolean;
    lockedHint?: string;
  } | null>(null);
  const [playerNameInput, setPlayerNameInput] = useState<string>(() => {
    return (
      accountClient
        .getSnapshot()
        .profile?.displayTag?.slice(0, STORY_PLAYER_NAME_MAX_LENGTH) ?? ''
    );
  });
  const [playerNameError, setPlayerNameError] = useState<string | null>(null);
  const [isNameModalDismissed, setIsNameModalDismissed] = useState<boolean>(false);
  const hasEditedNameRef = useRef<boolean>(false);
  const [isNewCampaignModalOpen, setIsNewCampaignModalOpen] = useState<boolean>(false);
  const [isSynopsisOpen, setIsSynopsisOpen] = useState<boolean>(false);
  const [isMobileUtilityOpen, setIsMobileUtilityOpen] = useState<boolean>(false);
  const [stageExpandOverrides, setStageExpandOverrides] = useState<Record<string, boolean>>({});
  const [focusedMapStageId, setFocusedMapStageId] = useState<string | null>(null);
  const [isPageHidden, setIsPageHidden] = useState<boolean>(false);
  const [placeholderLaunchInfo, setPlaceholderLaunchInfo] = useState<{
    encounterTitle: string;
    deckName: string;
  } | null>(null);

  const deckResolveRequestRef = useRef<number>(0);
  const deckSelectionRequestRef = useRef<number>(0);
  const activeBriefingKeyRef = useRef<string | null>(null);
  const actTabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const resetBriefingModalState = () => {
    deckResolveRequestRef.current += 1;
    deckSelectionRequestRef.current += 1;
    activeBriefingKeyRef.current = null;
    setBriefingTarget(null);
    setDeckResolution(null);
    setDeckOptions([]);
    setPlaceholderLaunchInfo(null);
    setDeckChoiceError(null);
    setDeckPreferenceSaveWarning(null);
    setLaunchError(null);
    setIsLaunchingEncounter(false);
    setHasConfirmedChoice(false);
    setIsDeckPickerOpen(false);
    setIsResolvingDeck(false);
  };

  // Pause subtle Story Mode idle CSS animations when the browser tab is hidden
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => {
      setIsPageHidden(Boolean(document.hidden));
    };
    handleVisibility();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Consume any pending progress recovery event once on mount
  useEffect(() => {
    const pending = progressService.getPendingRecoveryEvent();
    if (pending) {
      const consumed = progressService.consumePendingRecoveryEvent();
      if (consumed) {
        setRecoveryNotice(consumed);
      }
    }
  }, [progressService]);

  const progressRecord = useMemo(() => {
    if (!campaign) return null;
    return progressService.getCampaignProgress(campaign.id);
    // progressVersion forces re-read after preferredPlayerDeckId updates
  }, [campaign, progressService, progressVersion]);

  const nameGateState = useMemo(
    () => resolveStoryNameGateState(progressRecord),
    [progressRecord]
  );

  useEffect(() => {
    return accountClient.subscribe((snap) => {
      if (hasEditedNameRef.current) return;
      const tag = snap.profile?.displayTag?.slice(0, STORY_PLAYER_NAME_MAX_LENGTH) ?? '';
      if (!tag) return;
      setPlayerNameInput((prev) => (prev.trim().length === 0 ? tag : prev));
    });
  }, []);

  const guideCharacter = useMemo(() => {
    const guideId = campaign?.guideCharacterId;
    return guideId ? campaign?.characters[guideId] ?? null : null;
  }, [campaign]);
  const guidePortrait = useMemo(
    () =>
      guideCharacter && campaign
        ? resolveStoryUx2Portrait(campaign.id, guideCharacter)
        : null,
    [campaign, guideCharacter]
  );

  // Retroactively reconcile unlocked cards for pre-Stage-4 saves (idempotent)
  useEffect(() => {
    if (!campaign || !progressRecord || isRandomProgressionCampaign(progressRecord)) return;
    const officialIds = OFFICIAL_SET_1_CARDS.map((c) => c.playableCardId);
    const recon = reconcileRetroactiveUnlocks(campaign, progressRecord, officialIds);
    if (recon.changed) {
      const saveRes = progressService.reconcileCampaignCardUnlocks({
        campaignId: campaign.id,
        contentVersion: campaign.contentVersion,
        unlockedCardIds: recon.unlockedCardIds,
        rewardIds: recon.missingRewardIds,
      });
      if (saveRes.changed) {
        setProgressVersion((v) => v + 1);
      }
    }
  }, [campaign, progressRecord, progressService]);

  const isRandomMode = useMemo(
    () => isRandomProgressionCampaign(progressRecord),
    [progressRecord]
  );

  const officialVaultCards = useMemo(() => cardBridge.getOfficialSet1Cards(), []);
  const staticImportedVaultCards = useMemo(
    () => cardBridge.getPermanentImportedCardsSync(),
    []
  );

  const unlockedStoryIdSet = useMemo(() => {
    if (!campaign) return new Set<string>();
    const officialIds = OFFICIAL_SET_1_CARDS.map((c) => c.playableCardId);
    const eligibleIds = isRandomMode
      ? Array.from(
          new Set([
            ...(progressRecord?.randomProgression?.eligibleCardIds ?? []),
            ...officialIds,
            ...staticImportedVaultCards.map((c) => c.templateId),
          ])
        )
      : officialIds;
    return new Set(resolveUnlockedStoryCardIds(campaign, progressRecord, eligibleIds));
  }, [campaign, progressRecord, isRandomMode, staticImportedVaultCards]);

  const unlockedOfficialIdSet = useMemo(() => {
    const out = new Set<string>();
    for (const card of officialVaultCards) {
      if (unlockedStoryIdSet.has(card.templateId)) {
        out.add(card.templateId);
      }
    }
    return out;
  }, [officialVaultCards, unlockedStoryIdSet]);

  const unlockedImportedCount = useMemo(
    () =>
      staticImportedVaultCards.reduce(
        (count, card) => count + (unlockedStoryIdSet.has(card.templateId) ? 1 : 0),
        0
      ),
    [staticImportedVaultCards, unlockedStoryIdSet]
  );

  const vaultEligibleTotalCount = isRandomMode
    ? officialVaultCards.length + staticImportedVaultCards.length
    : officialVaultCards.length;
  const vaultUnlockedTotalCount = isRandomMode
    ? unlockedOfficialIdSet.size + unlockedImportedCount
    : unlockedOfficialIdSet.size;

  const unlockHints = useMemo(
    () => (campaign ? getCardUnlockHintMap(campaign, progressRecord) : {}),
    [campaign, progressRecord]
  );

  useEffect(() => {
    if (!isVaultOpen) {
      setVaultImportedCards([]);
      return;
    }
    let active = true;
    const acquiredArchiveIds: string[] = [];
    const officialIds = new Set(OFFICIAL_SET_1_CARDS.map((c) => c.playableCardId));
    cardBridge
      .getUnifiedPlayableCatalog()
      .then((cards) => {
        const imported = cards.filter(
          (c) => !officialIds.has(c.templateId) && !officialIds.has(c.id)
        );
        for (const c of imported) {
          const aId = cardBridge.getArchiveIdForCard(c.templateId) || cardBridge.getArchiveIdForCard(c.id);
          if (aId) acquiredArchiveIds.push(aId);
        }
        if (!active) {
          acquiredArchiveIds.forEach((id) => cardBridge.releaseArtwork(id, 'FRONT'));
          return;
        }
        setVaultImportedCards(imported);
      })
      .catch(() => {
        if (!active) return;
        setVaultImportedCards([]);
      });
    return () => {
      active = false;
      acquiredArchiveIds.forEach((id) => cardBridge.releaseArtwork(id, 'FRONT'));
    };
  }, [isVaultOpen]);

  const evaluation = useMemo(() => {
    if (!campaign) return null;
    return evaluateCampaignProgress(campaign, progressRecord);
  }, [campaign, progressRecord]);

  const actGroups = useMemo(() => {
    if (!campaign || !evaluation) return [];
    return groupStagesByAct(campaign, evaluation);
  }, [campaign, evaluation]);

  const isStoragePersistent = progressService.isPersistentStore();

  const prevCampaignIdRef = useRef<string | undefined>(campaign?.id);

  // Reset open briefing state only on actual campaign changes, and sync selectedActKey
  useEffect(() => {
    if (prevCampaignIdRef.current !== campaign?.id) {
      prevCampaignIdRef.current = campaign?.id;
      resetBriefingModalState();
      setStageExpandOverrides({});
      setFocusedMapStageId(null);
      setIsSynopsisOpen(false);
      setIsMobileUtilityOpen(false);
    }
    if (!campaign || !evaluation || actGroups.length === 0) return;
    const currentStage = campaign.stages.find((s) => s.id === evaluation.currentStageId);
    if (currentStage?.actLabel) {
      const normalized = currentStage.actLabel.trim().toUpperCase();
      if (actGroups.some((g) => g.actKey === normalized)) {
        setSelectedActKey(normalized);
        return;
      }
    }
    if (!actGroups.some((g) => g.actKey === selectedActKey)) {
      setSelectedActKey(actGroups[0].actKey);
    }
  }, [campaign?.id]);

  // Open requested next-encounter briefing from Continue Story (never auto-launches)
  useEffect(() => {
    if (!initialBriefingTarget || !campaign || !evaluation) return;
    const stage = campaign.stages.find((s) => s.id === initialBriefingTarget.stageId);
    const stageProg = evaluation.stages.find((s) => s.stageId === initialBriefingTarget.stageId);
    const encounter = stage?.encounters.find((e) => e.id === initialBriefingTarget.encounterId);
    const encProg = stageProg?.encounters.find(
      (e) => e.encounterId === initialBriefingTarget.encounterId
    );
    if (stage && encounter && encProg && encProg.isUnlocked && encProg.status !== 'LOCKED') {
      if (
        !briefingTarget ||
        briefingTarget.stageId !== stage.id ||
        briefingTarget.encounterId !== encounter.id
      ) {
        openEncounterBriefing(stage, encounter);
      } else if (stage.actLabel) {
        setSelectedActKey(stage.actLabel.trim().toUpperCase());
      }
    }
    onConsumeInitialBriefingTarget?.();
  }, [initialBriefingTarget, campaign?.id]);

  // Resolve active briefing stage, encounter, and status from campaign + evaluation
  const briefingData = useMemo(() => {
    if (!campaign || !evaluation || !briefingTarget) return null;
    const stage = campaign.stages.find((s) => s.id === briefingTarget.stageId);
    const stageProg = evaluation.stages.find((s) => s.stageId === briefingTarget.stageId);
    if (!stage || !stageProg) return null;
    const encIdx = stage.encounters.findIndex((e) => e.id === briefingTarget.encounterId);
    if (encIdx < 0) return null;
    const encounter = stage.encounters[encIdx];
    const encounterProg = stageProg.encounters.find((e) => e.encounterId === encounter.id);
    if (!encounterProg) return null;
    return { stage, stageProg, encounter, encounterProg, encounterIndex: encIdx };
  }, [campaign, evaluation, briefingTarget]);

  const openEncounterBriefing = (stage: StoryStage, encounter: StoryEncounter) => {
    if (!campaign) return;
    if (nameGateState.mode !== 'LOCKED') {
      setIsNameModalDismissed(false);
      return;
    }
    if (stage.actLabel) {
      setSelectedActKey(stage.actLabel.trim().toUpperCase());
    }
    deckResolveRequestRef.current += 1;
    deckSelectionRequestRef.current += 1;
    activeBriefingKeyRef.current = `${campaign.id}::${stage.id}::${encounter.id}`;
    setDeckResolution(null);
    setDeckOptions([]);
    setPlaceholderLaunchInfo(null);
    setDeckChoiceError(null);
    setDeckPreferenceSaveWarning(null);
    setLaunchError(null);
    setIsLaunchingEncounter(false);
    setHasConfirmedChoice(false);
    setIsDeckPickerOpen(false);
    setIsResolvingDeck(true);
    setBriefingTarget({ stageId: stage.id, encounterId: encounter.id });
  };

  // Load HYBRID player deck resolution & picker options whenever briefing opens
  useEffect(() => {
    if (!campaign || !briefingTarget) return;

    const reqId = ++deckResolveRequestRef.current;
    activeBriefingKeyRef.current = `${campaign.id}::${briefingTarget.stageId}::${briefingTarget.encounterId}`;
    setDeckResolution(null);
    setDeckOptions([]);
    setHasConfirmedChoice(false);
    setIsResolvingDeck(true);
    setDeckChoiceError(null);

    const currentProgress = progressService.getCampaignProgress(campaign.id);
    const preferredId = currentProgress?.preferredPlayerDeckId ?? null;

    Promise.all([
      resolveStoryPlayerDeck({
        campaign,
        preferredPlayerDeckId: preferredId,
        progress: currentProgress,
        deckService,
        rosterValidator,
      }),
      listStoryDeckOptions({
        campaign,
        progress: currentProgress,
        deckService,
        rosterValidator,
      }),
    ])
      .then(([resolution, options]) => {
        if (deckResolveRequestRef.current !== reqId) return;
        setDeckResolution(resolution);
        setDeckOptions(options);
        setHasConfirmedChoice(!resolution.requiresPlayerChoice);
        if (resolution.requiresPlayerChoice) {
          setIsDeckPickerOpen(true);
        }
        setIsResolvingDeck(false);
      })
      .catch(() => {
        if (deckResolveRequestRef.current !== reqId) return;
        setDeckResolution(null);
        setDeckOptions([]);
        setHasConfirmedChoice(false);
        setDeckChoiceError('Unable to evaluate available rosters right now.');
        setIsResolvingDeck(false);
      });

    return () => {
      deckResolveRequestRef.current += 1;
      deckSelectionRequestRef.current += 1;
    };
  }, [campaign, briefingTarget?.stageId, briefingTarget?.encounterId, progressService, deckService, rosterValidator]);

  const handleSelectBriefingDeck = async (deckId: string) => {
    if (!campaign || !briefingTarget) return;
    const selectionReqId = ++deckSelectionRequestRef.current;
    const expectedBriefingKey = `${campaign.id}::${briefingTarget.stageId}::${briefingTarget.encounterId}`;
    const targetCampaignId = campaign.id;
    const targetContentVersion = campaign.contentVersion;

    setDeckChoiceError(null);
    setPlaceholderLaunchInfo(null);

    try {
      const validation = await validateExplicitStoryDeckChoice({
        campaign,
        deckId,
        progress: progressService.getCampaignProgress(campaign.id),
        deckService,
        rosterValidator,
      });

      if (
        deckSelectionRequestRef.current !== selectionReqId ||
        activeBriefingKeyRef.current !== expectedBriefingKey
      ) {
        return;
      }

      if (!validation.valid || !validation.deck || !validation.source) {
        setDeckChoiceError(
          validation.validationErrors[0] || 'Selected deck does not meet tournament compliance rules.'
        );
        return;
      }

      const prefSaveResult = progressService.setPreferredPlayerDeckId({
        campaignId: targetCampaignId,
        contentVersion: targetContentVersion,
        deckId: validation.deck.id,
      });

      if (!prefSaveResult.success) {
        setDeckPreferenceSaveWarning(
          `Selected roster is ready for this briefing, but your default roster preference could not be saved${prefSaveResult.error ? `: ${prefSaveResult.error}` : '.'}`
        );
      } else {
        setDeckPreferenceSaveWarning(null);
      }

      const isProvidedStarter = validation.source === 'PROVIDED_STARTER';
      setDeckResolution({
        resolved: true,
        deck: validation.deck,
        source: validation.source,
        usedFallback: isProvidedStarter,
        fallbackReason: isProvidedStarter ? 'EXPLICIT_STARTER_SELECTED' : 'NONE',
        requiresPlayerChoice: false,
        validationErrors: [],
      });
      setHasConfirmedChoice(true);
      setProgressVersion((v) => v + 1);
    } catch {
      if (
        deckSelectionRequestRef.current !== selectionReqId ||
        activeBriefingKeyRef.current !== expectedBriefingKey
      ) {
        return;
      }
      setDeckChoiceError('Unable to validate the selected roster right now.');
    }
  };

  const handleContinueCampaign = () => {
    if (!campaign || !evaluation) return;
    if (nameGateState.mode !== 'LOCKED') {
      setIsNameModalDismissed(false);
      return;
    }
    const recommended = getRecommendedTargetForCampaign(campaign, evaluation);
    if (recommended) {
      openEncounterBriefing(recommended.stage, recommended.encounter);
      return;
    }
    // Campaign already completed: open the final stage's last encounter or switch to final act
    if (actGroups.length > 0) {
      const lastAct = actGroups[actGroups.length - 1];
      setSelectedActKey(lastAct.actKey);
      const lastStage = lastAct.stages[lastAct.stages.length - 1];
      const lastEnc = lastStage?.stage.encounters[lastStage.stage.encounters.length - 1];
      if (lastStage && lastEnc) {
        openEncounterBriefing(lastStage.stage, lastEnc);
      }
    }
  };

  const handleRegisterPlayerName = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!campaign) return;
    const existingRecord = progressService.getCampaignProgress(campaign.id);
    const randomProgression = !existingRecord
      ? createInitialRandomProgressionState({
          campaign,
          catalog: cardBridge.getStaticPlayableCatalogSync(),
        })
      : undefined;
    const res = progressService.initializeCampaignProfile({
      campaignId: campaign.id,
      contentVersion: campaign.contentVersion,
      playerName: playerNameInput,
      ...(randomProgression
        ? {
            randomProgression,
            preferredPlayerDeckId: getStoryCustomDeckId(campaign.id),
          }
        : {}),
    });
    if (!res.success) {
      setPlayerNameError(
        res.validationError || res.error || 'Please enter a valid player name (1–32 characters).'
      );
      return;
    }
    setPlayerNameInput('');
    setPlayerNameError(null);
    setProgressVersion((v) => v + 1);
  };

  const handleConfirmResetCampaign = () => {
    if (!campaign) return;
    progressService.resetCampaignProgress(campaign.id);
    resetBriefingModalState();
    hasEditedNameRef.current = false;
    setIsNameModalDismissed(false);
    setPlayerNameInput(
      accountClient
        .getSnapshot()
        .profile?.displayTag?.slice(0, STORY_PLAYER_NAME_MAX_LENGTH) ?? ''
    );
    setPlayerNameError(null);
    setStageExpandOverrides({});
    setFocusedMapStageId(null);
    setIsSynopsisOpen(false);
    setIsMobileUtilityOpen(false);
    setIsNewCampaignModalOpen(false);
    if (actGroups.length > 0) {
      setSelectedActKey(actGroups[0].actKey);
    } else if (campaign.stages[0]) {
      setSelectedActKey((campaign.stages[0].actLabel || 'CAMPAIGN').trim().toUpperCase());
    }
    setProgressVersion((v) => v + 1);
  };

  const handleStartEncounter = async () => {
    if (
      isLaunchingEncounter ||
      !campaign ||
      !briefingData ||
      !deckResolution?.resolved ||
      !deckResolution.deck ||
      !deckResolution.source
    ) {
      return;
    }
    if (deckResolution.requiresPlayerChoice && !hasConfirmedChoice) return;

    if (!onStartStoryEncounter) {
      // Standalone/fallback preview when no App-level launch handler is attached
      setPlaceholderLaunchInfo({
        encounterTitle: briefingData.encounter.title,
        deckName: deckResolution.deck.name,
      });
      return;
    }

    setIsLaunchingEncounter(true);
    setLaunchError(null);
    try {
      const res = await onStartStoryEncounter({
        campaignId: campaign.id,
        stageId: briefingData.stage.id,
        encounterId: briefingData.encounter.id,
        playerDeck: deckResolution.deck,
        playerDeckSource: deckResolution.source,
      });
      if (res && !res.ok) {
        setLaunchError(
          res.error || res.validationErrors?.[0] || 'Unable to launch Story encounter.'
        );
      } else {
        resetBriefingModalState();
      }
    } catch (err) {
      setLaunchError(
        err instanceof Error ? err.message : 'Unable to launch Story encounter.'
      );
    } finally {
      setIsLaunchingEncounter(false);
    }
  };

  if (!campaign || !evaluation) {
    return (
      <div
        data-testid="story-mode-screen"
        className="w-full max-w-5xl mx-auto px-4 py-8 flex flex-col gap-4"
      >
        <ArenaPanel variant="elevated" title="Story Mode Unavailable">
          <p className="text-sm text-slate-300">
            The requested Story Mode campaign could not be loaded from the registry.
          </p>
          <div className="mt-4">
            <ArenaButton
              variant="secondary"
              onClick={() => onNavigate('MAIN_MENU')}
              leftIcon={<ArrowLeft className="w-4 h-4" aria-hidden="true" />}
            >
              Return to Main Menu
            </ArenaButton>
          </div>
        </ArenaPanel>
      </div>
    );
  }

  const activeAct = actGroups.find((g) => g.actKey === selectedActKey) || actGroups[0];
  const recommendedTarget = getRecommendedTargetForCampaign(campaign, evaluation);
  const recommendedOpponent = recommendedTarget
    ? campaign.characters[recommendedTarget.encounter.opponentCharacterId]
    : undefined;
  const recommendedOpponentPortrait = recommendedOpponent
    ? resolveStoryUx2Portrait(campaign.id, recommendedOpponent)
    : null;
  const defaultExpandedStageId = getDefaultExpandedStageId(activeAct);
  const selectedMapStageId = focusedMapStageId ?? defaultExpandedStageId;
  const guideCheckInQuote = guideCharacter
    ? resolveCampaignGuideCheckIn(campaign, {
        stageId: recommendedTarget?.stage.id ?? null,
        isCampaignCompleted: evaluation.isCampaignCompleted,
      })
    : null;
  const startEncounterDisabled =
    isResolvingDeck ||
    isLaunchingEncounter ||
    !deckResolution?.resolved ||
    !deckResolution.deck ||
    (deckResolution.requiresPlayerChoice && !hasConfirmedChoice);

  const handleSelectMapStage = (stage: StoryStage) => {
    if (stage.actLabel) {
      setSelectedActKey(stage.actLabel.trim().toUpperCase());
    }
    setFocusedMapStageId(stage.id);
    setStageExpandOverrides((prev) => ({
      ...prev,
      [stage.id]: true,
    }));
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      window.requestAnimationFrame(() => {
        const el = document.getElementById(`story-stage-toggle-${stage.id}`);
        if (el) {
          const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
          el.scrollIntoView?.({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
          el.focus?.({ preventScroll: true });
        }
      });
    }
  };

  return (
    <div
      data-testid="story-mode-screen"
      className={[
        'w-full min-h-[calc(100vh-53px)] overflow-x-hidden bg-[#070a0f] text-slate-100',
        isPageHidden ? 'story-mode-paused' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        backgroundImage:
          'radial-gradient(ellipse 75% 45% at 50% 0%, rgba(28, 35, 52, 0.38) 0%, rgba(7, 10, 15, 0) 70%)',
      }}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5">
        {/* Non-Blocking Session-Only Storage Warning */}
        {!isStoragePersistent && (
          <div
            role="status"
            data-testid="story-session-only-warning"
            className="rounded-xl border border-amber-500/50 bg-amber-950/35 px-4 py-3 flex items-center gap-2.5 text-xs text-amber-100"
          >
            <Info className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span>
              Session-only storage active: browser storage is unavailable, so Story Mode progress is stored in temporary memory and will not survive a page reload or closing this tab.
            </span>
          </div>
        )}

        {/* Recovery Notification Banner */}
        {recoveryNotice && (
          <div
            role="status"
            data-testid="story-recovery-banner"
            className="rounded-xl border border-amber-500/45 bg-amber-950/35 px-4 py-3 flex items-center justify-between gap-3 text-xs text-amber-100"
          >
            <div className="flex items-center gap-2.5">
              <Info className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              <span>{formatStoryRecoveryMessage(recoveryNotice)}</span>
            </div>
            <button
              type="button"
              onClick={() => setRecoveryNotice(null)}
              aria-label="Dismiss recovery notice"
              className="p-1 rounded hover:bg-amber-500/20 text-amber-300 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Persistence Failure Warning Banner */}
        {storyPersistenceWarning && (
          <div
            role="alert"
            data-testid="story-persistence-warning"
            className="rounded-xl border border-rose-500/55 bg-rose-950/40 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-100"
          >
            <div className="flex items-center gap-2.5">
              <Info className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
              <span>{storyPersistenceWarning}</span>
            </div>
            {onDismissStoryPersistenceWarning && (
              <button
                type="button"
                onClick={onDismissStoryPersistenceWarning}
                aria-label="Dismiss save warning"
                className="p-1 rounded hover:bg-rose-500/20 text-rose-300 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        {/* BAND 1: Slim Top Utility Strip */}
        <header className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => onNavigate('MAIN_MENU')}
                data-testid="story-back-menu-btn"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-[#f3efe6] transition-colors cursor-pointer py-1.5 px-2 -ml-2 rounded-lg hover:bg-white/5 shrink-0"
              >
                <ArrowLeft className="w-4 h-4 text-[#d4af37]" aria-hidden="true" />
                <span>Main Menu</span>
              </button>

              {nameGateState.mode === 'LOCKED' && nameGateState.lockedPlayerName && (
                <div
                  data-testid="story-player-staff-id"
                  className="hidden sm:inline-flex items-center gap-2 rounded-full border border-purple-500/40 bg-purple-950/30 px-3 py-1 text-xs"
                  title="Locked identity for this Story Mode campaign"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#e7c86e] shrink-0" aria-hidden="true" />
                  <span className="font-semibold text-purple-200">
                    Clerk: <span className="text-[#f3d678] font-bold">{nameGateState.lockedPlayerName}</span>
                  </span>
                  {campaign.playerTitle && campaign.playerTitle.trim().length > 0 && (
                    <>
                      <span className="text-slate-600">·</span>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200/85">
                        {campaign.playerTitle.trim()}
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsVaultOpen(true)}
                data-testid="story-open-vault-btn"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#d4af37]/40 bg-[#121621]/90 hover:border-[#e7c86e]/75 hover:bg-[#181d2b] px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-[#f3efe6] transition-colors cursor-pointer whitespace-nowrap"
              >
                <BookMarked className="w-3.5 h-3.5 text-[#d4af37] shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">
                  Campaign Card Vault ({vaultUnlockedTotalCount} / {vaultEligibleTotalCount})
                </span>
                <span className="sm:hidden">
                  Vault ({vaultUnlockedTotalCount} / {vaultEligibleTotalCount})
                </span>
              </button>

              {(nameGateState.mode === 'LOCKED' || progressRecord !== null) && (
                <button
                  type="button"
                  onClick={() => setIsNewCampaignModalOpen(true)}
                  data-testid="story-new-campaign-btn"
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:text-rose-200 hover:bg-rose-950/30 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Start New Campaign</span>
                </button>
              )}

              {(nameGateState.mode === 'LOCKED' || progressRecord !== null) && (
                <button
                  type="button"
                  onClick={() => setIsMobileUtilityOpen((v) => !v)}
                  aria-label="Campaign options"
                  aria-expanded={isMobileUtilityOpen}
                  data-testid="story-mobile-utility-toggle"
                  className="sm:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-white/10 bg-white/5 text-slate-300 hover:text-white cursor-pointer"
                >
                  <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Narrow-Screen Compact Utility Drawer (preserves desktop cleanliness) */}
          {isMobileUtilityOpen && (nameGateState.mode === 'LOCKED' || progressRecord !== null) && (
            <div className="sm:hidden rounded-xl border border-white/10 bg-[#10141e] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              {nameGateState.mode === 'LOCKED' && nameGateState.lockedPlayerName && (
                <span className="font-semibold text-purple-200">
                  Clerk: <span className="text-[#f3d678] font-bold">{nameGateState.lockedPlayerName}</span>
                  {campaign.playerTitle?.trim() ? ` · ${campaign.playerTitle.trim()}` : ''}
                </span>
              )}
              <button
                type="button"
                data-testid="story-mobile-new-campaign-btn"
                onClick={() => {
                  setIsMobileUtilityOpen(false);
                  setIsNewCampaignModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 text-rose-300 font-semibold py-1 px-2 rounded hover:bg-rose-950/40 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Start New Campaign</span>
              </button>
            </div>
          )}

          {nameGateState.mode !== 'LOCKED' && isNameModalDismissed && (
            <div
              data-testid="story-signin-banner"
              className="rounded-xl border border-amber-400/55 bg-amber-950/35 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <span className="text-amber-100 font-medium">
                Previewing Campus Map — lock in your Clerk Name before launching an encounter.
              </span>
              <ArenaButton
                variant="primary"
                size="sm"
                onClick={() => setIsNameModalDismissed(false)}
              >
                {nameGateState.mode === 'LEGACY_REGISTRATION'
                  ? 'Register Staff Badge'
                  : 'Complete Shift Sign-In'}
              </ArenaButton>
            </div>
          )}

          {/* BAND 2: Living Booking Centre Hero & Next Objective Spotlight */}
          <BookingCentreHeroBanner
            campaign={campaign}
            evaluation={evaluation}
            recommendedTarget={recommendedTarget}
            recommendedOpponent={recommendedOpponent}
            recommendedOpponentPortrait={recommendedOpponentPortrait}
            guideCharacter={guideCharacter}
            guidePortrait={guidePortrait}
            guideCheckInQuote={guideCheckInQuote}
            isSynopsisOpen={isSynopsisOpen}
            onToggleSynopsis={() => setIsSynopsisOpen((v) => !v)}
            onContinueCampaign={handleContinueCampaign}
            formatActDisplayTitle={formatActDisplayTitle}
            formatDifficultyLabel={formatDifficultyLabel}
          />
        </header>

        {/* BAND 3: Eight-Stage Interactive Semester Journey Map */}
        <SemesterJourneyMap
          campaign={campaign}
          evaluation={evaluation}
          selectedStageId={selectedMapStageId}
          onSelectStage={handleSelectMapStage}
        />

        {/* BAND 4: Dynamic Act Navigation Ribbon & Stage Progression Gauntlet */}
        <section className="space-y-4">
          <div
            role="tablist"
            aria-label="Campaign Acts"
            className="flex items-center gap-2 sm:gap-5 overflow-x-auto border-b border-white/10 pt-1"
          >
            {actGroups.map((group, actIndex) => {
              const isSelected = activeAct?.actKey === group.actKey;
              const isActCompleted = group.completedStageCount === group.totalStageCount;
              const isActLocked = group.stages.every(
                (s) => !s.progress.isUnlocked || s.progress.status === 'LOCKED'
              );
              const slug = toActSlug(group.actKey);
              const tabId = `story-act-tab-${slug}`;
              const panelId = `story-act-tabpanel-${slug}`;

              return (
                <button
                  key={group.actKey}
                  ref={(el) => {
                    actTabRefs.current[group.actKey] = el;
                  }}
                  id={tabId}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-controls={panelId}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => {
                    setSelectedActKey(group.actKey);
                    setFocusedMapStageId(null);
                  }}
                  onKeyDown={(e) => {
                    const nextKey = resolveNextActKeyOnKeyDown({
                      key: e.key,
                      currentIndex: actIndex,
                      actKeys: actGroups.map((g) => g.actKey),
                    });
                    if (!nextKey) return;
                    e.preventDefault();
                    setSelectedActKey(nextKey);
                    setFocusedMapStageId(null);
                    actTabRefs.current[nextKey]?.focus();
                  }}
                  data-testid={`story-act-tab-${slug}`}
                  className={[
                    'relative pb-2.5 pt-1.5 px-1.5 text-left transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0 border-b-2',
                    isSelected
                      ? 'border-[#d4af37] text-[#f3efe6]'
                      : 'border-transparent text-slate-400 hover:text-slate-200',
                  ].join(' ')}
                >
                  <span className="text-xs sm:text-sm font-bold tracking-wide">
                    {group.actTitle}
                  </span>
                  <span className="text-[11px] tabular-nums text-slate-400">
                    ({group.completedStageCount}/{group.totalStageCount})
                  </span>
                  {isActCompleted ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  ) : isActLocked ? (
                    <Lock className="w-3 h-3 text-slate-500 shrink-0" aria-hidden="true" />
                  ) : null}
                </button>
              );
            })}
          </div>

          {activeAct && (
            <div
              role="tabpanel"
              id={`story-act-tabpanel-${toActSlug(activeAct.actKey)}`}
              aria-labelledby={`story-act-tab-${toActSlug(activeAct.actKey)}`}
              className="space-y-3.5"
              data-testid="story-stage-list"
            >
              {activeAct.stages.map(({ stage, progress }) => {
                const isStageLocked = !progress.isUnlocked || progress.status === 'LOCKED';
                const isStageCompleted = progress.isCompleted;
                const isStageCurrent = progress.status === 'CURRENT';
                const isStageExpanded =
                  stageExpandOverrides[stage.id] ?? (stage.id === defaultExpandedStageId);

                return (
                  <section
                    key={stage.id}
                    data-testid={`story-stage-card-${stage.id}`}
                    data-status={progress.status}
                    className={[
                      'rounded-2xl transition-colors overflow-hidden',
                      isStageCurrent
                        ? 'story-stage-surface border-[#d4af37]/40'
                        : isStageLocked
                          ? 'bg-[#0b0e16]/75 border border-white/[0.06] opacity-80'
                          : 'story-stage-surface',
                    ].join(' ')}
                  >
                    <button
                      id={`story-stage-toggle-${stage.id}`}
                      type="button"
                      data-testid={`story-stage-toggle-${stage.id}`}
                      aria-expanded={isStageExpanded}
                      aria-controls={`story-stage-body-${stage.id}`}
                      onClick={() => {
                        setFocusedMapStageId(stage.id);
                        setStageExpandOverrides((prev) => ({
                          ...prev,
                          [stage.id]: !isStageExpanded,
                        }));
                      }}
                      className="w-full text-left px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        {isStageExpanded ? (
                          <ChevronDown className="w-4 h-4 text-[#d4af37] mt-0.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] font-black uppercase tracking-[0.14em] text-[#c8a84b]">
                              Stage {stage.order}
                            </span>
                            <span className="text-slate-600">·</span>
                            <h3 className="story-serif-title text-base sm:text-lg font-bold text-[#f3efe6] truncate">
                              {stage.title}
                            </h3>
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-[#d4af37]/75" aria-hidden="true" />
                              {stage.locationName}
                            </span>
                            {isStageLocked && progress.lockReason && (
                              <>
                                <span className="text-slate-600">·</span>
                                <span className="text-slate-500">{progress.lockReason}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-medium tabular-nums text-slate-300">
                          {progress.completedEncounterCount} / {progress.totalEncounterCount} Cleared
                        </span>
                        {isStageCompleted ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                        ) : isStageLocked ? (
                          <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                        ) : null}
                      </div>
                    </button>

                    {/* Collapsible Stage Body (hidden via CSS rather than unmounted to preserve SSR encounter DOM) */}
                    <div
                      id={`story-stage-body-${stage.id}`}
                      className={isStageExpanded ? 'px-4 sm:px-5 pb-4 pt-1 space-y-3 border-t border-white/[0.06]' : 'hidden'}
                    >
                      <p className="text-xs sm:text-[13px] text-slate-300/90 leading-relaxed pt-2">
                        {stage.summary}
                      </p>

                      <div className="space-y-2.5 pt-1">
                        {stage.encounters.map((enc, idx) => {
                          const encProg = progress.encounters.find(
                            (ep) => ep.encounterId === enc.id
                          );
                          if (!encProg) return null;
                          const badge = getEncounterStatusBadgeMeta(encProg.status);
                          return (
                            <EncounterCardTile
                              key={enc.id}
                              campaign={campaign}
                              stage={stage}
                              encounter={enc}
                              encProg={encProg}
                              index={idx}
                              isLastInStage={idx === stage.encounters.length - 1}
                              badgeLabel={badge.label}
                              difficultyLabel={formatDifficultyLabel(enc.difficulty)}
                              onSelectEncounter={openEncounterBriefing}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Encounter Briefing Modal */}
      {briefingData && (
        <EncounterBriefingModal
          campaign={campaign}
          stage={briefingData.stage}
          encounter={briefingData.encounter}
          encounterIndex={briefingData.encounterIndex}
          isReplay={briefingData.encounterProg.status === 'COMPLETED'}
          deckResolution={deckResolution}
          deckOptions={deckOptions}
          isResolvingDeck={isResolvingDeck}
          isDeckPickerOpen={isDeckPickerOpen}
          hasConfirmedChoice={hasConfirmedChoice}
          deckChoiceError={deckChoiceError}
          deckPreferenceSaveWarning={deckPreferenceSaveWarning}
          isLaunchingEncounter={isLaunchingEncounter}
          launchError={launchError}
          placeholderLaunchInfo={placeholderLaunchInfo}
          startEncounterDisabled={startEncounterDisabled}
          onClose={resetBriefingModalState}
          onToggleDeckPicker={() => setIsDeckPickerOpen((open) => !open)}
          onSelectDeck={handleSelectBriefingDeck}
          onOpenDeckBuilder={() => {
            const returnTarget = {
              campaignId: campaign.id,
              stageId: briefingData.stage.id,
              encounterId: briefingData.encounter.id,
              encounterTitle: briefingData.encounter.title,
            };
            resetBriefingModalState();
            if (onOpenDeckBuilderFromBriefing) {
              onOpenDeckBuilderFromBriefing(returnTarget);
            } else {
              onNavigate('DECK_BUILDER');
            }
          }}
          onOpenStoryDeckEditor={() => {
            const returnTarget = {
              campaignId: campaign.id,
              stageId: briefingData.stage.id,
              encounterId: briefingData.encounter.id,
              encounterTitle: briefingData.encounter.title,
              editStoryCustomDeck: true,
            };
            resetBriefingModalState();
            if (onOpenDeckBuilderFromBriefing) {
              onOpenDeckBuilderFromBriefing(returnTarget);
            } else {
              onNavigate('DECK_BUILDER');
            }
          }}
          onStartEncounter={handleStartEncounter}
        />
      )}

      {/* Campaign Card Vault Modal */}
      {isVaultOpen && (
        <ArenaModal
          isOpen={isVaultOpen}
          onClose={() => setIsVaultOpen(false)}
          title="Campaign Card Vault"
          size="xl"
          className="max-w-5xl"
          footer={
            <div className="flex items-center justify-between gap-3 w-full">
              <span className="text-xs text-slate-400">
                {isRandomMode
                  ? progressRecord?.randomProgression?.collectionCompleted
                    ? `Story Collection Complete: all ${vaultEligibleTotalCount} Official & Imported cards are unlocked for this campaign.`
                    : `Start with your randomized 30-card roster, then win encounters across all ${campaign.stages.length} stages to unlock all ${vaultEligibleTotalCount} cards.`
                  : `Imported cards are eligible in all ${campaign.stages.length} stages. Official Set 1 cards unlock as you advance.`}
              </span>
              <ArenaButton variant="secondary" size="sm" onClick={() => setIsVaultOpen(false)}>
                Close Vault
              </ArenaButton>
            </div>
          }
        >
          <div data-testid="story-card-vault-modal" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ArenaButton
                  variant={vaultTab === 'OFFICIAL' ? 'primary' : 'utility'}
                  size="sm"
                  onClick={() => setVaultTab('OFFICIAL')}
                  data-testid="story-vault-tab-official"
                >
                  Official Set 1 ({unlockedOfficialIdSet.size} / {officialVaultCards.length} Unlocked)
                </ArenaButton>
                <ArenaButton
                  variant={vaultTab === 'IMPORTED' ? 'primary' : 'utility'}
                  size="sm"
                  onClick={() => setVaultTab('IMPORTED')}
                  data-testid="story-vault-tab-imported"
                >
                  {isRandomMode
                    ? `Imported Archive (${unlockedImportedCount} / ${staticImportedVaultCards.length} Unlocked)`
                    : `Imported Archive (${vaultImportedCards.length} Eligible)`}
                </ArenaButton>
              </div>
              <span className="text-[11px] text-slate-400">Click any card to inspect details</span>
            </div>

            {vaultTab === 'OFFICIAL' ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3 max-h-[55vh] overflow-y-auto pr-1">
                {officialVaultCards.map((card) => {
                  const isUnlocked = unlockedOfficialIdSet.has(card.templateId);
                  const hint = unlockHints[card.templateId]?.label || 'Campaign Progress';
                  return (
                    <div
                      key={card.templateId}
                      data-testid={`story-vault-card-${card.templateId}`}
                      data-unlocked={isUnlocked ? 'true' : 'false'}
                      className="flex flex-col items-center gap-1.5 transition-transform duration-150 motion-reduce:transition-none hover:-translate-y-0.5"
                    >
                      <div className="relative">
                        <CardView
                          card={card}
                          size="compact"
                          onClick={() =>
                            setVaultInspectedState({
                              card,
                              isLocked: !isUnlocked,
                              lockedHint: !isUnlocked ? hint : undefined,
                            })
                          }
                          onInspect={() =>
                            setVaultInspectedState({
                              card,
                              isLocked: !isUnlocked,
                              lockedHint: !isUnlocked ? hint : undefined,
                            })
                          }
                        />
                        {!isUnlocked && (
                          <div className="absolute inset-0 bg-slate-950/75 rounded-xl pointer-events-none flex flex-col items-center justify-center p-2 text-center gap-1">
                            <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[9px] font-black uppercase">LOCKED</span>
                            <span className="text-[9px] text-amber-200/90 leading-tight line-clamp-2">
                              {hint}
                            </span>
                          </div>
                        )}
                      </div>
                      <span
                        className={`text-[10px] truncate max-w-[120px] text-center font-medium ${
                          isUnlocked ? 'text-emerald-300' : 'text-slate-300'
                        }`}
                      >
                        {isUnlocked ? 'Unlocked' : hint}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (isRandomMode ? staticImportedVaultCards : vaultImportedCards).length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400 border border-slate-800 rounded-xl bg-slate-950/50">
                No imported playable cards loaded in this session. Restored Archive cards remain eligible across all {campaign.stages.length} stages.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3 max-h-[55vh] overflow-y-auto pr-1">
                {(isRandomMode
                  ? staticImportedVaultCards
                  : vaultImportedCards
                ).map((card) => {
                  const isImportedUnlocked = !isRandomMode || unlockedStoryIdSet.has(card.templateId);
                  const hint = unlockHints[card.templateId]?.label || 'Win Story Encounters to Unlock';
                  return (
                    <div
                      key={card.id}
                      data-testid={`story-vault-imported-${card.templateId}`}
                      data-unlocked={isImportedUnlocked ? 'true' : 'false'}
                      className="flex flex-col items-center gap-1.5 transition-transform duration-150 motion-reduce:transition-none hover:-translate-y-0.5"
                    >
                      <div className="relative">
                        <CardView
                          card={card}
                          size="compact"
                          onClick={() =>
                            setVaultInspectedState({
                              card,
                              isLocked: !isImportedUnlocked,
                              lockedHint: !isImportedUnlocked ? hint : undefined,
                            })
                          }
                          onInspect={() =>
                            setVaultInspectedState({
                              card,
                              isLocked: !isImportedUnlocked,
                              lockedHint: !isImportedUnlocked ? hint : undefined,
                            })
                          }
                        />
                        {!isImportedUnlocked && (
                          <div className="absolute inset-0 bg-slate-950/75 rounded-xl pointer-events-none flex flex-col items-center justify-center p-2 text-center gap-1">
                            <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[9px] font-black uppercase">LOCKED</span>
                            <span className="text-[9px] text-amber-200/90 leading-tight line-clamp-2">
                              {hint}
                            </span>
                          </div>
                        )}
                      </div>
                      <span
                        className={`text-[10px] truncate max-w-[120px] text-center font-medium ${
                          isImportedUnlocked ? 'text-emerald-300 font-semibold' : 'text-slate-300'
                        }`}
                      >
                        {isRandomMode ? (isImportedUnlocked ? 'Unlocked' : hint) : 'Eligible'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </ArenaModal>
      )}

      {/* Read-Only Card Inspector for Campaign Card Vault */}
      <CardInspectorModal
        card={vaultInspectedState?.card ?? null}
        isLocked={vaultInspectedState?.isLocked}
        lockedHint={vaultInspectedState?.lockedHint}
        onClose={() => setVaultInspectedState(null)}
        readOnly
      />

      {/* Campaign Check-In / One-Time Legacy Name Registration Modal */}
      {nameGateState.mode !== 'LOCKED' && !isNameModalDismissed && (
        <ArenaModal
          isOpen
          onClose={() => setIsNameModalDismissed(true)}
          closeOnBackdropClick
          closeOnEscape
          showCloseButton
          closeLabel="Preview campus map"
          size="md"
          icon={<Sparkles className="w-4 h-4 text-purple-300" aria-hidden="true" />}
          title={
            nameGateState.mode === 'LEGACY_REGISTRATION'
              ? 'Register Your Staff Badge'
              : (campaign.guideConfig?.setupTitle?.trim() || 'Campaign Check-In')
          }
          description="Your campaign identity name is locked for the duration of this run."
        >
          <form
            data-testid="story-name-setup-modal"
            onSubmit={handleRegisterPlayerName}
            className="space-y-4"
          >
            {guideCharacter && guidePortrait ? (
              <div className="rounded-xl border border-purple-500/40 bg-purple-950/30 p-3.5 flex items-start gap-3.5">
                <StoryCharacterPortrait
                  portrait={guidePortrait}
                  alt={`${guideCharacter.name} portrait`}
                  className="w-16 h-16 rounded-xl border-2 border-amber-400/65 shadow-lg shrink-0"
                />
                <div className="space-y-1 min-w-0">
                  <div className="text-[11px] font-black uppercase tracking-wider text-purple-300">
                    {guideCharacter.name}
                    {guideCharacter.title ? ` · ${guideCharacter.title}` : ''}
                  </div>
                  <p className="text-xs text-slate-100 leading-relaxed">
                    {nameGateState.mode === 'LEGACY_REGISTRATION'
                      ? (campaign.guideConfig?.legacyWelcome?.trim() ||
                        `Welcome back! Enter your name once to register your profile for ${campaign.title}. Your existing campaign clears, unlocks, stats, and custom roster stay completely untouched.`)
                      : (campaign.guideConfig?.setupWelcome?.trim() ||
                        `Welcome to ${campaign.title}! Enter your name below to begin. Once locked, your name remains fixed until you start a new campaign.`)}
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-500/35 bg-slate-950/70 p-3.5 space-y-1">
                <div className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                  {campaign.title}
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  {nameGateState.mode === 'LEGACY_REGISTRATION'
                    ? (campaign.guideConfig?.legacyWelcome?.trim() ||
                      `Welcome back! Enter your name once to register your profile for ${campaign.title}. All existing clears, unlocks, stats, and custom decks stay completely untouched.`)
                    : (campaign.guideConfig?.setupWelcome?.trim() ||
                      `Enter your name below to begin ${campaign.title}. Once your campaign starts, your name is locked until you start a new campaign.`)}
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="story-player-name-field"
                  className="font-bold text-amber-200"
                >
                  Enter Your Name
                </label>
                <span className="font-mono text-[11px] text-slate-400">
                  {playerNameInput.trim().length} / {STORY_PLAYER_NAME_MAX_LENGTH}
                </span>
              </div>
              <input
                id="story-player-name-field"
                data-testid="story-player-name-input"
                type="text"
                maxLength={STORY_PLAYER_NAME_MAX_LENGTH}
                value={playerNameInput}
                onChange={(e) => {
                  hasEditedNameRef.current = true;
                  setPlayerNameInput(e.target.value);
                  if (playerNameError) setPlayerNameError(null);
                }}
                placeholder="Enter your name..."
                className="w-full rounded-lg border border-purple-500/45 bg-slate-950/90 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/70"
              />
              {playerNameError && (
                <p
                  data-testid="story-name-error"
                  role="alert"
                  className="text-xs text-rose-300 font-medium"
                >
                  {playerNameError}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
              <div className="flex items-center gap-2">
                <ArenaButton
                  variant="utility"
                  size="sm"
                  onClick={() => onNavigate('MAIN_MENU')}
                  data-testid="story-setup-main-menu-btn"
                >
                  Main Menu
                </ArenaButton>
                <ArenaButton
                  variant="utility"
                  size="sm"
                  onClick={() => setIsNameModalDismissed(true)}
                  data-testid="story-setup-preview-map-btn"
                >
                  Preview Map
                </ArenaButton>
              </div>
              <ArenaButton
                variant="primary"
                size="md"
                onClick={() => handleRegisterPlayerName()}
                data-testid="story-start-campaign-btn"
              >
                {nameGateState.mode === 'LEGACY_REGISTRATION'
                  ? 'Register & Continue'
                  : 'Start Shift'}
              </ArenaButton>
            </div>
          </form>
        </ArenaModal>
      )}

      {/* Confirmation-Gated Start New Campaign Reset Modal */}
      {isNewCampaignModalOpen && (
        <ArenaModal
          isOpen
          onClose={() => setIsNewCampaignModalOpen(false)}
          size="sm"
          icon={<AlertTriangle className="w-4 h-4 text-rose-400" aria-hidden="true" />}
          title="Start New Campaign?"
          description="This resets only your active Story Mode run."
          footer={
            <>
              <ArenaButton
                variant="utility"
                size="sm"
                onClick={() => setIsNewCampaignModalOpen(false)}
                data-testid="story-new-campaign-cancel-btn"
              >
                Cancel
              </ArenaButton>
              <ArenaButton
                variant="destructive"
                size="sm"
                onClick={handleConfirmResetCampaign}
                data-testid="story-new-campaign-confirm-btn"
              >
                Confirm New Campaign
              </ArenaButton>
            </>
          }
        >
          <div data-testid="story-new-campaign-confirm-modal" className="space-y-3 text-xs text-slate-200 leading-relaxed">
            <p>
              Resetting <span className="font-bold text-amber-200">{campaign.title}</span> clears
              your Story Mode encounter clears, campaign card unlocks, custom Story roster, and
              locked clerk name so you can register a new name from Shift 1.
            </p>
            <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/25 px-3 py-2 text-emerald-200">
              Your global Saved Decks and Card Archive data remain completely untouched.
            </div>
          </div>
        </ArenaModal>
      )}
    </div>
  );
};

/**
 * Hook-owning gate (kept separate so EncounterBriefingModal stays a pure function
 * component). Renders the animated comic player first, then collapses into a
 * compact "Replay Comic Intro" pill once finished or skipped.
 */
const ComicBriefingGate: React.FC<{
  scene: ComicScene | undefined;
  onOpenDeckBuilder?: () => void;
}> = ({ scene, onOpenDeckBuilder }) => {
  const [phase, setPhase] = useState<'comic' | 'roster'>('comic');
  const [revisit, setRevisit] = useState(0);
  if (!scene) return null;
  if (phase === 'comic') {
    return (
      <div className="space-y-2" data-testid="story-briefing-comic">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[11px] font-black uppercase tracking-wider text-amber-300">
            Mission Briefing — {scene.title}
          </div>
          <button
            type="button"
            onClick={() => setPhase('roster')}
            className="text-[10px] font-bold text-slate-400 hover:text-amber-200 transition-colors cursor-pointer"
          >
            Collapse Intro
          </button>
        </div>
        <ComicStoryModalPlayer
          key={`comic-${revisit}`}
          scene={scene}
          autoStart={revisit === 0}
          onFinish={() => setPhase('roster')}
          onOpenDeckBuilder={onOpenDeckBuilder}
        />
      </div>
    );
  }
  return (
    <div className="flex justify-end">
      <button
        type="button"
        data-testid="story-briefing-replay-comic-btn"
        className="px-2.5 py-1 rounded-md border border-slate-600 bg-slate-900/85 text-[11px] font-bold text-slate-200 hover:border-amber-400/70 cursor-pointer"
        onClick={() => {
          setRevisit((n) => n + 1);
          setPhase('comic');
        }}
      >
        Replay Comic Intro
      </button>
    </div>
  );
};

export interface EncounterBriefingModalProps {
  campaign: CampaignDefinition;
  stage: StoryStage;
  encounter: StoryEncounter;
  encounterIndex: number;
  isReplay: boolean;
  deckResolution: StoryDeckResolutionResult | null;
  deckOptions: StoryDeckOption[];
  isResolvingDeck: boolean;
  isDeckPickerOpen: boolean;
  hasConfirmedChoice: boolean;
  deckChoiceError: string | null;
  deckPreferenceSaveWarning?: string | null;
  isLaunchingEncounter: boolean;
  launchError: string | null;
  placeholderLaunchInfo: { encounterTitle: string; deckName: string } | null;
  startEncounterDisabled: boolean;
  onClose: () => void;
  onToggleDeckPicker: () => void;
  onSelectDeck: (deckId: string) => void;
  onOpenDeckBuilder: () => void;
  onOpenStoryDeckEditor?: () => void;
  onStartEncounter: () => void;
}

export const EncounterBriefingModal: React.FC<EncounterBriefingModalProps> = ({
  campaign,
  stage,
  encounter,
  encounterIndex,
  isReplay,
  deckResolution,
  deckOptions,
  isResolvingDeck,
  isDeckPickerOpen,
  hasConfirmedChoice,
  deckChoiceError,
  deckPreferenceSaveWarning = null,
  isLaunchingEncounter,
  launchError,
  placeholderLaunchInfo,
  startEncounterDisabled,
  onClose,
  onToggleDeckPicker,
  onSelectDeck,
  onOpenDeckBuilder,
  onOpenStoryDeckEditor,
  onStartEncounter,
}) => {
  const opponent = campaign.characters[encounter.opponentCharacterId];
  const portrait = opponent ? resolveStoryUx2Portrait(campaign.id, opponent) : null;
  const featureArt = isUx2IllustratedCampaign(campaign.id)
    ? resolveEncounterFeatureArt(campaign.id, encounter)
    : null;
  const isBossEncounter = encounter.kind === 'BOSS';
  const isEvaBoss = featureArt?.variant === 'EVA_BOSS';
  const fallbackNotice = deckResolution ? formatDeckFallbackNotice(deckResolution) : null;

  const dialogueLines = [
    ...(encounterIndex === 0 && stage.introSequence ? stage.introSequence.lines : []),
    ...(encounter.preMatchDialogue?.lines ?? []),
  ];

  // Animated comic intro for unmodified canonical Booking Centre encounters
  // (alternate campaigns or custom test dialogue overrides render static lines).
  const canonicalStage = isUx2IllustratedCampaign(campaign.id)
    ? FALL_OF_THE_BOOKING_CENTRE_CAMPAIGN.stages.find((s) => s.id === stage.id)
    : undefined;
  const canonicalEncounter = canonicalStage?.encounters.find((e) => e.id === encounter.id);
  const hasCanonicalDialogue =
    Boolean(canonicalEncounter) &&
    (encounterIndex !== 0 || stage.introSequence?.id === canonicalStage?.introSequence?.id) &&
    encounter.preMatchDialogue?.id === canonicalEncounter?.preMatchDialogue?.id;
  const comicScene = hasCanonicalDialogue
    ? getEncounterComicScene(encounter.id, 'PRE')
    : undefined;

  return (
    <ArenaModal
      isOpen
      onClose={isLaunchingEncounter ? () => {} : onClose}
      closeOnBackdropClick={!isLaunchingEncounter}
      closeOnEscape={!isLaunchingEncounter}
      showCloseButton={!isLaunchingEncounter}
      size="lg"
      icon={
        encounter.kind === 'BOSS' ? (
          <Crown className="w-4 h-4" />
        ) : (
          <Swords className="w-4 h-4" />
        )
      }
      title={
        <span className="flex items-center gap-2 flex-wrap">
          <span>{encounter.title}</span>
          {encounter.kind === 'BOSS' && (
            <span
              className={
                isEvaBoss
                  ? 'px-2 py-0.5 rounded bg-[#16333d]/80 border border-[#e7c86e]/60 text-[#f3d678] text-[10px] font-black uppercase'
                  : 'px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-black uppercase'
              }
            >
              {isEvaBoss ? 'Shorts Screening Boss' : 'Boss'}
            </span>
          )}
          {isReplay && (
            <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-black uppercase">
              Replay
            </span>
          )}
        </span>
      }
      description={`Stage ${stage.order}: ${stage.title} · Encounter ${encounterIndex + 1} of ${stage.encounters.length}`}
      closeLabel="Close Encounter Briefing"
      footer={
        <>
          <ArenaButton
            variant="utility"
            size="md"
            disabled={isLaunchingEncounter}
            onClick={onClose}
            data-testid="story-briefing-close-btn"
          >
            Close
          </ArenaButton>
          <ArenaButton
            variant="primary"
            size="md"
            disabled={startEncounterDisabled}
            loading={isLaunchingEncounter}
            onClick={onStartEncounter}
            leftIcon={<Swords className="w-4 h-4" aria-hidden="true" />}
            data-testid="story-start-encounter-btn"
          >
            {isLaunchingEncounter ? 'DEPLOYING...' : 'START ENCOUNTER'}
          </ArenaButton>
        </>
      }
    >
      <div className="space-y-5" data-testid="story-briefing-modal">
        {/* Bespoke UX 2.0 Scene Showcase Banner (Eva Boss / Equipment Emergency) */}
        {featureArt && (
          <div
            data-testid="story-briefing-feature-art"
            className="rounded-xl overflow-hidden border border-[#d4af37]/50 bg-[#080c14] relative aspect-[16/9] max-h-56 w-full shadow-lg"
          >
            <img
              src={featureArt.src}
              alt={featureArt.alt}
              className="w-full h-full object-cover object-center"
            />
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#080c14]/90 to-transparent pointer-events-none"
            />
            <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#f3d678]">
              <span>
                {isEvaBoss ? 'Shorts Screening Showcase Encounter' : 'Opening Counter Incident'}
              </span>
              <span className="text-slate-300/90 font-semibold normal-case tracking-normal">
                Stage {stage.order} · {stage.locationName}
              </span>
            </div>
          </div>
        )}

        {/* Opponent Dossier */}
        {opponent && portrait && (
          <div
            className={[
              'rounded-xl border p-4 flex items-start gap-3.5',
              isEvaBoss
                ? 'border-[#e7c86e]/55 bg-gradient-to-br from-[#132930]/85 via-slate-900/90 to-[#1c160c]/90'
                : isBossEncounter
                  ? 'border-rose-500/45 bg-gradient-to-br from-rose-950/50 via-slate-900/90 to-slate-950/90'
                  : 'border-slate-700/80 bg-slate-900/80',
            ].join(' ')}
          >
            {isFirstVickySecretAvatarTarget(encounter.id, opponent.id) ? (
              <VickyFirstAvatarPortrait
                portrait={portrait}
                alt={`${opponent.name} portrait`}
                className="w-16 h-[72px] rounded-xl border border-amber-400/60 text-base shadow-md"
              />
            ) : (
              <StoryCharacterPortrait
                portrait={portrait}
                alt={`${opponent.name} portrait`}
                className="w-16 h-[72px] rounded-xl border border-amber-400/60 text-base shadow-md"
              />
            )}
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-black text-amber-200">{opponent.name}</h3>
                <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-bold uppercase text-slate-300">
                  {opponent.department}
                </span>
              </div>
              <div className="text-xs font-semibold text-slate-300">{opponent.title}</div>
              {opponent.bio && (
                <p className="text-xs text-slate-400 leading-relaxed">{opponent.bio}</p>
              )}
            </div>
          </div>
        )}

        {/* Match Parameters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Difficulty
            </div>
            <div className="font-bold text-slate-100 mt-0.5">
              {formatDifficultyLabel(encounter.difficulty)}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Battlefield
            </div>
            <div className="font-bold text-slate-100 mt-0.5">
              {formatBattlefieldThemeLabel(
                resolveStoryBattlefieldTheme(campaign, stage, encounter)
              )}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Opponent Roster
            </div>
            <div className="font-bold text-slate-100 mt-0.5">
              {encounter.opponentDeck.strategy === 'FIXED_ROSTER'
                ? encounter.opponentDeck.deckName
                : 'Adaptive Roster'}
            </div>
          </div>
        </div>

        {/* HYBRID Player Deck Selection Section — Positioned above briefing gate so active roster is always visible */}
        <div className="rounded-xl border border-amber-500/35 bg-slate-900/75 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Deployment Roster</span>
              </div>
              {isResolvingDeck ? (
                <div className="text-xs text-slate-400 mt-1">Evaluating available decks...</div>
              ) : deckResolution?.deck ? (
                <div className="mt-1 flex items-center gap-2 flex-wrap">
                  <span
                    className="text-sm font-bold text-slate-100"
                    data-testid="story-selected-deck-name"
                  >
                    {deckResolution.deck.name}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-bold text-amber-300">
                    {deckResolution.source === 'PROVIDED_STARTER'
                      ? 'Story Starter Roster'
                      : deckResolution.source === 'STORY_CUSTOM_DECK'
                        ? 'Story Custom Roster'
                        : 'Saved Roster'}
                  </span>
                </div>
              ) : (
                <div className="text-xs text-rose-300 mt-1">
                  No legal roster selected. Choose a valid 30-card roster below.
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <ArenaButton
                variant="utility"
                size="sm"
                onClick={onToggleDeckPicker}
                data-testid="story-toggle-deck-picker-btn"
              >
                {isDeckPickerOpen ? 'Hide Deck Picker' : 'Choose a Different Deck'}
              </ArenaButton>
              <ArenaButton
                variant="utility"
                size="sm"
                onClick={onOpenDeckBuilder}
                leftIcon={<Layers className="w-3.5 h-3.5" aria-hidden="true" />}
                data-testid="story-briefing-deckbuilder-btn"
              >
                Deck Builder
              </ArenaButton>
              {onOpenStoryDeckEditor && (
                <ArenaButton
                  variant="primary"
                  size="sm"
                  onClick={onOpenStoryDeckEditor}
                  leftIcon={<Sparkles className="w-3.5 h-3.5" aria-hidden="true" />}
                  data-testid="story-edit-custom-deck-btn"
                >
                  Edit Story Roster
                </ArenaButton>
              )}
            </div>
          </div>

          {!isResolvingDeck && fallbackNotice && (
            <p className="text-xs text-slate-300 leading-relaxed" data-testid="story-deck-notice">
              {fallbackNotice}
            </p>
          )}

          {!isResolvingDeck && deckResolution?.requiresPlayerChoice && !hasConfirmedChoice && (
            <div
              data-testid="story-deck-choice-required"
              className="rounded-lg border border-amber-500/50 bg-amber-950/35 px-3 py-2 text-xs text-amber-200"
            >
              Explicit confirmation required: select a valid deck (or confirm the campaign starter) before starting this encounter.
            </div>
          )}

          {deckChoiceError && (
            <div className="rounded-lg border border-rose-500/50 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
              {deckChoiceError}
            </div>
          )}

          {deckPreferenceSaveWarning && (
            <div
              role="alert"
              data-testid="story-deck-pref-save-warning"
              className="rounded-lg border border-amber-500/50 bg-amber-950/40 px-3 py-2 text-xs text-amber-200"
            >
              {deckPreferenceSaveWarning}
            </div>
          )}

          {isDeckPickerOpen && (
            <div className="space-y-2 pt-2 border-t border-slate-800" data-testid="story-deck-picker">
              <div className="text-[11px] font-bold text-slate-400">
                Select a tournament-legal roster for Story Mode (never modifies your saved decks):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {deckOptions.map((opt) => {
                  const isActiveChoice =
                    deckResolution?.deck?.id === opt.id && hasConfirmedChoice;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!opt.isValid}
                      onClick={() => onSelectDeck(opt.id)}
                      data-testid={`story-deck-option-${opt.id}`}
                      className={[
                        'text-left rounded-lg border p-3 transition-colors',
                        !opt.isValid
                          ? 'bg-slate-950/60 border-rose-900/50 opacity-60 cursor-not-allowed'
                          : isActiveChoice
                            ? 'bg-amber-500/15 border-amber-400 text-amber-100 cursor-pointer'
                            : 'bg-slate-950/80 border-slate-700 hover:border-amber-400/60 text-slate-200 cursor-pointer',
                      ].join(' ')}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold truncate">{opt.name}</span>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          {opt.totalCards}/30
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1 flex items-center justify-between gap-2">
                        <span>
                          {opt.source === 'PROVIDED_STARTER'
                            ? 'Official Story Starter'
                            : opt.source === 'STORY_CUSTOM_DECK'
                              ? 'Story Custom Roster'
                              : 'Saved Deck'}
                        </span>
                        <span className={opt.isValid ? 'text-emerald-400' : 'text-rose-400'}>
                          {opt.isValid ? 'Legal' : 'Incomplete / Invalid'}
                        </span>
                      </div>
                      {!opt.isValid && opt.validationErrors[0] && (
                        <div className="text-[10px] text-rose-300 mt-1 truncate">
                          {opt.validationErrors[0]}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <ComicBriefingGate scene={comicScene} onOpenDeckBuilder={onOpenDeckBuilder} />

        {/* Narrative Briefing / Pre-Match Dialogue */}
        {!comicScene && dialogueLines.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-black uppercase tracking-wider text-amber-300">
              Mission Briefing
            </div>
            <div className="space-y-2">
              {dialogueLines.map((line, i) => {
                const speaker = line.speakerId ? campaign.characters[line.speakerId] : undefined;
                const speakerPortrait = speaker
                  ? resolveStoryUx2Portrait(campaign.id, speaker, line.expression)
                  : null;
                const isGuide = Boolean(
                  campaign.guideCharacterId && line.speakerId === campaign.guideCharacterId
                );
                return (
                  <div
                    key={`${line.speakerId ?? 'narrator'}-${i}`}
                    data-speaker-id={line.speakerId ?? 'narrator'}
                    className={`rounded-lg border px-3.5 py-2.5 text-xs flex items-start gap-3 ${
                      isGuide
                        ? 'border-purple-500/45 bg-purple-950/30'
                        : 'border-slate-800 bg-slate-950/65'
                    }`}
                  >
                    {speaker && speakerPortrait && (
                      <StoryCharacterPortrait
                        portrait={speakerPortrait}
                        alt={`${speaker.name} portrait`}
                        className={`w-10 h-10 rounded-lg border text-xs shrink-0 ${
                          isGuide ? 'border-amber-400/60' : 'border-amber-400/40'
                        }`}
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div
                        className={`font-bold mb-0.5 ${
                          isGuide ? 'text-purple-200' : 'text-amber-200'
                        }`}
                      >
                        {speaker ? `${speaker.name} — ${speaker.title}` : 'Dispatch Log'}
                      </div>
                      <p className="text-slate-200 leading-relaxed">&ldquo;{line.text}&rdquo;</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {comicScene && dialogueLines.length > 0 && (
          <details
            data-testid="story-briefing-transcript"
            className="rounded-lg border border-slate-800/80 bg-slate-950/55 px-3.5 py-2 text-xs text-slate-300"
          >
            <summary className="cursor-pointer font-bold uppercase tracking-wider text-[10px] text-slate-400 hover:text-amber-300 select-none">
              Dispatch Transcript ({dialogueLines.length} lines)
            </summary>
            <div className="space-y-2 pt-2.5">
              {dialogueLines.map((line, i) => {
                const speaker = line.speakerId ? campaign.characters[line.speakerId] : undefined;
                const speakerPortrait = speaker
                  ? resolveStoryUx2Portrait(campaign.id, speaker, line.expression)
                  : null;
                return (
                  <div
                    key={`transcript-${line.speakerId ?? 'narrator'}-${i}`}
                    data-speaker-id={line.speakerId ?? 'narrator'}
                    className="rounded-md border border-slate-800 bg-slate-950/65 px-3 py-2 flex items-start gap-2.5"
                  >
                    {speaker && speakerPortrait && (
                      <StoryCharacterPortrait
                        portrait={speakerPortrait}
                        alt={`${speaker.name} portrait`}
                        className="w-8 h-8 rounded-md border border-amber-400/40 text-[10px] shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-amber-200 mb-0.5">
                        {speaker ? `${speaker.name} — ${speaker.title}` : 'Dispatch Log'}
                      </div>
                      <p className="text-slate-200 leading-relaxed">&ldquo;{line.text}&rdquo;</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </details>
        )}

        {launchError && (
          <div
            role="alert"
            data-testid="story-launch-error"
            className="rounded-xl border border-rose-500/55 bg-rose-950/40 px-4 py-3 text-xs text-rose-200"
          >
            {launchError}
          </div>
        )}

        {/* Standalone Preview Placeholder Notice (when no live launcher handler is attached) */}
        {placeholderLaunchInfo && (
          <div
            role="status"
            data-testid="story-launch-placeholder"
            className="rounded-xl border border-amber-400/60 bg-amber-950/35 p-4 space-y-1 text-xs text-amber-100"
          >
            <div className="font-black uppercase tracking-wider text-amber-300">
              Encounter Launch Handoff Ready (Standalone Preview)
            </div>
            <p className="leading-relaxed">
              Encounter <span className="font-bold">{placeholderLaunchInfo.encounterTitle}</span> with roster{' '}
              <span className="font-bold">{placeholderLaunchInfo.deckName}</span> is validated and ready. No live launcher handler is attached in this standalone preview — no match was started and your campaign progress is unchanged.
            </p>
          </div>
        )}
      </div>
    </ArenaModal>
  );
};
