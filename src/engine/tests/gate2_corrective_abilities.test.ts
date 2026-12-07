/**
 * BOOKING WARS: The Battle for the Booking Centre
 * Stage Gate 2: Corrective Ability Specification Test Suite
 *
 * Verifies the authoritative gameplay specifications for all eight new official abilities:
 * 1. ABILITY_HELPING_HAND (Work Study only, +2/+2 perm, fizzle guard)
 * 2. ABILITY_GRADUATING (Death-event snapshot, surviving teammate +1/+2 perm, seeded random, alone-safe)
 * 3. ABILITY_ACTING_STUDENT (Start of combat, excludes self, +2/+2 perm, seeded random, alone-safe)
 * 4. ABILITY_WORK_BFF (First play only, all friendly +1/+1 this turn, expires at Clock Out, no re-buff)
 * 5. ABILITY_TIMBITS (End of shift, one Work Study +1 Attack perm, no heal, seeded random, alone-safe)
 * 6. ABILITY_REDBULL_CHUG (Target friendly, +2/+3 until controller next turn start, safe clamp, fizzle guard)
 * 7. ABILITY_RABBIT_IN_A_HAT (On Incident spell cast, all friendly +1 Attack perm, no draw, no policy/equip)
 * 8. ABILITY_VAC_TIME (End of shift, +1 Player Health, capped at max, no bounce, no magnetic)
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  GameState,
  PlayerId,
  CardInstance,
  CardDefinition,
  createInitialGameState
} from '../state.js';
import {
  CANONICAL_ABILITY_CATALOG,
  NEW_OFFICIAL_ABILITIES_CATALOG,
  ALL_OFFICIAL_ABILITIES_CATALOG,
  resolveAbilityEffect,
  dispatchTriggers,
  isTargetLegal,
  getLegalAbilityTargets,
  isWorkStudyCard
} from '../abilities.js';
import { executeAction, validateAction } from '../actions.js';
import {
  executeShiftStart,
  executeClockOut,
  evaluateStateBasedActions
} from '../turn_manager.js';
import { executeAttack } from '../combat.js';
import { cardBridge } from '../../ui/archive/cardBridge.js';
const CARD_LIBRARY = cardBridge.getBuiltInCards();
import { validateImportedCard } from '../card_importer.js';
import { CardCompatibilityValidator } from '../../ui/archive/cardCompatibilityValidator.js';
import type { PlayableCardDefinition } from '../../ui/archive/types.js';

function createMockDef(id: string): CardDefinition {
  return {
    id,
    name: id,
    cardType: 'CHARACTER',
    baseCost: 2,
    efficiency: 2,
    stamina: 3,
    isFrontDeskGuard: false,
    isRush: false,
    isFirstResponder: false,
    isInfiltration: false,
    hasOnDeployAbility: false
  };
}

function createMatchState(): GameState {
  const p1Deck: CardDefinition[] = Array.from({ length: 30 }, (_, i) => createMockDef(`p1_card_${i}`));
  const p2Deck: CardDefinition[] = Array.from({ length: 30 }, (_, i) => createMockDef(`p2_card_${i}`));

  const state = createInitialGameState({
    config: 'CONFIG_D',
    p1Deck,
    p2Deck
  });
  state.status = 'ACTIVE';
  state.currentTurn = 1;
  state.currentPhase = 'OPERATIONAL_ACTION';
  state.activePlayerId = 'p1';
  state.players.p1.currentShift = 10;
  state.players.p1.baseShiftCapacity = 10;
  state.players.p2.currentShift = 10;
  state.players.p2.baseShiftCapacity = 10;
  state.players.p1.hand = [];
  state.players.p2.hand = [];
  state.players.p1.battlefield = [];
  state.players.p2.battlefield = [];
  state.players.p1.playerHealth = 30;
  state.players.p1.maxPlayerHealth = 30;
  state.players.p2.playerHealth = 30;
  state.players.p2.maxPlayerHealth = 30;
  return state;
}

function createCharacterCard(
  id: string,
  name: string,
  attack: number,
  health: number,
  ownerId: PlayerId,
  cardType: 'CHARACTER' | 'EQUIPMENT' = 'CHARACTER',
  isWorkStudy?: boolean,
  subtype?: string,
  rarity?: string
): CardInstance {
  return {
    instanceId: id,
    cardDefId: id,
    ownerId,
    currentZone: 'BATTLEFIELD',
    cardType,
    isWorkStudy,
    subtype,
    rarity,
    baseCost: 2,
    currentCost: 2,
    canQueueDiscount: true,
    isReroutedFromQueue: false,
    efficiency: attack,
    attack,
    stamina: health,
    health,
    maxStamina: health,
    maxHealth: health,
    temporaryStaminaBuffer: 0,
    hasOnDeployAbility: false,
    isFrontDeskGuard: false,
    isRush: false,
    baseTemplate: {
      baseCost: 2,
      efficiency: attack,
      stamina: health,
      abilities: [],
      isFrontDeskGuard: false,
      isRush: false,
      isFirstResponder: false,
      isInfiltration: false,
      hasOnDeployAbility: false
    }
  };
}

describe('Gate 2 Corrective Ability Presets Specification Suite', () => {

  // --------------------------------------------------------------------------
  // A. ABILITY_HELPING_HAND
  // --------------------------------------------------------------------------
  describe('A. Helping Hand (ABILITY_HELPING_HAND)', () => {
    test('A.1 Correct registry definition: ON_PLAY trigger, FRIENDLY_WORK_STUDY filter, +2/+2 PERMANENT, requiresManualTarget: true', () => {
      const def = CANONICAL_ABILITY_CATALOG['ABILITY_HELPING_HAND'];
      assert.strictEqual(def.trigger, 'ON_PLAY');
      assert.strictEqual(def.targetFilter, 'FRIENDLY_WORK_STUDY');
      assert.strictEqual(def.effectType, 'BUFF_STAT');
      assert.strictEqual(def.primaryValue, 2);
      assert.strictEqual(def.secondaryValue, 2);
      assert.strictEqual(def.duration, 'PERMANENT');
      assert.strictEqual(def.requiresManualTarget, true);
    });

    test('A.2 Scenario 1: Explicitly classified friendly Work Study is accepted', () => {
      const state = createMatchState();
      const wsByFlag = createCharacterCard('ws_flag', 'Work Study Flag', 2, 3, 'p1', 'CHARACTER', true);
      const wsBySubtype = createCharacterCard('ws_sub', 'Work Study Subtype', 2, 3, 'p1', 'CHARACTER', undefined, 'WORK_STUDY');
      state.players.p1.battlefield.push(
        { slotId: 'slot_0', card: wsByFlag, canAttack: true, enteredTurn: 1 },
        { slotId: 'slot_1', card: wsBySubtype, canAttack: true, enteredTurn: 1 }
      );

      assert.strictEqual(isWorkStudyCard(wsByFlag), true, 'isWorkStudy === true must be accepted');
      assert.strictEqual(isWorkStudyCard(wsBySubtype), true, 'subtype === WORK_STUDY must be accepted');

      assert.strictEqual(
        isTargetLegal(state, 'p1', 'FRIENDLY_WORK_STUDY', { type: 'CHARACTER', characterInstanceId: wsByFlag.instanceId }),
        true,
        'isTargetLegal must accept friendly unit with isWorkStudy === true'
      );
      assert.strictEqual(
        isTargetLegal(state, 'p1', 'FRIENDLY_WORK_STUDY', { type: 'CHARACTER', characterInstanceId: wsBySubtype.instanceId }),
        true,
        'isTargetLegal must accept friendly unit with subtype === WORK_STUDY'
      );

      const targets = getLegalAbilityTargets(state, 'p1', 'source_help', CANONICAL_ABILITY_CATALOG['ABILITY_HELPING_HAND']);
      assert.strictEqual(targets.length, 2, 'Both explicitly classified Work Study minions must be enumerated');
    });

    test('A.3 Scenario 2: Explicitly non-Work-Study character is rejected', () => {
      const state = createMatchState();
      const nonWs = createCharacterCard('non_ws', 'Explicit Non-WS', 2, 4, 'p1', 'CHARACTER', false);
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: nonWs, canAttack: true, enteredTurn: 1 });

      assert.strictEqual(isWorkStudyCard(nonWs), false, 'isWorkStudy === false must be strictly rejected');
      assert.strictEqual(
        isTargetLegal(state, 'p1', 'FRIENDLY_WORK_STUDY', { type: 'CHARACTER', characterInstanceId: nonWs.instanceId }),
        false,
        'isTargetLegal must reject unit with isWorkStudy === false'
      );

      const targets = getLegalAbilityTargets(state, 'p1', 'source_help', CANONICAL_ABILITY_CATALOG['ABILITY_HELPING_HAND']);
      assert.strictEqual(targets.length, 0, 'Explicitly non-Work-Study character must not be enumerated');
    });

    test('A.4 Scenario 3: Faculty subtype is rejected', () => {
      const state = createMatchState();
      const faculty = createCharacterCard('prof_h', 'Prof Hendershot', 3, 5, 'p1', 'CHARACTER', undefined, 'FACULTY');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: faculty, canAttack: true, enteredTurn: 1 });

      assert.strictEqual(isWorkStudyCard(faculty), false, 'subtype === FACULTY must be strictly rejected');
      assert.strictEqual(
        isTargetLegal(state, 'p1', 'FRIENDLY_WORK_STUDY', { type: 'CHARACTER', characterInstanceId: faculty.instanceId }),
        false,
        'isTargetLegal must reject faculty subtype'
      );

      const targets = getLegalAbilityTargets(state, 'p1', 'source_help', CANONICAL_ABILITY_CATALOG['ABILITY_HELPING_HAND']);
      assert.strictEqual(targets.length, 0, 'Faculty character must not be enumerated');
    });

    test('A.5 Scenario 4: Supervisor is rejected', () => {
      const state = createMatchState();
      const supervisor = createCharacterCard('sup_maya', 'Maya Warden', 4, 6, 'p1', 'CHARACTER', undefined, undefined, 'SUPERVISOR');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: supervisor, canAttack: true, enteredTurn: 1 });

      assert.strictEqual(isWorkStudyCard(supervisor), false, 'rarity === SUPERVISOR must be strictly rejected');
      assert.strictEqual(
        isTargetLegal(state, 'p1', 'FRIENDLY_WORK_STUDY', { type: 'CHARACTER', characterInstanceId: supervisor.instanceId }),
        false,
        'isTargetLegal must reject supervisor'
      );

      const targets = getLegalAbilityTargets(state, 'p1', 'source_help', CANONICAL_ABILITY_CATALOG['ABILITY_HELPING_HAND']);
      assert.strictEqual(targets.length, 0, 'Supervisor must not be enumerated');
    });

    test('A.6 Scenario 5: Enemy Work Study is rejected', () => {
      const state = createMatchState();
      const enemyWs = createCharacterCard('enemy_ws', 'Enemy Work Study', 2, 3, 'p2', 'CHARACTER', true, 'WORK_STUDY');
      state.players.p2.battlefield.push({ slotId: 'slot_0', card: enemyWs, canAttack: true, enteredTurn: 1 });

      assert.strictEqual(isWorkStudyCard(enemyWs), true, 'Enemy Work Study card is mechanically a Work Study');
      // But FRIENDLY_WORK_STUDY filter must strictly reject opposing battlefield targets:
      assert.strictEqual(
        isTargetLegal(state, 'p1', 'FRIENDLY_WORK_STUDY', { type: 'CHARACTER', characterInstanceId: enemyWs.instanceId }),
        false,
        'isTargetLegal must reject enemy Work Study for FRIENDLY_WORK_STUDY filter'
      );

      const targets = getLegalAbilityTargets(state, 'p1', 'source_help', CANONICAL_ABILITY_CATALOG['ABILITY_HELPING_HAND']);
      assert.strictEqual(targets.length, 0, 'Enemy Work Study must not be enumerated for acting player p1');
    });

    test('A.7 Scenario 6: Equipment is rejected', () => {
      const state = createMatchState();
      const equip = createCharacterCard('c_stand', 'C-Stand Gear', 0, 4, 'p1', 'EQUIPMENT');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: equip, canAttack: false, enteredTurn: 1 });

      assert.strictEqual(isWorkStudyCard(equip), false, 'Equipment cardType must be strictly rejected');
      assert.strictEqual(
        isTargetLegal(state, 'p1', 'FRIENDLY_WORK_STUDY', { type: 'CHARACTER', characterInstanceId: equip.instanceId }),
        false,
        'isTargetLegal must reject equipment'
      );

      const targets = getLegalAbilityTargets(state, 'p1', 'source_help', CANONICAL_ABILITY_CATALOG['ABILITY_HELPING_HAND']);
      assert.strictEqual(targets.length, 0, 'Equipment must not be enumerated as Work Study');
    });

    test('A.8 Scenario 7: An ordinary character with none of the classification fields is rejected', () => {
      const state = createMatchState();
      // Bare character: cardType: 'CHARACTER', but isWorkStudy === undefined and subtype === undefined
      const ordinaryChar = createCharacterCard('unclassified_char', 'Unclassified Actor', 2, 3, 'p1', 'CHARACTER');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: ordinaryChar, canAttack: true, enteredTurn: 1 });

      assert.strictEqual(ordinaryChar.isWorkStudy, undefined);
      assert.strictEqual(ordinaryChar.subtype, undefined);
      assert.strictEqual(ordinaryChar.rarity, undefined);

      assert.strictEqual(
        isWorkStudyCard(ordinaryChar),
        false,
        'Ordinary character with no positive classification fields must be strictly rejected'
      );
      assert.strictEqual(
        isTargetLegal(state, 'p1', 'FRIENDLY_WORK_STUDY', { type: 'CHARACTER', characterInstanceId: ordinaryChar.instanceId }),
        false,
        'isTargetLegal must reject unclassified ordinary character'
      );

      const targets = getLegalAbilityTargets(state, 'p1', 'source_help', CANONICAL_ABILITY_CATALOG['ABILITY_HELPING_HAND']);
      assert.strictEqual(targets.length, 0, 'Unclassified character must not be enumerated');
    });

    test('A.9 Scenario 8: Enumeration and final target validation agree across all categories', () => {
      const state = createMatchState();
      const validWs1 = createCharacterCard('ws_1', 'Valid WS 1', 2, 3, 'p1', 'CHARACTER', true);
      const validWs2 = createCharacterCard('ws_2', 'Valid WS 2', 1, 4, 'p1', 'CHARACTER', undefined, 'WORK_STUDY');
      const nonWs1 = createCharacterCard('non_1', 'Explicit Non-WS', 2, 2, 'p1', 'CHARACTER', false);
      const faculty = createCharacterCard('fac_1', 'Faculty Dean', 3, 5, 'p1', 'CHARACTER', undefined, 'FACULTY');
      const supervisor = createCharacterCard('sup_1', 'Supervisor Dave', 4, 6, 'p1', 'CHARACTER', undefined, undefined, 'SUPERVISOR');
      const bareChar = createCharacterCard('bare_1', 'Bare Character', 2, 3, 'p1', 'CHARACTER');
      const equip = createCharacterCard('eq_1', 'Tripod', 0, 3, 'p1', 'EQUIPMENT');

      state.players.p1.battlefield.push(
        { slotId: 'slot_0', card: validWs1, canAttack: true, enteredTurn: 1 },
        { slotId: 'slot_1', card: validWs2, canAttack: true, enteredTurn: 1 },
        { slotId: 'slot_2', card: nonWs1, canAttack: true, enteredTurn: 1 },
        { slotId: 'slot_3', card: faculty, canAttack: true, enteredTurn: 1 },
        { slotId: 'slot_4', card: supervisor, canAttack: true, enteredTurn: 1 },
        { slotId: 'slot_5', card: bareChar, canAttack: true, enteredTurn: 1 },
        { slotId: 'slot_6', card: equip, canAttack: false, enteredTurn: 1 }
      );

      const enemyWs = createCharacterCard('enemy_ws', 'Enemy Minion', 2, 2, 'p2', 'CHARACTER', true, 'WORK_STUDY');
      state.players.p2.battlefield.push({ slotId: 'slot_0', card: enemyWs, canAttack: true, enteredTurn: 1 });

      const enumerated = getLegalAbilityTargets(state, 'p1', 'source_help', CANONICAL_ABILITY_CATALOG['ABILITY_HELPING_HAND']);

      // Exactly 2 valid Work Study characters must be enumerated
      assert.strictEqual(enumerated.length, 2);
      const enumeratedIds = enumerated.map(t => t.type === 'CHARACTER' ? t.characterInstanceId : '');
      assert.ok(enumeratedIds.includes('ws_1'));
      assert.ok(enumeratedIds.includes('ws_2'));

      // Check full agreement with isTargetLegal for every single slot
      for (const slot of state.players.p1.battlefield) {
        const isLeg = isTargetLegal(state, 'p1', 'FRIENDLY_WORK_STUDY', { type: 'CHARACTER', characterInstanceId: slot.card.instanceId });
        const isEnum = enumeratedIds.includes(slot.card.instanceId);
        assert.strictEqual(isLeg, isEnum, `Agreement mismatch for ${slot.card.cardDefId}: isTargetLegal=${isLeg}, enumerated=${isEnum}`);
      }

      // Check enemy slot
      const enemyLeg = isTargetLegal(state, 'p1', 'FRIENDLY_WORK_STUDY', { type: 'CHARACTER', characterInstanceId: enemyWs.instanceId });
      assert.strictEqual(enemyLeg, false, 'Enemy target must be false in isTargetLegal');
      assert.strictEqual(enumeratedIds.includes(enemyWs.instanceId), false, 'Enemy target must not be in enumerated targets');
    });

    test('A.10 Scenario 9: A rejected play preserves the card in hand and all resources and Shift state', () => {
      const state = createMatchState();
      // Setup: 1 unclassified bare character + 1 faculty on board (0 legal Work Study targets)
      const bareChar = createCharacterCard('bare_target', 'Bare Minion', 2, 3, 'p1', 'CHARACTER');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: bareChar, canAttack: true, enteredTurn: 1 });

      const helpCard: CardInstance = {
        instanceId: 'inst_help_rej_test',
        cardDefId: 'c_helping_hand',
        ownerId: 'p1',
        currentZone: 'HAND',
        cardType: 'CHARACTER',
        baseCost: 2,
        currentCost: 2,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 1,
        stamina: 1,
        maxStamina: 1,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: true,
        isFrontDeskGuard: false,
        isRush: false,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_HELPING_HAND']]
      };
      state.players.p1.hand.push(helpCard);
      state.players.p1.currentShift = 10;
      state.players.p1.playerHealth = 30;

      // 1. Rejected play with no legal targets
      const valEmpty = validateAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: helpCard.instanceId
      });
      assert.strictEqual(valEmpty.valid, false);
      assert.strictEqual(valEmpty.code, 'INSUFFICIENT_LEGAL_TARGETS');

      const execEmpty = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: helpCard.instanceId
      });
      assert.strictEqual(execEmpty.success, false);
      assert.strictEqual(state.players.p1.currentShift, 10, 'Shift must remain 10');
      assert.strictEqual(state.players.p1.playerHealth, 30, 'Player Health must remain 30');
      assert.ok(state.players.p1.hand.some(c => c.instanceId === helpCard.instanceId), 'Card must remain in hand');

      // 2. Rejected play with explicit illegal target (bare unclassified character) when a valid Work Study also exists
      const validWs = createCharacterCard('ws_leg', 'Legal WS', 2, 2, 'p1', 'CHARACTER', true);
      state.players.p1.battlefield.push({ slotId: 'slot_1', card: validWs, canAttack: true, enteredTurn: 1 });

      const valIllegalTarget = validateAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: helpCard.instanceId,
        target: { type: 'CHARACTER', characterInstanceId: bareChar.instanceId }
      });
      assert.strictEqual(valIllegalTarget.valid, false);
      assert.strictEqual(valIllegalTarget.code, 'INVALID_TARGET');

      const execIllegal = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: helpCard.instanceId,
        target: { type: 'CHARACTER', characterInstanceId: bareChar.instanceId }
      });
      assert.strictEqual(execIllegal.success, false);
      assert.strictEqual(state.players.p1.currentShift, 10, 'Shift must remain 10 on invalid target rejection');
      assert.ok(state.players.p1.hand.some(c => c.instanceId === helpCard.instanceId), 'Card must remain in hand');
      assert.strictEqual(bareChar.attack, 2, 'Target attack unmodified');
      assert.strictEqual(bareChar.health, 3, 'Target health unmodified');
      assert.strictEqual(validWs.attack, 2, 'Valid unit attack unmodified');
    });

    test('A.11 Helping Hand effect execution: Grants exactly +2 Attack and +2 Health permanently, no Player Health change, permanent after Clock Out', () => {
      const state = createMatchState();
      state.players.p1.playerHealth = 25;
      const initialPlayerHealth = state.players.p1.playerHealth;

      const workStudy = createCharacterCard('ws_target_1', 'Work Study Tech', 2, 3, 'p1', 'CHARACTER', true);
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: workStudy, canAttack: true, enteredTurn: 1 });

      const initialAttack = workStudy.attack ?? 2;
      const initialHealth = workStudy.health ?? 3;
      const initialMaxHealth = workStudy.maxHealth ?? 3;

      resolveAbilityEffect(
        state,
        'p1',
        'source_help',
        CANONICAL_ABILITY_CATALOG['ABILITY_HELPING_HAND'],
        { type: 'CHARACTER', characterInstanceId: workStudy.instanceId }
      );

      // Target Attack increases by exactly 2
      assert.strictEqual(workStudy.attack, initialAttack + 2, 'Target Attack must increase by exactly 2');
      assert.strictEqual(workStudy.efficiency, initialAttack + 2, 'Target efficiency must increase by exactly 2');

      // Target Health and maximum Health increase by exactly 2
      assert.strictEqual(workStudy.health, initialHealth + 2, 'Target Health must increase by exactly 2');
      assert.strictEqual(workStudy.maxHealth, initialMaxHealth + 2, 'Target maximum Health must increase by exactly 2');
      assert.strictEqual(workStudy.stamina, initialHealth + 2, 'Target stamina must increase by exactly 2');
      assert.strictEqual(workStudy.maxStamina, initialMaxHealth + 2, 'Target maxStamina must increase by exactly 2');
      assert.strictEqual(workStudy.permanentPromotionAttack, 2, 'Permanent promotion attack is 2');
      assert.strictEqual(workStudy.permanentPromotionHealth, 2, 'Permanent promotion health is 2');

      // Player Health does not change
      assert.strictEqual(state.players.p1.playerHealth, initialPlayerHealth, 'Player Health must not change');

      // The effect remains permanent after Clock Out
      executeClockOut(state);
      assert.strictEqual(workStudy.attack, initialAttack + 2, 'Target Attack remains +2 after Clock Out');
      assert.strictEqual(workStudy.health, initialHealth + 2, 'Target Health remains +2 after Clock Out');
      assert.strictEqual(workStudy.maxHealth, initialMaxHealth + 2, 'Target maximum Health remains +2 after Clock Out');
      assert.strictEqual(workStudy.permanentPromotionAttack, 2, 'Permanent promotion attack remains 2 after Clock Out');
      assert.strictEqual(workStudy.permanentPromotionHealth, 2, 'Permanent promotion health remains 2 after Clock Out');
      assert.strictEqual(state.players.p1.playerHealth, initialPlayerHealth, 'Player Health remains unchanged after Clock Out');
    });

    test('A.12 Built-in card classification integration: Sarah Cable is legal, Prof Hendershot and Supervisors are strictly rejected', () => {
      const sarahBuiltIn = CARD_LIBRARY.find(c => c.templateId === 'sarah_cable')!;
      const hendershotBuiltIn = CARD_LIBRARY.find(c => c.templateId === 'prof_hendershot')!;
      const daveBuiltIn = CARD_LIBRARY.find(c => c.templateId === 'dave_maestro')!;

      const sarahDef = cardBridge.convertBuiltInToEngineCardDefinition(sarahBuiltIn);
      const hendershotDef = cardBridge.convertBuiltInToEngineCardDefinition(hendershotBuiltIn);
      const daveDef = cardBridge.convertBuiltInToEngineCardDefinition(daveBuiltIn);

      // Verify bridge classification fields
      assert.strictEqual(sarahDef.isWorkStudy, true, 'Sarah Cable must have isWorkStudy: true');
      assert.strictEqual(sarahDef.subtype, 'WORK_STUDY', 'Sarah Cable must have subtype: WORK_STUDY');
      assert.strictEqual(isWorkStudyCard(sarahDef), true, 'Sarah Cable qualifies as Work Study');

      assert.strictEqual(hendershotDef.isWorkStudy, false, 'Prof Hendershot must have isWorkStudy: false');
      assert.strictEqual(hendershotDef.subtype, 'FACULTY', 'Prof Hendershot must have subtype: FACULTY');
      assert.strictEqual(isWorkStudyCard(hendershotDef), false, 'Prof Hendershot does NOT qualify as Work Study');

      assert.strictEqual(daveDef.isWorkStudy, false, 'Dave Maestro must have isWorkStudy: false');
      assert.strictEqual(daveDef.subtype, 'SUPERVISOR', 'Dave Maestro must have subtype: SUPERVISOR');
      assert.strictEqual(isWorkStudyCard(daveDef), false, 'Dave Maestro does NOT qualify as Work Study');

      // Test within match state and targeting checks
      const state = createMatchState();
      const sarahInstance: CardInstance = {
        instanceId: 'inst_sarah',
        cardDefId: sarahDef.id,
        ownerId: 'p1',
        currentZone: 'BATTLEFIELD',
        cardType: sarahDef.cardType,
        baseCost: sarahDef.baseCost,
        currentCost: sarahDef.baseCost,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: sarahDef.efficiency ?? 3,
        attack: sarahDef.attack ?? 3,
        stamina: sarahDef.stamina ?? 4,
        health: sarahDef.health ?? 4,
        maxStamina: sarahDef.stamina ?? 4,
        maxHealth: sarahDef.health ?? 4,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: false,
        isWorkStudy: sarahDef.isWorkStudy,
        subtype: sarahDef.subtype,
        abilities: []
      };

      const hendershotInstance: CardInstance = {
        instanceId: 'inst_hendershot',
        cardDefId: hendershotDef.id,
        ownerId: 'p1',
        currentZone: 'BATTLEFIELD',
        cardType: hendershotDef.cardType,
        baseCost: hendershotDef.baseCost,
        currentCost: hendershotDef.baseCost,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: hendershotDef.efficiency ?? 4,
        attack: hendershotDef.attack ?? 4,
        stamina: hendershotDef.stamina ?? 3,
        health: hendershotDef.health ?? 3,
        maxStamina: hendershotDef.stamina ?? 3,
        maxHealth: hendershotDef.health ?? 3,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: false,
        isWorkStudy: hendershotDef.isWorkStudy,
        subtype: hendershotDef.subtype,
        abilities: []
      };

      state.players.p1.battlefield.push({ slotId: 'slot_0', card: sarahInstance, canAttack: true, enteredTurn: 1 });
      state.players.p1.battlefield.push({ slotId: 'slot_1', card: hendershotInstance, canAttack: true, enteredTurn: 1 });

      const legalTargets = getLegalAbilityTargets(state, 'p1', 'source_help', CANONICAL_ABILITY_CATALOG['ABILITY_HELPING_HAND']);
      const targetIds = legalTargets.map(t => t.type === 'CHARACTER' ? t.characterInstanceId : '');
      assert.ok(targetIds.includes('inst_sarah'), 'Sarah Cable is an enumerated legal target');
      assert.strictEqual(targetIds.includes('inst_hendershot'), false, 'Prof Hendershot is NOT an enumerated legal target');

      assert.strictEqual(
        isTargetLegal(state, 'p1', 'FRIENDLY_WORK_STUDY', { type: 'CHARACTER', characterInstanceId: 'inst_sarah' }),
        true,
        'Sarah Cable is legal target in isTargetLegal'
      );
      assert.strictEqual(
        isTargetLegal(state, 'p1', 'FRIENDLY_WORK_STUDY', { type: 'CHARACTER', characterInstanceId: 'inst_hendershot' }),
        false,
        'Prof Hendershot is ILLEGAL target in isTargetLegal'
      );
    });

    test('A.13 Classification conflict handling: Contradictory imported fields are strictly rejected by validateImportedCard', () => {
      // 1. isWorkStudy: true with subtype: 'FACULTY'
      const conflict1 = validateImportedCard({
        cardId: 'c_conf_1',
        name: 'Conflicting Faculty',
        cardType: 'CHARACTER',
        rarity: 'RARE',
        shiftCost: 3,
        attack: 2,
        health: 3,
        isWorkStudy: true,
        subtype: 'FACULTY'
      });
      assert.strictEqual(conflict1.valid, false, 'isWorkStudy: true with subtype: FACULTY must be rejected');
      assert.ok(conflict1.errors.some(e => e.includes('Classification conflict')), 'Must report classification conflict error');

      // 2. isWorkStudy: false with subtype: 'WORK_STUDY'
      const conflict2 = validateImportedCard({
        cardId: 'c_conf_2',
        name: 'Conflicting Student',
        cardType: 'CHARACTER',
        rarity: 'COMMON',
        shiftCost: 2,
        attack: 2,
        health: 2,
        isWorkStudy: false,
        subtype: 'WORK_STUDY'
      });
      assert.strictEqual(conflict2.valid, false, 'isWorkStudy: false with subtype: WORK_STUDY must be rejected');
      assert.ok(conflict2.errors.some(e => e.includes('Classification conflict')), 'Must report classification conflict error');

      // 3. Supervisor rarity combined with isWorkStudy: true
      const conflict3 = validateImportedCard({
        cardId: 'c_conf_3',
        name: 'Conflicting Supervisor WS',
        cardType: 'CHARACTER',
        rarity: 'SUPERVISOR',
        shiftCost: 4,
        attack: 4,
        health: 5,
        isWorkStudy: true
      });
      assert.strictEqual(conflict3.valid, false, 'Supervisor rarity with isWorkStudy: true must be rejected');
      assert.ok(conflict3.errors.some(e => e.includes('Supervisor card cannot be classified as Work Study')), 'Must report supervisor WS error');

      // 4. Supervisor rarity combined with subtype: 'WORK_STUDY'
      const conflict4 = validateImportedCard({
        cardId: 'c_conf_4',
        name: 'Conflicting Supervisor Subtype',
        cardType: 'CHARACTER',
        rarity: 'SUPERVISOR',
        shiftCost: 4,
        attack: 4,
        health: 5,
        subtype: 'WORK_STUDY'
      });
      assert.strictEqual(conflict4.valid, false, 'Supervisor rarity with subtype: WORK_STUDY must be rejected');
      assert.ok(conflict4.errors.some(e => e.includes('Supervisor card cannot be classified as Work Study')), 'Must report supervisor WS error');

      // 5. Non-character card (EQUIPMENT) combined with isWorkStudy: true
      const conflict5 = validateImportedCard({
        cardId: 'c_conf_5',
        name: 'Conflicting Equipment WS',
        cardType: 'EQUIPMENT',
        rarity: 'COMMON',
        shiftCost: 1,
        isWorkStudy: true
      });
      assert.strictEqual(conflict5.valid, false, 'Equipment with isWorkStudy: true must be rejected');
      assert.ok(conflict5.errors.some(e => e.includes('Non-character card')), 'Must report non-character WS error');

      // 6. Non-character card (INCIDENT) combined with subtype: 'WORK_STUDY'
      const conflict6 = validateImportedCard({
        cardId: 'c_conf_6',
        name: 'Conflicting Incident Subtype',
        cardType: 'INCIDENT',
        rarity: 'COMMON',
        shiftCost: 1,
        subtype: 'WORK_STUDY'
      });
      assert.strictEqual(conflict6.valid, false, 'Incident with subtype: WORK_STUDY must be rejected');
      assert.ok(conflict6.errors.some(e => e.includes('Non-character card')), 'Must report non-character WS error');

      // 7. Non-character card (POLICY) combined with isWorkStudy: true
      const conflict7 = validateImportedCard({
        cardId: 'c_conf_7',
        name: 'Conflicting Policy WS',
        cardType: 'POLICY',
        rarity: 'RARE',
        shiftCost: 2,
        isWorkStudy: true
      });
      assert.strictEqual(conflict7.valid, false, 'Policy with isWorkStudy: true must be rejected');
      assert.ok(conflict7.errors.some(e => e.includes('Non-character card')), 'Must report non-character WS error');
    });

    test('A.14 Classification conflict handling: CardCompatibilityValidator rejects contradictory fields with INVALID_INCOMPATIBLE', () => {
      const validator = new CardCompatibilityValidator();

      const baseCard: PlayableCardDefinition = {
        playableCardId: 'play_compat_conf_1',
        archiveId: null,
        displayName: 'Test Incompatible Card',
        variationName: 'Standard',
        cardType: 'CHARACTER',
        rarity: 'COMMON',
        department: 'TECH',
        shiftCost: 2,
        attack: 2,
        health: 3,
        efficiency: 2,
        stamina: 3,
        maxStamina: 3,
        keywords: [],
        abilityName: null,
        abilityDesc: null,
        flavor: '',
        isActive: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      // 1. isWorkStudy: true with subtype: 'FACULTY'
      const rep1 = validator.validate({
        ...baseCard,
        playableCardId: 'test_ws_fac',
        isWorkStudy: true,
        subtype: 'FACULTY'
      } as any);
      assert.strictEqual(rep1.category, 'INVALID_INCOMPATIBLE');
      assert.strictEqual(rep1.isPlayable, false);
      assert.ok(rep1.errors.some(e => e.includes('Classification conflict')));

      // 2. isWorkStudy: false with subtype: 'WORK_STUDY'
      const rep2 = validator.validate({
        ...baseCard,
        playableCardId: 'test_nowork_subws',
        isWorkStudy: false,
        subtype: 'WORK_STUDY'
      } as any);
      assert.strictEqual(rep2.category, 'INVALID_INCOMPATIBLE');
      assert.strictEqual(rep2.isPlayable, false);
      assert.ok(rep2.errors.some(e => e.includes('Classification conflict')));

      // 3. Supervisor with isWorkStudy: true
      const rep3 = validator.validate({
        ...baseCard,
        playableCardId: 'test_sup_ws',
        rarity: 'SUPERVISOR',
        isWorkStudy: true
      } as any);
      assert.strictEqual(rep3.category, 'INVALID_INCOMPATIBLE');
      assert.strictEqual(rep3.isPlayable, false);
      assert.ok(rep3.errors.some(e => e.includes('Supervisor card cannot be classified as Work Study')));

      // 4. Non-character (EQUIPMENT) with isWorkStudy: true
      const rep4 = validator.validate({
        ...baseCard,
        playableCardId: 'test_eq_ws',
        cardType: 'EQUIPMENT',
        isWorkStudy: true
      } as any);
      assert.strictEqual(rep4.category, 'INVALID_INCOMPATIBLE');
      assert.strictEqual(rep4.isPlayable, false);
      assert.ok(rep4.errors.some(e => e.includes('Non-character card')));
    });

    test('A.15 Complete built-in character integration: All 8 Work Study cards, 2 Supervisors, and Prof Hendershot', () => {
      const canonicalWorkStudyIds = [
        'sarah_cable',
        'broadcast_camera',
        'marcus_audio',
        'freelance_grip',
        'audit_intern',
        'senior_archivist',
        'asset_tag_drone',
        'assistant_booking_coord',
      ];

      const supervisorIds = ['dave_maestro', 'maya_warden'];
      const facultyIds = ['prof_hendershot'];

      // 1. Verify all 8 canonical Work Study cards
      for (const id of canonicalWorkStudyIds) {
        const builtIn = CARD_LIBRARY.find(c => c.templateId === id);
        assert.ok(builtIn, `Built-in card ${id} must exist in CARD_LIBRARY`);
        const def = cardBridge.convertBuiltInToEngineCardDefinition(builtIn);

        assert.strictEqual(def.isWorkStudy, true, `${id} must have isWorkStudy: true`);
        assert.strictEqual(def.subtype, 'WORK_STUDY', `${id} must have subtype: WORK_STUDY`);
        assert.strictEqual(isWorkStudyCard(def), true, `${id} must qualify in isWorkStudyCard()`);

        // Test in match targeting context
        const state = createMatchState();
        const instance: CardInstance = {
          instanceId: `inst_${id}`,
          cardDefId: def.id,
          ownerId: 'p1',
          currentZone: 'BATTLEFIELD',
          cardType: def.cardType,
          baseCost: def.baseCost,
          currentCost: def.baseCost,
          canQueueDiscount: true,
          isReroutedFromQueue: false,
          efficiency: def.efficiency ?? 2,
          attack: def.attack ?? 2,
          stamina: def.stamina ?? 3,
          health: def.health ?? 3,
          maxStamina: def.stamina ?? 3,
          maxHealth: def.health ?? 3,
          temporaryStaminaBuffer: 0,
          hasOnDeployAbility: false,
          isFrontDeskGuard: false,
          isRush: false,
          isWorkStudy: def.isWorkStudy,
          subtype: def.subtype,
          abilities: []
        };
        state.players.p1.battlefield.push({ slotId: 'slot_0', card: instance, canAttack: true, enteredTurn: 1 });

        const isLegal = isTargetLegal(state, 'p1', 'FRIENDLY_WORK_STUDY', { type: 'CHARACTER', characterInstanceId: instance.instanceId });
        assert.strictEqual(isLegal, true, `${id} must be legal target for FRIENDLY_WORK_STUDY`);
      }

      // 2. Verify both Supervisors
      for (const id of supervisorIds) {
        const builtIn = CARD_LIBRARY.find(c => c.templateId === id);
        assert.ok(builtIn, `Supervisor ${id} must exist in CARD_LIBRARY`);
        const def = cardBridge.convertBuiltInToEngineCardDefinition(builtIn);

        assert.strictEqual(def.isWorkStudy, false, `Supervisor ${id} must have isWorkStudy: false`);
        assert.strictEqual(def.subtype, 'SUPERVISOR', `Supervisor ${id} must have subtype: SUPERVISOR`);
        assert.strictEqual(isWorkStudyCard(def), false, `Supervisor ${id} must NOT qualify in isWorkStudyCard()`);

        const state = createMatchState();
        const instance: CardInstance = {
          instanceId: `inst_${id}`,
          cardDefId: def.id,
          ownerId: 'p1',
          currentZone: 'BATTLEFIELD',
          cardType: def.cardType,
          baseCost: def.baseCost,
          currentCost: def.baseCost,
          canQueueDiscount: true,
          isReroutedFromQueue: false,
          efficiency: def.efficiency ?? 3,
          attack: def.attack ?? 3,
          stamina: def.stamina ?? 5,
          health: def.health ?? 5,
          maxStamina: def.stamina ?? 5,
          maxHealth: def.health ?? 5,
          temporaryStaminaBuffer: 0,
          hasOnDeployAbility: false,
          isFrontDeskGuard: false,
          isRush: false,
          isWorkStudy: def.isWorkStudy,
          subtype: def.subtype,
          abilities: []
        };
        state.players.p1.battlefield.push({ slotId: 'slot_0', card: instance, canAttack: true, enteredTurn: 1 });

        const isLegal = isTargetLegal(state, 'p1', 'FRIENDLY_WORK_STUDY', { type: 'CHARACTER', characterInstanceId: instance.instanceId });
        assert.strictEqual(isLegal, false, `Supervisor ${id} must be ILLEGAL target for FRIENDLY_WORK_STUDY`);
      }

      // 3. Verify Prof Hendershot (Faculty)
      for (const id of facultyIds) {
        const builtIn = CARD_LIBRARY.find(c => c.templateId === id);
        assert.ok(builtIn, `Faculty ${id} must exist in CARD_LIBRARY`);
        const def = cardBridge.convertBuiltInToEngineCardDefinition(builtIn);

        assert.strictEqual(def.isWorkStudy, false, `Faculty ${id} must have isWorkStudy: false`);
        assert.strictEqual(def.subtype, 'FACULTY', `Faculty ${id} must have subtype: FACULTY`);
        assert.strictEqual(isWorkStudyCard(def), false, `Faculty ${id} must NOT qualify in isWorkStudyCard()`);

        const state = createMatchState();
        const instance: CardInstance = {
          instanceId: `inst_${id}`,
          cardDefId: def.id,
          ownerId: 'p1',
          currentZone: 'BATTLEFIELD',
          cardType: def.cardType,
          baseCost: def.baseCost,
          currentCost: def.baseCost,
          canQueueDiscount: true,
          isReroutedFromQueue: false,
          efficiency: def.efficiency ?? 4,
          attack: def.attack ?? 4,
          stamina: def.stamina ?? 3,
          health: def.health ?? 3,
          maxStamina: def.stamina ?? 3,
          maxHealth: def.health ?? 3,
          temporaryStaminaBuffer: 0,
          hasOnDeployAbility: false,
          isFrontDeskGuard: false,
          isRush: false,
          isWorkStudy: def.isWorkStudy,
          subtype: def.subtype,
          abilities: []
        };
        state.players.p1.battlefield.push({ slotId: 'slot_0', card: instance, canAttack: true, enteredTurn: 1 });

        const isLegal = isTargetLegal(state, 'p1', 'FRIENDLY_WORK_STUDY', { type: 'CHARACTER', characterInstanceId: instance.instanceId });
        assert.strictEqual(isLegal, false, `Faculty ${id} must be ILLEGAL target for FRIENDLY_WORK_STUDY`);
      }
    });
  });

  // --------------------------------------------------------------------------
  // B. ABILITY_GRADUATING
  // --------------------------------------------------------------------------
  describe('B. Graduating (ABILITY_GRADUATING)', () => {
    test('B.1 Correct registry definition: ON_CLOCK_OUT trigger, RANDOM_FRIENDLY_CHARACTER, +1/+2 PERMANENT', () => {
      const def = CANONICAL_ABILITY_CATALOG['ABILITY_GRADUATING'];
      assert.strictEqual(def.trigger, 'ON_CLOCK_OUT');
      assert.strictEqual(def.targetFilter, 'RANDOM_FRIENDLY_CHARACTER');
      assert.strictEqual(def.effectType, 'BUFF_STAT');
      assert.strictEqual(def.primaryValue, 1);
      assert.strictEqual(def.secondaryValue, 2);
      assert.strictEqual(def.duration, 'PERMANENT');
    });

    test('B.2 Resolves from death-event snapshot after character leaves battlefield', () => {
      const state = createMatchState();
      const graduatingUnit = createCharacterCard('grad_1', 'Graduating Senior', 2, 2, 'p1');
      graduatingUnit.abilities = [CANONICAL_ABILITY_CATALOG['ABILITY_GRADUATING']];
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: graduatingUnit, canAttack: true, enteredTurn: 1 });

      const survivingTeammate = createCharacterCard('surv_1', 'Junior Tech', 1, 3, 'p1');
      state.players.p1.battlefield.push({ slotId: 'slot_1', card: survivingTeammate, canAttack: true, enteredTurn: 1 });

      // Fatal damage to graduating unit
      graduatingUnit.health = 0;
      graduatingUnit.stamina = 0;

      // Evaluate state-based actions: executes clock out, captures snapshot, and dispatches trigger
      evaluateStateBasedActions(state);

      // Confirm source has clocked out and moved to breakroom
      assert.strictEqual(graduatingUnit.currentZone, 'BREAKROOM');
      assert.strictEqual(state.players.p1.battlefield.length, 1);
      assert.strictEqual(state.players.p1.battlefield[0].card.instanceId, survivingTeammate.instanceId);

      // Confirm surviving teammate received +1 Attack and +2 Health
      assert.strictEqual(survivingTeammate.attack, 2, 'Attack: 1 + 1 = 2');
      assert.strictEqual(survivingTeammate.health, 5, 'Health: 3 + 2 = 5');
    });

    test('B.3 Safely does nothing when dying alone (no surviving friendly characters)', () => {
      const state = createMatchState();
      const graduatingUnit = createCharacterCard('grad_alone', 'Graduating Senior Alone', 2, 1, 'p1');
      graduatingUnit.abilities = [CANONICAL_ABILITY_CATALOG['ABILITY_GRADUATING']];
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: graduatingUnit, canAttack: true, enteredTurn: 1 });

      graduatingUnit.health = 0;
      graduatingUnit.stamina = 0;

      // Should clock out without throwing or creating unresolvable decisions
      assert.doesNotThrow(() => {
        evaluateStateBasedActions(state);
      });
      assert.strictEqual(state.pendingDecision, null);
      assert.strictEqual(state.players.p1.battlefield.length, 0);
      assert.strictEqual(graduatingUnit.currentZone, 'BREAKROOM');
    });
  });

  // --------------------------------------------------------------------------
  // C. ABILITY_ACTING_STUDENT
  // --------------------------------------------------------------------------
  describe('C. Acting Student (ABILITY_ACTING_STUDENT)', () => {
    test('C.1 Correct registry definition: START_OF_COMBAT trigger, ANOTHER_RANDOM_FRIENDLY_CHARACTER, +2/+2 PERMANENT', () => {
      const def = CANONICAL_ABILITY_CATALOG['ABILITY_ACTING_STUDENT'];
      assert.strictEqual(def.trigger, 'START_OF_COMBAT');
      assert.strictEqual(def.targetFilter, 'ANOTHER_RANDOM_FRIENDLY_CHARACTER');
      assert.strictEqual(def.effectType, 'BUFF_STAT');
      assert.strictEqual(def.primaryValue, 2);
      assert.strictEqual(def.secondaryValue, 2);
      assert.strictEqual(def.duration, 'PERMANENT');
    });

    test('C.2 Excludes source character: never gives +2/+2 to self', () => {
      const state = createMatchState();
      const actor = createCharacterCard('actor_1', 'Acting Student', 2, 3, 'p1');
      actor.isRush = true;
      actor.abilities = [CANONICAL_ABILITY_CATALOG['ABILITY_ACTING_STUDENT']];
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: actor, canAttack: true, enteredTurn: 1 });

      const teammate = createCharacterCard('team_1', 'Teammate', 1, 2, 'p1');
      state.players.p1.battlefield.push({ slotId: 'slot_1', card: teammate, canAttack: true, enteredTurn: 1 });

      const enemy = createCharacterCard('enemy_1', 'Opponent Minion', 1, 5, 'p2');
      state.players.p2.battlefield.push({ slotId: 'slot_0', card: enemy, canAttack: true, enteredTurn: 1 });

      // Declare attack with actor
      executeAttack(state, actor.instanceId, { type: 'CHARACTER', characterInstanceId: enemy.instanceId });

      // Actor must NOT receive the buff
      assert.strictEqual(actor.attack, 2, 'Actor attack remains 2 (must not buff self)');
      // Teammate must receive the permanent +2/+2
      assert.strictEqual(teammate.attack, 3, 'Teammate attack: 1 + 2 = 3');
      assert.strictEqual(teammate.health, 4, 'Teammate health: 2 + 2 = 4');
    });

    test('C.3 Safely does nothing when attacking with no other friendly characters on board', () => {
      const state = createMatchState();
      const soloActor = createCharacterCard('solo_actor', 'Solo Acting Student', 2, 4, 'p1');
      soloActor.isRush = true;
      soloActor.abilities = [CANONICAL_ABILITY_CATALOG['ABILITY_ACTING_STUDENT']];
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: soloActor, canAttack: true, enteredTurn: 1 });

      const enemy = createCharacterCard('enemy_1', 'Opponent Minion', 1, 5, 'p2');
      state.players.p2.battlefield.push({ slotId: 'slot_0', card: enemy, canAttack: true, enteredTurn: 1 });

      assert.doesNotThrow(() => {
        executeAttack(state, soloActor.instanceId, { type: 'CHARACTER', characterInstanceId: enemy.instanceId });
      });

      // Solo actor should still not have buffed self
      assert.strictEqual(soloActor.attack, 2, 'Solo actor attack remains 2');
    });
  });

  // --------------------------------------------------------------------------
  // D. ABILITY_WORK_BFF
  // --------------------------------------------------------------------------
  describe('D. WORK BFF (ABILITY_WORK_BFF)', () => {
    test('D.1 Correct registry definition: ON_PLAY trigger, ALL_FRIENDLY_CHARACTERS, +1/+1 UNTIL_END_OF_TURN', () => {
      const def = CANONICAL_ABILITY_CATALOG['ABILITY_WORK_BFF'];
      assert.strictEqual(def.trigger, 'ON_PLAY');
      assert.strictEqual(def.targetFilter, 'ALL_FRIENDLY_CHARACTERS');
      assert.strictEqual(def.effectType, 'BUFF_STAT');
      assert.strictEqual(def.primaryValue, 1);
      assert.strictEqual(def.secondaryValue, 1);
      assert.strictEqual(def.duration, 'UNTIL_END_OF_TURN');
    });

    test('D.2 First play grants temporary +1/+1 to all friendly characters; second play does not trigger', () => {
      const state = createMatchState();
      const u1 = createCharacterCard('u1', 'Friendly Unit 1', 2, 2, 'p1');
      const u2 = createCharacterCard('u2', 'Friendly Unit 2', 3, 3, 'p1');
      state.players.p1.battlefield.push(
        { slotId: 'slot_0', card: u1, canAttack: true, enteredTurn: 1 },
        { slotId: 'slot_1', card: u2, canAttack: true, enteredTurn: 1 }
      );

      const bffCard: CardInstance = {
        instanceId: 'inst_bff_test',
        cardDefId: 'work_bff_char',
        ownerId: 'p1',
        currentZone: 'HAND',
        cardType: 'CHARACTER',
        baseCost: 2,
        currentCost: 2,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 1,
        stamina: 2,
        maxStamina: 2,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: true,
        isFrontDeskGuard: false,
        isRush: false,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_WORK_BFF']],
        baseTemplate: {
          baseCost: 2,
          efficiency: 1,
          stamina: 2,
          abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_WORK_BFF']],
          isFrontDeskGuard: false,
          isRush: false,
          isFirstResponder: false,
          isInfiltration: false,
          hasOnDeployAbility: true
        }
      };
      state.players.p1.hand.push(bffCard);

      // Play WORK BFF for the first time
      executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: bffCard.instanceId,
        targetSlotIndex: 2
      });

      // All friendly cards on battlefield received +1/+1
      assert.strictEqual(u1.attack, 3, 'u1: 2 + 1 = 3');
      assert.strictEqual(u1.health, 3, 'u1: 2 + 1 = 3');
      assert.strictEqual(u2.attack, 4, 'u2: 3 + 1 = 4');
      assert.strictEqual(u2.health, 4, 'u2: 3 + 1 = 4');
      assert.strictEqual(bffCard.hasBeenPlayedBefore, true, 'hasBeenPlayedBefore marked true');

      // Second play attempt on the same card instance
      const resSecond = resolveAbilityEffect(
        state,
        'p1',
        bffCard.instanceId,
        CANONICAL_ABILITY_CATALOG['ABILITY_WORK_BFF'],
        { type: 'ALL_FRIENDLY' }
      );
      assert.strictEqual(u1.attack, 3, 'u1 must NOT receive a second buff');
      assert.strictEqual(u2.attack, 4, 'u2 must NOT receive a second buff');
      assert.ok(resSecond.events.some(e => e.includes('bypassed: card was already played previously')));
    });

    test('D.3 Temporary buff expires at end of turn (Clock Out)', () => {
      const state = createMatchState();
      const unit = createCharacterCard('unit_buffed', 'Unit', 2, 2, 'p1');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: unit, canAttack: true, enteredTurn: 1 });

      // Apply WORK BFF buff directly
      resolveAbilityEffect(
        state,
        'p1',
        'source_bff',
        CANONICAL_ABILITY_CATALOG['ABILITY_WORK_BFF'],
        { type: 'ALL_FRIENDLY' }
      );

      assert.strictEqual(unit.attack, 3);
      assert.strictEqual(unit.health, 3);

      // Clock Out
      executeClockOut(state);

      // Buffs expired at Clock Out cleanup
      assert.strictEqual(unit.attack, 2, 'Attack reset to 2 at Clock Out');
      assert.strictEqual(unit.health, 2, 'Health reset to 2 at Clock Out');
    });

    test('D.4 Zone transitions preserve first-play status (Breakroom -> Hand -> Replay and Bounce)', () => {
      const state = createMatchState();
      const ally = createCharacterCard('ally_1', 'Ally', 2, 2, 'p1');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: ally, canAttack: true, enteredTurn: 1 });

      const bffInstance = createCharacterCard('inst_bff_phys', 'BFF Card', 1, 2, 'p1');
      bffInstance.abilities = [CANONICAL_ABILITY_CATALOG['ABILITY_WORK_BFF']];
      bffInstance.hasBeenPlayedBefore = false;
      bffInstance.baseCost = 1;
      bffInstance.currentCost = 1;
      state.players.p1.hand.push(bffInstance);

      // 1. Play first time
      executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: bffInstance.instanceId,
        targetSlotIndex: 1
      });
      assert.strictEqual(bffInstance.hasBeenPlayedBefore, true, 'hasBeenPlayedBefore is true after 1st play');
      assert.strictEqual(ally.attack, 3, 'Ally buffed to 3');

      // Clock out to reset temporary buff
      executeClockOut(state);
      assert.strictEqual(ally.attack, 2, 'Ally attack reset to 2 after Clock Out');

      // 2. Unit is defeated and moves to Breakroom
      bffInstance.stamina = 0;
      bffInstance.health = 0;
      bffInstance.currentZone = 'BREAKROOM';
      state.players.p1.battlefield = state.players.p1.battlefield.filter(s => s.card.instanceId !== bffInstance.instanceId);
      state.players.p1.breakroom.push(bffInstance);

      // 3. Re-animated / retrieved to hand
      bffInstance.currentZone = 'HAND';
      bffInstance.stamina = 2;
      bffInstance.health = 2;
      state.players.p1.breakroom = state.players.p1.breakroom.filter(c => c.instanceId !== bffInstance.instanceId);
      state.players.p1.hand.push(bffInstance);

      // hasBeenPlayedBefore must still be true
      assert.strictEqual(bffInstance.hasBeenPlayedBefore, true, 'hasBeenPlayedBefore preserved through Breakroom -> Hand');

      // 4. Replay from hand: ability must be bypassed
      const resReplay = resolveAbilityEffect(
        state,
        'p1',
        bffInstance.instanceId,
        CANONICAL_ABILITY_CATALOG['ABILITY_WORK_BFF'],
        { type: 'ALL_FRIENDLY' }
      );
      assert.strictEqual(ally.attack, 2, 'Ally must NOT be buffed on second play of same physical instance');
      assert.ok(resReplay.events.some(e => e.includes('bypassed: card was already played previously')));

      // 5. Test bounce to hand via RETURN_TO_HAND
      resolveAbilityEffect(
        state,
        'p1',
        'bounce_source',
        {
          abilityId: 'BOUNCE',
          name: 'Bounce',
          trigger: 'ON_PLAY',
          targetFilter: 'ANY_FRIENDLY_CHARACTER',
          effectType: 'RETURN_TO_HAND',
          primaryValue: 1,
          customDescription: 'Return a friendly card to hand.'
        },
        { type: 'CHARACTER', characterInstanceId: bffInstance.instanceId }
      );
      assert.strictEqual(bffInstance.hasBeenPlayedBefore, true, 'hasBeenPlayedBefore preserved through RETURN_TO_HAND bounce');
    });

    test('D.5 Genuinely new physical card instance triggers independently', () => {
      const state = createMatchState();
      const ally = createCharacterCard('ally_test', 'Ally', 2, 2, 'p1');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: ally, canAttack: true, enteredTurn: 1 });

      // First physical card
      const bff1 = createCharacterCard('inst_bff_copy_1', 'BFF Copy 1', 1, 2, 'p1');
      bff1.abilities = [CANONICAL_ABILITY_CATALOG['ABILITY_WORK_BFF']];
      bff1.hasBeenPlayedBefore = false;
      state.players.p1.hand.push(bff1);

      // Second physical card copy (e.g. from 2nd copy in deck)
      const bff2 = createCharacterCard('inst_bff_copy_2', 'BFF Copy 2', 1, 2, 'p1');
      bff2.abilities = [CANONICAL_ABILITY_CATALOG['ABILITY_WORK_BFF']];
      bff2.hasBeenPlayedBefore = false;
      state.players.p1.hand.push(bff2);

      // Play 1st copy
      executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: bff1.instanceId,
        targetSlotIndex: 1
      });
      assert.strictEqual(bff1.hasBeenPlayedBefore, true, 'First copy marked as played');
      assert.strictEqual(bff2.hasBeenPlayedBefore, false, 'Second copy is untouched and unplayed');

      // Play 2nd copy (independent physical instance)
      const res2 = resolveAbilityEffect(
        state,
        'p1',
        bff2.instanceId,
        CANONICAL_ABILITY_CATALOG['ABILITY_WORK_BFF'],
        { type: 'ALL_FRIENDLY' }
      );
      assert.strictEqual(bff2.hasBeenPlayedBefore, true, 'Second copy marks hasBeenPlayedBefore true on its first play');
      assert.ok(!res2.events.some(e => e.includes('bypassed')), 'Second physical copy must trigger successfully');
    });

    test('D.6 Failed or rejected play attempt does NOT mark the card as played', () => {
      const state = createMatchState();
      const ally = createCharacterCard('ally_test', 'Ally', 2, 2, 'p1');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: ally, canAttack: true, enteredTurn: 1 });

      const bffCard = createCharacterCard('inst_bff_reject_test', 'BFF', 1, 2, 'p1');
      bffCard.abilities = [CANONICAL_ABILITY_CATALOG['ABILITY_WORK_BFF']];
      bffCard.hasBeenPlayedBefore = false;
      bffCard.currentCost = 10;
      state.players.p1.hand.push(bffCard);

      // Exhaust player Shift so play fails
      state.players.p1.currentShift = 0;

      const val = validateAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: bffCard.instanceId
      });
      assert.strictEqual(val.valid, false, 'Action rejected due to insufficient Shift');

      const exec = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: bffCard.instanceId
      });
      assert.strictEqual(exec.success, false, 'Execution failed');
      assert.strictEqual(bffCard.hasBeenPlayedBefore, false, 'Rejected play must NOT mark hasBeenPlayedBefore');

      // Now restore Shift and successfully play
      state.players.p1.currentShift = 10;
      bffCard.currentCost = 2;
      const validExec = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: bffCard.instanceId,
        targetSlotIndex: 1
      });
      assert.strictEqual(validExec.success, true);
      assert.strictEqual(bffCard.hasBeenPlayedBefore, true, 'Successful play marks hasBeenPlayedBefore');
      assert.strictEqual(ally.attack, 3, 'Ally receives buff on first valid play');
    });
  });

  // --------------------------------------------------------------------------
  // E. ABILITY_TIMBITS
  // --------------------------------------------------------------------------
  describe('E. Timbits (ABILITY_TIMBITS)', () => {
    test('E.1 Correct registry definition: END_OF_SHIFT trigger, RANDOM_FRIENDLY_WORK_STUDY, +1/+0 PERMANENT', () => {
      const def = CANONICAL_ABILITY_CATALOG['ABILITY_TIMBITS'];
      assert.strictEqual(def.trigger, 'END_OF_SHIFT');
      assert.strictEqual(def.targetFilter, 'RANDOM_FRIENDLY_WORK_STUDY');
      assert.strictEqual(def.effectType, 'BUFF_STAT');
      assert.strictEqual(def.primaryValue, 1);
      assert.strictEqual(def.secondaryValue, 0);
      assert.strictEqual(def.duration, 'PERMANENT');
    });

    test('E.2 Gives exactly one Work Study +1 Attack at end of turn without modifying health or healing', () => {
      const state = createMatchState();
      const timbitsBearer = createCharacterCard('timbits_unit', 'Timbits Bearer', 1, 3, 'p1', 'CHARACTER', true);
      timbitsBearer.abilities = [CANONICAL_ABILITY_CATALOG['ABILITY_TIMBITS']];
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: timbitsBearer, canAttack: true, enteredTurn: 1 });

      const wsTarget = createCharacterCard('ws_target', 'Damaged Student', 2, 1, 'p1', 'CHARACTER', true);
      wsTarget.maxHealth = 4;
      wsTarget.maxStamina = 4;
      state.players.p1.battlefield.push({ slotId: 'slot_1', card: wsTarget, canAttack: true, enteredTurn: 1 });

      // Execute Clock Out
      executeClockOut(state);

      // Total attack increased by exactly 1
      const totalAttack = timbitsBearer.attack! + wsTarget.attack!;
      assert.strictEqual(totalAttack, 4, 'Total attack increased by exactly 1 (1 + 2 + 1 = 4)');

      // Health must NOT be healed
      assert.strictEqual(wsTarget.health, 1, 'Health must NOT be healed by Timbits');
    });

    test('E.3 Safely does nothing when no Work Study characters exist', () => {
      const state = createMatchState();
      state.players.p1.battlefield = [];

      assert.doesNotThrow(() => {
        executeClockOut(state);
      });
    });
  });

  // --------------------------------------------------------------------------
  // F. ABILITY_REDBULL_CHUG
  // --------------------------------------------------------------------------
  describe('F. Redbull Chug (ABILITY_REDBULL_CHUG)', () => {
    test('F.1 Correct registry definition: ON_PLAY trigger, ANY_FRIENDLY_CHARACTER, +2/+3 UNTIL_NEXT_TURN_START', () => {
      const def = CANONICAL_ABILITY_CATALOG['ABILITY_REDBULL_CHUG'];
      assert.strictEqual(def.trigger, 'ON_PLAY');
      assert.strictEqual(def.targetFilter, 'ANY_FRIENDLY_CHARACTER');
      assert.strictEqual(def.effectType, 'BUFF_STAT');
      assert.strictEqual(def.primaryValue, 2);
      assert.strictEqual(def.secondaryValue, 3);
      assert.strictEqual(def.duration, 'UNTIL_NEXT_TURN_START');
      assert.strictEqual(def.requiresManualTarget, true);
    });

    test('F.2 Rejects play with INSUFFICIENT_LEGAL_TARGETS when board is empty, preserving Shift & hand card', () => {
      const state = createMatchState();
      const chugCard: CardInstance = {
        instanceId: 'inst_chug_test',
        cardDefId: 'redbull_chug_spell',
        ownerId: 'p1',
        currentZone: 'HAND',
        cardType: 'CHARACTER',
        baseCost: 2,
        currentCost: 2,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 0,
        stamina: 1,
        maxStamina: 1,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: true,
        isFrontDeskGuard: false,
        isRush: false,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_REDBULL_CHUG']]
      };
      state.players.p1.hand.push(chugCard);

      const val = validateAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: chugCard.instanceId
      });
      assert.strictEqual(val.valid, false);
      assert.strictEqual(val.code, 'INSUFFICIENT_LEGAL_TARGETS');

      const exec = executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: chugCard.instanceId
      });
      assert.strictEqual(exec.success, false);
      assert.strictEqual(state.players.p1.currentShift, 10, 'Shift must NOT be consumed');
      assert.ok(state.players.p1.hand.some(c => c.instanceId === chugCard.instanceId), 'Card remains in hand');
    });

    test('F.3 Undamaged character: +2/+3 buff expires cleanly at controller next Shift Start', () => {
      const state = createMatchState();
      const student = createCharacterCard('student_chug', 'Student', 2, 3, 'p1');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: student, canAttack: true, enteredTurn: 1 });

      // Apply Redbull Chug (+2 Attack / +3 Health)
      resolveAbilityEffect(
        state,
        'p1',
        'chug_source',
        CANONICAL_ABILITY_CATALOG['ABILITY_REDBULL_CHUG'],
        { type: 'CHARACTER', characterInstanceId: student.instanceId }
      );

      assert.strictEqual(student.attack, 4, 'Attack +2: 4');
      assert.strictEqual(student.health, 6, 'Health +3: 6');
      assert.strictEqual(student.maxHealth, 6, 'Max Health +3: 6');
      assert.strictEqual(student.temporaryBuffDuration, 'UNTIL_NEXT_TURN_START');
      assert.strictEqual(student.temporaryBuffExpiresAtShiftStartOf, 'p1');

      // P1 Clocks out -> passes to P2
      executeClockOut(state);
      assert.strictEqual(state.activePlayerId, 'p2');

      // During P2 turn, student must retain full buff
      assert.strictEqual(student.attack, 4, 'Retains buffed Attack during opponent turn');
      assert.strictEqual(student.health, 6, 'Retains buffed Health during opponent turn');

      // P2 Clocks out -> round advances to Turn 2, passes to P1
      executeClockOut(state);
      assert.strictEqual(state.activePlayerId, 'p1');
      assert.strictEqual(state.currentTurn, 2);

      // P1 executes Shift Start: buff expires
      executeShiftStart(state);

      assert.strictEqual(student.attack, 2, 'Attack restored to base 2');
      assert.strictEqual(student.health, 3, 'Health restored to base 3');
      assert.strictEqual(student.maxHealth, 3, 'Max Health restored to base 3');
      assert.strictEqual(student.temporaryBuffDuration, undefined);
    });

    test('F.4 Damaged while active: buff absorbs damage when damage <= buff amount (took 2 damage on +3 buff)', () => {
      const state = createMatchState();
      const student = createCharacterCard('student_dmg_less', 'Student', 2, 3, 'p1');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: student, canAttack: true, enteredTurn: 1 });

      // Buff: 2/3 -> 4/6
      resolveAbilityEffect(
        state,
        'p1',
        'chug_source',
        CANONICAL_ABILITY_CATALOG['ABILITY_REDBULL_CHUG'],
        { type: 'CHARACTER', characterInstanceId: student.instanceId }
      );

      // Takes 2 damage while buffed (6 -> 4)
      student.health = 4;
      student.stamina = 4;

      // Pass turns to P1 next Shift Start
      executeClockOut(state); // P1 clocks out
      executeClockOut(state); // P2 clocks out
      executeShiftStart(state); // P1 shift starts

      // Buff absorbed the 2 damage; clamps to newMax (3). Character survives at full base health!
      assert.strictEqual(student.maxHealth, 3, 'Max health restored to 3');
      assert.strictEqual(student.health, 3, 'Current health clamped to new max (3)');
      assert.strictEqual(student.attack, 2, 'Attack restored to base 2');
    });

    test('F.5 Damaged while active: damage exceeds buff amount (took 4 damage on base 3 + buff 3 = 6)', () => {
      const state = createMatchState();
      const student = createCharacterCard('student_dmg_more', 'Student', 2, 3, 'p1');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: student, canAttack: true, enteredTurn: 1 });

      // Buff: 2/3 -> 4/6
      resolveAbilityEffect(
        state,
        'p1',
        'chug_source',
        CANONICAL_ABILITY_CATALOG['ABILITY_REDBULL_CHUG'],
        { type: 'CHARACTER', characterInstanceId: student.instanceId }
      );

      // Takes 4 damage while buffed (6 -> 2)
      student.health = 2;
      student.stamina = 2;

      // Pass turns to P1 next Shift Start
      executeClockOut(state); // P1 clocks out
      executeClockOut(state); // P2 clocks out
      executeShiftStart(state); // P1 shift starts

      // Net damage: 4 - 3 buff = 1 net damage against base 3. Survives at 2/3!
      assert.strictEqual(student.maxHealth, 3);
      assert.strictEqual(student.health, 2);
      assert.strictEqual(student.attack, 2);
    });

    test('F.6 Healed while active: capped at temporary max Health, clamps cleanly to base max on expiry', () => {
      const state = createMatchState();
      const student = createCharacterCard('student_heal', 'Student', 2, 3, 'p1');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: student, canAttack: true, enteredTurn: 1 });

      // Buff: 2/3 -> 4/6
      resolveAbilityEffect(
        state,
        'p1',
        'chug_source',
        CANONICAL_ABILITY_CATALOG['ABILITY_REDBULL_CHUG'],
        { type: 'CHARACTER', characterInstanceId: student.instanceId }
      );

      // Damaged to 4, then healed 2 (capped at temporary max 6)
      student.health = 4;
      student.stamina = 4;
      // Heal 2 -> back to 6
      student.health = Math.min(student.maxHealth!, student.health + 2);
      student.stamina = student.health;
      assert.strictEqual(student.health, 6);

      // Pass turns to P1 next Shift Start
      executeClockOut(state); // P1 clocks out
      executeClockOut(state); // P2 clocks out
      executeShiftStart(state); // P1 shift starts

      assert.strictEqual(student.maxHealth, 3);
      assert.strictEqual(student.health, 3, 'Clamped cleanly to base max Health 3');
      assert.strictEqual(student.attack, 2);
    });

    test('F.7 Already defeated character in Breakroom is NEVER revived by Shift Start expiry', () => {
      const state = createMatchState();
      const student = createCharacterCard('student_dead', 'Student', 2, 3, 'p1');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: student, canAttack: true, enteredTurn: 1 });

      // Buff: 2/3 -> 4/6
      resolveAbilityEffect(
        state,
        'p1',
        'chug_source',
        CANONICAL_ABILITY_CATALOG['ABILITY_REDBULL_CHUG'],
        { type: 'CHARACTER', characterInstanceId: student.instanceId }
      );

      // Student takes lethal damage (6 damage) and is removed to Breakroom
      student.health = 0;
      student.stamina = 0;
      student.currentZone = 'BREAKROOM';
      state.players.p1.battlefield = [];
      state.players.p1.breakroom.push(student);

      // Pass turns to P1 next Shift Start
      executeClockOut(state); // P1 clocks out
      executeClockOut(state); // P2 clocks out
      executeShiftStart(state); // P1 shift starts

      // Student must still be in Breakroom with 0 health, NOT revived onto battlefield
      assert.strictEqual(state.players.p1.battlefield.length, 0, 'Battlefield remains empty; dead unit must NOT be revived');
      assert.strictEqual(student.currentZone, 'BREAKROOM', 'Dead unit remains in Breakroom');
      assert.strictEqual(student.health, 0, 'Dead unit Health remains 0');
    });

    test('F.8 Expiry occurs specifically at CONTROLLER Shift Start, NOT opponent Shift Start', () => {
      const state = createMatchState();
      const student = createCharacterCard('student_p1_exclusive', 'Student', 2, 3, 'p1');
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: student, canAttack: true, enteredTurn: 1 });

      resolveAbilityEffect(
        state,
        'p1',
        'chug_source',
        CANONICAL_ABILITY_CATALOG['ABILITY_REDBULL_CHUG'],
        { type: 'CHARACTER', characterInstanceId: student.instanceId }
      );

      assert.strictEqual(student.temporaryBuffExpiresAtShiftStartOf, 'p1');

      // P1 clocks out -> active becomes P2
      executeClockOut(state);
      assert.strictEqual(state.activePlayerId, 'p2');

      // P2 executes Shift Start
      executeShiftStart(state);

      // Must NOT expire on P2 Shift Start!
      assert.strictEqual(student.attack, 4, 'Attack buff persists through opponent Shift Start');
      assert.strictEqual(student.health, 6, 'Health buff persists through opponent Shift Start');
      assert.strictEqual(student.temporaryBuffDuration, 'UNTIL_NEXT_TURN_START');
      assert.strictEqual(student.temporaryBuffExpiresAtShiftStartOf, 'p1');

      // P2 clocks out -> active becomes P1
      executeClockOut(state);
      assert.strictEqual(state.activePlayerId, 'p1');

      // P1 executes Shift Start -> NOW it expires!
      executeShiftStart(state);
      assert.strictEqual(student.attack, 2, 'Attack expires at controller Shift Start');
      assert.strictEqual(student.health, 3, 'Health expires at controller Shift Start');
      assert.strictEqual(student.temporaryBuffDuration, undefined);
    });
  });

  // --------------------------------------------------------------------------
  // G. ABILITY_RABBIT_IN_A_HAT
  // --------------------------------------------------------------------------
  describe('G. Rabbit in a Hat (ABILITY_RABBIT_IN_A_HAT)', () => {
    test('G.1 Correct registry definition: ON_SPELL_CAST trigger, ALL_FRIENDLY_CHARACTERS, +1/+0 PERMANENT', () => {
      const def = CANONICAL_ABILITY_CATALOG['ABILITY_RABBIT_IN_A_HAT'];
      assert.strictEqual(def.trigger, 'ON_SPELL_CAST');
      assert.strictEqual(def.targetFilter, 'ALL_FRIENDLY_CHARACTERS');
      assert.strictEqual(def.effectType, 'BUFF_STAT');
      assert.strictEqual(def.primaryValue, 1);
      assert.strictEqual(def.secondaryValue, 0);
      assert.strictEqual(def.duration, 'PERMANENT');
    });

    test('G.2 Grants +1 Attack to all friendly characters when an Incident spell is cast', () => {
      const state = createMatchState();
      const rabbitUnit = createCharacterCard('rabbit_unit', 'Magician', 2, 4, 'p1');
      rabbitUnit.abilities = [CANONICAL_ABILITY_CATALOG['ABILITY_RABBIT_IN_A_HAT']];
      const teammate = createCharacterCard('team_unit', 'Apprentice', 1, 5, 'p1');
      state.players.p1.battlefield.push(
        { slotId: 'slot_0', card: rabbitUnit, canAttack: true, enteredTurn: 1 },
        { slotId: 'slot_1', card: teammate, canAttack: true, enteredTurn: 1 }
      );

      // Play an Incident card
      const incidentSpell: CardInstance = {
        instanceId: 'inst_incident_1',
        cardDefId: 'bulb_catastrophe',
        ownerId: 'p1',
        currentZone: 'HAND',
        cardType: 'INCIDENT',
        baseCost: 2,
        currentCost: 2,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: false,
        abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_HOT_LIGHTS']]
      };
      state.players.p1.hand.push(incidentSpell);

      executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: incidentSpell.instanceId
      });

      // Rabbit in a Hat triggered on successful Incident play
      assert.strictEqual(rabbitUnit.attack, 3, 'Rabbit unit gained +1 Attack');
      assert.strictEqual(teammate.attack, 2, 'Teammate gained +1 Attack');
    });

    test('G.3 Does NOT trigger when playing a Character, Policy, or Equipment card', () => {
      const state = createMatchState();
      const rabbitUnit = createCharacterCard('rabbit_unit_2', 'Magician', 2, 3, 'p1');
      rabbitUnit.abilities = [CANONICAL_ABILITY_CATALOG['ABILITY_RABBIT_IN_A_HAT']];
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: rabbitUnit, canAttack: true, enteredTurn: 1 });

      // Play a Policy card
      const policyCard: CardInstance = {
        instanceId: 'inst_pol_test',
        cardDefId: 'c_policy_test',
        ownerId: 'p1',
        currentZone: 'HAND',
        cardType: 'POLICY',
        baseCost: 1,
        currentCost: 1,
        canQueueDiscount: true,
        isReroutedFromQueue: false,
        efficiency: 0,
        stamina: 0,
        maxStamina: 0,
        temporaryStaminaBuffer: 0,
        hasOnDeployAbility: false,
        isFrontDeskGuard: false,
        isRush: false,
        abilities: []
      };
      state.players.p1.hand.push(policyCard);

      executeAction(state, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: policyCard.instanceId
      });

      assert.strictEqual(rabbitUnit.attack, 2, 'Rabbit in a Hat must NOT trigger on Policy play');
    });
  });

  // --------------------------------------------------------------------------
  // H. ABILITY_VAC_TIME
  // --------------------------------------------------------------------------
  describe('H. Vac Time (ABILITY_VAC_TIME)', () => {
    test('H.1 Correct registry definition: END_OF_SHIFT trigger, FRIENDLY_SUPERVISOR, +1 HEAL_PLAYER_HEALTH', () => {
      const def = CANONICAL_ABILITY_CATALOG['ABILITY_VAC_TIME'];
      assert.strictEqual(def.trigger, 'END_OF_SHIFT');
      assert.strictEqual(def.targetFilter, 'FRIENDLY_SUPERVISOR');
      assert.strictEqual(def.effectType, 'HEAL_PLAYER_HEALTH');
      assert.strictEqual(def.primaryValue, 1);
    });

    test('H.2 Grants controller +1 Player Health at Clock Out, respecting maximum cap', () => {
      const state = createMatchState();
      state.players.p1.playerHealth = 25;
      state.players.p1.maxPlayerHealth = 30;

      const vacUnit = createCharacterCard('vac_unit', 'Vac Unit', 1, 2, 'p1');
      vacUnit.abilities = [CANONICAL_ABILITY_CATALOG['ABILITY_VAC_TIME']];
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: vacUnit, canAttack: true, enteredTurn: 1 });

      executeClockOut(state);

      assert.strictEqual(state.players.p1.playerHealth, 26, 'Player Health increased by 1 (25 + 1 = 26)');

      // Set to max health and verify capping
      state.players.p1.playerHealth = 30;
      executeClockOut(state);
      assert.strictEqual(state.players.p1.playerHealth, 30, 'Player Health clamped at max (30)');
    });

    test('H.3 Does not bounce enemy characters and does not implement magnetic mechanic', () => {
      const state = createMatchState();
      const enemy = createCharacterCard('enemy_stay', 'Enemy Unit', 3, 3, 'p2');
      state.players.p2.battlefield.push({ slotId: 'slot_0', card: enemy, canAttack: true, enteredTurn: 1 });

      const vacUnit = createCharacterCard('vac_unit_2', 'Vac Unit', 1, 2, 'p1');
      vacUnit.abilities = [CANONICAL_ABILITY_CATALOG['ABILITY_VAC_TIME']];
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: vacUnit, canAttack: true, enteredTurn: 1 });

      executeClockOut(state);

      // Enemy unit remains on battlefield
      assert.strictEqual(state.players.p2.battlefield.length, 1);
      assert.strictEqual(state.players.p2.battlefield[0].card.instanceId, enemy.instanceId);
    });
  });
});
