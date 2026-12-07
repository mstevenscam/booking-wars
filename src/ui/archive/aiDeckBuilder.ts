/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Collection-Based AI Deck Construction Service (Stage D)
 *
 * Implements dynamic, legal, collection-based AI deck construction from the unified
 * eligible card pool (built-in cards, imported cards, and user-created cards).
 *
 * Guarantees:
 * 1. Authoritative Pool: Draws from the identical collection available to the Deck Builder.
 * 2. Strict Legality: Exactly 30 cards, exactly 1 Supervisor, max 2 copies of any non-Supervisor.
 * 3. Seedable PRNG: 100% deterministic with seed; varied and diverse across matches.
 * 4. Difficulty-Driven Strategy: Custom curve, archetype, and synergy logic across all 6 tiers.
 * 5. Full Provenance & Diagnostics: Records card source ('OFFICIAL' | 'IMPORTED'), exclusions,
 *    curve distributions, and selected cards.
 */

import { GameViewCard, AIDifficulty, Department, CardType } from '../types.js';
import {
  SavedDeck,
  SavedDeckCardEntry,
  savedDeckService,
  createDefaultStarterDeck,
} from './savedDeckService.js';
import { BUILT_IN_CARD_IDS } from './cardCompatibilityValidator.js';
import {
  isSupervisorCard,
  getCardCopyIdentity,
  violatesOptionASourceRule,
} from './cardAccessors.js';
import { CANONICAL_ABILITY_CATALOG } from '../../engine/abilities.js';

// ============================================================================
// 1. DETERMINISTIC SEEDABLE PSEUDO-RANDOM NUMBER GENERATOR (Mulberry32)
// ============================================================================

export class SeededPRNG {
  private s: number;

  constructor(seed: number) {
    this.s = seed >>> 0;
  }

  /**
   * Generates a floating point number in [0, 1).
   */
  public next(): number {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /**
   * Generates an integer in [min, max] inclusive.
   */
  public nextInt(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  /**
   * Uniformly selects a random element from an array.
   */
  public pick<T>(arr: T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }

  /**
   * Shuffles an array in place using the Fisher-Yates algorithm.
   */
  public shuffle<T>(arr: T[]): T[] {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
}

// ============================================================================
// 2. TYPES & DIAGNOSTIC INTERFACES
// ============================================================================

export interface AIDeckBuilderOptions {
  difficulty?: AIDifficulty;
  prngSeed?: number;
  preferredDepartment?: Department;
  preferredSupervisorId?: string;
  forceIncludeCardIds?: string[];
}

export interface SelectedCardDiagnostic {
  cardId: string;
  name: string;
  quantity: number;
  source: 'OFFICIAL' | 'IMPORTED';
  cardType: CardType;
  department: Department;
  shiftCost: number;
}

export interface ExcludedCardDiagnostic {
  cardId: string;
  name: string;
  reason: string;
}

export interface AIDeckDiagnostics {
  difficulty: AIDifficulty;
  seed: number;
  totalCards: number;
  supervisor?: {
    cardId: string;
    name: string;
    source: 'OFFICIAL' | 'IMPORTED';
    department: Department;
  };
  cards: SelectedCardDiagnostic[];
  poolSize: number;
  eligibleCardCount: number;
  excludedCards: ExcludedCardDiagnostic[];
  curveDistribution: {
    low: number;  // Cost 1-2
    mid: number;  // Cost 3-4
    high: number; // Cost 5+
  };
  typeDistribution: {
    CHARACTER: number;
    EQUIPMENT: number;
    POLICY: number;
    INCIDENT: number;
  };
}

export interface AIDeckConstructionReport {
  success: boolean;
  deck?: SavedDeck;
  diagnostics: AIDeckDiagnostics;
  errors?: string[];
}

/**
 * Generic inspection to determine if a card has an ON_DAMAGE_TAKEN reactive trigger.
 * Handles missing, empty, or differently structured ability data safely.
 */
export function hasOnDamageTakenTrigger(card?: GameViewCard | null): boolean {
  if (!card) return false;

  // 1. Direct abilities array inspection (handles missing or empty arrays safely)
  const abilities = (card as any).abilities;
  if (Array.isArray(abilities) && abilities.length > 0) {
    if (abilities.some((a: any) => a && (a.trigger === 'ON_DAMAGE_TAKEN' || a.triggerCondition === 'ON_DAMAGE_TAKEN'))) {
      return true;
    }
  }

  // 2. Direct trigger property on card
  if ((card as any).abilityTrigger === 'ON_DAMAGE_TAKEN' || (card as any).trigger === 'ON_DAMAGE_TAKEN') {
    return true;
  }

  // 3. Resolve via CANONICAL_ABILITY_CATALOG by abilityId or abilityName
  const abilityId = (card as any).abilityId;
  if (abilityId && typeof abilityId === 'string' && CANONICAL_ABILITY_CATALOG[abilityId]) {
    if (CANONICAL_ABILITY_CATALOG[abilityId].trigger === 'ON_DAMAGE_TAKEN') {
      return true;
    }
  }

  if (card.abilityName && typeof card.abilityName === 'string') {
    const norm = card.abilityName.trim().toLowerCase();
    const matched = Object.values(CANONICAL_ABILITY_CATALOG).find(
      (a) => a.name.trim().toLowerCase() === norm || a.abilityId.toLowerCase() === norm
    );
    if (matched && matched.trigger === 'ON_DAMAGE_TAKEN') {
      return true;
    }
  }

  return false;
}

// ============================================================================
// 3. AI DECK CONSTRUCTION SERVICE
// ============================================================================

export class AIDeckConstructionService {
  /**
   * Constructs a legal 30-card SavedDeck using the provided eligible card catalog.
   */
  public constructDeck(
    catalog: GameViewCard[],
    options?: AIDeckBuilderOptions
  ): AIDeckConstructionReport {
    const difficulty: AIDifficulty = options?.difficulty || 'TECHNOLOGIST';
    const seed = options?.prngSeed !== undefined
      ? options.prngSeed
      : Math.floor(Math.random() * 0xFFFFFFFF);
    const prng = new SeededPRNG(seed);

    // 1. Filter and validate eligible card pool
    const { eligible, excluded } = this.filterEligibleCards(catalog);

    const diagnostics: AIDeckDiagnostics = {
      difficulty,
      seed,
      totalCards: 0,
      cards: [],
      poolSize: catalog.length,
      eligibleCardCount: eligible.length,
      excludedCards: excluded,
      curveDistribution: { low: 0, mid: 0, high: 0 },
      typeDistribution: { CHARACTER: 0, EQUIPMENT: 0, POLICY: 0, INCIDENT: 0 },
    };

    // 2. Separate into Supervisors and Non-Supervisors
    const supervisors = eligible.filter((c) => isSupervisorCard(c));
    const nonSupervisors = eligible.filter((c) => !isSupervisorCard(c));

    if (supervisors.length === 0) {
      return {
        success: false,
        diagnostics,
        errors: ['No eligible Supervisor cards found in collection to lead the AI deck.'],
      };
    }

    if (nonSupervisors.length < 15) {
      return {
        success: false,
        diagnostics,
        errors: [
          `Insufficient non-supervisor cards to construct legal 30-card deck: found ${nonSupervisors.length} unique cards (need at least 15 unique cards with 2 copies each).`,
        ],
      };
    }

    // 3. Select 1 Supervisor
    const selectedSupervisor = this.selectSupervisor(supervisors, prng, options);
    if (!selectedSupervisor) {
      return {
        success: false,
        diagnostics,
        errors: ['Failed to select a valid Supervisor for AI roster.'],
      };
    }

    const supervisorCardId = selectedSupervisor.templateId || selectedSupervisor.id;
    const supervisorSource: 'OFFICIAL' | 'IMPORTED' = BUILT_IN_CARD_IDS.has(supervisorCardId)
      ? 'OFFICIAL'
      : 'IMPORTED';

    diagnostics.supervisor = {
      cardId: supervisorCardId,
      name: selectedSupervisor.name,
      source: supervisorSource,
      department: selectedSupervisor.department,
    };

    // 4. Select 29 Non-Supervisor cards based on Difficulty Strategy
    const selectedEntries = this.selectNonSupervisors(
      nonSupervisors,
      selectedSupervisor,
      difficulty,
      prng,
      options
    );

    // Card diagnostics lookup map
    const cardMap = new Map<string, GameViewCard>();
    for (const c of eligible) {
      const id = c.templateId || c.id;
      cardMap.set(id, c);
      cardMap.set(c.id, c);
    }

    // Sort non-supervisor entries: CHARACTER first, then EQUIPMENT, POLICY, INCIDENT, sub-sorted by cost
    const typeOrder: Record<CardType, number> = {
      CHARACTER: 0,
      EQUIPMENT: 1,
      POLICY: 2,
      INCIDENT: 3,
    };

    const sortedEntries = [...selectedEntries].sort((a, b) => {
      const cardA = cardMap.get(a.cardId);
      const cardB = cardMap.get(b.cardId);
      const orderA = cardA ? (typeOrder[cardA.cardType] ?? 99) : 99;
      const orderB = cardB ? (typeOrder[cardB.cardType] ?? 99) : 99;
      if (orderA !== orderB) return orderA - orderB;

      // Keep reactive trigger cards (generic ON_DAMAGE_TAKEN inspection) later in roster
      const hasOnDamageA = hasOnDamageTakenTrigger(cardA) ? 1 : 0;
      const hasOnDamageB = hasOnDamageTakenTrigger(cardB) ? 1 : 0;
      if (hasOnDamageA !== hasOnDamageB) return hasOnDamageA - hasOnDamageB;

      const costA = cardA?.shiftCost || 0;
      const costB = cardB?.shiftCost || 0;
      if (costA !== costB) return costA - costB;

      return a.cardId.localeCompare(b.cardId);
    });

    // 5. Build final SavedDeck payload
    const deckEntries: SavedDeckCardEntry[] = [
      { cardId: supervisorCardId, quantity: 1 },
      ...sortedEntries,
    ];

    let totalCardsCount = 1; // 1 for supervisor
    diagnostics.typeDistribution.CHARACTER = 1; // All supervisors are character leads

    for (const entry of selectedEntries) {
      const card = cardMap.get(entry.cardId);
      const isOfficial = BUILT_IN_CARD_IDS.has(entry.cardId);
      const source: 'OFFICIAL' | 'IMPORTED' = isOfficial ? 'OFFICIAL' : 'IMPORTED';
      const cardType = card?.cardType || 'CHARACTER';
      const department = card?.department || 'TECH';
      const cost = card?.shiftCost || 0;

      totalCardsCount += entry.quantity;

      diagnostics.cards.push({
        cardId: entry.cardId,
        name: card?.name || entry.cardId,
        quantity: entry.quantity,
        source,
        cardType,
        department,
        shiftCost: cost,
      });

      // Update distributions
      if (cost <= 2) diagnostics.curveDistribution.low += entry.quantity;
      else if (cost <= 4) diagnostics.curveDistribution.mid += entry.quantity;
      else diagnostics.curveDistribution.high += entry.quantity;

      diagnostics.typeDistribution[cardType] = (diagnostics.typeDistribution[cardType] || 0) + entry.quantity;
    }

    diagnostics.totalCards = totalCardsCount;

    const deckId = `ai_deck_${difficulty.toLowerCase()}_${Date.now()}_${seed % 10000}`;
    const diffLabel = difficulty.replace('_', ' ');
    const deckName = `AI Roster · ${diffLabel} (${selectedSupervisor.name})`;

    const deck: SavedDeck = {
      id: deckId,
      name: deckName,
      cards: deckEntries,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    return {
      success: true,
      deck,
      diagnostics,
    };
  }

  /**
   * Filters the catalog to include only valid, active, non-colliding cards.
   */
  public filterEligibleCards(catalog: GameViewCard[]): {
    eligible: GameViewCard[];
    excluded: ExcludedCardDiagnostic[];
  } {
    const eligible: GameViewCard[] = [];
    const excluded: ExcludedCardDiagnostic[] = [];
    const seenIds = new Set<string>();

    for (const card of catalog) {
      const cardId = card.templateId || card.id;

      if (!cardId || typeof cardId !== 'string') {
        excluded.push({
          cardId: 'unknown',
          name: card.name || 'Unnamed',
          reason: 'Card has missing or invalid identifier.',
        });
        continue;
      }

      if (seenIds.has(cardId)) {
        continue; // deduplicate
      }
      seenIds.add(cardId);

      // Check active flag
      if ((card as any).isActive === false) {
        excluded.push({
          cardId,
          name: card.name,
          reason: 'Card is explicitly marked inactive in archive.',
        });
        continue;
      }

      // Check card type
      const validTypes: CardType[] = ['CHARACTER', 'EQUIPMENT', 'POLICY', 'INCIDENT'];
      if (!validTypes.includes(card.cardType)) {
        excluded.push({
          cardId,
          name: card.name,
          reason: `Invalid card type '${card.cardType}'.`,
        });
        continue;
      }

      // Check department
      const validDepts: Department[] = ['TECH', 'ADMIN', 'FACILITIES', 'BOOKING', 'CHAOS'];
      if (!validDepts.includes(card.department)) {
        excluded.push({
          cardId,
          name: card.name,
          reason: `Invalid department '${card.department}'.`,
        });
        continue;
      }

      eligible.push(card);
    }

    return { eligible, excluded };
  }

  /**
   * Selects an eligible Supervisor card with fair source-identity grouping
   * so multi-variation Supervisors do not get double selection weight.
   */
  private selectSupervisor(
    supervisors: GameViewCard[],
    prng: SeededPRNG,
    options?: AIDeckBuilderOptions
  ): GameViewCard | null {
    if (supervisors.length === 0) return null;

    // Explicit supervisor preference
    if (options?.preferredSupervisorId) {
      const match = supervisors.find(
        (s) => s.id === options.preferredSupervisorId || s.templateId === options.preferredSupervisorId
      );
      if (match) return match;
    }

    const pickFairBySource = (candidates: GameViewCard[]): GameViewCard => {
      const groups = new Map<string, GameViewCard[]>();
      for (const sup of candidates) {
        const src = getCardCopyIdentity(sup);
        const list = groups.get(src) || [];
        list.push(sup);
        groups.set(src, list);
      }
      const sourceKeys = Array.from(groups.keys());
      const chosenKey = prng.pick(sourceKeys);
      const variants = groups.get(chosenKey)!;
      return variants.length === 1 ? variants[0] : prng.pick(variants);
    };

    // Preferred department
    if (options?.preferredDepartment) {
      const deptMatches = supervisors.filter((s) => s.department === options.preferredDepartment);
      if (deptMatches.length > 0) {
        return pickFairBySource(deptMatches);
      }
    }

    return pickFairBySource(supervisors);
  }

  /**
   * Computes remaining copy allowance for `card` honoring both the 2-copy per-card
   * limit and the 2-copy combined source-identity limit (including the Supervisor).
   */
  private getRemainingSourceCapacity(
    card: GameViewCard,
    pool: GameViewCard[],
    selected: Map<string, number>,
    supervisor?: GameViewCard
  ): number {
    const id = card.templateId || card.id;
    const currentQty = selected.get(id) || 0;
    if (currentQty >= 2) return 0;

    const sourceId = getCardCopyIdentity(card);
    if (!sourceId) return 2 - currentQty;

    let sourceTotal = 0;
    if (supervisor && getCardCopyIdentity(supervisor) === sourceId) {
      sourceTotal += 1;
    }
    for (const [selId, qty] of selected.entries()) {
      if (qty <= 0) continue;
      const selCard = pool.find((c) => (c.templateId || c.id) === selId);
      if (selCard && getCardCopyIdentity(selCard) === sourceId) {
        sourceTotal += qty;
      }
    }
    return Math.max(0, Math.min(2 - currentQty, 2 - sourceTotal));
  }

  /**
   * Selects exactly 29 non-supervisor cards according to AI difficulty tactics.
   */
  private selectNonSupervisors(
    rawPool: GameViewCard[],
    supervisor: GameViewCard,
    difficulty: AIDifficulty,
    prng: SeededPRNG,
    options?: AIDeckBuilderOptions
  ): SavedDeckCardEntry[] {
    // Enforce narrow Option A: exclude Work Study cards sharing source identity with Supervisor
    const pool = rawPool.filter((c) => !violatesOptionASourceRule(supervisor, c));
    const targetCount = 29;
    const cardQuantities = new Map<string, number>();

    // Mandatory forced cards if requested
    if (options?.forceIncludeCardIds && options.forceIncludeCardIds.length > 0) {
      for (const forcedId of options.forceIncludeCardIds) {
        const match = pool.find((c) => (c.templateId || c.id) === forcedId);
        if (match) {
          const cap = this.getRemainingSourceCapacity(match, pool, cardQuantities, supervisor);
          if (cap > 0) {
            cardQuantities.set(forcedId, (cardQuantities.get(forcedId) || 0) + 1);
          }
        }
      }
    }

    let currentCount = 0;
    for (const qty of cardQuantities.values()) {
      currentCount += qty;
    }

    // Dispatch by difficulty tier
    switch (difficulty) {
      case 'FIRST_YEAR':
        this.fillFirstYear(pool, cardQuantities, currentCount, targetCount, prng, supervisor);
        break;

      case 'WORK_STUDY':
        this.fillWorkStudy(pool, cardQuantities, currentCount, targetCount, prng, supervisor);
        break;

      case 'TECHNOLOGIST':
        this.fillTechnologist(pool, cardQuantities, currentCount, targetCount, prng, supervisor);
        break;

      case 'COORDINATOR':
        this.fillCoordinator(pool, supervisor, cardQuantities, currentCount, targetCount, prng);
        break;

      case 'DEPARTMENT_HEAD':
        this.fillDepartmentHead(pool, supervisor, cardQuantities, currentCount, targetCount, prng);
        break;

      case 'THESIS_DEFENCE':
        this.fillThesisDefence(pool, supervisor, cardQuantities, currentCount, targetCount, prng);
        break;

      default:
        this.fillTechnologist(pool, cardQuantities, currentCount, targetCount, prng, supervisor);
        break;
    }

    // Final safety pass: ensure EXACTLY 29 cards
    return this.ensureExact29Cards(pool, cardQuantities, targetCount, prng, supervisor);
  }

  // =========================================================================
  // DIFFICULTY IMPLEMENTATIONS
  // =========================================================================

  /**
   * Level 1: FIRST_YEAR
   * Random selection, playful variety, no synergy evaluation.
   */
  private fillFirstYear(
    pool: GameViewCard[],
    selected: Map<string, number>,
    currentCount: number,
    targetCount: number,
    prng: SeededPRNG,
    supervisor?: GameViewCard
  ): void {
    const shuffled = prng.shuffle(pool);
    let remaining = targetCount - currentCount;

    for (const card of shuffled) {
      if (remaining <= 0) break;
      const id = card.templateId || card.id;
      const currentQty = selected.get(id) || 0;
      const cap = this.getRemainingSourceCapacity(card, pool, selected, supervisor);
      if (cap <= 0) continue;

      const maxAdd = Math.min(cap, remaining);
      const toAdd = maxAdd > 1 ? prng.nextInt(1, maxAdd) : 1;
      selected.set(id, currentQty + toAdd);
      remaining -= toAdd;
    }
  }

  /**
   * Level 2: WORK_STUDY
   * Basic curve and role awareness: maintains characters (>= 15), avoids top-heavy costs.
   */
  private fillWorkStudy(
    pool: GameViewCard[],
    selected: Map<string, number>,
    currentCount: number,
    targetCount: number,
    prng: SeededPRNG,
    supervisor?: GameViewCard
  ): void {
    // Separate characters and non-characters
    const characters = pool.filter((c) => c.cardType === 'CHARACTER');
    const others = pool.filter((c) => c.cardType !== 'CHARACTER');

    let remaining = targetCount - currentCount;

    // 1. Pick ~16 characters with low/mid cost bias
    const sortedChars = prng.shuffle(characters).sort((a, b) => {
      // Preference for cost <= 4
      const aCostBias = a.shiftCost <= 4 ? 0 : 1;
      const bCostBias = b.shiftCost <= 4 ? 0 : 1;
      return aCostBias - bCostBias;
    });

    const charTarget = Math.min(16, remaining);
    let charsAdded = 0;
    for (const card of sortedChars) {
      if (charsAdded >= charTarget || remaining <= 0) break;
      const id = card.templateId || card.id;
      const currentQty = selected.get(id) || 0;
      const cap = this.getRemainingSourceCapacity(card, pool, selected, supervisor);
      if (cap <= 0) continue;

      const toAdd = Math.min(cap, charTarget - charsAdded, remaining);
      selected.set(id, currentQty + toAdd);
      charsAdded += toAdd;
      remaining -= toAdd;
    }

    // 2. Fill remaining with mixed pool
    const mixed = prng.shuffle([...characters, ...others]);
    for (const card of mixed) {
      if (remaining <= 0) break;
      const id = card.templateId || card.id;
      const currentQty = selected.get(id) || 0;
      const cap = this.getRemainingSourceCapacity(card, pool, selected, supervisor);
      if (cap <= 0) continue;

      const toAdd = Math.min(cap, remaining);
      selected.set(id, currentQty + toAdd);
      remaining -= toAdd;
    }
  }

  /**
   * Level 3: TECHNOLOGIST (Tournament Baseline)
   * Balanced curve (low: 8, mid: 14, high: 7) and role balance (minions: ~18, gear: ~3, spells: ~8).
   */
  private fillTechnologist(
    pool: GameViewCard[],
    selected: Map<string, number>,
    currentCount: number,
    targetCount: number,
    prng: SeededPRNG,
    supervisor?: GameViewCard
  ): void {
    const lowCost = pool.filter((c) => c.shiftCost <= 2);
    const midCost = pool.filter((c) => c.shiftCost >= 3 && c.shiftCost <= 4);
    const highCost = pool.filter((c) => c.shiftCost >= 5);

    let remaining = targetCount - currentCount;

    // Helper to draw up to count from pool
    const drawFromPool = (bucket: GameViewCard[], needed: number) => {
      let added = 0;
      const shuffled = prng.shuffle(bucket);
      for (const card of shuffled) {
        if (added >= needed || remaining <= 0) break;
        const id = card.templateId || card.id;
        const currentQty = selected.get(id) || 0;
        const cap = this.getRemainingSourceCapacity(card, pool, selected, supervisor);
        if (cap <= 0) continue;

        const maxCan = Math.min(cap, needed - added, remaining);
        const qty = maxCan > 1 && prng.next() > 0.35 ? 2 : 1;
        selected.set(id, currentQty + qty);
        added += qty;
        remaining -= qty;
      }
    };

    // Target ~8 low, ~14 mid, ~7 high
    drawFromPool(lowCost, 8);
    drawFromPool(midCost, 14);
    drawFromPool(highCost, 7);

    // Fill any remainder
    if (remaining > 0) {
      this.fillFirstYear(pool, selected, targetCount - remaining, targetCount, prng, supervisor);
    }
  }

  /**
   * Level 4: COORDINATOR
   * Defensive awareness: prioritizes Front Desk Guards, protective equipment, and department affinity.
   */
  private fillCoordinator(
    pool: GameViewCard[],
    supervisor: GameViewCard,
    selected: Map<string, number>,
    currentCount: number,
    targetCount: number,
    prng: SeededPRNG
  ): void {
    let remaining = targetCount - currentCount;

    // 1. Mandatory Front Desk Guards: 2 copies of every available guard
    const guards = pool.filter(
      (c) =>
        c.cardType === 'CHARACTER' &&
        (c.isGuard ||
          c.keywords.some((k) => k.toLowerCase().includes('guard')) ||
          c.name.toLowerCase().includes('guard') ||
          c.name.toLowerCase().includes('warden'))
    );

    for (const guard of guards) {
      if (remaining <= 0) break;
      const id = guard.templateId || guard.id;
      const currentQty = selected.get(id) || 0;
      const cap = this.getRemainingSourceCapacity(guard, pool, selected, supervisor);
      const toAdd = Math.min(cap, remaining);
      if (toAdd > 0) {
        selected.set(id, currentQty + toAdd);
        remaining -= toAdd;
      }
    }

    // 2. Defensive equipment and stamina buffers (capped to preserve a strong Character core)
    const defensiveGear = pool.filter(
      (c) =>
        c.cardType === 'EQUIPMENT' ||
        (c.keywords && c.keywords.some((k) => k.toLowerCase().includes('buffer')))
    );

    let gearAdded = 0;
    const maxDefensiveGearSlots = 5;
    for (const gear of prng.shuffle(defensiveGear)) {
      if (remaining <= 16 || gearAdded >= maxDefensiveGearSlots) break;
      const id = gear.templateId || gear.id;
      const currentQty = selected.get(id) || 0;
      const cap = this.getRemainingSourceCapacity(gear, pool, selected, supervisor);
      if (cap <= 0) continue;
      const toAdd = Math.min(cap, remaining - 16, maxDefensiveGearSlots - gearAdded, 2);
      if (toAdd <= 0) break;
      selected.set(id, currentQty + toAdd);
      remaining -= toAdd;
      gearAdded += toAdd;
    }

    // 3. Department matching cards & Characters prioritized (+50% weight)
    const weightedPool = prng.shuffle(pool).sort((a, b) => {
      const aScore = (a.department === supervisor.department ? 2 : 0) + (a.cardType === 'CHARACTER' ? 1 : 0);
      const bScore = (b.department === supervisor.department ? 2 : 0) + (b.cardType === 'CHARACTER' ? 1 : 0);
      return bScore - aScore;
    });

    for (const card of weightedPool) {
      if (remaining <= 0) break;
      const id = card.templateId || card.id;
      const currentQty = selected.get(id) || 0;
      const cap = this.getRemainingSourceCapacity(card, pool, selected, supervisor);
      if (cap <= 0) continue;
      const toAdd = Math.min(cap, remaining);
      selected.set(id, currentQty + toAdd);
      remaining -= toAdd;
    }
  }

  /**
   * Level 5: DEPARTMENT_HEAD
   * Tempo & efficiency: High department loyalty (60%+), high efficiency/cost ratio, cheap removal.
   */
  private fillDepartmentHead(
    pool: GameViewCard[],
    supervisor: GameViewCard,
    selected: Map<string, number>,
    currentCount: number,
    targetCount: number,
    prng: SeededPRNG
  ): void {
    let remaining = targetCount - currentCount;

    // Score cards by value: department match + efficiency ratio + tempo removal
    const scoredPool = pool.map((c) => {
      let score = 0;
      if (c.department === supervisor.department) score += 10; // Strong department affinity
      if (c.cardType === 'CHARACTER') {
        const cost = Math.max(1, c.shiftCost);
        const ratio = (c.efficiency + c.stamina) / cost;
        score += 2 + ratio * 2;
      } else if (c.cardType === 'INCIDENT') {
        score += 4; // Removal/trick value
      } else if (c.cardType === 'POLICY') {
        score += 3;
      }
      return { card: c, sortKey: score + prng.next() * 2 };
    });

    // Sort by precomputed score + deterministic PRNG jitter (strictly transitive)
    scoredPool.sort((a, b) => b.sortKey - a.sortKey);

    for (const { card } of scoredPool) {
      if (remaining <= 0) break;
      const id = card.templateId || card.id;
      const currentQty = selected.get(id) || 0;
      const cap = this.getRemainingSourceCapacity(card, pool, selected, supervisor);
      if (cap <= 0) continue;

      const toAdd = Math.min(cap, remaining);
      selected.set(id, currentQty + toAdd);
      remaining -= toAdd;
    }
  }

  /**
   * Level 6: THESIS_DEFENCE
   * Strategic Master: Maximizes 2-of copies for high-impact cards (maximizing draw probability),
   * strictly balances curve, and prioritizes triggered abilities.
   */
  private fillThesisDefence(
    pool: GameViewCard[],
    supervisor: GameViewCard,
    selected: Map<string, number>,
    currentCount: number,
    targetCount: number,
    prng: SeededPRNG
  ): void {
    let remaining = targetCount - currentCount;

    // Strategic evaluation
    const evaluatedPool = pool.map((c) => {
      let value = 0;
      // High department synergy
      if (c.department === supervisor.department) value += 6;

      // Card abilities and keywords
      if (c.abilityDesc || (c as any).abilities?.length > 0) value += 4;
      if (c.keywords.length > 0) value += c.keywords.length * 1.5;

      // Stats value
      if (c.cardType === 'CHARACTER') {
        value += 2 + c.efficiency * 1.2 + c.stamina * 0.8;
      }

      // Curve smoothing score
      if (c.shiftCost >= 2 && c.shiftCost <= 4) value += 3;

      return { card: c, sortKey: value + prng.next() * 1.5 };
    });

    // Sort descending with precomputed deterministic minor jitter (strictly transitive)
    evaluatedPool.sort((a, b) => b.sortKey - a.sortKey);

    // Greedily take 2 copies of top evaluated cards to maximize consistency
    for (const { card } of evaluatedPool) {
      if (remaining <= 0) break;
      const id = card.templateId || card.id;
      const currentQty = selected.get(id) || 0;
      const cap = this.getRemainingSourceCapacity(card, pool, selected, supervisor);
      if (cap <= 0) continue;

      const toAdd = Math.min(cap, remaining);
      selected.set(id, currentQty + toAdd);
      remaining -= toAdd;
    }
  }

  /**
   * Guarantees that the final list contains EXACTLY 29 cards with legal copy limits.
   */
  private ensureExact29Cards(
    pool: GameViewCard[],
    selected: Map<string, number>,
    targetCount: number,
    prng: SeededPRNG,
    supervisor?: GameViewCard
  ): SavedDeckCardEntry[] {
    let currentTotal = 0;
    for (const qty of selected.values()) {
      currentTotal += qty;
    }

    // If over target, trim lowest priority cards
    if (currentTotal > targetCount) {
      const keys = [...selected.keys()];
      for (let i = keys.length - 1; i >= 0 && currentTotal > targetCount; i--) {
        const key = keys[i];
        const qty = selected.get(key) || 0;
        if (qty > 1 && currentTotal > targetCount) {
          selected.set(key, qty - 1);
          currentTotal--;
        } else if (qty === 1 && currentTotal > targetCount) {
          selected.delete(key);
          currentTotal--;
        }
      }
    }

    // If under target, fill with available cards from pool
    if (currentTotal < targetCount) {
      const shuffled = prng.shuffle(pool);
      for (const card of shuffled) {
        if (currentTotal >= targetCount) break;
        const id = card.templateId || card.id;
        const currentQty = selected.get(id) || 0;
        const cap = this.getRemainingSourceCapacity(card, pool, selected, supervisor);
        if (cap > 0) {
          const needed = targetCount - currentTotal;
          const toAdd = Math.min(cap, needed);
          selected.set(id, currentQty + toAdd);
          currentTotal += toAdd;
        }
      }
    }

    const result: SavedDeckCardEntry[] = [];
    for (const [cardId, quantity] of selected.entries()) {
      if (quantity > 0) {
        result.push({ cardId, quantity });
      }
    }

    return result;
  }
}

// Global default singleton instance
export const aiDeckBuilder = new AIDeckConstructionService();

/**
 * Generates an ephemeral, well-balanced, tournament-legal 30-card player deck
 * from the provided eligible card catalog without mutating saved decks.
 * Falls back cleanly to the Official Starter Deck if catalog validation fails.
 */
export function buildRandomLegalPlayerDeck(
  catalog: GameViewCard[],
  prngSeed?: number
): SavedDeck {
  const report = aiDeckBuilder.constructDeck(catalog, {
    difficulty: 'TECHNOLOGIST',
    prngSeed,
  });

  if (report.success && report.deck) {
    const candidate: SavedDeck = {
      ...report.deck,
      id: `random-legal-deck-${report.diagnostics.seed}`,
      name: 'Random Legal Deck',
    };
    const validation = savedDeckService.resolveDeck(candidate, catalog);
    if (validation.isComplete && validation.totalCards === 30) {
      return candidate;
    }
  }

  return createDefaultStarterDeck();
}
