/**
 * BOOKING WARS — Shared Built-In Multiplayer Card Catalog & Deck Validator
 *
 * Pure TypeScript module (zero IndexedDB, localStorage, or DOM dependencies)
 * safe for both Cloudflare Workers and the browser client.
 */

import type { CardDefinition, CardType } from '../../src/engine/state.js';
import { CANONICAL_ABILITY_CATALOG, type AbilityDefinition } from '../../src/engine/abilities.js';
import { validateImportedCard } from '../../src/engine/card_importer.js';
import type { PlayableCardDefinition } from '../../src/ui/archive/types.js';
import {
  getCardCopyIdentity,
  isSupervisorCard,
  isWorkStudyClassification,
  normalizeCardRarity,
  violatesOptionASourceRule,
} from '../../src/ui/archive/cardAccessors.js';
import { formatPlayableCardDisplayName } from '../../src/ui/archive/cardDisplayName.js';
import { PERMANENT_IMPORTED_CARDS } from '../../src/ui/data/permanentImportedPackData.js';
import { OFFICIAL_SET_1_CARDS } from '../../src/ui/officialSet1.js';
import { SECRET_CARDS } from '../../src/ui/secretCards.js';
import type { MultiplayerDeckSubmission } from './protocol.js';

export interface MultiplayerDeckValidationResult {
  valid: boolean;
  errors: string[];
  cardDefinitions: CardDefinition[];
  supervisorCardId?: string;
  supervisorName?: string;
}

const SHARED_PLAYABLE_MAP = new Map<string, PlayableCardDefinition>();

for (const card of [...OFFICIAL_SET_1_CARDS, ...PERMANENT_IMPORTED_CARDS, ...SECRET_CARDS]) {
  if (card && card.isActive !== false && card.playableCardId) {
    SHARED_PLAYABLE_MAP.set(card.playableCardId, card);
  }
}

const LIVE_PLAYABLE_MAP = new Map<string, PlayableCardDefinition>();
const LIVE_ENGINE_DEF_MAP = new Map<string, CardDefinition>();
const LIVE_WORK_STUDY_POOL: string[] = [];

export function isBuiltInMultiplayerCardId(cardId: string): boolean {
  if (!cardId || typeof cardId !== 'string') return false;
  return SHARED_PLAYABLE_MAP.has(cardId.trim());
}

export function getSharedMultiplayerPlayableCard(cardId: string): PlayableCardDefinition | null {
  if (!cardId || typeof cardId !== 'string') return null;
  const key = cardId.trim();
  return SHARED_PLAYABLE_MAP.get(key) ?? LIVE_PLAYABLE_MAP.get(key) ?? null;
}

export function isSharedMultiplayerCardId(cardId: string): boolean {
  return getSharedMultiplayerPlayableCard(cardId) !== null;
}

export function convertSharedPlayableToEngineDef(playable: PlayableCardDefinition): CardDefinition {
  const keywords = Array.isArray(playable.keywords) ? playable.keywords.map((k) => String(k).trim()) : [];
  const isFrontDeskGuard = keywords.some((k) => k.toLowerCase().includes('guard'));
  const isRush = keywords.some((k) => k.toLowerCase().includes('rush'));
  const isFirstResponder = keywords.some((k) => k.toLowerCase().includes('first responder'));
  const isInfiltration = keywords.some((k) => k.toLowerCase().includes('infiltration'));

  let matchedAbility: AbilityDefinition | undefined;
  if (playable.abilityId && CANONICAL_ABILITY_CATALOG[playable.abilityId]) {
    matchedAbility = {
      ...CANONICAL_ABILITY_CATALOG[playable.abilityId],
      ...(playable.abilityDesc && playable.abilityDesc.trim()
        ? { customDescription: playable.abilityDesc.trim() }
        : {}),
    };
  } else if (playable.abilityName && playable.abilityName.trim()) {
    const normName = playable.abilityName.trim().toLowerCase();
    const byName = Object.values(CANONICAL_ABILITY_CATALOG).find(
      (a) => a.name.trim().toLowerCase() === normName
    );
    if (byName) {
      matchedAbility = {
        ...byName,
        ...(playable.abilityDesc && playable.abilityDesc.trim()
          ? { customDescription: playable.abilityDesc.trim() }
          : {}),
      };
    }
  }

  const cardAttack =
    playable.attack !== undefined && playable.attack !== null && !Number.isNaN(Number(playable.attack))
      ? Number(playable.attack)
      : Number(playable.efficiency) || 0;
  const cardHealth =
    playable.health !== undefined && playable.health !== null && !Number.isNaN(Number(playable.health))
      ? Number(playable.health)
      : Number(playable.stamina) || 0;
  const cardMaxHealth =
    playable.maxHealth !== undefined && playable.maxHealth !== null && !Number.isNaN(Number(playable.maxHealth))
      ? Number(playable.maxHealth)
      : Number(playable.maxStamina) || cardHealth;

  const normalizedRarity = normalizeCardRarity(playable.rarity) || 'UNASSIGNED';
  const rawIsWs = (playable as PlayableCardDefinition & { isWorkStudy?: boolean }).isWorkStudy;
  const rawSubtypeField = (playable as PlayableCardDefinition & { subtype?: string }).subtype;
  const rawSubtype = typeof rawSubtypeField === 'string' ? rawSubtypeField.trim() : undefined;
  const rawIsSupervisor = (playable as PlayableCardDefinition & { isSupervisor?: boolean }).isSupervisor;
  const isWsExplicit = rawIsWs !== undefined ? Boolean(rawIsWs) : undefined;
  const isSupervisor =
    isSupervisorCard({
      rarity: normalizedRarity,
      subtype: rawSubtype,
      isSupervisor: rawIsSupervisor,
    }) ||
    (playable.source !== 'OFFICIAL' &&
      rawIsSupervisor === undefined &&
      !rawSubtype &&
      String(playable.rarity || '').trim().toUpperCase() === 'SUPERVISOR');

  const enginePayload = {
    cardId: playable.playableCardId,
    name: playable.displayName,
    cardType: playable.cardType,
    rarity: normalizedRarity,
    subtype: isSupervisor && !rawSubtype ? 'SUPERVISOR' : rawSubtype,
    isWorkStudy: rawIsWs,
    isSupervisor,
    isUnique: playable.isUnique === true,
    shiftCost: playable.shiftCost,
    power: playable.cardType === 'CHARACTER' ? cardAttack : 0,
    stamina: playable.cardType === 'CHARACTER' ? cardHealth : 1,
    isFrontDeskGuard,
    isRush,
    isFirstResponder,
    isInfiltration,
    abilities: matchedAbility ? [matchedAbility] : [],
    equipmentBonus:
      playable.cardType === 'EQUIPMENT'
        ? {
            attack: cardAttack,
            health: cardHealth,
            maxHealth: cardMaxHealth,
            efficiency: cardAttack,
            maxStamina: cardMaxHealth,
            grantedKeywords: keywords,
          }
        : undefined,
  };

  const validation = validateImportedCard(enginePayload);
  if (!validation.valid) {
    throw new Error(`Card '${playable.playableCardId}' failed validation: ${validation.errors.join('; ')}`);
  }

  const isFaculty =
    !isSupervisor && (rawSubtype?.toUpperCase() === 'FACULTY' || keywords.includes('Tenured Immunity'));
  const isExplicitWorkStudy = isWsExplicit === true || rawSubtype === 'WORK_STUDY';
  const isDefaultImportedWorkStudy =
    playable.cardType === 'CHARACTER' &&
    !isSupervisor &&
    !isFaculty &&
    isWsExplicit !== false &&
    (!rawSubtype || rawSubtype === 'WORK_STUDY');
  const isWorkStudy =
    playable.cardType === 'CHARACTER' && !isSupervisor && !isFaculty && (isExplicitWorkStudy || isDefaultImportedWorkStudy);
  const subtype =
    playable.cardType === 'CHARACTER'
      ? isSupervisor
        ? 'SUPERVISOR'
        : isFaculty
          ? 'FACULTY'
          : isWorkStudy
            ? 'WORK_STUDY'
            : rawSubtype || undefined
      : undefined;

  const def: CardDefinition = {
    id: playable.playableCardId,
    name: formatPlayableCardDisplayName(playable.playableCardId, playable.displayName),
    cardType: playable.cardType as CardType,
    rarity: normalizedRarity,
    isWorkStudy: isWorkStudy ? true : isSupervisor || isFaculty ? false : undefined,
    ...(isSupervisor ? { isSupervisor: true } : {}),
    ...(playable.isUnique === true ? { isUnique: true } : {}),
    subtype,
    baseCost: playable.shiftCost,
    attack: playable.cardType === 'CHARACTER' ? cardAttack : 0,
    health: playable.cardType === 'CHARACTER' ? cardHealth : 0,
    maxHealth: playable.cardType === 'CHARACTER' ? cardMaxHealth : 0,
    efficiency: playable.cardType === 'CHARACTER' ? cardAttack : 0,
    stamina: playable.cardType === 'CHARACTER' ? cardHealth : 0,
    maxStamina: playable.cardType === 'CHARACTER' ? cardMaxHealth : 0,
    isFrontDeskGuard,
    isRush,
    isFirstResponder,
    isInfiltration,
    hasOnDeployAbility: matchedAbility
      ? matchedAbility.trigger === 'ON_DEPLOY' || matchedAbility.trigger === 'ON_PLAY'
      : false,
    abilities: matchedAbility ? [matchedAbility] : [],
    equipmentBonus: enginePayload.equipmentBonus,
  };
  if (playable.department) {
    (def as unknown as { department?: string }).department = playable.department;
  }
  return JSON.parse(JSON.stringify(def)) as CardDefinition;
}

const SHARED_ENGINE_DEF_MAP = new Map<string, CardDefinition>();
const SHARED_WORK_STUDY_POOL: string[] = [];

for (const [cardId, playable] of SHARED_PLAYABLE_MAP.entries()) {
  try {
    const def = convertSharedPlayableToEngineDef(playable);
    SHARED_ENGINE_DEF_MAP.set(cardId, def);
    if (
      def.cardType === 'CHARACTER' &&
      !def.isSupervisor &&
      def.subtype !== 'FACULTY' &&
      (def.isWorkStudy === true || def.subtype === 'WORK_STUDY')
    ) {
      SHARED_WORK_STUDY_POOL.push(cardId);
    }
  } catch {
    // Skip any non-playable static entry gracefully
  }
}

export function clearLiveMultiplayerCards(): void {
  LIVE_PLAYABLE_MAP.clear();
  LIVE_ENGINE_DEF_MAP.clear();
  LIVE_WORK_STUDY_POOL.length = 0;
}

export function setLiveMultiplayerCards(cards: ReadonlyArray<PlayableCardDefinition>): void {
  clearLiveMultiplayerCards();
  for (const card of cards) {
    if (!card || card.isActive === false || typeof card.playableCardId !== 'string') continue;
    const id = card.playableCardId.trim();
    if (!id || SHARED_PLAYABLE_MAP.has(id)) continue;
    if (!card.displayName?.trim() || !card.cardType || !card.department) continue;
    try {
      const def = convertSharedPlayableToEngineDef({ ...card, playableCardId: id });
      LIVE_PLAYABLE_MAP.set(id, { ...card, playableCardId: id });
      LIVE_ENGINE_DEF_MAP.set(id, def);
      if (
        def.cardType === 'CHARACTER' &&
        !def.isSupervisor &&
        def.subtype !== 'FACULTY' &&
        (def.isWorkStudy === true || def.subtype === 'WORK_STUDY')
      ) {
        LIVE_WORK_STUDY_POOL.push(id);
      }
    } catch {
      // Skip invalid live card definition safely
    }
  }
}

export function getSharedWorkStudyCardIds(): string[] {
  return [...SHARED_WORK_STUDY_POOL, ...LIVE_WORK_STUDY_POOL];
}

/**
 * Validates a multiplayer deck submission strictly against the shared built-in card catalog
 * and official 30-card tournament rules.
 */
export function validateMultiplayerDeck(
  submission: MultiplayerDeckSubmission | null | undefined
): MultiplayerDeckValidationResult {
  const errors: string[] = [];
  if (!submission || !Array.isArray(submission.cards)) {
    return {
      valid: false,
      errors: ['Deck payload is missing or malformed.'],
      cardDefinitions: [],
    };
  }

  let totalCards = 0;
  let supervisorCount = 0;
  let supervisorCardId: string | undefined;
  let supervisorName: string | undefined;
  let supervisorPlayable: PlayableCardDefinition | undefined;

  const cardCounts: Record<string, number> = {};
  const sourceCounts: Record<string, number> = {};
  const seenPlayables: PlayableCardDefinition[] = [];
  const cardDefinitions: CardDefinition[] = [];

  for (const entry of submission.cards) {
    if (!entry || typeof entry.cardId !== 'string' || !entry.cardId.trim()) {
      errors.push('Deck contains an empty or invalid card entry.');
      continue;
    }
    const cardId = entry.cardId.trim();
    const rawQty = Number(entry.quantity);
    if (!Number.isFinite(rawQty) || Math.floor(rawQty) !== rawQty || rawQty < 0 || rawQty > 30) {
      errors.push(`Card '${cardId}' has an invalid quantity.`);
      continue;
    }
    if (rawQty === 0) continue;

    const playable = SHARED_PLAYABLE_MAP.get(cardId) ?? LIVE_PLAYABLE_MAP.get(cardId);
    const engineDef = SHARED_ENGINE_DEF_MAP.get(cardId) ?? LIVE_ENGINE_DEF_MAP.get(cardId);
    if (!playable || !engineDef) {
      errors.push(
        `Card '${cardId}' is not part of the shared online catalog (custom local archive cards cannot be used online).`
      );
      continue;
    }

    totalCards += rawQty;
    cardCounts[cardId] = (cardCounts[cardId] || 0) + rawQty;
    if (cardCounts[cardId] > 2) {
      errors.push(`Card '${engineDef.name}' exceeds the 2-copy limit.`);
    }

    const sourceId = getCardCopyIdentity(playable);
    if (sourceId) {
      sourceCounts[sourceId] = (sourceCounts[sourceId] || 0) + rawQty;
      if (sourceCounts[sourceId] > 2) {
        errors.push(`Card '${engineDef.name}' exceeds the 2-copy limit across shared artwork variations.`);
      }
    }

    seenPlayables.push(playable);

    const playableMeta = playable as PlayableCardDefinition & { subtype?: string; isSupervisor?: boolean };
    const isSup = isSupervisorCard({
      rarity: playable.rarity,
      subtype: playableMeta.subtype,
      isSupervisor: playableMeta.isSupervisor,
    });
    if (isSup) {
      supervisorCount += rawQty;
      supervisorCardId = cardId;
      supervisorName = engineDef.name;
      supervisorPlayable = playable;
    }

    for (let i = 0; i < rawQty; i++) {
      cardDefinitions.push(JSON.parse(JSON.stringify(engineDef)) as CardDefinition);
    }
  }

  if (supervisorPlayable) {
    for (const p of seenPlayables) {
      if (isWorkStudyClassification(p) && violatesOptionASourceRule(supervisorPlayable, p)) {
        errors.push(
          `Supervisor '${supervisorName}' cannot share physical artwork source with Work Study '${p.displayName}'.`
        );
      }
    }
  }

  if (totalCards !== 30) {
    errors.push(`Tournament rosters must contain exactly 30 cards (found ${totalCards}).`);
  }
  if (supervisorCount !== 1) {
    errors.push(`Tournament rosters must contain exactly 1 Supervisor card (found ${supervisorCount}).`);
  }

  return {
    valid: errors.length === 0,
    errors,
    cardDefinitions: errors.length === 0 ? cardDefinitions : [],
    supervisorCardId,
    supervisorName,
  };
}
