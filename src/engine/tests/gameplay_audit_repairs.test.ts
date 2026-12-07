/**
 * Priority 4A: Engine & Bridge gameplay audit repairs — regression tests (real execution).
 */
import { describe, test } from 'node:test';
import assert from 'node:assert';
import {
  createInitialGameState,
  instantiateCard,
  recalculateCharacterStats,
  GameState,
  CardDefinition
} from '../state.js';
import { executeShiftStart, executeClockOut } from '../turn_manager.js';
import { executeAction } from '../actions.js';
import { CANONICAL_ABILITY_CATALOG } from '../abilities.js';
import { validateImportedCard } from '../card_importer.js';
import { convertEngineToVisualState, LiveGameController } from '../../ui/archive/matchBridge.js';
import { CardBridge, cardBridge } from '../../ui/archive/cardBridge.js';
const CARD_LIBRARY = cardBridge.getBuiltInCards();

function charDef(id: string, atk = 2, hp = 3): CardDefinition {
  return {
    id, name: `Worker ${id}`, cardType: 'CHARACTER', baseCost: 2,
    attack: atk, health: hp, efficiency: atk, stamina: hp, influence: 1, abilities: []
  };
}

function newMatch(): GameState {
  const p1Deck = Array.from({ length: 30 }, (_, i) => charDef(`p1_c_${i}`));
  const p2Deck = Array.from({ length: 30 }, (_, i) => charDef(`p2_c_${i}`));
  const s = createInitialGameState({ config: 'CONFIG_D', p1Deck, p2Deck });
  s.players.p1.battlefield = [];
  s.players.p2.battlefield = [];
  return s;
}

function ticket(id: string): any {
  return {
    id, cardId: 'c_arriving', cardName: 'Arriving', baseCost: 3, effectiveCost: 2,
    queuedTurn: 1, queueDuration: 1, remainingTurns: 0, influence: 2, ownerId: 'p1', fifoIndex: 1
  };
}

describe('Priority 4A gameplay audit repairs', () => {
  test('1a/1c CAPACITY_TRIAGE maps to a non-null pendingDecision with slots', () => {
    const state = newMatch();
    const p1 = state.players.p1;
    state.currentPhase = 'SHIFT_START';
    for (let i = 0; i < 10; i++) {
      p1.battlefield.push({ slotId: `slot_${i}`, card: instantiateCard(charDef(`u${i}`), 'p1', 'BATTLEFIELD'), canAttack: false, enteredTurn: 1 });
    }
    p1.queue.push(ticket('t_overflow'));
    executeShiftStart(state);
    assert.strictEqual(state.pendingDecision?.type, 'CAPACITY_TRIAGE');
    const view = convertEngineToVisualState(state);
    assert.ok(view.pendingDecision, 'pendingDecision must not be null for CAPACITY_TRIAGE');
    assert.strictEqual(view.pendingDecision!.eligibleSlots.length, 10);
    assert.strictEqual(view.pendingDecision!.eligibleSlots[0].side, 'PLAYER');
  });

  test('1a QUEUE_TICKET targets exposed via eligibleTicketIds', () => {
    const state = newMatch();
    const p1 = state.players.p1;
    p1.battlefield.push({ slotId: 'slot_0', card: instantiateCard(charDef('src'), 'p1', 'BATTLEFIELD'), canAttack: true, enteredTurn: 1 });
    const src = p1.battlefield[0].card;
    (state as any).pendingDecision = {
      type: 'ABILITY_TARGET_SELECTION',
      playerId: 'p1',
      sourceInstanceId: src.instanceId,
      sourceCardName: 'Src',
      abilityId: 'ABILITY_X',
      targetFilter: 'PENDING_QUEUE_TICKET',
      allowedTargets: [
        { target: { type: 'QUEUE_TICKET', ticketId: 'tk_1', ownerId: 'p2' }, label: 'tk' },
        { target: { type: 'QUEUE_TICKET', ticketId: 'tk_2', ownerId: 'p2' }, label: 'tk2' }
      ]
    };
    const view = convertEngineToVisualState(state);
    assert.deepStrictEqual(view.pendingDecision?.eligibleTicketIds, ['tk_1', 'tk_2']);
  });

  test('1b OPPONENT_SUPERVISOR maps to p2 and resolves real supervisor damage decision', () => {
    const bridge: any = new LiveGameController();
    const state = newMatch();
    state.activePlayerId = 'p1';
    state.currentPhase = 'OPERATIONAL_ACTION';
    const src = instantiateCard(charDef('src_sup', 2, 2), 'p1', 'BATTLEFIELD');
    state.players.p1.battlefield.push({ slotId: 'slot_0', card: src, canAttack: true, enteredTurn: 1 });
    const initialP2Morale = state.players.p2.morale;
    bridge.engineState = state;
    (state as any).pendingDecision = {
      type: 'ABILITY_TARGET_SELECTION',
      playerId: 'p1',
      sourceCardInstanceId: src.instanceId,
      sourceCardName: 'Worker src_sup',
      abilityId: 'ABILITY_EXPOSÉ_REPORT',
      trigger: 'ON_DEPLOY',
      targetFilter: 'ANY_TARGET',
      allowedTargets: [{ target: { type: 'SUPERVISOR', playerId: 'p2' }, label: 'Opponent Supervisor' }],
      executionContext: { executionCount: 0, visitedKeys: [], queuedCandidates: [] },
      triggerDepth: 0,
    };

    const view = convertEngineToVisualState(state);
    assert.ok(
      view.pendingDecision?.eligibleTargets?.includes('OPPONENT_MORALE'),
      'Visual pendingDecision must expose OPPONENT_MORALE when SUPERVISOR is an allowed target'
    );

    const origSync = bridge.syncVisualState;
    bridge.syncVisualState = () => {};
    try {
      const ok = bridge.resolvePendingDecision('OPPONENT_SUPERVISOR');
      assert.strictEqual(ok, true, 'OPPONENT_SUPERVISOR must resolve cleanly to p2');
      assert.strictEqual(state.pendingDecision, null, 'pendingDecision must clear after resolution');
      assert.strictEqual(state.players.p2.morale, initialP2Morale - 2, 'Opponent supervisor must take 2 damage');
    } finally {
      bridge.syncVisualState = origSync;
    }
  });

  test('2 AttachedEquipmentView reads attack/health from EquipmentBonus', () => {
    const state = newMatch();
    const p1 = state.players.p1;
    const host = instantiateCard(charDef('host'), 'p1', 'BATTLEFIELD');
    const eqDef: CardDefinition = {
      id: 'eq_test', name: 'Eq', cardType: 'EQUIPMENT', baseCost: 1, abilities: [],
      equipmentBonus: { efficiency: 2, maxStamina: 3 }
    } as any;
    const eq = instantiateCard(eqDef, 'p1', 'BATTLEFIELD');
    host.attachments = [eq];
    p1.battlefield.push({ slotId: 'slot_0', card: host, canAttack: true, enteredTurn: 1 });
    const view: any = convertEngineToVisualState(state);
    const slot = view.player.battlefield.find((s: any) => s && s.character && s.character.equipmentItems?.length) ?? null;
    const att = slot?.character?.equipmentItems?.[0];
    assert.ok(att, 'attached equipment view must exist');
    assert.strictEqual(att.attackBonus, 2);
    assert.strictEqual(att.healthBonus, 3);
  });

  test('3 gaffer_tape grants Front Desk Guard to host', () => {
    const cb = new CardBridge();
    const gaffer = cb.getBuiltInCard('gaffer_tape');
    assert.ok(gaffer);
    const def = cb.convertBuiltInToEngineCardDefinition(gaffer!);
    const host = instantiateCard(charDef('host'), 'p1', 'BATTLEFIELD');
    assert.strictEqual(host.isFrontDeskGuard, false);
    const eq = instantiateCard(def, 'p1', 'BATTLEFIELD');
    host.attachments = [eq];
    recalculateCharacterStats(host);
    assert.strictEqual(host.isFrontDeskGuard, true);
  });

  test('4 importer accepts new official triggers/effects/target filters', () => {
    const base: any = {
      cardId: 'imp_1', name: 'Imp', cardType: 'INCIDENT', rarity: 'STUDENT_WORKER',
      baseCost: 1, shiftCost: 1, attack: 0, health: 0, efficiency: 0, stamina: 0, influence: 0
    };
    const mk = (trigger: string, effectType: string, targetFilter: string) => ({
      ...base,
      abilities: [{ abilityId: 'A', name: 'A', trigger, targetFilter, effectType, primaryValue: 1, customDescription: 'd' }]
    });
    const cases: [string, string, string][] = [
      ['START_OF_COMBAT', 'HEAL_PLAYER_HEALTH', 'FRIENDLY_WORK_STUDY'],
      ['ON_SPELL_CAST', 'HEAL_HEALTH', 'RANDOM_FRIENDLY_WORK_STUDY'],
      ['ON_PLAY', 'DAMAGE', 'ANOTHER_RANDOM_FRIENDLY_CHARACTER']
    ];
    for (const c of cases) {
      const r = validateImportedCard(mk(...c));
      const joined = r.errors.join(' | ');
      assert.ok(!/trigger|effect|target filter|targetFilter/i.test(joined), `ability fields rejected for ${c}: ${joined}`);
    }
    const bad = validateImportedCard(mk('NOT_A_TRIGGER', 'DAMAGE', 'SELF'));
    assert.ok(bad.errors.some(e => /trigger/i.test(e)), 'invalid trigger must still be rejected');
    const sec = validateImportedCard({ ...base, name: 'eval(x)' });
    assert.strictEqual(sec.valid, false, 'security validation still enforced');
  });

  test('5 queue deployment uses lowest unused slotId (no collision)', () => {
    const state = newMatch();
    const p1 = state.players.p1;
    state.currentPhase = 'SHIFT_START';
    for (const i of [0, 2]) {
      p1.battlefield.push({ slotId: `slot_${i}`, card: instantiateCard(charDef(`u${i}`), 'p1', 'BATTLEFIELD'), canAttack: false, enteredTurn: 1 });
    }
    p1.queue.push(ticket('t_slot'));
    executeShiftStart(state);
    assert.strictEqual(p1.battlefield.length, 3);
    const ids = p1.battlefield.map(s => s.slotId);
    assert.strictEqual(new Set(ids).size, 3, `slotIds must be unique: ${ids.join(',')}`);
    assert.ok(ids.includes('slot_1'));
  });

  test('6 Telephoto Zoom buff persists through recalculateCharacterStats', () => {
    const state = newMatch();
    const p1 = state.players.p1;
    state.activePlayerId = 'p1';
    const cam = instantiateCard({ ...charDef('broadcast_camera', 2, 3) }, 'p1', 'BATTLEFIELD');
    p1.battlefield = [
      { slotId: 'slot_0', card: instantiateCard(charDef('a'), 'p1', 'BATTLEFIELD'), canAttack: true, enteredTurn: 1 },
      { slotId: 'slot_1', card: instantiateCard(charDef('b'), 'p1', 'BATTLEFIELD'), canAttack: true, enteredTurn: 1 },
      { slotId: 'slot_2', card: cam, canAttack: true, enteredTurn: 1 }
    ];
    executeClockOut(state);
    assert.strictEqual(cam.attack, 3);
    recalculateCharacterStats(cam);
    assert.strictEqual(cam.attack, 3, 'buff must survive recalculation');
    assert.strictEqual(cam.efficiency, 3);
  });

  test('7 temporaryBuffAttack/Health preserved by recalculateCharacterStats', () => {
    const card = instantiateCard(charDef('rb', 2, 3), 'p1', 'BATTLEFIELD');
    card.efficiency = 4; card.attack = 4;
    card.stamina = 4; card.maxStamina = 4; card.health = 4; card.maxHealth = 4;
    card.temporaryBuffAttack = 2;
    card.temporaryBuffHealth = 1;
    card.temporaryBuffDuration = 'UNTIL_NEXT_TURN_START';
    recalculateCharacterStats(card);
    assert.strictEqual(card.attack, 4);
    assert.strictEqual(card.maxStamina, 4);
    assert.strictEqual(card.stamina, 4);
    // Expiry path: clearing buffs and recalculating returns to base
    card.temporaryBuffAttack = 0;
    card.temporaryBuffHealth = 0;
    recalculateCharacterStats(card);
    assert.strictEqual(card.attack, 2);
    assert.strictEqual(card.maxStamina, 3);
    assert.strictEqual(card.stamina, 3);
  });

  test('8 Heavy Rigging reduces combat damage without granting unintended +Attack buff', () => {
    assert.strictEqual(CANONICAL_ABILITY_CATALOG['ABILITY_HEAVY_RIGGING'].primaryValue, 0);
    const state = newMatch();
    state.currentTurn = 2;
    state.activePlayerId = 'p2';
    state.currentPhase = 'OPERATIONAL_ACTION';
    const gripBuiltIn = CARD_LIBRARY.find(c => c.templateId === 'freelance_grip')!;
    const gripDef = cardBridge.convertBuiltInToEngineCardDefinition(gripBuiltIn);
    const grip = instantiateCard(gripDef, 'p1', 'BATTLEFIELD');
    const attacker = instantiateCard(charDef('enemy_attacker', 3, 5), 'p2', 'BATTLEFIELD');
    state.players.p1.battlefield.push({ slotId: 'slot_0', card: grip, canAttack: true, enteredTurn: 1 });
    state.players.p2.battlefield.push({ slotId: 'slot_0', card: attacker, canAttack: true, enteredTurn: 1 });
    executeShiftStart(state);
    state.currentPhase = 'OPERATIONAL_ACTION';

    const attackRes = executeAction(state, {
      type: 'DECLARE_ATTACK',
      playerId: 'p2',
      attackerInstanceId: attacker.instanceId,
      target: { type: 'CHARACTER', characterInstanceId: grip.instanceId },
    });
    assert.strictEqual(attackRes.success, true, `Combat attack must succeed: ${attackRes.error}`);
    assert.strictEqual(grip.stamina, 2, 'Heavy Rigging reduces 3 incoming combat damage to 2 (4 -> 2 Health)');
    assert.strictEqual(grip.attack, 2, 'Heavy Rigging must NOT grant unintended +1 Attack on damage taken');
    assert.strictEqual(grip.efficiency, 2, 'Heavy Rigging efficiency must remain 2');
  });

  test('9 pendingDecision eligibleSlots uses visual slotId index on sparse battlefields', () => {
    const state = newMatch();
    const friendly = instantiateCard(charDef('carrara_front', 3, 4), 'p1', 'BATTLEFIELD');
    const enemy = instantiateCard(charDef('stern_front', 4, 3), 'p2', 'BATTLEFIELD');
    // Sparse player battlefield: only slot_1 occupied (array index 0, visual bay 1)
    state.players.p1.battlefield = [
      { slotId: 'slot_1', card: friendly, canAttack: true, enteredTurn: 1 }
    ];
    // Out-of-order opponent battlefield: slot_3 at array index 0, slot_0 at array index 1
    state.players.p2.battlefield = [
      { slotId: 'slot_3', card: instantiateCard(charDef('other', 2, 2), 'p2', 'BATTLEFIELD'), canAttack: true, enteredTurn: 1 },
      { slotId: 'slot_0', card: enemy, canAttack: true, enteredTurn: 1 }
    ];
    state.pendingDecision = {
      type: 'ABILITY_TARGET_SELECTION',
      playerId: 'p1',
      sourceCardInstanceId: 'src_1',
      sourceCardName: 'red_bull_stash',
      abilityId: 'ABILITY_GAFFER_TAPE_PATCH',
      targetFilter: 'ANY_CHARACTER',
      allowedTargets: [
        { target: { type: 'CHARACTER', characterInstanceId: friendly.instanceId }, description: 'Friendly in slot 1' },
        { target: { type: 'CHARACTER', characterInstanceId: enemy.instanceId }, description: 'Enemy in slot 0' },
      ],
      trigger: 'ON_PLAY',
      triggerDepth: 0,
      executionContext: { executionCount: 0, visitedKeys: [], queuedCandidates: [] },
    } as any;

    const visual = convertEngineToVisualState(state);
    assert.ok(visual.pendingDecision, 'pendingDecision must be mapped');
    const p1Slot = visual.pendingDecision!.eligibleSlots?.find(s => s.side === 'PLAYER');
    const p2Slot = visual.pendingDecision!.eligibleSlots?.find(s => s.side === 'OPPONENT');
    assert.strictEqual(p1Slot?.slotIndex, 1, 'Player unit in slot_1 must map to visual slotIndex 1, not array index 0');
    assert.strictEqual(p2Slot?.slotIndex, 0, 'Opponent unit in slot_0 must map to visual slotIndex 0, not array index 1');
  });
});
