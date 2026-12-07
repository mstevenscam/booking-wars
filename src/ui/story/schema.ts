/**
 * BOOKING WARS — Story Mode Reusable Campaign Schema (Stage 1 Foundation)
 *
 * Strictly JSON-serializable, engine-independent campaign data contract.
 * No React components, callbacks, or executable functions may be embedded in
 * campaign definitions.
 *
 * Locked Story Mode Deck Policy (User Approved): HYBRID
 * - Use the player's selected saved deck when it exists and is valid.
 * - Otherwise offer a built-in Official Set 1 starter deck.
 * - Never silently overwrite, replace, or modify existing saved decks.
 */

import type { AIDifficulty, BattlefieldTheme, Department } from '../types';
import type { SfxEventId } from '../audio/sfxRegistry';
import type { MusicTrackId } from '../audio/audioManager';

export const STORY_CAMPAIGN_SCHEMA_VERSION = 1 as const;

export const VALID_AI_DIFFICULTIES: readonly AIDifficulty[] = [
  'FIRST_YEAR',
  'WORK_STUDY',
  'TECHNOLOGIST',
  'COORDINATOR',
  'DEPARTMENT_HEAD',
  'THESIS_DEFENCE',
] as const;

export const VALID_DEPARTMENTS: readonly Department[] = [
  'TECH',
  'BOOKING',
  'FACILITIES',
  'ADMIN',
  'CHAOS',
] as const;

export const VALID_BATTLEFIELD_THEMES: readonly BattlefieldTheme[] = [
  'FILM_STUDIO',
  'RENTAL_CENTRE',
  'CHRISTMAS_FANTASY',
] as const;

export type CampaignDifficultyBand =
  | 'INTRODUCTORY'
  | 'STANDARD'
  | 'VETERAN'
  | 'ENDLESS';

export type CampaignPublicationStatus =
  | 'DRAFT'
  | 'AVAILABLE'
  | 'ARCHIVED';

export interface StoryDeckCardEntry {
  cardId: string;
  quantity: number;
}

export interface CampaignPresentation {
  bannerArtPath?: string;
  mapBackgroundPath?: string;
  accentTheme?: Department;
  defaultBattlefieldTheme: BattlefieldTheme;
  hubMusicTrack?: MusicTrackId | string;
  victoryStinger?: SfxEventId | string;
}

export interface CampaignDeckPolicy {
  /** Locked Story Mode policy default is 'HYBRID'. */
  mode: 'HYBRID' | 'PLAYER_CHOICE' | 'PRECON_ONLY';
  providedDeck?: {
    id: string;
    name: string;
    cards: StoryDeckCardEntry[];
  };
  starterCardPoolIds?: string[];
  fullUnlockOnCompletion?: boolean;
  storyDeckEditEnabled?: boolean;
  allowArchiveImportedCards?: boolean;
}

export interface StoryCharacter {
  id: string;
  name: string;
  title: string;
  department: Department;
  role: 'PROTAGONIST' | 'ALLY' | 'OPPONENT' | 'BOSS' | 'NARRATOR';
  bio?: string;
  linkedCardId?: string;
  portraits?: {
    default?: string;
    determined?: string;
    smirk?: string;
    alarmed?: string;
    defeated?: string;
    [expression: string]: string | undefined;
  };
  avatarGradient?: string;
  voiceSfxCue?: SfxEventId | string;
}

export interface StageUnlockRule {
  requiresCompletedStageIds?: string[];
  requiresAnyCompletedStageIds?: string[];
  requiresFlags?: Record<string, string | boolean | number>;
  minCompletedStages?: number;
}

export interface StoryDialogueLine {
  speakerId?: string;
  expression?: string;
  position?: 'LEFT' | 'RIGHT' | 'CENTER';
  text: string;
  sfxCue?: SfxEventId | string;
}

export interface StoryDialogueChoiceOption {
  id: string;
  label: string;
  description?: string;
  setFlags?: Record<string, string | boolean | number>;
  jumpToStageId?: string;
  followUpLines?: StoryDialogueLine[];
}

export interface StoryDialogueSequence {
  id: string;
  backdropPath?: string;
  musicTrack?: MusicTrackId | string;
  lines: StoryDialogueLine[];
  choice?: {
    prompt: string;
    options: StoryDialogueChoiceOption[];
  };
}

export interface StoryMidMatchBark {
  id: string;
  trigger:
    | { type: 'TURN_START'; turnNumber: number }
    | { type: 'OPPONENT_MORALE_BELOW'; thresholdPercent: number }
    | { type: 'PLAYER_MORALE_BELOW'; thresholdPercent: number }
    | { type: 'CARD_PLAYED'; cardId: string };
  speakerId: string;
  expression?: string;
  text: string;
  oncePerMatch?: boolean;
}

export type StoryOpponentDeckSpec =
  | {
      strategy: 'FIXED_ROSTER';
      deckName: string;
      cards: StoryDeckCardEntry[];
    }
  | {
      strategy: 'AI_GENERATED';
      preferredDepartment?: Department;
      preferredSupervisorId?: string;
      forceIncludeCardIds?: string[];
      prngSeed?: number;
    };

export interface StoryBossConfig {
  bossTitle: string;
  bossMusicTrack?: MusicTrackId | string;
  entranceStinger?: SfxEventId | string;
  /** Optional Phase 2+ extension hooks (ignored safely if unsupported by engine). */
  opponentStartingMorale?: number;
  playerStartingMorale?: number;
  specialRuleTags?: Array<{
    ruleId: string;
    label: string;
    description: string;
    params?: Record<string, string | number | boolean>;
  }>;
  allowNonStandardDeck?: boolean;
}

export type StoryReward =
  | {
      type: 'TITLE_BADGE';
      id: string;
      label: string;
      description: string;
      iconName?: string;
    }
  | {
      type: 'LORE_ENTRY';
      id: string;
      title: string;
      body: string;
      artworkPath?: string;
    }
  | {
      type: 'STORY_DECK_UNLOCK';
      id: string;
      deckName: string;
      cards: StoryDeckCardEntry[];
    }
  | {
      type: 'CARD_UNLOCK';
      id: string;
      cardIds: string[];
      unlockTier?: 'STANDARD' | 'STAGE_CLEAR' | 'BOSS_SPECIAL' | 'COMPLETION';
      label: string;
      description?: string;
    }
  | {
      type: 'COSMETIC_UNLOCK';
      id: string;
      category: 'BATTLEFIELD_THEME' | 'PORTRAIT_FRAME' | 'CARD_BACK';
      targetKey: string;
      label: string;
    };

export interface StoryEncounter {
  id: string;
  title: string;
  kind: 'STANDARD' | 'OPTIONAL' | 'MINI_BOSS' | 'BOSS';
  opponentCharacterId: string;
  difficulty: AIDifficulty;
  battlefieldTheme?: BattlefieldTheme;
  allowPlayerDeckSelection?: boolean;
  opponentDeck: StoryOpponentDeckSpec;
  bossConfig?: StoryBossConfig;
  preMatchDialogue?: StoryDialogueSequence;
  postVictoryDialogue?: StoryDialogueSequence;
  postDefeatDialogue?: StoryDialogueSequence;
  midMatchBarks?: StoryMidMatchBark[];
  onVictorySetFlags?: Record<string, string | boolean | number>;
  onDefeatSetFlags?: Record<string, string | boolean | number>;
  rewards?: StoryReward[];
}

export interface CampaignGuideConfig {
  setupTitle?: string;
  setupWelcome?: string;
  legacyWelcome?: string;
  completionCheckIn?: string;
  defaultDefeatLine?: string;
}

export interface StoryStage {
  id: string;
  order: number;
  actLabel?: string;
  title: string;
  locationName: string;
  summary: string;
  guideCheckIn?: string;
  isOptional?: boolean;
  unlockRule?: StageUnlockRule;
  presentation?: {
    backdropPath?: string;
    battlefieldTheme?: BattlefieldTheme;
    ambientMusicTrack?: MusicTrackId | string;
    mapNodePosition?: { xPercent: number; yPercent: number };
  };
  introSequence?: StoryDialogueSequence;
  outroSequence?: StoryDialogueSequence;
  encounters: StoryEncounter[];
  rewards?: StoryReward[];
}

export interface CampaignDefinition {
  schemaVersion: typeof STORY_CAMPAIGN_SCHEMA_VERSION;
  id: string;
  contentVersion: string;
  order?: number;
  status?: CampaignPublicationStatus;
  title: string;
  subtitle?: string;
  tagline?: string;
  synopsis: string;
  author?: string;
  difficultyBand: CampaignDifficultyBand;
  estimatedMinutes?: number;
  tags?: string[];
  presentation: CampaignPresentation;
  deckPolicy: CampaignDeckPolicy;
  guideCharacterId?: string;
  playerTitle?: string;
  actTitles?: Record<string, string>;
  guideConfig?: CampaignGuideConfig;
  characters: Record<string, StoryCharacter>;
  stages: StoryStage[];
  completionRewards?: StoryReward[];
  extensions?: Record<string, unknown>;
}

/**
 * Typed identity helper for authoring JSON-pure campaign definitions.
 */
export function defineCampaign<T extends CampaignDefinition>(campaign: T): T {
  return campaign;
}
