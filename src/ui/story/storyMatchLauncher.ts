/**
 * BOOKING WARS — Story Mode Match Launch Integration Contract (Stage 3A)
 *
 * Bridges CampaignDefinition + StoryEncounter + resolved HYBRID player deck
 * into the existing battle launch pipeline (`executeAppLaunchMatch` / `validateRosterForMatch`)
 * using FIXED_ROSTER opponent decks only.
 *
 * Scope boundary:
 * - Preserves `StoryMatchContext` on the returned `StoryLaunchResult` for future
 *   Stage 3B `App.tsx` state tracking.
 * - `liveGameController` and `BattlefieldScreen.tsx` remain untouched in Stage 3A.
 */

import {
  AppLaunchMatchOptions,
  AppLaunchMatchResult,
  MatchRosterValidationReport,
  executeAppLaunchMatch,
  generateUniqueMatchId,
  liveGameController,
  LiveGameController,
  validateRosterForMatch,
} from '../archive/matchBridge';
import { cardBridge } from '../archive/cardBridge';
import { BUILT_IN_CARD_IDS } from '../archive/cardCompatibilityValidator';
import { aiDeckBuilder, SeededPRNG } from '../archive/aiDeckBuilder';
import {
  getCardCopyIdentity,
  isSupervisorCard,
  isUniqueCard,
  violatesOptionASourceRule,
} from '../archive/cardAccessors';
import { SavedDeck, SavedDeckCardEntry, SavedDeckService, savedDeckService } from '../archive/savedDeckService';
import { AIDifficulty, BattlefieldTheme, Department, GameViewCard } from '../types';
import { CampaignRegistry, campaignRegistry } from './campaignRegistry';
import {
  CampaignDefinition,
  StoryEncounter,
  StoryStage,
} from './schema';
import { resolveStoryUx2Portrait } from './storyUx2Assets';
import { StoryPlayerDeckSource } from './storyDeckResolver';

export interface StoryMatchContext {
  isStoryMatch: true;
  matchId: string;
  campaignId: string;
  campaignTitle: string;
  contentVersion: string;
  stageId: string;
  stageOrder: number;
  stageTitle: string;
  encounterId: string;
  encounterTitle: string;
  encounterKind: StoryEncounter['kind'];
  opponentCharacterId: string;
  opponentName: string;
  opponentTitle?: string;
  opponentPortraitUrl?: string;
  opponentDepartment: Department;
  difficulty: AIDifficulty;
  battlefieldTheme: BattlefieldTheme;
  playerDeckId: string;
  playerDeckName: string;
  playerDeckSource: StoryPlayerDeckSource;
  opponentDeckName: string;
}

export interface StoryLaunchEncounterParams {
  campaignId: string;
  stageId: string;
  encounterId: string;
  playerDeck: SavedDeck;
  playerDeckSource?: StoryPlayerDeckSource;
  matchId?: string;
  isDeployingRef?: { current: boolean };
  registry?: Pick<CampaignRegistry, 'getById'>;
  deckService?: SavedDeckService;
  controller?: LiveGameController;
  rosterValidator?: (deck: SavedDeck) => Promise<MatchRosterValidationReport>;
  launchExecutor?: (options: AppLaunchMatchOptions) => Promise<AppLaunchMatchResult>;
  importedCardsProvider?: () => Promise<GameViewCard[]>;
  opponentDeckSeed?: number;
  onSuccess?: () => void;
  onError?: (modalError: { title: string; errors: string[] }) => void;
}

export interface AugmentStoryOpponentDeckOptions {
  importedCards: GameViewCard[];
  opponentDepartment?: Department;
  prngSeed?: number;
  targetImportedShare?: number;
  officialCardLookup?: (cardId: string) => GameViewCard | null;
}

export interface StoryLaunchResult {
  ok: boolean;
  executed: boolean;
  matchId?: string;
  context?: StoryMatchContext;
  error?: string;
  validationErrors?: string[];
  matchResult?: AppLaunchMatchResult;
}

const OPPONENT_TIMESTAMP = '2026-11-28T00:00:00.000Z';

export function buildStoryOpponentDeck(
  encounter: StoryEncounter
): { ok: true; deck: SavedDeck } | { ok: false; error: string } {
  if (encounter.opponentDeck.strategy !== 'FIXED_ROSTER') {
    return {
      ok: false,
      error: `Story encounter "${encounter.id}" does not specify a FIXED_ROSTER opponent deck.`,
    };
  }

  return {
    ok: true,
    deck: {
      id: `story_opponent_${encounter.id}`,
      name: encounter.opponentDeck.deckName,
      cards: encounter.opponentDeck.cards.map((entry) => ({
        cardId: entry.cardId,
        quantity: entry.quantity,
      })),
      createdAt: OPPONENT_TIMESTAMP,
      updatedAt: OPPONENT_TIMESTAMP,
    },
  };
}

function generateOpponentDeckSeed(): number {
  try {
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      return window.crypto.getRandomValues(new Uint32Array(1))[0];
    }
    if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
      return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
    }
  } catch {
    // Fallback to Math.random below
  }
  return Math.floor(Math.random() * 0xFFFFFFFF);
}

function resolveCardId(card: GameViewCard): string {
  return (card.templateId || card.id).trim();
}

function adjustCount(map: Map<string, number>, key: string, delta: number): void {
  if (!key) return;
  const next = (map.get(key) || 0) + delta;
  if (next <= 0) {
    map.delete(key);
  } else {
    map.set(key, next);
  }
}

/**
 * Blends eligible imported physical cards from the player's collection into a
 * Story Mode encounter's FIXED_ROSTER deck while strictly preserving 30-card
 * tournament legality (1 Supervisor, max 2 copies per title/source, Unique 1-copy
 * cap, Option-A Supervisor/Work-Study rule, >=15 unique non-Supervisors).
 * Returns `baseDeck` unchanged if zero valid imported cards exist or if any
 * invariant cannot be guaranteed.
 */
export function augmentStoryOpponentDeckWithImportedCards(
  baseDeck: SavedDeck,
  options: AugmentStoryOpponentDeckOptions
): SavedDeck {
  const rawImported = Array.isArray(options.importedCards) ? options.importedCards : [];
  if (rawImported.length === 0) {
    return baseDeck;
  }

  const { eligible: filterPassed } = aiDeckBuilder.filterEligibleCards(rawImported);
  const eligibleImported = filterPassed.filter((c) => {
    const id = resolveCardId(c);
    return id.length > 0 && !BUILT_IN_CARD_IDS.has(id);
  });
  if (eligibleImported.length === 0) {
    return baseDeck;
  }

  const lookupOfficial = options.officialCardLookup ?? ((id: string) => cardBridge.getBuiltInCard(id));
  let baseSupervisor: GameViewCard | null = null;
  const nonSupSlots: GameViewCard[] = [];

  for (const entry of baseDeck.cards) {
    const qty = Math.floor(Number(entry.quantity) || 0);
    if (qty <= 0) continue;
    const card = lookupOfficial(entry.cardId);
    if (!card) {
      return baseDeck;
    }
    const isSup = isSupervisorCard(card);
    for (let i = 0; i < qty; i += 1) {
      if (isSup) {
        if (baseSupervisor !== null) {
          return baseDeck;
        }
        baseSupervisor = card;
      } else {
        nonSupSlots.push(card);
      }
    }
  }

  if (!baseSupervisor || nonSupSlots.length !== 29) {
    return baseDeck;
  }

  const seed =
    options.prngSeed !== undefined ? options.prngSeed : generateOpponentDeckSeed();
  const prng = new SeededPRNG(seed);

  const importedSupervisors = eligibleImported.filter((c) => isSupervisorCard(c));
  const importedNonSupervisors = eligibleImported.filter((c) => !isSupervisorCard(c));

  // Optional Supervisor swap (45% chance when eligible imported Supervisors exist)
  let activeSupervisor: GameViewCard = baseSupervisor;
  if (importedSupervisors.length > 0 && prng.next() < 0.45) {
    const pickFairBySource = (candidates: GameViewCard[]): GameViewCard => {
      const groups = new Map<string, GameViewCard[]>();
      for (const sup of candidates) {
        const src = getCardCopyIdentity(sup) || resolveCardId(sup);
        const list = groups.get(src) || [];
        list.push(sup);
        groups.set(src, list);
      }
      const keys = Array.from(groups.keys());
      const chosenKey = prng.pick(keys);
      const variants = groups.get(chosenKey)!;
      return variants.length === 1 ? variants[0] : prng.pick(variants);
    };

    const deptSup = options.opponentDepartment
      ? importedSupervisors.filter((s) => s.department === options.opponentDepartment)
      : [];
    const candidateSup =
      deptSup.length > 0 && prng.next() < 0.7
        ? pickFairBySource(deptSup)
        : pickFairBySource(importedSupervisors);

    const hasConflict = nonSupSlots.some((slotCard) =>
      violatesOptionASourceRule(candidateSup, slotCard)
    );
    if (!hasConflict) {
      activeSupervisor = candidateSup;
    }
  }

  // Filter non-Supervisors against activeSupervisor Option-A rule
  const legalImportedNonSup = importedNonSupervisors.filter(
    (c) => !violatesOptionASourceRule(activeSupervisor, c)
  );

  // Track counts seeded from activeSupervisor + 29 base slots
  const cardCounts = new Map<string, number>();
  const sourceCounts = new Map<string, number>();

  const supId = resolveCardId(activeSupervisor);
  adjustCount(cardCounts, supId, 1);
  adjustCount(sourceCounts, getCardCopyIdentity(activeSupervisor), 1);

  for (const slotCard of nonSupSlots) {
    adjustCount(cardCounts, resolveCardId(slotCard), 1);
    adjustCount(sourceCounts, getCardCopyIdentity(slotCard), 1);
  }

  let swappedCount = 0;
  if (legalImportedNonSup.length > 0) {
    const share = options.targetImportedShare ?? 0.5;
    const targetCount = Math.min(29, Math.max(1, Math.round(29 * share)));
    const shuffledIndices = prng.shuffle(nonSupSlots.map((_, idx) => idx));
    let charCount = nonSupSlots.filter((c) => c.cardType === 'CHARACTER').length;

    for (const slotIdx of shuffledIndices) {
      if (swappedCount >= targetCount) break;
      const baseCard = nonSupSlots[slotIdx];
      const baseId = resolveCardId(baseCard);
      const baseSrc = getCardCopyIdentity(baseCard);

      // Evict base card temporarily from count maps when evaluating replacements
      adjustCount(cardCounts, baseId, -1);
      adjustCount(sourceCounts, baseSrc, -1);

      const eligibleForSlot = legalImportedNonSup.filter((cand) => {
        const candId = resolveCardId(cand);
        const maxCopy = isUniqueCard(cand) ? 1 : 2;
        if ((cardCounts.get(candId) || 0) >= maxCopy) return false;
        const candSrc = getCardCopyIdentity(cand);
        if (candSrc && (sourceCounts.get(candSrc) || 0) >= 2) return false;
        return true;
      });

      const baseType = baseCard.cardType;
      const tier1 = eligibleForSlot.filter((c) => c.cardType === baseType);
      const tier2 =
        tier1.length === 0
          ? eligibleForSlot.filter((c) => c.cardType === 'CHARACTER')
          : [];
      const canDropChar = baseType !== 'CHARACTER' || charCount - 1 >= 12;
      const tier3 =
        tier1.length === 0 && tier2.length === 0 && canDropChar
          ? eligibleForSlot
          : [];

      const candidates = tier1.length > 0 ? tier1 : tier2.length > 0 ? tier2 : tier3;

      if (candidates.length === 0) {
        // Restore base card counts and move to next slot
        adjustCount(cardCounts, baseId, 1);
        adjustCount(sourceCounts, baseSrc, 1);
        continue;
      }

      const freshCandidates = candidates.filter((c) => (cardCounts.get(resolveCardId(c)) || 0) === 0);
      const poolToScore = freshCandidates.length > 0 ? freshCandidates : candidates;

      const baseCost = baseCard.shiftCost ?? 2;
      let bestCard = poolToScore[0];
      let bestScore = -Infinity;
      for (const cand of poolToScore) {
        let score = prng.next() * 2.5;
        if (Math.abs((cand.shiftCost ?? 2) - baseCost) <= 1) {
          score += 2.0;
        }
        if (options.opponentDepartment && cand.department === options.opponentDepartment) {
          score += 1.5;
        }
        if (score > bestScore) {
          bestScore = score;
          bestCard = cand;
        }
      }

      if (baseType === 'CHARACTER' && bestCard.cardType !== 'CHARACTER') {
        charCount -= 1;
      } else if (baseType !== 'CHARACTER' && bestCard.cardType === 'CHARACTER') {
        charCount += 1;
      }

      nonSupSlots[slotIdx] = bestCard;
      adjustCount(cardCounts, resolveCardId(bestCard), 1);
      adjustCount(sourceCounts, getCardCopyIdentity(bestCard), 1);
      swappedCount += 1;
    }
  }

  // If neither Supervisor nor any non-Supervisor slot was swapped, return untouched baseDeck
  if (activeSupervisor === baseSupervisor && swappedCount === 0) {
    return baseDeck;
  }

  // Aggregate [activeSupervisor, ...nonSupSlots] with Supervisor first
  const aggregatedCounts = new Map<string, number>();
  const cardById = new Map<string, GameViewCard>();
  cardById.set(supId, activeSupervisor);
  for (const c of nonSupSlots) {
    const cid = resolveCardId(c);
    cardById.set(cid, c);
    aggregatedCounts.set(cid, (aggregatedCounts.get(cid) || 0) + 1);
  }

  // Defensively verify 30-card, 1-Supervisor, max-2-copy, >=15 unique non-Supervisor invariants
  let nonSupTotal = 0;
  let uniqueNonSup = 0;
  for (const [cid, qty] of aggregatedCounts.entries()) {
    if (cid === supId || qty <= 0 || qty > 2) {
      return baseDeck;
    }
    const cardMeta = cardById.get(cid);
    if (isUniqueCard(cardMeta) && qty > 1) {
      return baseDeck;
    }
    if (violatesOptionASourceRule(activeSupervisor, cardMeta)) {
      return baseDeck;
    }
    nonSupTotal += qty;
    uniqueNonSup += 1;
  }

  if (nonSupTotal !== 29 || uniqueNonSup < 15) {
    return baseDeck;
  }

  const cards: SavedDeckCardEntry[] = [{ cardId: supId, quantity: 1 }];
  for (const [cid, qty] of aggregatedCounts.entries()) {
    cards.push({ cardId: cid, quantity: qty });
  }

  return {
    id: baseDeck.id,
    name: baseDeck.name,
    cards,
    createdAt: baseDeck.createdAt,
    updatedAt: baseDeck.updatedAt,
  };
}

export function resolveStoryBattlefieldTheme(
  campaign: CampaignDefinition,
  stage: StoryStage,
  encounter: StoryEncounter
): BattlefieldTheme {
  return (
    encounter.battlefieldTheme ??
    stage.presentation?.battlefieldTheme ??
    campaign.presentation.defaultBattlefieldTheme
  );
}

/**
 * Validates campaign, stage, encounter, player deck, and FIXED_ROSTER opponent deck,
 * then executes battle launch through `executeAppLaunchMatch` and returns the preserved
 * `StoryMatchContext` for Stage 3B session state.
 */
export async function launchStoryEncounter(
  params: StoryLaunchEncounterParams
): Promise<StoryLaunchResult> {
  const {
    campaignId,
    stageId,
    encounterId,
    playerDeck,
    playerDeckSource = 'SAVED_DECK',
    matchId: explicitMatchIdParam,
    isDeployingRef = { current: false },
    registry = campaignRegistry,
    deckService = savedDeckService,
    controller = liveGameController,
    rosterValidator = (deck) => validateRosterForMatch(deck),
    launchExecutor = executeAppLaunchMatch,
    importedCardsProvider = async () => {
      try {
        return await cardBridge.getImportedCards({ loadArtwork: false });
      } catch {
        return [];
      }
    },
    opponentDeckSeed,
    onSuccess,
    onError,
  } = params;

  if (isDeployingRef.current) {
    return {
      ok: false,
      executed: false,
      error: 'Story encounter deployment already in progress.',
      validationErrors: ['Story encounter deployment already in progress.'],
    };
  }

  isDeployingRef.current = true;
  try {
    const campaign = registry.getById(campaignId);
    if (!campaign) {
      const err = `Unknown Story campaign "${campaignId}".`;
      onError?.({ title: 'Story Encounter Unavailable', errors: [err] });
      return { ok: false, executed: false, error: err, validationErrors: [err] };
    }

    const stage = campaign.stages.find((s) => s.id === stageId);
    if (!stage) {
      const err = `Unknown stage "${stageId}" in campaign "${campaignId}".`;
      onError?.({ title: 'Story Encounter Unavailable', errors: [err] });
      return { ok: false, executed: false, error: err, validationErrors: [err] };
    }

    const encounter = stage.encounters.find((e) => e.id === encounterId);
    if (!encounter) {
      const err = `Unknown encounter "${encounterId}" in stage "${stageId}".`;
      onError?.({ title: 'Story Encounter Unavailable', errors: [err] });
      return { ok: false, executed: false, error: err, validationErrors: [err] };
    }

    const opponentChar = campaign.characters[encounter.opponentCharacterId];
    if (!opponentChar) {
      const err = `Unknown opponent character "${encounter.opponentCharacterId}" for encounter "${encounterId}".`;
      onError?.({ title: 'Story Encounter Unavailable', errors: [err] });
      return { ok: false, executed: false, error: err, validationErrors: [err] };
    }

    const playerValidation = await rosterValidator(playerDeck);
    if (!playerValidation.valid) {
      const errors =
        playerValidation.errors.length > 0
          ? playerValidation.errors
          : [`Player deck "${playerDeck?.name ?? 'Unknown'}" failed roster validation.`];
      onError?.({ title: 'Player Roster Blocked', errors });
      return {
        ok: false,
        executed: false,
        error: errors[0],
        validationErrors: errors,
      };
    }

    const oppBuilt = buildStoryOpponentDeck(encounter);
    if (!oppBuilt.ok) {
      onError?.({ title: 'Invalid Story Opponent Deck', errors: [oppBuilt.error] });
      return {
        ok: false,
        executed: false,
        error: oppBuilt.error,
        validationErrors: [oppBuilt.error],
      };
    }

    let importedCards: GameViewCard[] = [];
    try {
      const provided = await importedCardsProvider();
      if (Array.isArray(provided)) {
        importedCards = provided;
      }
    } catch {
      importedCards = [];
    }

    const candidateOpponentDeck =
      importedCards.length > 0
        ? augmentStoryOpponentDeckWithImportedCards(oppBuilt.deck, {
            importedCards,
            opponentDepartment: opponentChar.department,
            prngSeed: opponentDeckSeed,
          })
        : oppBuilt.deck;

    let resolvedOpponentDeck = candidateOpponentDeck;
    let opponentValidation = await rosterValidator(resolvedOpponentDeck);

    if (!opponentValidation.valid && resolvedOpponentDeck !== oppBuilt.deck) {
      console.warn(
        `[StoryMatchLauncher] Augmented opponent deck for "${encounter.id}" failed validation; falling back to FIXED_ROSTER:`,
        opponentValidation.errors
      );
      resolvedOpponentDeck = oppBuilt.deck;
      opponentValidation = await rosterValidator(resolvedOpponentDeck);
    }

    if (!opponentValidation.valid) {
      const errors =
        opponentValidation.errors.length > 0
          ? opponentValidation.errors
          : [`Opponent deck "${resolvedOpponentDeck.name}" failed roster validation.`];
      onError?.({ title: 'Opponent Roster Invalid', errors });
      return {
        ok: false,
        executed: false,
        error: errors[0],
        validationErrors: errors,
      };
    }

    const trimmedExplicitId =
      typeof explicitMatchIdParam === 'string' ? explicitMatchIdParam.trim() : '';
    const requestedMatchId =
      trimmedExplicitId.length > 0
        ? trimmedExplicitId
        : generateUniqueMatchId(`story-${encounter.id}`);

    const battlefieldTheme = resolveStoryBattlefieldTheme(campaign, stage, encounter);
    const executorDeployingRef = { current: false };

    const matchResult = await launchExecutor({
      isDeployingRef: executorDeployingRef,
      deckOrId: playerDeck,
      p2DeckOrId: resolvedOpponentDeck,
      matchId: requestedMatchId,
      deckService,
      controller,
      difficulty: encounter.difficulty,
      battlefield: battlefieldTheme,
      skipGlobalUnlockCheck: true,
      onSuccess,
      onError,
    });

    const returnedMatchId =
      typeof matchResult.matchId === 'string' && matchResult.matchId.trim().length > 0
        ? matchResult.matchId.trim()
        : requestedMatchId;

    const opponentPortraitUrl =
      resolveStoryUx2Portrait(campaign.id, opponentChar).src?.trim() || undefined;

    const context: StoryMatchContext = {
      isStoryMatch: true,
      matchId: returnedMatchId,
      campaignId: campaign.id,
      campaignTitle: campaign.title,
      contentVersion: campaign.contentVersion,
      stageId: stage.id,
      stageOrder: stage.order,
      stageTitle: stage.title,
      encounterId: encounter.id,
      encounterTitle: encounter.title,
      encounterKind: encounter.kind,
      opponentCharacterId: opponentChar.id,
      opponentName: opponentChar.name,
      opponentTitle: opponentChar.title,
      opponentPortraitUrl,
      opponentDepartment: opponentChar.department,
      difficulty: encounter.difficulty,
      battlefieldTheme,
      playerDeckId: playerDeck.id,
      playerDeckName: playerDeck.name,
      playerDeckSource,
      opponentDeckName: oppBuilt.deck.name,
    };

    if (!matchResult.executed || !matchResult.success) {
      return {
        ok: false,
        executed: matchResult.executed,
        matchId: returnedMatchId,
        context,
        error: matchResult.error ?? 'Failed to launch Story encounter.',
        matchResult,
      };
    }

    return {
      ok: true,
      executed: true,
      matchId: returnedMatchId,
      context,
      matchResult,
    };
  } finally {
    isDeployingRef.current = false;
  }
}
