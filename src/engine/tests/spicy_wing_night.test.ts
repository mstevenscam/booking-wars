/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Regression Suite — "Spicy Wing Night" (ABILITY_SPICY_WING_NIGHT / ALL_WORK_STUDY)
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';

import {
  CANONICAL_ABILITY_CATALOG,
  CREATION_OFFICIAL_ABILITIES_CATALOG,
  OFFICIAL_ABILITIES_CATALOG,
  getOfficialAbilityName,
  getLegalAbilityTargets,
  isTargetLegal,
  isWorkStudyCard,
  type AbilityDefinition,
} from '../abilities.js';
import {
  type CardDefinition,
  type GameState,
  createInitialGameState,
  instantiateCard,
} from '../state.js';
import { executeAction } from '../actions.js';
import { validateImportedCard } from '../card_importer.js';
import { scoreIncidentBenefit } from '../../ui/archive/aiOpponent.js';
import { convertSharedPlayableToEngineDef } from '../../../worker/src/catalog.js';
import type { PlayableCardDefinition } from '../../ui/archive/types.js';

function makeFillerDeck(prefix: string, count = 30): CardDefinition[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix}_unit_${i}`,
    name: `${prefix} Unit ${i}`,
    cardType: 'CHARACTER',
    baseCost: 2,
    influence: 1,
    efficiency: 2,
    stamina: 3,
  }));
}

function makeBattleState(): GameState {
  const state = createInitialGameState({
    matchId: 'spicy_wing_night_match',
    p1Deck: makeFillerDeck('p1'),
    p2Deck: makeFillerDeck('p2'),
    prngSeed: 99,
  });
  state.status = 'ACTIVE';
  state.activePlayerId = 'p1';
  state.currentPhase = 'OPERATIONAL_ACTION';
  state.players.p1.currentShift = 10;
  state.players.p1.baseShiftCapacity = 10;
  state.players.p2.currentShift = 10;
  state.players.p2.baseShiftCapacity = 10;
  return state;
}

function makeUnitDef(
  id: string,
  stamina: number,
  opts: {
    isWorkStudy?: boolean;
    subtype?: string;
    abilities?: AbilityDefinition[];
  } = {}
): CardDefinition {
  return {
    id,
    name: id,
    cardType: 'CHARACTER',
    baseCost: 2,
    influence: 1,
    efficiency: 2,
    stamina,
    isWorkStudy: opts.isWorkStudy,
    subtype: opts.subtype,
    abilities: opts.abilities,
  };
}

function placeOnBoard(
  state: GameState,
  ownerId: 'p1' | 'p2',
  def: CardDefinition,
  slotIdx?: number
) {
  const card = instantiateCard(def, ownerId, 'BATTLEFIELD');
  const player = state.players[ownerId];
  const idx = slotIdx ?? player.battlefield.length;
  player.battlefield.push({
    slotId: `slot_${idx}`,
    card,
    enteredTurn: 1,
    hasAttackedThisTurn: false,
    canAttack: true,
  });
  return card;
}

function makeSpicyWingIncidentDef(cost = 2): CardDefinition {
  return {
    id: 'inc_spicy_wing_night',
    name: 'Spicy Wing Night',
    cardType: 'INCIDENT',
    baseCost: cost,
    influence: 1,
    efficiency: 0,
    stamina: 0,
    abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_SPICY_WING_NIGHT],
  };
}

describe('Spicy Wing Night (ABILITY_SPICY_WING_NIGHT / ALL_WORK_STUDY)', () => {
  test('1. Catalog registration preserves 25 official base abilities and adds Spicy Wing Night to creation presets', () => {
    assert.strictEqual(OFFICIAL_ABILITIES_CATALOG.length, 25);

    const ability = CANONICAL_ABILITY_CATALOG.ABILITY_SPICY_WING_NIGHT;
    assert.ok(ability, 'ABILITY_SPICY_WING_NIGHT must exist in CANONICAL_ABILITY_CATALOG');
    assert.strictEqual(ability.name, 'Spicy Wing Night');
    assert.strictEqual(ability.trigger, 'ON_PLAY');
    assert.strictEqual(ability.targetFilter, 'ALL_WORK_STUDY');
    assert.strictEqual(ability.effectType, 'DAMAGE');
    assert.strictEqual(ability.primaryValue, 2);
    assert.strictEqual(
      ability.customDescription,
      'Deal 2 damage to all Work Study characters on the battlefield.'
    );
    assert.strictEqual(getOfficialAbilityName('ABILITY_SPICY_WING_NIGHT'), 'Spicy Wing Night');

    const preset = CREATION_OFFICIAL_ABILITIES_CATALOG.find(
      (a) => a.id === 'ABILITY_SPICY_WING_NIGHT'
    );
    assert.ok(preset, 'ABILITY_SPICY_WING_NIGHT must exist in CREATION_OFFICIAL_ABILITIES_CATALOG');
    assert.strictEqual(preset.category, 'OFFENSIVE');
    assert.strictEqual(preset.trigger, 'ON_PLAY');
    assert.strictEqual(preset.effectType, 'DAMAGE');
  });

  test('2. Casting Spicy Wing Night deals 2 damage to all Work Study units on BOTH sides while sparing non-Work-Study & Supervisors', () => {
    const state = makeBattleState();
    const ability = CANONICAL_ABILITY_CATALOG.ABILITY_SPICY_WING_NIGHT;

    assert.strictEqual(isTargetLegal(state, 'p1', 'ALL_WORK_STUDY', { type: 'ALL_WORK_STUDY' }), true);
    assert.strictEqual(isTargetLegal(state, 'p1', 'ALL_WORK_STUDY', { type: 'ALL_CHARACTERS' }), false);
    assert.deepEqual(
      getLegalAbilityTargets(state, 'p1', 'inc_spicy_wing_night', ability),
      [{ type: 'ALL_WORK_STUDY' }]
    );

    const p1WsFlag = placeOnBoard(state, 'p1', makeUnitDef('p1_ws_flag', 5, { isWorkStudy: true }));
    const p1Faculty = placeOnBoard(
      state,
      'p1',
      makeUnitDef('p1_faculty', 5, { isWorkStudy: false, subtype: 'FACULTY' })
    );
    const p2WsSub = placeOnBoard(
      state,
      'p2',
      makeUnitDef('p2_ws_sub', 4, { subtype: 'WORK_STUDY' })
    );
    const p2Unclassified = placeOnBoard(state, 'p2', makeUnitDef('p2_plain', 4));

    const incCard = instantiateCard(makeSpicyWingIncidentDef(2), 'p1', 'HAND');
    state.players.p1.hand.push(incCard);

    const res = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: incCard.instanceId,
    });

    assert.strictEqual(res.success, true, res.error || 'Expected PLAY_CARD to succeed');
    assert.strictEqual(p1WsFlag.health, 3);
    assert.strictEqual(p1WsFlag.stamina, 3);
    assert.strictEqual(p2WsSub.health, 2);
    assert.strictEqual(p2WsSub.stamina, 2);

    // Non-Work Study characters and Supervisors must be untouched
    assert.strictEqual(p1Faculty.health, 5);
    assert.strictEqual(p2Unclassified.health, 4);
    assert.strictEqual(state.players.p1.playerHealth, 30);
    assert.strictEqual(state.players.p2.playerHealth, 30);
    assert.ok(state.players.p1.breakroom.some((c) => c.instanceId === incCard.instanceId));
    assert.strictEqual(ability.primaryValue, 2);
  });

  test('3. Destroys <=2 HP Work Study units (firing ON_CLOCK_OUT), triggers ON_DAMAGE_TAKEN, and consumes Divine Lanyard shield', () => {
    const state = makeBattleState();

    const p2LethalWs = placeOnBoard(
      state,
      'p2',
      makeUnitDef('p2_intern_lethal', 2, {
        isWorkStudy: true,
        abilities: [
          {
            abilityId: 'TEST_WS_CLOCK_OUT_PING',
            name: 'Clock Out Ping',
            trigger: 'ON_CLOCK_OUT',
            targetFilter: 'ENEMY_SUPERVISOR',
            effectType: 'DAMAGE',
            primaryValue: 1,
            customDescription: 'Deal 1 damage to enemy Supervisor.',
          },
        ],
      })
    );

    const p2SurvivingWs = placeOnBoard(
      state,
      'p2',
      makeUnitDef('p2_intern_tough', 4, {
        isWorkStudy: true,
        abilities: [
          {
            abilityId: 'TEST_WS_DMG_DRAW',
            name: 'Wounded Draw',
            trigger: 'ON_DAMAGE_TAKEN',
            targetFilter: 'SELF',
            effectType: 'DRAW_CARDS',
            primaryValue: 1,
            customDescription: 'Draw 1 card.',
          },
        ],
      })
    );
    const p2InitialHand = state.players.p2.hand.length;

    const p1ShieldedWs = placeOnBoard(state, 'p1', makeUnitDef('p1_ws_shield', 3, { isWorkStudy: true }));
    p1ShieldedWs.hasFirstDamageShield = true;

    const incCard = instantiateCard(makeSpicyWingIncidentDef(2), 'p1', 'HAND');
    state.players.p1.hand.push(incCard);

    const res = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: incCard.instanceId,
    });

    assert.strictEqual(res.success, true);
    assert.ok(state.players.p2.breakroom.some((c) => c.instanceId === p2LethalWs.instanceId));
    assert.strictEqual(
      state.players.p2.battlefield.some((s) => s.card.instanceId === p2LethalWs.instanceId),
      false
    );
    // P2's lethal Work Study clocked out and pinged P1 Supervisor for 1
    assert.strictEqual(state.players.p1.playerHealth, 29);

    // Surviving P2 Work Study took 2 damage and drew 1 card from ON_DAMAGE_TAKEN
    assert.strictEqual(p2SurvivingWs.health, 2);
    assert.strictEqual(state.players.p2.hand.length, p2InitialHand + 1);

    // Shielded P1 Work Study absorbed the 2 AoE damage and lost shield
    assert.strictEqual(p1ShieldedWs.health, 3);
    assert.strictEqual(p1ShieldedWs.hasFirstDamageShield, false);
  });

  test('4. Resolves cleanly with 0 characters hit when no Work Study units are on the battlefield', () => {
    const state = makeBattleState();
    const p2Regular = placeOnBoard(state, 'p2', makeUnitDef('p2_staff', 3, { isWorkStudy: false }));
    const incCard = instantiateCard(makeSpicyWingIncidentDef(2), 'p1', 'HAND');
    state.players.p1.hand.push(incCard);

    const res = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: incCard.instanceId,
    });

    assert.strictEqual(res.success, true);
    assert.strictEqual(p2Regular.health, 3);
    assert.strictEqual(state.players.p1.currentShift, 8);
    assert.ok(state.players.p1.breakroom.some((c) => c.instanceId === incCard.instanceId));
  });

  test('5. Importer validates ALL_WORK_STUDY and Worker catalog maps abilityId ABILITY_SPICY_WING_NIGHT', () => {
    const impValidation = validateImportedCard({
      cardId: 'imp_spicy_wing_custom',
      name: 'Spicy Wing Night Promo',
      cardType: 'INCIDENT',
      shiftCost: 2,
      rarity: 'RARE',
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_SPICY_WING_NIGHT],
    });
    assert.strictEqual(impValidation.valid, true, impValidation.errors.join('; '));

    const playable: PlayableCardDefinition = {
      playableCardId: 'live_spicy_wing_card',
      archiveId: null,
      displayName: 'Friday Wing Special',
      variationName: 'Live Release',
      cardType: 'INCIDENT',
      rarity: 'RARE',
      department: 'BOOKING',
      shiftCost: 2,
      efficiency: 0,
      stamina: 0,
      maxStamina: 0,
      keywords: [],
      abilityId: 'ABILITY_SPICY_WING_NIGHT',
      abilityName: 'Spicy Wing Night',
      abilityDesc: 'Deal 2 damage to all Work Study characters on the battlefield.',
      flavor: 'Extra hot.',
      isUnique: false,
      isActive: true,
      source: 'IMPORTED',
      createdAt: '2026-12-16T00:00:00.000Z',
      updatedAt: '2026-12-16T00:00:00.000Z',
    };

    const engineDef = convertSharedPlayableToEngineDef(playable);
    assert.strictEqual(engineDef.cardType, 'INCIDENT');
    assert.strictEqual(engineDef.abilities?.length, 1);
    assert.strictEqual(engineDef.abilities?.[0]?.abilityId, 'ABILITY_SPICY_WING_NIGHT');
    assert.strictEqual(engineDef.abilities?.[0]?.targetFilter, 'ALL_WORK_STUDY');
    assert.strictEqual(engineDef.abilities?.[0]?.primaryValue, 2);
  });

  test('6. AI opponent scores Spicy Wing Night positively against enemy Work Study boards and 0 against non-WS or self-heavy boards', () => {
    const spicyCard = {
      instanceId: 'ai_spicy',
      cardDefId: 'inc_spicy_wing_night',
      cardType: 'INCIDENT',
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_SPICY_WING_NIGHT],
    };

    // Case A: Only non-Work Study enemy unit on P1 board -> score 0
    const stateNoWs = makeBattleState();
    placeOnBoard(stateNoWs, 'p1', makeUnitDef('p1_faculty', 4, { isWorkStudy: false, subtype: 'FACULTY' }));
    assert.strictEqual(isWorkStudyCard(stateNoWs.players.p1.battlefield[0].card), false);
    assert.strictEqual(scoreIncidentBenefit(spicyCard, stateNoWs).score, 0);

    // Case B: P1 has 2 Work Study units, P2 has 0 -> score > 0
    const stateEnemyWs = makeBattleState();
    placeOnBoard(stateEnemyWs, 'p1', makeUnitDef('p1_ws_1', 2, { isWorkStudy: true }));
    placeOnBoard(stateEnemyWs, 'p1', makeUnitDef('p1_ws_2', 3, { subtype: 'WORK_STUDY' }));
    assert.ok(scoreIncidentBenefit(spicyCard, stateEnemyWs).score >= 2);

    // Case C: Symmetrical loss guard — P2 has 2 fragile Work Study units vs P1's single tanky Work Study -> score 0
    const stateBadTrade = makeBattleState();
    placeOnBoard(stateBadTrade, 'p1', makeUnitDef('p1_ws_tank', 5, { isWorkStudy: true }));
    placeOnBoard(stateBadTrade, 'p2', makeUnitDef('p2_ws_1', 1, { isWorkStudy: true }));
    placeOnBoard(stateBadTrade, 'p2', makeUnitDef('p2_ws_2', 2, { isWorkStudy: true }));
    assert.strictEqual(scoreIncidentBenefit(spicyCard, stateBadTrade).score, 0);
  });
});
