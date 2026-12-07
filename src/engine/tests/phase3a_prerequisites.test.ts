/**
 * BOOKING WARS: THE BATTLE FOR THE BOOKING CENTRE
 * Phase 3A — Engine Prerequisites & Policy Correctness Regression Suite
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { indexedDB as fakeIDB } from 'fake-indexeddb';

(globalThis as any).indexedDB = fakeIDB;

import {
  createInitialGameState,
  instantiateCard,
  registerCardDefinition,
  resolveAbilitySource,
  evaluateAbilitySourceSuppression,
  CardDefinition,
  GameState,
} from '../state.js';
import { CANONICAL_ABILITY_CATALOG } from '../abilities.js';
import { executeAction, validateAction } from '../actions.js';
import { executeShiftStart, executeShiftBudgeting, executeClockOut } from '../turn_manager.js';
import { CardCompatibilityValidator, BUILT_IN_CARD_IDS } from '../../ui/archive/cardCompatibilityValidator.js';
import { CardBridge } from '../../ui/archive/cardBridge.js';
import { ArchiveStorage } from '../../ui/archive/storage.js';
import { CardArtworkManager } from '../../ui/archive/cardArtworkManager.js';
import { PlayableCardDefinition } from '../../ui/archive/types.js';
import { SavedDeckService, MemoryKeyValueStore } from '../../ui/archive/savedDeckService.js';
import { validateRosterForMatch } from '../../ui/archive/matchBridge.js';

function createCharDef(id: string, name: string, cost: number, atk: number, hp: number): CardDefinition {
  return {
    id,
    name,
    cardType: 'CHARACTER',
    rarity: 'COMMON',
    isWorkStudy: true,
    subtype: 'WORK_STUDY',
    baseCost: cost,
    attack: atk,
    health: hp,
    efficiency: atk,
    stamina: hp,
    isFrontDeskGuard: false,
    isRush: false,
    isFirstResponder: false,
    isInfiltration: false,
    hasOnDeployAbility: false,
    abilities: [],
  };
}

function makeTestMatchState(p1Shift = 6, p2Shift = 6): GameState {
  const p1Deck: CardDefinition[] = Array.from({ length: 30 }, (_, i) => createCharDef(`p1_filler_${i}`, `P1 Filler ${i}`, 2, 2, 3));
  const p2Deck: CardDefinition[] = Array.from({ length: 30 }, (_, i) => createCharDef(`p2_filler_${i}`, `P2 Filler ${i}`, 2, 2, 3));
  const state = createInitialGameState({
    config: 'CONFIG_D',
    p1Deck,
    p2Deck,
  });
  state.status = 'ACTIVE';
  state.currentPhase = 'OPERATIONAL_ACTION';
  state.activePlayerId = 'p1';
  state.currentTurn = 4;
  state.players.p1.baseShiftCapacity = p1Shift;
  state.players.p1.currentShift = p1Shift;
  state.players.p2.baseShiftCapacity = p2Shift;
  state.players.p2.currentShift = p2Shift;
  state.players.p1.hand = [];
  state.players.p2.hand = [];
  state.players.p1.battlefield = [];
  state.players.p2.battlefield = [];
  state.players.p1.queue = [];
  state.players.p2.queue = [];
  return state;
}

describe('Phase 3A — Official PlayableCardDefinition, Policy Parity, Strict Audit & Shift Extension', () => {
  test('1. Official PlayableCardDefinition validates without IndexedDB archive binary while preserving imported strictness', async () => {
    const storage = new ArchiveStorage();
    const artwork = new CardArtworkManager(storage);
    const validator = new CardCompatibilityValidator(storage);
    const bridge = new CardBridge(storage, artwork, validator);

    const officialPlayable: PlayableCardDefinition = {
      playableCardId: 'bw-s1-test-official-1',
      archiveId: '',
      displayName: 'Equipment Sign-Out Mandate',
      variationName: 'Official Set 1',
      cardType: 'POLICY',
      rarity: 'UNCOMMON',
      department: 'FACILITIES',
      shiftCost: 2,
      attack: 0,
      health: 0,
      maxHealth: 0,
      efficiency: 0,
      stamina: 0,
      maxStamina: 0,
      keywords: [],
      abilityId: 'ABILITY_STRICT_AUDIT',
      abilityName: 'Strict Audit Checklist',
      abilityDesc: 'Opponents must pay +1 Shift to deploy characters.',
      flavor: 'Official Set 1 test.',
      isActive: true,
      source: 'OFFICIAL',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const report = await validator.validateWithStorage(officialPlayable, { allowOfficialPlayable: true });
    assert.strictEqual(report.isPlayable, true);
    assert.strictEqual(report.category, 'VALID_PLAYABLE');
    assert.strictEqual(report.archiveRecordStatus, 'NOT_APPLICABLE');
    assert.strictEqual(report.warnings.length, 0);

    const engineDef = bridge.convertPlayableToEngineCardDefinition(officialPlayable);
    assert.strictEqual(engineDef.id, 'bw-s1-test-official-1');
    assert.strictEqual(engineDef.cardType, 'POLICY');
    assert.ok(engineDef.abilities && engineDef.abilities.length === 1);
    assert.strictEqual(engineDef.abilities[0].abilityId, 'ABILITY_STRICT_AUDIT');

    // Imported card still rejects collision with BUILT_IN_CARD_IDS
    const importedCollision: PlayableCardDefinition = {
      ...officialPlayable,
      playableCardId: 'bw-s1-001',
      source: 'IMPORTED',
      archiveId: 'arc-missing',
    };
    const collisionReport = validator.validate(importedCollision);
    assert.strictEqual(collisionReport.isPlayable, false);
    assert.strictEqual(collisionReport.category, 'ID_COLLISION');
    assert.ok(BUILT_IN_CARD_IDS.has('bw-s1-001'));
  });

  test('2. Equipment Sign-Out Mandate (ABILITY_STRICT_AUDIT) enforces +1 opposing deploy tax without granting owner Shift, and clears on replacement', () => {
    const state = makeTestMatchState(5, 3);
    const mandateDef: CardDefinition = {
      id: 'official_sign_out_mandate',
      name: 'Equipment Sign-Out Mandate',
      cardType: 'POLICY',
      rarity: 'UNCOMMON',
      baseCost: 2,
      attack: 0,
      health: 0,
      efficiency: 0,
      stamina: 0,
      isFrontDeskGuard: false,
      isRush: false,
      hasOnDeployAbility: true,
      abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_STRICT_AUDIT']],
    };
    const replacementPolicyDef: CardDefinition = {
      id: 'official_vac_policy',
      name: 'Mandatory Coffee Break',
      cardType: 'POLICY',
      rarity: 'UNCOMMON',
      baseCost: 2,
      attack: 0,
      health: 0,
      efficiency: 0,
      stamina: 0,
      isFrontDeskGuard: false,
      isRush: false,
      hasOnDeployAbility: false,
      abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_VAC_TIME']],
    };
    const p2CharDef = createCharDef('p2_ws', 'Student Worker', 3, 3, 4);

    // A. Played from hand by P1 (5 Shift - 2 cost = 3 Shift; must NOT gain +1 temporary Shift)
    const mandateHand = instantiateCard(mandateDef, 'p1', 'HAND');
    state.players.p1.hand.push(mandateHand);
    const playRes = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: mandateHand.instanceId,
    });
    assert.strictEqual(playRes.success, true);
    assert.strictEqual(state.players.p1.currentShift, 3, 'Owner Shift must be exactly 5 - 2 = 3 (no +1 grant)');
    assert.strictEqual(state.players.p1.temporaryShift, 0, 'Owner temporaryShift must remain 0');

    // B. P2 tries to deploy 3-cost Character with 3 Shift -> rejected due to +1 tax (needs 4)
    state.activePlayerId = 'p2';
    const p2Char = instantiateCard(p2CharDef, 'p2', 'HAND');
    state.players.p2.hand.push(p2Char);
    const rejected = validateAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p2',
      cardInstanceId: p2Char.instanceId,
      targetSlotIndex: 0,
    });
    assert.strictEqual(rejected.valid, false);
    assert.strictEqual(rejected.code, 'INSUFFICIENT_SHIFT');

    // With 4 Shift, P2 pays 3 + 1 = 4 Shift
    state.players.p2.currentShift = 4;
    const deployed = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p2',
      cardInstanceId: p2Char.instanceId,
      targetSlotIndex: 0,
    });
    assert.strictEqual(deployed.success, true);
    assert.strictEqual(state.players.p2.currentShift, 0);

    // C. Also verify queued resolution of ABILITY_STRICT_AUDIT does NOT grant owner Shift
    state.activePlayerId = 'p1';
    state.players.p1.activePolicy = null;
    state.players.p1.currentShift = 4;
    state.players.p1.baseShiftCapacity = 4;
    state.players.p1.temporaryShift = 0;
    const mandateQueued = instantiateCard(mandateDef, 'p1', 'BOOKING_QUEUE');
    state.players.p1.queue.push({
      id: 'q_mandate',
      cardId: mandateDef.id,
      cardName: mandateDef.name,
      cardType: 'POLICY',
      baseCost: 2,
      effectiveCost: 1,
      queuedTurn: 3,
      queueDuration: 1,
      ownerId: 'p1',
      fifoIndex: 1,
      remainingTurns: 1,
      abilities: mandateDef.abilities,
      cardInstance: mandateQueued,
    });
    executeShiftStart(state);
    assert.strictEqual((state.players.p1.activePolicy as any)?.cardDefId, 'official_sign_out_mandate');
    assert.strictEqual(state.players.p1.temporaryShift, 0, 'Queued Strict Audit must not grant temporaryShift');
    assert.strictEqual(state.players.p1.currentShift, 4, 'Queued Strict Audit must leave currentShift at 4');

    // D. Replacing Policy removes the deploy tax
    const repPolicy = instantiateCard(replacementPolicyDef, 'p1', 'HAND');
    state.players.p1.hand.push(repPolicy);
    executeAction(state, { type: 'PLAY_CARD', playerId: 'p1', cardInstanceId: repPolicy.instanceId });
    state.activePlayerId = 'p2';
    const p2Char2 = instantiateCard(p2CharDef, 'p2', 'HAND');
    state.players.p2.hand.push(p2Char2);
    state.players.p2.currentShift = 3;
    const freeDeploy = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p2',
      cardInstanceId: p2Char2.instanceId,
      targetSlotIndex: 1,
    });
    assert.strictEqual(freeDeploy.success, true);
    assert.strictEqual(state.players.p2.currentShift, 0);
  });

  test('3. resolveAbilitySource() resolves activePolicy and respects silencing', () => {
    const state = makeTestMatchState();
    const policyDef: CardDefinition = {
      id: 'test_policy_src',
      name: 'Mandatory Coffee Break',
      cardType: 'POLICY',
      rarity: 'UNCOMMON',
      baseCost: 2,
      attack: 0,
      health: 0,
      efficiency: 0,
      stamina: 0,
      isFrontDeskGuard: false,
      isRush: false,
      hasOnDeployAbility: false,
      abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_VAC_TIME']],
    };
    const policyInst = instantiateCard(policyDef, 'p1', 'BATTLEFIELD');
    state.players.p1.activePolicy = policyInst;

    const resolved = resolveAbilitySource(state, policyInst.instanceId);
    assert.strictEqual(resolved.status, 'RESOLVED');
    if (resolved.status === 'RESOLVED') {
      assert.strictEqual(resolved.card.instanceId, policyInst.instanceId);
    }

    policyInst.isSilenced = true;
    const supp = evaluateAbilitySourceSuppression(state, policyInst.instanceId);
    assert.strictEqual(supp.isSuppressed, true);
  });

  test('4. Policy ON_PLAY / ON_DEPLOY parity: UNDEAD SPENCER works from hand & queue without duplicates, and Priority Queue Override resolves front ticket', () => {
    const state = makeTestMatchState(6, 6);
    const wsDef = createCharDef('ws_ally', 'Ally Tech', 2, 2, 3);
    const ally = instantiateCard(wsDef, 'p1', 'BATTLEFIELD');
    state.players.p1.battlefield.push({
      slotId: 'slot_0',
      card: ally,
      canAttack: true,
      enteredTurn: 1,
      hasAttackedThisTurn: false,
    });

    // A. Imported UNDEAD SPENCER (ON_DEPLOY Timmy Run) played from hand
    const undeadSpencerDef: CardDefinition = {
      id: 'undead_spencer_test',
      name: 'UNDEAD SPENCER',
      cardType: 'POLICY',
      rarity: 'UNIQUE',
      baseCost: 1,
      attack: 0,
      health: 0,
      efficiency: 0,
      stamina: 0,
      isFrontDeskGuard: false,
      isRush: false,
      hasOnDeployAbility: true,
      abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_CAGE_LOCKDOWN']],
    };
    const spencerHand = instantiateCard(undeadSpencerDef, 'p1', 'HAND');
    state.players.p1.hand.push(spencerHand);
    const spencerRes = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: spencerHand.instanceId,
    });
    assert.strictEqual(spencerRes.success, true);
    assert.strictEqual(ally.health, 5, 'UNDEAD SPENCER played from hand must grant +2 Health (3 -> 5, once only)');

    // B. Priority Queue Override (ON_PLAY Executive Exemption) resolves front ticket immediately
    const queuedChar = instantiateCard(wsDef, 'p1', 'BOOKING_QUEUE');
    state.players.p1.queue.push({
      id: 'q_front_1',
      cardId: wsDef.id,
      cardName: wsDef.name,
      cardType: 'CHARACTER',
      baseCost: 2,
      effectiveCost: 1,
      queuedTurn: 3,
      queueDuration: 2,
      ownerId: 'p1',
      fifoIndex: 1,
      remainingTurns: 2,
      abilities: [],
      cardInstance: queuedChar,
    });
    const overrideDef: CardDefinition = {
      id: 'priority_queue_override_test',
      name: 'Priority Queue Override',
      cardType: 'POLICY',
      rarity: 'UNIQUE',
      baseCost: 3,
      attack: 0,
      health: 0,
      efficiency: 0,
      stamina: 0,
      isFrontDeskGuard: false,
      isRush: false,
      hasOnDeployAbility: true,
      abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_EXECUTIVE_EXEMPTION']],
    };
    const overrideHand = instantiateCard(overrideDef, 'p1', 'HAND');
    state.players.p1.hand.push(overrideHand);
    const overrideRes = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: overrideHand.instanceId,
    });
    assert.strictEqual(overrideRes.success, true);
    assert.strictEqual(state.players.p1.queue.length, 0, 'Front ticket should be resolved immediately');
    assert.strictEqual(state.players.p1.battlefield.length, 2, 'Queued character should enter battlefield');
  });

  test('5. Emergency Shift Extension (ABILITY_BUDGET_REALLOCATION) grants +2 additive temporary Shift from hand & queue, fires ON_SPELL_CAST, and resets at Clock Out', () => {
    const state = makeTestMatchState(4, 4);
    const rabbitDef: CardDefinition = {
      ...createCharDef('rabbit_host', 'Rabbit Host', 2, 2, 3),
      abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_RABBIT_IN_A_HAT']],
    };
    const rabbitSlotCard = instantiateCard(rabbitDef, 'p1', 'BATTLEFIELD');
    state.players.p1.battlefield.push({
      slotId: 'slot_0',
      card: rabbitSlotCard,
      canAttack: true,
      enteredTurn: 1,
      hasAttackedThisTurn: false,
    });

    const shiftExtDef: CardDefinition = {
      id: 'emergency_shift_extension',
      name: 'Emergency Shift Extension',
      cardType: 'INCIDENT',
      rarity: 'COMMON',
      baseCost: 1,
      attack: 0,
      health: 0,
      efficiency: 0,
      stamina: 0,
      isFrontDeskGuard: false,
      isRush: false,
      hasOnDeployAbility: false,
      abilities: [CANONICAL_ABILITY_CATALOG['ABILITY_BUDGET_REALLOCATION']],
    };
    registerCardDefinition(shiftExtDef);

    // A. Played from hand: 4 Shift - 1 cost + 2 grant = 5 Shift; Rabbit in a Hat +1 ATK (2 -> 3)
    const incHand = instantiateCard(shiftExtDef, 'p1', 'HAND');
    state.players.p1.hand.push(incHand);
    const resHand = executeAction(state, {
      type: 'PLAY_CARD',
      playerId: 'p1',
      cardInstanceId: incHand.instanceId,
    });
    assert.strictEqual(resHand.success, true);
    assert.strictEqual(state.players.p1.currentShift, 5, 'Shift must be additive: 4 - 1 + 2 = 5');
    assert.strictEqual(state.players.p1.temporaryShift, 2);
    assert.strictEqual(rabbitSlotCard.attack, 3, 'ON_SPELL_CAST should buff friendly +1 ATK');

    // B. Clock Out resets temporaryShift and currentShift; does not persist to next turn
    executeClockOut(state);
    assert.strictEqual(state.players.p1.temporaryShift, 0);
    assert.strictEqual(state.players.p1.currentShift, 0);

    // C. Queued Incident resolution at SHIFT_START
    state.activePlayerId = 'p1';
    state.currentTurn = 5;
    state.players.p1.baseShiftCapacity = 5;
    const incQueued = instantiateCard(shiftExtDef, 'p1', 'BOOKING_QUEUE');
    state.players.p1.queue.push({
      id: 'q_shift_ext',
      cardId: shiftExtDef.id,
      cardName: shiftExtDef.name,
      cardType: 'INCIDENT',
      baseCost: 1,
      effectiveCost: 1,
      queuedTurn: 4,
      queueDuration: 1,
      ownerId: 'p1',
      fifoIndex: 1,
      remainingTurns: 1,
      abilities: shiftExtDef.abilities,
      cardInstance: incQueued,
    });
    executeShiftStart(state);
    assert.strictEqual(state.players.p1.temporaryShift, 2, 'Queued Emergency Shift Extension grants +2 temporaryShift');
    executeShiftBudgeting(state);
    assert.strictEqual(state.players.p1.currentShift, 8, '6 base (5+1) + 2 temporary = 8');
    assert.strictEqual(rabbitSlotCard.attack, 4, 'Queued Incident also fires ON_SPELL_CAST once');
  });

  test('6. Existing starter saved-deck compatibility remains intact', async () => {
    const storage = new ArchiveStorage();
    const artwork = new CardArtworkManager(storage);
    const validator = new CardCompatibilityValidator(storage);
    const bridge = new CardBridge(storage, artwork, validator);
    const deckService = new SavedDeckService(new MemoryKeyValueStore());
    const starter = deckService.getActiveDeck();
    assert.ok(starter, 'Default starter deck must exist');
    const report = await validateRosterForMatch(starter, bridge, storage);
    assert.strictEqual(report.valid, true, `Starter deck must remain valid: ${report.errors.join('; ')}`);
    assert.strictEqual(report.totalCards, 30);
  });
});
