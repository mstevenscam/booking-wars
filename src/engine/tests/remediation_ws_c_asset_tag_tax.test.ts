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

function makeCharDef(id: string, name: string, eff: number, sta: number, cost = 1): CardDefinition {
  return {
    id,
    name,
    cardType: 'CHARACTER',
    rarity: 'COMMON',
    baseCost: cost,
    influence: 1,
    efficiency: eff,
    stamina: sta,
    abilities: [],
  };
}

describe('Workstream C — Passive Deploy Tax Guards (ABILITY_ASSET_TAG_INTERROGATION & ABILITY_STRICT_AUDIT)', () => {
  test('ABILITY_ASSET_TAG_INTERROGATION does not grant self temporaryShift on deploy and enforces +1 enemy deploy tax repeatedly', () => {
    const sup: CardDefinition = { ...makeCharDef('sup-c', 'Supervisor', 3, 10, 5), isSupervisor: true };
    const fillers = Array.from({ length: 15 }, (_, i) => makeCharDef(`filler-c-${i}`, `Filler ${i}`, 1, 2));
    const filler29 = fillers.flatMap((d) => [d, d]).slice(0, 29);

    const taxUnitDef: CardDefinition = {
      ...makeCharDef('asset-tax-unit', 'Asset Auditor', 2, 4, 2),
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_ASSET_TAG_INTERROGATION],
    };
    const enemyCharDef = makeCharDef('enemy-recruit', 'Recruit', 2, 2, 1);

    const p1Deck = [sup, ...filler29];
    const p2Deck = [sup, ...filler29];
    const state = createInitialGameState({ p1Deck, p2Deck });
    [sup, ...fillers, taxUnitDef, enemyCharDef].forEach((d) => registerCardDefinition(d));

    state.status = 'ACTIVE';
    state.activePlayerId = 'p1';
    state.currentPhase = 'OPERATIONAL_ACTION';
    state.players.p1.currentShift = 5;
    state.players.p1.temporaryShift = 0;

    const taxUnit = instantiateCard(taxUnitDef, 'p1', 'HAND');
    state.players.p1.hand.push(taxUnit);

    const deployRes = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: taxUnit.instanceId,
      targetSlotIndex: 0,
    });
    assert.strictEqual(deployRes.success, true, deployRes.error);
    assert.strictEqual(state.players.p1.temporaryShift, 0, 'ABILITY_ASSET_TAG_INTERROGATION must not grant temporaryShift');
    assert.strictEqual(state.players.p1.currentShift, 3, 'Current Shift must be 5 - 2 = 3, never +1');

    // Switch to p2 and verify +1 deploy tax on repeated character deployments (cost 1 -> 2 each)
    state.activePlayerId = 'p2';
    state.players.p2.currentShift = 4;
    const e1 = instantiateCard(enemyCharDef, 'p2', 'HAND');
    const e2 = instantiateCard(enemyCharDef, 'p2', 'HAND');
    state.players.p2.hand.push(e1, e2);

    const r1 = executeAction(state, { type: 'PLAY_CARD', playerId: 'p2', cardInstanceId: e1.instanceId, targetSlotIndex: 0 });
    assert.strictEqual(r1.success, true, r1.error);
    assert.strictEqual(state.players.p2.currentShift, 2, 'First enemy deploy must cost 1 base + 1 tax = 2 Shift');

    const r2 = executeAction(state, { type: 'PLAY_CARD', playerId: 'p2', cardInstanceId: e2.instanceId, targetSlotIndex: 1 });
    assert.strictEqual(r2.success, true, r2.error);
    assert.strictEqual(state.players.p2.currentShift, 0, 'Repeated enemy deploy must also cost 1 base + 1 tax = 2 Shift');
  });

  test('ABILITY_STRICT_AUDIT retains passive +1 enemy deploy tax with zero owner Shift grant', () => {
    const sup: CardDefinition = { ...makeCharDef('sup-c2', 'Supervisor', 3, 10, 5), isSupervisor: true };
    const fillers = Array.from({ length: 15 }, (_, i) => makeCharDef(`filler-c2-${i}`, `Filler ${i}`, 1, 2));
    const filler29 = fillers.flatMap((d) => [d, d]).slice(0, 29);

    const strictAuditPolicy: CardDefinition = {
      id: 'bw-s1-024',
      name: 'Equipment Sign-Out Mandate',
      cardType: 'POLICY',
      rarity: 'UNCOMMON',
      baseCost: 2,
      influence: 1,
      efficiency: 0,
      stamina: 1,
      abilities: [CANONICAL_ABILITY_CATALOG.ABILITY_STRICT_AUDIT],
    };
    const enemyCharDef = makeCharDef('enemy-recruit-2', 'Recruit', 2, 2, 1);

    const state = createInitialGameState({ p1Deck: [sup, ...filler29], p2Deck: [sup, ...filler29] });
    [sup, ...fillers, strictAuditPolicy, enemyCharDef].forEach((d) => registerCardDefinition(d));

    state.status = 'ACTIVE';
    state.activePlayerId = 'p1';
    state.currentPhase = 'OPERATIONAL_ACTION';
    state.players.p1.currentShift = 4;
    state.players.p1.temporaryShift = 0;

    const pol = instantiateCard(strictAuditPolicy, 'p1', 'HAND');
    state.players.p1.hand.push(pol);

    const playPol = executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: pol.instanceId, targetSlotIndex: 0 });
    assert.strictEqual(playPol.success, true, playPol.error);
    assert.strictEqual(state.players.p1.temporaryShift, 0);
    assert.strictEqual(state.players.p1.currentShift, 2);

    state.activePlayerId = 'p2';
    state.players.p2.currentShift = 2;
    const e1 = instantiateCard(enemyCharDef, 'p2', 'HAND');
    state.players.p2.hand.push(e1);
    const dep = executeAction(state, { type: 'PLAY_CARD', playerId: 'p2', cardInstanceId: e1.instanceId, targetSlotIndex: 0 });
    assert.strictEqual(dep.success, true, dep.error);
    assert.strictEqual(state.players.p2.currentShift, 0);
  });
});
