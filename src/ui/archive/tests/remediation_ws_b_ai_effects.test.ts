import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';

import { ArchiveStorage } from '../storage';
import { CardArtworkManager } from '../cardArtworkManager';
import { CardCompatibilityValidator } from '../cardCompatibilityValidator';
import { CardBridge } from '../cardBridge';
import { createStandardComplianceRoster, LiveGameController } from '../matchBridge';
import { createInitialGameState, instantiateCard } from '../../../engine/state';
import { CANONICAL_ABILITY_CATALOG } from '../../../engine/abilities';
import { scorePolicyValue, resolvePendingDecisionIfNeeded } from '../aiOpponent';

function makeControllerState() {
  const storage = new ArchiveStorage();
  const artwork = new CardArtworkManager(storage);
  const validator = new CardCompatibilityValidator(storage);
  const bridge = new CardBridge(storage, artwork, validator);
  const p1Deck = createStandardComplianceRoster(bridge);
  const p2Deck = createStandardComplianceRoster(bridge);
  const state = createInitialGameState({ p1Deck, p2Deck });
  state.status = 'ACTIVE';
  state.activePlayerId = 'p2';
  state.currentPhase = 'OPERATIONAL_ACTION';

  const controller = new LiveGameController(bridge, storage, artwork);
  (controller as any).engineState = state;
  return { state, controller, p1Deck, p2Deck };
}

describe('Workstream B — AI Canonical Effect & Ability Evaluation', () => {
  test('scorePolicyValue scores canonical DAMAGE policy higher when enemy characters are present', () => {
    const { state, p1Deck } = makeControllerState();
    const damagePolicy = {
      cardDefId: 'custom_damage_policy',
      abilities: [
        {
          abilityId: 'CUSTOM_POLICY_PING',
          name: 'Policy Ping',
          trigger: 'ON_DEPLOY',
          targetFilter: 'ANY_ENEMY_CHARACTER',
          effectType: 'DAMAGE',
          primaryValue: 1,
        },
      ],
    };

    // Empty enemy battlefield -> base enemy score 2
    assert.strictEqual(scorePolicyValue(damagePolicy, state), 2);

    // Populate enemy battlefield -> canonical DAMAGE recognized as 4
    const enemyChar = instantiateCard(p1Deck[1], 'p1', 'BATTLEFIELD');
    state.players.p1.battlefield.push({ slotId: 'slot_0', card: enemyChar, canAttack: false, enteredTurn: 1 });
    assert.strictEqual(scorePolicyValue(damagePolicy, state), 4);
  });

  test('resolvePendingDecisionIfNeeded selects damaged friendly unit for canonical healing and high-attack enemy for ABILITY_FADER_CORRODER', () => {
    const { state, controller, p1Deck, p2Deck } = makeControllerState();

    const p2Healthy = instantiateCard(p2Deck[1], 'p2', 'BATTLEFIELD');
    p2Healthy.maxStamina = 4;
    p2Healthy.stamina = 4;

    const p2Damaged = instantiateCard(p2Deck[2], 'p2', 'BATTLEFIELD');
    p2Damaged.maxStamina = 5;
    p2Damaged.stamina = 1;

    state.players.p2.battlefield.push(
      { slotId: 'slot_0', card: p2Healthy, canAttack: false, enteredTurn: 1 },
      { slotId: 'slot_1', card: p2Damaged, canAttack: false, enteredTurn: 1 }
    );

    let resolvedId: string | undefined;
    const spyController = {
      getEngineState: () => state,
      isLiveMatch: () => true,
      advancePhase: () => controller.advancePhase(),
      playCard: () => true,
      executeAttack: () => true,
      resolvePendingDecision: (id: string) => {
        resolvedId = id;
        return true;
      },
    };

    // Canonical HEAL_STAMINA / ABILITY_GAFFER_TAPE_PATCH picks p2Damaged
    state.pendingDecision = {
      id: 'dec-heal',
      type: 'ABILITY_TARGET_SELECTION',
      playerId: 'p2',
      sourceInstanceId: p2Healthy.instanceId,
      sourceCardDefId: p2Healthy.cardDefId,
      abilityId: CANONICAL_ABILITY_CATALOG.ABILITY_GAFFER_TAPE_PATCH.abilityId,
      abilityName: CANONICAL_ABILITY_CATALOG.ABILITY_GAFFER_TAPE_PATCH.name,
      trigger: 'ON_DEPLOY',
      effectType: CANONICAL_ABILITY_CATALOG.ABILITY_GAFFER_TAPE_PATCH.effectType,
      targetFilter: 'ANY_FRIENDLY_CHARACTER',
      allowedTargets: [
        { target: { type: 'CHARACTER', characterInstanceId: p2Healthy.instanceId }, label: 'Healthy', isFriendly: true },
        { target: { type: 'CHARACTER', characterInstanceId: p2Damaged.instanceId }, label: 'Damaged', isFriendly: true },
      ],
    } as any;

    const healHandled = resolvePendingDecisionIfNeeded(spyController, state, []);
    assert.strictEqual(healHandled, true);
    assert.strictEqual(resolvedId, p2Damaged.instanceId);

    // Canonical SILENCE_CHARACTER / ABILITY_FADER_CORRODER picks highest-attack legal enemy target
    const p1Weak = instantiateCard(p1Deck[1], 'p1', 'BATTLEFIELD');
    p1Weak.efficiency = 1;
    p1Weak.stamina = 2;
    const p1Strong = instantiateCard(p1Deck[2], 'p1', 'BATTLEFIELD');
    p1Strong.efficiency = 6;
    p1Strong.stamina = 5;

    state.players.p1.battlefield.push(
      { slotId: 'slot_0', card: p1Weak, canAttack: false, enteredTurn: 1 },
      { slotId: 'slot_1', card: p1Strong, canAttack: false, enteredTurn: 1 }
    );

    resolvedId = undefined;
    state.pendingDecision = {
      id: 'dec-silence',
      type: 'ABILITY_TARGET_SELECTION',
      playerId: 'p2',
      sourceInstanceId: p2Healthy.instanceId,
      sourceCardDefId: 'bw-s1-020',
      abilityId: CANONICAL_ABILITY_CATALOG.ABILITY_FADER_CORRODER.abilityId,
      abilityName: CANONICAL_ABILITY_CATALOG.ABILITY_FADER_CORRODER.name,
      trigger: 'ON_PLAY',
      effectType: CANONICAL_ABILITY_CATALOG.ABILITY_FADER_CORRODER.effectType,
      targetFilter: 'ANY_ENEMY_CHARACTER',
      allowedTargets: [
        { target: { type: 'CHARACTER', characterInstanceId: p1Weak.instanceId }, label: 'Weak', isFriendly: false },
        { target: { type: 'CHARACTER', characterInstanceId: p1Strong.instanceId }, label: 'Strong', isFriendly: false },
      ],
    } as any;

    const silenceHandled = resolvePendingDecisionIfNeeded(spyController, state, []);
    assert.strictEqual(silenceHandled, true);
    assert.strictEqual(resolvedId, p1Strong.instanceId);
  });
});
