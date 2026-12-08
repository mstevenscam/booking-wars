/**
 * BOOKING WARS — Permanent Native Lil Blizz Secret Card Definitions
 *
 * Permanent built-in native cards (NOT imported archive records).
 * Hidden from normal Collection, Deck Builder, and Story reward pools until discovered.
 * Once discovered, they register as normal playable cards with exact canonical abilities.
 */

import { PlayableCardDefinition } from './archive/types';

export const SECRET_CARD_ID = {
  SECONDHAND_SPAGHETTI: 'bw-secret-lil-blizz-secondhand-spaghetti',
  PISSED_OFF: 'bw-secret-lil-blizz-pissed-off',
  SUMMER: 'bw-secret-lil-blizz-summer',
} as const;

export type SecretCardId = (typeof SECRET_CARD_ID)[keyof typeof SECRET_CARD_ID];

export const SECRET_CARD_IDS: ReadonlySet<string> = new Set<string>(Object.values(SECRET_CARD_ID));

export const SECRET_CARD_ARTWORK_PATHS: Record<SecretCardId, string> = {
  [SECRET_CARD_ID.SECONDHAND_SPAGHETTI]: '/assets/cards/secret/lil-blizz-secondhand-spaghetti.jpg',
  [SECRET_CARD_ID.PISSED_OFF]: '/assets/cards/secret/lil-blizz-pissed-off.jpg',
  [SECRET_CARD_ID.SUMMER]: '/assets/cards/secret/lil-blizz-summer.jpg',
};

export const SECRET_CARD_AUDIO_PATHS: Record<SecretCardId, string> = {
  [SECRET_CARD_ID.SECONDHAND_SPAGHETTI]: '/assets/audio/secret/lil-blizz-secondhand-spaghetti.m4a',
  [SECRET_CARD_ID.PISSED_OFF]: '/assets/audio/secret/lil-blizz-pissed-off.m4a',
  [SECRET_CARD_ID.SUMMER]: '/assets/audio/secret/lil-blizz-summer.m4a',
};

const CREATED_TS = '2026-12-08T00:00:00.000Z';

function makeSecretCard(params: {
  playableCardId: SecretCardId;
  displayName: string;
  shiftCost: number;
  attack: number;
  health: number;
  abilityId: string;
  abilityName: string;
  abilityDesc: string;
}): PlayableCardDefinition {
  return {
    playableCardId: params.playableCardId,
    archiveId: '',
    displayName: params.displayName,
    variationName: 'Secret Native',
    cardType: 'CHARACTER',
    rarity: 'RARE',
    department: 'CHAOS',
    shiftCost: params.shiftCost,
    attack: params.attack,
    health: params.health,
    maxHealth: params.health,
    efficiency: params.attack,
    stamina: params.health,
    maxStamina: params.health,
    keywords: [],
    abilityId: params.abilityId,
    abilityName: params.abilityName,
    abilityDesc: params.abilityDesc,
    flavor: '',
    isActive: true,
    isUnique: false,
    isWorkStudy: true,
    subtype: 'WORK_STUDY',
    source: 'OFFICIAL',
    createdAt: CREATED_TS,
    updatedAt: CREATED_TS,
  } as PlayableCardDefinition;
}

export const SECRET_CARDS: readonly PlayableCardDefinition[] = [
  makeSecretCard({
    playableCardId: SECRET_CARD_ID.SECONDHAND_SPAGHETTI,
    displayName: 'Secondhand Speghetti',
    shiftCost: 4,
    attack: 4,
    health: 5,
    abilityId: 'ABILITY_STAND_IN_CREW',
    abilityName: 'Stand-In Crew',
    abilityDesc: 'When this character clocks out, summon a 1/1 Temp Intern (Work Study) token.',
  }),
  makeSecretCard({
    playableCardId: SECRET_CARD_ID.PISSED_OFF,
    displayName: 'Pissed Off',
    shiftCost: 5,
    attack: 5,
    health: 5,
    abilityId: 'ABILITY_HEAVY_FLIGHT_CASE',
    abilityName: 'Rapid Return',
    abilityDesc: 'Whenever this character takes damage, deal 1 damage to the attacker.',
  }),
  makeSecretCard({
    playableCardId: SECRET_CARD_ID.SUMMER,
    displayName: 'Summer',
    shiftCost: 5,
    attack: 3,
    health: 6,
    abilityId: 'ABILITY_BENCH_TEST',
    abilityName: 'Troubleshooting',
    abilityDesc: 'Give a random friendly character +1/+1 at the start of your shift.',
  }),
];

export function isSecretCardId(id: string | null | undefined): id is SecretCardId {
  return typeof id === 'string' && SECRET_CARD_IDS.has(id);
}

export function getSecretCardPlayableDefinition(id: string): PlayableCardDefinition | null {
  if (!isSecretCardId(id)) return null;
  const found = SECRET_CARDS.find((card) => card.playableCardId === id);
  return found ? JSON.parse(JSON.stringify(found)) : null;
}

export function getSecretCardArtworkPath(id: string): string | null {
  if (!isSecretCardId(id)) return null;
  return SECRET_CARD_ARTWORK_PATHS[id] ?? null;
}

export function getSecretCardAudioPath(id: string): string | null {
  if (!isSecretCardId(id)) return null;
  return SECRET_CARD_AUDIO_PATHS[id] ?? null;
}
