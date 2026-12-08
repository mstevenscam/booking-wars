/**
 * BOOKING WARS — Production HYBRID Player Deck Resolver (Stage 3A)
 *
 * Implements the locked Story Mode HYBRID deck policy strictly read-only:
 * 1. Valid preferredPlayerDeckId takes priority over global active deck.
 * 2. If preferred deck is missing or invalid, NEVER silently substitute another saved
 *    deck — explicitly offer the built-in Official Set 1 starter with fallback reason.
 * 3. Without a preferred deck, inspect the active saved deck (treating system-seeded
 *    `starter_deck_av_crew` as an unconfirmed system default rather than a deliberate
 *    player selection); if missing, invalid, or unconfirmed default, offer the built-in
 *    Official Set 1 Story starter ephemerally in memory.
 * 4. Guarantees ZERO mutations to booking_wars_saved_decks_v1 or activeDeckId.
 *
 * Documented limitation: `SavedDeckService` stores no player-selection origin flag; if
 * a player edits `starter_deck_av_crew` in Deck Builder without renaming its ID and
 * never selects it in Story Mode, Story Mode initially offers `story_starter_fall_bc`
 * while still listing `starter_deck_av_crew` as an explicit selectable option.
 */

import { MatchRosterValidationReport, validateRosterForMatch } from '../archive/matchBridge';
import {
  STARTER_DECK_ID,
  SavedDeck,
  SavedDeckService,
  savedDeckService,
} from '../archive/savedDeckService';
import { OFFICIAL_SET_1_CARDS } from '../officialSet1';
import { CampaignDefinition, StoryDeckCardEntry } from './schema';
import { getStoryCustomDeckId, resolveUnlockedStoryCardIds } from './storyProgression';
import { isRandomProgressionCampaign } from './storyRandomProgression';
import { CampaignProgressRecord } from './storyProgressService';

export type ReadOnlySavedDeckService = Pick<
  SavedDeckService,
  'getAllDecks' | 'getDeck' | 'getActiveDeck' | 'getActiveDeckId'
>;

export type StoryRosterValidatorFn = (deck: SavedDeck) => Promise<MatchRosterValidationReport>;

export type StoryPlayerDeckSource = 'SAVED_DECK' | 'STORY_CUSTOM_DECK' | 'PROVIDED_STARTER';

export type StoryDeckFallbackReason =
  | 'NONE'
  | 'EXPLICIT_STARTER_SELECTED'
  | 'PREFERRED_DECK_MISSING'
  | 'PREFERRED_DECK_INVALID'
  | 'STORY_CUSTOM_DECK_INVALID'
  | 'SYSTEM_DEFAULT_ACTIVE_DECK'
  | 'NO_SAVED_DECKS'
  | 'ACTIVE_DECK_MISSING'
  | 'ACTIVE_DECK_INVALID'
  | 'PROVIDED_STARTER_UNAVAILABLE';

export interface StoryDeckResolutionResult {
  resolved: boolean;
  deck: SavedDeck | null;
  source: StoryPlayerDeckSource | null;
  usedFallback: boolean;
  fallbackReason: StoryDeckFallbackReason;
  requiresPlayerChoice: boolean;
  validationErrors: string[];
}

export interface StoryDeckOption {
  id: string;
  name: string;
  source: StoryPlayerDeckSource;
  isValid: boolean;
  totalCards: number;
  supervisorCount: number;
  validationErrors: string[];
  deck: SavedDeck;
}

export interface StoryExplicitDeckValidationResult {
  valid: boolean;
  source: StoryPlayerDeckSource | null;
  deck: SavedDeck | null;
  validationErrors: string[];
}

const STARTER_TIMESTAMP = '2026-11-28T00:00:00.000Z';

/**
 * Materializes the campaign's Official Set 1 starter as an ephemeral in-memory
 * SavedDeck object. Never writes to savedDeckService or browser storage.
 */
export function buildEphemeralProvidedStarterDeck(campaign: CampaignDefinition): SavedDeck | null {
  const provided = campaign.deckPolicy.providedDeck;
  if (!provided) return null;
  return {
    id: provided.id,
    name: provided.name,
    cards: provided.cards.map((entry) => ({
      cardId: entry.cardId,
      quantity: entry.quantity,
    })),
    createdAt: STARTER_TIMESTAMP,
    updatedAt: STARTER_TIMESTAMP,
  };
}

export function buildStoryRandomStartingDeck(
  campaign: CampaignDefinition,
  progress?: CampaignProgressRecord | null
): SavedDeck | null {
  const rp = progress?.randomProgression;
  if (!rp || !rp.startingDeck || !Array.isArray(rp.startingDeck.cards) || rp.startingDeck.cards.length === 0) {
    return null;
  }
  return {
    id: getStoryCustomDeckId(campaign.id),
    name: rp.startingDeck.name || `${campaign.title} Starting Roster`,
    cards: rp.startingDeck.cards.map((entry) => ({
      cardId: entry.cardId,
      quantity: entry.quantity,
    })),
    createdAt: rp.initializedAt || STARTER_TIMESTAMP,
    updatedAt: rp.startingDeck.updatedAt || STARTER_TIMESTAMP,
  };
}

export function buildStoryCustomDeck(
  campaign: CampaignDefinition,
  progress?: CampaignProgressRecord | null
): SavedDeck | null {
  const custom = progress?.storyCampaignDeck;
  if (custom && Array.isArray(custom.cards) && custom.cards.length > 0) {
    return {
      id: getStoryCustomDeckId(campaign.id),
      name: custom.name || `${campaign.title} Roster`,
      cards: custom.cards.map((entry) => ({
        cardId: entry.cardId,
        quantity: entry.quantity,
      })),
      createdAt: custom.updatedAt || STARTER_TIMESTAMP,
      updatedAt: custom.updatedAt || STARTER_TIMESTAMP,
    };
  }
  return buildStoryRandomStartingDeck(campaign, progress);
}

/**
 * Validates that a Story deck uses only unlocked cards for the active campaign.
 * - For random progression campaigns: EVERY card (Official or Imported) must be unlocked.
 * - For legacy Stage 4 saves: enforces Official Set 1 unlocks while keeping Imported cards eligible.
 */
export function validateStoryCustomDeckPool(
  campaign: CampaignDefinition,
  cards: StoryDeckCardEntry[],
  progress?: CampaignProgressRecord | null,
  officialCardIds: readonly string[] = OFFICIAL_SET_1_CARDS.map((c) => c.playableCardId)
): { valid: boolean; lockedCardIds: string[]; errors: string[] } {
  if (isRandomProgressionCampaign(progress)) {
    const eligibleIds = progress!.randomProgression!.eligibleCardIds;
    const unlockedSet = new Set(resolveUnlockedStoryCardIds(campaign, progress, eligibleIds));
    const lockedCardIds: string[] = [];
    const errors: string[] = [];

    for (const entry of cards) {
      if (!unlockedSet.has(entry.cardId)) {
        if (!lockedCardIds.includes(entry.cardId)) {
          lockedCardIds.push(entry.cardId);
          errors.push(`Card "${entry.cardId}" is still locked in "${campaign.title}".`);
        }
      }
    }

    return {
      valid: lockedCardIds.length === 0,
      lockedCardIds,
      errors,
    };
  }

  const officialSet = new Set(officialCardIds);
  const unlockedSet = new Set(resolveUnlockedStoryCardIds(campaign, progress, officialCardIds));
  const lockedCardIds: string[] = [];
  const errors: string[] = [];

  for (const entry of cards) {
    if (officialSet.has(entry.cardId) && !unlockedSet.has(entry.cardId)) {
      if (!lockedCardIds.includes(entry.cardId)) {
        lockedCardIds.push(entry.cardId);
        errors.push(`Official card "${entry.cardId}" is not yet unlocked in "${campaign.title}".`);
      }
    }
  }

  return {
    valid: lockedCardIds.length === 0,
    lockedCardIds,
    errors,
  };
}

function cloneSavedDeck(deck: SavedDeck): SavedDeck {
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

async function resolveWithStarterOffer(
  campaign: CampaignDefinition,
  rosterValidator: StoryRosterValidatorFn,
  fallbackReason: StoryDeckFallbackReason,
  priorErrors: string[],
  usedFallback: boolean,
  requiresPlayerChoice: boolean
): Promise<StoryDeckResolutionResult> {
  const starter = buildEphemeralProvidedStarterDeck(campaign);
  if (!starter) {
    return {
      resolved: false,
      deck: null,
      source: null,
      usedFallback,
      fallbackReason: 'PROVIDED_STARTER_UNAVAILABLE',
      requiresPlayerChoice: true,
      validationErrors: [
        ...priorErrors,
        'Campaign has no built-in providedDeck starter available.',
      ],
    };
  }

  const starterReport = await rosterValidator(starter);
  if (!starterReport.valid) {
    return {
      resolved: false,
      deck: null,
      source: null,
      usedFallback,
      fallbackReason: 'PROVIDED_STARTER_UNAVAILABLE',
      requiresPlayerChoice: true,
      validationErrors: [...priorErrors, ...starterReport.errors],
    };
  }

  return {
    resolved: true,
    deck: starter,
    source: 'PROVIDED_STARTER',
    usedFallback,
    fallbackReason,
    requiresPlayerChoice,
    validationErrors: priorErrors,
  };
}

/**
 * Resolves the active Story Mode player deck under HYBRID policy without ever
 * mutating savedDeckService or changing the global active deck.
 */
export async function resolveStoryPlayerDeck(params: {
  campaign: CampaignDefinition;
  preferredPlayerDeckId?: string | null;
  progress?: CampaignProgressRecord | null;
  deckService?: ReadOnlySavedDeckService;
  rosterValidator?: StoryRosterValidatorFn;
}): Promise<StoryDeckResolutionResult> {
  const {
    campaign,
    preferredPlayerDeckId,
    progress,
    deckService = savedDeckService,
    rosterValidator = (deck) => validateRosterForMatch(deck),
  } = params;

  const starterId = campaign.deckPolicy.providedDeck?.id;
  const storyCustomId = getStoryCustomDeckId(campaign.id);
  const storyCustomDeck = buildStoryCustomDeck(campaign, progress);
  const isRandom = isRandomProgressionCampaign(progress);

  const fallbackRandomOrStarter = async (
    fallbackReason: StoryDeckFallbackReason,
    priorErrors: string[],
    usedFallback: boolean,
    requiresPlayerChoice: boolean
  ): Promise<StoryDeckResolutionResult> => {
    if (isRandom && storyCustomDeck) {
      const poolCheck = validateStoryCustomDeckPool(campaign, storyCustomDeck.cards, progress);
      const customReport = await rosterValidator(storyCustomDeck);
      if (poolCheck.valid && customReport.valid) {
        return {
          resolved: true,
          deck: cloneSavedDeck(storyCustomDeck),
          source: 'STORY_CUSTOM_DECK',
          usedFallback,
          fallbackReason: usedFallback ? fallbackReason : 'NONE',
          requiresPlayerChoice,
          validationErrors: priorErrors,
        };
      }
    }
    return resolveWithStarterOffer(
      campaign,
      rosterValidator,
      fallbackReason,
      priorErrors,
      usedFallback,
      requiresPlayerChoice
    );
  };

  // 1. Explicit Story Mode preferred deck takes top priority
  if (typeof preferredPlayerDeckId === 'string' && preferredPlayerDeckId.trim().length > 0) {
    const trimmedId = preferredPlayerDeckId.trim();

    if (trimmedId === storyCustomId) {
      if (!storyCustomDeck) {
        return fallbackRandomOrStarter(
          'PREFERRED_DECK_MISSING',
          [`Story custom roster "${trimmedId}" was not found.`],
          true,
          true
        );
      }
      const poolCheck = validateStoryCustomDeckPool(campaign, storyCustomDeck.cards, progress);
      const report = await rosterValidator(storyCustomDeck);
      if (poolCheck.valid && report.valid) {
        return {
          resolved: true,
          deck: cloneSavedDeck(storyCustomDeck),
          source: 'STORY_CUSTOM_DECK',
          usedFallback: false,
          fallbackReason: 'NONE',
          requiresPlayerChoice: false,
          validationErrors: [],
        };
      }
      return fallbackRandomOrStarter(
        'STORY_CUSTOM_DECK_INVALID',
        [...poolCheck.errors, ...report.errors],
        true,
        true
      );
    }

    if (starterId && trimmedId === starterId && !isRandom) {
      return resolveWithStarterOffer(
        campaign,
        rosterValidator,
        'EXPLICIT_STARTER_SELECTED',
        [],
        false,
        false
      );
    }

    const preferred = deckService.getDeck(trimmedId);
    if (!preferred) {
      // Never silently switch to global active deck when the player's Story preference disappeared
      return fallbackRandomOrStarter(
        'PREFERRED_DECK_MISSING',
        [`Preferred Story deck "${trimmedId}" was not found in Saved Decks.`],
        true,
        true
      );
    }

    const poolCheck = isRandom
      ? validateStoryCustomDeckPool(campaign, preferred.cards, progress)
      : { valid: true, lockedCardIds: [], errors: [] };
    const report = await rosterValidator(preferred);
    if (poolCheck.valid && report.valid) {
      return {
        resolved: true,
        deck: cloneSavedDeck(preferred),
        source: 'SAVED_DECK',
        usedFallback: false,
        fallbackReason: 'NONE',
        requiresPlayerChoice: false,
        validationErrors: [],
      };
    }

    return fallbackRandomOrStarter(
      'PREFERRED_DECK_INVALID',
      [...poolCheck.errors, ...report.errors],
      true,
      true
    );
  }

  // 2. If a valid Story custom campaign deck (or random starting deck) exists, prefer it
  if (storyCustomDeck) {
    const poolCheck = validateStoryCustomDeckPool(campaign, storyCustomDeck.cards, progress);
    const customReport = await rosterValidator(storyCustomDeck);
    if (poolCheck.valid && customReport.valid) {
      return {
        resolved: true,
        deck: cloneSavedDeck(storyCustomDeck),
        source: 'STORY_CUSTOM_DECK',
        usedFallback: false,
        fallbackReason: 'NONE',
        requiresPlayerChoice: false,
        validationErrors: [],
      };
    }
  }

  if (isRandom) {
    return fallbackRandomOrStarter(
      'NO_SAVED_DECKS',
      ['Using randomized Story starting deck.'],
      true,
      false
    );
  }

  // 2. Otherwise inspect the global active saved deck (read-only)
  const allDecks = deckService.getAllDecks();
  if (allDecks.length === 0) {
    return resolveWithStarterOffer(
      campaign,
      rosterValidator,
      'NO_SAVED_DECKS',
      ['No saved decks found. Offering Official Set 1 starter deck.'],
      true,
      false
    );
  }

  const activeDeck = deckService.getActiveDeck();
  if (!activeDeck) {
    return resolveWithStarterOffer(
      campaign,
      rosterValidator,
      'ACTIVE_DECK_MISSING',
      ['No active saved deck is selected.'],
      true,
      true
    );
  }

  // System auto-seeded starter_deck_av_crew is not guaranteed to be a deliberate player choice.
  // Offer the campaign's built-in Story starter unless explicitly chosen via preferredPlayerDeckId.
  if (activeDeck.id === STARTER_DECK_ID) {
    return resolveWithStarterOffer(
      campaign,
      rosterValidator,
      'SYSTEM_DEFAULT_ACTIVE_DECK',
      [],
      true,
      false
    );
  }

  const activeReport = await rosterValidator(activeDeck);
  if (activeReport.valid) {
    return {
      resolved: true,
      deck: cloneSavedDeck(activeDeck),
      source: 'SAVED_DECK',
      usedFallback: false,
      fallbackReason: 'NONE',
      requiresPlayerChoice: false,
      validationErrors: [],
    };
  }

  return resolveWithStarterOffer(
    campaign,
    rosterValidator,
    'ACTIVE_DECK_INVALID',
    activeReport.errors,
    true,
    true
  );
}

/**
 * Lists all selectable player deck options (saved decks + ephemeral Official Set 1 starter)
 * with validation metadata for future Story Mode preparation UI.
 */
export async function listStoryDeckOptions(params: {
  campaign: CampaignDefinition;
  progress?: CampaignProgressRecord | null;
  deckService?: ReadOnlySavedDeckService;
  rosterValidator?: StoryRosterValidatorFn;
}): Promise<StoryDeckOption[]> {
  const {
    campaign,
    progress,
    deckService = savedDeckService,
    rosterValidator = (deck) => validateRosterForMatch(deck),
  } = params;

  const options: StoryDeckOption[] = [];

  const isRandom = isRandomProgressionCampaign(progress);

  const storyCustom = buildStoryCustomDeck(campaign, progress);
  if (storyCustom) {
    const poolCheck = validateStoryCustomDeckPool(campaign, storyCustom.cards, progress);
    const report = await rosterValidator(storyCustom);
    const combinedErrors = [...poolCheck.errors, ...report.errors];
    options.push({
      id: storyCustom.id,
      name: storyCustom.name,
      source: 'STORY_CUSTOM_DECK',
      isValid: poolCheck.valid && report.valid,
      totalCards: report.totalCards,
      supervisorCount: report.supervisorCount,
      validationErrors: combinedErrors,
      deck: cloneSavedDeck(storyCustom),
    });
  }

  for (const saved of deckService.getAllDecks()) {
    const poolCheck = isRandom
      ? validateStoryCustomDeckPool(campaign, saved.cards, progress)
      : { valid: true, lockedCardIds: [], errors: [] };
    const report = await rosterValidator(saved);
    const combinedErrors = [...poolCheck.errors, ...report.errors];
    options.push({
      id: saved.id,
      name: saved.name,
      source: 'SAVED_DECK',
      isValid: poolCheck.valid && report.valid,
      totalCards: report.totalCards,
      supervisorCount: report.supervisorCount,
      validationErrors: combinedErrors,
      deck: cloneSavedDeck(saved),
    });
  }

  if (!isRandom) {
    const starter = buildEphemeralProvidedStarterDeck(campaign);
    if (starter) {
      const starterReport = await rosterValidator(starter);
      options.push({
        id: starter.id,
        name: starter.name,
        source: 'PROVIDED_STARTER',
        isValid: starterReport.valid,
        totalCards: starterReport.totalCards,
        supervisorCount: starterReport.supervisorCount,
        validationErrors: starterReport.errors,
        deck: starter,
      });
    }
  }

  return options;
}

/**
 * Validates an explicit player selection from either Saved Decks or the built-in
 * Official Set 1 starter without modifying any saved deck or global active deck.
 */
export async function validateExplicitStoryDeckChoice(params: {
  campaign: CampaignDefinition;
  deckId: string;
  progress?: CampaignProgressRecord | null;
  deckService?: ReadOnlySavedDeckService;
  rosterValidator?: StoryRosterValidatorFn;
}): Promise<StoryExplicitDeckValidationResult> {
  const {
    campaign,
    deckId,
    progress,
    deckService = savedDeckService,
    rosterValidator = (deck) => validateRosterForMatch(deck),
  } = params;

  const storyCustomId = getStoryCustomDeckId(campaign.id);
  if (deckId === storyCustomId) {
    const storyCustom = buildStoryCustomDeck(campaign, progress);
    if (!storyCustom) {
      return {
        valid: false,
        source: null,
        deck: null,
        validationErrors: [`Story custom deck "${deckId}" has not been created yet.`],
      };
    }
    const poolCheck = validateStoryCustomDeckPool(campaign, storyCustom.cards, progress);
    const report = await rosterValidator(storyCustom);
    const combinedErrors = [...poolCheck.errors, ...report.errors];
    const valid = poolCheck.valid && report.valid;
    return {
      valid,
      source: 'STORY_CUSTOM_DECK',
      deck: valid ? cloneSavedDeck(storyCustom) : null,
      validationErrors: combinedErrors,
    };
  }

  const isRandom = isRandomProgressionCampaign(progress);
  if (!isRandom) {
    const starter = buildEphemeralProvidedStarterDeck(campaign);
    if (starter && deckId === starter.id) {
      const report = await rosterValidator(starter);
      return {
        valid: report.valid,
        source: 'PROVIDED_STARTER',
        deck: report.valid ? starter : null,
        validationErrors: report.errors,
      };
    }
  }

  const saved = deckService.getDeck(deckId);
  if (!saved) {
    return {
      valid: false,
      source: null,
      deck: null,
      validationErrors: [`Selected deck "${deckId}" does not exist in Saved Decks.`],
    };
  }

  const poolCheck = isRandom
    ? validateStoryCustomDeckPool(campaign, saved.cards, progress)
    : { valid: true, lockedCardIds: [], errors: [] };
  const report = await rosterValidator(saved);
  const valid = poolCheck.valid && report.valid;
  return {
    valid,
    source: 'SAVED_DECK',
    deck: valid ? cloneSavedDeck(saved) : null,
    validationErrors: [...poolCheck.errors, ...report.errors],
  };
}
