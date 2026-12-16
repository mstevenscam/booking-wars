/**
 * BOOKING WARS — Story Mode Deterministic Random Card Progression
 *
 * Initializes a new Story Mode campaign with:
 * 1. An unbiased randomized, tournament-legal 30-card starting deck drawn from all
 *    eligible Official Set 1 and permanent Imported card identities.
 * 2. Initial unlock set matching the distinct card identities present in that deck.
 * 3. Deterministic, persisted reward batches distributing every remaining eligible
 *    card identity evenly across all campaign encounters with balanced Official/Imported mix.
 */

import { GameViewCard } from '../types';
import { cardBridge } from '../archive/cardBridge';
import { SeededPRNG, aiDeckBuilder } from '../archive/aiDeckBuilder';
import {
  getCardCopyIdentity,
  isSupervisorCard,
  isUniqueCard,
  violatesOptionASourceRule,
} from '../archive/cardAccessors';
import { BUILT_IN_CARD_IDS } from '../archive/cardCompatibilityValidator';
import { SavedDeck, savedDeckService } from '../archive/savedDeckService';
import { CampaignDefinition } from './schema';
import {
  CampaignProgressRecord,
  STORY_RANDOM_PROGRESSION_VERSION,
  STORY_REWARD_CARDS_PER_VICTORY,
  StoryCustomDeckRecord,
  StoryRandomProgressionState,
} from './storyProgressService';

export function isRandomProgressionCampaign(progress?: CampaignProgressRecord | null): boolean {
  return Boolean(
    progress?.randomProgression &&
      progress.randomProgression.unlockSystemVersion === STORY_RANDOM_PROGRESSION_VERSION
  );
}

export function isOfficialStoryCardId(cardId: string): boolean {
  return BUILT_IN_CARD_IDS.has(cardId);
}

export function getEligibleStoryCardCatalog(catalogOverride?: readonly GameViewCard[]): GameViewCard[] {
  const livePublishedIds = cardBridge.getLivePublishedCardIdSet();
  const source = catalogOverride ?? cardBridge.getBaseStoryCatalogSync();
  const seen = new Set<string>();
  const eligible: GameViewCard[] = [];
  for (const card of source) {
    const id = card.templateId || card.id;
    if (!id || seen.has(id) || livePublishedIds.has(id)) continue;
    seen.add(id);
    eligible.push(card);
  }
  return eligible;
}

export function generateRandomStorySeed(): number {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
      const buf = new Uint32Array(1);
      globalThis.crypto.getRandomValues(buf);
      return buf[0] || 1;
    }
  } catch {
    // Fallback to Math.random if crypto is unavailable
  }
  return Math.max(1, Math.floor(Math.random() * 0xffffffff));
}

function getOrderedEncounterIds(campaign: CampaignDefinition): string[] {
  const stages = [...campaign.stages].sort((a, b) => a.order - b.order);
  const ids: string[] = [];
  for (const stage of stages) {
    for (const enc of stage.encounters) {
      ids.push(enc.id);
    }
  }
  return ids;
}

function computeRemainingCardCapacity(
  candidate: GameViewCard,
  catalog: readonly GameViewCard[],
  selectedCounts: Map<string, number>,
  supervisor: GameViewCard
): number {
  const cardId = candidate.templateId || candidate.id;
  if (violatesOptionASourceRule(candidate, supervisor)) return 0;

  const currentCount = selectedCounts.get(cardId) || 0;
  const maxCardCopies = isUniqueCard(candidate) ? 1 : 2;
  if (currentCount >= maxCardCopies) return 0;

  const sourceId = getCardCopyIdentity(candidate);
  const supSourceId = getCardCopyIdentity(supervisor);
  if (sourceId === supSourceId) return 0;

  let sourceTotal = 0;
  for (const [id, qty] of selectedCounts.entries()) {
    if (qty <= 0) continue;
    const match = catalog.find((c) => (c.templateId || c.id) === id);
    if (match && getCardCopyIdentity(match) === sourceId) {
      sourceTotal += qty;
    }
  }

  return Math.max(0, Math.min(maxCardCopies - currentCount, 2 - sourceTotal));
}

function tryBuildUnbiasedLegalDeck(
  catalog: GameViewCard[],
  prng: SeededPRNG
): Array<{ cardId: string; quantity: number }> | null {
  const supervisors = catalog.filter((c) => isSupervisorCard(c));
  const nonSupervisors = catalog.filter((c) => !isSupervisorCard(c));
  if (supervisors.length === 0 || nonSupervisors.length < 15) return null;

  const shuffledSupervisors = prng.shuffle(supervisors);
  for (const supervisor of shuffledSupervisors) {
    const supId = supervisor.templateId || supervisor.id;
    const selectedCounts = new Map<string, number>();
    selectedCounts.set(supId, 1);
    let totalCards = 1;

    // Pass 1: unbiased randomized order across all eligible non-Supervisors (1–2 copies each)
    const shuffledPool = prng.shuffle(nonSupervisors);
    for (const card of shuffledPool) {
      if (totalCards >= 30) break;
      const cap = computeRemainingCardCapacity(card, catalog, selectedCounts, supervisor);
      if (cap <= 0) continue;
      const needed = 30 - totalCards;
      const desired = cap >= 2 && needed >= 2 && prng.next() < 0.6 ? 2 : 1;
      const add = Math.min(cap, needed, desired);
      if (add > 0) {
        const id = card.templateId || card.id;
        selectedCounts.set(id, (selectedCounts.get(id) || 0) + add);
        totalCards += add;
      }
    }

    // Pass 2: top up any remaining slots from leftover legal capacity
    if (totalCards < 30) {
      for (const card of prng.shuffle(nonSupervisors)) {
        if (totalCards >= 30) break;
        const cap = computeRemainingCardCapacity(card, catalog, selectedCounts, supervisor);
        if (cap <= 0) continue;
        const add = Math.min(cap, 30 - totalCards);
        if (add > 0) {
          const id = card.templateId || card.id;
          selectedCounts.set(id, (selectedCounts.get(id) || 0) + add);
          totalCards += add;
        }
      }
    }

    if (totalCards !== 30) continue;

    const entries = Array.from(selectedCounts.entries()).map(([cardId, quantity]) => ({
      cardId,
      quantity,
    }));
    const candidate: SavedDeck = {
      id: 'story_candidate_starting_deck',
      name: 'Story Starting Roster',
      cards: entries,
      createdAt: '2026-12-08T00:00:00.000Z',
      updatedAt: '2026-12-08T00:00:00.000Z',
    };
    const report = savedDeckService.resolveDeck(candidate, catalog);
    if (report.isComplete && report.totalCards === 30 && report.errors.length === 0) {
      return entries;
    }
  }

  return null;
}

/**
 * Generates an unbiased, tournament-legal 30-card Story starting deck using existing
 * deck validation rules and returns both the deck and distinct unlocked card identities.
 */
export function generateRandomStoryStartingDeck(
  catalog: readonly GameViewCard[],
  seed: number,
  deckName = 'Story Campaign Roster',
  nowIso = new Date().toISOString()
): { startingDeck: StoryCustomDeckRecord; initialUnlockedCardIds: string[] } {
  const mutableCatalog = [...catalog];
  let entries: Array<{ cardId: string; quantity: number }> | null = null;

  for (let attempt = 0; attempt < 10; attempt++) {
    const attemptPrng = new SeededPRNG((seed + attempt * 2654435761) >>> 0);
    entries = tryBuildUnbiasedLegalDeck(mutableCatalog, attemptPrng);
    if (entries) break;
  }

  if (!entries) {
    const aiFallback = aiDeckBuilder.constructDeck(mutableCatalog, {
      difficulty: 'TECHNOLOGIST',
      prngSeed: seed,
    });
    if (aiFallback.success && aiFallback.deck) {
      const report = savedDeckService.resolveDeck(aiFallback.deck, mutableCatalog);
      if (report.isComplete && report.totalCards === 30) {
        entries = aiFallback.deck.cards.map((c) => ({ cardId: c.cardId, quantity: c.quantity }));
      }
    }
  }

  if (!entries) {
    throw new Error('Failed to generate a tournament-legal 30-card Story starting deck from eligible pool.');
  }

  const initialUnlockedCardIds = Array.from(new Set(entries.map((c) => c.cardId)));
  return {
    startingDeck: {
      name: deckName,
      cards: entries,
      updatedAt: nowIso,
    },
    initialUnlockedCardIds,
  };
}

/**
 * Distributes every remaining locked card identity once across the campaign's encounters
 * in fixed batches of `cardsPerVictory` (default 8) until exhausted (followed by one
 * partial batch if needed, then empty batches), balancing Official & Imported cards
 * proportionally across progression without clustering either source early or late.
 */
export function distributeRemainingCardsAcrossEncounters(params: {
  eligibleCardIds: readonly string[];
  initialUnlockedCardIds: readonly string[];
  encounterIds: readonly string[];
  prng: SeededPRNG;
  cardsPerVictory?: number;
}): Record<string, string[]> {
  const {
    eligibleCardIds,
    initialUnlockedCardIds,
    encounterIds,
    prng,
    cardsPerVictory = STORY_REWARD_CARDS_PER_VICTORY,
  } = params;
  const startingSet = new Set(initialUnlockedCardIds);
  const remainingIds = Array.from(new Set(eligibleCardIds)).filter((id) => !startingSet.has(id));

  const batches: Record<string, string[]> = {};
  for (const encId of encounterIds) {
    batches[encId] = [];
  }
  if (encounterIds.length === 0 || remainingIds.length === 0) {
    return batches;
  }

  const officialRemaining = prng.shuffle(remainingIds.filter((id) => isOfficialStoryCardId(id)));
  const importedRemaining = prng.shuffle(remainingIds.filter((id) => !isOfficialStoryCardId(id)));

  // Proportional stratified interleave so Official and Imported identities distribute smoothly
  const positioned: Array<{ id: string; pos: number }> = [];
  for (let i = 0; i < officialRemaining.length; i++) {
    positioned.push({
      id: officialRemaining[i],
      pos: (i + 0.15 + prng.next() * 0.7) / officialRemaining.length,
    });
  }
  for (let i = 0; i < importedRemaining.length; i++) {
    positioned.push({
      id: importedRemaining[i],
      pos: (i + 0.15 + prng.next() * 0.7) / importedRemaining.length,
    });
  }
  positioned.sort((a, b) => a.pos - b.pos);
  const orderedRemaining = positioned.map((item) => item.id);

  const batchSize = Math.max(1, Math.floor(cardsPerVictory));
  let cursor = 0;
  for (const encId of encounterIds) {
    const chunk = orderedRemaining.slice(cursor, cursor + batchSize);
    batches[encId] = chunk;
    cursor += chunk.length;
  }

  return batches;
}

/**
 * Creates a complete deterministic initial Story Mode random progression state for a new campaign.
 */
export function createInitialRandomProgressionState(params: {
  campaign: CampaignDefinition;
  catalog?: readonly GameViewCard[];
  seed?: number;
  nowIso?: string;
}): StoryRandomProgressionState {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const seed = params.seed !== undefined ? params.seed >>> 0 : generateRandomStorySeed();
  const eligibleCatalog = getEligibleStoryCardCatalog(params.catalog);
  const eligibleCardIds = eligibleCatalog.map((c) => c.templateId || c.id);

  const deckPrng = new SeededPRNG(seed);
  const { startingDeck, initialUnlockedCardIds } = generateRandomStoryStartingDeck(
    eligibleCatalog,
    seed,
    `${params.campaign.title} Starting Roster`,
    nowIso
  );

  // Use a derived seed from deckPrng so starting deck generation and reward distribution stay cleanly seeded
  const rewardSeed = Math.floor(deckPrng.next() * 0xffffffff) ^ 0x9e3779b9;
  const rewardPrng = new SeededPRNG(rewardSeed >>> 0);
  const encounterIds = getOrderedEncounterIds(params.campaign);
  const encounterRewardBatches = distributeRemainingCardsAcrossEncounters({
    eligibleCardIds,
    initialUnlockedCardIds,
    encounterIds,
    prng: rewardPrng,
    cardsPerVictory: STORY_REWARD_CARDS_PER_VICTORY,
  });

  return {
    unlockSystemVersion: STORY_RANDOM_PROGRESSION_VERSION,
    rewardBatchSize: STORY_REWARD_CARDS_PER_VICTORY,
    seed,
    startingDeck,
    initialUnlockedCardIds,
    eligibleCardIds,
    encounterRewardBatches,
    claimedRewardEncounterIds: [],
    collectionCompleted: false,
    initializedAt: nowIso,
  };
}
