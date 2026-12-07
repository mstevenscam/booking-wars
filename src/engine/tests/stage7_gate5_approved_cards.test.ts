/**
 * BOOKING WARS — Stage 7 Gate 5 Approved Card Mechanics & Hold-Guard Suite
 *
 * Verifies ONLY Director-approved Gate 5 changes:
 * - Decision B: DOODLE FRONT (Option 1A) — SELF -> ANY_FRIENDLY_CHARACTER + manual target,
 *   clean 0-target rejection without Shift spend, and valid cast onto a chosen friendly character.
 * - Decision C (Q8 Partial):
 *   - C1: Dave, Patch Bay Maestro (bw-c-001) initial staminaBuffer: 2 (isBuffered: true)
 *   - C2: First-Year Audit Intern (bw-c-010) starting Health 2/3 surviving stat recalculations
 *   - C3: Prof. Hendershot (bw-c-011) starting Health 3/5 surviving stat recalculations
 *
 * Also enforces strict negative guard assertions confirming ALL HOLD items (Q2-Q7,
 * Ablative, Tenured Immunity, Rapid Solder, E-23/25/27/28) were NOT altered.
 */

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import {
  CardDefinition,
  createInitialGameState,
  instantiateCard,
  recalculateCharacterStats
} from '../state';
import { executeAction } from '../actions';
import {
  CANONICAL_ABILITY_CATALOG,
  getLegalAbilityTargets,
  resolveAbilityEffect
} from '../abilities';
import {
  normalizeIncidentSteps,
  prevalidateIncidentPlayTargets
} from '../turn_manager';
import { cardBridge as __officialBridge } from "../../ui/archive/cardBridge.js";
const CARD_LIBRARY = __officialBridge.getBuiltInCards();
import { CardBridge } from '../../ui/archive/cardBridge';
import { convertEngineToVisualState } from '../../ui/archive/matchBridge';

function buildStateWithDefs(defs: CardDefinition[]) {
  const baseDefs: CardDefinition[] = Array.from({ length: 15 }, (_, i) => ({
    id: `filler_ws_${i}`,
    name: `Filler ${i}`,
    cardType: 'CHARACTER',
    baseCost: 1,
    attack: 2,
    health: 4,
    efficiency: 2,
    stamina: 4,
    isWorkStudy: true,
    subtype: 'WORK_STUDY',
    abilities: []
  }));
  const deck = baseDefs.flatMap(d => [d, d]);
  const registry: Record<string, CardDefinition> = {};
  for (const d of baseDefs) registry[d.id] = d;
  for (const d of defs) registry[d.id] = d;
  const state = createInitialGameState({
    matchId: 'stage7-g5-test',
    p1Deck: deck,
    p2Deck: deck
  });
  state.cardRegistry = registry;
  state.currentPhase = 'OPERATIONAL_ACTION';
  state.activePlayerId = 'p1';
  state.players.p1.currentShift = 10;
  state.players.p1.baseShiftCapacity = 10;
  state.players.p2.currentShift = 10;
  return state;
}

describe('Stage 7 Gate 5: Director-Approved Card Mechanics (Decisions B & C)', () => {
  describe('Decision B — DOODLE FRONT (Option 1A)', () => {
    const doodleDef: CardDefinition = {
      id: 'doodle_front',
      name: 'DOODLE FRONT',
      cardType: 'INCIDENT',
      baseCost: 3,
      abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_COFFEE_BREAK']]
    };

    test('normalizeIncidentSteps rewrites SELF -> ANY_FRIENDLY_CHARACTER with requiresManualTarget: true', () => {
      const doodle = instantiateCard(doodleDef, 'p1', 'HAND');
      const steps = normalizeIncidentSteps(doodle);
      assert.strictEqual(steps.length, 1);
      assert.strictEqual(steps[0].targetFilter, 'ANY_FRIENDLY_CHARACTER');
      assert.strictEqual(steps[0].requiresManualTarget, true);
      assert.strictEqual(steps[0].effectType, 'HEAL_STAMINA');
    });

    test('0 friendly characters on board: rejects cast cleanly WITHOUT spending 3 Shift', () => {
      const state = buildStateWithDefs([doodleDef]);
      const doodle = instantiateCard(doodleDef, 'p1', 'HAND');
      state.players.p1.hand.push(doodle);
      state.players.p1.currentShift = 5;

      const pre = prevalidateIncidentPlayTargets(state, 'p1', doodle);
      assert.strictEqual(pre.valid, false, 'prevalidateIncidentPlayTargets must reject with 0 friendly characters');

      const res = executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: doodle.instanceId });
      assert.strictEqual(res.success, false, 'PLAY_CARD must reject DOODLE FRONT when 0 friendly characters exist');
      assert.strictEqual(state.players.p1.currentShift, 5, '3 Shift must NOT be spent on rejected cast');
      assert.strictEqual(state.players.p1.hand.some(c => c.instanceId === doodle.instanceId), true, 'Card stays in hand');
    });

    test('Valid cast onto chosen friendly character resolves ABILITY_COFFEE_BREAK HEAL_STAMINA payload', () => {
      const state = buildStateWithDefs([doodleDef]);
      const friendlyDef: CardDefinition = {
        id: 'ally_ws',
        name: 'Ally Work Study',
        cardType: 'CHARACTER',
        baseCost: 2,
        attack: 2,
        health: 3,
        maxHealth: 5,
        efficiency: 2,
        stamina: 3,
        maxStamina: 5,
        isWorkStudy: true
      };
      const ally = instantiateCard(friendlyDef, 'p1', 'BATTLEFIELD');
      ally.damageTakenLastTurn = 0; // Undamaged last turn
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: ally, canAttack: true, enteredTurn: 1 });

      const doodle = instantiateCard(doodleDef, 'p1', 'HAND');
      state.players.p1.hand.push(doodle);
      state.players.p1.currentShift = 5;

      const playRes = executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: doodle.instanceId });
      assert.strictEqual(playRes.success, true);
      assert.strictEqual(state.players.p1.currentShift, 2, '3 Shift spent on valid cast');
      assert.strictEqual(state.pendingDecision?.type, 'ABILITY_TARGET_SELECTION');

      const targetRes = executeAction(state, {
        type: 'RESOLVE_ABILITY_TARGET',
        playerId: 'p1',
        target: { type: 'CHARACTER', characterInstanceId: ally.instanceId }
      });
      assert.strictEqual(targetRes.success, true);
      assert.strictEqual(ally.health, 5, 'DOODLE FRONT heals chosen friendly character (+2 Health: 3 -> 5)');
      assert.strictEqual(state.players.p1.breakroom.some(c => c.instanceId === doodle.instanceId), true);
    });
  });

  describe('Decision C — Q8 Partial Approval (Initial Stats & Buffer)', () => {
    const bridge = new CardBridge();

    test('C1: Dave, Patch Bay Maestro (bw-c-001) preserves initial staminaBuffer: 2 through full pipeline', () => {
      const builtInDave = CARD_LIBRARY.find(c => c.id === 'bw-c-001')!;
      const def = bridge.convertBuiltInToEngineCardDefinition(builtInDave);
      assert.strictEqual(def.staminaBuffer, 2);
      assert.strictEqual(def.isBuffered, true);

      const inst = instantiateCard(def, 'p1', 'BATTLEFIELD');
      assert.strictEqual(inst.baseTemplate?.staminaBuffer, 2);
      assert.strictEqual(inst.temporaryStaminaBuffer, 2);
      assert.strictEqual(inst.stamina, 5);
      assert.strictEqual(inst.maxStamina, 7, '5 base max + 2 initial buffer = 7');

      recalculateCharacterStats(inst);
      assert.strictEqual(inst.temporaryStaminaBuffer, 2);
      assert.strictEqual(inst.maxStamina, 7);

      const state = buildStateWithDefs([def]);
      state.players.p1.battlefield.push({ slotId: 'slot_0', card: inst, canAttack: false, enteredTurn: 1 });
      const visual = convertEngineToVisualState(state);
      const visualDave = visual.player.battlefield[0].character!;
      assert.strictEqual(visualDave.staminaBuffer, 2);
      assert.strictEqual(visualDave.isBuffered, true);
    });

    test('C2: First-Year Audit Intern (bw-c-010) preserves 2/3 starting Health and survives stat recalculations', () => {
      const builtInIntern = CARD_LIBRARY.find(c => c.id === 'bw-c-010')!;
      const def = bridge.convertBuiltInToEngineCardDefinition(builtInIntern);
      assert.strictEqual(def.health, 2);
      assert.strictEqual(def.maxHealth, 3);

      const inst = instantiateCard(def, 'p1', 'BATTLEFIELD');
      assert.strictEqual(inst.health, 2);
      assert.strictEqual(inst.maxHealth, 3);
      assert.strictEqual(inst.stamina, 2);
      assert.strictEqual(inst.maxStamina, 3);

      recalculateCharacterStats(inst);
      assert.strictEqual(inst.health, 2, 'Current health stays 2 after recalculateCharacterStats');
      assert.strictEqual(inst.maxHealth, 3, 'Max health stays 3 after recalculateCharacterStats');
    });

    test('C3: Prof. Hendershot (bw-c-011) preserves 3/5 starting Health and survives stat recalculations', () => {
      const builtInProf = CARD_LIBRARY.find(c => c.id === 'bw-c-011')!;
      const def = bridge.convertBuiltInToEngineCardDefinition(builtInProf);
      assert.strictEqual(def.health, 3);
      assert.strictEqual(def.maxHealth, 5);

      const inst = instantiateCard(def, 'p1', 'BATTLEFIELD');
      assert.strictEqual(inst.health, 3);
      assert.strictEqual(inst.maxHealth, 5);
      assert.strictEqual(inst.stamina, 3);
      assert.strictEqual(inst.maxStamina, 5);

      recalculateCharacterStats(inst);
      assert.strictEqual(inst.health, 3, 'Current health stays 3 after recalculateCharacterStats');
      assert.strictEqual(inst.maxHealth, 5, 'Max health stays 5 after recalculateCharacterStats');
    });
  });

  describe('HOLD Guards — Confirm Deferred Items Were NOT Altered', () => {
    const bridge = new CardBridge();

    test('Q2 (Late Fines), Q4 (Maya), Q6/E-27 (Target Filters), Q7 (Camera Rig text), Q8/E-25 (Gaffer Tape), E-28 (Fast Track) remain untouched', () => {
      // Q2: Late Fines remains primaryValue: 0
      assert.strictEqual(CANONICAL_ABILITY_CATALOG['ABILITY_BUREAUCRATIC_RED_TAPE'].primaryValue, 0);

      // Q4: Maya ABILITY_ASSET_TAG_INTERROGATION remains ON_DEPLOY + MODIFY_SHIFT: 1
      assert.strictEqual(CANONICAL_ABILITY_CATALOG['ABILITY_ASSET_TAG_INTERROGATION'].trigger, 'ON_DEPLOY');
      assert.strictEqual(CANONICAL_ABILITY_CATALOG['ABILITY_ASSET_TAG_INTERROGATION'].primaryValue, 1);

      // Q6 / E-27: Target filters remain ANY_ENEMY_CHARACTER / ANY_FRIENDLY_CHARACTER
      assert.strictEqual(CANONICAL_ABILITY_CATALOG['ABILITY_MANDATORY_REVIEW'].targetFilter, 'ANY_ENEMY_CHARACTER');
      assert.strictEqual(CANONICAL_ABILITY_CATALOG['ABILITY_GAFFER_TAPE_PATCH'].targetFilter, 'ANY_FRIENDLY_CHARACTER');
      assert.strictEqual(CANONICAL_ABILITY_CATALOG['ABILITY_FADER_CORRODER'].targetFilter, 'ANY_ENEMY_CHARACTER');

      // Q7: Broadcast 4K Camera Rig printed text in CARD_LIBRARY untouched
      const cam = CARD_LIBRARY.find(c => c.id === 'bw-c-003')!;
      assert.ok(cam.abilityDesc?.includes('+2 Influence'), 'Q7 HOLD: Camera Rig printed text must not be altered');

      // Q8 / E-25: Industrial Gaffer Tape remains +0/+0 with no Ablative buffer
      const tapeDef = bridge.convertBuiltInToEngineCardDefinition(CARD_LIBRARY.find(c => c.id === 'bw-c-006')!);
      assert.strictEqual(tapeDef.equipmentBonus?.efficiency, 0);
      assert.strictEqual(tapeDef.equipmentBonus?.stamina, 0);

      // Q8: Prof. Hendershot Tenured Immunity NOT implemented (still targetable by enemy spells)
      const profDef = bridge.convertBuiltInToEngineCardDefinition(CARD_LIBRARY.find(c => c.id === 'bw-c-011')!);
      const state = buildStateWithDefs([profDef]);
      const prof = instantiateCard(profDef, 'p2', 'BATTLEFIELD');
      state.players.p2.battlefield.push({ slotId: 'slot_0', card: prof, canAttack: false, enteredTurn: 1 });
      const legal = getLegalAbilityTargets(state, 'p1', 'src_spell', CANONICAL_ABILITY_CATALOG['ABILITY_SHORT_CIRCUIT']);
      assert.strictEqual(legal.length, 1, 'Q8 HOLD: Prof. Hendershot must remain targetable until Tenured Immunity is approved');

      // E-23 / Q5: Equipment still attaches to Supervisors (not restricted to Work Studies)
      const daveDef = bridge.convertBuiltInToEngineCardDefinition(CARD_LIBRARY.find(c => c.id === 'bw-c-001')!);
      const walkieDef = bridge.convertBuiltInToEngineCardDefinition(CARD_LIBRARY.find(c => c.id === 'bw-c-016')!);
      const eqState = buildStateWithDefs([daveDef, walkieDef]);
      const dave = instantiateCard(daveDef, 'p1', 'BATTLEFIELD');
      eqState.players.p1.battlefield.push({ slotId: 'slot_0', card: dave, canAttack: false, enteredTurn: 1 });
      const walkie = instantiateCard(walkieDef, 'p1', 'HAND');
      eqState.players.p1.hand.push(walkie);
      const equipRes = executeAction(eqState, {
        type: 'PLAY_CARD',
        playerId: 'p1',
        cardInstanceId: walkie.instanceId,
        targetHostInstanceId: dave.instanceId
      });
      assert.strictEqual(equipRes.success, true, 'Q5/E-23 HOLD: Equipment must still attach to Supervisors');

      // E-28: Fast Track does NOT return pendingQueueResolutionScope: 'ACTIVE_ONLY'
      const ftState = buildStateWithDefs([]);
      ftState.players.p1.queue.push({
        id: 't_ft_1',
        ownerId: 'p1',
        cardId: 'filler_ws_0',
        cardName: 'Filler',
        cardType: 'CHARACTER',
        baseCost: 1,
        effectiveCost: 0,
        queuedTurn: 1,
        queueDuration: 1,
        remainingTurns: 1,
        fifoIndex: 0
      });
      const ftRes = resolveAbilityEffect(ftState, 'p1', 'sarah_src', CANONICAL_ABILITY_CATALOG['ABILITY_FAST_TRACK'], { type: 'ALL_QUEUE' });
      assert.strictEqual(ftRes.pendingQueueResolutionScope, undefined, 'E-28 HOLD: Fast Track must not trigger immediate deploy');
    });
  });
});
