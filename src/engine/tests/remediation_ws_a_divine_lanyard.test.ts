import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialGameState,
  instantiateCard,
  registerCardDefinition,
  CardDefinition,
} from '../state';
import { CANONICAL_ABILITY_CATALOG } from '../abilities';
import { executeAction } from '../actions';

function makeCharDef(id: string, name: string, eff: number, sta: number): CardDefinition {
  return {
    id,
    name,
    cardType: 'CHARACTER',
    rarity: 'COMMON',
    baseCost: 1,
    influence: 1,
    efficiency: eff,
    stamina: sta,
    isFrontDeskGuard: false,
    isRush: true,
    isFirstResponder: false,
    isInfiltration: false,
    abilities: [],
  };
}

function makePassHolderDef(): CardDefinition {
  return {
    id: 'bw-s1-010',
    name: 'Laminated Pass Holder',
    cardType: 'EQUIPMENT',
    rarity: 'COMMON',
    baseCost: 1,
    influence: 1,
    efficiency: 0,
    stamina: 1,
    equipmentBonus: {
      efficiency: 0,
      maxStamina: 1,
    },
    abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_DIVINE_LANYARD],
  };
}

describe('Workstream A — Laminated Pass Holder (bw-s1-010 / ABILITY_DIVINE_LANYARD)', () => {
  test('Attaches cleanly, grants +0/+1 and single first-damage shield, blocks first hit only, logs zero fizzles', () => {
    const sup: CardDefinition = { ...makeCharDef('sup-test', 'Supervisor', 3, 10), isSupervisor: true };
    const fillers = Array.from({ length: 15 }, (_, i) => makeCharDef(`filler-${i}`, `Filler Unit ${i}`, 1, 2));
    const filler29 = fillers.flatMap((d) => [d, d]).slice(0, 29);
    const hostDef = makeCharDef('host-unit', 'Desk Worker', 2, 3);
    const attackerDef = makeCharDef('opp-unit', 'Attacker', 2, 6);
    const lanyardDef = makePassHolderDef();

    const p1Deck = [sup, ...filler29];
    const p2Deck = [sup, ...filler29];
    const state = createInitialGameState({ p1Deck, p2Deck });
    [sup, ...fillers, hostDef, attackerDef, lanyardDef].forEach((d) => registerCardDefinition(d));

    state.status = 'ACTIVE';
    state.activePlayerId = 'p1';
    state.currentPhase = 'OPERATIONAL_ACTION';
    state.players.p1.currentShift = 5;

    const hostInst = instantiateCard(hostDef, 'p1', 'BATTLEFIELD');
    const eqInst = instantiateCard(lanyardDef, 'p1', 'HAND');
    const atkInst = instantiateCard(attackerDef, 'p2', 'BATTLEFIELD');
    const atkInst2 = instantiateCard(attackerDef, 'p2', 'BATTLEFIELD');

    state.players.p1.battlefield.push({ slotId: 'slot_0', card: hostInst, canAttack: false, enteredTurn: 1 });
    state.players.p1.hand.push(eqInst);

    state.players.p2.battlefield.push({ slotId: 'slot_0', card: atkInst, canAttack: true, enteredTurn: 1 });
    state.players.p2.battlefield.push({ slotId: 'slot_1', card: atkInst2, canAttack: true, enteredTurn: 1 });

    // Play Laminated Pass Holder onto host
    const playRes = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: eqInst.instanceId,
      targetSlotIndex: 0,
      targetHostInstanceId: hostInst.instanceId,
    });

    assert.strictEqual(playRes.success, true, playRes.error);
    assert.strictEqual(hostInst.attachments?.length, 1);
    assert.strictEqual(hostInst.maxStamina, 4); // 3 base + 1 equipment
    assert.strictEqual(hostInst.stamina, 4);
    assert.strictEqual(hostInst.hasFirstDamageShield, true);
    assert.strictEqual(hostInst.firstDamageShieldGrantedBy, eqInst.instanceId);

    // Zero fizzle logs
    const fizzleLogs = state.historyLog.filter((l) => l.toLowerCase().includes('fizzle'));
    assert.strictEqual(fizzleLogs.length, 0, `Unexpected fizzle logs: ${fizzleLogs.join('; ')}`);

    // Switch to p2 turn and strike host twice: first hit blocked, second hit deals 2 damage
    state.activePlayerId = 'p2';
    const hit1 = executeAction(state, {
      type: 'DECLARE_ATTACK',
      playerId: 'p2',
      attackerInstanceId: atkInst.instanceId,
      target: { type: 'CHARACTER', characterInstanceId: hostInst.instanceId },
    });
    assert.strictEqual(hit1.success, true, hit1.error);
    assert.strictEqual(hostInst.hasFirstDamageShield, false);
    assert.strictEqual(hostInst.stamina, 4, 'First incoming damage must be blocked completely');

    const hit2 = executeAction(state, {
      type: 'DECLARE_ATTACK',
      playerId: 'p2',
      attackerInstanceId: atkInst2.instanceId,
      target: { type: 'CHARACTER', characterInstanceId: hostInst.instanceId },
    });
    assert.strictEqual(hit2.success, true, hit2.error);
    assert.strictEqual(hostInst.stamina, 2, 'Second incoming damage must apply normally after shield is consumed');
  });
});
