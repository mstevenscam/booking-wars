/**
 * BOOKING WARS — Authoritative Global Card Availability Service
 *
 * Single source of truth determining which card identities are unlocked across
 * Normal Collection, Normal Deck Builder, Story Vault, Story Deck Builder, and Quick Play.
 *
 * Critical guarantees:
 * - Reveal animation state (`revealedCardIds`) NEVER controls availability.
 * - Custom user-created IndexedDB cards (outside Official Set 1 + Permanent Imported Pack)
 *   are not Story campaign reward targets unless explicitly included in eligible IDs, while
 *   every Official Set 1 + Permanent Imported identity obeys Story unlock progression.
 * - Legacy pre-random saves preserve their exact unlocked progression safely.
 * - Missing/unstarted campaigns lock all campaign-eligible cards without resetting saves.
 */

import { GameViewCard } from '../types';
import { cardBridge } from '../archive/cardBridge';
import { BUILT_IN_CARD_IDS } from '../archive/cardCompatibilityValidator';
import { PERMANENT_IMPORTED_CARD_IDS } from '../permanentImportedPack';
import { campaignRegistry } from './campaignRegistry';
import { CampaignDefinition } from './schema';
import {
  evaluateCampaignProgress,
  getCardUnlockHintMap,
  resolveUnlockedStoryCardIds,
} from './storyProgression';
import { isRandomProgressionCampaign } from './storyRandomProgression';
import {
  CampaignProgressRecord,
  StoryProgressService,
  storyProgressService,
} from './storyProgressService';
import { isSecretCardId } from '../secretCards';
import { SecretCardUnlockService, secretCardUnlockService } from '../secretCardUnlockService';

export const AUTHORITATIVE_STORY_CAMPAIGN_ID = 'fall-of-the-booking-centre';

export type StoryUnlockAvailabilityMode =
  | 'NO_STORY_CAMPAIGN'
  | 'RANDOM_PROGRESSION'
  | 'LEGACY_STORY_PROGRESSION';

export interface GlobalCardAvailabilitySnapshot {
  campaignId: string;
  mode: StoryUnlockAvailabilityMode;
  eligibleCardIds: readonly string[];
  eligibleSet: ReadonlySet<string>;
  unlockedCardIds: readonly string[];
  unlockedSet: ReadonlySet<string>;
  lockedCardIds: readonly string[];
  totalEligibleCount: number;
  unlockedEligibleCount: number;
  isCollectionComplete: boolean;
  unlockHints: Record<string, { label: string; encounterId?: string; stageId?: string }>;
  isCardUnlocked: (cardId: string) => boolean;
}

export function resolveCampaignForAvailability(campaignId: string): CampaignDefinition | null {
  return campaignRegistry.getById(campaignId) ?? null;
}

/**
 * Resolves the authoritative global card availability snapshot from Story progression.
 * Never alters saved decks, archive records, or global card ownership.
 */
export function resolveGlobalCardAvailability(params?: {
  campaignId?: string;
  progressService?: Pick<StoryProgressService, 'getCampaignProgress'>;
  progressOverride?: CampaignProgressRecord | null;
  secretUnlockService?: Pick<SecretCardUnlockService, 'isUnlocked'>;
  catalog?: readonly GameViewCard[];
}): GlobalCardAvailabilitySnapshot {
  const campaignId = params?.campaignId ?? AUTHORITATIVE_STORY_CAMPAIGN_ID;
  const campaign = resolveCampaignForAvailability(campaignId);
  const livePublishedIds = cardBridge.getLivePublishedCardIdSet();
  const staticCatalog = params?.catalog ?? cardBridge.getBaseStoryCatalogSync();
  const secretSvc = params?.secretUnlockService ?? secretCardUnlockService;

  const eligibleIdsSet = new Set<string>();
  const officialIds: string[] = [];
  for (const c of staticCatalog) {
    const id = c.templateId || c.id;
    if (!id || livePublishedIds.has(id)) continue;
    eligibleIdsSet.add(id);
    if (BUILT_IN_CARD_IDS.has(id)) {
      officialIds.push(id);
    }
  }

  const progress =
    params?.progressOverride !== undefined
      ? params.progressOverride
      : (params?.progressService ?? storyProgressService).getCampaignProgress(campaignId);

  if (isRandomProgressionCampaign(progress)) {
    for (const id of progress?.randomProgression?.eligibleCardIds ?? []) {
      if (id && !livePublishedIds.has(id)) eligibleIdsSet.add(id);
    }
  }
  const eligibleCardIds = Array.from(eligibleIdsSet);

  let mode: StoryUnlockAvailabilityMode = 'NO_STORY_CAMPAIGN';
  const unlockedSet = new Set<string>();
  let isCollectionComplete = false;
  let unlockHints: Record<string, { label: string; encounterId?: string; stageId?: string }> = {};

  if (!progress || !campaign) {
    mode = 'NO_STORY_CAMPAIGN';
    if (campaign) {
      unlockHints = getCardUnlockHintMap(campaign, null);
    }
    for (const id of eligibleCardIds) {
      if (!unlockHints[id]) {
        unlockHints[id] = { label: 'Start Story Mode to unlock' };
      }
    }
  } else if (isRandomProgressionCampaign(progress)) {
    mode = 'RANDOM_PROGRESSION';
    const resolved = resolveUnlockedStoryCardIds(campaign, progress, eligibleCardIds);
    for (const id of resolved) {
      unlockedSet.add(id);
    }
    const evaluation = evaluateCampaignProgress(campaign, progress);
    isCollectionComplete =
      Boolean(progress.randomProgression?.collectionCompleted) ||
      evaluation.isCampaignCompleted ||
      (eligibleCardIds.length > 0 && eligibleCardIds.every((id) => unlockedSet.has(id)));
    if (isCollectionComplete) {
      for (const id of eligibleCardIds) unlockedSet.add(id);
    }
    unlockHints = getCardUnlockHintMap(campaign, progress);
  } else {
    mode = 'LEGACY_STORY_PROGRESSION';
    const evaluation = evaluateCampaignProgress(campaign, progress);
    const resolvedOfficial = resolveUnlockedStoryCardIds(campaign, progress, officialIds);
    for (const id of resolvedOfficial) {
      unlockedSet.add(id);
    }
    // Preserve legacy compatibility for any card explicitly in an existing Story custom deck
    for (const entry of progress.storyCampaignDeck?.cards ?? []) {
      if (entry.cardId) unlockedSet.add(entry.cardId);
    }
    isCollectionComplete = evaluation.isCampaignCompleted;
    if (isCollectionComplete) {
      for (const id of eligibleCardIds) unlockedSet.add(id);
    }
    unlockHints = getCardUnlockHintMap(campaign, progress);
    for (const id of eligibleCardIds) {
      if (!unlockedSet.has(id) && !unlockHints[id]) {
        unlockHints[id] = { label: 'Complete Story Mode encounters to unlock' };
      }
    }
  }

  const unlockedCardIds = eligibleCardIds.filter((id) => unlockedSet.has(id));
  const lockedCardIds = eligibleCardIds.filter((id) => !unlockedSet.has(id));

  const isCardUnlocked = (cardId: string): boolean => {
    if (!cardId) return false;
    if (isSecretCardId(cardId)) {
      return secretSvc.isUnlocked(cardId);
    }
    if (livePublishedIds.has(cardId)) {
      return true;
    }
    if (unlockedSet.has(cardId)) return true;
    // Allow non-campaign user-created custom archive cards while enforcing Story unlocks on all Official & Permanent Imported identities
    const isCampaignTracked =
      eligibleIdsSet.has(cardId) ||
      BUILT_IN_CARD_IDS.has(cardId) ||
      PERMANENT_IMPORTED_CARD_IDS.has(cardId);
    return !isCampaignTracked;
  };

  return {
    campaignId,
    mode,
    eligibleCardIds,
    eligibleSet: eligibleIdsSet,
    unlockedCardIds,
    unlockedSet,
    lockedCardIds,
    totalEligibleCount: eligibleCardIds.length,
    unlockedEligibleCount: unlockedCardIds.length,
    isCollectionComplete,
    unlockHints,
    isCardUnlocked,
  };
}

/**
 * Validates that every card entry in a deck is unlocked under global Story progression.
 * Never mutates the passed deck array.
 */
export function validateDeckAgainstGlobalAvailability(
  cards: ReadonlyArray<{ cardId: string; quantity: number }>,
  availability: GlobalCardAvailabilitySnapshot
): { valid: boolean; lockedCardIds: string[]; errors: string[] } {
  const lockedCardIds: string[] = [];
  const errors: string[] = [];

  for (const entry of cards) {
    const qty = Math.floor(Number(entry.quantity) || 0);
    if (qty <= 0 || !entry.cardId) continue;
    if (!availability.isCardUnlocked(entry.cardId) && !lockedCardIds.includes(entry.cardId)) {
      lockedCardIds.push(entry.cardId);
      const hint = availability.unlockHints[entry.cardId]?.label;
      errors.push(
        hint
          ? `Card "${entry.cardId}" is locked (${hint}).`
          : `Card "${entry.cardId}" is locked — progress in Story Mode to unlock.`
      );
    }
  }

  return {
    valid: lockedCardIds.length === 0,
    lockedCardIds,
    errors,
  };
}

/**
 * Filters a catalog to only unlocked cards for automated Quick Play generation (e.g. Random Legal Deck).
 */
export function buildUnlockedQuickPlayCatalog(
  catalog: readonly GameViewCard[],
  availability: GlobalCardAvailabilitySnapshot
): GameViewCard[] {
  return catalog.filter((card) => availability.isCardUnlocked(card.templateId || card.id));
}
